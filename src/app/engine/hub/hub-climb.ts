import {
  AntiGravitySection,
  AntiGravityFold,
  FOLD_UNDER_LEVEL,
  foldSection,
  isFold,
} from "../world/antigravity";

/**
 * The island's climbing lanes (Toit Néon's tower: up its west face from the ground to
 * its deck, tools/hub/facade_climb.py): anti-gravity folds with a `shift`. The
 * physics stays flat, as everywhere: a lane is a straight strip of the map, its height
 * its flat start's (`base`), drawn folded up: its flat start on the ground at the
 * tower's foot, then a quarter pipe up, the wall straight up its `rise`, a bend over
 * the parapet and its flat end on the deck.
 *
 * Its sheet is `under`: it lies unfolded where it stands, from the wall's foot on
 * under the deck (or the gorge's plateau), at its foot's height; only a kart at that
 * height is on it (`level`: the height of the ground it drives on, the karts on the
 * deck are 538 px higher), so the ground at its foot goes on into it without a seam and
 * its one seam is its top: the kart driving past it is moved on the map to where it is
 * drawn (onto the deck), drawn where it was; driving onto its flat end on the deck,
 * into the sheet. Its sides are walls past its foot's quarter pipe.
 *
 * Gorge rouage's wall (tools/hub/gorge_wall.py) is one more, with a `lane`: a bordered
 * way winding across the sheet, the sheet's points off it are walls.
 *
 * (A lane may also lie elsewhere on the map, in a corridor kept for it, its `shift`
 * then not 0 and its two ends seams, its sides walls whatever the kart's height: Toit
 * Néon's were, in the meadow by the tower, unseen walls for the karts off its roof.)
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
 * An `under` lane's top (the gorge's wall, from the plateau down, in a stroll): the
 * kart going its way down within this angle (degrees), anywhere across the lane (with
 * no bordered way, Toit Néon's: CLIMB_AIM, CLIMB_AXIS, as into any lane)
 */
export const UNDER_AIM = 75;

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
  /** Its sheet under driven ground: only the karts at its base's height on it */
  under: boolean;
  /**
   * Its bordered lane's centre line in its frame (t, d pairs; from its flat start on
   * to the room past its end), half its width; null: the whole corridor
   */
  line: Float64Array | null;
  half: number;
}

/** A move on the map across a seam (map px): drawn where it was */
export interface ClimbJump {
  dx: number;
  dy: number;
  /** The height of the ground it is moved onto (an `under` lane's seam) */
  h?: number;
}

/** Where a kart is on a bordered lane (HubClimbs.guide) */
export interface LaneGuide {
  /** The lane's way there, up it (map px, unit) */
  wayX: number;
  wayY: number;
  /** The way back to its middle (map px, unit; 0 on it) */
  inX: number;
  inY: number;
  /** How far inside its border (px; negative: past it) */
  margin: number;
}

/** A lane's line's nearest point and its way there (HubClimbs.nearest) */
const NEAR = new Float64Array(4);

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
      under: fold.under === true,
      line: HubClimbs.line(fold),
      half: fold.lane?.half ?? length / 2,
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

  /** A fold's bordered lane's line, on past its end (the room its seam is in) */
  private static line(fold: AntiGravityFold): Float64Array | null {
    const points = fold.lane?.points ?? [];
    if (points.length < 2) {
      return null;
    }
    const line = new Float64Array(points.length * 2 + 2);
    points.forEach(([t, d], k) => {
      line[2 * k] = t;
      line[2 * k + 1] = d;
    });
    line[points.length * 2] = points.at(-1)[0];
    line[points.length * 2 + 1] = fold.depth + CLIMB_ROOM;
    return line;
  }

  /** A point in a lane's frame: along its edge (t), past it (d) */
  private static at(lane: Lane, x: number, y: number): [number, number] {
    const px = x - lane.ox;
    const py = y - lane.oy;
    return [px * lane.ex + py * lane.ey, px * lane.nx + py * lane.ny];
  }

  /** A kart whose ground is `level` high is at an `under` lane's own height */
  private static level(lane: Lane, level: number | undefined, top = false) {
    const h = (lane.fold.base ?? 0) + (top ? (lane.fold.rise ?? 0) : 0);
    return level !== undefined && Math.abs(level - h) <= FOLD_UNDER_LEVEL;
  }

  /**
   * The lane whose corridor (and its room) holds (x, y), if any. An `under` lane:
   * its sheet past its edge (before it, the island's own ground: the same place,
   * the same height), for a kart at its height only (`level`)
   */
  private zone(x: number, y: number, level?: number): Lane | null {
    for (const lane of this.lanes) {
      if (lane.under && !HubClimbs.level(lane, level)) {
        continue;
      }
      const [t, d] = HubClimbs.at(lane, x, y);
      if (
        t >= -CLIMB_SIDE &&
        t <= lane.length + CLIMB_SIDE &&
        (lane.under ? d > 0 : d >= -lane.before - CLIMB_ROOM) &&
        d <= lane.fold.depth + CLIMB_ROOM
      ) {
        return lane;
      }
    }
    return null;
  }

  /**
   * How far off a lane's bordered way the point (t, d) of its sheet is (px; 0 on
   * it, and before its edge: the island's ground there, open)
   */
  private static off(lane: Lane, t: number, d: number): number {
    if (!lane.line || d <= 0) {
      return 0;
    }
    return Math.max(0, HubClimbs.nearest(lane.line, t, d, NEAR) - lane.half);
  }

  /**
   * The distance from (t, d) to a lane's line; `out`: the line's nearest point (0,
   * 1) and its way there (2, 3: unit, up the lane)
   */
  private static nearest(
    line: Float64Array,
    t: number,
    d: number,
    out: Float64Array
  ): number {
    let best = Infinity;
    for (let k = 0; k < line.length - 2; k += 2) {
      const ax = line[k];
      const ay = line[k + 1];
      const dx = line[k + 2] - ax;
      const dy = line[k + 3] - ay;
      const length2 = dx * dx + dy * dy || 1;
      const u = Math.min(
        1,
        Math.max(0, ((t - ax) * dx + (d - ay) * dy) / length2)
      );
      const px = ax + dx * u - t;
      const py = ay + dy * u - d;
      const dist = px * px + py * py;
      if (dist < best) {
        best = dist;
        const length = Math.sqrt(length2);
        out[0] = ax + dx * u;
        out[1] = ay + dy * u;
        out[2] = dx / length;
        out[3] = dy / length;
      }
    }
    return Math.sqrt(best);
  }

  /**
   * A kart at (x, y) on a bordered lane's sheet (its ground `level` high): the
   * lane's way there and the way back to its middle (map px, unit), how far from its
   * border the kart is (px; negative: past it). Null elsewhere
   */
  guide(x: number, y: number, level?: number): LaneGuide | null {
    const lane = this.zone(x, y, level);
    if (!lane?.line) {
      return null;
    }
    const [t, d] = HubClimbs.at(lane, x, y);
    const dist = HubClimbs.nearest(lane.line, t, d, NEAR);
    const toT = dist > 1e-6 ? (NEAR[0] - t) / dist : 0;
    const toD = dist > 1e-6 ? (NEAR[1] - d) / dist : 0;
    return {
      wayX: lane.ex * NEAR[2] + lane.nx * NEAR[3],
      wayY: lane.ey * NEAR[2] + lane.ny * NEAR[3],
      inX: lane.ex * toT + lane.nx * toD,
      inY: lane.ey * toT + lane.ny * toD,
      margin: lane.half - dist,
    };
  }

  /**
   * The ground's height in a lane's corridor (its flat start's), NaN elsewhere.
   * `level`: the height the ground is asked at (an `under` lane's sheet is the
   * ground of the karts at its own height only)
   */
  heightAt(x: number, y: number, level?: number): number {
    return this.zone(x, y, level)?.fold.base ?? Number.NaN;
  }

  /** (x, y) in a lane's corridor (or its room), for a kart whose ground is `level` */
  inLane(x: number, y: number, level?: number): boolean {
    return this.zone(x, y, level) !== null;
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
    point: { x: number; y: number; z: number },
    level?: number
  ): boolean {
    const lane = this.zone(x, y, level);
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

  /** Past a lane's edge: where its foot's quarter pipe ends, its wall upright */
  private static pipe(lane: Lane): number {
    return (lane.fold.radius * Math.PI) / 2;
  }

  /**
   * (x, y) beside an `under` lane without a bordered way, up its wall: closed (by its
   * foot's quarter pipe, the ground at the tower's foot goes on)
   */
  private static aside(lane: Lane, x: number, y: number): boolean {
    const [t, d] = HubClimbs.at(lane, x, y);
    return !lane.line && (t < 0 || t > lane.length) && d > HubClimbs.pipe(lane);
  }

  /**
   * The kart (at `from`) can't go to (x, y): in a corridor, out through its sides;
   * from outside, into one. A bordered lane (the gorge's wall, for a kart at its
   * height: `level`): off the lane on its sheet, but back toward it from there
   * (the terrace's ground runs into its sheet: no way in to close). An `under` lane
   * without one (Toit Néon's): its sides past its foot's quarter pipe
   */
  blocks(
    fromX: number,
    fromY: number,
    x: number,
    y: number,
    level?: number
  ): boolean {
    for (const lined of this.lanes) {
      if (!lined.line || (lined.under && !HubClimbs.level(lined, level))) {
        continue;
      }
      const [t, d] = HubClimbs.at(lined, x, y);
      if (
        t < -CLIMB_SIDE ||
        t > lined.length + CLIMB_SIDE ||
        d <= 0 ||
        d > lined.fold.depth + CLIMB_ROOM
      ) {
        continue;
      }
      const to = HubClimbs.off(lined, t, d);
      if (to > 0) {
        const [t0, d0] = HubClimbs.at(lined, fromX, fromY);
        const from = HubClimbs.off(lined, t0, d0);
        return !(from > 0 && to < from);
      }
    }
    const lane = this.zone(fromX, fromY, level);
    if (!lane) {
      const into = this.zone(x, y, level);
      return into !== null && (!into.under || HubClimbs.aside(into, x, y));
    }
    if (lane.line) {
      // (its borders above; its foot is the terrace's ground)
      return false;
    }
    const out = (t: number) => Math.max(-t, t - lane.length, 0);
    const [t0] = HubClimbs.at(lane, fromX, fromY);
    const [t1, d1] = HubClimbs.at(lane, x, y);
    return (
      out(t1) > 0 &&
      out(t1) >= out(t0) &&
      (!lane.under || d1 > HubClimbs.pipe(lane))
    );
  }

  /**
   * The kart at (x, y) going (vx, vy) (map px a tick) has just crossed a seam: its
   * move on the map (null: none). Out of a lane past either end, onto the island where
   * it is drawn; on the island in a lane's flat start (at the tower's foot, up to the
   * wall) or its flat end (on the deck, from the parapet), into the lane: only going
   * its way, near its middle (CLIMB_AIM, CLIMB_AXIS). An `under` lane (`level`: the
   * height of the kart's ground) has its top's seam only: out of its sheet past its
   * end onto the plateau, and on the plateau on its flat end, going down it
   * (UNDER_AIM, anywhere across it), into its sheet; `h`: its ground's height then.
   */
  seam(
    x: number,
    y: number,
    vx: number,
    vy: number,
    level?: number
  ): ClimbJump | null {
    for (const lane of this.lanes) {
      const [t, d] = HubClimbs.at(lane, x, y);
      if (t < -CLIMB_SIDE || t > lane.length + CLIMB_SIDE) {
        continue;
      }
      if (lane.under) {
        if (
          HubClimbs.level(lane, level) &&
          d > lane.fold.depth &&
          d <= lane.fold.depth + CLIMB_ROOM
        ) {
          return {
            dx: lane.topX,
            dy: lane.topY,
            h: (lane.fold.base ?? 0) + (lane.fold.rise ?? 0),
          };
        }
        continue;
      }
      if (d < -lane.before && d >= -lane.before - CLIMB_ROOM) {
        return { dx: lane.bottomX, dy: lane.bottomY };
      }
      if (d > lane.fold.depth && d <= lane.fold.depth + CLIMB_ROOM) {
        return { dx: lane.topX, dy: lane.topY };
      }
    }
    if (this.zone(x, y, level)) {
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
      if (lane.under) {
        const [ut, ud] = HubClimbs.at(lane, x - lane.topX, y - lane.topY);
        const middle = lane.line ? lane.line.at(-2) : lane.length / 2;
        const least = lane.line ? Math.cos((UNDER_AIM * Math.PI) / 180) : aim;
        if (
          HubClimbs.level(lane, level, true) &&
          -up >= least &&
          Math.abs(ut - middle) <= (lane.line ? lane.half : CLIMB_AXIS) &&
          ud >= lane.top &&
          ud <= lane.fold.depth
        ) {
          return { dx: -lane.topX, dy: -lane.topY, h: lane.fold.base ?? 0 };
        }
        continue;
      }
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
