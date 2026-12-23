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
  /** Ses météos (hub-weather-catalog.ts), dans son biome ; aucune : par tous les temps */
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
  /** Ses sons s'entendent d'aussi loin (px) ; sinon : hub.service.ts RARE_HEARD */
  heard?: number;
  /**
   * Le forcer (hubDebug.rare) : son heure, sa météo ; le kart posé à tant de px, de ce
   * côté (rad, autour de lui ; sans : un peu de trois quarts)
   */
  show: { hour: number; weather: string; from: number; turn?: number };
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
  "pigeon-dore": {
    species: "pigeon-dore",
    prop: "rarepigeon",
    hours: [7, 19],
    weathers: [],
    biome: "city",
    seen: 60,
    flee: 20,
    leaving: 4.5,
    away: 90,
    middle: 1.2,
    radius: 3,
    show: { hour: 11, weather: "neutral", from: 34 },
  },
  "dragon-bambou": {
    species: "dragon-bambou",
    prop: "raredragonvert",
    hours: [6, 20],
    weathers: ["rainy", "drizzle"],
    biome: "bamboo",
    seen: 150,
    flee: 38,
    leaving: 7,
    away: 90,
    middle: 9,
    radius: 22,
    show: { hour: 11, weather: "drizzle", from: 80 },
  },
  "cerf-spores": {
    species: "cerf-spores",
    prop: "rarecerf",
    hours: [20, 6],
    weathers: ["spores"],
    biome: "mushroom",
    seen: 170,
    flee: 44,
    leaving: 4.5,
    away: 90,
    middle: 15,
    radius: 24,
    show: { hour: 23, weather: "spores", from: 90 },
  },
  "ours-moussu": {
    species: "ours-moussu",
    prop: "rareours",
    hours: [4, 10],
    weathers: ["morning-mist"],
    biome: "forest",
    seen: 160,
    flee: 42,
    leaving: 9,
    away: 90,
    middle: 11,
    radius: 22,
    show: { hour: 7, weather: "morning-mist", from: 85 },
  },
  "mammouth-fantome": {
    species: "mammouth-fantome",
    prop: "raremammouth",
    hours: [0, 24],
    weathers: ["blizzard"],
    biome: "tundra",
    seen: 200,
    flee: 62,
    leaving: 3.6,
    away: 90,
    middle: 20,
    radius: 34,
    show: { hour: 13, weather: "blizzard", from: 120 },
  },
  "phenix-cendre": {
    species: "phenix-cendre",
    prop: "rarephenix",
    hours: [17, 21],
    weathers: ["ash", "eruption"],
    biome: "volcano",
    seen: 170,
    flee: 30,
    leaving: 3.6,
    away: 90,
    middle: 11,
    radius: 17,
    show: { hour: 19, weather: "ash", from: 75 },
  },
  "dragon-cascade": {
    species: "dragon-cascade",
    prop: "raredragoneau",
    hours: [0, 24],
    weathers: ["rainy"],
    biome: "sandstone",
    seen: 260,
    flee: 60,
    leaving: 2.8,
    away: 90,
    middle: 2,
    radius: 46,
    // (en bas, au bord du ruisseau : d'en haut, la falaise le cache)
    show: { hour: 13, weather: "rainy", from: 142, turn: -2.26 },
  },
  "singe-musicien": {
    species: "singe-musicien",
    prop: "raresinge",
    heard: 520,
    hours: [16, 21],
    weathers: ["sunny"],
    biome: "sandstone",
    seen: 150,
    flee: 34,
    leaving: 4.4,
    away: 90,
    middle: 8,
    radius: 16,
    show: { hour: 18, weather: "sunny", from: 70 },
  },
  "axolotl-lanterne": {
    species: "axolotl-lanterne",
    prop: "rareaxolotl",
    hours: [20, 6],
    weathers: ["marsh-lights"],
    biome: "swamp",
    seen: 180,
    flee: 42,
    leaving: 4.6,
    away: 90,
    middle: 6,
    radius: 24,
    show: { hour: 23, weather: "marsh-lights", from: 85 },
  },
  "baleine-etoiles": {
    species: "baleine-etoiles",
    prop: "rarebaleine",
    hours: [20, 6],
    weathers: ["light-tide"],
    biome: "sea",
    seen: 210,
    flee: 40,
    leaving: 4,
    away: 90,
    middle: 8,
    radius: 52,
    show: { hour: 23, weather: "light-tide", from: 130 },
  },
  "bernard-kart": {
    species: "bernard-kart",
    prop: "rarebernard",
    hours: [8, 19],
    weathers: ["sunny"],
    biome: "beach",
    seen: 130,
    flee: 38,
    leaving: 10,
    away: 90,
    middle: 6,
    radius: 14,
    show: { hour: 12, weather: "sunny", from: 70 },
  },
  "tortue-ile": {
    species: "tortue-ile",
    prop: "raretortue",
    hours: [7, 19],
    weathers: ["sunny", "neutral"],
    biome: "sea",
    seen: 210,
    flee: 36,
    leaving: 5,
    away: 90,
    middle: 12,
    radius: 42,
    show: { hour: 12, weather: "sunny", from: 120 },
  },
  "perroquet-fantome": {
    species: "perroquet-fantome",
    prop: "rareperroquet",
    hours: [20, 6],
    weathers: ["sea-mist"],
    biome: "beach",
    seen: 170,
    flee: 36,
    leaving: 4,
    away: 90,
    middle: 5,
    float: 17,
    radius: 10,
    show: { hour: 23, weather: "sea-mist", from: 75 },
  },
} as const satisfies Record<string, RareKind>;

export type RareId = keyof typeof RARE_KINDS;

/** Est-ce sa météo */
export function inWeather(kind: RareKind, weather: string | null): boolean {
  return (
    kind.weathers.length === 0 ||
    (weather !== null && kind.weathers.includes(weather))
  );
}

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
