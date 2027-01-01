import type { DjNeon } from "./dj-neon";
import { NEON_TUNES, NeonNote, neonNotes, NeonTuneId } from "./neon-score";

/**
 * L'ancienne musique de DJ Néon, synthétisée, jouée si son morceau enregistré ne vient
 * pas (neon-track.ts) : elle lit l'horloge du combat
 * (neon-beat.ts) et la partition (neon-score.ts), un rien en avance ; elle n'est jamais
 * lue par le jeu. Un filtre se referme à chaque enceinte débranchée ; image brouillée, il
 * n'en passe plus qu'un grondement. Des timbres ronds, rien d'aigu.
 */

/**
 * Le morceau joué : l'entraînant, choisi par le joueur. Pour réécouter les autres :
 * `hubDebug.neonMusique("a")` à `("c")`, puis entrer dans le combat
 */
export const NEON_TUNE: { chosen: NeonTuneId } = { chosen: "a" };

/** Les notes sont posées si longtemps d'avance (ms) */
const AHEAD = 140;
/** Plus en retard que ça : sautée (ms) */
const LATE = 40;
const LEVEL = 0.5;
/** Le filtre : ouvert, par enceinte muette, brouillé (Hz) */
const OPEN = 7000;
const MUTED = 0.55;
const BLURRED = 420;

const hertz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Ce qu'elle lit du combat */
export type NeonScene = Pick<
  DjNeon,
  "beat" | "state" | "phaseShown" | "speakers"
>;

export class NeonMusic {
  private readonly bus: GainNode;
  private readonly filter: BiquadFilterNode;
  private readonly noise: AudioBuffer;
  /** Le dernier quart de temps posé, le tempo d'alors */
  private step = -1;
  private bpm = 0;
  private stopped = false;

  constructor(
    private readonly ctx: BaseAudioContext,
    out: AudioNode
  ) {
    this.bus = ctx.createGain();
    this.bus.gain.value = LEVEL;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = OPEN;
    this.filter.Q.value = 0.4;
    this.filter.connect(this.bus);
    this.bus.connect(out);
    const length = Math.floor(ctx.sampleRate * 0.25);
    this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let n = 0; n < length; n++) {
      data[n] = Math.random() * 2 - 1;
    }
  }

  /** À chaque image : pose ce qui vient */
  tick(foe: NeonScene, now: number) {
    if (this.stopped) {
      return;
    }
    const { beat, state } = foe;
    const time = this.ctx.currentTime;
    if (state === "dead") {
      this.stop();
      return;
    }
    if (beat.bpm !== this.bpm || beat.at(now) * 4 < this.step - 8) {
      // (un autre morceau : il reprend à son premier temps)
      this.bpm = beat.bpm;
      this.step = Math.ceil(beat.at(now) * 4) - 1;
    }
    const muted = foe.speakers.filter((one) => one.mute).length;
    this.filter.frequency.setTargetAtTime(
      state === "blur" ? BLURRED : OPEN * MUTED ** muted,
      time,
      0.12
    );
    const until = beat.at(now + AHEAD) * 4;
    while (this.step + 1 <= until) {
      this.step++;
      const due = beat.when(this.step / 4) - now;
      if (due < -LATE) {
        continue;
      }
      const start = time + Math.max(0, due) / 1000;
      for (const note of neonNotes(
        this.step,
        foe.phaseShown,
        state,
        NEON_TUNES[NEON_TUNE.chosen]
      )) {
        this.play(note, start, (note.length * beat.beat) / 4000);
      }
    }
  }

  /** Le combat fini, perdu ou quitté : le son retombe */
  stop() {
    if (this.stopped) {
      return;
    }
    this.stopped = true;
    const time = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(120, time, 0.35);
    this.bus.gain.setTargetAtTime(0, time, 0.45);
    setTimeout(() => this.bus.disconnect(), 3500);
  }

  private play({ voice, midi, velocity }: NeonNote, at: number, long: number) {
    const f = hertz(midi);
    switch (voice) {
      case "kick": {
        const osc = this.tone(
          "sine",
          118,
          at,
          0.4,
          this.hit(at, 0.6 * velocity, 0.09)
        );
        osc.frequency.setValueAtTime(118, at);
        osc.frequency.exponentialRampToValueAtTime(44, at + 0.09);
        break;
      }
      case "hat": {
        this.hiss(at, 0.05 * velocity, 0.022, "highpass", 6200);
        break;
      }
      case "clap": {
        this.hiss(at, 0.16 * velocity, 0.055, "bandpass", 1500);
        break;
      }
      case "bass": {
        const gain = this.hit(at, 0.3 * velocity, long * 0.7);
        this.tone("triangle", f, at, long * 3.5, gain);
        this.tone(
          "sine",
          f * 2,
          at,
          long * 3.5,
          this.hit(at, 0.08 * velocity, long * 0.5)
        );
        break;
      }
      case "chord": {
        this.tone("triangle", f, at, 0.8, this.hit(at, 0.05 * velocity, 0.12));
        break;
      }
      case "arp": {
        this.tone("sine", f, at, 0.7, this.hit(at, 0.075 * velocity, 0.11));
        this.tone(
          "triangle",
          f * 2,
          at,
          0.3,
          this.hit(at, 0.012 * velocity, 0.05)
        );
        break;
      }
      case "pad": {
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.055 * velocity, at + long * 0.35);
        gain.gain.setTargetAtTime(0, at + long * 0.8, long * 0.12);
        gain.connect(this.filter);
        this.tone("triangle", f, at, long * 1.5, gain).detune.value = 5;
        break;
      }
      case "lead": {
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.085 * velocity, at + 0.03);
        gain.gain.setTargetAtTime(0, at + long * 0.7, 0.09);
        gain.connect(this.filter);
        this.tone("triangle", f, at, long + 0.5, gain);
        break;
      }
    }
  }

  private hit(at: number, peak: number, fall: number): GainNode {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.005);
    gain.gain.setTargetAtTime(0, at + 0.005, fall);
    gain.connect(this.filter);
    return gain;
  }

  private tone(
    type: OscillatorType,
    frequency: number,
    at: number,
    long: number,
    out: AudioNode
  ): OscillatorNode {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    osc.connect(out);
    osc.start(at);
    osc.stop(at + long);
    osc.onended = () => out.disconnect();
    return osc;
  }

  private hiss(
    at: number,
    peak: number,
    fall: number,
    type: BiquadFilterType,
    frequency: number
  ) {
    const gain = this.hit(at, peak, fall);
    const band = this.ctx.createBiquadFilter();
    band.type = type;
    band.frequency.value = frequency;
    band.connect(gain);
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.connect(band);
    source.start(at);
    source.stop(at + 0.24);
    source.onended = () => gain.disconnect();
  }
}
