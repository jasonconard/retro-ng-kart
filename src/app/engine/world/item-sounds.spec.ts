import { Scene } from "three";
import { Driver } from "../models/driver";
import { Racer } from "../models/racer";
import { PowerHost, Powers } from "./powers";
import {
  ALARM_FAST,
  ITEM_HEAR_RANGE,
  ItemBeeps,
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
    const host: PowerHost = {
      heightAt: () => 0,
      isWall: () => false,
      setBonus: () => undefined,
      push: () => undefined,
      rankOf: () => 0.5,
      swap: () => undefined,
      sound: () => undefined,
      itemSound: (kind) => heard.push(kind),
    };
    const me = kart(0, 0);
    const other = kart(0, 400);
    const powers = new Powers(new Scene(), [me, other], host, null);
    me.power = power;
    me.powerUses = 1;
    me.powerRollUntil = 0;
    me.speed = 0;
    return { heard, me, other, powers };
  };
  const steps = (powers: Powers, from: number, to: number) => {
    for (let t = from; t <= to; t += 16) {
      powers.update(t);
    }
  };

  it("the hat: a gust; the oil: a splash", () => {
    const hat = setup("magicHat");
    hat.powers.use(hat.me, 1000);
    expect(hat.heard).toEqual(["wind"]);
    const oil = setup("oil");
    oil.powers.use(oil.me, 1000);
    expect(oil.heard).toEqual(["splash"]);
  });

  it("the rock explodes, the potion shatters where they land", () => {
    const rock = setup("rock");
    rock.powers.use(rock.me, 1000, { x: 0, y: 1, reach: 0 });
    expect(rock.heard).toEqual([]);
    steps(rock.powers, 1016, 1016 + 80 * 16);
    expect(rock.heard).toEqual(["boom"]);
    const potion = setup("potion");
    potion.powers.use(potion.me, 1000, { x: 0, y: 1, reach: 0 });
    steps(potion.powers, 1016, 1016 + 80 * 16);
    expect(potion.heard).toEqual(["shatter"]);
  });

  it("the missile: a woosh at launch, then it is homing after its prey", () => {
    const { heard, me, other, powers } = setup("missile");
    // (the other just ahead: its prey)
    other.y = 60;
    powers.use(me, 1000);
    expect(heard).toEqual(["launch"]);
    expect(powers.homing()).toHaveLength(1);
  });
});
