/**
 * Les animaux rares du carnet (« ✦ Animaux rares ») : quand et où chacun se montre. Le
 * premier, le renard blanc, garde ses constantes (hub-rare-fox.ts) ; les suivants
 * n'ont que cette table, leur modèle (rare-models.ts) et leur façon de vivre
 * (rare-animals.ts). Leurs places : island.json `rareFauna` (tools/hub/rare_fauna.py).
 */
export interface RareKind {
  /** Sa page du carnet (carnet-catalog.ts) */
  species: string;
  /** Le nom de son observation (le miroir de la découverte : hub-fauna-track.ts) */
  prop: string;
  /** Ses heures, à l'horloge de l'île ([21, 5] : la nuit) */
  hours: readonly [from: number, to: number];
  /** Ses météos (hub-weather-catalog.ts), dans son biome */
  weathers: readonly string[];
  biome: string;
  /** Découvert d'aussi près du kart, à l'écran (px) */
  seen: number;
  /** Le kart plus près : il s'en va (px) ; 0 : jamais */
  flee: number;
  /** Il s'en va en tant de temps, revient après tant (s) */
  leaving: number;
  away: number;
  /** Le milieu de son corps, sa taille autour (px) */
  middle: number;
  /** Il flotte à tant de px du sol */
  float?: number;
  radius: number;
  /** Le forcer (hubDebug.rare) : son heure, sa météo ; le kart posé à tant de px */
  show: { hour: number; weather: string; from: number };
}

export const RARE_KINDS = {
  "mouton-nuage": {
    species: "mouton-nuage",
    prop: "raremouton",
    hours: [7, 19],
    weathers: ["cloudy"],
    biome: "meadow",
    seen: 230,
    // (du bord de la clôture)
    flee: 95,
    leaving: 4.2,
    away: 90,
    middle: 1,
    float: 21,
    radius: 14,
    show: { hour: 11, weather: "cloudy", from: 135 },
  },
  "yeti-timide": {
    species: "yeti-timide",
    prop: "rareyeti",
    hours: [7, 19],
    weathers: ["snow", "blizzard", "magic-snow"],
    biome: "snow",
    seen: 190,
    flee: 56,
    leaving: 3.4,
    away: 90,
    middle: 13,
    radius: 22,
    show: { hour: 13, weather: "snow", from: 95 },
  },
  "macareux-pirate": {
    species: "macareux-pirate",
    prop: "raremacareux",
    hours: [6, 20],
    weathers: ["sea-spray"],
    biome: "basalt",
    seen: 130,
    flee: 34,
    leaving: 3,
    away: 90,
    middle: 4.6,
    radius: 8,
    show: { hour: 11, weather: "sea-spray", from: 70 },
  },
  "bebe-dinosaure": {
    species: "bebe-dinosaure",
    prop: "raredino",
    hours: [20, 6],
    weathers: ["starry-night"],
    biome: "desert",
    seen: 150,
    flee: 0,
    leaving: 1.2,
    away: 90,
    middle: 7,
    radius: 12,
    show: { hour: 23, weather: "starry-night", from: 130 },
  },
} as const satisfies Record<string, RareKind>;

export type RareId = keyof typeof RARE_KINDS;

/** Est-ce son heure (l'horloge de l'île, 0..24) */
export function inHours(
  [from, to]: readonly [from: number, to: number],
  hour: number
): boolean {
  const h = ((hour % 24) + 24) % 24;
  return from < to ? h >= from && h < to : h >= from || h < to;
}

/**
 * Laquelle de ses places aujourd'hui (les heures écoulées de l'île : la même tout au
 * long de ses heures, même par-dessus minuit), -1 : aucune
 */
export function spotOfDay(
  hours: readonly [from: number, to: number],
  count: number,
  totalHours: number
): number {
  if (count <= 0) {
    return -1;
  }
  const day = Math.floor((totalHours + 24 - hours[0]) / 24);
  return ((day % count) + count) % count;
}
