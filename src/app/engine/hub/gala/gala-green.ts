import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import {
  chance,
  dome,
  type Frame,
  INK,
  type Kit,
  model,
  pickOf,
  TAU,
} from "../riviera/riviera-shapes";
import type { TreeKind } from "./gala-grounds-layout";
import type { Spot } from "./gala-layout";
import { bouquet, plants } from "./gala-room";

/**
 * De quoi planter et meubler le jardin du palais : haies taillées, arbres, statues, urnes,
 * bancs, lanternes, bassins. Dans la lumière de l'île (gala-view.ts).
 */

export const GREEN = {
  yew: "#3d7a3a",
  yewTop: "#5a9c48",
  yewDark: "#2f6331",
  leaf: "#5fa548",
  leafLight: "#7cbd55",
  bark: "#7a5638",
  marble: "#f3eee2",
  shade: "#d8cfbb",
  stone: "#dccba6",
  water: "#4fb4d3",
  waterLight: "#8ad6e6",
  foam: "#eafaff",
  roses: ["#d92f4b", "#f0688a", "#fff3ee", "#f4a63a"],
} as const;

/** Une haie taillée le long d'une ligne : deux tons par pan, le dessus plus clair */
export function hedgeRow(
  kit: Kit,
  f: Frame,
  line: readonly Spot[],
  half: number,
  high: number,
  low = 0
) {
  const closed =
    line.length > 2 &&
    Math.hypot(line[0][0] - line.at(-1)![0], line[0][1] - line.at(-1)![1]) <
      0.1;
  const count = line.length;
  const side = (k: number): Spot => {
    const a = line[k === 0 ? (closed ? count - 2 : 0) : k - 1];
    const b = line[k === count - 1 ? (closed ? 1 : k) : k + 1];
    const c = line[k];
    const unit = (p: Spot, q: Spot): Spot => {
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [-(q[1] - p[1]) / long, (q[0] - p[0]) / long];
    };
    const n = b === c ? unit(a, c) : unit(c, b);
    const m = a === c ? n : unit(a, c);
    const [x, y] = [m[0] + n[0], m[1] + n[1]];
    // (l'onglet : la haie garde son épaisseur dans un angle)
    const grow = 2 / Math.max(0.7, x * x + y * y);
    return [x * grow, y * grow];
  };
  const at = (k: number, off: number, z: number): Vec => {
    const [x, y] = side(k);
    return f(line[k][0] + x * off, line[k][1] + y * off, z);
  };
  for (let k = 1; k < count; k++) {
    for (const way of [-1, 1]) {
      const off = way * half;
      kit.quad(
        at(k - 1, off, low),
        at(k, off, low),
        at(k, off * 0.9, high),
        at(k - 1, off * 0.9, high),
        (k + (way > 0 ? 1 : 0)) % 2 ? GREEN.yew : GREEN.yewDark
      );
    }
    kit.quad(
      at(k - 1, -half * 0.9, high),
      at(k, -half * 0.9, high),
      at(k, half * 0.9, high),
      at(k - 1, half * 0.9, high),
      k % 2 ? GREEN.yewTop : "#64a650"
    );
  }
  if (!closed) {
    for (const k of [0, count - 1]) {
      kit.quad(
        at(k, -half, low),
        at(k, half, low),
        at(k, half * 0.9, high),
        at(k, -half * 0.9, high),
        GREEN.yewDark
      );
    }
  }
}

/** Un arbre du jardin, selon sa sorte */
export function tree(
  kit: Kit,
  f: Frame,
  [u, v, kind]: readonly [number, number, TreeKind]
) {
  const at: Spot = [u, v];
  const size = 0.9 + 0.2 * chance(u, v);
  const sides = kit.far ? 5 : 9;
  const { b } = kit;
  switch (kind) {
    case "cone": {
      kit.drum(f, at, [0, 1.4], 0.8, 0.7, 5, GREEN.bark);
      kit.drum(f, at, [1.2, 15 * size], 3.4, 0.3, sides, GREEN.yew);
      break;
    }
    case "tall": {
      kit.drum(f, at, [0, 2], 1.1, 1, 5, GREEN.bark);
      kit.drum(f, at, [1.6, 10], 2.4, 4.2, sides, GREEN.yewDark);
      kit.drum(f, at, [10, 22], 4.2, 3.4, sides, GREEN.yew);
      kit.drum(f, at, [22, 38 * size], 3.4, 0.3, sides, GREEN.yewTop);
      break;
    }
    case "ball": {
      kit.drum(f, at, [0, 12], 0.8, 0.6, 5, GREEN.bark);
      b.blob(f(u, v, 4), 3.6, 3.2, GREEN.yew, 0.05);
      b.blob(f(u, v, 9.6), 2.7, 2.4, GREEN.yewTop, 0.05);
      b.blob(f(u, v, 13.8), 1.7, 1.7, GREEN.yew, 0.05);
      break;
    }
    case "round": {
      kit.drum(f, at, [0, 15], 2, 1.4, 6, GREEN.bark);
      b.blob(f(u, v, 24 * size), 13 * size, 11 * size, GREEN.leaf, 0.14);
      if (!kit.far) {
        const a = chance(v, u) * TAU;
        b.blob(
          f(u + Math.cos(a) * 7, v + Math.sin(a) * 7, 20),
          8,
          7,
          GREEN.yewTop,
          0.16
        );
        b.blob(
          f(u - Math.cos(a) * 6, v - Math.sin(a) * 6, 29),
          7.5,
          6.5,
          GREEN.leafLight,
          0.16
        );
      }
      break;
    }
    default: {
      if (kit.far) {
        b.blob(f(u, v, 12), 5, 5, GREEN.leaf, 0.1);
      } else {
        plants(kit, f, [[u, v, u + v]]);
      }
    }
  }
}

/** Une urne de fleurs sur son dé de pierre */
export function urn(kit: Kit, f: Frame, [u, v]: Spot) {
  const at: Spot = [u, v];
  kit.slab(f, [u - 1.9, u + 1.9], [v - 1.9, v + 1.9], [0, 4], GREEN.stone);
  kit.slab(f, [u - 2.3, u + 2.3], [v - 2.3, v + 2.3], [4, 4.7], GREEN.marble);
  kit.drum(f, at, [4.7, 5.6], 0.9, 0.6, 8, GREEN.shade);
  kit.drum(f, at, [5.6, 7.6], 0.8, 2, 8, GREEN.marble);
  bouquet(kit, f(u, v, 8.8), 2.3, u);
}

/** Une statue de marbre, un bras levé */
export function statue(
  kit: Kit,
  f: Frame,
  [u, v, way]: readonly [number, number, number]
) {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  const g: Frame = (a, o, z) => f(u + a * c - o * s, v + a * s + o * c, z);
  const { b } = kit;
  kit.slab(g, [-2.6, 2.6], [-2.6, 2.6], [0, 1.2], GREEN.shade);
  kit.slab(g, [-2, 2], [-2, 2], [1.2, 5.6], GREEN.stone);
  kit.slab(g, [-2.4, 2.4], [-2.4, 2.4], [5.6, 6.4], GREEN.marble);
  b.prism(g(0, 0, 6.4), g(0.2, 0, 11), 1.5, 0.9, 8, GREEN.marble);
  b.prism(g(0.2, 0, 11), g(0, 0, 13.6), 0.9, 1.15, 8, GREEN.marble);
  b.blob(g(0.2, 0, 15), 0.9, 1.05, GREEN.marble, 0.02);
  b.prism(g(0, 1, 13.2), g(0.8, 1.9, 15.4), 0.34, 0.3, 5, GREEN.marble);
  b.prism(g(0.8, 1.9, 15.4), g(1, 1.6, 17.6), 0.3, 0.26, 5, GREEN.marble);
  b.blob(g(1, 1.6, 18.2), 0.9, 0.7, INK.gold, 0.05);
  b.prism(g(0, -1, 13.2), g(0.9, -1.4, 10.4), 0.34, 0.28, 5, GREEN.shade);
}

export function lantern(kit: Kit, f: Frame, [u, v]: Spot) {
  const at: Spot = [u, v];
  kit.drum(f, at, [0, 1.6], 1.4, 0.9, 6, GREEN.stone);
  kit.drum(f, at, [1.6, 15], 0.45, 0.35, 6, INK.iron);
  kit.drum(f, at, [5, 5.7], 0.7, 0.7, 6, INK.gold);
  kit.drum(f, at, [15, 15.6], 1.2, 1.2, 6, INK.iron);
  kit.b.prism(
    f(u, v, 15.6),
    f(u, v, 18.4),
    0.9,
    1.25,
    6,
    INK.warm,
    INK.warm,
    true
  );
  kit.drum(f, at, [18.4, 20], 1.5, 0.2, 6, INK.iron);
  kit.b.blob(f(u, v, 20.3), 0.4, 0.45, INK.gold, 0.05);
}

export function bench(
  kit: Kit,
  f: Frame,
  [u, v, way]: readonly [number, number, number]
) {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  const g: Frame = (a, o, z) => f(u + a * c - o * s, v + a * s + o * c, z);
  kit.slab(g, [-1.5, 1.5], [-6, 6], [2.4, 3.1], INK.teak);
  kit.slab(g, [-1.7, -1.3], [-6, 6], [3.8, 6.4], INK.teak);
  for (const o of [-5, 5]) {
    kit.slab(g, [-1.6, 1.4], [o - 0.5, o + 0.5], [0, 2.4], INK.iron);
    kit.slab(g, [-1.8, -1.4], [o - 0.4, o + 0.4], [2.4, 6.6], INK.iron);
  }
}

/** Un massif de roses dans sa bordure de buis */
export function roseBed(
  kit: Kit,
  f: Frame,
  [u0, u1, v0, v1]: readonly [number, number, number, number],
  seed: number
) {
  hedgeRow(
    kit,
    f,
    [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
      [u0, v0],
    ],
    1.6,
    3.4
  );
  kit.quad(f(u0, v0, 1), f(u1, v0, 1), f(u1, v1, 1), f(u0, v1, 1), "#4f8a40");
  if (kit.far) {
    return;
  }
  const step = 5.4;
  const [across, down] = [
    Math.max(1, Math.floor((u1 - u0 - 6) / step)),
    Math.max(1, Math.floor((v1 - v0 - 6) / step)),
  ];
  for (let i = 0; i <= across; i++) {
    for (let j = 0; j <= down; j++) {
      const n = chance(i + seed * 7, j);
      const [u, v] = [
        (u0 + u1) / 2 + (i - across / 2) * step + n - 0.5,
        (v0 + v1) / 2 + (j - down / 2) * step + chance(j, i + seed) - 0.5,
      ];
      const ring = Math.min(i, across - i, j, down - j);
      tuft(kit, f, u, v, 1, pickOf(GREEN.roses, ring + seed), 2.1);
    }
  }
}

/** Une touffe fleurie : une petite pyramide */
export function tuft(
  kit: Kit,
  f: Frame,
  u: number,
  v: number,
  z: number,
  color: string,
  r = 1.8
) {
  const turn = chance(u, v) * 2;
  const at = (k: number): Vec =>
    f(
      u + Math.cos(turn + (k / 4) * TAU) * r,
      v + Math.sin(turn + (k / 4) * TAU) * r,
      z
    );
  for (let k = 0; k < 4; k++) {
    kit.tri(at(k), at(k + 1), f(u, v, z + r * 1.5), color);
  }
}

/** Un grand bassin rond : sa margelle, son eau, ses vasques (`tiers`) */
export function pond(
  kit: Kit,
  f: Frame,
  { u, v, r }: { u: number; v: number; r: number },
  tiers: number
) {
  const at: Spot = [u, v];
  const sides = kit.far ? 10 : 28;
  const k = r / 36;
  dome(
    kit,
    f,
    at,
    [
      [r + 1.6, 0],
      [r + 1.6, 1.4],
      [r, 1.6],
      [r, 5],
      [r - 3, 5.4],
      [r - 3, 2],
    ],
    sides,
    [GREEN.marble, GREEN.stone]
  );
  kit.drum(f, at, [2, 3.4], r - 2.8, r - 2.8, sides, GREEN.water);
  if (!kit.far) {
    for (let n = 0; n < sides; n += 2) {
      // (des reflets clairs, en rond)
      const [a, b] = [(n / sides) * TAU, ((n + 1.2) / sides) * TAU];
      const p = (t: number, away: number): Vec =>
        f(u + Math.cos(t) * away, v + Math.sin(t) * away, 3.55);
      const away = r * (0.55 + 0.26 * chance(n, r));
      kit.quad(
        p(a, away),
        p(b, away),
        p(b, away + 1.1),
        p(a, away + 1.1),
        GREEN.waterLight
      );
    }
  }
  let z = 2;
  for (let n = 0; n < tiers; n++) {
    const wide = (15 - n * 5) * k;
    const tall = (10 - n * 1.6) * k;
    kit.drum(f, at, [z, z + tall], wide * 0.32, wide * 0.22, 8, GREEN.marble);
    kit.drum(
      f,
      at,
      [z + tall - 2 * k, z + tall],
      wide * 0.3,
      wide,
      kit.far ? 8 : 16,
      GREEN.stone
    );
    kit.drum(
      f,
      at,
      [z + tall, z + tall + 0.6],
      wide,
      wide * 0.96,
      kit.far ? 8 : 16,
      GREEN.marble,
      GREEN.waterLight
    );
    z += tall;
  }
  return z;
}

/** Les jets d'un bassin de rayon 36, autour de son milieu : à part, ils respirent */
export function jetsModel(): BufferGeometry {
  return model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    const spray = (
      from: Spot,
      to: Spot,
      peak: number,
      turn: number,
      w: number
    ) => {
      const parts = 6;
      const p = (t: number, side: number): Vec => {
        const away = from[0] + (to[0] - from[0]) * t;
        const z = from[1] + (to[1] - from[1]) * t + peak * 4 * t * (1 - t);
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        return f(c * away - s * side, s * away + c * side, z);
      };
      for (let n = 0; n < parts; n++) {
        const [t0, t1] = [n / parts, (n + 1) / parts];
        const [a, b] = [w * (0.5 + t0), w * (0.5 + t1)];
        kit.quad(
          p(t0, -a),
          p(t0, a),
          p(t1, b),
          p(t1, -b),
          n % 2 ? GREEN.foam : "#c9eef7"
        );
      }
    };
    for (let k = 0; k < 12; k++) {
      spray([4, 20], [14, 12], 5, (k / 12) * TAU, 0.5);
    }
    for (let k = 0; k < 16; k++) {
      spray([33, 5], [17, 4], 9, (k / 16) * TAU, 0.45);
    }
    kit.drum(f, [0, 0], [19, 36], 1.1, 0.25, 6, GREEN.foam);
    for (let k = 0; k < 6; k++) {
      spray([0.4, 34], [6.5, 21], 3, (k / 6) * TAU + 0.3, 0.5);
    }
  });
}
