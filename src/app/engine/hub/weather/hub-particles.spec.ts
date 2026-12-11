import { LIGHT_PULL, gatherAt } from "./hub-particles";

describe("hub particles: the fireflies round the lights", () => {
  const lights = [100, 200, 900, 200];

  it("draws a firefly near a light nearer to it, on its side of it", () => {
    const out: [number, number] = [0, 0];
    expect(gatherAt(160, 200, lights, out)).toBe(true);
    expect(out[0]).toBeGreaterThan(100);
    expect(out[0]).toBeLessThan(140);
    expect(out[1]).toBe(200);
    // (the nearest light's)
    expect(gatherAt(870, 240, lights, out)).toBe(true);
    expect(Math.hypot(out[0] - 900, out[1] - 200)).toBeLessThan(25);
  });

  it("leaves it where it is at the pull's edge and beyond", () => {
    const out: [number, number] = [-1, -1];
    expect(gatherAt(100 + LIGHT_PULL - 0.01, 200, lights, out)).toBe(true);
    expect(out[0]).toBeCloseTo(100 + LIGHT_PULL, 1);
    out[0] = out[1] = -1;
    expect(gatherAt(500, 200, lights, out)).toBe(false);
    expect(gatherAt(500, 200, [], out)).toBe(false);
    expect(out).toEqual([-1, -1]);
  });

  it("does not jump from a light to the next half way between them", () => {
    const pair = [100, 200, 400, 200];
    const a: [number, number] = [0, 0];
    const b: [number, number] = [0, 0];
    expect(gatherAt(249.9, 200, pair, a)).toBe(true);
    expect(gatherAt(250.1, 200, pair, b)).toBe(true);
    expect(Math.abs(a[0] - b[0])).toBeLessThan(2);
    // (and whichever comes first in the list)
    expect(gatherAt(249.9, 200, [400, 200, 100, 200], b)).toBe(true);
    expect(b[0]).toBeCloseTo(a[0], 6);
  });
});
