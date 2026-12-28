import { Group, Mesh, Texture } from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HubCrops } from "../hub-crops";
import { GrassIsland, HubGrass } from "../hub-grass";
import { HUB_GLOW, setHubBiomeCount } from "../hub-light";
import { setHubNodes } from "../hub-node-materials";
import { IslandInfo } from "../island";
import { HUB_NODE_MATERIALS } from "./hub-materials.tsl";
import { overBudget } from "./tsl-budget";
import { TslBackend, compileObject } from "./tsl-test-kit";

const BACKENDS: TslBackend[] = ["glsl", "wgsl"];

/** The island's biomes (island1: 20) */
const ISLAND_BIOMES = 20;

/** A flat meadow (the island's biome count), a field of each tall and low crop */
function fakeIsland(): GrassIsland {
  const biomes = Array.from({ length: ISLAND_BIOMES }, (_, k) => ({
    id: k === 0 ? "meadow" : `b${k}`,
    name: "",
    color: [143, 196, 94],
    ground: 1,
  }));
  const plot = (crop: string, x: number) => [
    crop,
    x,
    1000,
    1,
    0,
    0,
    1,
    0,
    200,
    0,
    160,
    11,
    8,
  ];
  const info = {
    cell: 16,
    region: 128,
    biomes,
    roads: [],
    fields: [plot("wheat", 1000), plot("maize", 1400), plot("sunflower", 1800)],
  } as unknown as IslandInfo;
  return {
    info,
    width: 20_000,
    height: 20_000,
    heightAt: () => 50,
    attrAt: () => 0,
    solidAt: () => false,
    floorAt: () => false,
    pointLoaded: () => true,
    ensureRegion: () => Promise.resolve(null),
  };
}

/** A mesh built on the node renderer's island (the TSL twins installed) */
function nodeMesh(make: () => { mesh: Mesh }): Mesh {
  setHubNodes(HUB_NODE_MATERIALS);
  try {
    return make().mesh;
  } finally {
    setHubNodes(null);
  }
}

const SHARED = ["hubWindOffset", "hubTrample", "hubGlowAt", "hubWetAt"];

describe("the grass and the crops in TSL (step 6)", () => {
  let index: Texture;
  beforeEach(() => {
    // (two glow textures, as on the island once loaded: two bindings)
    index = HUB_GLOW.uGlowIndex.value;
    HUB_GLOW.uGlowIndex.value = new Texture();
  });
  afterEach(() => {
    HUB_GLOW.uGlowIndex.value = index;
    setHubNodes(null);
    setHubBiomeCount(15);
  });

  it("leaves the grass plain while the TSL materials are not installed", () => {
    const grass = new HubGrass(fakeIsland(), new Group(), {
      radius: 400,
      density: 4,
    });
    const slots = grass.mesh.material as unknown as { positionNode?: unknown };
    expect(slots.positionNode).toBeUndefined();
  });

  for (const backend of BACKENDS) {
    it(`compiles the grass to ${backend}: placed, bent, lit in the vertex`, () => {
      const mesh = nodeMesh(
        () =>
          new HubGrass(fakeIsland(), new Group(), { radius: 400, density: 4 })
      );
      const out = compileObject(mesh, backend);
      for (const name of [
        ...SHARED,
        "hubHeadlit",
        "hubPalette",
        "iPos",
        "iShape",
      ]) {
        expect(out.vertex, name).toContain(name);
      }
      expect(out.vertex).toContain("uWindDir");
      // (the uniform arrays, named in WGSL only: the grass's, the kart's trail)
      if (backend === "wgsl") {
        for (const name of ["uGrass", "uTrample", "uHubCover", "uHubBiome"]) {
          expect(out.vertex, name).toContain(name);
        }
      }
      expect(out.vertex).toContain("vGrassColor");
      expect(out.fragment).toContain("vGrassColor");
      // (its alpha the outlines' mark: none on the grass, style 3e)
      expect(
        (mesh.material as unknown as { outputNode: unknown }).outputNode
      ).toBeTruthy();
      // (lit in the vertex stage: no light in the fragment)
      expect(out.fragment).not.toContain("hubGlowAt");
      expect(overBudget(out.budget)).toEqual([]);
    });

    for (const tall of [false, true]) {
      it(`compiles the ${tall ? "tall" : "low"} crops to ${backend}`, () => {
        const mesh = nodeMesh(
          () =>
            new HubCrops(fakeIsland(), new Group(), {
              radius: 400,
              density: 4,
              tall,
            })
        );
        const out = compileObject(mesh, backend);
        for (const name of [
          ...SHARED,
          "uCropSun",
          "hubPalette",
          "aPart",
          "aFoot",
        ]) {
          expect(out.vertex, name).toContain(name);
        }
        if (backend === "wgsl") {
          expect(out.vertex).toContain("uCrops");
        }
        expect(out.fragment).toContain("vCropColor");
        expect(overBudget(out.budget)).toEqual([]);
      });
    }
  }

  it("declares its uniforms in every material's shaders (not the first one's only)", () => {
    for (const backend of BACKENDS) {
      for (let k = 0; k < 2; k++) {
        const out = compileObject(
          nodeMesh(
            () =>
              new HubGrass(fakeIsland(), new Group(), {
                radius: 400,
                density: 4,
              })
          ),
          backend
        );
        // (les lueurs : une image en WebGL 2, un tampon en WebGPU)
        const glow = backend === "wgsl" ? "uGlowWords" : "uGlowMap";
        for (const name of ["uWindDir", "uTrampleBox", "uSunDir", glow]) {
          const uses = out.vertex.split(name).length - 1;
          expect(uses, `${backend} #${k} ${name}`).toBeGreaterThan(1);
        }
      }
    }
  });
});
