import { RacingLine } from "../ai/racing-line";
import { RespawnPoint, missedCheckpoint, respawnPoint } from "../ai/respawn";
import { crosses } from "../hub/race/hub-race-data";
import { CHECKPOINT_LEVELS, Checkpoint, onLevel } from "../models/checkpoint";
import { Racer } from "../models/racer";

/**
 * A missed checkpoint (the player's request: « un système avec l'aimant pour remettre
 * au dernier checkpoint validé si on passe un checkpoint non valide »), one rule for
 * every race: on its map (GameService) and on the island (hub/race/hub-race.ts), for
 * the player and for the AIs.
 *
 * A kart has missed its next checkpoint when:
 * - it drives through the line of another checkpoint, that is neither its next one nor
 *   the last one it validated (it cut the track across, skipping one or more, or it
 *   drives the wrong way round) — `wrongGate`;
 * - or it is well past its next checkpoint on the racing line without having driven
 *   through it (it went round the line's end and on along the road).
 * The race then carries it back, by the magnet (as a kart too long off the road), to
 * the last checkpoint it validated (`respawn`), facing the way of the race, stopped.
 *
 * What does not count: the next checkpoint itself (validated), the last one validated
 * driven through again (backing up, or the finish line crossed back at the start), a
 * move that validates a checkpoint (two lines touching: both driven through at once).
 */

/**
 * A kart without an AI well past its next checkpoint on the line only counts as having
 * missed it within this distance of the line (px): further, it is off the road (carried
 * back by that rule), the line's points mean nothing
 */
export const MISSED_NEAR = 70;
/** Carried back to the last checkpoint validated: this many points of the line past it */
const VALIDATED_PAST = 2;
/**
 * A kart without an AI is followed along the line from its last point: this many
 * points back, this many in all (never to another stretch of the lap passing close:
 * what tells a cut there is the line it drives through)
 */
const TRACK_BACK = 5;
const TRACK_WINDOW = 40;

/**
 * The index of a line (`gates`) the step from (fromX, fromY) to (toX, toY) drives
 * through that is neither the kart's next checkpoint (`next`) nor the one before it
 * (the last one validated, crossed again backing up), -1 when none: the kart cut the
 * track across or drives the wrong way. `h`: the kart's height, on a track with
 * levels (a line of another level, over or under the kart, is not driven through)
 */
export function wrongGate(
  gates: readonly Checkpoint[],
  next: number,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  h = Number.NaN
): number {
  const count = gates.length;
  if (count < 3 || next < 0 || (fromX === toX && fromY === toY)) {
    return -1;
  }
  const previous = (next + count - 1) % count;
  for (let i = 0; i < count; i++) {
    if (
      i !== next &&
      i !== previous &&
      onLevel(gates[i], h) &&
      crosses(fromX, fromY, toX, toY, gates[i].a, gates[i].b)
    ) {
      return i;
    }
  }
  return -1;
}

/** The rule for a race: its checkpoints, its racing line, its karts followed */
export class MissedCheckpoints {
  /** Each kart without an AI: its point of the line (the AIs keep theirs) */
  private readonly at = new Map<Racer, number>();

  /**
   * `checkpoints`: the lines as drawn across the road. Not the line's
   * `sealedCheckpoints` (drawn on past their ends, up to 160 px over the drivable
   * ground, to validate a kart cutting round an end): those reach over the road of
   * the stretch before or after (Frost Peak's 7th over the way to its 6th), where a
   * kart on its lap would drive through them.
   */
  constructor(
    private readonly line: RacingLine,
    private readonly checkpoints: readonly Checkpoint[]
  ) {}

  /** The index of the kart's next checkpoint (-1: none) */
  next(racer: Racer): number {
    return racer.checkpoint ? this.checkpoints.indexOf(racer.checkpoint) : -1;
  }

  /**
   * After a kart's move from (prevX, prevY) (`before`: its next checkpoint's index
   * before the move): has it missed its next checkpoint?
   */
  missed(racer: Racer, before: number): boolean {
    const next = this.next(racer);
    if (next < 0) {
      return false;
    }
    // (a checkpoint validated by this move: its lines are the new ones)
    const validated = next !== before;
    if (
      !validated &&
      wrongGate(
        this.checkpoints,
        next,
        racer.prevX,
        racer.prevY,
        racer.x,
        racer.y,
        racer.h
      ) >= 0
    ) {
      return true;
    }
    if (racer.ai) {
      return missedCheckpoint(this.line, racer.ai.lineIndex, next);
    }
    const index = this.follow(racer, next, validated);
    const point = this.line.points[index];
    return (
      Math.hypot(point.x - racer.x, point.y - racer.y) <= MISSED_NEAR &&
      missedCheckpoint(this.line, index, next)
    );
  }

  /**
   * A kart put somewhere (the grid, a respawn, a swap): at `index` of the line, or
   * found again on the way to its next checkpoint
   */
  placed(racer: Racer, index?: number) {
    if (racer.ai) {
      return;
    }
    if (index === undefined) {
      this.at.delete(racer);
    } else {
      this.at.set(racer, index);
    }
  }

  /**
   * Where a kart that missed its checkpoint is put back: the line's point just past
   * the last checkpoint it validated; null without the checkpoints' points
   */
  respawn(racer: Racer): RespawnPoint | null {
    const line = this.line;
    const indexes = line.checkpointIndexes;
    const next = this.next(racer);
    if (next < 0 || !indexes?.length || line.points.length === 0) {
      return null;
    }
    const count = indexes.length;
    const previous = indexes[(next + count - 1) % count];
    const at = line.points[(previous + VALIDATED_PAST) % line.points.length];
    return respawnPoint(line, at, next);
  }

  /** A kart without an AI: its point of the line now */
  private follow(racer: Racer, next: number, validated: boolean): number {
    const points = this.line.points;
    const count = points.length;
    const known = this.at.get(racer);
    let index = known;
    if (known !== undefined && !validated) {
      index = this.nearest(racer, known - TRACK_BACK, TRACK_WINDOW);
      const point = points[index];
      if (Math.hypot(point.x - racer.x, point.y - racer.y) > MISSED_NEAR) {
        // (lost: away from the line, or back on it further on)
        index = undefined;
      }
    } else {
      index = undefined;
    }
    index ??= this.onStretch(racer, next);
    this.at.set(racer, ((index % count) + count) % count);
    return this.at.get(racer);
  }

  /** The nearest point on the way from the last checkpoint validated to the next */
  private onStretch(racer: Racer, next: number): number {
    const count = this.line.points.length;
    const indexes = this.line.checkpointIndexes;
    if (!indexes?.length) {
      return this.nearest(racer, 0, count);
    }
    const n = indexes.length;
    const start = indexes[(next + n - 1) % n];
    const length = (indexes[next % n] - start + count) % count || count;
    return this.nearest(racer, start, length + 1);
  }

  private nearest(racer: Racer, from: number, length: number): number {
    const points = this.line.points;
    const count = points.length;
    // (a line with levels: the points of the kart's own, not a stretch lying over
    // or under it on the map)
    const heights = Number.isNaN(racer.h) ? undefined : this.line.heights;
    let best = ((from % count) + count) % count;
    let bestDist = Infinity;
    for (let i = 0; i < length; i++) {
      const index = (((from + i) % count) + count) % count;
      if (heights && Math.abs(heights[index] - racer.h) > CHECKPOINT_LEVELS) {
        continue;
      }
      const point = points[index];
      const dist = (point.x - racer.x) ** 2 + (point.y - racer.y) ** 2;
      if (dist < bestDist) {
        best = index;
        bestDist = dist;
      }
    }
    return best;
  }
}
