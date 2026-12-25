import type { Racer } from "../../models/racer";
import { type Bar, type Post, Solids } from "../eastcoast/solids";
import type { Crag } from "../progression/climber";
import ground from "./relay-ground.json";

/**
 * LE RELAIS DES QUATRE VENTS, à l'ouest du grand carrefour de l'île : un poteau indicateur
 * géant dont chaque flèche montre vraiment un lieu, une cour où les quatre vents lancent le
 * kart vers quatre jardins, une auberge, une station et son garage. Le sol et les allées :
 * tools/hub/wind_relay.py ; les mêmes nombres, relay-ground.json. Pur. La vue : relay-view.ts.
 *
 * Son repère : `u` le long de la route du village (vers l'est), `v` vers le nord, le poteau au
 * milieu ; tourné de TURN sur la carte.
 */

export type Spot = readonly [number, number];

export const RELAY = { x: ground.x, y: ground.y } as const;
export const TURN = ground.turn;
export const LEVEL = ground.level;
export const { flat: FLAT, lanes: LANES, half: LANE_HALF } = ground;
const [COS, SIN] = [Math.cos(TURN), Math.sin(TURN)];

export const onMap = (u: number, v: number): [number, number] => [
  RELAY.x + u * COS - v * SIN,
  RELAY.y - u * SIN - v * COS,
];
export const inFrame = (x: number, y: number): [number, number] => {
  const [dx, dy] = [x - RELAY.x, y - RELAY.y];
  return [dx * COS - dy * SIN, -(dx * SIN + dy * COS)];
};
/** Un cap de kart (degrés : 0 vers le sud, 90 vers l'est) du repère vers la carte */
export const wayOf = (du: number, dv: number): number => {
  const [x, y] = [du * COS - dv * SIN, -du * SIN - dv * COS];
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
};

// ---- Le grand poteau ----

export const POST = { r: 7, base: 17, tall: 300 } as const;
/** Où le carnet trouve le lieu : au pied du poteau */
export const RELAY_PLACE = {
  x: Math.round(RELAY.x),
  y: Math.round(RELAY.y),
} as const;

/** Une flèche : le lieu qu'elle montre (px de la carte), sa hauteur, ses couleurs */
export interface Arrow {
  id: string;
  text: string;
  to: Spot;
  z: number;
  color: string;
  ink: string;
}
const ARROWED: readonly (readonly [string, string, number, number, string])[] =
  [
    ["foire", "LA FOIRE", 12_330, 13_500, "#e2574c"],
    ["golf", "LE GOLF", 7860, 9672, "#4f9d4f"],
    ["ixcalune", "IXCALUNE", 19_950, 10_560, "#2f9c8a"],
    ["dormeur", "LE DORMEUR", 17_600, 13_850, "#e0973a"],
    ["brumevase", "BRUMEVASE", 8350, 18_640, "#5f6fb5"],
    ["toriis", "LES TORIIS", 8765, 1430, "#c93f3a"],
    ["cargo", "LE PÉLICAN", 25_800, 10_640, "#3f8fc4"],
    ["noire", "CÔTE NOIRE", 26_300, 4700, "#4a4550"],
  ];
/** (deux flèches de suite ne montrent jamais le même côté) */
const ORDER = [
  "dormeur",
  "foire",
  "ixcalune",
  "golf",
  "cargo",
  "brumevase",
  "noire",
  "toriis",
];
export const ARROW = { low: 66, step: 25, tall: 20, thick: 3 } as const;
export const ARROWS: readonly Arrow[] = ORDER.map((id, k) => {
  const [, text, x, y, color] = ARROWED.find((one) => one[0] === id)!;
  return {
    id,
    text,
    to: [x, y],
    z: ARROW.low + k * ARROW.step,
    color,
    ink: "#fff6df",
  };
});
/** Vers où elle pointe, dans le repère du relais (rad, + vers la gauche) */
export const arrowTurn = ({ to: [x, y] }: Arrow): number =>
  Math.atan2(-(y - RELAY.y), x - RELAY.x) - TURN;
/** La taille d'un point de ses lettres (px) ; sa longueur */
export const PIXEL = 1.9;
export const arrowLong = ({ text }: Arrow) => text.length * 6 * PIXEL + 34;

// ---- La rose des vents : quatre souffleries, quatre jardins ----

export const COURT_R = 112;
export const BLOWER = { at: 68, r: 14 } as const;
export const GARDEN = { at: ground.gardens, r: ground.garden } as const;

export interface Wind {
  id: "est" | "nord" | "ouest" | "sud";
  /** Son sens, dans le repère */
  way: Spot;
}
export const WINDS: readonly Wind[] = [
  { id: "est", way: [1, 0] },
  { id: "nord", way: [0, 1] },
  { id: "ouest", way: [-1, 0] },
  { id: "sud", way: [0, -1] },
];
export const blowerAt = ({ way: [a, b] }: Wind) =>
  onMap(a * BLOWER.at, b * BLOWER.at);
export const gardenAt = ({ way: [a, b] }: Wind) =>
  onMap(a * GARDEN.at, b * GARDEN.at);
/** La manche à air d'un jardin, à son bord du dehors, un peu de côté */
export const SOCK = { out: 41, side: 26, tall: 34 } as const;
export const sockAt = ({ way: [a, b] }: Wind): Spot => [
  a * (GARDEN.at + SOCK.out) - b * SOCK.side,
  b * (GARDEN.at + SOCK.out) + a * SOCK.side,
];

// ---- L'auberge, la station, le garage ----

/** Une boîte : son milieu, ses demi-côtés (u, v), sa hauteur */
export interface Block {
  u: number;
  v: number;
  half: Spot;
  tall: number;
}
export const INN: Block = { u: 104, v: -172, half: [40, 18], tall: 37 };
/** Son aile, plus basse, côté route de l'est */
export const INN_WING: Block = { u: 60, v: -168, half: [9, 14], tall: 17 };
/** L'auvent de la station : on roule dessous, de part et d'autre des pompes */
export const CANOPY: Block = { u: -118, v: -168, half: [44, 23], tall: 24 };
export const PUMPS: readonly Spot[] = [
  [-140, -168],
  [-118, -168],
  [-96, -168],
];
export const CANOPY_LEGS: readonly Spot[] = [
  [-154, -168],
  [-82, -168],
];
/** Le garage se traverse, porte ouverte devant et derrière */
export const GARAGE: Block = { u: -272, v: -150, half: [25, 24], tall: 25 };
export const GARAGE_WALL = 4;
/** Le totem lumineux au bord de la route ; son pied */
export const TOTEM = { u: -56, v: -224, half: 30, tall: 62 } as const;

/** Les éoliennes de ferme, en zigzag au nord-ouest de la cour */
export const MILLS: readonly Spot[] = [
  [-246, 92],
  [-206, 132],
  [-168, 96],
  [-128, 138],
  [-90, 104],
];
export const MILL_TALL = 46;
/** Les cerfs-volants : le pied du fil, sa longueur, son penchant (rad), ses couleurs */
export const KITES: readonly {
  at: Spot;
  long: number;
  lean: number;
  toward: number;
  look: number;
}[] = [
  { at: [156, 92], long: 175, lean: 0.62, toward: 0.7, look: 0 },
  { at: [-176, 186], long: 200, lean: 0.55, toward: 2.4, look: 1 },
  { at: [-60, 208], long: 150, lean: 0.7, toward: 1.7, look: 2 },
];

/** La boîte aux lettres : la bouche du terrier du facteur (progression/nooks.ts) */
export const LETTERBOX = [122, 112] as const;

/** La terrasse : ses tables */
export const TABLES: readonly Spot[] = [
  [74, -140],
  [96, -137],
  [120, -141],
  [139, -138],
];
/** Les petites choses qui arrêtent le kart : u, v, rayon, hauteur */
const POSTS: readonly (readonly [number, number, number, number])[] = [
  ...PUMPS.map(([u, v]) => [u, v, 3, 11] as const),
  ...CANOPY_LEGS.map(([u, v]) => [u, v, 1.8, CANOPY.tall] as const),
  ...MILLS.map(([u, v]) => [u, v, 3.4, MILL_TALL] as const),
  ...TABLES.map(([u, v]) => [u, v, 2.4, 6] as const),
  // (la pile de pneus, au bout de la station)
  [-187, -190, 3, 7],
  ...WINDS.map((one) => [...sockAt(one), 1, SOCK.tall] as const),
];

const bar = (a: Spot, b: Spot, half: number, tall: number): Bar => ({
  a: onMap(...a),
  b: onMap(...b),
  half,
  over: LEVEL + tall,
});
const SOLIDS = new Solids(
  [
    bar(
      [TOTEM.u - TOTEM.half + 6, TOTEM.v],
      [TOTEM.u + TOTEM.half - 6, TOTEM.v],
      2,
      TOTEM.tall
    ),
  ],
  POSTS.map(([u, v, r, tall]): Post => {
    const [x, y] = onMap(u, v);
    return { x, y, r, over: LEVEL + tall };
  })
);

export const relayBlocks = (
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
): boolean => SOLIDS.blocks(racer, x, y);

const mass = (
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  top: number
): Crag => ({
  kind: "mass",
  points: [onMap(u0, v0), onMap(u1, v0), onMap(u1, v1), onMap(u0, v1)],
  top: LEVEL + top,
});
const whole = ({ u, v, half: [a, b], tall }: Block) =>
  mass(u - a, v - b, u + a, v + b, tall);

/** Les masses pleines (la caméra les évite aussi) */
export function relayCrags(): Crag[] {
  const { u, v, half, tall } = GARAGE;
  return [
    { kind: "round", ...RELAY, r: POST.base, top: LEVEL + 60 },
    whole(INN),
    whole(INN_WING),
    ...[-1, 1].map((side) => {
      const [a, b] = [side * half[0], side * (half[0] - GARAGE_WALL)];
      return mass(
        u + Math.min(a, b),
        v - half[1],
        u + Math.max(a, b),
        v + half[1],
        tall
      );
    }),
  ];
}

/** Pas d'herbe haute dans la cour ni sous les bâtiments (x0, y0, x1, y1) */
export const RELAY_GRASSLESS: [number, number, number, number][] = [
  [RELAY.x - 175, RELAY.y - 175, RELAY.x + 175, RELAY.y + 175],
  ...WINDS.map((one): [number, number, number, number] => {
    const [x, y] = gardenAt(one);
    return [x - 46, y - 46, x + 46, y + 46];
  }),
  ...[INN, CANOPY, GARAGE, { u: -268, v: -20 }, { u: -215, v: -165 }].map(
    ({ u, v }): [number, number, number, number] => {
      const [x, y] = onMap(u, v);
      return [x - 62, y - 62, x + 62, y + 62];
    }
  ),
];

/** De combien (x, y) est hors du sol plat (px, < 0 : dessus) : wind_relay.py past_flat */
export function pastFlat(x: number, y: number): number {
  const [u, v] = inFrame(x, y);
  const { u0, u1, v0, v1, corner } = FLAT;
  const du = Math.abs(u - (u0 + u1) / 2) - (u1 - u0) / 2 + corner;
  const dv = Math.abs(v - (v0 + v1) / 2) - (v1 - v0) / 2 + corner;
  return (
    Math.hypot(Math.max(du, 0), Math.max(dv, 0)) +
    Math.min(Math.max(du, dv), 0) -
    corner
  );
}

/** Au relais : son nom à l'écran */
export const inRelay = (x: number, y: number, h: number) =>
  h < 700 && pastFlat(x, y) < 24;

// ---- Les lumières ----

/** Ce qui a un halo la nuit : u, v, hauteur, taille, teinte ; `far` : vu de loin, sa taille */
export interface Glow {
  u: number;
  v: number;
  z: number;
  size: number;
  tint: "warm" | "pink" | "teal" | "leaf" | "violet";
  far?: number;
}
export function relayGlows(): Glow[] {
  const tips = ARROWS.map((one): Glow => {
    const [a, r] = [arrowTurn(one), arrowLong(one) + 4];
    return {
      u: Math.cos(a) * r,
      v: Math.sin(a) * r,
      z: one.z,
      size: 26,
      tint: "warm",
      far: 44,
    };
  });
  return [
    {
      u: 0,
      v: 0,
      z: POST.tall + 16,
      size: 110,
      tint: "warm",
      far: 190,
    },
    ...tips,
    { u: TOTEM.u, v: TOTEM.v, z: 48, size: 84, tint: "pink", far: 120 },
    { u: INN.u, v: INN.v, z: 66, size: 78, tint: "pink", far: 104 },
    { u: CANOPY.u, v: CANOPY.v, z: 22, size: 88, tint: "teal", far: 104 },
    ...PUMPS.map(([u, v]): Glow => ({ u, v, z: 13, size: 13, tint: "warm" })),
    ...[-26, -9, 9, 26].map((d): Glow => ({
      u: INN.u + d,
      v: INN.v + INN.half[1] + 2,
      z: 9,
      size: 17,
      tint: "warm",
    })),
    {
      u: GARAGE.u,
      v: GARAGE.v + GARAGE.half[1] + 3,
      z: 28,
      size: 30,
      tint: "warm",
    },
    {
      u: GARAGE.u,
      v: GARAGE.v - GARAGE.half[1] - 3,
      z: 28,
      size: 30,
      tint: "warm",
    },
    ...TABLES.map(([u, v]): Glow => ({ u, v, z: 7, size: 12, tint: "warm" })),
    ...MILLS.map(([u, v]): Glow => ({
      u,
      v,
      z: MILL_TALL + 14,
      size: 18,
      tint: "teal",
    })),
    ...WINDS.map(({ way: [a, b] }, k): Glow => ({
      u: a * BLOWER.at,
      v: b * BLOWER.at,
      z: 3,
      size: 40,
      tint: (["leaf", "violet", "warm", "teal"] as const)[k],
    })),
  ];
}
