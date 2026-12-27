import { type BufferGeometry, Matrix4 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Vec } from "../../world/lowpoly";
import {
  chance,
  type Frame,
  type Kit,
  model,
  pickOf,
} from "../riviera/riviera-shapes";
import { SHOPS } from "./city.data";
import { CITY } from "./city-ground";
import {
  APRON,
  CHIMNEY,
  EAVE,
  HEARTH,
  PLANS,
  SHOP_IDS,
  type ShopId,
  WALL,
} from "./city-layout";
import { SIGN_GEARS, WALL_GEARS } from "./city-gears";
import type { Spot } from "./foundry-layout";
import { bakeFire, type Fire, HOT, LAMP } from "./foundry-light";
import {
  bell,
  cauldron,
  disc,
  flat,
  lathe,
  masonry,
  ORE,
  ring,
} from "./foundry-shapes";

/**
 * Les cinq ateliers de la cité des forges. Une même coque de pierre noire ouverte sur la
 * rue ; l'enseigne de chacun est son toit : un beffroi, un engrenage géant, un chaudron qui
 * déborde, un heaume à panache, une lanterne grande comme une maison.
 */

type Draw = (kit: Kit, f: Frame) => void;

/** Des tuiles de cuivre entre quatre coins (bas gauche, bas droit, haut droit, haut gauche) */
function tiles(
  kit: Kit,
  [a, b, c, d]: readonly [Vec, Vec, Vec, Vec],
  cols: number,
  rows: number,
  tones: readonly string[]
) {
  if (kit.far) {
    [cols, rows] = [1, 1];
  }
  const mix = (p: Vec, q: Vec, t: number): Vec => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
    p[2] + (q[2] - p[2]) * t,
  ];
  const at = (s: number, t: number) =>
    mix(mix(a, b, s / cols), mix(d, c, s / cols), t / rows);
  for (let s = 0; s < cols; s++) {
    for (let t = 0; t < rows; t++) {
      kit.quad(
        at(s, t),
        at(s + 1, t),
        at(s + 1, t + 1),
        at(s, t + 1),
        pickOf(tones, chance(s, t) * 99)
      );
    }
  }
}
const COPPERS = [ORE.copper, ORE.copperLight, ORE.copper, ORE.copperDark];
const GREENS = [ORE.patina, "#4f8f7c", "#66a894"];

/** Un toit à quatre pans tronqué : de l'égout (débordant de `out`) à un carré de `top` px */
function hip(
  kit: Kit,
  f: Frame,
  { deep, half }: { deep: number; half: number },
  [z0, z1]: Spot,
  out: number,
  top: number,
  tones: readonly string[]
) {
  const low = [
    f(-out, -half - out, z0),
    f(deep + out, -half - out, z0),
    f(deep + out, half + out, z0),
    f(-out, half + out, z0),
  ];
  const m = deep / 2;
  const high = [
    f(m - top, -top, z1),
    f(m + top, -top, z1),
    f(m + top, top, z1),
    f(m - top, top, z1),
  ];
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4;
    tiles(kit, [low[k], low[n], high[n], high[k]], 7, 5, tones);
    if (!kit.far) {
      kit.bar(low[k], high[k], 0.9, ORE.copperDark);
    }
  }
  kit.quad(low[0], low[1], low[2], low[3], ORE.copperDark);
}

/** Une terrasse de cuivre, là où l'enseigne se pose */
function terrace(
  kit: Kit,
  f: Frame,
  { deep, half }: { deep: number; half: number }
) {
  kit.slab(
    f,
    [-4, deep + 3],
    [-half - 3, half + 3],
    [EAVE, EAVE + 4],
    ORE.copperDark,
    ORE.copper
  );
}

/** Ce qui coiffe chaque atelier */
const ROOFS: Record<ShopId, Draw> = {
  cloches: (kit, f) => {
    const { deep, half } = SHOPS.cloches;
    const m = deep / 2;
    hip(kit, f, { deep, half }, [EAVE, 58], 5, 13, COPPERS);
    kit.slab(f, [m - 14, m + 14], [-14, 14], [57, 60], ORE.trimDark, ORE.trim);
    for (const u of [m - 11, m + 11]) {
      for (const v of [-11, 11]) {
        kit.slab(f, [u - 2, u + 2], [v - 2, v + 2], [60, 84], ORE.trimDark);
      }
    }
    bell(kit, f, [m, 0], 63, 9.5);
    kit.bar(f(m - 11, 0, 79), f(m + 11, 0, 79), 1.2, ORE.woodDark);
    const lid = (a: number, b: number): Vec => f(m + a * 15, b * 15, 84);
    const corners = [lid(-1, -1), lid(1, -1), lid(1, 1), lid(-1, 1)];
    corners.forEach((p, k) =>
      kit.tri(p, corners[(k + 1) % 4], f(m, 0, 106), GREENS[k % 3])
    );
    kit.quad(corners[0], corners[1], corners[2], corners[3], ORE.copperDark);
    kit.b.blob(f(m, 0, 107), 1.8, 1.8, ORE.brass, 0.02);
  },
  roues: (kit, f) => {
    const { deep, half } = SHOPS.roues;
    // (trois sheds : une verrière debout, une pente de cuivre)
    const wide = (half * 2 + 6) / 3;
    for (let k = 0; k < 3; k++) {
      const [v0, v1] = [-half - 3 + k * wide, -half - 3 + (k + 1) * wide];
      const [u0, u1] = [-4, deep + 3];
      tiles(
        kit,
        [
          f(u0, v1, EAVE),
          f(u1, v1, EAVE),
          f(u1, v0, EAVE + 17),
          f(u0, v0, EAVE + 17),
        ],
        7,
        3,
        k % 2 ? GREENS : COPPERS
      );
      for (const u of [u0, u1]) {
        kit.tri(
          f(u, v0, EAVE),
          f(u, v1, EAVE),
          f(u, v0, EAVE + 17),
          ORE.stones[k]
        );
      }
      const g: Frame = (s, o, z) => f(s, v0 - o, z);
      kit.panel(g, [u0, u1], 0, [EAVE, EAVE + 17], ORE.iron);
      if (!kit.far) {
        for (let n = 0; n < 5; n++) {
          kit.window(n + k * 5, () =>
            kit.panel(
              g,
              [u0 + 3 + n * 13.4, u0 + 13.6 + n * 13.4],
              0.3,
              [EAVE + 3, EAVE + 14],
              ORE.glass
            )
          );
        }
      }
    }
    // (l'enseigne : deux engrenages qui tournent l'un dans l'autre, city-gears.ts)
    for (const { v, z } of SIGN_GEARS) {
      kit.bar(f(-9.4, v, z), f(4, v, z), 1.3, ORE.iron, 6);
      kit.bar(f(0, v, EAVE), f(0, v, z), 1.2, ORE.iron);
    }
  },
  chaudrons: (kit, f) => {
    terrace(kit, f, SHOPS.chaudrons);
    const at: Spot = [28, -10];
    cauldron(kit, f, at, EAVE + 4, 27, ORE.iron, true);
    if (!kit.far) {
      // (ça déborde : des coulures, des bulles)
      for (const [a, long] of [
        [2.6, 15],
        [3.3, 22],
        [4.1, 12],
        [0.4, 17],
      ]) {
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const top = EAVE + 4 + 27 * 1.42;
        const out = (r: number, z: number) =>
          f(at[0] + c * r, at[1] + s * r, z);
        // (le bord passé, puis le long de la panse, une goutte au bout)
        const line = [out(23, top), out(28, top + 0.6), out(28, top - long)];
        kit.b.prism(
          line[0],
          line[1],
          2.6,
          2.6,
          6,
          ORE.hotter,
          ORE.hotter,
          true
        );
        kit.b.prism(line[1], line[2], 2.6, 1.5, 6, ORE.hot, ORE.hotter, true);
        kit.b.blob(line[2], 2.2, 2.6, ORE.hotter, 0.02, true);
      }
      for (const [u, v, r] of [
        [20, -18, 6],
        [36, -2, 8],
        [32, -24, 5],
        [15, -3, 5.4],
      ]) {
        kit.b.blob(f(u, v, EAVE + 41), r, r * 0.9, ORE.hotter, 0.03, true);
      }
    }
  },
  armures: (kit, f) => {
    terrace(kit, f, SHOPS.armures);
    const at: Spot = [31, 4];
    const [r, z] = [30, EAVE + 4];
    const profile: Spot[] = [
      [r + 3, z],
      [r + 1, z + 4],
      [r, z + 14],
      [r, z + 20],
      [r * 0.95, z + 29],
      [r * 0.76, z + 39],
      [r * 0.42, z + 47],
      [0.1, z + 50],
    ];
    // (la fente du heaume regarde la rue : -u)
    const front = (k: number, parts: number) =>
      Math.cos(((k + 0.5) / parts) * Math.PI * 2) < -0.55;
    const parts = kit.far ? 6 : 20;
    lathe(
      kit,
      f,
      at,
      profile,
      20,
      (n, k) => {
        if (n === 2 && front(k, parts)) {
          return ORE.hotter;
        }
        return n === 0 ? ORE.brass : k % 2 ? "#8b8794" : "#9b97a4";
      },
      (n, k) => n === 2 && front(k, parts)
    );
    // (son nasal, son ventail percé, son panache rouge)
    kit.slab(
      f,
      [at[0] - r - 2.4, at[0] - r + 2],
      [at[1] - 2.4, at[1] + 2.4],
      [z + 3, z + 31],
      ORE.brass
    );
    const crest = (k: number, more: number): Vec => {
      const a = Math.PI * (0.98 - (k / 10) * 0.98);
      return f(
        at[0] + Math.cos(a) * (r + more),
        at[1],
        z + 17 + Math.sin(a) * (33 + more)
      );
    };
    const count = kit.far ? 2 : 10;
    const step = 10 / count;
    for (let k = 0; k < count; k++) {
      kit.quad(
        crest(k * step, -2),
        crest((k + 1) * step, -2),
        crest((k + 1) * step, 9 + (k % 2) * 2.5),
        crest(k * step, 9 + (k % 2) * 2.5),
        k % 2 ? "#d5443a" : "#b8342f"
      );
    }
  },
  lanternes: (kit, f) => {
    const { deep, half } = SHOPS.lanternes;
    hip(kit, f, { deep, half }, [EAVE, EAVE + 14], 4, 20, GREENS);
    const at: Spot = [deep / 2 - 4, -4];
    const z = EAVE + 12;
    kit.drum(f, at, [z, z + 5], 21, 19, 8, ORE.copper);
    const parts = 8;
    const p = (k: number, r: number, h: number): Vec => {
      const a = (k / parts) * Math.PI * 2;
      return f(at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, h);
    };
    for (let k = 0; k < parts; k++) {
      kit.quad(
        p(k, 16, z + 5),
        p(k + 1, 16, z + 5),
        p(k + 1, 19, z + 35),
        p(k, 19, z + 35),
        k % 2 ? ORE.glass : ORE.hotter,
        true
      );
      if (!kit.far) {
        kit.bar(p(k, 16.4, z + 5), p(k, 19.4, z + 35), 1.1, ORE.copperDark);
        kit.bar(p(k, 17.9, z + 20), p(k + 1, 17.9, z + 20), 0.7, ORE.copper);
      }
    }
    lathe(
      kit,
      f,
      at,
      [
        [23, z + 35],
        [22, z + 38],
        [9, z + 49],
        [5, z + 50],
        [4, z + 55],
        [0.1, z + 57],
      ],
      8,
      (n, k) => (n === 2 ? GREENS[k % 3] : ORE.copper)
    );
    const g: Frame = (s, o, h) => f(at[0] + o, at[1] + s, h);
    ring(kit, g, [0, z + 61], [4, 6], [-1, 1], ORE.brass, ORE.copperDark, 12);
  },
};

/** La coque : ses murs dehors, ses piliers, sa poutre, sa cheminée, ses œils-de-bœuf */
function shell(kit: Kit, f: Frame, id: ShopId) {
  const { deep, half, x } = SHOPS[id];
  // (son socle descend dans la pente)
  kit.slab(
    f,
    [-APRON, deep + 1],
    [-half - 1, half + 1],
    [-24, 0.2],
    ORE.trimDark,
    ORE.slab[1]
  );
  for (const side of [-1, 1]) {
    const g: Frame = (s, o, z) => f(s, side * (half + o), z);
    masonry(kit, g, [0, deep], flat(0), flat(EAVE), { seed: side + 3 });
    if (!kit.far) {
      for (const s of [deep * 0.35, deep * 0.7]) {
        ring(kit, g, [s, 19], [5, 6.8], [0, 1], ORE.copper, ORE.copperDark, 12);
        kit.window(Math.round(s * 3 + x), () =>
          disc(kit, g, [s, 19], 5, 0.4, ORE.glass, false, 12)
        );
      }
    }
    // (le pilier de la façade, ses bandes de cuivre, son fanal)
    const v = side * (half - 3);
    kit.slab(
      f,
      [-2, 5],
      [v - 4, v + 4],
      [0, EAVE - 0.3],
      ORE.trimDark,
      ORE.trim
    );
    if (!kit.far) {
      for (const z of [3, EAVE - 9]) {
        kit.slab(f, [-2.6, 5.6], [v - 4.6, v + 4.6], [z, z + 2], ORE.copper);
      }
      const w = side * (half - 9.5);
      kit.bar(f(-3, w, 24), f(-3, w, 26), 0.3, ORE.iron);
      kit.b.prism(
        f(-3, w, 20),
        f(-3, w, 24),
        1.3,
        1.7,
        6,
        ORE.white,
        ORE.white,
        true
      );
    }
  }
  const back: Frame = (s, o, z) => f(deep + o, s, z);
  masonry(kit, back, [-half, half], flat(0), flat(EAVE), { seed: 9 });
  // (la poutre de fer au-dessus de l'ouverture, rivetée)
  kit.slab(
    f,
    [-3, 3],
    [-half, half],
    [EAVE - 6, EAVE],
    ORE.iron,
    ORE.iron,
    true
  );
  if (!kit.far) {
    for (let v = -half + 10; v < half - 6; v += 8) {
      kit.b.blob(f(-3.1, v, EAVE - 3), 0.9, 0.9, ORE.brass, 0.02);
    }
  }
  const at: Spot = [deep - WALL - HEARTH.deep / 2, PLANS[id].hearth];
  kit.drum(f, at, [EAVE + 0.2, CHIMNEY - 4], 6.6, 5, 8, ORE.stones[1]);
  kit.drum(f, at, [CHIMNEY - 4, CHIMNEY], 6.4, 6.8, 8, ORE.copper, ORE.coal);
}

/** Ce qui se range dehors et dedans, à la place exacte de ses obstacles (PLANS.clutter) */
const THINGS: Record<
  ShopId,
  readonly ((kit: Kit, f: Frame, r: number) => void)[]
> = {
  cloches: [
    (kit, f, r) => bell(kit, f, [0, 0], 1, r),
    (kit, f, r) => bell(kit, f, [0, 0], 1, r),
    (kit, f, r) => bell(kit, f, [0, 0], 1, r),
    (kit, f) => mould(kit, f),
  ],
  roues: [
    (kit, f) => {
      // (l'établi : le bâti de la grande roue qui tourne, city-gears.ts)
      kit.bar(f(0, -4.6, 12.5), f(0, 5.4, 12.5), 0.9, ORE.iron, 6);
      for (const u of [-7, 7]) {
        kit.bar(f(u, -4, 0), f(0, -4, 12.5), 0.9, ORE.wood);
        kit.bar(f(u, 5, 0), f(0, 5, 12.5), 0.9, ORE.wood);
      }
    },
    (kit, f, r) => wheels(kit, f, r, 5),
    (kit, f) => anvil(kit, f),
    (kit, f, r) => wheels(kit, f, r, 6),
  ],
  chaudrons: [
    (kit, f, r) => cauldron(kit, f, [0, 0], 0, r, ORE.copper, true),
    (kit, f, r) => cauldron(kit, f, [0, 0], 0, r, ORE.iron),
    (kit, f, r) => cauldron(kit, f, [0, 0], 0, r, ORE.copperLight),
    (kit, f, r) => cauldron(kit, f, [0, 0], 0, r, ORE.patina),
  ],
  armures: [
    (kit, f) => armour(kit, f, "#9b97a4", "#d5443a"),
    (kit, f) => armour(kit, f, ORE.brass, "#4c7fb0"),
    (kit, f) => anvil(kit, f),
    (kit, f) => grindstone(kit, f),
  ],
  lanternes: [
    (kit, f) => {
      // (l'établi, ses lanternes à finir)
      kit.slab(f, [-8, 8], [-5, 5], [4.4, 5.4], ORE.wood, "#96613b", true);
      for (const u of [-6.8, 6.8]) {
        for (const v of [-4, 4]) {
          kit.slab(
            f,
            [u - 0.6, u + 0.6],
            [v - 0.6, v + 0.6],
            [0, 4.4],
            ORE.woodDark
          );
        }
      }
      lamp(kit, f, [-4, 0], 5.4, 1.6);
      lamp(kit, f, [3.4, 1.4], 5.4, 1.2);
    },
    (kit, f) => stand(kit, f),
    (kit, f) => stand(kit, f),
  ],
};

/** Un moule de sable dans son cadre, son creux encore chaud */
function mould(kit: Kit, f: Frame) {
  kit.slab(f, [-5, 5], [-5, 5], [0, 6], ORE.woodDark, "#8a7360");
  ring(
    kit,
    (s, o, z) => f(s, z, 6.1 + o),
    [0, 0],
    [0.1, 3.4],
    [0, 0.1],
    ORE.hot
  );
  disc(
    kit,
    (s, o, z) => f(s, z, 6 + o),
    [0, 0],
    3.3,
    0.3,
    ORE.hotter,
    true,
    10
  );
}
function anvil(kit: Kit, f: Frame) {
  kit.drum(f, [0, 0], [0, 4], 3.4, 3, 8, ORE.woodDark, ORE.wood);
  kit.slab(f, [-1.8, 1.8], [-1.2, 1.2], [4, 6], ORE.iron);
  kit.slab(f, [-3.4, 3.4], [-1.7, 1.7], [6, 8], ORE.iron, ORE.ironLight, true);
  kit.b.prism(f(3.4, 0, 7.2), f(6, 0, 7.6), 1.2, 0.2, 6, ORE.ironLight);
  kit.slab(f, [-1.6, 2], [-0.6, 0.6], [8, 8.7], ORE.hot);
}
function wheels(kit: Kit, f: Frame, r: number, count: number) {
  for (let k = 0; k < count; k++) {
    const [z, tone] = [k * 2.3, k % 2 ? ORE.copper : ORE.ironLight];
    kit.drum(
      f,
      [chance(k) - 0.5, chance(k, 2) - 0.5],
      [z, z + 2],
      r,
      r,
      12,
      tone
    );
  }
  kit.drum(f, [0, 0], [count * 2.3, count * 2.3 + 0.6], 1.6, 1.4, 8, ORE.brass);
}
function grindstone(kit: Kit, f: Frame) {
  const g: Frame = (s, o, z) => f(s, o - 1.4, z + 6.4);
  ring(kit, g, [0, 0], [0.1, 4.6], [0, 2.8], "#a79c94", "#8f857e", 16);
  disc(kit, g, [0, 0], 4.6, 0, "#a79c94", false, 16);
  for (const v of [-2.6, 2.6]) {
    kit.bar(f(-4.4, v, 0), f(0, v, 6.4), 0.6, ORE.wood);
    kit.bar(f(4.4, v, 0), f(0, v, 6.4), 0.6, ORE.wood);
  }
  kit.bar(f(0, -4, 6.4), f(0, 4, 6.4), 0.5, ORE.iron);
}
/** Une armure de taupe sur son mannequin : trapue, un trou pour le museau */
function armour(kit: Kit, f: Frame, metal: string, cloth: string) {
  kit.drum(f, [0, 0], [0, 1], 4, 4, 8, ORE.woodDark, ORE.wood);
  kit.bar(f(0, 0, 1), f(0, 0, 5), 0.6, ORE.wood);
  lathe(
    kit,
    f,
    [0, 0],
    [
      [3, 4.4],
      [4, 6],
      [4.2, 9.4],
      [2.2, 12],
    ],
    10,
    (n) => (n === 0 ? cloth : metal)
  );
  for (const v of [-4.2, 4.2]) {
    kit.b.blob(f(0, v, 10.6), 2, 1.6, metal, 0.03);
  }
  lathe(
    kit,
    f,
    [0, 0],
    [
      [2.8, 12.2],
      [3, 15],
      [2, 17.4],
      [0.1, 18.2],
    ],
    10,
    () => metal
  );
  kit.b.prism(f(-2.4, 0, 14), f(-4.8, 0, 13.6), 1.4, 0.8, 8, ORE.brass);
  kit.quad(f(-2, 0, 17), f(3.6, 0, 14), f(4.6, 0, 18), f(-1, 0, 20.4), cloth);
}
/** Une lanterne : son verre, son chapeau, son anneau */
function lamp(kit: Kit, f: Frame, [u, v]: Spot, z: number, s: number) {
  kit.drum(f, [u, v], [z, z + 0.6 * s], 1.2 * s, 1.2 * s, 6, ORE.copper);
  kit.b.prism(
    f(u, v, z + 0.6 * s),
    f(u, v, z + 2.8 * s),
    0.9 * s,
    1.1 * s,
    6,
    ORE.white,
    ORE.white,
    true
  );
  kit.drum(
    f,
    [u, v],
    [z + 2.8 * s, z + 4 * s],
    1.4 * s,
    0.2 * s,
    6,
    ORE.copper
  );
}
/** Un portant à lanternes */
function stand(kit: Kit, f: Frame) {
  kit.drum(f, [0, 0], [0, 1], 3, 2.6, 8, ORE.iron);
  kit.bar(f(0, 0, 1), f(0, 0, 17), 0.5, ORE.iron);
  for (const [k, z] of [6, 9, 12, 6].entries()) {
    const a = (k * Math.PI) / 2;
    const at: Spot = [Math.cos(a) * 3.4, Math.sin(a) * 3.4];
    kit.bar(f(0, 0, z + 5), f(at[0], at[1], z + 4.4), 0.25, ORE.iron);
    lamp(kit, f, at, z, 1.05);
  }
}

/** Les affaires d'un atelier : dehors (devant la façade) ou dedans */
function clutter(kit: Kit, f: Frame, id: ShopId, out: boolean) {
  PLANS[id].clutter.forEach(([u, v, r], k) => {
    if (u < 0 === out) {
      THINGS[id][k](kit, (a, b, z) => f(u + a, v + b, z), r);
    }
  });
}

/** Ce qui pend au mur du fond et aux poutres */
const HANGINGS: Record<ShopId, Draw> = {
  cloches: (kit, f) => {
    // (un carillon : cinq cloches, de la petite à la grosse)
    kit.bar(f(12, -30, 27), f(12, 30, 27), 0.8, ORE.woodDark);
    [2, 2.6, 3.2, 3.8, 4.4].forEach((s, k) => {
      const v = -26 + k * 13;
      bell(kit, f, [12, v], 26 - s * 1.42, s);
    });
  },
  roues: (kit, f) => {
    // (les moyeux des trois roues du mur, city-gears.ts)
    const back = SHOPS.roues.deep - WALL;
    for (const { v, z } of WALL_GEARS) {
      kit.bar(f(back - 2.6, v, z), f(back, v, z), 0.7, ORE.iron, 6);
    }
  },
  chaudrons: (kit, f) => {
    // (des louches et des couvercles)
    const back = SHOPS.chaudrons.deep - WALL - 0.6;
    for (let k = 0; k < 5; k++) {
      const v = -36 + k * 9;
      const g: Frame = (s, o, h) => f(back - o, v + s, 20 + h);
      if (k % 2) {
        kit.bar(g(0, 0.4, 5), g(0, 0.4, -4), 0.4, ORE.brass);
        kit.b.blob(g(0, 0.8, -5), 1.7, 1.3, ORE.copperLight, 0.02);
      } else {
        disc(kit, g, [0, 0], 3.8, 0.4, ORE.copper, false, 10);
        kit.b.blob(g(0, 0.8, 0), 0.9, 0.9, ORE.brass, 0.02);
      }
    }
  },
  armures: (kit, f) => {
    // (trois écus au mur du fond, des lances sur le côté)
    const back = SHOPS.armures.deep - WALL - 0.6;
    for (const [k, v] of [2, 20, 36].entries()) {
      const g: Frame = (s, o, h) => f(back - o, v + s, 24 + h);
      const tone = ["#d5443a", "#4c7fb0", ORE.brass][k];
      kit.quad(
        g(-4, 0.4, 5),
        g(4, 0.4, 5),
        g(4, 0.4, -1),
        g(-4, 0.4, -1),
        tone
      );
      kit.tri(g(-4, 0.4, -1), g(4, 0.4, -1), g(0, 0.4, -7), tone);
      kit.panel(g, [-0.7, 0.7], 0.7, [-5, 5], ORE.white);
    }
    for (const u of [44, 48, 52]) {
      const v = SHOPS.armures.half - WALL;
      kit.bar(f(u, v - 3, 0), f(u, v - 0.6, 26), 0.45, ORE.wood);
      kit.b.prism(
        f(u, v - 0.6, 26),
        f(u, v - 0.4, 30),
        1.1,
        0.1,
        4,
        ORE.ironLight
      );
    }
  },
  lanternes: (kit, f) => {
    // (deux guirlandes de lanternes sous le plafond)
    for (const u of [12, 34]) {
      for (let k = 0; k < 6; k++) {
        const v = -30 + k * 12;
        const z = 19 + 2.5 * Math.abs(k - 2.5);
        kit.bar(f(u, v, z + 4), f(u, v, EAVE - 2), 0.2, ORE.iron, 3);
        lamp(kit, f, [u, v], z, 1.3);
      }
    }
  },
};

/** Le dedans d'un atelier, dans son repère : murs, plafond, foyer, affaires */
function room(kit: Kit, id: ShopId) {
  const f = kit.frame(0, 0);
  const { deep, half } = SHOPS[id];
  const [side, back] = [half - WALL, deep - WALL];
  const tile = 12;
  for (let u = 0; u < back; u += tile) {
    for (let v = -side; v < side; v += tile) {
      const [u1, v1] = [Math.min(back, u + tile), Math.min(side, v + tile)];
      kit.quad(
        f(u, v, 0.35),
        f(u1, v, 0.35),
        f(u1, v1, 0.35),
        f(u, v1, 0.35),
        pickOf(ORE.slab, chance(u, v) * 99)
      );
    }
  }
  for (const way of [-1, 1]) {
    const g: Frame = (s, _, z) => f(s, way * side, z);
    masonry(kit, g, [3, back], flat(0), flat(EAVE), { seed: way + 5 });
  }
  masonry(kit, (s, _, z) => f(back, s, z), [-side, side], flat(0), flat(EAVE), {
    seed: 2,
  });
  // (le plafond de planches, ses poutres)
  for (let v = -side; v < side; v += 10) {
    kit.quad(
      f(3, v, EAVE - 0.6),
      f(back, v, EAVE - 0.6),
      f(back, Math.min(side, v + 10), EAVE - 0.6),
      f(3, Math.min(side, v + 10), EAVE - 0.6),
      chance(v) > 0.5 ? ORE.wood : ORE.woodDark
    );
  }
  for (const u of [18, 40]) {
    kit.slab(
      f,
      [u - 1.4, u + 1.4],
      [-side, side],
      [EAVE - 4, EAVE - 0.6],
      ORE.woodDark,
      ORE.woodDark,
      true
    );
  }
  // (le foyer : son âtre, sa gueule de feu, sa hotte de cuivre)
  const v = PLANS[id].hearth;
  const { half: wide, deep: long } = HEARTH;
  const [u0, u1] = [back - long, back];
  kit.slab(
    f,
    [u0, u1 + 0.4],
    [v - wide, v + wide],
    [0, 15],
    ORE.trimDark,
    ORE.trim
  );
  const mouth: Frame = (s, o, z) => f(u0 - o, v + s, z);
  ring(kit, mouth, [0, 6], [6, 7.6], [0, 1], ORE.copper, ORE.copperDark, 14);
  disc(kit, mouth, [0, 6], 6, 0.3, ORE.hot, true, 14);
  disc(kit, mouth, [0, 5], 3.8, 0.6, ORE.hotter, true, 10);
  disc(kit, mouth, [0, 4.4], 2, 0.9, ORE.white, true, 8);
  // (la hotte posée sur l'âtre : fermée dessous, décollée du mur et du plafond)
  const [w0, w1] = [u1 - 0.4, EAVE - 0.8];
  const low = [
    f(w0, v - wide - 1, 15.2),
    f(u0 - 2, v - wide - 1, 15.2),
    f(u0 - 2, v + wide + 1, 15.2),
    f(w0, v + wide + 1, 15.2),
  ];
  const high = [
    f(w0, v - 5, w1),
    f(u0 + 4, v - 5, w1),
    f(u0 + 4, v + 5, w1),
    f(w0, v + 5, w1),
  ];
  for (let k = 0; k < 3; k++) {
    kit.quad(
      low[k],
      low[k + 1],
      high[k + 1],
      high[k],
      k === 1 ? ORE.copper : ORE.copperDark
    );
  }
  kit.quad(low[0], low[1], low[2], low[3], ORE.copperDark);
  if (id !== "lanternes") {
    kit.bar(f(26, 0, EAVE), f(26, 0, 25), 0.25, ORE.iron);
    kit.drum(f, [26, 0], [24.6, 26.4], 3, 0.6, 8, ORE.copper);
    kit.b.blob(f(26, 0, 24.2), 1.4, 1.3, ORE.white, 0.02, true);
  }
  clutter(kit, f, id, false);
  HANGINGS[id](kit, f);
}

/** Le dehors des cinq ateliers, d'un seul tenant */
export const shopsModel = (far: boolean): BufferGeometry =>
  model(CITY, far, (kit) => {
    for (const id of SHOP_IDS) {
      const { x, y, z, way } = SHOPS[id];
      const f = kit.frame(x, y, way, z);
      shell(kit, f, id);
      ROOFS[id](kit, f);
      if (!far) {
        clutter(kit, f, id, true);
      }
    }
  });

/** Le dedans des cinq ateliers, la lumière de leurs foyers peinte dedans */
export function roomsModel(): BufferGeometry {
  const parts = SHOP_IDS.map((id) => {
    const { x, y, z, way, deep } = SHOPS[id];
    const fires: Fire[] = [
      {
        at: [deep - WALL - HEARTH.deep - 5, PLANS[id].hearth, 8],
        reach: 30,
        tone: HOT,
      },
      { at: [24, 0, 22], reach: 38, tone: LAMP },
    ];
    const geometry = model([0, 0], false, (kit) => room(kit, id));
    return bakeFire(geometry, [0, 0], fires).applyMatrix4(
      new Matrix4().makeRotationZ(-way).setPosition(x - CITY[0], CITY[1] - y, z)
    );
  });
  const all = mergeGeometries(parts);
  for (const part of parts) {
    part.dispose();
  }
  return all;
}
