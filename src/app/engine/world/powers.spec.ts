import { Mesh, MeshBasicMaterial, Scene, Vector3 } from "three";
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

  it("on a relief: a slick lies on the slope, over the ground; flat on a map", () => {
    // (the ground rises 1 for 2 px toward +x)
    const slope: PowerHost = { ...host, heightAt: (x) => x / 2 };
    const meshes = (scene: Scene) =>
      scene.children.filter((child): child is Mesh => child instanceof Mesh);
    const drop = (relief: boolean) => {
      const a = kart(100, 0);
      const scene = new Scene();
      const powers = new Powers(scene, [a], slope, null, { relief });
      a.power = "oil";
      a.powerUses = 1;
      powers.use(a, 1000);
      return meshes(scene)[0];
    };
    const flat = drop(false);
    expect(flat.position.z).toBeCloseTo(50.08, 5);
    expect(new Vector3(0, 0, 1).applyQuaternion(flat.quaternion).z).toBe(1);
    const laid = drop(true);
    const normal = new Vector3(0, 0, 1).applyQuaternion(laid.quaternion);
    // (the slope's normal: (-1, 0, 2) / sqrt(5))
    expect(normal.x).toBeCloseTo(-1 / Math.sqrt(5), 5);
    expect(normal.y).toBeCloseTo(0, 5);
    expect(normal.z).toBeCloseTo(2 / Math.sqrt(5), 5);
    expect(laid.position.z).toBeGreaterThan(50.5);
    expect((laid.material as MeshBasicMaterial).polygonOffset).toBe(true);
    expect((flat.material as MeshBasicMaterial).polygonOffset).toBe(false);
  });

  it("a barrier (a dome): the hat turns back before it, a shuriken ends on it", () => {
    // (heading +y: the barrier 60 px ahead)
    const domed: PowerHost = {
      ...host,
      isWall: (_x, y) => y > 60,
      barrier: (_x, y) => y > 60,
    };
    const a = kart(0, 0);
    const powers = new Powers(new Scene(), [a], domed, null);
    const things = () =>
      (powers as unknown as { things: { kind: string; y: number }[] }).things;
    a.power = "magicHat";
    a.powerUses = 1;
    powers.use(a, 1000);
    let furthest = 0;
    for (let i = 0; i < 200 && things().length > 0; i++) {
      furthest = Math.max(furthest, things()[0].y);
      powers.update(1000 + i * 16);
    }
    expect(things()).toHaveLength(0);
    expect(furthest).toBeGreaterThan(40);
    expect(furthest).toBeLessThanOrEqual(60);
    a.power = "shuriken";
    a.powerUses = 1;
    powers.use(a, 5000);
    for (let i = 0; i < 30 && things().length > 0; i++) {
      powers.update(5000 + i * 16);
    }
    expect(things()).toHaveLength(0);
  });

  it("a pause over: the boxes taken and the slicks are as old as before it", () => {
    const a = kart(0, 0);
    const b = kart(500, 500);
    const powers = new Powers(new Scene(), [a, b], host, null, {
      spots: [{ x: 0, y: 0 }],
    });
    powers.update(1000);
    expect(a.power).not.toBeNull();
    expect(powers.availableBoxes(1000 + 2000)).toHaveLength(0);
    expect(powers.availableBoxes(1000 + 2600)).toHaveLength(1);
    // (paused 10 s, 2 s after it was taken: back 0.5 s after the pause)
    powers.shift(10_000);
    expect(powers.availableBoxes(13_000 + 400)).toHaveLength(0);
    expect(powers.availableBoxes(13_000 + 600)).toHaveLength(1);
    // (a slick: 20 s on the road, the pause not counted)
    a.power = "oil";
    a.powerUses = 1;
    a.powerRollUntil = 0;
    const things = () => (powers as unknown as { things: unknown[] }).things;
    a.x = 300;
    powers.use(a, 20_000);
    a.x = 0;
    expect(things()).toHaveLength(1);
    powers.shift(30_000);
    powers.update(20_000 + 30_000 + 19_000);
    expect(things()).toHaveLength(1);
    powers.update(20_000 + 30_000 + 21_000);
    expect(things()).toHaveLength(0);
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
