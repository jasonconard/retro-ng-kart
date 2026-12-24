import { GROUP_DIST, declutter, fanOut } from "./map-declutter";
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

  it("gathers the icons closer than 24 px on screen in a bubble", () => {
    expect(GROUP_DIST).toBe(24);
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
    // (zoomed in five times: 25 px and more apart on screen, all apart)
    expect(ids(declutter(crowded, 5, at(5), 1e4, 1e4))).toEqual([
      "arena",
      "circuit",
      "far",
      "lighthouse",
    ]);
  });

  it("measures the distance on screen, whatever the ranks", () => {
    // (a place and a challenge 20 map px apart: gathered at zoom 1, not at 1.25)
    const pair = [
      poi("farm", 3, 100, 100),
      poi("challenge", 1, 100, 120, { kind: "todo" }),
    ];
    expect(
      declutter(pair, 3.5, at(1), 500, 500).find((s) => s.group)?.group?.length
    ).toBe(2);
    expect(declutter(pair, 3.5, at(1.25), 500, 500).some((s) => s.group)).toBe(
      false
    );
  });

  it("fans them out at the deepest zoom, a line to their real point, named", () => {
    const pair = [
      poi("bergerie", 1, 100, 100),
      poi("course", 1, 100, 100, { kind: "todo" }),
    ];
    const shown = declutter(pair, 16, at(1), 500, 500, new Set(), true);
    expect(shown.some((s) => s.group)).toBe(false);
    expect(ids(shown)).toEqual(["bergerie", "course"]);
    for (const s of shown) {
      expect(s.named).toBe(true);
      expect(s.anchor).toEqual({ sx: 100, sy: 100 });
      expect(s.sy).toBeCloseTo(66);
    }
    // (the design's: 26 px either side, 34 above, names on the outer sides)
    const xs = shown
      .map((s) => [Math.round(s.sx), s.side])
      .sort((a, b) => (a[0] as number) - (b[0] as number));
    expect(xs).toEqual([
      [74, "left"],
      [126, "right"],
    ]);
    // (the point aimed at fanned with the others)
    const aimed = declutter(
      pair,
      16,
      at(1),
      500,
      500,
      new Set(["course"]),
      true
    );
    expect(aimed.every((s) => s.anchor)).toBe(true);
  });

  it("spreads a wider fan on an arc, its icons 52 px apart", () => {
    for (const count of [2, 3, 5, 8]) {
      const spots = fanOut(count);
      expect(spots).toHaveLength(count);
      for (let i = 1; i < count; i++) {
        const gap = Math.hypot(
          spots[i].dx - spots[i - 1].dx,
          spots[i].dy - spots[i - 1].dy
        );
        expect(gap).toBeCloseTo(52, 0);
        expect(spots[i].dx).toBeGreaterThan(spots[i - 1].dx);
      }
      expect(spots.every((s) => s.dy < 0 || Math.abs(s.dx) > 40)).toBe(true);
    }
    expect(fanOut(3).map((s) => s.side)).toEqual(["left", "top", "right"]);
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
    // (the circuit not named yet: the zones, the whole island in the frame)
    expect(named(shown)).toEqual(["farm"]);
    expect(ids(declutter(pois, 1, at(1), 50, 50))).toEqual([]);
  });

  it("lays the most important last (drawn over the others)", () => {
    const shown = declutter(pois, 4, at(1), 2000, 2000);
    expect(shown.at(-1)?.poi.id).toBe("circuit");
  });
});
