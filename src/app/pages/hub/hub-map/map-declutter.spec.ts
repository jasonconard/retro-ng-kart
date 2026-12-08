import { GROUP_DIST, declutter, groupFocus } from "./map-declutter";
import { MapPoi } from "./map-poi";

const poi = (
  id: string,
  rank: MapPoi["rank"],
  x: number,
  y: number,
  extra: Partial<MapPoi> = {}
): MapPoi => ({ id, kind: "place", name: id, x, y, rank, ...extra });

/** 1 map px = 1 CSS px at zoom 1, the zoom scaling about (0, 0) */
const at =
  (zoom: number) =>
  (x: number, y: number): [number, number] => [x * zoom, y * zoom];

const ids = (shown: ReturnType<typeof declutter>) =>
  shown.map((s) => s.poi.id).sort();
const named = (shown: ReturnType<typeof declutter>) =>
  shown
    .filter((s) => s.named)
    .map((s) => s.poi.id)
    .sort();

describe("map-declutter: what the map shows at a zoom", () => {
  const pois = [
    poi("circuit", 1, 100, 100, { kind: "circuit" }),
    poi("village", 2, 300, 100, { kind: "town" }),
    poi("farm", 3, 150, 300, { kind: "town" }),
    poi("forest", 2, 400, 300, { kind: "nature", area: true }),
  ];

  it("shows the rank 1 zoomed out, then the villages, then the small places", () => {
    expect(ids(declutter(pois, 1, at(1), 2000, 2000))).toEqual(["circuit"]);
    expect(ids(declutter(pois, 2, at(1), 2000, 2000))).toEqual([
      "circuit",
      "forest",
      "village",
    ]);
    expect(ids(declutter(pois, 4, at(1), 2000, 2000))).toEqual([
      "circuit",
      "farm",
      "forest",
      "village",
    ]);
  });

  it("names the rank 1 at once, the others only zoomed in", () => {
    expect(named(declutter(pois, 2, at(1), 2000, 2000))).toEqual([
      "circuit",
      "forest",
    ]);
    expect(named(declutter(pois, 5, at(1), 2000, 2000))).toEqual([
      "circuit",
      "farm",
      "forest",
      "village",
    ]);
  });

  it("leaves out a lesser icon on a laid one, never a rank 1", () => {
    const crowded = [
      poi("a", 1, 100, 100),
      poi("b", 1, 140, 100),
      poi("c", 2, 120, 104),
    ];
    expect(ids(declutter(crowded, 2, at(1), 500, 500))).toEqual(["a", "b"]);
  });

  it("gathers the rank 1 too close to tell apart, parting as it zooms in", () => {
    const crowded = [
      poi("arena", 1, 105, 100, { kind: "arena" }),
      poi("circuit", 1, 100, 100, { kind: "circuit" }),
      poi("lighthouse", 1, 100, 112),
      poi("far", 1, 300, 100),
    ];
    const shown = declutter(crowded, 1, at(1), 500, 500);
    expect(ids(shown)).toEqual(["circuit", "far"]);
    const group = shown.find((s) => s.group);
    // (the most important first, at their middle, unnamed)
    expect(group?.poi.id).toBe("circuit");
    expect(group?.group?.map((p) => p.id)).toEqual([
      "circuit",
      "arena",
      "lighthouse",
    ]);
    expect(group?.sx).toBeCloseTo(305 / 3);
    expect(group?.sy).toBeCloseTo(104);
    expect(group?.named).toBe(false);
    // (a tap on it: zoomed in until its nearest two stand apart)
    const to = groupFocus(group!.group!, 1, at(1), 1000, 1000, 1.6, 16);
    expect(to.zoom).toBeGreaterThan(GROUP_DIST / 5);
    expect(ids(declutter(crowded, to.zoom, at(to.zoom), 1e4, 1e4))).toEqual([
      "arena",
      "circuit",
      "far",
      "lighthouse",
    ]);
    // (in a small frame: zoomed only as far as they all stay in sight)
    const small = groupFocus(group!.group!, 1, at(1), 150, 150, 1.6, 16);
    expect(small.zoom).toBeCloseTo(30 / 12);
    expect(small.x).toBeCloseTo(102.5);
    expect(small.y).toBeCloseTo(106);
  });

  it("never gathers the point aimed at", () => {
    const crowded = [poi("a", 1, 100, 100), poi("b", 1, 104, 100)];
    const shown = declutter(crowded, 1, at(1), 500, 500, new Set(["b"]));
    expect(ids(shown)).toEqual(["a", "b"]);
    expect(shown.some((s) => s.group)).toBe(false);
  });

  it("hides the less important of two overlapping names", () => {
    const close = [
      // (its name would run over the other's icon)
      poi("lesser", 2, 60, 108, { kind: "bridge" }),
      poi("major", 2, 100, 100, { kind: "town" }),
    ];
    const shown = declutter(close, 3, at(1), 500, 500);
    expect(ids(shown)).toEqual(["lesser", "major"]);
    expect(named(shown)).toEqual(["major"]);
    // (zoomed in, they part: both named)
    expect(named(declutter(close, 6, at(6), 5000, 5000))).toEqual([
      "lesser",
      "major",
    ]);
  });

  it("always shows and names the point aimed at, off-screen ones dropped", () => {
    const shown = declutter(pois, 1, at(1), 2000, 2000, new Set(["farm"]));
    expect(named(shown)).toEqual(["circuit", "farm"]);
    expect(ids(declutter(pois, 1, at(1), 50, 50))).toEqual([]);
  });

  it("lays the most important last (drawn over the others)", () => {
    const shown = declutter(pois, 4, at(1), 2000, 2000);
    expect(shown.at(-1)?.poi.id).toBe("circuit");
  });
});
