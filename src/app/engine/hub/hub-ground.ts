import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
  Vector4,
} from "three";
import { HubLitExtra, hubNodes } from "./hub-node-materials";
import { IslandBiome } from "./island";
import { hubBiomeSlots, setHubBiomeCount } from "./hub-light";
import { applyHubPalettes } from "./hub-style";

/**
 * The island's natural ground: the biome color of each facet (its vertex color) varied
 * in the fragment shader by a small tiling noise texture sampled at three scales
 * (large patches ~1300 px, mid ~300 px, fine ~20-40 px, each rotated and offset: no
 * tiling seen), per biome: dry and lush patches, a grain, specks (dirt, litter, petals,
 * cinders), ripples and dunes on the sands, and rock on the steep facets (strata);
 * the red canyon's color bands by height (Gorge rouage's on its cliffs' rock alone:
 * its level ground is grass), the crystal waste's dark rock cracked in polygons
 * (black cracks).
 * The texture is mipmapped: the fine scales fade by themselves far away (no shimmer).
 *
 * An extension of `litByHub` (its albedo hook, hub/tsl/hub-ground.tsl.ts): modulates
 * the albedo before the weather's ground and the light. Water, lava (NO_BIOME) and glowing
 * fragments are left as they are. Modes:
 * - "terrain": the near chunks; the facets with `hubPlain` = 1 (painted roads, bridges,
 *   ice) only get a slight wear, those with `hubBank` = 1 (low banks by a river or a
 *   lake) no rock; the joins between two biomes blended (`hubMix`, below);
 * - "road": the road ribbons: their painted color with a slight wear;
 * - "far": the far island, cheaper (two fetches, no specks nor ripples).
 */

/**
 * The joins between two natural biomes ("terrain" mode): each vertex carries `hubMix`,
 * the facet's second biome (its integer part, the same at its 3 vertices) and how much
 * of it is around the vertex (its fraction: HUB_MIX_BASE + share * HUB_MIX_SPAN,
 * interpolated over the facet), from the biomes of the points around it (chunks.ts).
 * In a band of a few cells along the join, each fragment takes one biome or the other
 * by a threshold broken by the ground's noise (a jagged toon edge, no blur): its base
 * color, its look, its weather. One look evaluated per fragment; no texture fetch
 * more (the noise already read), ~12 ALU ops, a float attribute (4 bytes a vertex)
 * and a varying; the biomes' colors as a uniform array (a vector per biome).
 */
export const HUB_MIX_BASE = 0.02;

/**
 * A facet of ice's `hubPlain` (chunks.ts): painted as a road (a slight wear), and
 * mostly swept of the weather's snow (ICE_SWEPT): seen as the ice the kart rolls on
 */
export const ICE_PLAIN = 2;

/** The ice's facets: how much of the weather's cover is kept off */
export const ICE_SWEPT = 0.8;
export const HUB_MIX_SPAN = 0.96;

/** A vertex's `hubMix`: its facet's second biome, that biome's share around it (0..1) */
export function hubMix(biome2: number, share: number): number {
  return biome2 + HUB_MIX_BASE + Math.min(1, Math.max(0, share)) * HUB_MIX_SPAN;
}

export type HubGroundMode = "terrain" | "road" | "far";

interface GroundLook {
  /** Multiplies the color in the dry / light patches */
  dry: [number, number, number];
  /** Multiplies the color in the lush / dark patches */
  lush: [number, number, number];
  /** Patches' strength, grain's strength, ripples (sands), specks' density (0..1) */
  patches: number;
  grain: number;
  ripples: number;
  specks: number;
  speck: [number, number, number];
  /** The rock on the steep facets, its strata's strength */
  rock: [number, number, number];
  strata: number;
  /**
   * The crust cracked in polygons (0..1), color bands by height (the red canyon's
   * layers; under 0: on the steep facets' rock alone, Gorge rouage's cliffs)
   */
  cracks: number;
  bands: number;
  /** The cracks darker (0..1: the crystal waste's dark rock, black cracks) */
  deep: number;
  /**
   * Les pentes nues d'un sommet habillées par taches (0..1, un sol sans croûte
   * craquelée) : herbe rase dans les replats, éboulis gris sur les pentes, névés en
   * altitude
   */
  slopes: number;
  /**
   * Le sol calmé du style dessiné (étape 3c, 0..1) : sa part quand le style est
   * allumé (des aplats, de grandes taches, quelques motifs ; hub-ground.tsl.ts)
   */
  calm: number;
}

/**
 * The wind the desert's dunes face (tools/hub/island1_map.py DUNE_WIND: 20° on the
 * map, 0 east, 90 south), world (y = -map y): the sand's ripples run across it, the
 * dunes' slip faces look along it
 */
const DUNE_WIND = (20 * Math.PI) / 180;
/** Its direction (world xy), rounded to 4 decimals */
export const SAND_WIND_XY: readonly [number, number] = [
  Number(Math.cos(DUNE_WIND).toFixed(4)),
  Number((-Math.sin(DUNE_WIND)).toFixed(4)),
];

const NEUTRAL: GroundLook = {
  dry: [1.05, 1.04, 1],
  lush: [0.92, 0.92, 0.92],
  patches: 0.6,
  grain: 0.08,
  ripples: 0,
  specks: 0,
  speck: [0.5, 0.5, 0.5],
  rock: [0.52, 0.5, 0.47],
  strata: 0.05,
  cracks: 0,
  bands: 0,
  deep: 0,
  slopes: 0,
  calm: 1,
};

/** The looks by biome id (the island's biomes; others: neutral) */
const LOOKS: Record<string, Partial<GroundLook>> = {
  sea: { dry: [1.04, 1.03, 1], lush: [0.9, 0.9, 0.86], ripples: 0.5 },
  beach: {
    dry: [1.0, 0.97, 0.9],
    lush: [0.88, 0.83, 0.74],
    patches: 0.8,
    grain: 0.05,
    ripples: 1,
    specks: 0.025,
    speck: [0.98, 0.95, 0.9],
    rock: [0.72, 0.64, 0.52],
    strata: 0.08,
  },
  city: {
    dry: [1.03, 1.03, 1.03],
    lush: [0.92, 0.92, 0.94],
    patches: 0.4,
    grain: 0.06,
    specks: 0.02,
    speck: [0.42, 0.4, 0.42],
    rock: [0.55, 0.53, 0.55],
  },
  meadow: {
    dry: [1.08, 1.02, 0.78],
    lush: [0.78, 0.88, 0.72],
    patches: 1,
    grain: 0.1,
    specks: 0.035,
    speck: [0.48, 0.38, 0.25],
    rock: [0.52, 0.5, 0.46],
  },
  forest: {
    dry: [1.15, 0.95, 0.7],
    lush: [0.75, 0.85, 0.75],
    patches: 1,
    grain: 0.12,
    specks: 0.06,
    speck: [0.36, 0.27, 0.16],
    rock: [0.42, 0.4, 0.36],
  },
  sakura: {
    dry: [1.06, 1.0, 1.02],
    lush: [0.6, 1.05, 0.55],
    patches: 0.7,
    grain: 0.08,
    specks: 0.05,
    speck: [1.0, 0.86, 0.92],
    rock: [0.55, 0.5, 0.5],
  },
  taiga: {
    dry: [1.35, 1.0, 0.7],
    lush: [0.95, 1.15, 0.8],
    patches: 1,
    grain: 0.12,
    specks: 0.05,
    speck: [0.22, 0.18, 0.12],
    rock: [0.45, 0.46, 0.46],
  },
  rock: {
    slopes: 1,
    dry: [1.08, 1.05, 1.0],
    lush: [0.85, 0.86, 0.88],
    patches: 0.8,
    grain: 0.12,
    specks: 0.03,
    speck: [0.6, 0.62, 0.45],
    rock: [0.5, 0.47, 0.44],
    strata: 0.1,
  },
  // (never pure white: lit, the relief's bands would all be cut at the brightest)
  snow: {
    dry: [0.86, 0.9, 0.95],
    lush: [0.7, 0.79, 0.92],
    patches: 0.8,
    grain: 0.03,
    rock: [0.45, 0.46, 0.5],
    strata: 0.06,
  },
  jungle: {
    dry: [1.05, 1.12, 0.8],
    lush: [0.7, 0.8, 0.75],
    patches: 1,
    grain: 0.12,
    specks: 0.04,
    speck: [0.3, 0.22, 0.12],
    rock: [0.38, 0.4, 0.33],
  },
  volcano: {
    dry: [1.25, 0.9, 0.8],
    lush: [0.6, 0.6, 0.62],
    patches: 1,
    grain: 0.12,
    specks: 0.06,
    speck: [0.18, 0.17, 0.17],
    rock: [0.28, 0.25, 0.25],
    strata: 0.1,
  },
  desert: {
    dry: [1.0, 0.95, 0.88],
    lush: [0.9, 0.8, 0.68],
    patches: 0.9,
    grain: 0.05,
    ripples: 1.4,
    specks: 0.015,
    speck: [0.6, 0.45, 0.3],
    rock: [0.78, 0.52, 0.36],
    strata: 0.12,
  },
  swamp: {
    dry: [1.1, 1.05, 0.75],
    lush: [0.62, 0.6, 0.55],
    patches: 1,
    grain: 0.1,
    specks: 0.05,
    speck: [0.25, 0.3, 0.15],
    rock: [0.35, 0.34, 0.3],
  },
  // The glowing mushroom forest: dark moss, violet and teal patches, spores' specks
  mushroom: {
    dry: [0.95, 0.9, 1.15],
    lush: [0.55, 0.75, 0.8],
    patches: 1.1,
    grain: 0.12,
    specks: 0.08,
    speck: [0.55, 0.32, 0.75],
    rock: [0.3, 0.32, 0.38],
  },
  // Gorge rouage: the grass of its plateaus and terraces (dry and lush patches), its
  // cliffs an ochre red rock in thick strata, banded by height
  gorge: {
    dry: [1.16, 1.04, 0.7],
    lush: [0.8, 0.9, 0.74],
    patches: 0.9,
    grain: 0.1,
    specks: 0.03,
    speck: [0.5, 0.36, 0.24],
    rock: [0.66, 0.37, 0.24],
    strata: 0.16,
    bands: -1,
  },
  // The red canyon: red-brown sandstone in thin layers by height, a little sand
  redcanyon: {
    dry: [0.84, 0.83, 0.86],
    lush: [0.74, 0.72, 0.74],
    patches: 0.7,
    grain: 0.07,
    ripples: 0.25,
    specks: 0.03,
    speck: [0.42, 0.29, 0.23],
    rock: [0.56, 0.4, 0.34],
    strata: 0.08,
    bands: 1,
  },
  // The crystal waste: dark violet grey rock cracked in polygons (black cracks), pale
  // shards and crystal grit glinting
  crystalwaste: {
    dry: [1.06, 1.02, 1.1],
    lush: [0.82, 0.8, 0.88],
    patches: 0.7,
    grain: 0.1,
    specks: 0.07,
    speck: [0.8, 0.76, 0.92],
    rock: [0.28, 0.26, 0.32],
    strata: 0.07,
    cracks: 1,
    deep: 0.7,
  },
  // Lava Works' valley of forges: black cinders and slag, its crust cracked (black
  // cracks), rusty specks
  forgevalley: {
    dry: [1.12, 0.94, 0.92],
    lush: [0.7, 0.64, 0.66],
    patches: 0.9,
    grain: 0.12,
    specks: 0.06,
    speck: [0.56, 0.24, 0.14],
    rock: [0.26, 0.22, 0.23],
    strata: 0.06,
    cracks: 0.7,
    deep: 0.6,
  },
  // Valhalla's crater: dark slate, cracked, frost in its hollows; its cliffs darker
  // still, in thick layers
  helcrater: {
    dry: [1.1, 1.1, 1.16],
    lush: [0.78, 0.8, 0.88],
    patches: 0.8,
    grain: 0.12,
    specks: 0.06,
    speck: [0.78, 0.86, 0.92],
    rock: [0.17, 0.18, 0.23],
    strata: 0.09,
    cracks: 0.8,
    deep: 0.6,
  },
  // La bambouseraie (bamboo_biome.py) : un sol de sous-bois sombre et frais, vert de
  // jade, des taches de feuilles de bambou tombées (paille) et de mousse plus sombre
  bamboo: {
    dry: [1.16, 1.08, 0.74],
    lush: [0.7, 0.86, 0.76],
    patches: 0.9,
    grain: 0.08,
    specks: 0.075,
    speck: [0.86, 0.8, 0.46],
    rock: [0.42, 0.45, 0.4],
  },
  // La toundra (tundra_biome.py) : une plaine rase de lichens et de mousses, des taches
  // rousses (bouleaux nains, mousses d'automne) et vert olive, des plaques de neige
  // claires semées (ses taches), des pierres grises
  tundra: {
    slopes: 0.8,
    dry: [1.08, 0.96, 0.84],
    lush: [0.8, 0.86, 0.76],
    patches: 1,
    grain: 0.07,
    specks: 0.05,
    speck: [1.45, 1.5, 1.6],
    rock: [0.5, 0.5, 0.5],
    strata: 0.06,
  },
  // La côte de basalte (basalt_biome.py) : une lande rase et salée, vert de gris, ses
  // taches sombres de roche affleurante, ses lichens orange semés (ses taches), la
  // roche noire du basalte sur ses falaises, sa croûte fendue en polygones (les dessus
  // des colonnes)
  basalt: {
    dry: [1.06, 1.04, 0.96],
    lush: [0.62, 0.62, 0.66],
    patches: 1,
    grain: 0.07,
    specks: 0.028,
    speck: [1.9, 1.1, 0.5],
    rock: [0.4, 0.38, 0.42],
    strata: 0.03,
    cracks: 0.25,
  },
  // La Côte noire (east_coast.py) : un sable de lave presque noir, en rides, des grains
  // clairs qui brillent (ses taches), la roche sombre des coulées
  blacksand: {
    dry: [1.22, 1.18, 1.14],
    lush: [0.82, 0.82, 0.88],
    patches: 0.8,
    grain: 0.1,
    specks: 0.03,
    speck: [2.1, 2, 2],
    rock: [0.34, 0.31, 0.33],
    strata: 0.04,
  },
  // Les piliers de grès (sandstone_biome.py) : l'herbe verte et drue des corniches, ses
  // taches de mousse sombre et ses fleurs claires semées (ses taches) ; le grès ocre en
  // strates sur les falaises, les gorges et les buttes (ses bandes sur la roche des
  // pentes raides seulement, comme les falaises de Gorge rouage)
  sandstone: {
    dry: [1.12, 1.05, 0.82],
    lush: [0.78, 0.92, 0.74],
    patches: 0.9,
    grain: 0.08,
    specks: 0.05,
    speck: [1.5, 1.4, 1.05],
    rock: [0.8, 0.55, 0.33],
    strata: 0.2,
    bands: -1,
  },
  wasteland: {
    dry: [1.08, 1.04, 0.9],
    lush: [0.85, 0.92, 0.75],
    patches: 0.9,
    grain: 0.1,
    specks: 0.05,
    speck: [0.45, 0.4, 0.32],
    rock: [0.55, 0.5, 0.44],
  },
};

const slots = <T>(make: () => T) =>
  Array.from({ length: hubBiomeSlots() }, make);

/** The ground's uniforms (read by its TSL look: hub/tsl/hub-ground.tsl.ts) */
export const HUB_GROUND = {
  uHubGroundNoise: { value: makeNoise(256) },
  uGroundDry: { value: slots(() => new Color(1, 1, 1)) },
  uGroundLush: { value: slots(() => new Color(1, 1, 1)) },
  /** Patches, grain, ripples, specks */
  uGroundP: { value: slots(() => new Vector4(0, 0, 0, 0)) },
  uGroundSpeck: { value: slots(() => new Color(0.5, 0.5, 0.5)) },
  /** Rock (rgb), strata (a) */
  uGroundRock: { value: slots(() => new Vector4(0.5, 0.5, 0.5, 0)) },
  /**
   * Cracks, bands (under 0: on the rock alone), le calme du style dessiné (3c), the
   * cracks' darkness (sous 0 : les taches des pentes nues, `slopes`)
   */
  uGroundQ: { value: slots(() => new Vector4(0, 0, 0, 0)) },
  /** The biomes' own colors (linear): a join's other side */
  uGroundBase: { value: slots(() => new Color(1, 1, 1)) },
};

/**
 * The looks of the island's biomes, by their slot (the island's biome order); sizes the
 * shaders' biome slots to them (before the materials compile)
 */
export function setHubGroundBiomes(biomes: IslandBiome[]) {
  groundCalm.length = 0;
  setHubBiomeCount(biomes.length);
  // (le style dessiné : les palettes des biomes à leurs emplacements)
  applyHubPalettes(biomes.map(({ id }) => id));
  if (HUB_GROUND.uGroundDry.value.length !== hubBiomeSlots()) {
    HUB_GROUND.uGroundDry.value = slots(() => new Color(1, 1, 1));
    HUB_GROUND.uGroundLush.value = slots(() => new Color(1, 1, 1));
    HUB_GROUND.uGroundP.value = slots(() => new Vector4(0, 0, 0, 0));
    HUB_GROUND.uGroundSpeck.value = slots(() => new Color(0.5, 0.5, 0.5));
    HUB_GROUND.uGroundRock.value = slots(() => new Vector4(0.5, 0.5, 0.5, 0));
    HUB_GROUND.uGroundQ.value = slots(() => new Vector4(0, 0, 0, 0));
    HUB_GROUND.uGroundBase.value = slots(() => new Color(1, 1, 1));
  }
  biomes.forEach(({ id, color }, slot) => {
    const look: GroundLook = { ...NEUTRAL, ...LOOKS[id] };
    // (as the chunks' vertex colors: written as they are)
    HUB_GROUND.uGroundBase.value[slot].setRGB(
      color[0] / 255,
      color[1] / 255,
      color[2] / 255
    );
    HUB_GROUND.uGroundDry.value[slot].setRGB(...look.dry);
    HUB_GROUND.uGroundLush.value[slot].setRGB(...look.lush);
    HUB_GROUND.uGroundP.value[slot].set(
      look.patches,
      look.grain,
      look.ripples,
      look.specks
    );
    HUB_GROUND.uGroundSpeck.value[slot].setRGB(...look.speck);
    HUB_GROUND.uGroundRock.value[slot].set(...look.rock, look.strata);
    groundCalm[slot] = look.calm;
    HUB_GROUND.uGroundQ.value[slot].set(
      look.cracks,
      look.bands,
      calmOff ? 0 : look.calm,
      look.slopes > 0 ? -look.slopes : look.deep
    );
  });
}

/** Le calme de chaque biome de l'île (par emplacement) ; `calmOff` : tous à 0 */
const groundCalm: number[] = [];
let calmOff = false;

/**
 * Le sol calmé du style dessiné (étape 3c) gardé ou ôté, pour comparer (hubDebug.style
 * (true, true, false) : les étapes 3a et 3b seules) : un nombre par biome dans le
 * tampon du sol, rien à recompiler
 */
export function setHubGroundCalm(on: boolean) {
  calmOff = !on;
  groundCalm.forEach((calm, slot) => {
    HUB_GROUND.uGroundQ.value[slot].z = calmOff ? 0 : calm;
  });
}

/**
 * The extension of `litByHub` for a ground material: the ground's look and the
 * decals (hub/tsl/hub-ground.tsl.ts), another one chained after them
 */
export function withHubGround(
  mode: HubGroundMode,
  extra?: HubLitExtra
): HubLitExtra | undefined {
  const nodes = hubNodes();
  // (le sol et les routes lisent les ombres au sol à chaque pixel)
  return nodes
    ? nodes.chain(nodes.ground(mode), { shadow: "pixel" }, extra)
    : undefined;
}

/**
 * A tiling noise texture: 4 channels of value noise (2 octaves, periods 8, 32, 64, 8
 * lattice cells over the tile, seeded), equalized (uniform values: a threshold is a
 * coverage)
 */
function makeNoise(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const periods = [8, 32, 64, 8];
  periods.forEach((period, channel) => {
    const values = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        values[y * size + x] =
          valueNoise(x, y, size, period, channel * 2 + 1) +
          0.5 * valueNoise(x, y, size, period * 2, channel * 2 + 2);
      }
    }
    const order = [...values.keys()].sort((a, b) => values[a] - values[b]);
    order.forEach((index, rank) => {
      data[index * 4 + channel] = Math.floor((rank * 256) / order.length);
    });
  });
  const texture = new DataTexture(
    data,
    size,
    size,
    RGBAFormat,
    UnsignedByteType
  );
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Tiling value noise at a texel (0..1), `period` lattice cells over `size` texels */
function valueNoise(
  x: number,
  y: number,
  size: number,
  period: number,
  seed: number
): number {
  const fx = (x * period) / size;
  const fy = (y * period) / size;
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const tx = smooth(fx - i);
  const ty = smooth(fy - j);
  const i1 = (i + 1) % period;
  const j1 = (j + 1) % period;
  const a = hash(i, j, seed);
  const b = hash(i1, j, seed);
  const c = hash(i, j1, seed);
  const d = hash(i1, j1, seed);
  return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
}

function smooth(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function hash(i: number, j: number, seed: number): number {
  let h =
    Math.imul(i, 374_761_393) ^
    Math.imul(j, 668_265_263) ^
    Math.imul(seed, 1_013_904_223);
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
}
