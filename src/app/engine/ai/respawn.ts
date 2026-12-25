import { Point } from "../models/point";
import { RacingLine, seenFrom } from "./racing-line";

/** The kart faces the line's point this many points ahead */
const HEADING_POINTS = 4;
/**
 * Points of the line kept before the next checkpoint: the kart is put down before its
 * line, never on it (it must drive through it)
 */
const CHECKPOINT_MARGIN = 3;

/**
 * Points of the racing line past a checkpoint not driven through: a kart (an AI) that
 * far on missed it (knocked off its line, it cut a hairpin across): it would lose a lap
 */
const MISSED_POINTS = 12;

/** Where a kart is put back on the road: a point of the racing line, facing the race */
export interface RespawnPoint extends Point {
  /** Index of the line's point */
  index: number;
  /** The kart's rotation (degrees): it heads to (sin, cos) */
  rotation: number;
}

/**
 * Where a kart that left the road (fell into the water, carried back) is put back: the
 * racing line's point closest to `from` (where it left the ground) on the way to the
 * checkpoint it has to drive through next (`next`, its index), before it. So a kart
 * never skips a checkpoint (put down past it: the lap lost) nor is sent back a section
 * (the line passing closer on the other side of a gorge, a wall). Without the
 * checkpoints' indexes (or `next`), on the whole line.
 */
export function respawnPoint(
  line: RacingLine,
  from: Point,
  next: number | null
): RespawnPoint {
  const points = line.points;
  const count = points.length;
  const indexes = line.checkpointIndexes;
  let start = 0;
  let length = count;
  if (indexes?.length && next !== null && next >= 0) {
    const n = indexes.length;
    start = indexes[(next + n - 1) % n];
    const end = indexes[next % n];
    const span = (end - start + count) % count || count;
    // (a short way: at least its first point)
    length = Math.max(1, span - CHECKPOINT_MARGIN);
  }

  let best = start % count;
  let bestDist = Infinity;
  for (let i = 0; i < length; i++) {
    const index = (start + i) % count;
    const point = points[index];
    const dist = (point.x - from.x) ** 2 + (point.y - from.y) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = index;
    }
  }
  const point = points[best];
  const ahead = seenFrom(line, (best + HEADING_POINTS) % count, best);
  return {
    index: best,
    x: point.x,
    y: point.y,
    rotation:
      ((Math.atan2(ahead.x - point.x, ahead.y - point.y) * 180) / Math.PI +
        360) %
      360,
  };
}

/**
 * An AI at `lineIndex` on the racing line, its next checkpoint `next`: is it well past
 * that checkpoint (up to half a lap on), i.e. did it miss it? Never on its way there
 * from the checkpoint before, however far that one is (the archipelago's forks: none
 * between them)
 */
export function missedCheckpoint(
  line: RacingLine,
  lineIndex: number,
  next: number
): boolean {
  const indexes = line.checkpointIndexes;
  const count = line.points.length;
  if (!indexes?.length || next < 0 || count === 0) {
    return false;
  }
  const n = indexes.length;
  const at = indexes[next % n];
  const past = (lineIndex - at + count) % count;
  const before = (indexes[(next + n - 1) % n] - at + count) % count || count;
  return (
    past >= MISSED_POINTS && past <= Math.min(count / 2, before - MISSED_POINTS)
  );
}

/**
 * An AI going this long (ticks, 60 a second) without getting any further along the
 * racing line is lost (rocking in a dead end, a side pocket, against a corner, too far
 * each way to be wedged): it is carried back
 */
export const STALL_TICKS = 480;

/** The best an AI did along the line, and since when (ticks) it has done no better */
export interface Stall {
  best: number;
  ticks: number;
}

/**
 * How far an AI is in the race: the checkpoints it crossed, the points of the line
 * done on the way to the next one (`next`, its index); none behind the last one crossed
 * nor past the next one (missed: carried back by `missedCheckpoint`)
 */
export function lineProgress(
  line: RacingLine,
  lineIndex: number,
  nbCheckpoint: number,
  next: number
): number {
  const indexes = line.checkpointIndexes;
  const count = line.points.length;
  if (!indexes?.length || next < 0 || count === 0) {
    return nbCheckpoint * count + lineIndex;
  }
  const n = indexes.length;
  const start = indexes[(next + n - 1) % n];
  const span = (indexes[next % n] - start + count) % count || count;
  const past = (lineIndex - start + count) % count;
  return nbCheckpoint * count + (past <= span ? past : 0);
}

/** One more tick of an AI's race at `progress` (lineProgress): has it stalled? */
export function stalled(stall: Stall, progress: number): boolean {
  if (progress > stall.best) {
    stall.best = progress;
    stall.ticks = 0;
    return false;
  }
  stall.ticks++;
  return stall.ticks >= STALL_TICKS;
}
