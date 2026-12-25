import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from "@angular/core";
import {
  ArchipelService,
  BuildTool,
} from "../../../engine/hub/archipel/archipel.service";
import { Piece, lengthOf } from "../../../engine/hub/archipel/pieces";
import { trackPath } from "../../../engine/hub/archipel/track";
import {
  TRACK_STYLES,
  TrackStyle,
} from "../../../engine/hub/archipel/track-decks";
import { HubService } from "../../../engine/hub/hub.service";
import { GamepadService, PAD } from "../../../engine/services/gamepad.service";
import { ControlsService } from "../../../engine/services/controls.service";
import { MenuStateService } from "../../../menu/menu-state.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { TextKey, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { distanceText } from "../../../shared/speedometer/speedometer";
import {
  DRAWER,
  DrawerPiece,
  FAMILIES,
  Family,
  TABS,
  lapEstimate,
  linkLabel,
} from "./build-catalog";

/** Un doigt, un bouton qui bouge de plus (px) : il glisse la vue, il ne pose rien */
const SLIDE = 8;
/** Les touches et les sticks : la vue par seconde (px de l'image, degrés, zoom) */
const PAN_PACE = 620;
const TURN_PACE = 95;
const ZOOM_PACE = 1.6;

const TOOLS: readonly { id: BuildTool; icon: string }[] = [
  { id: "place", icon: "plus" },
  { id: "pick", icon: "mouse-pointer-2" },
  { id: "copy", icon: "copy" },
  { id: "erase", icon: "trash-2" },
];

interface Finger {
  x: number;
  y: number;
}

/**
 * La construction d'une île (design/roam-riders.pen, « 16 · Archipel »), l'onglet
 * Piste : l'île vue du ciel, le tiroir des pièces, les outils, l'état du circuit. À la
 * souris (clic : poser, clic droit glissé : tourner la vue), au doigt (toucher, glisser,
 * pincer), au clavier et à la manette (le viseur au milieu). Ce qui est posé :
 * ArchipelService ; la caméra : HubArchipel.view.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-archipel-build",
  templateUrl: "./archipel-build.component.html",
  styleUrl: "./archipel-build.component.scss",
  host: {
    "(document:keyup)": "release($event)",
    "(window:blur)": "rest()",
  },
  imports: [IconComponent, TranslatePipe],
})
export class ArchipelBuildComponent {
  readonly archipel = inject(ArchipelService);
  readonly pad = inject(GamepadService);
  readonly touch = inject(ControlsService).isTouchDevice;
  private readonly hub = inject(HubService);
  private readonly sfx = inject(MenuSfxService);
  private readonly menu = inject(MenuStateService);

  readonly closed = output<void>();

  private readonly sky = viewChild.required<ElementRef<HTMLElement>>("sky");
  private readonly chosenBar = viewChild<ElementRef<HTMLElement>>("chosenBar");
  private readonly bubble = viewChild<ElementRef<HTMLElement>>("bubble");

  readonly tools = TOOLS;
  readonly tabs = TABS;
  readonly families = FAMILIES;
  readonly styles = TRACK_STYLES;
  readonly family = signal<Family>("all");
  readonly drawer = computed(() => {
    const family = this.family();
    return DRAWER.filter((one) => family === "all" || one.family === family);
  });
  /** Les styles ouverts (un téléphone : derrière leur bouton) */
  readonly stylesOpen = signal(false);

  /** La longueur posée, boucle fermée ou non */
  readonly built = computed(() => {
    const pieces = this.archipel.pieces();
    return pieces.length === 0
      ? "–"
      : distanceText(
          this.archipel.length() ||
            pieces.reduce((sum, piece) => sum + lengthOf(piece), 0)
        );
  });
  readonly lap = computed(() => {
    const length = this.archipel.length();
    return length > 0 ? lapEstimate(length, this.menu.difficulty().value) : "–";
  });
  readonly bubbleText = computed(() => {
    const link = this.archipel.linkPiece();
    return link ? linkLabel(link.kind) : null;
  });
  /** Où en est la boucle : ce qu'elle attend, son icône */
  readonly state = computed<{ text: TextKey; short: TextKey; icon: string }>(
    () => {
      const { archipel } = this;
      if (archipel.pieces().length === 0) {
        return {
          text: "arch.state.empty",
          short: "arch.short.empty",
          icon: "plus",
        };
      }
      if (archipel.loop()) {
        return archipel.ready()
          ? {
              text: "arch.state.ready",
              short: "arch.short.ready",
              icon: "circle-check",
            }
          : {
              text: "arch.state.noStart",
              short: "arch.short.open",
              icon: "triangle-alert",
            };
      }
      if (archipel.linkPiece()) {
        return {
          text: "arch.state.one",
          short: "arch.short.one",
          icon: "unlink",
        };
      }
      const link = archipel.link();
      return {
        text:
          link && "fault" in link
            ? (`arch.state.${link.fault}` as const)
            : "arch.state.open",
        short: "arch.short.open",
        icon: "unlink",
      };
    }
  );
  readonly faultText = computed<TextKey | null>(() => {
    const fault = this.archipel.fault();
    return fault ? `arch.fault.${fault}` : null;
  });
  readonly styleKey = (style: TrackStyle) => `arch.style.${style}` as const;

  // ---- La vue ----

  private readonly fingers = new Map<number, Finger>();
  /** Le geste en cours : pose, glisse, tourne ; deux doigts : pince */
  private gesture: "tap" | "pan" | "turn" | "pinch" | null = null;
  private readonly start: Finger = { x: 0, y: 0 };
  /** Où est la souris (null : ailleurs, ou un doigt levé) */
  private mouse: Finger | null = null;
  private readonly keys = new Set<string>();
  private readonly at = { x: 0, y: 0 };
  private frame = 0;
  private last = 0;
  private aimed = "";

  constructor() {
    this.sfx.setOverlay(true);
    const presses = this.pad.pressed$.subscribe(({ button }) =>
      this.padPress(button)
    );
    afterNextRender(() => {
      this.sky().nativeElement.focus({ preventScroll: true });
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frame);
      presses.unsubscribe();
      this.sfx.setOverlay(false);
    });
  }

  private readonly tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.move(dt);
    this.follow();
    const { archipel } = this.hub;
    if (!archipel) {
      return;
    }
    // (la vue a bougé sous le pointeur : ce qu'il vise aussi)
    const point = this.pad.active() ? this.middle() : this.mouse;
    const { view } = archipel;
    const aimed = point
      ? `${point.x},${point.y},${view.x},${view.y},${view.yaw},${view.pitch},${view.distance}`
      : "";
    if (aimed !== this.aimed && this.gesture !== "pan") {
      this.aimed = aimed;
      this.archipel.point(point && this.aim(point));
    }
  };

  /** Les touches et les sticks tenus */
  private move(dt: number) {
    const { archipel } = this.hub;
    if (!archipel) {
      return;
    }
    const { keys } = this;
    const held = (...codes: string[]) =>
      codes.some((code) => keys.has(code)) ? 1 : 0;
    const pad = this.pad.active() ? this.pad.snapshot() : null;
    const right =
      held("ArrowRight", "KeyD") - held("ArrowLeft", "KeyA") + (pad?.lx ?? 0);
    const down =
      held("ArrowDown", "KeyS") - held("ArrowUp", "KeyW") + (pad?.ly ?? 0);
    if (right || down) {
      archipel.drag(
        -right * PAN_PACE * dt,
        -down * PAN_PACE * dt,
        this.box().height
      );
    }
    const turn = held("KeyE") - held("KeyQ") + (pad?.rx ?? 0);
    if (turn) {
      archipel.view.turn(turn * TURN_PACE * dt);
    }
    const back =
      held("NumpadSubtract", "Minus") -
      held("NumpadAdd", "Equal") +
      (pad?.ry ?? 0);
    if (back) {
      archipel.view.zoom(Math.exp(back * ZOOM_PACE * dt));
    }
  }

  /** La barre de la pièce choisie et la bulle du raccord suivent leur pièce */
  private follow() {
    const { archipel } = this;
    this.pin(this.chosenBar(), archipel.chosen(), -64);
    this.pin(this.bubble(), archipel.linkPiece(), 26);
  }

  private pin(
    ref: ElementRef<HTMLElement> | undefined,
    piece: Piece | null,
    below: number
  ) {
    if (!ref || !piece || !this.hub.archipel) {
      return;
    }
    const element = ref.nativeElement;
    const path = trackPath(piece);
    const seen = this.hub.archipel.seen(path[path.length >> 1], this.at);
    const box = this.box();
    const x = Math.round(((this.at.x + 1) / 2) * box.width);
    const y = Math.round(((1 - this.at.y) / 2) * box.height + below);
    element.style.setProperty("--x", `${x}px`);
    element.style.setProperty("--y", `${y}px`);
    element.classList.toggle("away", !seen);
  }

  private box(): DOMRect {
    return this.sky().nativeElement.getBoundingClientRect();
  }

  private middle(): Finger {
    const box = this.box();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }

  private aim({ x, y }: Finger) {
    const box = this.box();
    return (
      this.hub.archipel?.aim(
        ((x - box.left) / box.width) * 2 - 1,
        1 - ((y - box.top) / box.height) * 2
      ) ?? null
    );
  }

  down(event: PointerEvent) {
    this.stylesOpen.set(false);
    const sky = this.sky().nativeElement;
    sky.focus({ preventScroll: true });
    sky.setPointerCapture?.(event.pointerId);
    this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.fingers.size > 1) {
      this.gesture = "pinch";
      return;
    }
    this.start.x = event.clientX;
    this.start.y = event.clientY;
    this.gesture = event.button === 2 ? "turn" : "tap";
  }

  over(event: PointerEvent) {
    const finger = this.fingers.get(event.pointerId);
    if (event.pointerType === "mouse") {
      this.mouse = { x: event.clientX, y: event.clientY };
    }
    const { archipel } = this.hub;
    if (!finger || !archipel) {
      return;
    }
    const dx = event.clientX - finger.x;
    const dy = event.clientY - finger.y;
    if (this.gesture === "pinch") {
      this.pinch(event.pointerId, finger, dx, dy);
      return;
    }
    const far =
      Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) >
      SLIDE;
    if (this.gesture === "tap" && far) {
      this.gesture = "pan";
    }
    if (this.gesture === "pan") {
      archipel.drag(dx, dy, this.box().height);
    } else if (this.gesture === "turn") {
      archipel.view.turn(-dx * 0.3, dy * 0.2);
    }
    finger.x = event.clientX;
    finger.y = event.clientY;
  }

  /** Deux doigts : l'écart zoome, l'angle tourne, le milieu glisse */
  private pinch(id: number, finger: Finger, dx: number, dy: number) {
    const other = [...this.fingers].find(([key]) => key !== id)?.[1];
    const { archipel } = this.hub;
    if (!other || !archipel) {
      return;
    }
    const was = { x: finger.x - other.x, y: finger.y - other.y };
    finger.x += dx;
    finger.y += dy;
    const is = { x: finger.x - other.x, y: finger.y - other.y };
    const [before, after] = [Math.hypot(was.x, was.y), Math.hypot(is.x, is.y)];
    if (before > 10 && after > 10) {
      archipel.view.zoom(before / after);
      const turned = Math.atan2(is.y, is.x) - Math.atan2(was.y, was.x);
      const angle = Math.atan2(Math.sin(turned), Math.cos(turned));
      archipel.view.turn((angle * 180) / Math.PI);
    }
    archipel.drag(dx / 2, dy / 2, this.box().height);
  }

  up(event: PointerEvent) {
    const { gesture } = this;
    this.fingers.delete(event.pointerId);
    if (this.fingers.size > 0) {
      return;
    }
    this.gesture = null;
    if (event.type === "pointercancel") {
      return;
    }
    const still =
      Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) <=
      SLIDE;
    if (gesture === "turn" && still) {
      this.turn();
    } else if (gesture === "tap") {
      this.use(
        { x: event.clientX, y: event.clientY },
        event.pointerType !== "mouse"
      );
    }
  }

  /** La souris sortie de l'île : la pièce tenue rangée */
  out() {
    this.mouse = null;
  }

  wheel(event: WheelEvent) {
    event.preventDefault();
    const step = event.deltaMode === 1 ? event.deltaY * 30 : event.deltaY;
    this.hub.archipel?.view.zoom(
      Math.exp(step * (event.ctrlKey ? 0.01 : 0.0015))
    );
  }

  // ---- Les commandes ----

  /** L'outil choisi, là où vise le pointeur ; le bruit d'une pose, d'un refus */
  private use(point: Finger, touch = false) {
    const aim = this.aim(point);
    if (!aim) {
      return;
    }
    const { archipel } = this;
    const before = archipel.pieces();
    const [tool, chosen] = [archipel.tool(), archipel.chosen()];
    archipel.use(aim, touch);
    if (archipel.pieces() !== before) {
      this.sfx.play(tool === "erase" ? "back" : "confirm");
    } else if (archipel.chosen() !== chosen || archipel.tool() !== tool) {
      this.sfx.play("move");
    } else if (archipel.fault()) {
      this.sfx.play("back");
    }
    if (touch && !archipel.fault()) {
      archipel.point(null);
    }
  }

  take(piece: DrawerPiece) {
    if (!piece.kind) {
      return;
    }
    // (déjà en main : sa variante suivante, seul geste d'un téléphone pour ça)
    if (
      piece.kind === this.archipel.kind() &&
      this.archipel.tool() === "place"
    ) {
      this.turn();
    } else {
      this.archipel.take(piece.kind);
      this.sfx.play("move");
    }
  }

  turn() {
    this.archipel.turn();
    this.sfx.play("move");
  }

  raise(by: 1 | -1) {
    this.archipel.raise(by);
    this.sfx.play(this.archipel.fault() ? "back" : "move");
  }

  remove() {
    this.archipel.removeChosen();
    this.sfx.play("back");
  }

  undo() {
    if (this.archipel.canUndo()) {
      this.archipel.undo();
      this.sfx.play("move");
    }
  }

  redo() {
    if (this.archipel.canRedo()) {
      this.archipel.redo();
      this.sfx.play("move");
    }
  }

  link() {
    if (this.archipel.placeLink()) {
      this.sfx.play("confirm");
    }
  }

  try() {
    if (this.archipel.tryTrack()) {
      this.sfx.play("confirm");
    } else {
      this.sfx.play("back");
    }
  }

  race() {
    if (this.archipel.ready()) {
      this.archipel.show("race");
      this.sfx.play("confirm");
    }
  }

  nextFamily(way: 1 | -1) {
    const at = FAMILIES.indexOf(this.family());
    this.family.set(FAMILIES[(at + way + FAMILIES.length) % FAMILIES.length]);
    this.sfx.play("move");
  }

  /** La pièce suivante du tiroir, parmi celles qu'on peut poser */
  private nextPiece(way: 1 | -1) {
    const kinds = this.drawer().flatMap(({ kind }) => (kind ? [kind] : []));
    if (kinds.length === 0) {
      return;
    }
    const at = kinds.indexOf(this.archipel.kind());
    this.archipel.take(kinds[(at + way + kinds.length) % kinds.length]);
    this.sfx.play("move");
  }

  /** Échap : ce qui est choisi d'abord, puis l'écran */
  private leave() {
    if (this.stylesOpen()) {
      this.stylesOpen.set(false);
    } else if (this.archipel.chosen()) {
      this.archipel.setTool("place");
    } else {
      this.closed.emit();
    }
  }

  onKey(event: KeyboardEvent) {
    // (la manette envoie aussi des touches : ici, ses boutons ont leur propre rôle)
    if (!event.isTrusted) {
      event.preventDefault();
      return;
    }
    if (event.target instanceof HTMLInputElement) {
      if (event.key === "Enter" || event.key === "Escape") {
        event.target.blur();
      }
      return;
    }
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (key === "z" || key === "y") {
        event.preventDefault();
        if (key === "y" || event.shiftKey) {
          this.redo();
        } else {
          this.undo();
        }
      }
      return;
    }
    if (this.command(key, event.repeat)) {
      event.preventDefault();
    } else if (event.key !== "Tab" && !this.onButton(event)) {
      this.keys.add(event.code);
      if (event.code.startsWith("Arrow")) {
        event.preventDefault();
      }
    }
  }

  private onButton(event: KeyboardEvent): boolean {
    return (
      (event.key === "Enter" || event.key === " ") &&
      event.target instanceof HTMLButtonElement
    );
  }

  /** Une touche qui commande, d'après ce qu'elle écrit ; false : aucune */
  private command(key: string, repeat: boolean): boolean {
    const once = (run: () => void) => {
      if (!repeat) {
        run();
      }
      return true;
    };
    switch (key) {
      case "escape":
        return once(() => this.leave());
      case "r":
        return once(() => this.turn());
      case "h":
      case "pageup":
        return once(() => this.raise(1));
      case "b":
      case "pagedown":
        return once(() => this.raise(-1));
      case "delete":
      case "backspace":
        return once(() => this.remove());
      case "1":
      case "2":
      case "3":
      case "4":
        return once(() => this.archipel.setTool(TOOLS[Number(key) - 1].id));
      default:
        return false;
    }
  }

  release(event: KeyboardEvent) {
    this.keys.delete(event.code);
  }

  /** La fenêtre quittée : plus aucune touche tenue */
  rest() {
    this.keys.clear();
  }

  private padPress(button: number) {
    switch (button) {
      case PAD.A:
        this.use(this.middle());
        return;
      case PAD.B:
        this.leave();
        return;
      case PAD.X:
        this.turn();
        return;
      case PAD.Y:
        this.undo();
        return;
      case PAD.UP:
        this.raise(1);
        return;
      case PAD.DOWN:
        this.raise(-1);
        return;
      case PAD.LEFT:
        this.nextPiece(-1);
        return;
      case PAD.RIGHT:
        this.nextPiece(1);
        return;
      case PAD.LT:
        this.nextFamily(-1);
        return;
      case PAD.RT:
        this.nextFamily(1);
        return;
      case PAD.START:
        this.try();
        return;
      case PAD.SELECT:
        this.race();
    }
  }
}
