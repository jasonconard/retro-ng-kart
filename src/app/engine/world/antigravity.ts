/**
 * Anti-gravity sections: stretches of a circuit where the road curls up into a banked
 * wall (up to vertical). The physics stays on the flat map (the road "unfolded": a
 * kart's map position, its speed, the walls and the AIs' line are the same as on any
 * circuit, no slope slows it, nothing pulls it down); only the drawing lays the road
 * on the curled surface: the kart's 3D position, its roll along the surface's normal,
 * the camera rolling with it.
 *
 * The road's cross-section across a zone (u: the offset from the centreline toward the
 * rising side, map px): flat from the low edge to u0, then a quarter pipe of radius R
 * (the arc's length the map's distance: the surface is the map bent, nothing
 * stretched). Its greatest angle eases in and out along the zone (`ramp`).
 *
 * A fold (`kind: "fold"`): the map beyond a straight edge (a tower roof's) folded down
 * (or up) round it, a quarter pipe of its radius then straight on at its angle (up to
 * 90°: a façade). The same unfolding: the road past the edge drawn down the wall, the
 * karts pitched with it, the camera too (a lap diving down a façade and climbing back
 * up it).
 */

/** An anti-gravity section of a circuit (its JSON's `antiGravity`) */
export interface AntiGravityZone {
  /** The road's centreline through the zone (map px), in driving order, ramps included */
  points: [number, number][];
  /** The road's half width (map px): the wall's top at +half on the rising side */
  half: number;
  /** The side that rises: 1 the right of the driving direction, -1 its left */
  side: 1 | -1;
  /** The bank's greatest angle (degrees, up to 90) */
  angle: number;
  /** The flat share of the road from its low edge (0..1) before it curls up */
  flat: number;
  /** Map px along the zone over which the bank eases in (its start) and out (its end) */
  ramp: number;
  /** Past the half: the curbs, curled with the road (map px) */
  curb?: number;
  /**
   * The island's (tools/hub/circuits.py island_zones, `wall`): the section lies on a
   * rock wall, the ground rising under its curled half; the karts' ground all across
   * it is its centreline's (hub-antigravity.ts)
   */
  wall?: boolean;
  /** Its neon lines' color (its circuit's sections all drawn in the first one's) */
  neon?: string;
}

/**
 * A fold of a circuit (its JSON's `antiGravity`, `kind: "fold"`): the map beyond the
 * edge from `from` to `to` (on its right, map y down: the outward way) folded round
 * it, down a wall (a façade)
 */
export interface AntiGravityFold {
  kind: "fold";
  /** The edge (map px): the fold's line, the wall beyond its right side */
  from: [number, number];
  to: [number, number];
  /** The quarter pipe's radius round the edge (map px) */
  radius: number;
  /** How far past the edge the fold reaches (map px) */
  depth: number;
  /** The wall's angle from flat (degrees, up to 90): down, or up if negative */
  angle: number;
  /**
   * The wall's look: an image of the folded part (its columns along the edge, from
   * `from`; its rows across, the edge its top row); the map's own if none
   */
  texture?: string;
  /** Its neon lines' color (along the sheet's sides and its lip) */
  neon?: string;
  /**
   * The island's climbing lanes (tools/hub/facade_climb.py), unset in the races:
   * the wall's height, past which it bends back flat over the same radius (onto a
   * tower's deck) and goes on flat out to `depth`
   */
  rise?: number;
  /** Map px before the edge still on the fold (flat, drawn shifted as the rest) */
  before?: number;
  /** The fold drawn this far (map px) from its place on the map */
  shift?: [number, number];
  /** The world height its sheet is drawn from (its flat start's: default 0) */
  base?: number;
  /**
   * Gorge rouage's wall (tools/hub/gorge_wall.py): its sheet lies unfolded where it
   * stands, under ground that is driven too (the plateau over the cliff). Only a
   * kart at its `base` height is on it (within FOLD_UNDER_LEVEL: `pose`'s `level`)
   */
  under?: boolean;
  /**
   * A bordered lane winding across its sheet (the same wall): its centre line in
   * the sheet's frame (px along the edge from `from`, px past the edge), half its
   * width. The sheet's points off it are walls (hub-climb.ts), its neon lines run
   * along its two borders
   */
  lane?: { points: [number, number][]; half: number };
}

/**
 * A kart is on an `under` fold's sheet within this of its base height (px): the
 * karts driving on the ground over it are far higher (hub-climb.ts)
 */
export const FOLD_UNDER_LEVEL = 24;

/** An anti-gravity section of either kind */
export type AntiGravitySection = AntiGravityZone | AntiGravityFold;

/** The section is a fold (else a banked road) */
export function isFold(
  section: AntiGravitySection
): section is AntiGravityFold {
  return (section as AntiGravityFold).kind === "fold";
}

/** Where a kart is drawn on an anti-gravity section (map px, world z up) */
export interface SurfacePose {
  /** From the map position to the surface's point under the kart (map px) */
  shiftX: number;
  shiftY: number;
  /** The surface's height there (world units) */
  lift: number;
  /** The surface's normal, world axes (x, y = -map y, z up), unit */
  nx: number;
  ny: number;
  nz: number;
  /** The surface's angle from flat (radians, 0..π/2) */
  angle: number;
  /** The bank's share there (0 out of the zone, 1 in its middle) */
  strength: number;
  /** The road's way there (map px, unit) */
  tx: number;
  ty: number;
  /**
   * How far past the wall's top (its curbs' outer edge) the point is, toward the
   * rising side (map px; negative on the road): the island stops the kart there
   */
  over: number;
}

/** Map px past the road's (and its curbs') half where a point is still on the zone */
const MARGIN = 6;

/** The cross-section's point at u: across (map px from the centreline), height, angle */
export interface CrossPoint {
  across: number;
  z: number;
  phi: number;
}

/**
 * The road's cross-section (u toward the rising side): flat up to u0, then an arc
 * reaching `theta` (radians) at the road's half. Same length along it as on the map.
 */
export function crossSection(
  u: number,
  half: number,
  flat: number,
  theta: number,
  out: CrossPoint = { across: 0, z: 0, phi: 0 }
): CrossPoint {
  const u0 = -half + flat * 2 * half;
  if (u <= u0 || theta < 1e-4) {
    out.across = u;
    out.z = 0;
    out.phi = 0;
    return out;
  }
  const radius = (half - u0) / theta;
  const phi = (Math.min(u, half) - u0) / radius;
  out.across = u0 + radius * Math.sin(phi);
  out.z = radius * (1 - Math.cos(phi));
  out.phi = phi;
  if (u > half) {
    // (past the road's half, the curbs: straight on at the wall's angle)
    out.across += (u - half) * Math.cos(phi);
    out.z += (u - half) * Math.sin(phi);
  }
  return out;
}

/** A fold's profile at d px past its edge: along the outward way, height, angle */
export interface FoldPoint {
  along: number;
  z: number;
  phi: number;
}

/**
 * A fold's profile (the map's distance kept along it): flat before the edge, a
 * quarter pipe of `radius` from it up to `theta` (radians), then straight on.
 * `down`: the wall goes down (z < 0), else up. `height` (the island's climbing
 * lanes): the wall's straight part ends where it has risen `height` in all, bending
 * back flat over the same radius (a tower's parapet onto its deck), flat beyond.
 */
export function foldSection(
  d: number,
  radius: number,
  theta: number,
  down = true,
  out: FoldPoint = { along: 0, z: 0, phi: 0 },
  height?: number
): FoldPoint {
  if (d <= 0 || theta < 1e-4) {
    out.along = d;
    out.z = 0;
    out.phi = 0;
    return out;
  }
  const arc = radius * theta;
  const phi = Math.min(d, arc) / radius;
  let along = radius * Math.sin(phi);
  let rise = radius * (1 - Math.cos(phi));
  out.phi = phi;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  // (the straight part's length: all of it past the arc, or up to the top's bend)
  const straight =
    height === undefined
      ? Infinity
      : Math.max(0, (height - 2 * radius * (1 - cos)) / Math.max(sin, 1e-6));
  if (d > arc) {
    const run = Math.min(d - arc, straight);
    along += run * cos;
    rise += run * sin;
  }
  if (d > arc + straight) {
    // (the top's bend back to flat, then flat on)
    const bend = Math.min(d - arc - straight, arc);
    const back = theta - bend / radius;
    along += radius * (sin - Math.sin(back));
    rise += radius * (Math.cos(back) - cos);
    along += Math.max(0, d - 2 * arc - straight);
    out.phi = back;
  }
  out.along = along;
  out.z = down ? -rise : rise;
  return out;
}

/** A fold's frame: its edge's start, its way along it (unit), its length */
export interface FoldTrack {
  fold: AntiGravityFold;
  ox: number;
  oy: number;
  ex: number;
  ey: number;
  length: number;
  /** Its angle (radians), its way (down a wall, or up one) */
  theta: number;
  down: boolean;
}

/** Smooth 0..1 */
function smoothstep(v: number): number {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
}

/** A zone's samples: its points, their distance along it, their (smoothed) ways */
interface ZoneTrack {
  zone: AntiGravityZone;
  xs: Float64Array;
  ys: Float64Array;
  arc: Float64Array;
  /** The way at each point (the mean of its segments') */
  wx: Float64Array;
  wy: Float64Array;
  length: number;
  reach: number;
  box: [number, number, number, number];
}

/**
 * A circuit's anti-gravity sections: where a map position is drawn on their surface.
 * Pure geometry (no three.js): the races' drawing reads it, the tests too.
 */
export class AntiGravity {
  private readonly tracks: ZoneTrack[];
  private readonly foldTracks: FoldTrack[];
  private readonly cross: CrossPoint = { across: 0, z: 0, phi: 0 };
  private readonly profile: FoldPoint = { along: 0, z: 0, phi: 0 };
  /** The banked sections, the folds */
  readonly zones: AntiGravityZone[];
  readonly folds: AntiGravityFold[];

  constructor(sections: AntiGravitySection[]) {
    this.zones = sections.filter((s): s is AntiGravityZone => !isFold(s));
    this.folds = sections.filter(isFold);
    this.tracks = this.zones
      .filter((zone) => zone.points.length >= 2)
      .map((zone) => AntiGravity.prepare(zone));
    this.foldTracks = this.folds
      .map((fold) => AntiGravity.prepareFold(fold))
      .filter((track) => track.length > 0);
  }

  private static prepareFold(fold: AntiGravityFold): FoldTrack {
    const dx = fold.to[0] - fold.from[0];
    const dy = fold.to[1] - fold.from[1];
    const length = Math.hypot(dx, dy);
    return {
      fold,
      ox: fold.from[0],
      oy: fold.from[1],
      ex: length ? dx / length : 1,
      ey: length ? dy / length : 0,
      length,
      theta: (Math.min(90, Math.abs(fold.angle)) * Math.PI) / 180,
      down: fold.angle >= 0,
    };
  }

  private static prepare(zone: AntiGravityZone): ZoneTrack {
    const n = zone.points.length;
    const xs = new Float64Array(n);
    const ys = new Float64Array(n);
    const arc = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      xs[i] = zone.points[i][0];
      ys[i] = zone.points[i][1];
      if (i > 0) {
        arc[i] = arc[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
      }
    }
    const wx = new Float64Array(n);
    const wy = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const dx = xs[b] - xs[a];
      const dy = ys[b] - ys[a];
      const d = Math.hypot(dx, dy) || 1;
      wx[i] = dx / d;
      wy[i] = dy / d;
    }
    const reach = zone.half + (zone.curb ?? 0) + MARGIN;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      minX = Math.min(minX, xs[i]);
      minY = Math.min(minY, ys[i]);
      maxX = Math.max(maxX, xs[i]);
      maxY = Math.max(maxY, ys[i]);
    }
    return {
      zone,
      xs,
      ys,
      arc,
      wx,
      wy,
      length: arc[n - 1],
      reach,
      box: [minX - reach, minY - reach, maxX + reach, maxY + reach],
    };
  }

  /** The bank's share at a distance along a zone (eased in and out) */
  static strengthAt(zone: AntiGravityZone, s: number, length: number): number {
    if (zone.ramp <= 0) {
      return s >= 0 && s <= length ? 1 : 0;
    }
    return smoothstep(Math.min(s, length - s) / zone.ramp);
  }

  /**
   * Where the map position (x, y) is drawn: false off every zone (flat, as anywhere
   * else). `out` filled otherwise. `level`: the height of the ground the kart is on
   * (the island's: an `under` fold's sheet holds only the karts at its own height;
   * none given, as in the races: any kart there).
   */
  pose(x: number, y: number, out: SurfacePose, level?: number): boolean {
    for (const track of this.foldTracks) {
      const { fold } = track;
      if (
        fold.under &&
        level !== undefined &&
        !(Math.abs(level - (fold.base ?? 0)) <= FOLD_UNDER_LEVEL)
      ) {
        continue;
      }
      if (this.poseOnFold(track, x, y, out)) {
        return true;
      }
    }
    for (const track of this.tracks) {
      const [x0, y0, x1, y1] = track.box;
      if (x < x0 || x > x1 || y < y0 || y > y1) {
        continue;
      }
      if (this.poseOn(track, x, y, out)) {
        return true;
      }
    }
    return false;
  }

  private poseOn(
    track: ZoneTrack,
    x: number,
    y: number,
    out: SurfacePose
  ): boolean {
    const { xs, ys } = track;
    // The nearest segment (its points dense: a few px apart)
    let best = -1;
    let bestDist = Infinity;
    let bestT = 0;
    for (let i = 0; i < xs.length - 1; i++) {
      const dx = xs[i + 1] - xs[i];
      const dy = ys[i + 1] - ys[i];
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.min(
        1,
        Math.max(0, ((x - xs[i]) * dx + (y - ys[i]) * dy) / len2)
      );
      const px = xs[i] + dx * t - x;
      const py = ys[i] + dy * t - y;
      const dist = px * px + py * py;
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
        bestT = t;
      }
    }
    if (best < 0 || bestDist > track.reach * track.reach) {
      return false;
    }
    const i = best;
    const t = bestT;
    // (past either end: not on the zone)
    const sx = xs[i + 1] - xs[i];
    const sy = ys[i + 1] - ys[i];
    const segment = Math.hypot(sx, sy) || 1;
    const along = ((x - xs[i]) * sx + (y - ys[i]) * sy) / segment;
    if ((i === 0 && along < 0) || (i === xs.length - 2 && along > segment)) {
      return false;
    }
    const s = track.arc[i] + t * segment;
    const zone = track.zone;
    const strength = AntiGravity.strengthAt(zone, s, track.length);
    // The way there (between its two points'), its right (map y down)
    let tx = track.wx[i] + (track.wx[i + 1] - track.wx[i]) * t;
    let ty = track.wy[i] + (track.wy[i + 1] - track.wy[i]) * t;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const rx = -ty;
    const ry = tx;
    const cx = xs[i] + sx * t;
    const cy = ys[i] + sy * t;
    const d = (x - cx) * rx + (y - cy) * ry;
    const side = zone.side;
    const u = side * d;
    const theta = (Math.min(90, zone.angle) * Math.PI * strength) / 180;
    const cross = crossSection(u, zone.half, zone.flat, theta, this.cross);
    const shift = side * (cross.across - u);
    out.shiftX = rx * shift;
    out.shiftY = ry * shift;
    out.lift = cross.z;
    out.angle = cross.phi;
    // (the normal leans away from the rising side; world y is the map's -y)
    const lean = -side * Math.sin(cross.phi);
    out.nx = rx * lean;
    out.ny = -ry * lean;
    out.nz = Math.cos(cross.phi);
    out.strength = strength;
    out.tx = tx;
    out.ty = ty;
    out.over = u - zone.half - (zone.curb ?? 0);
    return true;
  }

  /**
   * On a fold: past its edge, along it (a margin on past its ends), within its depth
   * (a margin on): drawn on its wall
   */
  private poseOnFold(
    track: FoldTrack,
    x: number,
    y: number,
    out: SurfacePose
  ): boolean {
    const { ex, ey, theta, down } = track;
    // (its outward way: the edge's right, map y down)
    const nx = -ey;
    const ny = ex;
    const t = (x - track.ox) * ex + (y - track.oy) * ey;
    const d = (x - track.ox) * nx + (y - track.oy) * ny;
    const { fold } = track;
    const before = fold.before ?? 0;
    if (
      (before > 0 ? d < -before : d <= 0) ||
      d > fold.depth + MARGIN ||
      t < -MARGIN ||
      t > track.length + MARGIN
    ) {
      return false;
    }
    const p = foldSection(d, fold.radius, theta, down, this.profile, fold.rise);
    out.shiftX = nx * (p.along - d) + (fold.shift?.[0] ?? 0);
    out.shiftY = ny * (p.along - d) + (fold.shift?.[1] ?? 0);
    out.lift = p.z;
    out.over = -Infinity;
    out.angle = p.phi;
    // (the normal leans outward down a wall, inward up one; world y is the map's -y)
    const lean = (down ? 1 : -1) * Math.sin(p.phi);
    out.nx = nx * lean;
    out.ny = -ny * lean;
    out.nz = Math.cos(p.phi);
    out.strength = theta > 0 ? p.phi / theta : 0;
    out.tx = nx;
    out.ty = ny;
    return true;
  }

  /** The folds' frames (their sheets' meshes) */
  foldSamples(): readonly FoldTrack[] {
    return this.foldTracks;
  }

  /** A pose's blank (to be filled by `pose`) */
  static blank(): SurfacePose {
    return {
      shiftX: 0,
      shiftY: 0,
      lift: 0,
      nx: 0,
      ny: 0,
      nz: 1,
      angle: 0,
      strength: 0,
      tx: 1,
      ty: 0,
      over: -Infinity,
    };
  }

  /** The zones' samples (the surface's mesh) */
  samples(): {
    zone: AntiGravityZone;
    xs: Float64Array;
    ys: Float64Array;
    wx: Float64Array;
    wy: Float64Array;
    arc: Float64Array;
    length: number;
  }[] {
    return this.tracks;
  }
}
