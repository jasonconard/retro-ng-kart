import { Scene } from "three";
import { ItemModel, itemGeometry } from "./item-models";
import { ItemTrails } from "./item-trails";

describe("the thrown items' models", () => {
  const all: ItemModel[] = ["star", "hat", "shuriken", "rock", "potion"];

  it.each(all)("%s: light, about 1 in radius, its ink in it", (item) => {
    const shape = itemGeometry(item);
    expect(shape.index!.count / 3).toBeLessThan(2600);
    shape.computeBoundingSphere();
    const reach = shape.boundingSphere!.radius;
    expect(reach).toBeGreaterThan(0.9);
    expect(reach).toBeLessThan(1.45);
    for (const name of ["position", "normal", "color"]) {
      const values = [...shape.getAttribute(name).array];
      expect(values.every((v) => Number.isFinite(v))).toBe(true);
    }
  });

  it("the star and the shuriken lie flat (z: the world's up)", () => {
    for (const item of ["star", "shuriken"] as const) {
      const shape = itemGeometry(item);
      shape.computeBoundingBox();
      const size = shape.boundingBox!;
      expect(size.max.z).toBeLessThan(size.max.x * 0.55);
    }
  });

  it("their trails: a few puffs used again, gone in time, moved by a pause", () => {
    const scene = new Scene();
    const trails = new ItemTrails(scene);
    for (let k = 0; k < 100; k++) {
      trails.add(k, all[k % 5], { x: k, y: 0, z: 4 });
    }
    expect(scene.children).toHaveLength(32);
    trails.shift(5000);
    trails.update(5100);
    expect(scene.children).toHaveLength(32);
    trails.update(6000);
    expect(scene.children).toHaveLength(0);
    trails.dispose();
  });
});
