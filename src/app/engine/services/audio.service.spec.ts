import { AudioService } from "./audio.service";
import { Sound, SoundKey } from "../models/sound";
import { EngineState } from "../race/engine-sound";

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

describe("AudioService: the synthesized engine", () => {
  function engineService(master = 1) {
    const audio = service({});
    const set = vi.fn();
    const stop = vi.fn();
    const tune = vi.fn();
    Object.assign(audio, {
      master,
      effects: 1,
      engine: null,
      engineState: new EngineState(),
      engineAt: 0,
    });
    // (no Web Audio: the loop and the voice faked, the voice put in once started)
    audio.synthLoop = vi.fn(() => ({ set, stop })) as never;
    const start = () => {
      audio.playSound(SoundKey.engine);
      (audio as unknown as { engine: { voice: unknown } }).engine.voice = {
        tune,
        stop: vi.fn(),
      };
    };
    return { audio, set, stop, tune, start };
  }
  const racer = {
    accelerationLevel: 100,
    bonus: 1,
    jumpStart: -1,
    driver: { name: "Mario" },
  } as never;

  it("plays once, follows the kart, stops at the pause (no sound after)", () => {
    const { audio, set, stop, tune, start } = engineService();
    start();
    audio.playSound(SoundKey.engine);
    expect(audio.synthLoop).toHaveBeenCalledTimes(1);
    audio.updateEngine(racer, 1000);
    expect(set.mock.calls.at(-1)[0]).toBeGreaterThan(0);
    expect(tune).toHaveBeenCalledTimes(1);

    audio.stopSound(SoundKey.engine);
    expect(stop).toHaveBeenCalledTimes(1);
    set.mockClear();
    audio.updateEngine(racer, 1016);
    expect(set).not.toHaveBeenCalled();
  });

  it("muted: silent", () => {
    const { audio, set, start } = engineService(0);
    start();
    audio.updateEngine(racer, 1000);
    expect(set).toHaveBeenLastCalledWith(0);
  });
});
