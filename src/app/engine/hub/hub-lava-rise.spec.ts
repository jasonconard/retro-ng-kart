import { describe, expect, it } from "vitest";
import { LavaRise, LavaRiseData, lavaState } from "./hub-lava-rise";

/** A rising lava over a square, 145 -> 154 px, Lava Works' cycle */
const DATA: LavaRiseData = {
  polygons: [
    [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ],
  ],
  low: 145,
  high: 154,
  times: [20_000, 3000, 8000, 2000],
  up: 1000,
  lane: [
    [50, 0],
    [50, 100],
  ],
  laneHalf: 40,
  lamps: [[50, 0, 165]],
  spouts: [[50, 50]],
};

describe("Lava Works' rising lava: its cycle, the ground it covers", () => {
  it("low 20 s, a 3 s warning (rising in its last second), high 8 s, down in 2 s", () => {
    const low = lavaState(DATA, 5000);
    expect(low.phase).toBe("low");
    expect(low.level).toBe(145);
    expect(low.covered).toBe(false);
    expect(low.dryFor).toBe(18_000);
    const warn = lavaState(DATA, 21_000);
    expect(warn.phase).toBe("warn");
    expect(warn.boil).toBe(1);
    expect(warn.level).toBe(145);
    expect(warn.covered).toBe(false);
    expect(warn.dryFor).toBe(2000);
    // (rising in the warning's last second)
    expect(lavaState(DATA, 22_500).level).toBeCloseTo(149.5, 5);
    const high = lavaState(DATA, 25_000);
    expect(high.phase).toBe("high");
    expect(high.level).toBe(154);
    expect(high.covered).toBe(true);
    expect(high.dryFor).toBe(0);
    // (going down: covered through its first half)
    expect(lavaState(DATA, 31_500).covered).toBe(true);
    const down = lavaState(DATA, 32_500);
    expect(down.covered).toBe(false);
    expect(down.level).toBeLessThan(154);
    expect(down.dryFor).toBe(500 + 23_000);
    // (again and again; before the start: its cycle's start)
    expect(lavaState(DATA, 33_000 + 5000)).toEqual(low);
    expect(lavaState(DATA, Number.NEGATIVE_INFINITY).phase).toBe("low");
  });

  it("forced from the console: low, warning, high", () => {
    expect(lavaState(DATA, 25_000, "low").covered).toBe(false);
    expect(lavaState(DATA, 0, "warn").boil).toBe(1);
    expect(lavaState(DATA, 0, "high").covered).toBe(true);
  });

  it("covers its ground under its level only, while it is high", () => {
    const rise = new LavaRise(DATA);
    const high = rise.at(25_000);
    expect(rise.covers(50, 50, 149, high)).toBe(true);
    // (the right lane: over the high lava)
    expect(rise.covers(50, 50, 157, high)).toBe(false);
    // (out of its polygons)
    expect(rise.covers(150, 50, 149, high)).toBe(false);
    expect(rise.covers(50, 50, 149, rise.at(5000))).toBe(false);
    expect(rise.floods(50, 50, 149)).toBe(true);
    expect(rise.floods(50, 50, 160)).toBe(false);
  });
});
