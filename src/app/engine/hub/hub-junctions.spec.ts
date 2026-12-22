import { JunctionRoad, RoadJunctions } from "./hub-junctions";

/** A straight road from (ax, ay) to (bx, by), a sample every 12 px */
function road(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  half = 26,
  trail = false
): JunctionRoad {
  const length = Math.hypot(bx - ax, by - ay);
  const n = Math.floor(length / 12) + 1;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    x[k] = ax + ((bx - ax) * k * 12) / length;
    y[k] = ay + ((by - ay) * k * 12) / length;
  }
  return {
    half,
    trail,
    x,
    y,
    dx: new Float64Array(n).fill((bx - ax) / length),
    dy: new Float64Array(n).fill((by - ay) / length),
  };
}

describe("RoadJunctions", () => {
  it("puts one disc where two roads cross", () => {
    const junctions = new RoadJunctions([
      road(0, 1000, 2000, 1000),
      road(1000, 0, 1000, 2000),
    ]).junctions;
    expect(junctions.length).toBe(1);
    expect(Math.abs(junctions[0].x - 1000)).toBeLessThan(12);
    expect(Math.abs(junctions[0].y - 1000)).toBeLessThan(12);
    expect(junctions[0].r).toBeGreaterThan(26 * 1.4);
  });

  it("fills the gap where a road ends beside another", () => {
    const junctions = new RoadJunctions([
      road(0, 1000, 2000, 1000),
      road(1000, 1036, 1000, 2000),
    ]).junctions;
    expect(junctions.length).toBe(1);
    expect(junctions[0].r).toBeGreaterThanOrEqual(36 / 2 + 26);
  });

  it("puts none along roads running side by side, nor on a trail", () => {
    const merge = new RoadJunctions([
      road(0, 1000, 2000, 1000),
      road(0, 1010, 2000, 1060),
    ]).junctions;
    expect(merge.every((j) => j.x < 300 || j.x > 1700)).toBe(true);
    expect(
      new RoadJunctions([
        road(0, 1000, 2000, 1000),
        road(1000, 0, 1000, 2000, 13, true),
      ]).junctions.length
    ).toBe(0);
  });

  it("leaves a rim out where it lies on another road only", () => {
    const junctions = new RoadJunctions([
      road(0, 1000, 2000, 1000),
      road(1000, 0, 1000, 2000),
    ]);
    // (the second road's rim crossing the first: on it; far from it: not)
    expect(junctions.covered(1026, 1000, 1)).toBe(true);
    expect(junctions.covered(1026, 500, 1)).toBe(false);
    // (a road's own samples never cover it)
    expect(junctions.covered(500, 1026, 0)).toBe(false);
  });

  it("finds the junctions centred in a square", () => {
    const junctions = new RoadJunctions([
      road(0, 1000, 2000, 1000),
      road(1000, 0, 1000, 2000),
    ]);
    expect(junctions.within(512, 512, 1024).length).toBe(1);
    expect(junctions.within(0, 0, 512).length).toBe(0);
  });

  it("keeps the plain disc where a road goes on from another, ending there", () => {
    // (a bend of 30 degrees: the two roads' ends at (1000, 1000))
    const bend = new RoadJunctions([
      road(0, 1000, 1000, 1000),
      road(1000, 1000, 1866, 1500),
    ]).junctions;
    expect(bend.length).toBe(1);
    expect(bend[0].r).toBeLessThanOrEqual(26 * 1.5 + 1);
    // (two roads from the same point at 30 degrees, a fork: the wider disc)
    const fork = new RoadJunctions([
      road(1000, 1000, 0, 1000),
      road(1000, 1000, 134, 1500),
    ]).junctions;
    expect(fork.length).toBe(1);
    expect(fork[0].r).toBeGreaterThan(26 * 2);
  });

  it("ends a path under the wider one, or the first of two as wide", () => {
    const roads = new RoadJunctions([
      road(0, 1000, 2000, 1000, 9, true),
      road(1000, 1000, 1000, 2000, 5, true),
      road(500, 0, 500, 2000, 9, true),
    ]);
    expect(roads.onTrail(1000, 1003, 1)).toBe(true);
    expect(roads.onTrail(1000, 1012, 1)).toBe(false);
    // (le plus large reste entier, le premier de deux aussi)
    expect(roads.onTrail(1000, 1000, 0)).toBe(false);
    expect(roads.onTrail(500, 1000, 2)).toBe(true);
    expect(roads.onTrail(500, 1000, 0)).toBe(false);
    expect(roads.junctions.length).toBe(0);
  });
});
