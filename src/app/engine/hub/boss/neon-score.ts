import type { NeonState } from "./dj-neon";

/**
 * La partition du combat contre DJ Néon : une boucle de quatre mesures, originale, une
 * couche de plus à chaque phase. Pure (neon-score.spec.ts) : quelle note
 * tombe sur quel quart de temps ; neon-music.ts la joue. Le jeu, lui, ne l'écoute jamais.
 *
 * Phase 1 : grosse caisse, basse, accords ; 2 : un arpège ; 3 : les mains, une nappe ;
 * 4 : une petite mélodie. Ses prises à nu, il ne reste que le rythme et la basse ;
 * brouillé, une nappe et un battement sourds.
 */
export type NeonVoice =
  "kick" | "hat" | "clap" | "bass" | "chord" | "arp" | "pad" | "lead";

export interface NeonNote {
  voice: NeonVoice;
  midi: number;
  velocity: number;
  /** En quarts de temps */
  length: number;
}

/** Quatre quarts par temps, quatre temps, quatre mesures */
export const STEPS = 64;

/** Un morceau : ses accords, ses motifs, sa mélodie */
export interface NeonTune {
  /** Une mesure chacun : leur basse, leurs quatre notes */
  chords: readonly { bass: number; notes: readonly number[] }[];
  /** La basse, sur une mesure : quel quart, son écart (demi-tons), sa force */
  bassline: readonly (readonly [number, number, number])[];
  /** Les accords plaqués, à contretemps */
  stabs: readonly number[];
  /** L'arpège : quelle note de l'accord, sur chaque croche (-1 : rien) */
  arp: readonly number[];
  /** La mélodie (quart, note, durée), sur les quatre mesures */
  lead: readonly (readonly [number, number, number])[];
}

export type NeonTuneId = "a" | "b" | "c";

/**
 * Trois morceaux, à choisir à l'oreille (page d'écoute : tools/sfx/neon-music.mjs) : a,
 * entraînant ; b, calme, peu de notes, longues ; c, nocturne, en sol mineur, syncopé
 */
export const NEON_TUNES: Readonly<Record<NeonTuneId, NeonTune>> = {
  a: {
    chords: [
      { bass: 38, notes: [57, 60, 64, 65] },
      { bass: 34, notes: [58, 62, 65, 69] },
      { bass: 31, notes: [58, 62, 65, 67] },
      { bass: 33, notes: [57, 60, 64, 67] },
    ],
    bassline: [
      [0, 0, 1],
      [3, 0, 0.6],
      [6, 12, 0.7],
      [8, 0, 0.8],
      [11, 7, 0.6],
      [14, 12, 0.6],
    ],
    stabs: [4, 7, 12],
    arp: [0, 2, 1, 3, 2, 0, 3, 1],
    lead: [
      [0, 69, 6],
      [8, 72, 3],
      [12, 74, 4],
      [18, 70, 6],
      [26, 69, 4],
      [32, 67, 6],
      [40, 65, 3],
      [44, 67, 4],
      [50, 64, 8],
    ],
  },
  b: {
    chords: [
      { bass: 38, notes: [53, 57, 60, 64] },
      { bass: 41, notes: [53, 57, 60, 67] },
      { bass: 36, notes: [52, 55, 60, 62] },
      { bass: 34, notes: [53, 58, 62, 65] },
    ],
    bassline: [
      [0, 0, 1],
      [10, 0, 0.6],
      [14, 7, 0.5],
    ],
    stabs: [6],
    arp: [0, -1, 2, -1, 3, -1, 1, -1],
    lead: [
      [4, 65, 10],
      [20, 67, 10],
      [36, 64, 10],
      [50, 62, 12],
    ],
  },
  c: {
    chords: [
      { bass: 31, notes: [58, 62, 65, 69] },
      { bass: 36, notes: [58, 63, 67, 70] },
      { bass: 39, notes: [58, 62, 63, 67] },
      { bass: 38, notes: [57, 60, 63, 66] },
    ],
    bassline: [
      [0, 0, 1],
      [2, 0, 0.45],
      [5, 12, 0.7],
      [7, 10, 0.5],
      [10, 0, 0.8],
      [13, 7, 0.6],
    ],
    stabs: [3, 10],
    arp: [3, 1, 2, 0, 1, 3, 0, 2],
    lead: [
      [2, 70, 4],
      [7, 69, 3],
      [10, 67, 5],
      [19, 67, 3],
      [23, 70, 7],
      [34, 74, 4],
      [39, 72, 3],
      [42, 70, 5],
      [50, 69, 4],
      [55, 66, 7],
    ],
  },
};

/** Ce qui tombe sur ce quart de temps (compté depuis le début du morceau) */
export function neonNotes(
  step: number,
  phase: number,
  state: NeonState,
  tune: NeonTune = NEON_TUNES.a
): NeonNote[] {
  if (state === "dead" || step < 0) {
    return [];
  }
  const at = step % STEPS;
  const bar = Math.floor(at / 16);
  const q = at % 16;
  const chord = tune.chords[bar];
  const out: NeonNote[] = [];
  const add = (
    voice: NeonVoice,
    midi: number,
    velocity: number,
    length: number
  ) => void out.push({ voice, midi, velocity, length });

  if (state === "blur") {
    if (q % 8 === 0) {
      add("kick", 36, 0.5, 2);
    }
    if (q === 0) {
      for (const midi of chord.notes) {
        add("pad", midi - 12, 0.7, 16);
      }
    }
    return out;
  }
  if (state === "intro" || state === "switch") {
    // (le nouveau tempo, compté : on l'entend avant qu'il compte)
    if (q % 4 === 0) {
      add("kick", 36, 0.8, 2);
      add("hat", 0, 0.7, 1);
    }
    if (q === 0) {
      add("bass", chord.bass, 0.8, 6);
    }
    return out;
  }
  if (q % 4 === 0) {
    add("kick", 36, q === 0 ? 1 : 0.8, 2);
  }
  if (q % 4 === 2) {
    add("hat", 0, 0.8, 1);
  } else if (phase > 1 && q % 2 === 1) {
    add("hat", 0, 0.25, 1);
  }
  for (const [when, up, force] of tune.bassline) {
    if (when === q) {
      add("bass", chord.bass + up, force, 2);
    }
  }
  if (state === "cut") {
    // (ses prises à nu : le rythme seul, une note qui presse)
    if (q % 4 === 0) {
      add("arp", chord.notes[2], 0.6, 2);
    }
    return out;
  }
  if (tune.stabs.includes(q)) {
    for (const midi of chord.notes) {
      add("chord", midi, 0.7, 2);
    }
  }
  if (phase > 0 && q % 2 === 0 && tune.arp[q / 2] >= 0) {
    const up = q >= 8 ? 12 : 0;
    add(
      "arp",
      chord.notes[tune.arp[q / 2]] + up,
      0.5 + 0.2 * (q % 4 ? 0 : 1),
      2
    );
  }
  if (phase > 1) {
    if (q === 4 || q === 12) {
      add("clap", 0, 0.8, 2);
    }
    if (q === 0) {
      for (const midi of chord.notes.slice(0, 3)) {
        add("pad", midi, 0.4, 16);
      }
    }
  }
  if (phase > 2) {
    for (const [when, midi, length] of tune.lead) {
      if (when === at) {
        add("lead", midi, 0.8, length);
      }
    }
  }
  return out;
}
