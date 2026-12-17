import { AIM_FORWARD, POWERS, POWER_IDS } from "../models/power";
import {
  AIM_CHARGE,
  AIM_SLIDE_FULL,
  LOB_MIN_SHARE,
  aimFor,
  aimWay,
  keyAim,
  lobShare,
  slideAim,
  stickAim,
} from "./power-aim";

describe("the objects' aim (power-aim)", () => {
  it("gives each object its kind of aim", () => {
    const kinds = Object.fromEntries(
      POWER_IDS.map((id) => [id, POWERS[id].aim])
    );
    expect(kinds).toEqual({
      shockwave: "none",
      lightning: "lock",
      carrot: "none",
      magicHat: "line",
      oil: "none",
      shield: "none",
      potion: "lob",
      rock: "lob",
      shuriken: "line",
      burger: "none",
      shootingStar: "line",
      tripleStar: "line",
      snatch: "none",
      rainbow: "none",
      ufo: "none",
      missile: "lock",
      tripleMissile: "lock",
      elekBall: "none",
      comet: "none",
    });
    expect(POWERS.magicHat.back).toBe(false);
    expect(POWERS.potion.back).toBe(true);
  });

  it("a slide on the button: up ahead, down behind, aside; its length the reach", () => {
    // (a tap, barely slid: ahead, the longest throw)
    expect(slideAim(3, -4)).toBe(AIM_FORWARD);
    expect(slideAim(0, -AIM_SLIDE_FULL / 2)).toEqual({
      x: 0,
      y: 1,
      reach: 0.5,
    });
    expect(slideAim(0, 300)).toEqual({ x: 0, y: -1, reach: 1 });
    const right = slideAim(60, 0);
    expect(right.x).toBeCloseTo(1);
    expect(right.y).toBeCloseTo(0);
  });

  it("the right stick: its way, its tilt the reach; at rest none", () => {
    expect(stickAim(0, 0)).toBeNull();
    const aim = stickAim(-0.6, 0) as { x: number; y: number; reach: number };
    expect(aim.x).toBeCloseTo(-1);
    expect(aim.reach).toBeCloseTo(0.6);
    expect(stickAim(0, -1)).toEqual({ x: 0, y: 1, reach: 1 });
  });

  it("the keys: behind with Down, the reach charged by the time held (capped)", () => {
    expect(keyAim(false, 0)).toEqual({ x: 0, y: 1, reach: 0 });
    expect(keyAim(false, AIM_CHARGE / 4).reach).toBeCloseTo(0.25);
    expect(keyAim(true, AIM_CHARGE * 3)).toEqual({ x: 0, y: -1, reach: 1 });
  });

  it("an object that never goes behind turns aside (straight behind: ahead)", () => {
    expect(aimFor("magicHat", { x: 0, y: -1, reach: 1 })).toEqual({
      x: 0,
      y: 1,
      reach: 1,
    });
    expect(aimFor("magicHat", { x: -0.6, y: -0.8, reach: 1 })).toEqual({
      x: -1,
      y: 0,
      reach: 1,
    });
    expect(aimFor("shuriken", { x: 0, y: -2, reach: 3 })).toEqual({
      x: 0,
      y: -1,
      reach: 1,
    });
  });

  it("the aim's way on the map: ahead its heading, its right as it turns right", () => {
    const ahead = aimWay(0, AIM_FORWARD);
    expect(ahead.x).toBeCloseTo(0);
    expect(ahead.y).toBeCloseTo(1);
    // (heading +y, turning left raises the angle: its left is +x, its right -x)
    const right = aimWay(0, { x: 1, y: 0, reach: 1 });
    expect(right.x).toBeCloseTo(-1);
    expect(right.y).toBeCloseTo(0);
    const left = aimWay(0.01, AIM_FORWARD);
    expect(left.x).toBeGreaterThan(0);
  });

  it("a lob's speed share: its longest at reach 1, never short of its blast", () => {
    expect(lobShare(1)).toBe(1);
    expect(lobShare(0)).toBe(LOB_MIN_SHARE);
  });
});
