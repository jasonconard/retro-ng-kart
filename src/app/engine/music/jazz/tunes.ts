import type { CarnetRegionId } from "../../hub/carnet/carnet-catalog";
import { Chord, chordOf, midiOf } from "./theory";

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
  name: string;
  /** La tonique, 0 à 11, et son mode : le pont vers ce morceau y conduit */
  tonic: number;
  minor: boolean;
  /** Temps par minute : le jour, la nuit */
  bpm: number;
  nightBpm: number;
  /** La croche : balancée, ou droite */
  feel: "swing" | "droit";
  /** L'ordre des parties : « AABA » */
  form: string;
  parts: Readonly<Record<string, readonly TuneBar[]>>;
  /** Qui mène le jour, la nuit, et qui lui répond */
  day: Lead;
  night: Lead;
  reply: Lead;
  /** Qui pose les accords */
  comp: "piano" | "harpe";
}

/** « 0:G4:.5 .5:Bb4:.5 » : temps, note, durée */
function melody(text: string): MelodyNote[] {
  return text
    .split(" ")
    .filter(Boolean)
    .map((one) => {
      const [beat, note, length] = one.split(":");
      return { beat: Number(beat), midi: midiOf(note), length: Number(length) };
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

/**
 * Le leitmotiv du jeu, « Filature douce » (choisi par le joueur le 2026-12-26) : sol si♭
 * ré FA mi ré si♭ DO. Écrit sur un deux-cinq (Gm7, C9) : il se glisse donc dans tous
 * les morceaux, là où ils passent par un deux-cinq.
 */
export const LEITMOTIV: readonly TuneBar[] = part(
  "Gm7",
  "0:G4:.5 .5:Bb4:.5 1:D5:.5 1.5:F5:1.5 3:E5:.5 3.5:D5:.5",
  "C9",
  "0:Bb4:.5 .5:C5:2.5"
);
/** La fondamentale de son premier accord : ce qui le transpose */
export const LEITMOTIV_ROOT = 7;

const FILATURE: Tune = {
  id: "filature",
  name: "Filature douce",
  tonic: 7,
  minor: true,
  bpm: 114,
  nightBpm: 94,
  feel: "swing",
  form: "AABA",
  parts: {
    A: [
      ...LEITMOTIV,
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
      // (le leitmotiv, à sa hauteur d'origine : le deux-cinq du morceau)
      ...LEITMOTIV,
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
      ...LEITMOTIV,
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

export const TUNES: readonly Tune[] = [FILATURE, CHEMIN, PETALES];

/** Le morceau d'une zone, à sa hauteur, et qui le mène chez elle */
export interface ZoneTune {
  tune: Tune;
  /** Demi-tons */
  shift: number;
  /** Prêté : la zone n'a pas encore le sien (premier lot : trois zones) */
  lent?: true;
}

const own = (tune: Tune): ZoneTune => ({ tune, shift: 0 });
const lent = (
  tune: Tune,
  shift: number,
  change: Partial<Pick<Tune, "day" | "night" | "reply" | "bpm" | "nightBpm">>
): ZoneTune => ({ tune: { ...tune, ...change }, shift, lent: true });

const vibraphone: Lead = { instrument: "vibraphone", octave: 0 };
const clarinet: Lead = { instrument: "clarinette", octave: 0 };
const flute: Lead = { instrument: "flute", octave: 0 };
const mute: Lead = { instrument: "sourdine", octave: 0 };
const trumpet: Lead = { instrument: "trompette", octave: 0 };

/**
 * Chaque zone et son morceau. Le premier lot en écrit trois (la campagne, Retro City,
 * les collines sakura) ; les autres en empruntent un, à une autre hauteur et avec un
 * autre soliste, en attendant le leur.
 */
export const ZONE_TUNES: Readonly<Record<CarnetRegionId, ZoneTune>> = {
  ville: own(FILATURE),
  campagne: own(CHEMIN),
  sakura: own(PETALES),
  bambou: lent(PETALES, -2, { day: vibraphone, reply: flute }),
  nord: lent(CHEMIN, -2, { day: vibraphone, night: mute, bpm: 112 }),
  toundra: lent(PETALES, 3, { day: vibraphone, bpm: 86 }),
  montagne: lent(CHEMIN, 2, { day: trumpet, bpm: 116 }),
  volcan: lent(FILATURE, -2, { day: trumpet, reply: vibraphone, bpm: 120 }),
  basalte: lent(FILATURE, 3, { day: clarinet, bpm: 104 }),
  gres: lent(PETALES, -4, { day: clarinet }),
  desert: lent(FILATURE, -5, { day: clarinet, reply: flute, bpm: 106 }),
  sud: lent(CHEMIN, -4, { day: mute, reply: clarinet, bpm: 108 }),
  cote: lent(CHEMIN, 3, { day: flute, reply: vibraphone, bpm: 124 }),
};
