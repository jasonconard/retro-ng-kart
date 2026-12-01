import { Scene } from "three";
import { Racer } from "../models/racer";
import { Driver } from "../models/driver";
import { POWERS, POWER_IDS, drawPower, powerWeights } from "../models/power";
import { PowerHost, Powers, nearestAhead } from "./powers";

function kart(x: number, y: number, angle = 0): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3 } } as Driver,
    rotation: 0,
  });
  racer.x = x;
  racer.y = y;
  racer.angle = angle;
  racer.fallStart = -1;
  racer.accelerationLevel = 200;
  return racer;
}

const host: PowerHost = {
  heightAt: () => 0,
  isWall: () => false,
  setBonus: () => undefined,
  push: () => undefined,
  rankOf: () => 0.5,
  swap: () => undefined,
  sound: () => undefined,
};

describe("objects", () => {
  it("has one object per driver", () => {
    expect(POWER_IDS).toHaveLength(12);
    expect(new Set(POWER_IDS.map((id) => POWERS[id].driverId)).size).toBe(12);
  });

  it("gives more boosts to the last ones, more traps to the first ones", () => {
    const first = powerWeights(0);
    const last = powerWeights(1);
    expect(last.carrot).toBeGreaterThan(first.carrot);
    expect(first.oil).toBeGreaterThan(last.oil);
    expect(POWER_IDS).toContain(drawPower(0.5, 0.999));
  });

  it("finds the nearest kart ahead, not behind", () => {
    // Heading +y (angle 0)
    const me = kart(0, 0);
    const ahead = kart(0, 50);
    const behind = kart(0, -10);
    const far = kart(0, 500);
    expect(nearestAhead(me, [me, ahead, behind, far], 200)).toBe(ahead);
    expect(nearestAhead(me, [me, behind], 200)).toBeNull();
  });

  it("makes a kart hit spin out, unless its shield takes the hit", () => {
    const a = kart(0, 0);
    const b = kart(0, 5);
    const powers = new Powers(new Scene(), [a, b], host, null);
    expect(powers.hit(a, 1000, 800)).toBe(true);
    expect(a.spinUntil).toBe(1800);
    expect(a.accelerationLevel).toBeLessThan(200);

    b.shieldUntil = 5000;
    expect(powers.hit(b, 1000, 800)).toBe(false);
    expect(b.shieldUntil).toBeLessThan(1000);
    expect(b.spinUntil).toBeLessThan(1000);
  });

  it("keeps a kart safe a moment after a hit (it can get out of the oil)", () => {
    const a = kart(0, 0);
    const powers = new Powers(new Scene(), [a], host, null);
    expect(powers.hit(a, 1000, 800)).toBe(true);
    // Spinning, then safe 1.5 s more
    expect(powers.hit(a, 1500, 800)).toBe(false);
    expect(powers.hit(a, 3000, 800)).toBe(false);
    expect(powers.hit(a, 3400, 800)).toBe(true);
  });

  it("shocks the kart touching a shield", () => {
    const a = kart(0, 0);
    const b = kart(0, 5);
    a.shieldUntil = 5000;
    const powers = new Powers(new Scene(), [a, b], host, null);
    powers.contact(a, b, 1000);
    expect(b.spinUntil).toBeGreaterThan(1000);
    expect(a.shieldUntil).toBeLessThan(1000);
  });
});
