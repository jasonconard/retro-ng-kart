import {
  Color,
  Vector4,
  MeshBasicMaterial,
  Vector3,
  WebGLProgramParametersWithUniforms,
} from "three";
import { SkyState } from "./time-of-day";

/**
 * The hub's light, shared by the ground, the roads, the props and the far island: each
 * facet is lit by the sun and the moon of the hour (its normal from the screen-space
 * derivatives of its position: the low-poly look, no normals stored), plus the ambient
 * light. The colors stored are the facets' own (albedo). A vertex whose red is above
 * 1.5 glows (red - 2: lamps, lava): never darkened, brighter at night.
 *
 * The weather's ground, per biome (the `hubBiome` vertex / instance attribute; none:
 * biome 0): wet facets are darker; a cover (snow, sand, ash, frost) lies on the facets
 * looking up, in patches growing with it (a threshold per facet).
 */

/** Added to the red of a glowing vertex (decoded by the shader) */
export const GLOW = 2;
/** The ground's biome slots in the shader; the last one: no weather (water, lava) */
export const HUB_BIOMES = 16;
export const NO_BIOME = HUB_BIOMES - 1;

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
    value: Array.from({ length: HUB_BIOMES }, () => new Vector4(1, 1, 1, 0)),
  },
  uHubWet: { value: new Float32Array(HUB_BIOMES) },
};

/** The weather's ground of a biome */
export function setHubGround(
  biome: number,
  wet: number,
  cover: number,
  color: Color
) {
  if (biome < NO_BIOME) {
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
    Object.assign(shader.uniforms, HUB_LIGHT);
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        `attribute float hubBiome;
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
        vHubBiome = hubBiome;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `varying vec3 vHubWorld;
        flat varying vec3 vHubFacet;
        flat varying float vHubBiome;
        uniform vec4 uHubCover[${HUB_BIOMES}];
        uniform float uHubWet[${HUB_BIOMES}];
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uMoonDir;
        uniform vec3 uMoonColor;
        uniform vec3 uAmbient;
        uniform float uNight;
        void main() {`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float hubGlow = step(1.5, diffuseColor.r);
        diffuseColor.r -= hubGlow * ${GLOW.toFixed(1)};
        vec3 hubNormal = normalize(cross(dFdx(vHubWorld), dFdy(vHubWorld)));
        int hubB = int(vHubBiome + 0.5);
        float hubDry = 1.0 - hubGlow;
        diffuseColor.rgb *= 1.0 - 0.32 * uHubWet[hubB] * hubDry;
        vec4 hubCover = uHubCover[hubB];
        float hubUp = smoothstep(0.35, 0.8, hubNormal.z);
        float hubPatch = fract(sin(dot(floor(vHubFacet.xy * 0.25), vec2(12.9898, 78.233))) * 43758.5453);
        float hubCovered = smoothstep(hubPatch - 0.08, hubPatch + 0.08, hubCover.a * (0.25 + hubUp));
        diffuseColor.rgb = mix(diffuseColor.rgb, hubCover.rgb, hubCovered * hubUp * hubDry);
        vec3 hubLight = uAmbient
          + uSunColor * max(dot(hubNormal, uSunDir), 0.0)
          + uMoonColor * max(dot(hubNormal, uMoonDir), 0.0);
        diffuseColor.rgb *= mix(hubLight, vec3(1.0 + 0.25 * uNight), hubGlow);`
      );
    extra?.patch(shader);
  };
  material.customProgramCacheKey = () => `hub-light${extra?.key ?? ""}`;
  return material;
}
