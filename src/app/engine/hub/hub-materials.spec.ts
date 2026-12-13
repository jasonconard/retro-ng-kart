import { describe, expect, it } from "vitest";
import { LowPolyBuilder } from "../world/lowpoly";
import { propModel } from "./hub-props";
import { MATERIAL } from "./hub-materials";

/** The materials found on a model's vertices */
function materials(type: string): Set<number> {
  const attribute = propModel(type)?.getAttribute("hubMaterial");
  return new Set(attribute ? [...attribute.array] : []);
}

describe("the pixel-art materials (Gorge rouage's essay)", () => {
  it("mark the mine's timbers and wagons, the gears, the foundry's bricks", () => {
    expect(materials("gorgemine")).toEqual(
      new Set([MATERIAL.none, MATERIAL.wood, MATERIAL.iron])
    );
    const works = materials("gorgeworks");
    for (const m of [MATERIAL.brass, MATERIAL.copper, MATERIAL.iron]) {
      expect(works.has(m)).toBe(true);
    }
    expect(materials("gorgehouse").has(MATERIAL.brick)).toBe(true);
  });

  it("leave the other props without the attribute", () => {
    expect(propModel("gorgesteam")?.getAttribute("hubMaterial")).toBeFalsy();
  });

  it("never mark a glowing face", () => {
    const b = new LowPolyBuilder(() => 0);
    b.material = MATERIAL.wood;
    b.tri([0, 0, 0], [1, 0, 0], [0, 1, 0], "#ffffff");
    b.tri([0, 0, 0], [1, 0, 0], [0, 1, 0], "#ffb040", false, true);
    const marks = b.mesh()?.geometry.getAttribute("hubMaterial").array;
    expect([...(marks ?? [])]).toEqual([1, 1, 1, 0, 0, 0]);
  });
});
