import { AudioService, TEMPO_EASE } from "./audio.service";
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

  it("changes the tempo without moving the music, now or at the next pause", () => {
    const rate = {
      cancelScheduledValues: vi.fn(),
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
    };
    const player = {
      isPlaying: true,
      playbackRate: 1,
      _progress: 5,
      _startedAt: 100,
      context: { currentTime: 130 },
      source: { playbackRate: rate },
      setPlaybackRate: vi.fn((value: number) => {
        player.playbackRate = value;
      }),
    };
    const audio = service({ ready: true, audio: player as never });
    audio.setTempo(SoundKey.stageMusic, 1.08);
    // (30 s played at 1: counted before the new speed, less the slow change's lag)
    expect(player._progress).toBeCloseTo(35 - (0.08 * TEMPO_EASE) / 2, 6);
    expect(player._startedAt).toBe(130);
    expect(player.playbackRate).toBe(1.08);
    expect(rate.setValueAtTime).toHaveBeenLastCalledWith(1, 130);
    expect(rate.linearRampToValueAtTime).toHaveBeenLastCalledWith(
      1.08,
      130 + TEMPO_EASE
    );
    audio.setTempo(SoundKey.stageMusic, 1.08);
    expect(player.setPlaybackRate).toHaveBeenCalledTimes(1);
  });

  it("paused, or still loading: the tempo waits for it", () => {
    const player = {
      isPlaying: false,
      _progress: 5,
      setPlaybackRate: vi.fn(),
    };
    const audio = service({ ready: true, audio: player as never });
    audio.setTempo(SoundKey.stageMusic, 1.08);
    expect(player.setPlaybackRate).toHaveBeenCalledWith(1.08);
    expect(player._progress).toBe(5);
    const loading = service({ ready: false });
    loading.setTempo(SoundKey.stageMusic, 1.08);
    expect(loading.sounds[SoundKey.stageMusic].tempo).toBe(1.08);
  });

  it("fades out, its spare player ready to start again meanwhile", () => {
    vi.useFakeTimers();
    const level = {
      value: 0.5,
      cancelScheduledValues: vi.fn(),
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
    };
    const leaving = Object.assign(fakeAudio(), {
      gain: { gain: level },
      context: { currentTime: 10 },
      setVolume: vi.fn(),
    });
    const spare = fakeAudio();
    const audio = service({
      ready: true,
      audio: leaving as never,
      audioBackup: spare as never,
    });
    audio.playSound(SoundKey.stageMusic);
    audio.fadeSound(SoundKey.stageMusic, 0.8);
    expect(leaving.stop).not.toHaveBeenCalled();
    expect(level.linearRampToValueAtTime).toHaveBeenCalledWith(0, 10.8);
    audio.playSound(SoundKey.stageMusic);
    expect(spare.play).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(800);
    expect(leaving.stop).toHaveBeenCalledTimes(1);
    expect(leaving.setVolume).toHaveBeenCalledTimes(1);
    expect(spare.isPlaying).toBe(true);
    vi.useRealTimers();
  });

  it("swaps with a fade: the old one goes, the new one comes up", async () => {
    const param = () => ({
      value: 0.5,
      cancelScheduledValues: vi.fn(),
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
    });
    const player = () =>
      Object.assign(fakeAudio(), {
        gain: { gain: param() },
        context: { currentTime: 10 },
        setVolume: vi.fn(),
      });
    const [leaving, coming] = [player(), player()];
    const audio = service({
      ready: true,
      audio: leaving as never,
      audioBackup: player() as never,
    });
    Object.assign(audio, { swaps: new Map(), music: 0.5 });
    vi.spyOn(audio, "wholeMusic").mockResolvedValue({} as AudioBuffer);
    vi.spyOn(
      audio as unknown as { equip: () => void },
      "equip"
    ).mockImplementation(((_: SoundKey, sound: Sound) =>
      Object.assign(sound, { audio: coming, ready: true })) as never);
    audio.playSound(SoundKey.stageMusic);
    audio.swapSound(
      SoundKey.stageMusic,
      { url: "b.m4a", volume: 0.6, loop: true },
      1,
      2
    );
    await Promise.resolve();
    expect(leaving.isPlaying).toBe(true);
    expect(leaving.gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(
      0,
      11
    );
    expect(coming.gain.gain.setValueAtTime).toHaveBeenCalledWith(0, 10);
    expect(coming.gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(
      0.3,
      12
    );
  });

  it("ducks under a signal, then comes back to its volume", () => {
    const level = {
      cancelScheduledValues: vi.fn(),
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
    };
    const player = Object.assign(fakeAudio(), {
      gain: { gain: level },
      context: { currentTime: 10 },
    });
    const audio = service({
      ready: true,
      volume: 0.8,
      audio: player as never,
    });
    Object.assign(audio, { music: 1 });
    const duck = { level: 0.25, down: 0.5, until: 2, up: 1 };
    audio.duckSound(SoundKey.stageMusic, duck);
    expect(level.linearRampToValueAtTime).not.toHaveBeenCalled();
    audio.playSound(SoundKey.stageMusic);
    audio.duckSound(SoundKey.stageMusic, duck);
    expect(level.linearRampToValueAtTime.mock.calls).toEqual([
      [0.2, 10.5],
      [0.8, 13],
    ]);
  });

  it("fading a paused music simply stops it", () => {
    const player = fakeAudio();
    const audio = service({ ready: true, audio: player as never });
    audio.playSound(SoundKey.stageMusic);
    audio.pauseSound(SoundKey.stageMusic);
    audio.fadeSound(SoundKey.stageMusic, 0.8);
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

describe("AudioService: the recorded engines", () => {
  function engineService(master = 1) {
    const audio = service({});
    const voices: {
      url: string;
      set: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
    }[] = [];
    Object.assign(audio, {
      master,
      effects: 1,
      engineOn: false,
      engines: new Map(),
      engineAt: 0,
      duck: 1,
      duckTarget: 1,
      loops: new Map(),
      ambienceLoops: new Map(),
      playerVehicle: null,
    });
    // (no Web Audio: each loop's voice faked)
    audio.loopVoice = vi.fn((url: string) => {
      const voice = { url, set: vi.fn(), stop: vi.fn() };
      voices.push(voice);
      return voice;
    }) as never;
    return { audio, voices };
  }
  const kart = (name: string, x = 0, extra = {}) =>
    ({
      name,
      x,
      y: 0,
      accelerationLevel: 100,
      bonus: 1,
      jumpStart: -1,
      driver: { name },
      ...extra,
    }) as never;

  it("plays once, follows the kart, stops at the pause (no sound after)", () => {
    const { audio, voices } = engineService();
    const player = kart("Mario");
    audio.playSound(SoundKey.engine);
    audio.playSound(SoundKey.engine);
    audio.updateEngine(player, 1000);
    expect(voices).toHaveLength(1);
    const [rate, volume] = voices[0].set.mock.calls.at(-1);
    expect(rate).toBeGreaterThan(0);
    expect(volume).toBeGreaterThan(0);

    audio.stopSound(SoundKey.engine);
    expect(voices[0].stop).toHaveBeenCalledTimes(1);
    audio.updateEngine(player, 1016);
    expect(voices).toHaveLength(1);
    expect(voices[0].set).toHaveBeenCalledTimes(1);
  });

  it("muted: silent", () => {
    const { audio, voices } = engineService(0);
    audio.playSound(SoundKey.engine);
    audio.updateEngine(kart("Mario"), 1000);
    expect(voices[0].set.mock.calls.at(-1)[1]).toBe(0);
  });

  it("the player's garage vehicle, else each kart's own", () => {
    const { audio, voices } = engineService();
    audio.setPlayerVehicle("carotte");
    audio.playSound(SoundKey.engine);
    audio.updateEngine(kart("Mario"), 1000, [
      kart("Luigi", 50, { vehicle: "drakkar" }),
    ]);
    expect(voices.map((v) => v.url)).toEqual([
      "assets/sfx/engine/carotte.mp3",
      "assets/sfx/engine/drakkar.mp3",
    ]);
  });

  it("hears the nearest karts only, quieter, and lets the far ones go", () => {
    const { audio, voices } = engineService();
    const player = kart("Mario");
    const near = kart("Luigi", 40);
    const far = kart("Peach", 1000);
    audio.playSound(SoundKey.engine);
    audio.updateEngine(player, 1000, [player, near, far]);
    expect(voices).toHaveLength(2);
    expect(voices[1].set.mock.calls.at(-1)[1]).toBeLessThan(
      voices[0].set.mock.calls.at(-1)[1]
    );

    (near as { x: number }).x = 900;
    audio.updateEngine(player, 1016, [player, near, far]);
    expect(voices[1].stop).toHaveBeenCalledTimes(1);
  });
});

describe("AudioService: the item loops", () => {
  it("plays the loops asked, stops the others, and all with the engines", () => {
    const audio = service({});
    const voices: {
      url: string;
      set: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
    }[] = [];
    Object.assign(audio, {
      master: 1,
      effects: 1,
      engineOn: false,
      engines: new Map(),
      loops: new Map(),
      ambienceLoops: new Map(),
    });
    audio.loopVoice = vi.fn((url: string) => {
      const voice = { url, set: vi.fn(), stop: vi.fn() };
      voices.push(voice);
      return voice;
    }) as never;
    const star = new Map([["tripleStar:A", { url: "s.mp3", volume: 0.2 }]]);

    // (no race running: nothing)
    audio.updateLoops(star);
    expect(voices).toHaveLength(0);

    audio.playSound(SoundKey.engine);
    audio.updateLoops(star);
    audio.updateLoops(star);
    expect(voices).toHaveLength(1);
    expect(voices[0].set).toHaveBeenLastCalledWith(1, 0.2);

    audio.updateLoops(new Map());
    expect(voices[0].stop).toHaveBeenCalledTimes(1);

    audio.updateLoops(star);
    audio.stopSound(SoundKey.engine);
    expect(voices[1].stop).toHaveBeenCalledTimes(1);
  });
});

describe("AudioService: the ambience", () => {
  it("plays its loops on the ambience's volume while a game runs, none after", () => {
    const audio = service({});
    const voices: {
      url: string;
      channel: string;
      stop: ReturnType<typeof vi.fn>;
    }[] = [];
    Object.assign(audio, {
      master: 1,
      effects: 1,
      ambience: 1,
      engineOn: false,
      engines: new Map(),
      loops: new Map(),
      ambienceLoops: new Map(),
    });
    audio.loopVoice = vi.fn((url: string, channel: string) => {
      const voice = { url, channel, set: vi.fn(), stop: vi.fn() };
      voices.push(voice);
      return voice;
    }) as never;
    const waves = new Map([["waves", { url: "w.mp3", volume: 0.3 }]]);
    audio.playSound(SoundKey.engine);
    audio.updateAmbience(waves);
    expect(voices.map((v) => v.channel)).toEqual(["ambience"]);
    audio.stopSound(SoundKey.engine);
    expect(voices[0].stop).toHaveBeenCalledTimes(1);
    audio.updateAmbience(waves);
    expect(voices).toHaveLength(1);
  });
});
