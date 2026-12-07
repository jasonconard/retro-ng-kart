import { Group, InstancedBufferAttribute, InstancedMesh, Vector3 } from "three";
import { HUB_PROFILES } from "./hub-profile";
import {
  FIRST_CAPACITY,
  HubProps,
  MAX_PER_TYPE,
  PropMaterials,
  PropPlacer,
  propCapacity,
  propTypeRange,
  sendFirst,
} from "./hub-props";
import type { Island, IslandProp } from "./island";

/** An island of one region (0, 0) holding `props` (pine: type 0, fence: 1, birds: 2) */
function fakeIsland(props: IslandProp[]): Island {
  return {
    info: { region: 128, cell: 16, propTypes: ["pine", "fence", "birds"] },
    region: (rx: number, ry: number) =>
      rx === 0 && ry === 0 ? { props } : null,
    ensureRegion: () => undefined,
    heightAt: () => 0,
    biomeIndexAt: () => 0,
  } as unknown as Island;
}

function pines(n: number, type = 0): IslandProp[] {
  return Array.from({ length: n }, (_, k) => ({
    type,
    x: 100 + (k % 40) * 10,
    y: 100 + Math.floor(k / 40) * 10,
    rotation: 0,
    scale: 1,
  })) as IslandProp[];
}

function meshes(parent: Group): InstancedMesh[] {
  return parent.children.filter(
    (child): child is InstancedMesh => child instanceof InstancedMesh
  );
}

describe("hub props: the meshes' capacity", () => {
  it("starts small and doubles, within MAX_PER_TYPE", () => {
    expect(propCapacity(0)).toBe(FIRST_CAPACITY);
    expect(propCapacity(FIRST_CAPACITY)).toBe(FIRST_CAPACITY);
    expect(propCapacity(FIRST_CAPACITY + 1)).toBe(FIRST_CAPACITY * 2);
    expect(propCapacity(1000)).toBe(1024);
    expect(propCapacity(50_000)).toBe(MAX_PER_TYPE);
  });

  it("grows a type's mesh when more of its props are near, all of them drawn", () => {
    const parent = new Group();
    const props = new HubProps(fakeIsland(pines(300)), parent, 2600);
    props.update(300, 300, true);
    const pine = meshes(parent).find((mesh) => mesh.count > 0);
    expect(pine?.count).toBe(300);
    expect(pine?.instanceMatrix.count).toBe(512);
    expect(pine?.geometry.getAttribute("hubBiome").count).toBe(512);
    // (one mesh per type still, the old one gone)
    expect(meshes(parent).length).toBe(3);
    props.dispose();
  });

  it("draws no mesh without instances", () => {
    const parent = new Group();
    const props = new HubProps(fakeIsland(pines(5)), parent, 2600);
    props.update(300, 300, true);
    const shown = meshes(parent).filter((mesh) => mesh.visible);
    expect(shown.length).toBe(1);
    expect(shown[0].count).toBe(5);
    props.dispose();
  });

  it("shows every mesh to compile, then hides the empty ones again", () => {
    const parent = new Group();
    const props = new HubProps(fakeIsland(pines(5)), parent, 2600);
    props.update(300, 300, true);
    let shown = 0;
    props.compileAll(() => {
      shown = meshes(parent).filter((mesh) => mesh.visible).length;
    });
    expect(shown).toBe(3);
    expect(meshes(parent).filter((mesh) => mesh.visible).length).toBe(1);
    props.dispose();
  });
});

describe("hub props: what is sent to the GPU", () => {
  it("sends only the instances drawn", () => {
    const attribute = new InstancedBufferAttribute(new Float32Array(64 * 3), 3);
    sendFirst(attribute, 10);
    sendFirst(attribute, 12);
    expect(attribute.updateRanges).toEqual([{ start: 0, count: 36 }]);
    expect(attribute.version).toBe(2);
  });

  it("culls a type's mesh by the sphere round its instances, never a creature's", () => {
    const materials = new PropMaterials();
    const pine = materials.mesh("pine", 8)!;
    const birds = materials.mesh("birds", 8)!;
    expect(pine.frustumCulled).toBe(true);
    expect(birds.frustumCulled).toBe(false);
    PropPlacer.commit(pine, 0);
    expect(pine.visible).toBe(false);
    const placer = new PropPlacer();
    placer.set(pine, 0, pines(1)[0], 0, 0, undefined);
    PropPlacer.commit(pine, 1);
    expect(pine.visible).toBe(true);
    const sphere = pine.boundingSphere!;
    expect(sphere.containsPoint(new Vector3(100, -100, 0))).toBe(true);
    // (widened beyond the model's own sphere: the wind's sway)
    pine.geometry.computeBoundingBox();
    const box = pine.geometry.boundingBox!;
    expect(sphere.radius).toBeGreaterThan(box.max.distanceTo(box.min) / 2);
    materials.dispose();
  });
});

describe("hub props: the ranges by type", () => {
  it("draws the low props nearer on a phone, as far elsewhere", () => {
    const phone = HUB_PROFILES.phone;
    const desktop = HUB_PROFILES.desktop;
    expect(phone.lowRange).toBeLessThan(1);
    expect(desktop.lowRange).toBe(1);
    expect(propTypeRange("fence", 1000, 7, phone.lowRange)).toBe(
      1000 * phone.lowRange
    );
    expect(propTypeRange("fence", 1000, 7, desktop.lowRange)).toBe(1000);
    // (tall ones, the bridges and the floors kept at the full range)
    expect(propTypeRange("pine", 1000, 28, phone.lowRange)).toBe(1000);
    expect(propTypeRange("bridgedeck", 1000, 5, phone.lowRange)).toBe(1000);
    expect(propTypeRange("tinaprop", 1000, 2, phone.lowRange)).toBe(1000);
  });
});
