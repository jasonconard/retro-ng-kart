import {
  BufferGeometry,
  Float32BufferAttribute,
  Material,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Scene,
} from "three";
import { afterEach, describe, expect, it } from "vitest";
import { setHubNodes } from "../hub-node-materials";
import { WakeRibbon } from "../hub-wake";
import {
  FAR_WATER,
  HubWater,
  WATER_TSL,
  setWaterStyle,
  showWaterStyle,
} from "../hub-water";
import { updateHubStyle } from "../hub-style";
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
    new Float32BufferAttribute(new Float32Array(count * 3).fill(0.5), 3)
  );
  return geometry;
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
describe("the island's water, wake and mist in TSL (step 5)", () => {
  afterEach(() => setHubNodes(null));

  it("stay plain while not installed (the tests' modules)", () => {
    const { rivers } = water();
    expect(
      (rivers as unknown as { colorNode: unknown }).colorNode ?? null
    ).toBeNull();
    expect((wakeMesh(wake()).material as Material).visible).toBe(false);
  });

  it("write the outlines' water alpha (style 3e: no outline on them nor before them)", () => {
    setHubNodes(HUB_NODE_MATERIALS);
    const { rivers, sea, plane } = water();
    for (const material of [rivers, sea, plane]) {
      expect(
        (material as unknown as { outputNode: unknown }).outputNode
      ).toBeTruthy();
      // (opaque: the alpha a mark, the screen showing none of it)
      expect(material.transparent).toBe(false);
    }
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
    expect(
      (tslWake as unknown as { isNodeMaterial: boolean }).isNodeMaterial
    ).toBe(true);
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

    it("a boss's own sea: the same relief as the sea's waves, none on a river", () => {
      setHubNodes(HUB_NODE_MATERIALS);
      const { rivers } = water();
      setHubNodes(null);
      const sheet = new PlaneGeometry(100, 100);
      sheet.setAttribute(
        "hubSwell",
        new Float32BufferAttribute([1, 1, 1, 1], 1)
      );
      const own = compileMaterial(rivers, sheet, backend);
      expect(own.vertex).toMatch(/hubSwell/);
      expect(own.fragment).toMatch(/vWaterCrest/);
      expect(overBudget(own.budget)).toEqual([]);
      const river = compileMaterial(rivers, riverGeometry(), backend);
      expect(river.fragment).not.toMatch(/vWaterCrest/);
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

    it("the island's mist over the water (computed: no texture)", () => {
      setHubNodes(HUB_NODE_MATERIALS);
      const { sea } = water();
      setHubNodes(null);
      const out = compileMaterial(sea, new PlaneGeometry(100, 100), backend);
      expect(out.fragment).toMatch(/uMistDrift/);
      expect(out.fragment).toMatch(/uMistColor/);
      expect(overBudget(out.budget)).toEqual([]);
    });
  });

  describe("l'eau du style dessiné (étape 3d)", () => {
    const calm = WATER_TSL.uniforms.uWaveCalm.value;
    afterEach(() => {
      showWaterStyle(true);
      updateHubStyle(12, false);
    });

    it("est éteinte avec le style (uWaveCalm.w à 0 : mix(ancienne, stylée, 0), l'eau d'origine)", () => {
      updateHubStyle(12, true);
      expect(calm.w).toBe(1);
      updateHubStyle(12, false);
      expect(calm.w).toBe(0);
    });

    it("garde sa part quand les vagues se calment autour du kart (le même vecteur)", () => {
      const made = new HubWater(
        {
          cols: 64,
          rows: 64,
          cell: 32,
          waterTints: [],
        } as unknown as IslandInfo,
        "data:,",
        new Object3D(),
        new Object3D(),
        0,
        4000,
        { half: 400, cell: 40 }
      );
      setWaterStyle(1);
      made.calm(100, 200, 0.5);
      expect(calm.toArray()).toEqual([100, -200, 0.5, 1]);
      made.dispose();
    });

    it("s'ôte pour comparer (hubDebug.style(true, true, true, false)), le reste du style gardé", () => {
      showWaterStyle(false);
      updateHubStyle(12, true);
      expect(calm.w).toBe(0);
      showWaterStyle(true);
      updateHubStyle(12, true);
      expect(calm.w).toBe(1);
    });

    it("a ses aplats du turquoise au bleu profond, l'eau lointaine les mêmes", () => {
      const S = WATER_TSL.tones.style;
      const luma = (rgb: readonly number[]) =>
        0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      expect(luma(S.lagoon)).toBeGreaterThan(luma(S.open));
      expect(luma(S.open)).toBeGreaterThan(luma(S.deep));
      // (turquoise : du vert ; le large et le profond : bleus)
      expect(S.lagoon[1]).toBeGreaterThan(S.lagoon[2] * 0.85);
      expect(S.deep[2]).toBeGreaterThan(S.deep[1] * 2);
      expect(S.lagoonBand).toBeLessThan(S.deepBand);
      expect(FAR_WATER.tones.style).toMatchObject({
        lagoon: S.lagoon,
        open: S.open,
        deep: S.deep,
        lagoonBand: S.lagoonBand,
        deepBand: S.deepBand,
      });
    });

    it("garde des traits plus épais que leur fondu de loin (pas de moiré)", () => {
      const S = WATER_TSL.tones.style;
      expect(S.strokeFar[0]).toBeLessThan(S.strokeThick);
      expect(S.strokeHalf * 2).toBeLessThan(S.strokeCell[0]);
    });

    describe.each(BACKENDS)("compilée pour %s", (backend) => {
      it("la mer, le large, les rivières lisent sa part dans le même shader, dans le budget", () => {
        setHubNodes(HUB_NODE_MATERIALS);
        const { rivers, sea, plane } = water();
        setHubNodes(null);
        for (const [material, geometry] of [
          [sea, new PlaneGeometry(100, 100)],
          [plane, new PlaneGeometry(100, 100)],
          [rivers, riverGeometry()],
        ] as const) {
          const out = compileMaterial(material, geometry, backend);
          expect(out.fragment).toMatch(/uWaveCalm/);
          expect(overBudget(out.budget)).toEqual([]);
        }
      });
    });
  });
});
