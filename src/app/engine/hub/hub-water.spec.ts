import {
  FAR_WATER,
  WATER_TINTS,
  seaWaveDrop,
  setWaterTints,
} from "./hub-water";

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
    expect(boxes.map((b) => b.x)).toEqual([0, 1, 2, 3]);
    setWaterTints([]);
    expect(boxes.every((b) => b.lengthSq() === 0)).toBe(true);
  });
});

describe("hub water: the sea's surface under the kart", () => {
  it("is the sea's level on the shore, its waves' troughs under it out at sea", () => {
    expect(seaWaveDrop(100, 200, 0, 3, 1, 0, 1)).toBe(0);
    let low = 0;
    let high = Infinity;
    for (let t = 0; t < 20; t += 0.1) {
      const drop = seaWaveDrop(100, 200, 400, t, 1, 0, 1);
      expect(drop).toBeGreaterThanOrEqual(0);
      low = Math.max(low, drop);
      high = Math.min(high, drop);
    }
    // (rolling: up and down by a few px)
    expect(low - high).toBeGreaterThan(3);
  });

  it("is calm around the kart (WAVE_CALM)", () => {
    expect(seaWaveDrop(100, 200, 400, 3, 1, 0, 1, 1)).toBe(0);
    expect(seaWaveDrop(100, 200, 400, 3, 1, 0, 1, 0.5)).toBeCloseTo(
      seaWaveDrop(100, 200, 400, 3, 1, 0, 1) / 2,
      5
    );
  });
});
