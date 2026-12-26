import type { CarnetRegionId } from "../../hub/carnet/carnet-catalog";
import { Chord, chordOf, midiOf, transpose } from "./theory";

/** Les instruments enregistrés (assets/music, tools/music/instruments.py) */
export type Instrument =
  | "basse"
  | "batterie"
  | "piano"
  | "vibraphone"
  | "trompette"
  | "sourdine"
  | "clarinette"
  | "flute"
  | "harpe";

/** Une note de mélodie : son temps dans la mesure (0 à 4), sa hauteur, sa durée */
export interface MelodyNote {
  beat: number;
  midi: number;
  length: number;
  /** Jouée tout bas : un écho */
  soft?: true;
}

/**
 * Le pas du morceau : la croche balancée (swing, marche, valse) ou droite (droit, bossa),
 * et ce que jouent la basse, le piano et la batterie (arranger.ts)
 */
export type Feel = "swing" | "droit" | "bossa" | "valse" | "marche";

/** Combien de temps dans une mesure */
export function beatsOf(feel: Feel): 3 | 4 {
  return feel === "valse" ? 3 : 4;
}

export interface TuneBar {
  /** Un accord, ou deux de deux temps */
  chords: readonly Chord[];
  melody: readonly MelodyNote[];
}

/** Qui mène la mélodie, et à quelle octave de ce qui est écrit */
export interface Lead {
  instrument: Instrument;
  octave: number;
}

export interface Tune {
  id: string;
  /** Sa grande région : son motif à l'entrée et dans l'air */
  region: MusicRegion;
  name: string;
  /** La tonique, 0 à 11, et son mode : le pont vers ce morceau y conduit */
  tonic: number;
  minor: boolean;
  /** Temps par minute : le jour, la nuit */
  bpm: number;
  nightBpm: number;
  feel: Feel;
  /** L'ordre des parties : « AABA » ; « a » : le même air, une autre fin */
  form: string;
  parts: Readonly<Record<string, readonly TuneBar[]>>;
  /** Qui mène le jour, la nuit, et qui lui répond */
  day: Lead;
  night: Lead;
  reply: Lead;
  /** Qui pose les accords */
  comp: "piano" | "harpe";
}

/** « 0:G4:.5 .5:Bb4:.5:p » : temps, note, durée, « p » si elle se joue tout bas */
function melody(text: string): MelodyNote[] {
  return text
    .split(" ")
    .filter(Boolean)
    .map((one) => {
      const [beat, note, length, soft] = one.split(":");
      return {
        beat: Number(beat),
        midi: midiOf(note),
        length: Number(length),
        ...(soft ? { soft: true as const } : {}),
      };
    });
}

/** Des mesures : « accords », « mélodie », « accords », « mélodie »… */
function part(...lines: string[]): TuneBar[] {
  const bars: TuneBar[] = [];
  for (let n = 0; n < lines.length; n += 2) {
    bars.push({
      chords: lines[n].split(" ").map(chordOf),
      melody: melody(lines[n + 1]),
    });
  }
  return bars;
}

/** Une grande région de l'île : ses zones partagent un motif */
export type MusicRegion = "coeur" | "jardins" | "nord" | "feu" | "sables";

export interface Motif {
  name: string;
  /** Deux mesures sur un deux-cinq (Gm7, C9), à quatre temps, et en valse */
  four: readonly TuneBar[];
  three?: readonly TuneBar[];
}

/**
 * Un motif par région, tous choisis à l'oreille par le joueur le 2026-12-26. « Filature
 * douce » (sol si♭ ré FA mi ré si♭ DO) est le leitmotiv du jeu ; les autres sont ses
 * cousins, faits des mêmes notes : renversées, étirées, sur un autre rythme. Écrits sur un
 * deux-cinq, ils se glissent dans tous les morceaux, là où ils passent par un deux-cinq.
 */
export const MOTIFS: Readonly<Record<MusicRegion, Motif>> = {
  coeur: {
    name: "Filature douce",
    four: part(
      "Gm7",
      "0:G4:.5 .5:Bb4:.5 1:D5:.5 1.5:F5:1.5 3:E5:.5 3.5:D5:.5",
      "C9",
      "0:Bb4:.5 .5:C5:2.5"
    ),
    // (la note tenue raccourcie : l'air tient en trois temps)
    three: part(
      "Gm7",
      "0:G4:.5 .5:Bb4:.5 1:D5:.5 1.5:F5:.5 2:E5:.5 2.5:D5:.5",
      "C9",
      "0:Bb4:.5 .5:C5:2"
    ),
  },
  jardins: {
    name: "Pétale qui tombe",
    four: part(
      "Gm7",
      "0:F5:1 1:D5:.5 1.5:Bb4:.5 2:G4:1 3:Bb4:1",
      "C9",
      "0:D5:1.5 1.5:C5:1.5"
    ),
  },
  nord: {
    name: "Aurore",
    four: part(
      "Gm7",
      "0:G4:1 1:C5:.5 1.5:D5:.5 2:G5:2",
      "C9",
      "0:F5:.5 .5:Bb4:.5 1:C5:2"
    ),
    three: part(
      "Gm7",
      "0:G4:.5 .5:C5:.5 1:D5:.5 1.5:G5:1.5",
      "C9",
      "0:F5:.5 .5:Bb4:.5 1:C5:1.5"
    ),
  },
  feu: {
    name: "Pieds brûlés",
    four: part(
      "Gm7",
      "0:D5:.5 .5:C#5:.5 1:D5:.5 2:F5:.5 2.5:D5:.5 3.5:Bb4:.5",
      "C9",
      "0:C5:.5 1:Bb4:.5 1.5:C5:1"
    ),
    three: part(
      "Gm7",
      "0:D5:.5 .5:C#5:.5 1:D5:.5 1.5:F5:.5 2:D5:.5 2.5:Bb4:.5",
      "C9",
      "0:C5:.5 .5:Bb4:.5 1:C5:1.5"
    ),
  },
  sables: {
    name: "Pas de caravane",
    four: part(
      "Gm7",
      "0:G4:1 1:Bb4:.5 1.5:G4:.5 2:D5:1 3:C#5:.5 3.5:D5:.5",
      "C9",
      "0:Bb4:.5 .5:C5:2"
    ),
  },
};
/** La fondamentale de leur premier accord : ce qui les transpose */
export const MOTIF_ROOT = 7;

/** Le motif d'une région, monté ou descendu de `by` demi-tons, à quatre temps ou à trois */
export function motifAt(
  region: MusicRegion,
  by: number,
  beats: 3 | 4 = 4
): TuneBar[] {
  const { name, four, three } = MOTIFS[region];
  const bars = beats === 3 ? three : four;
  if (!bars) {
    throw new Error(`« ${name} » n'est pas écrit en valse`);
  }
  return bars.map((bar) => ({
    chords: bar.chords.map((chord) => transpose(chord, by)),
    melody: bar.melody.map((note) => ({ ...note, midi: note.midi + by })),
  }));
}

const FILATURE: Tune = {
  id: "filature",
  region: "coeur",
  name: "Filature douce",
  tonic: 7,
  minor: true,
  bpm: 114,
  nightBpm: 94,
  feel: "swing",
  form: "AABA",
  parts: {
    A: [
      ...motifAt("coeur", 0),
      ...part(
        "Gm7",
        "0:G4:.5 .5:Bb4:.5 1:D5:.5 1.5:F5:1.5 3:E5:.5 3.5:D5:.5",
        "C9",
        "0:F5:.5 .5:G5:2.5",
        "Ebmaj7",
        "0:G4:.5 .5:Bb4:.5 1:D5:.5 1.5:G5:1.5 3:F5:.5 3.5:D5:.5",
        "D7b9",
        "0:C5:.5 .5:A4:1 2:F#4:.5 2.5:A4:.5 3:C5:1",
        "Gm6",
        "0:Bb4:.5 .5:A4:.5 1:G4:1 2.5:F4:.5 3:F#4:.5",
        "Gm6",
        "0:G4:2"
      ),
    ],
    B: part(
      "Cm7",
      "0:Eb5:1 1:D5:.5 1.5:C5:1 3:G4:.5 3.5:Bb4:.5",
      "F7",
      "0:A4:1.5 1.5:C5:.5 2:Eb5:2",
      "Bbmaj7",
      "0:D5:1 1:C5:.5 1.5:Bb4:1 3:F4:.5 3.5:A4:.5",
      "Ebmaj7",
      "0:G4:1.5 1.5:Bb4:.5 2:D5:2",
      "Am7b5",
      "0:C5:1 1:Bb4:.5 1.5:A4:1 3:Eb5:.5 3.5:D5:.5",
      "D7b9",
      "0:C5:1.5 1.5:A4:.5 2:F#4:2",
      "Gm6",
      "0:G4:.5 .5:Bb4:.5 1:D5:.5 1.5:E5:2",
      "D7b9",
      "1:D5:.5 1.5:C5:.5 2:A4:1 3:F#4:1"
    ),
  },
  day: { instrument: "vibraphone", octave: 0 },
  night: { instrument: "sourdine", octave: 0 },
  reply: { instrument: "trompette", octave: 0 },
  comp: "piano",
};

const CHEMIN: Tune = {
  id: "chemin",
  region: "coeur",
  name: "Chemin creux",
  tonic: 5,
  minor: false,
  bpm: 120,
  nightBpm: 98,
  feel: "swing",
  form: "AABA",
  parts: {
    A: part(
      "F6",
      "0:C5:.5 .5:A4:.5 1:C5:1 2.5:D5:1.5",
      "D7",
      "0:C5:1 1:A4:1 2.5:G#4:.5 3:A4:1",
      "Gm7",
      "0:Bb4:.5 .5:G4:.5 1:Bb4:1 2.5:D5:1.5",
      "C7",
      "0:C5:1 1:Bb4:1 2.5:F#4:.5 3:G4:1",
      "F7",
      "0:C5:.5 .5:A4:.5 1:C5:1 2.5:Eb5:1.5",
      "Bb6 Bdim",
      "0:D5:1 1:Bb4:1 2.5:B4:.5 3:D5:1",
      "Gm7 C7",
      "0:Bb4:.5 .5:A4:.5 1:G4:1 2:E4:.5 2.5:G4:.5 3:Bb4:1",
      "F6",
      "0:G#4:.5 .5:A4:.5 1:F4:2"
    ),
    B: [
      ...part(
        "Bbmaj7",
        "0:D5:1.5 1.5:C5:.5 2:Bb4:1 3:D5:1",
        "Bdim",
        "0:F5:1.5 1.5:D5:.5 2:B4:2",
        "F6",
        "0:C5:1.5 1.5:A4:.5 2:C5:1 3:F5:1",
        "D7",
        "0:F#5:1.5 1.5:E5:.5 2:C5:2"
      ),
      // (le motif, à sa hauteur d'origine : le deux-cinq du morceau)
      ...motifAt("coeur", 0),
      ...part(
        "Gm7",
        "0:Bb4:.5 .5:D5:.5 1:F5:1 2.5:D5:1.5",
        "C7",
        "0:C5:1 1:Bb4:.5 1.5:G4:.5 2:E4:2"
      ),
    ],
  },
  day: { instrument: "clarinette", octave: 0 },
  night: { instrument: "piano", octave: 0 },
  reply: { instrument: "vibraphone", octave: 0 },
  comp: "piano",
};

const PETALES: Tune = {
  id: "petales",
  region: "jardins",
  name: "Pétales",
  tonic: 2,
  minor: true,
  bpm: 92,
  nightBpm: 76,
  feel: "droit",
  form: "AABA",
  parts: {
    A: part(
      "Dm7",
      "0:A5:1.5 1.5:G5:.5 2:F5:1 3:D5:1",
      "Dm7",
      "0:C5:.5 .5:D5:3",
      "Bbmaj7",
      "0:F5:1 1:G5:.5 1.5:A5:1.5 3:C6:1",
      "C6",
      "0:G5:3",
      "Dm7",
      "0:A5:1.5 1.5:C6:.5 2:D6:2",
      "Am7",
      "0:C6:1 1:A5:.5 1.5:G5:.5 2:E5:2",
      "Bbmaj7",
      "0:F5:1 1:D5:1 2:F5:.5 2.5:G5:1.5",
      "Asus",
      "0:E5:1 1:D5:.5 1.5:E5:2.5"
    ),
    B: [
      ...motifAt("jardins", 0),
      ...part(
        "Fmaj7",
        "0:C6:1 1:A5:.5 1.5:G5:.5 2:E5:2",
        "Bbmaj7",
        "0:D5:1 1:F5:1 2:A5:2",
        "Gm7",
        "0:Bb5:1 1:A5:.5 1.5:G5:.5 2:D5:2",
        "C9",
        "0:E5:1 1:G5:1 2:D6:2",
        "Em7b5 A7b9",
        "0:D6:1 1:Bb5:1 2:C#6:1 3:Bb5:1",
        "Dm7",
        "0:A5:3"
      ),
    ],
  },
  day: { instrument: "flute", octave: 0 },
  night: { instrument: "vibraphone", octave: 0 },
  reply: { instrument: "harpe", octave: 0 },
  comp: "harpe",
};

const SIESTE: Tune = {
  id: "sieste",
  region: "jardins",
  name: "La sieste du panda",
  tonic: 4,
  minor: true,
  bpm: 100,
  nightBpm: 84,
  feel: "droit",
  form: "AABA",
  parts: {
    // (des gouttes sur les bambous : trois notes, un silence)
    A: part(
      "Em7",
      "0:E5:.5 .5:B4:.5 1.5:D5:1",
      "Em7",
      "2:G5:.5 2.5:E5:1",
      "Cmaj7",
      "0:E5:.5 .5:B4:.5 1.5:G4:1",
      "D6",
      "2:A4:.5 2.5:B4:1.5",
      "Am7",
      "0:C5:.5 .5:E5:.5 1.5:G5:1 3:A5:.5 3.5:G5:.5",
      "Bm7",
      "0:F#5:.5 .5:D5:2",
      "Cmaj7 D6",
      "0:E5:.5 .5:G5:.5 1:B5:1 2.5:A5:.5 3:F#5:.5",
      "Em7",
      "0:G5:.5 .5:E5:2"
    ),
    B: [
      ...part(
        "Gmaj7",
        "0:B5:1.5 1.5:A5:.5 2:D5:1.5",
        "Cmaj7",
        "0:G5:1.5 1.5:E5:.5 2:B4:1.5"
      ),
      ...motifAt("jardins", 2),
      ...part(
        "Gmaj7",
        "0:D5:.5 1:D5:.5 2:D5:.5 2.5:E5:.5 3:G5:1",
        "F#m7b5",
        "0:A5:1 1.5:E5:.5 2:C5:1.5",
        "B7b9",
        "0:D#5:1 1:F#5:1 2:A5:1 3:C6:1",
        "Em7",
        "0:B5:2.5"
      ),
    ],
  },
  day: { instrument: "harpe", octave: 0 },
  night: { instrument: "flute", octave: 0 },
  reply: { instrument: "clarinette", octave: 0 },
  comp: "piano",
};

const COPEAUX: Tune = {
  id: "copeaux",
  region: "nord",
  name: "La marche des copeaux",
  tonic: 10,
  minor: false,
  bpm: 104,
  nightBpm: 88,
  feel: "marche",
  form: "AABA",
  parts: {
    // (une clarinette grave qui boite un peu, la hache sur l'épaule)
    A: part(
      "Bb6",
      "0:F4:.5 .5:D4:.5 1:F4:.5 1.5:Bb4:.5 2.5:A4:.5 3:G4:1",
      "Bb6",
      "0:F4:1 1.5:D4:.5 2:F4:1",
      "Gm7",
      "0:G4:.5 .5:D4:.5 1:G4:.5 1.5:Bb4:.5 2.5:A4:.5 3:G4:1",
      "C7",
      "0:E4:1 1.5:G4:.5 2:Bb4:1.5",
      "Eb6",
      "0:Eb5:1 1:D5:.5 1.5:C5:1 2.5:Bb4:.5 3:G4:1",
      "Edim",
      "0:E4:.5 .5:G4:.5 1:Bb4:1 2:Db5:1 3:Bb4:1",
      "Bb6 F7",
      "0:F4:1 1:D5:1 2:C5:.5 2.5:A4:.5 3:F4:1",
      "Bb6",
      "0:Bb4:1 1.5:F4:.5 2:Bb4:1"
    ),
    B: [
      ...part(
        "Eb6",
        "0:G4:1.5 1.5:Bb4:.5 2:Eb5:1 3:G5:1",
        "Edim",
        "0:E5:1.5 1.5:Db5:.5 2:Bb4:1.5"
      ),
      ...motifAt("nord", -7),
      ...part(
        "Dm7",
        "0:F4:.5 .5:A4:.5 1:C5:1 2.5:D5:.5 3:C5:1",
        "G7",
        "0:B4:1 1:A4:.5 1.5:G4:.5 2:F4:1.5",
        "Cm7",
        "0:Eb4:.5 .5:G4:.5 1:Bb4:1 2:D5:1 3:C5:1",
        "F7",
        "0:A4:.5 .5:C5:.5 1:Eb5:.5 1.5:D5:.5 2.5:C5:.5 3:A4:.5"
      ),
    ],
  },
  day: { instrument: "clarinette", octave: 0 },
  night: { instrument: "sourdine", octave: 0 },
  reply: { instrument: "piano", octave: 0 },
  comp: "piano",
};

const AURORE: Tune = {
  id: "aurore",
  region: "nord",
  name: "Aurore à trois temps",
  tonic: 4,
  minor: false,
  bpm: 96,
  nightBpm: 80,
  feel: "valse",
  form: "AaBa",
  parts: {
    // (des notes longues qui restent en l'air, comme l'aurore)
    A: part(
      "Emaj7",
      "0:B5:2 2:G#5:1",
      "Amaj7",
      "0:D#5:3",
      "Emaj7",
      "0:B5:2 2:C#6:1",
      "Amaj7",
      "0:G#5:3",
      "G#m7",
      "0:F#5:1 1:G#5:1 2:B5:1",
      "C#m7",
      "0:E5:2 2:D#5:1",
      "F#m7",
      "0:C#5:1 1:E5:1 2:G#5:1",
      "Bsus",
      "0:F#5:2.5"
    ),
    a: part(
      "Emaj7",
      "0:B5:2 2:G#5:1",
      "Amaj7",
      "0:D#5:3",
      "Emaj7",
      "0:B5:2 2:C#6:1",
      "Amaj7",
      "0:G#5:3",
      "G#m7",
      "0:F#5:1 1:G#5:1 2:B5:1",
      "C#m7",
      "0:E5:2 2:D#5:1",
      "B7",
      "0:C#5:1 1:F#5:1 2:D#5:1",
      "E6",
      "0:E5:2.5"
    ),
    B: [
      ...part(
        "C#m7",
        "0:G#5:1.5 1.5:F#5:.5 2:E5:1",
        "F#7",
        "0:C#5:1 1:D#5:2",
        "Bmaj7",
        "0:F#5:1.5 1.5:E5:.5 2:D#5:1",
        "G#m7",
        "0:B4:3"
      ),
      ...motifAt("nord", -1, 3),
      ...part(
        "Emaj7",
        "0:G#5:1 1:F#5:1 2:E5:1",
        "B7",
        "0:D#5:1 1:E5:1 2:F#5:1"
      ),
    ],
  },
  day: { instrument: "vibraphone", octave: 0 },
  night: { instrument: "harpe", octave: 0 },
  reply: { instrument: "flute", octave: 0 },
  comp: "piano",
};

const ECHO: Tune = {
  id: "echo",
  region: "nord",
  name: "L'écho du refuge",
  tonic: 0,
  minor: false,
  bpm: 126,
  nightBpm: 100,
  feel: "swing",
  form: "AABA",
  parts: {
    // (un appel de trompette, la montagne qui répond tout bas)
    A: part(
      "C6",
      "0:G4:.5 .5:C5:.5 1:E5:2",
      "C6",
      "1:G4:.5:p 1.5:C5:.5:p 2:E5:1.5:p",
      "Am7",
      "0:A4:.5 .5:C5:.5 1:G5:2",
      "Am7",
      "1:A4:.5:p 1.5:C5:.5:p 2:G5:1.5:p",
      "Fmaj7",
      "0:A5:1 1:G5:.5 1.5:E5:1 3:C5:1",
      "Fm6",
      "0:Ab4:.5 .5:C5:.5 1:D5:1 2.5:F5:1.5",
      "C6 G7",
      "0:E5:1 1:D5:.5 1.5:C5:.5 2:B4:1 3:D5:1",
      "C6",
      "0:C5:2.5"
    ),
    B: [
      ...part(
        "Em7",
        "0:B4:1 1:G5:1.5 3:F#5:.5 3.5:E5:.5",
        "A7",
        "0:C#5:1.5 1.5:E5:.5 2:G5:1.5"
      ),
      ...motifAt("nord", -5),
      ...part(
        "Dm7",
        "0:F5:1 1:E5:.5 1.5:D5:1 3:A4:1",
        "Ebdim",
        "0:F#5:1 1:D#5:.5 1.5:C5:1 3:A4:1",
        "Em7 A7",
        "0:G5:1 1:E5:1 2:C#5:1 3:G4:1",
        "Dm7 G7",
        "0:F5:.5 .5:D5:.5 1:A4:1 2:B4:.5 2.5:D5:.5 3:G4:1"
      ),
    ],
  },
  day: { instrument: "trompette", octave: 0 },
  night: { instrument: "clarinette", octave: 0 },
  reply: { instrument: "vibraphone", octave: 0 },
  comp: "piano",
};

const BRAISES: Tune = {
  id: "braises",
  region: "feu",
  name: "Pieds nus sur les braises",
  tonic: 9,
  minor: true,
  bpm: 138,
  nightBpm: 110,
  feel: "bossa",
  form: "AABA",
  parts: {
    // (on ne pose jamais le pied longtemps : des notes brèves, à côté du temps)
    A: part(
      "Am7",
      "0:E5:.5 1:E5:.5 1.5:G5:.5 2.5:E5:.5 3.5:D5:.5",
      "D9",
      "0:E5:1 1.5:C5:.5 2:A4:1",
      "Am7",
      "0:E5:.5 1:E5:.5 1.5:G5:.5 2.5:A5:.5 3.5:G5:.5",
      "D9",
      "0:A5:1.5 2.5:F#5:1",
      "Fmaj7",
      "0:A5:.5 1:A5:.5 1.5:G5:.5 2.5:E5:.5 3.5:C5:.5",
      "E7b9",
      "0:D5:1 1.5:B4:.5 2:G#4:1",
      "Bm7b5 E7b9",
      "0:A4:.5 .5:B4:.5 1:D5:.5 1.5:F5:.5 2:E5:1 3:G#4:1",
      "Am7",
      "0:A4:1 1.5:A4:.5 2:A4:1"
    ),
    B: [
      ...motifAt("feu", 7),
      ...part(
        "Cmaj7",
        "0:E5:1.5 1.5:G5:.5 2:B5:1.5",
        "Fmaj7",
        "0:A5:1.5 1.5:G5:.5 2:E5:1.5",
        "Bm7b5",
        "0:D5:.5 .5:F5:.5 1:A5:1 2.5:B5:.5 3:A5:.5 3.5:F5:.5",
        "E7b9",
        "0:G#5:1.5 1.5:F5:.5 2:D5:1.5",
        "Am7",
        "0:C6:.5 1:C6:.5 1.5:B5:.5 2:A5:1 3:E5:1",
        "E7b9",
        "0:F5:.5 1:F5:.5 1.5:E5:.5 2.5:D5:.5 3:B4:1"
      ),
    ],
  },
  day: { instrument: "flute", octave: 0 },
  night: { instrument: "vibraphone", octave: 0 },
  reply: { instrument: "trompette", octave: -1 },
  comp: "piano",
};

const CASIERS: Tune = {
  id: "casiers",
  region: "feu",
  name: "La valse des casiers",
  tonic: 0,
  minor: true,
  bpm: 144,
  nightBpm: 112,
  feel: "valse",
  form: "AaBa",
  parts: {
    // (la houle : la même vague, un cran plus bas à chaque fois)
    A: part(
      "Cm7",
      "0:C5:1 1:G4:.5 1.5:C5:.5 2:Eb5:1",
      "Cm7",
      "0:D5:1 1:C5:1 2:G4:1",
      "Bb6",
      "0:Bb4:1 1:F4:.5 1.5:Bb4:.5 2:D5:1",
      "Bb6",
      "0:C5:1 1:Bb4:1 2:F4:1",
      "Abmaj7",
      "0:Ab4:1 1:Eb4:.5 1.5:Ab4:.5 2:C5:1",
      "Dm7b5",
      "0:Bb4:1 1:Ab4:1 2:F4:1",
      "G7b9",
      "0:B4:1 1:D5:.5 1.5:B4:.5 2:Ab4:1",
      "G7b9",
      "0:G4:2.5"
    ),
    a: part(
      "Cm7",
      "0:C5:1 1:G4:.5 1.5:C5:.5 2:Eb5:1",
      "Cm7",
      "0:D5:1 1:C5:1 2:G4:1",
      "Bb6",
      "0:Bb4:1 1:F4:.5 1.5:Bb4:.5 2:D5:1",
      "Bb6",
      "0:C5:1 1:Bb4:1 2:F4:1",
      "Abmaj7",
      "0:Ab4:1 1:Eb4:.5 1.5:Ab4:.5 2:C5:1",
      "Dm7b5",
      "0:Bb4:1 1:Ab4:1 2:F4:1",
      "G7b9",
      "0:D5:1 1:B4:1 2:D5:1",
      "Cm6",
      "0:G4:1 1:C5:2"
    ),
    B: [
      ...motifAt("feu", -2, 3),
      ...part(
        "Ebmaj7",
        "0:G4:1 1:Bb4:1 2:Eb5:1",
        "Abmaj7",
        "0:C5:2 2:Bb4:1",
        "Fm7",
        "0:Ab4:1 1:C5:1 2:F5:1",
        "Cm7",
        "0:Eb5:2 2:D5:1",
        "D7",
        "0:C5:1 1:A4:1 2:F#4:1",
        "G7b9",
        "0:G4:1 1:B4:1 2:D5:1"
      ),
    ],
  },
  day: { instrument: "trompette", octave: 0 },
  night: { instrument: "piano", octave: 0 },
  reply: { instrument: "clarinette", octave: 0 },
  comp: "piano",
};

const PONTS: Tune = {
  id: "ponts",
  region: "sables",
  name: "À pas de pont",
  tonic: 9,
  minor: false,
  bpm: 108,
  nightBpm: 90,
  feel: "swing",
  form: "AABA",
  parts: {
    // (des marches qui montent, un équilibre qui hésite, un pas en arrière)
    A: part(
      "A6",
      "0:E4:.5 .5:F#4:.5 1:A4:.5 2:F#4:.5 2.5:A4:.5 3:B4:.5",
      "F#m7",
      "0:A4:.5 .5:B4:.5 1:C#5:.5 2:B4:.5 2.5:C#5:.5 3:E5:1",
      "Bm7",
      "0:D5:.5 .5:C#5:.5 1:D5:.5 1.5:C#5:.5 2:D5:1.5",
      "E7",
      "1:C#5:.5 1.5:B4:.5 2:G#4:1",
      "A6",
      "0:E4:.5 .5:F#4:.5 1:A4:.5 2:F#4:.5 2.5:A4:.5 3:B4:.5",
      "F#7",
      "0:A#4:.5 .5:C#5:.5 1:E5:.5 2:C#5:.5 2.5:E5:.5 3:F#5:1",
      "Bm7 E7",
      "0:D5:.5 .5:F#5:.5 1:E5:1 2:D5:.5 2.5:B4:.5 3:G#4:1",
      "A6",
      "0:A4:.5 1.5:E5:.5 2:A4:1"
    ),
    B: [
      ...part(
        "Dmaj7",
        "0:F#5:1.5 1.5:E5:.5 2:D5:.5 2.5:C#5:.5 3:B4:1",
        "D#dim",
        "0:A4:.5 .5:C5:.5 1:D#5:1 2:F#5:1.5"
      ),
      ...motifAt("sables", 4),
      ...part(
        "C#m7",
        "0:G#5:1 1.5:E5:.5 2:C#5:1.5",
        "F#7",
        "0:E5:1 1.5:C#5:.5 2:A#4:1.5",
        "Bm7",
        "0:B4:.5 1:C#5:.5 2:D5:.5 3:E5:.5",
        "E7",
        "0:F#5:.5 1:E5:.5 2:D5:.5 3:B4:.5"
      ),
    ],
  },
  day: { instrument: "piano", octave: 0 },
  night: { instrument: "vibraphone", octave: 0 },
  reply: { instrument: "sourdine", octave: 0 },
  comp: "piano",
};

const TAPIS: Tune = {
  id: "tapis",
  region: "sables",
  name: "Le tapis s'ennuie",
  tonic: 2,
  minor: true,
  bpm: 96,
  nightBpm: 80,
  feel: "droit",
  form: "AABA",
  parts: {
    // (de petits ornements devant de longues notes, et du sable entre les deux)
    A: part(
      "Dm6",
      "0:A4:.25 .25:Bb4:.25 .5:A4:1.5 2.5:F4:.5 3:G4:.5 3.5:A4:.5",
      "Ebmaj7",
      "0:Bb4:2 2.5:G4:.5 3:Eb4:.5",
      "Dm6",
      "0:D4:.25 .25:E4:.25 .5:F4:1 2:A4:1 3:D5:1",
      "A7b9",
      "0:C#5:1.5 2:Bb4:.5 2.5:A4:1",
      "Gm7",
      "0:Bb4:.25 .25:C5:.25 .5:Bb4:1.5 2.5:G4:.5 3:A4:.5 3.5:Bb4:.5",
      "Dm6",
      "0:A4:2 3:F4:1",
      "Em7b5 A7b9",
      "0:G4:.5 .5:Bb4:.5 1:E4:1 2:C#5:.25 2.25:D5:.25 2.5:C#5:.5 3:Bb4:1",
      "Dm6",
      "0:A4:.5 .5:D4:2.5"
    ),
    B: [
      ...part(
        "Bbmaj7",
        "0:D5:1.5 1.5:C5:.25 1.75:Bb4:.25 2:F4:1.5",
        "Ebmaj7",
        "0:G4:1 1:Bb4:1 2:D5:1.5"
      ),
      ...motifAt("sables", -7),
      ...part(
        "Bbmaj7",
        "0:D4:.5 .5:F4:.5 1:Bb4:1 2:D5:2",
        "Bdim",
        "0:D5:.25 .25:E5:.25 .5:F5:1 2:D5:1 3:G#4:1",
        "A7b9",
        "0:E5:1.5 1.5:D5:.25 1.75:C#5:.25 2:Bb4:1.5",
        "A7b9",
        "0:A4:1 1:C#5:1 2.5:E4:.5 3:G4:1"
      ),
    ],
  },
  day: { instrument: "clarinette", octave: 0 },
  night: { instrument: "flute", octave: 1 },
  reply: { instrument: "sourdine", octave: 0 },
  comp: "harpe",
};

const RESSORT: Tune = {
  id: "ressort",
  region: "coeur",
  name: "Ressort rouillé",
  tonic: 5,
  minor: true,
  bpm: 100,
  nightBpm: 84,
  feel: "swing",
  form: "AABA",
  parts: {
    // (un robot qui boite : son motif de trois temps sur une mesure de quatre)
    A: part(
      "Fm7",
      "0:C5:.5 .5:Eb5:.5 1:C5:.5 1.5:Ab4:.5 2.5:C5:.5 3:Eb5:.5 3.5:C5:.5",
      "Fm7",
      "0:Ab4:.5 1:C5:.5 1.5:Eb5:.5 2:C5:.5 2.5:Ab4:.5 3:F4:1",
      "Bb7",
      "0:D5:.5 .5:F5:.5 1:D5:.5 1.5:Ab4:.5 2.5:D5:.5 3:F5:.5 3.5:D5:.5",
      "Bb7",
      "0:Ab4:1 2:Bb4:1.5",
      "Dbmaj7",
      "0:F5:1 1:Eb5:.5 1.5:C5:1 3:Ab4:1",
      "C7b9",
      "0:Db5:.5 .5:C5:.5 1:Bb4:.5 1.5:G4:1 3:E4:1",
      "Gm7b5 C7b9",
      "0:F4:.5 .5:Ab4:.5 1:Bb4:1 2:Db5:.5 2.5:C5:.5 3:G4:1",
      "Fm6",
      "0:F4:.5 .5:F4:.5 1.5:F4:1.5"
    ),
    B: [
      ...motifAt("coeur", 3),
      ...part(
        "Abmaj7",
        "0:C5:1.5 1.5:Eb5:.5 2:G5:1.5",
        "Dbmaj7",
        "0:F5:1 1:Eb5:.5 1.5:C5:.5 2:Ab4:1.5",
        "Dm7b5",
        "0:C5:.5 .5:Ab4:.5 1:F4:1 2.5:C5:.5 3:D5:1",
        "G7",
        "0:F5:.5 .5:D5:.5 1:B4:1 2.5:F4:.5 3:G4:1",
        "C7b9",
        "0:E5:.5 1:E5:.5 1.5:Db5:.5 2:C5:1 3:Bb4:1",
        "C7b9",
        "0:G4:1.5 2:E4:1.5"
      ),
    ],
  },
  day: { instrument: "piano", octave: 0 },
  night: { instrument: "sourdine", octave: 0 },
  reply: { instrument: "clarinette", octave: -1 },
  comp: "piano",
};

const MAREE: Tune = {
  id: "maree",
  region: "jardins",
  name: "Marée basse",
  tonic: 2,
  minor: false,
  bpm: 122,
  nightBpm: 100,
  feel: "bossa",
  form: "AABA",
  parts: {
    // (des phrases longues qui redescendent, comme l'eau qui se retire)
    A: part(
      "Dmaj7",
      "0:F#5:1.5 1.5:E5:.5 2:C#5:1 3.5:A4:.5",
      "Bm7",
      "0:B4:1 1.5:C#5:.5 2:D5:2",
      "Em7",
      "0:G5:1.5 1.5:F#5:.5 2:D5:1 3.5:B4:.5",
      "A7",
      "0:C#5:1 1.5:D5:.5 2:E5:2",
      "Am7",
      "0:G5:1 1:E5:1 2:C5:1 3:D5:1",
      "D7",
      "0:F#5:2.5 3:A5:1",
      "Gmaj7 Gm6",
      "0:B5:1 1:A5:.5 1.5:G5:.5 2:E5:1 3:Bb4:1",
      "Dmaj7",
      "0:A4:3"
    ),
    B: [
      ...part(
        "F#m7",
        "0:C#5:.5 .5:E5:.5 1:A5:2",
        "B7b9",
        "0:G5:1.5 1.5:F#5:.5 2:D#5:1.5"
      ),
      ...motifAt("jardins", -3),
      ...part(
        "F#m7",
        "0:C#5:.5 .5:E5:.5 1:A5:1.5 3:B5:1",
        "Fdim",
        "0:B5:1.5 1.5:G#5:.5 2:D5:1.5",
        "Em7",
        "0:G5:1 1:F#5:.5 1.5:E5:1 3:B4:1",
        "A7",
        "0:C#5:1 1.5:B4:.5 2:G4:1.5"
      ),
    ],
  },
  day: { instrument: "vibraphone", octave: 0 },
  night: { instrument: "flute", octave: 0 },
  reply: { instrument: "clarinette", octave: 0 },
  comp: "piano",
};

/** Chaque zone et son air : aucun n'est prêté à une autre */
export const ZONE_TUNES: Readonly<Record<CarnetRegionId, Tune>> = {
  ville: FILATURE,
  campagne: CHEMIN,
  sakura: PETALES,
  bambou: SIESTE,
  nord: COPEAUX,
  toundra: AURORE,
  montagne: ECHO,
  volcan: BRAISES,
  basalte: CASIERS,
  gres: PONTS,
  desert: TAPIS,
  sud: RESSORT,
  cote: MAREE,
};

export const TUNES: readonly Tune[] = Object.values(ZONE_TUNES);
