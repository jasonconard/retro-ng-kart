import { MoveAction, Racer } from "../models/racer";
import { RacingLine } from "./racing-line";
import { Point } from "../models/point";

/** How far ahead on the racing line the AI aims (map pixels): base + per speed unit */
const LOOKAHEAD_BASE = 22;
const LOOKAHEAD_PER_SPEED = 14;
/** Below this angle (degrees) the AI goes straight */
const STEER_DEAD_ZONE = 2;
/** Above this angle the AI lifts off to turn tighter */
const BRAKE_ANGLE = 40;
/** Chasing a point (battles): lifts off above this angle, down to a quarter speed */
const TIGHT_ANGLE = 55;
const STUCK_SPEED = 0.15;
const STUCK_TICKS = 45;
const RECOVER_TICKS = 40;
/** Points of the line searched around the current one to follow the kart */
const SEARCH_WINDOW = 40;
/**
 * The offset only applies where the road is wider than this (map pixels), all the way
 * to the point aimed at: aiming ahead cuts the corners, the offset must not take the
 * kart over a wall's (a void's) tip on the inside of a turn
 */
const OFFSET_MIN_CLEARANCE = 16;

export type Actions = Partial<Record<MoveAction, boolean>>;

/**
 * Drives an AI kart along the racing line with the same controls as the player
 * (forward / backward / turn): same physics, no cheating.
 */
export function getAiActions(
  racer: Racer,
  line: RacingLine,
  topSpeed: number
): Actions {
  const ai = racer.ai;
  const points = line.points;
  const count = points.length;

  ai.lineIndex = findLineIndex(racer, line, ai.lineIndex);

  // Aim at a point ahead, further when going fast
  const lookahead =
    LOOKAHEAD_BASE + Math.abs(racer.speed) * LOOKAHEAD_PER_SPEED;
  let targetIndex = ai.lineIndex;
  let distance = 0;
  // (the road's narrowest on the way there)
  let clearance = line.clearance[targetIndex];
  while (distance < lookahead) {
    const next = (targetIndex + 1) % count;
    distance += Math.hypot(
      points[next].x - points[targetIndex].x,
      points[next].y - points[targetIndex].y
    );
    targetIndex = next;
    clearance = Math.min(clearance, line.clearance[targetIndex]);
  }

  return driveTowards(
    racer,
    offsetPoint(line, targetIndex, ai.offset, clearance),
    topSpeed
  );
}

/**
 * Drives an AI kart towards a point (the racing line's, a kart chased, an item box):
 * turns to it, lifts off in sharp turns, backs up when stuck against a wall.
 */
export function driveTowards(
  racer: Racer,
  target: Point,
  topSpeed: number,
  tightTurns = false
): Actions {
  const ai = racer.ai;
  const actions: Actions = {};
  // The karts head to (sin(rotation), cos(rotation))
  const targetAngle =
    (Math.atan2(target.x - racer.x, target.y - racer.y) * 180) / Math.PI;
  const diff = normalizeAngle(targetAngle - racer.rotation);

  if (ai.recoverTicks > 0) {
    // Stuck against a wall: back up turning the other way
    ai.recoverTicks--;
    actions[MoveAction.go_backward] = true;
    actions[diff > 0 ? MoveAction.turn_right : MoveAction.turn_left] = true;
    return actions;
  }

  // Turning left increases the rotation (see RacerService.rotate)
  if (diff > STEER_DEAD_ZONE) {
    actions[MoveAction.turn_left] = true;
  } else if (diff < -STEER_DEAD_ZONE) {
    actions[MoveAction.turn_right] = true;
  } else {
    actions[MoveAction.no_turn] = true;
  }

  const tooFast = racer.speed > topSpeed * ai.skill;
  // (tight turns: lifts off whenever the target is well to the side, so it turns
  // short instead of circling round it)
  const sharpTurn =
    Math.abs(diff) > (tightTurns ? TIGHT_ANGLE : BRAKE_ANGLE) &&
    racer.speed > (tightTurns ? topSpeed / 4 : topSpeed / 2);
  if (tooFast || sharpTurn) {
    actions[MoveAction.no_move] = true;
  } else {
    actions[MoveAction.go_forward] = true;
  }

  if (Math.abs(racer.speed) < STUCK_SPEED) {
    ai.stuckTicks++;
    if (ai.stuckTicks > STUCK_TICKS) {
      ai.stuckTicks = 0;
      ai.recoverTicks = RECOVER_TICKS;
    }
  } else {
    ai.stuckTicks = 0;
  }

  return actions;
}

/** Index of the line's point nearest to the kart, on the whole line. */
export function nearestLineIndex(racer: Racer, line: RacingLine): number {
  let best = 0;
  let bestDist = Infinity;
  line.points.forEach((point, index) => {
    const dist = (point.x - racer.x) ** 2 + (point.y - racer.y) ** 2;
    if (dist < bestDist) {
      best = index;
      bestDist = dist;
    }
  });
  return best;
}

/** Index of the line's point nearest to the kart, searched around the previous one. */
export function findLineIndex(
  racer: Racer,
  line: RacingLine,
  previous: number
): number {
  const points = line.points;
  const count = points.length;
  const nearest = (from: number, length: number) => {
    let best = from;
    let bestDist = Infinity;
    for (let i = 0; i < length; i++) {
      const index = (from + i + count) % count;
      const dist =
        (points[index].x - racer.x) ** 2 + (points[index].y - racer.y) ** 2;
      if (dist < bestDist) {
        best = index;
        bestDist = dist;
      }
    }
    return { index: best, dist: bestDist };
  };

  const local = nearest(previous - 5, SEARCH_WINDOW);
  // Lost (pushed away, wrong way): search the whole line
  return local.dist > 60 * 60 ? nearest(0, count).index : local.index;
}

/** The line's point shifted aside by `offset`, as far as the road (`clearance`) allows */
function offsetPoint(
  line: RacingLine,
  index: number,
  offset: number,
  clearance: number
) {
  const points = line.points;
  const count = points.length;
  const point = points[index];
  const next = points[(index + 1) % count];
  const length = Math.hypot(next.x - point.x, next.y - point.y) || 1;
  // Only where the road is wide enough
  const room = Math.max(0, clearance - OFFSET_MIN_CLEARANCE);
  const shift = Math.sign(offset) * Math.min(Math.abs(offset), room);
  return {
    x: point.x - ((next.y - point.y) / length) * shift,
    y: point.y + ((next.x - point.x) / length) * shift,
  };
}

/** In ]-180, 180] */
export function normalizeAngle(angle: number): number {
  return ((((angle + 180) % 360) + 360) % 360) - 180;
}
