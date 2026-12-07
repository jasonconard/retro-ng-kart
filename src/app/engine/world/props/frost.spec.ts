import { cableHeight, LIFT_LINE, liftSupports } from "./frost";

describe("Frost Peak's chairlift", () => {
  /** Its cables' clearance over the ground all along, less the one wanted */
  function lowest(length: number, ground: (t: number) => number) {
    const supports = liftSupports(length, ground, 14);
    let clear = Infinity;
    for (let t = 1; t < length; t++) {
      // (from the stations' anchors, 14 over the ground, up to LIFT_LINE.clear)
      const need = Math.min(LIFT_LINE.clear, 14 + Math.min(t, length - t) / 4);
      clear = Math.min(clear, cableHeight(supports, t) - ground(t) - need);
    }
    return { supports, clear };
  }

  it("runs its cables from one station to the other through each pylon", () => {
    const ground = (t: number) => t * 0.2;
    const { supports } = lowest(900, ground);
    expect(supports[0]).toEqual({ t: 0, z: 14 });
    expect(supports.at(-1)).toEqual({ t: 900, z: 180 + 14 });
    for (const support of supports) {
      expect(cableHeight(supports, support.t)).toBeCloseTo(support.z);
    }
    for (let k = 0; k + 1 < supports.length; k++) {
      expect(supports[k + 1].t - supports[k].t).toBeLessThanOrEqual(
        LIFT_LINE.maxSpan
      );
    }
  });

  it("never lets its cables through the relief: pylons where it bulges", () => {
    // (a hill 70 high half way up a slope)
    const ground = (t: number) =>
      t * 0.15 + 70 * Math.exp(-(((t - 450) / 90) ** 2));
    const { supports, clear } = lowest(900, ground);
    expect(clear).toBeGreaterThanOrEqual(-0.5);
    expect(supports.length).toBeGreaterThan(4);
  });
});
