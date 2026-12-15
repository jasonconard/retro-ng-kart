import {
  DataArrayTexture,
  ImageLoader,
  LinearMipmapLinearFilter,
  NearestFilter,
  RedFormat,
  RepeatWrapping,
  Texture,
  UnsignedByteType,
  Vector2,
} from "three";
import { HubLitExtra, hubNodes } from "./hub-node-materials";

/**
 * Pixel-art materials on Gorge rouage's decor (its machinery, places and mine: the
 * hub-props.ts tables WORKS_GRAIN, HOUSE_GRAIN, MINE_GRAIN): a grain of wood, brass,
 * verdigris copper, riveted iron, brick or rock over their own colors.
 *
 * No texture coordinates: a face marked with a material (`hubMaterial`, a vertex
 * attribute: the LowPolyBuilder's `material` or `materialOf` when it was built; 0
 * none) is projected along its normal's main axis (a one-sample triplanar), from its
 * place at rest in its model (so turning with a gear, rolling with a wagon), scaled to
 * world px (GRAIN_PX world px a texel); the wood's along the face's length (GRAIN_ALONG:
 * a post's grain up it, a beam's along it). The motifs (tools/hub/gorge_textures.py: 32 x 32, a
 * layer each of one texture array, repeating, mipmapped) are their luminance over its
 * mean: the face's color times a factor round 1 (mixed toward 1 by the strength), its
 * colors kept, and on the darkest colors a little added too (GRAIN_DARK: a wagon's
 * near-black iron would keep no rivet otherwise). Crisp up close (nearest), smooth afar (the mipmaps: their mean is 1,
 * the plain color), faded out as a texel gets under ~a screen pixel (no shimmer). The
 * glowing parts keep their light. One texture read more per fragment of a marked face,
 * none elsewhere (nor on the ground)
 */

/** The materials (the layer + 1 in the texture array: gorge_textures.py MATERIALS) */
export const MATERIAL = {
  none: 0,
  wood: 1,
  brass: 2,
  copper: 3,
  iron: 4,
  brick: 5,
  rock: 6,
} as const;

/** The image (gorge_textures.py), the motifs' side (texels) and count */
const IMAGE = "assets/hub/textures/gorge-materials.png";
/** The motifs' side (texels) */
export const GRAIN_SIDE = 32;
const SIDE = GRAIN_SIDE;
const LAYERS = 6;
/** A texel's size on the faces (world px) */
export const GRAIN_PX = 0.6;
/** How much the motif shows (0: the plain color, 1: its full contrast) */
export const GRAIN_STRENGTH = 0.7;
/**
 * The streaked rock's texel this many times larger, its motif this much of the
 * others' strength: wide soft strata (at the wood's scale and contrast, a mine's rock
 * walls read as planks)
 */
export const GRAIN_ROCK_SCALE = 2;
export const GRAIN_ROCK_STRENGTH = 0.6;
/**
 * On the dark colors, the motif's swing added as well (linear light, at most): its
 * relief on a near-black iron, faded out over GRAIN_DARK_UNDER (linear luminance)
 */
export const GRAIN_DARK = 0.12;
export const GRAIN_DARK_UNDER = 0.12;
/** The materials whose motif runs along the face's length (the LowPolyBuilder's) */
export const GRAIN_ALONG_MATERIALS: ReadonlySet<number> = new Set([
  MATERIAL.wood,
]);

/** Until the image is loaded: one grey texel, a factor of 1 (no grain) */
function plain(): DataArrayTexture {
  const texture = new DataArrayTexture(new Uint8Array([128]), 1, 1, 1);
  texture.format = RedFormat;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}
const PLAIN = plain();

export const HUB_MATERIALS = {
  uHubMaterials: { value: PLAIN as Texture },
  /** x: the texture's repeats per world px, y: the strength (0: off, nothing read) */
  uHubGrain: { value: new Vector2(1 / (SIDE * GRAIN_PX), 0) },
};

let loading = 0;

/**
 * The motifs loaded (`on`: the profile's choice; off, nothing loaded nor read).
 * Called again: the previous ones dropped
 */
export function setHubMaterials(on: boolean) {
  disposeHubMaterials();
  if (!on) {
    return;
  }
  const ticket = ++loading;
  new ImageLoader().load(IMAGE, (image) => {
    if (ticket !== loading) {
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = SIDE;
    canvas.height = SIDE * LAYERS;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      return;
    }
    context.drawImage(image, 0, 0);
    const rgba = context.getImageData(0, 0, SIDE, SIDE * LAYERS).data;
    // (the layers one under the other in the image: in the array's order already)
    const data = new Uint8Array(SIDE * SIDE * LAYERS);
    for (let i = 0; i < data.length; i++) {
      data[i] = rgba[i * 4];
    }
    const texture = new DataArrayTexture(data, SIDE, SIDE, LAYERS);
    texture.format = RedFormat;
    texture.type = UnsignedByteType;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.magFilter = NearestFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    HUB_MATERIALS.uHubMaterials.value = texture;
    HUB_MATERIALS.uHubGrain.value.y = GRAIN_STRENGTH;
  });
}

export function disposeHubMaterials() {
  loading++;
  HUB_MATERIALS.uHubGrain.value.y = 0;
  if (HUB_MATERIALS.uHubMaterials.value !== PLAIN) {
    HUB_MATERIALS.uHubMaterials.value.dispose();
    HUB_MATERIALS.uHubMaterials.value = PLAIN;
  }
}

/**
 * The grain on a prop material drawing variant parts: chained after its own
 * extension (hub/tsl: the motions of its parts whatever they are, read from the
 * model at rest)
 */
export function withMaterialGrain(
  extra: HubLitExtra | undefined
): HubLitExtra | undefined {
  const nodes = hubNodes();
  return nodes && extra ? nodes.chain(extra, nodes.grain()) : extra;
}
