import { Racer, RacerStatus } from "../models/racer";
import { MAX_SPEED_BASE } from "../services/driver.service";
import {
  ENGINE_CAP_HZ,
  ENGINE_GEARS,
  ENGINE_IDLE_HZ,
  ENGINE_SHIFT_DIP,
  ENGINE_VOLUME_LOAD,
  EngineState,
  engineFrequency,
  engineVariant,
  engineVolume,
  gearRpm,
} from "./engine-sound";

/** A kart at a share of the top engine level */
function kart(share: number, more: Partial<Racer> = {}): Racer {
  return {
    accelerationLevel: share * MAX_SPEED_BASE,
    bonus: 1,
    status: RacerStatus.normal,
    airborne: false,
    jumpStart: -1,
    sunk: 0,
    driver: { name: "Mario" },
    ...more,
  } as unknown as Racer;
}

describe("engine sound: rpm to note", () => {
  it("idles low, never above the cap (even with a high driver and a boost)", () => {
    expect(engineFrequency(0)).toBe(ENGINE_IDLE_HZ);
    expect(engineFrequency(1)).toBeLessThanOrEqual(180);
    expect(engineFrequency(1, 1.1 * 1.05 * 1.06)).toBe(ENGINE_CAP_HZ);
    expect(ENGINE_CAP_HZ).toBeLessThanOrEqual(180);
  });

  it("drivers differ by ±10 % at most, the same driver always the same", () => {
    for (const name of ["Mario", "Luigi", "Peach", "Bowser", ""]) {
      const v = engineVariant(name);
      expect(v.pitch).toBeGreaterThanOrEqual(0.9);
      expect(v.pitch).toBeLessThanOrEqual(1.1);
      expect(engineVariant(name)).toEqual(v);
    }
  });
});

describe("engine sound: gears", () => {
  it("revs up in each gear, drops at the shift", () => {
    expect(gearRpm(0, 0)).toBe(0);
    const end = gearRpm(ENGINE_GEARS[0], 0);
    const start = gearRpm(ENGINE_GEARS[0] + 0.001, 1);
    expect(start).toBeLessThan(end - 0.2);
    expect(gearRpm(ENGINE_GEARS[1], 1)).toBeGreaterThan(start);
  });

  it("shifts up through the 4 gears while accelerating, with a short dip", () => {
    const state = new EngineState();
    let previous = state.step(kart(0), 1 / 60);
    const volumes: number[] = [];
    for (let s = 0.01; s <= 1; s += 0.01) {
      const tone = state.step(kart(s), 1 / 60);
      volumes.push(tone.volume);
      if (state.gear > 0 && tone.frequency < previous.frequency - 10) {
        expect(tone.volume).toBeLessThan(previous.volume);
      }
      previous = tone;
    }
    expect(state.gear).toBe(ENGINE_GEARS.length - 1);
    expect(Math.min(...volumes.slice(30))).toBeLessThan(
      Math.max(...volumes.slice(30)) * (ENGINE_SHIFT_DIP + 0.1)
    );
  });

  it("does not hunt between two gears around a shift point", () => {
    const state = new EngineState();
    state.step(kart(ENGINE_GEARS[0] + 0.01), 1 / 60);
    expect(state.gear).toBe(1);
    state.step(kart(ENGINE_GEARS[0] - 0.01), 1 / 60);
    expect(state.gear).toBe(1);
  });
});

describe("engine sound: volume by the load", () => {
  it("louder under throttle than coasting, a soft purr idling", () => {
    expect(engineVolume(1, 0.5, false)).toBeGreaterThan(
      engineVolume(0, 0.5, false) * 1.5
    );
    expect(engineVolume(0, 0, true)).toBeLessThan(engineVolume(0, 0.5, false));
    expect(engineVolume(1, 1, false)).toBeLessThanOrEqual(ENGINE_VOLUME_LOAD);
  });

  it("reads the pedal from the engine level: accelerating vs lifting off", () => {
    const up = new EngineState();
    const down = new EngineState();
    up.step(kart(0.6), 1 / 60);
    down.step(kart(0.62), 1 / 60);
    let a = up.step(kart(0.6), 1 / 60);
    let b = down.step(kart(0.62), 1 / 60);
    for (let i = 1; i <= 30; i++) {
      a = up.step(kart(0.6 + i * 0.001), 1 / 60);
      b = down.step(kart(0.62 - i * 0.001), 1 / 60);
    }
    expect(a.volume).toBeGreaterThan(b.volume * 1.4);
  });

  it("the boost bites a little more, the water muffles", () => {
    const tone = (more: Partial<Racer>) => {
      const s = new EngineState();
      s.step(kart(0.8, more), 1 / 60);
      return s.step(kart(0.8, more), 1 / 60);
    };
    const plain = tone({});
    expect(tone({ bonus: 1.5 }).cutoff).toBeGreaterThan(plain.cutoff);
    expect(tone({ sunk: 0.5 }).cutoff).toBeLessThan(plain.cutoff);
    expect(tone({ bonus: 1.5 }).frequency).toBeLessThanOrEqual(ENGINE_CAP_HZ);
  });
});
