import {
  CURRENT_REACH,
  FLOAT_DEPTH,
  floatsOn,
  seaCurrent,
  waveTilt,
} from "./amphibious";

describe("amphibious kart", () => {
  it("floats only with the ability, on the water, on the ground", () => {
    expect(floatsOn({ floats: true, airborne: false }, 2)).toBe(true);
    expect(floatsOn({ floats: false, airborne: false }, 2)).toBe(false);
    expect(floatsOn({ floats: true, airborne: true }, 2)).toBe(false);
    expect(floatsOn({ floats: true, airborne: false }, 0)).toBe(false);
    expect(floatsOn({ floats: true, airborne: false }, FLOAT_DEPTH / 2)).toBe(
      false
    );
  });

  it("has no current near the island", () => {
    expect(seaCurrent(5000, 5000, 10_000, 10_000)).toEqual({ x: 0, y: 0 });
    const edge = seaCurrent(CURRENT_REACH, 5000, 10_000, 10_000);
    expect(edge.x).toBe(0);
  });

  it("brings the kart back from every edge, stronger than its engine there", () => {
    expect(seaCurrent(0, 5000, 10_000, 10_000).x).toBeGreaterThan(1);
    expect(seaCurrent(10_000, 5000, 10_000, 10_000).x).toBeLessThan(-1);
    expect(seaCurrent(5000, 0, 10_000, 10_000).y).toBeGreaterThan(1);
    expect(seaCurrent(5000, 10_000, 10_000, 10_000).y).toBeLessThan(-1);
    const near = seaCurrent(CURRENT_REACH * 0.8, 5000, 10_000, 10_000).x;
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(0.2);
  });

  it("tilts with the wave's slope, within a limit", () => {
    expect(waveTilt(0)).toBe(0);
    expect(waveTilt(0.2)).toBeGreaterThan(0.2);
    expect(waveTilt(-0.2)).toBeCloseTo(-waveTilt(0.2));
    expect(waveTilt(50)).toBeLessThanOrEqual(0.5);
  });
});
