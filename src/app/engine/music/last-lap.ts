/**
 * Le dernier tour d'une course : sa musique plus vite, et plus aiguë d'autant. Une
 * vitesse par course (1 : elle ne change pas ; 1.04 : 4 % plus vite), à régler ici.
 */
export const LAST_LAP_TEMPO = 1.04;

/**
 * Son signal (course-dernier-tour) passe devant : la musique baisse dessous, revient quand
 * il se tait (1,4 s)
 */
export const LAST_LAP_DUCK = { level: 0.25, down: 0.15, until: 1.35, up: 1.4 };
/** L'accélération commence une fois la musique baissée (ms) */
export const LAST_LAP_SIGNAL = 300;

export const RACE_LAST_LAP: Readonly<Record<string, number>> = {
  // Cœur de l'île
  tina: 1.04,
  city: 1.04,
  "urban-tour": 1.04,
  harbour: 1.04,
  "robot-factory": 1.04,
  "toxic-lab": 1.04,
  // Jardins de l'ouest, sous la mer, les vagues
  "ninja-maze": 1.04,
  "sunken-city": 1.04,
  "wave-race": 1.04,
  // Grand Nord, circuit miniature
  "soup-forest": 1.04,
  "mushroom-forest": 1.04,
  valhalla: 1.04,
  "frost-peak": 1.04,
  "tiny-race": 1.04,
  // Feu
  "volcano-jungle": 1.04,
  "lava-works": 1.04,
  // Sables
  "gear-city": 1.04,
  "crystal-mine": 1.04,
  // Espace
  "alien-ship": 1.04,
  "orbital-station": 1.04,
  // Soirées chics
  gala: 1.04,
  riviera: 1.04,
  // Prélude
  "course-voisins": 1.04,
};

/** La vitesse de cette course à son dernier tour (l'archipel et les autres : la commune) */
export function lastLapTempo(race: string): number {
  return RACE_LAST_LAP[race] ?? LAST_LAP_TEMPO;
}
