import { SPEED_FX, SpeedFx, SpeedRacer, speedSourceOf } from "./speed-fx";
import { DRIFT_TURBOS, TRICK_BOOST } from "../models/racer";
import { PAD_BOOST } from "../hub/hub-boost";
import { DEFAULT_SETTINGS } from "../../shared/services/settings.service";

function kart(bonus = 1): SpeedRacer {
  return { bonus, cometUntil: -1, elekUntil: -1, rainbowUntil: -1 };
}

/** Runs the effects this long (ms) at 60 frames a second */
function run(fx: SpeedFx, racer: SpeedRacer, ms: number) {
  for (let t = 0; t < ms; t += 16) {
    fx.update(racer, 16);
  }
}

describe("speed effects", () => {
  it("finds each boost's source by its strength", () => {
    expect(speedSourceOf(DRIFT_TURBOS[1].boost, null)).toBe("drift1");
    expect(speedSourceOf(DRIFT_TURBOS[2].boost, null)).toBe("drift2");
    expect(speedSourceOf(1.45, null)).toBe("item");
    expect(speedSourceOf(PAD_BOOST.boost, null)).toBe("pad");
    expect(speedSourceOf(TRICK_BOOST.boost, null)).toBe("pad");
    expect(speedSourceOf(2, null)).toBe("comet");
    expect(speedSourceOf(1.5, "elek")).toBe("elek");
    expect(speedSourceOf(1.3, null)).toBe("light");
    expect(speedSourceOf(1, null)).toBeNull();
    expect(speedSourceOf(0.5, null)).toBeNull();
  });

  it("grades the table: stronger sources feel stronger", () => {
    const order = ["drift1", "drift2", "pad", "comet"] as const;
    for (let i = 1; i < order.length; i++) {
      const a = SPEED_FX[order[i - 1]];
      const b = SPEED_FX[order[i]];
      expect(b.fov).toBeGreaterThan(a.fov);
      expect(b.lines).toBeGreaterThan(a.lines);
      expect(b.recoil).toBeGreaterThan(a.recoil);
    }
    expect(SPEED_FX.drift1.shake).toBe(0);
    expect(SPEED_FX.comet.tint).toBe("fire");
    expect(SPEED_FX.elek.tint).toBe("elek");
    for (const fx of Object.values(SPEED_FX)) {
      expect(fx.fov).toBeGreaterThanOrEqual(4);
      expect(fx.fov).toBeLessThanOrEqual(14);
    }
  });

  it("widens the view during a boost and eases it back after", () => {
    const fx = new SpeedFx();
    const racer = kart(DRIFT_TURBOS[2].boost);
    run(fx, racer, 800);
    expect(fx.fov).toBeCloseTo(SPEED_FX.drift2.fov, 0);
    racer.bonus = 1;
    fx.update(racer, 16);
    // (smoothly: not back at once)
    expect(fx.fov).toBeGreaterThan(SPEED_FX.drift2.fov * 0.9);
    run(fx, racer, 3000);
    expect(fx.fov).toBeLessThan(0.05);
    expect(fx.lines).toBe(0);
  });

  it("pulls the camera back on a spring: past its hold, then settled", () => {
    const fx = new SpeedFx();
    const racer = kart(2);
    let peak = 0;
    for (let t = 0; t < 1500; t += 16) {
      fx.update(racer, 16);
      peak = Math.max(peak, fx.recoil);
    }
    expect(peak).toBeGreaterThan(fx.recoil * 1.3);
    expect(fx.recoil).toBeGreaterThan(0);
    racer.bonus = 1;
    run(fx, racer, 3000);
    expect(Math.abs(fx.recoil)).toBeLessThan(0.02);
  });

  it("shakes a short moment on strong boosts only", () => {
    const fx = new SpeedFx();
    fx.update(kart(DRIFT_TURBOS[1].boost), 16);
    expect(fx.shake).toBe(0);
    const comet = kart(2);
    comet.cometUntil = 5000;
    fx.update(comet, 16);
    expect(fx.source).toBe("comet");
    expect(fx.shake).toBeGreaterThan(0);
    run(fx, comet, 250);
    expect(fx.shake).toBe(0);
  });

  it("tells the elek ball by its start, tinted", () => {
    const fx = new SpeedFx();
    const racer = kart(1.5);
    racer.elekUntil = 9000;
    fx.update(racer, 16);
    expect(fx.source).toBe("elek");
    expect(fx.tint).toBe("elek");
  });

  it("has its settings on by default", () => {
    expect(DEFAULT_SETTINGS.speedLines).toBe(true);
    expect(DEFAULT_SETTINGS.cameraShake).toBe(true);
    expect(DEFAULT_SETTINGS.speedEffect).toBe(true);
  });
});
