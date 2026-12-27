import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import {
  chance,
  type Frame,
  type Kit,
  model,
  pickOf,
} from "../riviera/riviera-shapes";
import {
  ANVIL,
  BACK,
  BELLOWS,
  COAL,
  COLUMNS,
  CRANE,
  FRONT,
  FURNACE,
  HALL,
  HAMMER,
  HAMMERS,
  HUMP,
  INGOTS,
  MOULDS,
  RUN,
  type Spot,
  TALL,
  WALK,
} from "./foundry-layout";
import { bakeFire, HANGING } from "./foundry-light";
import { above, arch, flat, gear, masonry, ORE, ring } from "./foundry-shapes";

/**
 * Le dedans de la grande fonderie : la nef et ses colonnes de fonte, le haut-fourneau, sa
 * coulée et ses deux ponts, la passerelle, les machines. Sa lumière est peinte dedans.
 */

const { long, half: W, nave, wall } = HALL;
/** Ce qui se pose sur un mur s'y enfonce un peu : son dos ne vibre pas avec la pierre */
const SUNK = wall - 0.4;
const PAD: Spot = [WALK.u - 13, WALK.u + 13];

/** Le sol, un rien au-dessus du pavé des rues qui passe sous le pied des murs (0.2) */
const FLOOR = 0.4;

function floor(kit: Kit, f: Frame) {
  const [nu, nv] = [20, 14];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const [a, b] = [(i * long) / nu, ((i + 1) * long) / nu];
      const [c, d] = [(j / nv) * 2 * W - W, ((j + 1) / nv) * 2 * W - W];
      const color = pickOf(ORE.slab, chance(i, j + 40) * 9);
      kit.quad(
        f(a, c, FLOOR),
        f(b, c, FLOOR),
        f(b, d, FLOOR),
        f(a, d, FLOOR),
        color
      );
    }
  }
  // (deux filets de cuivre, de la porte aux ponts)
  for (const v of [-16, 16]) {
    kit.quad(
      f(2, v - 0.8, FLOOR + 0.15),
      f(HUMP.from, v - 0.8, FLOOR + 0.15),
      f(HUMP.from, v + 0.8, FLOOR + 0.15),
      f(2, v + 0.8, FLOOR + 0.15),
      ORE.copper
    );
  }
}

/** Les murs vus de dedans, leurs portes, leurs lisses de cuivre */
function shell(kit: Kit, f: Frame) {
  for (const [u, way, door] of [
    [0, 1, FRONT],
    [long, -1, BACK],
  ] as const) {
    const g: Frame = (s, o, z) => f(u + o * way, s, z);
    const top = (s: number) =>
      Math.abs(s) < nave
        ? TALL.ridge - (Math.abs(s) * (TALL.ridge - TALL.clere)) / nave
        : TALL.lean -
          ((Math.abs(s) - nave) * (TALL.lean - TALL.eave)) / (W - nave);
    const cuts = [...arch(door, 16).map(([s]) => s), -nave, 0, nave];
    masonry(kit, g, [-W, W], above(door), top, {
      cuts,
      o: wall,
      wide: 16,
      tall: 11,
      seed: u + 5,
    });
  }
  for (const side of [-1, 1]) {
    const g: Frame = (s, o, z) => f(s, side * (W - o), z);
    masonry(kit, g, [0, long], flat(0), flat(TALL.eave), {
      o: wall,
      wide: 17.5,
      tall: 11,
      seed: side * 31,
    });
    kit.slab(
      g,
      [SUNK, long - SUNK],
      [SUNK, wall + 1],
      [36, 38],
      ORE.copper,
      ORE.copperLight
    );
    const h: Frame = (s, o, z) => f(s, side * (nave - o), z);
    masonry(kit, h, [0, long], flat(TALL.lean - 3), flat(TALL.clere), {
      o: wall,
      wide: 35,
      tall: 10,
      seed: side * 17,
    });
  }
}

/** Le dessous des toits, leurs fermes de fer */
function vault(kit: Kit, f: Frame) {
  const parts = 10;
  for (let k = 0; k < parts; k++) {
    const [a, b] = [(k * long) / parts, ((k + 1) * long) / parts];
    const tone = k % 2 ? "#5b3a2c" : "#533527";
    for (const side of [-1, 1]) {
      const mid: Spot = [nave / 2, (TALL.ridge + TALL.clere) / 2 - 1];
      const slope: readonly (readonly [Spot, Spot])[] = [
        [[nave, TALL.clere - 1], mid],
        [mid, [0, TALL.ridge - 1]],
        [
          [W, TALL.eave - 0.5],
          [nave, TALL.lean - 1],
        ],
      ];
      for (const [p, q] of slope) {
        kit.quad(
          f(a, side * p[0], p[1]),
          f(b, side * p[0], p[1]),
          f(b, side * q[0], q[1]),
          f(a, side * q[0], q[1]),
          tone
        );
      }
    }
  }
  for (const u of [26, 60, 108, 150, 192, 218]) {
    const [tie, top] = [TALL.clere - 4, TALL.ridge - 3];
    kit.bar(f(u, -nave, tie), f(u, nave, tie), 1.1, ORE.iron);
    for (const side of [-1, 1]) {
      kit.bar(f(u, side * nave, tie), f(u, 0, top), 1.1, ORE.iron);
      kit.bar(
        f(u, side * 24, tie),
        f(u, side * 24, tie + 17),
        0.7,
        ORE.ironLight
      );
      kit.bar(f(u, side * 24, tie), f(u, 0, top - 2), 0.7, ORE.ironLight);
    }
  }
}

/** Une colonne de fonte, son chapiteau, ses deux consoles */
function column(kit: Kit, f: Frame, [u, v]: Spot) {
  const at: Spot = [u, v];
  kit.drum(f, at, [0, 3], 3, 2.6, 8, ORE.trim);
  kit.drum(f, at, [3, 54], 1.9, 1.6, 8, ORE.iron);
  for (const z of [9, 30]) {
    kit.drum(f, at, [z, z + 1.6], 2.5, 2.5, 8, ORE.copper);
  }
  kit.drum(f, at, [54, 59], 1.7, 3.6, 8, ORE.copper);
  for (const way of [-1, 1]) {
    kit.bar(f(u, v, 46), f(u + way * 12, v, 59), 0.9, ORE.ironLight);
  }
}

/** Le haut-fourneau : ses gradins de pierre, son ventre de cuivre, sa gueule */
function furnace(kit: Kit, f: Frame) {
  const { u, v, r } = FURNACE;
  const at: Spot = [u, v];
  kit.drum(f, at, [0, 10], r, r - 1, 16, ORE.trimDark, ORE.trim);
  kit.drum(f, at, [10, 30], r - 2, r - 4, 16, ORE.stones[2], ORE.trim);
  kit.drum(f, at, [30, 52], r - 5, r - 8, 16, ORE.copper);
  kit.drum(f, at, [52, 74], r - 8, 15, 16, ORE.copperLight, ORE.copper);
  kit.drum(f, at, [74, 112], 15, 13, 12, ORE.iron);
  for (const [z, wide] of [
    [29, r - 3],
    [40, r - 5.4],
    [51, r - 6.6],
    [73, 16.6],
    [92, 15.4],
  ] as const) {
    kit.drum(f, at, [z, z + 2.2], wide, wide, 16, ORE.brass);
  }
  // (sa gueule, face à la porte : deux yeux ronds, une bouche voûtée)
  const g: Frame = (s, o, z) => f(u - r + 1 - o, v + s, z);
  const mouth = { v: 0, half: 9, spring: 11, top: 20 };
  const [line, rim] = [arch(mouth, 10), arch(mouth, 10, 4)];
  for (let k = 1; k < line.length; k++) {
    const [p, q, n, m] = [line[k - 1], line[k], rim[k], rim[k - 1]];
    kit.quad(
      g(p[0], 3, p[1]),
      g(q[0], 3, q[1]),
      g(n[0], 3, n[1]),
      g(m[0], 3, m[1]),
      k % 2 ? ORE.copperLight : ORE.copper
    );
    kit.quad(
      g(n[0], -6, n[1]),
      g(m[0], -6, m[1]),
      g(m[0], 3, m[1]),
      g(n[0], 3, n[1]),
      ORE.copperDark
    );
  }
  for (const side of [-1, 1]) {
    kit.slab(g, [side * 9, side * 13], [-6, 3], [0, 11], ORE.copper);
    ring(kit, g, [side * 9, 41], [3.4, 5], [-6, -1], ORE.brass, ORE.copperDark);
    // (ses tuyaux d'air, vers les murs)
    kit.bar(f(u, side * 20, 35), f(u, side * 72, 35), 3.4, ORE.copperDark, 8);
    kit.bar(f(u, side * 72, 35), f(u, side * 97.4, 35), 2.6, ORE.patina, 8);
    kit.drum(f, [u, side * 40], [31, 39], 4.2, 4.2, 8, ORE.brass);
  }
}

/** La coulée : ses margelles, du fourneau à la nef, puis d'un côté à l'autre */
function channel(kit: Kit, f: Frame) {
  const edge = (a: Spot, b: Spot) =>
    kit.slab(f, a, b, [0, 4], ORE.trimDark, ORE.trim);
  const lane: Spot = [HUMP.v - HUMP.half, HUMP.v + HUMP.half];
  for (const u of [RUN.u - 8, RUN.u + 8]) {
    const s: Spot = [u - 1, u + 1];
    edge(s, [MOULDS.v1, -lane[1]]);
    edge(s, [-lane[0], u > RUN.u ? -7 : lane[0]]);
    if (u > RUN.u) {
      edge(s, [7, lane[0]]);
    }
    edge(s, [lane[1], RUN.to + 2]);
  }
  edge([RUN.u - 9, RUN.u + 9], [RUN.to, RUN.to + 2]);
  for (const v of [-8, 8]) {
    edge([RUN.u + 9, FURNACE.u - FURNACE.r + 2], [v - 1, v + 1]);
  }
}

/** Un pont en dos d'âne sur la coulée, ses garde-corps */
function hump(kit: Kit, f: Frame, v: number) {
  const { half, from, to, rise } = HUMP;
  const line: Spot[] = [
    [from, 0],
    [RUN.u - 8, rise],
    [RUN.u + 8, rise],
    [to, 0],
  ];
  for (let k = 1; k < line.length; k++) {
    const [[a, za], [b, zb]] = [line[k - 1], line[k]];
    for (let n = 0; n < 4; n++) {
      const [c, d] = [n, n + 1].map((x) => v - half + (x * half) / 2);
      kit.quad(
        f(a, c, za + 0.3),
        f(b, c, zb + 0.3),
        f(b, d, zb + 0.3),
        f(a, d, za + 0.3),
        (k + n) % 2 ? ORE.ironLight : "#66626f"
      );
    }
    for (const side of [-1, 1]) {
      const s = v + side * half;
      kit.quad(
        f(a, s, k === 2 ? 4 : 0),
        f(b, s, k === 2 ? 4 : 0),
        f(b, s, zb + 0.3),
        f(a, s, za + 0.3),
        ORE.trimDark
      );
      rail(kit, f(a, s, za), f(b, s, zb), 1);
    }
  }
}

/** Un garde-corps : ses poteaux, ses deux lisses */
function rail(kit: Kit, p: Vec, q: Vec, bays: number) {
  const at = (t: number, dz: number): Vec => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
    p[2] + (q[2] - p[2]) * t + dz,
  ];
  for (let k = 0; k <= bays; k++) {
    kit.bar(at(k / bays, 0), at(k / bays, 6), 0.5, ORE.iron);
  }
  kit.bar(at(0, 6), at(1, 6), 0.7, ORE.copper);
  kit.bar(at(0, 3), at(1, 3), 0.35, ORE.ironLight);
}

/** La passerelle : ses deux rampes, ses paliers, la traversée de la nef */
function walkway(kit: Kit, f: Frame) {
  const { high, half, side, u, wide, foot, end } = WALK;
  const deck = (a: Vec, b: Vec, across: Spot, parts: number, seed: number) => {
    const at = (t: number, s: number, dz = 0): Vec =>
      f(
        a[0] + (b[0] - a[0]) * t + across[0] * s,
        a[1] + (b[1] - a[1]) * t + across[1] * s,
        a[2] + (b[2] - a[2]) * t + dz
      );
    for (let k = 0; k < parts; k++) {
      const [t, n] = [k / parts, (k + 1) / parts];
      const tone = (k + seed) % 2 ? ORE.ironLight : "#67636f";
      kit.quad(
        at(t, -1, 0.3),
        at(n, -1, 0.3),
        at(n, 1, 0.3),
        at(t, 1, 0.3),
        tone
      );
      kit.quad(
        at(t, -1, -1.6),
        at(n, -1, -1.6),
        at(n, 1, -1.6),
        at(t, 1, -1.6),
        ORE.iron
      );
      for (const s of [-1, 1]) {
        // (contre le mur : pas de flanc, il vibrerait avec la pierre)
        if (!across[0] && s === Math.sign(a[1])) {
          continue;
        }
        kit.quad(
          at(t, s, -1.6),
          at(n, s, -1.6),
          at(n, s, 0.3),
          at(t, s, 0.3),
          ORE.copper
        );
      }
    }
  };
  for (const way of [-1, 1]) {
    const v = way * side;
    const [low, up] = way < 0 ? [foot, PAD[0]] : [end, PAD[1]];
    deck([low, v, 0], [up, v, high], [0, half], 10, 0);
    deck([PAD[0], v, high], [PAD[1], v, high], [0, half], 2, 1);
    // (le flanc plein de la rampe, vers la nef)
    const s = way * (side - half);
    const parts = 8;
    for (let k = 0; k < parts; k++) {
      const [a, b] = [k, k + 1].map((n) => low + ((up - low) * n) / parts);
      const [za, zb] = [k, k + 1].map((n) => (high * n) / parts);
      kit.quad(
        f(a, s, 0),
        f(b, s, 0),
        f(b, s, zb - 1.6),
        f(a, s, Math.max(0, za - 1.6)),
        pickOf(ORE.stones, k)
      );
    }
    const start = low + Math.sign(up - low) * 6;
    const lift = (high * 6) / Math.abs(up - low);
    rail(kit, f(start, s, lift), f(up, s, high), 7);
    // (le bout du palier et ses pieds)
    const last = way < 0 ? PAD[1] : PAD[0];
    rail(kit, f(last, s, high), f(last, way * 97.4, high), 2);
    kit.quad(
      f(last, s, 0),
      f(last, way * 97, 0),
      f(last, way * 97, high),
      f(last, s, high),
      ORE.stones[1]
    );
    kit.quad(
      f(PAD[0], s, 0),
      f(PAD[1], s, 0),
      f(PAD[1], s, high - 1.6),
      f(PAD[0], s, high - 1.6),
      ORE.stones[2]
    );
  }
  const reach = side - half;
  deck([u, -reach, high], [u, reach, high], [wide, 0], 12, 0);
  for (const s of [-1, 1]) {
    const a = u + s * (wide + 0.3);
    rail(kit, f(a, -reach, high), f(a, reach, high), 12);
    for (const v of [-reach, -nave / 2, 0, nave / 2]) {
      kit.bar(
        f(a, v, high - 5),
        f(a, v + reach / 2, high - 1.6),
        0.6,
        ORE.ironLight
      );
    }
    kit.bar(f(a, -reach, high - 5), f(a, reach, high - 5), 0.8, ORE.iron);
  }
}

/** Le bâti d'un marteau-pilon : socle, deux jambes, tête à vapeur, sa roue */
function hammerFrame(kit: Kit, f: Frame, [u, v]: Spot) {
  const { u: hu, v: hv } = HAMMER;
  kit.slab(
    f,
    [u - hu, u + hu],
    [v - hv, v + hv],
    [0, 5],
    ORE.trimDark,
    ORE.trim
  );
  kit.slab(f, [u - 6, u + 6], [v - 6, v + 6], [5, 9], ORE.iron, ORE.ironLight);
  for (const s of [-1, 1]) {
    kit.slab(
      f,
      [u + s * 9 - 2, u + s * 9 + 2],
      [v - 4, v + 4],
      [5, 40],
      ORE.copperDark,
      ORE.copper
    );
    kit.slab(
      f,
      [u + s * 9 - 2.6, u + s * 9 + 2.6],
      [v - 4.6, v + 4.6],
      [18, 20],
      ORE.brass
    );
  }
  kit.slab(
    f,
    [u - 12, u + 12],
    [v - 6, v + 6],
    [40, 47],
    ORE.copper,
    ORE.copperLight,
    true
  );
  kit.drum(f, [u, v], [47, 60], 5, 5, 10, ORE.iron, ORE.brass);
  kit.drum(f, [u, v], [52, 54], 5.8, 5.8, 10, ORE.brass);
  const side = Math.sign(v);
  gear(
    kit,
    (s, o, z) => f(u + s, v - side * (6 + o), 43 + z),
    7,
    10,
    ORE.brass
  );
}

/** Les petites choses : moules, charbon, soufflets, enclume, lingots, lampes, engrenages */
function gearAndGoods(kit: Kit, f: Frame) {
  const { b } = kit;
  const m = MOULDS;
  kit.slab(f, [m.u0, m.u1], [m.v0 - 0.4, m.v1], [0, 6], ORE.trimDark, ORE.trim);
  for (let k = 0; k < 9; k++) {
    const a = COAL.u + (chance(k, 1) - 0.5) * 15;
    const c = COAL.v + (chance(k, 2) - 0.5) * 15;
    const r = 5 + 3 * chance(k, 3);
    b.blob(
      f(a, c, 2 + 3 * chance(k, 4)),
      r,
      r * 0.8,
      k % 3 ? ORE.coal : "#312c38",
      0.25
    );
  }
  const { u, v, long: bl, half } = BELLOWS;
  kit.slab(f, [u - bl, u + bl], [v - half, v + half], [0, 3], ORE.wood);
  for (const s of [-1, 1]) {
    kit.bar(
      f(u + bl - 1, v + s * half, 0),
      f(u + bl - 1, v + s * half, 15),
      0.9,
      ORE.woodDark
    );
  }
  kit.drum(f, [ANVIL.u, ANVIL.v], [0, 5], 3.6, 3, 8, ORE.woodDark, ORE.wood);
  kit.slab(
    f,
    [ANVIL.u - 2, ANVIL.u + 2],
    [ANVIL.v - 1.4, ANVIL.v + 1.4],
    [5, 7],
    ORE.iron
  );
  kit.slab(
    f,
    [ANVIL.u - 3.4, ANVIL.u + 3.4],
    [ANVIL.v - 2, ANVIL.v + 2],
    [7, 9],
    ORE.ironLight
  );
  b.prism(
    f(ANVIL.u + 3.4, ANVIL.v, 8.2),
    f(ANVIL.u + 6.4, ANVIL.v, 8.6),
    1.1,
    0.2,
    6,
    ORE.ironLight
  );
  for (const [iu, iv] of INGOTS) {
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 4 - row; k++) {
        const s = iu - 9 + k * 5 + row * 2.5;
        kit.slab(
          f,
          [s, s + 4.4],
          [iv - 4.5, iv + 4.5],
          [row * 2.6, row * 2.6 + 2.4],
          ORE.copper,
          ORE.copperLight
        );
      }
    }
  }
  // (les rails du pont roulant)
  for (const side of [-1, 1]) {
    const v = side * (nave - 4);
    kit.slab(
      f,
      [26, 142],
      [v - 1.6, v + 1.6],
      [CRANE.z - 7, CRANE.z - 3.4],
      ORE.copperDark,
      ORE.copper,
      true
    );
  }
  for (const [lu, lv, z] of HANGING) {
    const top = Math.abs(lv) > nave ? 50 : TALL.clere - 4;
    kit.bar(f(lu, lv, z + 5), f(lu, lv, top), 0.3, ORE.iron, 3);
    b.prism(f(lu, lv, z + 2), f(lu, lv, z + 5.4), 4.4, 0.8, 8, ORE.copper);
    b.blob(f(lu, lv, z + 1), 1.9, 1.9, ORE.white, 0.02, true);
  }
}

export const insideModel = (): BufferGeometry =>
  bakeFire(
    model([0, 0], false, (kit) => {
      const f = kit.frame(0, 0);
      floor(kit, f);
      shell(kit, f);
      vault(kit, f);
      COLUMNS.forEach((at) => column(kit, f, at));
      furnace(kit, f);
      channel(kit, f);
      hump(kit, f, -HUMP.v);
      hump(kit, f, HUMP.v);
      walkway(kit, f);
      HAMMERS.forEach((at) => hammerFrame(kit, f, at));
      gearAndGoods(kit, f);
    })
  );

/** Les vitres vues de dedans : le jour le jour, presque rien la nuit */
export const panesModel = (): BufferGeometry =>
  model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    for (const side of [-1, 1]) {
      const h: Frame = (s, o, z) => f(s, side * (nave - o), z);
      const g: Frame = (s, o, z) => f(s, side * (W - o), z);
      for (let k = 0; k < 8; k++) {
        const s = (k + 0.5) * (long / 8);
        for (const q of [-7.4, 0, 7.4]) {
          kit.panel(
            h,
            [s + q - 3.4, s + q + 3.4],
            wall + 0.4,
            [66, 78],
            "#ffe6bd"
          );
        }
        for (const q of [-3.6, 3.6]) {
          kit.panel(
            g,
            [s + q - 3.2, s + q + 3.2],
            wall + 0.4,
            [11, 31],
            "#f5d3a4"
          );
        }
      }
    }
    for (const side of [-1, 1]) {
      const o = wall + 0.4;
      const at = (k: number): Vec => {
        const a = (k / 14) * Math.PI * 2;
        return f(o, side * 25 + Math.cos(a) * 13, 77 + Math.sin(a) * 13);
      };
      for (let k = 0; k < 14; k++) {
        kit.tri(at(k), at(k + 1), f(o, side * 25, 77), "#ffd79a");
      }
    }
  });

/** Ce qui brûle : la gueule, la coulée, les moules, les fers sous les marteaux */
export const hotModel = (): BufferGeometry =>
  model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    const sheet = (
      u: Spot,
      v: Spot,
      z: number,
      parts: number,
      along: 0 | 1
    ) => {
      for (let k = 0; k < parts; k++) {
        const [t, n] = [k / parts, (k + 1) / parts];
        const cut = ([a, b]: Spot): Spot => [a + (b - a) * t, a + (b - a) * n];
        const [us, vs] = along ? [u, cut(v)] : [cut(u), v];
        const mid = along ? (u[0] + u[1]) / 2 : (v[0] + v[1]) / 2;
        for (const side of [0, 1]) {
          const [ua, ub] = along ? [u[side], mid] : us;
          const [va, vb] = along ? vs : [v[side], mid];
          kit.quad(
            f(ua, va, z),
            f(ub, va, z),
            f(ub, vb, z),
            f(ua, vb, z),
            (k + side) % 2 ? ORE.hot : "#ff8c26"
          );
        }
      }
    };
    sheet([RUN.u - 7, RUN.u + 7], [MOULDS.v1, RUN.to], 2.2, 16, 1);
    sheet([RUN.u + 7, FURNACE.u - FURNACE.r + 1], [-7, 7], 2.4, 6, 0);
    // (la gueule)
    const o = FURNACE.u - FURNACE.r - 0.4;
    const line = arch({ v: 0, half: 9, spring: 11, top: 20 }, 10);
    kit.quad(f(o, -9, 2), f(o, 9, 2), f(o, 9, 11), f(o, -9, 11), ORE.hotter);
    for (let k = 1; k < line.length; k++) {
      kit.tri(f(o, ...line[k - 1]), f(o, ...line[k]), f(o, 0, 9), ORE.white);
    }
    for (const side of [-1, 1]) {
      const eye = (k: number): Vec => {
        const a = (k / 10) * Math.PI * 2;
        return f(o + 4.6, side * 9 + Math.cos(a) * 3.8, 41 + Math.sin(a) * 3.8);
      };
      for (let k = 0; k < 10; k++) {
        kit.tri(eye(k), eye(k + 1), f(o + 4.6, side * 9, 41), ORE.white);
      }
    }
    // (les lingots qui refroidissent, d'un moule à l'autre)
    const tones = [ORE.white, ORE.hotter, ORE.hot, "#c8481a"];
    for (let k = 0; k < 4; k++) {
      const v = MOULDS.v1 - 4 - k * 5.6;
      for (const u of [RUN.u - 9, RUN.u, RUN.u + 9]) {
        kit.quad(
          f(u - 3.4, v - 1.9, 6.3),
          f(u + 3.4, v - 1.9, 6.3),
          f(u + 3.4, v + 1.9, 6.3),
          f(u - 3.4, v + 1.9, 6.3),
          tones[k]
        );
      }
    }
    for (const [u, v] of HAMMERS) {
      kit.slab(
        f,
        [u - 4, u + 4],
        [v - 2.4, v + 2.4],
        [9, 11],
        ORE.hot,
        ORE.hotter
      );
    }
    kit.slab(
      f,
      [ANVIL.u - 1, ANVIL.u + 2.4],
      [ANVIL.v - 0.7, ANVIL.v + 0.7],
      [9, 9.8],
      ORE.hot,
      ORE.hotter
    );
  });

// ---- Ce qui bouge (chacun autour de son origine) ----

/** La masse d'un marteau-pilon et sa tige ; son dessous est à z = 0 */
export const ramModel = (): BufferGeometry =>
  bakeFire(
    model([0, 0], false, (kit) => {
      const f = kit.frame(0, 0);
      kit.slab(f, [-6, 6], [-5, 5], [0, 9], ORE.iron, ORE.ironLight, true);
      kit.slab(f, [-6.5, 6.5], [-5.5, 5.5], [5, 6.6], ORE.copper);
      kit.drum(f, [0, 0], [9, 34], 2, 2, 8, ORE.ironLight);
    }),
    null
  );

/** Le pont roulant et son creuset ; l'origine au milieu des rails, à leur hauteur */
export const craneModel = (): BufferGeometry =>
  bakeFire(
    model([0, 0], false, (kit) => {
      const f = kit.frame(0, 0);
      const reach = nave - 5;
      for (const u of [-5, 5]) {
        kit.slab(
          f,
          [u - 1.4, u + 1.4],
          [-reach, reach],
          [-2.5, 2.5],
          ORE.brass,
          ORE.brass,
          true
        );
      }
      for (const v of [-reach, reach]) {
        kit.slab(
          f,
          [-8, 8],
          [v - 2, v + 2],
          [-3.4, 3.4],
          ORE.iron,
          ORE.ironLight,
          true
        );
      }
      kit.slab(f, [-7, 7], [-6, 6], [2, 7], ORE.copperDark, ORE.copper);
      for (const v of [-6, 6]) {
        kit.bar(f(0, v, 2), f(0, v, -15), 0.5, ORE.iron, 4);
      }
      kit.bar(f(0, -8, -15), f(0, 8, -15), 1.1, ORE.brass, 6);
      kit.b.prism(
        f(0, 0, -28),
        f(0, 0, -16),
        5.4,
        7.4,
        12,
        ORE.iron,
        ORE.hotter
      );
      kit.drum(f, [0, 0], [-19, -17.4], 7.6, 7.8, 12, ORE.copper, ORE.hotter);
    }),
    null
  );

/** Le dessus du soufflet, sa charnière à l'origine, son bec vers +u */
export const bellowsModel = (): BufferGeometry =>
  bakeFire(
    model([0, 0], false, (kit) => {
      const f = kit.frame(0, 0);
      const { long: l, half: h } = BELLOWS;
      const top: Vec[] = [
        f(0, -h, 1),
        f(0, h, 1),
        f(-2 * l + 2, h, 9),
        f(-2 * l + 2, -h, 9),
      ];
      const low: Vec[] = [
        f(0, -h, 0),
        f(0, h, 0),
        f(-2 * l + 2, h, 0),
        f(-2 * l + 2, -h, 0),
      ];
      kit.quad(top[0], top[1], top[2], top[3], ORE.wood);
      for (let k = 0; k < 4; k++) {
        const n = (k + 1) % 4;
        kit.quad(low[k], low[n], top[n], top[k], k % 2 ? "#a8643a" : "#8f5230");
      }
      kit.bar(f(-2 * l + 2, 0, 9), f(-2 * l - 6, 0, 11), 0.8, ORE.woodDark);
    }),
    null
  );
