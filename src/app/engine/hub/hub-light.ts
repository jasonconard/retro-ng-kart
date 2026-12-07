import {
  Color,
  DataTexture,
  LinearFilter,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector4,
  MeshBasicMaterial,
  Vector3,
  WebGLProgramParametersWithUniforms,
} from "three";
import type { IslandGlow } from "./island";
import { SkyState } from "./time-of-day";

/**
 * The hub's light, shared by the ground, the roads, the props and the far island: each
 * facet is lit by the sun and the moon of the hour (its normal from the screen-space
 * derivatives of its position: the low-poly look, no normals stored), plus the ambient
 * light. The colors stored are the facets' own (albedo). A vertex whose red is above
 * 1.5 glows (red - 2: lamps, lava): never darkened, brighter at night. A vertex whose
 * red is above LAMP - 0.5 is a window lit at night (`LAMP + 2 × id + red`, its day
 * color kept): its day color by day; at dusk each window (its id, its prop's foot)
 * lights up at its own moment in a warm glow, or stays dark (decoded per vertex in the
 * vertex shader: no cost per pixel).
 *
 * The weather's ground, per biome (the `hubBiome` vertex / instance attribute: the
 * island's biome index; NO_BIOME: none): wet facets are darker; a cover (snow, sand,
 * ash, frost) lies on the facets looking up, in patches growing with it (a threshold
 * per facet).
 *
 * Hooks for the `extra.patch` of a material (replace the comment with code):
 * - vertex `// HUB_VERTEX`: after the world position (vHubWorld; `transformed` already
 *   projected: move gl_Position too if a vertex is displaced);
 * - fragment `// HUB_ALBEDO`: the albedo (diffuseColor.rgb, the glow decoded, before the
 *   weather's ground and the light), vHubWorld, vHubFacet, vHubBiome readable;
 *   `hubBiomeAt` (the biome whose weather the fragment gets) writable.
 */

/** Added to the red of a glowing vertex (decoded by the shader) */
export const GLOW = 2;
/**
 * Added to the red of a window lit at night, with 2 × its id (0..LAMP_IDS - 1: the
 * windows of a prop lighting up apart; decoded by the vertex shader)
 */
export const LAMP = 4;
/** The window ids told apart */
export const LAMP_IDS = 16;

/**
 * GLSL (vertex, after `color_vertex`): a window lit at night decoded. About a third of
 * them stay dark all night; the others light up one by one as the night falls (uNight
 * 0.05 to 0.75: ~18:45 to 19:30, out again at dawn), each its own warm shade, glowing
 */
const LAMP_VERTEX = /* glsl */ `
  #ifdef USE_COLOR
  if (color.r > ${(LAMP - 0.5).toFixed(1)}) {
    float hubLampId = floor((color.r - ${LAMP.toFixed(1)}) * 0.5);
    vec3 hubDay = vec3(color.r - ${LAMP.toFixed(1)} - 2.0 * hubLampId, color.g, color.b);
    #ifdef USE_INSTANCING
      vec4 hubLampFoot = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    #else
      vec4 hubLampFoot = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    #endif
    vec3 hubLampP = fract(vec3(floor(hubLampFoot.xy * 0.25), hubLampId * 7.31) * 0.1031);
    hubLampP += dot(hubLampP, hubLampP.yzx + 33.33);
    float hubLampSeed = fract((hubLampP.x + hubLampP.y) * hubLampP.z);
    float hubLampOn = step(hubLampSeed, 0.66) * step(0.05 + hubLampSeed * 1.05, uNight);
    vec3 hubWarm = mix(
      vec3(1.0, 0.6, 0.24),
      vec3(1.0, 0.8, 0.46),
      fract(hubLampSeed * 9.7)
    );
    vColor.rgb = hubLampOn > 0.5 ? hubWarm + vec3(${GLOW.toFixed(1)}, 0.0, 0.0) : hubDay;
  }
  #endif`;
/**
 * The ground's biome slots in the shaders: the island's biomes, then one without
 * weather (water, lava: NO_BIOME and beyond fall in it). Sized to the island
 * (setHubBiomeCount, before the materials compile): every slot costs a uniform vector
 * per array, and the phones have few (keep the island under ~30 biomes)
 */
let biomeSlots = 16;

/** The biome slots in the shaders now (the island's biomes + 1) */
export function hubBiomeSlots(): number {
  return biomeSlots;
}

/** The shader's slot of a biome index (a GLSL float expression; NO_BIOME: the last) */
export function hubBiomeSlotGlsl(biome: string): string {
  return `int(min(${biome}, ${(biomeSlots - 1).toFixed(1)}) + 0.5)`;
}

/** GLSL: 1.0 for a biome with weather (not NO_BIOME, not the last slot), else 0.0 */
export function hubHasBiomeGlsl(biome: string): string {
  return `step(${biome}, ${(biomeSlots - 1.5).toFixed(1)})`;
}

export const HUB_LIGHT = {
  uSunDir: { value: new Vector3(0, -0.5, 0.8).normalize() },
  uSunColor: { value: new Color(0.62, 0.6, 0.54) },
  uMoonDir: { value: new Vector3(0, 0.3, -1).normalize() },
  uMoonColor: { value: new Color(0, 0, 0) },
  uAmbient: { value: new Color(0.55, 0.56, 0.6) },
  /** 0..1: the night (the glowing parts shine brighter) */
  uNight: { value: 0 },
  /** Per biome: the cover's color (rgb) and amount (a), the wetness */
  uHubCover: {
    value: Array.from({ length: biomeSlots }, () => new Vector4(1, 1, 1, 0)),
  },
  uHubWet: { value: new Float32Array(biomeSlots) },
};

/** Sizes the biome slots to the island's biomes (the same count: kept) */
export function setHubBiomeCount(count: number) {
  const slots = count + 1;
  if (slots === biomeSlots) {
    return;
  }
  biomeSlots = slots;
  HUB_LIGHT.uHubCover.value = Array.from(
    { length: slots },
    () => new Vector4(1, 1, 1, 0)
  );
  HUB_LIGHT.uHubWet.value = new Float32Array(slots);
}

const NO_GLOW = new DataTexture(new Uint8Array(4), 1, 1);
NO_GLOW.needsUpdate = true;
/** The glow map's boxes at most (island.json `glow.boxes`; each one a test per
 * fragment: 8 at most) */
export const HUB_GLOW_BOXES = 8;
/** A box nowhere (no light) */
const NO_GLOW_BOX = new Vector4(-1e7, -1e7, 1, 1);

/**
 * The light the glowing mushrooms, the crystals, the swamp's glowing reeds, Forêt
 * Potage's fire, Circuit Tina's floodlights, Toit Néon's neon, Valhalla's braziers and
 * Visite Urbaine's strings of lights cast around them
 * (tools/hub/island1_map.py glow_atlas: their colors splashed on a map, a pixel per
 * cell, the zones stacked in one image): added to every facet's light, soft by day,
 * strong at night (the forest seen by its own light)
 */
export const HUB_GLOW = {
  uGlowMap: { value: NO_GLOW as Texture },
  /** Per box: its top-left corner, its size (map px; none: far away) */
  uGlowRect: {
    value: Array.from({ length: HUB_GLOW_BOXES }, () => NO_GLOW_BOX.clone()),
  },
  /** Per box: its place in the image (u, v, width, height) */
  uGlowUv: {
    value: Array.from(
      { length: HUB_GLOW_BOXES },
      () => new Vector4(0, 0, 1, 1)
    ),
  },
};

/**
 * The glow's light in a shader: its uniforms, `vec3 hubGlowAt(vec3 world)`. The image
 * holds the boxes' lights stacked (the glowing mushrooms', the crystal waste's, the
 * swamp's, Forêt Potage's fire, Circuit Tina's floodlights, Toit Néon's tower's neon,
 * Valhalla's braziers, Visite Urbaine's squares)
 */
export const HUB_GLOW_GLSL = /* glsl */ `
uniform sampler2D uGlowMap;
uniform vec4 uGlowRect[${HUB_GLOW_BOXES}];
uniform vec4 uGlowUv[${HUB_GLOW_BOXES}];
vec3 hubGlowAt(vec3 world, float night) {
  vec2 p = vec2(world.x, -world.y);
  for (int i = 0; i < ${HUB_GLOW_BOXES}; i++) {
    vec2 uv = (p - uGlowRect[i].xy) / uGlowRect[i].zw;
    if (uv.x >= 0.0 && uv.y >= 0.0 && uv.x <= 1.0 && uv.y <= 1.0) {
      return texture2D(uGlowMap, uGlowUv[i].xy + uv * uGlowUv[i].zw).rgb
        * (0.2 + 0.95 * night);
    }
  }
  return vec3(0.0);
}`;

/** The island's glow map (its image, its boxes in map px and in the image) */
export function setHubGlow(base: string, glow?: IslandGlow) {
  disposeHubGlow();
  HUB_GLOW.uGlowRect.value.forEach((rect, i) => {
    const box = glow?.boxes?.[i];
    rect.copy(NO_GLOW_BOX);
    if (box) {
      rect.set(box.x, box.y, box.width, box.height);
      HUB_GLOW.uGlowUv.value[i].fromArray(box.uv);
    }
  });
  if (!glow) {
    return;
  }
  new TextureLoader().load(`${base}${glow.image}`, (texture) => {
    texture.colorSpace = SRGBColorSpace;
    texture.magFilter = LinearFilter;
    texture.flipY = false;
    texture.needsUpdate = true;
    HUB_GLOW.uGlowMap.value = texture;
  });
}

export function disposeHubGlow() {
  if (HUB_GLOW.uGlowMap.value !== NO_GLOW) {
    HUB_GLOW.uGlowMap.value.dispose();
    HUB_GLOW.uGlowMap.value = NO_GLOW;
  }
}

/** The weather's ground of a biome */
export function setHubGround(
  biome: number,
  wet: number,
  cover: number,
  color: Color
) {
  if (biome < biomeSlots - 1) {
    HUB_LIGHT.uHubWet.value[biome] = wet;
    HUB_LIGHT.uHubCover.value[biome].set(color.r, color.g, color.b, cover);
  }
}

/** The light of the hour (from the sky's state) */
export function setHubLight(sky: SkyState) {
  HUB_LIGHT.uSunDir.value.copy(sky.sunDir);
  HUB_LIGHT.uSunColor.value.copy(sky.sun);
  HUB_LIGHT.uMoonDir.value.copy(sky.moonDir);
  HUB_LIGHT.uMoonColor.value.copy(sky.moon);
  HUB_LIGHT.uAmbient.value.copy(sky.ambient);
  HUB_LIGHT.uNight.value = sky.night;
}

/** Lights a vertex-colored basic material (instanced or not) with the hub's light */
export function litByHub<T extends MeshBasicMaterial>(
  material: T,
  /** Another change to the shader, and its cache key */
  extra?: {
    key: string;
    patch: (shader: WebGLProgramParametersWithUniforms) => void;
  }
): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, HUB_LIGHT, HUB_GLOW);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>${LAMP_VERTEX}`
      )
      .replace(
        "void main() {",
        `attribute float hubBiome;
        uniform float uNight;
        varying vec3 vHubWorld;
        flat varying vec3 vHubFacet;
        flat varying float vHubBiome;
        void main() {`
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 hubWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          hubWorld = instanceMatrix * hubWorld;
        #endif
        vHubWorld = (modelMatrix * hubWorld).xyz;
        vHubFacet = vHubWorld;
        vHubBiome = hubBiome;
        // HUB_VERTEX`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `varying vec3 vHubWorld;
        flat varying vec3 vHubFacet;
        flat varying float vHubBiome;
        uniform vec4 uHubCover[${biomeSlots}];
        uniform float uHubWet[${biomeSlots}];
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uMoonDir;
        uniform vec3 uMoonColor;
        uniform vec3 uAmbient;
        uniform float uNight;
        ${HUB_GLOW_GLSL}
        float hubCoverHash(vec2 p) {
          return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
        }
        float hubCoverNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hubCoverHash(i), hubCoverHash(i + vec2(1.0, 0.0)), f.x),
            mix(hubCoverHash(i + vec2(0.0, 1.0)), hubCoverHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        void main() {`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float hubGlow = step(1.5, diffuseColor.r);
        diffuseColor.r -= hubGlow * ${GLOW.toFixed(1)};
        // (the ground's texture as a brightness factor: kept under a cover)
        float hubDetail = 1.0;
        // (the fragment's biome for the weather: the ground's joins change it)
        float hubBiomeAt = vHubBiome;
        // HUB_ALBEDO
        vec3 hubNormal = normalize(cross(dFdx(vHubWorld), dFdy(vHubWorld)));
        int hubB = ${hubBiomeSlotGlsl("hubBiomeAt")};
        float hubDry = 1.0 - hubGlow;
        diffuseColor.rgb *= 1.0 - 0.32 * uHubWet[hubB] * hubDry;
        vec4 hubCover = uHubCover[hubB];
        float hubUp = smoothstep(0.3, 0.85, hubNormal.z);
        // (in soft patches growing with the cover, the ground's texture showing through)
        float hubPatch = hubCoverNoise(vHubWorld.xy * (1.0 / 140.0)) * 0.65
          + hubCoverNoise(vHubWorld.xy * (1.0 / 37.0) + 11.0) * 0.35;
        float hubCovered = smoothstep(hubPatch - 0.12, hubPatch + 0.12, hubCover.a * (0.25 + hubUp));
        diffuseColor.rgb = mix(
          diffuseColor.rgb,
          hubCover.rgb * hubDetail,
          hubCovered * hubUp * hubDry
        );
        vec3 hubLight = uAmbient
          + uSunColor * max(dot(hubNormal, uSunDir), 0.0)
          + uMoonColor * max(dot(hubNormal, uMoonDir), 0.0)
          + hubGlowAt(vHubWorld, uNight);
        diffuseColor.rgb *= mix(hubLight, vec3(1.0 + 0.25 * uNight), hubGlow);`
      );
    extra?.patch(shader);
  };
  material.customProgramCacheKey = () =>
    `hub-light${biomeSlots}${extra?.key ?? ""}`;
  return material;
}
