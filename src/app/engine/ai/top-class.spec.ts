import { Driver } from "../models/driver";
import { Racer } from "../models/racer";
import { Difficulty } from "../models/rules";
import { aimWay } from "../world/power-aim";
import {
  STRETCH_MAX,
  STRETCH_MIN,
  aimAt,
  stretchAis,
  stretchFor,
  topClass,
} from "./top-class";

function kart(difficulty: Difficulty, ai = true): Racer {
  const racer = new Racer({
    driver: { stats: { speed: 3 } } as Driver,
    rotation: 0,
    difficulty,
  });
  if (ai) {
    racer.ai = {
      lineIndex: 0,
      offset: 0,
      skill: 1,
      stuckTicks: 0,
      recoverTicks: 0,
    };
  }
  return racer;
}

describe("the top class's help (200cc)", () => {
  it("the rubber band: behind the player only, +2.5 % to +5 %, 200cc only", () => {
    expect(stretchFor(1, Difficulty.cc200)).toBe(1);
    expect(stretchFor(0, Difficulty.cc200)).toBe(1);
    expect(stretchFor(-0.01, Difficulty.cc200)).toBeCloseTo(1 + STRETCH_MIN, 3);
    expect(stretchFor(-50, Difficulty.cc200)).toBeCloseTo(1 + STRETCH_MAX, 6);
    expect(stretchFor(-50, Difficulty.cc150)).toBe(1);
    expect([STRETCH_MIN, STRETCH_MAX]).toEqual([0.025, 0.05]);
  });

  it("each AI from its gap to the player", () => {
    const player = kart(Difficulty.cc200, false);
    const behind = kart(Difficulty.cc200);
    const ahead = kart(Difficulty.cc200);
    const progress = new Map([
      [player, 10],
      [behind, 4],
      [ahead, 12],
    ]);
    stretchAis([player, behind, ahead], player, (r) => progress.get(r)!);
    expect(behind.ai!.stretch).toBeCloseTo(1 + STRETCH_MAX, 6);
    expect(ahead.ai!.stretch).toBe(1);
    expect(topClass(behind)).toBe(true);
    expect(topClass(player)).toBe(false);
    expect(topClass(kart(Difficulty.cc150))).toBe(false);
  });

  it("aims straight at its target", () => {
    const racer = kart(Difficulty.cc200);
    racer.x = 10;
    racer.y = 20;
    racer.angle = 0.7;
    const aim = aimAt(racer, { x: 40, y: 60 });
    const way = aimWay(racer.angle, aim);
    expect(way.x).toBeCloseTo(0.6, 6);
    expect(way.y).toBeCloseTo(0.8, 6);
  });
});
