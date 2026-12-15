import {
  DataTexture,
  LinearMipmapLinearFilter,
  NearestFilter,
  NoColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector4,
  WebGLProgramParametersWithUniforms,
} from "three";
import { IslandDecal, IslandDecalPage } from "./island";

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
 * and the rest of the island keep their facets. A `swept` decal (a circuit in the snow)
 * keeps the weather's cover off it (hubSwept, hub-light.ts: its track seen under snow).
 * A `smooth` decal (the city's streets: their edges along the island's slanting roads;
 * Valhalla's track's dark stone, tools/hub/valhalla_slabs.py: its flagstones' joints)
 * is read between its texels, its 4 texels mixed by their alpha (decalRead): smooth
 * lines, not the texels' stairs; the others stay pixel art (the nearest texel). A
 * `crisp` smooth decal (Gorge rouage's setts) keeps that mix to its texels' edges up
 * close: sharp joints under the kart, the same smooth lines from afar.
 * A `lush` decal (Forêt Potage's circuit: tools/hub/circuits.py `lush`) has thick grass
 * all over its square and LUSH_REACH px round it (hubDecalLush, for hub-grass.ts: the
 * least share of the clumps kept, whatever the biome's clearings; for hub.service.ts:
 * fireflies over it at night, LUSH_FIREFLIES).
 *
 * The decals' images are packed into a few atlas pages (tools/hub/decal_atlas.py:
 * 4096 texels a side at most, each image at a multiple of 64 texels, padded up to one
 * by its last row and column, so that the mipmaps do not mix two decals up to level 6);
 * each decal reads its rectangle there, half a texel of the mip level read kept inside
 * it (the bilinear filter does not reach a neighbour), with the gradients its own image
 * would have (the same mip level, the same anisotropy: it looks the same).
 */

/**
 * At most this many decals (a square test each, unrolled: only those the island has are
 * compiled in, its page read inside it only; 2 vec4 uniforms each) and this many pages
 * (a sampler each). The ground's fragment shader reads 3 other textures
 * (uHubGroundNoise, uGlowMap, uGlowIndex; its materials have no map, no shadow map):
 * at most 7 texture units with 4 pages, well within the 16 every WebGL 2 device has
 * (MAX_TEXTURE_IMAGE_UNITS, the spec's minimum, iPhones and iPads included: three.js
 * 0.187 draws with WebGL 2 only). The island has 8 decals in one page (its 4 circuits,
 * its 2 fields' groups, its village's paths, its city's streets). Kept in step with
 * tools/hub/decal_atlas.py (check_island.py checks them).
 */
const MAX_DECALS = 32;
const MAX_DECAL_PAGES = 4;

const EMPTY = new DataTexture(new Uint8Array(4), 1, 1);
EMPTY.needsUpdate = true;

export const HUB_DECALS = {
  uDecalPages: {
    value: Array.from({ length: MAX_DECAL_PAGES }, () => EMPTY) as Texture[],
  },
  /** Each page's size (texels) */
  uDecalPageSizes: {
    value: Array.from({ length: MAX_DECAL_PAGES }, () => new Vector2(1, 1)),
  },
  /** x, y (map px: its top-left corner), size (px), fade (px) */
  uDecalRects: {
    value: Array.from({ length: MAX_DECALS }, () => new Vector4()),
  },
  /** Its rectangle on its page: x, y, width, height (texels) */
  uDecalCells: {
    value: Array.from({ length: MAX_DECALS }, () => new Vector4(0, 0, 1, 1)),
  },
};

let count = 0;
let pageCount = 0;
/** Each decal's page (by index: compiled in) */
let pages: number[] = [];
/** The `soft` decals (by index: compiled in) */
let soft: boolean[] = [];
/** The `swept` decals (by index: compiled in) */
let swept: boolean[] = [];
/** The `smooth` decals (by index: compiled in) */
let smooth: boolean[] = [];
/** The `crisp` ones among them (by index: compiled in) */
let crisp: boolean[] = [];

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

/** A lush decal's thick grass goes on this far round its square (map px), thinning */
export const LUSH_REACH = 192;

interface LushBox {
  x: number;
  y: number;
  size: number;
  share: number;
}

const lushBoxes: LushBox[] = [];
/** Bumped when a mask arrives (the grass is built again) */
let masksVersion = 0;

/** A bare decal's alpha, read from its page's loaded image (none without a canvas) */
function readMask(
  decal: IslandDecal,
  page: CanvasImageSource & { width: number },
  share = 1
) {
  if (typeof document === "undefined") {
    return;
  }
  const [cx, cy, cw, ch] = decal.rect.map((v) => v * share);
  const res = Math.max(
    1,
    Math.min(
      cw,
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
  context.drawImage(page, cx, cy, cw, ch, 0, 0, res, res);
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

/**
 * 0..1: the least share of the grass's clumps kept at a map point, on a lush decal
 * (its whole square) and round it (down to 0 at LUSH_REACH px from its sides); 0
 * elsewhere
 */
export function hubDecalLush(x: number, y: number): number {
  let best = 0;
  for (const box of lushBoxes) {
    const dx = Math.max(box.x - x, 0, x - box.x - box.size);
    const dy = Math.max(box.y - y, 0, y - box.y - box.size);
    const away = Math.hypot(dx, dy);
    if (away < LUSH_REACH) {
      const t = 1 - away / LUSH_REACH;
      best = Math.max(best, box.share * t * t * (3 - 2 * t));
    }
  }
  return best;
}

/** Changes when a bare decal's mask arrives (or the lush decals are set) */
export function hubDecalsVersion(): number {
  return masksVersion;
}

/**
 * A page's image at `share` of its texels a side (the profile's `decalScale`): drawn
 * smaller on a canvas (a texel the average of the ones it covers; every decal at a
 * multiple of 64 texels on its page: at 0.5, of 32, the mipmaps still kept apart to
 * level 5); the image as it is at 1 or without a canvas
 */
function scaledPage(
  image: HTMLImageElement,
  share: number
): HTMLImageElement | HTMLCanvasElement {
  if (share >= 1 || typeof document === "undefined") {
    return image;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * share));
  canvas.height = Math.max(1, Math.round(image.height * share));
  const context = canvas.getContext("2d");
  if (!context) {
    return image;
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * The island's decals: set before the ground's materials are made (their count and
 * pages are in their shader); their pages load in the background (nothing drawn until
 * then), at `scale` of their texels a side (the profile's `decalScale`: half on a
 * phone; their rectangles and sizes the same share, the shader reads them so)
 */
export function setHubDecals(
  base: string,
  decals: IslandDecal[] = [],
  decalPages: IslandDecalPage[] = [],
  scale = 1
) {
  // (a share that keeps the rectangles whole: 1, 0.5, 0.25)
  const share =
    scale >= 1
      ? 1
      : 2 ** -Math.min(2, Math.max(1, Math.round(-Math.log2(scale))));
  pageCount = Math.min(MAX_DECAL_PAGES, decalPages.length);
  const kept = decals
    .filter((decal) => decal.page >= 0 && decal.page < pageCount)
    .slice(0, MAX_DECALS);
  count = kept.length;
  pages = kept.map((decal) => decal.page);
  soft = kept.map((decal) => !!decal.soft);
  swept = kept.map((decal) => !!decal.swept);
  smooth = kept.map((decal) => !!decal.smooth);
  crisp = kept.map((decal) => !!decal.smooth && !!decal.crisp);
  lushBoxes.length = 0;
  for (const decal of kept) {
    if (decal.lush) {
      lushBoxes.push({
        x: decal.x,
        y: decal.y,
        size: decal.size,
        share: Math.min(1, decal.lush),
      });
      masksVersion++;
    }
  }
  kept.forEach((decal, k) => {
    HUB_DECALS.uDecalRects.value[k].set(
      decal.x,
      decal.y,
      decal.size,
      decal.fade
    );
    const [cx, cy, cw, ch] = decal.rect;
    HUB_DECALS.uDecalCells.value[k].set(
      cx * share,
      cy * share,
      cw * share,
      ch * share
    );
  });
  const loader = new TextureLoader();
  decalPages.slice(0, pageCount).forEach((page, p) => {
    HUB_DECALS.uDecalPageSizes.value[p].set(
      page.width * share,
      page.height * share
    );
    loader.load(`${base}${page.image}`, (texture) => {
      // (smaller on a phone: its graphics memory)
      (texture as Texture).image = scaledPage(texture.image, share);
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
      for (const decal of kept) {
        if (decal.bare && decal.page === p) {
          readMask(
            decal,
            texture.image as HTMLImageElement | HTMLCanvasElement,
            share
          );
        }
      }
      HUB_DECALS.uDecalPages.value[p] = texture;
    });
  });
}

export function disposeHubDecals() {
  HUB_DECALS.uDecalPages.value.forEach((texture, p) => {
    if (texture !== EMPTY) {
      texture.dispose();
      HUB_DECALS.uDecalPages.value[p] = EMPTY;
    }
  });
  count = 0;
  pageCount = 0;
  pages = [];
  soft = [];
  swept = [];
  smooth = [];
  crisp = [];
  masks.length = 0;
  lushBoxes.length = 0;
  masksVersion++;
}

/**
 * The decals' cache key part (their count, pages, softness, sweeping and smoothness are
 * compiled in)
 */
export function hubDecalsKey(): string {
  const bits = (flags: boolean[]) => flags.map((s) => (s ? 1 : 0)).join("");
  return count
    ? `-decals${count}-${pageCount}-${pages.join(".")}-${bits(soft)}-${bits(swept)}-${bits(smooth)}-${bits(crisp)}`
    : "";
}

/** The decals as their shaders compile them in (their TSL twin reads them alike) */
export interface HubDecalsLayout {
  count: number;
  pageCount: number;
  /** Each decal's page, and its flags (by index) */
  pages: readonly number[];
  soft: readonly boolean[];
  swept: readonly boolean[];
  smooth: readonly boolean[];
  crisp: readonly boolean[];
}

/** The decals now (read while a ground material's shaders are built) */
export function hubDecalsLayout(): HubDecalsLayout {
  return { count, pageCount, pages, soft, swept, smooth, crisp };
}

/**
 * A decal's colour at its texel point `dPx` (texels of its image): its page's nearest
 * texel (pixel art), or, `smooth`, its 4 texels around mixed by their alpha (the
 * edges across the texels smooth lines, not the texels' stairs)
 */
function decalRead(k: number): string {
  const p = pages[k];
  if (!smooth[k]) {
    return `vec4 dC = textureGrad(uDecalPages[${p}], (dCell.xy + dPx) / dPage, dGx, dGy);`;
  }
  // (`crisp`: the mix kept to the texels' edges up close: over two screen px, a
  // quarter of a texel at least; seen from afar, a texel a screen px: as smooth)
  const sharpen = crisp[k]
    ? "\n      dF = clamp((dF - 0.5) / clamp(2.0 * dTex, 0.25, 1.0) + 0.5, 0.0, 1.0);"
    : "";
  return `vec2 dQ = dPx - 0.5;
      vec2 dF = fract(dQ);${sharpen}
      vec2 dB = floor(dQ) + 0.5;
      vec4 dC = vec4(0.0);
      for (int dJ = 0; dJ < 2; dJ++) {
        for (int dI = 0; dI < 2; dI++) {
          vec2 dO = vec2(float(dI), float(dJ));
          vec2 dAt = clamp(dB + dO, dIn, dCell.zw - dIn);
          vec4 dS = textureGrad(uDecalPages[${p}], (dCell.xy + dAt) / dPage, dGx, dGy);
          vec2 dW2 = mix(1.0 - dF, dF, dO);
          dC += vec4(dS.rgb * dS.a, dS.a) * dW2.x * dW2.y;
        }
      }
      dC.rgb /= max(dC.a, 1e-4);`;
}

/**
 * One decal's code (unrolled: a sampler array is read at constant indices only)
 */
function decalBlock(k: number): string {
  const p = pages[k];
  return `  {
    vec4 dR = uDecalRects[${k}];
    vec2 dUv = (vec2(vHubWorld.x, -vHubWorld.y) - dR.xy) / dR.z;
    if (dUv.x >= 0.0 && dUv.y >= 0.0 && dUv.x <= 1.0 && dUv.y <= 1.0) {
      vec4 dCell = uDecalCells[${k}];
      vec2 dPage = uDecalPageSizes[${p}];
      // (its own image's gradients: texels per map px, as its image alone)
      vec2 dScale = dCell.zw / (dR.z * dPage);
      vec2 dGx = dWx * dScale;
      vec2 dGy = dWy * dScale;
      // (its reads kept inside its rectangle: a texel of the mip level read, at
      // least half a texel)
      float dTex = max(length(dGx * dPage), length(dGy * dPage));
      vec2 dIn = vec2(min(max(dTex, 0.5), 0.5 * min(dCell.z, dCell.w)));
      vec2 dPx = clamp(dUv * dCell.zw, dIn, dCell.zw - dIn);
      ${decalRead(k)}
      vec2 dEdge = min(dUv, 1.0 - dUv) * dR.z;
      // (not on the glowing lava: the island draws it)
      float dK2 = smoothstep(0.0, dR.w, min(dEdge.x, dEdge.y)) * dC.a * (1.0 - hubGlow);
      diffuseColor.rgb = mix(diffuseColor.rgb, dC.rgb, dK2);
      hubDetail = mix(hubDetail, 1.0, dK2);${
        soft[k] ? "\n      hubSoft = max(hubSoft, dK2);" : ""
      }${swept[k] ? "\n      hubSwept = max(hubSwept, dK2);" : ""}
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
      `uniform sampler2D uDecalPages[${pageCount}];
uniform vec2 uDecalPageSizes[${pageCount}];
uniform vec4 uDecalRects[${count}];
uniform vec4 uDecalCells[${count}];
void main() {`
    )
    .replace(
      "// HUB_ALBEDO",
      `{
  // (the map's px per screen px, computed out of the decals' tests: a derivative
  // within a branch is undefined)
  vec2 dWx = vec2(dFdx(vHubWorld.x), -dFdx(vHubWorld.y));
  vec2 dWy = vec2(dFdy(vHubWorld.x), -dFdy(vHubWorld.y));
${Array.from({ length: count }, (_, k) => decalBlock(k)).join("\n")}
}
// HUB_ALBEDO`
    );
}
