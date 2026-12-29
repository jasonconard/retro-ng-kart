import {
  DestroyRef,
  Injectable,
  Injector,
  inject,
  signal,
} from "@angular/core";
import { Subject } from "rxjs";
import { ControlsKey } from "../enums/controls";
import { SettingsService } from "../../shared/services/settings.service";

/** The buttons of the standard mapping (W3C Gamepad API, mapping "standard") */
export const PAD = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  SELECT: 8,
  START: 9,
  LS: 10,
  RS: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
  HOME: 16,
} as const;
const BUTTON_COUNT = 17;
/** Pressées seules, elles ne disent pas qu'on joue au clavier */
const MODIFIERS = new Set(["Meta", "Control", "Alt", "Shift"]);

/** A stick under this (0..1, from the centre) counts as at rest */
export const STICK_DEAD_ZONE = 0.25;
/** The left stick steers past this, once the dead zone taken out (0..1) */
export const STEER_THRESHOLD = 0.35;
/** Steering a kart: the left stick turns it from this far (0..1), whole from there */
const STEER_FROM = 0.12;
const STEER_FULL = 0.95;
/** ...gently near its centre: the turn grows faster and faster toward its rim */
const STEER_CURVE = 1.5;
/** A trigger pressed past this (0..1) */
export const TRIGGER_THRESHOLD = 0.2;
/** Menus: a held direction repeats after this (ms), then every REPEAT_EVERY */
const REPEAT_DELAY = 380;
const REPEAT_EVERY = 130;
/** A touch or a key this soon after the pad was used (ms): the pad still the input */
const PAD_GRACE = 1500;
/** The menus' polling, when no game loop polls (ms) */
const MENU_POLL = 33;

/** What a pad gives in a frame: its buttons pressed, its sticks and triggers */
export interface PadSnapshot {
  buttons: boolean[];
  /** The sticks, dead zone taken out (-1..1, y down) */
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  /** The triggers (0..1) */
  lt: number;
  rt: number;
}

export type RumbleKind = "hit" | "item" | "turbo" | "gauge";

/** The rumble of each event: [ms, strong motor, weak motor] */
const RUMBLES: Record<RumbleKind, [number, number, number]> = {
  hit: [260, 1, 0.6],
  item: [90, 0, 0.5],
  turbo: [180, 0.35, 0.8],
  gauge: [70, 0.15, 0.6],
};

/** Le dérapage : [moteur fort, moteur faible], sans flammes, bleues, puis rouges */
const DRIFT_RUMBLES: readonly [number, number][] = [
  [0, 0.1],
  [0.05, 0.22],
  [0.12, 0.36],
];
/** Sa vibration tient d'un envoi à l'autre : renvoyée toutes les… (ms), un peu plus longue */
const DRIFT_EVERY = 180;
const DRIFT_LASTS = 240;

/** A pad's button pressed (emitted once per press) */
export interface PadPress {
  button: number;
  /** The pad drives a kart (the menus get no keys) */
  driving: boolean;
}

/**
 * A stick's position with a radial dead zone: (0, 0) under it, then rescaled so that
 * the edge of the dead zone is 0 and the rim 1.
 */
export function applyDeadZone(
  x: number,
  y: number,
  deadZone = STICK_DEAD_ZONE
): { x: number; y: number } {
  const length = Math.hypot(x, y);
  if (length <= deadZone || !Number.isFinite(length)) {
    return { x: 0, y: 0 };
  }
  const scaled = Math.min(1, (length - deadZone) / (1 - deadZone));
  return { x: (x / length) * scaled, y: (y / length) * scaled };
}

/** 0..1, a stick pushed that far past its rest: how much it turns the kart (0..1) */
export function steerCurve(push: number): number {
  return Math.min(1, Math.max(0, push)) ** STEER_CURVE;
}

/** The left stick's steering (-1 left … 1 right) from its axis, 0 at rest */
export function stickSteer(x: number): number {
  if (!Number.isFinite(x)) {
    return 0;
  }
  const push = (Math.abs(x) - STEER_FROM) / (STEER_FULL - STEER_FROM);
  return push <= 0 ? 0 : Math.sign(x) * steerCurve(push);
}

/** An axis' value as a trigger's (0..1): a resting -1 (some pads) read as 0 */
function axisTrigger(value: number | undefined): number {
  return value === undefined || !Number.isFinite(value)
    ? 0
    : Math.max(0, value);
}

/**
 * A pad read: its buttons (the triggers past their threshold), its sticks. A pad
 * without the standard mapping (mapping "", some GameSir, Android HID pads): the same
 * indices for the face buttons and the shoulders, the triggers read on axes 4 / 5
 * when it has no buttons 6 / 7, the cross on axes 6 / 7 (a hat) when it has no buttons
 * 12 to 15. `swapAB`: A and B swapped (pads labelled the Nintendo way).
 */
export function readPad(pad: Gamepad, swapAB = false): PadSnapshot {
  const standard = pad.mapping === "standard";
  const count = pad.buttons.length;
  const value = (i: number) => pad.buttons[i]?.value ?? 0;
  const axisTriggers = !standard && count <= PAD.LT && pad.axes.length >= 6;
  const lt = axisTriggers ? axisTrigger(pad.axes[4]) : value(PAD.LT);
  const rt = axisTriggers ? axisTrigger(pad.axes[5]) : value(PAD.RT);
  const buttons: boolean[] = [];
  for (let i = 0; i < BUTTON_COUNT; i++) {
    const button = pad.buttons[i];
    const pressed = !!button?.pressed;
    // (an analog trigger: past its threshold; a digital one: pressed, value 0 or 1)
    if (i === PAD.LT || i === PAD.RT) {
      const amount = i === PAD.LT ? lt : rt;
      buttons.push(amount > TRIGGER_THRESHOLD || (pressed && !amount));
    } else {
      buttons.push(pressed);
    }
  }
  if (!standard && count <= PAD.UP && pad.axes.length >= 8) {
    const hx = pad.axes[6] ?? 0;
    const hy = pad.axes[7] ?? 0;
    buttons[PAD.UP] ||= hy < -0.5;
    buttons[PAD.DOWN] ||= hy > 0.5;
    buttons[PAD.LEFT] ||= hx < -0.5;
    buttons[PAD.RIGHT] ||= hx > 0.5;
  }
  if (swapAB) {
    [buttons[PAD.A], buttons[PAD.B]] = [buttons[PAD.B], buttons[PAD.A]];
  }
  const left = applyDeadZone(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
  const right = applyDeadZone(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
  return {
    buttons,
    lx: left.x,
    ly: left.y,
    rx: right.x,
    ry: right.y,
    lt,
    rt,
  };
}

/**
 * The keys a pad holds while driving: the keyboard's ones. RT or A accelerate, LT or B
 * brake (and reverse), the left stick or the cross steer, LB the object (X too: LB
 * leaves the right thumb on the right stick to aim; X shrinks the kart in a free ride,
 * once won: no object there), RB jumps and drifts (Space), Y
 * looks behind. Under water (`diving`): RB up, LB down (the two shoulders), the
 * object on X alone.
 */
export function driveKeys(
  s: PadSnapshot,
  diving = false
): Partial<Record<ControlsKey, boolean>> {
  const b = s.buttons;
  return {
    [ControlsKey.arrow_up]: b[PAD.RT] || b[PAD.A] || b[PAD.UP],
    [ControlsKey.arrow_down]: b[PAD.LT] || b[PAD.B] || b[PAD.DOWN],
    [ControlsKey.arrow_left]: b[PAD.LEFT] || s.lx < -STEER_THRESHOLD,
    [ControlsKey.arrow_right]: b[PAD.RIGHT] || s.lx > STEER_THRESHOLD,
    [ControlsKey.jump]: b[PAD.RB],
    [ControlsKey.obj]: (!diving && b[PAD.LB]) || b[PAD.X],
    [ControlsKey.dive]: diving && b[PAD.LB],
    [ControlsKey.look_back]: b[PAD.Y],
    // (X : l'objet en course, rapetisser en balade, où l'on n'a pas d'objet)
    [ControlsKey.shrink]: b[PAD.X],
  };
}

/** The menus' direction: the cross, else the left stick (past half way) */
export function menuDirection(s: PadSnapshot): string | null {
  const b = s.buttons;
  if (b[PAD.UP]) return "ArrowUp";
  if (b[PAD.DOWN]) return "ArrowDown";
  if (b[PAD.LEFT]) return "ArrowLeft";
  if (b[PAD.RIGHT]) return "ArrowRight";
  if (Math.max(Math.abs(s.lx), Math.abs(s.ly)) < 0.5) {
    return null;
  }
  if (Math.abs(s.lx) > Math.abs(s.ly)) {
    return s.lx < 0 ? "ArrowLeft" : "ArrowRight";
  }
  return s.ly < 0 ? "ArrowUp" : "ArrowDown";
}

/** Something touched on the pad (a button, a stick out of its dead zone) */
export function padUsed(s: PadSnapshot): boolean {
  return (
    s.buttons.some(Boolean) ||
    s.lx !== 0 ||
    s.ly !== 0 ||
    s.rx !== 0 ||
    s.ry !== 0
  );
}

/** The keyboard's key a button gives in the menus */
const MENU_KEYS: Partial<
  Record<number, { key: string; code: string; shift?: boolean }>
> = {
  [PAD.A]: { key: "Enter", code: "Enter" },
  [PAD.B]: { key: "Escape", code: "Escape" },
  [PAD.RB]: { key: "Tab", code: "Tab" },
  [PAD.LB]: { key: "Tab", code: "Tab", shift: true },
  [PAD.Y]: { key: "c", code: "KeyC" },
};

/** What Enter clicks, as the browser does with a real key */
const CLICKABLE =
  "button, a[href], summary, [role=button], [role=switch], [role=radio], [role=tab], input[type=checkbox], input[type=radio]";

/**
 * The game pads (Gamepad API, standard mapping): read once a frame by the game loops
 * (the races', the island's), else by a light timer in the menus, only once a pad is
 * connected (nothing runs without one). Driving, a pad holds the keyboard's keys (see
 * driveKeys); in the menus, its cross, stick and buttons send the keyboard's keys
 * (arrows, Enter, Escape, Tab, C), so every menu works as with a keyboard. Start and
 * Select are told to the pages (pressed$): pause, the island's map.
 */
@Injectable({ providedIn: "root" })
export class GamepadService {
  private injector = inject(Injector);
  /** The settings, read once a pad is there (not before: the menus stay light) */
  private get settings(): SettingsService {
    return this.injector.get(SettingsService);
  }

  /** A pad is connected (and its name) */
  readonly connected = signal(false);
  readonly padId = signal<string | null>(null);
  /** The last input came from a pad: the touch controls hidden, its buttons shown */
  readonly active = signal(false);

  /** A button pressed (once per press) */
  readonly pressed$ = new Subject<PadPress>();

  /** La manette avec laquelle on jouait n'est plus là (débranchée, à plat) */
  readonly lost$ = new Subject<void>();

  /** The keys the pad holds, driving (see driveKeys) */
  held: Partial<Record<ControlsKey, boolean>> = {};
  /** The right stick, driving (dead zone taken out, -1..1, y down): the objects' aim */
  stick = { x: 0, y: 0 };
  /** The left stick, driving (-1..1, y down): a ring drawn with it (race/figure.ts) */
  readonly lead = { x: 0, y: 0 };
  /** The left stick's steering, driving (-1..1; 0: at rest, or the cross steers) */
  steer = 0;
  /** Plain flags for the game loops (no signal read per tick) */
  isConnected = false;
  isActive = false;
  /** The kart is under water: LB takes it down (driveKeys) */
  diving = false;

  private racing = false;
  private overlays = new Set<string>();
  private previous: boolean[] = [];
  private direction: string | null = null;
  private repeatAt = 0;
  private lastPoll = 0;
  private menuTimer = 0;
  private lastRumble: Partial<Record<RumbleKind, number>> = {};
  /** Un choc, un turbo… tient encore le moteur jusque-là (ms) : le dérapage attend */
  private rumbleUntil = 0;
  private driftAt = -Infinity;
  private driftLevel = 0;

  private readonly onConnect = (e: GamepadEvent) => this.connect(e.gamepad);
  private readonly onDisconnect = () => {
    const played = this.isActive;
    this.refresh();
    if (played && !this.isConnected) {
      this.lost$.next();
    }
  };
  /** A touch, a click or a real key: the pad no longer the last input */
  private readonly onOtherInput = (e: Event) => {
    // (une touche seule d'un raccourci, une capture d'écran : on joue encore à la manette)
    const key = e instanceof KeyboardEvent ? e : null;
    const shortcut =
      key && (key.metaKey || MODIFIERS.has(key.key) || key.ctrlKey);
    if (e.isTrusted && !shortcut) {
      this.otherInput();
    }
  };
  /** When the pad was last touched (a button, a stick) */
  private lastUse = -Infinity;

  constructor() {
    if (typeof window === "undefined" || !("getGamepads" in navigator)) {
      return;
    }
    window.addEventListener("gamepadconnected", this.onConnect);
    window.addEventListener("gamepaddisconnected", this.onDisconnect);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener("gamepadconnected", this.onConnect);
      window.removeEventListener("gamepaddisconnected", this.onDisconnect);
      this.stopListening();
    });
  }

  /** The pad drives (a race, the island), unless a menu is open over the game */
  get driving(): boolean {
    return this.racing && this.overlays.size === 0;
  }

  setRacing(racing: boolean) {
    this.racing = racing;
    if (!racing) {
      this.overlays.clear();
      this.held = {};
    }
  }

  /** A menu over the game (a pause, the map, the results): the pad navigates it */
  setOverlay(name: string, open: boolean) {
    if (open) {
      this.overlays.add(name);
      this.held = {};
      this.steer = 0;
    } else {
      this.overlays.delete(name);
    }
  }

  /**
   * Reads the pad: the keys held while driving, the presses (Start, Select, the
   * menus' keys). Called by the game loops each frame, and by the menus' timer.
   */
  poll(now = performance.now()) {
    if (!this.isConnected) {
      return;
    }
    this.lastPoll = now;
    const pad = this.currentPad();
    if (!pad) {
      this.held = {};
      this.stick = { x: 0, y: 0 };
      this.lead.x = this.lead.y = 0;
      this.steer = 0;
      return;
    }
    const s = readPad(pad, this.settings.value.gamepadSwapAB);
    if (padUsed(s)) {
      this.lastUse = now;
      if (!this.isActive) {
        this.setActive(true);
      }
    }
    const driving = this.driving;
    this.held = driving ? driveKeys(s, this.diving) : {};
    this.stick = driving ? { x: s.rx, y: s.ry } : { x: 0, y: 0 };
    this.lead.x = driving ? s.lx : 0;
    this.lead.y = driving ? s.ly : 0;
    this.steer =
      driving && !s.buttons[PAD.LEFT] && !s.buttons[PAD.RIGHT]
        ? stickSteer(pad.axes[0] ?? 0)
        : 0;

    for (let i = 0; i < s.buttons.length; i++) {
      if (s.buttons[i] && !this.previous[i]) {
        this.press(i, driving);
      }
    }
    this.previous = s.buttons;

    // The menus: the cross and the stick move, held they repeat
    const direction = driving ? null : menuDirection(s);
    if (direction !== this.direction) {
      this.direction = direction;
      if (direction) {
        this.sendKey(direction, direction);
        this.repeatAt = now + REPEAT_DELAY;
      }
    } else if (direction && now >= this.repeatAt) {
      this.sendKey(direction, direction);
      this.repeatAt = now + REPEAT_EVERY;
    }
  }

  /**
   * The pad's sticks and triggers right now (null without a pad): for a screen that
   * reads them continuously (the island's map: the stick pans, the triggers zoom)
   */
  snapshot(): PadSnapshot | null {
    if (!this.isConnected) {
      return null;
    }
    const pad = this.currentPad();
    return pad ? readPad(pad, this.settings.value.gamepadSwapAB) : null;
  }

  /** A short rumble (a hit, an object, a boost), if the pad has motors and it is on */
  rumble(kind: RumbleKind) {
    if (
      !this.isConnected ||
      !this.isActive ||
      !this.settings.value.gamepadRumble
    ) {
      return;
    }
    const now = performance.now();
    if (now - (this.lastRumble[kind] ?? -Infinity) < 150) {
      return;
    }
    this.lastRumble[kind] = now;
    const [duration, strong, weak] = RUMBLES[kind];
    this.rumbleUntil = now + duration;
    this.shake(duration, strong, weak);
  }

  /** Le kart dérape (chaque image ; `level` : 0 sans flammes, 1 bleues, 2 rouges) */
  rumbleDrift(level: number) {
    if (
      !this.isConnected ||
      !this.isActive ||
      !this.settings.value.gamepadRumble
    ) {
      return;
    }
    const now = performance.now();
    if (
      now < this.rumbleUntil ||
      (level === this.driftLevel && now - this.driftAt < DRIFT_EVERY)
    ) {
      return;
    }
    this.driftAt = now;
    this.driftLevel = level;
    const [strong, weak] = DRIFT_RUMBLES[level];
    this.shake(DRIFT_LASTS, strong, weak);
  }

  private shake(duration: number, strong: number, weak: number) {
    const actuator = this.currentPad()?.vibrationActuator as
      | (GamepadHapticActuator & {
          playEffect?: (
            type: string,
            params: Record<string, number>
          ) => Promise<unknown>;
        })
      | null
      | undefined;
    if (!actuator?.playEffect) {
      return;
    }
    try {
      actuator
        .playEffect("dual-rumble", {
          startDelay: 0,
          duration,
          strongMagnitude: strong,
          weakMagnitude: weak,
        })
        ?.catch?.(() => undefined);
    } catch {
      // (a pad without rumble: nothing)
    }
  }

  private press(button: number, driving: boolean) {
    this.pressed$.next({ button, driving });
    if (driving) {
      return;
    }
    const key = MENU_KEYS[button];
    if (key) {
      this.sendKey(key.key, key.code, key.shift);
    }
  }

  /**
   * A key as the keyboard sends it, to the focused element (it bubbles to the page);
   * Enter clicks the focused button as the browser does (unless the page stopped it).
   */
  sendKey(key: string, code: string, shiftKey = false) {
    const target =
      (document.activeElement as HTMLElement | null) ?? document.body;
    const init = { key, code, shiftKey, bubbles: true, cancelable: true };
    const down = new KeyboardEvent("keydown", init);
    const handled = !target.dispatchEvent(down);
    target.dispatchEvent(new KeyboardEvent("keyup", init));
    if (
      key === "Enter" &&
      !handled &&
      target.isConnected &&
      target !== document.body &&
      target.matches(CLICKABLE) &&
      !target.matches(":disabled")
    ) {
      target.click();
    }
  }

  private connect(pad: Gamepad | null) {
    if (pad) {
      this.padId.set(GamepadService.shortName(pad.id));
    }
    this.refresh();
  }

  /** The pads still there: the polling on with one, off without */
  private refresh() {
    const pads = this.pads();
    const pad = pads[0] ?? null;
    this.isConnected = !!pad;
    this.connected.set(!!pad);
    this.padId.set(pad ? GamepadService.shortName(pad.id) : null);
    if (pad) {
      this.startListening();
    } else {
      this.held = {};
      this.previous = [];
      this.direction = null;
      this.setActive(false);
      this.stopListening();
    }
  }

  private pads(): Gamepad[] {
    let pads: (Gamepad | null)[] = [];
    try {
      pads = [...(navigator.getGamepads?.() ?? [])];
    } catch {
      // (a page not allowed to: no pad)
    }
    return pads.filter((pad): pad is Gamepad => !!pad && pad.connected);
  }

  /** The pad played with: the first one with the standard mapping, else the first */
  private currentPad(): Gamepad | null {
    const pads = this.pads();
    return pads.find((pad) => pad.mapping === "standard") ?? pads[0] ?? null;
  }

  private startListening() {
    if (this.menuTimer) {
      return;
    }
    // (the menus: no game loop polls the pad)
    this.menuTimer = window.setInterval(() => {
      const now = performance.now();
      if (now - this.lastPoll > MENU_POLL * 1.5) {
        this.poll(now);
      }
    }, MENU_POLL);
    for (const type of ["touchstart", "mousedown", "keydown"]) {
      document.addEventListener(type, this.onOtherInput, {
        capture: true,
        passive: true,
      });
    }
  }

  private stopListening() {
    clearInterval(this.menuTimer);
    this.menuTimer = 0;
    for (const type of ["touchstart", "mousedown", "keydown"]) {
      document.removeEventListener(type, this.onOtherInput, { capture: true });
    }
  }

  /**
   * A touch, a click or a key: the touch controls back, the keyboard's hints. Not
   * while the pad is in use: some phones' shoulder triggers (Red Magic's) touch the
   * screen, a pad attached to the phone can send keys.
   */
  otherInput(now = performance.now()) {
    if (this.isActive && now - this.lastUse > PAD_GRACE) {
      this.setActive(false);
    }
  }

  private setActive(active: boolean) {
    this.isActive = active;
    this.active.set(active);
    document.documentElement.classList.toggle("input-pad", active);
  }

  /** "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e …)": its name only */
  static shortName(id: string): string {
    const name = id
      .replace(/\(.*?(vendor|standard).*?\)/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    return name || id.trim() || "Manette";
  }
}
