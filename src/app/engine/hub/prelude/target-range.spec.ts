import { BossPrey } from "../boss/boss-foe";
import { BALL_FLIGHT, PARRIES, TARGETS, TargetRange } from "./target-range";

const ARENA = { x: 1000, y: 1000, radius: 200, direction: 90 };

function prey(x: number, y: number): BossPrey {
  return { x, y, vx: 0, vy: 0, airborne: false };
}

describe("target-range: the prelude's shooting range", () => {
  it("plants its targets and its cannon at the far end, away from the start", () => {
    const range = new TargetRange(ARENA, 0);
    expect(range.targets.length).toBe(TARGETS);
    // (the start west of the middle, heading east: everything east)
    for (const target of range.targets) {
      expect(target.x).toBeGreaterThan(ARENA.x);
    }
    expect(range.cannon.x).toBeGreaterThan(ARENA.x);
  });

  it("gives missiles, each one topples the next target; then shields", () => {
    const range = new TargetRange(ARENA, 0);
    expect(range.powers()).toEqual([{ power: "missile", weight: 1 }]);
    expect(range.target()).not.toBeNull();
    for (let k = 0; k < TARGETS; k++) {
      expect(range.struckBy("missile", 100 + k)).toBe(true);
    }
    expect(range.standing.length).toBe(0);
    expect(range.phase).toBe(1);
    expect(range.powers()).toEqual([{ power: "shield", weight: 1 }]);
    // (no target left: no missile homing in, no hit)
    expect(range.target()).toBeNull();
    expect(range.struckBy("missile", 200)).toBe(false);
  });

  it("fires on the kart; a ball stopped by the shield counts, one taken does not", () => {
    const range = new TargetRange(ARENA, 0);
    for (let k = 0; k < TARGETS; k++) {
      range.struckBy("missile", k);
    }
    const hp = range.hp;
    let fired = -1;
    let landed = -1;
    for (let t = 0; t < 10_000 && landed < 0; t += 1000 / 60) {
      const events = range.tick(t, prey(950, 1000));
      if (events.fired) {
        fired = t;
      }
      if (events.rock) {
        landed = t;
        // (the hub's strike: refused by a shield)
        expect(range.parried()).toBe(true);
      }
    }
    expect(landed - fired).toBeGreaterThanOrEqual(BALL_FLIGHT - 20);
    expect(range.hp).toBe(hp - 1);
    // (no ball pending: nothing to parry)
    expect(range.parried()).toBe(false);
  });

  it("is done after its targets and its parries", () => {
    const range = new TargetRange(ARENA, 0);
    expect(range.maxHp).toBe(TARGETS + PARRIES);
    for (let k = 0; k < TARGETS; k++) {
      range.struckBy("missile", k);
    }
    let t = 0;
    while (range.hp > 0 && t < 60_000) {
      if (range.tick(t, prey(950, 1000)).rock) {
        range.parried();
      }
      t += 1000 / 60;
    }
    expect(range.hp).toBe(0);
  });
});
