import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import { provideRouter } from "@angular/router";
import { GameService } from "./game.service";
import { AudioService } from "./audio.service";
import { SoundKey } from "../models/sound";
import { Racer } from "../models/racer";

/** The app sent behind (as a phone or another tab does), or shown again */
function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    value: state,
    configurable: true,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

/** The race's clocks, private: read and set in the tests */
interface Clocks {
  race: unknown;
  animation: number;
  startTime: number;
  lapStartTime: number;
  lastFrameTime: number;
}

describe("GameService: the pause in the background", () => {
  let game: GameService;
  let clocks: Clocks;
  let now: number;
  let racer: Partial<Racer>;
  const audio = {
    setVolumes: vi.fn(),
    playSound: vi.fn(),
    stopSound: vi.fn(),
    pauseSound: vi.fn(),
    resumeSound: vi.fn(),
    synth: vi.fn(),
    playFile: vi.fn(),
    suspend: vi.fn(() => Promise.resolve()),
    resume: vi.fn(() => Promise.resolve(true)),
  };

  beforeEach(() => {
    Object.values(audio).forEach((f) => f.mockClear());
    now = 10_000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(7);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: AudioService, useValue: audio },
      ],
    });
    game = TestBed.inject(GameService);
    clocks = game as unknown as Clocks;
    racer = { turboUntil: 11_000, spinUntil: 5000, jumpStart: -1 };
    // A race running: started 5 s ago, a turbo for 1 s more
    clocks.race = { racers: [racer] };
    clocks.animation = 1;
    clocks.startTime = 5000;
    clocks.lapStartTime = 5000;
    clocks.lastFrameTime = now;
  });

  afterEach(() => {
    setVisibility("visible");
    clocks.race = null;
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it("pauses the race when hidden, its music and engine with it", () => {
    setVisibility("hidden");
    expect(game.paused()).toBe(true);
    expect(audio.stopSound).toHaveBeenCalledWith(SoundKey.engine);
    expect(audio.pauseSound).toHaveBeenCalledWith(SoundKey.stageMusic);
    expect(audio.suspend).toHaveBeenCalled();
  });

  it("stays paused when shown again, the music still waiting", () => {
    setVisibility("hidden");
    now += 60_000;
    setVisibility("visible");
    expect(game.paused()).toBe(true);
    expect(audio.resume).toHaveBeenCalled();
    expect(audio.resumeSound).not.toHaveBeenCalled();
  });

  it("no time lost in the background: the clocks move on by the time away", () => {
    setVisibility("hidden");
    now += 60_000;
    setVisibility("visible");
    game.setPaused(false);
    expect(game.paused()).toBe(false);
    expect(audio.resumeSound).toHaveBeenCalledWith(SoundKey.stageMusic);
    // (the race's time and the turbo left as they were at the pause)
    expect(now - clocks.startTime).toBe(5000);
    expect(now - clocks.lapStartTime).toBe(5000);
    expect((racer.turboUntil ?? 0) - now).toBe(1000);
    expect(racer.spinUntil).toBe(5000);
    // (the next frame's delta from now, not from before the pause)
    expect(clocks.lastFrameTime).toBe(now);
  });
});
