import type { Node, TextureNode, UniformArrayNode } from "three/webgpu";
import { HUB_GLOW, HUB_LIGHT, hubBiomeSlots } from "../hub-light";
import { HUB_MIST } from "../hub-mist";
import { HUB_SHADOW_MAP } from "../hub-shadow-map";
import { HUB_STYLE } from "../hub-style";
import { HUB_TRAMPLE } from "../hub-trample";
import { HUB_TIME, HUB_WIND } from "../hub-wind";
import {
  type TextureRead,
  followTexture,
  followUniform,
  followWords,
  packedArray,
  sharedArray,
  sharedUniform,
} from "./tsl-bind";

/*
 * The island's shared uniforms as TSL nodes, fed by the very values the island's
 * modules set (tsl-bind.ts):
 * HUB_LIGHT (the sun, the moon, the ambient, the night, the weather's ground per
 * biome, the headlights, the local lights, the underground, the crater), HUB_GLOW, HUB_WIND,
 * HUB_TIME, HUB_TRAMPLE. Each uniform keeps its name (the generated shaders
 * read alike, the tests look them up).
 *
 * Built once per biome slot count (hubTsl(): the arrays' sizes are compiled in), on
 * demand (the island's start).
 */

export interface HubLightNodes {
  uSunDir: Node;
  uSunColor: Node;
  uMoonDir: Node;
  uMoonColor: Node;
  uAmbient: Node;
  uNight: Node<"float">;
  /** Per biome slot: the cover's color (rgb), its amount (a) */
  uHubCover: UniformArrayNode<"vec4">;
  /**
   * The floats per biome, four slots a vector, in blocks (hub-light.ts
   * biomeValues): the wetness (hubWetAt), the drawn style's palette (hubPalette)
   */
  uHubBiome: UniformArrayNode<"vec4">;
  uHeadPos: Node;
  uHeadDir: Node;
  uHeadSide: Node;
  uLocalLights: UniformArrayNode<"vec4">;
  uLocalOn: Node;
  uUnderBox: Node;
  uUnderZ: Node;
  uCraterBox: Node;
  uCraterZ: Node;
  uCraterLight: Node;
}

export interface HubGlowNodes {
  /** The glow's image sampled at uv */
  uGlowMap: (uv: Node) => TextureNode;
  /** Its tiles' index sampled at uv */
  uGlowIndex: (uv: Node) => TextureNode;
  /** Les deux en un tampon (WebGPU) */
  uGlowWords: ReturnType<typeof followWords>;
  uGlowGrid: Node;
  uGlowAtlas: Node;
}

export interface HubWindNodes {
  uWindDir: Node;
  uWindStrength: Node<"float">;
  uWindPhase: Node<"float">;
  uWindTravel: Node<"float">;
}

export interface HubTimeNodes {
  uHubTime: Node<"float">;
  uHubHour: Node<"float">;
}

export interface HubTrampleNodes {
  uTrample: UniformArrayNode<"vec4">;
  uTrampleCount: Node<"float">;
  uTrampleBox: Node;
}

/** The mist's (hub-mist.ts HUB_MIST) */
export interface HubMistNodes {
  uMist: Node;
  uMistColor: Node;
  uMistDrift: Node;
}

/** Le masque des ombres au sol (hub-shadow-map.ts HUB_SHADOW_MAP) */
export interface HubShadowNodes {
  /** L'image lue en uv (niveau 0 : au sommet comme au pixel) */
  uShadowMap: (uv: Node, read?: TextureRead) => TextureNode;
  /** La même en tampon (WebGPU) */
  uShadowWords: ReturnType<typeof followWords>;
  uShadowMapBox: Node;
  uShadowMapFade: Node;
  uShadowMapLight: Node;
}

export interface HubUniformNodes {
  /** The biome slots these were built for (the island's biomes + 1) */
  slots: number;
  light: HubLightNodes;
  glow: HubGlowNodes;
  wind: HubWindNodes;
  time: HubTimeNodes;
  trample: HubTrampleNodes;
  mist: HubMistNodes;
  /** Le style dessiné (hub-style.ts : la teinte des ombres, allumé ou non) */
  style: { uStyle: Node<"vec4"> };
  /** Les ombres au sol (hub-shadow-map.ts) */
  shadow: HubShadowNodes;
}

/** The nodes of the shared uniforms, for the biome slots now (no cache) */
export function buildHubUniforms(): HubUniformNodes {
  const L = HUB_LIGHT;
  return {
    slots: hubBiomeSlots(),
    light: {
      uSunDir: sharedUniform("uSunDir", L.uSunDir),
      uSunColor: sharedUniform("uSunColor", L.uSunColor),
      uMoonDir: sharedUniform("uMoonDir", L.uMoonDir),
      uMoonColor: sharedUniform("uMoonColor", L.uMoonColor),
      uAmbient: sharedUniform("uAmbient", L.uAmbient),
      uNight: followUniform("uNight", L.uNight),
      uHubCover: sharedArray("uHubCover", L.uHubCover),
      uHubBiome: packedArray("uHubBiome", L.uHubBiome),
      uHeadPos: sharedUniform("uHeadPos", L.uHeadPos),
      uHeadDir: sharedUniform("uHeadDir", L.uHeadDir),
      uHeadSide: sharedUniform("uHeadSide", L.uHeadSide),
      uLocalLights: sharedArray("uLocalLights", L.uLocalLights),
      uLocalOn: sharedUniform("uLocalOn", L.uLocalOn),
      uUnderBox: sharedUniform("uUnderBox", L.uUnderBox),
      uUnderZ: sharedUniform("uUnderZ", L.uUnderZ),
      uCraterBox: sharedUniform("uCraterBox", L.uCraterBox),
      uCraterZ: sharedUniform("uCraterZ", L.uCraterZ),
      uCraterLight: sharedUniform("uCraterLight", L.uCraterLight),
    },
    glow: {
      uGlowMap: followTexture("uGlowMap", HUB_GLOW.uGlowMap),
      uGlowIndex: followTexture("uGlowIndex", HUB_GLOW.uGlowIndex),
      uGlowWords: followWords("uGlowWords", HUB_GLOW.uGlowWords),
      uGlowGrid: sharedUniform("uGlowGrid", HUB_GLOW.uGlowGrid),
      uGlowAtlas: sharedUniform("uGlowAtlas", HUB_GLOW.uGlowAtlas),
    },
    wind: {
      uWindDir: sharedUniform("uWindDir", HUB_WIND.uWindDir),
      uWindStrength: followUniform("uWindStrength", HUB_WIND.uWindStrength),
      uWindPhase: followUniform("uWindPhase", HUB_WIND.uWindPhase),
      uWindTravel: followUniform("uWindTravel", HUB_WIND.uWindTravel),
    },
    time: {
      uHubTime: followUniform("uHubTime", HUB_TIME.uHubTime),
      uHubHour: followUniform("uHubHour", HUB_TIME.uHubHour),
    },
    trample: {
      uTrample: sharedArray("uTrample", HUB_TRAMPLE.uTrample),
      uTrampleCount: followUniform("uTrampleCount", HUB_TRAMPLE.uTrampleCount),
      uTrampleBox: sharedUniform("uTrampleBox", HUB_TRAMPLE.uTrampleBox),
    },
    mist: {
      uMist: sharedUniform("uMist", HUB_MIST.uMist),
      uMistColor: sharedUniform("uMistColor", HUB_MIST.uMistColor),
      uMistDrift: sharedUniform("uMistDrift", HUB_MIST.uMistDrift),
    },
    style: {
      uStyle: sharedUniform("uStyle", HUB_STYLE.uStyle) as Node<"vec4">,
    },
    shadow: {
      uShadowMap: followTexture("uShadowMap", HUB_SHADOW_MAP.uShadowMap),
      uShadowWords: followWords("uShadowWords", HUB_SHADOW_MAP.uShadowWords),
      uShadowMapBox: sharedUniform(
        "uShadowMapBox",
        HUB_SHADOW_MAP.uShadowMapBox
      ),
      uShadowMapFade: sharedUniform(
        "uShadowMapFade",
        HUB_SHADOW_MAP.uShadowMapFade
      ),
      uShadowMapLight: sharedUniform(
        "uShadowMapLight",
        HUB_SHADOW_MAP.uShadowMapLight
      ),
    },
  };
}

let built: HubUniformNodes | null = null;
let builtCover: unknown = null;

/**
 * The shared uniforms' nodes, built again when the biome slots changed (another
 * island: setHubBiomeCount, before the materials compile)
 */
export function hubUniforms(): HubUniformNodes {
  if (
    !built ||
    built.slots !== hubBiomeSlots() ||
    builtCover !== HUB_LIGHT.uHubCover.value
  ) {
    built = buildHubUniforms();
    builtCover = HUB_LIGHT.uHubCover.value;
  }
  return built;
}
