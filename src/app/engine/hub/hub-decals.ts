import {
  DataTexture,
  LinearMipmapLinearFilter,
  NearestFilter,
  NoColorSpace,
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
 * sides. Its water and lava are transparent (the island draws them). The farms' fields
 * too (tools/hub/farms.py: their crops' rows, transparent outside the plots), and the
 * village's footpaths and vegetable patches (tools/hub/gardens.py), the city's
 * streets, sidewalks and zebra crossings (tools/hub/city_streets.py). The hub's light,
 * weather (wet, snow, sand) and grass go on top, but no wild grass grows on a `bare`
 * decal (the fields, the paths: hubDecalBare reads its alpha, kept on the CPU at
 * MASK_PX map px a texel, MASK_TEXELS a side at most, for hub-grass.ts). Under a
 * `soft` decal (the fields, the paths, the streets: flat paint) the facets' light is
 * softened (hubSoft, hub-light.ts: their normal bent up, as much as the decal covers),
 * so the facets' checkerboard does not drown the crops' rows; the circuits' grounds
 * and the rest of the island keep their facets.
 */

/**
 * At most this many decals (a sampler each; only those the island has are compiled in,
 * each a square test, its texture read inside it only). The ground's fragment shader
 * reads 2 other textures (uHubGroundNoise, uGlowMap; its materials have no map, no
 * shadow map): at most 10 texture units with 8 decals, within the 16 every WebGL 2
 * device has (MAX_TEXTURE_IMAGE_UNITS, the spec's minimum: three.js 0.187 draws with
 * WebGL 2 only). The island has 7: its 3 circuits, its 2 fields' groups, its village's
 * paths, its city's streets (one left).
 */
const MAX_DECALS = 8;

const EMPTY = new DataTexture(new Uint8Array(4), 1, 1);
EMPTY.needsUpdate = true;

export const HUB_DECALS = {
  uDecalMaps: {
    value: Array.from({ length: MAX_DECALS }, () => EMPTY) as Texture[],
  },
  /** x, y (map px: its top-left corner), size (px), fade (px) */
  uDecalRects: {
    value: Array.from({ length: MAX_DECALS }, () => new Vector4()),
  },
};

let count = 0;
/** The `soft` decals (by index: compiled in) */
let soft: boolean[] = [];

/**
 * A bare decal's alpha on the CPU: a texel every MASK_PX map px (the paths are ~13 px
 * wide), at least MASK_MIN, at most MASK_TEXELS a side (its image's at most)
 */
const MASK_PX = 4;
const MASK_MIN = 512;
const MASK_TEXELS = 1024;

interface DecalMask {
  x: number;
  y: number;
  size: number;
  res: number;
  alpha: Uint8Array;
}

const masks: DecalMask[] = [];
/** Bumped when a mask arrives (the grass is built again) */
let masksVersion = 0;

/** A bare decal's alpha, read from its loaded image (none without a canvas) */
function readMask(
  decal: IslandDecal,
  image: CanvasImageSource & { width: number }
) {
  if (typeof document === "undefined") {
    return;
  }
  const res = Math.max(
    1,
    Math.min(
      image.width,
      MASK_TEXELS,
      Math.max(MASK_MIN, Math.ceil(decal.size / MASK_PX))
    )
  );
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = res;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return;
  }
  context.drawImage(image, 0, 0, res, res);
  const data = context.getImageData(0, 0, res, res).data;
  const alpha = new Uint8Array(res * res);
  for (let k = 0; k < alpha.length; k++) {
    alpha[k] = data[k * 4 + 3];
  }
  masks.push({ x: decal.x, y: decal.y, size: decal.size, res, alpha });
  masksVersion++;
}

/**
 * 0..1: how much a bare decal (a field) covers a map point (0 outside them, or while
 * their images load)
 */
export function hubDecalBare(x: number, y: number): number {
  for (const mask of masks) {
    const u = (x - mask.x) / mask.size;
    const v = (y - mask.y) / mask.size;
    if (u >= 0 && v >= 0 && u < 1 && v < 1) {
      const value =
        mask.alpha[
          Math.floor(v * mask.res) * mask.res + Math.floor(u * mask.res)
        ];
      if (value) {
        return value / 255;
      }
    }
  }
  return 0;
}

/** Changes when a bare decal's mask arrives */
export function hubDecalsVersion(): number {
  return masksVersion;
}

/**
 * The island's decals: set before the ground's materials are made (the count is in
 * their shader); their images load in the background (nothing drawn until then)
 */
export function setHubDecals(base: string, decals: IslandDecal[] = []) {
  count = Math.min(MAX_DECALS, decals.length);
  soft = decals.slice(0, MAX_DECALS).map((decal) => !!decal.soft);
  const loader = new TextureLoader();
  decals.slice(0, MAX_DECALS).forEach((decal, k) => {
    HUB_DECALS.uDecalRects.value[k].set(
      decal.x,
      decal.y,
      decal.size,
      decal.fade
    );
    loader.load(`${base}${decal.image}`, (texture) => {
      // (the colours as painted, the circuits' and the fields': the hub draws
      // without colour management, as its props' colours, so an image decoded from
      // sRGB would come out darker and more saturated than its circuit's map)
      texture.colorSpace = NoColorSpace;
      // (pixel art: sharp up close, smooth far away)
      texture.magFilter = NearestFilter;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.anisotropy = 4;
      texture.flipY = false;
      texture.needsUpdate = true;
      if (decal.bare) {
        readMask(decal, texture.image as HTMLImageElement);
      }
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
  soft = [];
  masks.length = 0;
  masksVersion++;
}

/** The decals' cache key part (their count is compiled in) */
export function hubDecalsKey(): string {
  return count
    ? `-decals${count}-${soft.map((s) => (s ? 1 : 0)).join("")}`
    : "";
}

/**
 * One decal's code (unrolled: a sampler array is read at constant indices only)
 */
function decalBlock(k: number): string {
  return `  {
    vec4 dR = uDecalRects[${k}];
    vec2 dUv = (vec2(vHubWorld.x, -vHubWorld.y) - dR.xy) / dR.z;
    if (dUv.x >= 0.0 && dUv.y >= 0.0 && dUv.x <= 1.0 && dUv.y <= 1.0) {
      vec4 dC = texture2D(uDecalMaps[${k}], dUv);
      vec2 dEdge = min(dUv, 1.0 - dUv) * dR.z;
      // (not on the glowing lava: the island draws it)
      float dK2 = smoothstep(0.0, dR.w, min(dEdge.x, dEdge.y)) * dC.a * (1.0 - hubGlow);
      diffuseColor.rgb = mix(diffuseColor.rgb, dC.rgb, dK2);
      hubDetail = mix(hubDetail, 1.0, dK2);${
        soft[k] ? "\n      hubSoft = max(hubSoft, dK2);" : ""
      }
    }
  }`;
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
      `uniform sampler2D uDecalMaps[${count}];
uniform vec4 uDecalRects[${count}];
void main() {`
    )
    .replace(
      "// HUB_ALBEDO",
      `{
${Array.from({ length: count }, (_, k) => decalBlock(k)).join("\n")}
}
// HUB_ALBEDO`
    );
}
