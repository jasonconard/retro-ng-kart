import type { IslandDeck } from "../hub-platforms";
import type { Crag } from "../progression/climber";

/**
 * Le Bayou aux lanternes, dans les marais du sud : une lagune ronde où l'on patauge
 * partout, une île au milieu avec le grand cyprès, deux ponts de bois en dos d'âne, une
 * berge plate tout autour, plantée de douze palétuviers. Les mêmes nombres que
 * tools/hub/bayou.py (le sol). Carte en px, 0° à l'est, 90° au sud.
 */

export const MID = { x: 13_850, y: 16_640 } as const;
export const LEVEL = 20;
export const SURFACE = 17;
export const ISLE = 105;
/** La berge : du bord de l'eau au bord des marais */
export const BANK = 225;
export const RING = 320;
export const EDGE = 364;
/** Son milieu ; la voie des bateaux */
export const LANE = 272;
export const CHANNEL = 165;

const RAD = Math.PI / 180;
export const polar = (degrees: number, r: number): [number, number] => [
  MID.x + Math.cos(degrees * RAD) * r,
  MID.y + Math.sin(degrees * RAD) * r,
];
const spot = (degrees: number, r: number) => {
  const [x, y] = polar(degrees, r);
  return { x: Math.round(x), y: Math.round(y) };
};
/** L'angle d'un point autour du milieu (degrés, -180..180) */
export const angleOf = (x: number, y: number) =>
  Math.atan2(y - MID.y, x - MID.x) / RAD;

/** Les douze palétuviers : le kart les contourne d'un côté ou de l'autre */
export const ROOTS = Array.from({ length: 12 }, (_, k) => ({
  ...spot(15 + k * 30, LANE),
  angle: 15 + k * 30,
  r: 12,
}));

/** Les maisons sur pilotis : dans l'eau au bord de la berge, et sur l'île */
export const HOUSES = [
  ...[45, 135, 225, 315].map((a, k) => ({
    ...spot(a, 206),
    r: 15,
    // (la porte vers la berge)
    turn: -a * RAD,
    tint: k,
  })),
  ...[0, 180].map((a, k) => ({
    ...spot(a, 74),
    r: 15,
    turn: -a * RAD,
    tint: k + 4,
  })),
];
export const TREE = { ...MID, r: 17, high: 190 } as const;

/** Les deux ponts, au nord et au sud */
export const BRIDGE = {
  half: 19,
  rim: 3,
  rise: 19,
  from: 240,
  to: 90,
} as const;
function bridgeLine(degrees: number): [number, number, number][] {
  const { from, to, rise } = BRIDGE;
  return Array.from({ length: 26 }, (_, k) => {
    const t = k / 25;
    const [x, y] = polar(degrees, from + (to - from) * t);
    const u = Math.min(1, Math.min(t, 1 - t) / 0.34);
    return [x, y, LEVEL + 0.4 + rise * u * u * (3 - 2 * u)];
  });
}
export const BRIDGES: readonly IslandDeck[] = [90, 270].map((a) => ({
  id: `bayou-pont-${a}`,
  style: "trestle",
  half: BRIDGE.half,
  rim: BRIDGE.rim,
  line: bridgeLine(a),
  rails: [[4, 21, 3]],
  piers: [],
}));
/** Seul bayou-models.ts les dessine */
export const bayouDecks = (): IslandDeck[] => [...BRIDGES];

/** Les lanternes éteintes : sur la berge, l'île, les ponts, et deux les pieds dans l'eau */
export const WICKS: readonly { x: number; y: number; h: number }[] = [
  ...[30, 60, 120, 150, 210, 240, 300, 330].map((a, k) => ({
    ...spot(a, k % 2 ? 229 : 308),
    h: LEVEL,
  })),
  ...[45, 135, 225, 315].map((a) => ({ ...spot(a, 88), h: LEVEL })),
  ...[90, 270].map((a) => ({
    x: polar(a, CHANNEL)[0] + BRIDGE.half + 1,
    y: polar(a, CHANNEL)[1],
    h: LEVEL + BRIDGE.rise,
  })),
  ...[0, 180].map((a) => ({ ...spot(a, 140), h: SURFACE })),
];

/** Le ponton de la promenade ; où l'on monte dans le bateau */
export const DOCK = { angle: 62, r: 214 } as const;
export const BOARD = {
  ...spot(DOCK.angle, 246),
  rotation: 298,
} as const;

export const inBayou = (x: number, y: number, h: number) =>
  h < 260 && Math.hypot(x - MID.x, y - MID.y) < EDGE;

export function bayouCrags(): Crag[] {
  const round = (x: number, y: number, r: number, top: number): Crag => ({
    kind: "round",
    x,
    y,
    r,
    top,
  });
  return [
    ...ROOTS.map(({ x, y, r }) => round(x, y, r, LEVEL + 60)),
    ...HOUSES.map(({ x, y, r }) => round(x, y, r, LEVEL + 44)),
    round(TREE.x, TREE.y, TREE.r, LEVEL + TREE.high),
  ];
}

/** Pas d'herbe haute sur la berge ni sur l'île : on y roule, on y cherche */
export const BAYOU_GRASSLESS: readonly [number, number, number, number][] = [
  [MID.x - 300, MID.y - 160, MID.x + 300, MID.y + 160],
  [MID.x - 160, MID.y - 300, MID.x + 160, MID.y + 300],
  [MID.x - 235, MID.y - 235, MID.x + 235, MID.y + 235],
];
