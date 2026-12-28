import {
  ENGINE_RATES,
  ENGINE_RATE_CAP,
  EngineRev,
  ENGINE_TUNES,
  engineLoopOf,
  engineTuneOf,
  nearEngines,
} from "./engine-loops";
import { MAX_SPEED_BASE } from "../services/driver.service";
import { RacerStatus } from "../models/racer";

const racer = (level: number, extra = {}) =>
  ({
    accelerationLevel: level,
    bonus: 1,
    jumpStart: -1,
    status: RacerStatus.normal,
    driver: { name: "" },
    name: "",
    ...extra,
  }) as never;

describe("engine loops", () => {
  it("a vehicle's loop, a kart when unknown", () => {
    expect(engineLoopOf("carotte")).toBe("carotte");
    expect(engineLoopOf("drakkar")).toBe("drakkar");
    expect(engineLoopOf("moto-neon")).toBe("moto");
    expect(engineLoopOf(undefined)).toBe("kart");
    expect(engineLoopOf("soucoupe")).toBe("kart");
  });

  it("the vehicles without a loop of their own: another's, higher or lower", () => {
    const tone = (id: string) =>
      new EngineRev().step(racer(100), 1 / 60, engineTuneOf(id)).rate;
    expect(engineLoopOf("tracteur")).toBe("drakkar");
    expect(tone("monoplace")).toBeGreaterThan(tone("carotte"));
    expect(tone("tracteur")).toBeLessThan(tone("drakkar"));
    expect(tone("rover")).toBeLessThan(tone("carpe"));
    expect(tone("traineau")).toBeGreaterThan(tone("drakkar"));
    expect(tone("fusee")).toBeGreaterThan(tone("carotte"));
    expect(ENGINE_TUNES["nuage"].volume).toBeLessThan(0.7);
    expect(tone("tsubame")).toBeGreaterThan(tone("kart"));
    expect(engineTuneOf("constructor")).toEqual(engineTuneOf("kart"));
  });

  it("revs up continuously with the speed (no gear drop)", () => {
    const rev = new EngineRev();
    let last = 0;
    for (let level = 0; level <= MAX_SPEED_BASE; level += 10) {
      const { rate } = rev.step(racer(level), 1 / 60, ENGINE_TUNES["kart"]);
      expect(rate).toBeGreaterThanOrEqual(last);
      last = rate;
    }
    expect(last).toBeGreaterThan(ENGINE_RATES.kart.idle);
  });

  it("roars more and more on the grid with the start gauge, then settles", () => {
    const rev = new EngineRev();
    const kart = ENGINE_TUNES["kart"];
    let last = rev.step(racer(0), 1 / 60, kart);
    const idle = last;
    for (let level = 0.1; level < 0.75; level += 0.1) {
      const tone = rev.step(racer(0, { rev: level }), 1 / 60, kart);
      expect(tone.rate).toBeGreaterThan(last.rate);
      expect(tone.volume).toBeGreaterThan(last.volume);
      last = tone;
    }
    // (GO: down in a moment, not at once)
    expect(rev.step(racer(0, { rev: 0 }), 1 / 60, kart).rate).toBeGreaterThan(
      idle.rate * 1.2
    );
    for (let k = 0; k < 60; k++) {
      last = rev.step(racer(0, { rev: 0 }), 1 / 60, kart);
    }
    expect(last.rate).toBeCloseTo(idle.rate);
  });

  it("a boost and the air raise it, never past the cap", () => {
    const top = new EngineRev().step(
      racer(MAX_SPEED_BASE),
      1 / 60,
      ENGINE_TUNES["drakkar"]
    );
    const boosted = new EngineRev().step(
      racer(MAX_SPEED_BASE, { bonus: 2, airborne: true }),
      1 / 60,
      ENGINE_TUNES["drakkar"]
    );
    expect(boosted.rate).toBeGreaterThan(top.rate);
    expect(boosted.rate).toBeLessThanOrEqual(ENGINE_RATE_CAP);
  });

  it("louder accelerating than lifting off", () => {
    const up = new EngineRev();
    up.step(racer(50), 0.1, ENGINE_TUNES["kart"]);
    const pushing = up.step(racer(80), 0.1, ENGINE_TUNES["kart"]);
    const down = new EngineRev();
    down.step(racer(110), 0.1, ENGINE_TUNES["kart"]);
    const lifting = down.step(racer(80), 0.1, ENGINE_TUNES["kart"]);
    expect(pushing.volume).toBeGreaterThan(lifting.volume);
  });

  it("the nearest karts in earshot, nearest first", () => {
    const at = { x: 0, y: 0 };
    const k = (x: number) => ({ x, y: 0 }) as never;
    const a = k(100),
      b = k(20),
      c = k(5000);
    const heard = nearEngines(at, [a, b, c]);
    expect(heard.map((h) => h.racer)).toEqual([b, a]);
    expect(nearEngines(at, [a, b], 1)).toHaveLength(1);
  });
});
