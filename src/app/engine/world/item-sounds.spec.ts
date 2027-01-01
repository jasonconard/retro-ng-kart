import { Scene } from "three";
import { Driver } from "../models/driver";
import { Racer } from "../models/racer";
import { PowerHost, PowerSoundKind, Powers, STRIKE } from "./powers";
import { ROLL_TIME } from "../models/power";
import {
  ALARM_FAST,
  ITEM_HEAR_RANGE,
  ItemBeeps,
  itemHeard,
  itemLoopsHeard,
  itemVolume,
  UFO_BEEP_FAST,
  UFO_BEEP_SLOW,
} from "./item-sounds";

describe("item sounds", () => {
  const player = { x: 0, y: 0 } as Racer;
  const other = { x: 300, y: 0 } as Racer;

  it("hears an item by its distance to the player, nothing far away", () => {
    expect(itemVolume(0, 0)).toBe(1);
    expect(itemVolume(ITEM_HEAR_RANGE / 2, 0)).toBeGreaterThan(0);
    expect(itemVolume(ITEM_HEAR_RANGE / 2, 0)).toBeLessThan(1);
    expect(itemVolume(ITEM_HEAR_RANGE + 1, 0)).toBe(0);
  });

  it("beeps a UFO faster near its prey, loud for the player", () => {
    const beeps = new ItemBeeps();
    const far = { kind: "ufo" as const, x: 600, y: 0, target: player };
    expect(beeps.update(0, player, [far])).toEqual([
      { kind: "ufo", volume: 1 },
    ]);
    // (far: the slow rhythm)
    expect(beeps.update(UFO_BEEP_SLOW / 2, player, [far])).toEqual([]);
    expect(beeps.update(UFO_BEEP_SLOW, player, [far])).toHaveLength(1);
    // (over its prey: the fast one)
    const near = { kind: "ufo" as const, x: 5, y: 0, target: player };
    beeps.update(1000, player, [near]);
    expect(beeps.update(1000 + UFO_BEEP_FAST, player, [near])).toHaveLength(1);
  });

  it("is silent for a UFO leaving, or after another kart far from the player", () => {
    const beeps = new ItemBeeps();
    const leaving = {
      kind: "ufo" as const,
      x: 5,
      y: 0,
      target: player,
      phase: "leave",
    };
    expect(beeps.update(0, player, [leaving])).toEqual([]);
    const elsewhere = { kind: "ufo" as const, x: 310, y: 0, target: other };
    expect(beeps.update(0, player, [elsewhere])).toEqual([]);
    const nearby = { kind: "ufo" as const, x: 40, y: 0, target: other };
    const [beep] = beeps.update(0, player, [nearby]);
    expect(beep.volume).toBeGreaterThan(0);
    expect(beep.volume).toBeLessThan(1);
  });

  it("sounds the alarm while a missile follows the player only", () => {
    const beeps = new ItemBeeps();
    const missile = { kind: "missile" as const, x: 10, y: 0, target: player };
    const notMine = { kind: "missile" as const, x: 10, y: 0, target: other };
    expect(beeps.update(0, player, [notMine])).toEqual([]);
    expect(beeps.update(0, player, [missile])).toEqual([
      { kind: "alarm", volume: 0.8 },
    ]);
    expect(beeps.update(ALARM_FAST / 2, player, [missile])).toEqual([]);
    expect(beeps.update(ALARM_FAST, player, [missile])).toHaveLength(1);
    expect(beeps.update(5000, player, [])).toEqual([]);
  });
});

describe("the items' sounds, triggered", () => {
  const kart = (x: number, y: number) => {
    const racer = new Racer({
      driver: { stats: { traction: 3, handling: 3 } } as Driver,
      rotation: 0,
    });
    racer.x = x;
    racer.y = y;
    racer.fallStart = -1;
    racer.accelerationLevel = 200;
    return racer;
  };
  const setup = (power: Racer["power"]) => {
    const heard: string[] = [];
    const by: (readonly (Racer | null)[])[] = [];
    const host: PowerHost = {
      heightAt: () => 0,
      isWall: () => false,
      setBonus: () => undefined,
      push: () => undefined,
      rankOf: () => 0.5,
      swap: () => undefined,
      sound: () => undefined,
      itemSound: (kind, _x, _y, heardBy = []) => {
        heard.push(kind);
        by.push(heardBy);
      },
    };
    const me = kart(0, 0);
    const other = kart(0, 400);
    const powers = new Powers(new Scene(), [me, other], host, null);
    me.power = power;
    me.powerUses = 1;
    me.powerRollUntil = 0;
    me.speed = 0;
    return { heard, by, me, other, powers };
  };
  const steps = (powers: Powers, from: number, to: number) => {
    for (let t = from; t <= to; t += 16) {
      powers.update(t);
    }
  };

  it("an object heard as it is used, full for its kart", () => {
    for (const power of [
      "magicHat",
      "oil",
      "carrot",
      "shield",
      "comet",
    ] as const) {
      const used = setup(power);
      used.powers.use(used.me, 1000);
      expect(used.heard).toEqual([power]);
      expect(used.by.at(-1)).toContain(used.me);
    }
    const stars = setup("tripleStar");
    stars.powers.use(stars.me, 1000);
    expect(stars.heard).toEqual(["shootingStar"]);
  });

  it("the lightning heard where it strikes, full for the one struck", () => {
    const { heard, by, me, other, powers } = setup("lightning");
    other.y = 60;
    powers.use(me, 1000);
    expect(heard).toEqual([]);
    powers.update(1000 + STRIKE.time);
    expect(heard[0]).toBe("lightning");
    expect(by[0]).toContain(other);
  });

  it("the rock explodes, the potion shatters where they land", () => {
    const rock = setup("rock");
    rock.powers.use(rock.me, 1000, { x: 0, y: 1, reach: 0 });
    expect(rock.heard).toEqual([]);
    steps(rock.powers, 1016, 1016 + 80 * 16);
    expect(rock.heard).toEqual(["rock"]);
    const potion = setup("potion");
    potion.powers.use(potion.me, 1000, { x: 0, y: 1, reach: 0 });
    steps(potion.powers, 1016, 1016 + 80 * 16);
    expect(potion.heard).toEqual(["potion"]);
  });

  it("the missile: a woosh at launch, then it is homing after its prey", () => {
    const { heard, me, other, powers } = setup("missile");
    // (the other just ahead: its prey)
    other.y = 60;
    powers.use(me, 1000);
    expect(heard).toEqual(["missile"]);
    expect(powers.homing()).toHaveLength(1);
  });

  it("the UFO: launched, heard coming by its prey, then its beam", () => {
    const { heard, by, me, other, powers } = setup("ufo");
    // (the other first: the prey)
    other.y = 2000;
    (powers as unknown as { host: PowerHost }).host.rankOf = (r) =>
      r === other ? 0 : 1;
    powers.use(me, 1000);
    expect(heard).toEqual(["ufo"]);
    steps(powers, 1016, 1016 + 1200 * 16);
    expect(heard).toEqual(["ufo", "ufoApproach", "ufoLaser"]);
    expect(by[1]).toEqual([other]);
  });

  it("the stars round a kart and its rainbow heard as long as they last", () => {
    const { me, other, powers } = setup("tripleStar");
    me.powerUses = 3;
    other.rainbowUntil = 5000;
    other.y = 50;
    const loops = powers.soundLoops(1000);
    expect(loops.map((l) => l.kind).sort()).toEqual(["rainbow", "tripleStar"]);
    const heard = itemLoopsHeard(loops, me);
    expect(heard.size).toBe(2);
    expect(powers.soundLoops(6000)).toHaveLength(1);
  });

  it("full for the kart it belongs to, by distance for the others", () => {
    const a = { x: 0, y: 0 } as Racer;
    expect(itemHeard(200, 0, a, [a])).toBe(1);
    expect(itemHeard(200, 0, a, [])).toBeLessThan(1);
    expect(itemHeard(5000, 0, a)).toBe(0);
  });
});

describe("a box taken, a kart hit: their sounds", () => {
  const kart = (x: number, y: number, ai = false) => {
    const racer = new Racer({
      driver: { stats: { traction: 3, handling: 3 } } as Driver,
      rotation: 0,
    });
    racer.x = x;
    racer.y = y;
    racer.fallStart = -1;
    if (ai) {
      racer.ai = { pace: 1 } as Racer["ai"];
    }
    return racer;
  };
  const setup = (racer: Racer) => {
    const mine: PowerSoundKind[] = [];
    const heard: string[] = [];
    const host: PowerHost = {
      heightAt: () => 0,
      isWall: () => false,
      setBonus: () => undefined,
      push: () => undefined,
      rankOf: () => 0.5,
      swap: () => undefined,
      sound: (kind) => mine.push(kind),
      itemSound: (kind) => heard.push(kind),
    };
    const powers = new Powers(new Scene(), [racer], host, null, {
      spots: [{ x: 0, y: 0 }],
    });
    return { mine, heard, powers };
  };

  it("the player's box: the pickup, then its roulette; the object usable at its end", () => {
    const me = kart(0, 0);
    const { mine, heard, powers } = setup(me);
    powers.update(1000);
    expect(mine).toEqual(["pickup", "roll"]);
    expect(heard).toEqual([]);
    expect(me.power).not.toBeNull();
    expect(me.powerRollUntil).toBe(1000 + ROLL_TIME);
    expect(powers.ready(me, 1000 + ROLL_TIME - 1)).toBe(false);
    expect(powers.ready(me, 1000 + ROLL_TIME)).toBe(true);
  });

  it("an AI's box: heard by its distance, it waits for the roulette too", () => {
    const ai = kart(0, 0, true);
    const { mine, heard, powers } = setup(ai);
    powers.update(1000);
    expect(mine).toEqual([]);
    expect(heard).toEqual(["pickup"]);
    expect(ai.powerUseAt).toBeGreaterThanOrEqual(1000 + ROLL_TIME);
    expect(powers.ready(ai, 1000 + ROLL_TIME - 1)).toBe(false);
  });

  it("a spin-out and a heavy hit: the player's own, an AI's by its distance", () => {
    const me = kart(500, 500);
    const player = setup(me);
    player.powers.hit(me, 1000, 1100);
    player.powers.hit(me, 9000, 1100, null, { heavy: true });
    expect(player.mine).toEqual(["hit", "flip"]);
    const ai = kart(500, 500, true);
    const other = setup(ai);
    other.powers.hit(ai, 1000, 1100);
    other.powers.hit(ai, 9000, 1100, null, { heavy: true });
    expect(other.heard).toEqual(["spin", "flip"]);
  });
});
