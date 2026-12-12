import {
  COUNTER_DRIFT_BASE_RATIO,
  COUNTER_DRIFT_TRACTION_RATIO,
  DRIFT_BASE_RATIO,
  DRIFT_TRACTION_RATIO,
  ROTATION_BASE_RATIO,
  ROTATION_HAND_BASE_RATIO,
  ROTATION_HANDLING_RATIO,
  ROTATION_SPEED_RATIO,
  Racer,
} from "../models/racer";
import { BRAKE } from "../services/driver.service";
import { RacingLine, seenFrom } from "./racing-line";

/**
 * What the AIs know of the road ahead: the racing line's bends, and from them the
 * speed a kart can hold at each point of the line (by its handling: a kart turns less
 * the faster it goes, see RacerService.getRotationPerFrame), brought down before each
 * bend so that it has the room to brake to it.
 */

/**
 * The bend at a point is measured between the chords to the points this far behind
 * and ahead (map px): the line's path is made of small cells' steps, smoothed
 */
const BEND_CHORD = 24;
/** Under this bend (rad per px: a circle of 1 / it px), the line is straight */
const CORNER_BEND = 1 / 260;
/** A corner goes on through a straighter stretch this short (map px) */
const CORNER_GAP = 14;
/**
 * The karts do not drive the line itself: aiming ahead they cut its bends, and the
 * road has room on its sides. The bend they really have to turn: the line's by this
 * (tuned on the bench, ai-bench.spec.ts)
 */
const BEND_DRIVEN = 0.62;
/** (the other way round: a bend driven, as a bend of the line) */
const BEND_DRIVEN_BACK = 1 / BEND_DRIVEN;
/** Share of the brakes' strength the plan counts on (the rest: a margin) */
const BRAKE_SHARE = 0.7;
/** A kart never plans under this speed (map px per tick): it always gets round */
const MIN_CORNER_SPEED = 0.55;

/** The racing line's shape */
export interface LineShape {
  /** Distance from each point to the next one (map px) */
  steps: Float32Array;
  /** Signed bend at each point (rad per px): > 0 turns left (the rotation grows) */
  bends: Float32Array;
  /** In a corner: its side (1 left, -1 right), 0 on a straight */
  sides: Int8Array;
  /** In a corner: the index of its first point (-1 on a straight) */
  corners: Int32Array;
  /** In a corner: the length of it left from this point (map px) */
  cornerLeft: Float32Array;
  /** Distance from each point to the next corner (0 in one; map px) */
  toCorner: Float32Array;
  length: number;
}

const shapes = new WeakMap<RacingLine, LineShape>();
const plans = new WeakMap<RacingLine, Map<string, Float32Array>>();

const angleBetween = (ax: number, ay: number, bx: number, by: number) =>
  // (the karts' rotation is atan2(x, y): turning left makes it grow)
  Math.atan2(ax * by - ay * bx, ax * bx + ay * by);

/** The line's shape (computed once per line) */
export function lineShape(line: RacingLine): LineShape {
  let shape = shapes.get(line);
  if (shape) {
    return shape;
  }
  const points = line.points;
  const count = points.length;
  const steps = new Float32Array(count);
  let length = 0;
  for (let i = 0; i < count; i++) {
    // (across a seam: the step as the line goes on, not the kart's move there)
    const next = seenFrom(line, (i + 1) % count, i);
    steps[i] = Math.hypot(next.x - points[i].x, next.y - points[i].y);
    length += steps[i];
  }
  const chord = Math.min(BEND_CHORD, length / 4);
  const bends = new Float32Array(count);
  for (let i = 0; i < count && count > 2; i++) {
    let ahead = i;
    for (let d = 0; d < chord; ahead = (ahead + 1) % count) {
      d += steps[ahead];
    }
    let behind = i;
    for (let d = 0; d < chord;) {
      behind = (behind + count - 1) % count;
      d += steps[behind];
    }
    const a = seenFrom(line, behind, i);
    const b = points[i];
    const c = seenFrom(line, ahead, i);
    // (the chords' angle over the way between their middles)
    const turn = angleBetween(b.x - a.x, b.y - a.y, c.x - b.x, c.y - b.y);
    const way =
      (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y)) / 2;
    bends[i] = -turn / (way || 1);
  }

  // The corners: runs of points bent the same way (short straighter gaps bridged)
  const sides = new Int8Array(count);
  for (let i = 0; i < count; i++) {
    if (Math.abs(bends[i]) >= CORNER_BEND) {
      sides[i] = bends[i] > 0 ? 1 : -1;
    }
  }
  for (let i = 0; i < count; i++) {
    if (sides[i] === 0 || sides[(i + 1) % count] !== 0) {
      continue;
    }
    let gap = 0;
    let j = (i + 1) % count;
    while (sides[j] === 0 && gap < CORNER_GAP && j !== i) {
      gap += steps[j];
      j = (j + 1) % count;
    }
    if (sides[j] === sides[i] && gap < CORNER_GAP) {
      for (let k = (i + 1) % count; k !== j; k = (k + 1) % count) {
        sides[k] = sides[i];
      }
    }
  }
  const cornerLeft = new Float32Array(count);
  const toCorner = new Float32Array(count);
  // (backwards, twice round: the loop's seam)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = count - 1; i >= 0; i--) {
      const next = (i + 1) % count;
      cornerLeft[i] =
        sides[i] === 0
          ? 0
          : steps[i] + (sides[next] === sides[i] ? cornerLeft[next] : 0);
      toCorner[i] =
        sides[i] === 0 ? Math.min(length, steps[i] + toCorner[next]) : 0;
    }
  }
  const corners = new Int32Array(count).fill(-1);
  // (forwards, twice round: a corner over the loop's seam keeps one index)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < count; i++) {
      const before = (i + count - 1) % count;
      if (sides[i] !== 0) {
        corners[i] =
          sides[before] === sides[i] && corners[before] >= 0
            ? corners[before]
            : i;
      }
    }
  }
  shape = { steps, bends, sides, corners, cornerLeft, toCorner, length };
  shapes.set(line, shape);
  return shape;
}

/** A kart's turning (degrees per tick at no speed), by its handling stat */
export function turnRate(racer: Racer): number {
  return (
    ROTATION_HAND_BASE_RATIO +
    (racer.driver?.stats?.handling ?? 3) / ROTATION_HANDLING_RATIO
  );
}

/** How much tighter a kart turns in a drift, by its traction stat */
export function driftGain(racer: Racer): number {
  return (
    DRIFT_BASE_RATIO +
    (racer.driver?.stats?.traction ?? 3) / DRIFT_TRACTION_RATIO
  );
}

/**
 * The least bend (rad per px) a kart drifting at `speed` (map px per tick) makes: it
 * goes on turning to the drift's side even steered the other way (RacerService.rotate)
 */
export function driftFloor(racer: Racer, speed: number): number {
  const counter =
    COUNTER_DRIFT_BASE_RATIO +
    (racer.driver?.stats?.traction ?? 3) / COUNTER_DRIFT_TRACTION_RATIO;
  const turn =
    turnRate(racer) *
    counter *
    Math.max(0, ROTATION_BASE_RATIO - speed / ROTATION_SPEED_RATIO);
  return ((turn * Math.PI) / 180 / Math.max(speed, 0.1)) * BEND_DRIVEN_BACK;
}

/**
 * The fastest a kart turning `rate` (degrees per tick at no speed) goes round a bend
 * (rad per px): its rotation per tick, rate x (BASE - speed / RATIO), must make the
 * bend at that speed
 */
export function cornerSpeed(bend: number, rate: number): number {
  const turn = (rate * Math.PI) / 180;
  return (
    (ROTATION_BASE_RATIO * turn) /
    (Math.abs(bend) + turn / ROTATION_SPEED_RATIO)
  );
}

/**
 * The speed (map px per tick) a kart may have at each point of the line: what its
 * turning allows in the bends (times `gain`: a drift turns tighter; `care` < 1: a
 * careful driver takes them slower), and before them what its brakes need
 */
export function speedPlan(
  line: RacingLine,
  racer: Racer,
  gain = 1,
  care = 1
): Float32Array {
  const rate = turnRate(racer) * gain;
  const brake = (BRAKE / (racer.difficulty || 150)) * BRAKE_SHARE;
  const key = `${rate.toFixed(3)}|${brake.toFixed(4)}|${care.toFixed(2)}`;
  let byKart = plans.get(line);
  if (!byKart) {
    byKart = new Map();
    plans.set(line, byKart);
  }
  let plan = byKart.get(key);
  if (plan) {
    return plan;
  }
  const shape = lineShape(line);
  const count = line.points.length;
  plan = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    plan[i] = Math.max(
      MIN_CORNER_SPEED,
      cornerSpeed(shape.bends[i] * BEND_DRIVEN, rate) * care
    );
  }
  // Braking: no faster than what can be slowed down to the next point's speed
  for (let pass = 0; pass < 2; pass++) {
    for (let i = count - 1; i >= 0; i--) {
      const next = plan[(i + 1) % count];
      plan[i] = Math.min(
        plan[i],
        Math.sqrt(next * next + 2 * brake * shape.steps[i])
      );
    }
  }
  byKart.set(key, plan);
  return plan;
}
