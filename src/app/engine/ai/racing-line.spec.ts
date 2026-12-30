import { computeRacingLine, NavGrid } from "./racing-line";
import { Checkpoint } from "../models/checkpoint";

/**
 * A 200 x 200 map: a ring road (ground 1) around a wall block, walls outside.
 */
function ringMap(): number[][] {
  return Array.from({ length: 200 }, (_, x) =>
    Array.from({ length: 200 }, (_, y) => {
      const inOuter = x >= 20 && x < 180 && y >= 20 && y < 180;
      const inInner = x >= 70 && x < 130 && y >= 70 && y < 130;
      return inOuter && !inInner ? 1 : 0;
    })
  );
}

const checkpoints: Checkpoint[] = [
  { a: { x: 130, y: 100 }, b: { x: 180, y: 100 } }, // right side
  { a: { x: 100, y: 130 }, b: { x: 100, y: 180 } }, // bottom
  { a: { x: 20, y: 100 }, b: { x: 70, y: 100 } }, // left side
  { a: { x: 100, y: 20 }, b: { x: 100, y: 70 } }, // top
];

describe("computeRacingLine", () => {
  const line = computeRacingLine(ringMap(), checkpoints);

  it("goes around the ring without entering a wall", () => {
    expect(line.points.length).toBeGreaterThan(50);
    for (const point of line.points) {
      const inInner =
        point.x >= 70 && point.x < 130 && point.y >= 70 && point.y < 130;
      expect(inInner).toBe(false);
      expect(point.x).toBeGreaterThanOrEqual(20);
      expect(point.x).toBeLessThan(180);
    }
  });

  it("passes near every checkpoint, in order", () => {
    const nearest = (x: number, y: number) =>
      line.points.reduce(
        (best, point, i) =>
          Math.hypot(point.x - x, point.y - y) <
          Math.hypot(line.points[best].x - x, line.points[best].y - y)
            ? i
            : best,
        0
      );
    const indexes = [
      nearest(155, 100),
      nearest(100, 155),
      nearest(45, 100),
      nearest(100, 45),
    ];
    // A loop: increasing order once rotated to start at the first checkpoint
    const rotated = indexes.map(
      (i) => (i - indexes[0] + line.points.length) % line.points.length
    );
    expect([...rotated].sort((a, b) => a - b)).toEqual(rotated);
  });

  it("keeps away from the walls where the road is wide", () => {
    const average =
      line.clearance.reduce((sum, value) => sum + value, 0) /
      line.clearance.length;
    expect(average).toBeGreaterThan(10);
  });
});

describe("NavGrid", () => {
  // 20 x 20 cells of 5 px, a cliff across but for its last cells
  const nav = NavGrid.fromCells(20, 20, (column, row) =>
    column === 10 && row < 16 ? 0 : 1
  );

  it("goes round the cliff, its goal last", () => {
    const way = nav.path({ x: 22, y: 22 }, { x: 82, y: 22 });
    expect(way.at(-1)).toEqual({ x: 82, y: 22 });
    expect(way.every((point) => !nav.blockedAt(point.x, point.y))).toBe(true);
    expect(Math.max(...way.map((point) => point.y))).toBeGreaterThan(80);
  });

  it("a goal on the cliff: the open place next to it, never straight at it", () => {
    const way = nav.path({ x: 22, y: 22 }, { x: 52, y: 22 });
    const goal = way.at(-1)!;
    expect(way.length).toBeGreaterThan(1);
    expect(nav.blockedAt(goal.x, goal.y)).toBe(false);
    expect(Math.hypot(goal.x - 52, goal.y - 22)).toBeLessThan(8);
  });
});
