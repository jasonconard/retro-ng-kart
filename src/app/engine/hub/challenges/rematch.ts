import type { CarnetRegionId } from "../carnet/carnet-catalog";
import { CHALLENGES, Challenge } from "./challenge-catalog";

/**
 * LA REVANCHE d'un champion (le joueur, 2026-12-26) : son duel gagné (l'argent), il en
 * propose une autre sur le même tracé, sans rien retenir. Elle se gagne ou se perd,
 * sans bronze ni argent, et rapporte ses couleurs : la peinture `champion-<zone>`
 * (menu/style-rewards.service.ts). À part des défis des zones, comme les examens de
 * l'école : ni dans leurs totaux, ni dans ce qui réveille un boss.
 */

/**
 * Son allure, tant de fois celle du duel : il arrive juste au temps de l'or du duel
 * (`window` : son temps au duel). Il faut déraper, et une petite faute se rattrape
 */
const rematchPace = ({ window, medals }: Challenge): number =>
  window / (window + medals[2]);

const nameOf = (name: string, from: string, to: string) =>
  name.startsWith(from) ? to + name.slice(from.length) : `${to} : ${name}`;

function rematchOf(duel: Challenge): Challenge {
  const { course, entry } = duel.theme!;
  return {
    ...duel,
    id: `rematch-${duel.region}`,
    name: nameOf(duel.name, "Duel", "Revanche"),
    nameEn: nameOf(duel.nameEn, "Duel", "Rematch"),
    // (devant le champion : l'or ; derrière : rien)
    medals: [0, 0, 0],
    legacy: null,
    theme: {
      course,
      entry: { ...entry, pace: (entry.pace ?? 1) * rematchPace(duel) },
    },
  };
}

export const REMATCHES: readonly Challenge[] = CHALLENGES.filter(
  ({ kind }) => kind === "duel"
).map((duel) => rematchOf(duel));

export const isRematch = ({ id }: { id: string }): boolean =>
  id.startsWith("rematch-");

/** La revanche du champion de cette zone */
export const rematchIn = (region: CarnetRegionId): Challenge | null =>
  REMATCHES.find((one) => one.region === region) ?? null;

/** Les couleurs que laisse le champion d'une zone (la boutique les dessine) */
export const championPaint = (region: CarnetRegionId): string =>
  `champion-${region}`;

/** Le défi dont celui-ci suit le tracé (son départ, ses portes) : une revanche, son duel */
export const courseIdOf = (challenge: {
  id: string;
  theme?: Challenge["theme"];
}): string => challenge.theme?.course.id ?? challenge.id;
