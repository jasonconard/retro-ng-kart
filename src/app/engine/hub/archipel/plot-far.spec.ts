import { MeshBasicMaterial, Scene } from "three";
import { describe, expect, it } from "vitest";
import type { IslandInfo } from "../island";
import { MAX_DECOR, newDecor } from "./decor";
import { DECORS } from "./decor-catalog";
import { BARE, landOf } from "./land";
import { PLOTS, plotBase, plotRegion } from "./plot";
import { PlotsFar, farDecorColor, farPlot } from "./plot-far";

const INFO = {
  region: 128,
  cell: 16,
  heightUnit: 0.1,
  biomes: ["sea", "beach", "city", "meadow"].map((id) => ({
    id,
    color: [90, 140, 80],
  })),
  iceColor: [220, 235, 245],
  lavaColor: [240, 90, 20],
  propTypes: ["pine", "palm", "house"],
} as unknown as IslandInfo;
const [PLOT] = PLOTS;
const BASE = plotBase(INFO, PLOT);
const LAND = landOf(BARE);

const far = (decor: ReturnType<typeof newDecor>[]) =>
  farPlot(INFO, BASE, plotRegion(INFO, PLOT, LAND, []), LAND, decor);
const triangles = (geometry: ReturnType<typeof far>) =>
  geometry.getAttribute("position").count / 3;

describe("une île construite vue de loin", () => {
  it("un maillage au milieu de sa case, du sable à l'herbe", () => {
    const geometry = far([]);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    expect((min.x + max.x) / 2).toBeCloseTo(BASE.x, -2);
    expect((min.y + max.y) / 2).toBeCloseTo(-BASE.y, -2);
    expect(max.x - min.x).toBeLessThanOrEqual(2048);
    expect(triangles(geometry)).toBeLessThan(9000);
    expect(
      geometry.getAttribute("position").array.every((v) => Number.isFinite(v))
    ).toBe(true);
  });

  it("chaque décor assez grand s'y voit, posé sur le sol", () => {
    const bare = triangles(far([]));
    for (const { id } of DECORS) {
      const more = triangles(far([newDecor(id, 100, 100, 1)])) - bare;
      if (farDecorColor(id)) {
        expect(more, id).toBeGreaterThan(3);
        expect(more, id).toBeLessThan(20);
      } else {
        expect(more, id).toBe(0);
      }
    }
  });

  it("tient dans son budget avec tous ses décors", () => {
    const full = Array.from({ length: MAX_DECOR }, (_, k) =>
      newDecor(
        "pine",
        (k % 40) * 30 - 600,
        Math.floor(k / 40) * 30 - 300,
        k + 1
      )
    );
    expect(triangles(far(full))).toBeLessThan(20_000);
  });

  it("se montre hors du relief proche, cachée dessous ; sort de l'eau", () => {
    const scene = new Scene();
    const plots = new PlotsFar(scene, new MeshBasicMaterial());
    plots.lay(0, far([]));
    const [mesh] = scene.children;
    plots.update(BASE.x, -BASE.y, 6000, 40_000, 0);
    expect(mesh.visible).toBe(false);
    plots.update(BASE.x, -BASE.y, 0, 40_000, 0);
    expect(mesh.visible).toBe(true);
    plots.update(BASE.x + 60_000, -BASE.y, 6000, 40_000, 0);
    expect(mesh.visible).toBe(false);
    expect(plots.emerged(0)).toBe(true);
    plots.rise(0);
    plots.update(BASE.x, -BASE.y, 0, 40_000, 10);
    expect(mesh.position.z).toBeLessThan(-50);
    // (l'écume attend que ses rives soient hors de l'eau)
    expect(plots.emerged(0)).toBe(false);
    expect(plots.emerged(1)).toBe(true);
    plots.update(BASE.x, -BASE.y, 0, 40_000, 12);
    expect(mesh.position.z).toBeCloseTo(0);
    // (refaite : une seule dans la scène)
    plots.lay(0, far([]));
    expect(scene.children).toHaveLength(1);
    plots.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
