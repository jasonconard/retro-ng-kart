/**
 * The traps of a circuit (lasers, crushers, electric plates, snowballs): their settings and the
 * pure logic (timing from the race clock, collisions), tested on their own.
 *
 * Map pixels for the positions, world units (a kart is about 8 high) for the heights,
 * ms for the times. Every trap runs in a loop of `period` ms, shifted by `phase`: the
 * same race time gives the same state (fair, predictable).
 */
import { spinShare } from "../race/talents";
import type { CastleTrap } from "./castle-trap";
import type { LavaTrap } from "./lava-trap";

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
  /** Its footprint turned on the map (degrees, from +x to +y), default 0 */
  angle?: number;
  /** The height (px) of the roadway it stands on (ArcTrap `level`); none: the ground's */
  level?: number;
  /** The side of its width (its own x) a rail runs along: nobody is pushed out there */
  rail?: 1 | -1;
  period: number;
  /** The slam is at the start of the loop */
  phase?: number;
  /** How long it stays down (default 500) */
  down?: number;
  /** Its metal, default #4a525c */
  color?: string;
  /**
   * Drawn as a robot arm (the robot factory's): its column standing beside the road,
   * `reach` px from the middle toward (dx, dy) (a unit vector), its arm sliding down
   * it with the hammer head; none: the press hanging from above
   */
  arm?: { dx: number; dy: number; reach: number };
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
  /**
   * Welding sparks (the robot factory's): a kart in them while they fire is slowed
   * down (its speed times this factor every step, ARC_SLOW_FLOOR of its top speed
   * at least), not spun out; none: the electric plate's hit
   */
  slow?: number;
  /**
   * The height (px) of the roadway it lies on (a deck in the air, le Vaisseau alien's):
   * the karts on another level aren't on it; none: the ground's there
   */
  level?: number;
}

/** An arc's `level`: a kart within this of it is on its roadway (px) */
export const ARC_LEVEL = 14;

/**
 * Spikes under a plate of the road (the archipelago's tracks): out for `on` ms every
 * `period`, they spin out the karts on them; a hop clears them (spikes.ts)
 */
export interface SpikesTrap {
  type: "spikes";
  /** Middle and footprint (map pixels), turned by `angle` (degrees, from +x to +y) */
  x: number;
  y: number;
  width: number;
  depth: number;
  angle?: number;
  /** The height (px) of the roadway they are on; none: the ground's there */
  level?: number;
  period: number;
  on: number;
  phase?: number;
}
/** They show their tips this long before coming out (ms); a kart this high clears them */
export const SPIKES_WARN = 700;
export const SPIKES_CLEAR = 4.5;

/**
 * A figure walking to and fro on a fixed line (the gala's waiters crossing the banquet
 * hall): from `a` to `b` and back in `period` ms, `pause` ms at each end; a soft
 * obstacle: a kart bumping into it is slowed down a little (WALKER_SLOW, once per
 * bump, no spin-out) and the figure staggers aside. Its place is the race clock's
 * (the same for everyone, the AIs' included)
 */
export interface WalkerTrap {
  type: "walker";
  a: [number, number];
  b: [number, number];
  period: number;
  /** Its rest at each end (ms, default 1 200) */
  pause?: number;
  phase?: number;
  /** Its bump radius (map pixels, default 6) */
  radius?: number;
  /** Its figure (TrapHost.figure: the island's model), default "waiter" */
  figure?: string;
}

export type CircuitTrap =
  | LaserTrap
  | CrusherTrap
  | ArcTrap
  | SnowballTrap
  | CastleTrap
  | LavaTrap
  | WalkerTrap
  | SpikesTrap;

/** The emitters / the plate warn this long before firing (ms) */
export const LASER_WARN = 600;
export const ARC_WARN = 700;
/** Welding sparks slow a kart down to this share of its speed at most */
export const ARC_SLOW_FLOOR = 0.45;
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

// ---- A kart hit ----

/** A kart hit by the circuit (a trap, a lava bomb) spins out this long (ms) */
export const HIT_SPIN = 1100;
/** ...then is safe this long (ms: it blinks) */
export const HIT_SAFE = 1500;
/** ...its speed kept (share) */
export const HIT_SPEED = 0.25;

/** What a hit changes on a kart */
export interface HitKart {
  fallStart: number;
  spinUntil: number;
  safeUntil: number;
  accelerationLevel: number;
  /** Its driver (Punk Fox gets over it sooner: race/talents.ts) */
  driver?: { id?: string } | null;
}

/**
 * The kart spins out (no control for `spin` ms, slowed), unless it is falling or still
 * safe after a hit: true if hit. The races' (no objects) and the hub's.
 */
export function spinKart(
  racer: HitKart,
  now: number,
  spin = HIT_SPIN
): boolean {
  if (racer.fallStart >= 0 || racer.safeUntil > now) {
    return false;
  }
  racer.spinUntil = now + spin * spinShare(racer);
  racer.safeUntil = racer.spinUntil + HIT_SAFE;
  racer.accelerationLevel *= HIT_SPEED;
  return true;
}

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

/** A rectangle turned on the map (degrees, from +x to +y) */
type Turned = Rect & { angle?: number };

/** A way (dx, dy) as the turned rectangle sees it, its sides along the axes */
export function wayInto(d: Point2, { angle = 0 }: Turned): Point2 {
  if (!angle) {
    return d;
  }
  const a = (angle * Math.PI) / 180;
  const [sin, cos] = [Math.sin(a), Math.cos(a)];
  return [d[0] * cos + d[1] * sin, d[1] * cos - d[0] * sin];
}

/** A point as the turned rectangle sees it (its middle where it is) */
export function turnedInto(p: Point2, rect: Turned): Point2 {
  const [dx, dy] = wayInto([p[0] - rect.x, p[1] - rect.y], rect);
  return [rect.x + dx, rect.y + dy];
}

/** ...and back on the map */
export function turnedBack(p: Point2, rect: Turned): Point2 {
  return turnedInto(p, { ...rect, angle: -(rect.angle ?? 0) });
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

// ---- Snowballs ----

/**
 * Snowballs rolling down a slope: one leaves (x, y) every `period` ms (give or take
 * `jitter`, the same each race), its way (dx, dy) at first (default: down the slope),
 * then down the relief, faster on the steep, growing as it rolls (from `radius` to
 * `maxRadius`, world units); it bursts against a wall or a solid prop, where the slope
 * flattens out (it slows down), past `reach` map pixels or on a kart (spun out)
 */
export interface SnowballTrap {
  type: "snowball";
  x: number;
  y: number;
  dx?: number;
  dy?: number;
  period: number;
  jitter?: number;
  phase?: number;
  radius?: number;
  maxRadius?: number;
  reach?: number;
}

export interface Snowball {
  x: number;
  y: number;
  /** Map pixels per tick */
  vx: number;
  vy: number;
  /** Map pixels rolled, its radius (world units), how far it has turned (radians) */
  rolled: number;
  radius: number;
  spin: number;
}

/** How a snowball ends: against a wall, where the slope flattens out, too far */
export type SnowballEnd = "wall" | "flat" | "reach";

export const SNOWBALL_RADIUS = 2.5;
export const SNOWBALL_MAX_RADIUS = 9;
/** Radius gained per map pixel rolled */
export const SNOWBALL_GROWTH = 0.014;
export const SNOWBALL_REACH = 700;
/** Speed at the start, at most (map pixels per tick) */
export const SNOWBALL_START_SPEED = 0.9;
export const SNOWBALL_MAX_SPEED = 3.2;
/** Speed gained per tick per unit of slope (map pixels per tick), kept per tick */
export const SNOWBALL_GRAVITY = 0.14;
export const SNOWBALL_FRICTION = 0.994;
/** Slower than this once it has rolled SNOWBALL_SETTLE: it has stopped going down */
export const SNOWBALL_STOP = 0.45;
export const SNOWBALL_SETTLE = 50;
/** Rolling at once from one trap at most */
export const SNOWBALL_MAX_ACTIVE = 3;
/** A kart's half size against a snowball (map pixels) */
export const SNOWBALL_KART = 3;

/** A deterministic hash of a launch's number: 0..1 */
function launchHash(k: number): number {
  let h = Math.imul(k ^ 0x9e_37_79_b9, 0x85_eb_ca_6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2_b2_ae_35);
  h ^= h >>> 16;
  return (h >>> 0) / 4_294_967_296;
}

/** Race time of the k-th snowball's launch (k from 0) */
export function snowballLaunch(trap: SnowballTrap, k: number): number {
  const jitter = trap.jitter ?? 0;
  return (trap.phase ?? 0) + k * trap.period + jitter * (launchHash(k) * 2 - 1);
}

/** The snowballs launched after race time t0, up to t1 (their numbers) */
export function snowballsLaunched(
  trap: SnowballTrap,
  t0: number,
  t1: number
): number[] {
  const jitter = trap.jitter ?? 0;
  const phase = trap.phase ?? 0;
  const period = Math.max(1, trap.period);
  const first = Math.max(0, Math.floor((t0 - phase - jitter) / period));
  const last = Math.ceil((t1 - phase + jitter) / period);
  const out: number[] = [];
  for (let k = first; k <= last; k++) {
    const at = snowballLaunch(trap, k);
    if (at > t0 && at <= t1) {
      out.push(k);
    }
  }
  return out;
}

/** The ground's slope at (x, y): its height's rise per map pixel along x and y */
export function slopeAt(
  heightAt: (x: number, y: number) => number,
  x: number,
  y: number
): Point2 {
  const d = 3;
  return [
    (heightAt(x + d, y) - heightAt(x - d, y)) / (2 * d),
    (heightAt(x, y + d) - heightAt(x, y - d)) / (2 * d),
  ];
}

/** A snowball leaving its trap: its way given, or down the slope */
export function launchSnowball(
  trap: SnowballTrap,
  heightAt: (x: number, y: number) => number
): Snowball {
  let [dx, dy] = [trap.dx ?? 0, trap.dy ?? 0];
  if (!dx && !dy) {
    const [gx, gy] = slopeAt(heightAt, trap.x, trap.y);
    [dx, dy] = [-gx, -gy];
  }
  const length = Math.hypot(dx, dy) || 1;
  return {
    x: trap.x,
    y: trap.y,
    vx: (dx / length) * SNOWBALL_START_SPEED,
    vy: (dy / length) * SNOWBALL_START_SPEED,
    rolled: 0,
    radius: trap.radius ?? SNOWBALL_RADIUS,
    spin: 0,
  };
}

/**
 * One tick of a snowball: pulled down the slope, rolling on, growing; how it ends if
 * it does (it is not moved into a wall)
 */
export function rollSnowball(
  ball: Snowball,
  trap: SnowballTrap,
  heightAt: (x: number, y: number) => number,
  isWall: (x: number, y: number) => boolean
): SnowballEnd | null {
  const [gx, gy] = slopeAt(heightAt, ball.x, ball.y);
  ball.vx = (ball.vx - gx * SNOWBALL_GRAVITY) * SNOWBALL_FRICTION;
  ball.vy = (ball.vy - gy * SNOWBALL_GRAVITY) * SNOWBALL_FRICTION;
  let speed = Math.hypot(ball.vx, ball.vy);
  if (speed > SNOWBALL_MAX_SPEED) {
    ball.vx *= SNOWBALL_MAX_SPEED / speed;
    ball.vy *= SNOWBALL_MAX_SPEED / speed;
    speed = SNOWBALL_MAX_SPEED;
  }
  if (speed > 0) {
    // (its front, half its radius ahead: the wall reached)
    const ahead = speed + ball.radius * 0.5;
    const fx = ball.x + (ball.vx / speed) * ahead;
    const fy = ball.y + (ball.vy / speed) * ahead;
    if (isWall(fx, fy)) {
      return "wall";
    }
  }
  ball.x += ball.vx;
  ball.y += ball.vy;
  ball.rolled += speed;
  ball.radius = Math.min(
    trap.maxRadius ?? SNOWBALL_MAX_RADIUS,
    (trap.radius ?? SNOWBALL_RADIUS) + SNOWBALL_GROWTH * ball.rolled
  );
  ball.spin += speed / ball.radius;
  if (ball.rolled > (trap.reach ?? SNOWBALL_REACH)) {
    return "reach";
  }
  if (ball.rolled > SNOWBALL_SETTLE && speed < SNOWBALL_STOP) {
    return "flat";
  }
  return null;
}

/** The snowball runs into a kart at (x, y), `lift` over the ground (jumping over it) */
export function snowballHits(
  ball: Snowball,
  x: number,
  y: number,
  lift: number
): boolean {
  return (
    Math.hypot(ball.x - x, ball.y - y) <= ball.radius + SNOWBALL_KART &&
    lift < ball.radius * 1.6
  );
}

// ---- A walker ----

/** A walker's default rest at each end (ms), bump radius (map pixels) */
export const WALKER_PAUSE = 1200;
export const WALKER_RADIUS = 4;
/** A kart bumping into a walker keeps this share of its speed (once per bump) */
export const WALKER_SLOW = 0.7;
/** A bumped walker staggers this long (ms) */
export const WALKER_STAGGER = 900;

export interface WalkerState {
  x: number;
  y: number;
  /** Its heading (the map's (dx, dy) it walks along, unit) */
  dx: number;
  dy: number;
  /** Walking (false: resting at an end, turning round) */
  moving: boolean;
}

/** Where a walker is at the race time t (ms): out to b, rest, back to a, rest */
export function walkerState(trap: WalkerTrap, t: number): WalkerState {
  const period = Math.max(1, trap.period);
  const pause = Math.min(trap.pause ?? WALKER_PAUSE, period * 0.4);
  const walk = (period - 2 * pause) / 2;
  const c = cycleTime(t, period, trap.phase ?? 0);
  const [ax, ay] = trap.a;
  const [bx, by] = trap.b;
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const ux = (bx - ax) / length;
  const uy = (by - ay) / length;
  // (eased at both ends: it sets off and slows down)
  const ease = (p: number) => p * p * (3 - 2 * p);
  if (c < walk) {
    const p = ease(c / walk);
    return {
      x: ax + (bx - ax) * p,
      y: ay + (by - ay) * p,
      dx: ux,
      dy: uy,
      moving: true,
    };
  }
  if (c < walk + pause) {
    return { x: bx, y: by, dx: -ux, dy: -uy, moving: false };
  }
  if (c < 2 * walk + pause) {
    const p = ease((c - walk - pause) / walk);
    return {
      x: bx + (ax - bx) * p,
      y: by + (ay - by) * p,
      dx: -ux,
      dy: -uy,
      moving: true,
    };
  }
  return { x: ax, y: ay, dx: ux, dy: uy, moving: false };
}
