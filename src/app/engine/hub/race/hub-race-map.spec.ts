import {
  RACE_MAP_PADDING,
  drawRaceMapArena,
  drawRaceMapTrack,
  frameRaceMap,
  projectRaceMap,
} from "./hub-race-map";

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

  it("draws a stretch passing over another one again, across it", () => {
    // (a figure of eight: east through (9400, 7200), then south through it)
    const eight = [
      ...Array.from({ length: 9 }, (_, i) => ({ x: 9000 + i * 100, y: 7200 })),
      { x: 9800, y: 6800 },
      ...Array.from({ length: 9 }, (_, i) => ({ x: 9400, y: 6800 + i * 100 })),
      { x: 9000, y: 7600 },
    ];
    const strokes: { style: string; width: number; path: number[][] }[] = [];
    let path: number[][] = [];
    const ctx = {
      fillRect: () => undefined,
      beginPath: () => (path = []),
      moveTo: (x: number, y: number) => path.push([x, y]),
      lineTo: (x: number, y: number) => path.push([x, y]),
      closePath: () => undefined,
      stroke() {
        strokes.push({ style: this.strokeStyle, width: this.lineWidth, path });
      },
      strokeStyle: "",
      lineWidth: 0,
    } as unknown as CanvasRenderingContext2D;
    const frame = frameRaceMap(eight, 200);
    drawRaceMapTrack(ctx, frame, eight, null);
    expect(strokes.length).toBe(2);
    strokes.length = 0;
    drawRaceMapTrack(ctx, frame, eight, null, [[3, 5]]);
    expect(strokes.length).toBe(4);
    const [, , edges, over] = strokes;
    // (its dark edges wider than the track, from its first point to its last; the
    // track over them a little longer, through the crossing)
    expect(edges.width).toBeGreaterThan(strokes[0].width);
    expect(edges.style).toBe(strokes[0].style);
    expect(edges.path[0]).toEqual(projectRaceMap(frame, 9300, 7200));
    expect(edges.path.at(-1)).toEqual(projectRaceMap(frame, 9500, 7200));
    expect(over.width).toBe(strokes[1].width);
    expect(over.path.length).toBe(edges.path.length + 4);
    expect(over.path).toContainEqual(projectRaceMap(frame, 9400, 7200));
    // (a fork's other way: under the track, its dark edges first, thinner)
    strokes.length = 0;
    const way = [
      { x: 9000, y: 7000 },
      { x: 9000, y: 7400 },
    ];
    drawRaceMapTrack(ctx, frame, eight, null, [], [way]);
    expect(strokes.length).toBe(4);
    const [dark, light, trackEdges, track] = strokes;
    expect(dark.path).toEqual(
      way.map(({ x, y }) => projectRaceMap(frame, x, y))
    );
    expect(light.path).toEqual(dark.path);
    expect(dark.width).toBeLessThan(trackEdges.width);
    expect(light.width).toBeLessThan(track.width);
    expect(light.width).toBeLessThan(dark.width);
  });

  it("holds with a line of one point or none", () => {
    expect(projectRaceMap(frameRaceMap([], 100), 0, 0)).toEqual([50, 50]);
    const frame = frameRaceMap([{ x: 5, y: 7 }], 100);
    expect(projectRaceMap(frame, 5, 7)).toEqual([50, 50]);
    expect(Number.isFinite(frame.scale)).toBe(true);
  });

  it("draws an arena's floor filled, its boxes' places on it", () => {
    const frame = frameRaceMap(line, 200);
    let fills = 0;
    const squares: number[][] = [];
    const ctx = {
      fillRect: (x: number, y: number, w: number, h: number) =>
        squares.push([x + w / 2, y + h / 2]),
      beginPath: () => undefined,
      moveTo: () => undefined,
      lineTo: () => undefined,
      closePath: () => undefined,
      fill: () => fills++,
      stroke: () => undefined,
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 0,
      lineJoin: "",
    } as unknown as CanvasRenderingContext2D;
    drawRaceMapArena(ctx, frame, line, [{ x: 9400, y: 7200 }]);
    expect(fills).toBe(1);
    // (the disc, then the box: its dark rim and its gold, at the middle)
    expect(squares.slice(1)).toEqual([
      [100, 100],
      [100, 100],
    ]);
  });
});
