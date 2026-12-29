import type { IslandSurface } from "../hub-platforms";
import type { Crag } from "../progression/climber";
import { GROUND } from "./meteorite-ground.data";

/**
 * LE CRATÈRE DE LA MÉTÉORITE, sur la plaine au pied du volcan : un pays de cristaux violets,
 * un hameau dans des géodes, et la météorite. Autour d'elle, tout pèse moins lourd : le kart
 * saute haut, retombe doucement, et des rochers flottent en spirale jusqu'au-dessus d'elle.
 * Le sol vient de tools/hub/meteorite.py (les mêmes nombres). Pur : px de la carte, hauteurs
 * en px au-dessus de la mer.
 */

export const MID = { x: 23_630, y: 2835 } as const;
export const LEVEL = 34;
export const FLAT = 292;
const TAU = Math.PI * 2;
/** Un point à `r` px de la météorite, à l'angle `a` (rad, carte : 0 à l'est, + vers le sud) */
export const around = (r: number, a: number): [number, number] => [
  MID.x + r * Math.cos(a),
  MID.y + r * Math.sin(a),
];

/** Le sol là (px) */
export function groundAt(x: number, y: number): number {
  const rows: readonly (readonly number[])[] = GROUND.rows;
  const u = Math.max(0, (x - GROUND.x) / GROUND.step);
  const v = Math.max(0, (y - GROUND.y) / GROUND.step);
  const i = Math.min(rows[0].length - 2, Math.floor(u));
  const j = Math.min(rows.length - 2, Math.floor(v));
  const [s, t] = [u - i, v - j];
  return (
    (rows[j][i] * (1 - s) + rows[j][i + 1] * s) * (1 - t) +
    (rows[j + 1][i] * (1 - s) + rows[j + 1][i + 1] * s) * t
  );
}

/** La météorite, à moitié enterrée */
export const METEOR = { r: 44, high: 52 } as const;

// ---- Là où tout est léger ----

export const LIGHT = { r: 330, high: 420 } as const;
export const inLight = (x: number, y: number, h: number) =>
  h < LEVEL + LIGHT.high && Math.hypot(x - MID.x, y - MID.y) < LIGHT.r;

// ---- Les rochers qui flottent ----

export interface FloatingRock {
  x: number;
  y: number;
  /** Où l'on roule : son dessus à plat, son rayon ; son épaisseur dessous */
  top: number;
  r: number;
  deep: number;
  tint: number;
}
/** D'un rocher au suivant : ce qu'on monte (px) */
const RISE = 24;
const TURN = 0.72;
/** Le premier, posé au sol près de la piste ; puis la spirale, puis le cœur, tout en haut */
export const ROCKS: readonly FloatingRock[] = [
  ...Array.from({ length: 9 }, (_, k): FloatingRock => {
    const [x, y] = around(k % 2 || k === 8 ? 158 : 188, 4.15 + k * TURN);
    return {
      x,
      y,
      top: LEVEL + 13 + k * RISE,
      r: 40 - (k % 3) * 2,
      deep: k === 0 ? 18 : k === 1 ? 15 : 26 + (k % 3) * 5,
      tint: k % 3,
    };
  }),
  {
    ...MID,
    top: LEVEL + 13 + 9 * RISE,
    r: 56,
    deep: 46,
    tint: 0,
  },
];

const CELL = 3;
/** Pour les roues (hub-tunnels.ts) ; meteorite-models.ts les dessine */
export const meteoriteRocks = (): IslandSurface[] =>
  ROCKS.map(({ x, y, r, top }) => {
    const n = Math.ceil(r / CELL);
    const cols = 2 * n + 1;
    return {
      x: x - n * CELL,
      y: y - n * CELL,
      cell: CELL,
      cols,
      heights: Array.from({ length: cols * cols }, (_, k) =>
        Math.hypot((k % cols) - n, Math.floor(k / cols) - n) * CELL <= r
          ? top
          : null
      ),
    };
  });

// ---- Le hameau des géodes, la crête, les cristaux du bord ----

export interface Geode {
  x: number;
  y: number;
  r: number;
  /** Où s'ouvre sa porte (rad, carte) */
  way: number;
  tint: number;
}
export const GEODES: readonly Geode[] = [
  { x: 23_270, y: 2560, r: 18, way: 0.5, tint: 0 },
  { x: 23_332, y: 2528, r: 15, way: 1.6, tint: 1 },
  { x: 23_356, y: 2598, r: 16, way: 3.2, tint: 2 },
  { x: 23_296, y: 2634, r: 17, way: -1.3, tint: 0 },
  { x: 23_214, y: 2610, r: 14, way: -0.1, tint: 1 },
];

export interface Cluster {
  x: number;
  y: number;
  tall: number;
  tint: number;
}
const wave = (k: number, by: number) => (((k * by) % 1) + 1) % 1;
/** La crête : de grands cristaux en ligne au pied du volcan */
export const RIDGE: readonly Cluster[] = Array.from({ length: 19 }, (_, k) => ({
  x: 23_190 + k * 46 + (wave(k, 0.618) - 0.5) * 22,
  y: 3196 + (wave(k, 0.381) - 0.5) * 30,
  tall: 42 + wave(k, 0.7236) ** 2 * 62,
  tint: (k * 2 + (k >> 2)) % 3,
}));
/** L'atterrissage du dernier tremplin du défi des anneaux (meteorite.py LANDING) */
export const onLanding = (x: number, y: number) =>
  x > 23_800 && Math.abs((x - 24_139) * -0.643 - (y - 2896) * -0.766) < 40 + 22;
/** Le bord de la terrasse, sauf devant la piste */
export const EDGE: readonly Cluster[] = Array.from({ length: 38 }, (_, k) => {
  const [x, y] = around(FLAT + 10 + wave(k, 0.618) * 16, (k / 38) * TAU);
  return { x, y, tall: 11 + wave(k, 0.7236) * 19, tint: k % 3 };
}).filter(
  ({ x, y }) =>
    !(x < 23_480 && y < 2720) &&
    // (l'atterrissage du dernier tremplin du défi des anneaux)
    !onLanding(x, y) &&
    // (la cible du défi du saut)
    Math.hypot(x - 23_336, y - 3048) > 60
);

// ---- Ce qui arrête le kart ----

export function meteoriteCrags(): Crag[] {
  const round = (x: number, y: number, r: number, top: number): Crag => ({
    kind: "round",
    x,
    y,
    r,
    top,
  });
  return [
    round(MID.x, MID.y, METEOR.r, LEVEL + METEOR.high),
    ...GEODES.map(({ x, y, r }) =>
      round(x, y, r * 0.95, groundAt(x, y) + r + 8)
    ),
    ...RIDGE.map(({ x, y, tall }) =>
      round(x, y, tall * 0.13, groundAt(x, y) + tall)
    ),
    ...EDGE.map(({ x, y, tall }) =>
      round(x, y, tall * 0.2, groundAt(x, y) + tall)
    ),
  ];
}

export const METEORITE_GRASSLESS: readonly [number, number, number, number][] =
  [
    ...Array.from({ length: 19 }, (_, k): [number, number, number, number] => {
      const off = (k - 9) * 32;
      const half = Math.sqrt(Math.max(0, 300 ** 2 - off * off));
      return [MID.x - half, MID.y + off - 17, MID.x + half, MID.y + off + 17];
    }),
    ...GEODES.map(({ x, y, r }): [number, number, number, number] => [
      x - r,
      y - r,
      x + r,
      y + r,
    ]),
  ];

/** Au cratère : son nom à l'écran */
export const inMeteorite = (x: number, y: number, h: number) =>
  h < LEVEL + LIGHT.high && Math.hypot(x - MID.x, (y - MID.y) * 1.05) < 470;
