import type { Racer } from "../../models/racer";
import type { IslandDeck } from "../hub-platforms";
import type { Crag } from "../progression/climber";
import { GROUND } from "./observatory-ground.data";

/**
 * L'OBSERVATOIRE DES ÉTOILES, sur la plaine au pied du volcan : un pays de cristaux violets,
 * trois télescopes géants à ciel ouvert, un hameau dans des géodes, et le grand planétaire.
 * Ses trois anneaux tournent autour d'un soleil de cuivre et emportent le kart ; des rampes
 * fixes mènent de l'un à l'autre. Le sol vient de tools/hub/observatory.py (les mêmes
 * nombres). Pur : px de la carte, hauteurs en px au-dessus de la mer.
 */

export const MID = { x: 23_630, y: 2835 } as const;
export const LEVEL = 34;
export const FLAT = 292;
const TAU = Math.PI * 2;
/** Un point à `r` px du soleil, à l'angle `a` (rad, carte : 0 à l'est, + vers le sud) */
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

export const SUN = { r: 24, z: LEVEL + 118, mast: 7 } as const;

// ---- Les anneaux qui tournent ----

export interface TurningRing {
  r: number;
  half: number;
  /** Sa hauteur sur la terrasse ; un tour (s, < 0 : dans l'autre sens) */
  up: number;
  lap: number;
}
export const RINGS: readonly TurningRing[] = [
  { r: 92, half: 14, up: 17, lap: 58 },
  { r: 168, half: 14, up: 38, lap: -96 },
  { r: 244, half: 15, up: 62, lap: 140 },
];
export const RING_CUTS = 96;

/** Une planète au-dessus de son anneau, portée par une arche : on passe dessous */
export interface Planet {
  ring: number;
  from: number;
  r: number;
  color: string;
  dark: string;
  /** Un anneau à elle */
  belt?: true;
}
export const PLANETS: readonly Planet[] = [
  { ring: 0, from: 0.4, r: 8, color: "#6fc3ee", dark: "#4b9bc9" },
  { ring: 0, from: 3.4, r: 6, color: "#c9c2d8", dark: "#a49cb8" },
  { ring: 1, from: 1.2, r: 12, color: "#ea7757", dark: "#c25a3f" },
  { ring: 1, from: 4.1, r: 9, color: "#8fdc93", dark: "#66b56c" },
  { ring: 2, from: 0.9, r: 19, color: "#f0cd8c", dark: "#cfa05e", belt: true },
  { ring: 2, from: 3.2, r: 13, color: "#a99bf5", dark: "#8171d0" },
  { ring: 2, from: 5, r: 10, color: "#f29ac8", dark: "#cc72a2" },
];
/** Sous une planète, il reste de quoi passer (px) */
export const PLANET_UP = 19;
export const ringTurn = ({ lap }: TurningRing, time: number) =>
  (time / lap) * TAU;

/** L'anneau où roule ce kart ; -1 : aucun */
export function ringUnder({ x, y, h }: Pick<Racer, "x" | "y" | "h">): number {
  const away = Math.hypot(x - MID.x, y - MID.y);
  return RINGS.findIndex(
    ({ r, half, up }) =>
      Math.abs(away - r) < half + 1 && Math.abs(h - LEVEL - up) < 1.5
  );
}

// ---- Les rampes, qui ne bougent pas ----

export interface Ramp {
  id: string;
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  half: number;
}
const ramp = (
  id: string,
  [r0, a0, up0]: readonly [number, number, number],
  [r1, a1, up1]: readonly [number, number, number],
  half = 10
): Ramp => ({
  id,
  from: [...around(r0, a0), LEVEL + up0],
  to: [...around(r1, a1), LEVEL + up1],
  half,
});
const [ONE, TWO, THREE] = RINGS;
/** La descente finit hors de la terrasse, à l'ouest, au pied d'un télescope */
const DOWN = [23_212, 2896, groundAt(23_212, 2896)] as const;
export const RAMPS: readonly Ramp[] = [
  // (du bout de la piste, sous les deux grands anneaux, jusqu'au petit : elle y arrive
  // dans son sens)
  ramp("montee-1", [205, 3.9, 0], [ONE.r + 9, 4.955, ONE.up], 11),
  ramp("montee-2", [ONE.r + 7, 0.5, ONE.up], [TWO.r - 7, 1.2, TWO.up]),
  ramp("montee-3", [TWO.r + 7, 2.2, TWO.up], [THREE.r - 7, 2.78, THREE.up]),
  {
    id: "descente",
    from: [...around(THREE.r + 7, 3.04), LEVEL + THREE.up],
    to: DOWN,
    half: 11,
  },
];

const along = ({ from, to }: Ramp): [number, number, number][] => {
  const cuts = Math.max(
    2,
    Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 16)
  );
  return Array.from({ length: cuts + 1 }, (_, k) => {
    const t = k / cuts;
    return [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * t) as [
      number,
      number,
      number,
    ];
  });
};

/** Une rampe passe-t-elle là (px de marge), à peu près à cette hauteur ? */
const rampJoins = (x: number, y: number, z: number, more: number) =>
  RAMPS.some(({ from, to, half }) => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dy);
    const s = ((x - from[0]) * dx + (y - from[1]) * dy) / long;
    const off = Math.abs((x - from[0]) * dy - (y - from[1]) * dx) / long;
    const up = from[2] + ((to[2] - from[2]) * s) / long;
    return (
      s > -more && s < long + more && off < half + more && Math.abs(up - z) < 12
    );
  });

export const RAIL_TALL = 5;
/**
 * Les rambardes d'un anneau : fixes (elles ne tournent pas), ouvertes devant les rampes.
 * De ce rang à cet autre (RING_CUTS au tour), 1 : au bord du dehors, 2 : du dedans
 */
export const RING_RAILS: readonly (readonly [number, number, number])[][] =
  RINGS.map(({ r, half, up }) =>
    [1, 2].flatMap((side) => {
      const edge = r + (side === 1 ? half : -half);
      const runs: [number, number, number][] = [];
      for (let n = 0; n < RING_CUTS; n++) {
        const open = [0, 0.5, 1].some((t) => {
          const [x, y] = around(edge, ((n + t) / RING_CUTS) * TAU);
          return rampJoins(x, y, LEVEL + up, 3);
        });
        const last = runs.at(-1);
        if (!open && last?.[1] === n) {
          last[1] = n + 1;
        } else if (!open) {
          runs.push([n, n + 1, side]);
        }
      }
      return runs;
    })
  );

/** Les rambardes des rampes : partout, sauf au ras du sol et là où elle touche un anneau */
export const RAMP_RAILS: readonly (readonly [number, number, number])[][] =
  RAMPS.map((one) => {
    const line = along(one);
    const [ux, uy] = [one.to[0] - one.from[0], one.to[1] - one.from[1]];
    const long = Math.hypot(ux, uy);
    const joins = (
      [x, y, z]: readonly [number, number, number],
      off: number
    ) => {
      const [px, py] = [x + (uy / long) * off, y - (ux / long) * off];
      const away = Math.hypot(px - MID.x, py - MID.y);
      return RINGS.some(
        ({ r, half, up }) =>
          Math.abs(away - r) < half + 4 && Math.abs(LEVEL + up - z) < 12
      );
    };
    return [1, 2].flatMap((side) => {
      // (1 : à gauche de sa montée)
      const off = (one.half + 1) * (side === 1 ? 1 : -1);
      const runs: [number, number, number][] = [];
      for (let n = 0; n < line.length - 1; n++) {
        const low = Math.min(line[n][2], line[n + 1][2]);
        const free =
          low > groundAt(line[n][0], line[n][1]) + 3 &&
          !joins(line[n], off) &&
          !joins(line[n + 1], off);
        const last = runs.at(-1);
        if (free && last?.[1] === n) {
          last[1] = n + 1;
        } else if (free) {
          runs.push([n, n + 1, side]);
        }
      }
      return runs;
    });
  });
/** Le pied d'une rambarde de rampe (rang de sa ligne, côté) */
export function rampRail(
  k: number,
  n: number,
  side: number
): [number, number, number] {
  const one = RAMPS[k];
  const [x, y, z] = along(one)[n];
  const [ux, uy] = [one.to[0] - one.from[0], one.to[1] - one.from[1]];
  const off = ((one.half + 1.4) * (side === 1 ? 1 : -1)) / Math.hypot(ux, uy);
  return [x + uy * off, y - ux * off, z];
}

const DECKS: readonly IslandDeck[] = [
  ...RINGS.map(({ r, half, up }, k): IslandDeck => ({
    id: `observatoire-anneau-${k + 1}`,
    style: "iron",
    half,
    rim: 2,
    line: Array.from({ length: RING_CUTS + 1 }, (_, n) => {
      const [x, y] = around(r, (n / RING_CUTS) * TAU);
      return [x, y, LEVEL + up];
    }),
    rails: RING_RAILS[k].map(([a, b, side]) => [a, b, side]),
    piers: [],
  })),
  ...RAMPS.map((one, k): IslandDeck => ({
    id: `observatoire-${one.id}`,
    style: "iron",
    half: one.half,
    rim: 2,
    line: along(one),
    rails: RAMP_RAILS[k].map(([a, b, side]) => [a, b, side]),
    piers: [],
  })),
];
/** Pour les roues (hub-tunnels.ts) ; observatory-models.ts les dessine */
export const observatoryDecks = (): IslandDeck[] => [...DECKS];

/** La hauteur d'une rampe là, NaN : aucune */
export function rampAt(x: number, y: number): number {
  let best = Number.NaN;
  for (const { from, to, half } of RAMPS) {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dy);
    const t = ((x - from[0]) * dx + (y - from[1]) * dy) / long ** 2;
    const off = Math.abs((x - from[0]) * dy - (y - from[1]) * dx) / long;
    if (t > 0 && t < 1 && off < half) {
      const z = from[2] + (to[2] - from[2]) * t;
      best = Number.isNaN(best) ? z : Math.min(best, z);
    }
  }
  return best;
}

/** Les piliers des anneaux, sur la terrasse : x, y, hauteur */
export const PILLARS: readonly (readonly [number, number, number])[] =
  RINGS.flatMap(({ r, half, up }, k) => {
    const count = [6, 8, 12][k];
    return Array.from(
      { length: count },
      (_, n) => (n / count) * TAU + 0.2
    ).flatMap((a) => {
      // (un peu plus loin sur l'anneau si une rampe passe là)
      for (const more of [0, 0.12, -0.12, 0.24, -0.24]) {
        const [x, y] = around(r + half + 3, a + more);
        const free = [-6, 0, 6].every((u) =>
          [-6, 0, 6].every((v) => Number.isNaN(rampAt(x + u, y + v)))
        );
        const clear = RINGS.every(
          (one, j) => j >= k || Math.abs(r + half + 3 - one.r) > one.half + 4
        );
        if (free && clear) {
          return [[x, y, up] as const];
        }
      }
      return [];
    });
  });

// ---- Les télescopes ----

export interface Scope {
  x: number;
  y: number;
  /** Où il regarde au départ (rad, carte), un tour (s) */
  from: number;
  lap: number;
}
export const SCOPES: readonly Scope[] = [
  { x: 23_965, y: 2590, from: -0.7, lap: 300 },
  { x: 23_985, y: 3080, from: 0.8, lap: -360 },
  { x: 23_250, y: 2790, from: 3.6, lap: 330 },
];
export const SCOPE = {
  base: 30,
  pivot: 52,
  long: 74,
  back: 44,
  r: 13,
} as const;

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
/** Le bord de la terrasse, sauf devant la piste, la descente et les télescopes */
/** L'atterrissage du dernier tremplin du défi des anneaux (observatory.py LANDING) */
export const onLanding = (x: number, y: number) =>
  x > 23_800 && Math.abs((x - 24_139) * -0.643 - (y - 2896) * -0.766) < 40 + 22;
export const EDGE: readonly Cluster[] = Array.from({ length: 38 }, (_, k) => {
  const [x, y] = around(FLAT + 10 + wave(k, 0.618) * 16, (k / 38) * TAU);
  return { x, y, tall: 11 + wave(k, 0.7236) * 19, tint: k % 3 };
}).filter(
  ({ x, y }) =>
    !(x < 23_480 && y < 2720) &&
    Math.hypot(x - DOWN[0], y - DOWN[1]) > 90 &&
    Number.isNaN(rampAt(x, y)) &&
    // (l'atterrissage du dernier tremplin du défi des anneaux)
    !onLanding(x, y) &&
    // (la cible du défi du saut)
    Math.hypot(x - 23_336, y - 3048) > 60
);

// ---- Ce qui arrête le kart ----

export function observatoryCrags(): Crag[] {
  const round = (x: number, y: number, r: number, top: number): Crag => ({
    kind: "round",
    x,
    y,
    r,
    top,
  });
  return [
    round(MID.x, MID.y, SUN.mast + 9, LEVEL + 20),
    ...SCOPES.map(({ x, y }) =>
      round(x, y, SCOPE.base, groundAt(x, y) + SCOPE.pivot - 8)
    ),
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

const BODY = 3;
const SIDE_STEP = 2.5;
const KART_TALL = 12;
/** Un pilier, ou le flanc d'une rampe ; déjà dedans, le kart en sort */
export function observatoryBlocks(
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
): boolean {
  if (Math.abs(x - MID.x) > 420 || Math.abs(y - MID.y) > 420) {
    return false;
  }
  for (const [px, py, up] of PILLARS) {
    const off = Math.hypot(x - px, y - py);
    if (
      racer.h < LEVEL + up - 2 &&
      off < 2 + BODY &&
      off < Math.hypot(racer.x - px, racer.y - py)
    ) {
      return true;
    }
  }
  const up = rampAt(x, y) - racer.h;
  if (!(up > SIDE_STEP && up < KART_TALL)) {
    return false;
  }
  const from = rampAt(racer.x, racer.y) - racer.h;
  return !(from > SIDE_STEP && from < KART_TALL);
}

export const OBSERVATORY_GRASSLESS: readonly [
  number,
  number,
  number,
  number,
][] = [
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

/** À l'observatoire : son nom à l'écran */
export const inObservatory = (x: number, y: number, h: number) =>
  h < LEVEL + 260 && Math.hypot(x - MID.x, (y - MID.y) * 1.05) < 470;
