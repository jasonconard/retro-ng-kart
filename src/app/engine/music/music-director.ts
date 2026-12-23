import {
  MusicMood,
  MusicState,
  Timbre,
  moodName,
  moodOf,
  pitchOf,
} from "./music-mood";
import { Phrase, PhraseKind, phrasesOf, signatureOf } from "./music-phrases";

/** Une note à jouer : dans combien de secondes, sa hauteur MIDI, sa durée, sa force */
export interface MusicNote {
  at: number;
  midi: number;
  duration: number;
  velocity: number;
  voice: Timbre | "nappe" | "basse";
}

/** Ce que le directeur demande : des notes, ou rien (le plus souvent) */
export interface MusicCue {
  phrase: string;
  notes: MusicNote[];
}

/** Où en est la musique (la page d'écoute) */
export interface MusicSnapshot {
  mood: MusicMood;
  scale: string;
  intensity: number;
  /** Secondes avant la prochaine phrase */
  wait: number;
  phrase: string;
}

/** Les silences entre deux phrases (s) : à l'arrêt, à fond */
export const CALM_REST = [10, 18] as const;
export const FAST_REST = [5, 8.5] as const;
/** L'intensité à partir de laquelle la route prend la place de la balade, la basse */
const ROAD_FROM = 0.45;
const BASS_FROM = 0.5;
/** L'arrêt : la signature après tant de secondes ; réarmée au-dessus de cette vitesse */
export const STILL_AFTER = 5;
const STILL = 0.03;
const MOVING = 0.2;
/** Un grand saut (s en l'air) : une note suspendue, pas plus souvent que ça */
const JUMP_AFTER = 0.7;
const JUMP_APART = 10;
/** Les dernières phrases ne reviennent pas */
const REMEMBERED = 5;
/** Les hauteurs où une phrase peut commencer (degrés) */
const SHIFTS = [0, 0, 0, 1, 2, -1, -2];

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** L'intensité que demande la conduite, 0 à 1 */
export function drive(state: MusicState): number {
  return clamp(
    0.7 * Math.pow(clamp(state.speed), 1.6) +
      (state.drifting ? 0.2 : 0) +
      (state.boosting ? 0.2 : 0) +
      0.2 * clamp(state.near)
  );
}

/**
 * Quand jouer, et quoi : le temps passe (step), une phrase vient après un silence, la
 * signature du lieu à l'arrêt, une note dans un grand saut. Sans son : testé tel quel.
 */
export class MusicDirector {
  private intensity = 0;
  private wait = 3;
  /** Secondes avant que la dernière phrase soit finie */
  private busy = 0;
  private still = 0;
  private signed = false;
  private air = 0;
  private sinceJump = JUMP_APART;
  private recent: string[] = [];
  private last = "";
  private mood: MusicMood | null = null;

  constructor(private readonly random: () => number = Math.random) {}

  step(dt: number, state: MusicState): MusicCue | null {
    const mood = (this.mood = moodOf(state));
    const target = drive(state);
    // (monte en 2 s, retombe en 5 : un virage serré ne coupe pas l'élan)
    this.intensity +=
      (target - this.intensity) *
      Math.min(1, dt / (target > this.intensity ? 2 : 5));
    this.wait -= dt;
    this.busy -= dt;
    this.sinceJump += dt;

    if (state.speed > MOVING) {
      this.signed = false;
    }
    this.still = state.speed < STILL && !state.airborne ? this.still + dt : 0;
    // (jamais par-dessus une phrase)
    if (this.still >= STILL_AFTER && !this.signed && this.busy <= 0) {
      this.signed = true;
      return this.play(signatureOf(state.biome, state.cave), mood, false);
    }

    this.air = state.airborne ? this.air + dt : 0;
    if (this.air >= JUMP_AFTER && this.sinceJump >= JUMP_APART) {
      this.sinceJump = 0;
      // (l'attente en cours n'est pas touchée : la note vient en plus)
      return this.cue("saut", [
        this.note(0, pitchOf(mood, 8), 3.5, 0.45, "cristal"),
        this.note(0.12, pitchOf(mood, 11), 3.5, 0.3, "cristal"),
      ]);
    }

    return this.wait <= 0 ? this.next(mood) : null;
  }

  /** La phrase suivante tout de suite (la page d'écoute) */
  next(mood = this.mood): MusicCue | null {
    if (!mood) {
      return null;
    }
    const kind: PhraseKind =
      this.random() < (this.intensity - ROAD_FROM) * 3 + 0.5 &&
      this.intensity > ROAD_FROM
        ? "route"
        : "calme";
    const fresh = phrasesOf(kind).filter((p) => !this.recent.includes(p.id));
    return this.play(this.pick(fresh), mood, true);
  }

  snapshot(): MusicSnapshot | null {
    return (
      this.mood && {
        mood: this.mood,
        scale: moodName(this.mood),
        intensity: this.intensity,
        wait: Math.max(0, this.wait),
        phrase: this.last,
      }
    );
  }

  /** Le silence recommence (une course finie, la pause) */
  rest(seconds = 3) {
    this.wait = seconds;
    this.still = 0;
    this.air = 0;
  }

  private play(phrase: Phrase, mood: MusicMood, vary: boolean): MusicCue {
    const r = this.random;
    this.recent = [...this.recent, phrase.id].slice(-REMEMBERED);
    const shift = vary ? this.pick(SHIFTS) : 0;
    const beat = (60 / phrase.tempo) * (vary ? 0.92 + r() * 0.16 : 1);
    // (parfois la fin reste en l'air)
    const cut = vary && phrase.notes.length > 3 && r() < 0.25 ? 1 : 0;
    const written = phrase.notes.slice(0, phrase.notes.length - cut);
    const notes: MusicNote[] = [];
    for (const [degree, at, length = 1.5, velocity = 0.7] of written) {
      const chord = typeof degree === "number" ? [degree] : degree;
      chord.forEach((d, n) =>
        notes.push(
          this.note(
            at * beat + n * 0.035 + r() * 0.018,
            pitchOf(mood, d + shift),
            Math.max(1.2, length * beat * 1.6),
            velocity * (0.88 + r() * 0.2),
            mood.timbre
          )
        )
      );
    }
    const end = Math.max(...notes.map((n) => n.at)) + 1;
    if (mood.pad) {
      for (const d of [0, 4]) {
        notes.push(this.note(0, pitchOf(mood, d) - 12, end + 3, 0.3, "nappe"));
      }
    }
    if (vary && this.intensity > BASS_FROM) {
      const low = this.low(mood);
      notes.push(this.note(0, low, 1.8, 0.5, "basse"));
      notes.push(this.note(beat * 2, low, 1.8, 0.35, "basse"));
    }
    const [a, b] = CALM_REST;
    const [c, d] = FAST_REST;
    const roll = r();
    const calm = Math.min(b, (a + (b - a) * roll) * mood.rest);
    const fast = c + (d - c) * roll;
    this.busy = end + 2;
    this.wait = end + calm + (fast - calm) * this.intensity;
    return this.cue(phrase.id, notes);
  }

  /** La fondamentale dans le grave : entre mi 1 et ré♯ 2 */
  private low(mood: MusicMood): number {
    return 40 + ((((mood.root - 40) % 12) + 12) % 12);
  }

  private note(
    at: number,
    midi: number,
    duration: number,
    velocity: number,
    voice: MusicNote["voice"]
  ): MusicNote {
    return { at, midi, duration, velocity: clamp(velocity), voice };
  }

  private cue(phrase: string, notes: MusicNote[]): MusicCue {
    this.last = phrase;
    return { phrase, notes };
  }

  private pick<T>(of: readonly T[]): T {
    return of[Math.min(of.length - 1, Math.floor(this.random() * of.length))];
  }
}
