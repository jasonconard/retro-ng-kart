import { Scene } from "three";
import { describe, expect, it } from "vitest";
import {
  coinSpot,
  SERIES,
  SERIES_BACK,
  TRAIL_HOPS,
  TrailHops,
  trailStrips,
} from "./trail-hops";

const HOP = TRAIL_HOPS[0];
const over = (dir: 1 | -1, k: number) => {
  const [x, y, h] = coinSpot(HOP, dir, k);
  return { x, y, h: h - 3, airborne: true };
};
/** Loin de la bosse, le long de la route, du côté d'où l'on vient */
const from = (dir: 1 | -1) => {
  const a = (HOP[2] * Math.PI) / 180;
  return {
    x: HOP[0] - Math.cos(a) * 300 * dir,
    y: HOP[1] - Math.sin(a) * 300 * dir,
    h: HOP[3][0],
    airborne: false,
  };
};

describe("les bosses de la route", () => {
  it("se montent des deux côtés jusqu'à la même crête, en pente douce", () => {
    const strips = trailStrips();
    expect(strips).toHaveLength(TRAIL_HOPS.length * 2);
    for (const { a, b, half } of strips) {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      expect((b[2] - a[2]) / long).toBeGreaterThan(0.08);
      expect((b[2] - a[2]) / long).toBeLessThan(0.26);
      // (moins de la moitié d'une route de 52 px)
      expect(half * 2).toBeLessThanOrEqual(26);
    }
  });

  it.each([1, -1] as const)("la série se prend dans ce sens : %s", (dir) => {
    const trail = new TrailHops(new Scene());
    expect(trail.tick(from(dir), 0)).toBeNull();
    const events = Array.from({ length: SERIES }, (_, k) =>
      trail.tick(over(dir, k), 1000 + k * 120)
    );
    expect(events).toEqual(["coin", "coin", "coin", "coin", "series"]);
    // (prise : plus rien avant cinq minutes)
    expect(trail.tick(over(dir, 0), 60_000)).toBeNull();
    trail.tick(from(dir), 1000 + SERIES_BACK);
    expect(trail.tick(over(dir, 0), 1100 + SERIES_BACK)).toBe("coin");
    trail.render(from(dir), 0, true);
    trail.dispose();
  });

  it("ramassée en deux fois, elle ne donne pas le bonus", () => {
    const trail = new TrailHops(new Scene());
    trail.tick(from(1), 0);
    trail.tick(over(1, 0), 1000);
    const events = [1, 2, 3, 4].map((k) => trail.tick(over(1, k), 20_000 + k));
    expect(events).toEqual(["coin", "coin", "coin", "coin"]);
  });
});
