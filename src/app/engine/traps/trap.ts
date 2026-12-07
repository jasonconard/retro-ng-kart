/**
 * The traps of a circuit (lasers, crushers, electric plates): their settings and the
 * pure logic (timing from the race clock, collisions), tested on their own.
 *
 * Map pixels for the positions, world units (a kart is about 8 high) for the heights,
 * ms for the times. Every trap runs in a loop of `period` ms, shifted by `phase`: the
 * same race time gives the same state (fair, predictable).
 */
import type { CastleTrap } from "./castle-trap";

/** Beams shooting across a corridor, between two emitters in the walls */
export interface LaserTrap {
  type: "laser";
  /** The emitters (map pixels), wall to wall */
  a: [number, number];
  b: [number, number];
  /** Height of the (lowest) beam above the floor, default 3: a hop clears it */
  z?: number;
  period: number;
  /** How long it fires, from the start of the loop */
  on: number;
  phase?: number;
  /** Default green #39ff7a */
  color?: string;
  /** 1 to 3 beams (default 1): stacked (spacing 0) or side by side */
  beams?: number;
  /** Map pixels between side by side beams (0, default: stacked, a wall of beams) */
  spacing?: number;
  /** Side by side beams: each one fires this much later than the one before (a wave) */
  stagger?: number;
}

/** A heavy press dropping from the ceiling */
export interface CrusherTrap {
  type: "crusher";
  /** Middle and footprint (map pixels) */
  x: number;
  y: number;
  width: number;
  depth: number;
  /** Height of its bottom at rest above the floor, default 28 */
  top?: number;
  period: number;
  /** The slam is at the start of the loop */
  phase?: number;
  /** How long it stays down (default 500) */
  down?: number;
  /** Its metal, default #4a525c */
  color?: string;
}

/** An electric floor plate sparking now and then */
export interface ArcTrap {
  type: "arc";
  x: number;
  y: number;
  radius: number;
  period: number;
  on: number;
  phase?: number;
  /** Default cyan #6ad8ff */
  color?: string;
}

export type CircuitTrap = LaserTrap | CrusherTrap | ArcTrap | CastleTrap;

/** The emitters / the plate warn this long before firing (ms) */
export const LASER_WARN = 600;
export const ARC_WARN = 700;
/** A crusher's warning, its fall and its rise (ms) */
export const CRUSHER_WARN = 700;
export const CRUSHER_FALL = 140;
export const CRUSHER_RISE = 1300;
export const CRUSHER_DOWN = 500;
export const CRUSHER_TOP = 28;
export const LASER_Z = 3;
/** World units between stacked beams */
export const LASER_STACK = 4.5;
/** A kart is hit closer than this to a beam (map pixels) */
export const LASER_REACH = 4;
/** Beams higher than this pass over the karts */
export const KART_TOP = 9;
/** Beams this low are cleared by a hop */
export const HOP_CLEAR = 4.5;
/** Lower than this, a crusher squashes the karts under it; blocks them under that */
export const SQUASH_HEIGHT = 6;
export const BLOCK_HEIGHT = 9;

export type Point2 = readonly [number, number];

/** Time in the trap's loop, in [0, period) */
export function cycleTime(t: number, period: number, phase = 0): number {
  const p = Math.max(1, period);
  return (((t - phase) % p) + p) % p;
}

export interface FiringState {
  firing: boolean;
  /** 0..1 during the warning before firing (1: about to fire), else 0 */
  warning: number;
}

/** A beam (index: side by side beams, staggered) or a plate firing or warning */
export function firingState(
  t: number,
  period: number,
  on: number,
  phase = 0,
  warn = LASER_WARN
): FiringState {
  const c = cycleTime(t, period, phase);
  if (c < on) {
    return { firing: true, warning: 0 };
  }
  const left = period - c;
  return { firing: false, warning: left <= warn ? 1 - left / warn : 0 };
}

/** The phase of a laser's beam (side by side beams can be staggered) */
export function beamPhase(trap: LaserTrap, index: number): number {
  return (trap.phase ?? 0) + (trap.spacing ? (trap.stagger ?? 0) * index : 0);
}

export function laserState(trap: LaserTrap, t: number, index = 0): FiringState {
  return firingState(t, trap.period, trap.on, beamPhase(trap, index));
}

export type CrusherStage = "down" | "rising" | "up" | "warning" | "falling";

export interface CrusherState {
  stage: CrusherStage;
  /** Height of its bottom above the floor */
  height: number;
  /** 0..1 in the stage */
  progress: number;
}

/** Where a crusher is: down at the start of the loop, up, warning, falling */
export function crusherState(trap: CrusherTrap, t: number): CrusherState {
  const top = trap.top ?? CRUSHER_TOP;
  const period = Math.max(1, trap.period);
  const down = Math.min(trap.down ?? CRUSHER_DOWN, period * 0.4);
  const fall = Math.min(CRUSHER_FALL, period * 0.1);
  const warn = Math.min(CRUSHER_WARN, period * 0.25);
  // (a short loop: a quicker rise)
  const rise = Math.max(1, Math.min(CRUSHER_RISE, period - down - fall - warn));
  const c = cycleTime(t, period, trap.phase ?? 0);
  if (c < down) {
    return { stage: "down", height: 0, progress: c / down };
  }
  if (c < down + rise) {
    const p = (c - down) / rise;
    // (slowly at first)
    return { stage: "rising", height: top * p * p, progress: p };
  }
  const left = period - c;
  if (left <= fall) {
    const p = 1 - left / fall;
    // (faster and faster)
    return { stage: "falling", height: top * (1 - p * p), progress: p };
  }
  if (left <= fall + warn) {
    return {
      stage: "warning",
      height: top,
      progress: 1 - (left - fall) / warn,
    };
  }
  return { stage: "up", height: top, progress: 0 };
}

/** The beams of a laser: their ends (map pixels) and heights */
export function laserBeams(
  trap: LaserTrap
): { a: Point2; b: Point2; z: number }[] {
  const count = Math.max(1, Math.min(3, Math.round(trap.beams ?? 1)));
  const z = trap.z ?? LASER_Z;
  const spacing = trap.spacing ?? 0;
  const [ax, ay] = trap.a;
  const [bx, by] = trap.b;
  const length = Math.hypot(bx - ax, by - ay) || 1;
  // (across the beam: along the corridor)
  const nx = -(by - ay) / length;
  const ny = (bx - ax) / length;
  const beams: { a: Point2; b: Point2; z: number }[] = [];
  for (let i = 0; i < count; i++) {
    if (spacing > 0) {
      const o = (i - (count - 1) / 2) * spacing;
      beams.push({
        a: [ax + nx * o, ay + ny * o],
        b: [bx + nx * o, by + ny * o],
        z,
      });
    } else {
      beams.push({ a: [ax, ay], b: [bx, by], z: z + i * LASER_STACK });
    }
  }
  return beams;
}

/** Distance from p to the segment ab */
export function segmentDistance(p: Point2, a: Point2, b: Point2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t =
    l2 === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)
        );
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** The segments pq and ab cross */
export function segmentsCross(
  p: Point2,
  q: Point2,
  a: Point2,
  b: Point2
): boolean {
  const side = (o: Point2, u: Point2, v: Point2) =>
    (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]);
  const d1 = side(a, b, p);
  const d2 = side(a, b, q);
  const d3 = side(p, q, a);
  const d4 = side(p, q, b);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** A kart going from `from` to `to` this tick touches the beam */
export function touchesBeam(
  from: Point2,
  to: Point2,
  a: Point2,
  b: Point2,
  reach = LASER_REACH
): boolean {
  return segmentDistance(to, a, b) < reach || segmentsCross(from, to, a, b);
}

/**
 * A kart this high above the floor (`lift`), hopping or not, passes the beam at
 * height z: too high to touch it, over it in the air, or hopping over a low one
 */
export function clearsBeam(z: number, lift: number, hopping: boolean): boolean {
  return z > KART_TOP || lift > z - 1 || (hopping && z <= HOP_CLEAR);
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  depth: number;
}

/** p is in the rectangle (middle x, y), grown by margin */
export function inRect(p: Point2, rect: Rect, margin = 0): boolean {
  return (
    Math.abs(p[0] - rect.x) < rect.width / 2 + margin &&
    Math.abs(p[1] - rect.y) < rect.depth / 2 + margin
  );
}

/**
 * The nearest points just out of the rectangle (grown by margin), nearest first:
 * where a squashed kart is pushed out
 */
export function exitPoints(p: Point2, rect: Rect, margin: number): Point2[] {
  const left = rect.x - rect.width / 2 - margin;
  const right = rect.x + rect.width / 2 + margin;
  const up = rect.y - rect.depth / 2 - margin;
  const down = rect.y + rect.depth / 2 + margin;
  const exits: [number, Point2][] = [
    [p[0] - left, [left, p[1]]],
    [right - p[0], [right, p[1]]],
    [p[1] - up, [p[0], up]],
    [down - p[1], [p[0], down]],
  ];
  return exits.sort((m, n) => m[0] - n[0]).map(([, point]) => point);
}

/**
 * Along the ray from o (unit direction d), the distances where it gets in and out of
 * the rectangle (grown by margin), null: it misses it (or it is behind)
 */
export function rayRect(
  o: Point2,
  d: Point2,
  rect: Rect,
  margin = 0
): [number, number] | null {
  let near = -Infinity;
  let far = Infinity;
  const half = [rect.width / 2 + margin, rect.depth / 2 + margin];
  const middle = [rect.x, rect.y];
  for (let axis = 0; axis < 2; axis++) {
    const min = middle[axis] - half[axis];
    const max = middle[axis] + half[axis];
    if (Math.abs(d[axis]) < 1e-9) {
      if (o[axis] <= min || o[axis] >= max) {
        return null;
      }
      continue;
    }
    let t1 = (min - o[axis]) / d[axis];
    let t2 = (max - o[axis]) / d[axis];
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
    }
    near = Math.max(near, t1);
    far = Math.min(far, t2);
  }
  if (near > far || far < 0) {
    return null;
  }
  return [near, far];
}

/** Along the ray from o (unit direction d), the distance to the segment ab, or null */
export function raySegment(
  o: Point2,
  d: Point2,
  a: Point2,
  b: Point2
): number | null {
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  const denominator = d[0] * ey - d[1] * ex;
  if (Math.abs(denominator) < 1e-9) {
    return null;
  }
  const ax = a[0] - o[0];
  const ay = a[1] - o[1];
  const t = (ax * ey - ay * ex) / denominator;
  const u = (ax * d[1] - ay * d[0]) / denominator;
  return t >= 0 && u >= 0 && u <= 1 ? t : null;
}

/** Along the ray from o (unit direction d), in and out of the circle, or null */
export function rayCircle(
  o: Point2,
  d: Point2,
  center: Point2,
  radius: number
): [number, number] | null {
  const fx = o[0] - center[0];
  const fy = o[1] - center[1];
  const b = fx * d[0] + fy * d[1];
  const c = fx * fx + fy * fy - radius * radius;
  const delta = b * b - c;
  if (delta < 0) {
    return null;
  }
  const s = Math.sqrt(delta);
  const far = -b + s;
  return far < 0 ? null : [-b - s, far];
}

/** Is `danger(t)` true at some time of [from, to] (checked every `step` ms) */
export function dangerDuring(
  danger: (t: number) => boolean,
  from: number,
  to: number,
  step = 33
): boolean {
  for (let t = from; t < to; t += step) {
    if (danger(t)) {
      return true;
    }
  }
  return danger(to);
}
