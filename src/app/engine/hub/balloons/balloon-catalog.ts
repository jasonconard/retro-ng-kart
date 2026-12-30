import type { Challenge } from "../challenges/challenge-catalog";
import { polar } from "./balloons-layout";

/**
 * LES DEUX DÉFIS DU CAMP DES MONTGOLFIÈRES : rebondir de ballon en ballon jusqu'au sommet du
 * grand, contre la montre ; prendre les tremplins pour cueillir les lampions en l'air. Leurs
 * règles : balloon-rules.ts ; leurs hôtes : balloon-folk.ts. L'or : le pilote d'essai de
 * balloons.spec.ts, avec le kart de départ.
 */
export type BalloonGame = "hop" | "lanterns";

const spot = (a: number, r: number, name: string) => {
  const [x, y] = polar(a, r);
  return { x: Math.round(x), y: Math.round(y), name };
};
const base = {
  region: "desert",
  finish: null,
  tries: 0,
  legacy: null,
} as const;

/** Le lâcher dure (s) */
export const RELEASE_TIME = 70;

export const BALLOON_CHALLENGES: readonly Challenge[] = [
  {
    ...base,
    id: "saute-ballons",
    kind: "hop",
    name: "Saute-ballons",
    nameEn: "Balloon Hop",
    start: spot(171, 236, "Isidore Rebond"),
    rotation: 90,
    window: 0,
    medals: [70, 50, 38],
    lower: true,
    balloon: "hop",
  },
  {
    ...base,
    id: "lacher-lampions",
    kind: "lanterns",
    name: "Lâcher de lampions",
    nameEn: "Lantern Release",
    start: spot(84, 268, "Lucette Mèche"),
    rotation: 270,
    window: RELEASE_TIME,
    medals: [1200, 2500, 3700],
    lower: false,
    balloon: "lanterns",
  },
];
