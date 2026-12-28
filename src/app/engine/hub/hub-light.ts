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
} from "three";
import { HubLitExtra, hubNodes } from "./hub-node-materials";
import { packGlow, packGlowTexels, wordBuffer } from "./hub-buffers";
import { type Glow, type GlowArea, PlotGlows } from "./hub-glow";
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
 * The light itself is TSL (hub/tsl/hub-lit.tsl.ts), its hooks a TSL extension
 * (HubLitExtra, hub-node-materials.ts): the vertex moved, the albedo changed (the
 * biome whose weather the fragment gets, the facet's light softened...).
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
 * The ground's biome slots in the shaders: the island's biomes, then one without
 * weather (water, lava: NO_BIOME and beyond fall in it). Sized to the island
 * (setHubBiomeCount, before the materials compile): every slot costs a uniform vector
 * per array, and the phones have few (keep the island under ~30 biomes)
 */
let biomeSlots = 16;

/**
 * The vectors per biome slot (uHubBiome), one array (one uniform buffer: 12 at most
 * a stage): first the wetness, four slots a vector (a float array takes a whole
 * uniform vector per slot: the ground's shader went over the 256 vectors of many
 * Android phones' GPUs, and drew nothing); then the drawn style's palette, a vector
 * per slot (hub-style.ts: saturation, warmth, gain, the greens yellowed)
 */
export function wetVectors(slots: number): number {
  return Math.ceil(slots / 4);
}

/** The palette's neutral vector (saturation, warmth, gain, the greens yellowed) */
export const PALETTE_NEUTRAL_VECTOR = [1, 0, 1, 0] as const;

function biomeValues(slots: number): Float32Array {
  const values = new Float32Array((wetVectors(slots) + slots) * 4);
  for (let slot = 0; slot < slots; slot++) {
    values.set(PALETTE_NEUTRAL_VECTOR, (wetVectors(slots) + slot) * 4);
  }
  return values;
}

/** The biome slots in the shaders now (the island's biomes + 1) */
export function hubBiomeSlots(): number {
  return biomeSlots;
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
  /** Per biome: the cover's color (rgb) and amount (a) */
  uHubCover: {
    value: Array.from({ length: biomeSlots }, () => new Vector4(1, 1, 1, 0)),
  },
  /** Per biome (biomeValues): the wetness packed, the drawn style's palette */
  uHubBiome: { value: biomeValues(biomeSlots) },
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
  /**
   * Its floor's and top's heights, its soft edge (px), w: the glow map's light under
   * it by day (0..1 : 0 the gorge's mine, 1 a cave's crystals, crystal_mine.py)
   */
  uUnderZ: { value: new Vector4() },
  /**
   * Lava Works' crater (hub-crater.ts, world): its middle (xy), the radius where its
   * light is whole (z) and the one where none is left (w)
   */
  uCraterBox: { value: new Vector4() },
  /**
   * The heights where its light is whole (x) and none is left (y), its floor's (z),
   * how much it is on (w, 0: none, nothing computed: the camera far from it)
   */
  uCraterZ: { value: new Vector4() },
  /** The lava's warm light from below (rgb), the share of the sun kept (a) */
  uCraterLight: { value: new Vector4(0, 0, 0, 1) },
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
  HUB_LIGHT.uHubBiome.value = biomeValues(slots);
}

/**
 * How much the headlights wash out a saturated color (0: the light times the color,
 * 1: its grey): the grass a pale green in the beams
 */
export const HEADLIGHT_WASH = 0.6;
/**
 * The headlights' reach (px): full up to the first, nothing past the second; how fast
 * their light falls with the distance (1 / (1 + k d²)): the next bend read at full
 * speed (100 px: a second and a bit)
 */
export const HEADLIGHT_REACH = [220, 340] as const;
export const HEADLIGHT_FALL = 0.000_06;

const NO_GLOW = new DataTexture(new Uint8Array(4), 1, 1);
NO_GLOW.needsUpdate = true;
const NO_GLOW_WORDS = wordBuffer(new Uint32Array(2), "hub-glow");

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
  /** Les deux en un tampon (WebGPU : hub-buffers.ts packGlow) */
  uGlowWords: { value: NO_GLOW_WORDS },
  /** The tiles: their size (map px), the grid's columns and rows (none: one black tile) */
  uGlowGrid: { value: new Vector3(1e9, 1, 1) },
  /** The image: a tile's side in it (px, its border included), its border (px), its
   * width and height (px) */
  uGlowAtlas: { value: new Vector4(1, 0, 1, 1) },
};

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
 * In Lava Works' crater (hub-crater.ts): the ambient light's cast (the smoke's), the
 * lava's light on a facet looking up and at its rim (shares of the one looking down
 * on its floor), the glow map's night there (the neons as at night), the glowing
 * parts' boost
 */
export const CRATER_AMBIENT = [0.78, 0.6, 0.52] as const;
export const CRATER_UP = 0.45;
export const CRATER_RIM = 0.55;
export const CRATER_GLOW_NIGHT = 0.7;
export const CRATER_GLOW = 0.3;

/** Les lueurs des îles construites (hub-glow.ts), une fois l'image de l'île arrivée */
let plotGlows: PlotGlows | null = null;
/** Celles voulues, place par place */
const plotLit: (readonly Glow[])[] = [];

/** Les lueurs d'une île construite : ses lampes, en quelques cases de l'image */
export function setHubPlotGlow(plot: number, glows: readonly Glow[]) {
  plotLit[plot] = glows;
  const map = HUB_GLOW.uGlowMap.value;
  if (plotGlows?.lay(plot, glows) && map !== NO_GLOW) {
    map.needsUpdate = true;
    const words = HUB_GLOW.uGlowWords.value;
    packGlowTexels(
      words.array as Uint32Array,
      plotGlows.index.length,
      plotGlows.pixels
    );
    words.needsUpdate = true;
  }
}

/** The island's glow map (its image, its tiles' index), room kept for `areas`' lights */
export function setHubGlow(
  base: string,
  glow?: IslandGlow,
  areas: readonly GlowArea[] = []
) {
  disposeHubGlow();
  const tiles = glow?.tiles;
  if (!glow || !tiles) {
    HUB_GLOW.uGlowGrid.value.set(1e9, 1, 1);
    return;
  }
  setGlowIndex(tiles, tiles.index, tiles.rows);
  const load = ++glowLoad;
  new TextureLoader().load(`${base}${glow.image}`, (loaded) => {
    if (load !== glowLoad) {
      loaded.dispose();
      return;
    }
    const side = loaded.image.width / tiles.across;
    const texture = withPlots(loaded, tiles, areas);
    texture.colorSpace = SRGBColorSpace;
    texture.magFilter = LinearFilter;
    // (no mipmaps: they would blend the tiles side by side in the image)
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    texture.flipY = false;
    texture.needsUpdate = true;
    const { width, height } = texture.image as {
      width: number;
      height: number;
    };
    HUB_GLOW.uGlowAtlas.value.set(side, tiles.gutter, width, height);
    HUB_GLOW.uGlowMap.value = texture;
  });
}

let glowLoad = 0;

/** A texel per tile: its slot's column and row in the image */
function setGlowIndex(
  tiles: NonNullable<IslandGlow["tiles"]>,
  slots: readonly number[],
  rows: number,
  image: Parameters<typeof packGlow>[2] = null
) {
  const index = new Uint8Array(tiles.columns * rows * 4);
  slots.forEach((slot, k) => {
    index[k * 4] = slot % tiles.across;
    index[k * 4 + 1] = Math.floor(slot / tiles.across);
  });
  const lookup = new DataTexture(index, tiles.columns, rows);
  lookup.needsUpdate = true;
  if (HUB_GLOW.uGlowIndex.value !== NO_GLOW) {
    HUB_GLOW.uGlowIndex.value.dispose();
  }
  HUB_GLOW.uGlowIndex.value = lookup;
  setGlowWords(slots, tiles.across, image);
  HUB_GLOW.uGlowGrid.value.set(tiles.size, tiles.columns, rows);
}

/** L'image de l'île agrandie des cases des îles construites ; sans place, telle quelle */
function withPlots(
  loaded: Texture,
  tiles: NonNullable<IslandGlow["tiles"]>,
  areas: readonly GlowArea[]
): Texture {
  const image = loaded.image as HTMLImageElement;
  const { width, height } = image;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    return loaded;
  }
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, width, height);
  if (areas.length === 0) {
    setGlowWords(tiles.index, tiles.across, pixels);
    return loaded;
  }
  const glows = new PlotGlows(tiles, pixels, areas);
  plotGlows = glows;
  plotLit.forEach((lit, plot) => glows.lay(plot, lit));
  setGlowIndex(tiles, glows.index, glows.rows, {
    data: glows.pixels,
    width: glows.width,
    height: glows.height,
  });
  loaded.dispose();
  return new DataTexture(glows.pixels, glows.width, glows.height);
}

/** Le tampon des lueurs refait (l'index, l'image) */
function setGlowWords(...glow: Parameters<typeof packGlow>) {
  disposeGlowWords();
  HUB_GLOW.uGlowWords.value = wordBuffer(packGlow(...glow), "hub-glow");
}

function disposeGlowWords() {
  const words = HUB_GLOW.uGlowWords;
  if (words.value !== NO_GLOW_WORDS) {
    words.value.dispose();
    words.value = NO_GLOW_WORDS;
  }
}

export function disposeHubGlow() {
  disposeGlowWords();
  glowLoad++;
  plotGlows = null;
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
    HUB_LIGHT.uHubBiome.value[biome] = wet;
    HUB_LIGHT.uHubCover.value[biome].set(color.r, color.g, color.b, cover);
  }
}

/**
 * The drawn style's palette of a biome slot (hub-style.ts): its saturation, its
 * warmth (over 0 warmer, under 0 cooler), its gain, its greens yellowed; NO_BIOME's
 * slot (the last) kept neutral
 */
export function setHubPalette(
  biome: number,
  saturation: number,
  warmth: number,
  gain: number,
  green: number
) {
  if (biome < biomeSlots - 1) {
    HUB_LIGHT.uHubBiome.value.set(
      [saturation, warmth, gain, green],
      (wetVectors(biomeSlots) + biome) * 4
    );
  }
}

/** La lueur d'une arène de boss, la nuit (elle s'ajoute à l'ambiante) : tout s'y lit */
const ARENA_GLOW = new Color(0.17, 0.2, 0.29);

/** The light of the hour (from the sky's state); `fight`: 0 … 1, a boss fight on */
export function setHubLight(sky: SkyState, fight = 0) {
  HUB_LIGHT.uSunDir.value.copy(sky.sunDir);
  HUB_LIGHT.uSunColor.value.copy(sky.sun);
  HUB_LIGHT.uMoonDir.value.copy(sky.moonDir);
  HUB_LIGHT.uMoonColor.value.copy(sky.moon);
  const lift = fight * sky.night;
  HUB_LIGHT.uAmbient.value.copy(sky.ambient);
  HUB_LIGHT.uAmbient.value.r += ARENA_GLOW.r * lift;
  HUB_LIGHT.uAmbient.value.g += ARENA_GLOW.g * lift;
  HUB_LIGHT.uAmbient.value.b += ARENA_GLOW.b * lift;
  HUB_LIGHT.uNight.value = sky.night;
}

/**
 * Lights a vertex-colored basic material (instanced or not) with the hub's light (its
 * node slots set: hub/tsl/hub-lit.tsl.ts), an extension's hooks run in it (`{}` or
 * none: the plain light). The TSL materials not installed (the tests): unchanged
 */
export function litByHub<T extends MeshBasicMaterial>(
  material: T,
  extra?: HubLitExtra
): T {
  hubNodes()?.lit(material, extra);
  return material;
}
