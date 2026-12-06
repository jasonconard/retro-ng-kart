import {
  DataTexture,
  LinearMipmapLinearFilter,
  NearestFilter,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector4,
  WebGLProgramParametersWithUniforms,
} from "three";
import { IslandDecal } from "./island";

/**
 * The circuits' own ground painted on the island (tools/hub/circuits.py: the circuit's
 * map, its baked light taken out, turned as the circuit): over the ground, the road
 * ribbons and the far island, in its square, fading into the island's ground at its
 * sides. Its water and lava are transparent (the island draws them). The hub's light,
 * weather (wet, snow, sand) and grass go on top.
 */

/** At most this many decals (a sampler each) */
const MAX_DECALS = 2;

const EMPTY = new DataTexture(new Uint8Array(4), 1, 1);
EMPTY.needsUpdate = true;

export const HUB_DECALS = {
  uDecalMaps: { value: [EMPTY, EMPTY] as Texture[] },
  /** x, y (map px: its top-left corner), size (px), fade (px) */
  uDecalRects: { value: [new Vector4(), new Vector4()] },
};

let count = 0;

/**
 * The island's decals: set before the ground's materials are made (the count is in
 * their shader); their images load in the background (nothing drawn until then)
 */
export function setHubDecals(base: string, decals: IslandDecal[] = []) {
  count = Math.min(MAX_DECALS, decals.length);
  const loader = new TextureLoader();
  decals.slice(0, MAX_DECALS).forEach((decal, k) => {
    HUB_DECALS.uDecalRects.value[k].set(
      decal.x,
      decal.y,
      decal.size,
      decal.fade
    );
    loader.load(`${base}${decal.image}`, (texture) => {
      texture.colorSpace = SRGBColorSpace;
      // (pixel art: sharp up close, smooth far away)
      texture.magFilter = NearestFilter;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.anisotropy = 4;
      texture.flipY = false;
      texture.needsUpdate = true;
      HUB_DECALS.uDecalMaps.value[k] = texture;
    });
  });
}

export function disposeHubDecals() {
  HUB_DECALS.uDecalMaps.value.forEach((texture, k) => {
    if (texture !== EMPTY) {
      texture.dispose();
      HUB_DECALS.uDecalMaps.value[k] = EMPTY;
    }
  });
  count = 0;
}

/** The decals' cache key part (their count is compiled in) */
export function hubDecalsKey(): string {
  return count ? `-decals${count}` : "";
}

/** Paints the decals over a ground material's albedo (after the ground's texture) */
export function decalPatch(shader: WebGLProgramParametersWithUniforms) {
  if (!count) {
    return;
  }
  Object.assign(shader.uniforms, HUB_DECALS);
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "void main() {",
      `uniform sampler2D uDecalMaps[${MAX_DECALS}];
uniform vec4 uDecalRects[${MAX_DECALS}];
void main() {`
    )
    .replace(
      "// HUB_ALBEDO",
      `{
  for (int dK = 0; dK < ${count}; dK++) {
    vec4 dR = uDecalRects[dK];
    vec2 dUv = (vec2(vHubWorld.x, -vHubWorld.y) - dR.xy) / dR.z;
    if (dUv.x < 0.0 || dUv.y < 0.0 || dUv.x > 1.0 || dUv.y > 1.0) continue;
    vec4 dC = dK == 0 ? texture2D(uDecalMaps[0], dUv) : texture2D(uDecalMaps[${MAX_DECALS - 1}], dUv);
    vec2 dEdge = min(dUv, 1.0 - dUv) * dR.z;
    // (not on the glowing lava: the island draws it)
    float dK2 = smoothstep(0.0, dR.w, min(dEdge.x, dEdge.y)) * dC.a * (1.0 - hubGlow);
    diffuseColor.rgb = mix(diffuseColor.rgb, dC.rgb, dK2);
    hubDetail = mix(hubDetail, 1.0, dK2);
  }
}
// HUB_ALBEDO`
    );
}
