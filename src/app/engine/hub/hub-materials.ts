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
  WebGLProgramParametersWithUniforms,
} from "three";
import { GRAIN_ALONG } from "../world/lowpoly";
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
 * The grain on a prop material drawing variant parts (PART_VERTEX's: its `hubModel`
 * and `// HUB_VERTEX`): chained after its own patch, the motions of its parts
 * whatever they are (read from the model at rest). On a node renderer, its TSL twin
 * chained after the patch's own (`nodes`; none: the material's colors raw there, as
 * the patch's)
 */
export function withMaterialGrain(extra: {
  key: string;
  patch: (shader: WebGLProgramParametersWithUniforms) => void;
  nodes?: HubLitExtra;
}): {
  key: string;
  patch: (shader: WebGLProgramParametersWithUniforms) => void;
  nodes?: HubLitExtra;
} {
  const nodes = hubNodes();
  return {
    nodes:
      nodes && extra.nodes
        ? nodes.chain(extra.nodes, nodes.grain())
        : extra.nodes,
    key: `${extra.key}-grain`,
    patch: (shader) => {
      extra.patch(shader);
      patchMaterialGrain(shader);
    },
  };
}

function patchMaterialGrain(shader: WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, HUB_MATERIALS);
  shader.vertexShader = shader.vertexShader
    .replace(
      "void main() {",
      `attribute float hubMaterial;
      flat varying float vHubMaterial;
      varying vec3 vHubGrain;
      void main() {`
    )
    // (its place at rest in its model, `position`, never the moved one: the motif
    // stuck to the face, turning with a gear, rolling with a wagon, whatever moved
    // it before. The moved place would draw the motif where the face is, still on
    // the screen while the part turns under it. In world px: the instance's scale)
    .replace(
      "// HUB_VERTEX",
      `vHubMaterial = hubMaterial;
      vHubGrain = position * length(hubModel[0].xyz);
      // HUB_VERTEX`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "void main() {",
      `uniform mediump sampler2DArray uHubMaterials;
      uniform vec2 uHubGrain;
      flat varying float vHubMaterial;
      varying vec3 vHubGrain;
      void main() {`
    )
    .replace(
      "// HUB_ALBEDO",
      /* glsl */ `// (the derivatives out of the branch)
      vec3 hubGrainDx = dFdx(vHubGrain);
      vec3 hubGrainDy = dFdy(vHubGrain);
      if (vHubMaterial > 0.5 && hubGlow < 0.5 && uHubGrain.y > 0.0) {
        // (its layer; its motif turned a quarter, along the face's length)
        float hubGrainAlong = step(${(GRAIN_ALONG - 0.5).toFixed(1)}, vHubMaterial);
        float hubGrainLayer = vHubMaterial - ${GRAIN_ALONG.toFixed(1)} * hubGrainAlong - 1.0;
        // (projected along the facet's main axis: its normal in the model)
        vec3 hubGrainN = abs(cross(hubGrainDx, hubGrainDy));
        vec2 hubGrainUv = vHubGrain.xz;
        vec2 hubGrainDu = hubGrainDx.xz;
        vec2 hubGrainDv = hubGrainDy.xz;
        if (hubGrainN.z >= max(hubGrainN.x, hubGrainN.y)) {
          hubGrainUv = vHubGrain.xy;
          hubGrainDu = hubGrainDx.xy;
          hubGrainDv = hubGrainDy.xy;
        } else if (hubGrainN.x >= hubGrainN.y) {
          hubGrainUv = vHubGrain.yz;
          hubGrainDu = hubGrainDx.yz;
          hubGrainDv = hubGrainDy.yz;
        }
        if (hubGrainAlong > 0.5) {
          hubGrainUv = hubGrainUv.yx;
          hubGrainDu = hubGrainDu.yx;
          hubGrainDv = hubGrainDv.yx;
        }
        // (the rock's strata wider and softer: at the wood's scale and contrast they
        // read as planks on a mine's walls)
        float hubGrainRock = step(${(MATERIAL.rock - 1.5).toFixed(1)}, hubGrainLayer);
        float hubGrainScale = uHubGrain.x * mix(1.0, ${(1 / GRAIN_ROCK_SCALE).toFixed(3)}, hubGrainRock);
        hubGrainUv *= hubGrainScale;
        hubGrainDu *= hubGrainScale;
        hubGrainDv *= hubGrainScale;
        // (the texels a screen pixel spans: faded out as they crowd, no shimmer)
        float hubGrainFoot = max(length(hubGrainDu), length(hubGrainDv)) * ${SIDE.toFixed(1)};
        float hubGrainK = uHubGrain.y * (1.0 - smoothstep(0.8, 2.5, hubGrainFoot))
          * mix(1.0, ${GRAIN_ROCK_STRENGTH.toFixed(2)}, hubGrainRock);
        if (hubGrainK > 0.0) {
          float hubGrainF = textureGrad(uHubMaterials,
            vec3(hubGrainUv, hubGrainLayer), hubGrainDu, hubGrainDv).r * 2.0;
          // (on the darkest colors, its swing added too: their relief kept)
          float hubGrainDark = 1.0 - smoothstep(0.0, ${GRAIN_DARK_UNDER.toFixed(3)},
            dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
          diffuseColor.rgb = max(diffuseColor.rgb * mix(1.0, hubGrainF, hubGrainK)
            + (hubGrainF - 1.0) * hubGrainK * hubGrainDark * ${GRAIN_DARK.toFixed(3)}, 0.0);
        }
      }
      // HUB_ALBEDO`
    );
}
