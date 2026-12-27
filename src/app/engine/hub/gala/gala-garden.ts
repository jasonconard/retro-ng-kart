import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import {
  chance,
  type Frame,
  INK,
  type Kit,
  model,
  pickOf,
  TAU,
} from "../riviera/riviera-shapes";
import {
  bench,
  GREEN,
  hedgeRow,
  lantern,
  pond,
  roseBed,
  statue,
  tree,
  tuft,
  urn,
} from "./gala-green";
import {
  APOLLO,
  BASIN,
  type Bed,
  BEDS,
  BENCHES,
  CAFES,
  COLONNADES,
  FIGURES_AT,
  GATES,
  GROVE,
  KIOSK,
  KIOSKS,
  LANTERNS,
  MASTS,
  MAZE_HEART,
  MAZE_HEDGES,
  POOL,
  POOLS,
  ROSES,
  STRINGS,
  TRACK_HEDGES,
  URNS,
  WALLS,
} from "./gala-grounds-layout";
import { drawHop, HOPS } from "./gala-hops";
import { DOMAIN, type Spot } from "./gala-layout";
import { bouquet } from "./gala-room";
import { ribbon } from "./gala-track";

/**
 * Le jardin à la française : pelouses rayées, allées, parterres de broderie en relief,
 * bassins, colonnade, labyrinthe, kiosques et guirlandes, le mur et ses grilles.
 */

export const GARDEN_MIDDLE: Spot = [600, 450];
export const GARDEN_ORIGIN: Spot = [
  DOMAIN.x + GARDEN_MIDDLE[0],
  DOMAIN.y + GARDEN_MIDDLE[1],
];
/** Le sol, couche sur couche (px au-dessus du terrain) */
const LAWN_Z = 0.12;
const PATH_Z = 0.3;
export const TRACK_Z = 0.45;
const SOUTH = 897;
const LAWNS = ["#79b24d", "#6da645"] as const;
const PATH = "#d6c8a4";
const PATH_EDGE = "#b89f74";
const SAND = ["#dccba4", "#d8c69e"] as const;
const KERB = "#efe5cf";

/** Une allée de gravier dans sa bordure */
function path(kit: Kit, f: Frame, [u0, u1, v0, v1]: readonly number[]) {
  const lay = (d: number, z: number, color: string) =>
    kit.quad(
      f(u0 - d, v0 - d, z),
      f(u1 + d, v0 - d, z),
      f(u1 + d, v1 + d, z),
      f(u0 - d, v1 + d, z),
      color
    );
  lay(1.6, PATH_Z - 0.08, PATH_EDGE);
  lay(0, PATH_Z, PATH);
}

function ground(kit: Kit, f: Frame) {
  const stripes = 25;
  for (let k = 0; k < stripes; k++) {
    const [a, b] = [(k * 1200) / stripes, ((k + 1) * 1200) / stripes];
    kit.quad(
      f(a, 0, LAWN_Z),
      f(b, 0, LAWN_Z),
      f(b, SOUTH, LAWN_Z),
      f(a, SOUTH, LAWN_Z),
      LAWNS[k % 2]
    );
  }
  for (const one of [
    [300, 780, 538, 582],
    [518, 562, 336, 800],
    [300, 780, 812, SOUTH],
    [16, 194, 534, 586],
    [138, 194, 240, SOUTH],
    [886, 1184, 378, 432],
    [905, 1184, 16, 378],
    [908, 1184, 432, 836],
    [512, 568, 14, 118],
    [400, 680, 40, 226],
  ]) {
    path(kit, f, one);
  }
  // (le rond autour du grand bassin)
  const at = (k: number, r: number, z: number): Vec =>
    f(
      BASIN.u + Math.cos((k / 40) * TAU) * r,
      BASIN.v + Math.sin((k / 40) * TAU) * r,
      z
    );
  for (let k = 0; k < 40; k++) {
    kit.tri(
      at(k, 92, PATH_Z + 0.02),
      at(k + 1, 92, PATH_Z + 0.02),
      f(BASIN.u, BASIN.v, PATH_Z + 0.02),
      PATH
    );
    // (deux cercles de pavés)
    for (const r of [50, 84]) {
      kit.quad(
        at(k, r, PATH_Z + 0.08),
        at(k + 1, r, PATH_Z + 0.08),
        at(k + 1, r + 3, PATH_Z + 0.08),
        at(k, r + 3, PATH_Z + 0.08),
        k % 2 ? "#d9b48a" : KERB
      );
    }
  }
  // (la place des kiosques : de grandes dalles, un cercle de pavés autour de chacun)
  for (let u = 910; u < 1180; u += 27) {
    for (let v = 20; v < 370; v += 25) {
      if ((Math.round(u / 27) + Math.round(v / 25)) % 2) {
        const [a, b] = [Math.min(1182, u + 27), Math.min(376, v + 25)];
        const z = PATH_Z + 0.06;
        kit.quad(f(u, v, z), f(a, v, z), f(a, b, z), f(u, b, z), "#cbbb94");
      }
    }
  }
  for (const [mu, mv] of KIOSKS) {
    const rim = (k: number, r: number): Vec =>
      f(
        mu + Math.cos((k / 24) * TAU) * r,
        mv + Math.sin((k / 24) * TAU) * r,
        PATH_Z + 0.14
      );
    for (let k = 0; k < 24; k++) {
      kit.quad(rim(k, 17), rim(k + 1, 17), rim(k + 1, 27), rim(k, 27), KERB);
      kit.quad(
        rim(k, 27),
        rim(k + 1, 27),
        rim(k + 1, 31),
        rim(k, 31),
        k % 2 ? "#c98f6a" : "#b97d5a"
      );
    }
  }
  // La piste : le sable, ses deux rangs de bordure
  const outside = ([, v]: Spot) => v <= 900;
  const band = (from: number, to: number, colors: readonly string[]) =>
    ribbon(from, to, outside, 20).forEach((four, k) => {
      const [p, q, r, s] = four.map(([u, v]) => f(u, v, TRACK_Z));
      kit.quad(p, q, r, s, pickOf(colors, k));
    });
  band(-37, 37, SAND);
  for (const way of [-1, 1]) {
    band(way * 37, way * 40, [KERB, "#d9a35c"]);
  }
}

/** Un parterre : sa haie basse, ses volutes de buis, ses fleurs, son topiaire */
function parterre(kit: Kit, f: Frame, bed: Bed, seed: number) {
  const { outline, middle, size, toward } = bed;
  hedgeRow(kit, f, [...outline, outline[0]], 2, 5);
  if (kit.far) {
    return;
  }
  const [mu, mv] = middle;
  const [a, b] = [size[0] - 14, size[1] - 14];
  /** De la part (x, y) du parterre (-1..1, +1 : vers le bassin) au jardin */
  const at = (x: number, y: number): Spot => [
    mu + x * a * toward[0],
    mv + y * b * toward[1],
  ];
  const curl = (x: number, y: number, r: number, from: number, way: number) =>
    Array.from({ length: 17 }, (_, k): Spot => {
      const t = k / 16;
      const w = from + way * t * TAU * 1.35;
      const [u, v] = at(x, y);
      const reach = r * (1 - 0.8 * t);
      return [u + Math.cos(w) * reach, v + Math.sin(w) * reach];
    });
  // (quatre volutes en miroir, une couronne au milieu)
  const low = (line: readonly Spot[]) => hedgeRow(kit, f, line, 0.95, 2.4);
  const scrolls = [
    curl(-0.55, 0.5, 20, 0, 1),
    curl(0.5, -0.55, 20, Math.PI / 2, -1),
    curl(-0.6, -0.58, 14, Math.PI, 1),
  ];
  scrolls.forEach(low);
  const ring = (r: number, count: number): Spot[] =>
    Array.from({ length: count + 1 }, (_, k) => {
      const w = ((k % count) / count) * TAU;
      return [mu + Math.cos(w) * r, mv + Math.sin(w) * r];
    });
  low(ring(17, 20));
  for (let k = 0; k < 22; k++) {
    const w = (k / 22) * TAU;
    tuft(
      kit,
      f,
      mu + Math.cos(w) * 12.6,
      mv + Math.sin(w) * 12.6,
      0.2,
      pickOf(GREEN.roses, k),
      2
    );
  }
  // (au cœur de chaque volute, des fleurs ; le long de la haie, un liseré)
  scrolls.forEach((line, n) => {
    const [cu, cv] = line.at(-1)!;
    for (let k = 0; k < 7; k++) {
      const w = (k / 7) * TAU;
      tuft(
        kit,
        f,
        cu + Math.cos(w) * 5.4,
        cv + Math.sin(w) * 5.4,
        0.2,
        pickOf(GREEN.roses, n + seed),
        1.7
      );
    }
  });
  const closed = [...outline, outline[0]];
  for (let k = 1; k < closed.length; k++) {
    const [p, q] = [closed[k - 1], closed[k]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let s = 3; s < long; s += 6) {
      const t = s / long;
      const [u, v] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      const [du, dv] = [mu - u, mv - v];
      const away = Math.hypot(du, dv);
      tuft(
        kit,
        f,
        u + (du / away) * 6.5,
        v + (dv / away) * 6.5,
        0.2,
        pickOf(GREEN.roses, seed + Math.floor(s / 18)),
        1.7
      );
    }
  }
  tree(kit, f, [mu, mv, "ball"]);
}

/** Un miroir d'eau : sa margelle, ses nénuphars */
function pool(kit: Kit, f: Frame, [u, v]: Spot, seed: number) {
  const [a, b] = POOL;
  const ring = (d: number, z: number): Vec[] => [
    f(u - a - d, v - b - d, z),
    f(u + a + d, v - b - d, z),
    f(u + a + d, v + b + d, z),
    f(u - a - d, v + b + d, z),
  ];
  const steps = [ring(1.6, 0), ring(1.6, 3.6), ring(-1.8, 3.8), ring(-1.8, 1)];
  for (let n = 1; n < steps.length; n++) {
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4;
      kit.quad(
        steps[n - 1][k],
        steps[n - 1][m],
        steps[n][m],
        steps[n][k],
        n === 2 ? GREEN.marble : GREEN.stone
      );
    }
  }
  const [p, q, r, s] = ring(-1.6, 2.2);
  kit.quad(p, q, r, s, GREEN.water);
  if (kit.far) {
    return;
  }
  for (let k = 0; k < 13; k++) {
    const [x, y] = [
      u + (chance(k, seed) - 0.5) * (2 * a - 16),
      v + (chance(seed, k + 3) - 0.5) * (2 * b - 14),
    ];
    const wide = 2.2 + 1.8 * chance(k, 5);
    kit.drum(
      f,
      [x, y],
      [2.2, 2.5],
      wide,
      wide,
      7,
      k % 2 ? "#4f9a4a" : "#68b054"
    );
    if (k % 3 === 0) {
      kit.b.blob(f(x, y, 3.1), 0.9, 0.8, k % 2 ? "#f6a8c4" : "#fff3f6", 0.1);
    }
  }
}

function colonnade(kit: Kit, f: Frame) {
  for (const { inner, outer } of COLONNADES) {
    for (const line of [inner, outer]) {
      for (const [u, v] of line) {
        kit.slab(f, [u - 2, u + 2], [v - 2, v + 2], [0, 2], GREEN.stone);
        kit.drum(f, [u, v], [2, 24], 1.5, 1.25, kit.far ? 4 : 8, GREEN.marble);
        kit.slab(f, [u - 2, u + 2], [v - 2, v + 2], [24, 25.4], INK.gold);
      }
      for (let k = 1; k < line.length; k++) {
        // (le muret entre deux colonnes)
        const [p, q] = [line[k - 1], line[k]];
        kit.quad(
          f(...p, 0),
          f(...q, 0),
          f(...q, 2.6),
          f(...p, 2.6),
          GREEN.stone
        );
      }
    }
    for (let k = 1; k < inner.length; k++) {
      const four = (z: number): Vec[] => [
        f(...inner[k - 1], z),
        f(...inner[k], z),
        f(...outer[k], z),
        f(...outer[k - 1], z),
      ];
      const [low, high] = [four(25.4), four(29)];
      kit.quad(high[0], high[1], high[2], high[3], GREEN.marble);
      kit.quad(low[0], low[1], low[2], low[3], GREEN.shade);
      kit.quad(low[0], low[1], high[1], high[0], GREEN.marble);
      kit.quad(low[3], low[2], high[2], high[3], GREEN.marble);
      if (!kit.far) {
        kit.bar(high[0], high[1], 0.7, INK.gold);
        kit.bar(high[3], high[2], 0.7, INK.gold);
      }
    }
    if (!kit.far) {
      for (const [u, v] of [outer[0], outer[3], outer[6]]) {
        kit.b.blob(f(u, v, 31), 1.9, 2, GREEN.marble, 0.02);
      }
    }
  }
}

/** Un kiosque blanc : son plancher, ses colonnettes, son toit rayé */
function kiosk(kit: Kit, f: Frame, at: Spot, seed: number) {
  const { r, high } = KIOSK;
  const g: Frame = (a, o, z) => f(at[0] + a, at[1] + o, z);
  const sides = kit.far ? 6 : 8;
  kit.drum(g, [0, 0], [0, 2], r, r, sides, GREEN.stone, "#d8a46c");
  const rim = (k: number, away: number, z: number): Vec => {
    const a = (k / sides) * TAU;
    return g(Math.cos(a) * away, Math.sin(a) * away, z);
  };
  const cloth = pickOf(["#d8453a", "#2f7fc2", "#e8a531"], seed);
  for (let k = 0; k < sides; k++) {
    kit.bar(rim(k, r - 1.6, 2), rim(k, r - 1.6, high), 0.7, INK.white);
    kit.quad(
      rim(k, r + 1.4, high),
      rim(k + 1, r + 1.4, high),
      rim(k + 1, r * 0.5, high + 7),
      rim(k, r * 0.5, high + 7),
      k % 2 ? INK.white : cloth
    );
    kit.tri(
      rim(k, r * 0.5, high + 7),
      rim(k + 1, r * 0.5, high + 7),
      g(0, 0, high + 13),
      k % 2 ? INK.white : cloth
    );
    if (kit.far) {
      continue;
    }
    kit.quad(
      rim(k, r + 1.4, high),
      rim(k + 1, r + 1.4, high),
      rim(k + 1, r + 1.4, high - 1.6),
      rim(k, r + 1.4, high - 1.6),
      cloth
    );
    kit.bulb(rim(k, r + 1.4, high - 2.6), 0.8);
    // (la balustrade)
    kit.bar(rim(k, r - 1.6, 5.4), rim(k + 1, r - 1.6, 5.4), 0.4, INK.white);
    for (let n = 1; n < 5; n++) {
      const t = n / 5;
      const [p, q] = [rim(k, r - 1.6, 2), rim(k + 1, r - 1.6, 2)];
      const x = p[0] + (q[0] - p[0]) * t;
      const y = p[1] + (q[1] - p[1]) * t;
      kit.bar([x, y, 2], [x, y, 5.4], 0.2, INK.white, 3);
    }
  }
  kit.drum(g, [0, 0], [high + 13, high + 16], 0.9, 0.2, 5, INK.gold);
  if (!kit.far) {
    // (une petite table dressée, un seau à champagne)
    kit.drum(g, [0, 0], [2, 7], 4.4, 4, 12, "#fbf5ea");
    kit.drum(g, [0, 0], [7, 9.4], 1, 1.4, 8, "#d9dfe4");
    bouquet(kit, g(0, 0, 10.6), 1.9, seed);
  }
}

/** Une table de jardin et ses trois chaises */
function cafe(kit: Kit, f: Frame, [u, v]: Spot, seed: number) {
  kit.drum(f, [u, v], [0, 5], 3, 2.8, 10, "#fbf5ea");
  kit.drum(f, [u, v], [5, 5.4], 3.3, 3.3, 10, "#e58a9a", "#fbf5ea");
  bouquet(kit, f(u, v, 6.6), 1.2, seed);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + seed;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const g: Frame = (x, y, z) =>
      f(u + c * (5.4 + x) - s * y, v + s * (5.4 + x) + c * y, z);
    kit.slab(g, [-1.1, 1.1], [-1.1, 1.1], [2.2, 2.7], INK.white);
    kit.slab(g, [0.9, 1.2], [-1.1, 1.1], [2.7, 6], INK.white);
    kit.bar(g(0, 0, 0), g(0, 0, 2.2), 0.4, INK.iron);
  }
}

function lightStrings(kit: Kit, f: Frame) {
  const tall = 24;
  for (const [u, v] of MASTS) {
    kit.bar(f(u, v, 0), f(u, v, tall), 0.45, INK.white);
    kit.b.blob(f(u, v, tall + 0.6), 0.9, 0.9, INK.gold, 0.02);
  }
  for (const [i, j] of STRINGS) {
    const [p, q] = [MASTS[i], MASTS[j]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const at = (t: number): Vec =>
      f(
        p[0] + (q[0] - p[0]) * t,
        p[1] + (q[1] - p[1]) * t,
        tall - 5 * 4 * t * (1 - t) * Math.min(1, long / 140)
      );
    const count = Math.round(long / 11);
    for (let k = 0; k < count; k++) {
      kit.bar(at(k / count), at((k + 1) / count), 0.13, INK.iron, 3);
      if (k > 0) {
        const [x, y, z] = at(k / count);
        kit.bulb(
          [x, y, z - 1],
          0.85,
          pickOf([INK.warm, "#ffb45e", "#ffd6e0"], k)
        );
      }
    }
  }
}

/** Un fil de lampes au bord des haies de la piste : le tracé se lit de nuit */
function hedgeLights(kit: Kit, f: Frame) {
  const step = 15;
  for (const { line, high } of TRACK_HEDGES) {
    let next = step / 2;
    for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1], line[k]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (; next < long; next += step) {
        const t = next / long;
        const [u, v] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        kit.bulb(f(u, v, high + 0.9), 0.95);
      }
      next -= long;
    }
  }
}

/** Une grille de fer aux pointes dorées, d'un point à l'autre */
export function ironFence(
  kit: Kit,
  f: Frame,
  [a, b]: readonly [Spot, Spot],
  z0: number,
  high: number
) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const at = (t: number, z: number): Vec =>
    f(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z);
  const count = Math.max(2, Math.round(long / (kit.far ? 14 : 4.4)));
  for (let k = 0; k <= count; k++) {
    const t = k / count;
    kit.bar(at(t, z0), at(t, high), 0.28, INK.iron, 3);
    if (!kit.far) {
      kit.b.prism(at(t, high), at(t, high + 1.5), 0.5, 0.05, 4, INK.gold);
    }
  }
  for (const z of [z0 + 0.8, high - 1.6]) {
    kit.bar(at(0, z), at(1, z), 0.35, INK.iron, 3);
  }
}

/** Une pile de pierre et sa boule */
export function pier(kit: Kit, f: Frame, [u, v]: Spot, high: number, r = 2.2) {
  kit.slab(f, [u - r, u + r], [v - r, v + r], [0, high], GREEN.stone);
  kit.slab(
    f,
    [u - r - 0.6, u + r + 0.6],
    [v - r - 0.6, v + r + 0.6],
    [high, high + 1.2],
    GREEN.marble
  );
  if (!kit.far) {
    kit.b.blob(f(u, v, high + 2.8), r * 0.8, r * 0.8, GREEN.marble, 0.02);
  }
}

function boundary(kit: Kit, f: Frame) {
  for (const line of WALLS) {
    for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1], line[k]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [du, dv] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      const g: Frame = (s, o, z) =>
        f(a[0] + du * s - dv * o, a[1] + dv * s + du * o, z);
      kit.slab(g, [0, long], [-1.4, 1.4], [0, 4.4], GREEN.stone, GREEN.marble);
      const parts = Math.round(long / 62);
      for (let n = 0; n <= parts; n++) {
        const s = (long * n) / parts;
        pier(
          kit,
          f,
          [a[0] + du * s, a[1] + dv * s],
          14,
          n === 0 || n === parts ? 2.8 : 2
        );
      }
      ironFence(kit, f, [a, b], 4.4, 12.5);
    }
  }
}

/** Au cœur du labyrinthe : un kart d'or sur son socle ; le même, plus grand, dans la cour */
export function goldenKart(
  kit: Kit,
  f: Frame,
  [u, v]: Spot,
  size: number,
  z0: number
) {
  const { b } = kit;
  const g: Frame = (a, o, z) => f(u + a * size, v + o * size, z0 + z * size);
  const gold = INK.gold;
  kit.slab(g, [-5, 5], [-2, 2], [1.2, 2.6], gold);
  kit.slab(g, [3, 6.4], [-1.4, 1.4], [1.2, 2.1], "#f3cd74");
  kit.slab(g, [-5.6, -3.6], [-2.4, 2.4], [2.4, 4], "#c58f2e");
  for (const [a, o] of [
    [-3.8, -2.8],
    [-3.8, 2.8],
    [3.6, -2.6],
    [3.6, 2.6],
  ]) {
    b.prism(
      g(a, o - 0.7, 1.5),
      g(a, o + 0.7, 1.5),
      1.5 * size,
      1.5 * size,
      10,
      "#a9741f"
    );
  }
  // (son pilote, la coupe levée)
  b.prism(g(-1.4, 0, 2.6), g(-1.6, 0, 6), 1.3 * size, 1.5 * size, 7, gold);
  b.blob(g(-1.4, 0, 7.6), 1.5 * size, 1.6 * size, "#f3cd74", 0.02);
  b.prism(
    g(-1.4, 1.4, 5.6),
    g(-0.6, 2.6, 8.4),
    0.5 * size,
    0.4 * size,
    5,
    gold
  );
  b.prism(
    g(-0.6, 2.6, 8.4),
    g(-0.6, 2.6, 9.4),
    0.25 * size,
    0.5 * size,
    6,
    "#f3cd74"
  );
  b.prism(
    g(-0.6, 2.6, 9.4),
    g(-0.6, 2.6, 11.2),
    0.5 * size,
    1.2 * size,
    8,
    "#f3cd74"
  );
  b.prism(g(-1.4, -1.4, 5.6), g(1, -0.8, 4.4), 0.5 * size, 0.4 * size, 5, gold);
}

export function gardenModel(far: boolean): BufferGeometry {
  return model(GARDEN_ORIGIN, far, (kit) => {
    const f = kit.frame(DOMAIN.x, DOMAIN.y);
    if (!far) {
      ground(kit, f);
    }
    for (const { line, half, high } of [...TRACK_HEDGES, ...MAZE_HEDGES]) {
      const thin = far
        ? line.filter((_, k) => k % 3 === 0 || k === line.length - 1)
        : line;
      hedgeRow(kit, f, thin, half, high);
    }
    BEDS.forEach((bed, k) => parterre(kit, f, bed, k));
    ROSES.forEach((bed, k) => {
      if (bed[2] < 900) {
        roseBed(kit, f, bed, k);
      }
    });
    POOLS.forEach((at, k) => pool(kit, f, at, k + 1));
    pond(kit, f, BASIN, 2);
    const top = pond(kit, f, APOLLO, 1);
    goldenKart(kit, f, [APOLLO.u, APOLLO.v], 0.9, top);
    colonnade(kit, f);
    for (const one of GROVE) {
      if (one[1] < 900) {
        tree(kit, f, one);
      }
    }
    KIOSKS.forEach((at, k) => kiosk(kit, f, at, k));
    boundary(kit, f);
    if (far) {
      return;
    }
    kit.slab(
      f,
      [MAZE_HEART[0] - 5, MAZE_HEART[0] + 5],
      [MAZE_HEART[1] - 4, MAZE_HEART[1] + 4],
      [0, 5],
      GREEN.stone,
      GREEN.marble
    );
    goldenKart(kit, f, MAZE_HEART, 0.8, 5);
    HOPS.forEach((hop) => drawHop(kit, f, hop));
    hedgeLights(kit, f);
    CAFES.forEach((at, k) => cafe(kit, f, at, k));
    lightStrings(kit, f);
    for (const at of LANTERNS) {
      if (at[1] < 900) {
        lantern(kit, f, at);
      }
    }
    FIGURES_AT.forEach((at) => statue(kit, f, at));
    URNS.forEach((at) => urn(kit, f, at));
    BENCHES.forEach((at) => bench(kit, f, at));
    for (const gate of GATES) {
      for (const at of gate) {
        pier(kit, f, at, 13, 2.2);
      }
    }
  });
}

/** Les trois grilles de la course, à part : elles sortent du sol (gala-view.ts) */
export function gatesModel(): BufferGeometry {
  return model(GARDEN_ORIGIN, false, (kit) => {
    const f = kit.frame(DOMAIN.x, DOMAIN.y);
    for (const gate of GATES) {
      ironFence(kit, f, gate, 0.4, 12);
    }
  });
}
