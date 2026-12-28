import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Texture,
  Vector2,
} from "three";
import { float, positionGeometry, vec3 } from "three/tsl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HUB_GLOW, litByHub, setHubBiomeCount } from "../hub-light";
import { setHubNodes } from "../hub-node-materials";
import { chainHubLit, hubLitMaterial } from "./hub-lit.tsl";
import { HUB_NODE_MATERIALS, farHoleLit, padLit } from "./hub-materials.tsl";
import { overBudget } from "./tsl-budget";
import { TslBackend, compileMaterial, compileObject } from "./tsl-test-kit";

const BACKENDS: TslBackend[] = ["glsl", "wgsl"];

/** The island's biomes (island1: 20) */
const ISLAND_BIOMES = 20;

/** A box as the island's meshes: vertex colors, a biome per vertex (or none) */
function islandBox(biome = true): BufferGeometry {
  const geometry = new BoxGeometry(10, 10, 10).toNonIndexed();
  const count = geometry.getAttribute("position").count;
  geometry.setAttribute(
    "color",
    new Float32BufferAttribute(new Float32Array(count * 3).fill(0.5), 3)
  );
  if (biome) {
    geometry.setAttribute(
      "hubBiome",
      new Float32BufferAttribute(new Float32Array(count).fill(3), 1)
    );
  }
  return geometry;
}

/** A material lit by the hub on the node renderer (litByHub, the twins installed) */
function nodeLit(
  extra?: Parameters<typeof litByHub>[1]
): MeshBasicMaterial & { colorNode?: unknown; positionNode?: unknown } {
  setHubNodes(HUB_NODE_MATERIALS);
  const material = litByHub(
    new MeshBasicMaterial({ vertexColors: true }),
    extra
  );
  setHubNodes(null);
  return material;
}

/** litByHub's light's functions and uniforms, all in the TSL fragment */
const LIGHT_FUNCTIONS = [
  "hubLit",
  "hubGlowAt",
  "hubHeadlit",
  "hubHeadlight",
  "hubBeam",
  "hubUnder",
  "hubCrater",
  "hubLocalLight",
  "hubWetAt",
  "hubBiomeSlot",
  "hubCoverNoise",
  "hubGlowDecode",
];
const LIGHT_UNIFORMS = [
  "uSunDir",
  "uSunColor",
  "uMoonDir",
  "uMoonColor",
  "uAmbient",
  "uNight",
  "uHeadPos",
  "uHeadDir",
  "uHeadSide",
  "uLocalOn",
  "uUnderBox",
  "uUnderZ",
  "uCraterBox",
  "uCraterZ",
  "uCraterLight",
  "uGlowGrid",
  "uGlowAtlas",
];
/** Les lueurs : deux images en WebGL 2, un tampon en WebGPU (hub-buffers.ts) */
const glowOf = (backend: string) =>
  backend === "wgsl" ? ["uGlowWords"] : ["uGlowMap", "uGlowIndex"];

describe("litByHub in TSL (step 3)", () => {
  // (two glow textures, as on the island once loaded: two bindings)
  let index: Texture;
  beforeEach(() => {
    index = HUB_GLOW.uGlowIndex.value;
    HUB_GLOW.uGlowIndex.value = new Texture();
    setHubBiomeCount(ISLAND_BIOMES);
  });
  afterEach(() => {
    HUB_GLOW.uGlowIndex.value = index;
    setHubNodes(null);
    setHubBiomeCount(15);
  });

  it("leaves a material plain while the TSL materials are not installed", () => {
    const material = litByHub(new MeshBasicMaterial({ vertexColors: true }));
    expect(
      (material as unknown as { colorNode?: unknown }).colorNode
    ).toBeUndefined();
    expect(material.vertexColors).toBe(true);
  });

  it("lights the plain materials and those with an extension", () => {
    const plain = nodeLit();
    expect(plain.colorNode).toBeTruthy();
    expect(plain.positionNode).toBeNull();
    // (its vertex colors read by the light: three's product off)
    expect(plain.vertexColors).toBe(false);
    const extended = nodeLit({});
    expect(extended.colorNode).toBeTruthy();
  });

  for (const backend of BACKENDS) {
    it(`compiles to ${backend}: the light, the biome flat, the windows`, () => {
      const out = compileMaterial(nodeLit(), islandBox(), backend);
      for (const name of [
        ...LIGHT_FUNCTIONS,
        ...LIGHT_UNIFORMS,
        ...glowOf(backend),
      ]) {
        expect(out.fragment, name).toContain(name);
      }
      // (the uniform arrays: the cover, the wetness, the local lights)
      if (backend === "wgsl") {
        for (const name of ["uHubCover", "uHubBiome", "uLocalLights"]) {
          expect(out.fragment, name).toContain(name);
        }
      }
      expect(out.vertex).toContain("hubWindowColor");
      expect(out.vertex).toContain("hubBiome");
      // (the facet's biome and position flat, as the GLSL's flat varyings)
      if (backend === "glsl") {
        expect(out.fragment).toMatch(/flat\s+in float vHubBiome/);
      } else {
        expect(out.vertex).toMatch(/@interpolate\(\s*flat/);
      }
      // (the facet's normal from the derivatives: WGSL's dpdy, its sign flipped)
      expect(out.fragment).toMatch(backend === "glsl" ? /dFdx/ : /dpdx/);
      // (the headlights' hot spot squared, no pow of a negative base)
      expect(out.fragment).not.toMatch(/\bpow\s*\(/);
      expect(overBudget(out.budget)).toEqual([]);
      // (the glow's two, the ground shadows' mask: hub-shadow-map.ts — read in the
      // vertex at the foot, and in the fragment for a tall prop, the shadow of one
      // taller than it: two bindings of the one mask)
      // En WebGPU, aucune image : un étage qui en lit une met 0,3 s de plus à se
      // compiler sur iPad
      expect(out.budget.textures).toBe(backend === "wgsl" ? 0 : 4);
      if (backend === "wgsl") {
        expect(out.vertex + out.fragment).not.toContain("texture_2d");
        expect(out.vertex).toContain("uShadowWords");
      }
    });

    it(`compiles to ${backend} on an instanced mesh (the windows' foot)`, () => {
      const geometry = islandBox(false);
      geometry.setAttribute(
        "hubBiome",
        new InstancedBufferAttribute(new Float32Array(4), 1)
      );
      const mesh = new InstancedMesh(geometry, nodeLit(), 4);
      const out = compileObject(mesh, backend);
      // (the instance's origin: its matrix times (0, 0, 0, 1), in the world — the
      // matrix in a constant, read twice: the foot, the size for the ground shadows)
      expect(out.vertex).toMatch(/mat4[^(]*\( nodeAt{2}ribute\d+, /);
      expect(out.vertex).toMatch(/\* vec4[^(]*\((?: 0\.0,){3} 1\.0 \)/);
      expect(out.vertex).toContain("hubWindowColor");
      expect(overBudget(out.budget)).toEqual([]);
    });

    it(`compiles to ${backend} without a biome attribute (biome 0, quiet)`, () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const out = compileMaterial(nodeLit(), islandBox(false), backend);
      expect(out.fragment).toContain("hubLit");
      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });

    it(`runs an extension's hooks in ${backend} (vertex, albedo, chained)`, () => {
      const material = new MeshBasicMaterial({ vertexColors: true });
      hubLitMaterial(
        material,
        chainHubLit(
          {
            vertex: ({ world }) => ({ offset: vec3(0, 0, world.x.mul(0.01)) }),
            albedo: ({ albedo }) => ({
              albedo: albedo.mul(0.5),
              soft: float(1),
            }),
          },
          padLit({ value: 0 }),
          farHoleLit({
            uCamera: { value: new Vector2() },
            uHole: { value: 100 },
          }),
          { albedo: () => ({ detail: positionGeometry.z }) }
        )
      );
      const geometry = islandBox();
      geometry.setAttribute(
        "hubCentre",
        new Float32BufferAttribute(
          new Float32Array(geometry.getAttribute("position").count * 2),
          2
        )
      );
      const out = compileMaterial(material, geometry, backend);
      expect(out.fragment).toContain("uPadTime");
      expect(out.vertex).toContain("uHole");
      expect(out.fragment).not.toContain("discard");
      expect(out.fragment).toContain("hubLit");
    });
  }

  it("declares its uniforms in every material's shaders (not the first one's only)", () => {
    for (const backend of BACKENDS) {
      for (let k = 0; k < 3; k++) {
        const out = compileMaterial(nodeLit(), islandBox(), backend);
        for (const name of [...LIGHT_UNIFORMS, ...glowOf(backend)]) {
          const uses = out.fragment.split(name).length - 1;
          // (declared, then used: at least twice)
          expect(uses, `${backend} #${k} ${name}`).toBeGreaterThan(1);
        }
      }
    }
  });

  it("keys each material's program by its own graph (a plain material's key is shared)", () => {
    const plain = nodeLit();
    const moved = nodeLit({ vertex: () => ({ offset: vec3(0, 0, 1) }) });
    expect(new MeshBasicMaterial().customProgramCacheKey()).toBe(
      new MeshBasicMaterial({ color: 0xff_00_00 }).customProgramCacheKey()
    );
    expect(plain.customProgramCacheKey()).toMatch(/^hub-nodes,/);
    expect(plain.customProgramCacheKey()).not.toBe(
      moved.customProgramCacheKey()
    );
    expect(plain.customProgramCacheKey()).not.toBe(
      nodeLit().customProgramCacheKey()
    );
  });

  it("keeps its node slots through the node renderer's conversion", () => {
    const material = nodeLit();
    const mesh = new Mesh(islandBox(), material);
    const out = compileObject(mesh, "glsl");
    expect(out.fragment).toContain("hubLit");
  });
});
