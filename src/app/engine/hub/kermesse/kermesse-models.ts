import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { lowPoly, pick, quad } from "../progression/climb-models";
import { COLISEUM_CROWD, KERMESSE_CROWD } from "./kermesse-folk";
import {
  BAYS,
  COLISEUM,
  FLOOR,
  GANTRY,
  GARAGE,
  GATE,
  GREAT_ROPES,
  LIGHTS,
  HUTS,
  HUT_SCALE,
  type Hut,
  KERMESSE,
  LOTTERY,
  POLES,
  RED_CROSSES,
  RING_POLES,
  SIGNS,
  PONTOON,
  ROPES,
  type Rope,
  STALLS,
  STALL_SCALE,
  STANDS,
  STAND_DEEP,
  STATUE,
  STEP,
  type Stall,
  TOTEMS,
  TYRE,
  TYRES,
  WHEEL,
  YARD,
  lotteryMast,
  onRope,
  isDoor,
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

/** Ce qui est dessiné depuis `from` réduit autour de ce point, posé au sol */
const shrink = (b: LowPolyBuilder, from: number, foot: Vec, k: number) =>
  b.turn(from, foot, 0, k);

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
  const { x, y, scale } = GARAGE;
  // (ses cotes de dessin, avant GARAGE.scale : kermesse-layout.ts a les vraies)
  const [half, deep, eave, ridge] = [104, 58, 42, 64];
  const small = (b: LowPolyBuilder) => shrink(b, 0, here(x, y, FLOOR), scale);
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
      small(b);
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
    slab(b, at, [-92, -24], [-53, -38], [5, 7.4], WOOD[2]);
    for (const u of [-90, -58, -27]) {
      slab(b, at, [u - 1.5, u + 1.5], [-51, -40], [0, 5], WOOD_DARK);
    }
    drum(b, at, [-84, -45, 7.4], 2.4, 5, "#3f9a5b");
    drum(b, at, [-76, -47, 7.4], 2, 4, YELLOW);
    slab(b, at, [-62, -50], [-48, -42], [7.4, 11], RED, "#b3352c");
    bar(b, at(-44, -42, 8), at(-34, -46, 8), 0.8, TIN[0]);
    // (les outils pendus au mur du fond)
    for (let k = 0; k < 6; k++) {
      const u = -88 + k * 11;
      const long = 5 + ((k * 3) % 4);
      bar(b, at(u, -55, 21), at(u + 1, -55, 21 - long), 0.7, TIN[k % 3]);
      slab(b, at, [u - 1.8, u + 1.8], [-56, -54.4], [20.4, 22], pick(RUST, k));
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
    small(b);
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
        for (const d of [-0.7, 0.7]) {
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
      [Math.cos(a) * away, Math.sin(a) * away, 8],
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
      const { x, y, tint } = one;
      const from = b.vertexCount;
      const small = () => shrink(b, from, here(x, y, FLOOR), STALL_SCALE);
      const r = one.r / STALL_SCALE;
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
        at(0, 0, 7),
        inner,
        inner,
        sides,
        WOOD[tint % 3],
        WOOD[2]
      );
      if (far) {
        small();
        continue;
      }
      b.prism(
        at(0, 0, 7),
        at(0, 0, 8),
        inner + 1.4,
        inner + 1.4,
        sides,
        WOOD_DARK,
        WOOD[2],
        true
      );
      b.prism(at(0, 0, 7), at(0, 0, 41), 1.1, 1.1, 6, WOOD_DARK);
      for (let k = 0; k < 6; k++) {
        const a = ((k + 0.5) / 6) * TAU;
        const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
        bar(b, at(u * 0.9, v * 0.9, 8), at(u, v, 25), 0.7, CREAM);
        bulb(b, at(u * 1.2, v * 1.2, 21), 1.2, pick(BULBS, k + tint));
      }
      goods(b, at, { ...one, r });
      small();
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
        [r * 0.55, eave + 10],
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
        at(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4), eave - 4),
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
      const size = 3 + (k % 3) * 0.6;
      const [u, v] = [Math.cos(a) * 29, Math.sin(a) * 29];
      const box = frame(x + u, y + v, k);
      slab(
        b,
        box,
        [-size, size],
        [-size, size],
        [0, size * 1.5],
        pick(PAINTS, k + 1)
      );
      slab(
        b,
        box,
        [-size - 0.2, size + 0.2],
        [-0.7, 0.7],
        [0, size * 1.5 + 0.3],
        CREAM
      );
      slab(
        b,
        box,
        [-0.7, 0.7],
        [-size - 0.2, size + 0.2],
        [0, size * 1.5 + 0.3],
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
    shrink(b, 0, here(YARD.x, YARD.y, FLOOR), 0.55);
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
      const from = b.vertexCount;
      hut(b, one, far);
      shrink(b, from, here(one.x, one.y, one.z), HUT_SCALE);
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
            here(x, y, FLOOR + k * TYRE.tall),
            r,
            TYRE.tall,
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
      statue(0, 0, 8),
      STATUE.r,
      STATUE.r - 4,
      12,
      WOOD[1],
      WOOD[2]
    );
    const big: Frame = (u, v, z) => statue(u * 1.6, v * 1.6, 8 + z * 1.6);
    scrapKart(b, big, 3, RED);
    // Le portique des Voisins : en travers de la piste, qui va vers l'est
    const gantry = frame(GANTRY.x, GANTRY.y, Math.PI / 2);
    for (const s of [-1, 1]) {
      b.prism(
        gantry(s * GANTRY.half, 0, -2),
        gantry(s * GANTRY.half, 0, GANTRY.tall + 11),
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
          [GANTRY.tall + j * 5, GANTRY.tall + (j + 1) * 5],
          (k + j) % 2 ? CREAM : RUBBER
        );
      }
    }
    // Les gradins : des marches de planches, face à la piste
    for (const [k, one] of STANDS.entries()) {
      const at = frame(one.x, one.y, one.way);
      for (let j = 0; j < STEP.count; j++) {
        const u0 = STAND_DEEP - (j + 1) * STEP.deep;
        slab(
          b,
          at,
          [u0, u0 + STEP.deep],
          [-one.half, one.half],
          [-1, (j + 1) * STEP.tall],
          pick(["#c94f4a", "#3f7fb0", YELLOW], j),
          pick(WOOD, j + k)
        );
      }
    }
    // Les totems des entrées du colisée : des pneus empilés, une tête de golem dessus
    for (const [k, one] of TOTEMS.entries()) {
      const from = b.vertexCount;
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
      shrink(b, from, here(one.x, one.y, FLOOR), 0.66);
    }
  });
}

// ---- Les dix attractions ----

/** Les pancartes, le portique des feux, les croix rouges */
export function signsModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, one] of SIGNS.entries()) {
      // (u le long de la pancarte ; elle regarde vers le départ)
      const at = frame(one.x, one.y, one.way + Math.PI / 2);
      const color = pick(PAINTS, k);
      const half = one.text.length * 1.35 + 2.4;
      bar(b, at(0, 0, -2), at(0, 0, 13), 0.7, WOOD_DARK);
      slab(b, at, [-half, half], [-0.8, 0.8], [7.4, 14], color, WOOD_DARK);
      for (const side of [1, -1] as const) {
        write(b, at, one.text, [0, side * 1.1, 8.9], 3.6, side, CREAM);
      }
      for (const s of [-1, 1]) {
        bulb(b, at(s * half, 0, 14.2), 0.8, pick(BULBS, k + s + 1));
      }
      tyre(b, at, [0, 0, 0], 3, 2.6, "z", color, 8, true);
    }
    // Les Feux : trois lampes au-dessus de la ligne, un damier au sol
    const at = frame(LIGHTS.x, LIGHTS.y, Math.PI / 2);
    for (const s of [-1, 1]) {
      const u = s * LIGHTS.half;
      bar(b, at(u, 0, -2), at(u, 0, LIGHTS.tall + 5), 1.4, WOOD[0], 6);
      tyre(b, at, [u, 0, 0], 4, 3.4, "z", RED, 10);
    }
    const { half, tall } = LIGHTS;
    slab(b, at, [-half, half], [-1, 1], [tall, tall + 2], WOOD_DARK);
    slab(b, at, [-11, 11], [-1.6, 1.6], [tall - 1, tall + 7], RUBBER);
    for (const [k, color] of ["#ff5a4a", "#ffc23a", "#5fe07a"].entries()) {
      const u = (k - 1) * 6.6;
      for (const side of [1, -1]) {
        const disc = Array.from({ length: 8 }, (_, n) => {
          const a = (n / 8) * TAU;
          return at(
            u + Math.cos(a) * 2.4,
            side * 1.9,
            tall + 3 + Math.sin(a) * 2.4
          );
        });
        face(b, disc, at(u, 0, tall + 3), color, true);
      }
    }
    for (let k = 0; k < 12; k++) {
      for (let j = 0; j < 2; j++) {
        slab(
          b,
          at,
          [-half + 3 + k * 3.5, -half + 6.5 + k * 3.5],
          [56 + j * 3.5, 59.5 + j * 3.5],
          [-0.6, 0.35],
          (k + j) % 2 ? CREAM : RUBBER
        );
      }
    }
    // Les croix : deux traits de peinture
    for (const { x, y, r } of RED_CROSSES) {
      for (const turn of [0.785, 2.356]) {
        const cross = frame(x, y, turn);
        slab(b, cross, [-r, r], [-2.2, 2.2], [-0.6, 0.3 + turn * 0.05], RED);
      }
    }
    for (const { x, y } of RING_POLES.flat()) {
      bar(b, here(x, y, FLOOR - 2), here(x, y, FLOOR + 13.5), 0.7, WOOD[1]);
    }
  });
}

// ---- Le colisée du Gardien ----

const STONE = ["#d2a86c", "#c79c60", "#dab37a", "#bd9156"];
const STONE_DARK = "#a47a48";
const SHADE = "#4b3322";

/** Un point du colisée : l'angle (carte), le rayon, au-dessus du fond */
const round = (a: number, r: number, z: number): Vec =>
  here(COLISEUM.x + Math.cos(a) * r, COLISEUM.y + Math.sin(a) * r, FLOOR + z);

/** Une arcade sombre dans son cadre clair, sur la face d'une travée (`out` : dehors) */
function arch(
  b: LowPolyBuilder,
  [from, to]: readonly [number, number],
  r: number,
  z: number,
  tall: number,
  out: 1 | -1,
  far = false
) {
  const mid = (from + to) / 2;
  const core = round(mid, r - out * 30, z);
  const frames = [
    [1.24, "#e6c48e", 0.35],
    [1, SHADE, 0.7],
  ] as const;
  const turns = far ? 2 : 4;
  for (const [grow, color, off] of far ? frames.slice(1) : frames) {
    const w = ((to - from) / 2) * grow;
    const rise = tall * 0.38 * grow;
    const foot = tall * 0.62;
    const points = [round(mid - w, r + out * off, z)];
    for (let k = 0; k <= turns; k++) {
      const t = Math.PI * (1 - k / turns);
      points.push(
        round(
          mid + Math.cos(t) * w,
          r + out * off,
          z + foot + Math.sin(t) * rise
        )
      );
    }
    points.push(round(mid + w, r + out * off, z));
    face(b, points, core, color);
  }
}

export function coliseumModel(far = false): BufferGeometry {
  const { inner, outer, podium, steps, step, storey, bays } = COLISEUM;
  const wall = inner + 4 + steps * step.deep;
  const seats = podium + steps * step.tall;
  return lowPoly((b) => {
    /** Une bande de la travée : de (r0, z0) à (r1, z1), vue de `see` */
    const strip = (
      [from, to]: readonly [number, number],
      [r0, z0]: readonly [number, number],
      [r1, z1]: readonly [number, number],
      see: readonly [number, number],
      color: string
    ) => {
      const mid = (from + to) / 2;
      const [cr, cz] = [r0 + r1 - see[0], z0 + z1 - see[1]];
      face(
        b,
        [
          round(from, r0, z0),
          round(to, r0, z0),
          round(to, r1, z1),
          round(from, r1, z1),
        ],
        round(mid, cr, cz),
        color
      );
    };
    for (const { k, from, to, tall } of BAYS) {
      const span = [from, to] as const;
      const stone = pick(STONE, k * 3);
      // Le mur bas, peint d'une bande, puis les gradins
      strip(span, [inner, -2], [inner, podium - (far ? 0 : 2)], [0, 3], stone);
      if (!far) {
        strip(
          span,
          [inner, podium - 2],
          [inner, podium],
          [0, podium],
          k % 2 ? RED : CREAM
        );
      }
      strip(span, [inner, podium], [inner + 4, podium], [inner, 99], STONE[2]);
      if (far) {
        strip(span, [inner + 4, podium], [wall, seats], [inner, 99], STONE[1]);
      } else {
        for (let j = 0; j < steps; j++) {
          const r = inner + 4 + j * step.deep;
          const z = podium + j * step.tall;
          strip(span, [r, z], [r, z + step.tall], [0, z], STONE_DARK);
          strip(
            span,
            [r, z + step.tall],
            [r + step.deep, z + step.tall],
            [r, 99],
            pick(STONE, k + j)
          );
        }
      }
      // La façade : dedans, dessus, dehors
      const top = Math.max(tall, seats + 1);
      strip(span, [wall, seats], [wall, top], [0, seats], stone);
      strip(span, [wall, top], [outer, top], [wall, 999], STONE[2]);
      strip(span, [outer, -2], [outer, top], [999, top / 2], stone);
      // (les bouts, là où la travée d'à côté manque ou est plus basse)
      const core = (from + to) / 2;
      for (const a of [from, to].filter(
        (_, n) => !far || isDoor(k + (n ? 1 : -1))
      )) {
        face(
          b,
          [
            round(a, inner, -2),
            round(a, inner, podium),
            round(a, wall, seats),
            round(a, wall, top),
            round(a, outer, top),
            round(a, outer, -2),
          ],
          round(core, wall, top / 2),
          STONE_DARK
        );
      }
      const storeys = Math.floor(top / storey);
      const step2 = (to - from) / 2;
      for (let j = 0; j < storeys; j++) {
        for (const n of far ? [0.5] : [0, 1]) {
          const a = from + n * step2;
          arch(
            b,
            [a + step2 * 0.2, a + step2 * 0.8],
            outer,
            j * storey + 1,
            storey * 0.76,
            1,
            far
          );
          if (j && !far) {
            arch(
              b,
              [a + step2 * 0.26, a + step2 * 0.74],
              wall,
              seats + 1.5,
              storey * 0.62,
              -1
            );
          }
        }
        if (far) {
          continue;
        }
        // (la corniche de l'étage)
        const z = (j + 1) * storey;
        strip(
          span,
          [outer + 1.6, z - 2],
          [outer + 1.6, z],
          [999, z],
          "#e6c48e"
        );
        strip(span, [outer, z], [outer + 1.6, z], [outer, 999], "#e6c48e");
      }
      if (far) {
        continue;
      }
      // (un pilier au bord de chaque travée ; des pierres tombées devant les ruines)
      const pillar = frame(
        COLISEUM.x + Math.cos(from) * outer,
        COLISEUM.y + Math.sin(from) * outer,
        from
      );
      slab(b, pillar, [-1, 2], [-2.4, 2.4], [-2, top], STONE[2], "#e6c48e");
      if (top < storey * 1.9) {
        for (let n = 0; n < 2; n++) {
          const a = from + (n + 0.4) * step2;
          const block = frame(
            COLISEUM.x + Math.cos(a) * (wall + 3),
            COLISEUM.y + Math.sin(a) * (wall + 3),
            a + n
          );
          slab(
            b,
            block,
            [-3, 3],
            [-5, 5],
            [top - 1, top + 3 + ((k * 5 + n * 3) % 5)],
            pick(STONE, k + n)
          );
        }
      } else {
        // Un fanion, et une bannière de la kermesse toutes les trois travées
        const mast = round(from, wall + 3, top);
        bar(b, mast, round(from, wall + 3, top + 13), 0.5, WOOD_DARK);
        b.tri(
          round(from, wall + 3, top + 13),
          round(from, wall + 3, top + 8),
          round(from + 0.03, wall + 3, top + 10.5),
          pick(PAINTS, k),
          true
        );
        if (k % 3 === 0) {
          const cloth = pick(PAINTS, k / 3);
          const [a, c] = [from + step2 * 0.7, from + step2 * 1.3];
          const see = round(core, wall + 20, top);
          face(
            b,
            [
              round(a, wall - 1.4, top - 1),
              round(c, wall - 1.4, top - 1),
              round(c, wall - 1.4, seats + 5),
              round((a + c) / 2, wall - 1.4, seats + 1),
              round(a, wall - 1.4, seats + 5),
            ],
            see,
            cloth
          );
        }
      }
      for (let n = 0; n < 3; n++) {
        const [u, v, z] = round(
          from + ((n + 0.5) / 3) * (to - from),
          inner - 0.6,
          podium + 0.4
        );
        bulb(b, [u, v, z], 0.8, pick(BULBS, k + n));
      }
    }
    // Les entrées : une enseigne de bois d'un bord à l'autre
    for (const k of [10, 20]) {
      const a = (k / bays) * TAU;
      const mid = (wall + outer) / 2;
      const sign = frame(
        COLISEUM.x + Math.cos(a) * mid,
        COLISEUM.y + Math.sin(a) * mid,
        a - Math.PI / 2
      );
      slab(b, sign, [-48, 48], [-1.5, 1.5], [27, 41], "#8d5c33", WOOD_DARK);
      if (!far) {
        for (const side of [1, -1] as const) {
          write(b, sign, "GARDIEN", [0, side * 2, 30], 8, side, CREAM);
          for (let n = 0; n <= 12; n++) {
            bulb(b, sign(-46 + n * 7.6, side * 2.4, 41.4), 0.9, pick(BULBS, n));
          }
        }
      }
    }
  });
}

/** Ses spectateurs, tout petits : un corps, une tête, un chapeau */
export function coliseumCrowdModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const { a, r, z, size, look } of COLISEUM_CROWD) {
      const p = (up: number) => round(a, r, z + up * size);
      b.prism(p(0), p(4.6), 1.7 * size, 1.1 * size, 5, look.tunic);
      b.prism(p(4.6), p(6.6), 1.1 * size, 1 * size, 5, "#e8b98c");
      b.prism(p(6.2), p(7.8), 2 * size, 0.2 * size, 5, look.hat);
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
        [-5, 5],
        [0.4, 1.4],
        WOOD[(k * 2) % 3]
      );
    }
    for (const u of [4, 21, 38]) {
      for (const s of [-1, 1]) {
        b.prism(at(u, s * 4.6, -22), at(u, s * 4.6, 4), 0.8, 0.8, 5, WOOD_DARK);
      }
    }
    bar(b, at(38, 4.6, 4), at(50, 5, 9), 0.25, WOOD[2]);
  });
}

/** Un canard de bois. Origine : la ligne d'eau, son bec vers x */
export function duckModel(): BufferGeometry {
  return lowPoly((b) => {
    b.blob([0, 0, 1.6], 5, 3, "#f4c531", 0.06);
    b.blob([3.6, 0, 6], 2.7, 2.7, "#f4c531", 0.05);
    b.prism([5.8, 0, 5.8], [8.6, 0, 5.3], 1.2, 0.5, 4, "#ef7d3c");
    b.tri([-4, -1.6, 2.6], [-4, 1.6, 2.6], [-7.4, 0, 5.4], "#dba91f", true);
    shrink(b, 0, [0, 0, 0], 0.62);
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
