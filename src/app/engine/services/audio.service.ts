import { Injectable } from "@angular/core";
import { Sound, SoundKey } from "../models/sound";
import { AudioLoader, AudioListener, Audio } from "three";
import { Racer } from "../models/racer";
import {
  ENGINE_LOOP_URLS,
  ENGINE_NEAR_GAIN,
  EngineLoopId,
  EngineRev,
  EngineTone,
  EngineTune,
  engineTuneOf,
  nearEngines,
} from "../race/engine-loops";
import { loopBounds } from "./sound-buffers";

/** Which volume of the settings a sound follows */
export type SoundChannel = "effects" | "ambience";

/** A kart's engine playing: its loop's voice and its rpm */
interface EngineSlot {
  loop: EngineLoopId;
  voice: LoopVoice;
  rev: EngineRev;
}

/** A recorded loop playing: `set` its rate and volume (0 to 1, eased), `stop` it */
export interface LoopVoice {
  set(rate: number, volume: number): void;
  stop(): void;
}

/** A tempo's change while it plays, spread evenly (s): felt, not heard as a cut */
export const TEMPO_EASE = 6;

/** The music lowered under a signal (duckSound): how low (0 to 1), its times (s) */
export interface Duck {
  level: number;
  down: number;
  until: number;
  up: number;
}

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
  /** The engines' ducking (setEngineDuck): now, wanted */
  private duck = 1;
  private duckTarget = 1;
  /** The ambience's gain (nature, weather, animals: its own slider) */
  private ambience = 1;
  /**
   * The engines, played from SoundKey.engine to its stop: the player's, and the
   * nearest karts' (each with its vehicle's loop)
   */
  private engineOn = false;
  private engines = new Map<Racer, EngineSlot>();
  private engineAt = 0;
  /** The player's vehicle (its garage's look): its engine's loop */
  private playerVehicle: string | null = null;
  /** The item loops playing (updateLoops), by what plays them */
  private loops = new Map<string, { url: string; voice: LoopVoice }>();
  /** The ambience's loops playing (updateAmbience), by what plays them */
  private ambienceLoops = new Map<string, { url: string; voice: LoopVoice }>();
  /** The synthesized music's output (musicOutput), at the music's volume */
  private musicBus: GainNode | null = null;
  /** Decoded files (each loaded once; null: missing or not decodable) */
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  /** The musics on their way (swapSound) */
  private swaps = new Map<SoundKey, object>();

  // Drift sound; the engines are recorded loops (engine-loops), the music is the
  // circuit's one (setSound); a sound without file is ignored by playSound / stopSound.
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
      // (replaced by setSound meanwhile)
      if (this.sounds[soundKey] === sound) {
        this.equip(soundKey, sound, buffer);
      }
    });
  }

  /** A sound's file there: its players, played if it was wanted meanwhile */
  private equip(soundKey: SoundKey, sound: Sound, buffer: AudioBuffer) {
    const make = () => {
      const audio = new Audio(this.audioListener);
      audio.setBuffer(buffer);
      audio.setLoop(sound.loop);
      if (sound.span) {
        audio.setLoopStart(sound.span.start);
        audio.setLoopEnd(sound.span.end);
      }
      audio.setVolume(sound.volume * this.gain(soundKey));
      if (sound.tempo) {
        audio.setPlaybackRate(sound.tempo);
      }
      return audio;
    };
    sound.audio = make();
    sound.audioBackup = make();
    sound.ready = true;
    if (sound.wanted && !sound.held) {
      this.playSound(soundKey);
    }
  }

  /**
   * The music changed without a gap: the one playing goes on until this one's file is
   * there (a boss's last phases, a race's end). Dropped if the music is stopped or set
   * meanwhile. `out`, `into` (s): the old one fades out, the new one fades in
   */
  swapSound(soundKey: SoundKey, sound: Sound, out = 0, into = 0) {
    const token = {};
    this.swaps.set(soundKey, token);
    void this.wholeMusic(sound.url).then((buffer) => {
      if (this.swaps.get(soundKey) !== token) {
        return;
      }
      const held = !!this.sounds[soundKey]?.held;
      if (out) {
        this.fadeSound(soundKey, out);
      } else {
        this.stopSound(soundKey);
      }
      if (!buffer) {
        return;
      }
      const next: Sound = { ...sound, wanted: true, held };
      this.sounds[soundKey] = next;
      this.equip(soundKey, next, buffer);
      if (into) {
        const level = next.audio.gain.gain;
        const now = next.audio.context.currentTime;
        level.cancelScheduledValues(now);
        level.setValueAtTime(0, now);
        level.linearRampToValueAtTime(
          next.volume * this.gain(soundKey),
          now + into
        );
      }
    });
  }

  /**
   * The music under a signal: down to `level` (0 to 1) in `down` s, there until `until` s,
   * back in `up` s
   */
  duckSound(soundKey: SoundKey, { level, down, until, up }: Duck) {
    const sound: Sound | undefined = this.sounds[soundKey];
    if (!sound?.ready || !sound.audio.isPlaying) {
      return;
    }
    const gain = sound.audio.gain.gain;
    const now = sound.audio.context.currentTime;
    const full = sound.volume * this.gain(soundKey);
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(full, now);
    gain.linearRampToValueAtTime(full * level, now + down);
    gain.setValueAtTime(full * level, now + until);
    gain.linearRampToValueAtTime(full, now + until + up);
  }

  /**
   * A whole piece decoded, not kept (~20 MB a minute: one at a time, the last one freed
   * by who asked); the one a sound already has is shared
   */
  wholeMusic(url: string): Promise<AudioBuffer | null> {
    const there = this.sounds.find((sound) => sound?.url === url && sound.ready)
      ?.audio?.buffer;
    if (there) {
      return Promise.resolve(there);
    }
    return new Promise((resolve) => {
      if (!this.audioLoader) {
        resolve(null);
        return;
      }
      this.audioLoader.load(url, resolve, undefined, () => resolve(null));
    });
  }

  /** Sets the file of a sound (e.g. the circuit's music), loaded if it changed. */
  setSound(soundKey: SoundKey, sound: Sound) {
    this.swaps?.delete(soundKey);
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

  /**
   * A loop's speed (1: as recorded), its pitch with it, eased while it plays; kept by a
   * pause, a file still on its way, until another sound is set
   */
  setTempo(soundKey: SoundKey, tempo: number) {
    const sound: Sound | undefined = this.sounds[soundKey];
    if (!sound || (sound.tempo ?? 1) === tempo) {
      return;
    }
    const before = sound.tempo ?? 1;
    sound.tempo = tempo;
    if (!sound.ready) {
      return;
    }
    // (three counts the whole time played at the last speed set, when it pauses: what is
    // played so far is counted here, or the music would jump at the next pause)
    const audio = sound.audio as Audio & {
      _progress: number;
      _startedAt: number;
    };
    if (audio.isPlaying) {
      const now = audio.context.currentTime;
      audio._progress +=
        Math.max(now - audio._startedAt, 0) * audio.playbackRate;
      audio._startedAt = now;
      // (and what the slow change will leave it behind the new speed)
      audio._progress -= ((tempo - before) * TEMPO_EASE) / 2;
    }
    audio.setPlaybackRate(tempo);
    if (audio.isPlaying) {
      const rate = (audio.source as AudioBufferSourceNode).playbackRate;
      const now = audio.context.currentTime;
      rate.cancelScheduledValues(now);
      rate.setValueAtTime(before, now);
      rate.linearRampToValueAtTime(tempo, now + TEMPO_EASE);
    }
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
    this.swaps?.delete(soundKey);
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
   * A loop's end, faded (s): its spare player takes its place at once, so that it can be
   * played again meanwhile. Not playing (paused, loading): simply stopped
   */
  fadeSound(soundKey: SoundKey, seconds: number) {
    const sound: Sound | undefined = this.sounds[soundKey];
    const leaving = sound?.ready ? sound.audio : null;
    if (!leaving?.isPlaying || !sound?.audioBackup) {
      this.stopSound(soundKey);
      return;
    }
    sound.audio = sound.audioBackup;
    sound.audioBackup = leaving;
    this.stopSound(soundKey);
    const level = leaving.gain.gain;
    const now = leaving.context.currentTime;
    level.cancelScheduledValues(now);
    level.setValueAtTime(level.value, now);
    level.linearRampToValueAtTime(0, now + seconds);
    setTimeout(() => {
      leaving.stop();
      level.cancelScheduledValues(0);
      leaving.setVolume(sound.volume * this.gain(soundKey));
    }, seconds * 1000);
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
  setVolumes(
    master: number,
    music: number,
    effects: number,
    ambience = effects
  ) {
    this.master = master;
    this.music = music;
    this.effects = effects;
    this.ambience = ambience;
    this.audioListener?.setMasterVolume(master);
    if (this.musicBus) {
      this.musicBus.gain.value = music;
    }
    for (const [key, sound] of this.sounds.entries()) {
      if (sound?.ready) {
        // (a fade under way would come back to the old volume)
        sound.audio.gain.gain.cancelScheduledValues(0);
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

  /**
   * Where a synthesized music plays (the island's, engine/music): the game's context
   * and a gain at the music's volume, then the master one. Null: no audio context
   */
  musicOutput(): { ctx: BaseAudioContext; out: AudioNode } | null {
    const listener = this.audioListener;
    if (!listener) {
      return null;
    }
    if (!this.musicBus) {
      this.musicBus = listener.context.createGain();
      this.musicBus.gain.value = this.music;
      this.musicBus.connect(listener.getInput());
    }
    return { ctx: listener.context, out: this.musicBus };
  }

  /** The player's vehicle (its 3D look's model): the loop its engine plays */
  setPlayerVehicle(vehicle: string | null) {
    this.playerVehicle = vehicle;
  }

  /** A sound file decoded (loaded once, shared); null if it cannot be */
  buffer(url: string): Promise<AudioBuffer | null> {
    let buffer = this.buffers.get(url);
    if (!buffer) {
      buffer = new Promise((resolve) => {
        if (!this.audioLoader) {
          resolve(null);
          return;
        }
        this.audioLoader.load(url, resolve, undefined, () => resolve(null));
      });
      this.buffers.set(url, buffer);
    }
    return buffer;
  }

  /**
   * A recorded loop (its file's padding skipped), silent until `set`: the effects'
   * volume, then the master one. Null: no audio context yet
   */
  loopVoice(url: string, channel: SoundChannel = "effects"): LoopVoice | null {
    const listener = this.audioListener;
    if (!listener) {
      return null;
    }
    const ctx = listener.context;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(listener.getInput());
    let source: AudioBufferSourceNode | null = null;
    let rate = 1;
    let stopped = false;
    void this.buffer(url).then((buffer) => {
      if (!buffer || stopped) {
        return;
      }
      const bounds = loopBounds(buffer.getChannelData(0), buffer.sampleRate);
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = bounds.start;
      source.loopEnd = bounds.end;
      source.playbackRate.value = rate;
      source.connect(out);
      source.start(0, bounds.start);
    });
    return {
      set: (r, volume) => {
        rate = r;
        const now = ctx.currentTime;
        source?.playbackRate.setTargetAtTime(r, now, 0.05);
        out.gain.setTargetAtTime(volume * this.channelGain(channel), now, 0.08);
      },
      stop: () => {
        stopped = true;
        try {
          source?.stop();
        } catch {
          // (never started)
        }
        out.disconnect();
      },
    };
  }

  /**
   * A recorded effect played once (a menu's, an item's): `volume` 0 to 1 (times the
   * effects' one, then the master one), `rate` its speed (and pitch). Nothing when
   * the effects are off or before the audio context
   */
  playFile(
    url: string,
    volume = 1,
    rate = 1,
    channel: SoundChannel = "effects",
    delay = 0
  ) {
    const listener = this.audioListener;
    const gain = this.channelGain(channel);
    if (!listener || gain <= 0 || volume <= 0) {
      return;
    }
    const ctx = listener.context;
    void this.buffer(url).then((buffer) => {
      if (!buffer) {
        return;
      }
      const out = ctx.createGain();
      out.gain.value = volume * gain;
      out.connect(listener.getInput());
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(out);
      source.onended = () => out.disconnect();
      source.start(ctx.currentTime + delay);
    });
  }

  /** The engines on (once): silent until updateEngine gives them their tone */
  private startEngine() {
    if (this.engineOn) {
      return;
    }
    this.engineOn = true;
    this.engineAt = 0;
  }

  private stopEngine() {
    this.engineOn = false;
    for (const slot of this.engines.values()) {
      slot.voice.stop();
    }
    this.engines.clear();
    this.updateLoops(new Map());
    this.updateAmbience(new Map());
  }

  /**
   * The recorded loops of the race's items (the stars round a kart, a rainbow
   * boost) and of the ground under the wheels (`rate`: their speed), as asked each frame: those asked play at their volume, the others stop.
   * None while the engines are off (the pause, the end of a race)
   */
  updateLoops(
    wanted: ReadonlyMap<string, { url: string; volume: number; rate?: number }>
  ) {
    this.playLoops(this.loops, this.engineOn ? wanted : new Map(), "effects");
  }

  /**
   * The ambience's loops (the ground's, the weather's), as asked each frame, on the
   * ambience's volume. None while the engines are off (the pause, out of a game)
   */
  updateAmbience(wanted: ReadonlyMap<string, { url: string; volume: number }>) {
    this.playLoops(
      this.ambienceLoops,
      this.engineOn ? wanted : new Map(),
      "ambience"
    );
  }

  /** A set of loops brought to what is asked: new ones started, the others stopped */
  private playLoops(
    playing: Map<string, { url: string; voice: LoopVoice }>,
    asked: ReadonlyMap<string, { url: string; volume: number; rate?: number }>,
    channel: SoundChannel
  ) {
    for (const [key, loop] of playing) {
      if (asked.get(key)?.url !== loop.url) {
        loop.voice.stop();
        playing.delete(key);
      }
    }
    for (const [key, want] of asked) {
      let loop = playing.get(key);
      if (!loop) {
        const voice = this.loopVoice(want.url, channel);
        if (!voice) {
          continue;
        }
        loop = { url: want.url, voice };
        playing.set(key, loop);
      }
      loop.voice.set(want.rate ?? 1, this.master > 0 ? want.volume : 0);
    }
  }

  /** How a racer's engine plays: its vehicle's loop, set for it (the player's garage one) */
  private engineTune(racer: Racer, player: Racer): EngineTune {
    return engineTuneOf(
      racer.vehicle ?? (racer === player ? this.playerVehicle : null)
    );
  }

  /** A racer's engine slot, (re)made when its vehicle changed; null: no context */
  private engineSlot(racer: Racer, loop: EngineLoopId): EngineSlot | null {
    const slot = this.engines.get(racer);
    if (slot?.loop === loop) {
      return slot;
    }
    slot?.voice.stop();
    const voice = this.loopVoice(ENGINE_LOOP_URLS[loop]);
    if (!voice) {
      this.engines.delete(racer);
      return null;
    }
    const made = { loop, voice, rev: new EngineRev() };
    this.engines.set(racer, made);
    return made;
  }

  /**
   * The engines following the karts (each frame): the player's at full volume, the
   * nearest `others` (AIs, other players) by their distance; silent when muted.
   * Nothing when they are stopped (the pause, the end of a race).
   */
  updateEngine(
    racer: Racer,
    now = performance.now(),
    others: readonly Racer[] = []
  ) {
    if (!this.engineOn) {
      return;
    }
    const dt = this.engineAt
      ? Math.min(0.1, Math.max(0, (now - this.engineAt) / 1000))
      : 1 / 60;
    this.engineAt = now;
    // (lowered under a loud sound of the player's, eased: the Geiger counter)
    this.duck += (this.duckTarget - this.duck) * Math.min(1, dt * 5);
    const heard = new Map<Racer, number>([[racer, 1]]);
    for (const near of nearEngines(
      racer,
      others.filter((o) => o !== racer)
    )) {
      heard.set(near.racer, near.hear * ENGINE_NEAR_GAIN);
    }
    for (const [kart, slot] of this.engines) {
      if (!heard.has(kart)) {
        slot.voice.stop();
        this.engines.delete(kart);
      }
    }
    for (const [kart, hear] of heard) {
      const tune = this.engineTune(kart, racer);
      const slot = this.engineSlot(kart, tune.loop);
      if (!slot) {
        continue;
      }
      const tone: EngineTone = slot.rev.step(kart, dt, tune);
      slot.voice.set(
        tone.rate,
        this.master > 0 ? tone.volume * hear * this.duck : 0
      );
    }
  }

  /**
   * The engines lowered (a factor, 1: as they are), eased over a few frames: under
   * the Épidémie's Geiger counter racing (engine/arena/geiger.ts geigerDuck)
   */
  setEngineDuck(factor: number) {
    this.duckTarget = factor;
  }

  /** The effects' volume, the master one (0: muted) */
  get effectsGain(): number {
    return this.effects;
  }
  get masterGain(): number {
    return this.master;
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

  private channelGain(channel: SoundChannel): number {
    return channel === "ambience" ? this.ambience : this.effects;
  }

  private gain(soundKey: SoundKey): number {
    return AudioService.isMusic(soundKey) ? this.music : this.effects;
  }
}
