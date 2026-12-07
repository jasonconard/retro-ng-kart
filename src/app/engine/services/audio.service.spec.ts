import { AudioService } from "./audio.service";
import { Sound, SoundKey } from "../models/sound";

/** A three.js Audio stand-in: playing or not */
function fakeAudio() {
  const audio = {
    isPlaying: false,
    play: vi.fn(() => {
      audio.isPlaying = true;
    }),
    pause: vi.fn(() => {
      audio.isPlaying = false;
    }),
    stop: vi.fn(() => {
      audio.isPlaying = false;
    }),
  };
  return audio;
}

/** The service without Web Audio (no context in the tests): its sounds only */
function service(music: Partial<Sound>) {
  const audio = Object.create(AudioService.prototype) as AudioService;
  audio.sounds = [];
  audio.sounds[SoundKey.stageMusic] = {
    url: "m.m4a",
    volume: 1,
    loop: true,
    ...music,
  } as Sound;
  return audio;
}

describe("AudioService: the music paused with a game", () => {
  it("pauses the music where it is, plays it again from there", () => {
    const player = fakeAudio();
    const audio = service({ ready: true, audio: player as never });
    audio.playSound(SoundKey.stageMusic);
    expect(player.isPlaying).toBe(true);

    audio.pauseSound(SoundKey.stageMusic);
    expect(player.pause).toHaveBeenCalledTimes(1);
    // (asked again meanwhile: still waiting)
    audio.playSound(SoundKey.stageMusic);
    expect(player.isPlaying).toBe(false);

    audio.resumeSound(SoundKey.stageMusic);
    expect(player.isPlaying).toBe(true);
    expect(player.stop).not.toHaveBeenCalled();
  });

  it("not loaded yet: does not start before the game resumes", () => {
    const audio = service({ ready: false });
    audio.playSound(SoundKey.stageMusic);
    audio.pauseSound(SoundKey.stageMusic);
    const sound = audio.sounds[SoundKey.stageMusic];
    // (loaded during the pause)
    const player = fakeAudio();
    sound.audio = player as never;
    sound.ready = true;
    audio.playSound(SoundKey.stageMusic);
    expect(player.play).not.toHaveBeenCalled();

    audio.resumeSound(SoundKey.stageMusic);
    expect(player.play).toHaveBeenCalledTimes(1);
  });

  it("stopped during the pause: not played again on resuming", () => {
    const player = fakeAudio();
    const audio = service({ ready: true, audio: player as never });
    audio.playSound(SoundKey.stageMusic);
    audio.pauseSound(SoundKey.stageMusic);
    audio.stopSound(SoundKey.stageMusic);
    audio.resumeSound(SoundKey.stageMusic);
    expect(player.play).toHaveBeenCalledTimes(1);
  });
});
