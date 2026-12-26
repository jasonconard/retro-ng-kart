import {
  Chord,
  ChordFamily,
  RESTFUL,
  VOICINGS,
  familyOf,
  fifthOf,
  nearest,
  transpose,
} from "./theory";
import { Instrument, Lead, MelodyNote, Tune, TuneBar } from "./tunes";

/** Un coup de batterie (assets/music/instruments.json, « batterie ») */
export type Hit =
  | "ride"
  | "ride2"
  | "pied"
  | "charley"
  | "tap"
  | "tap2"
  | "claque"
  | "kick"
  | "crash"
  | "shaker1"
  | "shaker2"
  | "shaker3"
  | "frotte"
  | "frotte2";

/** Une note à jouer, dans sa mesure : tout est en temps, le balancement déjà mis */
export interface JazzNote {
  instrument: Instrument;
  /** Sa hauteur MIDI, ou le coup de batterie */
  pitch: number | Hit;
  at: number;
  length: number;
  /** Sa force, 1 : normale */
  velocity: number;
}

/** Ce que fait le soliste pendant une mesure */
export type LeadPart = "theme" | "reponse" | "improvise" | "silence";

export interface BarPlan {
  tune: Tune;
  bar: TuneBar;
  /** L'accord de la mesure suivante : la basse y va */
  next: Chord;
  /** Demi-tons ajoutés au morceau */
  shift: number;
  /** Le rang de la mesure dans sa partie (huit mesures) */
  index: number;
  /** 0 le jour, 1 la nuit */
  night: number;
  /** L'élan du joueur, 0 à l'arrêt, 1 à fond */
  energy: number;
  lead: LeadPart;
  /** Une fin de partie : la batterie la souligne */
  fill?: boolean;
  /** Seuls la basse et le soliste (l'entrée du leitmotiv) */
  bare?: boolean;
  /** La dernière mesure : un accord tenu */
  final?: boolean;
}

/** La croche balancée tombe là (la moitié du temps : .5 si elle est droite) */
const SWING = 0.63;
/** La nuit prend l'orchestre à partir de là */
export const NIGHT_LEADS = 0.5;
/** L'élan : la basse marche, la cymbale entre, le piano s'anime */
export const WALKS = 0.22;
export const RIDES = 0.4;
const ROARS = 0.78;

/** Un temps écrit (0 à 4), là où il tombe vraiment */
export function swung(beat: number, feel: Tune["feel"]): number {
  if (feel === "droit") {
    return beat;
  }
  const whole = Math.floor(beat);
  const part = beat - whole;
  return (
    whole +
    (part <= 0.5
      ? (part / 0.5) * SWING
      : SWING + ((part - 0.5) / 0.5) * (1 - SWING))
  );
}

/** Où chaque soliste est à l'aise (MIDI) */
const RANGES: Partial<Record<Instrument, readonly [number, number]>> = {
  vibraphone: [55, 89],
  trompette: [55, 82],
  sourdine: [58, 81],
  clarinette: [52, 86],
  flute: [62, 93],
  piano: [55, 86],
  harpe: [50, 88],
};

/** Une octave de plus ou de moins si la note sort de l'instrument */
export function within(instrument: Instrument, midi: number): number {
  const [low, high] = RANGES[instrument] ?? [0, 127];
  let note = midi;
  while (note < low) {
    note += 12;
  }
  while (note > high) {
    note -= 12;
  }
  return note;
}

/** Le décalage d'octave de toute une phrase, pour qu'elle reste d'un seul tenant */
function phraseOctave(
  instrument: Instrument,
  notes: readonly MelodyNote[],
  shift: number
): number {
  const [low, high] = RANGES[instrument] ?? [0, 127];
  const pitches = notes.map((n) => n.midi + shift);
  const top = Math.max(...pitches);
  const bottom = Math.min(...pitches);
  if (top > high) {
    return -12 * Math.ceil((top - high) / 12);
  }
  return bottom < low ? 12 * Math.ceil((low - bottom) / 12) : 0;
}

/**
 * Des tournures de jazz écrites d'avance, une mesure chacune : temps, demi-tons au-dessus
 * de la fondamentale, durée. Le soliste les enchaîne ; aucune note au hasard.
 */
type Lick = readonly (readonly [number, number, number])[];
export const LICKS: Record<ChordFamily, readonly Lick[]> = {
  mineur: [
    [
      [0, 3, 0.5],
      [0.5, 7, 0.5],
      [1, 10, 0.5],
      [1.5, 14, 1.5],
      [3.5, 12, 0.5],
    ],
    [
      [0.5, 12, 0.5],
      [1, 10, 0.5],
      [1.5, 7, 0.5],
      [2, 3, 1.5],
    ],
    [
      [0, 7, 1],
      [1.5, 10, 0.5],
      [2, 12, 0.5],
      [2.5, 15, 1.5],
    ],
    [
      [1, 14, 0.5],
      [1.5, 12, 0.5],
      [2, 10, 1],
      [3, 7, 1],
    ],
  ],
  dominante: [
    [
      [0, 4, 0.5],
      [0.5, 7, 0.5],
      [1, 10, 0.5],
      [1.5, 9, 1.5],
    ],
    [
      [0.5, 10, 0.5],
      [1, 9, 0.5],
      [1.5, 7, 0.5],
      [2, 4, 2],
    ],
    [
      [0, 12, 1],
      [1.5, 10, 0.5],
      [2, 7, 0.5],
      [2.5, 4, 1.5],
    ],
  ],
  majeur: [
    [
      [0, 4, 0.5],
      [0.5, 7, 0.5],
      [1, 9, 1],
      [2.5, 7, 0.5],
      [3, 4, 1],
    ],
    [
      [1, 14, 0.5],
      [1.5, 12, 0.5],
      [2, 9, 0.5],
      [2.5, 7, 1.5],
    ],
    [
      [0, 7, 1.5],
      [1.5, 9, 0.5],
      [2, 12, 2],
    ],
  ],
};

/** Les rythmes du piano : temps et durées, du plus sage au plus vif */
const COMPS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 1.6]],
  [
    [0, 0.5],
    [1.5, 0.4],
  ],
  [
    [0.5, 0.4],
    [2.5, 0.9],
  ],
  [
    [1.5, 0.5],
    [3.5, 0.4],
  ],
  [
    [0, 0.4],
    [1.5, 0.4],
    [3, 0.4],
  ],
];

/**
 * Une mesure de l'orchestre : qui joue quoi, selon l'accord, l'heure et l'élan. Sans son
 * et sans horloge ; la basse garde sa dernière note pour marcher sans sauter.
 */
export class Arranger {
  private bass = 38;
  private solo = 72;
  private lick = -1;

  constructor(private readonly random: () => number = Math.random) {}

  arrange(plan: BarPlan): JazzNote[] {
    const notes: JazzNote[] = [];
    const chords = plan.bar.chords.map((c) => transpose(c, plan.shift));
    const next = transpose(plan.next, plan.shift);
    if (plan.final) {
      this.finish(notes, plan, chords[0]);
      return notes;
    }
    this.bassLine(notes, plan, chords, next);
    if (!plan.bare) {
      this.comping(notes, plan, chords);
      this.drums(notes, plan);
    }
    this.leading(notes, plan, chords);
    return notes;
  }

  /** Le soliste de cette mesure */
  leader(plan: BarPlan): Lead {
    if (plan.lead !== "theme") {
      return plan.tune.reply;
    }
    return plan.night >= NIGHT_LEADS ? plan.tune.night : plan.tune.day;
  }

  /** Une force jamais tout à fait la même */
  private touch(velocity: number, spread = 0.1): number {
    return velocity * (1 - spread / 2 + this.random() * spread);
  }

  /** Un rien d'avance ou de retard (temps), jamais avant la mesure */
  private loose(at: number, by = 0.012): number {
    return Math.max(0, at + (this.random() - 0.5) * 2 * by);
  }

  private bassLine(
    notes: JazzNote[],
    plan: BarPlan,
    chords: readonly Chord[],
    next: Chord
  ) {
    const span = 4 / chords.length;
    const walks =
      plan.energy >= WALKS &&
      plan.tune.feel === "swing" &&
      !(plan.night >= NIGHT_LEADS && plan.energy < 0.6);
    const say = (at: number, midi: number, length: number, velocity = 1) => {
      notes.push({
        instrument: "basse",
        pitch: midi,
        at: this.loose(at, 0.008),
        length,
        velocity: this.touch(velocity, 0.12),
      });
      this.bass = midi;
    };
    chords.forEach((chord, n) => {
      const start = n * span;
      const root = nearest(chord.root, this.bass, 28, 50);
      const target = nearest((chords[n + 1] ?? next).root, root, 28, 50);
      const fifth = nearest(
        chord.root + fifthOf(chord.kind),
        root + (target >= root ? 7 : -5),
        28,
        52
      );
      if (!walks) {
        say(start, root, span === 4 ? 1.8 : 1.7);
        if (span === 4) {
          say(2, fifth, 1.7, 0.85);
        }
        return;
      }
      const approach = (from: number) => target + (from > target ? 1 : -1);
      if (span < 4) {
        say(start, root, 0.95);
        say(start + 1, approach(root), 0.9, 0.9);
        return;
      }
      const third = nearest(
        chord.root + VOICINGS[chord.kind][0],
        root + (target >= root ? 4 : -4),
        28,
        52
      );
      say(0, root, 0.95);
      say(1, third, 0.9, 0.9);
      say(2, fifth, 0.95);
      say(3, approach(fifth), 0.9, 0.92);
    });
  }

  private comping(notes: JazzNote[], plan: BarPlan, chords: readonly Chord[]) {
    const { tune, energy, night } = plan;
    const span = 4 / chords.length;
    const voicing = (chord: Chord, count: number, low: number, high: number) =>
      [
        ...new Set(
          VOICINGS[chord.kind]
            .slice(0, count)
            .map((step) =>
              nearest(chord.root + step, (low + high) / 2, low, high)
            )
        ),
      ].sort((a, b) => a - b);
    if (tune.comp === "harpe") {
      // Des arpèges : quatre croches qui montent, puis l'air
      chords.forEach((chord, n) => {
        const up = [
          nearest(chord.root, 50, 45, 57),
          ...voicing(chord, 4, 57, 74),
        ];
        const step = energy >= RIDES ? 0.5 : 0.75;
        up.forEach((midi, k) => {
          const at = n * span + k * step;
          if (at < (n + 1) * span - 0.1) {
            notes.push({
              instrument: "harpe",
              pitch: midi,
              at: this.loose(at),
              length: 2.2,
              velocity: this.touch(0.4 - k * 0.03),
            });
          }
        });
      });
      return;
    }
    const held = night >= NIGHT_LEADS && energy < 0.6;
    // (le soliste au piano : la main gauche se fait discrète)
    const alone = this.leader(plan).instrument === "piano" ? 0.75 : 1;
    const rhythm = held
      ? chords.map((_, n) => [n * span, span - 0.3] as const)
      : energy < WALKS
        ? COMPS[0]
        : COMPS[1 + ((plan.index + Math.floor(this.random() * 2)) % 4)];
    for (const [beat, length] of rhythm) {
      // (une croche avant la barre annonce l'accord qui vient)
      const chord =
        beat >= 3.5
          ? transpose(plan.next, plan.shift)
          : chords[
              Math.min(chords.length - 1, Math.floor((beat + 0.5) / span))
            ];
      const at = swung(beat, tune.feel);
      voicing(chord, held ? 4 : 3, 53, 70).forEach((midi, k) =>
        notes.push({
          instrument: "piano",
          pitch: midi,
          at: this.loose(at + k * (held ? 0.035 : 0.006)),
          length,
          velocity: this.touch(
            (held ? 0.36 : 0.38 + 0.1 * Math.max(0, energy - 0.4)) * alone
          ),
        })
      );
    }
  }

  private drums(notes: JazzNote[], plan: BarPlan) {
    const { tune, energy, night } = plan;
    const hit = (pitch: Hit, at: number, velocity: number, length = 1) =>
      notes.push({
        instrument: "batterie",
        pitch,
        at,
        length,
        velocity: this.touch(velocity, 0.16),
      });
    const soft = 1 - 0.4 * night;
    if (tune.feel === "droit") {
      for (let n = 0; n < 8; n++) {
        const shaker = (["shaker1", "shaker2", "shaker3"] as const)[n % 3];
        hit(shaker, n / 2, (n % 2 ? 0.16 : 0.26) * soft);
      }
      hit("frotte", 1, 0.5 * soft);
      hit("frotte2", 3, 0.5 * soft);
      if (energy >= RIDES) {
        hit("kick", 0, 0.3 * soft);
        hit("tap", 2.5, 0.12 * soft);
      }
    } else {
      for (let beat = 0; beat < 4; beat++) {
        hit(
          beat % 2 ? "frotte2" : "frotte",
          Math.max(0, beat - 0.06),
          (beat % 2 ? 0.95 : 0.7) * soft
        );
      }
      const rides = energy >= RIDES && !(night >= NIGHT_LEADS && energy < 0.7);
      if (energy >= WALKS) {
        hit("pied", 1, 0.3 * soft);
        hit("pied", 3, 0.3 * soft);
      }
      if (rides) {
        const force = 0.36 + 0.2 * Math.max(0, energy - RIDES);
        for (let beat = 0; beat < 4; beat++) {
          hit("ride", this.loose(beat, 0.006), force * (beat % 2 ? 1 : 0.8));
          if (beat % 2) {
            hit("ride2", swung(beat + 0.5, "swing"), force * 0.7);
          }
        }
        hit("kick", 0, 0.24);
        if (this.random() < 0.55) {
          hit(
            "tap",
            swung(1 + 2 * Math.round(this.random()) - 0.5, "swing"),
            0.14
          );
        }
      }
      if (energy >= ROARS) {
        hit("tap2", 1, 0.2);
        hit("tap2", 3, 0.22);
        hit("kick", 2, 0.2);
      }
    }
    if (plan.fill && energy >= WALKS) {
      const force = 0.5 + 0.5 * energy;
      hit("tap", swung(2.5, tune.feel), 0.2 * force * soft);
      hit("tap2", 3, 0.26 * force * soft);
      hit("claque", swung(3.5, tune.feel), 0.3 * force * soft);
    }
  }

  private leading(notes: JazzNote[], plan: BarPlan, chords: readonly Chord[]) {
    if (plan.lead === "silence") {
      return;
    }
    const lead = this.leader(plan);
    const { feel } = plan.tune;
    const { instrument } = lead;
    const say = (beat: number, midi: number, length: number, accent = 1) => {
      const at = swung(beat, feel);
      notes.push({
        instrument,
        pitch: midi,
        at: this.loose(at),
        length: swung(beat + length, feel) - at,
        velocity: this.touch(accent * (beat % 1 ? 1 : 0.9)),
      });
      this.solo = midi;
    };
    if (plan.lead === "improvise") {
      chords.forEach((chord, n) => {
        const span = 4 / chords.length;
        const list = LICKS[familyOf(chord.kind)];
        // (jamais deux fois la même tournure de suite)
        let pick = Math.floor(this.random() * list.length);
        if (pick === this.lick) {
          pick = (pick + 1) % list.length;
        }
        this.lick = pick;
        const base = nearest(chord.root, this.solo - 7, 53, 72);
        for (const [beat, step, length] of list[pick]) {
          if (beat < span) {
            const tone = chord.kind === "m7b5" && step === 7 ? 6 : step;
            say(
              n * span + beat,
              within(instrument, base + tone),
              Math.min(length, span - beat),
              0.8
            );
          }
        }
      });
      return;
    }
    const { melody } = plan.bar;
    if (melody.length === 0) {
      return;
    }
    const octave =
      12 * lead.octave + phraseOctave(instrument, melody, plan.shift);
    for (const { beat, midi, length } of melody) {
      say(beat, within(instrument, midi + plan.shift + octave), length);
    }
  }

  /** L'accord de la fin : la basse, le piano, quelques lames qui montent */
  private finish(notes: JazzNote[], plan: BarPlan, chord: Chord) {
    const root = nearest(chord.root, this.bass, 28, 45);
    notes.push({
      instrument: "basse",
      pitch: root,
      at: 0,
      length: 3.5,
      velocity: 0.95,
    });
    const comp = plan.tune.comp;
    VOICINGS[chord.kind].forEach((step, k) => {
      notes.push({
        instrument: comp,
        pitch: nearest(chord.root + step, 61, 53, 70),
        at: 0.02 * k,
        length: 3.6,
        velocity: 0.4,
      });
      notes.push({
        instrument: "vibraphone",
        pitch: nearest(chord.root + step, 72 + 4 * k, 65, 89),
        at: 1 + 0.34 * k,
        length: 3,
        velocity: 0.5 - 0.06 * k,
      });
    });
    notes.push({
      instrument: "batterie",
      pitch: "frotte",
      at: 0,
      length: 1,
      velocity: 0.8,
    });
  }
}

/** Une note tenue sonne-t-elle sur son accord ? (les essais) */
export function rests(chord: Chord, midi: number): boolean {
  return RESTFUL[chord.kind].includes((((midi - chord.root) % 12) + 12) % 12);
}
