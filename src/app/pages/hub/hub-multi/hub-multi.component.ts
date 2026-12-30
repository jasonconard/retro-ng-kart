import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from "@angular/core";
import { MultiService } from "../../../engine/multi/multi.service";
import {
  CODE_LENGTH,
  cleanCode,
  codeFromText,
  isCode,
} from "../../../engine/multi/multi-code";
import { MAX_PLAYERS, NAME_MAX } from "../../../engine/multi/multi-config";
import { RemotePlayer } from "../../../engine/multi/multi-session";
import { encodeQr, qrPath } from "../../../engine/multi/qr";
import { DriverService } from "../../../engine/services/driver.service";
import { Driver } from "../../../engine/models/driver";
import { HubService } from "../../../engine/hub/hub.service";
import { AppUpdateService } from "../../../shared/services/app-update.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { KeyCapComponent } from "../../../shared/pad-key/pad-key.component";
import { DriverCellComponent } from "../../../menu/ui/driver-cell/driver-cell.component";
import { IconComponent } from "../../../menu/ui/icon.component";
import { MultiIconComponent } from "./multi-icon.component";
import { StaggerDirective } from "../../../shared/motion/stagger.directive";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";

export type MultiView = "choice" | "host" | "join";

/** A player's line on the screens */
interface PlayerLine {
  player: RemotePlayer;
  driver: Driver;
  color: string;
  /** Under its name: its driver, where it is or what it does */
  sub: string;
}

/** What a joining step says (its text's key) */
const STEPS = [
  { id: "server", text: "online.step.server" },
  { id: "host", text: "online.step.host" },
  { id: "welcome", text: "online.step.welcome" },
  { id: "done", text: "online.step.done" },
] as const;

/** A version's number as numbers (to tell the newer one) */
function versionParts(version: string): number[] {
  return version.split(".").map((part) => Number.parseInt(part, 10) || 0);
}

function newer(a: string, b: string): boolean {
  const pa = versionParts(a);
  const pb = versionParts(b);
  for (let k = 0; k < Math.max(pa.length, pb.length); k++) {
    if ((pa[k] ?? 0) !== (pb[k] ?? 0)) {
      return (pa[k] ?? 0) > (pb[k] ?? 0);
    }
  }
  return false;
}

/**
 * « Jouer à plusieurs », from the island's pause (design/retro-ng-kart.pen,
 * « Multijoueur en ligne »): the pseudo and the choice (create a party or join one),
 * the host's screen (its code, its QR code and link, the players, send one away,
 * close the party), the guest's (the code in 6 boxes or a pasted link, the steps of
 * the connection, the party's preview), the errors. The keys come from the hub's page
 * (onKey): arrows move, Enter chooses, Escape goes back.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-multi",
  templateUrl: "./hub-multi.component.html",
  styleUrls: ["./hub-multi.component.scss", "./hub-multi.screens.scss"],
  imports: [
    IconComponent,
    MultiIconComponent,
    KeyCapComponent,
    DriverCellComponent,
    StaggerDirective,
    TranslatePipe,
  ],
  host: { "[class.embedded]": "embedded()" },
})
export class HubMultiComponent implements OnDestroy {
  readonly multi = inject(MultiService);
  private readonly drivers = inject(DriverService);
  private readonly hub = inject(HubService);
  private readonly update = inject(AppUpdateService);
  private readonly sfx = inject(MenuSfxService);
  private readonly i18n = inject(I18nService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** A code to join at once (a link opened) */
  readonly joinCode = input<string | null>(null);
  /** Back to the pause menu */
  readonly closed = output<void>();
  /** Inside the pause's En ligne tab: no backdrop of its own */
  readonly embedded = input(false);
  /** Back to the island (the game goes on) */
  readonly ride = output<void>();
  /** La coupe entre amis : l'hôte l'ouvre, un ami la rejoint */
  readonly cup = output<void>();

  readonly nameMax = NAME_MAX;
  readonly maxPlayers = MAX_PLAYERS;
  readonly boxes = Array.from({ length: CODE_LENGTH }, (_, k) => k);
  readonly steps = STEPS;
  readonly canShare = typeof navigator !== "undefined" && !!navigator.share;

  readonly view = signal<MultiView>("choice");
  /** The pseudo asked for (empty, a party chosen) */
  readonly nameWanted = signal(false);
  /** The code typed */
  readonly typed = signal("");
  /** « Lien copié » for a while */
  readonly copied = signal(false);
  /** The QR code's help (scanned with the camera) */
  readonly qrHelp = signal(false);
  /** The party's error shown (creating one) */
  readonly createFailed = this.multi.createError;
  private copiedTimer = 0;

  readonly hud = this.hub.hud;
  readonly qr = computed(() => {
    const link = this.multi.link();
    if (!link) {
      return null;
    }
    const code = encodeQr(link);
    return { size: code.size + 8, path: qrPath(code, 4) };
  });
  /** The link as shown (its end) */
  readonly shortLink = computed(() => {
    const link = this.multi.link();
    const at = link.indexOf("#/");
    const start = link.lastIndexOf("/", Math.max(0, at - 2));
    return at > 0 ? `…${link.slice(start)}` : link;
  });

  readonly lines = computed<PlayerLine[]>(() =>
    this.multi.players().map((player) => {
      const driver = this.driverOf(player.look.driver);
      return {
        player,
        driver,
        color: this.multi.colorOf(player.id),
        sub: this.subOf(player, driver),
      };
    })
  );
  readonly freeSlots = computed(() =>
    Array.from(
      { length: Math.max(0, MAX_PLAYERS - this.multi.players().length) },
      (_, k) => k
    )
  );
  readonly join = this.multi.joining;
  readonly stepIndex = computed(() => {
    const step = this.join()?.step;
    if (this.multi.role() === "guest") {
      return STEPS.length;
    }
    return step ? STEPS.findIndex((s) => s.id === step) : -1;
  });
  readonly connecting = computed(() => {
    const step = this.join()?.step;
    return !!step && step !== "done";
  });
  readonly error = computed(() => this.join()?.error ?? null);
  /** The other side is the newer one (an update refused) */
  readonly hostNewer = computed(() =>
    newer(this.join()?.hostVersion ?? "", this.multi.version)
  );
  readonly me = computed(() => this.driverOf(this.multi.look().driver));

  constructor() {
    this.sfx.setOverlay(true);
    this.followKeyboard();
    if (this.multi.role() === "host") {
      this.view.set("host");
    } else if (this.multi.role() === "guest") {
      this.view.set("join");
      this.typed.set(this.multi.code());
    }
    // A link opened: its code, joined at once when the pseudo is known
    effect(() => {
      const code = this.joinCode();
      untracked(() => {
        if (!code || this.multi.active()) {
          return;
        }
        // (typed in the choice's « Rejoindre » card, joined from there)
        this.view.set("choice");
        this.typed.set(code);
        if (this.multi.name()) {
          void this.connect();
        } else {
          this.nameWanted.set(true);
        }
      });
    });
    // Joined (the choice's card, a link): the guest's screen
    effect(() => {
      if (this.multi.role() === "guest") {
        untracked(() => this.view.set("join"));
      }
    });
    // Each screen: the focus on its first choice
    effect(() => {
      this.view();
      this.error();
      untracked(() =>
        afterNextRender(() => this.focusFirst(), { injector: this.injector })
      );
    });
  }

  ngOnDestroy() {
    this.sfx.setOverlay(false);
    this.unfollowKeyboard?.();
    clearTimeout(this.copiedTimer);
    this.multi.clearJoin();
  }

  // ---- The pseudo and the choice ----

  setName(value: string) {
    this.multi.setName(value);
    if (this.multi.name()) {
      this.nameWanted.set(false);
    }
  }

  /** A party wanted: the pseudo first */
  private named(): boolean {
    if (this.multi.name()) {
      return true;
    }
    this.nameWanted.set(true);
    this.element<HTMLInputElement>(".name-input")?.focus();
    this.sfx.play("back");
    return false;
  }

  async create() {
    if (!this.named()) {
      return;
    }
    if (await this.multi.create()) {
      this.view.set("host");
    }
  }

  openJoin() {
    if (!this.named()) {
      return;
    }
    this.view.set("join");
  }

  // ---- The host ----

  async copyLink() {
    try {
      await navigator.clipboard.writeText(this.multi.link());
      this.copied.set(true);
      clearTimeout(this.copiedTimer);
      this.copiedTimer = window.setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // (no clipboard: the link stays shown)
    }
  }

  async share() {
    try {
      await navigator.share({
        title: "Roam Riders",
        text: this.i18n.t("online.host.shareText", {
          code: this.multi.code(),
        }),
        url: this.multi.link(),
      });
    } catch {
      // (cancelled)
    }
  }

  kick(id: string) {
    this.multi.kick(id);
  }

  closeParty() {
    this.multi.quit();
    this.view.set("choice");
  }

  // ---- The guest ----

  onCode(event: Event) {
    const input = event.target as HTMLInputElement;
    const pasted = codeFromText(input.value);
    const code = pasted ?? cleanCode(input.value);
    this.typed.set(code);
    input.value = code;
    if (this.error()) {
      this.multi.clearJoin();
    }
    if (isCode(code)) {
      void this.connect();
    }
  }

  async pasteLink() {
    try {
      const text = await navigator.clipboard.readText();
      const code = codeFromText(text);
      if (code) {
        this.typed.set(code);
        void this.connect();
        return;
      }
    } catch {
      // (no clipboard access: the code typed instead)
    }
    this.focusCode();
  }

  async connect() {
    const code = this.typed();
    if (!isCode(code) || this.connecting() || this.multi.active()) {
      return;
    }
    if (!this.named()) {
      return;
    }
    await this.multi.join(code);
  }

  /** « Corriger le code »: the error closed, the code's input focused */
  fixCode() {
    this.multi.clearJoin();
    this.focusCode();
  }

  retry() {
    this.multi.clearJoin();
    void this.connect();
  }

  dismissError() {
    this.multi.clearJoin();
  }

  async updateGame() {
    if (this.update.state() !== "ready") {
      await this.update.checkNow();
    }
    await this.update.restart();
  }

  leaveParty() {
    this.multi.quit();
    this.typed.set("");
    this.view.set("choice");
  }

  focusCode() {
    afterNextRender(
      () => this.element<HTMLInputElement>(".code-input")?.focus(),
      { injector: this.injector }
    );
  }

  // ---- Navigation ----

  /** Escape: the error, then a screen back (the host's: back to the pause) */
  back() {
    if (this.error()) {
      this.dismissError();
      return;
    }
    if (
      this.view() === "join" &&
      this.multi.role() === "none" &&
      !this.connecting()
    ) {
      this.view.set("choice");
      return;
    }
    this.closed.emit();
  }

  /** A key (from the hub's page while the screen is open) */
  onKey(event: KeyboardEvent) {
    const typing = (event.target as HTMLElement | null)?.tagName === "INPUT";
    switch (event.key) {
      case "Escape": {
        event.preventDefault();
        this.back();
        return;
      }
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        this.moveFocus(event.key === "ArrowDown" ? 1 : -1);
        return;
      }
      case "ArrowLeft":
      case "ArrowRight": {
        if (typing) {
          return;
        }
        event.preventDefault();
        this.moveFocus(event.key === "ArrowRight" ? 1 : -1);
        return;
      }
    }
  }

  private moveFocus(step: number) {
    const targets = this.navTargets();
    if (targets.length === 0) {
      return;
    }
    const index = targets.indexOf(document.activeElement as HTMLElement);
    const next =
      index < 0
        ? targets[step > 0 ? 0 : targets.length - 1]
        : targets[(index + step + targets.length) % targets.length];
    next.focus();
  }

  private navTargets(): HTMLElement[] {
    const root =
      this.element<HTMLElement>(".error-card") ?? this.host.nativeElement;
    return [...root.querySelectorAll<HTMLElement>("[data-nav]")].filter(
      (el) => !(el as HTMLButtonElement).disabled
    );
  }

  private focusFirst() {
    const target =
      this.element<HTMLElement>(".error-card [data-nav]") ??
      this.element<HTMLElement>("[data-first]:not(:disabled)") ??
      this.navTargets()[0];
    // (the phones' keyboard: not opened by itself)
    if (
      target?.tagName === "INPUT" &&
      matchMedia("(pointer: coarse)").matches
    ) {
      return;
    }
    target?.focus();
  }

  /** Stops following the on-screen keyboard (followKeyboard) */
  private unfollowKeyboard: (() => void) | null = null;

  /**
   * A text field focused (the code, the pseudo) on a phone: the screen's keyboard
   * covers the bottom of the page (in landscape, the code's field with it). The
   * panel moved up just enough for the field to show over the keyboard
   * (visualViewport: the part of the page still visible), back down once it closes.
   */
  private followKeyboard() {
    const view = typeof window === "undefined" ? null : window.visualViewport;
    const host = this.host.nativeElement;
    if (!view) {
      return;
    }
    let shift = 0;
    const place = () => {
      const field = document.activeElement;
      let next = 0;
      if (field instanceof HTMLInputElement && host.contains(field)) {
        // (where the field would be without the shift; the visible part's bottom)
        const bottom = field.getBoundingClientRect().bottom + shift;
        const visible = view.offsetTop + view.height;
        next = Math.max(0, Math.ceil(bottom + 12 - visible));
      }
      if (next !== shift) {
        shift = next;
        host.style.transform = shift ? `translateY(${-shift}px)` : "";
      }
    };
    // (the keyboard opens after the focus: placed again as the viewport shrinks)
    const later = () => setTimeout(place, 50);
    view.addEventListener("resize", place);
    view.addEventListener("scroll", place);
    host.addEventListener("focusin", later);
    host.addEventListener("focusout", later);
    this.unfollowKeyboard = () => {
      view.removeEventListener("resize", place);
      view.removeEventListener("scroll", place);
      host.removeEventListener("focusin", later);
      host.removeEventListener("focusout", later);
      host.style.transform = "";
    };
  }

  private element<T extends Element>(selector: string): T | null {
    return this.host.nativeElement.querySelector<T>(selector);
  }

  // ---- The players ----

  private driverOf(id: string): Driver {
    const drivers = this.drivers.drivers();
    return drivers.find((driver) => driver.id === id) ?? drivers[0];
  }

  private subOf(player: RemotePlayer, driver: Driver): string {
    if (player.me) {
      return driver.name;
    }
    switch (player.presence) {
      case "race": {
        return this.i18n.t("online.sub.race", { driver: driver.name });
      }
      case "arena": {
        return this.i18n.t("online.sub.arena", { driver: driver.name });
      }
      case "away": {
        return this.i18n.t("online.sub.away", { driver: driver.name });
      }
      default: {
        const at = this.multi.buffer(player.id);
        const biome = at ? this.hub.biomeOfPlayer(at) : "";
        return biome ? `${driver.name} · ${biome}` : driver.name;
      }
    }
  }
}
