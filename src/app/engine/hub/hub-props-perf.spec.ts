import { WILDLIFE } from "./hub-wildlife";
import {
  BufferGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Vector3,
} from "three";
import { HUB_PROFILES } from "./hub-profile";
import {
  FAR_MODEL_FROM,
  FIRST_CAPACITY,
  HubProps,
  LANDMARK_FAR_FROM,
  MAX_PER_TYPE,
  PropMaterials,
  PropPlacer,
  faunaRadius,
  faunaReach,
  farModelFrom,
  hasFarModel,
  propCapacity,
  propModel,
  propSlot,
  propTypeRange,
  sendFirst,
} from "./hub-props";
import type { Island, IslandProp } from "./island";

/** An island of one region (0, 0) holding `props` (pine: type 0, fence: 1, birds: 2) */
function fakeIsland(
  props: IslandProp[],
  propTypes = ["pine", "fence", "birds"]
): Island {
  return {
    info: { region: 128, cell: 16, propTypes },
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

  it("culls a type's mesh by the sphere round its instances", () => {
    const materials = new PropMaterials();
    const pine = materials.mesh("pine", 8)!;
    expect(pine.frustumCulled).toBe(true);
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

describe("hub props: the creatures' culling", () => {
  it("culls a creature's mesh by a sphere round its foot as wide as it roams", () => {
    const materials = new PropMaterials();
    for (const type of [
      "birds",
      "butterflies",
      "fish",
      "crabs",
      "wisps",
      ...Object.keys(WILDLIFE),
    ]) {
      const mesh = materials.mesh(type, 8)!;
      expect(mesh.frustumCulled, type).toBe(true);
      const sphere = mesh.geometry.boundingSphere!;
      expect(sphere.center.length(), type).toBe(0);
      expect(faunaReach(type), type).toBeGreaterThan(0);
      expect(sphere.radius, type).toBeGreaterThan(faunaReach(type));
    }
    // (the birds circle up to ~92 away, ~100 high: all of it inside)
    const birds = materials.mesh("birds", 8)!;
    expect(birds.geometry.boundingSphere!.radius).toBeGreaterThan(
      Math.hypot(92, 101)
    );
    expect(faunaReach("pine")).toBe(0);
    expect(faunaRadius(10, 30)).toBeGreaterThan(40);
    materials.dispose();
  });

  it("puts a flock's whole flight inside its mesh's sphere", () => {
    const parent = new Group();
    const props = new HubProps(fakeIsland(pines(3, 2)), parent, 2600);
    props.update(300, 300, true);
    const birds = meshes(parent).find((mesh) => mesh.count > 0)!;
    expect(birds.frustumCulled).toBe(true);
    // (round the flock's feet, as high as the birds fly)
    expect(
      birds.boundingSphere!.containsPoint(new Vector3(100, -100, 90))
    ).toBe(true);
    props.dispose();
  });
});

describe("hub props: the poorer models afar", () => {
  it("has one for the village's hedges, crop rows and garden props, poorer", () => {
    for (const type of ["hedge", "croprow", "gardenprop"]) {
      expect(hasFarModel(type), type).toBe(true);
      const near = propModel(type)!;
      const far = propModel(type, true)!;
      expect(far.getAttribute("position").count, type).toBeLessThan(
        near.getAttribute("position").count / 3
      );
      // (as big: the same props seen afar)
      near.computeBoundingBox();
      far.computeBoundingBox();
      expect(far.boundingBox!.max.z, type).toBeGreaterThan(
        near.boundingBox!.max.z * 0.7
      );
    }
    // (the garden props' variants kept)
    expect(propModel("gardenprop", true)!.getAttribute("hubPart")).toBeTruthy();
    expect(hasFarModel("pine")).toBe(false);
    expect(propModel("pine", true)).toBeNull();
  });

  it("has one for the woods' and Valhalla's pieces, far poorer, same variants", () => {
    for (const type of ["woodland", "nordprop"]) {
      expect(hasFarModel(type), type).toBe(true);
      const near = propModel(type)!;
      const far = propModel(type, true)!;
      const count = (g: typeof near) => g.getAttribute("position").count;
      expect(count(far), type).toBeLessThan(count(near) / 4);
      // (the same variant bits, each drawn)
      const bits = (g: typeof near) => {
        const part = g.getAttribute("hubPart");
        const set = new Set<number>();
        for (let i = 0; i < part.count; i++) {
          set.add(part.getX(i));
        }
        return [...set].sort((a, b) => a - b);
      };
      expect(bits(far), type).toEqual(bits(near));
      // (as big: the same props seen afar)
      near.computeBoundingBox();
      far.computeBoundingBox();
      expect(far.boundingBox!.max.z, type).toBeGreaterThan(
        near.boundingBox!.max.z * 0.8
      );
      expect(far.boundingBox!.max.x, type).toBeGreaterThan(
        near.boundingBox!.max.x * 0.7
      );
    }
  });

  it("keeps the fords' marks (gardenprop 16, 32) afar, lower than a tree", () => {
    const bits = (far: boolean) => {
      const part = propModel("gardenprop", far)!.getAttribute("hubPart");
      const set = new Set<number>();
      for (let i = 0; i < part.count; i++) {
        set.add(part.getX(i));
      }
      return [...set].sort((a, b) => a - b);
    };
    expect(bits(false)).toEqual([1, 2, 4, 8, 16, 32]);
    expect(bits(true)).toEqual(bits(false));
    // (the type still seen as far as before: not a low prop)
    const model = propModel("gardenprop")!;
    model.computeBoundingBox();
    expect(model.boundingBox!.max.z).toBeGreaterThan(10);
    expect(model.boundingBox!.max.z).toBeLessThan(20);
  });

  it("draws a prop in its poorer model beyond FAR_MODEL_FROM only", () => {
    const near2 = (FAR_MODEL_FROM - 1) ** 2;
    const far2 = (FAR_MODEL_FROM + 1) ** 2;
    expect(propSlot(2, 10, near2, FAR_MODEL_FROM)).toBe(2);
    expect(propSlot(2, 10, far2, FAR_MODEL_FROM)).toBe(12);
    expect(propSlot(2, 10, far2, 0)).toBe(2);
    expect(farModelFrom("hedge")).toBe(FAR_MODEL_FROM);
    expect(farModelFrom("pine")).toBe(0);
  });

  it("has one for the heaviest landmarks, far poorer, same variants, as big", () => {
    const count = (g: BufferGeometry) => g.getAttribute("position").count / 3;
    const bits = (g: BufferGeometry) => {
      const part = g.getAttribute("hubPart");
      const set = new Set<number>();
      for (let i = 0; i < (part?.count ?? 0); i++) {
        set.add(part.getX(i));
      }
      return [...set].sort((a, b) => a - b);
    };
    for (const [type, most] of [
      ["castle", 600],
      ["tinastand", 700],
      ["rooftower", 480],
      ["tower", 130],
      ["tower2", 170],
      ["chalet", 180],
      ["portcrane", 580],
      ["longhall", 520],
      ["impossible", 450],
      ["orbitpad", 980],
    ] as const) {
      expect(hasFarModel(type), type).toBe(true);
      expect(farModelFrom(type), type).toBe(LANDMARK_FAR_FROM);
      const near = propModel(type)!;
      const far = propModel(type, true)!;
      expect(count(far), type).toBeLessThanOrEqual(most);
      expect(count(far), type).toBeLessThan(count(near));
      expect(bits(far), type).toEqual(bits(near));
      // (the same silhouette: as wide, as high)
      near.computeBoundingBox();
      far.computeBoundingBox();
      for (const axis of ["x", "y", "z"] as const) {
        expect(far.boundingBox!.max[axis], type).toBeGreaterThan(
          near.boundingBox!.max[axis] * 0.85
        );
        expect(far.boundingBox!.max[axis], type).toBeLessThan(
          near.boundingBox!.max[axis] * 1.1
        );
      }
      // (their lights kept: the windows lit at night, the glowing faces)
      const colors = far.getAttribute("color");
      const nearColors = near.getAttribute("color");
      const lit = (c: typeof colors) =>
        Array.from({ length: c.count }, (_, i) => c.getX(i)).some((r) => r > 1);
      expect(lit(colors), type).toBe(lit(nearColors));
    }
  });

  it("switches the big landmarks farther than the small props, within the props' range", () => {
    expect(LANDMARK_FAR_FROM).toBeGreaterThan(FAR_MODEL_FROM * 2);
    for (const profile of Object.values(HUB_PROFILES)) {
      expect(LANDMARK_FAR_FROM, profile.id).toBeLessThan(profile.propRange);
    }
  });

  it("places the near hedges in their own model, the far ones in the poorer", () => {
    const parent = new Group();
    const farX = 100 + FAR_MODEL_FROM + 200;
    const hedges = [100, farX].map((x) => ({
      type: 0,
      x,
      y: 100,
      rotation: 0,
      scale: 1,
    })) as IslandProp[];
    const props = new HubProps(
      fakeIsland(hedges, ["hedge", "pine"]),
      parent,
      2600
    );
    props.update(100, 100, true);
    const [rich, poor] = meshes(parent)
      .filter((mesh) => mesh.visible)
      .sort(
        (a, b) =>
          b.geometry.getAttribute("position").count -
          a.geometry.getAttribute("position").count
      );
    expect(rich.count).toBe(1);
    expect(poor.count).toBe(1);
    const matrix = new Matrix4();
    poor.getMatrixAt(0, matrix);
    expect(new Vector3().setFromMatrixPosition(matrix).x).toBe(farX);
    rich.getMatrixAt(0, matrix);
    expect(new Vector3().setFromMatrixPosition(matrix).x).toBe(100);
    // (a mesh per type, one more per type with a poorer model)
    expect(meshes(parent).length).toBe(3);
    props.dispose();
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
