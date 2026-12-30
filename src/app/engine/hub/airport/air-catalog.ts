import type { Challenge } from "../challenges/challenge-catalog";

/**
 * LES TROIS DÉFIS DE L'AÉROPORT : battre un avion qui décolle, livrer les valises à l'avion
 * de leur couleur, sauter du Grand Tour et se poser sur la cible. Leurs règles :
 * air-rules.ts ; leurs hôtes : airport-folk.ts. L'or : le pilote d'essai de
 * air-rules.spec.ts, avec le kart de départ.
 */
export type AirGame = "takeoff" | "bags" | "landing";

const base = {
  region: "ville",
  finish: null,
  tries: 0,
  window: 0,
  legacy: null,
} as const;

export const AIR_CHALLENGES: readonly Challenge[] = [
  {
    ...base,
    id: "avion-decollage",
    kind: "takeoff",
    name: "Plus vite que l'avion",
    nameEn: "Outrun the Plane",
    start: { x: 668, y: 13_468, name: "Fernand Turbine" },
    rotation: 180,
    medals: [0, -1.5, -3],
    lower: true,
    air: "takeoff",
  },
  {
    ...base,
    id: "bagages-couleur",
    kind: "bags",
    name: "Livraison des bagages",
    nameEn: "Baggage Run",
    start: { x: 1000, y: 14_205, name: "Gaston Soute" },
    rotation: 270,
    medals: [80, 62, 50],
    lower: true,
    air: "bags",
  },
  {
    ...base,
    id: "atterrissage-precision",
    kind: "landing",
    name: "Atterrissage de précision",
    nameEn: "Spot Landing",
    start: { x: 1190, y: 14_310, name: "Bérangère Plumet" },
    rotation: 300,
    medals: [70, 130, 175],
    lower: false,
    air: "landing",
  },
];
