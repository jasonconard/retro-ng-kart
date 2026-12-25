import type { Point } from "../../models/point";
import { PETAL_POSTS, PETAL_WAY } from "../treasures/hideouts";

/**
 * Ce que la LANTERNE SPECTRALE (spectral.ts) révèle, la nuit : trois passerelles fantômes et
 * deux coffres seuls, sur la vraie île (spectral-places.spec.ts compare les hauteurs). Le
 * jour, à chaque bout, une borne : un piquet penché et sa lampe de verre, à peine verte.
 * Rien n'y tient ni n'y arrête personne tant que la lanterne ne brûle pas. Pur.
 */
export interface GhostWay {
  id: string;
  name: string;
  /** Son axe, d'un bout à l'autre (x, y, hauteur : px) ; les deux bouts, au sol */
  line: readonly (readonly [number, number, number])[];
}

/** La demi-largeur des passerelles (px) : un kart, et de quoi braquer */
export const WAY_HALF = 23;

export const GHOST_WAYS: readonly GhostWay[] = [
  {
    id: "noyes",
    name: "La Passerelle des Noyés",
    // (de la grève, à l'est du galion, au large)
    line: [
      [15_150, 18_680, 2.2],
      [15_165, 18_735, 5],
      [15_205, 18_810, 12],
      [15_275, 18_875, 15],
      [15_365, 18_905, 15],
      [15_455, 18_885, 13],
      [15_520, 18_830, 12],
    ],
  },
  {
    id: "gorge",
    name: "Le Pont des Absents",
    // (au-dessus de la Gorge rouge, d'une falaise à l'autre)
    line: [
      [19_345, 17_160, 275.6],
      [19_395, 17_160, 279],
      [19_470, 17_166, 288],
      [19_545, 17_166, 292],
      [19_620, 17_164, 288],
      [19_700, 17_160, 279],
      [19_748, 17_160, 274.6],
    ],
  },
  {
    id: "pilier",
    name: "L'Échelle de brume",
    // (de la falaise au pilier de grès seul dans la vallée)
    line: [
      [25_440, 19_970, 230.6],
      [25_490, 19_998, 232],
      [25_560, 20_048, 226],
      [25_630, 20_100, 215],
      [25_700, 20_145, 206],
      [25_765, 20_182, 202.2],
    ],
  },
  // (au rocher de l'Éventail, treasures/)
  PETAL_WAY,
];

export interface GhostChest extends Point {
  id: string;
  name: string;
  coins: number;
  /** Ce sur quoi il est posé (px) */
  z: number;
  /** Tourné vers (rad, à la façon de three : autour de z) */
  way: number;
}

export const GHOST_CHESTS: readonly GhostChest[] = [
  {
    id: "noyes",
    name: "La paye des noyés",
    coins: 100,
    x: 15_508,
    y: 18_840,
    z: 12,
    way: 2.4,
  },
  {
    id: "gorge",
    name: "L'or des absents",
    coins: 80,
    x: 19_545,
    y: 17_166,
    z: 292,
    way: 0,
  },
  {
    id: "pilier",
    name: "Le trésor de la brume",
    coins: 120,
    x: 25_795,
    y: 20_200,
    z: 201.4,
    way: 2.6,
  },
  {
    id: "marais",
    name: "Le coffre du feu follet",
    coins: 60,
    x: 14_240,
    y: 16_800,
    z: 16.2,
    way: 0.7,
  },
  {
    id: "foret",
    name: "Le coffre du promeneur perdu",
    coins: 60,
    x: 10_912,
    y: 6416,
    z: 79,
    way: -0.6,
  },
];

/** Une borne : où elle est, le sol sous elle, le lieu qu'elle annonce */
export interface GhostPost extends Point {
  z: number;
  place: string;
}

/** Deux au départ d'une passerelle, une à son arrivée ; une à côté d'un coffre seul */
export const GHOST_POSTS: readonly GhostPost[] = [
  { place: "noyes", x: 15_122, y: 18_690, z: 1.9 },
  { place: "noyes", x: 15_184, y: 18_688, z: 1.8 },
  { place: "gorge", x: 19_342, y: 17_128, z: 274.6 },
  { place: "gorge", x: 19_342, y: 17_192, z: 275.6 },
  { place: "gorge", x: 19_756, y: 17_128, z: 275.4 },
  { place: "pilier", x: 25_452, y: 19_938, z: 229.9 },
  { place: "pilier", x: 25_420, y: 19_994, z: 230.4 },
  { place: "marais", x: 14_266, y: 16_818, z: 17 },
  { place: "foret", x: 10_938, y: 6432, z: 80 },
  ...PETAL_POSTS,
];

/** D'où l'essayer (hubDebug.lanterne) : sur l'axe, un peu avant, ou devant le coffre */
export function ghostStart(id: string): (Point & { way: number }) | null {
  const line = GHOST_WAYS.find((one) => one.id === id)?.line;
  const chest = GHOST_CHESTS.find((one) => one.id === id);
  const to = line ? { x: line[1][0], y: line[1][1] } : chest;
  if (!to) {
    return null;
  }
  const from = line ? { x: line[0][0], y: line[0][1] } : null;
  const x = from ? from.x - (to.x - from.x) * 0.9 : to.x + 70;
  const y = from ? from.y - (to.y - from.y) * 0.9 : to.y + 50;
  const way = (Math.atan2(to.x - x, to.y - y) * 180) / Math.PI;
  return { x, y, way: (way + 360) % 360 };
}
