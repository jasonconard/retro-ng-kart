import { Box3 } from "three";
import {
  BAMBOO_GROVE,
  SPLIT_VARIANTS,
  farSplits,
  groveLampionSpots,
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
    // (one of it: its two lanterns ~210 of them)
    expect(triangles(bits.shrine)).toBeLessThan(560);
    expect(triangles(bits.rubble)).toBeLessThan(120);
    expect(triangles(bits.shoots)).toBeLessThan(80);
    // (~55 garlands round the clearing, ~15 posts along the trail: ~105 triangles a
    // lantern, ~25 000 for the grove's)
    expect(triangles(bits.garland)).toBeLessThan(500);
    expect(triangles(bits.post)).toBeLessThan(240);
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
    // (its lanterns under the sagging cord, well off the ground: over the karts)
    expect(box.min.z).toBeGreaterThan(height - sag - 8);
    expect(box.min.z).toBeGreaterThan(7);
    model.dispose();
  });

  it("draws its lanterns big enough to read from the kart (~3.6 wide, ~7 high)", () => {
    const model = propModel("bamboogrove", false, bits.post)!;
    model.computeBoundingBox();
    const box = model.boundingBox as Box3;
    const { height, arm } = BAMBOO_GROVE.post;
    // (the lantern hung at the arm's end: the box's +y side is its paper's)
    expect(box.max.y - arm).toBeGreaterThan(1.6);
    expect(box.max.y - arm).toBeLessThan(2.2);
    // (its tassel's foot ~7 under the arm, over the ground)
    expect(height - 0.6 - box.min.z).toBeGreaterThan(0);
    model.dispose();
  });

  it("gives its lanterns' middles for their halos (garland 4, post 1, shrine 2)", () => {
    expect(groveLampionSpots(bits.garland).length).toBe(
      BAMBOO_GROVE.garland.count
    );
    expect(groveLampionSpots(bits.post).length).toBe(1);
    expect(groveLampionSpots(bits.shrine).length).toBe(2);
    expect(groveLampionSpots(bits.giant).length).toBe(0);
    const [[x, y, z]] = groveLampionSpots(bits.post);
    expect(x).toBe(0);
    expect(y).toBe(BAMBOO_GROVE.post.arm);
    expect(z).toBeLessThan(BAMBOO_GROVE.post.height);
    expect(z).toBeGreaterThan(BAMBOO_GROVE.post.height / 2);
    // (every garland's lantern under its cord)
    for (const [, , gz] of groveLampionSpots(bits.garland)) {
      expect(gz).toBeLessThan(
        BAMBOO_GROVE.garland.height - BAMBOO_GROVE.garland.sag
      );
    }
  });
});
