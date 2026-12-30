import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  Texture,
} from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { disposeHubDecals, setHubDecals } from "../hub-decals";
import {
  HUB_GROUND,
  HubGroundMode,
  setHubGroundBiomes,
  setHubGroundCalm,
  withHubGround,
} from "../hub-ground";
import { HUB_STYLE, updateHubStyle } from "../hub-style";
import { CALM_CLUSTER, CALM_DRY, CALM_LUSH } from "./hub-ground.tsl";
import { HUB_GLOW, litByHub, setHubBiomeCount } from "../hub-light";
import { withMaterialGrain } from "../hub-materials";
import { hubNodes, setHubNodes } from "../hub-node-materials";
import type { Island } from "../island";
import { HUB_NODE_MATERIALS } from "./hub-materials.tsl";
import { overBudget, MAX_STAGE_TEXTURES } from "./tsl-budget";
import { TslBackend, compileMaterial, compileObject } from "./tsl-test-kit";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const BACKENDS: TslBackend[] = ["glsl", "wgsl"];

/** A box as a chunk: vertex colors, its biome, paint, bank and join per vertex */
function chunkBox(): BufferGeometry {
  const geometry = new BoxGeometry(10, 10, 10).toNonIndexed();
  const count = geometry.getAttribute("position").count;
  const fill = (name: string, value: number, size = 1) =>
    geometry.setAttribute(
      name,
      new Float32BufferAttribute(
        new Float32Array(count * size).fill(value),
        size
      )
    );
  fill("color", 0.5, 3);
  fill("hubBiome", 3);
  fill("hubPlain", 0);
  fill("hubBank", 0);
  fill("hubMix", 4.3);
  return geometry;
}

/** A ground material (litByHub with withHubGround's extension) */
function groundMaterial(mode: HubGroundMode): MeshBasicMaterial {
  setHubNodes(HUB_NODE_MATERIALS);
  const nodes = hubNodes();
  const material = litByHub(
    new MeshBasicMaterial({ vertexColors: true }),
    mode === "far" && nodes
      ? nodes.chain(nodes.farWater(), nodes.ground("far"), { shadow: "none" })
      : withHubGround(mode)
  );
  setHubNodes(null);
  return material;
}

describe("the island's ground in TSL (step 4)", () => {
  let info: Island["info"];
  let index: Texture;
  beforeEach(async () => {
    const fs = await nodeFs();
    info = JSON.parse(
      fs.readFileSync("src/assets/hub/island1/island.json", "utf8")
    ) as Island["info"];
    index = HUB_GLOW.uGlowIndex.value;
    HUB_GLOW.uGlowIndex.value = new Texture();
    setHubBiomeCount(info.biomes.length);
    setHubGroundBiomes(info.biomes);
    setHubDecals("", info.decals, info.decalPages);
  });
  afterEach(() => {
    setHubGroundCalm(true);
    HUB_GLOW.uGlowIndex.value = index;
    disposeHubDecals();
    setHubNodes(null);
    setHubBiomeCount(15);
  });

  for (const backend of BACKENDS) {
    it(`keeps the ground of ~30 biomes within a phone's budget, the drawn style's palette in (${backend})`, () => {
      // (the island's 20 biomes and the ~10 to come: the palette a vector per biome,
      // in the same uniform buffer as the wetness)
      const biomes = [
        ...info.biomes,
        ...info.biomes.slice(0, 10).map((biome) => ({
          ...biome,
          id: `${biome.id}-2`,
        })),
      ];
      setHubGroundBiomes(biomes);
      const { fragment, budget } = compileMaterial(
        groundMaterial("terrain"),
        chunkBox(),
        backend
      );
      expect(fragment).toContain("hubPalette");
      expect(overBudget(budget)).toEqual([]);
      // (the uniform vectors of the fragment: Adreno's 256 as a guide)
      const vectors = budget.uboBytes / 16;
      console.info(`sol, 30 biomes (${backend}) : ${vectors} vecteurs`);
    });
  }

  it("leaves the materials plain while the TSL materials are not installed", () => {
    const extra = withHubGround("terrain");
    expect(extra).toBeUndefined();
    const material = litByHub(
      new MeshBasicMaterial({ vertexColors: true }),
      extra
    );
    expect(
      (material as unknown as { colorNode?: unknown }).colorNode
    ).toBeUndefined();
    expect(withMaterialGrain(undefined)).toBeUndefined();
  });

  for (const backend of BACKENDS) {
    for (const mode of ["terrain", "road", "far"] as const) {
      it(`compiles the ${mode} ground to ${backend}, within a phone's budget`, () => {
        const out = compileMaterial(groundMaterial(mode), chunkBox(), backend);
        const { fragment, vertex, budget } = out;
        expect(fragment).toContain("uHubGroundNoise");
        expect(fragment).toContain("hubLit");
        // (the arrays' names kept in WGSL only: GLSL's UBOs name them anew)
        const wgsl = backend === "wgsl";
        // (the decals: their rectangles, their page read by its gradients)
        if (wgsl) {
          expect(fragment).toContain("uDecals");
        }
        expect(fragment).toContain("uDecalPage0");
        expect(fragment).toMatch(
          backend === "glsl" ? /textureGrad\s*\(/ : /textureSampleGrad\s*\(/
        );
        if (mode === "road") {
          // (ses bords jetés après la dernière lecture d'image : avant les sols
          // peints, Safari y passe quatre fois plus de temps, hub-road.tsl.ts)
          const main = fragment.slice(fragment.lastIndexOf("main("));
          expect(main.match(/discard/g)).toHaveLength(1);
          expect(main.indexOf("discard")).toBeGreaterThan(
            main.lastIndexOf("uDecalPage")
          );
        }
        if (mode !== "road") {
          // (the canyon's bands, the sand's ripples: a pixel's width)
          expect(fragment).toMatch(/fwidth/);
        }
        if (mode === "terrain") {
          if (wgsl) {
            expect(fragment).toContain("uGround");
          }
          for (const name of ["hubPlain", "hubBank", "hubMix"]) {
            expect(vertex, name).toContain(name);
          }
          // (the paint flat, as the GLSL's flat varying)
          if (backend === "glsl") {
            expect(fragment).toMatch(/flat\s+in float vHubPlain/);
          }
        }
        if (mode === "far") {
          expect(fragment).toContain("uShore");
          if (wgsl) {
            expect(fragment).toContain("uWaterTints");
          }
        }
        expect(overBudget(budget)).toEqual([]);
        // (the glow's two, the noise, the decals' page(s); the far: the shore; the
        // near ones: the ground shadows' mask, hub-shadow-map.ts)
        expect(budget.textures).toBeLessThanOrEqual(MAX_STAGE_TEXTURES);
        // (en WebGPU, les lueurs et le masque des ombres sont des tampons)
        expect(budget.textures).toBe(
          (backend === "wgsl" ? Number(mode === "far") : 3) +
            info.decalPages.length +
            1
        );
      });
    }

    it(`compiles the grain of marked faces to ${backend} (instanced parts)`, () => {
      // (few attributes: the instances' matrices as an attribute, not a buffer the
      // test's renderer without a device can't size)
      const geometry = new BoxGeometry(10, 10, 10).toNonIndexed();
      const count = geometry.getAttribute("position").count;
      geometry.setAttribute(
        "color",
        new Float32BufferAttribute(new Float32Array(count * 3).fill(0.5), 3)
      );
      geometry.setAttribute(
        "hubMaterial",
        new Float32BufferAttribute(new Float32Array(count).fill(1), 1)
      );
      setHubNodes(HUB_NODE_MATERIALS);
      const material = litByHub(
        new MeshBasicMaterial({ vertexColors: true }),
        withMaterialGrain({})
      );
      setHubNodes(null);
      const out = compileObject(
        new InstancedMesh(geometry, material, 3),
        backend
      );
      expect(out.fragment).toContain("uHubMaterials");
      expect(out.fragment).toContain("uHubGrain");
      expect(out.fragment).toMatch(
        backend === "glsl" ? /textureGrad\s*\(/ : /textureSampleGrad\s*\(/
      );
      expect(overBudget(out.budget)).toEqual([]);
    });
  }

  for (const backend of BACKENDS) {
    it(`keeps the ground's color a vec3 in ${backend} (the detail kept under the snow)`, () => {
      // (a biome's color read from the gathered vec4 array as a vec4 made the color a
      // vec4: its w counted by the detail's dot, the snow white-washed)
      for (const mode of ["terrain", "far"] as const) {
        const { fragment } = compileMaterial(
          groundMaterial(mode),
          chunkBox(),
          backend
        );
        const vec3 = backend === "glsl" ? "vec3" : "vec3<f32>";
        const luma = `${vec3}( 0.3, 0.5, 0.2 )`;
        expect(fragment.split(`, ${luma} )`).length - 1, mode).toBe(2);
        expect(fragment, mode).not.toMatch(
          /vec4(<f32>)?\( vec3(<f32>)?\( 0\.3, 0\.5, 0\.2 \), 1\.0 \)/
        );
      }
    });
  }

  it("reads no texture by implicit derivatives inside a branch (WGSL's uniformity)", () => {
    for (const mode of ["terrain", "far"] as const) {
      const { fragment } = compileMaterial(
        groundMaterial(mode),
        chunkBox(),
        "wgsl"
      );
      // (main's body: each line's depth of braces; the implicit reads at its top)
      const main = fragment.slice(fragment.indexOf("fn main"));
      let depth = 0;
      for (const line of main.split("\n")) {
        if (
          /textureSample\s*\(/.test(line) ||
          /\bdpd[xy]\s*\(|fwidth\s*\(/.test(line)
        ) {
          expect(depth, `${mode}: ${line.trim()}`).toBe(1);
        }
        depth +=
          (line.match(/{/g) ?? []).length - (line.match(/}/g) ?? []).length;
      }
    }
  });

  describe("le sol calmé du style dessiné (étape 3c)", () => {
    const calms = () =>
      info.biomes.map((_, slot) => HUB_GROUND.uGroundQ.value[slot].z);

    it("écrit le calme de chaque biome dans son vecteur (z, jusque-là libre), sans toucher au reste", () => {
      expect(calms().every((calm) => calm > 0 && calm <= 1)).toBe(true);
      // (les fissures, les bandes, leur noirceur à leur place)
      const canyon = info.biomes.findIndex(({ id }) => id === "redcanyon");
      const crystal = info.biomes.findIndex(({ id }) => id === "crystalwaste");
      expect(HUB_GROUND.uGroundQ.value[canyon].y).toBe(1);
      expect(HUB_GROUND.uGroundQ.value[crystal].x).toBe(1);
      expect(HUB_GROUND.uGroundQ.value[crystal].w).toBeCloseTo(0.7);
    });

    it("l'ôte pour comparer (hubDebug.style(true, true, false)) puis le rend, rechargement compris", () => {
      const before = calms();
      setHubGroundCalm(false);
      expect(calms().every((calm) => calm === 0)).toBe(true);
      // (une île rechargée garde le choix)
      setHubGroundBiomes(info.biomes);
      expect(calms().every((calm) => calm === 0)).toBe(true);
      setHubGroundCalm(true);
      expect(calms()).toEqual(before);
    });

    it("est éteint avec le style : uStyle.w à 0 (mix(ancien, calmé, 0) : l'ancien sol)", () => {
      updateHubStyle(12, false);
      expect(HUB_STYLE.uStyle.value.w).toBe(0);
      updateHubStyle(12, true);
      expect(HUB_STYLE.uStyle.value.w).toBe(1);
      updateHubStyle(12, false);
    });

    it("garde la couverture des taches (seuils centrés sur les anciens), des bords nets mais pas en escalier", () => {
      const middle = (pair: readonly [number, number]) =>
        (pair[0] + pair[1]) / 2;
      expect(middle(CALM_DRY)).toBeCloseTo((0.42 + 0.72) / 2);
      expect(middle(CALM_LUSH)).toBeCloseTo((0.45 + 0.75) / 2);
      for (const pair of [CALM_DRY, CALM_LUSH, CALM_CLUSTER]) {
        expect(pair[1] - pair[0]).toBeGreaterThanOrEqual(0.04);
        expect(pair[1] - pair[0]).toBeLessThan(0.3);
      }
    });

    for (const backend of BACKENDS) {
      it(`lit le calme dans le même shader, terrain et lointain (${backend})`, () => {
        for (const mode of ["terrain", "far"] as const) {
          const { fragment, budget } = compileMaterial(
            groundMaterial(mode),
            chunkBox(),
            backend
          );
          // (les seuils calmés à côté des anciens : les deux rendus compilés ensemble)
          for (const value of [...CALM_DRY, 0.42, 0.72]) {
            expect(fragment, `${mode} ${value}`).toContain(String(value));
          }
          if (backend === "wgsl") {
            expect(fragment, mode).toContain("uStyle");
          }
          expect(overBudget(budget)).toEqual([]);
        }
      });

      it(`l'eau lointaine lit la part de style de l'eau (étape 3d) dans le même shader (${backend})`, () => {
        const { fragment, budget } = compileMaterial(
          groundMaterial("far"),
          chunkBox(),
          backend
        );
        expect(fragment).toMatch(/uWaveCalm/);
        expect(overBudget(budget)).toEqual([]);
      });
    }
  });
});
