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
import { HubLitExtra, hubNodes } from "./hub-node-materials";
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
 *   `hubBiomeAt` (the biome whose weather the fragment gets) and `hubSoft` (0..1: the
 *   facet's normal bent up by SOFT_UP × it, its light softened) writable.
 *
 * On a node renderer (the island's debug mode, hub-node-materials.ts) the same light
 * in TSL (hub/tsl/hub-lit.tsl.ts), its hooks a TSL extension (`extra.nodes`,
 * HubLitExtra); a material with a GLSL patch and no extension keeps its raw colors.
 */

/** Added to the red of a glowing vertex (decoded by the shader) */
export const GLOW = 2;
/**
 * Added to the red of a window lit at night, with 2 × its id (0..LAMP_IDS - 1: the
 * windows of a prop lighting up apart; decoded by the vertex shader)
 */
export const LAMP = 4;
/**
 * How far a painted decal (hubSoft 1) bends the facets' normal up: their light almost
 * even under it (the checkerboard of the facets no longer louder than the crops'
 * rows), the slope's light kept a little
 */
export const SOFT_UP = 0.8;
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

/**
 * The wetness per biome slot, packed four to a vector (a float array takes a whole
 * uniform vector per slot: the ground's shader went over the 256 vectors of many
 * Android phones' GPUs, and drew nothing): `uniform vec4 uHubWet[...]` and
 * `float hubWetAt(int b)`
 */
export function hubWetGlsl(slots: number): string {
  return `uniform vec4 uHubWet[${Math.ceil(slots / 4)}];
float hubWetAt(int b) {
  return uHubWet[b / 4][b - (b / 4) * 4];
}`;
}

/** The wetness's values: four slots to a vector */
function wetValues(slots: number): Float32Array {
  return new Float32Array(Math.ceil(slots / 4) * 4);
}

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

/**
 * The local lights in the shaders (hub-lamps.ts: the mine's lanterns near the kart): a
 * fixed count, so the shaders never recompile as they come and go (the unused ones
 * off)
 */
export const HUB_LOCAL_LIGHTS = 6;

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
  uHubWet: { value: wetValues(biomeSlots) },
  /** The kart's headlights (hub-headlights.ts): the middle of its front (world) */
  uHeadPos: { value: new Vector3() },
  /** Their heading (xy, unit) and strength (z, 0: off) */
  uHeadDir: { value: new Vector3() },
  /** From the middle to a lamp (xy, world), the weather's boost (z: 1, more in fog) */
  uHeadSide: { value: new Vector3(0, 0, 1) },
  /**
   * The local lights (hub-lamps.ts): their place (world) and strength (w, 0: off),
   * the first uLocalOn.x of them in use
   */
  uLocalLights: {
    value: Array.from({ length: HUB_LOCAL_LIGHTS }, () => new Vector4()),
  },
  /**
   * x: the local lights in use (0: none, nothing computed: the island elsewhere pays
   * one test per fragment), y: their reach (px), z: the height over which they light
   * nothing (the rock over the mine), w: 0..1, the underground's shade (uUnderBox)
   */
  uLocalOn: { value: new Vector4(0, 1, 0, 0) },
  /**
   * The underground (the mine's galleries, world): its box (x0, y0, x1, y1), the
   * sun's and the moon's light kept out of it (by uLocalOn.w), its soft edge inward
   */
  uUnderBox: { value: new Vector4() },
  /** Its floor's and top's heights, its soft edge (px) */
  uUnderZ: { value: new Vector3() },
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
  HUB_LIGHT.uHubWet.value = wetValues(slots);
}

/**
 * How much the headlights wash out a saturated color (0: the light times the color,
 * 1: its grey): the grass a pale green in the beams
 */
export const HEADLIGHT_WASH = 0.6;

const NO_GLOW = new DataTexture(new Uint8Array(4), 1, 1);
NO_GLOW.needsUpdate = true;

/**
 * The light the glowing mushrooms, the crystals, the swamp's glowing reeds, Forêt
 * Potage's fire, Circuit Tina's floodlights, Toit Néon's neon, Valhalla's braziers,
 * Visite Urbaine's strings of lights, Neon Harbour's masts and Frost Peak's lanterns
 * cast around them (tools/hub/island1_map.py glow_atlas: their colors splashed on the
 * map, a pixel per cell, cut in tiles, the lit ones side by side in one image):
 * added to every facet's light, soft by day, strong at night (the forest seen by its
 * own light). A point reads its tile's slot in the index (a texel per tile: the
 * slot's column and row in the image; slot 0 black), then its light there: two reads
 * per fragment, whatever the number of lights
 */
export const HUB_GLOW = {
  uGlowMap: { value: NO_GLOW as Texture },
  uGlowIndex: { value: NO_GLOW as Texture },
  /** The tiles: their size (map px), the grid's columns and rows (none: one black tile) */
  uGlowGrid: { value: new Vector3(1e9, 1, 1) },
  /** The image: a tile's side in it (px, its border included), its border (px), its
   * width and height (px) */
  uGlowAtlas: { value: new Vector4(1, 0, 1, 1) },
};

/**
 * The glow's light in a shader: its uniforms, `vec3 hubGlowAt(vec3 world)`: the point's
 * tile looked up in the index, its light read in the image (no light off the grid)
 */
export const HUB_GLOW_GLSL = /* glsl */ `
uniform sampler2D uGlowMap;
uniform sampler2D uGlowIndex;
uniform vec3 uGlowGrid;
uniform vec4 uGlowAtlas;
vec3 hubGlowAt(vec3 world, float night) {
  vec2 g = vec2(world.x, -world.y) / uGlowGrid.x;
  vec2 tile = floor(g);
  vec2 slot = floor(texture2D(uGlowIndex, (tile + 0.5) / uGlowGrid.yz).rg * 255.0
    + 0.5);
  float inside = step(0.0, min(tile.x, tile.y))
    * step(tile.x, uGlowGrid.y - 1.0) * step(tile.y, uGlowGrid.z - 1.0);
  vec2 px = slot * uGlowAtlas.x + uGlowAtlas.y + (g - tile) * (uGlowAtlas.x
    - 2.0 * uGlowAtlas.y);
  return texture2D(uGlowMap, px / uGlowAtlas.zw).rgb * (inside * (0.2 + 0.95 * night));
}`;

/**
 * The kart's headlights in a shader: `vec3 hubHeadlight(vec3 world, vec3 normal)`. Two
 * beams, one per lamp (uHeadPos ± uHeadSide.xy: the kart's front, low over the
 * ground), aimed at a point ahead of the kart (converging, overlapping in the middle):
 * very soft edges, fading with the distance (1 / (1 + k d²), out by ~200 px), a faint
 * hot spot ~75 px ahead; grazing: the flat ground gets less than the walls, trunks and
 * signs facing the kart. A warm white added to the light (a few operations per
 * fragment, none when off).
 *
 * `vec3 hubHeadlit(vec3 albedo, vec3 world, vec3 normal)`: what the beams add to a
 * surface of that color. A light simply multiplied by the color leaves the grass a
 * fluorescent green in the dark; a lamp washes the colors out, so the more saturated
 * the color, the more it is drawn to its own grey (its luma: a green gets lighter)
 * under the beams. The greys (the roads, the stone) are lit as by the plain product.
 * With its uniforms (uHeadPos, uHeadDir, uHeadSide: HUB_LIGHT)
 */
export const HUB_HEADLIGHT_GLSL = /* glsl */ `
uniform vec3 uHeadPos;
uniform vec3 uHeadDir;
uniform vec3 uHeadSide;
float hubBeam(vec3 to, vec2 dir, vec3 normal) {
  float d = length(to.xy);
  vec2 along = to.xy / max(d, 0.5);
  float c = dot(along, dir);
  float cone = smoothstep(0.78, 0.99, c);
  float hot = smoothstep(0.95, 0.995, c) * exp(-pow((d - 75.0) / 32.0, 2.0));
  float fall = 1.0 / (1.0 + d * d * 0.00035);
  // (grazing: the facet's incidence, the light coming from a little above the lamps)
  vec3 toLamp = -vec3(to.xy, to.z - 5.0) / max(length(vec3(to.xy, to.z - 5.0)), 1.0);
  float incidence = 0.2 + 0.8 * max(dot(normal, toLamp), 0.0);
  return (cone * fall + 0.35 * hot) * incidence;
}
vec3 hubHeadlight(vec3 world, vec3 normal) {
  if (uHeadDir.z < 0.01) {
    return vec3(0.0);
  }
  vec3 to = world - uHeadPos;
  float ahead = dot(to.xy, uHeadDir.xy);
  float reach = smoothstep(-0.5, 3.0, ahead)
    * (1.0 - smoothstep(150.0, 220.0, length(to.xy)))
    * (1.0 - smoothstep(30.0, 70.0, abs(to.z)))
    // (not on a ceiling: the underside of a deck, of a vault, over the lamps. The
    // facet's normal faces the eye: looking down, the facet is seen from below)
    * (1.0 - smoothstep(0.25, 0.6, -normal.z) * step(0.0, to.z));
  if (reach <= 0.0) {
    return vec3(0.0);
  }
  vec2 aim = uHeadDir.xy * 120.0;
  vec3 side = vec3(uHeadSide.xy, 0.0);
  float beams = hubBeam(to - side, normalize(aim - side.xy), normal)
    + hubBeam(to + side, normalize(aim + side.xy), normal);
  return vec3(1.0, 0.945, 0.84) * (0.55 * uHeadDir.z * uHeadSide.z * reach * beams);
}
vec3 hubHeadlit(vec3 albedo, vec3 world, vec3 normal) {
  vec3 lamp = hubHeadlight(world, normal);
  if (lamp.r <= 0.0) {
    return vec3(0.0);
  }
  float high = max(albedo.r, max(albedo.g, albedo.b));
  float low = min(albedo.r, min(albedo.g, albedo.b));
  float wash = ${HEADLIGHT_WASH.toFixed(2)}
    * smoothstep(0.12, 0.6, (high - low) / max(high, 0.001));
  float grey = dot(albedo, vec3(0.299, 0.587, 0.114));
  return lamp * mix(albedo, vec3(grey), wash);
}`;

/** The local lights' color: a lantern's warm amber */
export const LOCAL_LIGHT_COLOR = [1, 0.6, 0.27] as const;
/**
 * A daylight's (a local light of negative strength: the mine's air shaft, hub-lamps.ts):
 * the sky's cold light
 */
export const DAYLIGHT_COLOR = [0.62, 0.78, 1] as const;
/** How fast a local light falls with the distance (1 / (1 + k d²), times its reach's) */
export const LOCAL_LIGHT_FALL = 0.000_18;
/** In the underground: the sun's and the moon's light kept, the ambient's */
export const UNDER_SUN = 0.12;
export const UNDER_AMBIENT = 0.42;
/** Out of the underground: the share of the local lights' by day (all of it at night) */
export const LOCAL_DAY = 0.2;

/**
 * The local lights in a shader (hub-lamps.ts: the mine's lanterns near the kart, real
 * lights: on the walls, the floor, the rails, the wagons facing them, fading with the
 * distance): `float hubUnder(vec3 world)`, 0..1 in the underground (its sun and moon
 * kept out); `vec3 hubLocalLight(vec3 world, vec3 normal)`, their light. Nothing
 * computed when none is in use (uLocalOn.x 0: a uniform's test)
 */
export const HUB_LOCAL_GLSL = /* glsl */ `
uniform vec4 uLocalLights[${HUB_LOCAL_LIGHTS}];
uniform vec4 uLocalOn;
uniform vec4 uUnderBox;
uniform vec3 uUnderZ;
float hubUnder(vec3 world) {
  vec2 lo = smoothstep(uUnderBox.xy, uUnderBox.xy + uUnderZ.z, world.xy);
  vec2 hi = 1.0 - smoothstep(uUnderBox.zw - uUnderZ.z, uUnderBox.zw, world.xy);
  return uLocalOn.w * lo.x * lo.y * hi.x * hi.y
    * step(uUnderZ.x, world.z) * step(world.z, uUnderZ.y);
}
vec3 hubLocalLight(vec3 world, vec3 normal) {
  float sum = 0.0;
  float day = 0.0;
  for (int i = 0; i < ${HUB_LOCAL_LIGHTS}; i++) {
    if (float(i) >= uLocalOn.x) {
      break;
    }
    vec4 lamp = uLocalLights[i];
    vec3 to = lamp.xyz - world;
    float d = length(to);
    float k = max(1.0 - d / uLocalOn.y, 0.0);
    float incidence = 0.3 + 0.7 * max(dot(normal, to / max(d, 1.0)), 0.0);
    float light = abs(lamp.w) * k * k
      / (1.0 + d * d * ${LOCAL_LIGHT_FALL.toFixed(5)}) * incidence;
    // (a daylight: negative)
    if (lamp.w < 0.0) {
      day += light;
    } else {
      sum += light;
    }
  }
  return (vec3(${LOCAL_LIGHT_COLOR.map((c) => c.toFixed(2)).join(", ")}) * sum
    + vec3(${DAYLIGHT_COLOR.map((c) => c.toFixed(2)).join(", ")}) * day)
    * step(world.z, uLocalOn.z);
}`;

/** The island's glow map (its image, its tiles' index) */
export function setHubGlow(base: string, glow?: IslandGlow) {
  disposeHubGlow();
  const tiles = glow?.tiles;
  if (!glow || !tiles) {
    HUB_GLOW.uGlowGrid.value.set(1e9, 1, 1);
    return;
  }
  // (a texel per tile: its slot's column and row in the image)
  const index = new Uint8Array(tiles.columns * tiles.rows * 4);
  tiles.index.forEach((slot, k) => {
    index[k * 4] = slot % tiles.across;
    index[k * 4 + 1] = Math.floor(slot / tiles.across);
  });
  const lookup = new DataTexture(index, tiles.columns, tiles.rows);
  lookup.needsUpdate = true;
  HUB_GLOW.uGlowIndex.value = lookup;
  HUB_GLOW.uGlowGrid.value.set(tiles.size, tiles.columns, tiles.rows);
  new TextureLoader().load(`${base}${glow.image}`, (texture) => {
    const side = texture.image.width / tiles.across;
    texture.colorSpace = SRGBColorSpace;
    texture.magFilter = LinearFilter;
    // (no mipmaps: they would blend the tiles side by side in the image)
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    texture.flipY = false;
    texture.needsUpdate = true;
    HUB_GLOW.uGlowAtlas.value.set(
      side,
      tiles.gutter,
      texture.image.width,
      texture.image.height
    );
    HUB_GLOW.uGlowMap.value = texture;
  });
}

export function disposeHubGlow() {
  for (const key of ["uGlowMap", "uGlowIndex"] as const) {
    if (HUB_GLOW[key].value !== NO_GLOW) {
      HUB_GLOW[key].value.dispose();
      HUB_GLOW[key].value = NO_GLOW;
    }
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
    /**
     * Its twin on a node renderer (`{}`: the plain light, the patch's look left out);
     * none: the material's colors raw there
     */
    nodes?: HubLitExtra;
  }
): T {
  // (a node renderer: the TSL light in the material's node slots, the GLSL unused)
  const nodes = hubNodes();
  if (nodes && (!extra || extra.nodes)) {
    nodes.lit(material, extra?.nodes);
  }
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
        ${hubWetGlsl(biomeSlots)}
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uMoonDir;
        uniform vec3 uMoonColor;
        uniform vec3 uAmbient;
        uniform float uNight;
        ${HUB_GLOW_GLSL}
        ${HUB_HEADLIGHT_GLSL}
        ${HUB_LOCAL_GLSL}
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
        // (0..1: how much a painted decal, a field, a path, a street, softens the
        // facets' light: their normal bent up, the checkerboard of the facets gone
        // under the crops' rows)
        float hubSoft = 0.0;
        // (0..1: how much a swept decal, a circuit in the snow, keeps the cover off)
        float hubSwept = 0.0;
        // HUB_ALBEDO
        vec3 hubNormal = normalize(cross(dFdx(vHubWorld), dFdy(vHubWorld)));
        hubNormal = normalize(mix(hubNormal, vec3(0.0, 0.0, 1.0), hubSoft * ${SOFT_UP.toFixed(2)}));
        int hubB = ${hubBiomeSlotGlsl("hubBiomeAt")};
        float hubDry = 1.0 - hubGlow;
        diffuseColor.rgb *= 1.0 - 0.32 * hubWetAt(hubB) * hubDry;
        vec4 hubCover = uHubCover[hubB];
        float hubUp = smoothstep(0.3, 0.85, hubNormal.z);
        // (in soft patches growing with the cover, the ground's texture showing through)
        float hubPatch = hubCoverNoise(vHubWorld.xy * (1.0 / 140.0)) * 0.65
          + hubCoverNoise(vHubWorld.xy * (1.0 / 37.0) + 11.0) * 0.35;
        float hubCovered = smoothstep(hubPatch - 0.12, hubPatch + 0.12, hubCover.a * (0.25 + hubUp));
        diffuseColor.rgb = mix(
          diffuseColor.rgb,
          hubCover.rgb * hubDetail,
          hubCovered * hubUp * hubDry * (1.0 - hubSwept)
        );
        vec3 hubSky = uSunColor * max(dot(hubNormal, uSunDir), 0.0)
          + uMoonColor * max(dot(hubNormal, uMoonDir), 0.0);
        vec3 hubLight = uAmbient + hubSky + hubGlowAt(vHubWorld, uNight);
        // (the mine's lanterns near the kart, its underground out of the sun)
        if (uLocalOn.w > 0.0) {
          float hubUnderAt = hubUnder(vHubWorld);
          hubLight -= hubUnderAt * (uAmbient * ${(1 - UNDER_AMBIENT).toFixed(2)}
            + hubSky * ${(1 - UNDER_SUN).toFixed(2)});
          // (out of it, in the sun, the lanterns hardly show: their light by night)
          hubLight += hubLocalLight(vHubWorld, hubNormal)
            * mix(${LOCAL_DAY.toFixed(2)} + ${(1 - LOCAL_DAY).toFixed(2)} * uNight, 1.0, hubUnderAt);
        }
        // (the kart's headlights: on the color washed out, not on the glowing parts)
        diffuseColor.rgb = diffuseColor.rgb
            * mix(hubLight, vec3(1.0 + 0.25 * uNight), hubGlow)
          + hubHeadlit(diffuseColor.rgb, vHubWorld, hubNormal) * (1.0 - hubGlow);`
      );
    extra?.patch(shader);
  };
  material.customProgramCacheKey = () =>
    `hub-light${biomeSlots}${extra?.key ?? ""}`;
  return material;
}
