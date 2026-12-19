import { Box3 } from "three";
import {
  BAMBOO_GROVE,
  SPLIT_VARIANTS,
  farSplits,
  hasFarModel,
  propModel,
} from "./hub-props";
import { SOLID_PROPS, SOLID_VARIANTS } from "./island";

/** A variant's triangles, near or afar */
function triangles(variant: number, far = false): number {
  const model = propModel("bamboogrove", far, variant);
  expect(model).not.toBeNull();
  const count = model!.getAttribute("position").count / 3;
  model!.dispose();
  return count;
}

describe("Wukong's bamboo grove (bamboogrove)", () => {
  const { bits } = BAMBOO_GROVE;

  it("draws each piece in a mesh of its own, light near, poorer afar", () => {
    expect(SPLIT_VARIANTS["bamboogrove"]).toEqual(Object.values(bits));
    expect(hasFarModel("bamboogrove")).toBe(true);
    // (the giant clumps, ~700 of them: kept light near and afar)
    expect(triangles(bits.giant)).toBeLessThan(200);
    expect(triangles(bits.giant, true)).toBeLessThan(50);
    expect(triangles(bits.perch)).toBeLessThan(220);
    expect(triangles(bits.shrine)).toBeLessThan(400);
    expect(triangles(bits.rubble)).toBeLessThan(120);
    expect(triangles(bits.shoots)).toBeLessThan(80);
    for (const bit of Object.values(bits)) {
      expect(triangles(bit, true)).toBeLessThan(triangles(bit));
    }
    // (light afar: one mesh for all its pieces)
    expect(farSplits("bamboogrove", true)).toBe(false);
  });

  it("lands Wukong on the perch's cut top, the giant canes taller", () => {
    const perch = propModel("bamboogrove", false, bits.perch)!;
    perch.computeBoundingBox();
    const box = perch.boundingBox as Box3;
    // (its top: the cut cane, nothing above it but the rope's strips below)
    expect(box.max.z).toBeCloseTo(BAMBOO_GROVE.perchTop, 0);
    perch.dispose();
    const giant = propModel("bamboogrove", false, bits.giant)!;
    giant.computeBoundingBox();
    expect(giant.boundingBox!.max.z).toBeGreaterThan(
      BAMBOO_GROVE.perchTop + 10
    );
    giant.dispose();
  });

  it("stops the kart at its canes, its shrine and its rubble, not its shoots", () => {
    expect(SOLID_PROPS["bamboogrove"]).toBeTruthy();
    const solids = SOLID_VARIANTS["bamboogrove"];
    expect(solids[bits.giant]).toBeGreaterThan(0);
    expect(solids[bits.perch]).toBeGreaterThan(0);
    expect(solids[bits.shrine]).toBeTruthy();
    expect(solids[bits.rubble]).toBeGreaterThan(0);
    expect(solids[bits.shoots]).toBe(0);
  });
});
