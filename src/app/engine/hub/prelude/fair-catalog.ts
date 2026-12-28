import { FAIR_RACE } from "./fair-race";
import type { TextKey } from "../../../shared/i18n/fr";
import type { Challenge } from "../challenges/challenge-catalog";
import {
  LESSON_CHALLENGES,
  PRELUDE_GUARDIAN,
  PRELUDE_PLACES,
  PRELUDE_REGION,
  type PreludeFightId,
  type PreludeSave,
} from "./prelude-catalog";

/**
 * LE CARNET DE FÊTE de la kermesse : ses dix attractions, dans l'ordre du carnet mais à
 * faire dans celui qu'on veut. Chacune est un défi (Challenge) : une médaille selon le
 * résultat, et un TAMPON dès que son geste est compris (`learned` d'un résultat : un
 * dérapage dans une porte, un bon départ, une partie gagnée…), bien plus facile.
 *
 * Trois sortes d'attractions neuves (FairGame) : une épreuve en roulant (fair-rules.ts),
 * un combat (hub-boss.ts) ou une course (hub-race.ts). Pur : fair-catalog.spec.ts ; le
 * service : fair.service.ts.
 */

export type FairRun = "start" | "carpet" | "treasure";
/** Ce que compte une attraction (challenge-catalog.ts formatValue) */
export type FairUnit = "points" | "time" | "place" | "hearts" | "items";
export type FairGame = { unit: FairUnit } & (
  { run: FairRun } | { fight: PreludeFightId } | { race: string }
);

const base = {
  region: PRELUDE_REGION,
  finish: null,
  finishRadius: 0,
  legacy: null,
  window: 0,
  tries: 0,
  kind: "fair" as const,
};

const at = (x: number, y: number) => ({ x, y, name: "Kermesse" });
const { guardian } = PRELUDE_PLACES;

/** Les Feux de Rustine : la piste d'essai au milieu de la course, vers l'est */
export const START_LANE = { x: 11_330, y: 21_660, rotation: 90, length: 420 };
/** Son défi : lui seul ouvre la carte sans quitter l'épreuve */
export const TREASURE_HUNT = "fair-treasure";
/** Les trois croix rouges de la Chasse au trésor */
export const CROSSES: readonly (readonly [number, number])[] = [
  [9790, 21_640],
  [12_330, 21_300],
  [11_070, 21_890],
];

const NEW: readonly Challenge[] = [
  {
    ...base,
    id: "fair-start",
    name: "Les Feux de Rustine",
    nameEn: "Patch's Lights",
    start: at(START_LANE.x, START_LANE.y),
    rotation: START_LANE.rotation,
    tries: 3,
    medals: [60, 150, 250],
    lower: false,
    fair: { run: "start", unit: "points" },
  },
  {
    ...base,
    id: "fair-carpet",
    name: "Le Tapis volant",
    nameEn: "The Flying Carpet",
    start: at(11_457, 21_961),
    rotation: 90,
    medals: [200, 600, 900],
    lower: false,
    fair: { run: "carpet", unit: "points" },
  },
  {
    ...base,
    id: "fair-race",
    name: "La Course des Voisins",
    nameEn: "The Neighbours' Race",
    start: at(11_640, 21_526),
    rotation: 270,
    medals: [3, 2, 1],
    lower: true,
    fair: { race: FAIR_RACE, unit: "place" },
  },
  {
    ...base,
    id: "fair-boxes",
    name: "Le Casse-boîtes",
    nameEn: "The Tin Can Alley",
    start: at(10_462, 20_990),
    rotation: 130,
    medals: [90, 50, 30],
    lower: true,
    fair: { fight: "casse-boites", unit: "time" },
  },
  {
    ...base,
    id: "fair-cannon",
    name: "Le Canon à tomates",
    nameEn: "The Tomato Cannon",
    start: at(10_932, 21_052),
    rotation: 180,
    medals: [1, 3, 5],
    lower: false,
    fair: { fight: "canon-tomates", unit: "hearts" },
  },
  {
    ...base,
    id: "fair-lottery",
    name: "La Loterie des objets",
    nameEn: "The Item Raffle",
    start: at(10_266, 21_172),
    rotation: 180,
    medals: [5, 9, 13],
    lower: false,
    fair: { fight: "loterie", unit: "items" },
  },
  {
    ...base,
    id: TREASURE_HUNT,
    name: "La Chasse au trésor",
    nameEn: "The Treasure Hunt",
    start: at(9790, 21_510),
    rotation: 0,
    medals: [600, 180, 90],
    lower: true,
    fair: { run: "treasure", unit: "time" },
  },
  {
    ...base,
    id: "fair-guardian",
    name: "Défie le Gardien",
    nameEn: "Challenge the Guardian",
    start: at(guardian.x - 370, guardian.y),
    rotation: 90,
    medals: [240, 150, 90],
    lower: true,
    fair: { fight: PRELUDE_GUARDIAN, unit: "time" },
  },
];

const of = (id: string) =>
  [...LESSON_CHALLENGES, ...NEW].find((one) => one.id === id)!;

/** Les dix, dans l'ordre du carnet */
export const FAIR_CHALLENGES: readonly Challenge[] = [
  "drift-prelude",
  "jump-prelude",
  "fair-start",
  "fair-carpet",
  "fair-race",
  "fair-boxes",
  "fair-cannon",
  "fair-lottery",
  "fair-treasure",
  "fair-guardian",
].map((id) => of(id));

export const isFair = ({ id }: { id: string }): boolean =>
  FAIR_CHALLENGES.some((one) => one.id === id);

/** L'attraction qui se joue dans cette arène, ou sur cette piste */
export const fairOf = (place: string): Challenge | null =>
  FAIR_CHALLENGES.find(({ fair }) =>
    fair
      ? ("fight" in fair && fair.fight === place) ||
        ("race" in fair && fair.race === place)
      : false
  ) ?? null;

/** Leurs départs où l'on s'arrête : le Gardien, lui, attend dans son arène */
export const FAIR_STARTS = FAIR_CHALLENGES.filter(
  ({ id }) => id !== "fair-guardian"
);

// ---- Les tampons ----

/** Les pièces d'un tampon, en plus de celles des médailles */
export const STAMP_COINS = 10;
/** Tant de tampons : l'accessoire ; le carnet plein : la peinture, le feu d'artifice */
export const HALF = 5;
export const FULL = FAIR_CHALLENGES.length;
/** L'accessoire de la mi-carnet (menu/catalog.ts), la peinture (menu/paints.ts) */
export const HALF_GIFT = "cle-kermesse";
export const FULL_GIFT = "kermesse";

export const FAIR_STORAGE_KEY = "retro-ng-kart.fair.v1";

export interface FairSave {
  version: 1;
  /** Les attractions tamponnées */
  stamps: string[];
  /** Tante Rustine a donné le carnet */
  met: boolean;
  /** Les cadeaux donnés (HALF_GIFT, FULL_GIFT) */
  gifts: string[];
  /** Le plus d'anneaux pris en un Grand Tour (kermesse/coaster.ts) */
  rings: number;
}

export const freshFair = (): FairSave => ({
  version: 1,
  stamps: [],
  met: false,
  gifts: [],
  rings: 0,
});

export function decodeFair(raw: unknown): FairSave | null {
  const save = raw as Partial<FairSave> | null;
  if (!save || typeof save !== "object" || save.version !== 1) {
    return null;
  }
  const { stamps, gifts } = save;
  return {
    version: 1,
    stamps: FAIR_CHALLENGES.map(({ id }) => id).filter(
      (id) => Array.isArray(stamps) && stamps.includes(id)
    ),
    met: save.met === true,
    gifts: [HALF_GIFT, FULL_GIFT].filter(
      (id) => Array.isArray(gifts) && gifts.includes(id)
    ),
    rings: Number.isFinite(save.rings)
      ? Math.max(0, Math.floor(save.rings!))
      : 0,
  };
}

/**
 * Le carnet d'une partie d'avant lui : les leçons faites au prélude y sont tamponnées ;
 * une partie d'avant le prélude (`legacy`) garde ses acquis, son carnet est à remplir
 */
export function fairFromPrelude(prelude: PreludeSave | null): FairSave {
  if (!prelude || prelude.legacy) {
    return freshFair();
  }
  const { drive, jump, items } = prelude.lessons;
  return {
    ...freshFair(),
    stamps: [
      ...(drive ? ["drift-prelude"] : []),
      ...(jump ? ["jump-prelude"] : []),
      ...(items ? ["fair-boxes", "fair-cannon"] : []),
      ...(prelude.guardian ? ["fair-guardian"] : []),
    ],
  };
}

/** Un tampon de plus ; null : il y est déjà, ou ce n'est pas une attraction */
export function stamped(save: FairSave, id: string): FairSave | null {
  return save.stamps.includes(id) || !isFair({ id })
    ? null
    : { ...save, stamps: [...save.stamps, id] };
}

/** Les cadeaux gagnés avec ces tampons, pas encore donnés */
export function giftsDue({ stamps, gifts }: FairSave): string[] {
  return [
    ...(stamps.length >= HALF ? [HALF_GIFT] : []),
    ...(stamps.length >= FULL ? [FULL_GIFT] : []),
  ].filter((id) => !gifts.includes(id));
}

/**
 * Tante Rustine : son accueil et le carnet, puis une attraction pas encore tamponnée
 * (la plus proche d'abord dans l'ordre du carnet), puis le carnet plein
 */
export function rustineLines(save: FairSave): TextKey[] {
  if (!save.met) {
    return ["fair.rustine.1", "fair.rustine.2"];
  }
  const next = FAIR_CHALLENGES.find(({ id }) => !save.stamps.includes(id));
  return next
    ? [`fair.try.${next.id}` as TextKey]
    : ["fair.rustine.full", "prelude.done.1"];
}
