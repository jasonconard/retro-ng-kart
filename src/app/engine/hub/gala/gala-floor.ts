import { type Kit, TAU, chance, pickOf } from "../riviera/riviera-shapes";
import type { Frame } from "../riviera/riviera-shapes";
import { ROSE, type Spot, TRACK, WING, offTrack } from "./gala-layout";

/**
 * Le sol de la salle de bal : la piste de marbre veiné, son filet doré, le damier, la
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
const VEIN = "#dccdb6";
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

export function ballroomFloor(kit: Kit, f: Frame) {
  const lay = (points: readonly Spot[], color: string, z = LIFT) => {
    for (let k = 2; k < points.length; k++) {
      kit.tri(
        f(...points[0], z),
        f(...points[k - 1], z),
        f(...points[k], z),
        color
      );
    }
  };
  const road: Field = ([u, v]) => TRACK.half - offTrack(u, v);
  const rose: Field = ([u, v]) => Math.hypot(u - ROSE.u, v - ROSE.v) - ROSE.r;
  /** Les veines du marbre : une onde de travers, tracée là où elle s'annule */
  const wave: Field = ([u, v]) =>
    Math.sin(
      u * 0.083 + v * 0.057 + 2.1 * Math.sin(u * 0.031 - v * 0.053) + 0.6
    );

  const marble = (points: readonly Spot[], tone: number) => {
    const color = pickOf(MARBLE, tone);
    const values = points.map((p) => wave(p));
    // (la veine s'amincit et s'épaissit)
    const thin = 0.012 + 0.014 * chance(tone, 3);
    if (Math.min(...values) > thin || Math.max(...values) < -thin) {
      lay(points, color);
      return;
    }
    lay(
      cut(points, (p) => wave(p) - thin),
      color
    );
    lay(
      cut(points, (p) => -wave(p) - thin),
      color
    );
    lay(
      cut(
        cut(points, (p) => wave(p) + thin),
        (p) => thin - wave(p)
      ),
      VEIN
    );
  };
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
  for (let u = WING.u0; u < WING.u1; u += TILE) {
    for (let v = WING.v0; v < WING.v1; v += TILE) {
      const [i, j] = [u / TILE, v / TILE];
      const seed = chance(i, j) * 9;
      // (de grandes dalles de marbre, à peine deux tons)
      const slab = Math.floor(u / (2 * TILE)) + Math.floor(v / (2 * TILE));
      const tile = pickOf((i + j) % 2 ? HONEY : CREAM, seed);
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
