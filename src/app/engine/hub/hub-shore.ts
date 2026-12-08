/**
 * The waterline: a facet with one or two water points is cut where the water meets the
 * land, the water part flat at its points' surface, the land part keeping its heights
 * down to the water (the bank meets the water on a clean line: no water climbing a
 * bank, no land dipping into it). The cut on an edge depends only on its two points:
 * the neighbors agree (no crack). The chunks and the far island draw it, the island's
 * heightAt and isWater follow it (the kart sits on the drawn bank).
 */

/**
 * Where the waterline cuts an edge from a water point to a land point (share of the
 * way) without a smooth shore: halfway
 */
export const WATERLINE = 0.5;
/** The cut never closer than this to a point (share): no sliver facets */
const CUT_MARGIN = 0.12;

/**
 * Where the waterline cuts the edge from a water point to a land point, by their
 * smooth shore values (Island.pointShore: > 0 in the water, < 0 on land): where it
 * crosses 0 (a smooth line along the shore, not the cells' stairs); halfway when they
 * are missing or disagree with the points (a river widened far away)
 */
export function cutShare(water: number, land: number): number {
  if (!(water > 0) || !(land < 0)) {
    return WATERLINE;
  }
  const t = water / (water - land);
  return Math.min(1 - CUT_MARGIN, Math.max(CUT_MARGIN, t));
}

/** Where to cut the edge from the facet's water point `w` to its land point `l` */
export type CutAt = (w: number, l: number) => number;

const HALFWAY: CutAt = () => WATERLINE;

export interface ShoreVertex {
  x: number;
  y: number;
  z: number;
  /** The facet's point (0-2) it comes from (for the water part: a water point) */
  from: number;
  /** On the waterline */
  line: boolean;
}

type V3 = readonly [number, number, number];
type Emit = (a: ShoreVertex, b: ShoreVertex, c: ShoreVertex) => void;

/**
 * A facet with 1 or 2 water points (`water`) cut along the waterline (`cutAt`: on each
 * edge from a water point to a land point): its water part (flat at its water points'
 * surface) to `onWater`, its land part to `onLand`, as triangles (the facet's winding
 * kept)
 */
export function clipShore(
  p: readonly V3[],
  water: readonly boolean[],
  onWater: Emit,
  onLand: Emit,
  cutAt: CutAt = HALFWAY
) {
  const wet = (water[0] ? 1 : 0) + (water[1] ? 1 : 0) + (water[2] ? 1 : 0);
  const k0 = wet === 1 ? water.indexOf(true) : water.indexOf(false);
  const k1 = (k0 + 1) % 3;
  const k2 = (k0 + 2) % 3;
  const at = (k: number): ShoreVertex => ({
    x: p[k][0],
    y: p[k][1],
    z: p[k][2],
    from: k,
    line: false,
  });
  // (on the edge from the water point w to the land point l, at w's surface)
  const cut = (w: number, l: number): ShoreVertex => {
    const t = cutAt(w, l);
    return {
      x: p[w][0] + (p[l][0] - p[w][0]) * t,
      y: p[w][1] + (p[l][1] - p[w][1]) * t,
      z: p[w][2],
      from: w,
      line: true,
    };
  };
  if (wet === 1) {
    const c1 = cut(k0, k1);
    const c2 = cut(k0, k2);
    onWater(at(k0), c1, c2);
    onLand(c1, at(k1), at(k2));
    onLand(c1, at(k2), c2);
  } else {
    const c1 = cut(k1, k0);
    const c2 = cut(k2, k0);
    onLand(at(k0), c1, c2);
    onWater(c1, at(k1), at(k2));
    onWater(c1, at(k2), c2);
  }
}

/** The facet's corners in barycentric coordinates (x, y: the first two weights) */
const CORNERS: V3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 0],
];

/**
 * A point of a facet (its barycentric coordinates `l`, the heights `z` of the facet's
 * points, which of them are water): its height and whether it is in the water, as
 * clipShore draws the facet with the same cuts (a facet all water or all land: as it
 * is)
 */
export function shoreAt(
  l: readonly number[],
  z: readonly number[],
  water: readonly boolean[],
  out: { z: number; wet: boolean },
  cutAt: CutAt = HALFWAY
) {
  const wet = (water[0] ? 1 : 0) + (water[1] ? 1 : 0) + (water[2] ? 1 : 0);
  out.z = l[0] * z[0] + l[1] * z[1] + l[2] * z[2];
  out.wet = wet === 3;
  if (wet === 0 || wet === 3) {
    return;
  }
  // The facet cut in its barycentric space: the piece holding the point
  const p: V3[] = CORNERS.map((c, k) => [c[0], c[1], z[k]]);
  const px = l[0];
  const py = l[1];
  let found = false;
  const test =
    (inWater: boolean) => (a: ShoreVertex, b: ShoreVertex, c: ShoreVertex) => {
      if (found) {
        return;
      }
      const d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
      if (Math.abs(d) < 1e-12) {
        return;
      }
      const u = ((b.y - c.y) * (px - c.x) + (c.x - b.x) * (py - c.y)) / d;
      const v = ((c.y - a.y) * (px - c.x) + (a.x - c.x) * (py - c.y)) / d;
      const w = 1 - u - v;
      const eps = -1e-9;
      if (u < eps || v < eps || w < eps) {
        return;
      }
      found = true;
      out.z = u * a.z + v * b.z + w * c.z;
      out.wet = inWater;
    };
  clipShore(p, water, test(true), test(false), cutAt);
}

/** The lava's edge: the points around each point looked at (a disc, in points) */
export const LAVA_EDGE_REACH = 2;

/**
 * The lava's smooth edge per point (as Island.pointShore for the water: > 0 in the
 * lava, < 0 out of it, its sign always the point's own flag): the share of lava points
 * in a disc of LAVA_EDGE_REACH around it, less a half. `words`: the points' words with
 * a margin of `margin` (>= LAVA_EDGE_REACH) round the `side` x `side` points; `flag`:
 * the lava's bit. A facet with one or two lava points is cut where it crosses 0
 * (cutShare): the lava flat at its surface, the bank down to it, a smooth line, no
 * lava climbing the banks in teeth
 */
export function lavaEdge(
  words: ArrayLike<number>,
  side: number,
  margin: number,
  flag: number
): Float32Array {
  const ext = side + 2 * margin;
  const r = Math.min(margin, LAVA_EDGE_REACH);
  const offsets: number[] = [];
  for (let dj = -r; dj <= r; dj++) {
    for (let di = -r; di <= r; di++) {
      if (di * di + dj * dj <= (r + 0.5) * (r + 0.5)) {
        offsets.push(dj * ext + di);
      }
    }
  }
  const out = new Float32Array(side * side);
  for (let b = 0; b < side; b++) {
    for (let a = 0; a < side; a++) {
      const center = (b + margin) * ext + a + margin;
      let n = 0;
      for (const offset of offsets) {
        if (words[center + offset] & flag) {
          n++;
        }
      }
      const v = n / offsets.length - 0.5;
      out[b * side + a] =
        words[center] & flag ? Math.max(v, 0.02) : Math.min(v, -0.02);
    }
  }
  return out;
}
