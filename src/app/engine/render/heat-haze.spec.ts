import {
  craterHeat,
  HAZE_MIN,
  hazeDrawn,
  HeatFollower,
  heatHazeAmount,
  HeatMap,
  heatOf,
  HEAT_HIGH,
  HEAT_REACH,
  lavaHeat,
} from "./heat-haze";
import { MotionBlur } from "./motion-blur";

/** A flat map, its lava the points with i >= edge, at height 0 */
function map(edge: number): HeatMap {
  return {
    cell: 6,
    lava: (i) => i >= edge,
    height: () => 0,
  };
}

describe("heat haze", () => {
  it("follows the heat, off with the setting, on a phone or reduced motion", () => {
    expect(heatHazeAmount({ heatHaze: true }, 0.7, false, false)).toBe(0.7);
    expect(heatHazeAmount({ heatHaze: false }, 0.7, false, false)).toBe(0);
    expect(heatHazeAmount({ heatHaze: true }, 0.7, true, false)).toBe(0);
    expect(heatHazeAmount({ heatHaze: true }, 0.7, false, true)).toBe(0);
  });

  it("is strong near and low over the lava, nothing far or high", () => {
    expect(heatOf(0, 0)).toBe(1);
    expect(heatOf(HEAT_REACH, 0)).toBe(0);
    expect(heatOf(0, HEAT_HIGH)).toBe(0);
    expect(heatOf(60, 0)).toBeGreaterThan(0);
    expect(heatOf(60, 0)).toBeLessThan(1);
  });

  it("finds the nearest lava round the camera", () => {
    // (the lava from x = 600 on)
    const lava = map(100);
    expect(lavaHeat(lava, 600, 0, 5)).toBe(1);
    const near = lavaHeat(lava, 560, 0, 5);
    const farther = lavaHeat(lava, 520, 0, 5);
    expect(near).toBeGreaterThan(farther);
    expect(farther).toBeGreaterThan(0);
    expect(lavaHeat(lava, 300, 0, 5)).toBe(0);
    // (high over it: faint, none)
    expect(lavaHeat(lava, 600, 0, 60)).toBeLessThan(0.5);
    expect(lavaHeat(lava, 600, 0, 200)).toBe(0);
    expect(lavaHeat(map(Infinity), 600, 0, 5)).toBe(0);
  });

  it("is hot at a volcano's lake, cold far from it", () => {
    const volcano = { x: 100, y: 100, craterRadius: 50 };
    expect(craterHeat(volcano, 100, 140)).toBe(1);
    expect(craterHeat(volcano, 100, 400)).toBe(0);
    const mid = craterHeat(volcano, 100, 200);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });

  it("follows the heat smoothly, read every few frames, back to exactly 0", () => {
    const follower = new HeatFollower();
    const read = vi.fn(() => 1);
    follower.update(16, read);
    expect(follower.value).toBeGreaterThan(0);
    expect(follower.value).toBeLessThan(0.1);
    for (let i = 0; i < 200; i++) {
      follower.update(16, read);
    }
    expect(follower.value).toBeGreaterThan(0.99);
    expect(read.mock.calls.length).toBeLessThan(60);
    read.mockReturnValue(0);
    for (let i = 0; i < 400; i++) {
      follower.update(16, read);
    }
    expect(follower.value).toBe(0);
  });

  it("draws straight to the screen with no blur and no haze (no pass)", () => {
    expect(hazeDrawn(0)).toBe(false);
    expect(hazeDrawn(HAZE_MIN / 2)).toBe(false);
    expect(hazeDrawn(0.4)).toBe(true);
    const draw = vi.fn();
    const renderer = {
      setRenderTarget: vi.fn(),
      getRenderTarget: vi.fn(),
      getDrawingBufferSize: vi.fn(),
    };
    const render = MotionBlur.prototype.render;
    render.call({} as MotionBlur, renderer as never, 0, draw, 0);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(renderer.setRenderTarget).not.toHaveBeenCalled();
  });
});
