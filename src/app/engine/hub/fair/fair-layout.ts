import type { IslandStrip } from "../hub-platforms";
import type { Crag } from "../progression/climber";

/**
 * LA FOIRE AUX MILLE AMPOULES, dans la prairie du centre-sud : une allée où l'on roule
 * entre deux arches, une grande roue dont les nacelles emportent le kart, un manège qui
 * tourne avec lui, un chapiteau et ses quilles géantes, un tremplin au-dessus du vallon.
 * tools/hub/prairie_fair.py aplanit le terrain (les mêmes nombres : FLOOR, ALLEY, WHEEL,
 * CAROUSEL, TENT, FIELDS, RAMP, TARGET) et sème la campagne autour ; ici, ce que le jeu y
 * pose. Pur : px de la carte, hauteurs en px au-dessus de la mer. La vue : fair-view.ts ;
 * les règles : fair-rides.ts, quilles.ts.
 */

type Spot = readonly [number, number];

/** Le sol de la foire */
export const FLOOR = 69;
/** Où on la trouve (le carnet, la console) : au milieu de l'allée */
export const FAIR = { id: "foire", x: 12_330, y: 13_500, r: 480 } as const;

/** L'allée, d'une arche à l'autre ; ses côtés */
export const ALLEY: readonly Spot[] = [
  [11_900, 13_412],
  [12_060, 13_452],
  [12_240, 13_470],
  [12_430, 13_462],
  [12_610, 13_425],
  [12_780, 13_372],
];
export const ALLEY_HALF = 24;

/** Un point de l'allée à `s` px de son début, `off` px à sa gauche (> 0 : au sud) */
export function onAlley(
  s: number,
  off = 0
): { x: number; y: number; way: number } {
  let left = s;
  for (let k = 1; k < ALLEY.length; k++) {
    const [ax, ay] = ALLEY[k - 1];
    const [bx, by] = ALLEY[k];
    const long = Math.hypot(bx - ax, by - ay);
    if (left <= long || k === ALLEY.length - 1) {
      const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
      return {
        x: ax + ux * left - uy * off,
        y: ay + uy * left + ux * off,
        way: Math.atan2(uy, ux),
      };
    }
    left -= long;
  }
  return { x: ALLEY[0][0], y: ALLEY[0][1], way: 0 };
}

/** La grande roue : son milieu au sol, son rayon (aux pivots), son moyeu */
export const WHEEL = {
  x: 12_300,
  y: 13_640,
  r: 130,
  cabins: 12,
  /** Un tour (s) */
  lap: 70,
  /** Le plancher sous le pivot ; au plus bas, à `low` px du sol */
  hang: 17,
  low: 1.4,
  /** Les demi-côtés d'une nacelle : dans le plan de la roue, en travers */
  half: 14,
  deep: 12,
} as const;
export const HUB_Z = FLOOR + WHEEL.low + WHEEL.hang + WHEEL.r;
/** Ses quatre pieds : à ça du milieu, dans le plan de la roue et en travers */
export const WHEEL_LEG = { u: 62, v: 23, r: 3.2 } as const;

/** Le manège : son plateau (`r`), l'anneau libre où l'on roule (dès `ring`) */
export const CAROUSEL = {
  x: 12_110,
  y: 13_585,
  r: 48,
  ring: 27,
  top: FLOOR + 1.6,
  /** Un tour (s) */
  lap: 16,
} as const;

/** Le chapiteau, ouvert tout autour ; ses mâts */
export const TENT = {
  x: 12_560,
  y: 13_578,
  r: 64,
  masts: 10,
  eave: 27,
  high: 78,
} as const;
export const tentMast = (k: number) => {
  // (aucun mât dans l'axe des quilles, au nord ni au sud)
  const a = (k / TENT.masts) * Math.PI * 2;
  return {
    x: TENT.x + Math.cos(a) * (TENT.r - 3),
    y: TENT.y + Math.sin(a) * (TENT.r - 3),
  };
};

/** Le mât de force, sa cloche en haut */
export const STRIKER = { x: 12_196, y: 13_532, tall: 58 } as const;

/** Une baraque : sa place, son sens (radians : son comptoir regarde l'allée), sa toile */
export interface Booth {
  x: number;
  y: number;
  /** L'angle de l'allée devant elle (carte) */
  way: number;
  /** Du côté sud (1) ou nord (-1) de l'allée */
  side: 1 | -1;
  /** Ce qu'on y vend : la toile, les lots */
  kind: number;
  wide: number;
}
export const BOOTH_DEEP = 6;
const booth = (
  s: number,
  side: 1 | -1,
  kind: number,
  wide = 12,
  back = 40
): Booth => ({ ...onAlley(s, side * back), side, kind, wide });

export const BOOTHS: readonly Booth[] = [
  booth(118, -1, 0),
  booth(158, -1, 1, 10, 43),
  booth(150, 1, 2, 13),
  booth(236, -1, 3, 14, 41),
  booth(300, -1, 4, 11, 44),
  booth(342, -1, 0, 12, 40),
  booth(446, -1, 2, 12, 42),
  booth(492, -1, 5, 15, 45),
  booth(566, -1, 1, 11, 40),
  booth(618, -1, 3, 12, 43),
  booth(540, 1, 4, 12, 41),
  booth(748, 1, 5, 13, 42),
  booth(772, -1, 2, 11, 41),
];

/** Les arches des deux entrées : à ça du début de l'allée ; leurs piliers */
export const GATES = [62, 800] as const;
export const GATE_HALF = 32;
export const GATE_TALL = 40;

/** Les poteaux des guirlandes, de part et d'autre de l'allée, jamais face à face */
export const POLES: readonly { x: number; y: number; tall: number }[] =
  Array.from({ length: 22 }, (_, k) => {
    const s = 88 + k * 31.6 + ((k * 7) % 5) * 2;
    return { ...onAlley(s, (k % 2 ? 1 : -1) * 29), tall: 23 + ((k * 3) % 4) };
  })
    // (la voie de la grande roue reste libre)
    .filter(({ x, y }) => y < 13_480 || Math.abs(x - WHEEL.x) > 26);

/** Les champs de tulipes : milieu, demi-côtés, angle (radians, carte), sol, ses bandes */
export interface TulipField {
  x: number;
  y: number;
  u: number;
  v: number;
  turn: number;
  z: number;
  bands: readonly number[];
}
export const FIELDS: readonly TulipField[] = [
  {
    x: 12_080,
    y: 13_262,
    u: 150,
    v: 62,
    turn: 0.13,
    z: 69.5,
    bands: [0, 1, 2, 3, 0],
  },
  {
    x: 12_470,
    y: 13_250,
    u: 140,
    v: 58,
    turn: -0.07,
    z: 71,
    bands: [4, 1, 0, 2],
  },
  {
    x: 11_690,
    y: 13_575,
    u: 118,
    v: 74,
    turn: 0.24,
    z: 67,
    bands: [3, 2, 5, 1, 4, 0],
  },
  {
    x: 13_048,
    y: 13_575,
    u: 128,
    v: 66,
    turn: -0.26,
    z: 69,
    bands: [5, 0, 3, 1],
  },
  { x: 12_235, y: 13_075, u: 165, v: 46, turn: 0.03, z: 71, bands: [2, 5, 4] },
];

/** Le tremplin du Grand Plongeon : une planche de vitesse, son bord lance le kart */
export const RAMP = {
  a: [12_392, 13_790, FLOOR - 1],
  b: [12_412, 13_851, FLOOR + 17],
  half: 12,
  boost: [1.5, 1400],
  launch: 1.15,
} as const;
export const fairStrips = (): IslandStrip[] => [
  {
    a: [...RAMP.a],
    b: [...RAMP.b],
    half: RAMP.half,
    boost: [...RAMP.boost],
    launch: RAMP.launch,
  },
];
/** Sa cible, au fond du vallon : ses cercles, du milieu au bord */
export const TARGET = {
  x: 12_560,
  y: 14_330,
  z: 24,
  rings: [22, 48, 78],
} as const;

/** Les quilles, sous le chapiteau : dix, la première vers l'allée */
export const PIN_GAP = 8;
export const PINS: readonly { x: number; y: number }[] = [0, 1, 2, 3].flatMap(
  (row) =>
    Array.from({ length: row + 1 }, (_, k) => ({
      x: TENT.x + (k - row / 2) * PIN_GAP,
      y: TENT.y - 8 + row * PIN_GAP * 0.87,
    }))
);

/** Un rectangle tourné (un contour convexe pour climber.ts) */
function block(
  x: number,
  y: number,
  half: number,
  deep: number,
  way: number,
  top: number
): Crag {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  return {
    kind: "mass",
    points: [
      [-half, -deep],
      [half, -deep],
      [half, deep],
      [-half, deep],
    ].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c] as const),
    top,
  };
}

/** Ce qui arrête le kart : tout ce qui est dessiné debout */
export function fairCrags(): Crag[] {
  const round = (x: number, y: number, r: number, top: number): Crag => ({
    kind: "round",
    x,
    y,
    r,
    top: FLOOR + top,
  });
  return [
    ...BOOTHS.map((one) =>
      block(one.x, one.y, one.wide, BOOTH_DEEP, one.way, FLOOR + 17)
    ),
    ...GATES.flatMap((s) =>
      [-1, 1].map((side) => {
        const { x, y } = onAlley(s, side * GATE_HALF);
        return round(x, y, 4, GATE_TALL);
      })
    ),
    ...POLES.map(({ x, y, tall }) => round(x, y, 1.2, tall)),
    ...Array.from({ length: TENT.masts }, (_, k) => {
      const { x, y } = tentMast(k);
      return round(x, y, 1.6, TENT.eave);
    }),
    round(STRIKER.x, STRIKER.y, 4, STRIKER.tall),
    ...[-1, 1].flatMap((u) =>
      [-1, 1].map((v) =>
        round(
          WHEEL.x + u * WHEEL_LEG.u,
          WHEEL.y + v * WHEEL_LEG.v,
          WHEEL_LEG.r,
          40
        )
      )
    ),
  ];
}

/** L'herbe ne perce ni les planchers ni les tulipes (x0, y0, x1, y1) */
export const FAIR_GRASSLESS: [number, number, number, number][] = [
  [WHEEL.x - 30, WHEEL.y - 30, WHEEL.x + 30, WHEEL.y + 30],
  [
    CAROUSEL.x - CAROUSEL.r,
    CAROUSEL.y - CAROUSEL.r,
    CAROUSEL.x + CAROUSEL.r,
    CAROUSEL.y + CAROUSEL.r,
  ],
  [TENT.x - 52, TENT.y - 52, TENT.x + 52, TENT.y + 52],
  [TARGET.x - 60, TARGET.y - 60, TARGET.x + 60, TARGET.y + 60],
];

/** À la foire : son nom à l'écran */
export const inFair = (x: number, y: number) =>
  Math.hypot(x - FAIR.x, (y - FAIR.y) * 1.35) < FAIR.r;

/** Les trois lots de la foire, une seule fois chacun (climb.service.ts les garde) */
export const FAIR_PRIZES = {
  roue: { id: "foire-roue", name: "Un tour de grande roue", coins: 60 },
  quilles: { id: "foire-quilles", name: "Le lot du chapiteau", coins: 100 },
  plongeon: {
    id: "foire-plongeon",
    name: "En plein dans le mille",
    coins: 120,
  },
} as const;
export type FairPrize = keyof typeof FAIR_PRIZES;
