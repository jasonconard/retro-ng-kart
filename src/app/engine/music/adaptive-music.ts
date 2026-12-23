import { MusicDirector, MusicSnapshot } from "./music-director";
import { MusicState } from "./music-mood";
import { MusicSynth } from "./music-synth";

/** Où joue la musique : le contexte du jeu et sa sortie (le volume « Musique ») */
export interface MusicOutput {
  ctx: BaseAudioContext;
  out: AudioNode;
}

/**
 * La musique de l'île : à chaque image, l'état du jeu (`update`) ; de temps en temps,
 * une phrase. Le synthé n'est fait qu'à la première phrase, une fois le son permis.
 */
export class AdaptiveMusicEngine {
  readonly director: MusicDirector;
  private synth: MusicSynth | null = null;
  private quiet = false;

  constructor(
    private readonly output: () => MusicOutput | null,
    random?: () => number,
    /** La grande réverbération calculée (la page d'écoute, pour comparer) */
    private readonly grand = false
  ) {
    this.director = new MusicDirector(random);
  }

  update(dt: number, state: MusicState) {
    if (this.quiet) {
      this.quiet = false;
      this.director.rest();
    }
    const synth = this.ready();
    if (!synth) {
      return;
    }
    const cue = this.director.step(dt, state);
    const now = this.director.snapshot();
    if (now) {
      synth.colour(
        now.mood.brightness + (1 - now.mood.brightness) * 0.7 * now.intensity,
        now.mood.reverb
      );
    }
    if (cue) {
      synth.play(cue.notes);
    }
  }

  /** La phrase suivante tout de suite (la page d'écoute) */
  playNext() {
    const cue = this.director.next();
    if (cue) {
      this.ready()?.play(cue.notes);
    }
  }

  /** Le silence tant qu'`update` n'est pas rappelé */
  hush() {
    if (!this.quiet) {
      this.quiet = true;
      this.synth?.hush();
    }
  }

  snapshot(): MusicSnapshot | null {
    return this.director.snapshot();
  }

  dispose() {
    this.synth?.dispose();
    this.synth = null;
  }

  /** Le synthé, dès que le navigateur laisse le son jouer */
  private ready(): MusicSynth | null {
    if (!this.synth) {
      const output = this.output();
      if (output?.ctx.state === "running") {
        this.synth = new MusicSynth(output.ctx, output.out, this.grand);
      }
    }
    return this.synth;
  }
}
