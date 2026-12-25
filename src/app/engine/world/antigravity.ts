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

/**
 * The shape a ribbon's road is bent into (its strip's flat centreline unchanged):
 * - `loop`: a vertical loop of `radius` px over the strip, from its first point to
 *   its last, in the vertical plane of its way at its start (the kart upside down at
 *   its top); the strip's own sideways drift (its points' S,
 *   tools/hub/orbital_station.py) keeps its two ends apart where the loop crosses
 *   itself;
 * - `roll`: the road turned round its way (round an axis `axis` px over it) by the
 *   angles of `angles` ([share of the ribbon's length 0..1, degrees: positive raises
 *   the road's left edge], eased between them): a road that twists (90°: a wall,
 *   180°: upside down, 360°: a barrel roll).
 * - `bank`: the road leaned by the angles of `angles` (as `roll`), turning on its low
 *   edge, `half` px (its curb with it) from its centre: a turn's wall, standing on the
 *   ground (the archipelago's: hub/archipel/track-extras.ts).
 */
export type RibbonShape =
  | { type: "loop"; radius: number }
  | { type: "bank"; half: number; angles: [number, number][] }
  | { type: "roll"; axis: number; angles: [number, number][] };

/**
 * A ribbon (`kind: "ribbon"`, la Station orbitale's loops and twisted roads): the
 * physics stays on its flat strip (a deck, its points' heights), the drawing bends
 * the strip into its `shape` — the road, the karts laid on it (a full rotation, not
 * only a normal: upside down too), the camera turned with the kart's (rigid: its up
 * the road's normal). The decks over the strip are drawn bent the same way
 * (hub-decks.ts `warpDeckMesh`).
 */
export interface AntiGravityRibbon {
  kind: "ribbon";
  /** Its strip's flat centreline (map px) and its height at each point (px) */
  points: [number, number, number][];
  /** Half its driven width (px), its curbs' beyond */
  half: number;
  curb?: number;
  /** A kart is on it within this of its strip's height (px; default RIBBON_LEVEL) */
  within?: number;
  shape: RibbonShape;
}

/** An anti-gravity section of any kind */
export type AntiGravitySection =
  AntiGravityZone | AntiGravityFold | AntiGravityRibbon;

/** The section is a ribbon */
export function isRibbon(
  section: AntiGravitySection
): section is AntiGravityRibbon {
  return (section as AntiGravityRibbon).kind === "ribbon";
}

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
  /**
   * A ribbon's (rigid): the whole rotation from the flat world to the surface's
   * frame (world axes, a quaternion), not only the normal's; the camera follows it
   * at once (AntiGravityRig)
   */
  rigid?: boolean;
  /**
   * A ribbon rolled round its way (a banked turn, a twisted road: not a loop): the
   * camera turned with the road where it stands (AntiGravityRig)
   */
  rolled?: boolean;
  qx?: number;
  qy?: number;
  qz?: number;
  qw?: number;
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
  readonly ribbons: AntiGravityRibbon[];
  private readonly ribbonTracks: RibbonTrack[];

  constructor(sections: AntiGravitySection[]) {
    this.zones = sections.filter(
      (s): s is AntiGravityZone => !isFold(s) && !isRibbon(s)
    );
    this.folds = sections.filter(isFold);
    this.ribbons = sections.filter(isRibbon);
    this.ribbonTracks = this.ribbons
      .filter((ribbon) => ribbon.points.length >= 2)
      .map((ribbon) => prepareRibbon(ribbon));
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
    for (const track of this.ribbonTracks) {
      if (poseOnRibbon(track, x, y, out, level)) {
        return true;
      }
    }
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

  /**
   * What a ribbon's road turned under a kart gone from (x0, y0) to (x, y) (degrees,
   * the kart's rotation: 0 toward the map's +y, 90 toward its +x); 0 off the ribbons.
   * The banked turn, the loop carry the kart round: seen from it the road goes
   * straight on, steering only moves it across.
   */
  carry(x0: number, y0: number, x: number, y: number, level?: number): number {
    for (const track of this.ribbonTracks) {
      const to = wayAt(track, x, y, level);
      if (to === null) {
        continue;
      }
      const from = wayAt(track, x0, y0, level);
      if (from === null) {
        return 0;
      }
      const gap = to - from;
      return Math.atan2(Math.sin(gap), Math.cos(gap)) * (180 / Math.PI);
    }
    return 0;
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
    out.rigid = false;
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
    out.rigid = false;
    return true;
  }

  /** The ribbons' samples (their bent frames: hub-decks.ts bends its decks) */
  ribbonSamples(): readonly RibbonTrack[] {
    return this.ribbonTracks;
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
      rigid: false,
      qx: 0,
      qy: 0,
      qz: 0,
      qw: 1,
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

// ---- Ribbons (la Station orbitale : loops and twisted roads) ----

/** A kart (a deck's vertex) is on a ribbon within this of its strip's height (px) */
export const RIBBON_LEVEL = 48;
/** A loop's samples (its arc's length, its ease), its speed's evening share */
const LOOP_SAMPLES = 720;
const LOOP_EVEN = 0.85;

/** A ribbon's samples: its strip (map px), its bent frames (world) */
export interface RibbonTrack {
  ribbon: AntiGravityRibbon;
  xs: Float64Array;
  ys: Float64Array;
  zs: Float64Array;
  arc: Float64Array;
  length: number;
  reach: number;
  box: [number, number, number, number];
  /** Each point's way on the flat strip and its left (world x, y: unit, level) */
  way: Float64Array;
  left: Float64Array;
  /** Each point drawn there (world x, y, z), its turn from the flat (quaternion) */
  drawn: Float64Array;
  turn: Float64Array;
}

type Quat = [number, number, number, number];
type V3 = [number, number, number];

/** A vector turned by a unit quaternion */
export function quatRotate(q: ArrayLike<number>, v: ArrayLike<number>): V3 {
  const [qx, qy, qz, qw] = [q[0], q[1], q[2], q[3]];
  const [vx, vy, vz] = [v[0], v[1], v[2]];
  // (t = 2 q × v; v' = v + w t + q × t)
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
}

/** The quaternion of a rotation matrix (its rows m00..m22) */
function quatOfMatrix(m: number[]): Quat {
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = m;
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s];
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s];
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}

/**
 * The rotation taking the flat frame (way, left, up) to the bent one (t, b, n):
 * R = [t b n] [way left up]ᵀ
 */
function turnBetween(way: V3, left: V3, t: V3, b: V3, n: V3): Quat {
  const up: V3 = [0, 0, 1];
  const m: number[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      m.push(t[r] * way[c] + b[r] * left[c] + n[r] * up[c]);
    }
  }
  const q = quatOfMatrix(m);
  const l = Math.hypot(...q) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

function unit3(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function cross3(a: V3, b: V3): V3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/** Interpolated in a sorted table (clamped) */
function interp(x: number, xs: ArrayLike<number>, ys: ArrayLike<number>) {
  const n = xs.length;
  if (x <= xs[0]) {
    return ys[0];
  }
  if (x >= xs[n - 1]) {
    return ys[n - 1];
  }
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const t = (x - xs[lo]) / (xs[hi] - xs[lo] || 1);
  return ys[lo] + (ys[hi] - ys[lo]) * t;
}

/** A roll's angle (radians) at a share of its ribbon, eased between its keys */
export function rollAngle(angles: readonly [number, number][], share: number) {
  if (angles.length === 0) {
    return 0;
  }
  if (share <= angles[0][0]) {
    return (angles[0][1] * Math.PI) / 180;
  }
  for (let k = 0; k + 1 < angles.length; k++) {
    const [s0, a0] = angles[k];
    const [s1, a1] = angles[k + 1];
    if (share <= s1) {
      const e = smoothstep((share - s0) / (s1 - s0 || 1));
      return ((a0 + (a1 - a0) * e) * Math.PI) / 180;
    }
  }
  return (angles.at(-1)![1] * Math.PI) / 180;
}

/**
 * A loop's angle (radians, 0..2π) at each share of its strip: its drawn speed
 * nearly even (LOOP_EVEN of the way from the strip's even angle to the even arc)
 */
function loopAngles(
  track: Pick<RibbonTrack, "xs" | "ys" | "zs" | "arc" | "length">,
  radius: number,
  way: V3
): (share: number) => number {
  const thetas = new Float64Array(LOOP_SAMPLES + 1);
  const shares = new Float64Array(LOOP_SAMPLES + 1);
  for (let j = 0; j <= LOOP_SAMPLES; j++) {
    thetas[j] = (j / LOOP_SAMPLES) * Math.PI * 2;
    shares[j] = j / LOOP_SAMPLES;
  }
  const arcs = new Float64Array(LOOP_SAMPLES + 1);
  // (a few rounds: the arc measured with the angles it gives)
  for (let round = 0; round < 3; round++) {
    let prev: V3 | null = null;
    for (let j = 0; j <= LOOP_SAMPLES; j++) {
      const s = shares[j] * track.length;
      const x = interp(s, track.arc, track.xs);
      const y = -interp(s, track.arc, track.ys);
      const z = interp(s, track.arc, track.zs);
      const th = thetas[j];
      const p: V3 = [
        x + radius * Math.sin(th) * way[0],
        y + radius * Math.sin(th) * way[1],
        z + radius * (1 - Math.cos(th)),
      ];
      arcs[j] = prev
        ? arcs[j - 1] +
          Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2])
        : 0;
      prev = p;
    }
    const total = arcs[LOOP_SAMPLES] || 1;
    for (let j = 0; j <= LOOP_SAMPLES; j++) {
      shares[j] =
        (1 - LOOP_EVEN) * (j / LOOP_SAMPLES) + LOOP_EVEN * (arcs[j] / total);
    }
  }
  return (share) => interp(share, shares, thetas);
}

/** A ribbon's samples (its frames bent once) */
export function prepareRibbon(ribbon: AntiGravityRibbon): RibbonTrack {
  const n = ribbon.points.length;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const zs = new Float64Array(n);
  const arc = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    [xs[i], ys[i], zs[i]] = ribbon.points[i];
    if (i > 0) {
      arc[i] = arc[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
    }
  }
  const length = arc[n - 1];
  const way = new Float64Array(n * 2);
  const left = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const dx = xs[b] - xs[a];
    const dy = -(ys[b] - ys[a]);
    const d = Math.hypot(dx, dy) || 1;
    way[i * 2] = dx / d;
    way[i * 2 + 1] = dy / d;
    left[i * 2] = -dy / d;
    left[i * 2 + 1] = dx / d;
  }
  const drawn = new Float64Array(n * 3);
  const turn = new Float64Array(n * 4);
  const shape = ribbon.shape;
  if (shape.type === "loop") {
    // (the loop in the vertical plane of the strip's way at its start: the strip's
    // sideways drift keeps its two ends apart where it crosses itself)
    const chord: V3 = [way[0], way[1], 0];
    const angleAt = loopAngles(
      { xs, ys, zs, arc, length },
      shape.radius,
      chord
    );
    for (let i = 0; i < n; i++) {
      const th = angleAt(arc[i] / (length || 1));
      drawn[i * 3] = xs[i] + shape.radius * Math.sin(th) * chord[0];
      drawn[i * 3 + 1] = -ys[i] + shape.radius * Math.sin(th) * chord[1];
      drawn[i * 3 + 2] = zs[i] + shape.radius * (1 - Math.cos(th));
    }
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const t = unit3([
        drawn[b * 3] - drawn[a * 3],
        drawn[b * 3 + 1] - drawn[a * 3 + 1],
        drawn[b * 3 + 2] - drawn[a * 3 + 2],
      ]);
      const l: V3 = [left[i * 2], left[i * 2 + 1], 0];
      const along = l[0] * t[0] + l[1] * t[1] + l[2] * t[2];
      const side = unit3([
        l[0] - along * t[0],
        l[1] - along * t[1],
        l[2] - along * t[2],
      ]);
      const normal = cross3(t, side);
      const q = turnBetween(
        [way[i * 2], way[i * 2 + 1], 0],
        l,
        t,
        side,
        normal
      );
      turn.set(q, i * 4);
    }
  } else {
    for (let i = 0; i < n; i++) {
      const phi = rollAngle(shape.angles, arc[i] / (length || 1));
      const s = Math.sin(phi / 2);
      const q: Quat = [
        way[i * 2] * s,
        way[i * 2 + 1] * s,
        0,
        Math.cos(phi / 2),
      ];
      turn.set(q, i * 4);
      if (shape.type === "bank") {
        // (its low edge stays where it is: the right one, its left raised)
        const low = -Math.sign(phi) * shape.half;
        const side = quatRotate(q, [left[i * 2], left[i * 2 + 1], 0]);
        drawn[i * 3] = xs[i] + low * (left[i * 2] - side[0]);
        drawn[i * 3 + 1] = -ys[i] + low * (left[i * 2 + 1] - side[1]);
        drawn[i * 3 + 2] = zs[i] - low * side[2];
        continue;
      }
      const up = quatRotate(q, [0, 0, shape.axis]);
      drawn[i * 3] = xs[i] - up[0];
      drawn[i * 3 + 1] = -ys[i] - up[1];
      drawn[i * 3 + 2] = zs[i] + shape.axis - up[2];
    }
  }
  // (the turns kept on one side of the sphere: their blends never flip)
  for (let i = 1; i < n; i++) {
    let dot = 0;
    for (let k = 0; k < 4; k++) {
      dot += turn[i * 4 + k] * turn[(i - 1) * 4 + k];
    }
    if (dot < 0) {
      for (let k = 0; k < 4; k++) {
        turn[i * 4 + k] = -turn[i * 4 + k];
      }
    }
  }
  const reach = ribbon.half + (ribbon.curb ?? 0) + MARGIN;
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
    ribbon,
    xs,
    ys,
    zs,
    arc,
    length,
    reach,
    box: [minX - reach, minY - reach, maxX + reach, maxY + reach],
    way,
    left,
    drawn,
    turn,
  };
}

/** Where on a ribbon's strip a map point is: its segment, its share, its height */
interface RibbonSpot {
  i: number;
  t: number;
  z: number;
}

const SPOT: RibbonSpot = { i: 0, t: 0, z: 0 };

/** The strip's segment under (x, y), null off it (past its ends, too far aside) */
function ribbonSpot(
  track: RibbonTrack,
  x: number,
  y: number,
  level?: number
): RibbonSpot | null {
  const [x0, y0, x1, y1] = track.box;
  if (x < x0 || x > x1 || y < y0 || y > y1) {
    return null;
  }
  const { xs, ys, zs } = track;
  let best = -1;
  let bestDist = Infinity;
  let bestT = 0;
  let bestRaw = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const dx = xs[i + 1] - xs[i];
    const dy = ys[i + 1] - ys[i];
    const len2 = dx * dx + dy * dy || 1;
    const raw = ((x - xs[i]) * dx + (y - ys[i]) * dy) / len2;
    const t = Math.min(1, Math.max(0, raw));
    const px = xs[i] + dx * t - x;
    const py = ys[i] + dy * t - y;
    const dist = px * px + py * py;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
      bestT = t;
      bestRaw = raw;
    }
  }
  // (past either end: off it)
  if (
    best < 0 ||
    bestDist > track.reach * track.reach ||
    (best === 0 && bestRaw < 0) ||
    (best === xs.length - 2 && bestRaw > 1)
  ) {
    return null;
  }
  const z = zs[best] + (zs[best + 1] - zs[best]) * bestT;
  const within = track.ribbon.within ?? RIBBON_LEVEL;
  if (level !== undefined && Math.abs(level - z) > within) {
    return null;
  }
  SPOT.i = best;
  SPOT.t = bestT;
  SPOT.z = z;
  return SPOT;
}

/** The strip's way under (x, y) (radians, as a kart's rotation), null off it */
function wayAt(
  track: RibbonTrack,
  x: number,
  y: number,
  level?: number
): number | null {
  const spot = ribbonSpot(track, x, y, level);
  if (!spot) {
    return null;
  }
  const { i, t } = spot;
  const { way } = track;
  const wx = way[i * 2] + (way[i * 2 + 2] - way[i * 2]) * t;
  const wy = way[i * 2 + 1] + (way[i * 2 + 3] - way[i * 2 + 1]) * t;
  // (`way`: the world's, y up)
  return Math.atan2(wx, -wy);
}

const blendTurn: Quat = [0, 0, 0, 1];

/** The turn at a spot (the two points' blended, normalized) */
function turnAt(track: RibbonTrack, spot: RibbonSpot): Quat {
  const { turn } = track;
  const a = spot.i * 4;
  const b = a + 4;
  let l = 0;
  for (let k = 0; k < 4; k++) {
    blendTurn[k] = turn[a + k] + (turn[b + k] - turn[a + k]) * spot.t;
    l += blendTurn[k] * blendTurn[k];
  }
  l = Math.sqrt(l) || 1;
  for (let k = 0; k < 4; k++) {
    blendTurn[k] /= l;
  }
  return blendTurn;
}

/**
 * The shift from the flat point (x, y) on the strip's height to where it is drawn
 * (world x, y, z) and the turn there; false off the ribbon
 */
function ribbonShift(
  track: RibbonTrack,
  x: number,
  y: number,
  level: number | undefined,
  shift: number[]
): RibbonSpot | null {
  const spot = ribbonSpot(track, x, y, level);
  if (!spot) {
    return null;
  }
  const { i, t } = spot;
  const j = i + 1;
  const { xs, ys, left, drawn } = track;
  const cx = xs[i] + (xs[j] - xs[i]) * t;
  const cy = -(ys[i] + (ys[j] - ys[i]) * t);
  let lx = left[i * 2] + (left[j * 2] - left[i * 2]) * t;
  let ly = left[i * 2 + 1] + (left[j * 2 + 1] - left[i * 2 + 1]) * t;
  const ll = Math.hypot(lx, ly) || 1;
  lx /= ll;
  ly /= ll;
  const u = (x - cx) * lx + (-y - cy) * ly;
  const q = turnAt(track, spot);
  const side = quatRotate(q, [lx * u, ly * u, 0]);
  shift[0] =
    drawn[i * 3] + (drawn[j * 3] - drawn[i * 3]) * t + side[0] - (cx + lx * u);
  shift[1] =
    drawn[i * 3 + 1] +
    (drawn[j * 3 + 1] - drawn[i * 3 + 1]) * t +
    side[1] -
    (cy + ly * u);
  shift[2] =
    drawn[i * 3 + 2] +
    (drawn[j * 3 + 2] - drawn[i * 3 + 2]) * t +
    side[2] -
    spot.z;
  return spot;
}

const RIBBON_SHIFT = [0, 0, 0];

/** The pose of a map point on a ribbon (false off it) */
function poseOnRibbon(
  track: RibbonTrack,
  x: number,
  y: number,
  out: SurfacePose,
  level?: number
): boolean {
  const spot = ribbonShift(track, x, y, level, RIBBON_SHIFT);
  if (!spot) {
    return false;
  }
  const q = turnAt(track, spot);
  const n = quatRotate(q, [0, 0, 1]);
  out.shiftX = RIBBON_SHIFT[0];
  out.shiftY = -RIBBON_SHIFT[1];
  out.lift = RIBBON_SHIFT[2];
  out.nx = n[0];
  out.ny = n[1];
  out.nz = n[2];
  out.angle = Math.acos(Math.max(-1, Math.min(1, n[2])));
  out.strength = 1;
  const { i, t } = spot;
  const wx = track.way[i * 2] + (track.way[i * 2 + 2] - track.way[i * 2]) * t;
  const wy =
    track.way[i * 2 + 1] + (track.way[i * 2 + 3] - track.way[i * 2 + 1]) * t;
  const wl = Math.hypot(wx, wy) || 1;
  out.tx = wx / wl;
  out.ty = -wy / wl;
  out.over = -Infinity;
  out.rigid = true;
  out.rolled = track.ribbon.shape.type !== "loop";
  [out.qx, out.qy, out.qz, out.qw] = q;
  return true;
}

/**
 * A world point (a deck's vertex: x, y, z) on a ribbon's strip moved to where it is
 * drawn (in place); false off it (left where it is)
 */
export function bendOnRibbon(track: RibbonTrack, point: number[]): boolean {
  const spot = ribbonShift(track, point[0], -point[1], point[2], RIBBON_SHIFT);
  if (!spot) {
    return false;
  }
  const q = turnAt(track, spot);
  const up = quatRotate(q, [0, 0, point[2] - spot.z]);
  point[0] += RIBBON_SHIFT[0] + up[0];
  point[1] += RIBBON_SHIFT[1] + up[1];
  point[2] = spot.z + RIBBON_SHIFT[2] + up[2];
  return true;
}
