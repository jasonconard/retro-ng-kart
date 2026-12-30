import type { Challenge } from "../challenges/challenge-catalog";
import { LANE, polar } from "./bayou-layout";

/**
 * LES TROIS DÉFIS DU BAYOU : allumer toutes les lanternes ; trois tours de berge contre
 * l'hydroglisseur ; le slalom entre les racines. Leurs règles : bayou-rules.ts ; leurs
 * hôtes : bayou-folk.ts. L'or : le pilote d'essai de bayou.spec.ts.
 */
export type BayouGame = "wicks" | "airboat" | "roots";

const start = (a: number, r: number, name: string) => {
  const [x, y] = polar(a, r);
  return { x: Math.round(x), y: Math.round(y), name };
};
const base = {
  region: "sud",
  finish: null,
  window: 0,
  tries: 0,
  legacy: null,
  lower: true,
} as const;

/** Le départ de la course et du slalom : l'angle, puis dans le sens des aiguilles */
export const RACE_FROM = 97;
export const SLALOM_FROM = 1;

export const BAYOU_CHALLENGES: readonly Challenge[] = [
  {
    ...base,
    id: "allumeur-lanternes",
    kind: "wicks",
    name: "Allumeur de lanternes",
    nameEn: "Lamplighter",
    start: start(281, LANE, "Luciole Tamisée"),
    rotation: 79,
    medals: [75, 56, 44],
    bayou: "wicks",
  },
  {
    ...base,
    id: "course-hydroglisseur",
    kind: "airboat",
    name: "Contre l'hydroglisseur",
    nameEn: "Beat the Airboat",
    start: start(RACE_FROM, LANE + 18, "Gaspard Hélice"),
    rotation: 360 - RACE_FROM,
    medals: [0, -1.5, -3],
    bayou: "airboat",
  },
  {
    ...base,
    id: "slalom-racines",
    kind: "roots",
    name: "Slalom des racines",
    nameEn: "Root Slalom",
    start: start(SLALOM_FROM, LANE, "Mamie Palétuve"),
    rotation: 360 - SLALOM_FROM,
    medals: [32, 24, 19],
    bayou: "roots",
  },
];
