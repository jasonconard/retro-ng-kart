import { Drop, fall, randomDrop } from "./rain.component";

describe("rain", () => {
  it("puts the drops at random places and depths", () => {
    const drops = Array.from({ length: 50 }, () => randomDrop(800, 600));
    expect(new Set(drops.map((d) => Math.round(d.x))).size).toBeGreaterThan(40);
    expect(drops.every((d) => d.depth >= 0 && d.depth <= 1)).toBe(true);
  });

  it("makes the near drops fall faster, and the fallen ones start again above", () => {
    const drops: Drop[] = [
      { x: 100, y: 100, depth: 0 },
      { x: 100, y: 100, depth: 1 },
      { x: 100, y: 590, depth: 1 },
    ];
    fall(drops, 0.1, 800, 600);
    expect(drops[1].y - 100).toBeGreaterThan(drops[0].y - 100);
    expect(drops[2].y).toBeLessThanOrEqual(0);
  });
});
