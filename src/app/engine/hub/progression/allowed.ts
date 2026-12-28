import type { AbilityId } from "./abilities";

/**
 * LES POUVOIRS PERMIS PAR DÉFI (décidé par le joueur, 2026-12-28) : en balade, tous ceux
 * qu'on a. Dans un défi, aucun, sauf ceux qu'il demande : les temps des médailles restent
 * justes. Un défi qui en demande un qu'on n'a pas est verrouillé, et dit lequel. Une course,
 * un duel ou un boss ne donne que ceux que son tracé prête, à tous (abilities.ts
 * COURSE_NEEDS, RaceLoan).
 */
export const CHALLENGE_POWERS: Readonly<Record<string, readonly AbilityId[]>> =
  {};

const CLIMB: readonly AbilityId[] = ["grimpeur"];
const NONE: readonly AbilityId[] = [];

/** Les pouvoirs qu'un défi demande, les seuls qui y servent */
export function challengePowers(
  challenge: { id: string; kind: string },
  table = CHALLENGE_POWERS
): readonly AbilityId[] {
  return table[challenge.id] ?? (challenge.kind === "climb" ? CLIMB : NONE);
}

/** Celui qui manque pour l'ouvrir (null : aucun) */
export function missingPower(
  challenge: { id: string; kind: string },
  has: (id: AbilityId) => boolean,
  table = CHALLENGE_POWERS
): AbilityId | null {
  return challengePowers(challenge, table).find((id) => !has(id)) ?? null;
}
