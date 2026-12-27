import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import {
  chance,
  type Frame,
  INK,
  type Kit,
  model,
  pennants,
  person,
  pickOf,
  TAU,
} from "../riviera/riviera-shapes";
import { goldenKart, ironFence, pier } from "./gala-garden";
import { hedgeRow, lantern, roseBed, tree, tuft } from "./gala-green";
import {
  ARCH,
  BALUSTERS,
  COURT,
  FENCE,
  GROVE,
  LANTERNS,
  ROPES,
  ROSES,
  STANDS,
  STATUE,
} from "./gala-grounds-layout";
import { DOMAIN, type Spot } from "./gala-layout";
import { START } from "./gala-track";

/**
 * La cour d'honneur : ses pavés, le tapis rouge et sa ligne de départ, les tribunes et
 * leur public, l'arche dorée, le kart d'or sur son rond de fleurs, la grille.
 */

export const COURT_MIDDLE: Spot = [600, 1110];
export const COURT_ORIGIN: Spot = [
  DOMAIN.x + COURT_MIDDLE[0],
  DOMAIN.y + COURT_MIDDLE[1],
];
const [PAVE_Z, BAND_Z, CARPET_Z] = [0.12, 0.28, 0.42];
const STONES = ["#dbcfb3", "#d6c9ab", "#e0d5ba"] as const;
const BAND = "#b9a47c";
const CARPET = ["#b7202e", "#bd2734"] as const;
const { u0, u1, v0, v1 } = COURT;
/** La grille de départ (races.json grid) : le nez des karts */
const GRID: readonly Spot[] = Array.from({ length: 8 }, (_, k): Spot => [
  634 - k * 10,
  k % 2 ? 1222 : 1178,
]);

function paving(kit: Kit, f: Frame) {
  const lay = ([a, b]: Spot, [c, d]: Spot, z: number, color: string) =>
    kit.quad(f(a, c, z), f(b, c, z), f(b, d, z), f(a, d, z), color);
  const size = 20;
  for (let u = u0; u < u1; u += size) {
    for (let v = v0; v < v1; v += size) {
      lay(
        [u, u + size],
        [v, v + size],
        PAVE_Z,
        pickOf(STONES, chance(u, v) * 9)
      );
    }
  }
  // (des bandes de pierre : le tour de la cour, l'allée de la grille)
  for (const [us, vs] of [
    [
      [504, 508],
      [904, 1148],
    ],
    [
      [692, 696],
      [904, 1148],
    ],
    [
      [508, 692],
      [1062, 1066],
    ],
    [
      [570, 574],
      [1240, 1317],
    ],
    [
      [626, 630],
      [1240, 1317],
    ],
  ] as const) {
    lay(us, vs, BAND_Z, BAND);
  }
  for (let k = 0; k < 8; k++) {
    for (let n = 0; n < 4; n++) {
      lay(
        [575 + n * 12.6, 586 + n * 12.6],
        [1242 + k * 9.6, 1250.6 + k * 9.6],
        BAND_Z,
        pickOf(["#f3ead3", "#e6d8b8"], chance(n, k) * 5)
      );
    }
  }
  // (la rose des vents autour du kart d'or)
  const at = (k: number, r: number): Vec =>
    f(
      STATUE.u + Math.cos((k / 32) * TAU) * r,
      STATUE.v + Math.sin((k / 32) * TAU) * r,
      BAND_Z
    );
  for (let k = 0; k < 32; k++) {
    kit.quad(at(k, 46), at(k + 1, 46), at(k + 1, 50), at(k, 50), BAND);
    kit.quad(
      at(k, 26),
      at(k + 1, 26),
      at(k + 1, 46),
      at(k, 46),
      k % 2 ? "#f4ecd8" : "#dcc79c"
    );
  }
  // Le tapis rouge : ses galons d'or, ses losanges
  for (let k = 0; k < 12; k++) {
    lay(
      [u0 + k * 20, u0 + (k + 1) * 20],
      [1160, 1240],
      CARPET_Z,
      CARPET[k % 2]
    );
  }
  for (const way of [-1, 1]) {
    const v = 1200 + way * 38.5;
    lay([u0, u1], [v - 1.5, v + 1.5], CARPET_Z + 0.08, INK.gold);
    lay(
      [u0, u1],
      [1200 + way * 33 - 0.6, 1200 + way * 33 + 0.6],
      CARPET_Z + 0.08,
      INK.gold
    );
    for (let k = 0; k < 15; k++) {
      const u = u0 + 8 + k * 16;
      const m = 1200 + way * 35.4;
      const z = CARPET_Z + 0.1;
      kit.quad(
        f(u - 2.4, m, z),
        f(u, m - 1.4, z),
        f(u + 2.4, m, z),
        f(u, m + 1.4, z),
        "#f0cd7c"
      );
    }
  }
  // (la ligne à damier, les places de la grille)
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 20; j++) {
      lay(
        [START.u - 6 + i * 4, START.u - 2 + i * 4],
        [1160 + j * 4, 1164 + j * 4],
        CARPET_Z + 0.16,
        (i + j) % 2 ? "#26232c" : "#fbf7ec"
      );
    }
  }
  for (const [u, v] of GRID) {
    lay([u + 9, u + 11], [v - 9, v + 9], CARPET_Z + 0.16, "#fbf7ec");
    for (const way of [-1, 1]) {
      lay(
        [u + 2, u + 9],
        [v + way * 8 - 1, v + way * 8 + 1],
        CARPET_Z + 0.16,
        "#fbf7ec"
      );
    }
  }
  // (des confettis)
  for (let k = 0; k < 150; k++) {
    const [u, v] = [u0 + 24 + chance(k, 1) * 190, 1130 + chance(k, 2) * 130];
    const z = CARPET_Z + 0.24;
    const [a, b] = [0.9 + chance(k, 3), 0.7];
    kit.quad(
      f(u - a, v, z),
      f(u, v - b, z),
      f(u + a, v, z),
      f(u, v + b, z),
      pickOf(["#f2c14a", "#3f9fd0", "#f07aa0", "#7cc46a", "#fbf7ec"], k)
    );
  }
}

const ROW = { deep: 9.5, rise: 5, first: 5 } as const;
type Stand = (typeof STANDS)[number];
/** Le cadre d'une tribune : s le long, o depuis son bord vers le fond */
const standFrame = (f: Frame, { u, front, back }: Stand): Frame => {
  const way = Math.sign(back - front);
  return (s, o, z) => f(u + s, front + way * o, z);
};

function stand(kit: Kit, f: Frame, one: Stand, seed: number) {
  const g = standFrame(f, one);
  const { half } = one;
  const deep = Math.abs(one.back - one.front);
  // (la jupe de toile rouge et blanche, festonnée d'or)
  const folds = Math.round(half / 4);
  for (let k = 0; k < folds; k++) {
    const [a, b] = [
      -half + (k * 2 * half) / folds,
      -half + ((k + 1) * 2 * half) / folds,
    ];
    kit.panel(g, [a, b], 0, [0, 6], k % 2 ? INK.white : INK.red);
    kit.tri(g(a, -0.3, 6), g(b, -0.3, 6), g((a + b) / 2, -0.3, 3.6), INK.gold);
  }
  for (let n = 0; n < 3; n++) {
    const z = ROW.first + n * ROW.rise;
    kit.slab(
      g,
      [-half, half],
      [2 + n * ROW.deep, deep],
      [0, z],
      INK.cream,
      "#b98a5a"
    );
    kit.slab(
      g,
      [-half + 2, half - 2],
      [6 + n * ROW.deep, 8.6 + n * ROW.deep],
      [z, z + 2],
      INK.red
    );
  }
  kit.slab(g, [-half, half], [deep - 1.6, deep], [0, 24], INK.cream, INK.gold);
  // (au dos : des fenêtres peintes, comme le palais)
  for (let k = 0; k < Math.round(half / 9); k++) {
    const s = -half + 9 + k * 18;
    kit.panel(g, [s - 4, s + 4], deep + 0.3, [5, 18], INK.gold);
    kit.panel(g, [s - 3.2, s + 3.2], deep + 0.5, [5.8, 17.2], INK.red);
  }
  // (les mâts et leurs fanions)
  const masts = half > 50 ? 4 : 2;
  const tops: Vec[] = [];
  for (let k = 0; k < masts; k++) {
    const s = -half + 1.5 + (k * (2 * half - 3)) / (masts - 1);
    kit.bar(g(s, deep - 1, 24), g(s, deep - 1, 44), 0.5, INK.white);
    kit.b.blob(g(s, deep - 1, 44.8), 1.1, 1.1, INK.gold, 0.02);
    tops.push(g(s, deep - 1, 42));
  }
  for (let k = 1; k < tops.length; k++) {
    pennants(kit, tops[k - 1], tops[k], 4, 9 + seed, 3.6);
  }
}

/** La moitié du public des tribunes : elle saute quand l'autre retombe */
export function standCrowd(part: 0 | 1): BufferGeometry {
  return model(COURT_ORIGIN, false, (kit) => {
    const f = kit.frame(DOMAIN.x, DOMAIN.y);
    STANDS.forEach((one, k) => {
      const g = standFrame(f, one);
      for (let n = 0; n < 3; n++) {
        const seats = Math.floor((2 * one.half - 6) / 5.6);
        for (let i = 0; i < seats; i++) {
          const id = k * 1000 + n * 100 + i;
          if (i % 2 !== part || chance(id, 4) < 0.1) {
            continue;
          }
          const s = -one.half + 5 + i * 5.6;
          const o = 6.6 + n * ROW.deep;
          const z = ROW.first + n * ROW.rise + 0.4;
          person(
            kit,
            (a, b, h) => g(s + b, o - a, z + h),
            id + 5000,
            chance(id, 6) > 0.55,
            0.86
          );
        }
      }
    });
  });
}

/** L'arche de départ : deux piles dorées, une poutre à damier, un soleil */
function arch(kit: Kit, f: Frame) {
  const { u, v, half, under, top } = ARCH;
  for (const at of v) {
    kit.slab(
      f,
      [u - half - 1, u + half + 1],
      [at - half - 1, at + half + 1],
      [0, 4],
      INK.stone
    );
    kit.slab(
      f,
      [u - half, u + half],
      [at - half, at + half],
      [4, top],
      INK.cream
    );
    if (kit.far) {
      continue;
    }
    for (const z of [8, 22, 36]) {
      kit.slab(
        f,
        [u - half - 0.3, u + half + 0.3],
        [at - half - 0.3, at + half + 0.3],
        [z, z + 1.4],
        INK.gold
      );
    }
    kit.slab(
      f,
      [u - half - 1.2, u + half + 1.2],
      [at - half - 1.2, at + half + 1.2],
      [top, top + 2],
      INK.gold
    );
    kit.b.blob(f(u, at, top + 5), 3, 3, INK.gold, 0.02);
  }
  const [a, b] = [v[0] + half, v[1] - half];
  kit.slab(
    f,
    [u - 2.6, u + 2.6],
    [a, b],
    [under, top - 2],
    INK.cream,
    INK.gold,
    true
  );
  if (kit.far) {
    return;
  }
  const cells = 24;
  const wide = (b - a) / cells;
  for (const side of [-1, 1]) {
    for (let k = 0; k < cells; k++) {
      for (let n = 0; n < 3; n++) {
        const [c, d] = [a + k * wide, a + (k + 1) * wide];
        const [z0, z1] = [under + 1.4 + n * 3.8, under + 5.2 + n * 3.8];
        const x = u + side * 2.8;
        kit.quad(
          f(x, c, z0),
          f(x, d, z0),
          f(x, d, z1),
          f(x, c, z1),
          (k + n) % 2 ? "#26232c" : INK.white
        );
      }
    }
  }
  kit.bar(f(u, a, under), f(u, b, under), 0.9, INK.gold);
}

/** Des poteaux dorés, un cordon de velours qui pend entre eux */
function rope(kit: Kit, f: Frame, [a, b]: readonly [Spot, Spot]) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const count = Math.max(1, Math.round(long / 16));
  const at = (t: number, z: number): Vec =>
    f(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z);
  for (let k = 0; k <= count; k++) {
    const p: Spot = [
      a[0] + ((b[0] - a[0]) * k) / count,
      a[1] + ((b[1] - a[1]) * k) / count,
    ];
    kit.drum(f, p, [0, 0.8], 1.3, 1, 8, INK.gold);
    kit.drum(f, p, [0.8, 6], 0.35, 0.35, 5, INK.gold);
    kit.b.blob(f(...p, 6.4), 0.7, 0.7, INK.gold, 0.02);
    if (k === count) {
      continue;
    }
    for (let n = 0; n < 4; n++) {
      const sag = (t: number) => 5.4 - 1.8 * 4 * t * (1 - t);
      kit.bar(
        at((k + n / 4) / count, sag(n / 4)),
        at((k + (n + 1) / 4) / count, sag((n + 1) / 4)),
        0.5,
        INK.red
      );
    }
  }
}

export function courtModel(far: boolean): BufferGeometry {
  return model(COURT_ORIGIN, far, (kit) => {
    const f = kit.frame(DOMAIN.x, DOMAIN.y);
    STANDS.forEach((one, k) => {
      if (!far) {
        stand(kit, f, one, k);
      }
    });
    arch(kit, f);
    // (le kart d'or, son socle, sa couronne de fleurs)
    const at: Spot = [STATUE.u, STATUE.v];
    kit.drum(f, at, [0, 7], 11, 10, far ? 6 : 12, INK.stone, INK.ivory);
    kit.drum(f, at, [7, 9], 12, 12, far ? 6 : 12, INK.ivory);
    goldenKart(kit, f, at, 1.7, 9);
    if (far) {
      return;
    }
    paving(kit, f);
    const ring = (r: number) =>
      Array.from({ length: 25 }, (_, k): Spot => [
        at[0] + Math.cos(((k % 24) / 24) * TAU) * r,
        at[1] + Math.sin(((k % 24) / 24) * TAU) * r,
      ]);
    hedgeRow(kit, f, ring(STATUE.r - 1.2), 1.4, 3.6);
    ring(16).forEach(([u, v], k) =>
      tuft(kit, f, u, v, 0.4, pickOf(["#d92f4b", "#fff3ee", "#f4a63a"], k), 2.6)
    );
    ROSES.forEach((bed, k) => {
      if (bed[2] > 900) {
        roseBed(kit, f, bed, k);
      }
    });
    for (const one of GROVE) {
      if (one[1] > 900) {
        tree(kit, f, one);
      }
    }
    for (const spot of LANTERNS) {
      if (spot[1] > 900) {
        lantern(kit, f, spot);
      }
    }
    ROPES.forEach((one) => rope(kit, f, one));
    for (const [a, b] of BALUSTERS) {
      kit.slab(f, [a[0], b[0]], [a[1] - 1.6, a[1] + 1.6], [0, 1.4], INK.stone);
      kit.slab(
        f,
        [a[0], b[0]],
        [a[1] - 1.6, a[1] + 1.6],
        [6.6, 8],
        INK.ivory,
        INK.ivory,
        true
      );
      const count = Math.round((b[0] - a[0]) / 4);
      for (let k = 0; k <= count; k++) {
        kit.drum(
          f,
          [a[0] + ((b[0] - a[0]) * k) / count, a[1]],
          [1.4, 6.6],
          0.6,
          0.8,
          5,
          INK.ivory
        );
      }
    }
    for (const one of FENCE) {
      ironFence(kit, f, one, 0, 16);
      for (const spot of one) {
        pier(kit, f, spot, 19, 2.6);
      }
    }
    // (les fanions au-dessus du tapis, de l'arche aux deux ailes)
    for (const v of ARCH.v) {
      pennants(kit, f(ARCH.u, v, 52), f(u0 + 4, v, 52), 6, 18, 4);
      pennants(kit, f(ARCH.u, v, 52), f(u1 - 4, v, 52), 3, 8, 4);
    }
  });
}
