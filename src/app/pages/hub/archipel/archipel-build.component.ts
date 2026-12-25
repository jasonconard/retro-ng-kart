import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import {
  ArchipelService,
  BuildTab,
} from "../../../engine/hub/archipel/archipel.service";
import type { Pose } from "../../../engine/hub/archipel/pieces";
import { HubService } from "../../../engine/hub/hub.service";
import { GamepadService, PAD } from "../../../engine/services/gamepad.service";
import { ControlsService } from "../../../engine/services/controls.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { TextKey, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { PadButtonComponent } from "../../../shared/pad-key/pad-key.component";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { ArchipelBiomesComponent } from "./archipel-biomes.component";
import { ArchipelDecorComponent } from "./archipel-decor.component";
import { ArchipelReliefComponent } from "./archipel-relief.component";
import { ArchipelTrackComponent } from "./archipel-track.component";
import { TABS } from "./build-catalog";
import { BuildPanel, after } from "./build-panel";
import { builtLength, trackState } from "./track-state";

/** Un doigt, un bouton qui bouge de plus (px) : il glisse la vue, il ne pose rien */
const SLIDE = 8;
/** Les touches et les sticks : la vue par seconde (px de l'image, degrés, zoom) */
const PAN_PACE = 620;
const TURN_PACE = 95;
const ZOOM_PACE = 1.6;
/** Y tenu si longtemps (ms) à la manette : refaire, au lieu d'annuler */
const REDO_HOLD = 450;

/** Les touches d'un curseur : à lui tant qu'il a la main */
const DIAL_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

interface Finger {
  x: number;
  y: number;
}

/**
 * La construction d'une île (design/roam-riders.pen, « 16 · Archipel ») : l'île vue du
 * ciel, la barre, les onglets ; les outils, les panneaux et le tiroir sont à l'onglet
 * (BuildPanel). À la souris (clic : l'outil, clic droit glissé : tourner la vue), au
 * doigt (toucher, glisser, pincer), au clavier et à la manette (le viseur au milieu).
 * Un doigt qui glisse est à l'outil s'il le prend (un pinceau, une forme choisie),
 * sinon à la vue. Ce qui est posé : ArchipelService ; la caméra : HubArchipel.view.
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
  imports: [
    ArchipelBiomesComponent,
    ArchipelDecorComponent,
    ArchipelReliefComponent,
    ArchipelTrackComponent,
    IconComponent,
    PadButtonComponent,
    TranslatePipe,
  ],
})
export class ArchipelBuildComponent {
  readonly archipel = inject(ArchipelService);
  readonly pad = inject(GamepadService);
  readonly touch = inject(ControlsService).isTouchDevice;
  private readonly hub = inject(HubService);
  private readonly sfx = inject(MenuSfxService);

  readonly closed = output<void>();
  /** Un ami propose une course, sa carte par-dessus : Select lui répond (hub-page) */
  readonly called = input(false);

  private readonly sky = viewChild.required<ElementRef<HTMLElement>>("sky");
  private readonly panel = viewChild.required<BuildPanel>(BuildPanel);

  readonly tabs = TABS;
  /** Les réglages de l'onglet ouverts (un téléphone : derrière leur bouton) */
  readonly open = signal(false);

  readonly built = computed(() => builtLength(this.archipel));
  readonly state = computed(() => trackState(this.archipel));
  readonly erasing = computed(() => {
    const { archipel } = this;
    const tools = {
      relief: archipel.land.reliefTool,
      biomes: null,
      track: archipel.tool,
      decor: archipel.decor.tool,
    };
    return tools[archipel.tab()]?.() === "erase";
  });
  readonly faultText = computed<TextKey | null>(() => {
    const { archipel } = this;
    if (archipel.tab() === "track") {
      const fault = archipel.fault();
      return fault ? `arch.fault.${fault}` : null;
    }
    if (archipel.tab() === "decor") {
      const fault = archipel.decor.fault();
      return fault ? `arch.decorFault.${fault}` : null;
    }
    const fault = archipel.land.fault();
    return fault ? `arch.landFault.${fault}` : null;
  });

  // ---- La vue ----

  private readonly fingers = new Map<number, Finger>();
  /**
   * Le geste en cours : pose, glisse la vue, la tourne ; tenu par l'outil (un trait, une
   * forme déplacée) ; deux doigts : pince
   */
  private gesture: "tap" | "pan" | "turn" | "tool" | "pinch" | null = null;
  private readonly start: Finger = { x: 0, y: 0 };
  /** Où est la souris (null : ailleurs, ou un doigt levé) */
  private mouse: Finger | null = null;
  /** Le doigt que l'outil a pris */
  private hand: Finger | null = null;
  /** Le bouton A tenu par l'outil, sous le viseur */
  private padHeld = false;
  /** Y pressé, depuis quand (0 : non) : lâché tôt, annuler ; tenu, refaire */
  private padUndo = 0;
  private readonly keys = new Set<string>();
  private readonly at = { x: 0, y: 0 };
  private frame = 0;
  private last = 0;
  /** Ce que visait le pointeur, et d'où on regardait (`on` : quelque part) */
  private readonly aimed = {
    on: false,
    px: 0,
    py: 0,
    x: 0,
    y: 0,
    yaw: 0,
    pitch: 0,
    distance: 0,
  };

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
    if (!this.hub.archipel) {
      return;
    }
    this.panel().follow(this.pin);
    const point = this.pointer();
    if (this.gesture === "pan" || !this.moved(point)) {
      return;
    }
    // (la vue a bougé sous le pointeur : ce qu'il vise aussi)
    const aim = point && this.aim(point);
    if (!this.holding()) {
      this.archipel.point(aim);
    } else if (aim) {
      this.archipel.pull(aim);
    }
  };

  /** L'outil tient un geste, au doigt ou à la manette */
  private holding(): boolean {
    return this.padHeld || this.gesture === "tool";
  }

  /** Ce qui vise : le doigt pris par l'outil, le viseur de la manette, la souris */
  private pointer(): Finger | null {
    if (this.gesture === "tool") {
      return this.hand;
    }
    return this.pad.active() ? this.middle() : this.mouse;
  }

  /** Le pointeur, ou la vue sous lui, a bougé depuis la dernière fois */
  private moved(point: Finger | null): boolean {
    const { aimed } = this;
    if (!point) {
      const was = aimed.on;
      aimed.on = false;
      return was;
    }
    const { x, y, yaw, pitch, distance } = this.hub.archipel.view;
    const same =
      aimed.on &&
      aimed.px === point.x &&
      aimed.py === point.y &&
      aimed.x === x &&
      aimed.y === y &&
      aimed.yaw === yaw &&
      aimed.pitch === pitch &&
      aimed.distance === distance;
    aimed.on = true;
    aimed.px = point.x;
    aimed.py = point.y;
    aimed.x = x;
    aimed.y = y;
    aimed.yaw = yaw;
    aimed.pitch = pitch;
    aimed.distance = distance;
    return !same;
  }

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
    if (this.padHeld && !pad?.buttons[PAD.A]) {
      this.padHeld = false;
      this.archipel.release();
    }
    if (this.padUndo) {
      if (!pad?.buttons[PAD.Y]) {
        this.padUndo = 0;
        this.undo();
      } else if (performance.now() - this.padUndo > REDO_HOLD) {
        this.padUndo = 0;
        this.redo();
      }
    }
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

  /** Une barre de l'onglet suit son endroit de l'île (BuildPanel.follow) */
  private readonly pin = (
    bar: HTMLElement | undefined,
    at: Pose,
    below: number
  ) => {
    if (!bar) {
      return;
    }
    const seen = this.hub.archipel.seen(at, this.at);
    const box = this.box();
    const x = Math.round(((this.at.x + 1) / 2) * box.width);
    const y = Math.round(((1 - this.at.y) / 2) * box.height + below);
    bar.style.setProperty("--x", `${x}px`);
    bar.style.setProperty("--y", `${y}px`);
    bar.classList.toggle("away", !seen);
  };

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
    this.open.set(false);
    const sky = this.sky().nativeElement;
    sky.focus({ preventScroll: true });
    sky.setPointerCapture?.(event.pointerId);
    this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.fingers.size > 1) {
      // (deux doigts : la vue ; ce qu'a fait le premier est gardé)
      this.letGo(true);
      this.gesture = "pinch";
      return;
    }
    this.start.x = event.clientX;
    this.start.y = event.clientY;
    // (le bouton du milieu : la vue glisse, même un pinceau en main)
    this.gesture =
      event.button === 2 ? "turn" : event.button === 1 ? "pan" : "tap";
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
      this.gesture = this.grab(this.start) ? "tool" : "pan";
      this.hand = finger;
    }
    finger.x = event.clientX;
    finger.y = event.clientY;
    switch (this.gesture) {
      case "pan": {
        archipel.drag(dx, dy, this.box().height);

        break;
      }
      case "turn": {
        archipel.view.turn(-dx * 0.3, dy * 0.2);

        break;
      }
      case "tool": {
        const aim = this.aim(finger);
        if (aim) {
          this.archipel.pull(aim);
        }
        // (déjà suivi : pas une deuxième fois à la prochaine image)
        this.moved(finger);

        break;
      }
      // No default
    }
  }

  /** L'outil prend le geste qui commence là ; false : il est à la vue */
  private grab(point: Finger): boolean {
    const aim = this.aim(point);
    const taken = !!aim && this.archipel.grab(aim);
    if (taken) {
      this.sfx.play("move");
    }
    return taken;
  }

  /** L'outil lâche ce qu'il tenait, gardé en une étape ; un doigt levé ne vise plus */
  private letGo(touch: boolean) {
    if (this.gesture !== "tool") {
      return;
    }
    this.gesture = null;
    this.hand = null;
    this.archipel.release();
    if (touch) {
      this.archipel.point(null);
    }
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
    this.letGo(event.pointerType !== "mouse");
    this.gesture = null;
    if (event.type === "pointercancel") {
      return;
    }
    const still =
      Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) <=
      SLIDE;
    if (gesture === "turn" && still) {
      this.panel().turn();
    } else if (gesture === "tap") {
      this.use(
        { x: event.clientX, y: event.clientY },
        event.pointerType !== "mouse"
      );
    }
  }

  /** La souris sortie de l'île : ce qu'elle tenait rangé */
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

  /** L'outil choisi, là où vise le pointeur */
  private use(point: Finger, touch = false) {
    const aim = this.aim(point);
    if (aim) {
      this.panel().use(aim, touch);
    }
  }

  setTab(tab: BuildTab) {
    if (tab === this.archipel.tab()) {
      return;
    }
    this.open.set(false);
    this.archipel.setTab(tab);
    // (le viseur, immobile, vise pour ce nouvel onglet)
    this.aimed.on = false;
    this.sfx.play("move");
  }

  private nextTab(way: 1 | -1) {
    const ids = TABS.map(({ id }) => id);
    this.setTab(after(ids, this.archipel.tab(), way));
  }

  /** Un réglage aux touches, à la manette : ce qu'on déplace reste en main */
  private adjust(change: (panel: BuildPanel) => void) {
    change(this.panel());
    const { archipel } = this;
    const tools = archipel.tab() === "decor" ? archipel.decor : archipel.land;
    const moving = this.holding() && tools.chosen();
    const point = moving ? this.pointer() : null;
    const aim = point && this.aim(point);
    if (aim) {
      archipel.grab(aim);
    }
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

  try() {
    if (this.archipel.tryTrack()) {
      this.sfx.play("confirm");
    } else {
      this.sfx.play("back");
    }
  }

  race() {
    if (this.archipel.tab() === "track" && this.archipel.ready()) {
      this.archipel.show("race");
      this.sfx.play("confirm");
    }
  }

  /** Échap : ce qui est choisi d'abord, puis l'écran */
  private leave() {
    if (this.open()) {
      this.open.set(false);
    } else if (!this.panel().unpick()) {
      this.closed.emit();
    }
  }

  onKey(event: KeyboardEvent) {
    // (la manette envoie aussi des touches : ici, ses boutons ont leur propre rôle, sauf
    // B, son Échap ; quitter sur le bouton même laisserait cet Échap à la page dessous)
    if (!event.isTrusted) {
      event.preventDefault();
      if (event.key === "Escape") {
        this.leave();
      }
      return;
    }
    if (event.target instanceof HTMLInputElement) {
      if (event.target.type !== "range") {
        if (event.key === "Enter" || event.key === "Escape") {
          event.target.blur();
        }
        return;
      }
      // (un curseur garde les siennes, les autres commandent encore l'île)
      if (DIAL_KEYS.has(event.key)) {
        return;
      }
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
    // (les chiffres par leur place : sur un clavier français, le haut écrit & é " ')
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(event.code)?.[1];
    if (digit) {
      event.preventDefault();
      if (!event.repeat) {
        this.panel().setTool(Number(digit) - 1);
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
        return once(() => this.adjust((panel) => panel.turn()));
      case "h":
      case "pageup":
        return once(() => this.adjust((panel) => panel.raise(1)));
      case "b":
      case "pagedown":
        return once(() => this.adjust((panel) => panel.raise(-1)));
      // (un clavier français : la virgule et le point-virgule, côte à côte)
      case "]":
      case ".":
      case ";":
        this.adjust((panel) => panel.grow(1, repeat));
        return true;
      case "[":
      case ",":
        this.adjust((panel) => panel.grow(-1, repeat));
        return true;
      case "v":
        return once(() => this.adjust((panel) => panel.vary()));
      case "delete":
      case "backspace":
        return once(() => this.panel().remove());
      default:
        return false;
    }
  }

  release(event: KeyboardEvent) {
    this.keys.delete(event.code);
  }

  /** La fenêtre quittée : plus rien de tenu */
  rest() {
    this.keys.clear();
    this.letGo(true);
  }

  private padPress(button: number) {
    switch (button) {
      case PAD.A: {
        // (tenu : le pinceau peint, la forme suit, pendant que la vue bouge)
        this.sky().nativeElement.focus({ preventScroll: true });
        const point = this.middle();
        this.padHeld = this.grab(point);
        if (!this.padHeld) {
          this.use(point);
        }
        return;
      }
      case PAD.X:
        this.adjust((panel) => panel.turn());
        return;
      case PAD.Y:
        this.padUndo = performance.now();
        return;
      case PAD.UP:
        this.adjust((panel) => panel.raise(1));
        return;
      case PAD.DOWN:
        this.adjust((panel) => panel.raise(-1));
        return;
      case PAD.LEFT:
        this.adjust((panel) => panel.side(-1));
        return;
      case PAD.RIGHT:
        this.adjust((panel) => panel.side(1));
        return;
      case PAD.LB:
        this.nextTab(-1);
        return;
      case PAD.RB:
        this.nextTab(1);
        return;
      case PAD.LT:
        this.panel().nextFamily(-1);
        return;
      case PAD.RT:
        this.panel().nextFamily(1);
        return;
      case PAD.LS: {
        const panel = this.panel();
        panel.setTool((panel.toolAt() + 1) % 4);
        this.sfx.play("move");
        return;
      }
      case PAD.RS:
        this.adjust((panel) =>
          panel.picked() ? panel.remove() : panel.vary()
        );
        return;
      case PAD.START:
        this.try();
        return;
      case PAD.SELECT:
        if (!this.called()) {
          this.race();
        }
    }
  }
}
