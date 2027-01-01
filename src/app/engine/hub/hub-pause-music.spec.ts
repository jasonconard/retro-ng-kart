import { TestBed } from "@angular/core/testing";
import { HubService } from "./hub.service";
import { AudioService } from "../services/audio.service";
import { SoundKey } from "../models/sound";
import {
  LAST_LAP_DUCK,
  LAST_LAP_SIGNAL,
  LAST_LAP_TEMPO,
  RACE_LAST_LAP,
  lastLapTempo,
} from "../music/last-lap";
import { DUEL_MUSIC, PODIUM_MUSIC } from "../music/library/music-catalog";
import RACES from "../../../assets/hub/island1/races.json";

/** The hub's private parts the test reaches */
interface HubInside {
  race: object | null;
  online: object | null;
}

describe("HubService: the race's music under the pause menu", () => {
  let hub: HubService;
  let audio: {
    pauseSound: ReturnType<typeof vi.fn>;
    resumeSound: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    audio = { pauseSound: vi.fn(), resumeSound: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            ...audio,
            setVolumes: () => undefined,
            setSound: () => undefined,
            playSound: () => undefined,
            stopSound: () => undefined,
            synth: () => undefined,
            playFile: () => undefined,
          },
        },
      ],
    });
    hub = TestBed.inject(HubService);
  });

  function racing(online: boolean) {
    const inside = hub as unknown as HubInside;
    inside.race = { pauseKeys: () => undefined, shift: () => undefined };
    inside.online = online ? {} : null;
  }

  it("holds the race's music in an online race too (not over the menu's)", () => {
    racing(true);
    hub.setPaused(true, true);
    expect(audio.pauseSound).toHaveBeenCalledWith(SoundKey.stageMusic);
    hub.setPaused(false);
    expect(audio.resumeSound).toHaveBeenCalledWith(SoundKey.stageMusic);
  });

  it("holds it alone too, once per pause", () => {
    racing(false);
    hub.setPaused(true, true);
    hub.setPaused(true, true);
    expect(audio.pauseSound).toHaveBeenCalledTimes(1);
  });
});

describe("HubService : la musique du dernier tour", () => {
  function setup() {
    const setTempo = vi.fn();
    const playFile = vi.fn();
    const duckSound = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            setTempo,
            playFile,
            duckSound,
            setVolumes: () => undefined,
            setSound: () => undefined,
          },
        },
      ],
    });
    const hub = TestBed.inject(HubService) as unknown as {
      raceCalls(race: object, now: number): void;
    };
    const race = {
      course: { id: "tina" },
      startTime: 10_000,
      laps: 3,
      rules: { battle: false },
      player: { turn: 1 },
      result: null as object | null,
    };
    return { hub, race, setTempo, playFile, duckSound };
  }

  it("la musique baisse sous le signal, accélère dessous, une seule fois", () => {
    const { hub, race, setTempo, playFile, duckSound } = setup();
    hub.raceCalls(race, 60_000);
    expect(setTempo).not.toHaveBeenCalled();
    race.player.turn = 2;
    playFile.mockClear();
    hub.raceCalls(race, 70_000);
    expect(playFile).toHaveBeenCalledTimes(1);
    hub.raceCalls(race, 70_000 + LAST_LAP_SIGNAL - 1);
    expect(setTempo).not.toHaveBeenCalled();
    hub.raceCalls(race, 70_000 + LAST_LAP_SIGNAL);
    hub.raceCalls(race, 90_000);
    expect(setTempo).toHaveBeenCalledTimes(1);
    expect(duckSound).toHaveBeenCalledTimes(1);
    expect(duckSound).toHaveBeenCalledWith(SoundKey.stageMusic, LAST_LAP_DUCK);
    expect(LAST_LAP_SIGNAL / 1000).toBeLessThan(LAST_LAP_DUCK.until);
    expect(setTempo).toHaveBeenCalledWith(
      SoundKey.stageMusic,
      RACE_LAST_LAP["tina"]
    );
  });

  it("ni une course d'un seul tour, ni une arène, ni une course finie", () => {
    const { hub, race, setTempo } = setup();
    race.player.turn = 2;
    for (const other of [
      { ...race, laps: 1, player: { turn: 0 } },
      { ...race, rules: { battle: true } },
      { ...race, result: {} },
    ]) {
      hub.raceCalls(other, 70_000);
      hub.raceCalls(other, 80_000);
    }
    expect(setTempo).not.toHaveBeenCalled();
  });

  it("chaque circuit de l'île a sa vitesse, les autres courses la commune", () => {
    for (const { id } of RACES.circuits) {
      expect(RACE_LAST_LAP[id], id).toBeDefined();
    }
    for (const tempo of Object.values(RACE_LAST_LAP)) {
      expect(tempo).toBeGreaterThanOrEqual(1);
      expect(tempo).toBeLessThanOrEqual(1.25);
    }
    expect(lastLapTempo("mon-ile")).toBe(LAST_LAP_TEMPO);
  });
});

describe("HubService : la musique d'un défi", () => {
  function setup() {
    const calls: string[] = [];
    const note = (name: string) => () => void calls.push(name);
    const setSound = vi.fn(note("set"));
    const swapSound = vi.fn(note("swap"));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            setSound,
            stopSound: note("stop"),
            setTempo: note("tempo"),
            pauseSound: note("pause"),
            resumeSound: note("resume"),
            playSound: note("play"),
            fadeSound: note("fade"),
            swapSound,
            setVolumes: () => undefined,
            playFile: () => undefined,
            synth: () => undefined,
          },
        },
      ],
    });
    const hub = TestBed.inject(HubService);
    // (le moteur préparé à la création de l'île)
    calls.length = 0;
    setSound.mockClear();
    return { hub, calls, setSound, swapSound };
  }

  it("attend le signal, repart du début, s'éteint une seule fois", () => {
    const { hub, calls, setSound } = setup();
    hub.setPaused(true);
    calls.length = 0;
    hub.challengeMusic(DUEL_MUSIC);
    expect(setSound.mock.calls[0]).toEqual([
      SoundKey.stageMusic,
      expect.objectContaining({ url: DUEL_MUSIC, loop: true }),
    ]);
    expect(calls).toEqual(["set", "stop", "tempo", "pause", "play"]);
    hub.setPaused(false);
    expect(calls.at(-1)).toBe("resume");
    hub.setPaused(true);
    expect(calls.at(-1)).toBe("pause");
    calls.length = 0;
    hub.challengeMusic(null);
    hub.challengeMusic(null);
    expect(calls).toEqual(["fade"]);
  });

  it("le podium d'une coupe prend la place de la course, puis s'éteint", () => {
    const { hub, calls, swapSound } = setup();
    hub.podiumMusic(false);
    hub.podiumMusic(true);
    expect(swapSound.mock.calls[0]).toEqual([
      SoundKey.stageMusic,
      expect.objectContaining({ url: PODIUM_MUSIC, loop: true }),
      // (l'ancienne s'éteint, celle-ci monte)
      1,
      1.8,
    ]);
    hub.podiumMusic(false);
    expect(calls).toEqual(["swap", "fade"]);
  });

  it("sans défi, rien à éteindre : la musique d'une course reste", () => {
    const { hub, calls } = setup();
    hub.challengeMusic(null);
    expect(calls).toEqual([]);
  });
});
