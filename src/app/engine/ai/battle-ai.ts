import { Point } from "../models/point";
import { Racer } from "../models/racer";

/** Distance between two checks along a path (map pixels) */
const PATH_STEP = 6;
/** Farthest an AI goes after a box, hunts a kart (map pixels) */
export const BOX_RANGE = 420;
export const HUNT_RANGE = 460;
/** An AI aims a bit ahead of the kart it hunts: where it will be this many ticks later */
const LEAD_TICKS = 10;

/** What an AI of a battle goes after: a kart, an item box, or nothing (it roams) */
export type BattleGoal =
  | { kind: "kart"; racer: Racer }
  | { kind: "box" | "roam"; x: number; y: number }
  | null;

/**
 * Nothing in the way from `from` to `to`: each step `passable` (no wall, no cliff
 * going up)
 */
export function clearPath(
  from: Point,
  to: Point,
  passable: (a: Point, b: Point) => boolean
): boolean {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(length / PATH_STEP));
  let previous = from;
  for (let i = 1; i <= steps; i++) {
    const point = {
      x: from.x + ((to.x - from.x) * i) / steps,
      y: from.y + ((to.y - from.y) * i) / steps,
    };
    if (!passable(previous, point)) {
      return false;
    }
    previous = point;
  }
  return true;
}

/**
 * The player counts as this much closer: the AIs go after them more often (the battle
 * comes to them)
 */
const PLAYER_PULL = 0.7;
/** Without an object, a box is gone for only if it is this much closer than a kart */
const BOX_PULL = 1.4;

/**
 * An AI with an object hunts the nearest kart (the player first); with nothing in
 * hand, it goes for the nearest box, unless a kart is much closer: it follows it (it
 * stays in the fight, bumps it). `skip`: goals given up on (unreachable for now).
 */
export function chooseGoal(
  racer: Racer,
  rivals: Racer[],
  boxes: Point[],
  now: number,
  skip: (goal: Exclude<BattleGoal, null>) => boolean = () => false
): BattleGoal {
  const armed = racer.power !== null || racer.powerRollUntil > now;
  let prey: Racer | null = null;
  let preyDist = HUNT_RANGE;
  for (const rival of rivals) {
    if (rival === racer || rival.outAt >= 0) {
      continue;
    }
    const dist =
      Math.hypot(rival.x - racer.x, rival.y - racer.y) *
      (rival.ai ? 1 : PLAYER_PULL);
    if (dist < preyDist && !skip({ kind: "kart", racer: rival })) {
      prey = rival;
      preyDist = dist;
    }
  }
  if (!armed) {
    let box: Point | null = null;
    let boxDist = BOX_RANGE;
    for (const candidate of boxes) {
      const dist = Math.hypot(candidate.x - racer.x, candidate.y - racer.y);
      if (
        dist < boxDist &&
        !skip({ kind: "box", x: candidate.x, y: candidate.y })
      ) {
        box = candidate;
        boxDist = dist;
      }
    }
    if (box && (!prey || boxDist * BOX_PULL < preyDist * 2)) {
      return { kind: "box", x: box.x, y: box.y };
    }
  }
  return prey ? { kind: "kart", racer: prey } : null;
}

/** The same goal (a kart, or a box at the same place) */
export function sameGoal(a: BattleGoal, b: BattleGoal): boolean {
  if (!a || !b || a.kind !== b.kind) {
    return false;
  }
  if (a.kind === "kart" && b.kind === "kart") {
    return a.racer === b.racer;
  }
  return a.kind !== "kart" && b.kind !== "kart" && a.x === b.x && a.y === b.y;
}

/** Where to drive to reach the goal (ahead of a moving kart) */
export function goalPoint(goal: Exclude<BattleGoal, null>): Point {
  if (goal.kind !== "kart") {
    return goal;
  }
  const prey = goal.racer;
  return {
    x: prey.x + Math.sin(prey.angle) * prey.speed * LEAD_TICKS,
    y: prey.y + Math.cos(prey.angle) * prey.speed * LEAD_TICKS,
  };
}
