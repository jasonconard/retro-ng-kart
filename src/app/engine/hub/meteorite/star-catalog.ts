import type { Challenge } from "../challenges/challenge-catalog";
import { around } from "./meteorite-layout";

/**
 * LES DEUX DÉFIS DU CRATÈRE, là où tout est léger : l'ascension (du sol au cœur, contre la
 * montre ; tomber coûte du temps, jamais la partie) et la pluie d'éclats (les attraper en
 * l'air). Leurs règles : star-rules.ts ; leurs hôtes : meteorite-folk.ts. L'or : le
 * pilote d'essai de meteorite.spec.ts, sans une faute, avec le kart de départ.
 */
export type StarGame = "ascent" | "shards";

const spot = (r: number, a: number, name: string) => {
  const [x, y] = around(r, a);
  return { x: Math.round(x), y: Math.round(y), name };
};
const base = {
  region: "montagne",
  finish: null,
  finishRadius: 0,
  tries: 0,
  legacy: null,
} as const;

/** La pluie dure (s) */
export const RAIN_TIME = 75;

export const STAR_CHALLENGES: readonly Challenge[] = [
  {
    ...base,
    id: "ascension-cratere",
    kind: "ascent",
    name: "L'Ascension du cœur",
    nameEn: "Climb to the Heart",
    start: spot(268, 4.45, "Gontran Vertige"),
    rotation: 343,
    window: 0,
    medals: [85, 55, 40],
    lower: true,
    star: "ascent",
  },
  {
    ...base,
    id: "pluie-eclats",
    kind: "shards",
    name: "Pluie d'éclats",
    nameEn: "Shard Shower",
    start: spot(262, 2.2, "Zélie Passoire"),
    rotation: 144,
    window: RAIN_TIME,
    medals: [700, 1500, 2400],
    lower: false,
    star: "shards",
  },
];
