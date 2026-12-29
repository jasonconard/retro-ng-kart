import {
  MAX_ZOOM,
  MIN_ZOOM,
  MapView,
  centreOn,
  clampView,
  moveCursor,
  panBy,
  toMap,
  toScreen,
  viewScale,
  zoomAt,
} from "./map-view";

const MAP = { width: 28_000, height: 20_000 };
/** A 1000×500 frame on the whole island: 1 CSS px = 40 map px */
const VIEW: MapView = {
  cx: 14_000,
  cy: 10_000,
  zoom: 1,
  width: 1000,
  height: 500,
};

describe("map-view: the island's map through its frame", () => {
  it("fits the island at zoom 1, its centre in the middle", () => {
    expect(viewScale(VIEW, MAP)).toBeCloseTo(1 / 40);
    expect(toScreen(VIEW, MAP, 14_000, 10_000)).toEqual([500, 250]);
    expect(toScreen(VIEW, MAP, 0, 0)).toEqual([150, 0]);
  });

  it("converts screen <-> map both ways, zoomed and moved", () => {
    const view = { ...VIEW, cx: 9000, cy: 7000, zoom: 4 };
    const [sx, sy] = toScreen(view, MAP, 10_234, 6543);
    const [x, y] = toMap(view, MAP, sx, sy);
    expect(x).toBeCloseTo(10_234);
    expect(y).toBeCloseTo(6543);
    // (4×: 1 CSS px = 10 map px)
    expect(toMap(view, MAP, 510, 250)).toEqual([9100, 7000]);
  });

  it("zooms about the pointer: the point under it stays under it", () => {
    const under = toMap(VIEW, MAP, 800, 120);
    const zoomed = zoomAt(VIEW, MAP, 3, 800, 120);
    expect(zoomed.zoom).toBe(3);
    const after = toMap(zoomed, MAP, 800, 120);
    expect(after[0]).toBeCloseTo(under[0]);
    expect(after[1]).toBeCloseTo(under[1]);
  });

  it("keeps the zoom in its bounds", () => {
    expect(zoomAt(VIEW, MAP, 100).zoom).toBe(MAX_ZOOM);
    expect(zoomAt(VIEW, MAP, 0.1).zoom).toBe(MIN_ZOOM);
  });

  it("drags the map with the finger, never far off the island", () => {
    const view = centreOn(VIEW, MAP, 14_000, 10_000, 4);
    const moved = panBy(view, MAP, 100, -50);
    // (the map follows the finger: the centre goes the other way, 10 map px per px)
    expect(moved.cx).toBeCloseTo(13_000);
    expect(moved.cy).toBeCloseTo(10_500);
    const far = panBy(view, MAP, 1e6, 1e6);
    expect(far.cx).toBeGreaterThan(0);
    expect(far.cy).toBeGreaterThan(0);
    // (the whole island in view: centred whatever the drag)
    expect(clampView({ ...VIEW, cx: 0, cy: 0 }, MAP).cx).toBe(14_000);
  });

  it("glides the map under the pad's cursor, then takes the cursor to the edge", () => {
    const view = centreOn(VIEW, MAP, 14_000, 10_000, 4);
    const inside = moveCursor(view, MAP, [0, 0], 100, 0);
    expect(inside.view.cx).toBeCloseTo(15_000);
    expect(inside.offset[0]).toBeCloseTo(0);
    // (the map at its edge: the cursor goes on, inside the frame)
    const edge = moveCursor(view, MAP, [0, 0], 1e5, 0);
    expect(edge.offset[0]).toBe(VIEW.width / 2 - 16);
    // (the way back: the cursor first, the map only once it is centred)
    const back = moveCursor(edge.view, MAP, edge.offset, -100, 0);
    expect(back.view.cx).toBeCloseTo(edge.view.cx);
    expect(back.offset[0]).toBeCloseTo(edge.offset[0] - 100);
    const more = moveCursor(
      edge.view,
      MAP,
      edge.offset,
      -edge.offset[0] - 100,
      0
    );
    expect(more.offset[0]).toBeCloseTo(0);
    expect(more.view.cx).toBeCloseTo(edge.view.cx - 1000);
  });
});
