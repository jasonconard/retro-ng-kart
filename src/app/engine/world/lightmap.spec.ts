import {
  applyLightmap,
  computeLightmap,
  hexToRgb,
  sampleLight,
} from "./lightmap";

describe("lightmap", () => {
  it("reads hex colors", () => {
    expect(hexToRgb("#ff8000")).toEqual([1, 128 / 255, 0]);
  });

  it("is the ambient light far from the lights, brighter close to them", () => {
    const lightmap = computeLightmap(100, 100, 0.5, "#ffffff", [
      { x: 50, y: 50, radius: 20, intensity: 1, color: "#ff0000" },
    ]);
    const out: [number, number, number] = [0, 0, 0];

    expect(sampleLight(lightmap, 5, 5, out)).toEqual([0.5, 0.5, 0.5]);

    sampleLight(lightmap, 50, 50, out);
    // red added (capped at 1), green and blue stay ambient
    expect(out[0]).toBe(1);
    expect(out[1]).toBeCloseTo(0.5);

    const near = sampleLight(lightmap, 58, 50, [0, 0, 0])[0];
    const far = sampleLight(lightmap, 66, 50, [0, 0, 0])[0];
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0.5);
  });

  it("multiplies the map's pixels by the light", () => {
    const lightmap = computeLightmap(4, 4, 0.5, "#ffffff", [], 4);
    const pixels = new Uint8ClampedArray(4 * 4 * 4).fill(200);
    applyLightmap(pixels, 4, 4, lightmap);
    expect(pixels[0]).toBe(100);
    // alpha untouched
    expect(pixels[3]).toBe(200);
  });
});
