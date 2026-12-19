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
    expect(triangles(bits.shrine)).toBeLessThan(480);
    expect(triangles(bits.rubble)).toBeLessThan(120);
    expect(triangles(bits.shoots)).toBeLessThan(80);
    // (~55 garlands round the clearing, ~15 posts along the trail)
    expect(triangles(bits.garland)).toBeLessThan(360);
    expect(triangles(bits.post)).toBeLessThan(140);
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
    expect(solids[bits.garland]).toBe(0);
    expect(solids[bits.post]).toBeGreaterThan(0);
  });

  it("lights its paper lanterns at night (glowing vertices), near and afar", () => {
    for (const bit of [bits.garland, bits.post, bits.shrine]) {
      for (const far of [false, true]) {
        const model = propModel("bamboogrove", far, bit)!;
        const colors = model.getAttribute("color");
        let glowing = 0;
        for (let i = 0; i < colors.count; i++) {
          glowing += colors.getX(i) > 1.5 ? 1 : 0;
        }
        model.dispose();
        expect(glowing).toBeGreaterThan(0);
      }
    }
  });

  it("hangs the garland's cord at its height at its ends, sagging between", () => {
    const model = propModel("bamboogrove", false, bits.garland)!;
    model.computeBoundingBox();
    const box = model.boundingBox as Box3;
    const { span, height, sag } = BAMBOO_GROVE.garland;
    expect(box.max.x - box.min.x).toBeCloseTo(span, 0);
    expect(box.max.z).toBeLessThan(height + 0.6);
    // (its lanterns under the sagging cord, well off the ground)
    expect(box.min.z).toBeGreaterThan(height - sag - 5);
    model.dispose();
  });
});
