import type { TextKey } from "../../../shared/i18n/i18n.service";
import type { CarnetRegionId } from "../../hub/carnet/carnet-catalog";
import { ZONE_TUNES } from "../jazz/tunes";

/**
 * Toutes les musiques du jeu, pour l'écran Musiques. Un nouveau morceau s'y ajoute par
 * une ligne : son fichier (ou sa zone), sa pochette, l'indice de l'endroit où l'entendre.
 */
export type MusicFamily = "ride" | "race" | "fight" | "moment";

/** Un air de balade se joue avec l'orchestre ; un fichier se lit */
export type MusicSource =
  | { kind: "jazz"; zone: CarnetRegionId }
  | { kind: "file"; url: string; volume: number; loop?: MusicLoop };

/**
 * Une boucle dans un fichier (s) : ce qui précède `start` ne se joue qu'une fois. Le
 * fichier dépasse un peu `end`, pour se refermer sans trou (tools/music/themes.py --jeu)
 */
export interface MusicLoop {
  start: number;
  end: number;
}

export interface MusicTrack {
  id: string;
  title: string;
  family: MusicFamily;
  /** Où il se joue ; encore à entendre : où aller */
  place: TextKey;
  hint: TextKey;
  cover: string;
  source: MusicSource;
  /** Là dès le début (la musique des menus) */
  free?: boolean;
}

const RIDES: readonly [CarnetRegionId, string][] = [
  ["ville", "retro-city"],
  ["campagne", "moulins"],
  ["sakura", "temple-sakura"],
  ["bambou", "bambouseraie"],
  ["nord", "foret-potage"],
  ["toundra", "toundra-camp"],
  ["montagne", "frost-peak"],
  ["volcan", "lava-works"],
  ["basalte", "basalte-marches"],
  ["gres", "gres-belvedere"],
  ["desert", "oasis"],
  ["sud", "marais"],
  ["cote", "phares"],
];

const M4A = "assets/m4a/";
const CARNET = "assets/img/carnet/";

/** Le début et les dernières phases d'un boss */
export const BOSS_MUSIC = `${M4A}marche.m4a`;
export const BOSS_LAST_MUSIC = `${M4A}galop.m4a`;
/** Toutes les arènes (Suno, tools/music/loop-song.py) */
export const ARENA_MUSIC = `${M4A}bumper-brawl.m4a`;
/** Les duels des champions et leurs revanches (Suno) */
export const DUEL_MUSIC = `${M4A}champions-duel.m4a`;
/** Le combat de DJ Néon (Suno), à la vitesse de chaque phase : hub/boss/neon-track.ts */
export const NEON_TRACK_MUSIC = `${M4A}neon-showdown.m4a`;
export const NEON_LOOP: MusicLoop = { start: 29.185, end: 110.541 };
/** Tous les autres défis (Suno) */
export const CHALLENGE_MUSIC = `${M4A}beat-the-clock.m4a`;
/** L'ancienne musique des courses et des arènes, gardée au lecteur seulement */
export const FIRST_MUSIC = `${M4A}pixel-speedster.m4a`;
export const MENU_MUSIC = `${M4A}lap-of-leisure.m4a`;

/** Les thèmes de course, un par grande région (tools/music/race_themes.py --jeu) */
export type RaceTheme =
  | "coeur"
  | "jardins"
  | "nord"
  | "feu"
  | "sables"
  | "espace"
  | "station"
  | "gala"
  | "chics";
export const RACE_THEMES: Readonly<Record<RaceTheme, string>> = {
  jardins: `${M4A}petal-dash.m4a`,
  feu: `${M4A}lava-rush.m4a`,
  sables: `${M4A}crystal-clockwork.m4a`,
  espace: `${M4A}saucer-chase.m4a`,
  // (Suno, bouclés par tools/music/loop-song.py)
  coeur: `${M4A}island-heart.m4a`,
  nord: `${M4A}northern-run.m4a`,
  station: `${M4A}planetary-waltz.m4a`,
  gala: `${M4A}gala-waltz.m4a`,
  chics: `${M4A}riviera-grand-prix.m4a`,
};
/** Leur volume, réglé en course face aux moteurs et aux objets (le joueur, 2026-12-31) */
export const RACE_VOLUME = 0.81;
/** Leur titre, leur pochette, la fin de leur boucle, son début (s) */
const RACES: readonly [RaceTheme, string, string, number, number?][] = [
  ["coeur", "Island Heart", "tina", 96.926, 34.704],
  ["jardins", "Petal Dash", "ninja-maze", 120.543, 25.907],
  ["nord", "Northern Run", "valhalla", 170.407, 69.607],
  ["feu", "Lava Rush", "volcano-jungle", 168.161, 31.979],
  ["sables", "Crystal Clockwork", "gear-city", 123.562, 30.764],
  ["espace", "Saucer Chase", "alien-ship", 106.33, 7.58],
  ["station", "Planetary Waltz", "orbital-station", 154.259, 23.415],
  ["gala", "Gala Waltz", "gala", 113.465, 39.879],
  ["chics", "Riviera Grand Prix", "riviera", 151.213, 39.105],
];

/** Une fin de course, puis sa musique d'attente au classement */
export type RaceEnd = "won" | "placed" | "lost";
export const END_MUSIC: Readonly<Record<RaceEnd, string>> = {
  won: `${M4A}la-fete-continue.m4a`,
  placed: `${M4A}la-replique.m4a`,
  lost: `${M4A}petit-blues-penaud.m4a`,
};

/** Le podium d'une coupe : les quarante dernières secondes d'Island Heart */
export const PODIUM_MUSIC = `${M4A}podium.m4a`;

export const MUSIC_TRACKS: readonly MusicTrack[] = [
  ...RIDES.map(([zone, cover]): MusicTrack => ({
    id: ZONE_TUNES[zone].id,
    title: ZONE_TUNES[zone].name,
    family: "ride",
    place: `music.place.${zone}`,
    hint: `music.hint.${zone}`,
    cover: `${CARNET}${cover}.webp`,
    source: { kind: "jazz", zone },
  })),
  ...RACES.map(([theme, title, cover, end, start = 0.1]): MusicTrack => ({
    id: RACE_THEMES[theme].slice(M4A.length, -".m4a".length),
    title,
    family: "race",
    place: `music.place.race.${theme}`,
    hint: `music.hint.race.${theme}`,
    cover: `assets/img/coupes/${cover}.webp`,
    source: {
      kind: "file",
      url: RACE_THEMES[theme],
      volume: RACE_VOLUME,
      loop: { start, end },
    },
  })),
  {
    id: "bumper-brawl",
    title: "Bumper Brawl",
    family: "fight",
    place: "music.place.arenas",
    hint: "music.hint.arenas",
    cover: `${CARNET}dojo.webp`,
    source: {
      kind: "file",
      url: ARENA_MUSIC,
      volume: RACE_VOLUME,
      loop: { start: 51.423, end: 131.421 },
    },
  },
  {
    id: "champions-duel",
    title: "Champion's Duel",
    family: "fight",
    place: "music.place.duels",
    hint: "music.hint.duels",
    cover: `${CARNET}canyon-rouge.webp`,
    source: {
      kind: "file",
      url: DUEL_MUSIC,
      volume: RACE_VOLUME,
      loop: { start: 86.419, end: 132.559 },
    },
  },
  {
    id: "beat-the-clock",
    title: "Beat the Clock",
    family: "fight",
    place: "music.place.challenges",
    hint: "music.hint.challenges",
    cover: `${CARNET}gorge-rouage.webp`,
    source: {
      kind: "file",
      url: CHALLENGE_MUSIC,
      volume: RACE_VOLUME,
      loop: { start: 16.626, end: 77.426 },
    },
  },
  {
    id: "pixel-speedster",
    title: "Pixel Speedster",
    family: "fight",
    place: "music.place.first",
    hint: "music.hint.arenas",
    cover: `${CARNET}dojo.webp`,
    source: { kind: "file", url: FIRST_MUSIC, volume: 0.5 },
  },
  {
    id: "marche",
    title: "Marche",
    family: "fight",
    place: "music.place.boss",
    hint: "music.hint.boss",
    cover: `${CARNET}grand-dormeur.webp`,
    source: {
      kind: "file",
      url: BOSS_MUSIC,
      volume: 0.58,
      loop: { start: 0.1, end: 84.806 },
    },
  },
  {
    id: "galop",
    title: "Galop",
    family: "fight",
    place: "music.place.bossLast",
    hint: "music.hint.bossLast",
    cover: `${CARNET}observatoire-volcan.webp`,
    source: {
      kind: "file",
      url: BOSS_LAST_MUSIC,
      volume: 0.55,
      loop: { start: 0.1, end: 73.946 },
    },
  },
  {
    id: "dj-neon",
    title: "Neon Showdown",
    family: "fight",
    place: "music.place.neon",
    hint: "music.hint.neon",
    cover: `${CARNET}toit-neon.webp`,
    source: {
      kind: "file",
      url: NEON_TRACK_MUSIC,
      volume: RACE_VOLUME,
      loop: NEON_LOOP,
    },
  },
  {
    id: "lap-of-leisure",
    title: "Lap of Leisure",
    family: "moment",
    place: "music.place.menu",
    hint: "music.hint.menu",
    cover: "assets/img/roam/title.webp",
    source: { kind: "file", url: MENU_MUSIC, volume: 0.5 },
    free: true,
  },
  {
    id: "podium",
    title: "Island Heart (finale)",
    family: "moment",
    place: "music.place.podium",
    hint: "music.hint.podium",
    cover: `${CARNET}musee-tresors.webp`,
    source: { kind: "file", url: PODIUM_MUSIC, volume: 0.58 },
  },
  {
    id: "la-fete-continue",
    title: "La fête continue",
    family: "moment",
    place: "music.place.won",
    hint: "music.hint.won",
    cover: "assets/img/coupes/riviera.webp",
    source: {
      kind: "file",
      url: END_MUSIC.won,
      volume: 0.65,
      loop: { start: 8.842, end: 39.318 },
    },
  },
  {
    id: "la-replique",
    title: "La réplique",
    family: "moment",
    place: "music.place.placed",
    hint: "music.hint.placed",
    cover: "assets/img/coupes/gala.webp",
    source: {
      kind: "file",
      url: END_MUSIC.placed,
      volume: 0.9,
      loop: { start: 8.015, end: 43.571 },
    },
  },
  {
    id: "petit-blues-penaud",
    title: "Petit blues penaud",
    family: "moment",
    place: "music.place.lost",
    hint: "music.hint.lost",
    cover: "assets/img/coupes/urban-tour.webp",
    source: {
      kind: "file",
      url: END_MUSIC.lost,
      volume: 0.8,
      loop: { start: 8.538, end: 41.265 },
    },
  },
];

const BY_ID = new Map(MUSIC_TRACKS.map((track) => [track.id, track]));
const BY_FILE = new Map(
  MUSIC_TRACKS.flatMap((track) =>
    track.source.kind === "file" ? [[track.source.url, track] as const] : []
  )
);
const BY_ZONE = new Map(
  MUSIC_TRACKS.flatMap((track) =>
    track.source.kind === "jazz" ? [[track.source.zone, track] as const] : []
  )
);

export const trackOf = (id: string) => BY_ID.get(id);
/** Le morceau de ce fichier (aucun : pas au catalogue) */
export const trackOfFile = (url: string) => BY_FILE.get(url);
export const trackOfZone = (zone: CarnetRegionId) => BY_ZONE.get(zone);

/** Le fichier d'un morceau comme le jeu le lance : son volume, sa boucle */
export function soundOfFile(url: string) {
  const source = BY_FILE.get(url)?.source;
  return source?.kind === "file"
    ? { url, volume: source.volume, loop: true, span: source.loop }
    : { url, volume: 0.5, loop: true };
}

/**
 * La fin d'une épreuve : 1er ; dans les quatre premiers sans être dernier ; le reste
 * (un duel perdu, un kart éliminé)
 */
export function raceEnd(
  position: number,
  racers: number,
  out = false
): RaceEnd {
  if (position === 1 && !out) {
    return "won";
  }
  return !out && position <= 4 && position < racers ? "placed" : "lost";
}
