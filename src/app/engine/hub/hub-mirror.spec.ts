import { Color, RenderTarget, Scene, Vector3 } from "three";
import {
  HubMirror,
  MIRROR_HEIGHT,
  MIRROR_WIDTH,
  mirrorSize,
  mirrorAlpha,
  mirrorDistance,
  mirrorView,
  sightHidden,
} from "./hub-mirror";
import type { HubRenderer } from "./hub-node-materials";
import { PHOTO_HEIGHT, PHOTO_WIDTH } from "./carnet/carnet-photos";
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

  it("takes its photo once, its view drawn and settled, in a target of its own", () => {
    const mirror = new HubMirror(3);
    const drawnInto: (RenderTarget | null)[] = [];
    let target: RenderTarget | null = null;
    const aspects: number[] = [];
    const renderer = {
      getRenderTarget: () => target,
      setRenderTarget: (t: RenderTarget | null) => (target = t),
      clear: () => undefined,
      render: (_scene: Scene, camera: { aspect?: number }) => {
        drawnInto.push(target);
        aspects.push(camera.aspect ?? 0);
      },
      getClearColor: (c: Color) => c,
      getClearAlpha: () => 1,
      setClearColor: () => undefined,
      getSize: (v: { set: (x: number, y: number) => void }) => v.set(800, 400),
      setViewport: () => undefined,
    } as unknown as HubRenderer;
    const focus = { x: 0, y: 0, z: 0, radius: 4 };
    const slot = { left: 0, top: 0, width: 160, height: 100 } as DOMRect;
    const frame = (now: number) =>
      mirror.render(
        renderer,
        new Scene(),
        new Color(),
        focus,
        slot,
        slot,
        now,
        16,
        false,
        () => 0
      );
    const taken: RenderTarget[] = [];
    mirror.watch(0, 4000, 0);
    mirror.takePhoto(800, (t) => taken.push(t));
    frame(0);
    frame(400);
    expect(taken.length).toBe(0);
    // (its time come: drawn even if the device lags, the mirror's image kept)
    frame(820);
    expect(taken.length).toBe(1);
    const photo = taken[0];
    expect(photo).toBe(mirror.photoTarget);
    expect(photo).not.toBe(mirror.renderTarget);
    expect([photo.width, photo.height]).toEqual([PHOTO_WIDTH, PHOTO_HEIGHT]);
    // (its frame's quad after it, on the screen)
    const at = drawnInto.indexOf(photo);
    expect(at).toBe(drawnInto.length - 2);
    expect(aspects[at]).toBeCloseTo(1.5, 5);
    expect(mirror.camera.aspect).not.toBeCloseTo(1.5, 5);
    frame(900);
    frame(1500);
    expect(taken.length).toBe(1);
    // (a stencil on both, as on the screen: the trapdoors' pipelines the same)
    expect(mirror.renderTarget.stencilBuffer).toBe(true);
    expect(photo.stencilBuffer).toBe(true);
    // (stopped before its time: no photo)
    mirror.watch(2000, 4000, 0);
    mirror.takePhoto(2800, (t) => taken.push(t));
    mirror.stop();
    expect(mirror.photoPending).toBe(false);
    mirror.dispose();
  });

  it("sees a trunk between the camera and the animal (its photo taken round it)", () => {
    const target = new Vector3(0, 0, 2);
    const eye = new Vector3(40, 0, 10);
    const ground = () => 0;
    // (a trunk at map (20, 0): halfway)
    const trunk = (x: number, y: number) => Math.hypot(x - 20, y) < 3;
    expect(sightHidden(eye, target, ground, trunk)).toBe(true);
    expect(sightHidden(new Vector3(0, 40, 10), target, ground, trunk)).toBe(
      false
    );
  });
});
