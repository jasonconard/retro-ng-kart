import { Group, Mesh, Scene } from "three";
import { Racer } from "../models/racer";
import { Driver } from "../models/driver";
import { AIM_FORWARD, POWERS, PowerId, drawPower } from "../models/power";
import { RacingLine } from "../ai/racing-line";
import { autopilot } from "../race/kart-items";
import { PowerHost, Powers, UFO_MAX } from "./powers";

function kart(x: number, y: number, angle = 0): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3, speed: 3 } } as Driver,
    rotation: 0,
    difficulty: 100,
  });
  racer.x = x;
  racer.y = y;
  racer.angle = angle;
  racer.fallStart = -1;
  racer.accelerationLevel = 200;
  return racer;
}

/** A host whose standings are the order of `ranking` (0: first) */
function hostOf(ranking: Racer[], more: Partial<PowerHost> = {}): PowerHost {
  return {
    heightAt: () => 0,
    isWall: () => false,
    setBonus: (racer, amount) => (racer.bonus = amount),
    push: () => undefined,
    rankOf: (racer) => {
      const index = ranking.indexOf(racer);
      return ranking.length < 2 ? 0 : index / (ranking.length - 1);
    },
    swap: () => undefined,
    sound: () => undefined,
    ...more,
  };
}

/** A straight line up +y, a point every 4 px */
function straightLine(length = 2000): RacingLine {
  const points = Array.from({ length: length / 4 }, (_, i) => ({
    x: 0,
    y: i * 4,
  }));
  return { points, clearance: points.map(() => 30) } as RacingLine;
}

function give(racer: Racer, power: PowerId) {
  racer.power = power;
  racer.powerUses = POWERS[power].uses;
  racer.powerRollUntil = -1;
}

/** Runs the objects `ticks` steps from `now` (16 ms each); the last time */
function run(powers: Powers, now: number, ticks: number): number {
  for (let i = 0; i < ticks; i++) {
    now += 16;
    powers.update(now);
  }
  return now;
}

describe("the new objects", () => {
  it("rainbow flower: the carrot's boost, twice as long, the kart glowing", () => {
    const a = kart(0, 0);
    const scene = new Scene();
    const bonus: number[] = [];
    const powers = new Powers(
      scene,
      [a],
      hostOf([a], { setBonus: (_r, amount, time) => bonus.push(amount, time) }),
      null
    );
    give(a, "rainbow");
    powers.use(a, 1000);
    expect(bonus).toEqual([1.45, 2600]);
    expect(a.rainbowUntil).toBe(3600);
    powers.render(1100);
    expect(scene.children.some((child) => child instanceof Mesh)).toBe(true);
    // (its colours left behind)
    const before = scene.children.length;
    run(powers, 1000, 4);
    expect(scene.children.length).toBeGreaterThan(before);
  });

  it("comet: twice the top speed 2 s, a kart touched somersaults, a shield takes it", () => {
    const a = kart(0, 0);
    const b = kart(0, 6);
    const c = kart(6, 0);
    c.shieldUntil = 99_000;
    const powers = new Powers(new Scene(), [a, b, c], hostOf([a, b, c]), null);
    give(a, "comet");
    powers.use(a, 1000);
    expect(a.bonus).toBe(2);
    expect(a.cometUntil).toBe(3000);
    powers.update(1016);
    expect(b.flipAt).toBe(1016);
    expect(b.spinUntil).toBeGreaterThan(1016);
    // (the shield went taking it, no somersault)
    expect(c.shieldUntil).toBeLessThan(1016);
    expect(c.flipAt).toBe(-1);
    // (the comet itself: nothing hits it)
    expect(powers.hit(a, 1100, 800)).toBe(false);
  });

  it("elek ball: unbreakable golden shield, karts pushed aside, 5 s at 1.5 times", () => {
    const a = kart(0, 0);
    const b = kart(4, 4);
    const powers = new Powers(new Scene(), [a, b], hostOf([a, b]), null);
    give(a, "elekBall");
    powers.use(a, 1000);
    expect(a.bonus).toBe(1.5);
    expect(a.elekUntil).toBe(6000);
    // (hit after hit: nothing, the shield still there)
    expect(powers.hit(a, 1100, 800, b, { heavy: true })).toBe(false);
    expect(powers.hit(a, 1200, 800)).toBe(false);
    expect(a.spinUntil).toBe(-1);
    expect(a.elekUntil).toBe(6000);
    powers.update(1300);
    // (b on its right: pushed to the right, +x for a kart heading +y)
    expect(b.knockX).toBeGreaterThan(0);
    expect(b.spinUntil).toBe(-1);
    // (gone with its time)
    expect(powers.hit(a, 6100, 800)).toBe(true);
  });

  it("elek ball: the player's kart drives itself along the line, not in a battle", () => {
    const a = kart(20, 100, 0.5);
    const line = straightLine();
    expect(autopilot(a, line, 1000)).toBeNull();
    a.elekUntil = 6000;
    const actions = autopilot(a, line, 1000);
    expect(actions).not.toBeNull();
    expect(a.ai).toBeNull();
    // (no line, as in a battle: the player keeps its kart)
    expect(autopilot(a, null, 1000)).toBeNull();
    // (an AI follows its own line anyway)
    const ai = kart(0, 0);
    ai.ai = {
      lineIndex: 0,
      offset: 0,
      skill: 1,
      stuckTicks: 0,
      recoverTicks: 0,
    };
    ai.elekUntil = 6000;
    expect(autopilot(ai, line, 1000)).toBeNull();
  });

  it("missile: goes for the kart just ahead, along the line, and hits it", () => {
    const first = kart(0, 400);
    const second = kart(0, 200);
    const me = kart(0, 0);
    const line = straightLine();
    const scene = new Scene();
    const powers = new Powers(
      scene,
      [first, second, me],
      hostOf([first, second, me]),
      null,
      { line, spots: [] }
    );
    expect(powers.missileTarget(me)).toBe(second);
    give(me, "missile");
    // (its lock shows the kart it will hit)
    expect(powers.sightOf(me, AIM_FORWARD)?.target).toBe(second);
    powers.use(me, 1000);
    expect(scene.children.some((child) => child instanceof Group)).toBe(true);
    run(powers, 1000, 120);
    expect(second.spinUntil).toBeGreaterThan(1000);
    expect(second.flipAt).toBe(-1);
    expect(first.spinUntil).toBe(-1);
  });

  it("missile: a target still getting over a hit, it bursts to no effect", () => {
    const target = kart(0, 200);
    const me = kart(0, 0);
    target.spinUntil = 1500;
    target.safeUntil = 2000;
    const powers = new Powers(
      new Scene(),
      [target, me],
      hostOf([target, me]),
      null,
      { line: straightLine(), spots: [] }
    );
    give(me, "missile");
    powers.use(me, 1000);
    // (long after it was safe again: no missile waiting for it)
    run(powers, 1000, 200);
    expect(target.spinUntil).toBe(1500);
    expect(target.safeUntil).toBe(2000);
  });

  it("missile: its blast hits every kart close by, its thrower too", () => {
    const far = kart(60, 200);
    const near = kart(12, 200);
    const target = kart(0, 200);
    const me = kart(0, 185);
    const shielded = kart(-12, 200);
    shielded.shieldUntil = 99_000;
    const powers = new Powers(
      new Scene(),
      [far, near, shielded, target, me],
      hostOf([far, near, shielded, target, me]),
      null,
      { line: straightLine(), spots: [] }
    );
    expect(powers.missileTarget(me)).toBe(target);
    give(me, "missile");
    powers.use(me, 1000);
    run(powers, 1000, 20);
    expect(target.spinUntil).toBeGreaterThan(1000);
    expect(near.spinUntil).toBeGreaterThan(1000);
    expect(me.spinUntil).toBeGreaterThan(1000);
    expect(far.spinUntil).toBe(-1);
    // (a shield takes it, as usual)
    expect(shielded.spinUntil).toBe(-1);
    expect(shielded.shieldUntil).toBeLessThan(1000);
  });

  it("missile: the first's goes for the last; three missiles, three uses", () => {
    const first = kart(0, 0);
    const second = kart(0, -100);
    const last = kart(0, -200);
    const powers = new Powers(
      new Scene(),
      [first, second, last],
      hostOf([first, second, last]),
      null
    );
    expect(powers.missileTarget(first)).toBe(last);
    give(first, "tripleMissile");
    expect(first.powerUses).toBe(3);
    powers.use(first, 1000);
    expect(first.power).toBe("tripleMissile");
    expect(first.powerUses).toBe(2);
  });

  it("missile: an object held behind stops it; nothing breaks it in flight", () => {
    const target = kart(0, 100);
    const me = kart(0, 0);
    const powers = new Powers(
      new Scene(),
      [target, me],
      hostOf([target, me]),
      null
    );
    give(target, "rock");
    expect(powers.hold(target, 1000, true)).toBe(true);
    give(me, "missile");
    powers.use(me, 1000);
    // (a rock exploding on its way: the missile goes on — the rock held, burst)
    run(powers, 1000, 60);
    expect(target.power).toBeNull();
    expect(target.holding).toBe(false);
    // (the rock burst on its holder's back: a heavy hit, from its own rock)
    expect(target.flipAt).toBeGreaterThan(0);
  });

  it("missile: a battle's goes for the nearest kart", () => {
    const near = kart(30, 0);
    const far = kart(0, 300);
    const me = kart(0, 0);
    const powers = new Powers(
      new Scene(),
      [far, near, me],
      hostOf([far, near, me]),
      null,
      { battle: true }
    );
    expect(powers.missileTarget(me)).toBe(near);
  });

  it("UFO: flies to the first and beams it (heavy), a shield breaks taking it", () => {
    const first = kart(0, 300);
    const me = kart(0, 0);
    const powers = new Powers(
      new Scene(),
      [first, me],
      hostOf([first, me]),
      null
    );
    give(me, "ufo");
    powers.use(me, 1000);
    const now = run(powers, 1000, 200);
    expect(first.flipAt).toBeGreaterThan(1000);
    expect(first.spinUntil).toBeGreaterThan(1000);
    // (again, the first shielded: the shield goes, no somersault)
    first.shieldUntil = 99_999;
    first.flipAt = -1;
    first.safeUntil = -1;
    first.spinUntil = -1;
    give(me, "ufo");
    powers.use(me, now);
    run(powers, now, 200);
    expect(first.shieldUntil).toBeLessThan(now);
    expect(first.flipAt).toBe(-1);
  });

  it("UFO: the elek ball keeps it off; the first's own flies off, nobody hit", () => {
    const first = kart(0, 300);
    const me = kart(0, 0);
    const powers = new Powers(
      new Scene(),
      [first, me],
      hostOf([first, me]),
      null
    );
    first.elekUntil = 99_999;
    give(me, "ufo");
    powers.use(me, 1000);
    run(powers, 1000, 200);
    expect(first.spinUntil).toBe(-1);
    first.elekUntil = -1;
    give(first, "ufo");
    powers.use(first, 5000);
    run(powers, 5000, 200);
    expect(first.spinUntil).toBe(-1);
    expect(me.spinUntil).toBe(-1);
  });

  it("UFO: in a battle, after the kart with the most hearts", () => {
    const a = kart(0, 0);
    const b = kart(0, 100);
    const c = kart(0, 200);
    a.hearts = 1;
    b.hearts = 3;
    c.hearts = 2;
    const powers = new Powers(
      new Scene(),
      [a, b, c],
      hostOf([], { rankOf: (racer) => 1 - racer.hearts / 3 }),
      null,
      { battle: true }
    );
    expect(powers.leader()).toBe(b);
  });

  it("UFO: drawn twice in a race at most, all the karts together", () => {
    const karts = [kart(0, 0), kart(100, 0), kart(200, 0)];
    const powers = new Powers(
      new Scene(),
      karts,
      hostOf(karts, { draw: () => "ufo" }),
      null,
      { spots: karts.map((k) => ({ x: k.x, y: k.y })), respawn: 10 }
    );
    let now = 1000;
    for (let round = 0; round < 3; round++) {
      powers.update(now);
      now += 2000;
      for (const k of karts) {
        k.power = null;
        k.powerRollUntil = -1;
      }
    }
    expect(powers.ufosDrawn).toBe(UFO_MAX);
    // (drawn without it once two were)
    expect(drawPower(1, 0.999, 3, ["ufo"])).not.toBe("ufo");
  });

  it("the AIs: a missile as soon as there is a target, the UFO at once", () => {
    const first = kart(0, 200);
    const ai = kart(0, 0);
    ai.ai = {
      lineIndex: 0,
      offset: 0,
      skill: 1,
      stuckTicks: 0,
      recoverTicks: 0,
    };
    const powers = new Powers(
      new Scene(),
      [first, ai],
      hostOf([first, ai]),
      null
    );
    for (const power of [
      "missile",
      "ufo",
      "comet",
      "rainbow",
      "elekBall",
    ] as const) {
      give(ai, power);
      ai.powerUseAt = 0;
      powers.updateAi(ai, 1000);
      // (behind: the boosts too)
      expect(ai.power).toBeNull();
    }
  });
});
