import { DRIFT_TURBOS, Racer } from "../models/racer";
import { Difficulty } from "../models/rules";
import { START_GAUGE_DATA } from "../data/data-files";
import { startBoost } from "./talents";

/**
 * The start gauge (design/roam-riders.pen, « 6 · Jauge de départ »), the races' and
 * the island's races' countdown: held, the accelerator pushes a cursor from left to
 * right, slowly first, faster and faster the longer it is held; let go, it comes back
 * on its own, the same way: short taps to place it, a long press to get there fast. Where it stands at « GO » gives the
 * start: grey a plain one, yellow a small boost (a level 1 drift's), green the
 * turbo (a level 2 drift's), red too much: the engine stalls, the kart held still as
 * if hit for a second. The AIs draw theirs by the cylinder class. Plain numbers, no
 * DOM, no clock of its own: the race steps it before its start, resolves it at GO.
 * Its bounds and times: src/data/jauge-depart.json (hand-editable).
 */

/** Where the yellow (a good start) begins: share of the gauge */
export const START_GOOD_FROM = START_GAUGE_DATA.goodFrom;
/** Where the green (the turbo) begins */
export const START_TURBO_FROM = START_GAUGE_DATA.turboFrom;
/** Where the red (a stall) begins, up to the end */
export const START_STALL_FROM = START_GAUGE_DATA.stallFrom;
/** Its plain speed: the cursor crosses the whole gauge in this (ms) */
export const START_RISE_TIME = START_GAUGE_DATA.riseTime;
/** Let go, its plain speed back: from the end to the start in this (ms) */
export const START_FALL_TIME = START_GAUGE_DATA.fallTime;
/** Just pressed (or let go), the cursor's share of its plain speed; the most, held on */
export const START_PACE_FROM = START_GAUGE_DATA.paceFrom;
export const START_PACE_TO = START_GAUGE_DATA.paceTo;
/** Held this long (ms), it goes at its fastest */
export const START_PACE_TIME = START_GAUGE_DATA.paceTime;

/** The cursor's pace (a share of its plain speed), the accelerator held or let go for `since` ms */
export function startPace(since: number): number {
  const t = Math.min(1, Math.max(0, since / START_PACE_TIME));
  return START_PACE_FROM + (START_PACE_TO - START_PACE_FROM) * t;
}
/** In the green (narrow) the cursor slows down to this share of its speed */
export const START_GREEN_SLOW = START_GAUGE_DATA.greenSlow;
/**
 * « Dans le tempo », le talent de DJ Néon jouable (menu/catalog.ts) : dans le vert, son
 * curseur va encore moins vite (sa part de la vitesse des autres)
 */
const ON_THE_BEAT = 0.6;
export function greenCalm(driverId: string | undefined): number {
  return driverId === "dj-neon" ? ON_THE_BEAT : 1;
}
/** Stalled: the kart held still this long after GO (ms) */
export const START_STALL_TIME = START_GAUGE_DATA.stallTime;
/**
 * The gauge stays shown (frozen) this long after GO (ms), then the result's label,
 * under « GO ! » still (the design's portrait frame)
 */
export const START_GAUGE_LINGER = 300;
/** The result's label shown this long (ms) */
export const START_LABEL_TIME = 1200;

export type StartZone = "grey" | "yellow" | "green" | "red";
export type StartResult = "normal" | "good" | "turbo" | "stall";

/** The zone a level (0..1) falls in */
export function startZone(level: number): StartZone {
  if (level >= START_STALL_FROM) {
    return "red";
  }
  if (level >= START_TURBO_FROM) {
    return "green";
  }
  return level >= START_GOOD_FROM ? "yellow" : "grey";
}

const RESULTS: Record<StartZone, StartResult> = {
  grey: "normal",
  yellow: "good",
  green: "turbo",
  red: "stall",
};

/** The start a level gives at GO */
export const startResult = (level: number): StartResult =>
  RESULTS[startZone(level)];

/** The label shown at GO (none for a plain start) */
export const START_LABELS: Record<StartResult, string | null> = {
  normal: null,
  good: "Bon départ",
  turbo: "Départ turbo !",
  stall: "Calé !",
};

/**
 * The cursor after `dt` ms, the accelerator `held` or not: up at 1 / RISE_TIME a ms
 * (slower in the green, `calm`: slower still, greenCalm), down at 1 / FALL_TIME, both
 * times `pace` (startPace), within 0..1
 */
export function stepStartGauge(
  level: number,
  held: boolean,
  dt: number,
  calm = 1,
  pace = 1
) {
  if (held) {
    const slow = startZone(level) === "green" ? START_GREEN_SLOW * calm : 1;
    return Math.min(1, level + (dt / START_RISE_TIME) * slow * pace);
  }
  return Math.max(0, level - (dt / START_FALL_TIME) * pace);
}

/**
 * The start given to a kart at GO (`now`): a drift's boost (`setBonus`: the race's;
 * Turbo Tina's a better one, even for a plain start: talents.ts), or a stall: held still
 * as if hit (spinning, no control) for START_STALL_TIME
 */
export function applyStart(
  racer: Racer,
  result: StartResult,
  now: number,
  setBonus: (racer: Racer, amount: number, duration: number) => void
) {
  if (result === "stall") {
    racer.spinUntil = now + START_STALL_TIME;
    racer.accelerationLevel = 0;
    racer.speed = 0;
    return;
  }
  const level = result === "turbo" ? 2 : 1;
  const turbo = startBoost(
    racer,
    result === "normal" ? null : DRIFT_TURBOS[level]
  );
  if (turbo) {
    racer.turboUntil = now + turbo.time;
    racer.fireHops = 0;
    setBonus(racer, turbo.boost, turbo.time);
  }
}

/**
 * The AIs' chances (turbo, good, stall; the rest a plain start) by class: the
 * faster the class, the better they start, a stall rare in all
 */
const AI_CHANCES: Record<Difficulty, [number, number, number]> = {
  [Difficulty.cc50]: [0.05, 0.2, 0.04],
  [Difficulty.cc100]: [0.1, 0.3, 0.03],
  [Difficulty.cc150]: [0.18, 0.35, 0.03],
  [Difficulty.cc200]: [0.25, 0.4, 0.02],
};

/** An AI's start, drawn (`random`: 0..1) by the race's class */
export function aiStart(
  difficulty: Difficulty,
  random: number = Math.random()
): StartResult {
  const [turbo, good, stall] =
    AI_CHANCES[difficulty] ?? AI_CHANCES[Difficulty.cc100];
  if (random < turbo) {
    return "turbo";
  }
  if (random < turbo + good) {
    return "good";
  }
  return random < turbo + good + stall ? "stall" : "normal";
}

/** What the HUD shows of the player's start */
export interface StartHud {
  /** The cursor (0..1), null once the gauge is gone */
  level: number | null;
  /** The result's label, from GO for a while (null: none, or a plain start) */
  result: StartResult | null;
}

/**
 * The player's gauge for one race: stepped every physics tick before the start,
 * resolved once at GO (`resolve`: its result, the AIs' drawn, all applied by the
 * race); `hud`: what to show at a time
 */
export class StartGauge {
  level = 0;
  result: StartResult | null = null;
  /** When it was resolved (GO, ms) */
  private goAt = -1;
  /** The accelerator held (or let go) now, and for how long (ms) */
  private held = false;
  private since = 0;

  /** `calm`: its driver's talent (greenCalm) */
  constructor(private readonly calm = 1) {}

  /** A tick before the start */
  step(held: boolean, dt: number) {
    if (this.result === null) {
      this.since = held === this.held ? this.since + dt : 0;
      this.held = held;
      this.level = stepStartGauge(
        this.level,
        held,
        dt,
        this.calm,
        startPace(this.since)
      );
    }
  }

  /** At GO: the player's start, once (null if already given) */
  resolve(now: number): StartResult | null {
    if (this.result !== null) {
      return null;
    }
    this.result = startResult(this.level);
    this.goAt = now;
    return this.result;
  }

  /** The pause over: its clock moved on */
  shift(waited: number) {
    if (this.goAt >= 0) {
      this.goAt += waited;
    }
  }

  /** What the HUD shows at `now` (null: nothing; `counting`: before GO) */
  hud(now: number, counting: boolean): StartHud | null {
    if (counting) {
      return { level: this.level, result: null };
    }
    if (this.goAt < 0) {
      return null;
    }
    const since = now - this.goAt;
    if (since < START_GAUGE_LINGER) {
      return { level: this.level, result: null };
    }
    const label = this.result && START_LABELS[this.result] ? this.result : null;
    return label && since < START_GAUGE_LINGER + START_LABEL_TIME
      ? { level: null, result: label }
      : null;
  }
}
