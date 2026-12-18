import { Injectable } from "@angular/core";
import { Sound, SoundKey } from "../models/sound";
import { AudioLoader, AudioListener, Audio } from "three";
import { Racer } from "../models/racer";
import { EngineState, EngineVoice, playEngine } from "../race/engine-sound";

@Injectable({
  providedIn: "root",
})
export class AudioService {
  public sounds: Sound[] = [];

  private audioListener: AudioListener;
  private audioLoader: AudioLoader;
  /** The settings' gains: all the sounds, the music, the effects */
  private master = 1;
  private music = 1;
  private effects = 1;
  /** The player's engine: synthesized (no file), played from SoundKey.engine to its stop */
  private engine: {
    loop: { set(volume: number): void; stop(): void };
    voice: EngineVoice;
  } | null = null;
  private engineState = new EngineState();
  private engineAt = 0;

  // Drift sound; the engine is synthesized (playEngine), the music is the circuit's
  // one (setSound), item sounds are to come (playSound / stopSound ignore a sound
  // without file).
  constructor() {
    this.sounds[SoundKey.drift] = {
      url: "assets/wav/drift.wav",
      volume: 0.3,
      loop: true,
    };
    this.initSounds();
  }

  initSounds() {
    this.audioListener = new AudioListener();
    this.audioListener.setMasterVolume(this.master);
    this.audioLoader = new AudioLoader();

    this.initSound(SoundKey.bonus);
    this.initSound(SoundKey.superbonus);
    this.initSound(SoundKey.stageMusic);
    this.initSound(SoundKey.stageFailed);
    this.initSound(SoundKey.stageSuccess);
    this.initSound(SoundKey.drift);
    this.unlockOnGesture();
  }

  /**
   * The browser keeps the audio context suspended until the player touches the page
   * (no music on the title screen before): resumed at the first gesture.
   */
  private unlockOnGesture() {
    if (typeof document === "undefined") {
      return;
    }
    const events = ["pointerdown", "keydown", "touchend"];
    const unlock = () => {
      const ctx = this.audioListener?.context;
      if (ctx && ctx.state !== "running") {
        ctx.resume().catch(() => {});
      }
      events.forEach((e) => document.removeEventListener(e, unlock, true));
    };
    events.forEach((e) => document.addEventListener(e, unlock, true));
  }

  initSound(soundKey: SoundKey) {
    const sound: Sound = this.sounds[soundKey];
    if (!sound) {
      return;
    }

    this.audioLoader.load(sound.url, (buffer) => {
      const audio = new Audio(this.audioListener);
      audio.setBuffer(buffer);
      audio.setLoop(sound.loop);
      audio.setVolume(sound.volume * this.gain(soundKey));

      const audioBackup = new Audio(this.audioListener);
      audioBackup.setBuffer(buffer);
      audioBackup.setLoop(sound.loop);
      audioBackup.setVolume(sound.volume * this.gain(soundKey));

      // (replaced by setSound meanwhile)
      if (this.sounds[soundKey] !== sound) {
        return;
      }

      sound.audio = audio;
      sound.audioBackup = audioBackup;
      sound.ready = true;

      if (sound.wanted && !sound.held) {
        this.playSound(soundKey);
      }
    });
  }

  /** Sets the file of a sound (e.g. the circuit's music), loaded if it changed. */
  setSound(soundKey: SoundKey, sound: Sound) {
    const current: Sound = this.sounds[soundKey];
    if (current && current.url === sound.url) {
      current.volume = sound.volume;
      if (current.ready) {
        current.audio.setVolume(sound.volume * this.gain(soundKey));
      }
      return;
    }

    this.stopSound(soundKey);
    this.sounds[soundKey] = { ...sound };
    this.initSound(soundKey);
  }

  playSound(soundKey: SoundKey) {
    if (soundKey === SoundKey.engine) {
      this.startEngine();
      return;
    }
    const sound: Sound = this.sounds[soundKey];
    if (sound?.held && sound.loop) {
      sound.wanted = true;
      return;
    }
    if (sound && !sound.ready && sound.loop) {
      sound.wanted = true;
    }
    if (sound && sound.ready && !sound.started) {
      if (sound.loop) {
        sound.started = true;
        sound.audio.play();
      } else {
        if (sound.audio.isPlaying) {
          sound.audioBackup.play();
        } else {
          sound.audio.play();
        }
      }
    }
  }

  stopSound(soundKey: SoundKey) {
    if (soundKey === SoundKey.engine) {
      this.stopEngine();
      return;
    }
    const sound: Sound = this.sounds[soundKey];
    if (sound) {
      sound.wanted = false;
      sound.held = false;
    }
    if (sound && sound.ready) {
      sound.started = false;
      if (sound.audio.isPlaying) {
        sound.audio.stop();
      }
    }
  }

  /**
   * Pauses a loop sound (the music, at a game's pause): it stops where it is and
   * waits for resumeSound (not played meanwhile, even if its file loads)
   */
  pauseSound(soundKey: SoundKey) {
    const sound: Sound = this.sounds[soundKey];
    if (!sound || sound.held) {
      return;
    }
    sound.held = true;
    if (sound.ready && sound.audio.isPlaying) {
      sound.audio.pause();
    }
  }

  /** A paused sound played again, from where it was (if it was playing or wanted) */
  resumeSound(soundKey: SoundKey) {
    const sound: Sound = this.sounds[soundKey];
    if (!sound?.held) {
      return;
    }
    sound.held = false;
    if (!sound.ready) {
      return;
    }
    if (sound.started) {
      if (!sound.audio.isPlaying) {
        sound.audio.play();
      }
    } else if (sound.wanted) {
      this.playSound(soundKey);
    }
  }

  /** The audio context: suspended or running (null before three made it) */
  get contextState(): AudioContextState | null {
    return this.audioListener?.context.state ?? null;
  }

  /**
   * Every sound silenced at once (the app hidden): the context suspended, the music,
   * the engines and the traps' sounds frozen where they are
   */
  suspend(): Promise<void> {
    const ctx = this.audioListener?.context;
    if (!ctx || ctx.state === "closed") {
      return Promise.resolve();
    }
    return ctx.suspend().catch(() => {});
  }

  /**
   * The context running again (the app shown). Resolves to false when the browser
   * keeps it suspended (iOS, Android: it waits for a touch)
   */
  resume(): Promise<boolean> {
    const ctx = this.audioListener?.context;
    if (!ctx || ctx.state === "closed") {
      return Promise.resolve(true);
    }
    return ctx
      .resume()
      .then(() => ctx.state === "running")
      .catch(() => false);
  }

  updateVolume(soundKey: SoundKey, volume: number) {
    const sound: Sound = this.sounds[soundKey];
    if (sound && sound.ready) {
      sound.audio.setVolume(volume * this.gain(soundKey));
    }
  }

  /**
   * The settings' volumes: `master` for every sound (0: muted), `music` and
   * `effects` (gains: 1, the sounds as they were made)
   */
  setVolumes(master: number, music: number, effects: number) {
    this.master = master;
    this.music = music;
    this.effects = effects;
    this.audioListener?.setMasterVolume(master);
    for (const [key, sound] of this.sounds.entries()) {
      if (sound?.ready) {
        sound.audio.setVolume(sound.volume * this.gain(key));
        sound.audioBackup?.setVolume(sound.volume * this.gain(key));
      }
    }
  }

  /**
   * A synthesized effect (no file): `play` builds it on the context, into `out` (the
   * effects' volume, then the master one)
   */
  synth(play: (ctx: BaseAudioContext, out: AudioNode) => void) {
    const listener = this.audioListener;
    if (!listener || this.effects <= 0) {
      return;
    }
    const ctx = listener.context;
    const out = ctx.createGain();
    out.gain.value = this.effects;
    out.connect(listener.getInput());
    play(ctx, out);
    setTimeout(() => out.disconnect(), 2000);
  }

  /**
   * A synthesized loop (no file): `play` builds it once on the context, into a gain
   * the caller drives (`set`: 0 to 1, times the effects' volume, eased) until `stop`.
   * Null: no audio context yet
   */
  synthLoop(
    play: (ctx: BaseAudioContext, out: AudioNode) => () => void
  ): { set(volume: number): void; stop(): void } | null {
    const listener = this.audioListener;
    if (!listener) {
      return null;
    }
    const ctx = listener.context;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(listener.getInput());
    const end = play(ctx, out);
    return {
      set: (volume) =>
        out.gain.setTargetAtTime(volume * this.effects, ctx.currentTime, 0.08),
      stop: () => {
        end();
        out.disconnect();
      },
    };
  }

  /** The engine started (once): silent until updateEngine gives it its tone */
  private startEngine() {
    if (this.engine) {
      return;
    }
    let voice!: EngineVoice;
    const loop = this.synthLoop((ctx, out) => {
      voice = playEngine(ctx, out);
      return voice.stop;
    });
    if (loop) {
      this.engine = { loop, voice };
      this.engineState.reset();
      this.engineAt = 0;
    }
  }

  private stopEngine() {
    this.engine?.loop.stop();
    this.engine = null;
  }

  /**
   * The engine following the player's kart (each frame): its gear, its load and the
   * light effects (EngineState); silent when muted. Nothing when it is stopped (the
   * pause, the end of a race).
   */
  updateEngine(racer: Racer, now = performance.now()) {
    if (!this.engine) {
      return;
    }
    const dt = this.engineAt
      ? Math.min(0.1, Math.max(0, (now - this.engineAt) / 1000))
      : 1 / 60;
    this.engineAt = now;
    const tone = this.engineState.step(racer, dt);
    this.engine.voice.tune(tone);
    this.engine.loop.set(this.master > 0 ? tone.volume : 0);
  }

  /** Is this sound music (else an effect) */
  private static isMusic(soundKey: SoundKey): boolean {
    return [
      SoundKey.stageMusic,
      SoundKey.stageSuccess,
      SoundKey.stageFailed,
      SoundKey.menuMusic,
    ].includes(soundKey);
  }

  private gain(soundKey: SoundKey): number {
    return AudioService.isMusic(soundKey) ? this.music : this.effects;
  }
}
