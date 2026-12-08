import { WAKE_LIFE, WakePoint, WakeTrail } from "./hub-wake";

const point = (): WakePoint => ({
  x: 0,
  y: 0,
  z: 0,
  s: 0,
  strength: 0,
  born: 0,
  run: 0,
});

describe("WakeTrail", () => {
  it("lays a point each spacing driven in the water, the newest first", () => {
    const trail = new WakeTrail(40);
    const step = trail.spacing / 2;
    for (let i = 0; i <= 20; i++) {
      trail.advance(i * 0.01, i * step, 0, 2, 0.8, true);
    }
    // (the first on entering, then one each two frames)
    expect(trail.count).toBe(11);
    const newest = trail.point(0, point());
    expect(newest.x).toBeCloseTo(20 * step);
    expect(newest.z).toBe(2);
    expect(newest.strength).toBeCloseTo(0.8);
    expect(trail.point(10, point()).x).toBe(0);
    expect(trail.inWater).toBe(true);
  });

  it("lays nothing more at rest", () => {
    const trail = new WakeTrail(40);
    for (let i = 0; i < 30; i++) {
      trail.advance(i * 0.01, 5, 5, 0, 0, true);
    }
    expect(trail.count).toBe(1);
  });

  it("keeps at most its capacity, the oldest overwritten", () => {
    const trail = new WakeTrail(8);
    for (let i = 0; i < 30; i++) {
      trail.advance(i * 0.01, i * trail.spacing, 0, 0, 1, true);
    }
    expect(trail.count).toBe(8);
    expect(trail.point(7, point()).x).toBeCloseTo(22 * trail.spacing);
  });

  it("lets its points die with age", () => {
    const trail = new WakeTrail(40);
    trail.advance(0, 0, 0, 0, 1, true);
    trail.advance(WAKE_LIFE / 2, trail.spacing, 0, 0, 1, true);
    expect(trail.count).toBe(2);
    trail.advance(WAKE_LIFE + 0.01, trail.spacing, 0, 0, 1, true);
    expect(trail.count).toBe(1);
  });

  it("empties out of the water, and starts a new wake going back in", () => {
    const trail = new WakeTrail(40);
    for (let i = 0; i < 10; i++) {
      trail.advance(i * 0.02, i * trail.spacing, 0, 0, 1, true);
    }
    const run = trail.point(0, point()).run;
    // (out of the water: no point laid, the old ones fade out)
    for (let i = 10; i < 20; i++) {
      trail.advance(i * 0.02, i * trail.spacing, 0, 0, 0, false);
    }
    expect(trail.inWater).toBe(false);
    expect(trail.count).toBe(10);
    trail.advance(WAKE_LIFE + 0.5, 30 * trail.spacing, 0, 0, 0, false);
    expect(trail.count).toBe(0);
    trail.advance(WAKE_LIFE + 0.6, 40 * trail.spacing, 0, 0, 1, true);
    expect(trail.count).toBe(1);
    expect(trail.point(0, point()).run).not.toBe(run);
  });

  it("starts a new wake after a jump (a respawn)", () => {
    const trail = new WakeTrail(40);
    trail.advance(0, 0, 0, 0, 1, true);
    trail.advance(0.01, 500, 0, 0, 1, true);
    expect(trail.count).toBe(2);
    expect(trail.point(0, point()).run).not.toBe(trail.point(1, point()).run);
  });

  it("has no point without capacity (a weak device)", () => {
    const trail = new WakeTrail(0);
    trail.advance(0, 0, 0, 0, 1, true);
    expect(trail.count).toBe(0);
  });
});
