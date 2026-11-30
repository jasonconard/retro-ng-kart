import { Injectable } from "@angular/core";
import { Sound, SoundKey } from "../models/sound";
import { AudioLoader, AudioListener, Audio } from "three";

@Injectable({
  providedIn: "root",
})
export class AudioService {
  public sounds: Sound[] = [];

  private audioListener: AudioListener;
  private audioLoader: AudioLoader;

  // Only the engine and drift sounds for now: musics and item sounds are to come
  // (playSound / stopSound ignore a sound without file).
  constructor() {
    this.sounds[SoundKey.drift] = {
      url: "assets/wav/drift.wav",
      volume: 0.3,
      loop: true,
    };
    this.sounds[SoundKey.engine] = {
      url: "assets/wav/engine.wav",
      volume: 0.1,
      loop: true,
    };
    this.initSounds();
  }

  initSounds() {
    this.audioListener = new AudioListener();
    this.audioLoader = new AudioLoader();

    this.initSound(SoundKey.bonus);
    this.initSound(SoundKey.superbonus);
    this.initSound(SoundKey.stageMusic);
    this.initSound(SoundKey.stageFailed);
    this.initSound(SoundKey.stageSuccess);
    this.initSound(SoundKey.drift);
    this.initSound(SoundKey.engine);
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
      audio.setVolume(sound.volume);

      const audioBackup = new Audio(this.audioListener);
      audioBackup.setBuffer(buffer);
      audioBackup.setLoop(sound.loop);
      audioBackup.setVolume(sound.volume);

      sound.audio = audio;
      sound.audioBackup = audioBackup;
      sound.ready = true;
    });
  }

  playSound(soundKey: SoundKey) {
    const sound: Sound = this.sounds[soundKey];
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
    const sound: Sound = this.sounds[soundKey];
    if (sound && sound.ready) {
      sound.started = false;
      if (sound.audio.isPlaying) {
        sound.audio.stop();
      }
    }
  }

  updatePitch(soundKey: SoundKey, pitch: number) {
    const sound: Sound = this.sounds[soundKey];
    if (sound && sound.ready) {
      sound.audio.setDetune(pitch);
    }
  }

  updateVolume(soundKey: SoundKey, volume: number) {
    const sound: Sound = this.sounds[soundKey];
    if (sound && sound.ready) {
      sound.audio.setVolume(volume);
    }
  }
}
