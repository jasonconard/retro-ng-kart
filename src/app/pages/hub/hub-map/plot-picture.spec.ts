import { describe, expect, it } from "vitest";
import { newDecor } from "../../../engine/hub/archipel/decor";
import { BARE, landOf } from "../../../engine/hub/archipel/land";
import { newShape } from "../../../engine/hub/archipel/shapes";
import { colorAt, dotsOf } from "./plot-picture";

describe("l'image d'une île construite", () => {
  it("laisse la mer transparente, montre l'herbe, le sable et l'eau douce", () => {
    const land = landOf({
      ...BARE,
      shapes: [newShape("lake", 0, 0, 1), newShape("volcano", 400, 300, 2)],
    });
    expect(colorAt(land, 1010, 0)).toBeNull();
    const [r, g, b] = colorAt(land, -500, 0);
    expect(g).toBeGreaterThan(Math.max(r, b));
    const water = colorAt(land, 0, 0);
    expect(water[2]).toBeGreaterThan(water[0]);
    expect(colorAt(land, 400, 300)[0]).toBe(255);
    const sand = colorAt(land, 880, 0);
    expect(sand[0]).toBeGreaterThan(200);
  });

  it("éclaire les pentes du nord-ouest, ombre les autres", () => {
    const hill = { ...newShape("hill", 0, 0, 1), size: 600, height: 150 };
    const land = landOf({ ...BARE, shapes: [hill] });
    const lit = colorAt(land, -100, -100);
    const dark = colorAt(land, 100, 100);
    expect(lit[1]).toBeGreaterThan(dark[1] + 30);
  });

  it("montre les arbres et les toits, pas les fleurs", () => {
    const dots = dotsOf([
      newDecor("house", 0, 0, 1),
      newDecor("flowers", 100, 0, 2),
      newDecor("sakura", -512, 256, 3),
    ]);
    expect(dots).toHaveLength(2);
    expect(dots[0]).toMatchObject({ x: 64, y: 160, color: "#e58fb4" });
    expect(dots[1].r).toBeGreaterThan(dots[0].r);
  });
});
