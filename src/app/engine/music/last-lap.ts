/**
 * Le dernier tour d'une course : sa musique plus vite, et plus aiguë d'autant. Une
 * vitesse par course (1 : elle ne change pas ; 1.08 : 8 % plus vite), à régler ici.
 */
export const LAST_LAP_TEMPO = 1.08;

/** Son signal d'abord (course-dernier-tour) : l'accélération vient à sa fin (ms) */
export const LAST_LAP_SIGNAL = 1700;

export const RACE_LAST_LAP: Readonly<Record<string, number>> = {
  // Cœur de l'île
  tina: 1.08,
  city: 1.08,
  "urban-tour": 1.08,
  harbour: 1.08,
  "robot-factory": 1.08,
  "toxic-lab": 1.08,
  // Jardins de l'ouest, sous la mer, les vagues
  "ninja-maze": 1.08,
  "sunken-city": 1.08,
  "wave-race": 1.08,
  // Grand Nord, circuit miniature
  "soup-forest": 1.08,
  "mushroom-forest": 1.08,
  valhalla: 1.08,
  "frost-peak": 1.08,
  "tiny-race": 1.08,
  // Feu
  "volcano-jungle": 1.08,
  "lava-works": 1.08,
  // Sables
  "gear-city": 1.08,
  "crystal-mine": 1.08,
  // Espace
  "alien-ship": 1.08,
  "orbital-station": 1.08,
  // Soirées chics
  gala: 1.08,
  riviera: 1.08,
  // Prélude
  "course-voisins": 1.08,
};

/** La vitesse de cette course à son dernier tour (l'archipel et les autres : la commune) */
export function lastLapTempo(race: string): number {
  return RACE_LAST_LAP[race] ?? LAST_LAP_TEMPO;
}
