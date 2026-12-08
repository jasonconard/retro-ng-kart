import { Vector3 } from "three";
import {
  MIRROR_FOCUS,
  MIRROR_HEIGHT,
  MIRROR_WIDTH,
  mirrorAlpha,
  mirrorView,
} from "./hub-mirror";
import { HUB_PROFILES } from "./hub-profile";
import { CARNET_FAUNA_PROPS } from "./carnet/carnet-catalog";

describe("Rétroviseur des découvertes", () => {
  it("is a small image (a few thousand pixels)", () => {
    expect(MIRROR_WIDTH * MIRROR_HEIGHT).toBeLessThanOrEqual(160 * 100);
  });

  it("frames every animal prop", () => {
    for (const prop of Object.keys(CARNET_FAUNA_PROPS)) {
      expect(MIRROR_FOCUS[prop]).toBeDefined();
    }
  });

  it("looks at the animal from the kart's side, over the ground", () => {
    const position = new Vector3();
    const target = new Vector3();
    const spot = { x: 1000, y: 500, prop: "livestock", scale: 2 };
    // (the kart east of it: angle 0, world +x)
    mirrorView(spot, 0, 10, () => 0, position, target);
    expect(target.x).toBe(1000);
    expect(target.y).toBe(-500);
    expect(target.z).toBeCloseTo(10 + MIRROR_FOCUS["livestock"].z * 2);
    expect(position.x).toBeGreaterThan(target.x);
    expect(position.y).toBeCloseTo(target.y);
    expect(position.z).toBeGreaterThan(target.z);
    expect(position.distanceTo(target)).toBeCloseTo(
      MIRROR_FOCUS["livestock"].distance * 2
    );
    // (a hill between: lifted over it)
    mirrorView(spot, 0, 10, () => 500, position, target);
    expect(position.z).toBeGreaterThan(500);
  });

  it("fades in, holds, fades out by its end", () => {
    expect(mirrorAlpha(0, 0, 6500)).toBe(0);
    expect(mirrorAlpha(3000, 0, 6500)).toBe(1);
    expect(mirrorAlpha(6500, 0, 6500)).toBe(0);
    expect(mirrorAlpha(6300, 0, 6500)).toBeGreaterThan(0);
    expect(mirrorAlpha(6300, 0, 6500)).toBeLessThan(1);
  });

  it("is drawn less often on the phones, on every device", () => {
    expect(HUB_PROFILES.phone.mirrorEvery).toBeGreaterThan(1);
    for (const profile of Object.values(HUB_PROFILES)) {
      expect(profile.mirrorEvery).toBeGreaterThanOrEqual(0);
    }
  });
});
