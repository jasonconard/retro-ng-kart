import { describe, expect, it } from "vitest";
import { CONTOUR_STEP, contours } from "./contours";
import { BARE, GRASS, Land, landOf } from "./land";
import { newShape } from "./shapes";

const linesOf = (land: Land) => {
  const lines: { from: number[]; to: number[]; h: number; strong: boolean }[] =
    [];
  contours(land, (x0, y0, x1, y1, h, strong) =>
    lines.push({ from: [x0, y0], to: [x1, y1], h, strong })
  );
  return lines;
};

describe("les courbes de niveau", () => {
  it("ne tracent rien sur une île plate", () => {
    expect(linesOf(landOf(BARE))).toHaveLength(0);
  });

  it("font le tour d'une colline, une courbe fermée tous les 5 m", () => {
    const hill = { ...newShape("hill", 0, 0, 1), size: 800, height: 100 };
    const lines = linesOf(landOf({ ...BARE, shapes: [hill] }));
    const levels = new Set(lines.map(({ h }) => (h - GRASS) / CONTOUR_STEP));
    expect([...levels].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(lines.some(({ h, strong }) => strong && h === GRASS + 75)).toBe(
      true
    );
    // (fermée : chaque bout de trait est celui d'un autre)
    const ends = new Map<string, number>();
    for (const { from, to, h } of lines) {
      for (const [x, y] of [from, to]) {
        const key = `${h}:${x.toFixed(2)}:${y.toFixed(2)}`;
        ends.set(key, (ends.get(key) ?? 0) + 1);
      }
    }
    expect([...ends.values()].filter((count) => count % 2 === 1)).toHaveLength(
      0
    );
  });

  it("évitent l'eau et la lave", () => {
    const lake = newShape("lake", 0, 0, 1);
    const hill = { ...newShape("hill", 0, 0, 2), size: 800, height: 100 };
    const land = landOf({ ...BARE, shapes: [hill, lake] });
    for (const { from } of linesOf(land)) {
      expect(Math.hypot(from[0], from[1])).toBeGreaterThan(lake.size / 2 - 40);
    }
  });
});
