import { Color, Texture, Vector4 } from "three";
import {
  attribute,
  float,
  positionLocal,
  positionWorld,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Node } from "three/webgpu";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  HUB_GLOW,
  HUB_LIGHT,
  HUB_LOCAL_LIGHTS,
  hubBiomeSlots,
  setHubBiomeCount,
  setHubGround,
} from "../hub-light";
import { HUB_TRAMPLE } from "../hub-trample";
import { HUB_TIME, HUB_WIND } from "../hub-wind";
import {
  MAX_UBO_BYTES,
  hubFacetNormal,
  hubGlowDecode,
  hubIs,
  hubPitch,
  hubRoll,
  hubTsl,
  hubWindowColor,
  overBudget,
  std140Bytes,
} from ".";
import { TslBackend, compileTsl } from "./tsl-test-kit";

/** The island's biomes (island1: 20), its slots the GLSL's */
const ISLAND_BIOMES = 20;

/** A node's per-render update, as the node renderer runs it */
function runUpdate(node: unknown) {
  (node as { update: (frame: unknown) => void }).update({});
}

/** litByHub's whole fragment light, from a vertex color (the GLSL's order) */
function litGraph(): Node {
  const { fn } = hubTsl();
  const decoded = hubGlowDecode(attribute("color", "vec3") as never) as Node;
  const albedo = (decoded as Node<"vec4">).xyz;
  const glow = (decoded as Node<"vec4">).w;
  const world = positionWorld;
  return vec4(
    fn.hubLit(
      albedo,
      glow,
      world,
      hubFacetNormal(world) as Node<"vec3">,
      attribute("hubBiome", "float") as Node<"float">,
      float(0),
      float(0),
      float(1),
      float(0)
    ),
    1
  ) as Node;
}

/** The vertex helpers (wind, trample, windows, animals' turns) on a position */
function vertexGraph(): Node {
  const { fn } = hubTsl();
  const world = positionWorld;
  const wind = fn.hubWindOffset(world, float(1), float(3));
  const trample = fn.hubTrample(world.xy);
  const turned = hubRoll(
    hubPitch(positionLocal, float(0.3)) as Node<"vec3">,
    hubIs(float(2), float(2)) as Node<"float">
  ) as Node<"vec3">;
  const lamp = hubWindowColor(
    attribute("color", "vec3") as never,
    world.xy,
    hubTsl().uniforms.light.uNight
  ) as Node<"vec3">;
  return turned
    .add(vec3(wind.add(trample), 0))
    .add(lamp.mul(0.000_001))
    .add(vec3(fn.hubWindGust(vec2(world.xy)), 0, 0)) as Node;
}

describe("the island's TSL uniforms", () => {
  afterEach(() => setHubBiomeCount(15));

  it("hold the GLSL uniforms' own objects (no copy, no lag)", () => {
    const { light, glow, wind, trample } = hubTsl().uniforms;
    expect((light.uSunDir as unknown as { value: unknown }).value).toBe(
      HUB_LIGHT.uSunDir.value
    );
    expect((light.uAmbient as unknown as { value: unknown }).value).toBe(
      HUB_LIGHT.uAmbient.value
    );
    expect((glow.uGlowGrid as unknown as { value: unknown }).value).toBe(
      HUB_GLOW.uGlowGrid.value
    );
    expect((wind.uWindDir as unknown as { value: unknown }).value).toBe(
      HUB_WIND.uWindDir.value
    );
    expect(light.uHubCover.array).toBe(HUB_LIGHT.uHubCover.value);
    expect(light.uLocalLights.array).toBe(HUB_LIGHT.uLocalLights.value);
    expect(trample.uTrample.array).toBe(HUB_TRAMPLE.uTrample.value);
  });

  it("read the numbers back each render", () => {
    const { light, wind, time, trample } = hubTsl().uniforms;
    HUB_LIGHT.uNight.value = 0.7;
    HUB_WIND.uWindStrength.value = 1.2;
    HUB_TIME.uHubTime.value = 42;
    HUB_TIME.uHubHour.value = 21.5;
    HUB_TRAMPLE.uTrampleCount.value = 5;
    const read = (node: unknown) => {
      runUpdate(node);
      return (node as { value: number }).value;
    };
    expect(read(light.uNight)).toBe(0.7);
    expect(read(wind.uWindStrength)).toBe(1.2);
    expect(read(time.uHubTime)).toBe(42);
    expect(read(time.uHubHour)).toBe(21.5);
    expect(read(trample.uTrampleCount)).toBe(5);
    HUB_LIGHT.uNight.value = 0;
  });

  it("pack the wetness four to a vector, as the GLSL", () => {
    setHubBiomeCount(ISLAND_BIOMES);
    const { light } = hubTsl().uniforms;
    // (built first: a uniform array's buffer is made by its material's build)
    compileTsl({ color: litGraph() });
    setHubGround(5, 0.8, 0.3, new Color(1, 0, 0));
    runUpdate(light.uHubBiome);
    const vectors = light.uHubBiome.array as Vector4[];
    // (the wetness, then the palette a vector per slot: hub-light.ts biomeValues)
    expect(vectors).toHaveLength(
      Math.ceil(hubBiomeSlots() / 4) + hubBiomeSlots()
    );
    expect(vectors[1].y).toBeCloseTo(0.8);
    // (the cover: the same Vector4, set in place)
    expect((light.uHubCover.array as Vector4[])[5].w).toBeCloseTo(0.3);
  });

  it("follow a texture replaced (the glow's image loaded)", () => {
    const old = HUB_GLOW.uGlowMap.value;
    const node = hubTsl().uniforms.glow.uGlowMap(vec2(0, 0));
    const loaded = new Texture();
    HUB_GLOW.uGlowMap.value = loaded;
    runUpdate(node);
    expect(node.value).toBe(loaded);
    HUB_GLOW.uGlowMap.value = old;
  });

  it("are built again for another island's biome slots", () => {
    setHubBiomeCount(ISLAND_BIOMES);
    const first = hubTsl();
    expect(hubTsl()).toBe(first);
    setHubBiomeCount(ISLAND_BIOMES + 3);
    const next = hubTsl();
    expect(next).not.toBe(first);
    expect(next.uniforms.light.uHubCover.array).toHaveLength(ISLAND_BIOMES + 4);
  });
});

describe("the island's TSL functions", () => {
  // (two different glow textures, as on the island: one placeholder for both before
  // it is loaded, a single binding then)
  let index: Texture;
  beforeEach(() => {
    index = HUB_GLOW.uGlowIndex.value;
    HUB_GLOW.uGlowIndex.value = new Texture();
  });
  afterEach(() => {
    HUB_GLOW.uGlowIndex.value = index;
    setHubBiomeCount(15);
  });

  for (const backend of ["glsl", "wgsl"] as TslBackend[]) {
    it(`compile litByHub's light to ${backend} (no GPU)`, () => {
      setHubBiomeCount(ISLAND_BIOMES);
      const { fragment } = compileTsl({ color: litGraph() }, backend);
      for (const name of [
        "hubLit",
        "hubGlowAt",
        "hubHeadlit",
        "hubHeadlight",
        "hubBeam",
        "hubUnder",
        "hubCrater",
        "hubLocalLight",
        "hubWetAt",
        "hubPalette",
        "hubBiomeSlot",
        "hubCoverNoise",
        "hubCoverHash",
        "hubGlowDecode",
      ]) {
        expect(fragment, name).toContain(name);
      }
      for (const name of [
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
        "uStyle",
        "uGlowGrid",
        "uGlowAtlas",
        ...(backend === "wgsl" ? ["uGlowWords"] : ["uGlowMap", "uGlowIndex"]),
      ]) {
        expect(fragment, name).toContain(name);
      }
      // (the uniform arrays: each its own buffer, named in WGSL only)
      const slots = hubBiomeSlots();
      const arrays =
        backend === "wgsl"
          ? ["uHubCover", "uHubBiome", "uLocalLights"]
          : [
              `[${slots}]`,
              `[${Math.ceil(slots / 4) + slots}]`,
              `[${HUB_LOCAL_LIGHTS}]`,
            ];
      for (const name of arrays) {
        expect(fragment, name).toContain(name);
      }
    });

    it(`compile the vertex helpers to ${backend} (no GPU)`, () => {
      const { vertex } = compileTsl({ position: vertexGraph() }, backend);
      for (const name of [
        "hubWindOffset",
        "hubWindGust",
        "hubWindNoise",
        "hubWindHash",
        "hubTrample",
        "hubWindowColor",
        "hubPitch",
        "hubRoll",
        "hubIs",
        "uWindDir",
        "uWindStrength",
        "uWindPhase",
        "uWindTravel",
        "uTrampleCount",
        "uTrampleBox",
      ]) {
        expect(vertex, name).toContain(name);
      }
    });
  }

  it("keep litByHub's light within a phone's node budget", () => {
    setHubBiomeCount(ISLAND_BIOMES);
    for (const backend of ["glsl", "wgsl"] as TslBackend[]) {
      const { budget } = compileTsl({ color: litGraph() }, backend);
      expect(overBudget(budget), backend).toEqual([]);
      // (the glow's two textures; none in WebGPU: hub-buffers.ts)
      expect(budget.textures, backend).toBe(backend === "wgsl" ? 0 : 2);
    }
  });
});

describe("the node budget", () => {
  it("lays uniforms out as std140", () => {
    expect(std140Bytes([{ type: "float" }])).toBe(16);
    expect(std140Bytes([{ type: "vec3" }, { type: "float" }])).toBe(16);
    expect(std140Bytes([{ type: "float" }, { type: "vec3" }])).toBe(32);
    expect(std140Bytes([{ type: "vec4", count: 21 }])).toBe(336);
    expect(std140Bytes([{ type: "float", count: 3 }])).toBe(48);
  });

  it("tells what goes over", () => {
    expect(
      overBudget({
        textures: 17,
        ubos: [{ name: "big", bytes: MAX_UBO_BYTES + 16 }],
        uboBytes: MAX_UBO_BYTES + 16,
      })
    ).toHaveLength(2);
  });
});
