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

  it("is darker under the shelters (shade), the lights still adding up", () => {
    const lightmap = computeLightmap(
      100,
      100,
      1,
      "#ffffff",
      [{ x: 80, y: 20, radius: 12, intensity: 1, color: "#ffffff" }],
      4,
      { rects: [[60, 0, 40, 40]], ambient: 0.25 }
    );
    const out: [number, number, number] = [0, 0, 0];
    expect(sampleLight(lightmap, 10, 10, out)).toEqual([1, 1, 1]);
    expect(sampleLight(lightmap, 64, 36, out)[0]).toBeCloseTo(0.25);
    expect(sampleLight(lightmap, 80, 20, out)[0]).toBeGreaterThan(0.8);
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
