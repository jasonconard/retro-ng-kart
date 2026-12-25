/**
 * L'harmonie de l'île : la gamme, le timbre et la couleur selon le lieu, l'heure, le
 * temps et l'altitude. Rien de sonore ici : des nombres, que le directeur
 * (music-director.ts) et le synthé (music-synth.ts) suivent.
 *
 * Les gammes partagent presque toutes les notes de do majeur (fa lydien, ré dorien, mi
 * phrygien...) : passer d'un lieu à l'autre change la couleur sans fausse note.
 */
export type ScaleId =
  | "lydien"
  | "majeurPenta"
  | "mixolydien"
  | "dorien"
  | "mineurMelodique"
  | "mineurPenta"
  | "suspendu"
  | "inSen"
  | "phrygien"
  | "phrygienDominant";

/** Chaque gamme en demi-tons au-dessus de sa fondamentale */
export const SCALES: Record<ScaleId, readonly number[]> = {
  lydien: [0, 2, 4, 6, 7, 9, 11],
  majeurPenta: [0, 2, 4, 7, 9],
  mixolydien: [0, 2, 4, 5, 7, 9, 10],
  dorien: [0, 2, 3, 5, 7, 9, 10],
  mineurMelodique: [0, 2, 3, 5, 7, 9, 11],
  mineurPenta: [0, 3, 5, 7, 10],
  suspendu: [0, 2, 5, 7, 10],
  inSen: [0, 1, 5, 7, 10],
  phrygien: [0, 1, 3, 5, 7, 8, 10],
  phrygienDominant: [0, 1, 4, 5, 7, 8, 10],
};

export const SCALE_NAMES: Record<ScaleId, string> = {
  lydien: "lydien",
  majeurPenta: "pentatonique majeur",
  mixolydien: "mixolydien",
  dorien: "dorien",
  mineurMelodique: "mineur mélodique",
  mineurPenta: "pentatonique mineur",
  suspendu: "suspendu",
  inSen: "in-sen (japonais)",
  phrygien: "phrygien",
  phrygienDominant: "phrygien dominant",
};

export type Timbre = "piano" | "rhodes" | "cristal";

/** Ce que le jeu dit à la musique, à chaque image */
export interface MusicState {
  /** 0 à l'arrêt .. 1 à pleine vitesse */
  speed: number;
  drifting: boolean;
  boosting: boolean;
  airborne: boolean;
  /** Un autre kart : 0 loin .. 1 tout contre */
  near: number;
  biome: string | null;
  /** 0 le jour .. 1 la nuit */
  night: number;
  /** La pluie qui tombe, 0 à 1 */
  rain: number;
  /** 0 au bord de la mer .. 1 sur les sommets */
  altitude: number;
  /** Dans une grotte, un tunnel, une mine */
  cave: boolean;
}

/** La couleur musicale d'un endroit à un moment */
export interface MusicMood {
  scale: ScaleId;
  /** La fondamentale (note MIDI, vers le do central) */
  root: number;
  timbre: Timbre;
  /** L'ouverture du filtre à l'arrêt, 0 sourd .. 1 clair */
  brightness: number;
  /** La part de réverbération, 0 à 1 */
  reverb: number;
  /** Les silences allongés de ce facteur */
  rest: number;
  /** Une nappe sous les phrases */
  pad: boolean;
}

type GroundMood = Omit<MusicMood, "rest" | "pad"> & {
  rest?: number;
  pad?: boolean;
  /** Garde sa gamme la nuit et sous la pluie (elle fait le lieu) */
  own?: boolean;
};

const PLAIN: GroundMood = {
  scale: "lydien",
  root: 65,
  timbre: "piano",
  brightness: 0.6,
  reverb: 0.4,
};
const ASIAN: GroundMood = {
  scale: "inSen",
  root: 64,
  timbre: "piano",
  brightness: 0.55,
  reverb: 0.5,
  own: true,
};
const COLD: GroundMood = {
  scale: "suspendu",
  root: 62,
  timbre: "cristal",
  brightness: 0.55,
  reverb: 0.65,
  rest: 1.15,
};
const DARK: GroundMood = {
  scale: "phrygien",
  root: 52,
  timbre: "rhodes",
  brightness: 0.25,
  reverb: 0.6,
  rest: 1.4,
  pad: true,
  own: true,
};
const ARID: GroundMood = {
  scale: "mineurPenta",
  root: 57,
  timbre: "rhodes",
  brightness: 0.45,
  reverb: 0.5,
  rest: 1.2,
};

const GROUNDS: Record<string, GroundMood> = {
  meadow: PLAIN,
  sea: { ...PLAIN, scale: "majeurPenta", root: 60, timbre: "cristal" },
  beach: { ...PLAIN, scale: "majeurPenta", root: 60, timbre: "rhodes" },
  city: { ...PLAIN, scale: "mixolydien", root: 55, timbre: "rhodes" },
  forest: { ...PLAIN, scale: "majeurPenta", root: 67, brightness: 0.5 },
  taiga: { ...PLAIN, scale: "suspendu", root: 62 },
  sakura: ASIAN,
  bamboo: ASIAN,
  sandstone: ASIAN,
  snow: COLD,
  tundra: COLD,
  rock: { ...COLD, timbre: "piano" },
  jungle: { ...PLAIN, scale: "dorien", root: 62, timbre: "rhodes" },
  swamp: { ...PLAIN, scale: "dorien", root: 57, brightness: 0.35 },
  mushroom: { ...PLAIN, timbre: "cristal", reverb: 0.65, own: true },
  crystalwaste: { ...COLD, scale: "lydien", root: 65, own: true },
  desert: { ...ARID, scale: "phrygienDominant", root: 64, own: true },
  wasteland: ARID,
  gorge: ARID,
  redcanyon: ARID,
  volcano: DARK,
  helcrater: DARK,
  forgevalley: DARK,
  basalt: { ...DARK, timbre: "piano", brightness: 0.35 },
  blacksand: { ...DARK, timbre: "piano", brightness: 0.35 },
};

/** Au-dessus de ça : la nuit, la pluie, les sommets se jouent */
const NIGHT_FROM = 0.6;
const RAIN_FROM = 0.3;
const HIGH_FROM = 0.6;

/** La couleur de l'endroit : la grotte, puis les lieux forts, les sommets, le temps */
export function moodOf(state: MusicState): MusicMood {
  if (state.cave) {
    return { ...DARK, reverb: 0.85, rest: 1.5, pad: true };
  }
  const ground = (state.biome && GROUNDS[state.biome]) || PLAIN;
  const mood: MusicMood = {
    scale: ground.scale,
    root: ground.root,
    timbre: ground.timbre,
    brightness: ground.brightness,
    reverb: ground.reverb,
    rest: ground.rest ?? 1,
    pad: ground.pad ?? false,
  };
  const night = state.night >= NIGHT_FROM;
  const wet = state.rain >= RAIN_FROM;
  if (!ground.own) {
    if (state.altitude >= HIGH_FROM) {
      mood.scale = "suspendu";
      mood.root = 62;
      mood.reverb = Math.max(mood.reverb, 0.7);
      mood.pad = true;
    } else if (night) {
      mood.scale = "dorien";
      mood.root = 62;
    } else if (wet) {
      mood.scale = "mineurMelodique";
      mood.root = 57;
    }
  }
  // (la nuit et la pluie : plus sourd, plus rare, partout)
  if (night) {
    mood.brightness *= 0.75;
    mood.rest *= 1.2;
    // (une octave plus bas : les mêmes notes)
    mood.root -= mood.root > 60 ? 12 : 0;
  }
  if (wet) {
    mood.brightness *= 0.8;
    mood.reverb = Math.min(1, mood.reverb + 0.1);
  }
  return mood;
}

/** Une note de la gamme : le degré 0 est la fondamentale, il monte et descend sans fin */
export function pitchOf(mood: MusicMood, degree: number): number {
  const scale = SCALES[mood.scale];
  const octave = Math.floor(degree / scale.length);
  return mood.root + octave * 12 + scale[degree - octave * scale.length];
}

const NOTE_NAMES = [
  "do",
  "do♯",
  "ré",
  "mi♭",
  "mi",
  "fa",
  "fa♯",
  "sol",
  "la♭",
  "la",
  "si♭",
  "si",
];

/** La gamme en toutes lettres (la page d'écoute) : « fa lydien » */
export function moodName(mood: MusicMood): string {
  return `${NOTE_NAMES[((mood.root % 12) + 12) % 12]} ${SCALE_NAMES[mood.scale]}`;
}
