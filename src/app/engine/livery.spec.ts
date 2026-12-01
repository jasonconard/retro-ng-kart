import { applyLivery, parseLivery } from "./livery";

describe("livery", () => {
  it("reads the filter chains of the garage", () => {
    expect(parseLivery("none")).toEqual([]);
    expect(parseLivery(null)).toEqual([]);
    expect(parseLivery("hue-rotate(290deg) saturate(1.5)")).toHaveLength(2);
    expect(parseLivery("sepia(80%) brightness(1.1) unknown(3)")).toHaveLength(
      2
    );
  });

  it("recolors the visible pixels only", () => {
    const pixels = new Uint8ClampedArray([200, 40, 40, 255, 200, 40, 40, 0]);
    applyLivery(pixels, parseLivery("hue-rotate(120deg)"));
    // Red turns green
    expect(pixels[1]).toBeGreaterThan(pixels[0]);
    expect(pixels[1]).toBeGreaterThan(pixels[2]);
    // The transparent pixel is untouched
    expect(pixels.subarray(4)).toEqual(new Uint8ClampedArray([200, 40, 40, 0]));
  });

  it("matches the identity at 0", () => {
    const pixels = new Uint8ClampedArray([12, 150, 230, 255]);
    applyLivery(
      pixels,
      parseLivery("hue-rotate(0deg) saturate(1) brightness(1)")
    );
    expect([...pixels]).toEqual([12, 150, 230, 255]);
  });

  it("brightens and grays", () => {
    const pixels = new Uint8ClampedArray([100, 100, 100, 255, 255, 0, 0, 255]);
    applyLivery(pixels, parseLivery("brightness(1.5) grayscale(100%)"));
    expect(pixels[0]).toBe(150);
    // Pure red, grayed: equal channels
    expect(pixels[4]).toBe(pixels[5]);
    expect(pixels[5]).toBe(pixels[6]);
  });
});
