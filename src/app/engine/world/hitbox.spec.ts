import { DEFAULT_HITBOX, drawnWidth, measureHitbox } from "./hitbox";

/** A 100px sheet (cells of 10): drawn rectangles, the rest transparent */
function sheet(rects: [number, number, number, number][]) {
  return (x: number, y: number) =>
    rects.some(
      ([rx, ry, w, h]) => x >= rx && x < rx + w && y >= ry && y < ry + h
    )
      ? 255
      : 0;
}

describe("kart hitbox", () => {
  it("measures the drawn pixels only", () => {
    expect(drawnWidth(sheet([[23, 2, 4, 6]]), 20, 0, 10)).toBe(4);
    expect(drawnWidth(sheet([]), 20, 0, 10)).toBe(0);
  });

  it("takes the width from behind, the length from the side", () => {
    // Back view (row 0, column 2): 4px wide; side view (row 7, column 0): 6px long
    const alpha = sheet([
      [23, 2, 4, 6],
      [2, 72, 6, 5],
    ]);
    // A cell drawn 10 map pixels wide: 1 map pixel per sheet pixel
    expect(measureHitbox(alpha, 100, 10, true)).toEqual({
      halfWidth: 2,
      halfLength: 3,
    });
  });

  it("falls back on the defaults", () => {
    const hitbox = measureHitbox(sheet([[23, 2, 4, 6]]), 100, 10, false);
    expect(hitbox.halfWidth).toBe(2);
    expect(hitbox.halfLength).toBe(DEFAULT_HITBOX.halfLength);
  });
});
