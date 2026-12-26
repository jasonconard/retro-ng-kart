import { Driver } from "../models/driver";
import { DRIFT_TURBOS, Racer } from "../models/racer";
import { Difficulty } from "../models/rules";
import {
  START_FALL_TIME,
  START_GAUGE_LINGER,
  START_GOOD_FROM,
  START_LABEL_TIME,
  START_RISE_TIME,
  START_STALL_FROM,
  START_STALL_TIME,
  START_TURBO_FROM,
  StartGauge,
  aiStart,
  greenCalm,
  applyStart,
  startResult,
  startPace,
  startZone,
  stepStartGauge,
} from "./start-gauge";

const TICK = 1000 / 60;

function kart(): Racer {
  return new Racer({
    driver: {
      stats: { speed: 3, traction: 3, handling: 3, weight: 3, acceleration: 3 },
    } as Driver,
    rotation: 0,
    difficulty: 100,
  });
}

describe("start-gauge: the start's gauge at the countdown", () => {
  it("has its notches at 60, 70 and 75 %", () => {
    expect([START_GOOD_FROM, START_TURBO_FROM, START_STALL_FROM]).toEqual([
      0.6, 0.7, 0.75,
    ]);
  });

  it("gives a start by zone: grey plain, yellow good, green turbo, red stalled", () => {
    expect(startZone(0)).toBe("grey");
    expect(startResult(0.3)).toBe("normal");
    expect(startResult(0.599)).toBe("normal");
    expect(startResult(0.6)).toBe("good");
    expect(startResult(0.69)).toBe("good");
    expect(startResult(0.7)).toBe("turbo");
    expect(startResult(0.749)).toBe("turbo");
    expect(startResult(0.75)).toBe("stall");
    expect(startResult(1)).toBe("stall");
  });

  it("moves the cursor right while held, back left on its own once let go", () => {
    let level = 0;
    // (held 0.6 s: half way, a plain start still)
    for (let t = 0; t < 600; t += TICK) {
      level = stepStartGauge(level, true, TICK);
    }
    expect(level).toBeCloseTo(600 / START_RISE_TIME, 1);
    // (held on: the green slows it down, the end reached all the same)
    for (let t = 0; t < 3000; t += TICK) {
      level = stepStartGauge(level, true, TICK);
    }
    expect(level).toBe(1);
    // (let go: back to the start in FALL_TIME, never below)
    for (let t = 0; t < START_FALL_TIME / 2; t += TICK) {
      level = stepStartGauge(level, false, TICK);
    }
    expect(level).toBeCloseTo(0.5, 1);
    for (let t = 0; t < START_FALL_TIME; t += TICK) {
      level = stepStartGauge(level, false, TICK);
    }
    expect(level).toBe(0);
  });

  it("goes faster and faster while held, gently by small taps", () => {
    expect(startPace(0)).toBeLessThan(0.5);
    expect(startPace(5000)).toBeGreaterThan(1.3);
    const rise = (taps: number) => {
      const gauge = new StartGauge();
      for (let k = 0; k < taps; k++) {
        for (let t = 0; t < 600 / taps; t++) {
          gauge.step(true, 1);
        }
        gauge.step(false, 1);
      }
      return gauge.level;
    };
    // (the same time held: in one go, much further)
    expect(rise(1)).toBeGreaterThan(rise(6) * 1.5);
    // (one press from the start still reaches the green well before GO)
    const gauge = new StartGauge();
    let time = 0;
    while (gauge.level < START_TURBO_FROM) {
      gauge.step(true, TICK);
      time += TICK;
    }
    expect(time).toBeGreaterThan(700);
    expect(time).toBeLessThan(1300);
    // (even taps hold it in place)
    const level = gauge.level;
    for (let k = 0; k < 10; k++) {
      for (let t = 0; t < 6; t++) {
        gauge.step(k % 2 === 1, TICK);
      }
    }
    expect(Math.abs(gauge.level - level)).toBeLessThan(0.06);
  });

  it("crosses the green slower than the rest", () => {
    const fast = stepStartGauge(0.5, true, 100) - 0.5;
    const slow = stepStartGauge(0.72, true, 100) - 0.72;
    expect(slow).toBeLessThan(fast);
  });

  it("boosts a good start as a level 1 drift, a turbo as a level 2", () => {
    const bonus: [number, number][] = [];
    const setBonus = (_: Racer, amount: number, duration: number) =>
      bonus.push([amount, duration]);
    applyStart(kart(), "good", 1000, setBonus);
    applyStart(kart(), "turbo", 1000, setBonus);
    applyStart(kart(), "normal", 1000, setBonus);
    expect(bonus).toEqual([
      [DRIFT_TURBOS[1].boost, DRIFT_TURBOS[1].time],
      [DRIFT_TURBOS[2].boost, DRIFT_TURBOS[2].time],
    ]);
  });

  it("stalls a red start: held still as if hit, a second", () => {
    const racer = kart();
    racer.accelerationLevel = 0.5;
    const setBonus = vi.fn();
    applyStart(racer, "stall", 1000, setBonus);
    expect(setBonus).not.toHaveBeenCalled();
    expect(racer.spinUntil).toBe(1000 + START_STALL_TIME);
    expect(racer.accelerationLevel).toBe(0);
  });

  it("resolves the player's gauge once at GO, the label after it", () => {
    const gauge = new StartGauge();
    for (let t = 0; t < 900; t += TICK) {
      gauge.step(true, TICK);
    }
    expect(gauge.hud(0, true)?.level).toBeCloseTo(gauge.level);
    expect(gauge.resolve(5000)).toBe("good");
    expect(gauge.resolve(5100)).toBeNull();
    // (frozen from GO on)
    const level = gauge.level;
    gauge.step(true, 500);
    expect(gauge.level).toBe(level);
    expect(gauge.hud(5000 + START_GAUGE_LINGER - 1, false)?.level).toBe(level);
    expect(gauge.hud(5000 + START_GAUGE_LINGER, false)).toEqual({
      level: null,
      result: "good",
    });
    expect(
      gauge.hud(5000 + START_GAUGE_LINGER + START_LABEL_TIME, false)
    ).toBeNull();
  });

  it("shows no label for a plain start", () => {
    const gauge = new StartGauge();
    gauge.resolve(0);
    expect(gauge.hud(START_GAUGE_LINGER + 10, false)).toBeNull();
  });

  it("draws the AIs' starts by class: better when faster, rarely stalled", () => {
    const share = (difficulty: Difficulty, result: string) => {
      let n = 0;
      for (let i = 0; i < 1000; i++) {
        n += aiStart(difficulty, i / 1000) === result ? 1 : 0;
      }
      return n / 1000;
    };
    expect(share(Difficulty.cc200, "turbo")).toBeGreaterThan(
      share(Difficulty.cc50, "turbo")
    );
    for (const difficulty of [Difficulty.cc50, Difficulty.cc200]) {
      expect(share(difficulty, "good")).toBeGreaterThan(0.1);
      expect(share(difficulty, "stall")).toBeGreaterThan(0);
      expect(share(difficulty, "stall")).toBeLessThan(0.06);
      expect(share(difficulty, "normal")).toBeGreaterThan(0.3);
    }
  });
});

describe("« Dans le tempo », le talent de DJ Néon", () => {
  const green = (driver: string) => {
    const gauge = new StartGauge(greenCalm(driver));
    let ticks = 0;
    while (gauge.level < START_STALL_FROM) {
      gauge.step(true, 1);
      ticks += startZone(gauge.level) === "green" ? 1 : 0;
    }
    return ticks;
  };

  it("lui laisse plus de temps dans le vert, à lui seul, sans changer le reste", () => {
    expect(green("dj-neon")).toBeGreaterThan(green("loki") * 1.4);
    expect(green("dj-neon")).toBeLessThan(green("loki") * 2);
    expect(greenCalm(undefined)).toBe(1);
    expect(stepStartGauge(0.2, true, TICK, greenCalm("dj-neon"))).toBe(
      stepStartGauge(0.2, true, TICK)
    );
  });
});
