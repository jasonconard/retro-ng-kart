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
  "drift-ville": { version: 1, medals: [600, 1400, 2200] },
  "drift-sakura": { version: 1, medals: [420, 980, 1540] },
  "drift-bambou": { version: 1, medals: [420, 980, 1540] },
  "drift-nord": { version: 1, medals: [420, 980, 1540] },
  "drift-toundra": { version: 1, medals: [420, 980, 1540] },
  "drift-montagne": { version: 1, medals: [540, 1260, 1980] },
  "drift-volcan": { version: 1, medals: [420, 980, 1540] },
  "drift-basalte": { version: 1, medals: [420, 980, 1540] },
  "drift-gres": { version: 1, medals: [420, 980, 1540] },
  "drift-desert": { version: 1, medals: [480, 1120, 1760] },
  "drift-sud": { version: 1, medals: [540, 1260, 1980] },
  "drift-cote": { version: 1, medals: [420, 980, 1540] },
  "duel-ville": { version: 1, medals: [3, 0, -2] },
  "duel-campagne": { version: 1, medals: [3, 0, -2] },
  "duel-sakura": { version: 1, medals: [3, 0, -2] },
  "duel-bambou": { version: 1, medals: [3, 0, -2] },
  "duel-nord": { version: 1, medals: [3, 0, -2] },
  "duel-toundra": { version: 1, medals: [3, 0, -2] },
  "duel-montagne": { version: 1, medals: [3, 0, -2] },
  "duel-volcan": { version: 1, medals: [3, 0, -2] },
  "duel-basalte": { version: 1, medals: [3, 0, -2] },
  "duel-gres": { version: 1, medals: [3, 0, -2] },
  "duel-desert": { version: 1, medals: [3, 0, -2] },
  "duel-sud": { version: 1, medals: [3, 0, -2] },
  "duel-cote": { version: 1, medals: [3, 0, -2] },
  "route-guinguette": { version: 1, medals: [34, 26.5, 21.5] },
  "route-sources": { version: 1, medals: [63, 49, 40] },
  "route-refuge": { version: 1, medals: [67.5, 53, 43] },
  "route-centre-spatial": { version: 1, medals: [49, 38, 31] },
  "route-marais": { version: 1, medals: [69, 54, 43.5] },
  "route-toit-neon": { version: 1, medals: [82.5, 64.5, 52.5] },
  "trial-sud": { version: 1, medals: [61.5, 48, 39.5] },
};
