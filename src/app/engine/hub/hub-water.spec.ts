import { FAR_WATER, WATER_TINTS, setWaterTints } from "./hub-water";

describe("hub water: the tinted waters", () => {
  const boxes = FAR_WATER.uniforms.uWaterTintBox.value;
  const tints = FAR_WATER.uniforms.uWaterTint.value;

  afterEach(() => setWaterTints([]));

  it("reads island.json's boxes: the crater's lake glowing, the gorge's torrent not", () => {
    setWaterTints([
      {
        x: 100,
        y: 200,
        width: 50,
        height: 60,
        color: [0, 255, 0],
        glow: true,
      },
      { x: 1000, y: 2000, width: 500, height: 600, color: [64, 190, 172] },
    ]);
    expect(boxes.length).toBe(WATER_TINTS);
    expect(boxes[0].toArray()).toEqual([100, 200, 150, 260]);
    expect(tints[0].y).toBeCloseTo(1);
    expect(tints[0].w).toBe(1);
    expect(boxes[1].toArray()).toEqual([1000, 2000, 1500, 2600]);
    // (linear: darker than its sRGB share)
    expect(tints[1].y).toBeLessThan(190 / 255);
    expect(tints[1].y).toBeGreaterThan(tints[1].x);
    expect(tints[1].w).toBe(0);
    // (no third one: no box)
    expect(boxes[2].toArray()).toEqual([0, 0, 0, 0]);
  });

  it("drops the boxes beyond those the shaders read, and the old ones", () => {
    setWaterTints(
      Array.from({ length: WATER_TINTS + 2 }, (_, k) => ({
        x: k,
        y: 0,
        width: 10,
        height: 10,
        color: [255, 255, 255] as [number, number, number],
      }))
    );
    expect(boxes.map((b) => b.x)).toEqual([0, 1, 2]);
    setWaterTints([]);
    expect(boxes.every((b) => b.lengthSq() === 0)).toBe(true);
  });
});
