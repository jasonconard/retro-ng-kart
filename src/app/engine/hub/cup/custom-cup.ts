import { CIRCUITS, DIFFICULTIES } from "../../../menu/catalog";
import { RACE_RULES, Rules } from "../../models/rules";
import { cupCoins } from "./cup-run";

/**
 * La COUPE À COMPOSER, en données pures : ses circuits dans l'ordre voulu, ses réglages,
 * ce que ceux-ci donnent à chaque course et aux pièces. Gardée par custom-cup.service.ts,
 * courue comme les autres (cup-run.ts), composée chez l'organisateur du village.
 */

/** Sa coupe, dans une coupe en cours (CupRun.cup) */
export const CUSTOM_CUP = "custom";
export const CUP_SLOTS = 5;
export const MIN_RACES = 2;
export const MAX_RACES = 8;
export const CUP_NAME_LENGTH = 24;

export const CUP_LENGTHS = ["short", "normal", "long"] as const;
export const CUP_RIVALS = [1, 2, 3, 4, 5, 6, 7] as const;
export const CUP_HOURS = ["island", "day", "evening", "night"] as const;
export const CUP_WEATHERS = ["island", "dry", "rain"] as const;

export interface CupSettings {
  /** La cylindrée (menu/catalog.ts, DIFFICULTIES) */
  cc: string;
  length: (typeof CUP_LENGTHS)[number];
  opponents: number;
  /** « island » : comme sur l'île en ce moment */
  hour: (typeof CUP_HOURS)[number];
  weather: (typeof CUP_WEATHERS)[number];
  items: boolean;
}

/** Ce que l'on compose : avant même d'être gardé */
export interface CupDraft {
  id: string;
  name: string;
  races: string[];
  settings: CupSettings;
}

/** Une coupe gardée, sa meilleure place avec ces circuits et ces réglages (0 : aucune) */
export interface CustomCup extends CupDraft {
  best: number;
}

export const CUP_SETTINGS: CupSettings = {
  cc: "cc100",
  length: "normal",
  opponents: 7,
  hour: "island",
  weather: "island",
  items: true,
};

/** Les circuits au choix : ceux de l'île (« illusions » n'y est pas), noms courts */
export const CUP_TRACKS: readonly { id: string; name: string }[] = [
  { id: "city", name: "Retro City" },
  { id: "harbour", name: "Neon Harbour" },
  { id: "frost-peak", name: "Frost Peak" },
  { id: "lava-works", name: "Lava Works" },
  { id: "soup-forest", name: "Forêt Potage" },
  { id: "ninja-maze", name: "Dédale Ninja" },
  { id: "volcano-jungle", name: "Jungle Volcanique" },
  { id: "valhalla", name: "Valhalla" },
  { id: "robot-factory", name: "Usine de robots" },
  { id: "toxic-lab", name: "Labo Toxique" },
  { id: "alien-ship", name: "Vaisseau alien" },
  { id: "orbital-station", name: "Station orbitale" },
  { id: "crystal-mine", name: "Mine de cristaux" },
  { id: "mushroom-forest", name: "Champignons" },
  { id: "gear-city", name: "Cité rouage" },
  { id: "sunken-city", name: "Cité engloutie" },
  { id: "tina", name: "Circuit Tina" },
  { id: "urban-tour", name: "Visite Urbaine" },
  { id: "gala", name: "Soirée de Gala" },
  { id: "riviera", name: "Grand Prix Riviera" },
];

export const isCupTrack = (id: unknown): id is string =>
  CUP_TRACKS.some((track) => track.id === id);

export const trackName = (id: string): string =>
  CUP_TRACKS.find((track) => track.id === id)?.name ?? id;

/**
 * Les circuits dont la photo reste à prendre (coupes/<id>.webp, 400 × 225), et celle
 * montrée en attendant. La photo prise : retirer sa ligne (custom-cup.spec.ts y veille)
 */
export const TRACK_PHOTOS_AWAITED: Readonly<Record<string, string>> = {};

export const trackPhoto = (id: string): string =>
  `./assets/img/coupes/${TRACK_PHOTOS_AWAITED[id] ?? id}.webp`;

/** Deux coupes qui se courent pareil : la meilleure place reste */
export const cupKey = ({ races, settings: s }: CupDraft): string =>
  [...races, s.cc, s.length, s.opponents, s.hour, s.weather, s.items].join();

/** La part de tours de chaque longueur */
const LENGTHS = { short: 0.5, normal: 1, long: 1.5 } as const;

/** Les tours d'un circuit, selon les siens : 3 → 2, 3 ou 5 ; 2 → 1, 2 ou 3 */
export function cupLaps(id: string, length: CupSettings["length"]): number {
  const own =
    CIRCUITS.find((circuit) => circuit.id === id)?.laps ?? RACE_RULES.laps ?? 3;
  return Math.max(1, Math.ceil(own * LENGTHS[length]));
}

/** La part des pièces d'une course normale : moins de tours, moins de rivaux, moins */
export const cupShare = ({ length, opponents }: CupSettings): number =>
  (LENGTHS[length] * opponents) / 7;

/** Les pièces de la coupe finie : celles des autres, selon ses courses et ses réglages */
export function customCoins(
  place: number,
  races: number,
  settings: CupSettings
): number {
  const coins = (cupCoins(place) * races * cupShare(settings)) / 4;
  return Math.round(coins / 5) * 5;
}

/** Les heures de la journée choisie */
const HOURS = { island: null, day: 13, evening: 19, night: 23 } as const;
/** Là où il neige, il ne pleut pas */
const SNOWY = "frost-peak";

/** Ce que l'île prend pour cette course : l'heure, la météo (null : les siennes) */
export function cupSky(
  id: string,
  { hour, weather }: CupSettings
): Rules["sky"] {
  const rain = id === SNOWY ? "snow" : "rainy";
  return {
    hour: HOURS[hour],
    weather: { island: null, dry: "neutral", rain }[weather],
  };
}

/** Les règles d'une course de coupe ; `settings` : celles d'une coupe composée */
export function cupRules(
  id: string,
  cc: string,
  rivals: string[] | null,
  settings?: CupSettings
): Rules {
  return {
    ...RACE_RULES,
    difficulty:
      DIFFICULTIES.find((one) => one.id === cc)?.value ?? RACE_RULES.difficulty,
    laps: cupLaps(id, settings?.length ?? "normal"),
    opponentIds: rivals ?? undefined,
    ...(settings && {
      opponents: settings.opponents,
      items: settings.items,
      sky: cupSky(id, settings),
    }),
  };
}

// ---- Les noms tirés au sort ----

const NAMES = {
  fr: {
    first: ["Coupe", "Trophée", "Grand Prix", "Tournoi"],
    // (avec leur article, sous les CUP_NAME_LENGTH signes après le plus long début)
    then: [
      "du Radis",
      "du Pneu Mou",
      "des Moufles",
      "du Boulon",
      "des Canards",
      "du Fromage",
      "de la Loutre",
      "du Klaxon",
      "du Navet",
      "des Gaufres",
      "du Hibou",
      "du Poulpe",
      "des Tongs",
      "du Cactus",
      "de la Purée",
      "du Bigorneau",
    ],
  },
  en: {
    first: ["Cup", "Trophy", "Grand Prix", "Derby"],
    then: [
      "Radish",
      "Flat Tyre",
      "Mitten",
      "Loose Bolt",
      "Duck",
      "Cheese",
      "Otter",
      "Honking",
      "Turnip",
      "Waffle",
      "Owl",
      "Octopus",
      "Flip-Flop",
      "Cactus",
      "Mashed",
      "Pickle",
    ],
  },
};

export function drawName(
  language: "fr" | "en",
  random: () => number = Math.random
): string {
  const pick = (list: readonly string[]) =>
    list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const { first, then } = NAMES[language];
  return language === "fr"
    ? `${pick(first)} ${pick(then)}`
    : `${pick(then)} ${pick(first)}`;
}

/** Des circuits tirés au sort, tous différents */
export function drawRaces(
  count: number,
  random: () => number = Math.random,
  fits: (id: string) => boolean = () => true
): string[] {
  const left = CUP_TRACKS.map(({ id }) => id).filter(fits);
  return Array.from(
    { length: Math.min(count, left.length) },
    () => left.splice(Math.floor(random() * left.length), 1)[0]
  );
}

/** Une course déplacée (la liste d'avant n'est pas touchée) */
export function moveRace(
  races: readonly string[],
  from: number,
  to: number
): string[] {
  const next = [...races];
  if (from in next && to in next) {
    next.splice(to, 0, next.splice(from, 1)[0]);
  }
  return next;
}

// ---- La relecture d'une sauvegarde ----

const oneOf = <T>(value: unknown, list: readonly T[], or: T): T =>
  list.includes(value as T) ? (value as T) : or;

export function cleanSettings(data: unknown): CupSettings {
  const s = (data && typeof data === "object" ? data : {}) as CupSettings;
  return {
    cc: oneOf(
      s.cc,
      DIFFICULTIES.map(({ id }) => id as string),
      CUP_SETTINGS.cc
    ),
    length: oneOf(s.length, CUP_LENGTHS, CUP_SETTINGS.length),
    opponents: oneOf<number>(s.opponents, CUP_RIVALS, CUP_SETTINGS.opponents),
    hour: oneOf(s.hour, CUP_HOURS, CUP_SETTINGS.hour),
    weather: oneOf(s.weather, CUP_WEATHERS, CUP_SETTINGS.weather),
    items: s.items !== false,
  };
}

export const cleanName = (name: unknown): string =>
  typeof name === "string"
    ? name.replace(/\s+/g, " ").trim().slice(0, CUP_NAME_LENGTH).trim()
    : "";

/** Une coupe gardée relue : null si elle n'en est pas une */
export function cleanCustom(data: unknown): CustomCup | null {
  const cup = data as Partial<CustomCup> | null;
  if (!cup || typeof cup !== "object" || !Array.isArray(cup.races)) {
    return null;
  }
  const races = cup.races.filter(isCupTrack).slice(0, MAX_RACES);
  const name = cleanName(cup.name);
  if (typeof cup.id !== "string" || races.length === 0 || !name) {
    return null;
  }
  const whole = races.length === cup.races.length;
  const best = Number.isInteger(cup.best) ? cup.best! : 0;
  return {
    id: cup.id,
    name,
    races,
    settings: cleanSettings(cup.settings),
    best: whole && best >= 1 && best <= 8 ? best : 0,
  };
}
