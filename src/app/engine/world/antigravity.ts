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
  private readonly cross: CrossPoint = { across: 0, z: 0, phi: 0 };

  constructor(readonly zones: AntiGravityZone[]) {
    this.tracks = zones
      .filter((zone) => zone.points.length >= 2)
      .map((zone) => AntiGravity.prepare(zone));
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
   * else). `out` filled otherwise.
   */
  pose(x: number, y: number, out: SurfacePose): boolean {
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
