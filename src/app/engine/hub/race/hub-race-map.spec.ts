import { RACE_MAP_PADDING, frameRaceMap, projectRaceMap } from "./hub-race-map";

describe("hub-race-map", () => {
  // A wide circuit far from the island's origin
  const line = [
    { x: 9000, y: 7000 },
    { x: 9800, y: 7000 },
    { x: 9800, y: 7400 },
    { x: 9000, y: 7400 },
  ];

  it("centers the track in the disc, north up", () => {
    const frame = frameRaceMap(line, 200);
    expect(projectRaceMap(frame, 9400, 7200)).toEqual([100, 100]);
    const [westX, northY] = projectRaceMap(frame, 9000, 7000);
    const [eastX, southY] = projectRaceMap(frame, 9800, 7400);
    expect(westX).toBeLessThan(eastX);
    expect(northY).toBeLessThan(southY);
    // (one scale both ways: the track keeps its shape)
    expect((eastX - westX) / (southY - northY)).toBeCloseTo(2, 6);
  });

  it("fills the disc: the farthest point on the padded rim, none past it", () => {
    const size = 168;
    const frame = frameRaceMap(line, size);
    const rim = size * (0.5 - RACE_MAP_PADDING);
    const reaches = line.map((p) => {
      const [x, y] = projectRaceMap(frame, p.x, p.y);
      return Math.hypot(x - size / 2, y - size / 2);
    });
    expect(Math.max(...reaches)).toBeCloseTo(rim, 6);
    expect(reaches.every((r) => r <= rim + 1e-6)).toBe(true);
  });

  it("holds with a line of one point or none", () => {
    expect(projectRaceMap(frameRaceMap([], 100), 0, 0)).toEqual([50, 50]);
    const frame = frameRaceMap([{ x: 5, y: 7 }], 100);
    expect(projectRaceMap(frame, 5, 7)).toEqual([50, 50]);
    expect(Number.isFinite(frame.scale)).toBe(true);
  });
});
