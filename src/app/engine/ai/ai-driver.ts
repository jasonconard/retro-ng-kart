import {
  DRIFT_BLUE_TIME,
  DRIFT_MIN_SPEED,
  DRIFT_RED_TIME,
  DRIFT_TURBOS,
  DriveActions,
  DriftFire,
  JUMP_DURATION,
  MoveAction,
  Racer,
  RacerStatus,
} from "../models/racer";
import { Difficulty } from "../models/rules";
import { driftCharge } from "../race/talents";
import { BRAKE_TURN_SPEED } from "../services/driver.service";
import { RacingLine, seenFrom } from "./racing-line";
import { Point } from "../models/point";
import {
  LineShape,
  driftFloor,
  driftGain,
  lineShape,
  speedPlan,
} from "./speed-plan";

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
 * On a line with levels (`heights`): a point further than this (px) from the kart's
 * height is on another level of the track
 */
const LINE_LEVELS = 40;
/**
 * The offset only applies where the road is wider than this (map pixels), all the way
 * to the point aimed at: aiming ahead cuts the corners, the offset must not take the
 * kart over a wall's (a void's) tip on the inside of a turn
 */
const OFFSET_MIN_CLEARANCE = 16;

export type Actions = DriveActions;

/**
 * The speed: over what the road ahead allows (speed-plan.ts) by this share, the AI
 * brakes; just over it, it lifts off; under it, it accelerates
 */
const BRAKE_OVER = 1.05;
/** Not on the brakes under this speed (map px per tick): the kart would back up */
const BRAKE_MIN_SPEED = 0.35;
/**
 * The target this far to the side (degrees): both pedals, the kart turns tighter
 * (RacerService: BRAKE_TURN_RATIO) and holds its speed down
 */
const BOTH_PEDALS_ANGLE = 24;
/** A careful driver (a low skill) takes the bends slower: the share by its skill */
const CARE_BASE = 0.5;
/**
 * Drifts. Share of the corners drifted by engine class (none in 50cc: the AIs stay
 * easy to beat; all of them in 200cc), times the driver's skill (DRIFT_SKILL_FROM: no
 * drift, 1: all of them)
 */
const DRIFT_SHARE: Record<number, number> = {
  [Difficulty.cc50]: 0,
  [Difficulty.cc100]: 0.3,
  [Difficulty.cc150]: 0.65,
  [Difficulty.cc200]: 1,
};
const DRIFT_SKILL_FROM = 0.8;
/** A physics tick (ms): the game's step */
const TICK = 1000 / 60;
/** The hop before a drift (ticks), and the ticks the drift is waited for after it */
const HOP_TICKS = Math.ceil(JUMP_DURATION / TICK);
const DRIFT_WAIT_TICKS = HOP_TICKS + 6;
/**
 * A corner is drifted if the kart stays in it about this long (ticks: the time of a
 * mini-turbo, less what can be held on the way out), on a road this wide at least
 * (map px to the wall)
 */
const DRIFT_CORNER_TICKS = 36;
const DRIFT_CLEARANCE = 12;
/** Out of the corner, the drift is held on this long at most (ms) to get its sparks */
const DRIFT_HOLD_ON = 450;
/**
 * Begun with the target this far to the corner's side (degrees), where the line bends
 * this many times more than a drift's least turning (it always turns to its side:
 * too early, the kart would cut into the inside wall)
 */
const DRIFT_START_ANGLE = 6;
const DRIFT_START_BEND = 1.5;
/** Let go when the target is this far on the other side (degrees): over-turned */
const DRIFT_RELEASE_ANGLE = 9;
/** In a drift, the speed the tighter turning allows: this share of its gain counted */
const DRIFT_PLAN_SHARE = 0.6;
/**
 * A mini-turbo is only taken if the boosted speed fits the road ahead (this share of
 * the plan: the brakes are stronger with a boost); else the drift is dropped
 */
const TURBO_ROOM = 1.2;
/** A wall hit this much sideways of the target (degrees): backs away from it (ticks) */
const HIT_ANGLE = 50;
const HIT_BACK_TICKS = 16;
/**
 * After a wall: back to the line first, aiming this close ahead on it (map px; the way
 * to the point usually aimed at may be through the wall's corner), for this long
 * (ticks) or until this near the line (map px)
 */
const REJOIN_TICKS = 90;
const REJOIN_LOOKAHEAD = 8;
const REJOIN_NEAR = 6;

/**
 * Drives an AI kart along the racing line with the same controls as the player
 * (forward / backward / both pedals / turn / hop and drift): same physics, no
 * cheating. It aims at a point ahead on the line (further when going fast), brakes
 * before the bends to the speed its handling allows there (speed-plan.ts), uses both
 * pedals to turn tighter, drifts through the long corners up to the mini-turbo.
 */
export function getAiActions(
  racer: Racer,
  line: RacingLine,
  topSpeed: number
): Actions {
  if (!line.grown) {
    return lineActions(racer, line, topSpeed);
  }
  // (a miniature track: the kart lent its place and speed there, then given its own back)
  const { unit, line: grown } = line.grown;
  const { x, y, speed } = racer;
  racer.x = x / unit;
  racer.y = y / unit;
  racer.speed = speed / unit;
  try {
    return lineActions(racer, grown, topSpeed / unit);
  } finally {
    racer.x = x;
    racer.y = y;
    racer.speed = speed;
  }
}

function lineActions(
  racer: Racer,
  line: RacingLine,
  topSpeed: number
): Actions {
  const ai = racer.ai;
  const points = line.points;
  const count = points.length;

  ai.lineIndex = findLineIndex(racer, line, ai.lineIndex);

  // After a wall: back to the line first
  const nearest = points[ai.lineIndex];
  if (racer.againstWall) {
    ai.rejoinTicks = REJOIN_TICKS;
  } else if (
    ai.rejoinTicks > 0 &&
    Math.hypot(nearest.x - racer.x, nearest.y - racer.y) < REJOIN_NEAR
  ) {
    ai.rejoinTicks = 0;
  }
  const rejoin = ai.rejoinTicks > 0;
  if (rejoin) {
    ai.rejoinTicks--;
  }

  // Aim at a point ahead, further when going fast
  const lookahead = rejoin
    ? REJOIN_LOOKAHEAD
    : LOOKAHEAD_BASE + Math.abs(racer.speed) * LOOKAHEAD_PER_SPEED;
  let targetIndex = ai.lineIndex;
  let distance = 0;
  // (the road's narrowest on the way there: its walls, its lawns)
  const widths = line.roadClearance ?? line.clearance;
  let clearance = widths[targetIndex];
  while (distance < lookahead) {
    const next = (targetIndex + 1) % count;
    // (across a seam: the step as the line goes on, not the kart's move there)
    const ahead = seenFrom(line, next, targetIndex);
    distance += Math.hypot(
      ahead.x - points[targetIndex].x,
      ahead.y - points[targetIndex].y
    );
    targetIndex = next;
    clearance = Math.min(clearance, widths[targetIndex]);
  }
  // (a belt's fast lane picked: its shift as asked, the deck wide enough)
  let target =
    ai.lane === undefined
      ? offsetPoint(line, targetIndex, rejoin ? 0 : ai.offset, clearance)
      : offsetPoint(line, targetIndex, ai.lane, Infinity);
  if (line.seams?.length) {
    // (past a seam ahead: where the line leads from here, before the kart is moved)
    const seen = seenFrom(line, targetIndex, ai.lineIndex);
    target = {
      x: target.x + seen.x - points[targetIndex].x,
      y: target.y + seen.y - points[targetIndex].y,
    };
  }
  const targetAngle =
    (Math.atan2(target.x - racer.x, target.y - racer.y) * 180) / Math.PI;
  const diff = normalizeAngle(targetAngle - racer.rotation);

  // A wall hit head-on, the road well to the side: backs away turning to the road
  // (the karts turn the same way backing up: RacerService.rotate)
  if (racer.againstWall && Math.abs(diff) > HIT_ANGLE && !ai.recoverTicks) {
    ai.hitTicks = HIT_BACK_TICKS;
  }
  if (ai.recoverTicks > 0 || ai.hitTicks > 0) {
    ai.drift = 0;
    if (ai.recoverTicks > 0) {
      ai.recoverTicks--;
    } else {
      ai.hitTicks--;
    }
    return {
      [MoveAction.go_backward]: true,
      [diff > 0 ? MoveAction.turn_left : MoveAction.turn_right]: true,
    };
  }
  trackStuck(racer);

  const actions: Actions = {};
  const shape = lineShape(line);
  const drifting = racer.status === RacerStatus.drifting;
  const { steer, drop } = driftSteer(racer, line, shape, diff, topSpeed);
  // Turning left increases the rotation (see RacerService.rotate)
  if (steer > 0) {
    actions[MoveAction.turn_left] = true;
  } else if (steer < 0) {
    actions[MoveAction.turn_right] = true;
  } else {
    actions[MoveAction.no_turn] = true;
  }
  if (ai.drift || drop) {
    actions[MoveAction.jump] = true;
  }
  if (drop) {
    // (lifting off with the key still down: the drift ends without its boost)
    actions[MoveAction.no_move] = true;
    return actions;
  }

  // The speed the road allows here (and at the next point: the kart is on its way)
  const care = CARE_BASE + (1 - CARE_BASE) * Math.min(1.1, ai.skill);
  const plan = speedPlan(
    line,
    racer,
    drifting ? driftPlanGain(racer) : 1,
    care
  );
  // (its own mini-turbo goes over its top speed: not held back on a clear road)
  // (the objects that run over it too: the rainbow flower, the comet, the elek ball)
  const clock = performance.now();
  const turbo =
    racer.turboUntil > clock ||
    racer.rainbowUntil > clock ||
    racer.cometUntil > clock ||
    racer.elekUntil > clock
      ? racer.bonus || 1
      : 1;
  const bend = Math.min(plan[ai.lineIndex], plan[(ai.lineIndex + 1) % count]);
  // (its own pace: over it, it only lifts off; a belt's fast lane carrying it over)
  const allowed = Math.min(
    bend,
    topSpeed * ai.skill * Math.max(1, turbo) * Math.max(1, racer.belt ?? 1)
  );
  const speed = racer.speed;
  const sharp = Math.abs(diff) > BRAKE_ANGLE && speed > topSpeed / 2;
  if (speed > bend * BRAKE_OVER && speed > BRAKE_MIN_SPEED) {
    actions[MoveAction.go_backward] = true;
  } else if (speed > allowed || sharp) {
    // (lifting off ends a drift: in one, both pedals hold the speed down)
    if (ai.drift || Math.abs(diff) > BOTH_PEDALS_ANGLE) {
      actions[MoveAction.brake_turn] = true;
    } else {
      actions[MoveAction.no_move] = true;
    }
  } else if (
    Math.abs(diff) > BOTH_PEDALS_ANGLE &&
    speed > topSpeed * BRAKE_TURN_SPEED * 0.6
  ) {
    actions[MoveAction.brake_turn] = true;
  } else {
    actions[MoveAction.go_forward] = true;
  }
  return actions;
}

/** A drift's plan: part of its tighter turning counted on */
function driftPlanGain(racer: Racer): number {
  return 1 + Math.max(0, driftGain(racer) - 1) * DRIFT_PLAN_SHARE;
}

/**
 * The steering (1 left, -1 right, 0 straight) to the target `diff` degrees aside,
 * and the drifts (`ai.drift`: the jump key held): begun with a hop at the entry of a
 * long corner, steered in or countered to follow the line, let go on the way out for
 * its mini-turbo; `drop`: let go without the boost (no room for it ahead)
 */
function driftSteer(
  racer: Racer,
  line: RacingLine,
  shape: LineShape,
  diff: number,
  topSpeed: number
): { steer: number; drop?: boolean } {
  const ai = racer.ai;
  const count = line.points.length;
  const plain = {
    steer: Math.abs(diff) > STEER_DEAD_ZONE ? Math.sign(diff) : 0,
  };
  const speed = racer.speed;
  // (where the kart will be when the hop ends)
  let ahead = ai.lineIndex;
  for (let d = 0; d < speed * HOP_TICKS; ahead = (ahead + 1) % count) {
    d += shape.steps[ahead] || 1;
  }

  if (!ai.drift) {
    const side = shape.sides[ahead];
    const corner = shape.corners[ahead];
    const share =
      (DRIFT_SHARE[racer.difficulty] ?? 0) *
      Math.min(
        1,
        Math.max(0, (ai.skill - DRIFT_SKILL_FROM) / (1 - DRIFT_SKILL_FROM))
      );
    if (side === 0 || corner === ai.corner || share <= 0) {
      return plain;
    }
    // (its speed through the corner: the plan's there, the drift's)
    const pace = Math.min(
      topSpeed,
      speedPlan(line, racer, driftPlanGain(racer))[ahead]
    );
    const ticks = shape.cornerLeft[ahead] / Math.max(pace, 0.5);
    if (
      ticks < DRIFT_CORNER_TICKS ||
      line.clearance[ahead] < DRIFT_CLEARANCE ||
      diff * side < DRIFT_START_ANGLE ||
      Math.abs(shape.bends[ahead]) <
        driftFloor(racer, speed) * DRIFT_START_BEND ||
      ai.rejoinTicks > 0 ||
      speed < DRIFT_MIN_SPEED * 1.5 ||
      racer.status !== RacerStatus.normal ||
      racer.airborne ||
      racer.canJump === false ||
      racer.againstWall ||
      (racer.bonus || 1) > 1
    ) {
      return plain;
    }
    // One roll per corner: drifted or not, by the engine class and the skill
    ai.corner = corner;
    if (roll(racer) >= share) {
      return plain;
    }
    ai.drift = side;
    ai.driftTicks = 0;
    return { steer: side };
  }

  const side = ai.drift;
  ai.driftTicks = (ai.driftTicks ?? 0) + 1;
  if (racer.status !== RacerStatus.drifting) {
    // The hop: turned into the corner (the drift starts as it lands, turning)
    if (ai.driftTicks > DRIFT_WAIT_TICKS || racer.againstWall) {
      ai.drift = 0;
      return plain;
    }
    return { steer: side };
  }
  const into = diff * side;
  const held = (performance.now() - racer.driftingTime) / driftCharge(racer);
  let fire = DriftFire.none;
  if (held > DRIFT_RED_TIME) {
    fire = DriftFire.red;
  } else if (held > DRIFT_BLUE_TIME) {
    fire = DriftFire.blue;
  }
  const inCorner = shape.sides[ahead] === side;
  let release = racer.againstWall || into < -DRIFT_RELEASE_ANGLE;
  if (fire === DriftFire.red) {
    release = true;
  } else if (fire === DriftFire.blue) {
    // (blue sparks: held to the way out of the corner, to the red ones if it is long)
    release ||= !inCorner;
  } else if (!inCorner) {
    // (out of the corner without sparks: held on a little if they are close)
    release ||=
      DRIFT_BLUE_TIME - held > DRIFT_HOLD_ON || into < -STEER_DEAD_ZONE * 3;
  }
  if (!release) {
    if (into > STEER_DEAD_ZONE) {
      return { steer: side };
    }
    return { steer: into < -STEER_DEAD_ZONE ? -side : 0 };
  }
  ai.drift = 0;
  // The mini-turbo: only with the room for it ahead (else the drift is dropped by
  // lifting off: no boost into the next bend)
  const drop =
    fire !== DriftFire.none &&
    speed * DRIFT_TURBOS[fire].boost >
      speedPlan(line, racer)[ai.lineIndex] * TURBO_ROOM;
  return { ...plain, drop };
}

/** The AI's dice: 0..1, the same rolls for the same kart (a race can be replayed) */
function roll(racer: Racer): number {
  const ai = racer.ai;
  ai.seed ??=
    (Math.round(ai.skill * 1000) * 31 + Math.round(ai.offset) * 17 + 7) >>> 0;
  ai.seed = (ai.seed * 1_103_515_245 + 12_345) % 2_147_483_648;
  return ai.seed / 2_147_483_648;
}

/** Counts the ticks an AI is (almost) still: stuck against a wall, it backs up */
function trackStuck(racer: Racer) {
  const ai = racer.ai;
  if (Math.abs(racer.speed) < STUCK_SPEED) {
    ai.stuckTicks++;
    if (ai.stuckTicks > STUCK_TICKS) {
      ai.stuckTicks = 0;
      ai.recoverTicks = RECOVER_TICKS;
    }
  } else {
    ai.stuckTicks = 0;
  }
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
    // Stuck against a wall: back up turning the other way, to go round it. The target
    // behind (the arenas): turning to it, else it undoes its half-turn and never leaves
    const behind = tightTurns && Math.abs(diff) > 90;
    ai.recoverTicks--;
    actions[MoveAction.go_backward] = true;
    actions[
      diff > 0 === behind ? MoveAction.turn_left : MoveAction.turn_right
    ] = true;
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
  // (a line with levels, the island's Gorge rouage: the points of the kart's own
  // level only. Its stretch past the wall's top lies on the plateau over the
  // wall's sheet, its lacets over the gorge's floor: by the map alone a kart knocked
  // aside was nearer to the stretch over or under it than to its own)
  const heights = Number.isNaN(racer.h) ? undefined : line.heights;
  const nearest = (from: number, length: number) => {
    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < length; i++) {
      const index = (from + i + count) % count;
      if (heights && Math.abs(heights[index] - racer.h) > LINE_LEVELS) {
        continue;
      }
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
  if (local.dist <= 60 * 60) {
    return local.index;
  }
  // Lost (pushed away, wrong way): search the whole line
  const whole = nearest(0, count);
  // (no point of its level, a kart fallen under a deck: where it was)
  return whole.index < 0 ? ((previous % count) + count) % count : whole.index;
}

/**
 * Index of the line's point nearest to a kart in the air, from the previous one on: a
 * jump's line is well under the kart (LINE_LEVELS would leave it out)
 */
export function aheadOnLine(
  racer: Racer,
  line: RacingLine,
  previous: number
): number {
  const points = line.points;
  const count = points.length;
  let best = ((previous % count) + count) % count;
  let bestDist = Infinity;
  for (let i = 0; i < SEARCH_WINDOW; i++) {
    const index = (((previous + i) % count) + count) % count;
    const dist =
      (points[index].x - racer.x) ** 2 + (points[index].y - racer.y) ** 2;
    if (dist < bestDist) {
      best = index;
      bestDist = dist;
    }
  }
  return best;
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
  const next = seenFrom(line, (index + 1) % count, index);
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
