import { afterEach, describe, expect, it, vi } from "vitest";
import { Group, InstancedMesh, PerspectiveCamera } from "three";
import { HUB_PROP_SCALE, Island } from "./island";
import {
  HubLandmarks,
  Landmark,
  landmarkSphere,
  loadLandmarks,
} from "./hub-landmarks";

describe("hub landmarks: the island's file", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads each landmark as a prop with its ground and biome", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => [[3, 100, 200, 150, 90, 2, 42.5, 7]],
      }))
    );
    const [landmark] = await loadLandmarks("base/");
    expect(landmark.type).toBe(3);
    expect(landmark.x).toBe(100);
    expect(landmark.y).toBe(200);
    expect(landmark.scale).toBeCloseTo(1.5 * HUB_PROP_SCALE);
    expect(landmark.rotation).toBeCloseTo(Math.PI / 2);
    expect(landmark.hue).toBe(2);
    expect(landmark.z).toBe(42.5);
    expect(landmark.biome).toBe(7);
  });

  it("draws none when the file is missing or broken", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false }))
    );
    expect(await loadLandmarks("base/")).toEqual([]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      })
    );
    expect(await loadLandmarks("base/")).toEqual([]);
  });
});

/** An island of no region loaded (the landmarks on their exported ground) */
function fakeIsland(): Island {
  return {
    info: {
      region: 128,
      cell: 16,
      regionCols: 4,
      regionRows: 4,
      propTypes: ["pine", "lighthouse"],
    },
    region: () => null,
    heightAt: () => 0,
  } as unknown as Island;
}

function landmark(type: number, x: number, y: number): Landmark {
  return { type, x, y, scale: 1, rotation: 0, hue: 0, z: 0, biome: 0 };
}

/** A camera at (0, 0, 10) looking along +x (map: east), z up */
function camera(): PerspectiveCamera {
  const camera = new PerspectiveCamera(60, 1.5, 1, 50_000);
  camera.up.set(0, 0, 1);
  camera.position.set(0, 0, 10);
  camera.lookAt(1000, 0, 10);
  camera.updateMatrixWorld();
  return camera;
}

function drawnPerType(parent: Group): number[] {
  return parent.children
    .filter((child): child is InstancedMesh => child instanceof InstancedMesh)
    .map((mesh) => (mesh.visible ? mesh.count : 0));
}

describe("hub landmarks: the culling", () => {
  it("holds the whole model in a landmark's sphere, at its scale", () => {
    const sphere = landmarkSphere(
      { ...landmark(0, 100, 200), scale: 2 },
      30,
      15
    );
    expect(sphere.center.toArray()).toEqual([100, -200, 30]);
    expect(sphere.radius).toBe(30);
  });

  it("draws only the landmarks in view, again when the camera turns", () => {
    const parent = new Group();
    const layer = new HubLandmarks(
      fakeIsland(),
      [landmark(0, 3000, 0), landmark(0, -3000, 0), landmark(1, 0, -3000)],
      parent,
      1000,
      10_000
    );
    layer.place(0, 0);
    expect(layer.drawn).toBe(3);
    const view = camera();
    layer.cull(view);
    // (the pine ahead only; the one behind and the lighthouse aside not drawn)
    expect(layer.drawn).toBe(1);
    expect(drawnPerType(parent)).toEqual([1, 0]);
    // (turned to the map's north, -y: world +y)
    view.lookAt(0, 1000, 10);
    view.updateMatrixWorld();
    layer.cull(view);
    expect(drawnPerType(parent)).toEqual([0, 1]);
    layer.dispose();
  });

  it("keeps a landmark whose foot is off the screen but its model not", () => {
    const parent = new Group();
    // (a lighthouse 40 px to the side of the view's edge, 1000 px ahead)
    const edge = 1000 * Math.tan(Math.atan(Math.tan(Math.PI / 6) * 1.5));
    const layer = new HubLandmarks(
      fakeIsland(),
      // (and one far off the side: not drawn)
      [landmark(1, 1000, edge + 40), landmark(1, 1000, edge + 600)],
      parent,
      500,
      10_000
    );
    layer.place(0, 0);
    expect(layer.drawn).toBe(2);
    layer.cull(camera());
    expect(layer.drawn).toBe(1);
    layer.dispose();
  });
});
