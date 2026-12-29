/**
 * LES DÉFIS REFAITS un par un (2026-12-29) : leur tracé ou leurs médailles ont changé.
 * Un record d'avant n'y veut plus rien dire : il s'en va, avec son fantôme, mais la
 * médaille qu'il valait reste acquise (challenge.service.ts, `kept`).
 */
export interface Redrawn {
  /** +1 chaque fois que le défi change */
  version: number;
  /** Les médailles (bronze, argent, or) qu'il avait juste avant */
  medals: readonly [number, number, number];
}

export const REDRAWN: Readonly<Record<string, Redrawn>> = {
  "drift-campagne": { version: 1, medals: [480, 1120, 1760] },
  "trial-sud": { version: 1, medals: [61.5, 48, 39.5] },
};
