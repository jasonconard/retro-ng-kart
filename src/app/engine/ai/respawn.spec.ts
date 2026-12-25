import { computeRacingLine, sealCheckpoint } from "./racing-line";
import { missedCheckpoint, respawnPoint } from "./respawn";
import { Checkpoint } from "../models/checkpoint";

/** A 200 x 200 map: a ring road (ground 1) around a wall block, walls outside */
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

const map = ringMap();
const line = computeRacingLine(map, checkpoints);
const count = line.points.length;
const indexes = line.checkpointIndexes;

describe("respawnPoint", () => {
  it("knows where the line meets each checkpoint", () => {
    expect(indexes.length).toBe(4);
    // (the line starts on the last checkpoint)
    expect(indexes[3]).toBe(0);
    for (const [i, index] of indexes.entries()) {
      const point = line.points[index];
      const { a, b } = checkpoints[i];
      // On the checkpoint's line (a cell away at most)
      const along = a.x === b.x ? point.x - a.x : point.y - a.y;
      expect(Math.abs(along)).toBeLessThanOrEqual(5);
    }
  });

  it("puts a kart back before the checkpoint it has to drive through", () => {
    // Left the ground just past the bottom checkpoint, not driven through it
    const past = line.points[(indexes[1] + 4) % count];
    // (on the whole line: past it, the lap lost)
    expect(respawnPoint(line, past, null).index).toBe((indexes[1] + 4) % count);
    // Before it, close by
    const kept = respawnPoint(line, past, 1);
    const before = (indexes[1] - kept.index + count) % count;
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThan(10);
  });

  it("puts a kart back where it left, on its own stretch", () => {
    const point = line.points[(indexes[0] + 10) % count];
    const back = respawnPoint(line, { x: point.x + 3, y: point.y }, 1);
    expect(Math.abs(back.index - ((indexes[0] + 10) % count))).toBeLessThan(2);
  });
});

describe("missedCheckpoint", () => {
  const at = indexes[1];

  it("is well past the next checkpoint on the line, not before it nor round it", () => {
    expect(missedCheckpoint(line, (at + 20) % count, 1)).toBe(true);
    expect(missedCheckpoint(line, (at + 3) % count, 1)).toBe(false);
    expect(missedCheckpoint(line, (at - 5 + count) % count, 1)).toBe(false);
    // (more than half a lap on: behind it rather)
    expect(
      missedCheckpoint(line, (at + Math.ceil(count * 0.75)) % count, 1)
    ).toBe(false);
  });

  it("is on its way to it all along a stretch longer than half a lap", () => {
    const sparse = {
      ...line,
      points: Array.from({ length: 100 }, (_, x) => ({ x, y: 0 })),
      checkpointIndexes: [10, 80, 0],
    };
    for (let index = 11; index <= 80; index++) {
      expect(missedCheckpoint(sparse, index, 1), `${index}`).toBe(false);
    }
    expect(missedCheckpoint(sparse, 95, 1)).toBe(true);
  });
});

describe("sealCheckpoint", () => {
  it("draws a short checkpoint on to the walls, not further", () => {
    // Across the right side, 20 px short of the outer wall
    const short = { a: { x: 130, y: 100 }, b: { x: 160, y: 100 } };
    const sealed = sealCheckpoint(map, short, line.points, indexes[0]);
    expect(sealed.a).toEqual({ x: 130, y: 100 });
    expect(sealed.b.x).toBeGreaterThanOrEqual(178);
    expect(sealed.b.x).toBeLessThan(180);
    expect(sealed.b.y).toBe(100);
  });
});
