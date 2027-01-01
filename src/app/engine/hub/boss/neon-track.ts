import type { MusicLoop } from "../../music/library/music-catalog";
import { placeInFile } from "../../music/library/music-voices";
import { NeonMusic, NeonScene } from "./neon-music";

/**
 * La musique de DJ Néon : un seul morceau enregistré (Neon Showdown, Suno), calé sur
 * l'horloge du combat (neon-beat.ts) comme un vinyle : plus la phase est rapide, plus il
 * est aigu. Un filtre se referme à chaque enceinte débranchée ; image brouillée, il n'en
 * passe plus qu'un grondement. Le fichier ne vient pas : la musique d'avant
 * (neon-music.ts). Le jeu, lui, ne l'écoute jamais.
 */

/** Le fichier : son tempo, son premier temps (s), mesurés sans dérive sur deux minutes */
export const TRACK_BPM = 118;
const TRACK_FROM = 0.12;
/** La mesure du fichier où commence chaque phase, d'après son tempo ; la dernière : le final */
const TRACK_BARS: Readonly<Record<number, number>> = {
  100: 9,
  112: 21,
  122: 26,
  132: 43,
};
const BAR = (4 * 60) / TRACK_BPM;

/** Décalé du combat de plus que ça (s, dans le fichier), ce nombre d'images : recalé */
const ASTRAY = 0.06;
const ASTRAY_FRAMES = 12;
/** Une reprise, un recalage, sans claquement (s) */
const EDGE = 0.03;
/** Le filtre : ouvert, par enceinte muette, ses prises à nu, brouillé (Hz) */
const OPEN = 16_000;
const MUTED = 0.4;
const CUT = 1800;
const BLURRED = 420;

/** Où en est le fichier à ce temps d'une phase (s, sans la boucle) */
export function trackAt(bpm: number, beat: number): number {
  return (
    TRACK_FROM +
    (TRACK_BARS[bpm] ?? TRACK_BARS[100]) * BAR +
    (beat * 60) / TRACK_BPM
  );
}

export class NeonTrack {
  private readonly bus: GainNode;
  private readonly filter: BiquadFilterNode;
  /** Le fichier ; undefined : en route, null : il ne viendra pas */
  private buffer: AudioBuffer | null | undefined;
  private spare: NeonMusic | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private bpm = 0;
  /** La place dans le fichier au départ de la source, l'heure de ce départ (s) */
  private from = 0;
  private since = 0;
  private astray = 0;
  private stopped = false;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
    file: Promise<AudioBuffer | null>,
    volume: number,
    private readonly loop: MusicLoop
  ) {
    this.bus = ctx.createGain();
    this.bus.gain.value = volume;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = OPEN;
    this.filter.Q.value = 0.4;
    this.filter.connect(this.bus);
    this.bus.connect(out);
    void file.then((buffer) => (this.buffer = buffer));
  }

  /** À chaque image : à sa place dans le fichier, à la vitesse de la phase */
  tick(foe: NeonScene, now: number) {
    if (this.stopped) {
      return;
    }
    const { beat, state } = foe;
    if (state === "dead") {
      this.stop();
      return;
    }
    if (this.buffer === null) {
      this.spare ??= new NeonMusic(this.ctx, this.out);
      this.spare.tick(foe, now);
      return;
    }
    const time = this.ctx.currentTime;
    const muted = foe.speakers.filter((one) => one.mute).length;
    const open = OPEN * MUTED ** muted;
    this.filter.frequency.setTargetAtTime(
      state === "blur" ? BLURRED : state === "cut" ? Math.min(CUT, open) : open,
      time,
      0.12
    );
    const at = beat.at(now);
    // (le navigateur retient le son jusqu'au premier geste : rien à caler)
    if (!this.buffer || at < 0 || this.ctx.state !== "running") {
      return;
    }
    const rate = beat.bpm / TRACK_BPM;
    const wanted = trackAt(beat.bpm, at);
    const off = this.from + (time - this.since) * rate - wanted;
    this.astray = Math.abs(off) > ASTRAY ? this.astray + 1 : 0;
    if (
      !this.source ||
      beat.bpm !== this.bpm ||
      // (la phase recommencée, une longue image)
      Math.abs(off) > 1 ||
      this.astray > ASTRAY_FRAMES
    ) {
      this.play(this.buffer, wanted, rate, time);
      this.bpm = beat.bpm;
    }
  }

  /** La pause : elle se tait ; `tick` la reprend, à la place où en est le combat */
  hold() {
    this.hush(EDGE);
  }

  /** Le combat fini, perdu ou quitté : le son retombe */
  stop() {
    if (this.stopped) {
      return;
    }
    this.stopped = true;
    this.spare?.stop();
    this.filter.frequency.setTargetAtTime(120, this.ctx.currentTime, 0.35);
    this.hush(0.45);
    setTimeout(() => this.bus.disconnect(), 3500);
  }

  private play(buffer: AudioBuffer, at: number, rate: number, time: number) {
    this.hush(EDGE);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(1, time + EDGE);
    gain.connect(this.filter);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = this.loop.start;
    source.loopEnd = this.loop.end;
    source.playbackRate.value = rate;
    source.connect(gain);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(time, placeInFile(at, this.loop));
    this.source = source;
    this.gain = gain;
    this.from = at;
    this.since = time;
    this.astray = 0;
  }

  /** La source en cours s'éteint (constante, s) */
  private hush(fall: number) {
    if (this.source && this.gain) {
      const time = this.ctx.currentTime;
      this.gain.gain.cancelScheduledValues(time);
      this.gain.gain.setTargetAtTime(0, time, fall);
      this.source.stop(time + 6 * fall);
    }
    this.source = null;
    this.gain = null;
  }
}
