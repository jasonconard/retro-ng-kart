import { RACE_THEMES, RaceTheme, soundOfFile } from "./library/music-catalog";

/** Le thème de chaque course, un par grande région : à régler ici */
export const RACE_MUSICS: Readonly<Record<string, RaceTheme>> = {
  // Cœur de l'île, prélude (et l'archipel : track-race.ts)
  tina: "coeur",
  city: "coeur",
  "urban-tour": "coeur",
  harbour: "coeur",
  "robot-factory": "coeur",
  "toxic-lab": "coeur",
  "course-voisins": "coeur",
  // Jardins de l'ouest, sous la mer, les vagues
  "ninja-maze": "jardins",
  "sunken-city": "jardins",
  "wave-race": "jardins",
  // Grand Nord, circuit miniature
  "soup-forest": "nord",
  "mushroom-forest": "nord",
  valhalla: "nord",
  "frost-peak": "nord",
  "tiny-race": "nord",
  // Feu
  "volcano-jungle": "feu",
  "lava-works": "feu",
  // Sables : la gorge aux engrenages et la caverne de cristaux (pas le désert)
  "gear-city": "sables",
  "crystal-mine": "sables",
  // Espace
  "alien-ship": "espace",
  "orbital-station": "station",
  // Soirées chics
  gala: "gala",
  riviera: "chics",
};

/** Le son d'une course : son thème, sinon la musique de sa fiche (une arène, un boss) */
export function raceSound(course: {
  id: string;
  music?: string | null;
  musicVolume?: number;
}) {
  const theme = RACE_MUSICS[course.id];
  if (theme) {
    return soundOfFile(RACE_THEMES[theme]);
  }
  return course.music
    ? {
        ...soundOfFile(course.music),
        volume: course.musicVolume ?? 0.5,
      }
    : null;
}
