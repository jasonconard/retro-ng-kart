import { aheadOnLine, findLineIndex, nearestLineIndex } from "../ai/ai-driver";
import { RacingLine, seenFrom } from "../ai/racing-line";
import { Point } from "../models/point";
import { Racer } from "../models/racer";
import { topSpeed } from "./kart-items";

/**
 * The comet and the elek ball (world/powers.ts) in a race: their kart, the player's
 * or an AI's, rides the middle of the road as on a rail — the race's line (on a
 * race's map: its A* path kept away from the walls; on the island: the track's own
 * middle), not the AIs' racing line with its offsets and cut corners. Its handling,
 * grip, weight, acceleration count for nothing; only its top speed does (times the
 * object's boost, its `bonus`). No line (a battle): none, the kart keeps its wheels.
 */

/** Share of the gap to the top speed made up each tick (no acceleration stat) */
export const RAIL_PICKUP = 0.12;
/** Share of the kart's distance off the middle kept each tick (back on it in ~0.5 s) */
export const RAIL_CENTER = 0.9;

/** The rail's state of each kart: its index on the line */
const RAILS = new WeakMap<Racer, number>();

/** True while the kart rides the rail: a comet or an elek ball, a line to follow */
export function onRail(
  racer: Racer,
  line: RacingLine | null | undefined,
  now: number
): line is RacingLine {
  return (
    !!line &&
    line.points.length > 1 &&
    (racer.cometUntil > now || racer.elekUntil > now)
  );
}

/**
 * One tick on the rail: the kart moved along the line by its speed (up to its top
 * speed times its boost, whatever its stats), drawn back to the middle, facing the
 * line's way. `push`: the race's own move of a kart (its checkpoints counted, never
 * into a wall). False: not on the rail (the race drives it as usual).
 */
export function railStep(
  racer: Racer,
  line: RacingLine | null | undefined,
  now: number,
  push: (dx: number, dy: number) => void
): boolean {
  if (!onRail(racer, line, now)) {
    RAILS.delete(racer);
    return false;
  }
  const points = line.points;
  const count = points.length;
  // (its first step: from its AI's index, else the nearest on the whole line)
  const previous =
    RAILS.get(racer) ?? racer.ai?.lineIndex ?? nearestLineIndex(racer, line);
  // (a jump: the line goes on far under it, looked for by the map alone, never back)
  const index = racer.airborne
    ? aheadOnLine(racer, line, previous)
    : findLineIndex(racer, line, previous);
  // Its foot on the line: on the segment from `index`, or the one before it
  const foot = footOn(racer, line, index);
  const top = topSpeed(racer) * Math.max(1, racer.bonus || 1);
  const from0 = Math.max(0, racer.speed);
  const speed = from0 + (top - from0) * RAIL_PICKUP;
  // Along the line from its foot, `speed` px
  let from = foot.point;
  let at = foot.next;
  let left = speed;
  let to = seenFrom(line, at % count, index);
  for (let steps = 0; steps < count; steps++) {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length >= left) {
      break;
    }
    left -= length;
    from = to;
    at++;
    to = seenFrom(line, at % count, index);
  }
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const tx = (to.x - from.x) / length;
  const ty = (to.y - from.y) / length;
  const share = Math.min(1, left / length);
  const cx = from.x + (to.x - from.x) * share;
  const cy = from.y + (to.y - from.y) * share;
  // (off the middle when it took the object: drawn back to it)
  const x = cx + (racer.x - foot.point.x) * RAIL_CENTER;
  const y = cy + (racer.y - foot.point.y) * RAIL_CENTER;
  push(x - racer.x, y - racer.y);
  RAILS.set(racer, (at - 1 + count) % count);
  // (an AI finds its line where the rail left it)
  if (racer.ai) {
    racer.ai.lineIndex = (at - 1 + count) % count;
  }
  // Facing the line's way (x += sin(angle) * speed, y += cos(angle) * speed)
  const heading = ((Math.atan2(tx, ty) * 180) / Math.PI + 360) % 360;
  racer.rotation = heading;
  racer.heading = heading;
  racer.angle = (heading * Math.PI) / 180;
  racer.speed = speed;
  racer.accelerationLevel =
    (speed * racer.difficulty) / Math.max(1, racer.bonus || 1);
  racer.braking = false;
  racer.againstWall = false;
  return true;
}

/** The kart's foot on the line near point `index`, and the next point's index */
function footOn(
  racer: Racer,
  line: RacingLine,
  index: number
): { point: Point; next: number } {
  const count = line.points.length;
  let best: { point: Point; next: number } | null = null;
  let bestDist = Infinity;
  for (const start of [index - 1, index]) {
    const a = seenFrom(line, (start + count) % count, index);
    const b = seenFrom(line, (start + 1 + count) % count, index);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length2 = dx * dx + dy * dy || 1;
    const t = Math.max(
      0,
      Math.min(1, ((racer.x - a.x) * dx + (racer.y - a.y) * dy) / length2)
    );
    const point = { x: a.x + dx * t, y: a.y + dy * t };
    const dist = (point.x - racer.x) ** 2 + (point.y - racer.y) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = { point, next: start + 1 + count };
    }
  }
  return best!;
}
