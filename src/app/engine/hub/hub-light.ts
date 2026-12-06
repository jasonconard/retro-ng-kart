import {
  Color,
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
 */

/** Added to the red of a glowing vertex (decoded by the shader) */
export const GLOW = 2;

export const HUB_LIGHT = {
  uSunDir: { value: new Vector3(0, -0.5, 0.8).normalize() },
  uSunColor: { value: new Color(0.62, 0.6, 0.54) },
  uMoonDir: { value: new Vector3(0, 0.3, -1).normalize() },
  uMoonColor: { value: new Color(0, 0, 0) },
  uAmbient: { value: new Color(0.55, 0.56, 0.6) },
  /** 0..1: the night (the glowing parts shine brighter) */
  uNight: { value: 0 },
};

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
      .replace("void main() {", "varying vec3 vHubWorld;\nvoid main() {")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 hubWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          hubWorld = instanceMatrix * hubWorld;
        #endif
        vHubWorld = (modelMatrix * hubWorld).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `varying vec3 vHubWorld;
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
