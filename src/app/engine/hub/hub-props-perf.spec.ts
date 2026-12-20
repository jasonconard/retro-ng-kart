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
  DUST_DEVIL,
  FAR_MODEL_FROM,
  FIRST_CAPACITY,
  HubProps,
  LANDMARK_FAR_FROM,
  MARS_BASE,
  MAX_PER_TYPE,
  PropMaterials,
  PropPlacer,
  SPLIT_VARIANTS,
  faunaRadius,
  faunaReach,
  farModelFrom,
  farSplits,
  hasFarModel,
  openModelCache,
  propCapacity,
  propModel,
  propSlot,
  propTypeRange,
  sendFirst,
  variantRange,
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

  it("holds the empty meshes hidden until their shaders are ready", () => {
    const parent = new Group();
    const props = new HubProps(fakeIsland(pines(5)), parent, 2600);
    props.update(300, 300, true);
    const slots = props.holdEmpty();
    expect(slots.length).toBe(2);
    expect(props.heldCount).toBe(2);
    expect(props.allMeshes().length).toBe(3);
    // (a held mesh with props to draw: still hidden)
    const held = props.meshAt(slots[0])!;
    held.count = 3;
    props.update(300, 300, true);
    expect(held.visible).toBe(false);
    // (the one drawn stays drawn)
    expect(meshes(parent).filter((mesh) => mesh.visible).length).toBe(1);
    // (released: drawn as its props come)
    for (const slot of slots) {
      props.release(slot);
    }
    expect(props.heldCount).toBe(0);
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
    expect(model.boundingBox!.max.z).toBeLessThan(26);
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

describe("hub props: the pieces drawn in one mesh each", () => {
  /** A type's model's vertices (its variant's own, if given) */
  const vertices = (type: string, variant?: number) =>
    propModel(type, false, variant)?.getAttribute("position").count ?? 0;

  it("draws the places' pieces in one light mesh each, a draw each", () => {
    // (each instance runs its mesh's every vertex: one mesh for all the pieces made
    // each of Base Tharsis' ~30 pieces run the whole base's ~13 500)
    for (const type of ["marsbase", "alpinesite", "highsite", "opensite"]) {
      const variants = SPLIT_VARIANTS[type] ?? [];
      expect(variants.length, type).toBeGreaterThan(0);
      // (a draw call per piece shown: a few at most)
      expect(variants.length, type).toBeLessThanOrEqual(14);
      let total = 0;
      for (const variant of variants) {
        const count = vertices(type, variant);
        expect(count, `${type} ${variant}`).toBeGreaterThan(0);
        expect(count, `${type} ${variant}`).toBeLessThanOrEqual(3000);
        total += count;
      }
      // (its pieces each in theirs: none of them repeated)
      expect(total, type).toBeLessThanOrEqual(vertices(type) + 1);
    }
    expect(SPLIT_VARIANTS["marsbase"]).toEqual(Object.values(MARS_BASE.bits));
  });

  it("draws Base Tharsis' pieces near within a frame's share", () => {
    // (its pieces as laid, mars_base.py: 3 domes, 3 tubes, 2 greenhouses, 2 pads, 7
    // rows of solar panels, 6 light masts, one of each other piece)
    const { bits } = MARS_BASE;
    const laid: [number, number][] = [
      [bits.dome, 3],
      [bits.tube, 3],
      [bits.greenhouse, 2],
      [bits.pad, 2],
      [bits.solar, 7],
      [bits.mast, 6],
      [bits.dish, 1],
      [bits.rover, 1],
      [bits.lander, 1],
      [bits.rocket, 1],
      [bits.meteor, 1],
      [bits.hub, 1],
      [bits.tower, 1],
      [bits.buggy, 1],
    ];
    const drawn = laid.reduce(
      (sum, [bit, n]) => sum + vertices("marsbase", bit) * n,
      0
    );
    expect(drawn / 3).toBeLessThan(10_000);
  });

  it("draws the low pieces as near as the low props, not the floors", () => {
    const phone = HUB_PROFILES.phone;
    const { bits } = MARS_BASE;
    expect(
      variantRange("marsbase", bits.solar, 1000, 4.6, phone.lowRange)
    ).toBe(1000 * phone.lowRange);
    expect(variantRange("marsbase", bits.tower, 1000, 74, phone.lowRange)).toBe(
      1000
    );
    // (a landing pad: a floor driven over, seen as far as the rest)
    expect(variantRange("marsbase", bits.pad, 1000, 0.6, phone.lowRange)).toBe(
      1000
    );
  });

  it("places a low piece afar no more, a tall one still", () => {
    const { bits } = MARS_BASE;
    // (1 200 px from the kart: within the props' range, beyond the low ones')
    const piece = (hue: number, y: number) =>
      ({ type: 0, x: 1300, y, rotation: 0, scale: 1, hue }) as IslandProp;
    const parent = new Group();
    const props = new HubProps(
      fakeIsland(
        [piece(bits.solar, 100), piece(bits.tower, 120)],
        ["marsbase"]
      ),
      parent,
      1700,
      0.6
    );
    props.update(100, 100, true);
    const shown = meshes(parent).filter((mesh) => mesh.visible);
    expect(shown.length).toBe(1);
    shown[0].geometry.computeBoundingBox();
    expect(shown[0].geometry.boundingBox?.max.z ?? 0).toBeGreaterThan(60);
    props.dispose();
  });

  it("draws Tharsis' dust devils light, culled round their whole loop", () => {
    // (6 of them near Base Tharsis: a few hundred triangles in all)
    const count = vertices("dustdevil");
    expect(count).toBeGreaterThan(0);
    expect(count / 3).toBeLessThanOrEqual(160);
    const mesh = new PropMaterials().mesh("dustdevil", 8);
    const sphere = mesh?.geometry.boundingSphere;
    expect(sphere?.radius ?? 0).toBeGreaterThan(DUST_DEVIL.loop[0]);
    mesh?.geometry.dispose();
  });

  it("draws Lava Works' heavy pieces afar one mesh per variant, the light ones in one", () => {
    // (each instance ran its type's far model whole: lavaworks 1 673, lavaprop 890)
    for (const type of ["lavaworks", "lavaprop", "tinastand"]) {
      expect(farSplits(type)).toBe(true);
      const whole = propModel(type, true);
      const one = propModel(type, true, SPLIT_VARIANTS[type][0]);
      expect(one?.getAttribute("position").count ?? 0).toBeLessThan(
        whole?.getAttribute("position").count ?? 0
      );
    }
    expect(farSplits("gardenprop")).toBe(false);
    expect(farSplits("pine")).toBe(false);
  });

  it("draws a grandstand's crowd lighter on the lighter profiles, the same height", () => {
    const full = propModel("tinastand", false, 1);
    const light = propModel("tinastand", false, 1, true);
    const triangles = (model: BufferGeometry | null) =>
      (model?.getAttribute("position").count ?? 0) / 3;
    // (~4 800 triangles down to ~2 100: its spectators one block each)
    expect(triangles(light)).toBeLessThan(triangles(full) * 0.5);
    full?.computeBoundingBox();
    light?.computeBoundingBox();
    expect(light?.boundingBox?.max.z).toBeCloseTo(
      full?.boundingBox?.max.z ?? 0
    );
    // (the split mesh: the grandstand alone, not the tower, pits and gantry too)
    const all = propModel("tinastand");
    expect(triangles(full)).toBeLessThan(triangles(all));
  });
});

describe("hub props: each type's whole model built once", () => {
  it("cuts the same variants and poorer models from it as when built each time", () => {
    const types = Object.keys(SPLIT_VARIANTS).slice(0, 6);
    const made = (cached: boolean) => {
      const close = cached ? openModelCache() : () => undefined;
      try {
        return types.flatMap((type) => [
          propModel(type),
          propModel(type, true, undefined, true),
          ...SPLIT_VARIANTS[type].map((variant) =>
            propModel(type, false, variant)
          ),
        ]);
      } finally {
        close();
      }
    };
    const plain = made(false);
    const cached = made(true);
    expect(cached.length).toBe(plain.length);
    cached.forEach((geometry, k) => {
      const before = plain[k];
      expect(geometry === null).toBe(before === null);
      if (geometry && before) {
        expect(Object.keys(geometry.attributes).sort()).toEqual(
          Object.keys(before.attributes).sort()
        );
        for (const name of Object.keys(before.attributes)) {
          expect([...geometry.getAttribute(name).array]).toEqual([
            ...before.getAttribute(name).array,
          ]);
        }
      }
    });
    // (each made its own: the mesh's attributes added to one never reach another)
    const close = openModelCache();
    const one = propModel(types[0]);
    const two = propModel(types[0]);
    close();
    expect(one).not.toBe(two);
    expect(one?.getAttribute("position")).not.toBe(
      two?.getAttribute("position")
    );
  });
});
