import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { lowPoly, pick, quad } from "../progression/climb-models";
import { KERMESSE_CROWD } from "./kermesse-folk";
import {
  FLOOR,
  GANTRY,
  GARAGE,
  GATE,
  GREAT_ROPES,
  HUTS,
  type Hut,
  KERMESSE,
  LOTTERY,
  POLES,
  PONTOON,
  ROPES,
  type Rope,
  STALLS,
  STANDS,
  STAND_DEEP,
  STATUE,
  type Stall,
  TOTEMS,
  TYRES,
  WHEEL,
  YARD,
  lotteryMast,
  onRope,
} from "./kermesse-layout";
import {
  BULBS,
  CREAM,
  type Frame,
  PAINTS,
  RED,
  RUBBER,
  RUBBER_DARK,
  RUST,
  TAU,
  TIN,
  WOOD,
  WOOD_DARK,
  YELLOW,
  bar,
  bulb,
  canopy,
  face,
  pile,
  plank,
  slab,
  tyre,
  write,
} from "./kermesse-parts";

/**
 * La kermesse, modelée : l'arche, le garage de Tante Rustine, la Roue des Pneus, les
 * stands, la loterie, l'étang, les cabanes des falaises, les pistes et l'arène décorées,
 * les guirlandes, les gens. Repère : KERMESSE, x vers l'est, y vers le nord, z au-dessus de
 * la mer. `far` : de loin.
 */

const here = (x: number, y: number, z: number): Vec => [
  x - KERMESSE.x,
  KERMESSE.y - y,
  z,
];
/** Un cadre posé sur la carte : u selon `way`, v à sa droite, z depuis `base` */
function frame(x: number, y: number, way: number, base = FLOOR): Frame {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  return (u, v, z) => here(x + u * c - v * s, y + u * s + v * c, base + z);
}

/** Des planches debout, côte à côte, de u0 à u1 ; leur pied et leur tête */
function fence(
  b: LowPolyBuilder,
  at: Frame,
  [u0, u1]: readonly [number, number],
  v: number,
  [z0, z1]: readonly [number, number],
  count: number,
  colors: readonly string[],
  thick = 1.6
) {
  const step = (u1 - u0) / count;
  for (let k = 0; k < count; k++) {
    slab(
      b,
      at,
      [u0 + k * step, u0 + (k + 0.94) * step],
      [v - thick / 2, v + thick / 2],
      [z0, z1 - ((k * 5) % 3) * 0.5],
      pick(colors, k * 3 + (k >> 2))
    );
  }
}

/** Un tuyau, un bidon : quelque chose de rond posé debout */
const drum = (
  b: LowPolyBuilder,
  at: Frame,
  [u, v, z]: Vec,
  r: number,
  tall: number,
  color: string,
  top = color,
  sides = 8
) => b.prism(at(u, v, z), at(u, v, z + tall), r, r, sides, color, top);

// ---- L'arche ----

export function gateModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const at = frame(GATE.x, GATE.y, 0);
    const count = far ? 5 : 10;
    for (const s of [-1, 1]) {
      pile(
        b,
        at,
        [0, s * GATE.half, -1],
        GATE.r + 1,
        count,
        s + 2,
        far ? 6 : 12,
        (GATE.tall + 1) / count
      );
    }
    // (l'enseigne en travers de l'allée : son cadre va le long de v)
    const sign = frame(GATE.x, GATE.y, Math.PI / 2);
    const [low, high] = [GATE.tall, GATE.tall + 20];
    slab(b, sign, [-54, 54], [-2, 2], [low, high], "#8d5c33", WOOD_DARK);
    if (far) {
      return;
    }
    for (const z of [low - 1.4, high - 0.6]) {
      slab(b, sign, [-56, 56], [-3, 3], [z, z + 2.4], RED);
    }
    for (const side of [1, -1] as const) {
      write(b, sign, "KERMESSE", [0, side * 2.6, low + 4.5], 11, side, CREAM);
      for (let k = 0; k <= 18; k++) {
        bulb(
          b,
          sign(-54 + k * 6, side * 3.6, k % 2 ? low - 0.6 : high + 0.6),
          1.1,
          pick(BULBS, k)
        );
      }
    }
    tyre(b, sign, [0, 0, high + 9], 10, 5, "v", YELLOW, 14);
    for (const s of [-1, 1]) {
      bar(b, sign(s * 40, 0, high), sign(s * 40, 0, high + 18), 0.7, WOOD_DARK);
      b.tri(
        sign(s * 40, 0, high + 18),
        sign(s * 40, 0, high + 9),
        sign(s * 40 + 12, 0, high + 13.5),
        s > 0 ? RED : YELLOW,
        true
      );
    }
  });
}

// ---- Le garage de Tante Rustine ----

export function garageModel(far = false): BufferGeometry {
  const { x, y, half, deep, eave, ridge } = GARAGE;
  return lowPoly((b) => {
    const at = frame(x, y, 0);
    const planks = far ? 4 : 26;
    fence(b, at, [-half, half], -deep, [-2, eave], planks, WOOD, 3);
    // (les pignons : des planches qui montent jusqu'au toit)
    const side = frame(x, y, Math.PI / 2);
    for (const s of [-1, 1]) {
      const n = far ? 3 : 14;
      const step = (2 * deep) / n;
      for (let k = 0; k < n; k++) {
        const u = -deep + (k + 0.5) * step;
        const top = eave + (ridge - eave) * (1 - Math.abs(u) / deep) - 1;
        slab(
          b,
          side,
          [u - step * 0.48, u + step * 0.48],
          [s * half - 1.5, s * half + 1.5],
          [-2, top],
          pick(WOOD, k * 2 + s + 1)
        );
      }
    }
    // Le toit : de la tôle, des plaques rouillées
    const sheets = far ? 4 : 12;
    const wide = (2 * half + 16) / sheets;
    for (const s of [-1, 1]) {
      const lip = eave - ((ridge - eave) * 8) / deep;
      for (let k = 0; k < sheets; k++) {
        const u0 = -half - 8 + k * wide;
        const skin = (z: number): Vec[] => [
          at(u0, 0, ridge + z),
          at(u0 + wide - 0.5, 0, ridge + z),
          at(u0 + wide - 0.5, s * (deep + 8), lip + z + (k % 3) * 0.5),
          at(u0, s * (deep + 8), lip + z + (k % 3) * 0.5),
        ];
        const color = (k * 7 + s) % 5 === 0 ? RUST[0] : pick(TIN, k + s + 1);
        const core = at(u0 + wide / 2, (s * deep) / 2, (ridge + lip) / 2 + 0.6);
        face(b, skin(1.6), core, color);
        face(b, skin(0), core, "#7b8488");
      }
    }
    // La façade : une poutre, deux poteaux, l'enseigne
    slab(
      b,
      at,
      [-half, half],
      [deep - 2, deep + 2],
      [eave - 5, eave],
      WOOD_DARK
    );
    for (const s of [-1, 1]) {
      const u = s * half * 0.94;
      b.prism(at(u, deep, -2), at(u, deep, eave), 2.5, 2.5, 6, WOOD_DARK);
    }
    slab(
      b,
      at,
      [-50, 50],
      [deep + 9, deep + 12],
      [eave - 1, eave + 17],
      "#2f6f8f",
      WOOD_DARK
    );
    if (far) {
      return;
    }
    write(b, at, "RUSTINE", [0, deep + 12.6, eave + 3], 11, 1, CREAM);
    for (let k = 0; k <= 14; k++) {
      bulb(b, at(-49 + k * 7, deep + 13, eave + 17.6), 1.1, pick(BULBS, k + 2));
    }
    tyre(b, at, [-64, deep + 10, eave + 7], 11, 5, "v", RED, 14);
    tyre(b, at, [64, deep + 10, eave + 7], 11, 5, "v", YELLOW, 14);
    // Dedans : le plancher, l'établi, l'étagère, le kart sur cales, les bidons
    quad(
      b,
      [
        at(-half + 2, deep - 1, 0.5),
        at(half - 2, deep - 1, 0.5),
        at(half - 2, -deep + 2, 0.5),
        at(-half + 2, -deep + 2, 0.5),
      ],
      "#8f8a80"
    );
    slab(b, at, [-92, -24], [-53, -38], [9, 12], WOOD[2]);
    for (const u of [-90, -58, -27]) {
      slab(b, at, [u - 1.5, u + 1.5], [-51, -40], [0, 9], WOOD_DARK);
    }
    drum(b, at, [-84, -45, 12], 3, 6, "#3f9a5b");
    drum(b, at, [-76, -47, 12], 2.4, 4.6, YELLOW);
    slab(b, at, [-62, -50], [-48, -42], [12, 17], RED, "#b3352c");
    bar(b, at(-44, -42, 12.8), at(-34, -46, 12.8), 0.8, TIN[0]);
    // (les outils pendus au mur du fond)
    for (let k = 0; k < 6; k++) {
      const u = -88 + k * 11;
      const long = 5 + ((k * 3) % 4);
      bar(b, at(u, -55, 30), at(u + 1, -55, 30 - long), 0.7, TIN[k % 3]);
      slab(b, at, [u - 1.8, u + 1.8], [-56, -54.4], [29, 31.4], pick(RUST, k));
    }
    for (let j = 0; j < 2; j++) {
      slab(b, at, [22, 96], [-55, -43], [13 + j * 15, 14.4 + j * 15], WOOD[1]);
      for (let k = 0; k < 4; k++) {
        tyre(
          b,
          at,
          [31 + k * 18, -49, 21 + j * 15],
          6.4,
          5,
          "u",
          pick(PAINTS, k + j * 3),
          10
        );
      }
    }
    scrapKart(b, frame(x + 58, y - 6, 0.5), 5, YELLOW);
    for (const [u, v] of [
      [-86, -8],
      [-79, 5],
      [-90, 14],
    ]) {
      drum(b, at, [u, v, 0], 5.4, 14, u === -79 ? "#2f7fc2" : RUST[0], TIN[1]);
    }
    // Dehors, contre les pignons
    pile(b, at, [half + 14, 20, -1], 9, 4, 1, 10);
    pile(b, at, [half + 15, -4, -1], 9, 2, 4, 10);
    pile(b, at, [-half - 14, 12, -1], 9, 3, 2, 10);
    drum(b, at, [-half - 13, -14, -1], 5.4, 15, "#3f9a5b", TIN[1]);
    // La girouette : une clé à molette
    bar(b, at(70, 0, ridge), at(70, 0, ridge + 15), 0.8, WOOD_DARK);
    plank(b, at, [58, ridge + 15], [80, ridge + 15], 0, 2.6, TIN[2], 1.4);
    plank(b, at, [80, ridge + 15], [85, ridge + 18], 0, 2.6, TIN[2], 1.4);
    plank(b, at, [80, ridge + 15], [85, ridge + 12], 0, 2.6, TIN[2], 1.4);
  });
}

/** Un kart de ferraille, son nez vers u ; `up`, la hauteur de ses cales */
function scrapKart(b: LowPolyBuilder, at: Frame, up: number, paint: string) {
  if (up > 1) {
    slab(b, at, [-7, -4], [-5, 5], [0, up], WOOD[0]);
    slab(b, at, [4, 7], [-5, 5], [0, up], WOOD[1]);
  }
  slab(b, at, [-12, 13], [-5.4, 5.4], [up, up + 3.4], paint);
  slab(b, at, [6, 16], [-4, 4], [up + 2, up + 6], paint, CREAM);
  slab(b, at, [-9, -7], [-4, 4], [up + 3, up + 11], "#3a3f4a");
  slab(b, at, [-15, -10], [-4, 4], [up + 2, up + 8], TIN[0], RUST[0]);
  bar(b, at(3, 0, up + 3), at(-1, 0, up + 8.5), 0.6, TIN[1]);
  for (const s of [-1, 1]) {
    bar(b, at(-14, s * 2, up + 7), at(-19, s * 2.4, up + 9), 0.9, TIN[2], 5);
    for (const u of [-9, 9]) {
      tyre(b, at, [u, s * 7.6, up + 2], 4.6, 3.6, "v", CREAM, 9);
    }
  }
}

// ---- La Roue des Pneus ----

/** Ce qui tourne, dans le plan x-z. Origine : son moyeu */
export function wheelRotor(far = false): BufferGeometry {
  const { r, cabins } = WHEEL;
  return lowPoly((b) => {
    const at = (a: number, radius: number, y: number): Vec => [
      Math.cos(a) * radius,
      y,
      Math.sin(a) * radius,
    ];
    const sides = far ? 20 : 40;
    for (const y of [-7, 7]) {
      for (let k = 0; k < sides; k++) {
        const [p, q] = [(k / sides) * TAU, ((k + 1) / sides) * TAU];
        bar(
          b,
          at(p, r, y),
          at(q, r, y),
          far ? 1.8 : 1.4,
          pick([RED, CREAM], k)
        );
        if (!far) {
          bulb(b, at(p, r + 2, y), 1.3, pick(BULBS, k));
        }
      }
      for (let k = 0; k < cabins; k++) {
        const a = (k / cabins) * TAU;
        bar(b, at(a, 5, y * 0.8), at(a, r, y), far ? 1.3 : 0.9, WOOD[k % 3]);
      }
    }
    for (let k = 0; k < cabins; k++) {
      const a = (k / cabins) * TAU;
      bar(b, at(a, r, -8), at(a, r, 8), 0.9, TIN[0]);
    }
    const hub: Frame = (u, v, z) => [u, v, z];
    tyre(b, hub, [0, 0, 0], 15, 20, "v", YELLOW, far ? 8 : 14);
    b.prism([0, -13, 0], [0, 13, 0], 5, 5, 8, RUST[0], TIN[2], true);
  });
}

/** Une nacelle : un pneu suspendu, son siège, son passager parfois. Origine : son axe */
export function wheelCabin(k: number, far = false): BufferGeometry {
  return lowPoly((b) => {
    const at: Frame = (u, v, z) => [u, v, z];
    tyre(b, at, [0, 0, -17], 11, 11, "v", pick(PAINTS, k), far ? 7 : 12);
    for (const y of [-6.4, 6.4]) {
      bar(b, [0, y, 0], [0, y, -7], 0.7, TIN[1]);
    }
    if (!far) {
      slab(b, at, [-5, 5], [-6, 6], [-24, -21], WOOD[1]);
    }
  });
}

/** Ses pieds de bois, à cheval sur le chemin */
export function wheelStand(far = false): BufferGeometry {
  const { u, v, r } = WHEEL.leg;
  const hub = WHEEL.hub - FLOOR;
  return lowPoly((b) => {
    const at = frame(WHEEL.x, WHEEL.y, WHEEL.way);
    for (const t of [-1, 1]) {
      const leg = (s: number, k: number): Vec =>
        at(s * u * (1 - k), t * (v - (v - 14) * k), hub * k);
      for (const s of [-1, 1]) {
        b.prism(
          at(s * u * 1.02, t * v, -3),
          leg(s, 1),
          r,
          r * 0.62,
          far ? 4 : 7,
          WOOD[s > 0 ? 0 : 1],
          WOOD_DARK
        );
        if (!far) {
          pile(b, at, [s * u, t * v, -1], 9.5, 2, s + t * 2 + 3, 10);
          for (let k = 1; k < 9; k++) {
            const [a, c, z] = leg(s, k / 9);
            bulb(b, [a, c, z + 3], 1, pick(BULBS, k));
          }
        }
      }
      for (const k of far ? [0.5] : [0.42, 0.62, 0.8]) {
        bar(b, leg(-1, k), leg(1, k), 1.6, WOOD_DARK);
      }
    }
  });
}

// ---- Les stands, la loterie, la gare ----

const AWNINGS = [
  [RED, CREAM],
  [YELLOW, CREAM],
  ["#2f7fc2", CREAM],
  ["#3f9a5b", CREAM],
  ["#e0699a", CREAM],
] as const;

/** Ce qu'on y vend, sur le comptoir et au-dessus de la toile */
function goods(b: LowPolyBuilder, at: Frame, { kind, r }: Stall) {
  const over = 42;
  switch (kind) {
    case "gaufres": {
      for (const [u, z] of [
        [-4, 0],
        [4, 2],
      ]) {
        slab(
          b,
          at,
          [u - 3.6, u + 3.6],
          [-1, 1],
          [over + z, over + z + 9],
          "#d99a45"
        );
        for (const d of [-1.4, 1.4]) {
          slab(
            b,
            at,
            [u + d - 0.4, u + d + 0.4],
            [-1.5, 1.5],
            [over + z + 0.6, over + z + 8.4],
            "#a86b28"
          );
        }
      }
      break;
    }
    case "limonade": {
      drum(b, at, [0, 0, over], 4.4, 11, "#f4e27a", "#fff6c2", 8);
      bar(b, at(1, 0, over + 9), at(4, 0, over + 17), 0.7, RED);
      break;
    }
    case "barbe": {
      bar(b, at(0, 0, over - 2), at(0, 0, over + 5), 0.7, WOOD[2]);
      b.blob(at(0, 0, over + 10), 7, 6.4, "#f3a6c8", 0.16);
      break;
    }
    case "canards": {
      b.blob(at(0, 0, over + 4), 6, 4, "#f4c531", 0.08);
      b.blob(at(4, 0, over + 9), 3.2, 3.2, "#f4c531", 0.06);
      b.prism(
        at(6.4, 0, over + 9),
        at(9.6, 0, over + 8.6),
        1.4,
        0.4,
        4,
        "#ef7d3c"
      );
      break;
    }
    case "boulons": {
      b.prism(
        at(0, -2, over + 7),
        at(0, 2, over + 7),
        7,
        7,
        6,
        TIN[0],
        TIN[1],
        true
      );
      b.prism(
        at(0, -2.4, over + 7),
        at(0, 2.4, over + 7),
        3,
        3,
        6,
        RUBBER,
        RUBBER,
        true
      );
      break;
    }
    case "glaces": {
      b.prism(
        at(0, 0, over + 8),
        at(0, 0, over - 2),
        4,
        0.5,
        7,
        "#d99a45",
        "#d99a45",
        true
      );
      b.blob(at(0, 0, over + 10.4), 4.6, 4.4, "#f7d6e0", 0.06);
      b.blob(at(0.6, 0, over + 15.4), 3.8, 3.8, "#8fd0c0", 0.06);
      break;
    }
    case "ballons": {
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4;
        const away = 3 + (k % 3) * 2.6;
        const top = over + 12 + ((k * 5) % 7) * 1.8;
        const [u, v] = [Math.cos(a) * away, Math.sin(a) * away];
        b.blob(at(u, v, top), 3.2, 3.9, pick(PAINTS, k), 0.04);
        b.tri(
          at(u, v, top - 3),
          at(u * 0.96 + 0.3, v, top - 3),
          at(0, 0, 28),
          CREAM,
          true
        );
      }
      break;
    }
  }
  // (des bocaux sur le comptoir)
  for (let k = 0; k < 5; k++) {
    const a = k * 1.26 + 0.5;
    const away = r * 0.72;
    drum(
      b,
      at,
      [Math.cos(a) * away, Math.sin(a) * away, 9.6],
      1.4,
      3 + (k % 2),
      pick(PAINTS, k + r),
      CREAM,
      5
    );
  }
}

export function stallsModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const one of STALLS) {
      const { x, y, r, tint } = one;
      const at = frame(x, y, tint * 0.7);
      const [color, pale] = AWNINGS[tint % AWNINGS.length];
      const sides = far ? 8 : 12;
      canopy(
        b,
        at,
        [0, 0],
        [
          [r + 3, 25],
          [r * 0.5, 34],
          [0.1, 41],
        ],
        sides,
        [color, pale],
        far ? 0 : 3.4
      );
      const inner = r * 0.82;
      b.prism(
        at(0, 0, -1),
        at(0, 0, 8.4),
        inner,
        inner,
        sides,
        WOOD[tint % 3],
        WOOD[2]
      );
      if (far) {
        continue;
      }
      b.prism(
        at(0, 0, 8.4),
        at(0, 0, 9.6),
        inner + 1.4,
        inner + 1.4,
        sides,
        WOOD_DARK,
        WOOD[2],
        true
      );
      b.prism(at(0, 0, 9), at(0, 0, 41), 1.1, 1.1, 6, WOOD_DARK);
      for (let k = 0; k < 6; k++) {
        const a = ((k + 0.5) / 6) * TAU;
        const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
        bar(b, at(u * 0.9, v * 0.9, 9), at(u, v, 25), 0.7, CREAM);
        bulb(b, at(u * 1.2, v * 1.2, 21), 1.2, pick(BULBS, k + tint));
      }
      goods(b, at, one);
    }
  });
}

export function lotteryModel(far = false): BufferGeometry {
  const { x, y, r, masts, eave, high } = LOTTERY;
  return lowPoly((b) => {
    const at = frame(x, y, 0);
    const sides = masts * 2;
    canopy(
      b,
      at,
      [0, 0],
      [
        [r + 3, eave],
        [r * 0.55, eave + 13],
        [0.1, high],
      ],
      sides,
      ["#8a56b8", CREAM],
      far ? 0 : 5
    );
    bar(b, at(0, 0, high - 1), at(0, 0, high + 13), 0.8, WOOD_DARK);
    b.tri(
      at(0, 0, high + 13),
      at(0, 0, high + 5),
      at(12, 0, high + 9),
      YELLOW,
      true
    );
    for (let k = 0; k < masts; k++) {
      const mast = lotteryMast(k);
      b.prism(
        here(mast.x, mast.y, FLOOR - 2),
        here(mast.x, mast.y, FLOOR + eave + 3),
        1.5,
        1.2,
        far ? 3 : 6,
        WOOD[k % 3]
      );
    }
    if (far) {
      return;
    }
    for (let k = 0; k < sides; k++) {
      const a = ((k + 0.5) / sides) * TAU;
      bulb(
        b,
        at(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4), eave - 5),
        1.3,
        pick(BULBS, k)
      );
    }
    // L'estrade, le chevalet de la roue, les lots empilés
    b.prism(at(0, -12, -1), at(0, -12, 3), 19, 18, 12, WOOD[1], WOOD[2]);
    for (const s of [-1, 1]) {
      bar(b, at(s * 9, -17, 3), at(0, -15, 19), 1.2, WOOD_DARK);
    }
    for (let k = 0; k < 5; k++) {
      const a = Math.PI * (1.12 + k * 0.19);
      const size = 6 + (k % 3);
      const [u, v] = [Math.cos(a) * 34, Math.sin(a) * 34];
      const box = frame(x + u, y + v, k);
      slab(
        b,
        box,
        [-size, size],
        [-size, size],
        [0, size * 1.7],
        pick(PAINTS, k + 1)
      );
      slab(
        b,
        box,
        [-size - 0.2, size + 0.2],
        [-1.4, 1.4],
        [0, size * 1.7 + 0.3],
        CREAM
      );
      slab(
        b,
        box,
        [-1.4, 1.4],
        [-size - 0.2, size + 0.2],
        [0, size * 1.7 + 0.3],
        CREAM
      );
    }
  });
}

/** La roue de la loterie, face au sud. Origine : son moyeu */
export function lotteryWheel(): BufferGeometry {
  return lowPoly((b) => {
    const sides = 12;
    const at = (k: number, r: number, y: number): Vec => {
      const a = (k / sides) * TAU;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    };
    for (let k = 0; k < sides; k++) {
      const color = pick(PAINTS, k);
      for (const y of [-1, 1]) {
        face(b, [[0, y, 0], at(k, 12, y), at(k + 1, 12, y)], [0, 0, 0], color);
      }
      face(
        b,
        [at(k, 12, -1), at(k + 1, 12, -1), at(k + 1, 12, 1), at(k, 12, 1)],
        [0, 0, 0],
        CREAM
      );
      bulb(b, at(k + 0.5, 12.8, 0), 0.9, BULBS[0]);
    }
    b.prism([0, -2, 0], [0, 2, 0], 2, 2, 8, YELLOW, YELLOW, true);
  });
}

/** La gare des montagnes russes : un quai neuf, des poutres, un panneau « bientôt » */
export function yardModel(): BufferGeometry {
  return lowPoly((b) => {
    const at = frame(YARD.x, YARD.y, 0.12);
    for (let k = 0; k < 5; k++) {
      slab(
        b,
        at,
        [-28, 28],
        [-11 + k * 4.6, -7 + k * 4.6],
        [0, 4],
        WOOD[k % 3]
      );
    }
    for (let k = 0; k < 3; k++) {
      slab(
        b,
        at,
        [-26 + k, 20 - k],
        [-8 + k * 1.6, -5 + k * 1.6],
        [4 + k * 2.6, 6.4 + k * 2.6],
        WOOD[2 - k]
      );
    }
    for (const u of [-52, 46]) {
      bar(b, at(u, 0, -2), at(u, 0, 24), 1.4, WOOD_DARK);
    }
    slab(b, at, [-54, 48], [-1.2, 1.2], [16, 25], YELLOW);
    for (let k = 0; k < 8; k++) {
      plank(
        b,
        at,
        [-51 + k * 12.6, 17],
        [-45 + k * 12.6, 24],
        1.6,
        3.4,
        RUBBER,
        0.6
      );
    }
    tyre(b, at, [40, 4, 6], 6, 5, "z", RED, 10);
  });
}

// ---- Les falaises habitées ----

function hut(b: LowPolyBuilder, one: Hut, far: boolean) {
  const { size, tint } = one;
  // (u vers la cuvette, v le long de la paroi)
  const at = frame(one.x, one.y, one.way, one.z);
  const [w, d] = [21 * size, 11 * size];
  const wall = pick(["#c98f54", "#b5763f", "#d6a869", "#a86a44"], tint);
  const roof = pick(
    ["#b0493a", "#3f7f8f", "#c9932f", "#5f8f4a", TIN[1]],
    tint * 3 + 1
  );
  slab(b, at, [-26, 22], [-w - 5, w + 5], [-3, 0], WOOD[tint % 3], WOOD[2]);
  // Les jambes de force, jusque dans la paroi
  for (const s of [-1, 1]) {
    bar(b, at(18, s * w * 0.8, -3), at(-16, s * w * 0.8, -34), 1.6, WOOD_DARK);
  }
  const tall = 23 * size;
  slab(b, at, [-26, d - 4], [-w * 0.72, w * 0.72], [0, tall], wall);
  const lip = tall + 1;
  for (const s of [-1, 1]) {
    const skin = [
      at(-28, 0, lip + 11 * size),
      at(d + 3, 0, lip + 11 * size),
      at(d + 3, s * (w * 0.72 + 6), lip - 3),
      at(-28, s * (w * 0.72 + 6), lip - 3),
    ];
    face(b, skin, at(-8, 0, 0), roof);
    if (!far) {
      face(
        b,
        skin.map(([x, y, z]): Vec => [x, y, z - 0.8]),
        at(-8, 0, 90),
        WOOD_DARK
      );
    }
  }
  const front = d - 4;
  b.tri(
    at(front, -w * 0.72, tall),
    at(front, w * 0.72, tall),
    at(front, 0, lip + 9 * size),
    wall,
    true
  );
  // (la porte, la fenêtre allumée)
  slab(b, at, [front, front + 0.8], [-9, -2], [0, 14], WOOD_DARK);
  const pane = (v0: number, v1: number, z0: number, z1: number) =>
    face(
      b,
      [
        at(front + 1, v0, z0),
        at(front + 1, v1, z0),
        at(front + 1, v1, z1),
        at(front + 1, v0, z1),
      ],
      at(0, 0, 8),
      "#ffd98a",
      true
    );
  pane(3, 11, 6, 14);
  if (far) {
    return;
  }
  // La rambarde, un pneu en balancelle, le linge, l'échelle
  for (let k = 0; k <= 5; k++) {
    const v = -w - 4 + (k * (2 * w + 8)) / 5;
    bar(b, at(20.6, v, 0), at(20.6, v, 8), 0.6, WOOD_DARK);
  }
  bar(b, at(20.6, -w - 4, 8), at(20.6, w + 4, 8), 0.7, WOOD[2]);
  if (tint % 2) {
    bar(b, at(16, w + 2, -3), at(16, w + 2, -14), 0.3, CREAM);
    tyre(b, at, [16, w + 2, -19], 5.4, 3.4, "v", pick(PAINTS, tint), 10);
  }
  if (one.linen) {
    const v0 = -w - 4;
    bar(b, at(19, v0, 14), at(19, v0 - 30, 11), 0.3, CREAM);
    bar(b, at(19, v0, 0), at(19, v0, 15), 0.7, WOOD_DARK);
    for (let k = 0; k < 4; k++) {
      const v = v0 - 4 - k * 6.4;
      const z = 13.4 - k * 0.7;
      const p = [
        at(19, v, z),
        at(19, v - 4.6, z),
        at(19.4, v - 4.4, z - 7),
        at(19.4, v - 0.2, z - 6.4),
      ];
      const color = pick([CREAM, RED, "#8fc4de", YELLOW], k + tint);
      b.tri(p[0], p[1], p[2], color, true);
      b.tri(p[0], p[2], p[3], color, true);
    }
  }
}

export function hutsModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const one of HUTS) {
      hut(b, one, far);
    }
  });
}

// ---- Les pistes et l'arène ----

/** Un pneu couché de bord de piste : dessus peint, trou noir. Peu de facettes */
function kerb(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  r: number,
  tall: number,
  paint: string,
  top: boolean
) {
  const sides = 8;
  const spot = (k: number, radius: number, up: number): Vec => {
    const a = (k / sides) * TAU;
    return [x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + up];
  };
  for (let k = 0; k < sides; k++) {
    const ring = (
      r0: number,
      z0: number,
      r1: number,
      z1: number,
      color: string
    ) =>
      quad(
        b,
        [
          spot(k, r0, z0),
          spot(k + 1, r0, z0),
          spot(k + 1, r1, z1),
          spot(k, r1, z1),
        ],
        color
      );
    ring(r, 0, r, tall * 0.76, k % 2 ? RUBBER : RUBBER_DARK);
    ring(r, tall * 0.76, r * 0.86, tall, paint);
    if (top) {
      ring(r * 0.86, tall, r * 0.52, tall, paint);
      b.tri(
        [x, y, z + tall - 1],
        spot(k, r * 0.52, tall - 1),
        spot(k + 1, r * 0.52, tall - 1),
        RUBBER_DARK
      );
    }
  }
}

export function tyresModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [track, list] of TYRES.entries()) {
      const colors = track ? ["#2f7fc2", CREAM] : [RED, CREAM, YELLOW];
      for (const { x, y, r, stack, tint } of list) {
        for (let k = 0; k < stack; k++) {
          kerb(
            b,
            here(x, y, FLOOR + k * 5),
            r,
            5,
            pick(colors, tint + k),
            k === stack - 1
          );
        }
      }
    }
  });
}

export function tracksModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    // Le grand kart de ferraille, au milieu du Manège des Drifts
    const statue = frame(STATUE.x, STATUE.y, 0);
    b.prism(
      statue(0, 0, -2),
      statue(0, 0, 12),
      STATUE.r,
      STATUE.r - 4,
      12,
      WOOD[1],
      WOOD[2]
    );
    const big: Frame = (u, v, z) => statue(u * 1.9, v * 1.9, 12 + z * 1.9);
    scrapKart(b, big, 3, RED);
    // Le portique des Voisins : en travers de la piste, qui va vers l'est
    const gantry = frame(GANTRY.x, GANTRY.y, Math.PI / 2);
    for (const s of [-1, 1]) {
      b.prism(
        gantry(s * GANTRY.half, 0, -2),
        gantry(s * GANTRY.half, 0, GANTRY.tall + 14),
        3,
        2.6,
        6,
        WOOD[0],
        WOOD_DARK
      );
    }
    const [n, wide] = [far ? 7 : 14, 2 * GANTRY.half];
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < 2; j++) {
        slab(
          b,
          gantry,
          [-GANTRY.half + (k * wide) / n, -GANTRY.half + ((k + 1) * wide) / n],
          [-1.2, 1.2],
          [GANTRY.tall + j * 6, GANTRY.tall + (j + 1) * 6],
          (k + j) % 2 ? CREAM : RUBBER
        );
      }
    }
    // Les gradins : trois marches de planches, face à la piste
    for (const [k, one] of STANDS.entries()) {
      const at = frame(one.x, one.y, one.way);
      for (let j = 0; j < 3; j++) {
        const u0 = STAND_DEEP - (j + 1) * 11.3;
        slab(
          b,
          at,
          [u0, u0 + 11.3],
          [-one.half, one.half],
          [-1, 6 + j * 6.6],
          pick(["#c94f4a", "#3f7fb0", YELLOW], j),
          pick(WOOD, j + k)
        );
      }
    }
    // Les totems de l'arène : des pneus empilés, une tête de golem dessus
    for (const [k, one] of TOTEMS.entries()) {
      const at = frame(one.x, one.y, one.way);
      pile(b, at, [0, 0, -1], 9, far ? 2 : 5, k, far ? 6 : 10, far ? 14 : 5.6);
      slab(b, at, [-7, 7], [-8, 8], [27, 42], "#c9a069", "#b58a55");
      slab(b, at, [6, 9], [-8.6, 8.6], [36, 40], "#a87d4a");
      for (const s of [-1, 1]) {
        const p = [
          at(7.4, s * 5.6, 31.5),
          at(7.4, s * 2, 31.5),
          at(7.4, s * 2, 35),
          at(7.4, s * 5.6, 35),
        ];
        face(b, p, at(0, 0, 33), "#ff9a4a", true);
      }
    }
  });
}

// ---- L'étang ----

export function pontoonModel(): BufferGeometry {
  return lowPoly((b) => {
    const at = frame(PONTOON.x, PONTOON.y, PONTOON.way);
    const n = 11;
    for (let k = 0; k < n; k++) {
      const u = (k * PONTOON.long) / n;
      slab(
        b,
        at,
        [u, u + PONTOON.long / n - 0.6],
        [-7, 7],
        [0.4, 1.8],
        WOOD[(k * 2) % 3]
      );
    }
    for (const u of [4, 24, 44]) {
      for (const s of [-1, 1]) {
        b.prism(at(u, s * 6.4, -22), at(u, s * 6.4, 6), 1.2, 1.2, 5, WOOD_DARK);
      }
    }
    bar(b, at(44, 6.4, 6), at(62, 7, 13), 0.4, WOOD[2]);
  });
}

/** Un canard de bois. Origine : la ligne d'eau, son bec vers x */
export function duckModel(): BufferGeometry {
  return lowPoly((b) => {
    b.blob([0, 0, 1.6], 5, 3, "#f4c531", 0.06);
    b.blob([3.6, 0, 6], 2.7, 2.7, "#f4c531", 0.05);
    b.prism([5.8, 0, 5.8], [8.6, 0, 5.3], 1.2, 0.5, 4, "#ef7d3c");
    b.tri([-4, -1.6, 2.6], [-4, 1.6, 2.6], [-7.4, 0, 5.4], "#dba91f", true);
  });
}

// ---- Les guirlandes ----

function strand(b: LowPolyBuilder, rope: Rope, tint: number, far = false) {
  const { a, b: end, every, size } = rope;
  const long = Math.hypot(end[0] - a[0], end[1] - a[1]);
  const n = Math.max(2, Math.round(long / every));
  const at = (k: number, down = 0): Vec => {
    const [x, y, z] = onRope(rope, k / n);
    return here(x, y, z - down);
  };
  for (let k = 0; k < n; k++) {
    const [p, q] = [at(k), at(k + 1)];
    if (!far) {
      const thin = size * 0.06;
      b.tri(p, q, [q[0], q[1], q[2] - thin], WOOD_DARK, true);
    }
    if (far && k % 2) {
      continue;
    }
    if (!far && k % 4 === 3) {
      bulb(b, at(k + 0.5, size * 0.34), size * 0.24, pick(BULBS, k + tint));
      continue;
    }
    b.tri(
      at(k + 0.16),
      at(k + 0.84),
      at(k + 0.5, size),
      pick(PAINTS, k + tint),
      true
    );
  }
}

export function ropesModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const { x, y, tall } of POLES) {
      b.prism(
        here(x, y, FLOOR - 2),
        here(x, y, FLOOR + tall + 1),
        1.1,
        0.8,
        5,
        WOOD_DARK,
        YELLOW
      );
    }
    for (const [k, rope] of ROPES.entries()) {
      strand(b, rope, k * 3);
    }
  });
}

export function greatRopesModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, rope] of GREAT_ROPES.entries()) {
      strand(b, rope, k * 2, far);
    }
  });
}

// ---- Les gens ----

export function crowdModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const { x, y, z, turn, size, look } of KERMESSE_CROWD) {
      const from = b.vertexCount;
      villagerModel(b, look);
      b.resize(from, size);
      b.turn(from, [0, 0, 0], turn);
      const [u, v, w] = here(x, y, z);
      b.shift(from, u, v);
      b.lift(from, w);
    }
  });
}
