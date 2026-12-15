import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Material,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Scene,
} from "three";
import { afterEach, describe, expect, it } from "vitest";
import { GorgeMist, gorgeMistGeometry } from "../hub-mist";
import { setHubNodes } from "../hub-node-materials";
import { WakeRibbon } from "../hub-wake";
import { HubWater } from "../hub-water";
import type { IslandInfo } from "../island";
import { HUB_NODE_MATERIALS } from "./hub-materials.tsl";
import { overBudget } from "./tsl-budget";
import { TslBackend, compileMaterial } from "./tsl-test-kit";

const BACKENDS: TslBackend[] = ["glsl", "wgsl"];

/** A material's flags (as the old GLSL materials had them) */
function flags(material: Material) {
  return {
    transparent: material.transparent,
    depthWrite: material.depthWrite,
    depthTest: material.depthTest,
    blending: material.blending,
    side: material.side,
    forceSinglePass: material.forceSinglePass,
    polygonOffset: material.polygonOffset,
    polygonOffsetFactor: material.polygonOffsetFactor,
    polygonOffsetUnits: material.polygonOffsetUnits,
  };
}

interface WaterMaterials {
  rivers: MeshBasicMaterial;
  sea: MeshBasicMaterial;
  plane: MeshBasicMaterial;
}

/** The water's three materials (a small island's) */
function water(): WaterMaterials {
  const info = {
    cols: 64,
    rows: 64,
    cell: 32,
    waterTints: [],
  } as unknown as IslandInfo;
  const made = new HubWater(
    info,
    "data:,",
    new Object3D(),
    new Object3D(),
    0,
    4000,
    { half: 400, cell: 40 }
  ) as unknown as {
    material: MeshBasicMaterial;
    seaMaterial: MeshBasicMaterial;
    planeMaterial: MeshBasicMaterial;
  };
  return {
    rivers: made.material,
    sea: made.seaMaterial,
    plane: made.planeMaterial,
  };
}

/** A chunk's water facets: their shore attribute */
function riverGeometry(): BufferGeometry {
  const geometry = new PlaneGeometry(100, 100).toNonIndexed();
  const count = geometry.getAttribute("position").count;
  geometry.setAttribute(
    "hubShore",
    new Float32BufferAttribute(new Float32Array(count * 2).fill(0.5), 2)
  );
  return geometry;
}

/** A small mist field (a flat floor, open everywhere) */
function mistGeometry(): BufferGeometry {
  const cols = 6;
  const rows = 6;
  const n = cols * rows;
  return gorgeMistGeometry(
    {
      cols,
      rows,
      floor: new Float32Array(n).fill(40),
      rock: new Float32Array(n).fill(40),
      zone: new Float32Array(n).fill(1),
    },
    3
  )!;
}

/** The wake's ribbon after a few frames in the water (its geometry filled) */
function wake(): WakeRibbon {
  const ribbon = new WakeRibbon(new Scene(), 12);
  for (let k = 0; k < 20; k++) {
    ribbon.update(1 / 30, k * 4, 0, 0, 1, true);
  }
  return ribbon;
}

const wakeMesh = (ribbon: WakeRibbon) =>
  (ribbon as unknown as { mesh: Mesh }).mesh;
const mistMaterialOf = (mist: GorgeMist) =>
  (mist as unknown as { material: Material & { uniforms: object } }).material;

const MIST_ISLAND = {
  info: { cell: 32, region: 64, biomes: [] },
  ensureRegion: () => Promise.resolve(),
  pointHeight: () => 0,
  pointAttr: () => 0,
};

describe("the island's water, wake and mist in TSL (step 5)", () => {
  afterEach(() => setHubNodes(null));

  it("stay plain while not installed (the tests' modules)", () => {
    const { rivers } = water();
    expect(
      (rivers as unknown as { colorNode: unknown }).colorNode ?? null
    ).toBeNull();
    expect((wakeMesh(wake()).material as Material).visible).toBe(false);
    expect(mistMaterialOf(new GorgeMist(MIST_ISLAND, 3)).visible).toBe(false);
  });

  it("have their TSL looks once installed, the old GLSL's flags and uniforms", () => {
    setHubNodes(HUB_NODE_MATERIALS);
    const { rivers, sea, plane } = water();
    for (const material of [rivers, sea, plane]) {
      expect(
        (material as unknown as { colorNode: unknown }).colorNode
      ).toBeTruthy();
    }
    expect(
      (sea as unknown as { positionNode: unknown }).positionNode
    ).toBeTruthy();
    expect(
      (plane as unknown as { positionNode: unknown }).positionNode ?? null
    ).toBeNull();
    const tslWake = wakeMesh(wake()).material as Material & {
      uniforms: object;
    };
    const tslMist = mistMaterialOf(new GorgeMist(MIST_ISLAND, 3));
    for (const tsl of [tslWake, tslMist]) {
      expect(
        (tsl as unknown as { isNodeMaterial: boolean }).isNodeMaterial
      ).toBe(true);
    }
    expect(flags(tslWake)).toEqual({
      ...flags(new MeshBasicMaterial()),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -4,
      // (a bare material's: one side drawn anyway)
      forceSinglePass: true,
    });
    expect(Object.keys(tslWake.uniforms)).toEqual(["uTime"]);
    expect(flags(tslMist)).toEqual({
      ...flags(new MeshBasicMaterial()),
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
    });
  });

  describe.each(BACKENDS)("compiled for %s", (backend) => {
    it("the sea's waves (lowered in the vertex stage, the crest passed on)", () => {
      setHubNodes(HUB_NODE_MATERIALS);
      const { sea } = water();
      setHubNodes(null);
      const out = compileMaterial(sea, new PlaneGeometry(100, 100), backend);
      expect(out.vertex).toMatch(/uWaveCalm/);
      expect(out.vertex).toMatch(/uWaveFar/);
      expect(out.vertex).toMatch(/uShore/);
      expect(out.fragment).toMatch(/vWaterCrest/);
      expect(out.fragment).toMatch(/waterNoise/);
      expect(out.fragment).toMatch(/uWaterTime/);
      expect(overBudget(out.budget)).toEqual([]);
    });

    it("the rivers and lakes (their drawn waterline), the plane's hole", () => {
      setHubNodes(HUB_NODE_MATERIALS);
      const { rivers, plane } = water();
      setHubNodes(null);
      const river = compileMaterial(rivers, riverGeometry(), backend);
      expect(river.vertex).toMatch(/hubShore/);
      expect(river.fragment).not.toMatch(/discard/);
      expect(overBudget(river.budget)).toEqual([]);
      const far = compileMaterial(plane, new PlaneGeometry(100, 100), backend);
      expect(far.fragment).toMatch(/uWaterHoleHalf/);
      expect(far.fragment).toContain("discard");
      expect(overBudget(far.budget)).toEqual([]);
    });

    it("the wake (its cell's derivatives, discard)", () => {
      setHubNodes(HUB_NODE_MATERIALS);
      const ribbon = wake();
      setHubNodes(null);
      const mesh = wakeMesh(ribbon);
      const out = compileMaterial(
        mesh.material as Material,
        mesh.geometry,
        backend
      );
      expect(out.vertex).toMatch(/aWake/);
      expect(out.fragment).toContain("discard");
      expect(out.fragment).toMatch(/uTime/);
      expect(overBudget(out.budget)).toEqual([]);
    });

    it("the mist (lifted sheets, the noise texture, discard)", () => {
      setHubNodes(HUB_NODE_MATERIALS);
      const material = mistMaterialOf(new GorgeMist(MIST_ISLAND, 3));
      setHubNodes(null);
      const out = compileMaterial(material, mistGeometry(), backend);
      expect(out.vertex).toMatch(/mistInfo/);
      expect(out.vertex).toMatch(/uRange/);
      expect(out.fragment).toContain("discard");
      expect(out.budget.textures).toBe(1);
      expect(overBudget(out.budget)).toEqual([]);
    });
  });
});
