import type { Vec } from "../../world/lowpoly";
import {
  chance,
  type Frame,
  type Kit,
  pickOf,
} from "../riviera/riviera-shapes";
import type { Spot } from "./foundry-layout";

/** Les couleurs et les gestes de la cité des forges : pierre noire, cuivre, feu */
export const ORE = {
  stones: ["#433c49", "#3f3845", "#474050", "#443d4b", "#3d3642"],
  trim: "#6d6372",
  trimDark: "#575060",
  slab: ["#4d4653", "#565060", "#474050"],
  fur: "#75606f",
  furLight: "#8d7685",
  pink: "#ef9a8c",
  copper: "#c9753c",
  copperLight: "#e39a5c",
  copperDark: "#97512a",
  patina: "#5a9c88",
  brass: "#dba844",
  iron: "#3d3b47",
  ironLight: "#5c5a68",
  wood: "#80502f",
  woodDark: "#5a3722",
  hot: "#ff7a1e",
  hotter: "#ffb43c",
  white: "#ffe9a8",
  glass: "#ffb04a",
  coal: "#242028",
} as const;

/** Une ligne de hauteurs : le bas ou le haut d'un mur en `s` */
export type Edge = (s: number) => number;
export const flat =
  (z: number): Edge =>
  () =>
    z;

/** Un mur de pierres taillées, de s0 à s1, entre deux lignes ; `cuts` : où elles plient */
export function masonry(
  kit: Kit,
  g: Frame,
  [s0, s1]: Spot,
  low: Edge,
  high: Edge,
  {
    cuts = [],
    wide = 13,
    tall = 9,
    seed = 0,
    o = 0,
  }: {
    cuts?: readonly number[];
    wide?: number;
    tall?: number;
    seed?: number;
    o?: number;
  } = {}
) {
  if (kit.far) {
    [wide, tall] = [1e3, 1e3];
  }
  const count = Math.max(1, Math.round((s1 - s0) / wide));
  const grid = [
    ...Array.from(
      { length: count + 1 },
      (_, k) => s0 + ((s1 - s0) * k) / count
    ),
    ...cuts.filter((s) => s > s0 && s < s1),
  ]
    .sort((a, b) => a - b)
    .filter((s, k, all) => k === 0 || s - all[k - 1] > 0.05);
  // (un rien à l'intérieur de chaque colonne : une marche du profil reste franche)
  for (let k = 1; k < grid.length; k++) {
    const [a, b] = [grid[k - 1], grid[k]];
    const [a1, b1] = [a + 0.02, b - 0.02];
    const [la, lb, ha, hb] = [low(a1), low(b1), high(a1), high(b1)];
    const top = Math.max(ha, hb);
    for (let n = 0; n * tall < top; n++) {
      const cut = (z: number, l: number, h: number) =>
        Math.min(h, Math.max(l, z));
      const [z0, z1] = [n * tall, (n + 1) * tall];
      const [pa, pb] = [cut(z0, la, ha), cut(z0, lb, hb)];
      const [qa, qb] = [cut(z1, la, ha), cut(z1, lb, hb)];
      if (qa - pa < 0.01 && qb - pb < 0.01) {
        continue;
      }
      kit.quad(
        g(a, o, pa),
        g(b, o, pb),
        g(b, o, qb),
        g(a, o, qa),
        pickOf(ORE.stones, chance(k + seed, n) * 99)
      );
    }
  }
}

/** L'arc d'une porte : de sa naissance gauche à la droite, `grow` px plus grand */
export const arch = (
  {
    v,
    half,
    spring,
    top,
  }: { v: number; half: number; spring: number; top: number },
  parts: number,
  grow = 0
): Spot[] =>
  Array.from({ length: parts + 1 }, (_, k): Spot => {
    const a = Math.PI * (1 - k / parts);
    return [
      v + Math.cos(a) * (half + grow),
      spring + Math.sin(a) * (top - spring + grow),
    ];
  });

/** Le bas d'un mur percé de cette porte */
export const above =
  (door: { v: number; half: number; spring: number; top: number }): Edge =>
  (s) => {
    const t = Math.abs(s - door.v) / door.half;
    return t >= 1
      ? 0
      : door.spring + (door.top - door.spring) * Math.sqrt(1 - t * t);
  };

/** Un anneau épais autour de (s, z), debout dans un cadre */
export function ring(
  kit: Kit,
  g: Frame,
  [s, z]: Spot,
  [r0, r1]: Spot,
  [o0, o1]: Spot,
  color: string,
  side = color,
  parts = 18
) {
  const count = kit.far ? 6 : parts;
  const at = (k: number, r: number, o: number): Vec => {
    const a = (k / count) * Math.PI * 2;
    return g(s + Math.cos(a) * r, o, z + Math.sin(a) * r);
  };
  for (let k = 0; k < count; k++) {
    kit.quad(
      at(k, r0, o1),
      at(k + 1, r0, o1),
      at(k + 1, r1, o1),
      at(k, r1, o1),
      color
    );
    if (!kit.far) {
      kit.quad(
        at(k, r1, o0),
        at(k + 1, r1, o0),
        at(k + 1, r1, o1),
        at(k, r1, o1),
        side
      );
      kit.quad(
        at(k, r0, o0),
        at(k + 1, r0, o0),
        at(k + 1, r0, o1),
        at(k, r0, o1),
        side
      );
    }
  }
}

/** Un disque debout dans un cadre */
export function disc(
  kit: Kit,
  g: Frame,
  [s, z]: Spot,
  r: number,
  o: number,
  color: string,
  bright = false,
  parts = 18
) {
  const count = kit.far ? 6 : parts;
  const at = (k: number): Vec => {
    const a = (k / count) * Math.PI * 2;
    return g(s + Math.cos(a) * r, o, z + Math.sin(a) * r);
  };
  for (let k = 0; k < count; k++) {
    kit.tri(at(k), at(k + 1), g(s, o, z), color, bright);
  }
}

/** Une lanterne de cuivre sur son mât */
export function lantern(kit: Kit, f: Frame, [u, v]: Spot) {
  const at: Spot = [u, v];
  if (!kit.far) {
    kit.drum(f, at, [0, 2], 1.8, 1.3, 6, ORE.trim);
    kit.drum(f, at, [2, 18], 0.6, 0.5, 6, ORE.iron);
    kit.drum(f, at, [8, 9], 1, 1, 6, ORE.copper);
    kit.drum(f, at, [17.6, 18.6], 1.4, 2, 6, ORE.copper);
    kit.drum(f, at, [22.6, 25], 2.5, 0.3, 6, ORE.copper);
  }
  kit.b.prism(
    f(u, v, 18.6),
    f(u, v, 22.6),
    1.6,
    1.9,
    6,
    ORE.white,
    ORE.white,
    true
  );
}

/** Une roue dentée debout, son moyeu, ses rayons */
export function gear(
  kit: Kit,
  g: Frame,
  r: number,
  teeth: number,
  color: string,
  deep = 2
) {
  ring(kit, g, [0, 0], [r * 0.72, r * 0.9], [0, deep], color, ORE.copperDark);
  ring(
    kit,
    g,
    [0, 0],
    [r * 0.12, r * 0.26],
    [0, deep + 0.8],
    ORE.brass,
    ORE.copperDark,
    8
  );
  const turned = (a: number): Frame => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return (x, o, z) => g(x * c - z * s, o, x * s + z * c);
  };
  for (let k = 0; k < teeth; k++) {
    const t = turned((k / teeth) * Math.PI * 2);
    const half = (Math.PI * r) / teeth / 2.1;
    kit.panel(t, [r * 0.88, r], 0, [-half, half], color);
    kit.panel(t, [r * 0.88, r], deep, [-half, half], color);
    kit.quad(
      t(r, 0, -half),
      t(r, deep, -half),
      t(r, deep, half),
      t(r, 0, half),
      ORE.copperDark
    );
    for (const z of [-half, half]) {
      kit.quad(
        t(r * 0.88, 0, z),
        t(r, 0, z),
        t(r, deep, z),
        t(r * 0.88, deep, z),
        ORE.copperDark
      );
    }
  }
  for (let k = 0; k < 5; k++) {
    const t = turned((k / 5) * Math.PI * 2);
    kit.panel(t, [r * 0.24, r * 0.74], deep / 2, [-r * 0.06, r * 0.06], color);
  }
}

/** Un corps de révolution debout : son profil (rayon, hauteur), de bas en haut */
export function lathe(
  kit: Kit,
  f: Frame,
  [u, v]: Spot,
  profile: readonly Spot[],
  parts: number,
  color: (row: number, side: number) => string,
  bright: (row: number, side: number) => boolean = () => false
) {
  const sides = kit.far ? Math.min(6, parts) : parts;
  const at = (k: number, [r, z]: Spot): Vec => {
    const a = (k / sides) * Math.PI * 2;
    return f(u + Math.cos(a) * r, v + Math.sin(a) * r, z);
  };
  for (let n = 1; n < profile.length; n++) {
    for (let k = 0; k < sides; k++) {
      kit.quad(
        at(k, profile[n - 1]),
        at(k + 1, profile[n - 1]),
        at(k + 1, profile[n]),
        at(k, profile[n]),
        color(n - 1, k),
        bright(n - 1, k)
      );
    }
  }
}

/** Une cloche debout sur sa bouche, de taille `s` (son rayon) */
export function bell(kit: Kit, f: Frame, at: Spot, z: number, s: number) {
  const profile = [
    [1, 0],
    [0.9, 0.18],
    [0.66, 0.62],
    [0.56, 1.05],
    [0.34, 1.34],
    [0.05, 1.42],
  ].map(([r, h]): Spot => [r * s, z + h * s]);
  const tones = [ORE.brass, ORE.copper, ORE.copperLight, ORE.copper, ORE.brass];
  lathe(kit, f, at, profile, 12, (n) => tones[n]);
  if (!kit.far) {
    kit.b.blob(f(at[0], at[1], z), s * 0.2, s * 0.24, ORE.iron, 0.02);
  }
}

/** Un chaudron ventru sur ses pieds, de rayon `s` ; `full` : ce qu'il contient luit */
export function cauldron(
  kit: Kit,
  f: Frame,
  [u, v]: Spot,
  z: number,
  s: number,
  color: string,
  full = false
) {
  const profile = [
    [0.45, 0.14],
    [0.86, 0.38],
    [1, 0.78],
    [0.92, 1.14],
    [0.84, 1.26],
    [1.02, 1.32],
    [1.02, 1.42],
    [0.86, 1.42],
  ].map(([r, h]): Spot => [r * s, z + h * s]);
  lathe(kit, f, [u, v], profile, 14, (n) => (n > 3 ? ORE.brass : color));
  const sides = kit.far ? 6 : 14;
  for (let k = 0; k < sides; k++) {
    const p = (n: number) => {
      const a = (n / sides) * Math.PI * 2;
      return f(
        u + Math.cos(a) * 0.9 * s,
        v + Math.sin(a) * 0.9 * s,
        z + 1.3 * s
      );
    };
    kit.tri(
      p(k),
      p(k + 1),
      f(u, v, z + 1.34 * s),
      full ? (k % 2 ? ORE.hotter : ORE.hot) : ORE.coal,
      full
    );
  }
  if (kit.far) {
    return;
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.5;
    const [c, d] = [Math.cos(a) * s, Math.sin(a) * s];
    kit.bar(
      f(u + c * 0.62, v + d * 0.62, z + 0.3 * s),
      f(u + c * 0.78, v + d * 0.78, z),
      s * 0.09,
      ORE.iron
    );
  }
  for (const side of [-1, 1]) {
    const g: Frame = (a, o, h) => f(u + a, v + side * (s + o), h);
    ring(
      kit,
      g,
      [0, z + 0.86 * s],
      [s * 0.17, s * 0.27],
      [0, s * 0.1],
      ORE.brass,
      ORE.copperDark,
      8
    );
  }
}
