import { TestBed } from "@angular/core/testing";
import { signal } from "@angular/core";
import { CHALLENGES_STORAGE_KEY, ChallengeService } from "./challenge.service";
import {
  CHALLENGES,
  COSMETICS,
  formatTime,
  formatValue,
  medalOf,
} from "./challenge-catalog";
import { HubService } from "../hub.service";
import { CarnetService } from "../carnet/carnet.service";
import { RacerStatus } from "../../models/racer";

describe("challenge catalog", () => {
  it("has a time trial, a drift, a jump and a notebook challenge per region", () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(30);
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(CHALLENGES.length);
    for (const kind of ["trial", "drift", "jump", "carnet"]) {
      expect(CHALLENGES.some((c) => c.kind === kind)).toBe(true);
    }
    for (const challenge of CHALLENGES) {
      const [bronze, silver, gold] = challenge.medals;
      if (challenge.lower) {
        expect(bronze).toBeGreaterThan(silver);
        expect(silver).toBeGreaterThan(gold);
      } else {
        expect(bronze).toBeLessThanOrEqual(silver);
        expect(silver).toBeLessThanOrEqual(gold);
      }
    }
  });

  it("keeps the sakura hills' challenges as they were, gives the bamboo grove its own", () => {
    const of = (id: string) => CHALLENGES.find((c) => c.id === id)!;
    // (the clearing, now the bamboo grove's, still the sakura time trial's start:
    // the records kept are for the same runs)
    expect(of("trial-sakura").start).toEqual({
      x: 3344,
      y: 5328,
      name: "Clairière des bambous",
    });
    expect(of("drift-sakura").start?.name).toBe("Château du Dédale Ninja");
    expect(of("jump-sakura").start?.name).toBe("Dojo Sakura");
    // (the bamboo grove's: from its alley to its oratory, a drift at its fountain,
    // a jump from its oratory; never from Wukong's arena)
    expect(of("trial-bambou").name).toBe(
      "Allée des Lanternes → Oratoire du Roi singe"
    );
    expect(of("drift-bambou").start?.name).toBe("Fontaine des Moines");
    expect(of("jump-bambou").start?.name).toBe("Oratoire du Roi singe");
    expect(of("carnet-bambou").medals).toEqual([1, 3, 4]);
  });

  it("gives the medal of a value", () => {
    const trial = CHALLENGES.find((c) => c.kind === "trial")!;
    const drift = CHALLENGES.find((c) => c.kind === "drift")!;
    expect(medalOf(trial, null)).toBe(0);
    expect(medalOf(trial, trial.medals[0] + 1)).toBe(0);
    expect(medalOf(trial, trial.medals[1])).toBe(2);
    expect(medalOf(trial, 1)).toBe(3);
    expect(medalOf(drift, 0)).toBe(0);
    expect(medalOf(drift, drift.medals[2])).toBe(3);
  });

  it("writes times, drifts and jumps", () => {
    expect(formatTime(48.24)).toBe("0:48.2");
    expect(formatTime(65)).toBe("1:05.0");
    const drift = CHALLENGES.find((c) => c.kind === "drift")!;
    expect(formatValue(drift, 12.34)).toBe("12,3 s");
    expect(formatValue(drift, 12.34, "en")).toBe("12.3 s");
  });
});

describe("ChallengeService", () => {
  const kart = {
    x: 0,
    y: 0,
    status: RacerStatus.normal,
    airborne: false,
  };
  const hub = {
    kart: () => kart,
    loading: signal(false),
    error: signal<string | null>(null),
    racing: () => false,
    islandInfo: () => ({ sites: [] }),
    setPaused: vi.fn(),
    teleport: vi.fn(async (x: number, y: number) => ({ x, y })),
    bearingTo: () => 0,
  };
  let service: ChallengeService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [{ provide: HubService, useValue: hub }, CarnetService],
    });
    service = TestBed.inject(ChallengeService);
    TestBed.tick();
  });

  const trial = CHALLENGES.find((c) => c.kind === "trial")!;
  const drift = CHALLENGES.find((c) => c.kind === "drift")!;

  it("finds the start the kart is on", () => {
    kart.x = trial.start!.x;
    kart.y = trial.start!.y;
    for (let i = 0; i < 6; i++) {
      service.tick(0.016);
    }
    expect(service.nearby()?.id).toBe(
      CHALLENGES.find(
        (c) =>
          c.start && Math.hypot(c.start.x - kart.x, c.start.y - kart.y) < 130
      )?.id
    );
  });

  it("runs a time trial: countdown, clock, finish, medal and coins", () => {
    kart.x = trial.start!.x;
    kart.y = trial.start!.y;
    service.begin(trial);
    expect(hub.setPaused).toHaveBeenLastCalledWith(true, true);
    for (let i = 0; i < 31; i++) {
      service.tick(0.1);
    }
    expect(service.run()?.countdown).toBe(0);
    expect(hub.setPaused).toHaveBeenLastCalledWith(false);
    for (let i = 0; i < 100; i++) {
      service.tick(0.1);
    }
    kart.x = trial.finish!.x;
    kart.y = trial.finish!.y;
    service.tick(0.1);
    const result = service.result()!;
    expect(result.value).toBeCloseTo(10.2, 1);
    expect(result.medal).toBe(3);
    expect(result.coins).toBe(80);
    expect(service.coins()).toBe(80);
    expect(service.medals()[trial.id]).toBe(3);
    TestBed.tick();
    expect(
      JSON.parse(localStorage.getItem(CHALLENGES_STORAGE_KEY)!).best[trial.id]
    ).toBeCloseTo(10.2, 1);
  });

  it("counts the drift, pays only a better medal, freezes under the pause", () => {
    service.begin(drift);
    for (let i = 0; i < 30; i++) {
      service.tick(0.1);
    }
    kart.status = RacerStatus.drifting;
    service.frozen.set(true);
    service.tick(5);
    expect(service.run()?.value).toBe(0);
    service.frozen.set(false);
    for (let i = 0; i < 70; i++) {
      service.tick(0.1);
    }
    kart.status = RacerStatus.normal;
    while (service.run()) {
      service.tick(0.5);
    }
    expect(service.result()?.value).toBeCloseTo(7, 1);
    expect(service.result()?.medal).toBe(1);
    expect(service.coins()).toBe(20);
  });

  it("buys a cosmetic with the coins, its colour for the garage", () => {
    service.import({ coins: 400 });
    expect(service.buy(COSMETICS[0].id)).toBe(true);
    expect(service.coins()).toBe(100);
    expect(service.extraColors()).toEqual([COSMETICS[0].color]);
    expect(service.buy(COSMETICS[1].id)).toBe(false);
  });

  it("follows a challenge, and the island's progress counts its medals", () => {
    service.track(trial);
    expect(service.tracked()?.id).toBe(trial.id);
    const before = service.islandPercent();
    service.import({ best: { [trial.id]: 1 } });
    expect(service.islandPercent()).toBeGreaterThanOrEqual(before);
    expect(service.medalCounts().gold).toBe(1);
  });
});
