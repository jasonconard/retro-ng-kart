import { InstancedMesh, MeshBasicMaterial, Texture } from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HUB_GLOW, setHubBiomeCount } from "../hub-light";
import { setHubNodes } from "../hub-node-materials";
import { PropMaterials } from "../hub-props";
import { HUB_NODE_MATERIALS } from "./hub-materials.tsl";
import { overBudget } from "./tsl-budget";
import { TslBackend, compileObject } from "./tsl-test-kit";

const BACKENDS: TslBackend[] = ["glsl", "wgsl"];

/** The island's biomes (island1: 20) */
const ISLAND_BIOMES = 20;

/**
 * A prop type of each patched material (hub-props.ts PropMaterials.mesh), what its
 * vertex and fragment shaders must hold (an attribute, a uniform, a function)
 */
const PATCHED: readonly (readonly [string, string, readonly string[]])[] = [
  ["busstop", "parts", ["hubPart", "hubHue", "uWindPhase", "uHubTime"]],
  ["signpost", "signpost", ["hubLabel", "uSignNames", "uSignRows"]],
  ["harbourbox", "parts + atlas", ["hubPart", "uv"]],
  ["woodland", "parts swaying", ["hubPart", "hubWindOffset", "uSwayStill"]],
  ["oak", "sway", ["hubWindOffset", "uSwayBend", "uSwayLeaves"]],
  ["grass", "sway + trample", ["hubTrample", "uSwayTrample"]],
  ["windmill", "spin", ["hubSpin", "uSpinSpeed", "uSpinHeight"]],
  ["orbitdish", "spin upright", ["hubSpin", "uSpinDay"]],
  ["lightbeam", "beam", ["hubSpin", "vBeam"]],
  ["glowshroom", "tint", ["hubTint"]],
  ["waterfall", "falls", ["vFallAcross", "uWindPhase"]],
  ["mist", "mist", ["uHubTime"]],
  ["dustdevil", "dust devil", ["vDust", "uHubTime"]],
  ["trafficlight", "signal", ["uHubTime"]],
  ["gorgeworks", "works", ["hubTurn", "uHubHour", "uHubMaterials"]],
  ["gorgeprop", "works", ["hubPart", "uHubHour"]],
  ["gorgehouse", "parts + grain", ["hubMaterial", "uHubMaterials"]],
  ["gorgemine", "mine", ["hubMine", "uHubMaterials"]],
  ["gorgesteam", "steam", ["hubPuff", "uWindStrength", "hubGlowAt"]],
];

/** A prop type's mesh on the node renderer's island (the TSL twins installed) */
function nodeMesh(materials: PropMaterials, type: string): InstancedMesh {
  const mesh = materials.mesh(type, 4);
  if (!mesh) {
    throw new Error(`no model for ${type}`);
  }
  mesh.count = 4;
  return mesh;
}

describe("the props' own patches in TSL (step 7a)", () => {
  let index: Texture;
  let materials: PropMaterials;
  beforeEach(() => {
    // (two glow textures, as on the island once loaded: two bindings)
    index = HUB_GLOW.uGlowIndex.value;
    HUB_GLOW.uGlowIndex.value = new Texture();
    setHubBiomeCount(ISLAND_BIOMES);
    setHubNodes(HUB_NODE_MATERIALS);
    materials = new PropMaterials();
    setHubNodes(null);
  });
  afterEach(() => {
    materials.dispose();
    HUB_GLOW.uGlowIndex.value = index;
    setHubNodes(null);
    setHubBiomeCount(15);
  });

  for (const [type, kind, names] of PATCHED) {
    for (const backend of BACKENDS) {
      it(`compiles ${type} (${kind}) in ${backend}, within the budget`, () => {
        setHubNodes(HUB_NODE_MATERIALS);
        const mesh = nodeMesh(materials, type);
        setHubNodes(null);
        const material = mesh.material as MeshBasicMaterial & {
          colorNode?: unknown;
          positionNode?: unknown;
        };
        // (lit by the TSL light, its patch's twin in the node slots)
        expect(material.colorNode).toBeTruthy();
        const compiled = compileObject(mesh, backend);
        const code = compiled.vertex + compiled.fragment;
        for (const name of names) {
          expect(code, `${type}: ${name}`).toContain(name);
        }
        expect(overBudget(compiled.budget)).toEqual([]);
        if (backend === "glsl") {
          // (WebGL 2 binds 16 vertex attributes at most: the instance's matrix
          // read once, whatever the hooks reading it)
          const locations = compiled.vertex.match(/layout\( location/g) ?? [];
          expect(locations.length, type).toBeLessThanOrEqual(16);
        }
      });
    }
  }

  it("moves the vertices of the moving props (their position's slot)", () => {
    setHubNodes(HUB_NODE_MATERIALS);
    for (const [type] of PATCHED) {
      const material = nodeMesh(materials, type).material as {
        positionNode?: unknown;
      };
      const still = ["glowshroom", "trafficlight"].includes(type);
      expect(!!material.positionNode, type).toBe(!still);
    }
    setHubNodes(null);
  });

  it("leaves the props plain while the TSL materials are not installed", () => {
    for (const [type] of PATCHED) {
      const material = nodeMesh(materials, type).material as {
        colorNode?: unknown;
        vertexColors: boolean;
        customProgramCacheKey(): string;
      };
      expect(material.colorNode, type).toBeUndefined();
      expect(material.vertexColors, type).toBe(true);
    }
  });
});
