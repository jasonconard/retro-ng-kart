/** Les accords du jazz de l'île : leur nom, leurs notes, ce qui sonne dessus. */

export type ChordKind =
  "6" | "maj7" | "7" | "9" | "7b9" | "sus" | "m7" | "m6" | "m7b5" | "dim";

export interface Chord {
  /** La fondamentale, 0 (do) à 11 (si) */
  root: number;
  kind: ChordKind;
}

const LETTERS: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

/** « Bb », « F# » : la note, 0 à 11 */
function pitchClass(letter: string, sign: string): number {
  const shift = sign === "#" ? 1 : sign === "b" ? -1 : 0;
  return (LETTERS[letter] + shift + 12) % 12;
}

/** « Bb4 » : sa hauteur MIDI (do 4 : 60) */
export function midiOf(name: string): number {
  const parts = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!parts) {
    throw new Error(`Note inconnue : ${name}`);
  }
  const [, letter, sign, octave] = parts;
  const shift = sign === "#" ? 1 : sign === "b" ? -1 : 0;
  return LETTERS[letter] + shift + 12 * (Number(octave) + 1);
}

/** « Gm7 », « D7b9 » : l'accord (« F » seul : une sixte) */
export function chordOf(name: string): Chord {
  const parts = /^([A-G])([#b]?)(.*)$/.exec(name);
  if (!parts || !(parts[3] === "" || parts[3] in VOICINGS)) {
    throw new Error(`Accord inconnu : ${name}`);
  }
  return {
    root: pitchClass(parts[1], parts[2]),
    kind: (parts[3] || "6") as ChordKind,
  };
}

export function transpose(chord: Chord, by: number): Chord {
  return { root: (((chord.root + by) % 12) + 12) % 12, kind: chord.kind };
}

/**
 * Ce que joue la main gauche, sans la fondamentale (la basse l'a) : la tierce, la
 * septième, puis les couleurs, en demi-tons au-dessus de la fondamentale
 */
export const VOICINGS: Record<ChordKind, readonly number[]> = {
  "6": [4, 9, 2, 7],
  maj7: [4, 11, 2, 7],
  "7": [4, 10, 2, 9],
  "9": [4, 10, 2, 7],
  "7b9": [4, 10, 1, 8],
  sus: [5, 10, 2, 7],
  m7: [3, 10, 2, 7],
  m6: [3, 9, 2, 7],
  m7b5: [3, 10, 6, 0],
  dim: [3, 9, 6, 0],
};

/** Les notes tenues qui sonnent sur chaque accord (demi-tons), sans frottement */
export const RESTFUL: Record<ChordKind, readonly number[]> = {
  "6": [0, 2, 4, 6, 7, 9, 11],
  maj7: [0, 2, 4, 6, 7, 9, 11],
  "7": [0, 1, 2, 3, 4, 6, 7, 8, 9, 10],
  "9": [0, 2, 3, 4, 6, 7, 9, 10],
  "7b9": [0, 1, 3, 4, 6, 7, 8, 9, 10],
  sus: [0, 2, 5, 7, 9, 10],
  m7: [0, 2, 3, 5, 7, 9, 10],
  m6: [0, 2, 3, 5, 7, 9, 10, 11],
  m7b5: [0, 1, 3, 5, 6, 8, 10],
  dim: [0, 2, 3, 5, 6, 8, 9, 11],
};

/** La quinte de la basse : diminuée sur les accords qui la veulent */
export function fifthOf(kind: ChordKind): number {
  return kind === "dim" || kind === "m7b5" ? 6 : 7;
}

export type ChordFamily = "mineur" | "dominante" | "majeur";

export function familyOf(kind: ChordKind): ChordFamily {
  switch (kind) {
    case "6":
    case "maj7":
      return "majeur";
    case "m7":
    case "m6":
    case "m7b5":
    case "dim":
      return "mineur";
    default:
      return "dominante";
  }
}

/** La hauteur de cette note (0 à 11) la plus proche de `near`, entre `low` et `high` */
export function nearest(
  pitch: number,
  near: number,
  low: number,
  high: number
): number {
  const base = ((pitch % 12) + 12) % 12;
  let best = low + ((base - (low % 12) + 12) % 12);
  for (let midi = best; midi <= high; midi += 12) {
    if (Math.abs(midi - near) < Math.abs(best - near)) {
      best = midi;
    }
  }
  return best;
}
