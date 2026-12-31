import { NeonBeat } from "../../hub/boss/neon-beat";
import { NeonMusic, NeonScene } from "../../hub/boss/neon-music";
import type { CarnetRegionId } from "../../hub/carnet/carnet-catalog";
import type { MusicOutput } from "../adaptive-music";
import { PLAYS_FOR } from "../jazz/conductor";
import { JazzBand, JazzMusic } from "../jazz/jazz-music";
import { BIOME_ZONES } from "../jazz/zones";
import type { MusicState } from "../music-mood";
import type { MusicLoop } from "./music-catalog";
import type { MusicVersion } from "./music-library.service";

/** Un morceau joué par le lecteur : ses trois sortes ont les mêmes commandes */
export interface MusicVoice {
  /** Sa durée (s) ; null : il n'a pas de barre d'avancée (un air de balade) */
  readonly length: number | null;
  readonly position: number;
  /** Allé à sa fin */
  readonly done: boolean;
  /** Son fichier n'est pas venu (sans réseau) */
  readonly failed?: boolean;
  /** Joue, ou reprend où il en était ; appelé souvent, il ne recommence pas */
  tick(dt: number): void;
  /** Se tait, sans claquement ; `tick` le reprend */
  pause(): void;
  seek(position: number): void;
}

/** Le lieu d'une zone, tel que la musique le lit */
export function biomeOfZone(zone: CarnetRegionId): string {
  return Object.keys(BIOME_ZONES).find((id) => BIOME_ZONES[id] === zone)!;
}

/** Un air de balade, par l'orchestre : il finit sa grille au bout de trois minutes */
export class JazzVoice implements MusicVoice {
  readonly length = null;
  readonly position = 0;
  private readonly music: JazzMusic;
  private readonly state: MusicState;
  private playing = false;
  private begun = false;
  private played = 0;

  constructor(
    output: () => MusicOutput | null,
    band: JazzBand,
    zone: CarnetRegionId,
    private readonly version: MusicVersion
  ) {
    this.music = new JazzMusic(output, undefined, band);
    this.state = {
      speed: 0.75,
      drifting: false,
      boosting: false,
      airborne: false,
      near: 0,
      biome: biomeOfZone(zone),
      night: version === "night" ? 1 : 0,
      rain: 0,
      altitude: 0,
      cave: false,
    };
  }

  get done(): boolean {
    // (la version rapide ne finit jamais d'elle-même)
    return (
      this.music.finished ||
      (this.version === "fast" && this.played >= PLAYS_FOR)
    );
  }

  tick(dt: number) {
    if (!this.playing) {
      this.playing = true;
      this.music.enter(this.begun);
      this.begun = true;
    }
    this.played += dt;
    this.music.update(dt, this.state, this.version === "fast");
  }

  pause() {
    this.playing = false;
    this.music.hush();
  }

  seek() {
    // (un air de balade s'invente en jouant : rien où aller)
  }
}

/** La fin d'un fichier s'éteint (s) ; une reprise, une pause, sans claquement (s) */
const FADES = 3;
const EDGE = 0.03;
/** Une boucle courte se rejoue jusqu'à durer ça (s) */
const AT_LEAST = 60;

/** Combien de temps jouer ce fichier : en entier, sa boucle plusieurs fois si courte */
export function playLength(whole: number, loop?: MusicLoop): number {
  if (!loop) {
    return whole;
  }
  const turn = loop.end - loop.start;
  return loop.end + turn * Math.max(0, Math.ceil((AT_LEAST - loop.end) / turn));
}

/** Où en est le fichier quand on l'a joué `position` secondes */
export function placeInFile(position: number, loop?: MusicLoop): number {
  return loop && position >= loop.end
    ? loop.start + ((position - loop.start) % (loop.end - loop.start))
    : position;
}

/** Un fichier : décodé pour lui seul, rendu avec lui */
export class FileVoice implements MusicVoice {
  private buffer: AudioBuffer | null = null;
  failed = false;
  private asked = false;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  /** La position au départ de la source, l'heure de ce départ (s) */
  private from = 0;
  private since = 0;

  constructor(
    private readonly output: () => MusicOutput | null,
    private readonly load: () => Promise<AudioBuffer | null>,
    private readonly volume: number,
    private readonly loop?: MusicLoop
  ) {}

  get length(): number {
    return this.buffer ? playLength(this.buffer.duration, this.loop) : 0;
  }

  get position(): number {
    const now = this.output()?.ctx.currentTime ?? 0;
    const at = this.source
      ? this.from + Math.max(0, now - this.since)
      : this.from;
    return this.buffer ? Math.min(this.length, at) : at;
  }

  get done(): boolean {
    return this.failed || (!!this.buffer && this.position >= this.length);
  }

  tick() {
    if (!this.asked) {
      this.asked = true;
      void this.load().then((buffer) => {
        this.buffer = buffer;
        this.failed = !buffer;
      });
    }
    const output = this.output();
    if (this.source || !this.buffer || output?.ctx.state !== "running") {
      return;
    }
    const { ctx, out } = output;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(this.volume, now + EDGE);
    const end = now + this.length - this.from;
    const fade = Math.max(now + EDGE, end - FADES);
    gain.gain.setValueAtTime(this.volume, fade);
    gain.gain.linearRampToValueAtTime(0, Math.max(fade + EDGE, end));
    gain.connect(out);
    const source = ctx.createBufferSource();
    source.buffer = this.buffer;
    if (this.loop) {
      source.loop = true;
      source.loopStart = this.loop.start;
      source.loopEnd = this.loop.end;
    }
    source.connect(gain);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(now, placeInFile(this.from, this.loop));
    source.stop(Math.max(now + EDGE, end));
    this.source = source;
    this.gain = gain;
    this.since = now;
  }

  pause() {
    this.from = this.position;
    const ctx = this.output()?.ctx;
    if (this.source && this.gain && ctx) {
      const now = ctx.currentTime;
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.setTargetAtTime(0, now, EDGE);
      this.source.stop(now + 6 * EDGE);
    }
    this.source = null;
    this.gain = null;
  }

  seek(position: number) {
    this.pause();
    this.from = Math.min(Math.max(0, position), Math.max(0, this.length - 1));
  }
}

/** DJ Néon, sans son combat : ses quatre phases à la suite, chacune à son tempo */
const NEON_BPM = [100, 112, 122, 132] as const;
const NEON_BEATS = 48;
const NEON_STARTS = NEON_BPM.map((_, n) =>
  NEON_BPM.slice(0, n).reduce((sum, bpm) => sum + (NEON_BEATS * 60) / bpm, 0)
);
export const NEON_LENGTH = NEON_STARTS[3] + (NEON_BEATS * 60) / NEON_BPM.at(-1);

/** Sa phase à cet instant (s) */
export function neonPhaseAt(position: number): number {
  let phase = 0;
  while (phase < 3 && position >= NEON_STARTS[phase + 1]) {
    phase++;
  }
  return phase;
}

export class NeonVoice implements MusicVoice {
  readonly length = NEON_LENGTH;
  private music: NeonMusic | null = null;
  private scene: NeonScene | null = null;
  private from = 0;
  private since = 0;

  constructor(private readonly output: () => MusicOutput | null) {}

  get position(): number {
    const now = this.output()?.ctx.currentTime ?? 0;
    return Math.min(
      this.length,
      this.music ? this.from + Math.max(0, now - this.since) : this.from
    );
  }

  get done(): boolean {
    return this.position >= this.length;
  }

  tick() {
    const output = this.output();
    if (output?.ctx.state !== "running" || this.done) {
      return;
    }
    const now = output.ctx.currentTime;
    if (!this.music) {
      this.music = new NeonMusic(output.ctx, output.out);
      this.since = now;
      this.scene = null;
    }
    const phase = neonPhaseAt(this.position);
    if (this.scene?.phaseShown !== phase) {
      // (l'horloge du son, en ms : la phase a commencé là)
      const start = this.since - this.from + NEON_STARTS[phase];
      this.scene = {
        beat: new NeonBeat(start * 1000, NEON_BPM[phase]),
        state: "show",
        phaseShown: phase,
        speakers: [],
      };
    }
    this.music.tick(this.scene, now * 1000);
  }

  pause() {
    this.from = this.position;
    this.music?.stop();
    this.music = null;
  }

  seek(position: number) {
    this.pause();
    this.from = Math.min(Math.max(0, position), this.length - 1);
  }
}
