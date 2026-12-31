import { TestBed } from "@angular/core/testing";
import { HubService } from "./hub.service";
import { AudioService } from "../services/audio.service";
import { DriverService } from "../services/driver.service";
import { Driver } from "../models/driver";
import { DriverStats } from "../models/driverStats";
import { MoveAction, Racer } from "../models/racer";
import { Difficulty, ROAM_CLASS } from "../models/rules";
import { speedReading, toKmh } from "../../shared/speedometer/speedometer";
import { wadeGround } from "./island";

const driver = () =>
  new Driver({
    id: "loki",
    name: "LOKI",
    sprite: { url: "loki.png", mat: null },
    mainColor: "#ff0000",
    stats: new DriverStats({
      speed: 3,
      acceleration: 3,
      weight: 3,
      handling: 3,
      traction: 3,
      luck: 3,
      width: 6,
    }),
  });

/** No Web Audio in the tests */
const SILENT = {
  setSound: () => undefined,
  setVolumes: () => undefined,
  playSound: () => undefined,
  stopSound: () => undefined,
  synth: () => undefined,
  playFile: () => undefined,
};

/** The hub's private parts the test reaches */
interface HubInside {
  player: Racer | null;
  running: boolean;
  createPlayer(d: Driver, x: number, y: number, direction: number): Racer;
}

describe("HubService: the kart's speed on the island, always at 200cc", () => {
  let hub: HubService;
  let inside: HubInside;
  let drivers: DriverService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: SILENT }],
    });
    hub = TestBed.inject(HubService);
    inside = hub as unknown as HubInside;
    drivers = TestBed.inject(DriverService);
  });

  /**
   * Full throttle on the road for some ticks, as RacerService.move does it (the
   * engine's level, divided by the class): the speed reached (map px per tick)
   */
  function throttle(racer: Racer, ticks: number): number {
    for (let i = 0; i < ticks; i++) {
      racer.accelerationLevel = drivers.getCarCurrentAccelerationLevel(
        MoveAction.go_forward,
        racer
      );
      racer.speed = drivers.getCarCurrentSpeed(racer) / racer.difficulty;
    }
    return racer.speed;
  }

  /** The island's kart, at another class (a race's) */
  function at(cc: Difficulty): Racer {
    const kart = inside.createPlayer(driver(), 0, 0, 0);
    kart.difficulty = cc;
    return kart;
  }

  it("drives the island at 200cc, whatever class the races are run at", () => {
    expect(ROAM_CLASS).toBe(Difficulty.cc200);
    expect(inside.createPlayer(driver(), 0, 0, 0).difficulty).toBe(ROAM_CLASS);
  });

  it("goes faster and picks up speed sooner in 200cc, slower in 50cc", () => {
    const top: Record<string, number> = {};
    const early: Record<string, number> = {};
    for (const [id, cc] of [
      ["cc50", Difficulty.cc50],
      ["cc100", Difficulty.cc100],
      ["cc150", Difficulty.cc150],
      ["cc200", Difficulty.cc200],
    ] as const) {
      early[id] = throttle(at(cc), 30);
      top[id] = throttle(at(cc), 600);
    }
    // The same ratios as the races: 150 / 180, 150 / 130, 150 / 80 of the 100cc
    expect(top["cc200"] / top["cc100"]).toBeCloseTo(150 / 80, 5);
    expect(top["cc50"] / top["cc100"]).toBeCloseTo(150 / 180, 5);
    expect(top["cc150"] / top["cc100"]).toBeCloseTo(150 / 130, 5);
    // (the acceleration too: half a second of throttle)
    expect(early["cc200"] / early["cc100"]).toBeCloseTo(150 / 80, 5);
    expect(early["cc200"]).toBeGreaterThan(early["cc150"]);
    expect(early["cc50"]).toBeLessThan(early["cc100"]);
    // In km/h on the speedometer
    expect(toKmh(top["cc100"])).toBe(101);
    expect(toKmh(top["cc200"])).toBe(189);
  });

  it("is slower in the shallows than on the meadow, the slower the deeper", () => {
    const top = (ground: number) => {
      const kart = inside.createPlayer(driver(), 0, 0, 0);
      kart.ground = ground;
      return throttle(kart, 600);
    };
    const meadow = top(0.92);
    const edge = top(wadeGround(1 / 3));
    const limit = top(wadeGround(1));
    expect(edge).toBeLessThan(meadow);
    expect(limit).toBeLessThan(edge);
    expect(limit / meadow).toBeGreaterThan(0.4);
  });

  it("reads the kart's top speed and class on the speedometer", () => {
    const kart = at(Difficulty.cc150);
    expect(speedReading(kart)).toEqual({
      kmh: 0,
      topKmh: 116,
      boost: false,
      cc: "150cc",
    });
  });
});
