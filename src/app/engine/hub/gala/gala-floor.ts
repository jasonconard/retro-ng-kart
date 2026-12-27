import {
  chance,
  type Frame,
  type Kit,
  pickOf,
  TAU,
} from "../riviera/riviera-shapes";
import { offTrack, ROSE, type Spot, TRACK, WING } from "./gala-layout";

/**
 * Le sol de la salle de bal : la piste de marbre, son filet doré, le damier, la
 * rosace. Découpé au trait (chaque facette coupée sur le bord de la piste), sans image :
 * net d'aussi près qu'on veut.
 */

/** Juste au-dessus du terrain, qu'il cache */
export const LIFT = 0.3;
const TILE = 20;
const FINE = 5;

const HONEY = ["#c98b4c", "#c18244", "#d09455"] as const;
const CREAM = ["#f6e7c8", "#f1dfbb", "#f9ecd2"] as const;
const MARBLE = ["#f5eee3", "#efe6d8"] as const;
const GILT = "#e2ac3c";

type Field = (p: Spot) => number;

/** La part d'un contour convexe où `field` est positif (sa ligne zéro tracée droit) */
export function cut(points: readonly Spot[], field: Field): Spot[] {
  const out: Spot[] = [];
  points.forEach((p, k) => {
    const q = points[(k + 1) % points.length];
    const [a, b] = [field(p), field(q)];
    if (a >= 0) {
      out.push(p);
    }
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return out;
}

const square = (u: number, v: number, size: number): Spot[] => [
  [u, v],
  [u + size, v],
  [u + size, v + size],
  [u, v + size],
];

/** Un sol de salle : ses murs, ses deux bois ou marbres, la distance à l'axe de la piste */
export interface Laid {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  tiles: readonly [readonly string[], readonly string[]];
  off: (u: number, v: number) => number;
  /** Un cercle laissé libre (la rosace) */
  round?: { u: number; v: number; r: number };
}

export function ballroomFloor(kit: Kit, f: Frame) {
  layFloor(kit, f, {
    ...WING,
    tiles: [CREAM, HONEY],
    off: offTrack,
    round: ROSE,
  });
  rosace(kit, f);
}

const layer =
  (kit: Kit, f: Frame) =>
  (points: readonly Spot[], color: string, z = LIFT) => {
    for (let k = 2; k < points.length; k++) {
      kit.tri(
        f(...points[0], z),
        f(...points[k - 1], z),
        f(...points[k], z),
        color
      );
    }
  };

export function layFloor(
  kit: Kit,
  f: Frame,
  { u0, u1, v0, v1, tiles, off, round: hole }: Laid
) {
  const lay = layer(kit, f);
  const road: Field = ([u, v]) => TRACK.half - off(u, v);
  const rose: Field = ([u, v]) =>
    hole ? Math.hypot(u - hole.u, v - hole.v) - hole.r : 1e6;
  const marble = (points: readonly Spot[], tone: number) =>
    lay(points, pickOf(MARBLE, tone));
  const patch = (points: readonly Spot[], tone: number, tile: string) => {
    const values = points.map((p) => road(p));
    const [low, high] = [Math.min(...values), Math.max(...values)];
    if (low >= TRACK.gilt) {
      marble(points, tone);
    } else if (high <= 0) {
      const away = points.map((p) => rose(p));
      if (Math.max(...away) > 0) {
        lay(Math.min(...away) >= 0 ? points : cut(points, rose), tile);
      }
    } else {
      marble(
        cut(points, (p) => road(p) - TRACK.gilt),
        tone
      );
      lay(
        cut(cut(points, road), (p) => TRACK.gilt - road(p)),
        GILT
      );
      lay(
        cut(points, (p) => -road(p)),
        tile
      );
    }
  };
  for (let u = u0; u < u1; u += TILE) {
    for (let v = v0; v < v1; v += TILE) {
      const [i, j] = [u / TILE, v / TILE];
      const seed = chance(i, j) * 9;
      // (de grandes dalles de marbre, à peine deux tons)
      const slab = Math.floor(u / (2 * TILE)) + Math.floor(v / (2 * TILE));
      const tile = pickOf(tiles[(i + j) % 2 ? 1 : 0], seed);
      const middle: Spot = [u + TILE / 2, v + TILE / 2];
      const near = Math.abs(road(middle)) < TILE;
      const round = Math.abs(rose(middle)) < TILE;
      // (fin sur les bords et dans le marbre, d'une pièce ailleurs)
      const size = near || round || road(middle) > 0 ? FINE : TILE;
      for (let a = 0; a < TILE; a += size) {
        for (let b = 0; b < TILE; b += size) {
          patch(square(u + a, v + b, size), slab, tile);
        }
      }
    }
  }
}

function rosace(kit: Kit, f: Frame) {
  const lay = layer(kit, f);
  // La rosace : un soleil de marbre et de bois dans son anneau doré
  const at = (r: number, k: number, sides: number): Spot => {
    const a = (k / sides) * TAU;
    return [ROSE.u + Math.cos(a) * r, ROSE.v + Math.sin(a) * r];
  };
  const z = LIFT + 0.05;
  for (let k = 0; k < 48; k++) {
    const ring = (r0: number, r1: number, color: string) =>
      lay(
        [at(r0, k, 48), at(r1, k, 48), at(r1, k + 1, 48), at(r0, k + 1, 48)],
        color,
        z
      );
    ring(43, 46.6, GILT);
    ring(34, 43, k % 2 ? "#8e3b2f" : CREAM[0]);
    ring(32, 34, GILT);
  }
  for (let k = 0; k < 16; k++) {
    const middle: Spot = [ROSE.u, ROSE.v];
    const tip = at(k % 2 ? 23 : 32, k, 16);
    const [left, right] = [at(12, k - 0.5, 16), at(12, k + 0.5, 16)];
    lay([middle, left, tip], k % 2 ? "#a4553a" : "#e8b858", z);
    lay([middle, tip, right], k % 2 ? "#8a4330" : "#cf9738", z);
    // (le fond entre les pointes, jusqu'à l'anneau)
    const next = at(k % 2 ? 32 : 23, k + 1, 16);
    const rim = [0, 1, 2, 3].map((n) => at(32.1, k * 3 + n, 48));
    lay([right, tip, ...rim, next], CREAM[1], z - 0.02);
  }
}
