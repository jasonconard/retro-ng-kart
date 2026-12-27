import { type Bar, type Post, Solids } from "../eastcoast/solids";
import type { Racer } from "../../models/racer";
import type { IslandStrip } from "../hub-platforms";
import { BRIDGE2 } from "./city.data";

/**
 * La grande fonderie de la Vallée des forges : ses mesures, ce qui arrête le kart, ses
 * passerelles. Son repère : u de la façade vers le fond (dans l'axe de la route), v vers la
 * droite en entrant, z au-dessus du sol. tools/hub/forge_city.py aplanit le terrain dessous.
 * Pur.
 */

export type Spot = readonly [number, number];

/** Le milieu du seuil de la façade (carte), son sol, le sens de l'entrée (rad) */
export const SITE = {
  x: 25_648,
  y: 6970,
  floor: 47,
  way: (-37 * Math.PI) / 180,
} as const;
const [COS, SIN] = [Math.cos(SITE.way), Math.sin(SITE.way)];
export const toMap = (u: number, v: number): Spot => [
  SITE.x + u * COS - v * SIN,
  SITE.y + u * SIN + v * COS,
];
export const toHall = (x: number, y: number): Spot => {
  const [dx, dy] = [x - SITE.x, y - SITE.y];
  return [dx * COS + dy * SIN, dy * COS - dx * SIN];
};

/** Sa longueur, la moitié de sa largeur, celle de sa nef, la moitié d'un mur */
export const HALL = { long: 280, half: 100, nave: 56, wall: 3 } as const;
/** Les hauteurs : l'égout des bas-côtés, leur haut, celui de la nef, le faîte */
export const TALL = { eave: 44, lean: 62, clere: 82, ridge: 114 } as const;
/** Une porte voûtée : son milieu (v), la moitié de son passage, sa naissance, son sommet */
export const FRONT = { v: 0, half: 28, spring: 24, top: 50 } as const;
export const BACK = { v: 60, half: 21, spring: 20, top: 39 } as const;

/** Les colonnes de fonte de la nef, à gauche et à droite (u) */
export const COLUMNS: readonly Spot[] = [
  ...[26, 60, 108, 192, 218].map((u): Spot => [u, -HALL.nave]),
  ...[26, 60, 108].map((u): Spot => [u, HALL.nave]),
];

/** Le haut-fourneau, au bout de la nef : sa bouche regarde la porte */
export const FURNACE = { u: 246, v: 0, r: 28 } as const;
/** La coulée : en travers de la nef (u), la moitié de sa largeur, jusqu'où elle va (v) */
export const RUN = { u: 168, half: 7, to: 72 } as const;
/** Les deux ponts sur la coulée : leur milieu (v), leur dos */
export const HUMP = { v: 32, half: 15, from: 142, to: 194, rise: 6 } as const;
/** La passerelle : une rampe à gauche, la traversée de la nef, une rampe à droite */
export const WALK = {
  high: 30,
  half: 11,
  /** L'axe des rampes (|v|), celui de la traversée (u), la moitié de sa largeur */
  side: 86,
  u: 133,
  wide: 12,
  foot: 24,
  end: 246,
} as const;

/** Les marteaux-pilons : leur milieu, leur demi-socle */
export const HAMMERS: readonly Spot[] = [
  [84, -46],
  [84, 46],
];
export const HAMMER = { u: 12, v: 9 } as const;
/** Le pont roulant : la hauteur de ses rails, d'où à où il va (u) */
export const CRANE = { z: 64, from: 57, to: 97 } as const;
/** La table des moules, à gauche de la coulée */
export const MOULDS = { u0: 156, u1: 180, v0: -97, v1: -73 } as const;
/** Le tas de charbon, les soufflets, l'enclume, les lingots */
export const COAL = { u: 240, v: -82, r: 13 } as const;
export const BELLOWS = { u: 246, v: -44, long: 10, half: 7 } as const;
export const ANVIL = { u: 74, v: 82 } as const;
export const INGOTS: readonly Spot[] = [
  [30, 88],
  [104, 90],
];

/** Dehors : les pattes de la taupe, les cheminées, les cuves, les lanternes */
export const PAWS = { u: -15, v: 47, r: 12 } as const;
export const CHIMNEYS: readonly (readonly [
  u: number,
  v: number,
  r: number,
  top: number,
])[] = [
  [215, -115, 11, 148],
  [200, 115, 10, 132],
];
export const VATS: readonly Spot[] = [
  [299, -72],
  [299, -36],
];
export const VAT = { r: 14, high: 38 } as const;
/** Des arcs-boutants le long des côtés (u) */
export const BUTTRESSES = [4, 39, 74, 109, 144, 179, 239, 276] as const;
export const LANTERNS: readonly Spot[] = [
  [-52, -44],
  [-52, 44],
  [-100, -44],
  [-100, 44],
  [304, 32],
  [290, 94],
];
/** Le parvis (u, v) */
export const YARD = { from: -112, half: 64 } as const;

export type Job =
  "lever" | "bellows" | "shovel" | "anvil" | "wave" | "pour" | "carry";
export interface Worker {
  u: number;
  v: number;
  /** Vers où regarde son museau (rad, 0 : +u, un quart de tour : +v) */
  way: number;
  job: Job;
  /** Son sol au-dessus de l'origine */
  z?: number;
}
const TURN = Math.PI / 2;
export const WORKERS: readonly Worker[] = [
  { u: 84, v: -63, way: TURN, job: "lever" },
  { u: 84, v: 63, way: -TURN, job: "lever" },
  { u: 230, v: -50, way: 0.4, job: "bellows" },
  { u: 221, v: -72, way: 0, job: "shovel" },
  { u: 64, v: 82, way: 0, job: "anvil" },
  { u: 188, v: -84, way: Math.PI, job: "pour" },
  { u: 16, v: 44, way: Math.PI, job: "wave" },
  { u: -46, v: -58, way: 1.2, job: "carry" },
  { u: -70, v: 58, way: -1.9, job: "wave" },
];

/** Un pont de pierre sur la lave : ses deux bouts (carte), leur hauteur, sa bosse */
export interface Span {
  a: Spot;
  b: Spot;
  za: number;
  zb: number;
  half: number;
  arch: number;
}
export const BRIDGE: Span = {
  a: [25_474, 7322],
  b: [25_533, 7172],
  za: 71,
  zb: 59.4,
  half: 21,
  arch: 9,
};
/** Le second, du plateau au quai du nord : la Coulée passe dessous */
export const NORTH_BRIDGE: Span = { ...BRIDGE2, arch: 13 };
export const BRIDGE_PARTS = 10;
/** Le tablier à la part `t` (0 : la rive de la route) */
export const bridgeAt = (
  t: number,
  { a, b, za, zb, arch }: Span = BRIDGE
): readonly [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  za + (zb - za) * t + arch * Math.sin(Math.PI * t),
];

// ---- Ce qui se roule au-dessus du sol ----

type High = readonly [u: number, v: number, z: number];
const strip = (a: High, b: High, half: number): IslandStrip => ({
  a: [...toMap(a[0], a[1]), SITE.floor + a[2]],
  b: [...toMap(b[0], b[1]), SITE.floor + b[2]],
  half,
});
const PAD: Spot = [WALK.u - 13, WALK.u + 13];
export function forgeStrips(): IslandStrip[] {
  const { high, half, side, u, wide, foot, end } = WALK;
  const { v, from, to, rise, half: hump } = HUMP;
  const flat: Spot = [RUN.u - 8, RUN.u + 8];
  return [
    // (la passerelle : monter, traverser, redescendre)
    strip([foot, -side, 0], [PAD[0], -side, high], half),
    strip([PAD[0] - 0.5, -side, high], [PAD[1], -side, high], half),
    strip([u, -side + half - 1, high], [u, side - half + 1, high], wide),
    strip([PAD[0], side, high], [PAD[1] + 0.5, side, high], half),
    strip([PAD[1], side, high], [end, side, 0], half),
    // (les deux ponts en dos d'âne)
    ...[-v, v].flatMap((at) => [
      strip([from, at, 0], [flat[0], at, rise], hump),
      strip([flat[0] - 0.5, at, rise], [flat[1] + 0.5, at, rise], hump),
      strip([flat[1], at, rise], [to, at, 0], hump),
    ]),
    // (les ponts de pierre, dehors)
    ...[BRIDGE, NORTH_BRIDGE].flatMap((span) =>
      Array.from({ length: BRIDGE_PARTS }, (_, k): IslandStrip => ({
        a: [...bridgeAt(k / BRIDGE_PARTS, span)],
        b: [...bridgeAt((k + 1) / BRIDGE_PARTS, span)],
        half: span.half,
        rims: [4, 4],
      }))
    ),
  ];
}

// ---- Ce qui arrête le kart ----

/** Au-dessus de ça, on est sur la passerelle */
const UPSTAIRS = 20;
const ROOF = SITE.floor + 96;
const bar = (a: Spot, b: Spot, half = 1, over = ROOF): Bar => ({
  a,
  b,
  half,
  over,
});
const post = ([x, y]: Spot, r: number, high = 96): Post => ({
  x,
  y,
  r,
  over: SITE.floor + high,
});
const { long, half: W, wall } = HALL;
const lane: Spot = [HUMP.v - HUMP.half - 1, HUMP.v + HUMP.half + 1];

/** Partout : les murs, les machines, les flancs des rampes */
export const BARS: readonly Bar[] = [
  // (les murs, leurs deux portes)
  bar([0, -W], [0, -FRONT.half - wall], wall),
  bar([0, FRONT.half + wall], [0, W], wall),
  bar([long, -W], [long, BACK.v - BACK.half - wall], wall),
  bar([long, BACK.v + BACK.half + wall], [long, W], wall),
  bar([0, -W], [long, -W], wall),
  bar([0, W], [long, W], wall),
  // (la coulée : ses deux margelles, entre les ponts)
  ...[RUN.u - 8, RUN.u + 8].flatMap((u) => [
    bar([u, MOULDS.v1], [u, -lane[1]]),
    bar([u, -lane[0]], [u, lane[0]]),
    bar([u, lane[1]], [u, WALK.side - WALK.half]),
  ]),
  ...[-8, 8].map((v) => bar([RUN.u + 8, v], [FURNACE.u - FURNACE.r, v])),
  // (les garde-corps des ponts)
  ...[-lane[1], -lane[0], lane[0], lane[1]].map((v) =>
    bar([HUMP.from + 6, v], [HUMP.to - 6, v])
  ),
  // (les flancs des rampes et le bout de leurs paliers)
  bar([WALK.foot + 6, -74], [PAD[0], -74]),
  bar([PAD[1], 74], [WALK.end - 6, 74]),
  bar([PAD[1], -74], [PAD[1], -97]),
  bar([PAD[0], 74], [PAD[0], 97]),
  // (les marteaux-pilons, la table des moules, les soufflets, les lingots)
  ...HAMMERS.map(([u, v]) =>
    bar([u - HAMMER.u + 8, v], [u + HAMMER.u - 8, v], 8.5)
  ),
  bar([MOULDS.u0 + 11, -97], [MOULDS.u0 + 11, -84], 11),
  bar([MOULDS.u1 - 11, -97], [MOULDS.u1 - 11, -84], 11),
  bar(
    [BELLOWS.u - BELLOWS.long, BELLOWS.v],
    [BELLOWS.u + BELLOWS.long, BELLOWS.v],
    BELLOWS.half
  ),
  ...INGOTS.map(([u, v]) => bar([u - 5, v], [u + 5, v], 5)),
];
/** En bas seulement : ce qui porte les paliers */
export const LOW_BARS: readonly Bar[] = [
  bar([PAD[0], -74], [PAD[1], -74]),
  bar([PAD[0], 74], [PAD[1], 74]),
];
/** En haut seulement : les garde-corps de la traversée */
export const HIGH_BARS: readonly Bar[] = [
  bar([WALK.u - 12.5, -74], [WALK.u - 12.5, 74]),
  bar([WALK.u + 12.5, -74], [WALK.u + 12.5, 74]),
];
export const POSTS: readonly Post[] = [
  ...COLUMNS.map((at) => post(at, 3)),
  post([FURNACE.u, FURNACE.v], FURNACE.r),
  post([COAL.u, COAL.v], COAL.r),
  post([ANVIL.u, ANVIL.v], 4, 12),
  ...WORKERS.map(({ u, v }) => post([u, v], 2.6, 10)),
  ...[-1, 1].map((side) => post([PAWS.u, side * PAWS.v], PAWS.r, 18)),
  ...CHIMNEYS.map(([u, v, r]) => post([u, v], r + 2)),
  ...VATS.map((at) => post(at, VAT.r + 1, 50)),
  ...LANTERNS.map((at) => post(at, 1.6, 26)),
  ...BUTTRESSES.flatMap((u) =>
    [-1, 1].map((side) => post([u, side * (W + 4)], 4))
  ),
];
const everywhere = new Solids(BARS, POSTS);
const below = new Solids(LOW_BARS, []);
const above = new Solids(HIGH_BARS, []);
/** Le kart dans le repère de la fonderie (réutilisé : rien d'alloué à chaque pas) */
const here = { x: 0, y: 0, h: 0 };

export function foundryBlocks(
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
): boolean {
  const [dx, dy] = [x - SITE.x, y - SITE.y];
  const u = dx * COS + dy * SIN;
  const v = dy * COS - dx * SIN;
  if (u < -130 || u > 330 || v < -140 || v > 140) {
    return false;
  }
  const [ox, oy] = [racer.x - SITE.x, racer.y - SITE.y];
  here.x = ox * COS + oy * SIN;
  here.y = oy * COS - ox * SIN;
  here.h = racer.h;
  const level = racer.h - SITE.floor > UPSTAIRS ? above : below;
  return everywhere.blocks(here, u, v) || level.blocks(here, u, v);
}

/** Sous le toit de la fonderie */
export function inFoundry(x: number, y: number, h: number): boolean {
  const [u, v] = toHall(x, y);
  return (
    u > 0 &&
    u < long &&
    Math.abs(v) < W &&
    h > SITE.floor - 20 &&
    h < SITE.floor + TALL.clere
  );
}

/** La part de la lumière des feux (0..1) sur le kart : elle s'efface aux portes */
export function foundryLight(x: number, y: number, h: number): number {
  if (h < SITE.floor - 20 || h > SITE.floor + TALL.clere) {
    return 0;
  }
  const [u, v] = toHall(x, y);
  const deep = Math.min(u, long - u, W - Math.abs(v));
  return Math.min(1, Math.max(0, (deep + 12) / 24));
}
