import {
  AntiGravitySection,
  AntiGravityFold,
  foldSection,
  isFold,
} from "../world/antigravity";

/**
 * The island's climbing lanes (Toit Néon's tower: up its west face from the ground to
 * its deck, tools/hub/facade_climb.py): anti-gravity folds with a `shift`. The
 * physics stays flat, as everywhere: a lane is a straight strip of the map (its
 * corridor, kept for it in the meadow by the tower: nothing else there), its height
 * its flat start's (`base`), drawn elsewhere: its flat start on the ground at the
 * tower's foot, then a quarter pipe up, the wall straight up its `rise`, a bend over
 * the parapet and its flat end on the deck. Its two ends are seams: the kart driving
 * past one is moved on the map to where it is drawn (onto the ground at the foot, onto
 * the deck), drawn where it was; driving into the lane's flat start at the foot (or
 * its flat end on the deck), into the corridor. Its corridor's sides are walls; no
 * kart gets into it but by its seams.
 */

/**
 * Map px kept round a lane (its corridor's room, nothing else there): past its ends
 * (the camera behind the kart), beside it
 */
export const CLIMB_ROOM = 40;
export const CLIMB_SIDE = 16;
/**
 * Into a lane only on purpose: the kart going its way (up it at the tower's foot,
 * down it on the deck) within this angle (degrees), this close to its middle (map px):
 * driving past its flat start (the road along the tower's foot), it stays on the island
 */
export const CLIMB_AIM = 40;
export const CLIMB_AXIS = 20;

/**
 * The chase camera kept this far (map px) out from the lane's wall (the façades either
 * side of it a little further out than its surface), or over the deck
 */
export const CLIMB_CAMERA_MARGIN = 6;
/**
 * Over its foot's quarter pipe, less (no façade there): the camera turned with the
 * kart through it (8 px behind it, 8 up: ~11 px from the pipe's axis) never pushed
 * nearer the kart, its sprite the same size
 */
export const CLIMB_PIPE_MARGIN = 2;

/** A climbing lane's frame on the map */
interface Lane {
  fold: AntiGravityFold;
  /** Its edge's start (the corridor's, on the map), its way along the edge */
  ox: number;
  oy: number;
  ex: number;
  ey: number;
  /** Its way past the edge (up the lane) */
  nx: number;
  ny: number;
  length: number;
  before: number;
  /** Past the edge: where its flat end starts (its top's bend over) */
  top: number;
  /** Where its flat start is drawn from its place (map px), its flat end */
  bottomX: number;
  bottomY: number;
  topX: number;
  topY: number;
}

/** A move on the map across a seam (map px): drawn where it was */
export interface ClimbJump {
  dx: number;
  dy: number;
}

/** A fold with a shift: an island's climbing lane (not a race's fold) */
export function isClimb(
  section: AntiGravitySection
): section is AntiGravityFold {
  return isFold(section) && section.shift !== undefined;
}

export class HubClimbs {
  private readonly lanes: Lane[];

  constructor(sections: readonly AntiGravitySection[]) {
    this.lanes = sections.filter(isClimb).map((fold) => HubClimbs.frame(fold));
  }

  /** Any lane */
  get any(): boolean {
    return this.lanes.length > 0;
  }

  private static frame(fold: AntiGravityFold): Lane {
    const dx = fold.to[0] - fold.from[0];
    const dy = fold.to[1] - fold.from[1];
    const length = Math.hypot(dx, dy) || 1;
    const ex = dx / length;
    const ey = dy / length;
    const nx = -ey;
    const ny = ex;
    const theta = (Math.min(90, Math.abs(fold.angle)) * Math.PI) / 180;
    const arc = fold.radius * theta;
    const rise = fold.rise ?? 0;
    const straight = Math.max(
      0,
      (rise - 2 * fold.radius * (1 - Math.cos(theta))) /
        Math.max(Math.sin(theta), 1e-6)
    );
    // (on its flat end, drawn the same distance further on: its profile's)
    const end = foldSection(
      fold.depth,
      fold.radius,
      theta,
      fold.angle >= 0,
      undefined,
      fold.rise
    );
    const [sx, sy] = fold.shift ?? [0, 0];
    return {
      fold,
      ox: fold.from[0],
      oy: fold.from[1],
      ex,
      ey,
      nx,
      ny,
      length,
      before: fold.before ?? 0,
      top: 2 * arc + straight,
      bottomX: sx,
      bottomY: sy,
      topX: sx + nx * (end.along - fold.depth),
      topY: sy + ny * (end.along - fold.depth),
    };
  }

  /** A point in a lane's frame: along its edge (t), past it (d) */
  private static at(lane: Lane, x: number, y: number): [number, number] {
    const px = x - lane.ox;
    const py = y - lane.oy;
    return [px * lane.ex + py * lane.ey, px * lane.nx + py * lane.ny];
  }

  /** The lane whose corridor (and its room) holds (x, y), if any */
  private zone(x: number, y: number): Lane | null {
    for (const lane of this.lanes) {
      const [t, d] = HubClimbs.at(lane, x, y);
      if (
        t >= -CLIMB_SIDE &&
        t <= lane.length + CLIMB_SIDE &&
        d >= -lane.before - CLIMB_ROOM &&
        d <= lane.fold.depth + CLIMB_ROOM
      ) {
        return lane;
      }
    }
    return null;
  }

  /** The ground's height in a lane's corridor (its flat start's), NaN elsewhere */
  heightAt(x: number, y: number): number {
    return this.zone(x, y)?.fold.base ?? Number.NaN;
  }

  /** (x, y) in a lane's corridor (or its room) */
  inLane(x: number, y: number): boolean {
    return this.zone(x, y) !== null;
  }

  /**
   * The kart at (x, y) in a lane's corridor: a world point (the chase camera: world y
   * the map's -y) kept out of the tower: CLIMB_CAMERA_MARGIN px out from its wall
   * (where it is drawn), from its bend over the parapet and over its deck,
   * CLIMB_PIPE_MARGIN px over its foot's quarter pipe (eased into the wall's over its
   * radius above it), moved the shortest way out (toward the pipe's axis, out from
   * the wall, out from the bend's axis, up): the same move either side of where these
   * meet, never a jump. True when moved.
   */
  keepOut(
    x: number,
    y: number,
    point: { x: number; y: number; z: number }
  ): boolean {
    const lane = this.zone(x, y);
    if (!lane) {
      return false;
    }
    const { radius, base } = lane.fold;
    const deck = base + (lane.fold.rise ?? 0);
    // (past the lane's edge where it is drawn: its quarter pipe's axis over the edge
    // at its top, its wall `radius` px on, the deck over)
    const d =
      (point.x - lane.ox - lane.bottomX) * lane.nx +
      (-point.y - lane.oy - lane.bottomY) * lane.ny;
    const z = point.z;
    const top = base + radius;
    const bend = deck - radius;
    const edge = 2 * radius;
    if (d <= 0 && z < top) {
      // (over the flat start: the ground's)
      return false;
    }
    const ease = Math.max(0, Math.min(1, (z - top) / radius));
    const margin =
      CLIMB_PIPE_MARGIN + (CLIMB_CAMERA_MARGIN - CLIMB_PIPE_MARGIN) * ease;
    // (its distance from the tower, the way out: past the edge, up)
    let gap: number;
    let out: [number, number];
    if (z < top) {
      const r = Math.hypot(d, top - z) || 1;
      gap = radius - r;
      out = [-d / r, (top - z) / r];
    } else if (z <= bend) {
      gap = radius - d;
      out = [-1, 0];
    } else if (d < edge) {
      // (by its bend over the parapet: its axis `radius` px under the deck, inside)
      const r = Math.hypot(d - edge, z - bend) || 1;
      gap = r - radius;
      out = [(d - edge) / r, (z - bend) / r];
    } else {
      gap = z - deck;
      out = [0, 1];
    }
    const push = margin - gap;
    if (push <= 0) {
      return false;
    }
    point.x += lane.nx * out[0] * push;
    point.y -= lane.ny * out[0] * push;
    point.z += out[1] * push;
    return true;
  }

  /**
   * The kart (at `from`) can't go to (x, y): in a corridor, out through its sides;
   * from outside, into one
   */
  blocks(fromX: number, fromY: number, x: number, y: number): boolean {
    const lane = this.zone(fromX, fromY);
    if (!lane) {
      return this.zone(x, y) !== null;
    }
    const out = (t: number) => Math.max(-t, t - lane.length, 0);
    const [t0] = HubClimbs.at(lane, fromX, fromY);
    const [t1] = HubClimbs.at(lane, x, y);
    return out(t1) > 0 && out(t1) >= out(t0);
  }

  /**
   * The kart at (x, y) going (vx, vy) (map px a tick) has just crossed a seam: its
   * move on the map (null: none). Out of a lane past either end, onto the island where
   * it is drawn; on the island in a lane's flat start (at the tower's foot, up to the
   * wall) or its flat end (on the deck, from the parapet), into the lane: only going
   * its way, near its middle (CLIMB_AIM, CLIMB_AXIS).
   */
  seam(x: number, y: number, vx: number, vy: number): ClimbJump | null {
    for (const lane of this.lanes) {
      const [t, d] = HubClimbs.at(lane, x, y);
      if (t < -CLIMB_SIDE || t > lane.length + CLIMB_SIDE) {
        continue;
      }
      if (d < -lane.before && d >= -lane.before - CLIMB_ROOM) {
        return { dx: lane.bottomX, dy: lane.bottomY };
      }
      if (d > lane.fold.depth && d <= lane.fold.depth + CLIMB_ROOM) {
        return { dx: lane.topX, dy: lane.topY };
      }
    }
    if (this.zone(x, y)) {
      return null;
    }
    const speed = Math.hypot(vx, vy);
    if (speed < 1e-6) {
      return null;
    }
    const aim = Math.cos((CLIMB_AIM * Math.PI) / 180);
    for (const lane of this.lanes) {
      // (its way up: cosine of the kart's way with it)
      const up = (vx * lane.nx + vy * lane.ny) / speed;
      const [tb, db] = HubClimbs.at(lane, x - lane.bottomX, y - lane.bottomY);
      if (
        up >= aim &&
        Math.abs(tb - lane.length / 2) <= CLIMB_AXIS &&
        db >= -lane.before &&
        db <= lane.fold.radius
      ) {
        return { dx: -lane.bottomX, dy: -lane.bottomY };
      }
      const [tt, dt] = HubClimbs.at(lane, x - lane.topX, y - lane.topY);
      if (
        -up >= aim &&
        Math.abs(tt - lane.length / 2) <= CLIMB_AXIS &&
        dt >= lane.top &&
        dt <= lane.fold.depth
      ) {
        return { dx: -lane.topX, dy: -lane.topY };
      }
    }
    return null;
  }
}
