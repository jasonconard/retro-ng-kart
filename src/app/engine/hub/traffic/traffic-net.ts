/**
 * Le réseau des voitures de la ville (traffic.json, tools/hub/city_traffic.py) : ses
 * voies (une par sens, à droite de l'axe de la rue) et, à chaque carrefour, une courbe
 * de chaque voie qui y arrive vers chaque voie qui en part. Tout est en px de la carte
 * (y vers le bas), suivi à pas constant (`Track`). Pur : ni three.js ni l'île.
 */

export interface TrafficInfo {
  /**
   * [x, y, feu] : 0 aucun ; 1 : la tête +y de ses feux règle les rues nord-sud, 2 :
   * les rues est-ouest (l'autre tête, les autres)
   */
  nodes: [number, number, number][];
  roads: {
    a: number;
    b: number;
    /** Demi-chaussée (px) ; le genre (ROAD) ; l'axe d'une voie depuis celui de la rue */
    h: number;
    k: number;
    o: number;
    /** px : du carrefour, où l'on s'arrête (côté a, côté b) */
    t: [number, number];
    /** L'axe de a à b : x, y, ... */
    p: number[];
  }[];
}

export const ROAD = { street: 0, boulevard: 1, quarter: 2 } as const;

/** px : le pas des points d'une voie, d'une courbe */
const STEP = 3;
/** Sous cet angle (radians) une courbe est « tout droit » */
const STRAIGHT = 0.4;
/** Au-delà, un demi-tour */
const UTURN = 2.7;
/** px : deux courbes d'un carrefour plus proches que ça se gênent */
const CONFLICT = 9;

export interface TrackPoint {
  x: number;
  y: number;
}

/** Une ligne suivie à pas constant */
export class Track {
  readonly length: number;
  private readonly xs: Float32Array;
  private readonly ys: Float32Array;
  private readonly step: number;

  constructor(points: readonly (readonly [number, number])[]) {
    const s = [0];
    for (let i = 1; i < points.length; i++) {
      s.push(
        s[i - 1] +
          Math.hypot(
            points[i][0] - points[i - 1][0],
            points[i][1] - points[i - 1][1]
          )
      );
    }
    this.length = s.at(-1);
    const n = Math.max(1, Math.round(this.length / STEP));
    this.step = this.length / n;
    this.xs = new Float32Array(n + 1);
    this.ys = new Float32Array(n + 1);
    let k = 0;
    for (let i = 0; i <= n; i++) {
      const at = (this.length * i) / n;
      while (k < s.length - 2 && s[k + 1] < at) {
        k++;
      }
      const span = s[k + 1] - s[k] || 1;
      const f = Math.min(1, Math.max(0, (at - s[k]) / span));
      this.xs[i] = points[k][0] + (points[k + 1][0] - points[k][0]) * f;
      this.ys[i] = points[k][1] + (points[k + 1][1] - points[k][1]) * f;
    }
  }

  get count(): number {
    return this.xs.length;
  }

  /** Le point à `s` px de son début (prolongé tout droit au-delà de ses bouts) */
  at(s: number, out: TrackPoint): TrackPoint {
    const n = this.xs.length - 1;
    const f = this.step > 0 ? s / this.step : 0;
    const i = Math.min(n - 1, Math.max(0, Math.floor(f)));
    const t = f - i;
    out.x = this.xs[i] + (this.xs[i + 1] - this.xs[i]) * t;
    out.y = this.ys[i] + (this.ys[i + 1] - this.ys[i]) * t;
    return out;
  }

  point(i: number): [number, number] {
    return [this.xs[i], this.ys[i]];
  }
}

export interface Lane {
  readonly is: "lane";
  id: number;
  track: Track;
  from: number;
  to: number;
  road: number;
  kind: number;
  half: number;
  /** Le sens à son bout (unitaire) : l'axe du feu qui la règle */
  end: [number, number];
  links: Link[];
}

export interface Link {
  readonly is: "link";
  id: number;
  track: Track;
  node: number;
  from: Lane;
  to: Lane;
  turn: "straight" | "left" | "right" | "uturn";
}

export type Piece = Lane | Link;

/** Une place possible sur une voie (tous les SPOT px : où une voiture peut naître) */
export interface Spot {
  lane: Lane;
  s: number;
  x: number;
  y: number;
}
const SPOT = 48;
/** px : le carreau où les places sont rangées */
const TILE = 256;

export class TrafficNet {
  readonly lanes: Lane[] = [];
  readonly links: Link[] = [];
  private readonly spots = new Map<number, Spot[]>();
  private readonly clashes = new Map<number, boolean>();

  constructor(readonly info: TrafficInfo) {
    info.roads.forEach((road, index) => {
      const axis: [number, number][] = [];
      for (let i = 0; i < road.p.length; i += 2) {
        axis.push([road.p[i], road.p[i + 1]]);
      }
      const there = laneOf(axis, road.o, road.t[0], road.t[1]);
      const back = laneOf([...axis].reverse(), road.o, road.t[1], road.t[0]);
      this.addLane(there, road.a, road.b, index);
      this.addLane(back, road.b, road.a, index);
    });
    const leaving = new Map<number, Lane[]>();
    for (const lane of this.lanes) {
      const list = leaving.get(lane.from) ?? [];
      list.push(lane);
      leaving.set(lane.from, list);
    }
    for (const lane of this.lanes) {
      const all = leaving.get(lane.to) ?? [];
      const others = all.filter((next) => next.road !== lane.road);
      // (un demi-tour seulement au bout d'une impasse)
      for (const to of others.length > 0 ? others : all) {
        const link = linkOf(this.links.length, lane, to);
        this.links.push(link);
        lane.links.push(link);
      }
    }
    for (const lane of this.lanes) {
      for (let s = 20; s < lane.track.length - 12; s += SPOT) {
        const p = lane.track.at(s, { x: 0, y: 0 });
        const key = tileOf(p.x, p.y);
        const list = this.spots.get(key) ?? [];
        list.push({ lane, s, x: p.x, y: p.y });
        this.spots.set(key, list);
      }
    }
  }

  /** Le réseau de l'île ; null : aucun (l'île sans traffic.json) */
  static async load(base: string): Promise<TrafficNet | null> {
    try {
      const response = await fetch(`${base}traffic.json`);
      return response.ok ? new TrafficNet(await response.json()) : null;
    } catch {
      return null;
    }
  }

  private addLane(
    points: [number, number][],
    from: number,
    to: number,
    road: number
  ) {
    const { k, h } = this.info.roads[road];
    const n = points.length;
    const dx = points[n - 1][0] - points[n - 2][0];
    const dy = points[n - 1][1] - points[n - 2][1];
    const d = Math.hypot(dx, dy) || 1;
    this.lanes.push({
      is: "lane",
      id: this.lanes.length,
      track: new Track(points),
      from,
      to,
      road,
      kind: k,
      half: h,
      end: [dx / d, dy / d],
      links: [],
    });
  }

  /** Les places à moins de `reach` px d'un point */
  spotsNear(x: number, y: number, reach: number, out: Spot[]): Spot[] {
    out.length = 0;
    const r2 = reach * reach;
    for (
      let j = Math.floor((y - reach) / TILE);
      j <= Math.floor((y + reach) / TILE);
      j++
    ) {
      for (
        let i = Math.floor((x - reach) / TILE);
        i <= Math.floor((x + reach) / TILE);
        i++
      ) {
        for (const spot of this.spots.get(j * 4096 + i) ?? []) {
          if ((spot.x - x) ** 2 + (spot.y - y) ** 2 < r2) {
            out.push(spot);
          }
        }
      }
    }
    return out;
  }

  /** Deux courbes d'un même carrefour se gênent (pas deux voitures de la même voie) */
  clash(a: Link, b: Link): boolean {
    if (a === b || a.from === b.from) {
      return false;
    }
    const key = Math.min(a.id, b.id) * 65_536 + Math.max(a.id, b.id);
    let known = this.clashes.get(key);
    if (known === undefined) {
      known = a.to === b.to || nearest(a.track, b.track) < CONFLICT;
      this.clashes.set(key, known);
    }
    return known;
  }

  /**
   * Le feu au bout d'une voie, comme le shader le montre (hub-props.tsl.ts `signal` :
   * la tête +y rouge la première moitié du cycle, l'autre la seconde) : les secondes de
   * vert qui restent (0 : rouge), Infinity sans feu
   */
  green(lane: Lane, time: number, half: number): number {
    const light = this.info.nodes[lane.to][2];
    if (!light) {
      return Infinity;
    }
    const northSouth = Math.abs(lane.end[1]) > Math.abs(lane.end[0]);
    const headY = northSouth === (light === 1);
    const at = (((time % (2 * half)) + 2 * half) % (2 * half)) / half;
    const second = at >= 1;
    if (headY !== second) {
      return 0;
    }
    return (second ? 2 - at : 1 - at) * half;
  }
}

function tileOf(x: number, y: number): number {
  return Math.floor(y / TILE) * 4096 + Math.floor(x / TILE);
}

function nearest(a: Track, b: Track): number {
  let best = Infinity;
  for (let i = 0; i < a.count; i++) {
    const [x, y] = a.point(i);
    for (let j = 0; j < b.count; j++) {
      const [u, v] = b.point(j);
      best = Math.min(best, Math.hypot(x - u, y - v));
    }
  }
  return best;
}

/** Une voie : l'axe de la rue, à `off` px à droite, de `t0` à `t1` px de ses bouts */
function laneOf(
  axis: readonly [number, number][],
  off: number,
  t0: number,
  t1: number
): [number, number][] {
  const line = new Track(axis);
  const from = Math.min(t0, line.length / 2 - 1);
  const to = Math.max(line.length - t1, line.length / 2 + 1);
  const n = axis.length > 2 ? Math.max(1, Math.round((to - from) / 6)) : 1;
  const a = { x: 0, y: 0 };
  const b = { x: 0, y: 0 };
  const p = { x: 0, y: 0 };
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const s = from + ((to - from) * i) / n;
    line.at(s, p);
    line.at(Math.max(0, s - 4), a);
    line.at(Math.min(line.length, s + 4), b);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    // (la droite du sens de la marche, y vers le bas : (-dy, dx))
    out.push([p.x - (dy / d) * off, p.y + (dx / d) * off]);
  }
  return out;
}

function linkOf(id: number, from: Lane, to: Lane): Link {
  const n = from.track.count;
  const p0 = from.track.point(n - 1);
  const p1 = to.track.point(0);
  const d0 = from.end;
  const [qx, qy] = to.track.point(1);
  const dl = Math.hypot(qx - p1[0], qy - p1[1]) || 1;
  const d1: [number, number] = [(qx - p1[0]) / dl, (qy - p1[1]) / dl];
  const cross = d0[0] * d1[1] - d0[1] * d1[0];
  const dot = d0[0] * d1[0] + d0[1] * d1[1];
  const angle = Math.atan2(cross, dot);
  const gap = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  let points: [number, number][];
  let turn: Link["turn"] = "straight";
  if (Math.abs(angle) > UTURN) {
    turn = "uturn";
    points = bezier(p0, d0, p1, d1, Math.max(gap, 14) * 0.67);
  } else if (Math.abs(angle) < STRAIGHT) {
    points = gap < 1 ? [p0, p1] : bezier(p0, d0, p1, d1, gap * 0.35);
  } else {
    // (y vers le bas : un virage à droite tourne dans le sens positif)
    turn = angle > 0 ? "right" : "left";
    points = corner(p0, d0, p1, d1, angle, cross, gap, from, turn);
  }
  if (gap < 1 && points.length === 2) {
    points = [p0, [p0[0] + d0[0], p0[1] + d0[1]]];
  }
  return {
    is: "link",
    id,
    track: new Track(points),
    node: from.to,
    from,
    to,
    turn,
  };
}

/** Un virage : tout droit, un arc, tout droit ; un arc souple si les voies se croisent mal */
function corner(
  p0: [number, number],
  d0: [number, number],
  p1: [number, number],
  d1: [number, number],
  angle: number,
  cross: number,
  gap: number,
  from: Lane,
  turn: "left" | "right"
): [number, number][] {
  const rx = p1[0] - p0[0];
  const ry = p1[1] - p0[1];
  const ta = (rx * d1[1] - ry * d1[0]) / cross;
  const tb = (rx * d0[1] - ry * d0[0]) / cross;
  const before = ta;
  const after = -tb;
  if (before < 3 || after < 3) {
    return bezier(p0, d0, p1, d1, gap * 0.4);
  }
  const wide = from.half > 20;
  const radius = turn === "left" ? (wide ? 30 : 18) : wide ? 20 : 12;
  const half = Math.abs(angle) / 2;
  const t = Math.min(before, after, radius * Math.tan(half));
  const r = t / Math.tan(half);
  const a: [number, number] = [
    p0[0] + d0[0] * (before - t),
    p0[1] + d0[1] * (before - t),
  ];
  const b: [number, number] = [
    p1[0] - d1[0] * (after - t),
    p1[1] - d1[1] * (after - t),
  ];
  const arc = bezier(a, d0, b, d1, (4 / 3) * Math.tan(half / 2) * r);
  return [p0, ...arc, p1];
}

function bezier(
  p0: [number, number],
  d0: [number, number],
  p1: [number, number],
  d1: [number, number],
  handle: number
): [number, number][] {
  const out: [number, number][] = [];
  const c0 = [p0[0] + d0[0] * handle, p0[1] + d0[1] * handle];
  const c1 = [p1[0] - d1[0] * handle, p1[1] - d1[1] * handle];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    out.push([
      w[0] * p0[0] + w[1] * c0[0] + w[2] * c1[0] + w[3] * p1[0],
      w[0] * p0[1] + w[1] * c0[1] + w[2] * c1[1] + w[3] * p1[1],
    ]);
  }
  return out;
}
