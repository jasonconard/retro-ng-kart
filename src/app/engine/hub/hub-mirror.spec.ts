import { Vector3 } from "three";
import {
  MIRROR_HEIGHT,
  MIRROR_WIDTH,
  mirrorSize,
  mirrorAlpha,
  mirrorDistance,
  mirrorView,
} from "./hub-mirror";
import { FAUNA_TRACKS } from "./hub-fauna-track";
import { HUB_PROFILES } from "./hub-profile";
import { CARNET_FAUNA_PROPS } from "./carnet/carnet-catalog";

describe("Rétroviseur des découvertes", () => {
  it("is a small image (a few thousand pixels)", () => {
    expect(MIRROR_WIDTH * MIRROR_HEIGHT).toBeLessThanOrEqual(160 * 100);
  });

  it("follows every animal prop", () => {
    for (const prop of Object.keys(CARNET_FAUNA_PROPS)) {
      expect(FAUNA_TRACKS[prop]).toBeDefined();
    }
  });

  it("looks at the animal from the kart's side, over the ground, filling the image", () => {
    const position = new Vector3();
    const target = new Vector3();
    const focus = { x: 1000, y: -500, z: 14, radius: 7 };
    // (the kart east of it: angle 0, world +x)
    const distance = mirrorView(focus, 0, () => 0, position, target);
    expect(target.toArray()).toEqual([1000, -500, 14]);
    expect(position.x).toBeGreaterThan(target.x);
    expect(position.y).toBeCloseTo(target.y);
    expect(position.z).toBeGreaterThan(target.z);
    expect(position.distanceTo(target)).toBeCloseTo(distance);
    // (the animal's sphere: over half of the image's height, all of it inside)
    const half = Math.atan(focus.radius / distance) * 2;
    expect(half).toBeGreaterThan((48 * Math.PI) / 180 / 2);
    expect(half).toBeLessThan((48 * Math.PI) / 180);
    // (a hill between: lifted over it)
    mirrorView(focus, 0, () => 500, position, target);
    expect(position.z).toBeGreaterThan(500);
  });

  it("comes as near as the animal is small (a crab, a cow, a bird)", () => {
    const crab = mirrorDistance(FAUNA_TRACKS["crabs"].radius);
    const cow = mirrorDistance(FAUNA_TRACKS["livestock"].radius);
    expect(crab).toBeLessThan(cow);
    // (a bird: no longer its whole flock's ring, 40 to 90 wide, from 90 away)
    expect(mirrorDistance(FAUNA_TRACKS["birds"].radius)).toBeLessThan(30);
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

  it("sizes its image to its frame's shape, never more pixels", () => {
    for (const aspect of [1, 2.5, 240 / 72, 0.5]) {
      const { width, height } = mirrorSize(aspect);
      expect(width * height).toBeLessThanOrEqual(MIRROR_WIDTH * MIRROR_HEIGHT);
      expect(Math.abs(width / height - aspect)).toBeLessThan(0.03);
    }
    expect(mirrorSize(1)).toEqual({ width: 126, height: 126 });
  });
});
