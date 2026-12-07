/**
 * Dédale Ninja's traps (a castle's): swinging blades, trapdoors, shuriken launchers,
 * fire-breathing lanterns. Their settings and pure logic (timing from the race clock,
 * where they reach), tested on their own; trap.ts has the shared helpers.
 *
 * Map pixels for the positions, world units for the heights, ms for the times: the
 * same race time gives the same state (fair, predictable, the rhythm can be read).
 */
import {
  cycleTime,
  firingState,
  FiringState,
  inRect,
  KART_TOP,
  Point2,
  segmentDistance,
} from "./trap";

/** A blade on a long arm, swinging across a corridor from a pivot in its ceiling */
export interface PendulumTrap {
  type: "pendulum";
  /** The middle of the swing, on the floor (map pixels) */
  x: number;
  y: number;
  /** The way it swings across the corridor (degrees, map: 0 = +x, 90 = +y) */
  angle: number;
  /** How far it swings to each side, on the floor (map pixels) */
  reach: number;
  /** A full swing there and back (ms) */
  period: number;
  phase?: number;
  /** The pivot's height above the floor (default 30) */
  top?: number;
}

/** A hatch in the floor opening now and then: a kart on it falls through */
export interface TrapdoorTrap {
  type: "trapdoor";
  /** Middle and footprint (map pixels, along the map's axes) */
  x: number;
  y: number;
  width: number;
  depth: number;
  period: number;
  /** How long it stays open, from the start of the loop */
  open: number;
  phase?: number;
  /** Where a kart that fell through is put back from (past the hatch, on the way) */
  exit: [number, number];
}

/** A launcher in a wall throwing volleys of shurikens across the road */
export interface ShurikenTrap {
  type: "shuriken";
  /** The launcher and the far side (map pixels) */
  a: [number, number];
  b: [number, number];
  period: number;
  /** The volley is thrown at the start of the loop */
  phase?: number;
  /** Shurikens per volley (default 3), ms between two (default 220) */
  count?: number;
  gap?: number;
  /** Map pixels per ms (default 0.3) */
  speed?: number;
  /** Their height above the floor (default 4: a hop clears them) */
  z?: number;
}

/** A stone lantern breathing fire across the road */
export interface FlameTrap {
  type: "flame";
  /** The lantern (map pixels) */
  x: number;
  y: number;
  /** Where the jet reaches */
  to: [number, number];
  /** The jet's width (default 10) */
  width?: number;
  period: number;
  /** How long it breathes fire, from the start of the loop */
  on: number;
  phase?: number;
}

export type CastleTrap = PendulumTrap | TrapdoorTrap | ShurikenTrap | FlameTrap;

export const PENDULUM_TOP = 30;
/** Half the blade's width along its swing, its thickness along the corridor */
export const BLADE_HALF = 6;
export const BLADE_THICK = 2;
/** The blade's lowest point above the floor, in the middle of its swing */
export const BLADE_LOW = 2;
/** A kart's half size (map pixels) */
export const KART_HALF = 4;

/** Where the blade is: across the swing (map pixels from the middle), its angle, height */
export interface PendulumState {
  offset: number;
  /** Radians from the vertical (the sign of the offset) */
  angle: number;
  /** Height of the blade's lowest point above the floor */
  height: number;
  /** Map pixels per ms across (its speed now) */
  speed: number;
}

/** The pendulum's arm: from the pivot to the blade's edge */
export function pendulumArm(trap: PendulumTrap): number {
  return (trap.top ?? PENDULUM_TOP) - BLADE_LOW;
}

export function pendulumState(trap: PendulumTrap, t: number): PendulumState {
  const period = Math.max(1, trap.period);
  const arm = pendulumArm(trap);
  const reach = Math.min(trap.reach, arm * 0.95);
  const c = cycleTime(t, period, trap.phase ?? 0) / period;
  const offset = reach * Math.sin(c * Math.PI * 2);
  const angle = Math.asin(offset / arm);
  const speed =
    ((reach * Math.PI * 2) / period) * Math.abs(Math.cos(c * Math.PI * 2));
  return {
    offset,
    angle,
    height: BLADE_LOW + arm * (1 - Math.cos(angle)),
    speed,
  };
}

/** The swing's frame: its middle, across (the swing's way) and along (the corridor) */
function swingAxes(trap: PendulumTrap): { u: Point2; v: Point2 } {
  const a = (trap.angle * Math.PI) / 180;
  return { u: [Math.cos(a), Math.sin(a)], v: [-Math.sin(a), Math.cos(a)] };
}

/** p in the swing's frame: [across, along] */
export function swingLocal(trap: PendulumTrap, p: Point2): [number, number] {
  const { u, v } = swingAxes(trap);
  const dx = p[0] - trap.x;
  const dy = p[1] - trap.y;
  return [dx * u[0] + dy * u[1], dx * v[0] + dy * v[1]];
}

/** The blade hits a kart at p this high above the floor */
export function pendulumHits(
  trap: PendulumTrap,
  t: number,
  p: Point2,
  lift = 0
): boolean {
  const state = pendulumState(trap, t);
  if (state.height + lift >= KART_TOP) {
    return false;
  }
  const [across, along] = swingLocal(trap, p);
  return (
    Math.abs(along) < BLADE_THICK + KART_HALF &&
    Math.abs(across - state.offset) < BLADE_HALF + KART_HALF - 1
  );
}

/**
 * Along the ray from o (unit direction d): where it crosses the swing, the distance
 * and the offset across there (null: parallel, behind, or out of its reach)
 */
export function pendulumCrossing(
  trap: PendulumTrap,
  o: Point2,
  d: Point2
): { distance: number; offset: number } | null {
  const { v } = swingAxes(trap);
  const [, along] = swingLocal(trap, o);
  const speed = d[0] * v[0] + d[1] * v[1];
  if (Math.abs(speed) < 1e-6) {
    return null;
  }
  const distance = -along / speed;
  if (distance < 0) {
    return null;
  }
  const at: Point2 = [o[0] + d[0] * distance, o[1] + d[1] * distance];
  const [offset] = swingLocal(trap, at);
  return Math.abs(offset) > trap.reach + BLADE_HALF + KART_HALF
    ? null
    : { distance, offset };
}

// ---- Trapdoor ----

export const TRAPDOOR_WARN = 800;
/** The doors swing open (and shut) this fast (ms) */
export const TRAPDOOR_SWING = 160;
/** Open more than this, the hatch is a hole */
export const TRAPDOOR_HOLE = 0.4;

export type TrapdoorStage = "closed" | "warning" | "open";

export interface TrapdoorState {
  stage: TrapdoorStage;
  /** 0 shut .. 1 wide open */
  open: number;
  /** 0..1 during the warning (1: about to open) */
  warning: number;
}

export function trapdoorState(trap: TrapdoorTrap, t: number): TrapdoorState {
  const period = Math.max(1, trap.period);
  const open = Math.min(trap.open, period * 0.6);
  const swing = Math.min(TRAPDOOR_SWING, open / 3);
  const warn = Math.min(TRAPDOOR_WARN, (period - open) * 0.6);
  const c = cycleTime(t, period, trap.phase ?? 0);
  if (c < open) {
    const amount = Math.min(1, c / swing, (open - c) / swing);
    return { stage: "open", open: Math.max(0, amount), warning: 0 };
  }
  const left = period - c;
  if (left <= warn) {
    return { stage: "warning", open: 0, warning: 1 - left / warn };
  }
  return { stage: "closed", open: 0, warning: 0 };
}

/** A hole now (open enough) */
export function trapdoorHole(trap: TrapdoorTrap, t: number): boolean {
  return trapdoorState(trap, t).open > TRAPDOOR_HOLE;
}

/** A kart at p (on the floor: lift < 1) falls through */
export function trapdoorSwallows(
  trap: TrapdoorTrap,
  t: number,
  p: Point2,
  lift = 0
): boolean {
  return lift < 1 && inRect(p, trap, -KART_HALF / 2) && trapdoorHole(trap, t);
}

// ---- Shuriken ----

export const SHURIKEN_WARN = 700;
export const SHURIKEN_SPEED = 0.3;
export const SHURIKEN_GAP = 220;
export const SHURIKEN_Z = 4;
/** A shuriken hits a kart closer than this (map pixels) */
export const SHURIKEN_REACH = 5;

export interface Shuriken {
  /** Which one of the volley */
  index: number;
  x: number;
  y: number;
  /** 0 thrown .. 1 at the far side */
  progress: number;
}

function shurikenSetup(trap: ShurikenTrap) {
  const count = Math.max(1, Math.min(6, Math.round(trap.count ?? 3)));
  const gap = trap.gap ?? SHURIKEN_GAP;
  const length = Math.hypot(trap.b[0] - trap.a[0], trap.b[1] - trap.a[1]);
  const travel = length / (trap.speed ?? SHURIKEN_SPEED);
  return { count, gap, travel };
}

/** The shurikens in flight at time t */
export function shurikensAt(trap: ShurikenTrap, t: number): Shuriken[] {
  const { count, gap, travel } = shurikenSetup(trap);
  const c = cycleTime(t, trap.period, trap.phase ?? 0);
  const out: Shuriken[] = [];
  for (let i = 0; i < count; i++) {
    const flown = c - i * gap;
    if (flown < 0 || flown > travel) {
      continue;
    }
    const progress = flown / travel;
    out.push({
      index: i,
      x: trap.a[0] + (trap.b[0] - trap.a[0]) * progress,
      y: trap.a[1] + (trap.b[1] - trap.a[1]) * progress,
      progress,
    });
  }
  return out;
}

/** The launcher about to throw (0..1), 0 else */
export function shurikenWarning(trap: ShurikenTrap, t: number): number {
  const c = cycleTime(t, trap.period, trap.phase ?? 0);
  const left = Math.max(1, trap.period) - c;
  return left <= SHURIKEN_WARN ? 1 - left / SHURIKEN_WARN : 0;
}

/** A shuriken flying at time t hits a kart at p (one tick: 17 ms of its flight) */
export function shurikenHits(
  trap: ShurikenTrap,
  t: number,
  p: Point2,
  tick = 17
): boolean {
  const now = shurikensAt(trap, t);
  if (now.length === 0) {
    return false;
  }
  const before = new Map(
    shurikensAt(trap, t - tick).map((s) => [s.index, s] as const)
  );
  return now.some((s) => {
    const from = before.get(s.index) ?? s;
    return segmentDistance(p, [from.x, from.y], [s.x, s.y]) < SHURIKEN_REACH;
  });
}

/** Is a shuriken of the volley in flight at time t (the launch line is dangerous) */
export function shurikenFlying(trap: ShurikenTrap, t: number): boolean {
  return shurikensAt(trap, t).length > 0;
}

// ---- Flame ----

export const FLAME_WARN = 750;
/** The jet grows to its full length in this long (ms) */
export const FLAME_GROW = 160;
export const FLAME_WIDTH = 10;
/** Higher than this above the floor, a kart is not burnt */
export const FLAME_CLEAR = 7;

export function flameState(trap: FlameTrap, t: number): FiringState {
  return firingState(t, trap.period, trap.on, trap.phase ?? 0, FLAME_WARN);
}

/** How far the jet reaches now (0..1 of its length) */
export function flameReach(trap: FlameTrap, t: number): number {
  const c = cycleTime(t, trap.period, trap.phase ?? 0);
  if (c >= trap.on) {
    return 0;
  }
  return Math.min(1, c / FLAME_GROW, (trap.on - c) / (FLAME_GROW * 0.6));
}

/** The jet's segment now (from the lantern), null: not breathing fire */
export function flameJet(
  trap: FlameTrap,
  t: number
): { a: Point2; b: Point2 } | null {
  const reach = flameReach(trap, t);
  if (reach <= 0) {
    return null;
  }
  return {
    a: [trap.x, trap.y],
    b: [
      trap.x + (trap.to[0] - trap.x) * reach,
      trap.y + (trap.to[1] - trap.y) * reach,
    ],
  };
}

/** The jet burns a kart at p */
export function flameHits(
  trap: FlameTrap,
  t: number,
  p: Point2,
  lift = 0
): boolean {
  const jet = flameJet(trap, t);
  return (
    jet !== null &&
    lift < FLAME_CLEAR &&
    segmentDistance(p, jet.a, jet.b) <
      (trap.width ?? FLAME_WIDTH) / 2 + KART_HALF - 1
  );
}
