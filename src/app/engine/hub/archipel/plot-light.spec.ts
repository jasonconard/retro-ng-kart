import { describe, expect, it } from "vitest";
import { newDecor } from "./decor";
import { DECORS, decorInfo } from "./decor-catalog";
import { PLOTS, plotBase } from "./plot";
import { DECOR_LIGHTS, plotGlows } from "./plot-light";

const BASE = plotBase(PLOTS[0]);

describe("la lumière des décors", () => {
  it("chaque lampe est au catalogue, une couleur par variante", () => {
    const ids = new Set(DECORS.map(({ id }) => id));
    for (const [id, { hues }] of Object.entries(DECOR_LIGHTS)) {
      expect(ids).toContain(id);
      if (hues) {
        expect(hues).toHaveLength(decorInfo(id).variants.length);
      }
    }
  });

  it("une lanterne éclaire à son pied, un rocher n'éclaire pas", () => {
    const glows = plotGlows(BASE, [
      newDecor("roadLantern", 100, -40, 1),
      newDecor("rock", 0, 0, 2),
    ]);
    expect(glows).toHaveLength(1);
    expect(glows[0]).toMatchObject({ x: BASE.x + 100, y: BASE.y - 40 });
  });

  it("un projecteur éclaire devant lui, là où il est tourné", () => {
    const [south] = plotGlows(BASE, [newDecor("workLight", 0, 0, 1)]);
    const [east] = plotGlows(BASE, [
      newDecor("workLight", 0, 0, 1, { dir: 90 }),
    ]);
    expect(south.y - BASE.y).toBeGreaterThan(40);
    expect(south.x).toBe(BASE.x);
    expect(east.x - BASE.x).toBeGreaterThan(40);
    expect(east.y).toBe(BASE.y);
  });

  it("deux fois plus grand, il éclaire plus loin", () => {
    const { scale } = decorInfo("campfire");
    const [big] = plotGlows(BASE, [
      newDecor("campfire", 0, 0, 1, { scale: scale[1] }),
    ]);
    expect(big.spread).toBeGreaterThan(DECOR_LIGHTS["campfire"].spread);
  });
});
