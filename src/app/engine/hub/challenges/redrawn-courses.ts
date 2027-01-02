/**
 * LES DÉFIS REFAITS un par un (2026-12-29 ; les grands tours, 2027-01-02) : leur tracé ou leurs médailles ont changé.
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
  "duel-ville": { version: 2, medals: [3, 0, -2] },
  "duel-campagne": { version: 2, medals: [3, 0, -2] },
  "duel-sakura": { version: 2, medals: [3, 0, -2] },
  "duel-bambou": { version: 2, medals: [3, 0, -2] },
  "duel-nord": { version: 2, medals: [3, 0, -2] },
  "duel-toundra": { version: 2, medals: [3, 0, -2] },
  "duel-montagne": { version: 2, medals: [3, 0, -2] },
  "duel-volcan": { version: 2, medals: [3, 0, -2] },
  "duel-basalte": { version: 2, medals: [3, 0, -2] },
  "duel-gres": { version: 2, medals: [3, 0, -2] },
  "duel-desert": { version: 2, medals: [3, 0, -2] },
  "duel-sud": { version: 2, medals: [3, 0, -2] },
  "duel-cote": { version: 2, medals: [3, 0, -2] },
  "route-guinguette": { version: 1, medals: [34, 26.5, 21.5] },
  "route-sources": { version: 1, medals: [63, 49, 40] },
  "route-refuge": { version: 1, medals: [67.5, 53, 43] },
  "route-centre-spatial": { version: 1, medals: [49, 38, 31] },
  "route-marais": { version: 1, medals: [69, 54, 43.5] },
  "route-toit-neon": { version: 1, medals: [82.5, 64.5, 52.5] },
  "trial-ville": { version: 1, medals: [40.5, 31.5, 26] },
  "trial-campagne": { version: 1, medals: [39.5, 30.5, 25] },
  "trial-sakura": { version: 1, medals: [43, 33.5, 27.5] },
  "trial-bambou": { version: 1, medals: [46.5, 36, 29.5] },
  "trial-nord": { version: 1, medals: [50, 39, 32] },
  "trial-toundra": { version: 1, medals: [55.5, 43, 35.5] },
  "trial-montagne": { version: 1, medals: [69, 53.5, 44] },
  "trial-volcan": { version: 1, medals: [37.5, 29, 24] },
  "trial-basalte": { version: 1, medals: [45, 35, 28.5] },
  "trial-gres": { version: 1, medals: [77.5, 60.5, 49.5] },
  "trial-desert": { version: 1, medals: [75, 58.5, 48] },
  "trial-sud": { version: 2, medals: [51, 38.5, 33.5] },
  "trial-cote": { version: 1, medals: [57, 44.5, 36.5] },
  // (les revanches suivent le tracé des duels : gagnées devant le champion)
  "rematch-ville": { version: 1, medals: [0, 0, 0] },
  "rematch-campagne": { version: 1, medals: [0, 0, 0] },
  "rematch-sakura": { version: 1, medals: [0, 0, 0] },
  "rematch-bambou": { version: 1, medals: [0, 0, 0] },
  "rematch-nord": { version: 1, medals: [0, 0, 0] },
  "rematch-toundra": { version: 1, medals: [0, 0, 0] },
  "rematch-montagne": { version: 1, medals: [0, 0, 0] },
  "rematch-volcan": { version: 1, medals: [0, 0, 0] },
  "rematch-basalte": { version: 1, medals: [0, 0, 0] },
  "rematch-gres": { version: 1, medals: [0, 0, 0] },
  "rematch-desert": { version: 1, medals: [0, 0, 0] },
  "rematch-sud": { version: 1, medals: [0, 0, 0] },
  "rematch-cote": { version: 1, medals: [0, 0, 0] },
};
