import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DataTexture,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearSRGBColorSpace,
  Matrix4,
  MeshBasicMaterial,
  NearestFilter,
  NoColorSpace,
  Object3D,
  Quaternion,
  SRGBColorSpace,
  Texture,
  Vector3,
} from "three";
import { LowPolyBuilder, PropBuilder, Vec } from "../world/lowpoly";
import { CASTLE_PROPS } from "../world/props/castle";
import { DOJO_PROPS } from "../world/props/dojo";
import { HARBOUR_PROPS } from "../world/props/harbour";
import { ICE_PROPS } from "../world/props/ice";
import {
  FLOOR_PROPS,
  Island,
  IslandProp,
  IslandSite,
  NO_BIOME,
  propSlope,
  propVariant,
  SLOPED_PROPS,
} from "./island";
import type { HubLandmarks, Landmark, PropHider } from "./hub-landmarks";
import { withoutSmallPieces } from "./hub-far-pieces";
import { LAMP, LAMP_IDS, litByHub } from "./hub-light";
import { hubNodes } from "./hub-node-materials";
import {
  GRAIN_ALONG_MATERIALS,
  MATERIAL,
  withMaterialGrain,
} from "./hub-materials";
import {
  PLATFORM_PROPS,
  PlatformLens,
  PlatformRidge,
  PlatformStrip,
  platformStrips,
} from "./hub-platforms";
import { SITE_COLORS } from "./hub-markers";
import { propGround } from "./hub-tunnels";
import { CAVE_BAT_SCARE } from "./hub-mine-bats";
import { WILD_SIZES, WILDLIFE } from "./hub-wildlife";
import { DataModel, LIVESTOCK_MODELS } from "./livestock-models";
import { OUTLINE_SILHOUETTE_BIOME } from "../render/outline";

/**
 * The model being built is the lighter profiles' (propModel's `lighter`, near): a few
 * heavy details drawn simpler (a grandstand's crowd: tinaGrandstand)
 */
let lighterModels = false;

/**
 * The island's props (trees, rocks, lampposts...) near the kart: one low-poly model per
 * type, drawn as instances (one draw per type), placed again when the kart has moved
 * far enough.
 */

/** Props drawn within this distance of the kart (map px) */
const DEFAULT_RANGE = 2600;
/** The instances are placed again when the kart has moved this far (map px) */
const REPLACE_DISTANCE = 300;
/** At most this many props of one type drawn */
export const MAX_PER_TYPE = 12_000;
/**
 * A type's mesh holds this many instances at first, grown (to a power of 2) when more
 * are near: most types have a few dozen on the whole island, a full-size buffer each
 * (12 000 matrices, 0.8 MB) weighed 110 MB on the GPU and was sent again whole at each
 * placement
 */
export const FIRST_CAPACITY = 64;
/** The low props (their model at most this tall, model units)... */
export const LOW_PROP_HEIGHT = 10;
/**
 * ...but these, low as they are, drawn as far as the rest: the bridges and piers over
 * the water (a gap in the road afar), the floating rocks, a waterfall's foam and mist
 */
const SEEN_AFAR = new Set([
  "bridgestone",
  "bridgewood",
  "bridgedeck",
  "parapet",
  "pier",
  "foam",
  "mist",
]);

/** The instances a type's mesh holds to draw `needed`: a power of 2, within bounds */
export function propCapacity(needed: number): number {
  let capacity = FIRST_CAPACITY;
  while (capacity < needed && capacity < MAX_PER_TYPE) {
    capacity *= 2;
  }
  return Math.min(capacity, MAX_PER_TYPE);
}

/**
 * The distance a type's props are drawn within (px): the range, a share of it for the
 * small things (DETAIL_RANGE) and the creatures (FAUNA_RANGE), the profile's share
 * `low` for the other low props (a fence, a hedge, a bush: barely seen afar) but never
 * for the floors the kart drives on nor those seen afar (SEEN_AFAR)
 */
export function propTypeRange(
  type: string,
  range: number,
  height: number,
  low: number
): number {
  if (DETAIL_TINTS[type]) {
    return range * DETAIL_RANGE;
  }
  if (FAUNA[type]) {
    return range * (FAUNA[type].range ?? FAUNA_RANGE);
  }
  if (height <= LOW_PROP_HEIGHT && !FLOOR_PROPS[type] && !SEEN_AFAR.has(type)) {
    return range * low;
  }
  return range;
}

/**
 * A variant drawn in its own mesh's range (px, SPLIT_VARIANTS; `height`: its own
 * model's, model units): a low one (a dry-stone wall, a row of solar panels, a log
 * pile) as near as the low props (propTypeRange), unless a floor the kart drives on
 * (FLOOR_PROPS: a landing pad) or a type seen afar; the type's range otherwise
 */
export function variantRange(
  type: string,
  variant: number,
  range: number,
  height: number,
  low: number
): number {
  return height <= LOW_PROP_HEIGHT &&
    FLOOR_PROPS[type]?.[variant] === undefined &&
    !SEEN_AFAR.has(type)
    ? range * low
    : range;
}

/**
 * The props moved by the wind: how far their top bends at full strength (world px), how
 * much their leaves flutter (world px). The bend grows from the foot (still) to the top
 * (the model's height), the leaves (high vertices) shiver on top of it. Drawn in parts
 * (PARTS): `height` the bend's full height when not the model's (its tallest part's),
 * `still` the variant bits that stay still (their parts never moved). `trample`: the
 * low plants the kart drives through, laid down along its trail (hub-trample.ts) by this
 * much at most (world px).
 */
interface Sway {
  bend: number;
  leaves: number;
  height?: number;
  still?: number;
  trample?: number;
}

const SWAY: Record<string, Sway> = {
  pine: { bend: 4, leaves: 0.6 },
  snowpine: { bend: 3, leaves: 0.4 },
  oak: { bend: 5, leaves: 1.2 },
  birch: { bend: 6, leaves: 1.4 },
  palm: { bend: 9, leaves: 1.8 },
  jungletree: { bend: 5, leaves: 1.2 },
  sakura: { bend: 5, leaves: 1.4 },
  deadtree: { bend: 1.5, leaves: 0 },
  bush: { bend: 2.5, leaves: 0.8 },
  reed: { bend: 6, leaves: 0.6, trample: 4 },
  grass: { bend: 4, leaves: 0.5, trample: 3.5 },
  flowers: { bend: 3, leaves: 0.6, trample: 3 },
  fern: { bend: 2, leaves: 0.6, trample: 3 },
  bamboo: { bend: 6, leaves: 1 },
  reeds: { bend: 4.5, leaves: 0.5, trample: 3.5 },
  // (the swamp's trees: their crowns heavy, their hanging moss shivering)
  swamptree: { bend: 2, leaves: 0.9 },
  // (the woods' variety: its trees sway, its trunks on the ground and stumps barely;
  // drawn in parts, see partSwayMaterial)
  woodland: { bend: 5, leaves: 1.2, height: 32.5 },
  // (Forêt Potage: the giant carrots' leaves (2) and the broccoli trees' crowns (4)
  // swaying, ~30 high; the soup pot (1) and the vegetable heaps (8) still)
  soupprop: { bend: 3, leaves: 0.8, height: 30, still: 1 | 8 },
  // (Forêt Potage's circuit's pieces: its leeks' leaves and bells swaying, ~40 high;
  // the cabbages, pumpkins, low walls and gourd lanterns still)
  potageprop: {
    bend: 2.4,
    leaves: 0.8,
    height: 40,
    still: 4 | 8 | 16 | 32 | 64,
  },
  // (Wukong's bamboo grove: its giant clumps swaying, ~50 high; his perches (he lands
  // on their top), the shrine, its rubble, the shoots and the lanterns still)
  bamboogrove: {
    bend: 5,
    leaves: 1,
    height: 50,
    still: 2 | 4 | 8 | 16 | 32 | 64,
  },
};

const BARK = "#6b4a2b";
const BARK_DARK = "#4e3520";
const PINE = "#2f6b45";
const PINE_DARK = "#24553a";
const SNOW = "#eef3f7";
const WOOD = "#8a5a2b";
const WOOD_DARK = "#5e3a1c";
const WOOD_LIGHT = "#b07a44";
/** The buildings' colors */
const GLASS = "#3fa0b8";
const GLASS_DARK = "#24607a";
const LIT_WARM = "#ffd27a";
const LAMP_WARM = "#ffe9a6";
const LAMP_RED = "#ff4a3a";
const ROOF_BOX = "#9aa3ab";
const SANDSTONE = "#d9c29a";
const SANDSTONE_LIGHT = "#efe0c0";
const WINDOW_DARK = "#3d4f5c";
const WINDOW_BLUE = "#7fb0d0";
const SHOP_GLASS = "#f6e7b0";
const BRICK = "#a8483a";
const BRICK_DARK = "#7e352b";
const CONCRETE = "#d8d0c4";
const MINT = "#a8dcc4";
const STEEL = "#7f94a8";
const STEEL_DARK = "#687c90";
const AWNING_RED = "#d8342f";
const THATCH = "#9a7440";
const THATCH_DARK = "#7a5a30";
const BARN_RED = "#b03a2e";
const TRIM = "#f4f1ea";
const STONE_GREY = "#9a958a";
/**
 * Model units: the big solids still standing on a slope by a road, the water or the
 * lava (where the ground may not be levelled, tools/hub/footings.py) have their base
 * (a plinth, a foot, stilts) carried down this far, hidden under flat ground, so their
 * downhill side never floats (no extra triangle: their base's walls only longer;
 * footings.py PLINTHS lists them)
 */
const FOOTING_Z = -35;
const SAIL = "#efe6d0";
/** The bridges' stone, concrete and curbs */
const BRIDGE_STONE = "#a49c8e";
const BRIDGE_STONE_LIGHT = "#c4bba9";
const BRIDGE_STONE_DARK = "#7b7468";
const BRIDGE_CURB = "#bdb6aa";
const BRIDGE_PIER = "#a9a297";
/** The mountain roads' retaining walls, avalanche galleries and their backfill */
const WALL_STONE = "#8f897e";
const WALL_STONE_DARK = "#6f6a61";
const GALLERY_CONCRETE = "#bdb8ae";
const GALLERY_SHADE = "#8f8b83";
const SCREE = "#7d776d";
/** The glowing mushrooms: their stems (dark, lit), their glowing parts (tinted) */
const GLOW_STEM = "#3e5257";
const GLOW_STEM_DARK = "#2c3b40";
const GLOW_CAP = "#7a7a7a";
const GLOW_CAP_EDGE = "#a8a8a8";
const GLOW_GILL = "#ffffff";
const GLOW_GILL_DIM = "#c4c4c4";
/** The glowing mushrooms' colors (a prop's 6th number: its index) */
const GLOW_TINTS = [
  "#c8ff3a",
  "#39ff7a",
  "#2ee6d6",
  "#9b5cff",
  "#ff4fd8",
  "#ff8a2a",
  "#ffe14a",
].map((hex) => new Color(hex));
/** The props whose glowing parts take their instance's tint */
const TINTED = new Set([
  "glowgiant",
  "glowtall",
  "glowshroom",
  "glowcluster",
  // (the crystal waste's clusters: amethyst, cyan, pink)
  "crystal",
  // (the swamp's glowing reeds: green, cyan)
  "glowreed",
]);

/** The falls' water and foam */
const FALL_WATER = "#8cc8e8";
const FALL_LIGHT = "#b8e0f4";
const FALL_LIP = "#e4f4fc";
const FOAM = "#f6fbff";
const FOAM_SHADE = "#dcecf6";
/** The mist at a fall's foot (drawn translucent: MIST_OPACITY) */
const MIST = "#eef6fb";
const MIST_SPRAY = "#f8fcff";
const MIST_OPACITY = 0.22;
/**
 * Tharsis' dust devils (tools/hub/mars_relief.py): a twisting column of red dust,
 * translucent (DUST_DEVIL.opacity, fading out up the column), turning, swaying and
 * wandering round its loop in the shader (dustDevilMaterial). Model units: its foot
 * (under its prop's ground: the ground along its loop a little lower), its height, its
 * loop's half axes (along its x, its y: mars_relief.py DEVIL_LOOP, KEEP IN STEP), a
 * lap's period (s), its turn (rad/s) and its twist (rad per unit up), its life's
 * period (s: falling away and rising again)
 */
export const DUST_DEVIL = {
  foot: -5,
  height: 46,
  loop: [60, 34],
  period: 85,
  spin: 2.4,
  twist: 0.08,
  life: 41,
  opacity: 0.55,
  sides: 7,
} as const;
const DUST = "#c97a52";
const DUST_LIGHT = "#e3a47c";
const DUST_SKIRT = "#b8693f";
/**
 * The mist's sheets: x, y, radius, height, z (model units): low and thin over the
 * pool (thicker or higher, the overlapping sheets and sprays read as a white cloud
 * hiding the foot of the fall)
 */
const MIST_SHEETS: readonly (readonly [
  number,
  number,
  number,
  number,
  number,
])[] = [
  [0, 2, 10.5, 2, 2],
  [-7, 7, 7, 1.7, 1.5],
  [7, 6, 7.5, 1.8, 1.7],
];
/** The two sprays rising by the veil: x (±), y, radius, height, z (model units) */
const MIST_SPRAYS = [5, -4, 3.4, 3.6, 5] as const;

/** The desert's ruins: weathered sandstone */
const RUIN = "#cfb283";
const RUIN_LIGHT = "#e3cc9f";
const RUIN_DARK = "#ae8f62";

/** The small things on the ground: stones, dead wood, bones */
const PEBBLE = "#9a958c";
const PEBBLE_LIGHT = "#b4afa5";
const PEBBLE_DARK = "#7c776f";
const DEADWOOD = "#7a5c40";
const DEADWOOD_DARK = "#5c432e";
const LEAVES = ["#a8743a", "#8f5a2c", "#b98a44", "#7d4f2a"];
const WOOD_CUT = "#d2ae7a";
const MOSS = "#5f8a3a";
const MUSHROOM_STEM = "#e6dcc6";
const MUSHROOM_CAP = "#9a6a3e";
const BONE = "#ece6d6";
const BONE_DARK = "#d4ccb8";

/** The banks: reeds and bulrushes, water lilies (banks.py) */
const REED_BLADE = "#7a9a42";
const REED_BLADE_DARK = "#5f8236";
const REED_STEM = "#8a9a4e";
const CATTAIL = "#6a4428";
const LILY_PAD = "#4f8f3a";
const LILY_PAD_LIGHT = "#68a845";
const LILY_PAD_DARK = "#3d7631";
const LILY_PETAL = "#f8eef2";
const LILY_PETAL_PINK = "#ef9cc0";
const LILY_HEART = "#ffd24a";

/** The desert's oases, statues and camps: mud brick, carved stone, goat-hair tents */
const ADOBE = "#c8955f";
const ADOBE_LIGHT = "#dcae78";
const ADOBE_DARK = "#a87444";
const ARCH_DARK = "#3a2a20";
const COURTYARD = "#d9bb8c";
const POOL = "#3f8fb0";
/** The caravanserai's gate: its passage open up to this height (model units) */
const GATE_OPEN = 14;
const COLOSSUS = "#b9a07a";
const COLOSSUS_LIGHT = "#d2bb93";
const COLOSSUS_DARK = "#8f7a5a";
const SAND = "#deb068";
const EMBER = "#ffb347";
const TENT = "#4e372b";
const TENT_DARK = "#33241c";
const TENT_STRIPE = "#c0563a";
const TENT_LIGHT = "#e6d2a8";
/** The farms: hay, the animals (pale: tinted per instance), the garden's rows */
const HAY = "#e2be5c";
const HAY_LIGHT = "#f0d27a";
const HAY_DARK = "#b8923e";
const SOIL = "#7a5636";
const LEAF = "#5fa040";
const LEAF_DARK = "#3f7f30";
// (the vegetable gardens' own pieces: potagerParts)
const TOMATO = "#d8402c";
const SCARECROW_SHIRT = "#4f74a8";
const SCARECROW_HAT = "#6a4a2a";
// The coast's lighthouses, fishing huts, piers and wrecks
const LIGHTHOUSE_RED = "#c8322b";
const LIGHTHOUSE_DARK = "#3a3f46";
const LANTERN = "#fff1b8";
const BEAM = "#fff6d2";
const DRIFTWOOD = "#9c7b56";
const DRIFTWOOD_DARK = "#6f5438";
const SLATE = "#56636e";
const SLATE_DARK = "#3e4852";
const NET = "#cfc6a8";
const BOAT_BLUE = "#3f6fa8";
const BOAT_RED = "#b8402f";
const WRECK = "#5e4632";
const WRECK_DARK = "#3e2e21";
const WRECK_LIGHT = "#7d6248";
const RAG = "#d6ccb2";
// The alien ship crashed in its crater, its debris (alien_crash.py)
const ALIEN_HULL = "#aab5c3";
const ALIEN_HULL_LIGHT = "#c8d1dc";
const ALIEN_HULL_DARK = "#737f90";
const ALIEN_TRIM = "#4b5364";
const ALIEN_INNER = "#262b36";
const ALIEN_RIB = "#b5793f";
const ALIEN_GLASS = "#2f8a86";
const ALIEN_LIGHT = "#7dffe0";
const ALIEN_AMBER = "#ffc65a";
const ALIEN_ENGINE = "#b88cff";
const ALIEN_DEAD = "#3a414d";
const SAND_DARK = "#c49558";
/** The red canyon's sandstone: its layers from the foot up, the hard caprock */
const CANYON_STRATA = ["#b8603a", "#c46c3e", "#d68c54", "#a8532f", "#c97a4a"];
const CANYON_DARK = "#8c4128";
const CAPROCK = "#8a6a55";
const CAPROCK_LIGHT = "#a68670";
/** The crystal waste (crystal_waste.py): its dark rock, the crystals' facets (white
 * and greys, glowing: tinted per instance), the petrified wood (tinted per instance) */
const CRYSTAL_ROCK = "#4a4452";
const CRYSTAL_ROCK_DARK = "#38333f";
const CRYSTAL_FACETS = [
  "#ffffff",
  "#b4b4b4",
  "#dedede",
  "#929292",
  "#c8c8c8",
  "#a2a2a2",
];
const CRYSTAL_TIP = "#f2f2f2";
const PETRIFIED_BARK = "#8c7d70";
const PETRIFIED_BARK_DARK = "#6e6258";
const PETRIFIED_CUT = "#d6c4b4";
const PETRIFIED_RING = "#a8907e";
// The inhabited mountain (mountain_sites.py)
const CHALET_WOOD = "#9a6234";
const CHALET_WOOD_DARK = "#6e4224";
const CHALET_STONE = "#a8a296";
const CHALET_STONE_LIGHT = "#c2bdb2";
const CHALET_ROOF = "#4f3a2e";
const CHALET_SHUTTER = "#3f6e4a";
const GERANIUM = "#e0382f";
const CABLE_DARK = "#2a2d33";
/**
 * The cable car's line (mountain_sites.py: the same numbers, model units at the
 * stations' scale 1): its two cables `rail` apart from its axis leave the valley
 * station `front` ahead of its centre, `anchor` high, and climb `slope` per unit
 * along, over `span` (to the summit station's frame); a pylon carries them `pylon`
 * high; a cabin's round trip lasts `trip` units of the wind's phase
 */
const CABLE = {
  front: 16,
  anchor: 24,
  rail: 5,
  span: 800,
  slope: 0.25,
  pylon: 40,
  trip: 56,
};
/**
 * The small things' colors per instance (a prop's 6th number: its index), multiplying
 * their model's (linear, 1: as built)
 */
/** A prop type's instance colors (linear multipliers, by its 6th number) */
export type PropTints = readonly (readonly [number, number, number])[];
const DETAIL_TINTS: Record<string, PropTints> = {
  // (grey, sand, dark basalt, wet river stones, pale, red)
  pebbles: [
    [1, 1, 1],
    [1.22, 1.1, 0.86],
    [0.55, 0.5, 0.5],
    [0.82, 0.88, 0.92],
    [1.3, 1.28, 1.22],
    // (the red canyon's)
    [1.45, 0.78, 0.58],
  ],
  // (brown, autumn orange, dark and wet, dry and pale)
  deadwood: [
    [1, 1, 1],
    [1.25, 0.9, 0.6],
    [0.7, 0.68, 0.62],
    [1.2, 1.15, 1],
  ],
  // (as cut, darker and older, paler)
  log: [
    [1, 1, 1],
    [0.75, 0.72, 0.68],
    [1.15, 1.1, 1.05],
  ],
  // (bleached, sand-stained, ash-grey)
  bones: [
    [1, 1, 1],
    [1, 0.92, 0.78],
    [0.72, 0.7, 0.68],
  ],
  // (green, dry and straw-yellow, dark and lush: banks.py)
  reeds: [
    [1, 1, 1],
    [1.3, 1.12, 0.72],
    [0.78, 0.92, 0.8],
  ],
  // (green, a bluer green, a yellowing green)
  lilypads: [
    [1, 1, 1],
    [0.86, 1, 1.02],
    [1.14, 1.08, 0.82],
  ],
  // (cabbages, lettuces, kale, beetroots)
  croprow: [
    [1, 1, 1],
    [1.35, 1.3, 0.85],
    [0.6, 0.8, 0.75],
    [1.25, 0.62, 0.7],
  ],
  // (the alien ship's debris: its steel, copper, a green alloy, a blue one; the red
  // kept at 1: their glowing parts' color decoded unchanged)
  aliendebris: [
    [1, 1, 1],
    [1, 0.8, 0.62],
    [1, 1.12, 0.96],
    [1, 1.06, 1.14],
  ],
};
/**
 * Colors per instance of a few full-size props (their 6th number: its index), as
 * DETAIL_TINTS but drawn as far as the other props (desert_biomes.py): the rocks
 * as they are, white (the snow's), red sandstone (the red canyon, Gorge rouage); the
 * fairy chimneys' shades; the tall jagged rocks as built (the volcano's dark peaks) or
 * red-brown sandstone (Cratère's, circuits.py) or ice blue (Patinoire Glacier's
 * crystals); the crystal waste's dark violet grey
 * rocks and its petrified wood, rust, ochre or amethyst (crystal_waste.py: its 6th
 * number + 3 for a standing stump, its PARTS bit)
 */
const PROP_TINTS: typeof DETAIL_TINTS = {
  rock: [
    [1, 1, 1],
    [3.6, 3.95, 4.5],
    [2.1, 0.65, 0.42],
    [0.72, 0.66, 0.88],
    // (the black slag heaps of Lava Works' valley of forges)
    [0.3, 0.28, 0.3],
    // (a dusty rust: the Mars of the south-west's, matching its red ground,
    // mars_base.py)
    [1.25, 0.72, 0.56],
    // (Gorge rouage's brown sandstone, its cliffs' feet: gorge.py; the red 2 was
    // too bright an orange in the sun)
    [1.28, 0.78, 0.57],
    // (moussu, vert gris : la bambouseraie, bamboo_biome.py)
    [0.82, 1.08, 0.7],
  ],
  boulder: [
    [1, 1, 1],
    // (a soft bluish white: the snow's and Patinoire Glacier's snowy boulders and
    // ice blocks; stronger, they turned a saturated cyan)
    [2.05, 2.3, 2.75],
    [2.9, 0.95, 0.6],
    [0.7, 0.64, 0.86],
    [0.3, 0.28, 0.3],
    // (the Mars of the south-west's dusty rust, mars_base.py)
    [1.3, 0.76, 0.6],
    // (Gorge rouage's brown sandstone, gorge.py)
    [1.75, 1.08, 0.78],
  ],
  petrified: [
    [1.45, 0.82, 0.6],
    [1.4, 1.12, 0.62],
    [1.08, 0.8, 1.42],
  ],
  hoodoo: [
    [1, 1, 1],
    [1.12, 1.04, 0.92],
    [0.86, 0.8, 0.82],
  ],
  spire: [
    [1, 1, 1],
    [2.6, 1.45, 0.85],
    [3.1, 4.3, 4.5],
  ],
  // (the swamp's trees, swamp_glow.py: olive, grey-blue and moss-laden, a bald
  // cypress turning russet)
  swamptree: [
    [1, 1, 1],
    [0.86, 0.96, 1.02],
    [1.3, 0.9, 0.62],
  ],
};
/** The small things are drawn within this share of the props' range only */
const DETAIL_RANGE = 0.45;

/** The models: built at the origin, ground at z 0, scale 1 */
const MODELS: Record<string, (b: LowPolyBuilder, o: Vec) => void> = {
  pine: (b, o) => pine(b, o, false),
  snowpine: (b, o) => pine(b, o, true),
  // (the broadleaves rounder for the drawn style's outlines, 3f: roundTree, their
  // crowns' balls and trunks where they were; LowPolyBuilder's tree the oak)
  oak: (b) =>
    roundTree(
      b,
      [
        {
          path: [
            [0, 0, 0],
            [0, 0, 15],
          ],
          radii: [2.4, 1.7],
          sides: 8,
          color: OAK_WOOD,
        },
      ],
      [
        [[0, 0, 21], 12, 8, OAK_LEAF_DARK],
        [[6, 0, 25], 8, 6, OAK_LEAF],
        [[-5, -4, 19], 7, 5, "#4cbb44"],
      ]
    ),
  birch: (b) =>
    roundTree(
      b,
      [
        {
          path: [
            [0, 0, 0],
            [0, 0, 17],
          ],
          radii: [1.4, 1.05],
          sides: 7,
          color: "#e8e4da",
        },
      ],
      [
        [[0, 0, 22], 7, 9, "#7fbf4d"],
        [[3, 2, 17], 5, 5, "#6aaa3f"],
      ]
    ),
  palm: (b) => palmTree(b),
  jungletree: (b) =>
    roundTree(
      b,
      [
        {
          path: [
            [0, 0, 0],
            [0, 0, 25],
          ],
          radii: [3, 2.1],
          sides: 8,
          color: BARK_DARK,
        },
      ],
      [
        [[0, 0, 30], 15, 7, "#1f7a3e"],
        [[7, 3, 25], 9, 5, "#2a8f48"],
        [[-6, -4, 27], 9, 5, "#1b6b37"],
      ]
    ),
  sakura: (b) =>
    roundTree(
      b,
      [
        {
          path: [
            [0, 0, 0],
            [0, 0, 9],
            [3, 1.2, 14],
          ],
          radii: [2.2, 1.7, 1.2],
          sides: 7,
          color: "#5a3a33",
        },
      ],
      [
        [[0, 0, 19], 11, 7, "#f2a7c3"],
        [[6, 3, 18], 7, 5, "#f7c1d5"],
        [[-5, -3, 16], 7, 5, "#e88fb2"],
      ]
    ),
  cactus: (b) => b.add({ type: "cactus", x: 0, y: 0 }),
  deadtree: (b, o) => {
    b.prism(o, [0, 0, 16], 1.8, 1, 5, "#5b5048");
    b.prism([0, 0, 9], [5, 1, 15], 0.9, 0.5, 4, "#5b5048");
    b.prism([0, 0, 12], [-4, -2, 18], 0.8, 0.4, 4, "#4c433c");
  },
  // (LowPolyBuilder's bush, less rough: rounder for the drawn style's outlines, 3f)
  bush: (b) => {
    b.blob([0, 0, 2], 4, 3, "#3fae3a", ROCK_ROUGHNESS);
    b.blob([3, 1, 1.5], 3, 2.4, "#2a7d2c", ROCK_ROUGHNESS);
  },
  // (LowPolyBuilder's rock and boulder, less rough: rounder, their faces under the
  // drawn style's outline threshold, 3f)
  rock: (b) => b.blob([0, 0, 2], 6, 4.5, "#7d776f", ROCK_ROUGHNESS),
  boulder: (b) => b.blob([0, 0, 5], 10, 9, "#6c665f", ROCK_ROUGHNESS),
  reed: (b) => {
    for (const [x, y, h] of [
      [0, 0, 9],
      [1.5, 1, 7],
      [-1.2, 1.4, 8],
      [0.8, -1.5, 6],
    ]) {
      b.prism([x, y, 0], [x * 1.2, y * 1.2, h], 0.35, 0.2, 3, "#6f8a3a");
      b.prism(
        [x * 1.2, y * 1.2, h - 2],
        [x * 1.2, y * 1.2, h],
        0.6,
        0.6,
        4,
        "#5b3d22"
      );
    }
  },
  mushroom: (b, o) => {
    b.prism(o, [0, 0, 14], 3.5, 3, 7, "#efe6d2");
    b.blob([0, 0, 16], 14, 6, "#d8342f");
    b.blob([5, 3, 20], 2, 1.2, "#ffffff", 0.1, true);
    b.blob([-4, 4, 19], 1.8, 1.1, "#ffffff", 0.1, true);
    b.blob([-2, -5, 20], 2, 1.2, "#ffffff", 0.1, true);
  },
  lamppost: (b, o) => {
    b.prism(o, [0, 0, 26], 0.9, 0.7, 6, "#3a3d4a");
    b.prism([0, 0, 25], [4, 0, 26], 0.6, 0.6, 4, "#3a3d4a");
    b.blob([4, 0, 25], 1.8, 1.4, "#ffe9a6", 0.1, true);
  },
  // ---- Buildings: each one's front (door, shop window, awning) faces +y, its
  // walls inside its footprint (half-extents, see each one), from a little under the
  // ground (the slopes) ----
  /** 22 × 22, ~100 high: a glass skyscraper */
  tower: (b) => {
    const h = 21;
    // The lobby, the glass shaft, its floors' dark bands
    b.box([0, 0, -3], 44, 44, 11, 0, "#34414c");
    panel(b, 22, 22, "front", 0, 10, 0, 7, LIT_WARM, true);
    panel(b, 22, 22, "front", 0, 14, 7, 8.5, "#d9dee2");
    b.box([0, 0, 8], h * 2, h * 2, 84, 0, GLASS);
    for (let z = 13; z < 92; z += 7) {
      band(b, h, h, z, z + 2, GLASS_DARK);
    }
    // A few lit windows
    for (const [side, u, z] of [
      ["front", -12, 15],
      ["front", 6, 36],
      ["front", -4, 64],
      ["right", 9, 22],
      ["right", -13, 50],
      ["back", 2, 29],
      ["back", -10, 71],
      ["left", 12, 43],
      ["left", -6, 78],
    ] as [Side, number, number][]) {
      panel(b, h, h, side, u, 6, z, z + 4.5, LIT_WARM, true, 0.35);
    }
    // The crown, a setback, AC boxes, an antenna
    b.box([0, 0, 92], 44, 44, 2, 0, "#c9d3da");
    b.box([0, 0, 94], 26, 26, 6, 0, "#5d7686");
    b.box([-13, 12, 94], 8, 6, 3.5, 0, ROOF_BOX);
    b.box([13, -12, 94], 6, 8, 3.5, 0, ROOF_BOX);
    b.prism([4, -4, 100], [4, -4, 116], 0.8, 0.3, 3, "#d8dde2");
    b.box([4, -4, 115.5], 1.2, 1.2, 1.2, 0, LAMP_RED);
  },
  /** 20 × 20, ~80 high: a sandstone office tower, stepped */
  tower2: (b) => {
    const tiers: [number, number, number][] = [
      [20, -3, 55],
      [15, 55, 68],
      [10, 68, 78],
    ];
    for (const [half, z0, z1] of tiers) {
      b.box([0, 0, z0], half * 2, half * 2, z1 - z0, 0, SANDSTONE);
      b.box(
        [0, 0, z1],
        half * 2 + 1.6,
        half * 2 + 1.6,
        1.5,
        0,
        SANDSTONE_LIGHT
      );
    }
    // Window columns, crossed by the floors' bands
    for (const side of SIDES) {
      for (const u of [-11, 0, 11]) {
        panel(b, 20, 20, side, u, 5, 4, 53, WINDOW_DARK);
      }
      for (const u of [-6, 6]) {
        panel(b, 15, 15, side, u, 5, 58, 66, WINDOW_DARK);
      }
    }
    // (their panes lit at night, floor by floor, between the bands)
    SIDES.forEach((side, s) => {
      [-11, 0, 11].forEach((u, k) => {
        for (let f = 0; f < 6; f++) {
          const z = f ? 4.6 + 8 * f : 5;
          lampPanel(
            b,
            s * 5 + k * 3 + f,
            20,
            20,
            side,
            u,
            3.6,
            z,
            z + 4.4,
            WINDOW_DARK,
            0.35
          );
        }
      });
    });
    for (let z = 11; z < 53; z += 8) {
      band(b, 20, 20, z, z + 1.6, SANDSTONE_LIGHT, 0.5);
    }
    for (const [side, u, z] of [
      ["front", -11, 13],
      ["front", 11, 37],
      ["right", 0, 21],
      ["back", -11, 45],
      ["left", 11, 29],
      ["left", -6, 59],
    ] as [Side, number, number][]) {
      panel(
        b,
        z > 55 ? 15 : 20,
        z > 55 ? 15 : 20,
        side,
        u,
        5,
        z,
        z + 5,
        LIT_WARM,
        true,
        0.35
      );
    }
    // The entrance, its canopy; a flagpole on top
    panel(b, 20, 20, "front", 0, 6, -1, 8, "#3a4650");
    b.box([0, 21.2, 8], 10, 2.4, 1, 0, "#8a6d4a");
    b.prism([0, 0, 79.5], [0, 0, 90], 0.4, 0.3, 3, "#d8dde2");
    b.tri([0, 0, 89.8], [0, 0, 86.3], [0, 5, 88], "#d8342f", true);
  },
  /** 26 × 18, ~50 high: a brick apartment block, balconies on the front */
  block: (b) => {
    b.box([0, 0, -3], 52, 36, 51, 0, BRICK);
    b.box([0, 0, 48], 53.2, 37.2, 2, 0, BRICK_DARK);
    const floors = [4, 15, 26, 37];
    floors.forEach((z, floor) => {
      for (const u of [-20, -10, 0, 10, 20]) {
        if (floor > 0 || u !== 0) {
          lampPanel(
            b,
            floor * 5 + (u + 20) / 10,
            26,
            18,
            "front",
            u,
            5,
            z,
            z + 6.5,
            WINDOW_DARK
          );
        }
      }
      panel(b, 26, 18, "back", 0, 44, z + 1, z + 6, WINDOW_DARK);
      panel(b, 26, 18, "left", 0, 26, z + 1, z + 6, WINDOW_DARK);
      panel(b, 26, 18, "right", 0, 26, z + 1, z + 6, WINDOW_DARK);
      // (a few panes of the back's strip lit at night, as dark by day)
      for (const u of [-14, 9]) {
        lampPanel(
          b,
          floor * 2 + (u < 0 ? 8 : 9),
          26,
          18,
          "back",
          u,
          7,
          z + 1.3,
          z + 5.7,
          WINDOW_DARK,
          0.35
        );
      }
      if (floor > 0) {
        for (const u of [-10, 10]) {
          b.box([u, 19.2, z - 0.8], 8, 2.4, 3, 0, CONCRETE);
        }
      }
    });
    // The door, its little roof
    panel(b, 26, 18, "front", 0, 5, -1, 8, "#5a3a22");
    b.box([0, 19.3, 8.5], 9, 2.6, 0.8, 0, CONCRETE);
    // On the roof: a water tank, the stairs' hut
    b.box([-14, -6, 50], 7, 7, 1.5, 0, "#5b5f66");
    b.prism([-14, -6, 51.5], [-14, -6, 58], 3.3, 3.3, 8, "#7d8a94", "#9aa6ae");
    b.box([12, -8, 50], 8, 6, 4.5, 0, BRICK_DARK);
  },
  /** 24 × 16, ~40 high: pastel concrete apartments */
  block2: (b) => {
    b.box([0, 0, -3], 48, 32, 6, 0, "#86b8a2");
    b.box([0, 0, 3], 48, 32, 35, 0, MINT);
    b.box([0, 0, 38], 49, 33, 2, 0, "#e8efe9");
    [5, 13, 21, 29].forEach((z, floor) => {
      band(b, 24, 16, z, z + 5, WINDOW_DARK);
      // (panes of the bands lit at night, as dark by day: between the front's piers)
      for (const u of [-18, -6, 6, 18]) {
        lampPanel(
          b,
          floor * 4 + (u + 18) / 12,
          24,
          16,
          "front",
          u,
          7,
          z + 0.4,
          z + 4.6,
          WINDOW_DARK,
          0.35
        );
      }
    });
    // Light piers across the window rows, the door, its canopy
    for (const u of [-12, 0, 12]) {
      panel(b, 24, 16, "front", u, 2, 4, 36, "#e8efe9", false, 0.45);
    }
    panel(b, 24, 16, "front", 6, 5, -1, 3.5, "#42362c", false, 0.5);
    b.box([6, 17.2, 3.5], 8, 2.4, 0.8, 0, "#e8efe9");
    b.box([-10, -6, 40], 9, 7, 4.5, 0, "#c6d6cf");
  },
  /** 20 × 14, ~20 high: a shop, its big window and striped awning */
  shop: (b) => {
    b.box([0, 0, -3], 40, 28, 19, 0, "#f1e3c8");
    b.box([0, 0, 16], 41.2, 29.2, 1.6, 0, "#6b5a4e");
    // The sign, its lit letters; the shop window, the door
    panel(b, 20, 14, "front", 0, 40, 12, 15.6, "#2e5f9e");
    panel(b, 20, 14, "front", -2, 22, 13, 14.6, "#ffe9a6", true, 0.35);
    panel(b, 20, 14, "front", -5, 24, 1, 9.5, SHOP_GLASS, true);
    panel(b, 20, 14, "front", 12, 6, -1, 9.5, "#7a4a2a");
    panel(b, 20, 14, "back", 0, 20, 4, 8, WINDOW_DARK);
    // (its panes lit at night, as dark by day: the flat upstairs)
    lampPanel(b, 0, 20, 14, "back", -5, 8, 4.4, 7.6, WINDOW_DARK, 0.35);
    lampPanel(b, 1, 20, 14, "back", 5, 8, 4.4, 7.6, WINDOW_DARK, 0.35);
    awning(b, -20, 20, 14, 11.5, 2, 8.5, 6, AWNING_RED, "#f6f1e6");
    b.box([-8, -6, 17.6], 7, 6, 3, 0, ROOF_BOX);
  },
  /** 32 × 22, ~24 high: a corrugated warehouse, a big front door */
  warehouse: (b) => {
    b.box([0, 0, -3], 64, 44, 19, 0, STEEL);
    // The roof: its ridge from the front to the back, the gables
    const profile: [number, number][] = [
      [-33, 15.5],
      [0, 24],
      [33, 15.5],
    ];
    roof(b, profile, 23, "#566676", true);
    ends(
      b,
      [
        [-32, 16],
        [0, 23.7],
        [32, 16],
      ],
      22,
      STEEL,
      true
    );
    // The ribs on the sides
    for (const u of [-15, -5, 5, 15]) {
      panel(b, 32, 22, "left", u, 2.5, -1, 16, STEEL_DARK);
      panel(b, 32, 22, "right", u, 2.5, -1, 16, STEEL_DARK);
    }
    // The roller door, its slats; a small door, a lamp
    panel(b, 32, 22, "front", -4, 22, -1, 13, "#d9a83a");
    for (const z of [3, 7, 11]) {
      panel(b, 32, 22, "front", -4, 22, z, z + 0.6, "#a87d22", false, 0.35);
    }
    panel(b, 32, 22, "front", 18, 5, -1, 9, "#3c4a58");
    b.box([-4, 22.6, 14], 3, 1.2, 1.2, 0, LAMP_WARM);
    panel(b, 32, 22, "front", -4, 2.6, 14.1, 15, LAMP_WARM, true, 1.25);
    lampPanel(b, 0, 32, 22, "back", -16, 10, 9, 13, WINDOW_DARK);
    lampPanel(b, 1, 32, 22, "back", 16, 10, 9, 13, WINDOW_DARK);
  },
  /** 15 × 12, ~24 high: a village house */
  house: (b) =>
    house(b, {
      walls: "#f3e6c4",
      roof: "#b8432e",
      ridge: "#8e2f22",
      door: "#7a4a2a",
      shutters: "#3f7a4a",
    }),
  /** 15 × 12, ~24 high: a pale blue house, a slate roof */
  house2: (b) =>
    house(b, {
      walls: "#b8d4e6",
      roof: "#3e4652",
      ridge: "#2c323b",
      door: "#8a5a2b",
      shutters: "#f4f4ef",
    }),
  /** 12 × 10, ~20 high: a small white cottage, thatched */
  cottage: (b) => {
    b.box([0, 0, -3], 24, 20, 13, 0, "#f5f3ee");
    // A hipped thatch: the ridge along x
    const eave = 9;
    const top = 19.5;
    const [ex, ey, rx] = [13.5, 11.5, 5];
    quad(
      b,
      [-ex, ey, eave],
      [ex, ey, eave],
      [rx, 0, top],
      [-rx, 0, top],
      THATCH
    );
    quad(
      b,
      [ex, -ey, eave],
      [-ex, -ey, eave],
      [-rx, 0, top],
      [rx, 0, top],
      THATCH
    );
    b.tri([ex, ey, eave], [ex, -ey, eave], [rx, 0, top], THATCH_DARK);
    b.tri([-ex, -ey, eave], [-ex, ey, eave], [-rx, 0, top], THATCH_DARK);
    b.prism([-rx, 0, top], [rx, 0, top], 0.9, 0.9, 4, THATCH_DARK);
    // The door, the windows, a flower box
    panel(b, 12, 10, "front", 1, 4, -1, 7.5, "#6e4a2c");
    lampPanel(b, 0, 12, 10, "front", -7, 3.6, 3.5, 7, WINDOW_BLUE);
    lampPanel(b, 1, 12, 10, "front", 7.5, 3.6, 3.5, 7, WINDOW_BLUE);
    lampPanel(b, 2, 12, 10, "back", 0, 4, 3.5, 7, WINDOW_BLUE);
    b.box([-7, 10.7, 2.2], 5, 1.4, 1.3, 0, "#7a4a2a");
    for (const [x, color] of [
      [-8.6, "#e8437a"],
      [-7, "#ffd23f"],
      [-5.4, "#b06ae0"],
    ] as [number, string][]) {
      b.tri(
        [x - 0.8, 10.7, 3.4],
        [x + 0.8, 10.7, 3.4],
        [x, 11.2, 4.6],
        color,
        true
      );
    }
    b.box([7, -5, 14], 2.6, 2.6, 8, 0, "#8d8478");
  },
  /** 18 × 13, ~28 high: a red barn, a gambrel roof (its ridge front to back) */
  barn: (b) => {
    b.box([0, 0, -3], 36, 26, 17, 0, BARN_RED);
    roof(
      b,
      [
        [-19, 13.5],
        [-12.5, 22.5],
        [0, 27.5],
        [12.5, 22.5],
        [19, 13.5],
      ],
      14,
      "#4a4a50",
      true
    );
    ends(
      b,
      [
        [-18, 14],
        [-12.2, 22.2],
        [0, 27],
        [12.2, 22.2],
        [18, 14],
      ],
      13,
      BARN_RED,
      true
    );
    // White trims: corners, the eaves' line; the doors, their X; the hayloft
    for (const u of [-17.4, 17.4]) {
      panel(b, 18, 13, "front", u, 1.2, -1, 14, TRIM);
    }
    panel(b, 18, 13, "front", 0, 36, 13.4, 14.4, TRIM);
    panel(b, 18, 13, "front", 0, 16, -1, 12, TRIM);
    panel(b, 18, 13, "front", 0, 14, -1, 11, "#8f2a22", false, 0.35);
    for (const x0 of [-7, 0]) {
      diagonal(b, [x0, 13.45, -0.5], [x0 + 7, 13.45, 10.5], 0.6, TRIM);
      diagonal(b, [x0 + 7, 13.45, -0.5], [x0, 13.45, 10.5], 0.6, TRIM);
    }
    panel(b, 18, 13, "front", 0, 6, 16, 21, TRIM);
    panel(b, 18, 13, "front", 0, 4.4, 16.6, 20.4, "#5a1c16", false, 0.35);
    for (const u of [-8, 8]) {
      panel(b, 18, 13, "left", u, 4, 5, 9, TRIM);
      panel(b, 18, 13, "right", u, 4, 5, 9, TRIM);
      // (their panes, framed: lit at night)
      for (const side of ["left", "right"] as const) {
        lampPanel(
          b,
          (side === "left" ? 0 : 2) + (u < 0 ? 0 : 1),
          18,
          13,
          side,
          u,
          2.8,
          5.6,
          8.4,
          WINDOW_DARK,
          0.4
        );
      }
    }
  },
  /** 8 × 5, ~12 high: a market stall */
  stall: (b) => {
    b.box([0, 2, -1], 15, 4, 6, 0, WOOD);
    b.box([0, 2, 5], 15.6, 4.6, 0.6, 0, WOOD_LIGHT);
    // The goods
    b.pyramid([-4.5, 2, 5.6], 3.5, 1.6, 0.3, "#e04a2c");
    b.pyramid([0, 2, 5.6], 3.5, 1.6, -0.2, "#f2c230");
    b.pyramid([4.5, 2, 5.6], 3.5, 1.6, 0.1, "#6ab04c");
    b.box([-3, -3, -1], 4, 3, 4, 0.2, WOOD_LIGHT);
    for (const [x, y, z] of [
      [-7.3, 4.3, 10.6],
      [7.3, 4.3, 10.6],
      [-7.3, -4.3, 11.8],
      [7.3, -4.3, 11.8],
    ]) {
      b.prism([x, y, -1], [x, y, z], 0.45, 0.45, 3, WOOD);
    }
    // The striped canopy, sloping to the front, its edge
    const stripes = 4;
    for (let i = 0; i < stripes; i++) {
      const x0 = -8.5 + (17 * i) / stripes;
      const x1 = -8.5 + (17 * (i + 1)) / stripes;
      const color = i % 2 ? "#f6f1e6" : "#2f8fd8";
      quad(
        b,
        [x0, -5.5, 12.3],
        [x1, -5.5, 12.3],
        [x1, 5.6, 10.6],
        [x0, 5.6, 10.6],
        color,
        false,
        true
      );
      quad(
        b,
        [x0, 5.6, 10.6],
        [x1, 5.6, 10.6],
        [x1, 5.6, 9.2],
        [x0, 5.6, 9.2],
        color,
        false,
        true
      );
    }
  },
  /** Radius 5, ~12 high: a stone well, a little roof */
  well: (b) => {
    column(b, -2, 4, 5, 5, 8, STONE_GREY, "#2f5a7a");
    column(b, 4, 4.8, 5.2, 5.2, 8, "#a5a093", "#2f5a7a");
    for (const x of [-4.2, 4.2]) {
      b.prism([x, 0, 4], [x, 0, 9.5], 0.5, 0.5, 3, WOOD_DARK);
    }
    b.prism([-4.4, 0, 8.2], [4.4, 0, 8.2], 0.35, 0.35, 4, WOOD_DARK);
    roof(
      b,
      [
        [-4.2, 8.6],
        [0, 12],
        [4.2, 8.6],
      ],
      5.6,
      "#9a4a32"
    );
    b.box([1, 0, 5.5], 1.6, 1.6, 1.6, 0, WOOD);
  },
  /** Radius 9, ~45 high: a windmill, its sails facing +y */
  windmill: (b) => {
    column(b, -3, 7, 9, 9, 8, STONE_GREY);
    column(b, 7, 31, 8.4, 6.4, 8, "#efe9dd");
    column(b, 31, 32, 7.2, 7.2, 8, WOOD_DARK);
    column(b, 32, 41, 7.2, 0.2, 8, "#8a3a2e");
    // The door, the windows (on the faces facing +y, x)
    const front = Math.cos(Math.PI / 8);
    quad(
      b,
      [-1.8, 9 * front + 0.2, -1],
      [1.8, 9 * front + 0.2, -1],
      [1.8, 9 * front + 0.2, 5.5],
      [-1.8, 9 * front + 0.2, 5.5],
      WOOD_DARK
    );
    for (const [z0, z1] of [
      [14, 18],
      [23, 27],
    ]) {
      const r0 = (8.4 - (2 * (z0 - 7)) / 24) * front + 0.2;
      const r1 = (8.4 - (2 * (z1 - 7)) / 24) * front + 0.2;
      lamp(b, z0, () =>
        quad(
          b,
          [-1.2, r0, z0],
          [1.2, r0, z0],
          [1.2, r1, z1],
          [-1.2, r1, z1],
          WINDOW_DARK
        )
      );
      lamp(b, z0 + 1, () =>
        quad(
          b,
          [r0, -1.2, z0],
          [r0, 1.2, z0],
          [r1, 1.2, z1],
          [r1, -1.2, z1],
          WINDOW_DARK
        )
      );
    }
    // (the hub and the sails: SPINNING)
  },
  // ---- Plants ----
  /** A tuft of thin blades (5 triangles) */
  grass: (b) => {
    for (const [x, y, lx, ly, h, color] of [
      [0, 0, 0.3, 0.2, 4.2, "#5fae3c"],
      [0.9, 0.4, 1.4, 0.8, 3.4, "#4c9a32"],
      [-0.8, 0.5, -1.3, 0.9, 3.6, "#6cbc45"],
      [0.3, -0.9, 0.6, -1.5, 3, "#4c9a32"],
      [-0.5, -0.6, -1.2, -1.1, 2.8, "#5fae3c"],
    ] as [number, number, number, number, number, string][]) {
      const side = 0.35;
      b.tri(
        [x - side * y, y + side * x - side, 0],
        [x + side, y - side * 0.5, 0],
        [lx, ly, h],
        color,
        true
      );
    }
  },
  /** A few small flowers: stem, head (16 triangles) */
  flowers: (b) => {
    for (const [x, y, h, color] of [
      [0, 0, 3.8, "#ffd23f"],
      [1.6, 0.8, 3, "#f8f6f0"],
      [-1.4, 1, 3.4, "#f08ab8"],
      [0.4, -1.5, 2.8, "#9a62d8"],
    ] as [number, number, number, string][]) {
      b.tri([x - 0.2, y, 0], [x + 0.2, y, 0], [x, y, h], "#4c9a32", true);
      const ring: Vec[] = [0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + x;
        return [x + Math.cos(a) * 0.9, y + Math.sin(a) * 0.9, h + 0.5];
      });
      for (let i = 0; i < 3; i++) {
        b.tri([x, y, h - 0.3], ring[i], ring[(i + 1) % 3], color, true);
      }
    }
  },
  // ---- The circuits' props (circuits.py: the circuit's own, at its size) ----
  basalt: (b) => b.add({ type: "basalt", x: 0, y: 0 }),
  spire: (b) => b.add({ type: "spire", x: 0, y: 0 }),
  temple: (b) => b.add({ type: "temple", x: 0, y: 0 }),
  hut: (b) => b.add({ type: "hut", x: 0, y: 0 }),
  torch: (b) => b.add({ type: "torch", x: 0, y: 0 }),
  /**
   * A fence's section, 16 long along x (the props turned and stretched along it): a
   * post at each end, two rails between them (LowPolyBuilder's fence, its rails
   * square to the eye — flat faces front, top and back, no edge along their middle:
   * the drawn style's outlines, 3f)
   */
  fence: (b) => {
    for (const x of [-8, 8]) {
      b.box([x, 0, 0], 1.4, 1.4, 7, 0, LOWPOLY_WOOD);
    }
    // (no ends: they are inside the posts, 3f)
    for (const z of [3, 5.6]) {
      const [z0, z1] = [z - 0.45, z + 0.45];
      for (const [p0, p1, p2, p3] of [
        [
          [-8, -0.35, z0],
          [8, -0.35, z0],
          [8, -0.35, z1],
          [-8, -0.35, z1],
        ],
        [
          [-8, -0.35, z1],
          [8, -0.35, z1],
          [8, 0.35, z1],
          [-8, 0.35, z1],
        ],
        [
          [8, 0.35, z0],
          [-8, 0.35, z0],
          [-8, 0.35, z1],
          [8, 0.35, z1],
        ],
      ] as Vec[][]) {
        quad(b, p0, p1, p2, p3, LOWPOLY_WOOD_DARK);
      }
    }
  },
  /** Jungle Volcanique's stone arch: from its foot along x */
  rockarch: (b) =>
    b.add({ type: "arch", x: 0, y: 0, points: [[129, 0]], scale: 0.75 }),
  /** A fern: leaves spreading from the ground */
  fern: (b) => {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const l = 5 + (i % 3);
      b.tri(
        [Math.cos(a + 0.5) * 0.8, Math.sin(a + 0.5) * 0.8, 0.3],
        [Math.cos(a - 0.5) * 0.8, Math.sin(a - 0.5) * 0.8, 0.3],
        [Math.cos(a) * l, Math.sin(a) * l, 2.5 + (i % 2)],
        i % 2 ? "#3f8f3a" : "#2f7a32",
        true
      );
    }
  },
  /** A clump of bamboo: green canes, leaves on top */
  bamboo: (b) => {
    for (const [x, y, h] of [
      [0, 0, 28],
      [2.4, 1, 24],
      [-2, 1.6, 26],
      [0.8, -2.2, 22],
      [-1.4, -1.6, 19],
    ]) {
      b.prism([x, y, 0], [x * 1.3, y * 1.3, h], 0.8, 0.6, 5, "#8fae4a");
      b.blob([x * 1.35, y * 1.35, h - 1], 3, 2.2, "#5f9a3a");
    }
  },
  // ---- The desert's ruins (weathered sandstone, buried a little in the sand) ----
  /** A standing column: base, fluted shaft, capital (~30 high) */
  ruincolumn: (b) => {
    b.box([0, 0, -3], 8, 8, 4.5, 0, RUIN_DARK);
    b.prism([0, 0, 1.5], [0, 0, 27], 2.8, 2.5, 8, RUIN, RUIN_LIGHT);
    b.box([0, 0, 27], 8, 8, 2.5, 0, RUIN_LIGHT);
  },
  /** A broken column: its stump, a fallen chunk beside it */
  ruinbroken: (b) => {
    b.box([0, 0, -3], 8, 8, 4.5, 0, RUIN_DARK);
    b.prism([0, 0, 1.5], [0.5, 0.3, 11], 2.8, 2.6, 8, RUIN, RUIN_DARK);
    b.prism([0.4, 0.2, 10], [-0.6, 0.8, 13.5], 2.2, 0.8, 5, RUIN);
    b.blob([5.5, 2, 1], 2.4, 1.8, RUIN_DARK);
  },
  /** A fallen column: its drums along x in the sand, the capital at the end */
  ruinfallen: (b) => {
    b.prism([-9.5, 0, 2.3], [-1, 0, 2.3], 2.7, 2.7, 8, RUIN, RUIN_LIGHT);
    b.prism([0.4, 0.6, 2.2], [6.5, 1.3, 2.3], 2.6, 2.6, 8, RUIN, RUIN_LIGHT);
    b.box([9.5, 1.8, -1], 7, 7, 4, 0.35, RUIN_LIGHT);
    b.box([-0.5, 0.6, FOOTING_Z], 19, 4, -0.2 - FOOTING_Z, 0, RUIN_DARK);
    b.box([9.5, 1.8, FOOTING_Z], 7, 7, -1 - FOOTING_Z, 0, RUIN_LIGHT);
  },
  /** A wall's stretch: its base course, the courses above it worn down (32 long) */
  ruinwall: (b) => {
    b.box([0, 0, FOOTING_Z], 32, 5, 6 - FOOTING_Z, 0, RUIN_DARK);
    for (const [x, w, h, color] of [
      [-11, 10, 7, RUIN],
      [-1.5, 9, 4, RUIN_LIGHT],
      [7.5, 8, 9, RUIN],
      [13.5, 4, 3, RUIN_LIGHT],
    ] as [number, number, number, string][]) {
      b.box([x, 0, 6], w, 5, h, 0, color);
    }
    b.box([-12, 0, 13], 6, 5, 4, 0, RUIN_LIGHT);
    b.box([8, 0.3, 15], 5, 4.4, 3, 0.1, RUIN_DARK);
  },
  /** A gate's pillar (~31 high) */
  ruinpillar: (b) => {
    b.box([0, 0, -3], 7, 7, 31, 0, RUIN);
    b.box([0, 0, 28], 9, 9, 3, 0, RUIN_LIGHT);
  },
  /** A gate's lintel, on its two pillars (34 px either side of it, drawn x1.5) */
  ruinlintel: (b) => {
    b.box([0, 0, 31], 52, 8, 5, 0, RUIN_LIGHT);
    b.box([0, 0, 36], 30, 6, 3, 0, RUIN);
  },
  /** An obelisk on its base (~40 high) */
  obelisk: (b) => {
    b.box([0, 0, -3], 10, 10, 5, 0, RUIN_DARK);
    b.prism([0, 0, 2], [0, 0, 36], 3.6, 2.1, 4, RUIN, RUIN_LIGHT);
    b.pyramid([0, 0, 36], 2.9, 4, Math.PI / 4, RUIN_LIGHT);
  },
  /**
   * A temple's stepped platform: its tiers low enough for the kart to climb, one
   * after the other, up to its bare top (hub-platforms.ts PLATFORM_PROPS: a tier a
   * strip along x)
   */
  ruinsteps: (b) => {
    let foot = -6;
    platformStrips("ruinsteps").forEach((tier, k) => {
      const top = tier.a[2];
      b.box(
        [0, 0, foot],
        tier.b[0] - tier.a[0],
        tier.half * 2,
        top - foot,
        0,
        [RUIN_DARK, RUIN, RUIN_LIGHT, RUIN][k % 4]
      );
      foot = top;
    });
  },
  /** Fallen blocks */
  ruinblock: (b) => {
    b.box([0, 0, -1], 7, 6, 5, 0.2, RUIN);
    b.box([3, 2.5, 3], 4, 4, 3, 0.6, RUIN_LIGHT);
    b.box([-4, 2, -1], 3, 3, 3, -0.4, RUIN_DARK);
  },
  // ---- The glowing mushroom forest (their glowing parts tinted per instance) ----
  glowgiant: (b) =>
    glowMushroom(b, {
      height: 44,
      radius: 3.6,
      cap: 24,
      capHeight: 7,
      lean: 4,
      roots: 5,
      segments: 16,
    }),
  glowtall: (b) =>
    glowMushroom(b, {
      height: 26,
      radius: 1.8,
      cap: 11,
      capHeight: 4,
      lean: 2.5,
      roots: 3,
      segments: 12,
    }),
  glowshroom: (b) =>
    glowMushroom(b, {
      height: 8,
      radius: 1.1,
      cap: 5.5,
      capHeight: 3.5,
      lean: 0.8,
      roots: 0,
      segments: 10,
    }),
  /** A cluster of little ones */
  glowcluster: (b) => {
    for (const [x, y, h, r] of [
      [0, 0, 5, 2.2],
      [2.6, 1.2, 3.6, 1.6],
      [-2.2, 1.6, 4.2, 1.8],
      [0.8, -2.4, 3, 1.4],
      [-1.4, -1.8, 2.4, 1.2],
      [3.4, -1.4, 2.2, 1.1],
    ]) {
      glowMushroom(b, {
        x,
        y,
        height: h,
        radius: r * 0.22,
        cap: r,
        capHeight: r * 0.6,
        lean: 0.3,
        roots: 0,
        segments: 7,
        // (small: two bands of five sides, 3f)
        stemSteps: 2,
        stemSides: 5,
      });
    }
  },
  /** A carved tiki: a post, its face, a crest */
  tiki: (b) => {
    b.box([0, 0, 0], 4.5, 4.5, 15, 0, "#7a4e2a");
    b.box([0, 0, 9], 5.2, 5.2, 3, 0, "#5a3820");
    b.box([0, -2.4, 10.5], 3, 0.8, 0.8, 0, "#f2d27a");
    b.pyramid([0, 0, 15], 6, 3, 0, "#3f7a32");
  },
  // ---- The small things on the ground (tinted per instance: DETAIL_TINTS) ----
  /** Pebbles and gravel: a few flat stones, smaller bits around them */
  pebbles: (b) => {
    for (const [x, y, r, h, color] of [
      [0, 0, 2.2, 1.1, PEBBLE],
      [3.4, 1.6, 1.5, 0.8, PEBBLE_LIGHT],
      [-2.8, 2.2, 1.7, 0.9, PEBBLE_DARK],
      [1.2, -3, 1.3, 0.7, PEBBLE_LIGHT],
      [-3.6, -1.8, 1.1, 0.6, PEBBLE],
      [5.6, -1.4, 0.9, 0.5, PEBBLE_DARK],
      [-1, 4.6, 0.8, 0.45, PEBBLE],
    ] as [number, number, number, number, string][]) {
      b.blob([x, y, 0], r, h, color, 0.22);
    }
    // (the gravel: tiny stones, a few faces each)
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const d = 2.5 + (i % 4) * 1.4;
      b.pyramid(
        [Math.cos(a) * d, Math.sin(a) * d, 0],
        0.7,
        0.35,
        a,
        i % 2 ? PEBBLE_LIGHT : PEBBLE_DARK
      );
    }
  },
  /** Dead wood: fallen branches and twigs, dead leaves, two small brown mushrooms */
  deadwood: (b) => {
    b.prism([-6, -0.5, 0.5], [5, 1, 0.6], 0.55, 0.35, 4, DEADWOOD);
    b.prism([-1, 0.2, 0.55], [1.5, 3.4, 0.5], 0.3, 0.2, 4, DEADWOOD);
    b.prism([2.5, 0.7, 0.55], [4.2, -1.6, 0.4], 0.25, 0.15, 3, DEADWOOD);
    b.prism([-4, 3, 0.4], [1, 5, 0.45], 0.35, 0.2, 4, DEADWOOD_DARK);
    b.prism([-2, -3.5, 0.35], [2.5, -2.2, 0.35], 0.25, 0.15, 3, DEADWOOD_DARK);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.1 + 0.3;
      const d = 1.5 + (i % 4) * 1.5;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      const z = 0.15 + (i % 3) * 0.08;
      b.tri(
        [x - 0.9, y - 0.4, z],
        [x + 0.9, y - 0.3, z],
        [x, y + 1, z + 0.1],
        LEAVES[i % LEAVES.length],
        true
      );
    }
    smallMushroom(b, -3.5, 1.4, 1.6);
    smallMushroom(b, -2.6, 2.1, 1.1);
  },
  /** A felled tree: its stump, the trunk lying beside it (along x), mushrooms on it */
  log: (b) => {
    // The stump: its roots, the cut lighter
    b.prism([-10, 0.5, -1], [-10, 0.5, 4.5], 3.2, 2.8, 7, BARK, WOOD_CUT);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.6 + 0.5;
      b.prism(
        [-10 + Math.cos(a) * 1.8, 0.5 + Math.sin(a) * 1.8, 1.8],
        [-10 + Math.cos(a) * 5, 0.5 + Math.sin(a) * 5, -0.6],
        1,
        0.4,
        4,
        BARK_DARK
      );
    }
    // The trunk, its ends cut, a branch's stub, moss
    b.prism([-5.5, 0, 2.1], [11.5, 0.4, 1.9], 2.3, 2, 7, BARK);
    b.prism([-5.5, 0, 2.1], [-5.7, 0, 2.1], 2.3, 2.3, 7, WOOD_CUT);
    b.prism([11.5, 0.4, 1.9], [11.7, 0.4, 1.9], 2, 2, 7, WOOD_CUT);
    b.prism([4.5, 0.8, 3], [6.5, 4.5, 4.5], 0.7, 0.4, 4, BARK_DARK);
    b.blob([-0.5, 0, 3.8], 2.6, 0.9, MOSS);
    smallMushroom(b, 7.5, -2.2, 1.4);
    smallMushroom(b, 8.7, -1.9, 1);
    smallMushroom(b, -8, -2.6, 1.2);
  },
  /** Bleached bones in the sand: a skull, a spine and its ribs, a few stones */
  bones: (b) => {
    b.blob([4.5, 0.5, 0.9], 1.7, 1.4, BONE, 0.15);
    b.box([6, 0.5, 0], 1.6, 1.8, 0.8, 0, BONE_DARK);
    b.prism([-5, 0, 0.5], [3, 0.3, 0.6], 0.45, 0.4, 5, BONE);
    for (let k = 0; k < 4; k++) {
      const x = -3.5 + k * 1.7;
      for (const side of [1, -1]) {
        b.prism(
          [x, 0.2 * side, 0.6],
          [x - 0.6, 2.2 * side, 1.4],
          0.25,
          0.2,
          3,
          BONE
        );
        b.prism(
          [x - 0.6, 2.2 * side, 1.4],
          [x - 1.2, 3.4 * side, 0.2],
          0.2,
          0.15,
          3,
          BONE
        );
      }
    }
    b.prism([-2, -5, 0.3], [2.6, -4.6, 0.3], 0.35, 0.35, 4, BONE_DARK);
    b.blob([-6.5, 3, 0], 1.4, 0.8, PEBBLE);
    b.blob([1.5, 5.2, 0], 1, 0.6, PEBBLE_LIGHT);
    b.blob([-4.2, -3.4, 0], 0.8, 0.5, PEBBLE_DARK);
  },
  // ---- The rivers' falls and rapids (on the water, waterfalls.py) ----
  /**
   * A fall's veil: a sheet of water leaving the lip (y -10, z 20) and curving down to
   * its foot (the origin, the lower pool), its front (+y) downstream; 24 wide, scaled
   * to the drop. Its streaks run down in the shader (`waterfallMaterial`)
   */
  waterfall: (b) => {
    const rows = [0, 0.3, 0.55, 0.78, 1];
    // (a grid's vertex: on the falling parabola, nudged a little for the facets)
    const at = (c: number, r: number): Vec => {
      const t = rows[r];
      return [
        -12 + c * 4,
        -10 + 10 * t + ((c * 2 + r) % 3) * 0.35,
        20 - 20 * t * t,
      ];
    };
    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < rows.length - 1; r++) {
        // (plain bands, the lip light, the foot whitening: the streaks are the
        // shader's, at the world's scale whatever the veil's; a checker of the
        // quads grew with the drop, big blue and white facets on a tall fall)
        const foot = r === rows.length - 2;
        const body = foot ? FALL_LIGHT : FALL_WATER;
        const color = r === 0 ? FALL_LIP : body;
        quad(b, at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1), color);
      }
    }
  },
  /**
   * A high fall's veil, one jet (waterfalls.py lay_fall): the water slides over the
   * lip on a tongue lying on the upper water (z 20, from y -9.6 to its top at
   * y -1.6), then falls all but straight down to its foot (the origin, on the lower
   * pool): against a sheer face of the relief (it leans a cell from its top to its
   * foot: the veil stands before its foot, the tongue covers its top). 12 wide,
   * scaled to the drop; the same streaks as the low falls' (`waterfallMaterial`), its
   * foot white
   */
  plungefall: (b) => {
    const rows = [0, 0.12, 0.32, 0.56, 0.8, 1];
    const at = (c: number, r: number): Vec => {
      const t = rows[r];
      return [
        -6 + c * 3,
        -1.6 * (1 - Math.sqrt(t)) + ((c * 2 + r) % 3) * 0.12,
        20 - 20 * t,
      ];
    };
    for (let c = 0; c < 4; c++) {
      // (the tongue over the lip, a little over the water it lies on)
      quad(
        b,
        [-6 + c * 3, -9.6, 20.25],
        [-3 + c * 3, -9.6, 20.25],
        at(c + 1, 0),
        at(c, 0),
        FALL_LIP
      );
      for (let r = 0; r < rows.length - 1; r++) {
        const foot = r >= rows.length - 2;
        const body = foot ? FALL_LIGHT : FALL_WATER;
        quad(
          b,
          at(c, r),
          at(c + 1, r),
          at(c + 1, r + 1),
          at(c, r + 1),
          r === 0 ? FALL_LIP : body
        );
      }
    }
  },
  /** Foam: white flattened blobs in a ring, just over the water */
  /**
   * A fall's mist at its foot: low wide sheets over the pool and two sprays rising by
   * the veil (-y, upstream), translucent; they sway and breathe in the shader
   * (`mistMaterial`). About 26 across, 9 high
   */
  mist: (b) => {
    for (const [x, y, r, h, z] of MIST_SHEETS) {
      b.blob([x, y, z], r, h, MIST, 0.3);
    }
    const [sx, sy, sr, sh, sz] = MIST_SPRAYS;
    for (const x of [-sx, sx]) {
      b.blob([x, sy, sz], sr, sh, MIST_SPRAY, 0.35);
    }
  },
  foam: (b) => {
    b.blob([0, 0, 0.6], 5, 1.2, FOAM, 0.2);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.4;
      const r = 5.5 + (k % 2) * 1.5;
      b.blob(
        [Math.cos(a) * r, Math.sin(a) * r, 0.5],
        2.4 + (k % 3) * 0.6,
        0.9,
        k % 2 ? FOAM : FOAM_SHADE,
        0.25
      );
    }
  },
  // ---- The bridges (bridges.py): one span each along y (the road), stretched to fit
  // by its scale, the deck's top at z 0 (the road's height), piers and posts going
  // down into the water; the parapets stop the kart (SOLID_PROPS) ----
  /** A stone arch (32 long): its deck, parapets, half a pier at each end */
  bridgestone: (b) => {
    const half = 16;
    const open = 13.5;
    b.box([0, 0, -3], 40, half * 2, 3, 0, BRIDGE_STONE);
    for (const x of [-19.5, 19.5]) {
      b.box([x, 0, 0], 3, half * 2, 4.5, 0, BRIDGE_STONE);
      b.box([x, 0, 4.5], 3.8, half * 2, 0.9, 0, BRIDGE_STONE_LIGHT);
    }
    for (const y of [-(half + open) / 2, (half + open) / 2]) {
      b.box([0, y, -40], 38, half - open, 37, 0, BRIDGE_STONE_DARK);
    }
    // The arch: the spandrel walls over its opening, its voussoirs, its soffit
    const rise = 8;
    const crown = -4.5;
    const arch = (y: number) =>
      crown - rise + rise * Math.sqrt(Math.max(0, 1 - (y / open) ** 2));
    const steps = 6;
    for (let k = 0; k < steps; k++) {
      const y0 = -open + (2 * open * k) / steps;
      const y1 = -open + (2 * open * (k + 1)) / steps;
      const z0 = arch(y0);
      const z1 = arch(y1);
      for (const x of [-18, 18]) {
        quad(
          b,
          [x, y0, z0],
          [x, y1, z1],
          [x, y1, -3],
          [x, y0, -3],
          BRIDGE_STONE
        );
        const o = x + Math.sign(x) * 0.2;
        quad(
          b,
          [o, y0, z0 - 0.1],
          [o, y1, z1 - 0.1],
          [o, y1, z1 + 1.4],
          [o, y0, z0 + 1.4],
          BRIDGE_STONE_LIGHT
        );
      }
      quad(
        b,
        [-18, y0, z0],
        [18, y0, z0],
        [18, y1, z1],
        [-18, y1, z1],
        BRIDGE_STONE_DARK
      );
    }
  },
  /** Planks on a bent of posts (16 long), a handrail on each side */
  bridgewood: (b) => {
    const half = 8;
    for (let k = 0; k < 4; k++) {
      const y = -half + 2 + k * 4;
      b.box([0, y, -1.2], 39, 3.7, 1.2, 0, k % 2 ? WOOD : WOOD_LIGHT);
    }
    for (const x of [-13, 0, 13]) {
      b.box([x, 0, -3.6], 2.4, half * 2, 2.4, 0, WOOD_DARK);
    }
    b.box([0, 0, -6.6], 41, 2.4, 3, 0, WOOD_DARK);
    b.prism([-18, 0, -7], [18, 0, -22], 0.6, 0.6, 4, WOOD_DARK);
    b.prism([18, 0, -7], [-18, 0, -22], 0.6, 0.6, 4, WOOD_DARK);
    for (const x of [-19, 19]) {
      b.prism([x, 0, -40], [x, 0, 5.6], 1.3, 1.1, 6, WOOD_DARK);
      b.box([x, 0, 4.4], 1.4, half * 2, 1.2, 0, WOOD);
      b.box([x, 0, 2], 1, half * 2, 0.8, 0, WOOD_LIGHT);
    }
  },
  /** A concrete deck on a pier (40 long), steel railings */
  bridgedeck: (b) => {
    const half = 20;
    b.box([0, 0, -4.5], 42, half * 2, 4.5, 0, CONCRETE);
    for (const x of [-20, 20]) {
      b.box([x, 0, 0], 2.4, half * 2, 1, 0, BRIDGE_CURB);
      b.box([x, 0, 4.4], 0.9, half * 2, 0.9, 0, STEEL);
      b.box([x, 0, 2.4], 0.6, half * 2, 0.6, 0, STEEL_DARK);
      for (let y = -16; y <= 16; y += 8) {
        b.prism([x, y, 1], [x, y, 4.6], 0.45, 0.45, 4, STEEL_DARK);
      }
    }
    b.box([0, 0, -8], 36, 5, 3.5, 0, BRIDGE_PIER);
    for (const x of [-12, 12]) {
      b.prism([x, 0, -60], [x, 0, -7.5], 2.6, 2.4, 8, BRIDGE_PIER);
    }
  },
  // ---- The desert's oases, statues and camps (desert_sites.py) ----
  caravanserai: (b) => caravanserai(b),
  colossus: (b) => colossus(b),
  colossushead: (b) => buriedGiant(b),
  tent: (b) => tent(b),
  // ---- The farms' yards (farms.py) ----
  /** A haystack (a dome of hay) and a round bale lying beside it, along x */
  haystack: (b) => {
    const at = (
      z0: number,
      z1: number,
      r0: number,
      r1: number,
      color: string
    ) => b.prism([0, -2.5, z0], [0, -2.5, z1], r0, r1, 9, color);
    at(-0.5, 5, 6.6, 7, HAY);
    at(5, 9, 7, 5.6, HAY_LIGHT);
    at(9, 11.5, 5.6, 2.6, HAY);
    at(11.5, 12.6, 2.6, 0.4, HAY_DARK);
    // (the rope around it)
    at(6.2, 6.8, 6.95, 6.85, HAY_DARK);
    b.prism([-3.2, 6.5, 2.5], [3.2, 6.5, 2.5], 2.8, 2.8, 9, HAY, HAY_LIGHT);
    b.prism([-3.2, 6.5, 2.5], [-3.3, 6.5, 2.5], 2.8, 2.8, 9, HAY_LIGHT);
  },
  /**
   * A farm animal facing +y: a sheep, a brown cow, a black cow or a pig (its variant,
   * farms.py's), modelled in Blender (design/hub/blender/livestock_kit.py): PARTS,
   * each drawn in its own mesh (SPLIT_VARIANTS)
   */
  livestock: () => undefined,
  /** A garden's row along x (16 long): its ridge of soil, five heads of leaves */
  croprow: (b) => {
    b.box([0, 0, -0.4], 16, 3, 1, 0, SOIL);
    for (let k = 0; k < 5; k++) {
      const x = -6.4 + k * 3.2;
      b.blob(
        [x, (k % 2) * 0.4 - 0.2, 1.4],
        1.5,
        1.2,
        k % 2 ? LEAF : LEAF_DARK,
        0.25
      );
    }
  },
  // ---- The coast's lighthouses, fishing villages and wrecks (coast_sites.py) ----
  lighthouse: (b) => lighthouse(b),
  fishhut: (b) => fishhut(b),
  pier: (b) => pier(b),
  wreck: (b) => wreck(b),
  // ---- The alien ship crashed in its crater, its debris (alien_crash.py) ----
  alienship: (b) => alienShip(b),
  aliendebris: (b) => alienDebris(b),
  // ---- The red canyon (desert_biomes.py) ----
  stonearch: (b) => stoneArch(b),
  hoodoo: (b) => hoodoo(b),
  // ---- Cratère's cover (circuits.py: the arena's own, at its size) ----
  /** A wooden crate, 11 a side: dark boards round its faces, a paler lid */
  crate: (b) => {
    b.box([0, 0, 0], 11, 11, 11, 0, WOOD);
    for (const z of [0, 9.6]) {
      b.box([0, 0, z], 11.4, 11.4, 1.4, 0, WOOD_DARK);
    }
    for (const [x, y] of [
      [-4.9, -4.9],
      [4.9, -4.9],
      [4.9, 4.9],
      [-4.9, 4.9],
    ]) {
      b.box([x, y, 0], 1.7, 1.7, 11.1, 0, WOOD_DARK);
    }
    b.box([0, 0, 11], 9.6, 9.6, 0.25, 0, WOOD_LIGHT);
  },
  /** A red oil barrel (the circuits' own) */
  barrel: (b) => b.add({ type: "barrel", x: 0, y: 0 }),
  // ---- The inhabited mountain (mountain_sites.py) ----
  /** 11 × 9, ~31 high: a chalet (its walls and roof: PARTS, its variants) */
  chalet: (b) => chalet(b),
  /** 14 × 16, ~31 high: a cable car's station (its cables and cabins: PARTS) */
  cablestation: (b) => cableStation(b),
  /** Radius 4, 40 high: a cable car's pylon, its arm carrying the cables on top */
  cablepylon: (b) => cablePylon(b),
  // ---- Patinoire Glacier's (circuits.py: the arena's own models, at their size) ----
  /** An igloo of snow blocks, its tunnel and door at its front */
  igloo: (b, o) => arenaModel(b, o, ICE_PROPS["ice-igloo"], "ice-igloo"),
  /** A snowman: a carrot nose at its front, a hat, a red scarf */
  snowman: (b, o) => arenaModel(b, o, ICE_PROPS["ice-snowman"], "ice-snowman"),
  // ---- The village's gardens (gardens.py) ----
  /** A trimmed hedge's section, 16 long along x (stretched along it, as the fence) */
  hedge: (b) => hedge(b),
  /** A swing, a bench, a clothesline or a fruit tree: PARTS, its variants */
  gardenprop: () => undefined,
  // ---- The mountain roads (mountain_roads.py): along y (the road), stretched to fit
  // by their scale ----
  /** A wall's section (20 long): its footing (the parapet or the retaining wall on
   * it: PARTS, its variants) */
  parapet: (b) => b.box([0, 0, -7], 3, 20, 7, 0, WALL_STONE_DARK),
  /** An avalanche gallery's segment (24 long, 44 across): see gallery() */
  gallery: (b) => gallery(b),
  // ---- The crystal waste (crystal_waste.py) ----
  /** Radius ~8, ~30 high: a cluster of giant crystals on its dark rock (glowing) */
  crystal: (b) => crystalCluster(b),
  /** 26 long along x: a fallen petrified trunk or a broken stump and its fallen
   * pieces (PARTS, its variants), mineral chips at its foot */
  petrified: (b) => {
    for (const [x, y, r] of [
      [-4, 4.6, 0.9],
      [3, -4.2, 0.7],
      [9, 3.6, 0.6],
    ]) {
      b.blob([x, y, 0], r, r * 0.6, PETRIFIED_CUT, 0.3);
    }
  },
  // ---- The city's street furniture (city_streets.py), on the sidewalks ----
  /** A bench, a bin, a fire hydrant or a planter: PARTS, its variants */
  streetprop: () => undefined,
  /** Radius 0.5, ~16 high: a traffic light, its heads facing +y and +x */
  trafficlight: (b) => trafficLight(b),
  /** 16 × 6, ~12 high: a bus shelter or a newsstand kiosk: PARTS, its variants */
  busstop: () => undefined,
  // ---- The indoor races' buildings at their sites (race_buildings.py) ----
  /** Half 48 × 30, ~66 high: the robot factory (see factory()) */
  factory: (b) => factory(b),
  /** Half 46 × 26, ~32 high: the toxic lab and its tanks (see toxicLab()) */
  toxiclab: (b) => toxicLab(b),
  /** Half 44 × 20, ~66 high: the orbital station's launch base (see launchBase()) */
  launchbase: (b) => launchBase(b),
  /** Half 50 × 26, ~48 high: the gala's palace (see galaPalace()) */
  galapalace: (b) => galaPalace(b),
  // ---- Dojo Sakura's (circuits.py: the arena's own models, at their size) ----
  /** Its dojo hall, side halls, gate, bell pavilion, pagoda and torii: PARTS, its
   * variants (dojoHallParts) */
  dojohall: () => undefined,
  /** Its courtyard wall's section, stone lantern or bamboo fence's section: PARTS,
   * its variants (dojoWallParts) */
  dojowall: () => undefined,
  // ---- The banks (banks.py: small, tinted per instance: DETAIL_TINTS) ----
  /** A clump of reeds by the water: thin blades, three bulrushes (their brown heads) */
  reeds: (b) => {
    for (let i = 0; i < 8; i++) {
      const a = i * 2.39;
      const d = 0.6 + (i % 3) * 0.7;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      const h = 7 + ((i * 5) % 4);
      b.tri(
        [x - 0.35 * Math.sin(a), y + 0.35 * Math.cos(a), 0],
        [x + 0.35 * Math.sin(a), y - 0.35 * Math.cos(a), 0],
        [x * 1.9, y * 1.9, h],
        i % 2 ? REED_BLADE : REED_BLADE_DARK,
        true
      );
    }
    for (const [x, y, h] of [
      [0.3, 0.2, 11],
      [1.4, -0.8, 9.5],
      [-1.1, 0.9, 10],
    ]) {
      const tx = x * 1.4;
      const ty = y * 1.4;
      b.prism([x, y, 0], [tx, ty, h + 1], 0.22, 0.14, 3, REED_STEM);
      b.prism([tx, ty, h - 2.4], [tx, ty, h], 0.42, 0.38, 5, CATTAIL);
    }
  },
  /** Water lilies: round leaves lying on the water, each notched, a pink and white
   * flower on one, a bud */
  lilypads: (b) => {
    for (const [x, y, r, a, color] of [
      [0, 0, 3.2, 0.4, LILY_PAD],
      [5, 1.6, 2.4, 2.1, LILY_PAD_LIGHT],
      [-3.6, 3.4, 2.1, 4, LILY_PAD_DARK],
      [1.8, -4.6, 1.8, 5.2, LILY_PAD_LIGHT],
      [-4.4, -2.2, 1.5, 1.2, LILY_PAD],
    ] as [number, number, number, number, string][]) {
      lilyPad(b, x, y, r, a, color);
    }
    // (the flower: white petals around, pink ones within, a yellow heart)
    const z = 0.5;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      b.tri(
        [0.2 * c, 0.2 * s, z],
        [1.4 * c - 0.6 * s, 1.4 * s + 0.6 * c, z + 0.9],
        [1.9 * c, 1.9 * s, z + 0.5],
        LILY_PETAL,
        true
      );
      const a2 = a + Math.PI / 6;
      b.tri(
        [0, 0, z],
        [Math.cos(a2) * 1.2, Math.sin(a2) * 1.2, z + 1.4],
        [Math.cos(a2 + 0.5) * 0.8, Math.sin(a2 + 0.5) * 0.8, z + 1.2],
        LILY_PETAL_PINK,
        true
      );
    }
    b.blob([0, 0, z + 0.7], 0.45, 0.35, LILY_HEART, 0.1);
    // (a closed bud on another leaf)
    b.prism([5, 1.6, 0.4], [5.2, 1.7, 1.8], 0.5, 0.15, 4, LILY_PETAL_PINK);
  },
  // ---- The glowing swamp (swamp_glow.py) ----
  /** Trunk radius ~2.6 (roots out to ~8), ~30 high: a mangrove / bald cypress (see
   * swampTree()) */
  swamptree: (b) => swampTree(b),
  /** Radius ~3, ~11 high: a clump of reeds, their heads glowing (tinted per instance),
   * two tiny glowing caps at their foot */
  glowreed: (b) => glowReed(b),
  // ---- Lava Works' valley of forges (forge_valley.py) ----
  /** Half 34 × 23, ~66 high (its smoke ~100): a forge (see forge()) */
  forge: (b) => forge(b),
  /** Radius 10, ~15 high: a crucible of molten metal (see crucible()) */
  crucible: (b) => crucible(b),
  /** 24 long along y: a rail's segment on its iron girders (its wagon: PARTS, its
   * variants: see minecartParts) */
  minecart: (b) => minecartRails(b),
  // ---- Dédale Ninja's hidden village (ninja_village.py) ----
  /** Half 7 × 8, ~45 high: a wooden watchtower on stilts (see watchtower()) */
  watchtower: (b) => watchtower(b),
  /** A training dummy, a shuriken target or the pond's red footbridge: PARTS, its
   * variants (ninjaPropParts) */
  ninjaprop: () => undefined,
  // ---- The woods' variety (woodland.py) ----
  /** A clump of birches, an autumn tree, a dead tree, a mossy fallen trunk or a
   * stump: PARTS, its variants (woodlandParts) */
  woodland: () => undefined,
  // ---- The countryside's landmarks (landmarks_country.py) ----
  /** Half 12 × 8, ~27 high, its race out to y 16.5: a water mill (see watermill();
   * its wheel: SPINNING) */
  watermill: (b) => watermill(b),
  /** Its curtain wall, keep or fallen blocks, or a stone watchtower on a crest
   * (landmarks_hills.py): PARTS, its variants (castleParts) */
  castle: () => undefined,
  // ---- Forêt Potage's soup kitchen (soup_forest.py) ----
  /** The great soup pot, a giant carrot, a giant broccoli tree or a heap of chopped
   * vegetables: PARTS, its variants (soupPropParts) */
  soupprop: () => undefined,
  // ---- Valhalla's hall of the fallen (valhalla_hall.py) ----
  /** Its great hall or its beached longship: PARTS, its variants (longhallParts) */
  longhall: () => undefined,
  /** A runestone, a brazier, a shield rack, a palisade's section, its gate or a
   * spectral tree: PARTS, its variants (nordPropParts) */
  nordprop: () => undefined,
  // ---- Frost Peak's high-altitude station (frost_pass.py) ----
  /** Its observatory or its weather mast: PARTS, its variants (frostPeakParts) */
  frostpeak: () => undefined,
  /** A snowdrift, a snow pole, a lantern on its post, a line of pennants or an
   * instrument shelter: PARTS, its variants (frostPropParts) */
  frostprop: () => undefined,
  // ---- Neon Harbour's container port (neon_harbour.py) ----
  /** Its gantry crane, container ship or warehouse: PARTS, its variants
   * (portCraneParts) */
  portcrane: () => undefined,
  /** A stack of containers, a bollard, a floodlight, a rack of nets, a buoy, a tug or
   * a quay's section: PARTS, its variants (portPropParts) */
  portprop: () => undefined,
  // ---- Circuit Tina's practice ring (tina_ring.py) ----
  /** Its grandstand, timing tower, pit building or start gantry: PARTS, its variants
   * (tinaStandParts) */
  tinastand: () => undefined,
  /** A section of its track, a wall of tyres, a chequered flag, a floodlight mast, a
   * billboard or the podium: PARTS, its variants (tinaPropParts) */
  tinaprop: () => undefined,
  // ---- Toit Néon's tower and its neon block (neon_rooftop.py) ----
  /** The arena's tower or a lower block: PARTS, its variants (roofTowerParts) */
  rooftower: () => undefined,
  /** A neon sign, a parked car, a barrier, AC units or a neon lamp post: PARTS, its
   * variants (roofPropParts) */
  roofprop: () => undefined,
  // ---- Station orbitale's space centre (orbital_base.py) ----
  /** Its launch pad and rocket, control centre, tanks, bunker or a beacon: PARTS, its
   * variants (orbitPadParts) */
  orbitpad: () => undefined,
  /** Half 6 (its base), ~33 high: a dish antenna on its pedestal, its head turning
   * slowly round (SPINNING) */
  orbitdish: (b) => orbitDishPedestal(b),
  // ---- Visite Urbaine's sightseeing quarter (urban_tour.py) ----
  /** Its clock tower, fountain, bandstand, tour bus or a square's paving: PARTS, its
   * variants (tourPlaceParts) */
  tourplace: () => undefined,
  /** An information board, a café table under its parasol or a string of lights:
   * PARTS, its variants (tourPropParts) */
  tourprop: () => undefined,
  // ---- The crossroads' signposts (signposts.py) ----
  /** Its post or one of its arrows, the site's name on it: PARTS, its variants
   * (signpostParts, signpostMaterial) */
  signpost: () => undefined,
  // ---- The tunnel under Frost Peak's pass (tunnels.py): stood on its floor, not the
  // ground (hub-tunnels.ts propGround) ----
  /** A portal (100 wide, 43 high), its front (+y) out of the mountain: see
   * tunnelPortal() */
  tunnel: () => undefined,
  /** A section of the tube along y (32 long, 60 across, 31 high; stretched to fit
   * by its scale): see tunnelSection(), its lamps PARTS */
  tunnelsection: () => undefined,
  // ---- The half tunnels cut in the cliffs over the mountain roads (mountain_roads.py)
  /** A segment of its vault, a pillar and its arches or a head: PARTS, its variants
   * (cliffGalleryParts) */
  cliffgallery: () => undefined,
  // ---- The gala's French garden round its palace (gala_gardens.py) ----
  /** A statue, a clipped yew cone, an orange tree in its planter, a lantern post, a
   * round pool or an urn: PARTS, its variants (galaPropParts) */
  galaprop: () => undefined,
  // ---- The culverts where a stream passes under a road or a trail (streams.py) ----
  /** A head beside the road (along x, 27 long, its front +y facing the stream): see
   * culvertHead(), its moss PARTS (culvertParts) */
  culvert: (b) => culvertHead(b),
  // ---- Neon Harbour's security fence round its circuit (harbour_fence.py) ----
  /** A chain-link panel with barbed wire on top, 16 long along x (sections laid end
   * to end, stretched to fit by their scale), its barbed arms leaning out (-y): see
   * harbourFence() */
  harbourfence: (b) => harbourFence(b),
  // ---- Toit Néon's car park building round its raised deck (circuits.py) ----
  /** A section of its façades or a corner's pillar: PARTS, its variants
   * (roofShellParts) */
  roofshell: () => undefined,
  /** Its stairwell, water tower or a radio mast on its deck: PARTS, its variants
   * (roofGearParts) */
  roofgear: () => undefined,
  // ---- The breakwater at the foot of the city's quays on the open sea (promenade.py)
  /** A heap of granite blocks (half ~6), standing on the water's surface, going down
   * under it: see breakwaterBlocks() */
  breakwater: (b) => breakwaterBlocks(b),
  // ---- Frost Peak's run laid with its relief (tools/hub/frost_run.py) ----
  /** A section of a tunnel's vault (its lamp), a portal, a safety net's section or a
   * span of the chairlift, leaning with the road or the cables (island.ts
   * SLOPED_PROPS): PARTS, its variants (frostVaultParts) */
  frostvault: () => undefined,
  /** A banner on its pole (by its colour) or the finish banner across the road:
   * PARTS, its variants (frostRunParts) */
  frostrun: () => undefined,
  // ---- Dédale Ninja's castle laid with its relief (tools/hub/ninja_castle.py) ----
  /** A section of a floor's face, of its stone base, a parapet, a covered gallery's
   * section (its lantern), leaning with the road (island.ts SLOPED_PROPS): PARTS, its
   * variants (ninjaWallParts) */
  castlewall: () => undefined,
  /** Its keep's pavilion, a gate over the road, a banner, a gallery's portal: PARTS,
   * its variants (ninjaKeepParts) */
  castlekeep: () => undefined,
  // ---- Toit Néon's immense tower (tools/hub/circuits.py ROOF_SPIRE) ----
  /** Its body under the façades (a landmark) or its main door at its foot: PARTS,
   * its variants (roofSpireParts) */
  roofspire: () => undefined,
  // ---- Neon Harbour's circuit pieces, its race's own models (circuits.py) ----
  /** Its bridge over the channel, its exit gantry, a gate booth or the roundabout's
   * anchor: PARTS, its variants (harbourKitParts) */
  harbourkit: () => undefined,
  /** One of its containers the road goes through (a type of their own: the heaviest
   * pieces, not drawn under every other piece): PARTS, its variants
   * (harbourTunnelParts) */
  harbourtunnel: () => undefined,
  /** Its stacks of containers in its race's facade textures: PARTS, its variants by
   * paint (harbourBoxParts) */
  harbourbox: () => undefined,
  /** Its gantry crane, its race's model stretched over the ship (harbourCrane) */
  harbourcrane: (b) => harbourCrane(b),
  /** Its container ship, its race's model at a real ship's scale (harbourShip) */
  harbourship: (b) => harbourShip(b),
  // ---- The desert's dinosaur egg on its little island of grass (dino_egg.py) ----
  /** A huge speckled egg leaning in its nest (~16 high, its nest ~11.5 round): see
   * dinoEgg() */
  dinoegg: (b) => dinoEgg(b),
  /** The jump at the crash crater's entrance (platforms.py LAUNCH_RAMPS) */
  launchramp: (b) => launchRamp(b),
  // ---- The dragon's skeleton in the rock waste (dragon_bones.py) ----
  /** Its skull, a segment of its rib cage (the kart under its arches), its spine
   * going down, its pelvis, a segment of its tail, its tail's tip, a wing or a leg:
   * PARTS, its variants (dragonBoneParts) */
  dragonbone: () => undefined,
  // ---- Skjaldvik, the Viking village in the taiga (viking_village.py) ----
  /** A longhouse, the great hall, the drakkar, the pier or the palisade's gate: PARTS,
   * its variants (vikingVillageParts) */
  vikingvillage: () => undefined,
  /** A palisade's section, a shield rack, barrels, the campfire, a brazier, a hide on
   * its frame, a woodpile or a runestone: PARTS, its variants (vikingPropParts) */
  vikingprop: () => undefined,
  // ---- The tremplins over the deep rivers (river_jumps.py) ----
  /** A take-off ramp, its foot at the origin, up along +x to its lip: see jumpRamp() */
  jumpramp: (b) => jumpRamp(b, JUMP_RAMP),
  /** A landing ramp, its foot at the origin, up along +x toward the river */
  landramp: (b) => jumpRamp(b, LAND_RAMP),
  // ---- Forêt Potage's circuit's own pieces (potage_lights.py) ----
  /** A giant leek lamp, a leek, a cabbage, pumpkins, a low log wall's section (plain
   * or white) or a gourd lantern on its gallows: PARTS, its variants
   * (potagePropParts) */
  potageprop: () => undefined,
  /** Valhalla's crater's pieces (valhalla_decor.py): see valhallaPropParts, PARTS */
  valhallaprop: () => undefined,
  // ---- Gorge rouage's machinery, stands and paddock (gorge_works.py) ----
  /** Its paddle wheels, propellers, tower, gear block and stands: PARTS, its variants
   * (gorgeWorksParts), their wheels, blades and gears turning (worksMaterial) */
  gorgeworks: () => undefined,
  /** Its pipe runs, risers, lanterns, paddock tents, stores, pennant lines and a
   * bend's chevron boards: PARTS,
   * its variants (gorgePropParts) */
  gorgeprop: () => undefined,
  /** Its steam: puffs rising from its stacks, vents and valves, translucent, moved on
   * the hub's clock in the shader (steamMaterial): PARTS, its variants (gorgeSteamParts) */
  gorgesteam: () => undefined,
  /** Its places' pieces (gorge_places.py): tower-houses, cottages, footbridges,
   * gardens, the lookout, the spring-house, the ruined foundry, rusty wagons and
   * scrap, lanterns, railings: PARTS, its variants (gorgeHouseParts) */
  gorgehouse: () => undefined,
  /** Its copper mine's pieces (gorge_mine.py): galleries' segments, junctions, rooms,
   * the mouth, wagons, tools: PARTS, its variants (gorgeMineParts) */
  gorgemine: () => undefined,
  /** The Mars of the south-west's wasteland (mars_base.py): habitat domes, tubes,
   * greenhouses, the giant dish, the sunken rover, the landing module, the rocket,
   * pads, solar panels, the meteorite, light masts: PARTS, its variants
   * (marsBaseParts) */
  marsbase: () => undefined,
  /** The north mountain's places' pieces (alpine_north.py): the hermitage and its
   * belfry, prayer flags, the watchtower, the mine's mouth, a shed, a wagon, the
   * shepherd's hut, a dry-stone wall, a cairn, a lantern: PARTS, its variants, one
   * mesh each (alpineSiteParts, SPLIT_VARIANTS) */
  alpinesite: () => undefined,
  /** The north-west heights' places' pieces (highlands_west.py): the fox shrine, its
   * fountain, foxes and wishes' rack, the hot springs' pools and bathhouse, the
   * sawmill, log piles, the woodcutter's stump, the semaphore: PARTS, its variants,
   * one mesh each (highSiteParts, SPLIT_VARIANTS) */
  highsite: () => undefined,
  /** The open lands' places' pieces (open_lands.py): the roadside diner, its pumps,
   * neon sign and water tower, a planted car, the guinguette's pavilion, a string of
   * bulbs, a bistro table, a rowboat, a row of hives, the honey hut, the volcano
   * observatory and its mast: PARTS, its variants, one mesh each (openSiteParts,
   * SPLIT_VARIANTS) */
  opensite: () => undefined,
  /** The pirates' ship moored in their canal (pirate_cove.py): pirateShip */
  pirateship: (b) => pirateShip(b),
  /** The pirates' hideout's pieces (pirate_cove.py): the cave's mouth, segments and
   * end, the treasure chest, the ropes: PARTS, its variants, one mesh each
   * (piratePropParts, SPLIT_VARIANTS) */
  pirateprop: () => undefined,
  /** Lava Works' big factory pieces in the volcano's crater: the tall brick stack,
   * the twin steel stacks, the blast furnace, the gantry crane, the great gear's
   * train against the wall, the ladle's portal: PARTS, its variants, one mesh each
   * (lavaWorksParts, SPLIT_VARIANTS) */
  lavaworks: () => undefined,
  /** Lava Works' small pieces: pipe runs and their catwalks (straight, corner), a lit
   * workshop, a welding robot, the foreman robot, a worker: PARTS, its variants, one
   * mesh each (lavaPropParts, SPLIT_VARIANTS) */
  lavaprop: () => undefined,
  /** A lava fall down the crater's wall, glowing, its streaks running down: lavaFall */
  lavafall: (b) => lavaFall(b),
  // ---- The talking characters (tools/hub/npcs.py, hub-talk.ts) ----
  /** Vieux Brumaire, the sakura hills' old villager: straw hat, white beard, blue
   * tunic, his staff (~9.6 high): villager() */
  villager: (b) => villager(b, false),
  /** A hint stele by a road (hint_steles.py): a carved stone, its glyph glowing in
   * azure, a rare animal's poem (hint-steles.ts): hintStele */
  hintstele: (b) => hintStele(b, false),
  /** Wukong's bamboo grove round his clearing (bamboo_grove.py): giant bamboo, his
   * perches, the ruined shrine, its rubble, young shoots: PARTS, its variants, one
   * mesh each (bambooGroveParts, SPLIT_VARIANTS) */
  bamboogrove: () => undefined,
  /** La toundra (tundra_biome.py) : bouleaux nains, rochers à lichens, bois de caribou,
   * la tente du gardien, linaigrettes : PARTS, ses variantes, un maillage chacune
   * (tundraParts, SPLIT_VARIANTS) */
  tundraprop: () => undefined,
  /** La côte de basalte (basalt_biome.py) : orgues, souches et pavés de colonnes,
   * armérie, blocs à lichens, filets qui sèchent : PARTS, ses variantes, un maillage
   * chacune (basaltParts, SPLIT_VARIANTS) */
  basaltprop: () => undefined,
  /** Les piliers de grès (sandstone_biome.py) : aiguilles, piliers massifs et bas,
   * arches, griffes, pins de Huangshan, blocs, barrières : PARTS, ses variantes, un
   * maillage chacune (sandstoneParts, SPLIT_VARIANTS) */
  sandstoneprop: () => undefined,
  /** The vegetable gardens' own pieces (farms.py POTAGER, gardens.py): tomato stakes,
   * pumpkins, a scarecrow: PARTS, its variants (potagerParts) */
  potager: () => undefined,
  /**
   * Valhalla's crater's mist lying on its ground and its lake (valhalla_decor.py):
   * low wide sheets, pale green, translucent, swaying and breathing as a fall's mist
   * (`mistMaterial`). About 44 across, 5 high
   */
  helmist: (b) => {
    for (const [x, y, r, h, z] of HEL_MIST_SHEETS) {
      b.blob([x, y, z], r, h, z > 2.5 ? HEL_MIST_LIGHT : HEL_MIST, 0.3);
    }
  },
  /**
   * Tharsis' dust devil (mars_relief.py): a funnel of red dust widening up from a
   * narrow foot, its rings turned a little more each up (a twist, its streaks
   * lighter and darker in turn), a low cloud of dust round its foot; translucent,
   * turning and wandering in the shader (`dustDevilMaterial`). ~24 across at its top,
   * 46 high
   */
  dustdevil: (b) => dustDevil(b),
};

/** Tharsis' dust devil's model (see MODELS' dustdevil) */
function dustDevil(b: LowPolyBuilder) {
  const { foot, height, sides } = DUST_DEVIL;
  const rings = [foot, 1, 7, 14, 22, 31, 39, height];
  const ring = (k: number): Vec[] => {
    const z = rings[k];
    const t = (z - foot) / (height - foot);
    const r = 1.3 + 11 * t ** 1.6;
    return Array.from({ length: sides }, (_, i) => {
      const a = ((i + k * 0.45) / sides) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r, z] as Vec;
    });
  };
  for (let k = 0; k + 1 < rings.length; k++) {
    const lo = ring(k);
    const hi = ring(k + 1);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const color = i % 2 === 0 ? DUST : DUST_LIGHT;
      b.tri(lo[i], lo[j], hi[j], color);
      b.tri(lo[i], hi[j], hi[i], color);
    }
  }
  b.blob([0, 0, 0.4], 6.5, 2.4, DUST_SKIRT, 0.3);
}

/**
 * The tremplins' size (model units, a map px at their scale): river_jumps.py RAMP_LEN,
 * RAMP_RISE, RAMP_HALF and LAND_LEN, LAND_RISE, LAND_HALF (the ground under them
 * raised to their decks); arrows on the take-off ramp's deck
 */
export const JUMP_RAMP = { length: 96, rise: 56, half: 22, arrows: true };
export const LAND_RAMP = { length: 64, rise: 12, half: 26, arrows: false };
const RAMP_WOOD = ["#a4743f", "#8d6234"];
const RAMP_METAL = "#6e7780";
const RAMP_METAL_DARK = "#4a5158";
const RAMP_YELLOW = "#f2c418";
const RAMP_BLACK = "#24211d";
const RAMP_ARROW = "#f5f1e4";

/**
 * A low-poly ramp: a deck of planks rising `rise` over `length` along +x, metal sides
 * and rails, posts under its high end, yellow-black bands across its high edge and
 * down its front, white chevrons on the deck pointing up it (the take-off's)
 */
function jumpRamp(
  b: LowPolyBuilder,
  ramp: { length: number; rise: number; half: number; arrows: boolean }
) {
  const { length, rise, half, arrows } = ramp;
  const deck = (x: number) => (rise * x) / length + 1;
  // The planks across it
  const planks = Math.round(length / 8);
  for (let k = 0; k < planks; k++) {
    const x0 = (length * k) / planks;
    const x1 = (length * (k + 1)) / planks;
    const color = k === planks - 1 ? RAMP_BLACK : RAMP_WOOD[k % 2];
    quad(
      b,
      [x0, -half, deck(x0)],
      [x1, -half, deck(x1)],
      [x1, half, deck(x1)],
      [x0, half, deck(x0)],
      color
    );
  }
  // The yellow-black band at its lip (over the last plank)
  const lip = (length * (planks - 1)) / planks;
  const bands = 8;
  for (let k = 0; k < bands; k += 2) {
    const y0 = -half + (2 * half * k) / bands;
    const y1 = -half + (2 * half * (k + 1)) / bands;
    const s = (2 * half) / bands;
    quad(
      b,
      [lip, y0, deck(lip) + 0.1],
      [length, y0 + s * 0.6, deck(length) + 0.1],
      [length, y1 + s * 0.6, deck(length) + 0.1],
      [lip, y1, deck(lip) + 0.1],
      RAMP_YELLOW,
      true
    );
  }
  // Its sides down into the ground, its front down to the bank
  const foot = -6;
  const low = -Math.max(18, rise * 0.6);
  for (const y of [-half, half]) {
    quad(
      b,
      [0, y, foot],
      [length, y, low],
      [length, y, deck(length)],
      [0, y, deck(0)],
      RAMP_METAL,
      false,
      true
    );
    // (its rail along the edge, its posts under the lip)
    b.prism(
      [0, y, deck(0)],
      [length, y, deck(length) + 2.5],
      0.9,
      0.9,
      4,
      RAMP_METAL_DARK
    );
    b.prism(
      [length - 2, y, low],
      [length - 2, y, deck(length)],
      1.4,
      1.4,
      4,
      RAMP_METAL_DARK
    );
  }
  const stripes = 6;
  for (let k = 0; k < stripes; k++) {
    const y0 = -half + (2 * half * k) / stripes;
    const y1 = -half + (2 * half * (k + 1)) / stripes;
    quad(
      b,
      [length + 0.2, y0, low],
      [length + 0.2, y1, low],
      [length + 0.2, y1, deck(length)],
      [length + 0.2, y0, deck(length)],
      k % 2 ? RAMP_BLACK : RAMP_YELLOW,
      true,
      true
    );
  }
  // The chevrons up its deck
  if (arrows) {
    for (const x of [length * 0.22, length * 0.47, length * 0.72]) {
      const w = half * 0.6;
      const tip: Vec = [x + 7, 0, deck(x + 7) + 0.2];
      const z = (at: number) => deck(at) + 0.2;
      b.tri([x, -w, z(x)], [x + 3, -w, z(x + 3)], tip, RAMP_ARROW, true, true);
      b.tri(
        [x + 3, -w, z(x + 3)],
        [x + 10, 0, z(x + 10)],
        tip,
        RAMP_ARROW,
        true,
        true
      );
      b.tri([x, w, z(x)], tip, [x + 3, w, z(x + 3)], RAMP_ARROW, true, true);
      b.tri(
        [x + 3, w, z(x + 3)],
        tip,
        [x + 10, 0, z(x + 10)],
        RAMP_ARROW,
        true,
        true
      );
    }
  }
}

const EGG_SHELL = "#f6d898";
const EGG_SHELL_LIGHT = "#fbe6b8";
const EGG_SPOTS = ["#5f8f3a", "#8a5c34", "#47702f", "#a2733f"];
const EGG_CRACK = "#3b2f24";
const NEST_TWIG = "#7a5a34";
const NEST_TWIG_DARK = "#56402a";
const NEST_TWIG_LIGHT = "#a3814f";
const NEST_HAY = "#c4ad64";
const NEST_HAY_DARK = "#a08c4c";
const NEST_GRASS = ["#86a548", "#6f9a3c", "#a7b45a"];

/** The egg's height, its widest radius, its lean (rad, its top toward +x) */
export const DINO_EGG = { height: 16, radius: 6.6, lean: 0.26 };

/**
 * A dinosaur egg (its foot at the origin, the ground at z 0): a faceted ovoid leaning
 * toward +x, cream with green and brown speckles (its triangles' colours), a crack
 * near its top; in its nest of twigs on a mound of hay (going down under the ground on
 * a slope), tall grass, ferns, a bone and shell flakes round it
 */
function dinoEgg(b: LowPolyBuilder) {
  const { height, radius, lean } = DINO_EGG;
  dinoNest(b);
  const rings = 11;
  const sides = 14;
  const cos = Math.cos(lean);
  const sin = Math.sin(lean);
  // (leaning on its foot, sunk a little in the nest)
  const place = ([x, y, z]: Vec): Vec => [
    x * cos + z * sin,
    y,
    -x * sin + z * cos + 0.2,
  ];
  const grid: Vec[][] = [];
  for (let k = 0; k <= rings; k++) {
    const phi = (Math.PI * k) / rings;
    const z = (height * (1 - Math.cos(phi))) / 2;
    // (wider below its middle, pointed toward its top)
    const r = radius * Math.sin(phi) * (1.1 - (0.28 * z) / height);
    const row: Vec[] = [];
    for (let s = 0; s < sides; s++) {
      const a = ((s + (k % 2) * 0.5) / sides) * Math.PI * 2;
      row.push(place([Math.cos(a) * r, Math.sin(a) * r, z]));
    }
    grid.push(row);
  }
  // The speckles: a few patches (around, up, size, colour), a triangle in one takes
  // its colour; small ones scattered between them (one triangle each)
  const spots: [number, number, number, number][] = [
    [0.3, 0.32, 0.3, 0],
    [1.5, 0.55, 0.26, 2],
    [2.6, 0.3, 0.28, 1],
    [3.6, 0.62, 0.3, 3],
    [4.6, 0.38, 0.26, 0],
    [5.6, 0.7, 0.24, 2],
  ];
  const shade = (k: number, t: number) => {
    // (t: the triangle round its ring, two a side)
    const around = ((t / 2 + 0.5 + (k % 2) * 0.5) / sides) * Math.PI * 2;
    const up = (k + 0.5) / rings;
    for (const [a, u, size, c] of spots) {
      const da = Math.abs(
        ((around - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI
      );
      if (Math.hypot(da * 0.45, (up - u) * 1.6) < size * 0.42) {
        return EGG_SPOTS[c];
      }
    }
    const speck =
      Math.abs(Math.sin(k * 12.9898 + t * 78.233) * 43_758.5453) % 1;
    if (k > 0 && k < rings - 1 && speck < 0.07) {
      return EGG_SPOTS[Math.floor(speck * 57) % EGG_SPOTS.length];
    }
    return (k + t) % 5 ? EGG_SHELL : EGG_SHELL_LIGHT;
  };
  for (let k = 0; k < rings; k++) {
    for (let s = 0; s < sides; s++) {
      const s1 = (s + 1) % sides;
      const a = grid[k][s];
      const c = grid[k + 1][s];
      const d = grid[k + 1][s1];
      const e = grid[k][s1];
      if (k > 0) {
        b.tri(a, e, k % 2 ? d : c, shade(k, s * 2));
      }
      if (k < rings - 1) {
        b.tri(k % 2 ? a : e, d, c, shade(k, s * 2 + 1));
      }
    }
  }
  // The crack: a dark zigzag on its shell near the top, a chip out of it
  const surface = (k: number, s: number): Vec => {
    const k0 = Math.floor(k);
    const s0 = Math.floor(s);
    const fk = k - k0;
    const fs = s - s0;
    const p = (kk: number, ss: number) => grid[kk][ss % sides];
    const out: Vec = [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      const lo = p(k0, s0)[i] * (1 - fs) + p(k0, s0 + 1)[i] * fs;
      const hi = p(k0 + 1, s0)[i] * (1 - fs) + p(k0 + 1, s0 + 1)[i] * fs;
      out[i] = lo * (1 - fk) + hi * fk;
    }
    // (out of the shell a little, from its axis)
    const axis = place([0, 0, (height * k) / rings]);
    const dx = out[0] - axis[0];
    const dy = out[1] - axis[1];
    const dz = out[2] - axis[2];
    const n = Math.hypot(dx, dy, dz) || 1;
    return [
      out[0] + (dx / n) * 0.2,
      out[1] + (dy / n) * 0.2,
      out[2] + (dz / n) * 0.2,
    ];
  };
  const crack: [number, number][] = [
    [7.1, 2.2],
    [7.9, 2.9],
    [7.4, 3.6],
    [8.3, 4.2],
    [7.8, 5],
    [8.6, 5.7],
    [8.1, 6.5],
  ];
  for (let i = 0; i + 1 < crack.length; i++) {
    const p0 = surface(...crack[i]);
    const p1 = surface(...crack[i + 1]);
    const w = 0.28;
    quad(
      b,
      [p0[0], p0[1], p0[2] - w],
      [p1[0], p1[1], p1[2] - w],
      [p1[0], p1[1], p1[2] + w],
      [p0[0], p0[1], p0[2] + w],
      EGG_CRACK,
      false,
      true
    );
  }
  b.tri(
    surface(8.3, 4.2),
    surface(8.9, 4.6),
    surface(8.5, 3.6),
    EGG_CRACK,
    true
  );
  b.tri(
    surface(7.9, 2.9),
    surface(7.2, 3.1),
    surface(7.6, 2.4),
    EGG_CRACK,
    true
  );
}

/** The egg's nest: a mound of hay, a ring of twigs, grass, ferns, a bone, shell flakes */
function dinoNest(b: LowPolyBuilder) {
  // (the hay's mound: from under the ground (a slope) up to the twigs, its hollow)
  const sides = 12;
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const at = (a: number, r: number, z: number): Vec => [
      Math.cos(a) * r,
      Math.sin(a) * r,
      z,
    ];
    const color = i % 3 ? NEST_HAY : NEST_HAY_DARK;
    quad(
      b,
      at(a0, 11.5, -5),
      at(a1, 11.5, -5),
      at(a1, 9, 2.6),
      at(a0, 9, 2.6),
      color
    );
    quad(
      b,
      at(a0, 9, 2.6),
      at(a1, 9, 2.6),
      at(a1, 6, 1.4),
      at(a0, 6, 1.4),
      color
    );
    b.tri([0, 0, 0.8], at(a0, 6, 1.4), at(a1, 6, 1.4), NEST_HAY_DARK);
  }
  // The twigs: two rings of sticks round the rim, a few sticking out
  for (let i = 0; i < 26; i++) {
    const upper = i % 2;
    const a = (i / 26) * Math.PI * 2 + upper * 0.12;
    const r = upper ? 8.2 : 9.6;
    const z = upper ? 3.4 : 2.3;
    const half = 0.42 + (i % 3) * 0.06;
    const color = [NEST_TWIG, NEST_TWIG_DARK, NEST_TWIG_LIGHT][i % 3];
    b.prism(
      [Math.cos(a - half) * r, Math.sin(a - half) * r, z + (i % 4) * 0.25],
      [Math.cos(a + half) * r, Math.sin(a + half) * r, z + 0.5 - (i % 3) * 0.3],
      0.5,
      0.38,
      4,
      color
    );
    if (i % 5 === 0) {
      b.prism(
        [Math.cos(a) * (r - 1), Math.sin(a) * (r - 1), z],
        [Math.cos(a + 0.2) * (r + 3.5), Math.sin(a + 0.2) * (r + 3.5), z + 1.6],
        0.3,
        0.15,
        3,
        NEST_TWIG
      );
    }
  }
  // The tall grass round it (thin blades, two-sided)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.17;
    const r = 11 + (i % 4) * 0.8;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    const h = 4.5 + ((i * 7) % 5) * 0.9;
    const lean = 1.2 + (i % 3) * 0.5;
    b.tri(
      [x - Math.sin(a) * 0.6, y + Math.cos(a) * 0.6, -0.5],
      [x + Math.sin(a) * 0.6, y - Math.cos(a) * 0.6, -0.5],
      [x + Math.cos(a) * lean, y + Math.sin(a) * lean, h],
      NEST_GRASS[i % 3],
      true
    );
  }
  // A few ferns spreading at its foot
  for (const [fx, fy, size] of [
    [-12.5, 5, 1.1],
    [10.5, -9, 0.9],
    [3, 13, 1],
  ]) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const l = (5 + (i % 3)) * size;
      b.tri(
        [fx + Math.cos(a + 0.5) * 0.8, fy + Math.sin(a + 0.5) * 0.8, 0],
        [fx + Math.cos(a - 0.5) * 0.8, fy + Math.sin(a - 0.5) * 0.8, 0],
        [fx + Math.cos(a) * l, fy + Math.sin(a) * l, (2.5 + (i % 2)) * size],
        i % 2 ? "#3f8f3a" : "#2f7a32",
        true
      );
    }
  }
  // A bone in the grass, flakes of an older shell on the rim
  b.prism([-10.5, -8.5, 0.4], [-6.5, -11, 0.5], 0.45, 0.45, 5, BONE);
  b.blob([-10.7, -8.3, 0.5], 0.9, 0.7, BONE_DARK, 0.15);
  b.blob([-6.3, -11.2, 0.6], 0.9, 0.7, BONE_DARK, 0.15);
  for (const [x, y, z, r] of [
    [7, 7.5, 2.6, 0.4],
    [-8.4, 2.5, 2.8, 2.1],
    [12.5, 3, 0.2, 1.2],
  ]) {
    b.tri(
      [x + Math.cos(r) * 1.4, y + Math.sin(r) * 1.4, z],
      [x - Math.cos(r) * 1.2, y - Math.sin(r) * 1.2, z + 0.3],
      [x - Math.sin(r) * 1.1, y + Math.cos(r) * 1.1, z + 0.9],
      EGG_SHELL,
      true
    );
  }
}

// ---- The dragon's skeleton in the rock waste (tools/hub/dragon_bones.py) ----

const DRAGON_IVORY = "#e4d9bf";
const DRAGON_IVORY_LIGHT = "#efe6d0";
const DRAGON_GREY = "#b3ab9b";
const DRAGON_GREY_DARK = "#8b8476";
const DRAGON_HOLLOW = "#2b2622";
const DRAGON_SNOW = "#f3f7fa";
const DRAGON_FROST = "#dbe7ee";
const DRAGON_HORN = "#8f8574";
const DRAGON_CLAW = "#5f574c";
const DRAGON_MEMBRANE = ["#6e5d53", "#5a4b43", "#7a6a5c"];

/**
 * The skeleton's pieces (model units, a map px each at its scale 67, dragon_bones.py):
 * a rib's foot from the spine (along y), the top of the cage's vertebra, the spine's
 * piece going down (its chord along y), the tail's segment (along -y), the skull, the
 * wing and the leg (along y); the variants' bits
 */
export const DRAGON_BONE = {
  ribFoot: 58,
  spineTop: 90,
  spineLength: 120,
  tailLength: 85,
  skullLength: 100,
  wingLength: 170,
  legLength: 80,
  bits: {
    skull: 1,
    rib: 2,
    spine: 4,
    pelvis: 8,
    tail: 16,
    tailTip: 32,
    wing: 64,
    leg: 128,
  },
};

/**
 * A bone face's colour by its outward normal: snow (some frost) on the faces turned
 * up, the weathered grey under, ivory (lighter, greyer by turns) on the sides
 */
function dragonShade(
  nz: number,
  k: number,
  palette?: readonly string[]
): string {
  if (nz > 0.45) {
    return k % 5 === 2 ? DRAGON_FROST : DRAGON_SNOW;
  }
  if (palette) {
    return palette[k % palette.length];
  }
  if (nz < -0.35) {
    return DRAGON_GREY_DARK;
  }
  return [DRAGON_IVORY, DRAGON_IVORY_LIGHT, DRAGON_IVORY, DRAGON_GREY][k % 4];
}

/** A quad coloured by its normal out of `center` (dragonShade) */
function dragonQuad(
  b: LowPolyBuilder,
  p: readonly Vec[],
  center: Vec,
  k: number,
  palette?: readonly string[]
) {
  const c = [0, 1, 2].map(
    (i) => (p[0][i] + p[1][i] + p[2][i] + p[3][i]) / 4 - center[i]
  );
  const nz = c[2] / (Math.hypot(c[0], c[1], c[2]) || 1);
  const color = dragonShade(nz, k, palette);
  b.tri(p[0], p[1], p[2], color);
  b.tri(p[0], p[2], p[3], color);
}

/**
 * A bone along `points` (its radius at each), `sides` faces round, open at its ends
 * (sunk, or joined to the next): its rings carried along it (no twist), snow on the
 * faces turned up (dragonShade)
 */
function dragonTube(
  b: LowPolyBuilder,
  points: readonly Vec[],
  radii: readonly number[],
  sides = 5,
  palette?: readonly string[]
) {
  const n = points.length;
  const tangent = (i: number) => {
    const a = points[Math.max(0, i - 1)];
    const c = points[Math.min(n - 1, i + 1)];
    return new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
  };
  let t = tangent(0);
  let u = new Vector3()
    .crossVectors(
      t,
      Math.abs(t.z) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1)
    )
    .normalize();
  const rings: Vec[][] = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      // (the last ring's side carried onto this one's plane)
      t = tangent(i);
      u = u.addScaledVector(t, -u.dot(t)).normalize();
    }
    const w = new Vector3().crossVectors(t, u);
    const p = points[i];
    rings.push(
      Array.from({ length: sides }, (_, s) => {
        const a = (s / sides) * Math.PI * 2;
        const cos = Math.cos(a) * radii[i];
        const sin = Math.sin(a) * radii[i];
        return [
          p[0] + u.x * cos + w.x * sin,
          p[1] + u.y * cos + w.y * sin,
          p[2] + u.z * cos + w.z * sin,
        ] as Vec;
      })
    );
  }
  for (let i = 0; i + 1 < n; i++) {
    const mid: Vec = [
      (points[i][0] + points[i + 1][0]) / 2,
      (points[i][1] + points[i + 1][1]) / 2,
      (points[i][2] + points[i + 1][2]) / 2,
    ];
    for (let s = 0; s < sides; s++) {
      const s1 = (s + 1) % sides;
      dragonQuad(
        b,
        [rings[i][s], rings[i][s1], rings[i + 1][s1], rings[i + 1][s]],
        mid,
        i * 3 + s,
        palette
      );
    }
  }
}

/** A point along a polyline through `points` at share `t` (0..1 of its segments) */
function dragonAlong(points: readonly Vec[], t: number): Vec {
  const f = Math.min(
    points.length - 1.0001,
    Math.max(0, t * (points.length - 1))
  );
  const i = Math.floor(f);
  const k = f - i;
  return [0, 1, 2].map(
    (j) => points[i][j] * (1 - k) + points[i + 1][j] * k
  ) as Vec;
}

/**
 * The dragon's skeleton (`dragonbone`, tools/hub/dragon_bones.py), one piece per
 * variant (the prop's 6th number's low bits, under its slope span: island.ts
 * SLOPED_PROPS, each piece leaning with the ground along its y), ivory and grey bone,
 * snow on the faces turned up:
 *
 * - 1: the skull along +y (its back at the origin, its snout ~100 on), its upper jaw
 *   raised off the lower one lying on the ground, teeth, empty orbits, two great horns
 *   swept back and up;
 * - 2: a segment of the rib cage: its vertebra on top (along x, ~92 up) and a pair of
 *   ribs arching down to the ground either side (their feet at y ±58): the kart drives
 *   under them along x;
 * - 4: the spine going down from the cage's top (the origin, 90 up) to the ground
 *   (~120 along +y, curving): the neck, the tail's root;
 * - 8: the pelvis on the cage's segment (as 2: its blades over the spine);
 * - 16: a segment of the tail on the ground from its big end (the origin) along -y,
 *   tapering, its spines up;
 * - 32: the tail's tip: a bony spade;
 * - 64: a wing along +y: its arm raised from the shoulder (the origin) to the elbow,
 *   down to the wrist, four long fingers fanning to the ground, rags of membrane;
 * - 128: a leg lying along +y, its knee up, four toes clawed into the ground.
 *
 * Within their solids (island.ts SOLID_VARIANTS): the skull's, the ribs' feet, the leg's
 */
function dragonBoneParts(b: LowPolyBuilder, part: PropPart) {
  const bits = DRAGON_BONE.bits;
  part(bits.skull, 1, 0, () => dragonSkull(b));
  part(bits.rib, 1, 0, () => dragonRibs(b));
  part(bits.spine, 1, 0, () => {
    const { spineTop, spineLength } = DRAGON_BONE;
    const points: Vec[] = [];
    const radii: number[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      // (level as it leaves the cage, down to the ground, a little into it)
      points.push([
        -14 * Math.sin(Math.PI * t),
        spineLength * t,
        spineTop * (1 - t) ** 2 * (1 + 2 * t) - 3 * t,
      ]);
      radii.push(5 - 1.4 * t);
    }
    dragonTube(b, points, radii, 5);
    // (each vertebra's spine, up)
    for (let k = 0; k < 8; k++) {
      const p = dragonAlong(points, (k + 0.5) / 8);
      const r = radii[k];
      dragonTube(
        b,
        [
          [p[0], p[1], p[2] + r * 0.6],
          [p[0], p[1] - 2, p[2] + r + 5 - k * 0.3],
        ],
        [1.6, 0.3],
        4
      );
    }
  });
  part(bits.pelvis, 1, 0, () => {
    for (const s of [-1, 1]) {
      // (its blade over the spine, a little thick, its bar down to the hip)
      const top: Vec[] = [
        [-20, s * 5, 92],
        [12, s * 5, 95],
        [16, s * 27, 80],
        [-16, s * 31, 75],
      ];
      const under = top.map(([x, y, z]) => [x, y, z - 3] as Vec);
      dragonQuad(b, top, [0, s * 16, 70], 0);
      dragonQuad(
        b,
        [under[3], under[2], under[1], under[0]],
        [0, s * 16, 99],
        1
      );
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        dragonQuad(
          b,
          [top[i], under[i], under[j], top[j]],
          [-2, s * 16, 85],
          i
        );
      }
      dragonTube(
        b,
        [
          [-8, s * 28, 78],
          [-14, s * 40, 60],
          [-22, s * 50, 40],
        ],
        [3, 2.6, 3.2],
        5
      );
    }
    b.blob([-4, 0, 95], 6, 4, DRAGON_IVORY_LIGHT, 0.15);
  });
  part(bits.tail, 1, 0, () => {
    const { tailLength } = DRAGON_BONE;
    const points: Vec[] = [];
    const radii: number[] = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      points.push([5 * Math.sin(Math.PI * 2 * t), -tailLength * t, 1.2]);
      radii.push(4 - 1.1 * t);
    }
    dragonTube(b, points, radii, 5);
    for (let k = 0; k < 6; k++) {
      const p = dragonAlong(points, (k + 0.5) / 6);
      const r = radii[k];
      b.tri(
        [p[0], p[1] + 2.5, p[2] + r * 0.7],
        [p[0], p[1] - 2.5, p[2] + r * 0.7],
        [p[0], p[1] - 3.5, p[2] + r + 4 - k * 0.4],
        DRAGON_IVORY,
        true
      );
    }
  });
  part(bits.tailTip, 1, 0, () => {
    dragonTube(
      b,
      [
        [0, 0, 1.2],
        [2, -14, 1.4],
        [0, -30, 1.8],
      ],
      [2.9, 2.2, 1.6],
      5
    );
    // (the spade: a flat diamond, its ridge raised)
    const ridge: Vec = [0, -46, 4.5];
    const rim: Vec[] = [
      [0, -28, 2],
      [14, -46, 2.5],
      [0, -72, 2],
      [-14, -46, 2.5],
    ];
    for (let i = 0; i < 4; i++) {
      b.tri(
        rim[i],
        rim[(i + 1) % 4],
        ridge,
        i % 2 ? DRAGON_GREY : DRAGON_IVORY,
        true
      );
    }
  });
  part(bits.wing, 1, 0, () => dragonWing(b));
  part(bits.leg, 1, 0, () => dragonLeg(b));
}

/** The cage's segment: its vertebra along x on top, its two ribs down to y ±58 */
function dragonRibs(b: LowPolyBuilder) {
  const top = DRAGON_BONE.spineTop + 2;
  dragonTube(
    b,
    [
      [-15, 0, top - 2],
      [0, 0, top],
      [15, 0, top - 2],
    ],
    [4.5, 5.2, 4.5],
    5
  );
  dragonTube(
    b,
    [
      [0, 0, top + 3],
      [-3, 0, top + 12],
      [-6, 0, top + 21],
    ],
    [2.6, 1.6, 0.3],
    4
  );
  // (across y, z: out from the spine, its widest at mid-height, its foot sunk)
  const curve = [
    [4, 91],
    [22, 88],
    [40, 80],
    [53, 66],
    [61, 48],
    [64, 30],
    [62, 12],
    [59, -4],
    [57, -18],
  ];
  const radii = [3.2, 3.6, 4, 4.3, 4.4, 4.3, 4, 3.8, 3.6];
  for (const s of [-1, 1]) {
    dragonTube(
      b,
      curve.map(([y, z], i) => [-0.9 * i, s * y, z] as Vec),
      radii,
      5
    );
  }
}

/**
 * The skull along +y: its upper part (cranium and upper jaw) lofted through its
 * sections and raised round its hinge (the jaw ajar), its lower jaw on the ground
 */
function dragonSkull(b: LowPolyBuilder) {
  // (the upper part raised round the hinge at y 14, z 8)
  const lift = (14 * Math.PI) / 180;
  const cos = Math.cos(lift);
  const sin = Math.sin(lift);
  const up = ([x, y, z]: Vec): Vec => [
    x,
    14 + (y - 14) * cos - (z - 8) * sin,
    8 + (z - 8) * cos + (y - 14) * sin,
  ];
  // Its sections: y, half width, bottom, top
  const sections = [
    [0, 17, 6, 34],
    [18, 22, 6, 40],
    [38, 19, 7, 33],
    [58, 13, 8, 24],
    [80, 10, 9, 18],
    [100, 7, 9, 13],
  ];
  const ring = ([y, hw, zb, zt]: number[]): Vec[] => {
    const mid = zb + (zt - zb) * 0.45;
    return (
      [
        [-hw, y, zb],
        [-hw * 1.05, y, mid],
        [-hw * 0.6, y, zt],
        [hw * 0.6, y, zt],
        [hw * 1.05, y, mid],
        [hw, y, zb],
      ] as Vec[]
    ).map(up);
  };
  const rings = sections.map(ring);
  for (let i = 0; i + 1 < rings.length; i++) {
    const [y0, , zb0, zt0] = sections[i];
    const [y1, , zb1, zt1] = sections[i + 1];
    const center = up([0, (y0 + y1) / 2, (zb0 + zt0 + zb1 + zt1) / 4]);
    for (let s = 0; s < 6; s++) {
      const s1 = (s + 1) % 6;
      dragonQuad(
        b,
        [rings[i][s], rings[i][s1], rings[i + 1][s1], rings[i + 1][s]],
        center,
        i * 2 + s
      );
    }
  }
  // (its back and its snout closed)
  for (const [k, face] of [
    [0, -1],
    [rings.length - 1, 1],
  ]) {
    const r = rings[k];
    const center = up([0, sections[k][0] - face * 6, 20]);
    dragonQuad(b, [r[0], r[1], r[4], r[5]], center, 1);
    dragonQuad(b, [r[1], r[2], r[3], r[4]], center, 2);
  }
  // The orbits: empty, dark, under a brow ridge; the nostrils
  for (const s of [-1, 1]) {
    // (on its upper side's face, its normal out (0.86, 0.51), along y and the slant)
    const c: Vec = [s * 16.6, 35, 26];
    const n: Vec = [s * 0.86, 0, 0.51];
    const slant: Vec = [-s * 0.51, 0, 0.86];
    const at = (dy: number, ds: number): Vec =>
      up([
        c[0] + slant[0] * ds + n[0] * 0.6,
        c[1] + dy,
        c[2] + slant[2] * ds + n[2] * 0.6,
      ]);
    const eye = [at(-7, 0), at(0, 4.5), at(7, 0.5), at(0, -4)];
    b.tri(eye[0], eye[1], eye[2], DRAGON_HOLLOW, true);
    b.tri(eye[0], eye[2], eye[3], DRAGON_HOLLOW, true);
    dragonTube(
      b,
      [up([s * 13, 26, 35]), up([s * 16.5, 35, 33.5]), up([s * 16, 45, 30])],
      [2.2, 2.6, 1.8],
      4
    );
    b.tri(
      up([s * 2, 90, 13.6]),
      up([s * 6, 93, 13.4]),
      up([s * 3, 96, 13.2]),
      DRAGON_HOLLOW,
      true
    );
  }
  // The teeth: down from the upper jaw, up from the lower, a fang each side
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const y = 50 + k * 8.5;
      const hw = 13 - (k * 6) / 6;
      const zb = 8 + k * 0.2;
      const long = k === 4 ? 9 : 4.5;
      b.tri(
        up([s * hw * 0.92, y - 2, zb]),
        up([s * hw * 0.92, y + 2, zb]),
        up([s * hw * 0.88, y, zb - long]),
        DRAGON_IVORY_LIGHT,
        true
      );
    }
    for (let k = 0; k < 5; k++) {
      const y = 40 + k * 11;
      const x = s * (15 - k * 1.7);
      b.tri(
        [x, y - 2, 5],
        [x, y + 2, 5],
        [x * 0.98, y + 0.5, 10],
        DRAGON_IVORY_LIGHT,
        true
      );
    }
    // (its lower jaw lying on the ground, half sunk)
    dragonTube(
      b,
      [
        [s * 17, 12, 5],
        [s * 15, 50, 3.5],
        [s * 7, 96, 3],
      ],
      [3.8, 3.1, 2.7],
      4
    );
    // (its great horns swept back and up, its small spikes along its back)
    dragonTube(
      b,
      [
        up([s * 13, 8, 32]),
        up([s * 24, -4, 48]),
        up([s * 32, -20, 62]),
        up([s * 34, -36, 80]),
        up([s * 30, -44, 96]),
      ],
      [7, 5.8, 4.4, 2.6, 0.3],
      5,
      [DRAGON_HORN, DRAGON_GREY_DARK, DRAGON_HORN]
    );
    for (const [x, z] of [
      [16, 20],
      [11, 28],
    ]) {
      dragonTube(
        b,
        [up([s * x, 2, z]), up([s * (x + 9), -10, z + 3])],
        [2.4, 0.2],
        4
      );
    }
  }
  dragonTube(
    b,
    [
      [-7, 96, 3],
      [7, 96, 3],
    ],
    [2.7, 2.7],
    4
  );
  dragonTube(b, [up([0, 4, 36]), up([0, -8, 48])], [3, 0.2], 4);
}

/**
 * A wing along +y: the arm from the shoulder (the origin) up to the elbow and down to
 * the wrist, its thumb's claw, four fingers fanning down to the ground, rags of its
 * membrane between them and from the arm
 */
function dragonWing(b: LowPolyBuilder) {
  const elbow: Vec = [-6, 46, 52];
  const wrist: Vec = [-20, 104, 24];
  dragonTube(b, [[0, 0, 6], [-4, 22, 30], elbow], [4.6, 4, 4.8], 5);
  dragonTube(b, [elbow, [-14, 78, 42], wrist], [3.8, 3.2, 3.8], 5);
  dragonTube(
    b,
    [
      [-4, 50, 50],
      [-11, 80, 39],
      [-17, 102, 22],
    ],
    [2, 1.8, 2],
    4
  );
  b.blob(elbow, 5.4, 5, DRAGON_IVORY, 0.15);
  b.blob(wrist, 5, 4.4, DRAGON_IVORY_LIGHT, 0.15);
  dragonTube(b, [wrist, [-12, 110, 30], [-8, 108, 35]], [1.8, 1.1, 0.2], 4, [
    DRAGON_CLAW,
  ]);
  const tips: Vec[] = [
    [-92, 150, -1],
    [-64, 172, -1],
    [-30, 178, -1],
    [0, 166, -1.5],
  ];
  const fingers = tips.map((tip, i) => {
    const mid: Vec = [
      (wrist[0] + tip[0]) / 2,
      (wrist[1] + tip[1]) / 2,
      (wrist[2] + tip[2]) / 2 + 12 - i * 2,
    ];
    const points = [wrist, mid, tip];
    dragonTube(b, points, [2.4, 1.6, 0.5], 4);
    return points;
  });
  // The membrane's rags (dry, torn: two-sided)
  const f = (i: number, t: number) => dragonAlong(fingers[i], t);
  const rag = (a: Vec, c: Vec, d: Vec, k: number) =>
    b.tri(a, c, d, DRAGON_MEMBRANE[k % DRAGON_MEMBRANE.length], true);
  rag(f(0, 0.1), f(0, 0.8), f(1, 0.6), 0);
  rag(f(0, 0.1), f(1, 0.6), f(1, 0.15), 1);
  rag(f(1, 0.3), f(1, 0.9), f(2, 0.45), 2);
  rag(f(2, 0.55), f(2, 0.95), f(3, 0.8), 0);
  rag(f(3, 0.2), f(3, 0.7), [-2, 120, 0], 1);
  rag([0, 6, 8], elbow, [-36, 64, 0], 2);
  rag(dragonAlong([elbow, wrist], 0.5), wrist, [-34, 96, 2], 0);
}

/** A leg lying along +y: its thigh from the body to the knee, its shin down to the
 * ankle, four toes spread on the ground, their claws hooked into it */
function dragonLeg(b: LowPolyBuilder) {
  const knee: Vec = [3, 34, 26];
  const ankle: Vec = [6, 60, 3];
  dragonTube(b, [[0, 0, 12], [2, 18, 24], knee], [5, 4.2, 4.8], 5);
  dragonTube(b, [knee, [5, 48, 14], ankle], [4, 3.4, 3.6], 5);
  b.blob(knee, 5.4, 5, DRAGON_IVORY, 0.15);
  b.blob(ankle, 4.4, 3.6, DRAGON_IVORY_LIGHT, 0.15);
  for (const [x, y] of [
    [-8, 76],
    [2, 82],
    [12, 81],
    [20, 72],
  ]) {
    const end: Vec = [x, y, 1.5];
    const dx = x - ankle[0];
    const dy = y - ankle[1];
    const n = Math.hypot(dx, dy);
    dragonTube(
      b,
      [ankle, [(ankle[0] + x) / 2, (ankle[1] + y) / 2, 3.5], end],
      [2.2, 1.8, 1.5],
      4
    );
    dragonTube(
      b,
      [
        end,
        [x + (dx / n) * 4, y + (dy / n) * 4, 2.6],
        [x + (dx / n) * 8, y + (dy / n) * 8, -1.5],
      ],
      [1.5, 1, 0.15],
      4,
      [DRAGON_CLAW]
    );
  }
}

/**
 * Neon Harbour's circuit pieces (`harbourkit`, `harbourtunnel`, tools/hub/circuits.py
 * HARBOUR_KIT): its race's own models (world/props/harbour.ts), built at the map's size
 * (a model unit a map px at scale 100 / HUB_PROP_SCALE), along x. Its four containers
 * the road goes through (`harbourtunnel` 1, 2, 4, 8: their length, their paint, as
 * tools/harbour_map.py TUNNELS), its bridge's span over the flat of its deck, its exit
 * gantry's span
 */
export const HARBOUR_TUNNELS: readonly (readonly [number, string])[] = [
  [180, "#c0392b"],
  [160, "#2471a3"],
  [170, "#d35400"],
  [160, "#1e8449"],
];
/**
 * The bridge (variant 16): its length (over the island's level deck, circuits.py
 * deck_spans and half its DECK_LEVEL_PAD each end: not on its ramps), the deck over
 * the sea's surface (its piers down into the water)
 */
export const HARBOUR_BRIDGE = { length: 226, over: 17 };
/** The exit gantry's span between its feet (variant 32) */
export const HARBOUR_GATE_SPAN = 220;

/** A model's two points along x, `half` either side of its middle */
function alongX(half: number): [number, number][] {
  return [
    [-half, 0],
    [half, 0],
  ];
}

function harbourTunnelParts(b: LowPolyBuilder, part: PropPart) {
  HARBOUR_TUNNELS.forEach(([length, color], k) =>
    part(1 << k, 1, 0, () =>
      HARBOUR_PROPS["container-tunnel"](b, [0, 0, 0], 1, 0, {
        type: "container-tunnel",
        x: 0,
        y: 0,
        points: alongX(length / 2),
        color,
      })
    )
  );
}

function harbourKitParts(b: LowPolyBuilder, part: PropPart) {
  part(16, 1, 0, () => {
    // (its deck at the sea's height over the water, as the race's relief: its piers
    // reach down into it; then lowered onto the prop's foot, the deck)
    const from = b.vertexCount;
    const raised = Object.create(b, {
      heightAt: { value: () => HARBOUR_BRIDGE.over },
    }) as LowPolyBuilder;
    HARBOUR_PROPS["harbour-bridge"](raised, [0, 0, 0], 1, 0, {
      type: "harbour-bridge",
      x: 0,
      y: 0,
      points: alongX(HARBOUR_BRIDGE.length / 2),
    });
    b.lift(from, -HARBOUR_BRIDGE.over);
  });
  part(32, 1, 0, () =>
    HARBOUR_PROPS["exit-gate"](b, [0, 0, 0], 1, 0, {
      type: "exit-gate",
      x: 0,
      y: 0,
      points: alongX(HARBOUR_GATE_SPAN / 2),
    })
  );
  part(64, 1, 0, () =>
    HARBOUR_PROPS["gate-booth"](b, [0, 0, 0], 1, 0, {
      type: "gate-booth",
      x: 0,
      y: 0,
    })
  );
  part(128, 1, 0, () =>
    HARBOUR_PROPS["roundabout-monument"](b, [0, 0, 0], 1, 0, {
      type: "roundabout-monument",
      x: 0,
      y: 0,
    })
  );
}

/**
 * Neon Harbour's container ship (`harbourship`): its race's model (world/props/
 * harbour.ts cargo-ship, the frame's x its bow) at `scale` times its size, a real
 * ship's beside the kart: a hull 1 560 x 270 px, its deck 72 px over the sea, its
 * containers 120 x 30 x 30 px in rows of up to five tiers (their top ~221 px up;
 * `beam`: its half width over its bridge's wings, its hull's 135), its
 * superstructure at the stern (aft of `aft`, model units) raised `raise` times over
 * its deck (`deck`, model units): its bridge ~250 px up, over the highest containers
 * as on a real ship (the race's own stays as it is; tools/hub/circuits.py
 * HARBOUR_SHIP moors it)
 */
export const HARBOUR_SHIP = {
  scale: 3,
  length: 1566,
  beam: 144,
  deck: 24,
  aft: -200,
  raise: 1.5,
};

/** A point of the race's ship moved where the hub's draws it (HARBOUR_SHIP) */
export function harbourShipPoint([x, y, z]: Vec): Vec {
  const { scale, deck, aft, raise } = HARBOUR_SHIP;
  const top = deck * scale;
  return x < aft * scale && z > top
    ? [x, y, top + (z - top) * raise]
    : [x, y, z];
}

/**
 * A builder drawing through `b` every face with its points moved by `move`, none of
 * them from the first face `stop` matches on (its points before the move)
 */
function movedBuilder(
  b: LowPolyBuilder,
  move: (p: Vec) => Vec,
  stop?: (p: Vec, q: Vec, r: Vec, color: string) => boolean
): LowPolyBuilder {
  let stopped = false;
  // (every face of the race's models goes through tri)
  return Object.create(b, {
    tri: {
      value: (
        p: Vec,
        q: Vec,
        r: Vec,
        color: string,
        twoSided = false,
        bright = false
      ) => {
        stopped ||= stop?.(p, q, r, color) ?? false;
        if (!stopped) {
          b.tri(move(p), move(q), move(r), color, twoSided, bright);
        }
      },
    },
  }) as LowPolyBuilder;
}

function harbourShip(b: LowPolyBuilder) {
  const raised = movedBuilder(b, harbourShipPoint);
  HARBOUR_PROPS["cargo-ship"](raised, [0, 0, 0], HARBOUR_SHIP.scale, 0, {
    type: "cargo-ship",
    x: 0,
    y: 0,
  });
}

/**
 * Neon Harbour's gantry crane (`harbourcrane`): its race's model (world/props/
 * harbour.ts gantry-crane, the frame's x toward the water), its legs kept on the rails
 * painted on its quays (`gauge` either side of its middle, the race's), stretched to
 * reach over the ship: up `up` times (its boom 228-251 px over the quay, over the
 * ship's highest containers), out `out` times beyond `inner` (its boom ~410 px out
 * past its legs, over the far side of the ship), along the quay `along` times (its
 * legs 70 px either side of its middle: two cranes 170 px apart on the south quay keep
 * apart); its rails no longer than the painted ones (`rails` either side). Its
 * trolley and the container it carries not stretched (`load`, px): a container of the
 * stacks' size (HARBOUR_BOX, its length along the quay) hanging over the quay behind
 * the legs (its middle `x` from the crane's, its bottom `z` up: over the stacks and
 * the karts, clear of the legs and of the ship), its trolley under the boom
 */
export const HARBOUR_CRANE = {
  gauge: 30,
  inner: 34,
  out: 2.6,
  along: 2,
  up: 3.8,
  rails: 160,
  load: { x: -62, z: 130, paint: "#c46a1e", rib: "#894a15" },
};

/** A point of the race's crane moved where the hub's draws it (HARBOUR_CRANE) */
export function harbourCranePoint([x, y, z]: Vec): Vec {
  const { inner, out, along, up, rails } = HARBOUR_CRANE;
  const ax = Math.abs(x);
  const wx = ax <= inner ? x : Math.sign(x) * (inner + (ax - inner) * out);
  let wy = y * along;
  if (z < 1 && Math.abs(wy) > rails) {
    // (the rails: as long as the painted ones)
    wy = Math.sign(wy) * rails;
  }
  return [wx, wy, z * up];
}

/** A closed box (its bottom face too: seen from under it) standing on o */
function closedBox(
  b: LowPolyBuilder,
  o: Vec,
  sx: number,
  sy: number,
  sz: number,
  color: string
) {
  b.box(o, sx, sy, sz, 0, color);
  const [x0, x1, y0, y1] = [
    o[0] - sx / 2,
    o[0] + sx / 2,
    o[1] - sy / 2,
    o[1] + sy / 2,
  ];
  b.tri([x0, y0, o[2]], [x1, y1, o[2]], [x1, y0, o[2]], color);
  b.tri([x0, y0, o[2]], [x0, y1, o[2]], [x1, y1, o[2]], color);
}

function harbourCrane(b: LowPolyBuilder) {
  // (the race's trolley, last drawn, from its dark carriage on the boom: the hub's
  // own instead, its container unstretched)
  const trolley = "#23262e";
  const stretched = movedBuilder(
    b,
    harbourCranePoint,
    (p, q, r, color) => color === trolley && Math.min(p[2], q[2], r[2]) >= 66
  );
  HARBOUR_PROPS["gantry-crane"](stretched, [0, 0, 0], 1, 0, {
    type: "gantry-crane",
    x: 0,
    y: 0,
  });
  const { x, z, paint, rib } = HARBOUR_CRANE.load;
  const { length, width, height } = HARBOUR_BOX;
  const boom = harbourCranePoint([0, 0, 60])[2];
  const carriage = 12;
  closedBox(b, [x, 0, boom - carriage], 24, 36, carriage, trolley);
  const spreader = z + height + 4;
  for (const [dx, dy] of [
    [-6, -14],
    [6, -14],
    [-6, 14],
    [6, 14],
  ]) {
    b.prism(
      [x + dx, dy, boom - carriage],
      [x + dx * 1.5, dy * 3.5, spreader],
      0.6,
      0.6,
      3,
      "#9aa0aa"
    );
  }
  closedBox(b, [x, 0, z + height], 20, length + 4, 4, "#d4a82a");
  closedBox(b, [x, 0, z], width, length, height, paint);
  for (const y of [-48, -16, 16, 48]) {
    b.box([x, y, z + 1], width + 0.5, 2.5, height - 2, 0, rib);
  }
}

/**
 * Neon Harbour's stacks of containers (`harbourbox`): its race's boxes (a building
 * of a `container-<paint>` facade, 128 x 52 px, its walls 32 high as the race draws
 * them, along x), in its race's own textures (assets/img/buildings/facade-container-
 * <paint>-side, -end, -roof: each face once across, CircuitService's "stretch" fit,
 * each reading the right way from outside), one variant per paint (`paints`, their
 * bits 1, 2, 4, 8). The twelve images in one atlas (harbourBoxAtlas), one material
 */
export const HARBOUR_BOX = {
  length: 128,
  width: 52,
  height: 32,
  paints: ["red", "blue", "green", "orange"],
};

/**
 * The atlas of the containers' faces (HARBOUR_BOX): a paint per 256 px square (its
 * column the paint's bit 1 or 4, its row 2 or 8), its roof (256 x 104) on top, its side
 * (256 x 64) under it, its end (104 x 64) under the side; image px
 */
export const HARBOUR_BOX_ATLAS = {
  size: 512,
  roof: [0, 0, 256, 104],
  side: [0, 104, 256, 64],
  end: [0, 168, 104, 64],
} as const;

/** The containers' faces' texture coordinates, in the order of their vertices */
let uvMarks: number[] = [];

function harbourBoxParts(b: LowPolyBuilder, part: PropPart) {
  const { length, width, height, paints } = HARBOUR_BOX;
  const [hx, hy] = [length / 2, width / 2];
  const { size } = HARBOUR_BOX_ATLAS;
  paints.forEach((_, k) =>
    part(1 << k, 1, 0, () => {
      const ox = (k % 2) * 256;
      const oy = Math.floor(k / 2) * 256;
      /**
       * A face (its corners from its bottom-left seen from outside, counterclockwise)
       * in its image's rectangle (atlas px), its bottom-left at the image's bottom-left
       */
      const face = (
        corners: [Vec, Vec, Vec, Vec],
        [x, y, w, h]: readonly number[]
      ) => {
        // (half a texel in: never the neighbour's texels)
        const u0 = (ox + x + 0.5) / size;
        const u1 = (ox + x + w - 0.5) / size;
        const v0 = 1 - (oy + y + h - 0.5) / size;
        const v1 = 1 - (oy + y + 0.5) / size;
        const uv = [
          [u0, v0],
          [u1, v0],
          [u1, v1],
          [u0, v1],
        ];
        const [a, c, d, e] = corners;
        b.tri(a, c, d, "#ffffff");
        b.tri(a, d, e, "#ffffff");
        for (const i of [0, 1, 2, 0, 2, 3]) {
          uvMarks.push(...uv[i]);
        }
      };
      const { roof, side, end } = HARBOUR_BOX_ATLAS;
      // The long walls (seen from -y, then from +y), the ends, the roof
      face(
        [
          [-hx, -hy, 0],
          [hx, -hy, 0],
          [hx, -hy, height],
          [-hx, -hy, height],
        ],
        side
      );
      face(
        [
          [hx, hy, 0],
          [-hx, hy, 0],
          [-hx, hy, height],
          [hx, hy, height],
        ],
        side
      );
      face(
        [
          [hx, -hy, 0],
          [hx, hy, 0],
          [hx, hy, height],
          [hx, -hy, height],
        ],
        end
      );
      face(
        [
          [-hx, hy, 0],
          [-hx, -hy, 0],
          [-hx, -hy, height],
          [-hx, hy, height],
        ],
        end
      );
      face(
        [
          [-hx, -hy, height],
          [hx, -hy, height],
          [hx, hy, height],
          [-hx, hy, height],
        ],
        roof
      );
    })
  );
}

/** The containers' atlas (HARBOUR_BOX_ATLAS), drawn as its images load */
let harbourBoxTexture: CanvasTexture | null = null;

/**
 * The containers' atlas: the race's twelve facade images (the same files) drawn into
 * one canvas once they load, sampled as the race samples them (nearest, no mipmaps,
 * their colors as they are)
 */
function harbourBoxAtlas(): Texture {
  if (harbourBoxTexture) {
    return harbourBoxTexture;
  }
  const { size } = HARBOUR_BOX_ATLAS;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = NoColorSpace;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#5a5f6a";
    context.fillRect(0, 0, size, size);
    HARBOUR_BOX.paints.forEach((paint, k) => {
      const ox = (k % 2) * 256;
      const oy = Math.floor(k / 2) * 256;
      for (const face of ["roof", "side", "end"] as const) {
        const [x, y, w, h] = HARBOUR_BOX_ATLAS[face];
        const image = new Image();
        image.onload = () => {
          context.drawImage(image, ox + x, oy + y, w, h);
          texture.needsUpdate = true;
        };
        image.src = `assets/img/buildings/facade-container-${paint}-${face}.png`;
      }
    });
  }
  harbourBoxTexture = texture;
  return texture;
}

/** The containers' material: their variant parts (as partMaterial), the atlas */
function harbourBoxMaterial(): MeshBasicMaterial {
  return litByHub(
    new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
      map: harbourBoxAtlas(),
    }),
    hubNodes()?.props.parts()
  );
}

/** The breakwater's granite: light, mid and dark (wet at the foot) */
const GRANITE = ["#8f8d88", "#7a7873", "#62615d"];

/**
 * A heap of the breakwater's granite blocks (the water's surface at z 0): three
 * rough blocks leaning on each other, going ~2.5 under the surface (seen through the
 * shallows, never ending on it) and up to ~3.2 over it (about the quay's top: its
 * wall 5 px or more over the water, the props drawn 1.5 times bigger), within a
 * radius of ~6.5
 */
function breakwaterBlocks(b: LowPolyBuilder) {
  b.blob([0.4, 0.2, 0], 4, 2.6, GRANITE[0], 0.22);
  b.blob([-3, 1.8, -0.5], 3.2, 2.2, GRANITE[1], 0.22);
  b.blob([2.6, -2.2, -0.6], 3, 2, GRANITE[2], 0.22);
}

/** Frost Peak's run (frost_run.py): its map's px in model units (drawn 1.5 bigger) */
const RUN_PX = 1 / 1.5;
/**
 * Its tunnels' vault (model units, the road along y): half its width between its
 * walls (44 px), its ceiling over the road (26 px, its map's), the chamfers of its
 * corners, a section's length (36 px: laid every 24, overlapping)
 */
export const FROST_VAULT = {
  half: 44 * RUN_PX,
  top: 26 * RUN_PX,
  chamfer: 6 * RUN_PX,
  length: 36 * RUN_PX,
} as const;
/** How deep a portal's rock goes into the mountain (model units: the race's 12 px) */
const FROST_PORTAL_DEPTH = 12 * RUN_PX;
/**
 * A safety net's section along y (24 px), its height (5 px: low, the lacets' ridges
 * fenced on both sides not a wall of orange; the ridge itself stops the kart)
 */
export const FROST_NET = { length: 24 * RUN_PX, top: 5 * RUN_PX } as const;
/**
 * A span of the chairlift along y (48 px), its cables' height (30 px: the stations'
 * anchors, cablestation at 83 %) and half their spread (CABLE.rail at 83 %)
 */
export const FROST_LIFT = {
  length: 48 * RUN_PX,
  cable: 30 * RUN_PX,
  rail: 5 * 0.83,
} as const;
/** The finish banner's span between its posts (104 px), its board's top (26 px) */
export const FROST_FINISH = { span: 104 * RUN_PX, top: 26 * RUN_PX } as const;
/** A turn's chevron board between its posts (16 px), its board's bottom and top */
export const FROST_CHEVRON = {
  span: 16 * RUN_PX,
  bottom: 4 * RUN_PX,
  top: 10 * RUN_PX,
} as const;
/** The banners' colours (frostrun's variants 1, 2, 4, 8: frost_run.py BANNERS) */
const RUN_BANNERS = ["#d8342f", "#2f6fd6", "#f2c230", "#2fa84f"];
const RUN_ROCK = "#6b7080";
const RUN_ROCK_DARK = "#555a68";
const RUN_VAULT = "#2c2e36";
const RUN_VAULT_WALL = "#34363f";
const RUN_TIMBER = "#5e3a1c";
const RUN_TIMBER_LIGHT = "#7a4e26";
const RUN_LAMP = "#ffe2a0";
const RUN_NET = "#ff7a1a";
const RUN_NET_DARK = "#e2600e";
const RUN_POST = "#3a3c44";
const RUN_STEEL = "#2a2c34";
const RUN_BOARD_DARK = "#1c1e26";
const RUN_BOARD_LIGHT = "#f4f4f6";
const RUN_RED = "#d8342f";
const RUN_POLE = "#e8e2d4";
const RUN_KNOB = "#f6c84a";

/**
 * Frost Peak's run (frost_run.py), one piece each, the road (or the cables) along y,
 * leaning with it (island.ts SLOPED_PROPS): a section of a tunnel's vault (1: dark
 * rock inside, a timber frame across its middle, rock and snow on its top, its walls
 * stopping the kart), its lamp on a wall (2, glowing), a portal (4: rock and timber
 * round the mouth, its front +y out of the tunnel, rocks heaped over it), a safety
 * net's section (8: orange netting on its posts), a span of the chairlift (16: two
 * cables, a chair going up on one, one coming down on the other)
 */
function frostVaultParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => frostVault(b));
  part(2, 1, 0, () => {
    const x = FROST_VAULT.half - 0.9;
    b.box([x + 0.4, 0, FROST_VAULT.top - 7.4], 0.6, 0.6, 0.6, 0, RUN_POST);
    glowBox(b, [x, 0, FROST_VAULT.top - 8.6], 1.1, 1.6, 1.2, RUN_LAMP);
  });
  part(4, 1, 0, () => frostPortal(b));
  part(8, 1, 0, () => frostNet(b));
  part(16, 1, 0, () => frostLiftSpan(b));
}

/** A section of the vault (see frostVaultParts) */
function frostVault(b: LowPolyBuilder) {
  const { half, top, chamfer, length } = FROST_VAULT;
  const y = length / 2;
  const inner = half - chamfer;
  quad(
    b,
    [-inner, -y, top],
    [inner, -y, top],
    [inner, y, top],
    [-inner, y, top],
    RUN_VAULT,
    false,
    true
  );
  for (const s of [-1, 1]) {
    // (the chamfer, the wall down into the ground, the rock on top outside)
    quad(
      b,
      [s * half, -y, top - chamfer],
      [s * half, y, top - chamfer],
      [s * inner, y, top],
      [s * inner, -y, top],
      RUN_VAULT_WALL,
      false,
      true
    );
    quad(
      b,
      [s * half, -y, -2],
      [s * half, y, -2],
      [s * half, y, top - chamfer],
      [s * half, -y, top - chamfer],
      RUN_VAULT_WALL,
      false,
      true
    );
    quad(
      b,
      [s * inner, -y, top + 0.1],
      [s * inner, y, top + 0.1],
      [s * (half + 12), y, top + 4],
      [s * (half + 12), -y, top + 4],
      RUN_ROCK
    );
    quad(
      b,
      [s * (half + 12), -y, top + 4],
      [s * (half + 12), y, top + 4],
      [s * (half + 13), y, -2],
      [s * (half + 13), -y, -2],
      RUN_ROCK_DARK
    );
    // (a timber post against the wall)
    b.prism(
      [s * (half - 0.8), 0, -1],
      [s * (half - 0.8), 0, top - chamfer + 0.4],
      0.75,
      0.75,
      4,
      RUN_TIMBER,
      RUN_TIMBER_LIGHT
    );
  }
  quad(
    b,
    [-inner, -y, top + 0.1],
    [-inner, y, top + 0.1],
    [inner, y, top + 0.1],
    [inner, -y, top + 0.1],
    RUN_ROCK_DARK
  );
  b.prism(
    [-inner, 0, top - 0.7],
    [inner, 0, top - 0.7],
    0.7,
    0.7,
    4,
    RUN_TIMBER_LIGHT
  );
  // (rocks and snow lying on its top, seen from the slopes above)
  b.blob([-6, 0, top + 2.5], 11, 3.5, RUN_ROCK, 0.3);
  b.blob([8, 2, top + 2.5], 9, 3, RUN_ROCK_DARK, 0.3);
  b.blob([0, 0, top + 4.6], 14, 1.8, SNOW, 0.15);
}

/**
 * A portal, its front +y out of the tunnel (see frostVaultParts): the race's
 * (world/props/frost.ts tunnel), solid blocks of rock FROST_PORTAL_DEPTH deep into the
 * mountain (-y), closed on every side (seen from the side on the way out, rock and no
 * paper-thin edge): a lintel over the mouth, a pier either side, a timber frame
 */
function frostPortal(b: LowPolyBuilder) {
  const { half, top } = FROST_VAULT;
  const face = half + 20 * RUN_PX;
  const d = -FROST_PORTAL_DEPTH;
  const block = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    color: string,
    side: string
  ) => {
    // (front, back, top, bottom, the two ends)
    quad(
      b,
      [x0, 0, z0],
      [x1, 0, z0],
      [x1, 0, z1],
      [x0, 0, z1],
      color,
      false,
      true
    );
    quad(
      b,
      [x0, d, z0],
      [x1, d, z0],
      [x1, d, z1],
      [x0, d, z1],
      side,
      false,
      true
    );
    quad(
      b,
      [x0, 0, z1],
      [x1, 0, z1],
      [x1, d, z1],
      [x0, d, z1],
      side,
      false,
      true
    );
    quad(
      b,
      [x0, 0, z0],
      [x1, 0, z0],
      [x1, d, z0],
      [x0, d, z0],
      side,
      false,
      true
    );
    for (const x of [x0, x1]) {
      quad(
        b,
        [x, 0, z0],
        [x, d, z0],
        [x, d, z1],
        [x, 0, z1],
        side,
        false,
        true
      );
    }
  };
  const lintel = top - 2 * RUN_PX;
  block(-face, face, lintel, top + 12 * RUN_PX, RUN_ROCK, RUN_ROCK_DARK);
  for (const s of [-1, 1]) {
    const [x0, x1] = s < 0 ? [-face, -half] : [half, face];
    block(x0, x1, -3, lintel, RUN_ROCK_DARK, RUN_ROCK);
    b.prism(
      [s * (half - 0.7), 0.7, -1],
      [s * (half - 0.7), 0.7, top + 0.7],
      1.2,
      1.2,
      4,
      RUN_TIMBER,
      RUN_TIMBER_LIGHT
    );
    // (rough rock round the blocks' outer ends: the portal set in the mountain)
    b.blob([s * (face - 1.3), -3.3, top * 0.5], 8, top * 0.7, RUN_ROCK_DARK);
  }
  b.prism(
    [-half - 1.3, 0.7, top],
    [half + 1.3, 0.7, top],
    1.2,
    1.2,
    4,
    RUN_TIMBER_LIGHT
  );
  // (rocks heaped over it, snow on them in mounds, not one flat sheet)
  for (const x of [-0.8, 0, 0.8]) {
    b.blob([x * half, -5.3, top + 6], 12, 7, x ? RUN_ROCK_DARK : RUN_ROCK);
  }
  for (const x of [-0.55, 0, 0.55]) {
    b.blob([x * half, -6, top + 11.3], half * 0.5, 4, SNOW, 0.2);
  }
}

/** A safety net's section along y (see frostVaultParts) */
function frostNet(b: LowPolyBuilder) {
  const { length, top } = FROST_NET;
  const y = length / 2;
  for (const s of [-1, 1]) {
    b.prism([0, s * y, -1], [0, s * y, top + 0.6], 0.35, 0.3, 4, RUN_POST);
  }
  quad(
    b,
    [0, -y, 0.6],
    [0, y, 0.6],
    [0, y, top],
    [0, -y, top],
    RUN_NET,
    false,
    true
  );
  b.prism([0, -y, top], [0, y, top], 0.12, 0.12, 3, RUN_NET_DARK);
}

/** A span of the chairlift along y (see frostVaultParts) */
function frostLiftSpan(b: LowPolyBuilder) {
  const { length, cable, rail } = FROST_LIFT;
  const y = length / 2;
  for (const [x, at, color] of [
    [rail, -y / 2, "#2f6fd6"],
    [-rail, y / 2, RUN_RED],
  ] as const) {
    b.prism([x, -y, cable], [x, y, cable], 0.17, 0.17, 3, RUN_STEEL);
    // (a chair hanging under its cable: its hanger, its seat and back)
    b.prism([x, at, cable], [x, at, cable - 3.6], 0.13, 0.13, 3, RUN_STEEL);
    b.box([x, at, cable - 4.6], 2.6, 1.8, 0.7, 0, color);
    b.box([x, at - 0.8, cable - 4.6], 2.6, 0.4, 2, 0, color);
  }
}

/**
 * Frost Peak's run's pieces standing on the ground, one each: a banner on its pole,
 * its pennant flying +x (1, 2, 4, 8: red, blue, yellow, green), the finish banner
 * across the road (16, the road along y: a post either side, a chequered board with
 * red trims over the road)
 */
function frostRunParts(b: LowPolyBuilder, part: PropPart) {
  RUN_BANNERS.forEach((color, k) =>
    part(2 ** k, 1, 0, () => frostBanner(b, color))
  );
  part(16, 1, 0, () => frostFinish(b));
  part(32, 1, 0, () => frostChevron(b));
}

/**
 * A turn's chevron board (32, the map's frost-chevron, along x): a post either side,
 * white, red chevrons pointing +x on both faces
 */
function frostChevron(b: LowPolyBuilder) {
  const { span, bottom, top } = FROST_CHEVRON;
  const x = span / 2;
  for (const s of [-1, 1]) {
    b.prism([s * x, 0, -0.5], [s * x, 0, top + 0.3], 0.4, 0.4, 4, RUN_POST);
  }
  quad(
    b,
    [-x, 0, bottom],
    [x, 0, bottom],
    [x, 0, top],
    [-x, 0, top],
    RUN_BOARD_LIGHT,
    false,
    true
  );
  const cells = 3;
  const cell = span / cells;
  const mid = (bottom + top) / 2;
  const half = (top - bottom) / 2 - 0.4;
  const bar = cell * 0.32;
  for (const y of [-0.1, 0.1]) {
    for (let k = 0; k < cells; k++) {
      const tip = -x + (k + 0.78) * cell;
      const back = -x + (k + 0.22) * cell;
      for (const sign of [-1, 1]) {
        quad(
          b,
          [back, y, mid + sign * half],
          [back + bar, y, mid + sign * half],
          [tip, y, mid],
          [tip - bar, y, mid],
          RUN_RED,
          false,
          true
        );
      }
    }
  }
}

/** A banner on its pole (the map's at scale 1, its pennant +x) */
function frostBanner(b: LowPolyBuilder, color: string) {
  const top = 22 * RUN_PX;
  b.prism([0, 0, -0.5], [0, 0, top], 0.33, 0.27, 5, RUN_POLE);
  b.tri([0, 0, top - 0.3], [0, 0, top - 4.7], [6.7, 1, top - 2.3], color, true);
  b.blob([0, 0, top + 0.4], 0.6, 0.6, RUN_KNOB, 0.1);
}

/** The finish banner across the road (see frostRunParts) */
function frostFinish(b: LowPolyBuilder) {
  const { span, top } = FROST_FINISH;
  const x = span / 2;
  for (const s of [-1, 1]) {
    b.prism([s * x, 0, -1], [s * x, 0, top + 1.4], 1.07, 0.93, 6, TRIM);
    b.blob([s * x, 0, top + 1.9], 1.2, 1.2, RUN_RED, 0.1);
  }
  const band = 4;
  const cells = 26;
  for (let k = 0; k < cells; k++) {
    const x0 = -x + (k / cells) * span;
    const x1 = -x + ((k + 1) / cells) * span;
    for (const row of [0, 1]) {
      const z0 = top - (band * (row + 1)) / 2 - 0.7;
      const z1 = top - (band * row) / 2 - 0.7;
      quad(
        b,
        [x0, 0, z0],
        [x1, 0, z0],
        [x1, 0, z1],
        [x0, 0, z1],
        (k + row) % 2 ? RUN_BOARD_DARK : RUN_BOARD_LIGHT,
        false,
        true
      );
    }
    for (const [z0, z1] of [
      [top - 0.7, top + 0.4],
      [top - band - 1.8, top - band - 0.7],
    ]) {
      quad(
        b,
        [x0, 0, z0],
        [x1, 0, z0],
        [x1, 0, z1],
        [x0, 0, z1],
        RUN_RED,
        false,
        true
      );
    }
  }
}

/**
 * Dédale Ninja's castle laid with its relief (tools/hub/ninja_castle.py): its pieces
 * built in its map's px (laid at 100 / 1.5 %: a unit a px), the race's own builders
 * (world/props/castle.ts) where they fit. Its floors are terraces on the island's
 * points: a floor's face stands on the lower floor's row of points, the step up to
 * the upper floor's row (16 px in, NINJA_FACE.rise higher) under its roof.
 */
export const NINJA_FACE = {
  /** A section's length along x */
  length: 32,
  /**
   * Its white wall's top over the lower floor (its foot a little under it): over the
   * upper floor (36 up), so that each floor's wall and roof stand clear of the terrace
   * below from the court and from afar (the floors 36 apart, set back 112 to 120 px)
   */
  wall: 40,
  /** The step to the upper floor, the upper floor's row of points (px in, -y) */
  rise: 36,
  back: 16,
  /**
   * Its roof (a roofed wall's, curved): its eave out over the lower floor (+y), its
   * knee, its ridge over the step, its back down onto the upper floor (-y); each a
   * [y, z over the wall's top]
   */
  eave: [13, 0.5],
  knee: [3, 5],
  ridge: [-9, 11],
  backEave: [-23, 6],
  /**
   * Its wall's foot: down in the ground, the upper floors' faces lifted (16 px a
   * floor, ninja_castle.py FACE_LIFT, their hue's lift) still standing on theirs
   */
  foot: -36,
} as const;
/**
 * A face with nothing over the upper floor (ninjaFlushFace): its skirt this far out
 * of the upper floor's row of points (px, toward the lower one's, NINJA_FACE.back
 * away), its foot this far down in the bank there, its top over the upper floor's
 * ground (under a px)
 */
export const NINJA_FLUSH = { out: 8, under: 5, over: 0.4 } as const;
/** The stone base: a section's length, its top's coping out to its face (+y) */
export const NINJA_BASE = { length: 32, reach: 15, drop: 58 } as const;
/** A parapet's section along x */
export const NINJA_PARAPET = { length: 24 } as const;
/** A section of the chute's rails along y (from a post to the next), its top */
export const NINJA_RAIL = { length: 16, top: 6 } as const;
/**
 * The keep's storeys from its stone platform up (half size, wall height, its roof's
 * eave out past its walls, the roof's rise): five white storeys under curved
 * grey-blue roofs, ~190 px over the summit (the race's pavilion ~85), the castle's
 * landmark seen from afar, over the floors' roofs from the court
 */
export const NINJA_STOREYS: readonly (readonly [
  number,
  number,
  number,
  number,
])[] = [
  [41, 28, 14, 14],
  [34, 24, 12, 13],
  [27, 21, 11, 12],
  [21, 18, 10, 12],
  [16, 17, 9, 17],
];
/** The keep's stone platform: its half size at its foot, at its top, its height */
const NINJA_PLINTH = [46, 43, 18] as const;
/**
 * A corner turret (castlekeep 64, a sumi-yagura on a floor's corner): its two
 * storeys (as NINJA_STOREYS), its stone foot down over the step
 */
export const NINJA_TURRET: readonly (readonly [
  number,
  number,
  number,
  number,
])[] = [
  [13, 24, 7, 9],
  [9.5, 14, 6, 12],
];
/**
 * The castle's white walls and stones' gain (LowPolyBuilder.gain): pale on the sides
 * turned from the sun (the court's, the north), never grey
 */
const NINJA_GAIN = 1.4;
/**
 * A covered gallery's section along y (the road): half its width between its walls,
 * its ceiling over the road (26 px, the race's CEILING), its length (laid every 16 px)
 */
export const NINJA_GALLERY = { half: 33, top: 26, length: 24 } as const;
/** A gate's span between its posts (the race's builder at its scale 1) */
export const NINJA_GATE_SPAN = 80;
const NINJA_PLASTER = "#e8e2d4";
const NINJA_PLASTER_SHADE = "#d6cebe";
const NINJA_TIMBER = "#3a2a22";
const NINJA_TIMBER_LIGHT = "#56402e";
const NINJA_TILE = "#4a5674";
const NINJA_TILE_DARK = "#3a4560";
const NINJA_TILE_UNDER = "#2e2a2c";
const NINJA_STONE = "#b9b2a4";
const NINJA_STONE_LIGHT = "#cdc6b8";
const NINJA_STONE_DARK = "#9c9588";
const NINJA_INSIDE = "#4a3e36";
const NINJA_INSIDE_DARK = "#3a3029";
const NINJA_CEILING = "#2e2520";
const NINJA_PAPER = "#ffb070";
const NINJA_LACQUER = "#b23a2e";
const NINJA_LACQUER_DARK = "#7e2a24";
const NINJA_GOLD = "#d8b04a";
const NINJA_WINDOW = "#2c2622";
const NINJA_BANNERS = ["#c8322c", "#f0e8d8", "#2a2a3a"];

/** Draws with the castle's pale gain (NINJA_GAIN) */
function ninjaPale(b: LowPolyBuilder, draw: () => void) {
  const gain = b.gain;
  b.gain = NINJA_GAIN;
  draw();
  b.gain = gain;
}

/**
 * The castle's walls, one piece each, front +y out of the castle (or the road along
 * y): a floor's face (1: a white wall with its timbers and windows up past the upper
 * floor, its curved roof's eave out over the lower floor, its ridge over the step:
 * ninjaFace), its eave's end turned up at -x or +x (32, 64: at the castle's
 * corners), the stone base (2: its coping from its row of points out over the step,
 * its battered face down into the moat or the court), a parapet (4: the race's), a
 * covered gallery's section (8: dark inside, its ceiling over the road, its tiled
 * roof; its walls stop the kart), its paper lantern (16, glowing), a section of the
 * chute's rails (128: the race's red lacquered posts and rails, its timber skirt
 * down over the floors below; the road along y); the galleries and rails leaning
 * with the road (island.ts SLOPED_PROPS); a floor's face with nothing over the upper
 * floor (256: where the road runs along a floor's lip, ninjaFlushFace)
 */
function ninjaWallParts(b: LowPolyBuilder, part: PropPart) {
  const half = NINJA_FACE.length / 2;
  part(1, 1, 0, () => ninjaFace(b, half));
  part(256, 1, 0, () => ninjaFlushFace(b, half));
  part(32, 1, 0, () => ninjaEaveTip(b, -half, -1));
  part(64, 1, 0, () => ninjaEaveTip(b, half, 1));
  part(2, 1, 0, () => ninjaBase(b));
  part(128, 1, 0, () => ninjaRail(b));
  part(4, 1, 0, () =>
    CASTLE_PROPS["castle-parapet"](b, [0, 0, 0], 1, 0, {
      type: "castle-parapet",
      x: 0,
      y: 50,
      points: [
        [-NINJA_PARAPET.length / 2, 0],
        [NINJA_PARAPET.length / 2, 0],
      ],
    })
  );
  part(8, 1, 0, () => ninjaGallery(b));
  part(16, 1, 0, () => {
    const { half: h, top } = NINJA_GALLERY;
    const x = h * 0.45;
    b.prism([x, 0, top - 4], [x, 0, top], 0.15, 0.15, 3, NINJA_TIMBER);
    b.prism([x, 0, top - 8], [x, 0, top - 4], 1.4, 1.4, 6, NINJA_PAPER);
    b.blob([x, 0, top - 6], 1.6, 2.4, NINJA_PAPER, 0, true);
  });
}

/**
 * A floor's face (see ninjaWallParts): its white wall (its timbers, two rows of
 * windows, a few lit at night) from under the lower floor up past the upper one, and
 * its curved roof (a roofed wall's: its eave out over the lower floor, flared, its
 * ridge over the step, its back down onto the upper floor, the wall's back under it)
 */
function ninjaFace(b: LowPolyBuilder, half: number) {
  const { wall, rise, back, eave, knee, ridge, backEave, foot } = NINJA_FACE;
  ninjaPale(b, () => {
    quad(
      b,
      [-half, 0, foot],
      [half, 0, foot],
      [half, 0, wall],
      [-half, 0, wall],
      NINJA_PLASTER
    );
    quad(
      b,
      [half, -back - 2, rise + foot],
      [-half, -back - 2, rise + foot],
      [-half, -back - 2, wall + 6],
      [half, -back - 2, wall + 6],
      NINJA_PLASTER_SHADE
    );
  });
  // (its timbers: a band under its eave, posts; its windows between)
  quad(
    b,
    [-half, 0.15, wall - 2.5],
    [half, 0.15, wall - 2.5],
    [half, 0.15, wall],
    [-half, 0.15, wall],
    NINJA_TIMBER
  );
  for (const x of [-half, 0, half]) {
    quad(
      b,
      [x - 0.9, 0.2, foot],
      [x + 0.9, 0.2, foot],
      [x + 0.9, 0.2, wall - 2.5],
      [x - 0.9, 0.2, wall - 2.5],
      NINJA_TIMBER_LIGHT
    );
  }
  for (const [k, x] of [-half / 2, half / 2].entries()) {
    for (const [z0, z1] of [
      [10, 15],
      [25, 30],
    ]) {
      lamp(b, 2 * k + (z0 > 20 ? 1 : 0), () =>
        quad(
          b,
          [x - 4, 0.25, z0],
          [x + 4, 0.25, z0],
          [x + 4, 0.25, z1],
          [x - 4, 0.25, z1],
          NINJA_WINDOW
        )
      );
    }
  }
  // (its roof: its slopes in rows of tiles, its underside, the eave's white edge,
  // the ridge)
  const at = ([y, z]: readonly [number, number], x: number): Vec => [
    x,
    y,
    wall + z,
  ];
  const slope = (
    p: readonly [number, number],
    q: readonly [number, number],
    color: string
  ) =>
    quad(
      b,
      at(p, -half),
      at(p, half),
      at(q, half),
      at(q, -half),
      color,
      false,
      true
    );
  slope(eave, knee, NINJA_TILE);
  slope(knee, ridge, NINJA_TILE_DARK);
  slope(ridge, backEave, NINJA_TILE);
  quad(
    b,
    [-half, eave[0], wall + eave[1] - 0.8],
    [half, eave[0], wall + eave[1] - 0.8],
    [half, 0, wall],
    [-half, 0, wall],
    NINJA_TILE_UNDER,
    false,
    true
  );
  b.prism(
    at([eave[0], eave[1] + 0.2], -half),
    at([eave[0], eave[1] + 0.2], half),
    0.6,
    0.6,
    4,
    NINJA_PLASTER_SHADE
  );
  b.prism(
    at([ridge[0], ridge[1] + 0.4], -half),
    at([ridge[0], ridge[1] + 0.4], half),
    1.2,
    1.2,
    4,
    NINJA_TILE_DARK
  );
}

/**
 * A floor's face where the road runs along the upper floor's lip, under a gallery's
 * wall (ninja_castle.py lay_castle): no roof, nothing past the upper floor's row of
 * points nor over it. The gallery's dark timber wall (as seen from outside) carried
 * down over the top of the bank between the two rows: a skirt NINJA_FLUSH.out px out
 * of the upper row, from the bank's slope up to the upper floor, its top boarded
 * back to the lip, its ends closed; the bank's stone left bare under it, as on
 * either side
 */
function ninjaFlushFace(b: LowPolyBuilder, half: number) {
  const { rise, back } = NINJA_FACE;
  const { out, under, over } = NINJA_FLUSH;
  const y = out - back;
  const top = rise + over;
  // (the bank's height there, the skirt's foot `under` px in it)
  const foot = (rise * (back - out)) / back - under;
  quad(
    b,
    [-half, y, foot],
    [half, y, foot],
    [half, y, top],
    [-half, y, top],
    NINJA_INSIDE_DARK,
    false,
    true
  );
  quad(
    b,
    [-half, y, top],
    [half, y, top],
    [half, -back, top],
    [-half, -back, top],
    NINJA_INSIDE_DARK,
    false,
    true
  );
  for (const x of [-half, half]) {
    b.tri([x, y, foot], [x, y, top], [x, -back, top], NINJA_INSIDE_DARK, true);
  }
  // (its timbers: a rail along its top, a post at each end and in the middle)
  quad(
    b,
    [-half, y + 0.15, top - 2.5],
    [half, y + 0.15, top - 2.5],
    [half, y + 0.15, top],
    [-half, y + 0.15, top],
    NINJA_TIMBER,
    false,
    true
  );
  for (const x of [-half, 0, half]) {
    quad(
      b,
      [x - 0.9, y + 0.2, foot],
      [x + 0.9, y + 0.2, foot],
      [x + 0.9, y + 0.2, top - 2.5],
      [x - 0.9, y + 0.2, top - 2.5],
      NINJA_TIMBER_LIGHT,
      false,
      true
    );
  }
}

/**
 * An eave's end turned up at x (`side`: its way along x), at the castle's corners:
 * its tiles from the ridge out to its corner, raised and drawn out along x
 */
function ninjaEaveTip(b: LowPolyBuilder, x: number, side: number) {
  const { wall, eave, knee, ridge } = NINJA_FACE;
  const tip: Vec = [x + side * 11, eave[0] + 4, wall + eave[1] + 5];
  const e: Vec = [x, eave[0], wall + eave[1]];
  b.tri(
    [x, ridge[0], wall + ridge[1]],
    [x, knee[0], wall + knee[1]],
    tip,
    NINJA_TILE_DARK,
    true
  );
  b.tri([x, knee[0], wall + knee[1]], e, tip, NINJA_TILE, true);
  b.tri([x, 0, wall], tip, [e[0], e[1], e[2] - 0.8], NINJA_TILE_UNDER, true);
  b.prism(
    [e[0], e[1], e[2] + 0.2],
    [tip[0], tip[1], tip[2] + 0.2],
    0.6,
    0.6,
    4,
    NINJA_PLASTER_SHADE
  );
}

/** The stone base's section (see ninjaWallParts) */
function ninjaBase(b: LowPolyBuilder) {
  ninjaPale(b, () => ninjaBaseStones(b));
}

function ninjaBaseStones(b: LowPolyBuilder) {
  const { length, reach, drop } = NINJA_BASE;
  const x = length / 2;
  // (its coping over the step, a little over its row of points)
  quad(
    b,
    [-x, -1, 0.4],
    [x, -1, 0.4],
    [x, reach + 1, 0.4],
    [-x, reach + 1, 0.4],
    NINJA_STONE_LIGHT,
    false,
    true
  );
  // (its face: courses of stone, battered, from its top down into the water or the
  // court)
  const courses = 6;
  for (let k = 0; k < courses; k++) {
    const za = 0.4 - (drop * k) / courses;
    const zb = 0.4 - (drop * (k + 1)) / courses;
    const ya = reach + 1 + (2.5 * k) / courses;
    const yb = reach + 1 + (2.5 * (k + 1)) / courses;
    quad(
      b,
      [-x, yb, zb],
      [x, yb, zb],
      [x, ya, za],
      [-x, ya, za],
      k % 2 ? NINJA_STONE : NINJA_STONE_DARK,
      false,
      true
    );
  }
  // (a few joints across)
  for (const u of [-x / 2, x / 2]) {
    b.prism(
      [u, reach + 1.6, 0.2],
      [u, reach + 3.4, -drop],
      0.3,
      0.3,
      3,
      NINJA_STONE_DARK
    );
  }
}

/**
 * A section of the chute's rails along y (see ninjaWallParts): a post at each end, two
 * rails between, the timber skirt from the road down past the floors under the chute
 * (two-sided: seen from the chute and from the terraces)
 */
function ninjaRail(b: LowPolyBuilder) {
  const { length, top } = NINJA_RAIL;
  const y = length / 2;
  for (const v of [-y, y]) {
    b.prism(
      [0, v, -1],
      [0, v, top],
      0.7,
      0.6,
      4,
      NINJA_LACQUER_DARK,
      NINJA_GOLD
    );
  }
  for (const z of [2.6, top - 0.4]) {
    b.prism([0, -y, z], [0, y, z], 0.5, 0.5, 4, NINJA_LACQUER);
  }
  quad(
    b,
    [0, -y, -44],
    [0, y, -44],
    [0, y, 0.2],
    [0, -y, 0.2],
    NINJA_TIMBER_LIGHT,
    false,
    true
  );
}

/** A covered gallery's section along y (see ninjaWallParts) */
function ninjaGallery(b: LowPolyBuilder) {
  const { half, top, length } = NINJA_GALLERY;
  const y = length / 2;
  quad(
    b,
    [-half, -y, top],
    [half, -y, top],
    [half, y, top],
    [-half, y, top],
    NINJA_CEILING,
    false,
    true
  );
  for (const s of [-1, 1]) {
    const x = s * half;
    // (inside: dark plaster over a timber skirting; outside: white under the eave)
    quad(
      b,
      [x, -y, -3],
      [x, y, -3],
      [x, y, top],
      [x, -y, top],
      s > 0 ? NINJA_INSIDE : NINJA_INSIDE_DARK,
      false,
      true
    );
    quad(
      b,
      [x - s * 0.2, -y, -1],
      [x - s * 0.2, y, -1],
      [x - s * 0.2, y, 5],
      [x - s * 0.2, -y, 5],
      NINJA_TIMBER,
      false,
      true
    );
    const out = x + s * 1.5;
    quad(
      b,
      [out, -y, top - 6],
      [out, y, top - 6],
      [out, y, top + 1],
      [out, -y, top + 1],
      NINJA_PLASTER,
      false,
      true
    );
    // (the roof: from the eave out over the walls up to the ridge, its underside)
    quad(
      b,
      [x + s * 7, -y, top - 1],
      [x + s * 7, y, top - 1],
      [0, y, top + 9],
      [0, -y, top + 9],
      s > 0 ? NINJA_TILE : NINJA_TILE_DARK,
      false,
      true
    );
    quad(
      b,
      [x + s * 7, -y, top - 1.6],
      [x + s * 7, y, top - 1.6],
      [out, y, top - 0.5],
      [out, -y, top - 0.5],
      NINJA_TILE_UNDER,
      false,
      true
    );
    // (a post against the wall)
    b.prism(
      [x - s, 0, -1],
      [x - s, 0, top - 0.5],
      1.1,
      1.1,
      4,
      NINJA_TIMBER,
      NINJA_TIMBER_LIGHT
    );
  }
  b.prism([0, -y, top + 9.4], [0, y, top + 9.4], 1, 1, 4, NINJA_TILE_DARK);
  b.prism(
    [-(half - 1), 0, top - 1.2],
    [half - 1, 0, top - 1.2],
    1,
    1,
    4,
    NINJA_TIMBER_LIGHT
  );
}

/**
 * The castle's tall pieces, one each: its keep on the summit (1: three storeys on a
 * stone platform, taller than the race's pavilion, ninjaKeep; a landmark, the same
 * masses afar), a gate over the road (2: the
 * race's, its posts NINJA_GATE_SPAN apart along x), a nobori banner (4, 8, 16: red,
 * white, dark), a covered gallery's portal (32: a timber frame and its gable, the
 * road along y, its front +y out of the gallery), a corner turret (64: two storeys on a
 * floor's corner, ninjaTurret)
 */
function ninjaKeepParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => ninjaKeep(b, false));
  part(2, 1, 0, () =>
    CASTLE_PROPS["castle-gate"](b, [-NINJA_GATE_SPAN / 2, 0, 0], 1, 0, {
      type: "castle-gate",
      x: -NINJA_GATE_SPAN / 2,
      y: 0,
      points: [[NINJA_GATE_SPAN / 2, 0]],
    })
  );
  NINJA_BANNERS.forEach((color, k) =>
    part(4 << k, 1, 0, () =>
      CASTLE_PROPS["castle-nobori"](b, [0, 0, 0], 1, 0, {
        type: "castle-nobori",
        x: 0,
        y: 0,
        color,
      })
    )
  );
  part(32, 1, 0, () => ninjaPortal(b));
  part(64, 1, 0, () => ninjaTurret(b, false));
}

/** A gallery's portal (see ninjaKeepParts) */
function ninjaPortal(b: LowPolyBuilder) {
  const { half, top } = NINJA_GALLERY;
  for (const s of [-1, 1]) {
    b.prism(
      [s * (half - 0.5), 0.5, -2],
      [s * (half - 0.5), 0.5, top + 1],
      1.8,
      1.8,
      4,
      NINJA_TIMBER,
      NINJA_TIMBER_LIGHT
    );
  }
  b.prism(
    [-half - 3, 0.5, top],
    [half + 3, 0.5, top],
    1.6,
    1.6,
    4,
    NINJA_TIMBER_LIGHT
  );
  // (the gable: white, its two tiled slopes down past the walls)
  b.tri(
    [-half - 1, 0.2, top],
    [half + 1, 0.2, top],
    [0, 0.2, top + 9],
    NINJA_PLASTER,
    true
  );
  for (const s of [-1, 1]) {
    quad(
      b,
      [s * (half + 7), 3, top - 1],
      [0, 3, top + 9.5],
      [0, -6, top + 9.5],
      [s * (half + 7), -6, top - 1],
      NINJA_TILE,
      false,
      true
    );
  }
}

/**
 * The keep's and the turrets' poorer models seen afar (LANDMARK_FAR_FROM): their
 * stone platform, their white storeys and their curved roofs, no timbers, windows,
 * gables nor turned-up corners
 */
function farNinjaKeepParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => ninjaKeep(b, true));
  part(64, 1, 0, () => ninjaTurret(b, true));
}

/**
 * A square frustum round the z axis (a stone platform's battered sides, a roof's
 * band): from half sizes (ax, ay) at z0 to (bx, by) at z1, its corners at z0 raised
 * by `turn` (an eave's corners turned up)
 */
function ninjaBand(
  b: LowPolyBuilder,
  z0: number,
  z1: number,
  [ax, ay]: readonly [number, number],
  [bx, by]: readonly [number, number],
  color: string,
  turn = 0
) {
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (let k = 0; k < 4; k++) {
    const [sx, sy] = corners[k];
    const [tx, ty] = corners[(k + 1) % 4];
    const a0: Vec = [sx * ax, sy * ay, z0 + turn];
    const c0: Vec = [tx * ax, ty * ay, z0 + turn];
    const a1: Vec = [sx * bx, sy * by, z1];
    const c1: Vec = [tx * bx, ty * by, z1];
    if (turn === 0) {
      quad(b, a0, c0, c1, a1, color, false, true);
      continue;
    }
    // (the eave's middle down, its corners turned up)
    const m0: Vec = [(a0[0] + c0[0]) / 2, (a0[1] + c0[1]) / 2, z0];
    const m1: Vec = [(a1[0] + c1[0]) / 2, (a1[1] + c1[1]) / 2, z1];
    quad(b, a0, m0, m1, a1, color, false, true);
    quad(b, m0, c0, c1, m1, color, false, true);
  }
}

/**
 * Storeys (NINJA_STOREYS, NINJA_TURRET) from z up: each a white wall under a curved
 * roof (a flared band from its eave out past the walls, its corners turned up, a
 * steeper one up to the next storey's walls; the top one's up to a short ridge along
 * x, its gold ornaments), its underside dark; near (`far` false), its timbers and
 * windows (lit at night from `lamps`), the gables (`gables`: the storeys carrying
 * one on each side). Returns the ridge's height
 */
function ninjaStoreys(
  b: LowPolyBuilder,
  storeys: typeof NINJA_STOREYS,
  z: number,
  far: boolean,
  lamps: number,
  gables: readonly number[] = []
): number {
  let ridge = z;
  for (const [k, [half, wall, eave, rise]] of storeys.entries()) {
    const top = k === storeys.length - 1;
    ninjaPale(b, () =>
      b.box([0, 0, z - 1], 2 * half, 2 * half, wall + 1, 0, NINJA_PLASTER)
    );
    const roof = half + eave;
    const eaveZ = z + wall - 1;
    // (the flared band out to a third of the way up, the rest steeper)
    const knee = half + eave * 0.4;
    const kneeZ = eaveZ + rise * 0.3;
    const next = storeys[k + 1]?.[0] ?? 0;
    const turn = far ? 0 : 3.5;
    ninjaBand(b, eaveZ, kneeZ, [roof, roof], [knee, knee], NINJA_TILE, turn);
    const end: [number, number] = top
      ? [half * 0.5, 1.2]
      : [next - 0.5, next - 0.5];
    ninjaBand(b, kneeZ, eaveZ + rise, [knee, knee], end, NINJA_TILE_DARK);
    if (top) {
      quad(
        b,
        [-end[0], -end[1], eaveZ + rise],
        [end[0], -end[1], eaveZ + rise],
        [end[0], end[1], eaveZ + rise],
        [-end[0], end[1], eaveZ + rise],
        NINJA_TILE_DARK
      );
      b.prism(
        [-end[0] - 1, 0, eaveZ + rise + 0.4],
        [end[0] + 1, 0, eaveZ + rise + 0.4],
        1.3,
        1.3,
        4,
        NINJA_TILE_DARK
      );
      for (const side of [-1, 1]) {
        const tip: Vec = [side * (end[0] - 1), 0, eaveZ + rise];
        b.prism(tip, [tip[0], 0, tip[2] + 6], 1.6, 0.6, 4, NINJA_GOLD);
      }
      ridge = eaveZ + rise + 6;
    }
    quad(
      b,
      [-roof, -roof, eaveZ - 0.2 + turn / 2],
      [roof, -roof, eaveZ - 0.2 + turn / 2],
      [roof, roof, eaveZ - 0.2 + turn / 2],
      [-roof, roof, eaveZ - 0.2 + turn / 2],
      NINJA_TILE_UNDER,
      false,
      true
    );
    if (!far) {
      ninjaStoreyDetails(b, half, z, wall, k, lamps);
      // (the eave's white edge round it)
      for (const [sx, sy] of [
        [1, 1],
        [-1, 1],
      ]) {
        for (const s of [-1, 1]) {
          const a: Vec = [s * sx * roof, s * sy * roof, eaveZ + turn + 0.2];
          const c: Vec = [-s * sy * roof, s * sx * roof, eaveZ + turn + 0.2];
          const m: Vec = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, eaveZ + 0.2];
          b.prism(a, m, 0.6, 0.6, 4, NINJA_PLASTER_SHADE);
          b.prism(m, c, 0.6, 0.6, 4, NINJA_PLASTER_SHADE);
        }
      }
      if (gables.includes(k)) {
        ninjaGables(b, knee, kneeZ, half * 0.55, Math.min(11, rise * 0.8));
      }
    }
    z = eaveZ + rise - 2;
  }
  return ridge;
}

/**
 * A storey's four gables (chidori-hafu) on its roof: each a white triangle standing
 * at the knee of the roof (`at` out, from `z`), `half` wide, `high`, its two tiled
 * slopes back into the roof
 */
function ninjaGables(
  b: LowPolyBuilder,
  at: number,
  z: number,
  half: number,
  high: number
) {
  for (let side = 0; side < 4; side++) {
    const r = (side * Math.PI) / 2;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const p = (u: number, v: number, h: number): Vec => [
      u * c - v * s,
      u * s + v * c,
      h,
    ];
    ninjaPale(b, () =>
      b.tri(p(-half, at, z), p(half, at, z), p(0, at, z + high), NINJA_PLASTER)
    );
    for (const e of [-1, 1]) {
      quad(
        b,
        p(e * (half + 2.5), at + 2.5, z - 1.5),
        p(0, at + 2.5, z + high + 1),
        p(0, at - 12, z + high + 1),
        p(e * (half + 2.5), at - 12, z - 1.5),
        e > 0 ? NINJA_TILE : NINJA_TILE_DARK,
        false,
        true
      );
    }
    b.prism(
      p(0, at + 2.5, z + high + 1.3),
      p(0, at - 10, z + high + 1.3),
      0.8,
      0.8,
      4,
      NINJA_TILE_DARK
    );
  }
}

/**
 * The keep (castlekeep 1): its battered stone platform (NINJA_PLINTH) and its five
 * storeys (NINJA_STOREYS, ninjaStoreys: gables on the first and third). The same
 * masses afar (`far`: hub-landmarks.ts), no details
 */
function ninjaKeep(b: LowPolyBuilder, far: boolean) {
  const [foot, head, high] = NINJA_PLINTH;
  ninjaPale(b, () => {
    ninjaBand(b, -12, high, [foot, foot], [head, head], NINJA_STONE);
    b.box([0, 0, high - 0.6], 2 * head, 2 * head, 1.2, 0, NINJA_STONE_LIGHT);
  });
  ninjaStoreys(b, NINJA_STOREYS, high, far, 0, [0, 2]);
}

/**
 * A corner turret (castlekeep 64): on a floor's corner (its foot on the terrace), its
 * stone foot down over the step to the floor below, its two storeys (NINJA_TURRET),
 * a gable on the first; the same masses afar (`far`)
 */
function ninjaTurret(b: LowPolyBuilder, far: boolean) {
  const [[half]] = NINJA_TURRET;
  ninjaPale(b, () =>
    ninjaBand(
      b,
      -40,
      2,
      [half + 3, half + 3],
      [half + 0.5, half + 0.5],
      NINJA_STONE
    )
  );
  ninjaStoreys(b, NINJA_TURRET, 2, far, 8, [0]);
}

/**
 * A storey's timbers (its bands, posts) and windows round its walls, lit at night
 * (`lamps`: the first lamp id)
 */
function ninjaStoreyDetails(
  b: LowPolyBuilder,
  half: number,
  z: number,
  wall: number,
  k: number,
  lamps: number
) {
  const out = half + 0.3;
  b.box([0, 0, z - 0.5], 2 * out, 2 * out, 3, 0, NINJA_TIMBER);
  b.box([0, 0, z + wall - 3.2], 2 * out, 2 * out, 2.2, 0, NINJA_TIMBER);
  const posts = Math.max(3, Math.round(half / 8));
  for (let side = 0; side < 4; side++) {
    const r = (side * Math.PI) / 2;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const at = (u: number, v: number): Vec => [u * c - v * s, u * s + v * c, 0];
    for (let n = 0; n < posts; n++) {
      const u = -half + (2 * half * (n + 0.5)) / posts;
      const p = at(u, out);
      b.box([p[0], p[1], z + 2], 1.6, 1.6, wall - 5, r, NINJA_TIMBER);
      if (n < posts - 1) {
        const w = at(u + half / posts, out + 0.1);
        lamp(b, lamps + k + n + side, () =>
          b.box(
            [w[0], w[1], z + wall * 0.4],
            (2 * half) / posts - 5,
            0.6,
            wall * 0.28,
            r,
            NINJA_WINDOW
          )
        );
      }
    }
  }
}

const FENCE_POST = "#5d646c";
const FENCE_WIRE = "#9aa4ad";
const FENCE_BARB = "#4a4f55";
const FENCE_FOOT = "#a8a59d";

/**
 * A section of Neon Harbour's security fence along x, 16 long (sections laid end to
 * end; the ground at z 0, ~10 high: over a kart): a galvanised post at each end on its
 * concrete foot, a top and a bottom rail, the chain-link mesh as thin crossed strands
 * between them (diamonds), an arm leaning out (-y) on each post carrying three strands
 * of barbed wire, their barbs
 */
function harbourFence(b: LowPolyBuilder) {
  const half = 8;
  const top = 7.6;
  const low = 0.5;
  for (const x of [-half, half]) {
    b.box([x, 0, 0], 0.9, 0.9, 0.4, 0, FENCE_FOOT);
    b.prism([x, 0, -0.5], [x, 0, top + 0.4], 0.3, 0.26, 5, FENCE_POST);
    // (the arm, out and up from the post's top)
    b.prism([x, 0, top + 0.2], [x, -1.9, top + 1.8], 0.12, 0.12, 3, FENCE_POST);
  }
  b.prism([-half, 0, top], [half, 0, top], 0.14, 0.14, 4, FENCE_POST);
  b.prism([-half, 0, low], [half, 0, low], 0.1, 0.1, 4, FENCE_POST);
  // (the mesh: crossed strands, 5 diamonds along the section)
  const cells = 5;
  const w = (half * 2) / cells;
  for (let k = 0; k < cells; k++) {
    const x0 = -half + k * w;
    b.prism([x0, 0, low], [x0 + w, 0, top], 0.06, 0.06, 3, FENCE_WIRE);
    b.prism([x0 + w, 0, low], [x0, 0, top], 0.06, 0.06, 3, FENCE_WIRE);
  }
  // (the barbed wire along the arms, a few barbs crossing each strand)
  for (let s = 1; s <= 3; s++) {
    const y = (-1.9 * s) / 3;
    const z = top + 0.2 + (1.6 * s) / 3;
    b.prism([-half, y, z], [half, y, z], 0.06, 0.06, 3, FENCE_BARB);
    for (const x of [-4.5, 0.5, 5]) {
      const bx = x + s - 2;
      b.prism(
        [bx - 0.25, y - 0.25, z - 0.3],
        [bx + 0.25, y + 0.25, z + 0.3],
        0.05,
        0.05,
        3,
        FENCE_BARB
      );
    }
  }
}

const CULVERT_DARK = "#2b2a27";

/**
 * A culvert's head (along x, its front +y toward the stream, the ground at z 0): a
 * stone headwall going down under the bank to the water, its courses and coping, its
 * round dark mouth ringed by voussoirs and a keystone, two wing walls splayed toward
 * the stream
 */
function culvertHead(b: LowPolyBuilder) {
  const half = 13.5;
  const foot = -14;
  const face = 1.65;
  b.box([0, 0, foot], half * 2, 3.2, 4.5 - foot, 0, BRIDGE_STONE);
  for (const z of [-4, 1.6]) {
    b.box([0, 0, z], half * 2 + 0.1, 3.3, 0.35, 0, BRIDGE_STONE_DARK);
  }
  b.box([0, 0.1, 4.5], half * 2 + 1.2, 4, 1.1, 0, BRIDGE_STONE_LIGHT);
  // The mouth: a half disc over its square foot, its voussoirs round it
  const r = 4.5;
  const zc = -3.2;
  const ring = 1.7;
  const steps = 8;
  const at = (a: number, radius: number, y: number): Vec => [
    Math.cos(a) * radius,
    y,
    zc + Math.sin(a) * radius,
  ];
  for (let k = 0; k < steps; k++) {
    const a0 = (Math.PI * k) / steps;
    const a1 = (Math.PI * (k + 1)) / steps;
    b.tri([0, face, zc], at(a0, r, face), at(a1, r, face), CULVERT_DARK, true);
    quad(
      b,
      at(a0, r, face + 0.1),
      at(a0, r + ring, face + 0.1),
      at(a1, r + ring, face + 0.1),
      at(a1, r, face + 0.1),
      k % 2 ? BRIDGE_STONE_DARK : WALL_STONE,
      false,
      true
    );
  }
  quad(
    b,
    [-r, face, foot],
    [r, face, foot],
    [r, face, zc],
    [-r, face, zc],
    CULVERT_DARK,
    false,
    true
  );
  b.box([0, face - 0.3, zc + r - 0.4], 1.9, 1, ring + 1, 0, BRIDGE_STONE_LIGHT);
  // The wing walls, splayed toward the stream, their coping
  for (const side of [-1, 1]) {
    const turn = -side * 0.5;
    const o: Vec = [side * (half - 0.6), 3.6, foot];
    b.box(o, 2.4, 6.5, 2.5 - foot, turn, BRIDGE_STONE);
    b.box([o[0], o[1], 2.5], 2.9, 6.9, 0.8, turn, BRIDGE_STONE_LIGHT);
  }
}

/** A culvert's head: moss on its coping and down its face (hue bit 1), or clean */
function culvertParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    b.box([-6.5, 0.2, 5.6], 8, 3.6, 0.4, 0, MOSS);
    b.box([7.5, 0.5, 5.6], 4.5, 3, 0.35, 0, MOSS_LIGHT);
    b.box([-9, 1.75, -0.5], 3.4, 0.3, 6, 0, MOSS);
    b.box([9.5, 1.75, 0.5], 2.2, 0.3, 4.5, 0, MOSS_LIGHT);
  });
}

const NINJA_ROOF = "#3a3640";
const NINJA_ROOF_DARK = "#2a272e";
const NINJA_LANTERN = "#ff9a4a";
const STRAW = "#d6b866";
const STRAW_DARK = "#a88a44";
const ROPE_DARK = "#7a5a32";
const TARGET_WHITE = "#f2ead6";
const TARGET_RED = "#c8302a";
const SHURIKEN = "#3a3d44";
const FOOT_STONE = "#8d887e";

/**
 * Half 7 × 8, ~45 high: a ninja village's watchtower, its platform on four leaning
 * stilts braced crosswise, a plank parapet round it (open at the ladder), four posts
 * holding its hipped roof of dark shingles and its finial, a paper lantern hung under
 * the roof (glowing at night), its ladder up the front (+y)
 */
function watchtower(b: LowPolyBuilder) {
  const deck = 26;
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    b.box([x * 6, y * 6, FOOTING_Z], 2.6, 2.6, 1.2 - FOOTING_Z, 0, FOOT_STONE);
    b.prism(
      [x * 6, y * 6, 0],
      [x * 4.8, y * 4.8, deck],
      0.85,
      0.7,
      5,
      WOOD_DARK
    );
  }
  // (the braces: a cross on each side)
  for (const [ax, ay, bx, by] of [
    [-1, -1, 1, -1],
    [1, -1, 1, 1],
    [1, 1, -1, 1],
    [-1, 1, -1, -1],
  ]) {
    for (const [z0, z1] of [
      [3, 14],
      [14, 24],
    ]) {
      const k0 = 6 - (1.2 * z0) / deck;
      const k1 = 6 - (1.2 * z1) / deck;
      b.prism(
        [ax * k0, ay * k0, z0],
        [bx * k1, by * k1, z1],
        0.32,
        0.32,
        4,
        WOOD
      );
      b.prism(
        [bx * k0, by * k0, z0],
        [ax * k1, ay * k1, z1],
        0.32,
        0.32,
        4,
        WOOD
      );
    }
  }
  // The platform, its parapet (the front's middle open), the roof's posts
  b.box([0, 0, deck], 13.6, 13.6, 1.3, 0, WOOD);
  b.box([0, 0, deck - 1.2], 12, 12, 1.2, 0, WOOD_DARK);
  for (const [x, y, w, d] of [
    [0, -6.5, 13.6, 0.6],
    [6.5, 0, 0.6, 13.6],
    [-6.5, 0, 0.6, 13.6],
    [-4.6, 6.5, 4.4, 0.6],
    [4.6, 6.5, 4.4, 0.6],
  ]) {
    b.box([x, y, deck + 1.3], w, d, 2.6, 0, WOOD_LIGHT);
    b.box([x, y, deck + 3.9], w + 0.4, d + 0.4, 0.5, 0, WOOD_DARK);
  }
  const eave = deck + 10;
  for (const [x, y] of [
    [-6.2, -6.2],
    [6.2, -6.2],
    [6.2, 6.2],
    [-6.2, 6.2],
  ]) {
    b.box([x, y, deck + 1.3], 0.9, 0.9, eave - deck - 1.3, 0, WOOD_DARK);
  }
  // The hipped roof, its eaves flared out, a finial on top
  const apex = eave + 6.5;
  const corners: Vec[] = [
    [-8.6, -8.6, eave - 0.6],
    [8.6, -8.6, eave - 0.6],
    [8.6, 8.6, eave - 0.6],
    [-8.6, 8.6, eave - 0.6],
  ];
  for (let k = 0; k < 4; k++) {
    const p0 = corners[k];
    const p1 = corners[(k + 1) % 4];
    b.tri(p0, p1, [0, 0, apex], k % 2 ? NINJA_ROOF : NINJA_ROOF_DARK);
    b.tri(p1, p0, [p0[0] * 0.8, p0[1] * 0.8, eave], NINJA_ROOF_DARK);
  }
  b.prism([0, 0, apex - 0.5], [0, 0, apex + 2.2], 0.5, 0.2, 5, WOOD_DARK);
  // The paper lantern under the roof
  b.prism([0, 0, eave - 0.5], [0, 0, eave - 1.6], 0.12, 0.12, 3, WOOD_DARK);
  b.prism([0, 0, eave - 4.2], [0, 0, eave - 1.6], 1, 1, 6, NINJA_LANTERN);
  glowBox(b, [0, 0, eave - 4], 1.5, 1.5, 2.2, NINJA_LANTERN);
  // The ladder up the front, leaning on the platform's open middle
  for (const x of [-1.5, 1.5]) {
    b.prism([x, 7.6, 0], [x, 6.6, deck + 1.3], 0.3, 0.3, 4, WOOD);
  }
  for (let z = 2; z < deck; z += 2.6) {
    const y = 7.6 - (1.0 * z) / (deck + 1.3);
    b.box([0, y, z], 3, 0.4, 0.35, 0, WOOD_LIGHT);
  }
}

/**
 * Dédale Ninja's small pieces, one per variant (the prop's 6th number, a bit each:
 * ninja_village.py): a training dummy (1: a post in a stone foot, its body bound in
 * straw, arms and a forward peg, a straw head), a shuriken target (2: a straw disc
 * painted in rings on its A frame, facing +y, shuriken stuck in it), the koi pond's red
 * arched footbridge (4: Dojo Sakura's own bridge, 64 long along y, its rails over the
 * water; the kart rolls on it: its deck's crown at z 0, the island's height there, its
 * ends 8 lower, ninja_village.py laying the floor along the arch)
 */
function ninjaPropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    drum(b, 0, 0, 0, 1, 2, 1.8, 6, FOOT_STONE);
    b.prism([0, 0, 0], [0, 0, 10.6], 0.7, 0.6, 6, WOOD_DARK);
    drum(b, 0, 0, 3, 9, 1.7, 1.5, 7, STRAW);
    for (const z of [4.2, 6, 7.8]) {
      drum(b, 0, 0, z, z + 0.45, 1.8, 1.8, 7, ROPE_DARK);
    }
    b.prism([-3.4, 0, 8.2], [3.4, 0, 8.2], 0.45, 0.45, 5, WOOD);
    b.prism([0, 0, 5.4], [0, 3, 5.4], 0.42, 0.42, 5, WOOD);
    b.blob([0, 0, 11.2], 1.5, 1.6, STRAW_DARK, 0.15);
  });
  part(2, 1, 0, () => {
    // (the A frame: two legs and a strut behind)
    for (const x of [-1, 1]) {
      b.prism([x * 3.4, 0.4, 0], [x * 2.6, -0.4, 10], 0.38, 0.32, 4, WOOD_DARK);
    }
    b.prism([0, -0.6, 9.6], [0, -2.6, 0], 0.35, 0.35, 4, WOOD_DARK);
    // (the straw disc facing +y, its painted rings, the bullseye)
    b.prism([0, -0.7, 7.2], [0, 0.5, 7.2], 3.8, 3.8, 12, STRAW, STRAW);
    const rings: [number, string][] = [
      [3, TARGET_WHITE],
      [2.1, TARGET_RED],
      [1.2, TARGET_WHITE],
      [0.5, TARGET_RED],
    ];
    rings.forEach(([r, color], k) => {
      const y = 0.5 + k * 0.08;
      b.prism([0, y, 7.2], [0, y + 0.08, 7.2], r, r, 12, color, color);
    });
    // (shuriken stuck in it: four-pointed steel stars)
    for (const [x, z, a] of [
      [1.6, 8.4, 0.3],
      [-1.1, 6.2, 1.1],
      [0.4, 7.4, 0.7],
    ]) {
      for (let k = 0; k < 4; k++) {
        const t = a + (k * Math.PI) / 2;
        const tip: Vec = [x + Math.cos(t) * 0.95, 0.95, z + Math.sin(t) * 0.95];
        const l: Vec = [
          x + Math.cos(t + 0.8) * 0.3,
          0.95,
          z + Math.sin(t + 0.8) * 0.3,
        ];
        const r: Vec = [
          x + Math.cos(t - 0.8) * 0.3,
          0.95,
          z + Math.sin(t - 0.8) * 0.3,
        ];
        b.tri(r, tip, l, SHURIKEN, true);
      }
    }
  });
  part(4, 1, 0, () => {
    const n = 16;
    const from = b.vertexCount;
    const points: [number, number][] = [];
    const tops: number[] = [];
    for (let k = 0; k <= n; k++) {
      points.push([0, 32 - (64 * k) / n]);
      tops.push(1.5 + 8 * Math.sin((Math.PI * k) / n));
    }
    DOJO_PROPS["dojo-bridge"](b, [0, 0, 0], 1, 0, {
      type: "dojo-bridge",
      x: 0,
      y: 0,
      points,
      tops,
      half: 15,
      water: -4,
      rails: 24,
    } as Parameters<PropBuilder>[4]);
    // (its crown at z 0: the deck drawn 0.25 over its tops)
    b.lift(from, -9.75);
  });
}

const FORGE_STONE = "#4a4448";
const FORGE_BRICK = "#5e3236";
const FORGE_BRICK_DARK = "#40222a";
const FORGE_ROOF = "#3a3740";
const FORGE_IRON = "#4c4a54";
const FURNACE = "#ff7a1e";
const FURNACE_HOT = "#ffc84a";
const FORGE_WINDOW = "#ffa040";
const SMOKE = "#5a5560";
const SMOKE_LIGHT = "#7a737e";
const SLEEPER = "#4a3a30";
const WAGON_RUST = "#7a4a34";
const WAGON_DARK = "#4e3024";
const SLAG_DARK = "#2e2a2e";

/**
 * Half 34 x 23, ~66 high: a forge of dark bricks (Lava Works' walls), banded, its
 * pitched iron roof and the glowing slits of its ridge vent, lit windows round it, the
 * glowing mouth of its furnace under an iron hood at its front (+y), two tall brick
 * chimneys at the back, glowing at their rim, their smoke drifting away in puffs
 */
function forge(b: LowPolyBuilder) {
  const [hx, hy, wall] = [30, 18, 20];
  b.box([0, 0, FOOTING_Z], 68, 46, 1.5 - FOOTING_Z, 0, FORGE_STONE);
  b.box([0, 0, 0], hx * 2, hy * 2, wall, 0, FORGE_BRICK);
  band(b, hx, hy, 0, 3, FORGE_BRICK_DARK);
  band(b, hx, hy, wall - 1.6, wall, FORGE_BRICK_DARK);
  // Pilasters and lit windows between them (not over the furnace)
  for (const side of SIDES) {
    const half = side === "front" || side === "back" ? hx : hy;
    const step = (2 * half - 4) / 4;
    for (let k = 0; k <= 4; k++) {
      panel(
        b,
        hx,
        hy,
        side,
        -half + 2 + step * k,
        2.4,
        3,
        wall - 1.6,
        FORGE_BRICK_DARK
      );
    }
    for (let k = 0; k < 4; k++) {
      const u = -half + 2 + step * (k + 0.5);
      if (side === "front" && Math.abs(u) < 14) {
        continue;
      }
      panel(b, hx, hy, side, u, 3.2, 9, 14, FORGE_WINDOW, true, 0.3);
    }
  }
  // The roof, its ridge along x; the gables; the vent along the ridge, glowing slits
  const ridge = wall + 10;
  quad(
    b,
    [-hx - 1, -hy - 1, wall],
    [hx + 1, -hy - 1, wall],
    [hx + 1, 0, ridge],
    [-hx - 1, 0, ridge],
    FORGE_ROOF
  );
  quad(
    b,
    [hx + 1, hy + 1, wall],
    [-hx - 1, hy + 1, wall],
    [-hx - 1, 0, ridge],
    [hx + 1, 0, ridge],
    FORGE_ROOF
  );
  b.tri([hx, hy, wall], [hx, -hy, wall], [hx, 0, ridge], FORGE_BRICK);
  b.tri([-hx, -hy, wall], [-hx, hy, wall], [-hx, 0, ridge], FORGE_BRICK);
  b.box([0, 0, ridge - 1], 36, 6, 4, 0, FORGE_IRON);
  for (const y of [-3.1, 3.1]) {
    for (let x = -15; x <= 15; x += 6) {
      quad(
        b,
        [x - 1.6, y, ridge + 0.4],
        [x + 1.6, y, ridge + 0.4],
        [x + 1.6, y, ridge + 2.4],
        [x - 1.6, y, ridge + 2.4],
        FURNACE,
        true,
        true
      );
    }
  }
  b.box([0, 0, ridge + 3], 38, 7.5, 0.8, 0, FORGE_ROOF);
  // The furnace at the front: its brick surround, the glowing mouth, the hood
  b.box([0, hy, 0], 22, 8, 17, 0, FORGE_BRICK_DARK);
  panel(b, 11, hy + 4, "front", 0, 13, 0, 10, FURNACE, true, 0.2);
  panel(b, 11, hy + 4, "front", 0, 8, 0, 6.5, FURNACE_HOT, true, 0.35);
  b.box([0, hy + 1, 17], 26, 9, 2.5, 0, FORGE_IRON);
  b.box([0, hy + 1, 19.5], 20, 6, 1.5, 0, FORGE_ROOF);
  // Two tall chimneys at the back, banded, glowing at their rim, smoking
  for (const [x, y, top] of [
    [-17, -9, 66],
    [15, -10, 56],
  ]) {
    b.prism([x, y, 0], [x, y, top], 4.6, 3.4, 8, FORGE_BRICK, FORGE_BRICK_DARK);
    for (const z of [top - 14, top - 4]) {
      b.prism([x, y, z], [x, y, z + 1.6], 3.9, 3.9, 8, FORGE_IRON);
    }
    drum(b, x, y, top, top + 0.6, 3.6, 3.6, 8, FURNACE, FURNACE, true);
    for (const [dx, dy, dz, r] of [
      [1, 0, 4.5, 3.2],
      [3, -0.8, 10.5, 4.4],
      [6, -1.6, 17.5, 5.6],
      [10, -2.4, 25.5, 6.8],
    ]) {
      b.blob(
        [x + dx, y + dy, top + dz],
        r,
        r * 0.8,
        dz > 15 ? SMOKE_LIGHT : SMOKE,
        0.22
      );
    }
  }
}

/**
 * Radius 10, ~15 high: a crucible of molten metal, an iron vat on its brick foot,
 * banded, its glowing surface inside its rim, a pouring lip at its front (+y), two
 * trunnions
 */
function crucible(b: LowPolyBuilder) {
  drum(b, 0, 0, FOOTING_Z, 3, 9.6, 9.4, 10, FORGE_BRICK_DARK);
  drum(b, 0, 0, 3, 13, 7.6, 9.2, 12, FORGE_IRON);
  drum(b, 0, 0, 6.5, 7.6, 8.6, 8.8, 12, FORGE_ROOF);
  drum(b, 0, 0, 13, 14.2, 9.7, 9.7, 12, FORGE_ROOF);
  drum(b, 0, 0, 14.2, 14.5, 8.4, 8.4, 12, FURNACE, FURNACE_HOT, true);
  b.prism([0, 8.4, 13.2], [0, 9.9, 14.2], 1.6, 1.1, 5, FORGE_IRON);
  glowBox(b, [0, 9.2, 14.2], 1.4, 1, 0.4, FURNACE_HOT);
  for (const x of [-9.9, 9.9]) {
    b.prism([x * 0.9, 0, 9.5], [x, 0, 9.5], 1.2, 1.2, 6, FORGE_ROOF);
  }
}

/**
 * A rail's segment, 24 long along y: two iron girders (it crosses the lava canals on
 * them, the valley's footbridges), its sleepers, its two rails
 */
function minecartRails(b: LowPolyBuilder) {
  for (const x of [-3.4, 3.4]) {
    b.box([x, 0, 0], 1.3, 24, 2.4, 0, FORGE_IRON);
  }
  for (let y = -10.5; y <= 10.5; y += 3.5) {
    b.box([0, y, 2.4], 9, 1.6, 0.8, 0, SLEEPER);
  }
  for (const x of [-2.6, 2.6]) {
    b.box([x, 0, 3.2], 0.7, 24, 0.9, 0, STEEL_DARK);
  }
}

/**
 * A rail's wagon (variant bit 1 off; on: the rails alone): its rusty tub, banded, on
 * four wheels on the rails, heaped with glowing ore and dark slag
 */
function minecartParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 0, 0, () => {
    for (const y of [-2.8, 2.8]) {
      b.prism([-3.4, y, 5.4], [3.4, y, 5.4], 1.4, 1.4, 6, FORGE_ROOF);
    }
    b.box([0, 0, 5.4], 7.4, 9.4, 1, 0, WAGON_DARK);
    b.box([0, 0, 6.4], 7.8, 9.8, 4.6, 0, WAGON_RUST);
    b.box([0, 0, 8.4], 8, 10, 0.9, 0, WAGON_DARK);
    b.blob([0.8, 0.6, 11.2], 3.1, 1.6, FURNACE, 0.3, true);
    b.blob([-1.6, -2, 11], 2.3, 1.3, SLAG_DARK, 0.3);
    b.blob([1.4, -2.6, 11.1], 1.6, 1.1, FURNACE_HOT, 0.3, true);
  });
}

/**
 * An arena's own model (world/props/), its front (the way it faces: the builder's
 * rotation) at the hub models' +y
 */
function arenaModel(
  b: LowPolyBuilder,
  o: Vec,
  build: PropBuilder,
  type: string
) {
  build(b, o, 1, -Math.PI / 2, { type, x: 0, y: 0 });
}

/**
 * A pointed arch's opening, flat on a wall: `at` maps the wall's (along, z) to the
 * model, the arch centred at u, w wide, from z0 to its tip at z1
 */
function archway(
  b: LowPolyBuilder,
  at: (u: number, z: number) => Vec,
  u: number,
  w: number,
  z0: number,
  z1: number,
  color = ARCH_DARK
) {
  const spring = z1 - w * 0.55;
  const p = [
    at(u - w / 2, z0),
    at(u + w / 2, z0),
    at(u + w / 2, spring),
    at(u, z1),
    at(u - w / 2, spring),
  ];
  for (let i = 1; i + 1 < p.length; i++) {
    b.tri(p[0], p[i], p[i + 1], color);
  }
}

/**
 * Half 35 x 35, ~24 high: a caravanserai, its four mud-brick wings around a courtyard
 * (arcades on their inner faces, a basin in the middle), round towers at the corners,
 * a great gate on its front (+y)
 */
function caravanserai(b: LowPolyBuilder) {
  const half = 30;
  const depth = 10;
  const high = 13;
  const inner = half - depth;
  // The wings (the front one parted by the gate)
  b.box([0, -half + depth / 2, -2], half * 2, depth, high + 2, 0, ADOBE);
  for (const side of [-1, 1]) {
    b.box(
      [side * (half - depth / 2), 0, -2],
      depth,
      inner * 2,
      high + 2,
      0,
      ADOBE
    );
    b.box(
      [side * (half + 6) * 0.5, half - depth / 2, -2],
      half - 6,
      depth,
      high + 2,
      0,
      ADOBE
    );
  }
  // Their roofs' parapets, merlons on the outer edge
  for (const [x, y, sx, sy] of [
    [0, half - 0.7, half * 2, 1.4],
    [0, -half + 0.7, half * 2, 1.4],
    [half - 0.7, 0, 1.4, half * 2],
    [-half + 0.7, 0, 1.4, half * 2],
  ]) {
    b.box([x, y, high], sx, sy, 1.2, 0, ADOBE_LIGHT);
  }
  for (let k = -3; k <= 3; k++) {
    const u = k * 7.5;
    for (const [x, y] of [
      [u, -half + 0.7],
      [half - 0.7, u],
      [-half + 0.7, u],
    ]) {
      b.box([x, y, high + 1.2], 2.4, 2.4, 1.8, 0, ADOBE_LIGHT);
    }
  }
  // The courtyard: its floor, the basin
  quad(
    b,
    [-inner, -inner, 0.3],
    [inner, -inner, 0.3],
    [inner, inner, 0.3],
    [-inner, inner, 0.3],
    COURTYARD
  );
  b.box([0, 0, -0.5], 9, 9, 1.6, Math.PI / 4, ADOBE_DARK);
  b.box([0, 0, -0.5], 7, 7, 1.8, Math.PI / 4, POOL);
  // The arcades around it (the front's middle: the gate's passage)
  for (let k = -2; k <= 2; k++) {
    const u = k * 7.6;
    archway(b, (a, z) => [a, -inner + 0.25, z], u, 5, 0, 10);
    archway(b, (a, z) => [inner - 0.25, a, z], u, 5, 0, 10);
    archway(b, (a, z) => [-inner + 0.25, a, z], u, 5, 0, 10);
    if (k !== 0) {
      archway(b, (a, z) => [a, inner - 0.25, z], u, 5, 0, 10);
    }
  }
  // Small windows on the outside (lit at night)
  [-18, -9, 9, 18].forEach((u, k) => {
    lamp(b, k, () =>
      archway(b, (a, z) => [a, -half - 0.25, z], u, 1.8, 7, 10.5)
    );
    lamp(b, k + 4, () =>
      archway(b, (a, z) => [half + 0.25, a, z], u, 1.8, 7, 10.5)
    );
    lamp(b, k + 8, () =>
      archway(b, (a, z) => [-half - 0.25, a, z], u, 1.8, 7, 10.5)
    );
  });
  // The corner towers
  for (const [x, y] of [
    [half, half],
    [-half, half],
    [half, -half],
    [-half, -half],
  ]) {
    b.prism([x, y, -2], [x, y, high + 5], 5.5, 4.8, 8, ADOBE_DARK, ADOBE_LIGHT);
    b.prism([x, y, high + 5], [x, y, high + 6.5], 5.4, 5.4, 8, ADOBE_LIGHT);
  }
  // The great gate: two tall piers, the lintel over its open passage (12 wide, the
  // kart drives through to the courtyard: island.ts CARAVANSERAI_WALLS), a band on top
  for (const side of [-1, 1]) {
    b.box([side * 8, half - 1, -2], 4, 6, high + 11, 0, ADOBE_LIGHT);
    // (the arch's springing: a corner filled at each top of the passage)
    for (const y of [half + 2.05, half - 4.05]) {
      b.tri(
        [side * 6, y, GATE_OPEN - 4],
        [side * 6, y, GATE_OPEN],
        [side * 2.5, y, GATE_OPEN],
        ADOBE_DARK,
        true
      );
    }
  }
  b.box([0, half - 1, GATE_OPEN], 12, 6, high + 9 - GATE_OPEN, 0, ADOBE_LIGHT);
  b.box([0, half - 1, high + 9], 21, 6.6, 1.4, 0, ADOBE_DARK);
  // (the passage's floor, from the courtyard out past the gate)
  quad(
    b,
    [-6, inner, 0.3],
    [6, inner, 0.3],
    [6, half + 2, 0.3],
    [-6, half + 2, 0.3],
    COURTYARD
  );
  for (const x of [-7.5, 7.5]) {
    b.prism(
      [x, half + 2.2, high + 10],
      [x, half + 2.2, high + 12.5],
      0.9,
      0.5,
      5,
      ADOBE_DARK
    );
  }
}

/**
 * Half 16 x 20, ~67 high: a seated guardian carved in sandstone, a horned beast's head
 * (a long snout, four swept horns, a crest, wide ears, embers for eyes) on a man's
 * body, a staff with a glowing stone, on its plinth half buried in the sand. Facing +y.
 */
function colossus(b: LowPolyBuilder) {
  // The plinth, sand drifted against it
  b.box([0, 0, -4], 30, 40, 10, 0, COLOSSUS_DARK);
  b.box([0, -0.5, 6], 28, 38, 1.2, 0, COLOSSUS);
  b.blob([-12, 18, 0], 9, 4, SAND, 0.2);
  b.blob([14, -12, 0], 8, 5, SAND, 0.2);
  b.blob([-13, -14, 0], 6, 3, SAND, 0.2);
  // The throne, the legs
  b.box([0, -11, 7], 24, 14, 13, 0, COLOSSUS_DARK);
  b.box([0, -17, 7], 26, 3, 26, 0, COLOSSUS_DARK);
  for (const x of [-5.5, 5.5]) {
    b.box([x, 1, 18], 9, 20, 7, 0, COLOSSUS);
    b.box([x, 9.5, 7], 8, 7, 12, 0, COLOSSUS);
    b.box([x, 13, 7], 8.5, 6, 2.6, 0, COLOSSUS_LIGHT);
  }
  // The body, the shoulders, the arms
  b.prism([0, -9, 24], [0, -8.5, 43], 9.5, 7.5, 6, COLOSSUS, COLOSSUS_LIGHT);
  b.box([0, -8.5, 40], 25, 10, 5, 0, COLOSSUS_LIGHT);
  b.box([0, -3.2, 31], 14, 1.2, 9, 0, COLOSSUS_DARK);
  b.prism([-11.5, -8, 42], [-11.5, -4, 29], 3, 2.6, 6, COLOSSUS);
  b.prism([-11.5, -4, 29], [-7, 8.5, 26.5], 2.6, 2.2, 6, COLOSSUS);
  b.blob([-6.5, 10, 26.5], 2.8, 2, COLOSSUS_LIGHT, 0.15);
  b.prism([11.5, -8, 42], [11.5, -4, 30], 3, 2.6, 6, COLOSSUS);
  b.prism([11.5, -4, 30], [12.5, 4.5, 34], 2.6, 2.2, 6, COLOSSUS);
  b.blob([12.5, 5, 34], 2.6, 2.6, COLOSSUS_LIGHT, 0.15);
  // The staff, its stone glowing
  b.prism([12.5, 6, 7.5], [12.5, 4.6, 62], 1, 0.8, 6, COLOSSUS_DARK);
  b.prism([12.5, 4.6, 61], [12.5, 4.6, 63], 2.4, 1.6, 6, COLOSSUS_LIGHT);
  b.blob([12.5, 4.6, 65], 2.2, 2.8, EMBER, 0.1, true);
  // The neck, the head: its skull, the snout, the jaw
  b.prism([0, -8.5, 44], [0, -7.5, 50], 4, 3.4, 6, COLOSSUS);
  b.box([0, -7, 48.5], 11, 12, 9, 0, COLOSSUS);
  b.prism([0, -1.5, 53.5], [0, 8, 52], 4, 2.6, 6, COLOSSUS_LIGHT);
  b.box([0, 3, 48.6], 6, 9, 2, 0, COLOSSUS_DARK);
  b.blob([0, 8.4, 52], 1.4, 1.2, COLOSSUS_DARK, 0.1);
  // The eyes (embers in the dark)
  for (const x of [-3.9, 3.9]) {
    quad(
      b,
      [x - 1.1, -0.9, 54.4],
      [x + 1.1, -0.9, 54.4],
      [x + 0.9, -0.9, 55.8],
      [x - 0.9, -0.9, 55.8],
      EMBER,
      true
    );
  }
  // The horns (the left back one broken), the ears, the crest
  for (const side of [-1, 1]) {
    const tip = side < 0 ? 0.55 : 1;
    b.prism(
      [side * 4.2, -9, 57],
      [side * 9, -14, 62.5],
      1.7,
      1,
      5,
      COLOSSUS_LIGHT
    );
    b.prism(
      [side * 9, -14, 62.5],
      [side * (9 + 2.5 * tip), -14 - 5 * tip, 62.5 - 3 * tip],
      1,
      0.3,
      5,
      COLOSSUS_LIGHT
    );
    b.prism(
      [side * 3, -4, 57],
      [side * 5.5, -1.5, 63.5],
      1.2,
      0.2,
      5,
      COLOSSUS_LIGHT
    );
    b.tri(
      [side * 5.5, -6, 54],
      [side * 5.5, -10, 55],
      [side * 13, -9, 59.5],
      COLOSSUS,
      true
    );
  }
  b.pyramid([0, -8, 57.5], 5, 5, Math.PI / 4, COLOSSUS_DARK);
}

/**
 * Half 28 x 18, ~40 high: a buried giant, its head (a tiered crown, cracked) sunk in
 * the sand to the lips, eyes closed, a hand reaching out of the sand beside it.
 * Facing +y.
 */
function buriedGiant(b: LowPolyBuilder) {
  const hx = -11;
  const tilt = 0.12;
  // (the head's own axes, turned a little)
  const at = (x: number, y: number, z: number): Vec => [
    hx + x * Math.cos(tilt) - y * Math.sin(tilt),
    x * Math.sin(tilt) + y * Math.cos(tilt),
    z,
  ];
  // The head, its ears, its cheeks, the brow, the nose, the lips, the closed eyes
  b.box([hx, 0, -8], 26, 24, 32, tilt, COLOSSUS);
  for (const side of [-1, 1]) {
    b.box(at(side * 13.8, -0.5, 6), 2.6, 7, 11, tilt, COLOSSUS_DARK);
    b.blob(at(side * 7.5, 11.5, 6.5), 3.5, 3, COLOSSUS, 0.12);
  }
  b.box(at(0, 12.3, 14), 23, 3.2, 3, tilt, COLOSSUS_LIGHT);
  b.prism(at(0, 12.6, 14), at(0, 16.4, 6.5), 2.4, 3.3, 4, COLOSSUS_LIGHT);
  b.box(at(0, 12.5, 2.2), 9, 2.2, 2.2, tilt, COLOSSUS_DARK);
  for (const x of [-6.3, 6.3]) {
    quad(
      b,
      at(x - 3, 12.3, 10.6),
      at(x + 3, 12.3, 10.6),
      at(x + 2.6, 12.3, 11.6),
      at(x - 2.6, 12.3, 11.6),
      COLOSSUS_DARK
    );
  }
  // The crown in tiers, a crack, a piece fallen
  b.box([hx, -0.5, 24], 28, 26, 5, tilt, COLOSSUS_LIGHT);
  b.box([hx, -0.5, 29], 22, 20, 5, tilt, COLOSSUS);
  b.box([hx - 2, -0.5, 34], 14, 14, 6, tilt, COLOSSUS_LIGHT);
  quad(
    b,
    at(3, 13.1, 24),
    at(4.5, 13.1, 24),
    at(2.5, 13.1, 29),
    at(1.6, 13.1, 29),
    COLOSSUS_DARK
  );
  b.box([hx + 10, -17, -1], 8, 7, 6, 0.6, COLOSSUS_LIGHT);
  // The sand up to its lips
  b.blob([hx, 2, -1], 21, 4.5, SAND, 0.2);
  b.blob([hx + 9, 13, -1], 10, 3.5, SAND, 0.2);
  b.blob([hx - 12, 10, -1], 8, 3, SAND, 0.2);
  // The hand: the wrist, the palm, four fingers curled, the thumb
  const px = 20;
  b.prism([px, 2, -4], [px, 3, 1], 5, 4.6, 6, COLOSSUS);
  b.box([px, 3, 0], 11, 4.5, 13, 0.25, COLOSSUS);
  for (const [k, length] of [
    [0, 8],
    [1, 10],
    [2, 9.5],
    [3, 7],
  ]) {
    const x = px - 3.9 + k * 2.6;
    const lean = (k - 1.5) * 0.6;
    b.prism(
      [x, 3.3, 12.5],
      [x + lean, 4, 12.5 + length],
      1.25,
      1.1,
      5,
      COLOSSUS
    );
    b.prism(
      [x + lean, 4, 12.5 + length],
      [x + lean * 1.3, 6.8, 13.5 + length],
      1.1,
      0.8,
      5,
      COLOSSUS_LIGHT
    );
  }
  b.prism([px + 5, 4, 4], [px + 8.5, 6, 10], 1.6, 1.2, 5, COLOSSUS);
  b.blob([px, 3, -1], 9, 3, SAND, 0.2);
}

/**
 * Half 11 x 7, ~12 high: a nomad tent of dark goat hair, striped bands, open on its
 * front (+y): an awning on two poles, a rug before it
 */
function tent(b: LowPolyBuilder) {
  const length = 11;
  const profile: [number, number][] = [
    [-7.5, 4],
    [0, 10],
    [7.5, 4],
  ];
  const lifted = (by: number) =>
    profile.map(([a, z]) => [a, z + by] as [number, number]);
  roof(b, profile, length, TENT);
  roof(b, lifted(0.15), 1.6, TENT_STRIPE);
  for (const x of [-7, 7]) {
    b.prism([x, 0, 0], [x, 0, 12], 0.4, 0.3, 4, WOOD_DARK);
  }
  ends(
    b,
    [
      [-7.5, 0],
      [-7.5, 4],
      [0, 10],
      [7.5, 4],
      [7.5, 0],
    ],
    length,
    TENT_DARK
  );
  quad(
    b,
    [-length, -7.5, 0],
    [length, -7.5, 0],
    [length, -7.5, 4],
    [-length, -7.5, 4],
    TENT_DARK
  );
  // The awning, its poles, the rug
  quad(
    b,
    [-length, 7.5, 4],
    [length, 7.5, 4],
    [length, 11, 3.2],
    [-length, 11, 3.2],
    TENT,
    false,
    true
  );
  for (const x of [-10.4, 10.4]) {
    b.prism([x, 11, 0], [x, 11, 3.4], 0.35, 0.3, 4, WOOD_DARK);
  }
  quad(
    b,
    [-5, 7.5, 0.2],
    [5, 7.5, 0.2],
    [5, 12, 0.2],
    [-5, 12, 0.2],
    TENT_STRIPE
  );
  quad(
    b,
    [-3.5, 8.5, 0.3],
    [3.5, 8.5, 0.3],
    [3.5, 11, 0.3],
    [-3.5, 11, 0.3],
    TENT_LIGHT
  );
}

/**
 * Radius 9.5, ~62 high: a lighthouse, its tower in white and red bands narrowing up, its
 * door and windows facing +y, the gallery and its railing, the glowing lantern (its
 * beam: SPINNING), a red cap
 */
function lighthouse(b: LowPolyBuilder) {
  column(b, FOOTING_Z, 3, 9.5, 9, 8, STONE_GREY);
  const [z0, z1, r0, r1] = [3, 46, 7.6, 5.4];
  const radius = (z: number) => r0 + ((r1 - r0) * (z - z0)) / (z1 - z0);
  // (one tube of 10 sides, its faces 36° apart: no line down it under the drawn
  // style's outlines, 3f; no cap between its bands)
  const bands = 6;
  const sides = 10;
  const band = (z: number): Vec[] =>
    Array.from({ length: sides }, (_, i) => {
      const a = Math.PI / 2 + ((i + 0.5) / sides) * Math.PI * 2;
      return [Math.cos(a) * radius(z), Math.sin(a) * radius(z), z];
    });
  for (let k = 0; k < bands; k++) {
    const lower = band(z0 + ((z1 - z0) * k) / bands);
    const upper = band(z0 + ((z1 - z0) * (k + 1)) / bands);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      quad(
        b,
        lower[i],
        lower[j],
        upper[j],
        upper[i],
        k % 2 ? LIGHTHOUSE_RED : TRIM
      );
    }
  }
  // The door, two small windows up the tower (in the white bands)
  const face = (z: number) => radius(z) * Math.cos(Math.PI / sides) + 0.2;
  for (const [w, za, zb, color] of [
    [1.8, 3, 9.5, WOOD_DARK],
    [1, 19, 22.5, WINDOW_DARK],
    [1, 33, 36.5, WINDOW_DARK],
  ] as [number, number, number, string][]) {
    const pane = () =>
      quad(
        b,
        [-w, face(za), za],
        [w, face(za), za],
        [w, face(zb), zb],
        [-w, face(zb), zb],
        color
      );
    // (the keeper's windows lit at night)
    if (color === WINDOW_DARK) {
      lamp(b, za, pane);
    } else {
      pane();
    }
  }
  // The gallery, its railing
  column(b, 46, 47.4, 7.4, 7.4, 8, LIGHTHOUSE_DARK);
  const ring = (r: number, z: number): Vec[] =>
    Array.from({ length: 8 }, (_, i) => {
      const a = Math.PI / 2 + ((i + 0.5) / 8) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    });
  const posts = ring(7, 47.4);
  const tops = ring(7, 50.4);
  for (let i = 0; i < 8; i++) {
    b.prism(posts[i], tops[i], 0.25, 0.25, 3, LIGHTHOUSE_DARK);
    b.prism(tops[i], tops[(i + 1) % 8], 0.2, 0.2, 3, LIGHTHOUSE_DARK);
  }
  // The lantern (glowing), its frame; the cap, its vane
  column(b, 47.4, 54, 4.2, 4.2, 8, LANTERN, LANTERN, true);
  for (const [x, y] of ring(4.35, 0)) {
    b.prism([x, y, 47.4], [x, y, 54], 0.25, 0.25, 3, LIGHTHOUSE_DARK);
  }
  column(b, 54, 55, 5, 5, 8, LIGHTHOUSE_RED);
  column(b, 55, 59.5, 5, 0.7, 8, LIGHTHOUSE_RED);
  b.prism([0, 0, 59.5], [0, 0, 62.5], 0.35, 0.2, 4, LIGHTHOUSE_DARK);
}

/** A rowboat pulled up on the ground at (x, y), its bow toward +y */
function rowboat(b: LowPolyBuilder, x: number, y: number, color: string) {
  const g = 3.2;
  const top: Vec[] = [
    [x - 2.6, y - 6.5, g],
    [x - 2.9, y + 2.5, g],
    [x, y + 8, g + 0.6],
    [x + 2.9, y + 2.5, g],
    [x + 2.6, y - 6.5, g],
  ];
  const keel: Vec[] = [
    [x - 1.1, y - 6, 0.3],
    [x - 1.3, y + 2.5, 0.2],
    [x, y + 7, 0.6],
    [x + 1.3, y + 2.5, 0.2],
    [x + 1.1, y - 6, 0.3],
  ];
  for (let i = 0; i < 4; i++) {
    quad(b, keel[i], keel[i + 1], top[i + 1], top[i], color, false, true);
  }
  quad(b, keel[4], keel[0], top[0], top[4], BOAT_RED, false, true);
  // Its floor, a seat, the oars across
  quad(
    b,
    [x - 1.8, y - 5.6, 1.3],
    [x + 1.8, y - 5.6, 1.3],
    [x + 2, y + 2.5, 1.3],
    [x - 2, y + 2.5, 1.3],
    WOOD_LIGHT
  );
  b.box([x, y - 1, 1.3], 5.2, 1.4, 1.2, 0, WOOD);
  b.prism([x - 3.4, y - 3, 3.5], [x + 3.4, y + 1, 3.5], 0.25, 0.25, 3, WOOD);
}

/**
 * 10 × 9 (the hut), ~19 high: a fisherman's hut on stilts, weathered planks, a slate
 * roof, its deck and a ladder down in front (+y), nets drying on a rack beside it (-x);
 * its rowboat pulled up on the sand on the other side (+x)
 */
function fishhut(b: LowPolyBuilder) {
  for (const x of [-8, 0, 8]) {
    for (const y of [-7, 1, 8.5]) {
      b.prism([x, y, FOOTING_Z], [x, y, 5], 0.6, 0.6, 4, WOOD_DARK);
    }
  }
  b.box([0, 0.5, 5], 18, 18, 1.2, 0, WOOD);
  // The hut (7 × 5.5, centred 2 back), its roof (the ridge along x), its gables
  b.box([0, -2, 6.2], 14, 11, 8.3, 0, DRIFTWOOD);
  roof(
    b,
    [
      [-8.4, 13.6],
      [-2, 19],
      [4.4, 13.6],
    ],
    8.2,
    SLATE
  );
  ends(
    b,
    [
      [-7.5, 14.5],
      [-2, 18.5],
      [3.5, 14.5],
    ],
    7,
    DRIFTWOOD
  );
  b.prism([-8.2, -2, 19], [8.2, -2, 19], 0.5, 0.5, 4, SLATE_DARK);
  // The door, a window, the planks' seams
  const front = 3.75;
  quad(
    b,
    [-1.6, front, 6.2],
    [1.6, front, 6.2],
    [1.6, front, 12],
    [-1.6, front, 12],
    DRIFTWOOD_DARK
  );
  lamp(b, 0, () =>
    quad(
      b,
      [3, front, 9],
      [5.6, front, 9],
      [5.6, front, 11.6],
      [3, front, 11.6],
      WINDOW_DARK
    )
  );
  for (const z of [8.4, 10.6, 12.8]) {
    quad(
      b,
      [-7, front, z],
      [-2.2, front, z],
      [-2.2, front, z + 0.35],
      [-7, front, z + 0.35],
      DRIFTWOOD_DARK
    );
  }
  // The ladder down from the deck
  for (const x of [-1.2, 1.2]) {
    b.prism([x, 9.4, 5.8], [x, 12.4, -1], 0.25, 0.25, 3, WOOD_DARK);
  }
  for (let k = 1; k < 4; k++) {
    const t = k / 4;
    b.prism(
      [-1.2, 9.4 + 3 * t, 5.8 - 6.8 * t],
      [1.2, 9.4 + 3 * t, 5.8 - 6.8 * t],
      0.2,
      0.2,
      3,
      WOOD
    );
  }
  // The nets on their rack
  for (const y of [-7, 4]) {
    b.prism([-12, y, -1], [-12, y, 9], 0.35, 0.3, 4, WOOD_DARK);
  }
  b.prism([-12, -7, 8.6], [-12, 4, 8.6], 0.25, 0.25, 3, WOOD_DARK);
  quad(
    b,
    [-12, -6.6, 8.4],
    [-12, 3.6, 8.4],
    [-12, 3, 3.5],
    [-12, -6, 4.5],
    NET,
    false,
    true
  );
  rowboat(b, 14.5, 1, BOAT_BLUE);
}

/**
 * A pier's segment, 20 long (along y: the segments laid end to end), 9 wide: planks
 * across on two stringers, a pile at each corner standing in the water
 */
function pier(b: LowPolyBuilder) {
  const tints = [WOOD, WOOD_LIGHT, DRIFTWOOD];
  for (let k = 0; k < 8; k++) {
    b.box([0, -8.75 + k * 2.5, 2.6], 9, 2.3, 0.8, 0, tints[k % 3]);
  }
  for (const x of [-3, 3]) {
    b.box([x, 0, 1.4], 1.2, 20, 1.2, 0, WOOD_DARK);
  }
  for (const x of [-4.6, 4.6]) {
    for (const y of [-5, 5]) {
      b.prism([x, y, -24], [x, y, 4.4], 0.75, 0.7, 5, WOOD_DARK);
    }
    b.box([x, 0, 0.4], 1, 10, 1, 0, WOOD_DARK);
  }
}

/**
 * 61 × 11, ~56 high, a natural arch of red sandstone: two legs (x ±25, in layers,
 * eroded) and its span (a half ring, thicker at the top), a caprock on it, rubble at
 * its feet; a kart passes under (~40 clear)
 */
function stoneArch(b: LowPolyBuilder) {
  const layer = (z: number) =>
    CANYON_STRATA[Math.floor(Math.max(0, z) / 7) % CANYON_STRATA.length];
  for (const side of [-1, 1]) {
    const x = side * 25;
    b.box([x, 0, -1], 11, 9, 9, 0, layer(0));
    b.box([x + side * 0.6, 0.4, 8], 10, 8.4, 8, 0.05, layer(8));
    b.box([x - side * 0.3, -0.3, 16], 10.6, 8.8, 7, -0.04, layer(16));
    b.blob([x + side * 6, 4, 0.5], 3.2, 2, CANYON_DARK);
    b.blob([x - side * 3, -6, 0.3], 2.4, 1.5, layer(8));
  }
  // The span: a half ring from one leg to the other (θ from +x over the top to -x)
  const segments = 9;
  const cz = 22;
  const half = 4.5;
  const ring = (t: number, outer: boolean, y: number): Vec => {
    const a = (t / segments) * Math.PI;
    const r = outer ? 30.5 + 3 * Math.sin(a) : 19.5 + 0.8 * Math.sin(a);
    return [Math.cos(a) * r, y, cz + Math.sin(a) * r];
  };
  for (let k = 0; k < segments; k++) {
    const color = k % 2 ? CANYON_STRATA[2] : CANYON_STRATA[4];
    for (const y of [-half, half]) {
      quad(
        b,
        ring(k, false, y),
        ring(k, true, y),
        ring(k + 1, true, y),
        ring(k + 1, false, y),
        color
      );
    }
    quad(
      b,
      ring(k, true, -half),
      ring(k + 1, true, -half),
      ring(k + 1, true, half),
      ring(k, true, half),
      CANYON_STRATA[3]
    );
    quad(
      b,
      ring(k, false, -half),
      ring(k + 1, false, -half),
      ring(k + 1, false, half),
      ring(k, false, half),
      CANYON_DARK
    );
  }
  b.blob([2, 0, cz + 32.5], 9, 3.5, CAPROCK, 0.2);
}

/**
 * A fairy chimney (~33 high, 9 wide at its foot): a talus, a column of soft red
 * layers (bulging, then a neck) under a hard flat caprock overhanging it
 */
function hoodoo(b: LowPolyBuilder) {
  const layers: [number, number, number, number, number][] = [
    // (z0, z1, radius at z0, at z1, the lean)
    [-2, 6, 9, 6.5, 0],
    [6, 13, 6.5, 5.2, 0.4],
    [13, 19, 5.2, 5.8, 0.8],
    [19, 25, 5.8, 3.8, 1.1],
    [25, 28, 3.8, 3.2, 1.3],
  ];
  // (its foot carried down under the ground, FOOTING_Z)
  b.prism([0, 0, FOOTING_Z], [0, 0, -2], 9, 9, 7, CANYON_STRATA[0]);
  layers.forEach(([z0, z1, r0, r1, lean], k) => {
    const next = layers[k + 1]?.[4] ?? lean;
    b.prism(
      [lean, 0, z0],
      [next, 0, z1],
      r0,
      r1,
      7,
      CANYON_STRATA[k % CANYON_STRATA.length]
    );
  });
  b.prism(
    [1.3, 0, 27.6],
    [1.5, 0.2, 32.4],
    7.2,
    6.4,
    7,
    CAPROCK,
    CAPROCK_LIGHT
  );
  b.blob([1.8, 0.4, 32.8], 3.4, 1.4, CAPROCK_LIGHT, 0.2);
}

/**
 * A crystal cluster: a dark rock foot, a tall central crystal and smaller ones leaning
 * out around it (hexagonal shafts, pointed tips, each facet a grey of its own: the
 * instance's tint over them, glowing), a few shards at their foot
 */
function crystalCluster(b: LowPolyBuilder) {
  b.blob([0, 0, 0], 7.5, 3.2, CRYSTAL_ROCK, 0.3);
  b.blob([3.5, -2.5, 0], 4, 2.2, CRYSTAL_ROCK_DARK, 0.3);
  for (const [x, y, dx, dy, length, radius] of [
    // (foot, lean per unit up, length, radius)
    [0, 0, 0.06, 0.04, 30, 3.4],
    [2.6, 1.6, 0.55, 0.35, 19, 2.4],
    [-2.8, 1.2, -0.6, 0.25, 16, 2.2],
    [-1, -2.8, -0.2, -0.65, 14, 2],
    [3, -2, 0.6, -0.45, 11, 1.7],
    [-3.6, -1.6, -0.8, -0.35, 8, 1.4],
    [1, 3.4, 0.15, 0.85, 9, 1.4],
    [5.4, 0.8, 1, 0.15, 5, 1],
    [-5.2, 2.8, -0.9, 0.5, 5, 0.9],
  ]) {
    crystalShaft(b, [x, y, -1.5], [dx, dy], length, radius);
  }
}

/** A crystal: a hexagonal shaft from `foot` leaning by `lean`, its pointed tip */
function crystalShaft(
  b: LowPolyBuilder,
  foot: Vec,
  lean: [number, number],
  length: number,
  radius: number
) {
  const n = Math.hypot(lean[0], lean[1], 1);
  const axis: Vec = [lean[0] / n, lean[1] / n, 1 / n];
  const top: Vec = [
    foot[0] + axis[0] * length * 0.78,
    foot[1] + axis[1] * length * 0.78,
    foot[2] + axis[2] * length * 0.78,
  ];
  const tip: Vec = [
    foot[0] + axis[0] * length,
    foot[1] + axis[1] * length,
    foot[2] + axis[2] * length,
  ];
  // (two directions across the axis)
  const u = new Vector3(axis[0], axis[1], axis[2])
    .cross(new Vector3(0, 1, 0))
    .normalize();
  if (u.lengthSq() < 0.01) {
    u.set(1, 0, 0);
  }
  const w = new Vector3(axis[0], axis[1], axis[2]).cross(u).normalize();
  const ring = (c: Vec, r: number): Vec[] =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2 + length;
      return [
        c[0] + (u.x * Math.cos(a) + w.x * Math.sin(a)) * r,
        c[1] + (u.y * Math.cos(a) + w.y * Math.sin(a)) * r,
        c[2] + (u.z * Math.cos(a) + w.z * Math.sin(a)) * r,
      ];
    });
  const bottom = ring(foot, radius * 0.92);
  const upper = ring(top, radius);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const color =
      CRYSTAL_FACETS[(i + Math.round(length)) % CRYSTAL_FACETS.length];
    quad(b, bottom[i], bottom[j], upper[j], upper[i], color, true);
    b.tri(
      upper[i],
      upper[j],
      tip,
      i % 2 ? CRYSTAL_TIP : CRYSTAL_FACETS[(i + 2) % CRYSTAL_FACETS.length],
      false,
      true
    );
  }
}

/**
 * A petrified trunk's variants (bit 1 of its 6th number over 3: tints by its rest):
 * off, a fallen trunk along x broken in three pieces, its root plate at -x, its cut
 * ends pale with their rings; on, a broken stump standing at -x, jagged splinters on
 * top, its trunk fallen beside it in two pieces along +x
 */
function petrifiedParts(b: LowPolyBuilder, part: PropPart) {
  part(3, 0, 0, () => {
    b.blob([-12.5, 0, 2.4], 3.2, 4.6, PETRIFIED_BARK_DARK, 0.35);
    for (const a of [0.4, 1.9, 3.5, 4.9]) {
      b.prism(
        [-12, Math.cos(a) * 1.5, 2 + Math.sin(a) * 1.5],
        [-14.5, Math.cos(a) * 5, Math.sin(a) * 3 - 0.6],
        1.1,
        0.4,
        4,
        PETRIFIED_BARK_DARK
      );
    }
    petrifiedLog(b, [-12, 0, 2.2], [-4.4, 0.3, 2.1], 3.4);
    petrifiedLog(b, [-3.4, 0.5, 1.9], [4.8, -0.4, 1.9], 3.1);
    petrifiedLog(b, [6, -0.9, 1.6], [13, 0.4, 1.7], 2.7);
  });
  part(3, 1, 0, () => {
    b.prism(
      [-8.5, 0, -2],
      [-8.7, 0.2, 13],
      4.4,
      3.7,
      7,
      PETRIFIED_BARK,
      PETRIFIED_CUT
    );
    b.prism([-8.7, 0.2, 12.9], [-8.7, 0.2, 13.15], 2, 2, 7, PETRIFIED_RING);
    for (const [x, y, h, r] of [
      [-10.6, 1, 17, 1.4],
      [-7.2, -1.8, 15.5, 1.1],
      [-6.8, 1.9, 14.6, 0.9],
    ]) {
      b.prism(
        [x, y, 12],
        [x * 0.98, y * 0.9, h],
        r,
        0.15,
        4,
        PETRIFIED_BARK_DARK
      );
    }
    for (const a of [0.3, 1.6, 2.9, 4.2, 5.4]) {
      b.prism(
        [-8.5 + Math.cos(a) * 2.5, Math.sin(a) * 2.5, 2],
        [-8.5 + Math.cos(a) * 6.5, Math.sin(a) * 6.5, -0.8],
        1.3,
        0.5,
        4,
        PETRIFIED_BARK_DARK
      );
    }
    petrifiedLog(b, [-3, -1.6, 1.8], [4.6, 0.6, 1.8], 3.2);
    petrifiedLog(b, [6.2, 1.2, 1.5], [13, -1.2, 1.5], 2.7);
  });
}

/** A petrified trunk's piece lying from a to b (half buried), both ends cut, ringed */
function petrifiedLog(b: LowPolyBuilder, a: Vec, c: Vec, radius: number) {
  const mid: Vec = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2];
  for (const end of [a, c]) {
    b.prism(mid, end, radius, radius * 0.94, 7, PETRIFIED_BARK, PETRIFIED_CUT);
    // (the rings: a darker disc just proud of the cut)
    const d = [end[0] - mid[0], end[1] - mid[1], end[2] - mid[2]];
    const l = Math.hypot(d[0], d[1], d[2]);
    const out: Vec = [
      end[0] + (d[0] / l) * 0.15,
      end[1] + (d[1] / l) * 0.15,
      end[2] + (d[2] / l) * 0.15,
    ];
    b.prism(end, out, radius * 0.5, radius * 0.5, 7, PETRIFIED_RING);
  }
  b.box(
    [mid[0], mid[1], mid[2] + radius * 0.82],
    Math.hypot(c[0] - a[0], c[1] - a[1]) * 0.6,
    radius * 0.5,
    0.25,
    Math.atan2(c[1] - a[1], c[0] - a[0]),
    PETRIFIED_BARK_DARK
  );
}

/**
 * A chalet facing +y (walls 21 × 17): a stone footing, a very steep roof (its ridge
 * front to back, 29 high) over light wooden gables, a balcony across the front gable
 * (its glass door lit at night), windows with shutters and geraniums (lit at dusk, a
 * few left dark), a stone chimney, a woodpile against its side. Its walls (wood or
 * stone) and its roof (bare or snowed under) are PARTS: the prop's variant picks them
 */
function chalet(b: LowPolyBuilder) {
  const [hx, hy] = [10.5, 8.5];
  b.box([0, 0, FOOTING_Z], 22, 18, 2 - FOOTING_Z, 0, STONE_GREY);
  ends(
    b,
    [
      [-hx, 13],
      [0, 27.5],
      [hx, 13],
    ],
    hy,
    WOOD_LIGHT,
    true
  );
  // The balcony: its floor, braces, posts, a board rail, the glass door
  b.box([0, hy + 1.7, 12.2], 18, 3.4, 0.8, 0, WOOD_DARK);
  for (const x of [-7, 7]) {
    b.prism([x, hy + 0.2, 7], [x, hy + 3, 12.2], 0.4, 0.4, 4, WOOD_DARK);
  }
  for (let x = -8.6; x <= 8.7; x += 2.15) {
    b.box([x, hy + 3.1, 13], 0.5, 0.5, 3, 0, WOOD_DARK);
  }
  b.box([0, hy + 3.2, 13.6], 17.6, 0.35, 1.6, 0, WOOD_LIGHT);
  b.box([0, hy + 3.2, 15.8], 18, 0.7, 0.6, 0, WOOD_DARK);
  for (const side of [-1, 1]) {
    b.box([side * 9, hy + 1.7, 13], 0.35, 3.4, 2.4, 0, WOOD_LIGHT);
  }
  panel(b, hx, hy, "front", 0, 3.4, 13, 18.5, LIT_WARM, true);
  panel(b, hx, hy, "front", 0, 4.4, 18.5, 19.2, WOOD_DARK);
  // The ground floor: the door, windows with shutters and flower boxes
  panel(b, hx, hy, "front", 5, 3.6, -1, 6.8, WOOD_DARK, false, 0.3);
  const windows: [Side, number][] = [
    ["front", -4.5],
    ["back", -3.5],
    ["back", 3.5],
    ["left", -3],
    ["left", 3],
    ["right", -3],
    ["right", 3],
  ];
  windows.forEach(([side, u], k) => {
    lampPanel(b, k, hx, hy, side, u, 3, 3.6, 7.4, WINDOW_BLUE, 0.3);
    for (const v of [-2.3, 2.3]) {
      panel(b, hx, hy, side, u + v, 1.5, 3.4, 7.6, CHALET_SHUTTER, false, 0.4);
    }
  });
  b.box([-4.5, hy + 0.9, 2.3], 3.6, 1.3, 1.1, 0, WOOD_DARK);
  for (const x of [-5.6, -4.5, -3.4]) {
    b.tri(
      [x - 0.7, hy + 0.9, 3.3],
      [x + 0.7, hy + 0.9, 3.3],
      [x, hy + 1.3, 4.4],
      GERANIUM,
      true
    );
  }
  // The chimney through the back slope, the woodpile on the right
  b.box([-5, -3.5, 17], 2.8, 2.8, 14, 0, STONE_GREY);
  b.box([-5, -3.5, 31], 3.6, 3.6, 0.8, 0, SLATE_DARK);
  b.box([hx + 1.2, -3, -1], 2, 9, 5.5, 0, WOOD_CUT);
  b.box([hx + 1.3, -3, 4.5], 2.4, 9.6, 0.5, 0, WOOD_DARK);
}

/**
 * A mountain road's wall (along y, 20 long): a low stone parapet, its coping and a
 * white bollard capped in red at its end (bit 1 off: the downhill edge), or a tall
 * retaining wall of grey stone, its courses, weep holes and coping, no bollard (on:
 * the uphill edge, the road cut into the slope)
 */
function parapetParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 0, 0, () => {
    b.box([0, 0, 0], 2.2, 20, 3.4, 0, BRIDGE_STONE);
    for (const [y, l] of [
      [-5.5, 5],
      [3, 6],
    ]) {
      b.box([0, y, 0.6], 2.35, l, 1.4, 0, BRIDGE_STONE_DARK);
    }
    b.box([0, 0, 3.4], 2.9, 20, 0.8, 0, BRIDGE_STONE_LIGHT);
    b.box([0, -8.4, 0], 3, 3, 5.4, 0, TRIM);
    b.box([0, -8.4, 5.4], 3.2, 3.2, 1.2, 0, LIGHTHOUSE_RED);
  });
  part(1, 1, 0, () => {
    b.box([0, 0, 0], 3, 20, 7, 0, WALL_STONE);
    b.box([0, 0, 3.4], 3.1, 20, 0.35, 0, WALL_STONE_DARK);
    for (const y of [-5, 5]) {
      b.box([0, y, 1.2], 3.2, 0.9, 0.9, 0, SLATE_DARK);
    }
    b.box([0, 0, 7], 2.5, 20, 1.8, 0, WALL_STONE);
    b.box([0, 0, 8.8], 3, 20, 0.8, 0, BRIDGE_STONE_LIGHT);
  });
}

/**
 * An avalanche gallery's segment along y (24 long; the segments laid end to end): a
 * concrete roof over the road on its back wall (-x: against the slope) and on two
 * pillars standing on a low wall (+x: the downhill side), cross beams under it, snow
 * sliding off its top, scree heaped behind its back wall. The kart drives under it
 * (the roof 19.5 up); its walls stop it (SOLID_PROPS)
 */
function gallery(b: LowPolyBuilder) {
  const half = 12;
  const [back, front] = [-22.2, 22.2];
  // The back wall, its inner face banded
  b.box([back, 0, -6], 3, half * 2, 25.5, 0, GALLERY_CONCRETE);
  b.box([back + 1.55, 0, 6], 0.1, half * 2, 0.6, 0, GALLERY_SHADE);
  // The downhill side: its low wall, two pillars, the beam on them
  b.box([front, 0, -8], 2.4, half * 2, 11, 0, GALLERY_CONCRETE);
  for (const y of [-6, 6]) {
    b.box([front + 0.2, y, 0], 3, 3, 18, 0, GALLERY_CONCRETE);
    b.box([0, y, 17.6], front - back, 1.6, 1.9, 0, GALLERY_SHADE);
  }
  b.box([front + 0.2, 0, 17.5], 3.4, half * 2, 2, 0, GALLERY_SHADE);
  // The roof slab, the snow on it (sloping down to the valley), the scree behind
  b.box([0.5, 0, 19.5], 50, half * 2, 3, 0, GALLERY_CONCRETE);
  const top = 22.5;
  quad(
    b,
    [-24.5, -half, top + 3.6],
    [-24.5, half, top + 3.6],
    [25.5, half, top + 0.2],
    [25.5, -half, top + 0.2],
    SNOW,
    false,
    true
  );
  quad(
    b,
    [-24.5, half, top + 3.6],
    [-24.5, -half, top + 3.6],
    [-34, -half, 6],
    [-34, half, 6],
    SCREE,
    false,
    true
  );
  for (const y of [-half, half]) {
    b.tri(
      [-24.5, y, top + 3.6],
      [25.5, y, top + 0.2],
      [-24.5, y, top],
      SNOW,
      true
    );
    b.tri([-24.5, y, top + 3.6], [-24.5, y, 6], [-34, y, 6], SCREE, true);
  }
}

/**
 * A chalet's variant parts: its walls of logs (bit 2 off) or of stone (on), its roof
 * of dark shingles (bit 1 off) or snowed under (on), white along its eaves
 */
function chaletParts(b: LowPolyBuilder, part: PropPart) {
  const [hx, hy] = [10.5, 8.5];
  part(2, 0, 0, () => {
    b.box([0, 0, 2], hx * 2, hy * 2, 11, 0, CHALET_WOOD);
    for (const z of [4.8, 7.8, 10.8]) {
      band(b, hx, hy, z, z + 0.45, CHALET_WOOD_DARK, 0.15);
    }
    for (const [x, y] of [
      [-hx, -hy],
      [hx, -hy],
      [hx, hy],
      [-hx, hy],
    ]) {
      b.box([x, y, 2], 1.4, 1.4, 11, 0, CHALET_WOOD_DARK);
    }
  });
  part(2, 1, 0, () => {
    b.box([0, 0, 2], hx * 2, hy * 2, 11, 0, CHALET_STONE);
    for (const [x, y] of [
      [-hx, -hy],
      [hx, -hy],
      [hx, hy],
      [-hx, hy],
    ]) {
      for (let z = 2; z < 12; z += 3.4) {
        b.box([x, y, z], 2, 2, 1.7, 0, CHALET_STONE_LIGHT);
      }
    }
  });
  const slope: [number, number][] = [
    [-13.5, 11.5],
    [0, 29],
    [13.5, 11.5],
  ];
  for (const snowed of [0, 1]) {
    part(1, snowed, 0, () => {
      roof(b, slope, 11.5, snowed ? SNOW : CHALET_ROOF, true);
      b.prism(
        [0, -11.7, 29],
        [0, 11.7, 29],
        0.7,
        0.7,
        4,
        snowed ? SNOW : WOOD_DARK
      );
      for (const side of [-1, 1]) {
        b.prism(
          [side * 13.4, -11.6, 11.6],
          [side * 13.4, 11.6, 11.6],
          0.6,
          0.6,
          4,
          snowed ? SNOW : WOOD_DARK
        );
      }
    });
  }
}

/**
 * A cable car's station facing +y, along its line: a concrete hall (its windows lit at
 * night, a red sign), the platform ahead under a steel frame and a pitched canopy, the
 * cables' ends held in the frame. The valley station's cables and cabins: PARTS
 */
function cableStation(b: LowPolyBuilder) {
  const { front, anchor, rail } = CABLE;
  // The hall (y -16 to 2), its flat roof, its windows, the sign
  b.box([0, -7, -3], 26, 18, 17, 0, CONCRETE);
  b.box([0, -7, 14], 28, 20, 1.2, 0, SLATE);
  for (const x of [-13.25, 13.25]) {
    const s = Math.sign(x);
    for (const y of [-12.5, -7, -1.5]) {
      quad(
        b,
        [x + s * 0.05, y - 2 * s, 5],
        [x + s * 0.05, y + 2 * s, 5],
        [x + s * 0.05, y + 2 * s, 10],
        [x + s * 0.05, y - 2 * s, 10],
        LIT_WARM,
        true
      );
    }
  }
  for (const x of [-7, 0, 7]) {
    quad(
      b,
      [x + 2.5, -16.25, 5],
      [x - 2.5, -16.25, 5],
      [x - 2.5, -16.25, 10],
      [x + 2.5, -16.25, 10],
      LIT_WARM,
      true
    );
  }
  quad(
    b,
    [-2, -16.25, -1],
    [-6, -16.25, -1],
    [-6, -16.25, 6.5],
    [-2, -16.25, 6.5],
    GLASS_DARK
  );
  // (the sign flat on the wall, 3f: no ledge round it)
  quad(
    b,
    [-7, -16.3, 11],
    [7, -16.3, 11],
    [7, -16.3, 14],
    [-7, -16.3, 14],
    LIGHTHOUSE_RED
  );
  // The platform, the frame (4 pillars, beams), the canopy
  b.box([0, 9, -3], 24, 14, 4, 0, CONCRETE);
  for (const x of [-10.5, 10.5]) {
    for (const y of [3, 15]) {
      b.box([x, y, -3], 1.6, 1.6, 30, 0, STEEL);
    }
    b.box([x, 9, 25.5], 1.6, 13.6, 1.5, 0, STEEL_DARK);
  }
  b.box([0, 15, anchor - 1.6], 22.6, 1.6, 1.6, 0, STEEL_DARK);
  b.box([0, 3, 25.5], 22.6, 1.6, 1.5, 0, STEEL_DARK);
  quad(
    b,
    [-12.5, 2, 27],
    [-12.5, 16.5, 27],
    [0, 16.5, 31],
    [0, 2, 31],
    SLATE,
    false,
    true
  );
  quad(
    b,
    [12.5, 16.5, 27],
    [12.5, 2, 27],
    [0, 2, 31],
    [0, 16.5, 31],
    SLATE,
    false,
    true
  );
  // The cables' ends: held on the front beam, running back to their weights
  for (const x of [-rail, rail]) {
    cableLine(b, [x, 3, anchor], [x, front, anchor], 0.35);
    b.box([x, 3, anchor - 5], 2.4, 2.4, 5, 0, STEEL_DARK);
  }
}

/**
 * A cable (the drawn style, 3f): two ribbons crossed along it, `r` its half width —
 * a line from any side, no crease down it (a prism of 4 sides: four)
 */
function cableLine(
  b: LowPolyBuilder,
  a: Vec,
  c: Vec,
  r: number,
  color = CABLE_DARK
) {
  const dx = c[0] - a[0];
  const dy = c[1] - a[1];
  const dz = c[2] - a[2];
  const length = Math.hypot(dx, dy, dz) || 1;
  // (across it: horizontal, then the third way)
  let u: Vec = [-dy, dx, 0];
  const lu = Math.hypot(u[0], u[1]);
  u = lu < 1e-6 ? [r, 0, 0] : [(u[0] / lu) * r, (u[1] / lu) * r, 0];
  const n: Vec = [dx / length, dy / length, dz / length];
  const w: Vec = [
    n[1] * u[2] - n[2] * u[1],
    n[2] * u[0] - n[0] * u[2],
    n[0] * u[1] - n[1] * u[0],
  ];
  for (const d of [u, w]) {
    quad(
      b,
      [a[0] - d[0], a[1] - d[1], a[2] - d[2]],
      [c[0] - d[0], c[1] - d[1], c[2] - d[2]],
      [c[0] + d[0], c[1] + d[1], c[2] + d[2]],
      [a[0] + d[0], a[1] + d[1], a[2] + d[2]],
      color,
      false,
      true
    );
  }
}

/**
 * The valley station's moving parts (bit 1 off: the summit station has none): its
 * cables climbing along +y to the summit station, its two cabins (red, glazed, hung
 * from their carriages) moved along them in the vertex shader, one up, one down
 */
function cableStationParts(b: LowPolyBuilder, part: PropPart) {
  const { front, anchor, rail, span, slope } = CABLE;
  part(1, 0, 0, () => {
    for (const x of [-rail, rail]) {
      cableLine(
        b,
        [x, front, anchor],
        [x, front + span, anchor + span * slope],
        0.35
      );
    }
  });
  [rail, -rail].forEach((x, k) => {
    part(1, 0, k + 1, () => {
      b.box([x, front, anchor - 0.6], 1.4, 3.6, 1.4, 0, CABLE_DARK);
      cableLine(b, [x, front, anchor - 0.6], [x, front, 17], 0.3);
      b.box([x, front, 16], 3, 3, 1, 0, STEEL_DARK);
      b.box([x, front, 9], 5.6, 7, 7, 0, LIGHTHOUSE_RED);
      // (its dark skirt painted on, 3f: no ledge round it)
      const hx = 2.85;
      const hy = 3.55;
      for (const [p0, p1] of [
        [
          [-hx, -hy],
          [hx, -hy],
        ],
        [
          [hx, -hy],
          [hx, hy],
        ],
        [
          [hx, hy],
          [-hx, hy],
        ],
        [
          [-hx, hy],
          [-hx, -hy],
        ],
      ]) {
        quad(
          b,
          [x + p0[0], front + p0[1], 9],
          [x + p1[0], front + p1[1], 9],
          [x + p1[0], front + p1[1], 9.8],
          [x + p0[0], front + p0[1], 9.8],
          STEEL_DARK
        );
      }
      for (const side of [-1, 1]) {
        const y = front + side * 3.55;
        quad(
          b,
          [x - 2.4 * side, y, 11.6],
          [x + 2.4 * side, y, 11.6],
          [x + 2.4 * side, y, 15],
          [x - 2.4 * side, y, 15],
          GLASS
        );
        const sx = x + side * 2.85;
        quad(
          b,
          [sx, front + 3 * side, 11.6],
          [sx, front - 3 * side, 11.6],
          [sx, front - 3 * side, 15],
          [sx, front + 3 * side, 15],
          GLASS
        );
      }
    });
  });
}

/**
 * A cable car's pylon (CABLE.pylon high at scale 1, scaled to reach the cables): four
 * tapering steel legs on concrete feet, braced, a head and an arm across the line
 * whose top carries the cables (wide: they rest on it at any scale)
 */
function cablePylon(b: LowPolyBuilder) {
  const top = CABLE.pylon;
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const at = (z: number, [sx, sy]: [number, number]): Vec => {
    const r = 4 - (2.4 * (z + 2)) / (top - 2);
    return [sx * r, sy * r, z];
  };
  for (const c of corners) {
    // (its feet carried down under the ground: on a slope, footings.py PLINTHS)
    b.box(
      [c[0] * 4, c[1] * 4, FOOTING_Z],
      2.4,
      2.4,
      0.6 - FOOTING_Z,
      0,
      CONCRETE
    );
    b.prism(at(-2, c), at(top - 4, c), 0.55, 0.45, 4, STEEL);
  }
  // (the bracing: a zigzag on each face)
  const levels = [0, 9, 18, 27, top - 4];
  corners.forEach((c, i) => {
    const d = corners[(i + 1) % 4];
    for (let k = 0; k + 1 < levels.length; k++) {
      const [from, to] = k % 2 ? [c, d] : [d, c];
      b.prism(
        at(levels[k], from),
        at(levels[k + 1], to),
        0.22,
        0.22,
        3,
        STEEL_DARK
      );
    }
  });
  b.box([0, 0, top - 4], 3.6, 3.6, 2, 0, STEEL_DARK);
  b.box([0, 0, top - 2], 19, 2.4, 1.6, 0, STEEL);
  b.box([0, 0, top - 0.4], 18, 1.4, 0.4, 0, CABLE_DARK);
  for (const x of [-8, 8]) {
    b.prism([x, 0, top - 2], [x * 0.25, 0, top - 6], 0.3, 0.3, 3, STEEL_DARK);
  }
}

// ---- The village's gardens (gardens.py) ----
const HEDGE = "#4f8a3a";
const HEDGE_DARK = "#3e7230";
const HEDGE_TOP = "#64a046";
const FRUIT_RED = "#d8402e";
const FRUIT_GOLD = "#e8b23a";
const ROPE = "#d8cfb4";
/** The fords' marks: their pennant (and the cairn's painted stone), their stones */
const FORD_PENNANT = "#d8402f";
const FORD_PENNANT_TIP = "#f4f1ea";
const FORD_STONE = "#a9a59b";
const FORD_STONE_DARK = "#85817a";
const LINEN = ["#f4f1ea", "#7fb0d0", "#e8a0a0", "#f0d27a"];

/**
 * A trimmed hedge's section, 16 long along x (the props turned and stretched along
 * it, as the fence), 3.6 thick, 6 high: a flat top a little lighter, a few leafy
 * bumps on its sides
 */
function hedge(b: LowPolyBuilder) {
  b.box([0, 0, -0.5], 16.4, 3.6, 6.5, 0, HEDGE);
  b.box([0, 0, 6], 15.6, 3, 0.5, 0, HEDGE_TOP);
  for (const [x, y, z] of [
    [-5, 1.6, 2.2],
    [3, -1.6, 3.4],
    [6.5, 1.6, 4.2],
    [-2, -1.6, 1.6],
  ]) {
    b.blob([x, y, z], 1.6, 1.4, HEDGE_DARK, 0.2);
  }
}

/**
 * A garden's props, one per variant (the prop's 6th number, a bit each:
 * gardens.py's GARDEN_PROPS): a swing (1), a bench facing +y (2), a clothesline
 * along x (4), a fruit tree (8). And the fords' marks on the rivers' banks (fords.py
 * FORD_MARKS; nothing stops the kart there, island.ts SOLID_VARIANTS): two stakes
 * driven in the bank, a rope between them, a red and white pennant flying +x on the
 * taller one (16, 22 high: seen over the grass and the reeds); in the stony biomes a
 * cairn of river stones, its top one painted red (32, its foot a small solid)
 */
/**
 * The vegetable gardens' own pieces, one per variant (a bit each: farms.py POTAGER,
 * gardens.py), among their rows of `croprow`: tomato stakes along x (16 long, as a
 * croprow: 1), pumpkins on their vine (2), a scarecrow facing +y (4, its post a small
 * solid: island.ts SOLID_VARIANTS; the others driven through)
 */
function potagerParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    // (three stakes on a ridge of soil, the plants climbing them, their tomatoes)
    b.box([0, 0, -0.4], 16, 3, 1, 0, SOIL);
    for (const [k, x] of [-5.6, 0, 5.6].entries()) {
      b.prism([x, 0, 0], [x, 0, 8.6], 0.28, 0.2, 4, WOOD_LIGHT);
      b.blob([x, 0.3, 3.2], 1.7, 2.3, LEAF_DARK, 0.3);
      b.blob([x, -0.2, 6.2], 1.4, 1.8, LEAF, 0.3);
      const side = k % 2 ? 1 : -1;
      b.blob([x + 1.2 * side, -1.1, 3.8], 0.75, 0.75, TOMATO, 0.1);
      b.blob([x - 1.1 * side, 1, 5.4], 0.7, 0.7, TOMATO, 0.1);
      b.blob([x + 0.9 * side, 0.9, 2], 0.65, 0.65, TOMATO, 0.1);
    }
  });
  part(2, 1, 0, () => {
    // (a ridge of soil, the vine's leaves, three pumpkins of their own sizes)
    b.box([0, 0, -0.4], 16, 3, 1, 0, SOIL);
    b.blob([-0.8, 0.9, 0.4], 1.9, 0.8, LEAF, 0.3);
    b.blob([4.4, -0.6, 0.3], 1.6, 0.7, LEAF_DARK, 0.3);
    b.blob([-6.4, -0.8, 0.3], 1.5, 0.7, LEAF_DARK, 0.3);
    for (const [x, y, r, color] of [
      [-3.8, 0.3, 2.3, PUMPKIN],
      [2, -0.5, 1.8, PUMPKIN_DARK],
      [6.2, 0.7, 1.3, PUMPKIN],
    ] as const) {
      b.blob([x, y, r * 0.7], r, r * 0.72, color, 0.1);
      b.prism(
        [x, y, r * 1.3],
        [x + 0.3, y, r * 1.6],
        0.3,
        0.2,
        4,
        PUMPKIN_STEM
      );
    }
  });
  part(4, 1, 0, () => {
    // (facing +y: its post, its arms on a crossbar, a blue shirt, a head of straw, an
    // old hat; ~11 high: over the kart, under a fruit tree)
    b.prism([0, 0, 0], [0, 0, 9.6], 0.32, 0.28, 4, WOOD);
    b.prism([-4.4, 0, 7.2], [4.4, 0, 7.2], 0.22, 0.22, 4, WOOD_DARK);
    b.box([0, 0, 4], 3.4, 1.4, 3.6, 0, SCARECROW_SHIRT);
    b.box([0, 0, 6.6], 8, 1.1, 1.2, 0, SCARECROW_SHIRT);
    for (const x of [-4.4, 4.4]) {
      b.blob([x, 0, 7.1], 0.6, 0.8, STRAW, 0.3);
    }
    b.blob([0, 0, 3.6], 1.1, 0.8, STRAW_DARK, 0.3);
    b.blob([0, 0, 8.7], 1.3, 1.4, STRAW, 0.15);
    b.box([0, 0, 9.7], 3.8, 3.8, 0.25, 0.4, SCARECROW_HAT);
    b.prism([0, 0, 9.9], [0, 0, 11.3], 1.15, 0.95, 6, SCARECROW_HAT);
  });
}

function gardenPropParts(b: LowPolyBuilder, part: PropPart) {
  part(16, 1, 0, () => {
    b.prism([-5, 0, -3], [-5.4, 0.4, 13], 1.2, 0.9, 4, WOOD, WOOD_LIGHT);
    b.prism([4.8, 0, -3], [5.2, -0.4, 22], 1.2, 0.85, 4, WOOD_DARK, WOOD);
    b.prism([-5.3, 0.3, 11.2], [5.1, -0.3, 13.6], 0.3, 0.3, 3, ROPE);
    // (the pennant: two steps, as a pixel art flag)
    b.box([9, -0.4, 16.2], 6.6, 0.4, 4.8, 0, FORD_PENNANT);
    b.box([14, -0.4, 17.3], 3.4, 0.4, 2.6, 0, FORD_PENNANT_TIP);
    for (const [x, y, r] of [
      [-7.2, 1.8, 2],
      [2.6, -2.4, 1.6],
      [7.2, 1.6, 1.3],
    ]) {
      b.blob([x, y, 0], r, r * 0.7, FORD_STONE, 0.2);
    }
  });
  part(32, 1, 0, () => {
    b.blob([0, 0, 1.2], 5.6, 3.1, FORD_STONE_DARK, 0.18);
    b.blob([0.6, 0.4, 4.8], 4.2, 2.5, FORD_STONE, 0.18);
    b.blob([-0.4, 0, 8], 3, 2.1, FORD_STONE_DARK, 0.15);
    b.blob([0.2, 0.2, 10.6], 2.1, 1.7, FORD_STONE, 0.15);
    b.blob([0, 0, 12.8], 1.5, 1.3, FORD_PENNANT, 0.1);
    b.blob([6, -2.5, 0], 1.9, 1.2, FORD_STONE, 0.2);
    b.blob([-5.4, 3.3, 0], 1.5, 1, FORD_STONE_DARK, 0.2);
  });
  part(1, 1, 0, () => {
    // (an A frame at each end, a beam, two ropes, a seat)
    for (const x of [-7, 7]) {
      for (const y of [-3.5, 3.5]) {
        b.prism([x, y, 0], [x, 0, 12], 0.5, 0.45, 4, WOOD);
      }
    }
    b.prism([-7.6, 0, 12], [7.6, 0, 12], 0.55, 0.55, 4, WOOD_DARK);
    for (const x of [-1.8, 1.8]) {
      b.prism([x, 0, 12], [x, 0, 3.6], 0.15, 0.15, 3, ROPE);
    }
    b.box([0, 0, 3.2], 4.6, 1.8, 0.5, 0, BARN_RED);
  });
  part(2, 1, 0, () => {
    // (its legs, seat and back: 6.2 long, 3.8 high, ~9 px long and ~5.7 px high at
    // 100 %: two seats, lower than a kart)
    for (const x of [-2.6, 2.6]) {
      b.box([x, 0.25, 0], 0.5, 1.6, 1.6, 0, WOOD_DARK);
      b.box([x, -0.75, 1.6], 0.4, 0.4, 2.2, 0, WOOD_DARK);
    }
    for (const y of [-0.2, 0.7]) {
      b.box([0, y, 1.6], 6.2, 0.75, 0.3, 0, WOOD);
    }
    for (const z of [2.4, 3.2]) {
      b.box([0, -0.8, z], 6.2, 0.25, 0.6, 0, WOOD_LIGHT);
    }
  });
  part(4, 1, 0, () => {
    // (two posts, a line between them, the washing hung on it)
    for (const x of [-10, 10]) {
      b.prism([x, 0, 0], [x, 0, 10], 0.45, 0.4, 4, WOOD);
      b.box([x, 0, 9.4], 0.6, 3, 0.5, 0, WOOD_DARK);
    }
    for (const y of [-1.2, 1.2]) {
      b.prism([-10, y, 9.6], [10, y, 9.6], 0.1, 0.1, 3, ROPE);
    }
    [-6.5, -2.5, 1.5, 5.8].forEach((x, k) => {
      const w = k % 2 ? 2.6 : 3.4;
      const h = k % 2 ? 4.2 : 3.2;
      b.box([x, (k % 2) * 2.4 - 1.2, 9.6 - h], w, 0.2, h, 0, LINEN[k]);
    });
  });
  part(8, 1, 0, () => {
    // (a short trunk, a round crown, red and golden fruit on it)
    b.prism([0, 0, 0], [0, 0, 8], 1.3, 1, 5, BARK);
    b.prism([0, 0, 6], [2.6, 1, 10], 0.7, 0.5, 4, BARK);
    b.blob([0, 0, 12.5], 7.5, 6, LEAF, 0.2);
    b.blob([3, 1.5, 11], 4.5, 4, LEAF_DARK, 0.2);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const r = k % 3 ? 7.2 : 5.6;
      b.blob(
        [Math.cos(a) * r, Math.sin(a) * r, 10 + (k % 4) * 1.6],
        0.75,
        0.75,
        k % 4 === 3 ? FRUIT_GOLD : FRUIT_RED,
        0.1
      );
    }
  });
}

const STREET_IRON = "#3a3d4a";
const STREET_IRON_LIGHT = "#5a5e6c";
const BIN_GREEN = "#3f6e4a";
const BIN_GREEN_LIGHT = "#5a8a62";
const HYDRANT_RED = "#c8322b";
const HYDRANT_CAP = "#e8e0d0";
const PLANTER = "#c9c2b6";
const PLANTER_DARK = "#a39c90";
const SIGNAL_HEAD = "#2a2d33";
const SIGNAL_RED = "#ff4a3a";
const SIGNAL_GREEN = "#5cff8a";
const SIGNAL_OFF = "#4a4f58";
const SHELTER_GLASS = "#9cc8dc";
const SHELTER_ROOF = "#d8dce2";
const BUS_SIGN = "#2f6fc8";
const AD_LIGHT = "#fff1c8";
const KIOSK_GREEN = "#2f7a54";
const KIOSK_GREEN_DARK = "#235c3f";
const KIOSK_SIGN = "#ffd84a";
const MAGAZINES = ["#e8503a", "#3f8fd8", "#f0d040", "#e070b0", "#f4f1ea"];

/**
 * The city's street furniture, one per variant (the prop's 6th number, a bit each:
 * city_streets.py's STREET_PROPS), its front (+y) toward the street: a bench (1), a
 * bin (2), a fire hydrant (4), a concrete planter (8: the tree in it is a birch of its
 * own)
 */
function streetPropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    // (cast iron sides, wooden slats on the seat and the back: 6.2 long, 3.6 high,
    // ~9 px long and ~5.5 px high at 100 %: two seats, lower than a kart)
    for (const x of [-2.7, 2.7]) {
      b.box([x, 0.2, 0], 0.4, 1.7, 1.6, 0, STREET_IRON);
      b.box([x, -0.8, 1.6], 0.3, 0.3, 2, 0, STREET_IRON);
    }
    for (const y of [-0.3, 0.3, 0.9]) {
      b.box([0, y, 1.6], 6.2, 0.5, 0.25, 0, WOOD_LIGHT);
    }
    for (const z of [2.2, 2.95]) {
      b.box([0, -0.85, z], 6.2, 0.2, 0.5, 0, WOOD);
    }
  });
  part(2, 1, 0, () => {
    // (a round bin on a post, its rim, a lighter band)
    b.prism([0, 0, 0], [0, 0, 1.2], 0.35, 0.35, 4, STREET_IRON);
    b.prism([0, 0, 1.2], [0, 0, 4.6], 1.3, 1.45, 8, BIN_GREEN, STREET_IRON);
    b.prism([0, 0, 3.4], [0, 0, 3.9], 1.5, 1.5, 8, BIN_GREEN_LIGHT);
    b.prism([0, 0, 4.6], [0, 0, 4.9], 1.6, 1.6, 8, STREET_IRON_LIGHT);
  });
  part(4, 1, 0, () => {
    // (its body, a domed cap, two nozzles on its sides, one in front)
    b.prism([0, 0, 0], [0, 0, 0.5], 1.2, 1.2, 6, HYDRANT_RED);
    b.prism([0, 0, 0.5], [0, 0, 3.2], 0.85, 0.75, 6, HYDRANT_RED);
    b.blob([0, 0, 3.3], 0.8, 0.7, HYDRANT_CAP, 0.05);
    for (const x of [-1, 1]) {
      b.prism([0, 0, 2.2], [x * 1.4, 0, 2.2], 0.35, 0.35, 5, HYDRANT_RED);
    }
    b.prism([0, 0, 1.8], [0, 1.4, 1.8], 0.45, 0.45, 5, HYDRANT_CAP);
  });
  part(8, 1, 0, () => {
    // (a square concrete planter, its rim lighter, the soil in it)
    b.box([0, 0, -0.5], 6, 6, 3.3, 0, PLANTER_DARK);
    b.box([0, 0, 2.8], 6.4, 6.4, 0.5, 0, PLANTER);
    b.box([0, 0, 2.9], 5, 5, 0.45, 0, SOIL);
  });
}

/**
 * Radius 0.5, ~16 high: a traffic light at a crossing's corner, a head facing +y,
 * another facing +x (the crossing's other street), a box at the post's foot. Both
 * heads' red and green lamps built lit: the shader puts out the ones not showing
 * (signalMaterial: the two heads in opposition, turning every SIGNAL_HALF s)
 */
function trafficLight(b: LowPolyBuilder) {
  b.prism([0, 0, 0], [0, 0, 15.4], 0.45, 0.4, 6, STREET_IRON);
  b.box([0, 0, 0], 1.6, 1.2, 2.6, 0, STREET_IRON_LIGHT);
  const heads: [number, number, string[]][] = [
    // (the way it faces, x then y; its lamps from the top)
    [0, 1, [SIGNAL_RED, SIGNAL_OFF, SIGNAL_GREEN]],
    [1, 0, [SIGNAL_RED, SIGNAL_OFF, SIGNAL_GREEN]],
  ];
  for (const [fx, fy, lamps] of heads) {
    const c: Vec = [fx * 0.9, fy * 0.9, 10.6];
    b.box(c, fy ? 1.6 : 1.1, fy ? 1.1 : 1.6, 4.8, 0, SIGNAL_HEAD);
    lamps.forEach((color, k) => {
      const z = 14.6 - k * 1.5;
      const lit = color !== SIGNAL_OFF;
      b.blob([fx * 1.5, fy * 1.5, z], 0.55, 0.55, color, 0.05, lit);
      // (a visor over each lamp)
      b.box(
        [fx * 1.7, fy * 1.7, z + 0.55],
        fy ? 1.3 : 0.6,
        fy ? 0.6 : 1.3,
        0.2,
        0,
        SIGNAL_HEAD
      );
    });
  }
}

/**
 * A bus shelter (1) or a newsstand kiosk (2), 16 × 6, its front (+y) toward the
 * street: the shelter's glass back and sides, its roof, bench and lit poster, the bus
 * stop's sign on a post; the kiosk's green booth, its counter and awning, its
 * magazines in front, its lit sign
 */
/** Dojo Sakura's halls (variant bits 1 to 8: the dojo hall, a side hall, the gate, the
 * bell pavilion; [variant, width, depth]) */
const DOJO_HALLS: [number, number, number][] = [
  [1, 210, 72],
  [2, 150, 56],
  [4, 96, 44],
  [8, 44, 44],
];

/**
 * Dojo Sakura's buildings (the arena's own builders, world/props/dojo.ts, at their
 * size), a bit of the variant each: its halls (DOJO_HALLS: width along x, their front
 * at +y; the gate open in its middle), the pagoda (16), a torii (32: its feet 52 apart
 * along x, the way through along y)
 */
function dojoHallParts(b: LowPolyBuilder, part: PropPart) {
  const front = -Math.PI / 2;
  for (const [bit, width, depth] of DOJO_HALLS) {
    const model = {
      type: "dojo-hall",
      x: 0,
      y: 0,
      size: [width, depth],
      gate: bit === 4,
      bell: bit === 8,
    };
    part(bit, 1, 0, () =>
      DOJO_PROPS["dojo-hall"](b, [0, 0, 0], 1, front, model)
    );
  }
  part(16, 1, 0, () => {
    // (its stone base carried down under the ground, FOOTING_Z)
    b.box([0, 0, FOOTING_Z], 40, 40, -1 - FOOTING_Z, 0, WALL_STONE_DARK);
    DOJO_PROPS["dojo-pagoda"](b, [0, 0, 0], 1, front, {
      type: "dojo-pagoda",
      x: 0,
      y: 0,
    });
  });
  part(32, 1, 0, () =>
    DOJO_PROPS["dojo-torii"](b, [0, 0, 0], 1, 0, {
      type: "dojo-torii",
      x: 0,
      y: 0,
    })
  );
}

/**
 * Dojo Sakura's small pieces (its own builders), a bit of the variant each: a section
 * of its courtyard's wall (1: 24 long along x, stretched to fit by its scale), a stone
 * lantern (2), a bamboo fence's section (4: 16 long along x); the sakura temple's flight
 * of stone steps up its mound (8: templeSteps())
 */
function dojoWallParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () =>
    DOJO_PROPS["dojo-wall"](b, [0, 0, 0], 1, 0, {
      type: "dojo-wall",
      x: 0,
      y: 0,
      points: [
        [-12, 0],
        [12, 0],
      ],
    })
  );
  part(2, 1, 0, () =>
    DOJO_PROPS["dojo-toro"](b, [0, 0, 0], 1, 0, {
      type: "dojo-toro",
      x: 0,
      y: 0,
    })
  );
  part(4, 1, 0, () =>
    DOJO_PROPS["dojo-bamboo"](b, [0, 0, 0], 1, 0, {
      type: "dojo-bamboo",
      x: 0,
      y: 0,
      points: [
        [-8, 0],
        [8, 0],
      ],
    })
  );
  part(8, 1, 0, () => templeSteps(b));
}

/**
 * The sakura temple's steps (landmarks_hills.py): half width, half length (model y),
 * their rise from foot to top, their number (as island.ts FLOOR_PROPS dojowall 8; the
 * mound's ramp under them, its slope rise / (2 × half length))
 */
const TEMPLE_STEPS = { half: 5, length: 12, rise: 6, steps: 8 };
const STEP_STONE = "#a29d92";
const STEP_STONE_LIGHT = "#b9b4a8";

/**
 * The sakura temple's flight of stone steps up its mound, climbing toward -y (its foot
 * at +y, toward the road): laid on a ramp of its own slope whose middle is the prop's
 * height (the engine stands it at the ground's height at its centre), each tread's back
 * edge on the ramp (its nose a little above it: the kart rolls up), its blocks carried
 * down under the ramp; a low stone kerb along each side, a little moss
 */
function templeSteps(b: LowPolyBuilder) {
  const { half, length, rise, steps } = TEMPLE_STEPS;
  const run = (length * 2) / steps;
  const ramp = (y: number) => (-y * rise) / (length * 2);
  for (let k = 0; k < steps; k++) {
    const y1 = length - k * run;
    const z = ramp(y1 - run);
    b.box(
      [0, y1 - run / 2, z - 2.4],
      half * 2,
      run + 0.05,
      2.4,
      0,
      k % 2 ? STEP_STONE : STEP_STONE_LIGHT
    );
  }
  for (const x of [-1, 1]) {
    // (its kerb in one sloping block along the ramp, 3f: no step between lengths)
    const x0 = x * half;
    const x1 = x * (half + 1.2);
    const kerb = (xx: number, y: number, dz: number): Vec => [
      xx,
      y,
      ramp(y) + dz,
    ];
    const foot = [
      kerb(x0, length, -1.6),
      kerb(x1, length, -1.6),
      kerb(x1, -length, -1.6),
      kerb(x0, -length, -1.6),
    ];
    const top = foot.map(([px, py]) => kerb(px, py, 1.2));
    const middle = kerb((x0 + x1) / 2, 0, -0.2);
    outQuad(b, [top[0], top[1], top[2], top[3]], middle, WALL_STONE_DARK);
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      outQuad(b, [foot[k], foot[j], top[j], top[k]], middle, WALL_STONE_DARK);
    }
    b.blob(
      [x * (half + 0.4), length - 1.5, ramp(length - 1.5) + 0.8],
      0.6,
      0.5,
      MOSS,
      0.3
    );
  }
}

function busStopParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    for (const [x, y] of [
      [-7.6, -2.6],
      [7.6, -2.6],
      [-7.6, 2.4],
      [7.6, 2.4],
    ]) {
      b.box([x, y, 0], 0.5, 0.5, 11, 0, STEEL_DARK);
    }
    // (the glass: back, the side away from the bus's arrival)
    b.box([0, -2.6, 1], 15, 0.25, 9, 0, SHELTER_GLASS);
    b.box([-7.6, 0, 1], 0.25, 4.8, 9, 0, SHELTER_GLASS);
    b.box([0, -0.2, 11], 17, 6.6, 0.6, 0, SHELTER_ROOF);
    b.box([0, -0.2, 10.8], 16.6, 6.2, 0.3, 0, STEEL_DARK);
    // (the bench along the back, at the streets' benches' height)
    b.box([0, -1.6, 0], 7, 0.4, 1.6, 0, STEEL_DARK);
    b.box([0, -1.4, 1.6], 7, 1.4, 0.3, 0, WOOD_LIGHT);
    // (a lit poster on the open side, both faces)
    for (const x of [7.4, 7.8]) {
      b.tri([x, -2.2, 2], [x, 2, 2], [x, 2, 9], AD_LIGHT, true, true);
      b.tri([x, -2.2, 2], [x, 2, 9], [x, -2.2, 9], AD_LIGHT, true, true);
    }
    b.box([7.6, 0, 1.6], 0.6, 4.8, 0.4, 0, STEEL_DARK);
    b.box([7.6, 0, 9], 0.6, 4.8, 0.4, 0, STEEL_DARK);
    // (the stop's sign: a post at the kerb, a blue disc)
    b.prism([9.6, 3, 0], [9.6, 3, 13], 0.3, 0.3, 5, STEEL);
    b.box([9.6, 3, 11.2], 0.3, 2.6, 2.6, 0, BUS_SIGN);
    b.box([9.6, 3, 11.9], 0.4, 1.4, 1.2, 0, TRIM);
  });
  part(2, 1, 0, () => {
    // (the booth, its counter open toward +y, a dark inside, the awning)
    b.box([0, -0.6, -0.5], 13, 4.6, 8.5, 0, KIOSK_GREEN);
    b.box([0, 1.75, 3.2], 10, 0.2, 3.2, 0, ARCH_DARK);
    b.box([0, 2, 2.9], 11, 1.2, 0.4, 0, WOOD_LIGHT);
    b.box([0, -0.6, 8], 14.4, 6, 0.5, 0, KIOSK_GREEN_DARK);
    for (let k = 0; k < 6; k++) {
      const x = -6.25 + k * 2.5;
      b.box([x, 2.9, 7.2], 2.5, 0.25, 1, 0, k % 2 ? TRIM : KIOSK_GREEN);
    }
    // (its lit sign on the roof)
    b.tri(
      [-4.5, 0.2, 8.5],
      [4.5, 0.2, 8.5],
      [4.5, 0.2, 10.6],
      KIOSK_SIGN,
      true,
      true
    );
    b.tri(
      [-4.5, 0.2, 8.5],
      [4.5, 0.2, 10.6],
      [-4.5, 0.2, 10.6],
      KIOSK_SIGN,
      true,
      true
    );
    // (the magazines on racks at its sides)
    for (const x of [-5.4, 5.4]) {
      b.box([x, 2.9, 0], 2.4, 1.4, 2.4, 0, WOOD_DARK);
      MAGAZINES.forEach((color, k) => {
        b.box(
          [x - 0.9 + (k % 3) * 0.9, 3.5, 2.4 + Math.floor(k / 3) * 0.1],
          0.8,
          0.3,
          1.2,
          0,
          color
        );
      });
    }
  });
}

/**
 * 24 × 9, a wreck run aground:a hull heeled over toward -y, sunk to its bilge in the
 * shallows, its planks broken open (the ribs showing), its deck broken, a broken mast,
 * another fallen across into the water, a rag of sail
 */
function wreck(b: LowPolyBuilder) {
  const roll = 0.45;
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  const lay = ([x, y, z]: Vec): Vec => [
    x,
    y * c - z * s,
    y * s + z * c - 3 + x * 0.06,
  ];
  // The sections (x, width), each: keel, bilge, gunwale (half breadth, z)
  const sections: [number, number][] = [
    [-20, 0.75],
    [-12, 0.95],
    [-2, 1],
    [8, 0.95],
    [16, 0.7],
  ];
  const levels: [number, number][] = [
    [0, -5],
    [5.5, -2.5],
    [6.5, 5],
  ];
  const point = (k: number, side: number, level: number): Vec => {
    const [x, w] = sections[k];
    const [y, z] = levels[level];
    return lay([x, side * y * w, z]);
  };
  // (the planks torn away: the upper strake on the high side, amidships)
  const torn = (k: number, side: number, level: number) =>
    side > 0 && level === 1 && (k === 1 || k === 2);
  for (let k = 0; k + 1 < sections.length; k++) {
    for (const side of [-1, 1]) {
      for (let level = 0; level < 2; level++) {
        if (torn(k, side, level)) {
          continue;
        }
        quad(
          b,
          point(k, side, level),
          point(k + 1, side, level),
          point(k + 1, side, level + 1),
          point(k, side, level + 1),
          level ? WRECK : WRECK_DARK,
          false,
          true
        );
      }
    }
  }
  // The ribs where the planks are gone
  for (const x of [-9, -5, 1, 5]) {
    b.prism(lay([x, 5.4, -2.5]), lay([x, 6.4, 5]), 0.45, 0.45, 3, WRECK_LIGHT);
  }
  // The transom; the bow (its stem rising)
  for (const side of [-1, 1]) {
    for (let level = 0; level < 2; level++) {
      b.tri(
        lay([-20, 0, levels[level][1]]),
        point(0, side, level),
        point(0, side, level + 1),
        WRECK_DARK,
        true
      );
    }
    b.tri(
      lay([-20, 0, -5]),
      lay([-20, 0, 5]),
      point(0, side, 2),
      WRECK_DARK,
      true
    );
    quad(
      b,
      point(4, side, 0),
      lay([22, 0, -4]),
      lay([24, 0, 6.5]),
      point(4, side, 2),
      WRECK,
      false,
      true
    );
  }
  // The deck, broken amidships
  for (const [x0, x1] of [
    [-19, -7],
    [5, 15],
  ]) {
    quad(
      b,
      lay([x0, -5.6, 3.6]),
      lay([x1, -5.6, 3.6]),
      lay([x1, 5.6, 3.6]),
      lay([x0, 5.6, 3.6]),
      WRECK_LIGHT
    );
  }
  // The broken mast, its rag of sail; the other mast fallen into the water
  b.prism(lay([2, 0, 3.5]), lay([2, 0, 18]), 1, 0.7, 5, WRECK_DARK);
  quad(
    b,
    lay([2, 0.8, 16]),
    lay([2, 5.5, 14.5]),
    lay([2, 4.5, 9]),
    lay([2, 0.8, 10]),
    RAG,
    false,
    true
  );
  b.prism(lay([-11, 0, 3.5]), [-22, -15, -1.5], 0.8, 0.6, 5, WRECK_DARK);
}

/**
 * Radius 80 (~74 on the ground, tilted), up to ~36 above the sand: the alien ship
 * crashed in its crater, a lens of hull plates nose down toward +y (its front sunk in
 * the sand, low heaps of sand pushed up before it), its back raised: a glass cupola
 * ringed with glowing portholes, running lights around the rim (a few dead), three
 * low vanes swept back (one snapped), the engine ring glowing under the raised back, a
 * plate torn open on top (the ribs showing). The kart drives on its hull, from the
 * sand over its sunk front up to its cupola and off its raised back: its top's
 * profile and its tilt are its platform's (hub-platforms.ts PLATFORM_PROPS)
 */
function alienShip(b: LowPolyBuilder) {
  const { lens } = PLATFORM_PROPS["alienship"][0][0] as PlatformLens;
  const { tilt, lift } = lens;
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  // (tilted about x, the front going down; raised so the back stands out)
  const lay = ([x, y, z]: Vec): Vec => [x, y * c + z * s, z * c - y * s + lift];
  const sides = 16;
  const at = (r: number, z: number, i: number): Vec => {
    const a = (i / sides) * Math.PI * 2;
    return lay([Math.cos(a) * r, Math.sin(a) * r, z]);
  };
  // The profiles (radius, z): the top from the rim in, the cupola, the underside
  const top = lens.top.slice(0, 4);
  const cupola = lens.top.slice(3, 6);
  const under: [number, number][] = [
    [80, -1.5],
    [68, -6.5],
    [50, -10],
    [46, -10.5],
    [28, -12],
  ];
  const ring = (
    profile: [number, number][],
    k: number,
    i: number,
    color: string,
    bright = false
  ) => {
    const [r0, z0] = profile[k];
    const [r1, z1] = profile[k + 1];
    quad(
      b,
      at(r0, z0, i),
      at(r0, z0, i + 1),
      at(r1, z1, i + 1),
      at(r1, z1, i),
      color,
      bright,
      true
    );
  };
  // (the plate torn open on the raised back, its segments)
  const torn = new Set([11, 12]);
  for (let i = 0; i < sides; i++) {
    // The rim: a dark band, a running light on each segment (some dead)
    quad(
      b,
      at(80, -1.5, i),
      at(80, -1.5, i + 1),
      at(80, 1.5, i + 1),
      at(80, 1.5, i),
      ALIEN_TRIM,
      false,
      true
    );
    const dead = i === 3 || i === 9 || i === 14;
    const lamp = i % 4 === 0 ? ALIEN_AMBER : ALIEN_LIGHT;
    quad(
      b,
      at(80.4, -0.9, i + 0.3),
      at(80.4, -0.9, i + 0.7),
      at(80.4, 0.9, i + 0.7),
      at(80.4, 0.9, i + 0.3),
      dead ? ALIEN_DEAD : lamp,
      !dead,
      true
    );
    // The top's plates (alternate shades), a dark ring before the cupola
    ring(top, 0, i, i % 2 ? ALIEN_HULL : ALIEN_HULL_LIGHT);
    if (!torn.has(i)) {
      ring(top, 1, i, i % 2 ? ALIEN_HULL_LIGHT : ALIEN_HULL);
    }
    ring(top, 2, i, ALIEN_HULL_DARK);
    // The cupola: its frame and portholes, its glass
    ring(cupola, 0, i, ALIEN_TRIM);
    const out = 0.25;
    const porthole = i % 2 ? ALIEN_AMBER : LIT_WARM;
    quad(
      b,
      at(23.5 + out, 18.6, i + 0.25),
      at(23.5 + out, 18.6, i + 0.75),
      at(20.5 + out, 22.4, i + 0.75),
      at(20.5 + out, 22.4, i + 0.25),
      i === 6 ? ALIEN_DEAD : porthole,
      i !== 6,
      true
    );
    ring(cupola, 1, i, ALIEN_GLASS);
    b.tri(at(10, 29, i), at(10, 29, i + 1), lay([0, 0, 30.5]), ALIEN_GLASS);
    // The underside, the engine ring glowing
    for (let k = 0; k + 1 < under.length; k++) {
      const plate = k % 2 ? ALIEN_TRIM : ALIEN_HULL_DARK;
      ring(under, k, i, k === 2 ? ALIEN_ENGINE : plate, k === 2);
    }
    b.tri(at(28, -12, i + 1), at(28, -12, i), lay([0, 0, -12.5]), ALIEN_TRIM);
  }
  // The torn plate: the hull's inside, sunk, its walls; the ribs across the hole
  const [ra, za] = top[1];
  const [rb, zb] = top[2];
  const deep = 4;
  const [i0, i1] = [11, 13];
  quad(
    b,
    at(ra, za - deep, i0),
    at(ra, za - deep, i1),
    at(rb, zb - deep, i1),
    at(rb, zb - deep, i0),
    ALIEN_INNER,
    false,
    true
  );
  for (const [p, q] of [
    [at(ra, za, i0), at(ra, za, i1)],
    [at(rb, zb, i1), at(rb, zb, i0)],
    [at(ra, za, i1), at(rb, zb, i1)],
    [at(rb, zb, i0), at(ra, za, i0)],
  ]) {
    const down = (v: Vec): Vec => [v[0], v[1] - deep * s, v[2] - deep * c];
    quad(b, p, q, down(q), down(p), ALIEN_INNER, false, true);
  }
  for (const i of [11.4, 12, 12.6]) {
    b.prism(at(ra + 1, za, i), at(rb - 1, zb, i), 0.7, 0.7, 3, ALIEN_RIB);
  }
  // A beacon on the cupola's top
  b.blob(lay([0, 0, 31.2]), 2.2, 1.6, ALIEN_LIGHT, 0.1, true);
  // The vanes swept back over the top (one snapped), their tips glowing
  const zTop = (r: number) => {
    for (let k = 0; k + 1 < top.length; k++) {
      const [r0, z0] = top[k];
      const [r1, z1] = top[k + 1];
      if (r <= r0 && r >= r1) {
        return z0 + ((z1 - z0) * (r0 - r)) / (r0 - r1);
      }
    }
    return top.at(-1)[1];
  };
  for (const [i, snapped] of [
    [9.5, false],
    [14.5, false],
    [4, true],
  ] as [number, boolean][]) {
    // (low on the hull: the kart drives over them)
    const tipR = snapped ? 64 : 78;
    const tipZ = zTop(tipR) + 2.5;
    const tip = at(tipR, tipZ, i);
    for (const side of [-0.06, 0.06]) {
      b.tri(
        at(46, zTop(46), i + side),
        at(70, zTop(70), i + side),
        tip,
        ALIEN_HULL_DARK,
        true
      );
    }
    b.tri(
      at(46, zTop(46), i - 0.06),
      at(46, zTop(46), i + 0.06),
      tip,
      ALIEN_TRIM,
      true
    );
    if (!snapped) {
      b.blob(tip, 1.4, 1.4, ALIEN_LIGHT, 0.1, true);
    }
  }
  // The sand pushed up before the sunk front: low heaps, the kart drives over them
  // onto the hull
  for (let k = 0; k < 9; k++) {
    const a = Math.PI * (0.22 + (0.56 * k) / 8);
    const r = 76 + (k % 3) * 4;
    b.blob(
      [Math.cos(a) * r, Math.sin(a) * r * c, -1],
      13 + (k % 2) * 5,
      2.5 + (k % 3),
      k % 2 ? SAND : SAND_DARK,
      0.2
    );
  }
}

/**
 * A jump of its own (`launchramp`, tools/hub/platforms.py LAUNCH_RAMPS): the gangway
 * that was on the alien ship, from the ground (its foot sunk in it, +y) up to its lip
 * (-y) on its trestles, between two rails studded with lights; the kart drives up it
 * and takes off (hub-platforms.ts PLATFORM_PROPS: its strips, its boost and launch;
 * its chevrons are the engine's). The kart drives under its high end, between its legs
 */
function launchRamp(b: LowPolyBuilder) {
  for (const strip of platformStrips("launchramp")) {
    platformPlate(b, strip, ALIEN_TRIM, ALIEN_HULL_DARK, ALIEN_LIGHT);
    const [ax, ay, az] = strip.a;
    const [bx, by, bz] = strip.b;
    for (const t of strip.launch ? [0.35, 0.92] : [0.45, 0.8]) {
      const y = ay + (by - ay) * t;
      const z = az + (bz - az) * t - 1;
      const x = ax + (bx - ax) * t;
      const out = strip.half + 1.2;
      // (a trestle: two legs spread a little, a beam under the plate, a brace)
      for (const side of [-1, 1]) {
        b.prism(
          [x + side * (out + z * 0.12), y, FOOTING_Z],
          [x + side * out, y, z],
          1.1,
          0.8,
          4,
          ALIEN_HULL_DARK
        );
      }
      b.prism(
        [x - out, y, z - 0.6],
        [x + out, y, z - 0.6],
        0.8,
        0.8,
        4,
        ALIEN_TRIM
      );
      if (z > 14) {
        b.prism(
          [x - out - z * 0.08, y, z * 0.3],
          [x + out, y, z - 1.5],
          0.5,
          0.5,
          4,
          ALIEN_TRIM
        );
      }
    }
  }
}

/**
 * A platform's strip as its model draws it (PLATFORM_PROPS, model units): its plate
 * from a to b (two-sided, its underside `under` below it), a rail along each rimmed
 * side (as wide as the rim: where the kart is stopped), a glowing stud on the rails
 * every `STUD` units (`lamp`: lit at night)
 */
function platformPlate(
  b: LowPolyBuilder,
  strip: PlatformStrip,
  plate: string,
  rail: string,
  lamp: string
) {
  const STUD = 11;
  const RAIL = 2.6;
  const THICK = 1;
  const [dx, dy] = [strip.b[0] - strip.a[0], strip.b[1] - strip.a[1]];
  const length = Math.hypot(dx, dy) || 1;
  // (to the left of a → b, seen from above)
  const [nx, ny] = [-dy / length, dx / length];
  const at = (t: number, side: number, dz: number): Vec => [
    strip.a[0] + dx * t + nx * side,
    strip.a[1] + dy * t + ny * side,
    strip.a[2] + (strip.b[2] - strip.a[2]) * t + dz,
  ];
  const { half } = strip;
  quad(
    b,
    at(0, half, 0),
    at(0, -half, 0),
    at(1, -half, 0),
    at(1, half, 0),
    plate,
    false,
    true
  );
  quad(
    b,
    at(0, half, -THICK),
    at(1, half, -THICK),
    at(1, -half, -THICK),
    at(0, -half, -THICK),
    rail,
    false,
    true
  );
  quad(
    b,
    at(0, half, -THICK),
    at(0, -half, -THICK),
    at(0, -half, 0),
    at(0, half, 0),
    rail,
    false,
    true
  );
  quad(
    b,
    at(1, -half, -THICK),
    at(1, half, -THICK),
    at(1, half, 0),
    at(1, -half, 0),
    rail,
    false,
    true
  );
  [1, -1].forEach((side, k) => {
    const rim = strip.rims?.[k] ?? 0;
    const [inner, outer] = [side * half, side * (half + Math.max(rim, 0.4))];
    const top = rim > 0 ? RAIL : 0;
    quad(
      b,
      at(0, outer, -THICK),
      at(1, outer, -THICK),
      at(1, outer, top),
      at(0, outer, top),
      rail,
      false,
      true
    );
    if (rim <= 0) {
      return;
    }
    quad(
      b,
      at(0, inner, 0),
      at(1, inner, 0),
      at(1, inner, top),
      at(0, inner, top),
      rail,
      false,
      true
    );
    quad(
      b,
      at(0, inner, top),
      at(1, inner, top),
      at(1, outer, top),
      at(0, outer, top),
      plate,
      false,
      true
    );
    const studs = Math.max(2, Math.round(length / STUD));
    for (let n = 0; n < studs; n++) {
      const t = (n + 0.5) / studs;
      const w = 1.6 / length;
      quad(
        b,
        at(t - w, inner, top + 0.25),
        at(t + w, inner, top + 0.25),
        at(t + w, outer, top + 0.25),
        at(t - w, outer, top + 0.25),
        lamp,
        true,
        true
      );
    }
  });
}

/**
 * ~16 × 12, ~8 high: a piece of the alien ship's hull stuck in the sand (a plate bent
 * along a glowing seam), a strut lying beside it, a glowing shard half buried; tinted
 * per instance (DETAIL_TINTS)
 */
function alienDebris(b: LowPolyBuilder) {
  const p: Vec[] = [
    [-6, -1, -1],
    [6, -1.5, -1],
    [6.5, 1.5, 5.5],
    [-5.5, 2, 6],
    [-4, 5.5, 8.5],
    [5, 5, 8],
  ];
  quad(b, p[0], p[1], p[2], p[3], ALIEN_HULL, false, true);
  quad(b, p[3], p[2], p[5], p[4], ALIEN_HULL_DARK, false, true);
  quad(
    b,
    [-5.5, 1.8, 6],
    [6.5, 1.3, 5.5],
    [6.5, 1.6, 6.4],
    [-5.5, 2.1, 6.9],
    ALIEN_LIGHT,
    true,
    true
  );
  b.prism([-3, -6, 0.6], [7, -3.5, 1.2], 0.7, 0.6, 4, ALIEN_TRIM);
  const tip: Vec = [-8.3, -3.5, 5.5];
  const base: Vec[] = [
    [-9.6, -4.6, -0.5],
    [-6.6, -4, -0.5],
    [-8, -2, -0.5],
  ];
  for (let k = 0; k < 3; k++) {
    b.tri(base[k], base[(k + 1) % 3], tip, ALIEN_LIGHT, true, true);
  }
}

/** A water lily's leaf: a flat disc (r) on the water at (x, y), notched toward a */
function lilyPad(
  b: LowPolyBuilder,
  x: number,
  y: number,
  r: number,
  a: number,
  color: string
) {
  const z = 0.35;
  const n = 7;
  for (let k = 0; k < n; k++) {
    // (the notch: the first slice left out)
    const a0 = a + 0.45 + (k / n) * (Math.PI * 2 - 0.45);
    const a1 = a + 0.45 + ((k + 1) / n) * (Math.PI * 2 - 0.45);
    b.tri(
      [x, y, z],
      [x + Math.cos(a0) * r, y + Math.sin(a0) * r, z],
      [x + Math.cos(a1) * r, y + Math.sin(a1) * r, z],
      color,
      true
    );
  }
}

/** A small brown mushroom on the ground (x, y), `h` high */
/** The swamp's trees: their bark, crown, hanging moss (swamp_glow.py) */
const SWAMP_BARK = "#5a4c3a";
const SWAMP_BARK_DARK = "#43382b";
const SWAMP_LEAVES = ["#4f6b34", "#5d7a3c", "#425b2c"];
const SWAMP_MOSS = "#9aa98a";
const SWAMP_MOSS_DARK = "#7c8b6e";
/** The glowing reeds' stems (their heads white: tinted per instance) */
const GLOWREED_STEM = "#3f5a32";
const GLOWREED_HEAD = "#ffffff";

/**
 * A mangrove / bald cypress: a flared trunk standing on arched aerial roots, a few
 * knees poking out of the mud around it, crooked branches holding flat, layered
 * crowns, Spanish moss hanging in strands from them (shivering in the wind: SWAY)
 */
function swampTree(b: LowPolyBuilder) {
  // The arched roots: from the trunk, out and down into the mud
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.3;
    const reach = 6.5 + (k % 3) * 0.8;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const top: Vec = [c * 1.4, sn * 1.4, 6 + (k % 2) * 1.5];
    const knee: Vec = [c * reach * 0.6, sn * reach * 0.6, 4.2];
    const foot: Vec = [c * reach, sn * reach, -1.5];
    b.prism(top, knee, 0.75, 0.55, 4, SWAMP_BARK_DARK);
    b.prism(knee, foot, 0.55, 0.4, 4, k % 2 ? SWAMP_BARK : SWAMP_BARK_DARK);
  }
  // The cypress knees
  for (const [x, y, h] of [
    [8.5, 3, 2.4],
    [-7, 6, 1.8],
    [2, -9, 2.1],
    [-6, -7.5, 1.5],
  ]) {
    b.prism([x, y, -0.5], [x, y, h], 0.8, 0.25, 5, SWAMP_BARK);
  }
  // The trunk: flared at its foot, leaning a little, in one tube (3f)
  roundTree(
    b,
    [
      {
        path: [
          [0, 0, 2],
          [0.3, 0.2, 9],
          [1, 0.6, 23],
        ],
        radii: [2.6, 1.7, 1.05],
        sides: 7,
        color: SWAMP_BARK,
      },
    ],
    []
  );
  // Crooked branches out to the crowns
  const crowns: [Vec, number, number][] = [
    [[1, 0.6, 26], 10, 3.4],
    [[7, 3, 22], 7, 2.6],
    [[-6, -2.5, 21], 7.5, 2.6],
    [[-1.5, 6, 18.5], 5.5, 2.2],
  ];
  for (const [c] of crowns.slice(1)) {
    b.prism(
      [0.6, 0.4, c[2] - 6],
      [c[0], c[1], c[2] - 0.5],
      0.75,
      0.4,
      4,
      SWAMP_BARK_DARK
    );
  }
  crowns.forEach(([c, r, h], k) => {
    // (barely rough, a corner on top: rounder for the drawn style's outlines, 3f)
    roundTree(
      b,
      [],
      [
        [c, r, h, SWAMP_LEAVES[k % 3]],
        [
          [c[0] + r * 0.3, c[1] - r * 0.2, c[2] + h * 0.5],
          r * 0.6,
          h * 0.7,
          SWAMP_LEAVES[(k + 1) % 3],
        ],
      ]
    );
  });
  // The Spanish moss: strands hanging from under the crowns
  crowns.forEach(([c, r, h], k) => {
    const strands = Math.round(r * 0.9);
    for (let i = 0; i < strands; i++) {
      const a = (i / strands) * Math.PI * 2 + k * 0.9;
      const d = r * (0.55 + (0.3 * ((i * 7 + k) % 3)) / 2);
      const x = c[0] + Math.cos(a) * d;
      const y = c[1] + Math.sin(a) * d;
      const z = c[2] - h * 0.45;
      const len = 4 + ((i * 5 + k * 3) % 4) * 1.4;
      const w = 0.7;
      const ox = -Math.sin(a) * w;
      const oy = Math.cos(a) * w;
      const color = (i + k) % 2 ? SWAMP_MOSS : SWAMP_MOSS_DARK;
      // (a ragged strand: wide at its top, tapering to a point, two-sided)
      b.tri(
        [x - ox, y - oy, z],
        [x + ox, y + oy, z],
        [x, y, z - len],
        color,
        true
      );
      b.tri(
        [x + oy * 0.6, y - ox * 0.6, z - len * 0.2],
        [x - oy * 0.6, y + ox * 0.6, z - len * 0.2],
        [x + ox * 0.3, y + oy * 0.3, z - len * 0.75],
        color === SWAMP_MOSS ? SWAMP_MOSS_DARK : SWAMP_MOSS,
        true
      );
    }
  });
}

/**
 * A clump of reeds whose heads glow (a cattail's spike, white: tinted per instance,
 * `hubTint`), a tiny glowing cap or two at their foot
 */
function glowReed(b: LowPolyBuilder) {
  for (const [x, y, h, lean] of [
    [0, 0, 11, 0.8],
    [1.6, 1.1, 8.5, 1.2],
    [-1.4, 1.5, 9.5, -1],
    [0.9, -1.6, 7, 0.9],
    [-1.8, -0.9, 6.5, -1.1],
    [2.4, -0.4, 5.5, 1.4],
  ]) {
    const tip: Vec = [x + lean, y + lean * 0.4, h];
    b.prism([x, y, -0.5], tip, 0.26, 0.13, 3, GLOWREED_STEM);
    // (its glowing head a little under the tip: a slim cattail, not a bulb)
    b.blob(
      [x + lean * 0.88, y + lean * 0.35, h * 0.88],
      0.27,
      0.6,
      GLOWREED_HEAD,
      0.1,
      true
    );
  }
  // (a few leaves arching out of the clump)
  for (const [a, len] of [
    [0.4, 6],
    [2.3, 5],
    [4.2, 5.5],
  ]) {
    const c = Math.cos(a);
    const sn = Math.sin(a);
    b.tri(
      [c * 0.4 - sn * 0.4, sn * 0.4 + c * 0.4, 0],
      [c * 0.4 + sn * 0.4, sn * 0.4 - c * 0.4, 0],
      [c * len, sn * len, len * 0.55],
      GLOWREED_STEM,
      true
    );
  }
  for (const [x, y, r] of [
    [2.6, 2, 1],
    [-2.4, -2.2, 0.8],
  ]) {
    glowMushroom(b, {
      x,
      y,
      height: r * 1.8,
      radius: r * 0.25,
      cap: r,
      capHeight: r * 0.6,
      lean: 0.2,
      roots: 0,
      segments: 6,
    });
  }
}

function smallMushroom(b: LowPolyBuilder, x: number, y: number, h: number) {
  b.prism([x, y, 0], [x, y, h], 0.22 * h, 0.18 * h, 4, MUSHROOM_STEM);
  b.blob([x, y, h], 0.65 * h, 0.35 * h, MUSHROOM_CAP, 0.1);
}

/**
 * A glowing mushroom: a leaning stem (roots spreading at its foot on the big ones), a
 * wide cap, glowing gills striped under it, its top glowing softer, a few bright
 * spots. The glowing parts are white: tinted per instance (`hubTint`)
 */
function glowMushroom(
  b: LowPolyBuilder,
  o: {
    x?: number;
    y?: number;
    height: number;
    radius: number;
    cap: number;
    capHeight: number;
    lean: number;
    roots: number;
    segments: number;
    /** Its stem's bands and sides (4 and 6) */
    stemSteps?: number;
    stemSides?: number;
  }
) {
  const x0 = o.x ?? 0;
  const y0 = o.y ?? 0;
  const steps = o.stemSteps ?? 4;
  const sides = o.stemSides ?? 6;
  // (the stem curves a little, sideways toward the lean)
  const stem: Vec[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    stem.push([
      x0 + Math.sin(t * Math.PI * 0.5) * o.lean,
      y0 + Math.sin(t * Math.PI) * o.lean * 0.35,
      -1.5 + (o.height + 1.5) * t,
    ]);
  }
  // (one tube with no lids, its top under the cap: no line round each band, 3f)
  const rings = stem.map((c, i) =>
    Array.from({ length: sides }, (_, k): Vec => {
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      const r = o.radius * (1.25 - (0.45 * i) / steps);
      return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]];
    })
  );
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides;
      quad(
        b,
        rings[i][k],
        rings[i][j],
        rings[i + 1][j],
        rings[i + 1][k],
        i % 2 ? GLOW_STEM : GLOW_STEM_DARK
      );
    }
  }
  for (let k = 0; k < o.roots; k++) {
    const a = (k / o.roots) * Math.PI * 2 + 0.7;
    b.prism(
      [x0 + Math.cos(a) * o.radius * 0.5, y0 + Math.sin(a) * o.radius * 0.5, 4],
      [x0 + Math.cos(a) * o.radius * 3, y0 + Math.sin(a) * o.radius * 3, -1],
      o.radius * 0.45,
      o.radius * 0.15,
      4,
      GLOW_STEM_DARK
    );
  }
  const top = stem[steps];
  const n = o.segments;
  const peak: Vec = [top[0], top[1], top[2] + o.capHeight];
  const ring: Vec[] = [];
  const rim: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const wave = 1 + 0.05 * Math.sin(a * 3 + o.cap);
    ring.push([
      top[0] + Math.cos(a) * o.cap * 0.62 * wave,
      top[1] + Math.sin(a) * o.cap * 0.62 * wave,
      top[2] + o.capHeight * 0.7,
    ]);
    rim.push([
      top[0] + Math.cos(a) * o.cap * wave,
      top[1] + Math.sin(a) * o.cap * wave,
      top[2] - o.capHeight * 0.1,
    ]);
  }
  const under: Vec = [top[0], top[1], top[2] - 0.4];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    b.tri(peak, ring[i], ring[j], GLOW_CAP, true, true);
    b.tri(ring[i], rim[i], rim[j], GLOW_CAP_EDGE, true, true);
    b.tri(ring[i], rim[j], ring[j], GLOW_CAP_EDGE, true, true);
    // The gills: striped, bright
    b.tri(under, rim[j], rim[i], i % 2 ? GLOW_GILL : GLOW_GILL_DIM, true, true);
  }
  if (o.cap > 8) {
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + 0.4;
      const d = o.cap * (0.3 + 0.12 * k);
      b.blob(
        [
          top[0] + Math.cos(a) * d,
          top[1] + Math.sin(a) * d,
          top[2] + o.capHeight * 0.75,
        ],
        o.cap * 0.07,
        o.cap * 0.03,
        GLOW_GILL,
        0.1,
        true
      );
    }
  }
}

function pine(b: LowPolyBuilder, o: Vec, snowy: boolean) {
  b.prism(o, [0, 0, 8], 1.6, 1.2, 5, BARK);
  const tiers: [number, number, number][] = [
    [6, 11, 12],
    [13, 8.5, 10],
    [19, 6, 9],
  ];
  for (const [z, radius, height] of tiers) {
    b.pyramid([0, 0, z], radius * 2, height, z * 0.3, snowy ? "#3d6e57" : PINE);
    b.pyramid(
      [0, 0, z + height * 0.45],
      radius * 1.2,
      height * 0.6,
      z,
      snowy ? SNOW : PINE_DARK
    );
  }
}

// ---- The buildings' helpers ----

type Side = "front" | "back" | "left" | "right";
const SIDES: Side[] = ["front", "back", "left", "right"];

/** Two triangles: a, b, c, d in turn */
function quad(
  b: LowPolyBuilder,
  p0: Vec,
  p1: Vec,
  p2: Vec,
  p3: Vec,
  color: string,
  bright = false,
  twoSided = false
) {
  b.tri(p0, p1, p2, color, twoSided, bright);
  b.tri(p0, p2, p3, color, twoSided, bright);
}

/** Two triangles turned to face away from `center` (a convex piece's face) */
function outQuad(
  b: LowPolyBuilder,
  p: readonly [Vec, Vec, Vec, Vec],
  center: Vec,
  color: string
) {
  const u = [0, 1, 2].map((i) => p[1][i] - p[0][i]);
  const v = [0, 1, 2].map((i) => p[2][i] - p[0][i]);
  const n = [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
  const m = [0, 1, 2].map(
    (i) => (p[0][i] + p[1][i] + p[2][i] + p[3][i]) / 4 - center[i]
  );
  if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] >= 0) {
    quad(b, p[0], p[1], p[2], p[3], color);
  } else {
    quad(b, p[3], p[2], p[1], p[0], color);
  }
}

/**
 * A palm tree (LowPolyBuilder's palm, redrawn for the drawn style's outlines, 3f): its
 * trunk bending away along +x in one tube of 8 sides (its faces 45° apart: no line
 * down it), in bands; seven fronds drooping all around, three coconuts
 */
function palmTree(b: LowPolyBuilder) {
  const lean = 7;
  const height = 26;
  const bands = 5;
  const sides = 8;
  const rings = Array.from({ length: bands + 1 }, (_, i) => {
    const t = i / bands;
    const r = 1.9 - 0.7 * t;
    const x = lean * t * t;
    return Array.from({ length: sides }, (_, k): Vec => {
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      return [x + Math.cos(a) * r, Math.sin(a) * r, height * t];
    });
  });
  for (let i = 0; i < bands; i++) {
    for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides;
      quad(
        b,
        rings[i][k],
        rings[i][j],
        rings[i + 1][j],
        rings[i + 1][k],
        i % 2 ? LOWPOLY_WOOD_DARK : LOWPOLY_WOOD
      );
    }
  }
  const top = rings[bands];
  for (let k = 1; k + 1 < sides; k++) {
    b.tri(top[0], top[k], top[k + 1], LOWPOLY_WOOD_DARK);
  }
  const crown: Vec = [lean, 0, height];
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + PALM_JITTER[i] * 0.4;
    palmFrond(
      b,
      crown,
      a,
      13 + PALM_JITTER[(i + 3) % fronds] * 4,
      4.2,
      i % 2 ? PALM_LEAF : PALM_LEAF_DARK
    );
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    ovoid(
      b,
      [lean + Math.cos(a) * 1.6, Math.sin(a) * 1.6, height - 1.2],
      1.1,
      1.1,
      1.1,
      "#6b4a24"
    );
  }
}

/** The rocks' and boulders' roughness (LowPolyBuilder.blob's: 0.28) */
const ROCK_ROUGHNESS = 0.1;

/** LowPolyBuilder's colors (palmTree, the fence), the fronds' little differences (0..1) */
const LOWPOLY_WOOD = "#8a5a2b";
const LOWPOLY_WOOD_DARK = "#5e3a1c";
const PALM_LEAF = "#3fae3a";
const PALM_LEAF_DARK = "#2a7d2c";
const PALM_JITTER = [0.62, 0.11, 0.84, 0.37, 0.95, 0.23, 0.58];

/** A palm's leaf: a strip going out from `top` and falling, wide in its middle */
function palmFrond(
  b: LowPolyBuilder,
  top: Vec,
  a: number,
  length: number,
  width: number,
  color: string
) {
  const steps = 4;
  const dir: Vec = [Math.cos(a), Math.sin(a), 0];
  const side: Vec = [-dir[1], dir[0], 0];
  const points: Vec[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const out = length * t;
    const drop = length * 0.55 * t * t - length * 0.12 * t;
    points.push([top[0] + dir[0] * out, top[1] + dir[1] * out, top[2] - drop]);
  }
  for (let i = 0; i < steps; i++) {
    const w0 = width * Math.sin((i / steps) * Math.PI) * 0.5 + 0.15;
    const w1 = width * Math.sin(((i + 1) / steps) * Math.PI) * 0.5 + 0.15;
    const a0 = points[i];
    const a1 = points[i + 1];
    const l0: Vec = [
      a0[0] + side[0] * w0,
      a0[1] + side[1] * w0,
      a0[2] - 0.3 * w0,
    ];
    const r0: Vec = [
      a0[0] - side[0] * w0,
      a0[1] - side[1] * w0,
      a0[2] - 0.3 * w0,
    ];
    const l1: Vec = [
      a1[0] + side[0] * w1,
      a1[1] + side[1] * w1,
      a1[2] - 0.3 * w1,
    ];
    const r1: Vec = [
      a1[0] - side[0] * w1,
      a1[1] - side[1] * w1,
      a1[2] - 0.3 * w1,
    ];
    // (a V: the spine above the edges, its fold as open at the tip as in the middle,
    // under the outlines' threshold)
    b.tri(a0, l0, l1, color, true);
    b.tri(a0, l1, a1, color, true);
    b.tri(a0, a1, r1, color, true);
    b.tri(a0, r1, r0, color, true);
  }
}

/**
 * Each farm animal's part (PropPart's mask and wanted bit) for its variant, farms.py's
 * 0 to 3: the part is shown where floor(variant / mask) is odd (wanted 1) or even
 * (wanted 0) — masks that are not powers of 2, so that each one picks one variant of
 * the four: the sheep (0.6, 0: 0, 1, 3, 5 → only 0 even), the brown cow (0.75, 1:
 * 0, 1, 2, 4 → only 1 odd), the black cow (1.5, 1: 0, 0, 1, 2), the pig (3, 1: 0, 0,
 * 0, 1). Their order is LIVESTOCK_MODELS'
 */
export const LIVESTOCK_PARTS: readonly (readonly [number, number])[] = [
  [0.6, 0],
  [0.75, 1],
  [1.5, 1],
  [3, 1],
];

/** The farm animals (MODELS' livestock), one part each (LIVESTOCK_PARTS) */
function livestockParts(b: LowPolyBuilder, part: PropPart) {
  LIVESTOCK_MODELS.forEach((model, k) => {
    const [mask, want] = LIVESTOCK_PARTS[k];
    part(mask, want, 0, () => dataModel(b, model));
  });
}

/**
 * A model given as data (a Blender export: its triangles' corners, each one's palette
 * index), its triangles added as the builder's own (their flat light, their colour)
 */
export function dataModel(b: LowPolyBuilder, model: DataModel) {
  const p = model.positions;
  for (let t = 0; t < model.colors.length; t++) {
    const k = t * 9;
    b.tri(
      [p[k], p[k + 1], p[k + 2]],
      [p[k + 3], p[k + 4], p[k + 5]],
      [p[k + 6], p[k + 7], p[k + 8]],
      model.palette[model.colors[t]]
    );
  }
}

/** The unit icosahedron's points (unnormalised) and faces (LowPolyBuilder.blob's) */
const ICO_T = (1 + Math.sqrt(5)) / 2;
const ICO_POINTS: readonly Vec[] = [
  [-1, ICO_T, 0],
  [1, ICO_T, 0],
  [-1, -ICO_T, 0],
  [1, -ICO_T, 0],
  [0, -1, ICO_T],
  [0, 1, ICO_T],
  [0, -1, -ICO_T],
  [0, 1, -ICO_T],
  [ICO_T, 0, -1],
  [ICO_T, 0, 1],
  [-ICO_T, 0, -1],
  [-ICO_T, 0, 1],
];
const ICO_FACES: readonly (readonly [number, number, number])[] = [
  [0, 11, 5],
  [0, 5, 1],
  [0, 1, 7],
  [0, 7, 10],
  [0, 10, 11],
  [1, 5, 9],
  [5, 11, 4],
  [11, 10, 2],
  [10, 7, 6],
  [7, 1, 8],
  [3, 9, 4],
  [3, 4, 2],
  [3, 2, 6],
  [3, 6, 8],
  [3, 8, 9],
  [4, 9, 5],
  [2, 4, 11],
  [6, 2, 10],
  [8, 6, 7],
  [9, 8, 1],
];

/**
 * A smooth egg of 20 faces (an icosahedron, not roughened as LowPolyBuilder.blob),
 * its radii along x, y and z: its faces ~42° apart, under the drawn style's outline
 * threshold (render/outline.ts OUTLINE_CREASE: a round shape, no line inside). Its
 * top faces in `top` (a back, a cap)
 */
function ovoid(
  b: LowPolyBuilder,
  c: Vec,
  rx: number,
  ry: number,
  rz: number,
  color: string,
  top = color
) {
  const n = Math.hypot(1, ICO_T);
  const v = ICO_POINTS.map(([x, y, z]): Vec => [
    c[0] + (x / n) * rx,
    c[1] + (y / n) * ry,
    c[2] + (z / n) * rz,
  ]);
  for (const [i, j, k] of ICO_FACES) {
    const up =
      (ICO_POINTS[i][2] + ICO_POINTS[j][2] + ICO_POINTS[k][2]) / (3 * n);
    b.tri(v[i], v[j], v[k], up > 0.6 ? top : color);
  }
}

/** A ball of a tree's crown (roundTree): its centre, radius, height and colour */
type LeafBall = readonly [Vec, number, number, string];

/** A tree's trunk (roundTree): its axis' points from its foot, its radius at each */
interface TrunkTube {
  path: readonly Vec[];
  radii: readonly number[];
  sides: number;
  color: string;
}

/** LowPolyBuilder's tree's colours (the oak) */
const OAK_WOOD = "#5e3a1c";
const OAK_LEAF = "#3fae3a";
const OAK_LEAF_DARK = "#2a7d2c";
/** The crowns' roughness (LowPolyBuilder.blob's: 0.28; the rocks': ROCK_ROUGHNESS) */
const CROWN_ROUGHNESS = 0.08;
/** Inside a ball's this share of its radius and height: inside its faces whatever
 * their roughness (an icosahedron's inner sphere: 0.79 of its corners') */
const BALL_INSIDE = 0.7;

/**
 * A broadleaf tree redrawn for the drawn style's outlines (3f, as the palm): its trunk
 * in one tube with no lid (its top in the crown; its faces' corners at most 45° apart:
 * no line down it), its crown in leafy balls barely rough (their faces under the
 * outlines' threshold, round) — what one hides of another (a ball's faces inside
 * another, the trunk's top inside the crown) left out: the triangles they cost
 * nothing to the eye pay for the rounder trunk
 */
function roundTree(
  b: LowPolyBuilder,
  trunks: readonly TrunkTube[],
  balls: readonly LeafBall[],
  roughness = CROWN_ROUGHNESS
) {
  const n = Math.hypot(1, ICO_T);
  const corners = balls.map(([c, radius, height], k) =>
    ICO_POINTS.map(([x, y, z], i): Vec => {
      // (a fixed little roughness per corner: the same tree each time)
      const noise =
        Math.sin((i + 1) * 12.9898 + (k + 1) * 78.233) * 43_758.5453;
      const f = 1 + ((noise - Math.floor(noise)) * 2 - 1) * roughness;
      return [
        c[0] + (x / n) * radius * f,
        c[1] + (y / n) * radius * f,
        c[2] + (z / n) * height * f,
      ];
    })
  );
  const inside = (p: Vec, skip: number) =>
    balls.some(([c, radius, height], k) => {
      if (k === skip) {
        return false;
      }
      const r = radius * BALL_INSIDE;
      const h = height * BALL_INSIDE;
      return (
        ((p[0] - c[0]) / r) ** 2 +
          ((p[1] - c[1]) / r) ** 2 +
          ((p[2] - c[2]) / h) ** 2 <
        1
      );
    });
  const hidden = (skip: number, ...points: Vec[]) =>
    points.every((p) => inside(p, skip));
  for (const { path, radii, sides, color } of trunks) {
    const rings = path.map((c, i) =>
      Array.from({ length: sides }, (_, k): Vec => {
        const a = ((k + 0.5) / sides) * Math.PI * 2;
        return [
          c[0] + Math.cos(a) * radii[i],
          c[1] + Math.sin(a) * radii[i],
          c[2],
        ];
      })
    );
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let k = 0; k < sides; k++) {
        const j = (k + 1) % sides;
        const [p0, p1, p2, p3] = [
          rings[i][k],
          rings[i][j],
          rings[i + 1][j],
          rings[i + 1][k],
        ];
        if (!hidden(-1, p0, p1, p2)) {
          b.tri(p0, p1, p2, color);
        }
        if (!hidden(-1, p0, p2, p3)) {
          b.tri(p0, p2, p3, color);
        }
      }
    }
  }
  balls.forEach(([, , , color], k) => {
    const v = corners[k];
    for (const [i, j, l] of ICO_FACES) {
      if (!hidden(k, v[i], v[j], v[l])) {
        b.tri(v[i], v[j], v[l], color);
      }
    }
  });
}

/**
 * A flat rectangle laid on a wall of a box (half-extents hx, hy, centred on the
 * origin), `out` in front of it: centred at u along the wall, w wide, from z0 to z1.
 * Front: +y, back: -y, right: +x, left: -x
 */
function panel(
  b: LowPolyBuilder,
  hx: number,
  hy: number,
  side: Side,
  u: number,
  w: number,
  z0: number,
  z1: number,
  color: string,
  bright = false,
  out = 0.25
) {
  const a = u - w / 2;
  const c = u + w / 2;
  switch (side) {
    case "front": {
      const y = hy + out;
      quad(b, [a, y, z0], [c, y, z0], [c, y, z1], [a, y, z1], color, bright);
      break;
    }
    case "back": {
      const y = -hy - out;
      quad(b, [c, y, z0], [a, y, z0], [a, y, z1], [c, y, z1], color, bright);
      break;
    }
    case "right": {
      const x = hx + out;
      quad(b, [x, c, z0], [x, a, z0], [x, a, z1], [x, c, z1], color, bright);
      break;
    }
    case "left": {
      const x = -hx - out;
      quad(b, [x, a, z0], [x, c, z0], [x, c, z1], [x, a, z1], color, bright);
      break;
    }
  }
}

/** The windows lit at night of the model being built: [first vertex, end, id] */
let lampMarks: [number, number, number][] = [];

/**
 * A window lit at night (hub-light.ts LAMP): drawn by `draw` in its day color; at dusk
 * it lights up (or not) at its own moment, its id telling it from its prop's others
 */
function lamp(b: LowPolyBuilder, id: number, draw: () => void) {
  const from = b.vertexCount;
  draw();
  lampMarks.push([from, b.vertexCount, id % LAMP_IDS]);
}

/** panel() as a window lit at night (lamp(), its id) */
function lampPanel(
  b: LowPolyBuilder,
  id: number,
  hx: number,
  hy: number,
  side: Side,
  u: number,
  w: number,
  z0: number,
  z1: number,
  color: string,
  out = 0.25
) {
  lamp(b, id, () => panel(b, hx, hy, side, u, w, z0, z1, color, false, out));
}

/** A band around the four walls of a box (half-extents hx, hy), from z0 to z1 */
function band(
  b: LowPolyBuilder,
  hx: number,
  hy: number,
  z0: number,
  z1: number,
  color: string,
  out = 0.25
) {
  for (const side of SIDES) {
    const w = 2 * ((side === "front" || side === "back" ? hx : hy) + out);
    panel(b, hx, hy, side, 0, w, z0, z1, color, false, out);
  }
}

/** Maps (across, along, z): the ridge along x, or along y */
function ridgeAxis(alongY: boolean) {
  return (across: number, along: number, z: number): Vec =>
    alongY ? [across, along, z] : [along, across, z];
}

/**
 * A roof from its profile across the ridge ((across, z) points, eave to eave),
 * running from -length to length along the ridge (x, or y)
 */
function roof(
  b: LowPolyBuilder,
  profile: [number, number][],
  length: number,
  color: string,
  alongY = false
) {
  const p = ridgeAxis(alongY);
  for (let i = 0; i + 1 < profile.length; i++) {
    const [a0, z0] = profile[i];
    const [a1, z1] = profile[i + 1];
    quad(
      b,
      p(a0, -length, z0),
      p(a0, length, z0),
      p(a1, length, z1),
      p(a1, -length, z1),
      color,
      false,
      true
    );
  }
}

/** The gables closing a roof's two ends (a convex profile), at ±at along the ridge */
function ends(
  b: LowPolyBuilder,
  profile: [number, number][],
  at: number,
  color: string,
  alongY = false
) {
  const p = ridgeAxis(alongY);
  for (const k of [-at, at]) {
    for (let i = 1; i + 1 < profile.length; i++) {
      b.tri(
        p(profile[0][0], k, profile[0][1]),
        p(profile[i][0], k, profile[i][1]),
        p(profile[i + 1][0], k, profile[i + 1][1]),
        color
      );
    }
  }
}

/** A thin strip from a to b, in the plane y = constant (a door's cross) */
function diagonal(
  b: LowPolyBuilder,
  a: Vec,
  c: Vec,
  width: number,
  color: string
) {
  const length = Math.hypot(c[0] - a[0], c[2] - a[2]);
  const nx = (-(c[2] - a[2]) / length) * (width / 2);
  const nz = ((c[0] - a[0]) / length) * (width / 2);
  quad(
    b,
    [a[0] + nx, a[1], a[2] + nz],
    [c[0] + nx, c[1], c[2] + nz],
    [c[0] - nx, c[1], c[2] - nz],
    [a[0] - nx, a[1], a[2] - nz],
    color
  );
}

/**
 * An upright column around the origin, a face (not an edge, as the builder's prism)
 * towards +y: its radius from r0 (z0) to r1 (z1), its top closed
 */
function column(
  b: LowPolyBuilder,
  z0: number,
  z1: number,
  r0: number,
  r1: number,
  sides: number,
  color: string,
  topColor = color,
  bright = false
) {
  const ring = (z: number, r: number): Vec[] =>
    Array.from({ length: sides }, (_, i) => {
      const a = Math.PI / 2 + ((i + 0.5) / sides) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    });
  const bottom = ring(z0, r0);
  const top = ring(z1, r1);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    quad(b, bottom[i], bottom[j], top[j], top[i], color, bright);
  }
  for (let i = 1; i + 1 < sides; i++) {
    b.tri(top[0], top[i], top[i + 1], topColor, false, bright);
  }
}

/**
 * A striped awning on the front wall (y = wall), from x0 to x1: from z top at the
 * wall down to z low, `depth` out
 */
function awning(
  b: LowPolyBuilder,
  x0: number,
  x1: number,
  wall: number,
  top: number,
  depth: number,
  low: number,
  stripes: number,
  color: string,
  other: string
) {
  for (let i = 0; i < stripes; i++) {
    const a = x0 + ((x1 - x0) * i) / stripes;
    const c = x0 + ((x1 - x0) * (i + 1)) / stripes;
    const tint = i % 2 ? other : color;
    quad(
      b,
      [a, wall + 0.2, top],
      [c, wall + 0.2, top],
      [c, wall + depth, low],
      [a, wall + depth, low],
      tint,
      false,
      true
    );
    // (its hanging edge)
    quad(
      b,
      [a, wall + depth, low],
      [c, wall + depth, low],
      [c, wall + depth, low - 1.2],
      [a, wall + depth, low - 1.2],
      tint,
      false,
      true
    );
  }
}

/** A house, 15 × 12, ~24 high: its ridge along x, the door and windows on the front */
function house(
  b: LowPolyBuilder,
  colors: {
    walls: string;
    roof: string;
    ridge: string;
    door: string;
    shutters: string;
  }
) {
  const [hx, hy, eave, top] = [15, 12, 13, 24];
  b.box([0, 0, FOOTING_Z], hx * 2, hy * 2, eave - FOOTING_Z, 0, colors.walls);
  // The roof, a little over the walls; its gables, its ridge; a chimney
  const ey = 13.6;
  const ez = eave - 0.8;
  roof(
    b,
    [
      [-ey, ez],
      [0, top],
      [ey, ez],
    ],
    hx + 1.2,
    colors.roof
  );
  ends(
    b,
    [
      [-hy, eave],
      [0, top - 0.8],
      [hy, eave],
    ],
    hx,
    colors.walls
  );
  b.prism([-hx - 1.2, 0, top], [hx + 1.2, 0, top], 0.7, 0.7, 4, colors.ridge);
  b.box([8, -5, 15], 3, 3, 12, 0, "#9a5a46");
  // The door, its step; the windows, their shutters
  panel(b, hx, hy, "front", 0, 4.4, -1, 8.5, colors.door);
  b.box([0, 12.9, -3], 6, 1.8, 3.6, 0, "#a5a093");
  for (const u of [-8.5, 8.5]) {
    lampPanel(b, u < 0 ? 0 : 1, hx, hy, "front", u, 4, 4.5, 9.5, WINDOW_BLUE);
    panel(
      b,
      hx,
      hy,
      "front",
      u - 3,
      1.6,
      4.5,
      9.5,
      colors.shutters,
      false,
      0.3
    );
    panel(
      b,
      hx,
      hy,
      "front",
      u + 3,
      1.6,
      4.5,
      9.5,
      colors.shutters,
      false,
      0.3
    );
    lampPanel(b, u < 0 ? 2 : 3, hx, hy, "back", u, 4, 4.5, 9.5, WINDOW_BLUE);
  }
  lampPanel(b, 4, hx, hy, "left", 0, 4, 4.5, 9.5, WINDOW_BLUE);
  lampPanel(b, 5, hx, hy, "right", 0, 4, 4.5, 9.5, WINDOW_BLUE);
}

// ---- The indoor races' buildings at their sites (race_buildings.py) ----

const FACTORY_WALL = "#7d8a96";
const FACTORY_WALL_DARK = "#5f6b77";
const FACTORY_ROOF = "#4a525c";
const FACTORY_LIGHT = "#ffc46a";
const ROBOT_ORANGE = "#f08a24";
const ROBOT_JOINT = "#3a3f46";
const ROBOT_EYE = "#7ae8ff";
const HAZARD_YELLOW = "#f2c230";
const HAZARD_BLACK = "#22242a";
const LAB_CONCRETE = "#a9aba3";
const LAB_CONCRETE_DARK = "#83857e";
const LAB_GREEN = "#6dff9a";
const LAB_LIQUID = "#3ee86a";
const BASE_WHITE = "#e4e6ea";
const BASE_GREY = "#a9b0ba";
const BASE_LIGHT = "#8fe0ff";
const GANTRY_RED = "#c8402f";
const ROCKET_WHITE = "#f2f2ee";
const ROCKET_BLACK = "#2a2d33";
const PALACE_WALL = "#efe3c8";
const PALACE_TRIM = "#fbf6ea";
const PALACE_ROOF = "#4f5d78";
const PALACE_GOLD = "#e0b44a";
const CARPET = "#c4223a";
const SEARCHLIGHT = "#fff3c8";

/** A box standing on o (not turned), all its faces glowing at night (bright) */
function glowBox(
  b: LowPolyBuilder,
  o: Vec,
  sx: number,
  sy: number,
  sz: number,
  color: string
) {
  const [x0, x1] = [o[0] - sx / 2, o[0] + sx / 2];
  const [y0, y1] = [o[1] - sy / 2, o[1] + sy / 2];
  const [z0, z1] = [o[2], o[2] + sz];
  quad(b, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, true);
  quad(b, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, true);
  quad(b, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], color, true);
  quad(b, [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], color, true);
  quad(b, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], color, true);
}

/** An upright drum at (x, y): its radius from r0 (z0) to r1 (z1), its top closed */
function drum(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z0: number,
  z1: number,
  r0: number,
  r1: number,
  sides: number,
  color: string,
  topColor = color,
  bright = false
) {
  const ring = (z: number, r: number): Vec[] =>
    Array.from({ length: sides }, (_, i) => {
      const a = Math.PI / 2 + ((i + 0.5) / sides) * Math.PI * 2;
      return [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
    });
  const bottom = ring(z0, r0);
  const top = ring(z1, r1);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    quad(b, bottom[i], bottom[j], top[j], top[i], color, bright);
  }
  for (let i = 1; i + 1 < sides; i++) {
    b.tri(top[0], top[i], top[i + 1], topColor, false, bright);
  }
}

/** A dome at (x, y) on z, radius r, in `bands` rings of drums */
function dome(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  bands: number,
  color: string
) {
  for (let k = 0; k < bands; k++) {
    const a0 = (k / bands) * (Math.PI / 2);
    const a1 = ((k + 1) / bands) * (Math.PI / 2);
    drum(
      b,
      x,
      y,
      z + Math.sin(a0) * r,
      z + Math.sin(a1) * r,
      Math.cos(a0) * r,
      Math.max(0.01, Math.cos(a1) * r),
      12,
      color
    );
  }
}

/** A danger sign on the front wall (y = wall): a yellow diamond, its black mark */
function dangerSign(
  b: LowPolyBuilder,
  x: number,
  wall: number,
  z: number,
  s: number
) {
  const y = wall + 0.3;
  quad(
    b,
    [x, y, z - s],
    [x + s, y, z],
    [x, y, z + s],
    [x - s, y, z],
    HAZARD_YELLOW
  );
  quad(
    b,
    [x, y + 0.1, z - s * 0.8],
    [x + s * 0.8, y + 0.1, z],
    [x, y + 0.1, z + s * 0.8],
    [x - s * 0.8, y + 0.1, z],
    HAZARD_YELLOW
  );
  b.tri(
    [x - s * 0.35, y + 0.2, z - s * 0.3],
    [x + s * 0.35, y + 0.2, z - s * 0.3],
    [x, y + 0.2, z + s * 0.4],
    HAZARD_BLACK
  );
}

/** Yellow and black hazard stripes round a door on the front wall (y = wall) */
function hazardFrame(
  b: LowPolyBuilder,
  wall: number,
  half: number,
  height: number
) {
  const y = wall + 0.35;
  const stripes = 8;
  for (let k = 0; k < stripes; k++) {
    const color = k % 2 ? HAZARD_BLACK : HAZARD_YELLOW;
    const z0 = (height * k) / stripes;
    const z1 = (height * (k + 1)) / stripes;
    for (const side of [-1, 1]) {
      const x = side * (half + 0.9);
      quad(
        b,
        [x - 0.9, y, z0],
        [x + 0.9, y, z0],
        [x + 0.9, y, z1],
        [x - 0.9, y, z1],
        color
      );
    }
    const x0 = -half - 1.8 + ((2 * half + 3.6) * k) / stripes;
    const x1 = -half - 1.8 + ((2 * half + 3.6) * (k + 1)) / stripes;
    quad(
      b,
      [x0, y, height],
      [x1, y, height],
      [x1, y, height + 1.8],
      [x0, y, height + 1.8],
      color
    );
  }
}

/**
 * Half 48 x 30, ~66 high: a robot factory, its hall of ribbed steel walls under a
 * sawtooth roof (its glazed faces toward the front, lit at night), a great rolling door
 * in hazard stripes and a lit sign over it at the front (+y), two brick chimneys at the
 * back (red lights on top), a giant orange industrial robot (swivel base, jointed
 * arm, gripper) on its plinth on the roof, a loading dock and pipes on its side
 */
function factory(b: LowPolyBuilder) {
  const [hx, hy, wall] = [46, 28, 20];
  b.box([0, 0, 0], hx * 2 + 2, hy * 2 + 2, 2, 0, CONCRETE);
  b.box([0, 0, 0], hx * 2, hy * 2, wall, 0, FACTORY_WALL);
  band(b, hx, hy, 2, 4.5, FACTORY_WALL_DARK);
  band(b, hx, hy, wall - 1.2, wall, FACTORY_WALL_DARK);
  // Ribs up the long walls, a lit row of windows (not over the door)
  for (let x = -hx + 4; x < hx; x += 8) {
    for (const side of ["front", "back"] as Side[]) {
      if (side === "front" && Math.abs(x) < 17) {
        continue;
      }
      panel(b, hx, hy, side, x, 1, 4.5, wall - 1.2, FACTORY_WALL_DARK);
      panel(b, hx, hy, side, x + 4, 4.6, 12, 15.5, FACTORY_LIGHT, true);
    }
  }
  for (let y = -hy + 7; y < hy; y += 14) {
    panel(b, hx, hy, "left", y, 8, 12, 15.5, FACTORY_LIGHT, true);
    panel(b, hx, hy, "right", y, 8, 12, 15.5, FACTORY_LIGHT, true);
  }
  // The sawtooth roof: four sheds, each sloping down to the back, its glazed face
  // (lit) upright toward the front
  const teeth = 4;
  const top = wall + 9;
  for (let k = 0; k < teeth; k++) {
    const y0 = -hy + (2 * hy * k) / teeth;
    const y1 = -hy + (2 * hy * (k + 1)) / teeth;
    quad(
      b,
      [-hx, y0, wall],
      [hx, y0, wall],
      [hx, y1, top],
      [-hx, y1, top],
      FACTORY_ROOF
    );
    quad(
      b,
      [-hx, y1, wall],
      [hx, y1, wall],
      [hx, y1, top],
      [-hx, y1, top],
      FACTORY_LIGHT,
      true
    );
    // (the glazing's mullions)
    for (let x = -hx + 6; x < hx; x += 6) {
      quad(
        b,
        [x - 0.4, y1 + 0.15, wall],
        [x + 0.4, y1 + 0.15, wall],
        [x + 0.4, y1 + 0.15, top],
        [x - 0.4, y1 + 0.15, top],
        ROBOT_JOINT
      );
    }
    for (const x of [-hx, hx]) {
      b.tri([x, y0, wall], [x, y1, wall], [x, y1, top], FACTORY_WALL_DARK);
    }
  }
  // The rolling door, its slats, its hazard frame; the lit sign over it
  panel(b, hx, hy, "front", 0, 24, 0, 15, ROBOT_JOINT, false, 0.3);
  for (let z = 1.5; z < 15; z += 2) {
    panel(
      b,
      hx,
      hy,
      "front",
      0,
      23.6,
      z,
      z + 0.5,
      FACTORY_WALL_DARK,
      false,
      0.4
    );
  }
  hazardFrame(b, hy, 12, 15);
  b.box([0, hy + 0.8, 17.4], 26, 1.6, 2.4, 0, ROBOT_JOINT);
  panel(b, 13, hy + 0.8, "front", 0, 24, 17.8, 19.4, ROBOT_ORANGE, true, 0.2);
  // Two brick chimneys at the back, banded, their red lights
  for (const [x, zt] of [
    [-30, 62],
    [-16, 54],
  ]) {
    b.prism([x, -18, 0], [x, -18, zt], 4.2, 3.2, 8, BRICK, BRICK_DARK);
    for (const z of [zt - 8, zt - 3]) {
      b.prism([x, -18, z], [x, -18, z + 1.6], 3.6, 3.6, 8, TRIM);
    }
    b.blob([x, -18, zt + 0.8], 0.9, 0.9, LAMP_RED, 0.05, true);
  }
  // The giant robot arm on its plinth over the roof: an industrial robot, squat
  // and orange (a round swivel base, its shoulder, upper arm, elbow, forearm, wrist
  // and gripper), reaching out to the front
  const [ax, ay] = [24, -4];
  b.box([ax, ay, wall], 14, 14, top - wall + 3, 0, FACTORY_WALL_DARK);
  const base = top + 3;
  drum(b, ax, ay, base, base + 1.6, 6.6, 6.2, 12, ROBOT_JOINT);
  drum(b, ax, ay, base + 1.6, base + 2.2, 6.2, 6.2, 12, HAZARD_YELLOW);
  drum(b, ax, ay, base + 2.2, base + 5, 5.6, 5, 12, ROBOT_ORANGE);
  // (the shoulder's housing on the turret, its joint across)
  b.box([ax, ay - 0.5, base + 5], 7.5, 7, 4.5, 0, ROBOT_ORANGE);
  const shoulder: Vec = [ax, ay, base + 8.5];
  const elbow: Vec = [ax, ay + 6, base + 21];
  const wrist: Vec = [ax, ay + 16, base + 18];
  const across = (c: Vec, half: number, r: number, color: string) =>
    b.prism(
      [c[0] - half, c[1], c[2]],
      [c[0] + half, c[1], c[2]],
      r,
      r,
      10,
      color
    );
  across(shoulder, 4.6, 2.9, ROBOT_JOINT);
  // (the upper arm, thick and boxy, a counterweight behind the shoulder)
  b.prism(shoulder, elbow, 2.7, 2.2, 4, ROBOT_ORANGE);
  b.box([ax, ay - 4.2, base + 6.5], 5, 3, 4, 0, ROBOT_JOINT);
  across(elbow, 3.4, 2.3, ROBOT_JOINT);
  // (the forearm from a stub behind the elbow out to the wrist)
  b.prism(
    [elbow[0], elbow[1] - 2.5, elbow[2] + 0.75],
    wrist,
    2,
    1.4,
    4,
    ROBOT_ORANGE
  );
  across(wrist, 1.8, 1.4, ROBOT_JOINT);
  // (the wrist's flange turned down, the gripper's palm and its two jaws)
  b.prism(wrist, [wrist[0], wrist[1], wrist[2] - 3], 1.3, 1.3, 8, ROBOT_JOINT);
  b.box([wrist[0], wrist[1], wrist[2] - 4], 5, 2, 1, 0, ROBOT_ORANGE);
  for (const side of [-1, 1]) {
    const x = wrist[0] + side * 2;
    b.box([x, wrist[1], wrist[2] - 7.5], 0.8, 1.6, 3.5, 0, ROBOT_JOINT);
    b.box(
      [x - side * 0.7, wrist[1], wrist[2] - 7.5],
      0.8,
      1.6,
      0.8,
      0,
      ROBOT_JOINT
    );
  }
  b.blob([wrist[0], wrist[1] + 1.6, wrist[2]], 0.7, 0.7, ROBOT_EYE, 0.05, true);
  // The loading dock and its pipes on the left side
  b.box([-hx - 0.5, 10, 0], 3, 18, 5, 0, CONCRETE);
  for (const z of [7, 9.5]) {
    b.prism(
      [-hx - 1.2, -hy + 2, z],
      [-hx - 1.2, hy - 2, z],
      0.7,
      0.7,
      6,
      STEEL
    );
  }
}

/**
 * Half 46 x 26, ~32 high: a toxic lab, a squat concrete block (slit windows lit green,
 * a blast door in hazard stripes under a green light, danger signs) at the front (+y),
 * vents and a stack on its roof, two glowing green tanks on its right (steel rings,
 * domed caps), pipes from the tanks into the lab and along the roof, a green beacon,
 * barrels by the door
 */
function toxicLab(b: LowPolyBuilder) {
  const [cx, hx, hy, wall] = [-12, 30, 22, 18];
  b.box([0, 0, 0], 92, 52, 1.5, 0, LAB_CONCRETE_DARK);
  b.box([cx, 0, 0], hx * 2, hy * 2, wall, 0, LAB_CONCRETE);
  // (its bands, the slits: panels on a box centred at cx)
  const at = (
    side: Side,
    u: number,
    w: number,
    z0: number,
    z1: number,
    color: string,
    bright = false,
    out = 0.25
  ) => {
    const a = u - w / 2;
    const c = u + w / 2;
    const p = (x: number, y: number, z: number): Vec => [x + cx, y, z];
    if (side === "front") {
      quad(
        b,
        p(a, hy + out, z0),
        p(c, hy + out, z0),
        p(c, hy + out, z1),
        p(a, hy + out, z1),
        color,
        bright
      );
    } else if (side === "back") {
      quad(
        b,
        p(a, -hy - out, z0),
        p(c, -hy - out, z0),
        p(c, -hy - out, z1),
        p(a, -hy - out, z1),
        color,
        bright
      );
    } else {
      const x = side === "right" ? hx + out : -hx - out;
      quad(
        b,
        p(x, a, z0),
        p(x, c, z0),
        p(x, c, z1),
        p(x, a, z1),
        color,
        bright
      );
    }
  };
  for (const side of SIDES) {
    const half = side === "front" || side === "back" ? hx : hy;
    at(side, 0, half * 2 + 0.5, 0, 2.5, LAB_CONCRETE_DARK);
    at(side, 0, half * 2 + 0.5, wall - 2, wall, LAB_CONCRETE_DARK);
    for (let u = -half + 5; u < half - 2; u += 8) {
      if (side === "front" && Math.abs(u) < 9) {
        continue;
      }
      at(side, u, 4.5, 10, 12, LAB_GREEN, true, 0.3);
    }
  }
  // The blast door, its stripes, the green light over it; danger signs beside it
  at("front", 0, 12, 0, 11, ROBOT_JOINT, false, 0.3);
  at("front", 0, 0.5, 0, 11, HAZARD_BLACK, false, 0.4);
  b.box([cx, hy + 1.4, 13], 10, 2.8, 1, 0, LAB_CONCRETE_DARK);
  glowBox(b, [cx, hy + 1.6, 12.2], 8, 1.4, 0.8, LAB_GREEN);
  for (const side of [-1, 1]) {
    b.box([cx + side * 7.4, hy + 0.4, 0], 1.6, 0.8, 11, 0, HAZARD_YELLOW);
    for (let z = 1; z < 11; z += 2.5) {
      b.box([cx + side * 7.4, hy + 0.5, z], 1.7, 0.9, 1.1, 0, HAZARD_BLACK);
    }
  }
  dangerSign(b, cx - 14, hy, 8, 2.6);
  dangerSign(b, cx + 14, hy, 8, 2.6);
  // The roof: vents, the stack, the beacon
  for (const x of [cx - 18, cx - 6, cx + 6]) {
    b.box([x, -8, wall], 6, 6, 3, 0, LAB_CONCRETE_DARK);
    b.box([x, -8, wall + 3], 7, 7, 0.8, 0, STEEL_DARK);
  }
  b.prism([cx + 16, -12, wall], [cx + 16, -12, wall + 14], 2.6, 2.2, 8, STEEL);
  b.prism(
    [cx + 16, -12, wall + 11],
    [cx + 16, -12, wall + 12.4],
    2.5,
    2.5,
    8,
    HAZARD_YELLOW
  );
  b.blob([cx - 22, 14, wall + 1.6], 1.4, 1.4, LAB_GREEN, 0.05, true);
  // Two tanks of glowing green liquid on the right, their rings and caps
  for (const ty of [-11, 11]) {
    const tx = 33;
    drum(b, tx, ty, 0, 3, 9, 9, 12, STEEL_DARK);
    drum(b, tx, ty, 3, 21, 8, 8, 12, LAB_LIQUID, LAB_LIQUID, true);
    for (const z of [8, 14]) {
      drum(b, tx, ty, z, z + 1, 8.4, 8.4, 12, STEEL);
    }
    drum(b, tx, ty, 21, 23, 8.6, 8.6, 12, STEEL);
    dome(b, tx, ty, 23, 7.6, 3, STEEL_DARK);
    // (their pipes into the lab's wall, a ladder up their side)
    b.prism([tx - 8, ty, 16], [cx + hx, ty * 0.6, 16], 1.1, 1.1, 6, STEEL);
    b.prism(
      [tx - 8, ty, 6],
      [cx + hx, ty * 0.6, 6],
      0.8,
      0.8,
      6,
      HAZARD_YELLOW
    );
    b.prism(
      [tx + 8.3, ty - 1, 0],
      [tx + 8.3, ty - 1, 23],
      0.3,
      0.3,
      3,
      STEEL_DARK
    );
    b.prism(
      [tx + 8.3, ty + 1, 0],
      [tx + 8.3, ty + 1, 23],
      0.3,
      0.3,
      3,
      STEEL_DARK
    );
  }
  b.prism([33, -11, 26], [33, 11, 26], 1, 1, 6, STEEL);
  b.prism([33, 0, 26], [cx + hx - 2, 0, wall + 2], 1, 1, 6, STEEL);
  b.prism([cx + hx - 2, 0, wall + 2], [cx - 20, 0, wall + 2], 1, 1, 6, STEEL);
  // Barrels by the door
  for (const [x, y] of [
    [cx + 20, hy + 1.9],
    [cx + 23.6, hy + 1.9],
    [cx + 27.2, hy + 1.9],
  ]) {
    drum(b, x, y, 1.5, 6, 1.6, 1.6, 8, HAZARD_YELLOW, LAB_LIQUID);
  }
}

/**
 * Half 44 x 20 (two pads at plus and minus 26 along x), ~78 high: the launch base the
 * orbital station is reached from: on the left a white control building (a lit window
 * band, its door and sign at the front, +y) under a dome, a dish antenna on its roof;
 * on the right a rocket on its pad (its flame trench, lights at the corners) by its red
 * gantry, its arms reaching the rocket, a red light on top
 */
function launchBase(b: LowPolyBuilder) {
  // The control building
  const [bx, wall] = [-26, 11];
  b.box([bx, 0, 0], 36, 38, 1.2, 0, BASE_GREY);
  b.box([bx, 0, 0], 32, 34, wall, 0, BASE_WHITE);
  b.box([bx, 0, wall], 33, 35, 1, 0, BASE_GREY);
  for (const [sx, sy] of [
    [0, 17.3],
    [0, -17.3],
  ]) {
    glowBox(b, [bx + sx, sy, 6], 30, 0.5, 2.6, BASE_LIGHT);
  }
  for (const sx of [-16.3, 16.3]) {
    glowBox(b, [bx + sx, 0, 6], 0.5, 32, 2.6, BASE_LIGHT);
  }
  // (the door, its canopy and lit sign)
  b.box([bx + 4, 17.2, 0], 7, 0.8, 5.5, 0, BASE_GREY);
  b.box([bx + 4, 18.6, 5.6], 10, 3.6, 0.8, 0, BASE_GREY);
  glowBox(b, [bx + 4, 17.4, 9.4], 9, 0.6, 1.3, BASE_LIGHT);
  dome(b, bx - 2, -2, wall + 1, 11, 4, BASE_WHITE);
  drum(b, bx - 2, -2, wall + 1, wall + 1.6, 11.6, 11.6, 12, BASE_GREY);
  // (the dome's slit, lit)
  quad(
    b,
    [bx - 3, 9.4, wall + 3],
    [bx - 1, 9.4, wall + 3],
    [bx - 1, 2, wall + 11.4],
    [bx - 3, 2, wall + 11.4],
    BASE_LIGHT,
    true,
    true
  );
  // The dish antenna on the roof's corner, looking up toward the sky
  const [dx, dy] = [bx + 10, 10];
  b.prism([dx, dy, wall + 1], [dx, dy, wall + 9], 0.9, 0.7, 6, BASE_GREY);
  const centre: Vec = [dx, dy - 1, wall + 10];
  const n = [0, -0.6, 0.8];
  const u = [1, 0, 0];
  const v = [0, 0.8, 0.6];
  const rim = (k: number, r: number, lift: number): Vec => {
    const a = (k / 12) * Math.PI * 2;
    return [
      centre[0] + (Math.cos(a) * u[0] + Math.sin(a) * v[0]) * r + n[0] * lift,
      centre[1] + (Math.cos(a) * u[1] + Math.sin(a) * v[1]) * r + n[1] * lift,
      centre[2] + (Math.cos(a) * u[2] + Math.sin(a) * v[2]) * r + n[2] * lift,
    ];
  };
  for (let k = 0; k < 12; k++) {
    b.tri(centre, rim(k, 6, 2.2), rim(k + 1, 6, 2.2), BASE_WHITE, true);
  }
  b.prism(
    centre,
    [centre[0] + n[0] * 5, centre[1] + n[1] * 5, centre[2] + n[2] * 5],
    0.3,
    0.2,
    4,
    BASE_GREY
  );
  b.blob(
    [centre[0] + n[0] * 5, centre[1] + n[1] * 5, centre[2] + n[2] * 5],
    0.6,
    0.6,
    LAMP_RED,
    0.05,
    true
  );

  // The pad, its flame trench, its corner lights
  const [px, py] = [26, 0];
  b.box([px, py, 0], 36, 40, 2, 0, CONCRETE);
  b.box([px + 4, py, 2], 6, 30, 0.2, 0, ROCKET_BLACK);
  for (const [sx, sy] of [
    [-16, -18],
    [16, -18],
    [-16, 18],
    [16, 18],
  ]) {
    b.box([px + sx, py + sy, 2], 1.4, 1.4, 2, 0, HAZARD_YELLOW);
    b.blob([px + sx, py + sy, 4.6], 0.7, 0.7, LAMP_WARM, 0.05, true);
  }
  // The rocket: its body in bands, its nose, its fins and boosters
  const [rx, ry] = [px + 4, py];
  b.box([rx, ry, 2], 10, 10, 3, 0, STEEL_DARK);
  drum(b, rx, ry, 5, 50, 4.4, 4.4, 10, ROCKET_WHITE);
  for (const [z0, z1, color] of [
    [12, 14, ROCKET_BLACK],
    [30, 31.5, GANTRY_RED],
    [44, 46, ROCKET_BLACK],
  ] as [number, number, string][]) {
    drum(b, rx, ry, z0, z1, 4.55, 4.55, 10, color);
  }
  drum(b, rx, ry, 50, 62, 4.4, 0.4, 10, ROCKET_WHITE);
  drum(b, rx, ry, 61, 64, 0.5, 0.1, 6, GANTRY_RED);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    b.tri(
      [rx + c * 4.2, ry + s * 4.2, 5],
      [rx + c * 4.2, ry + s * 4.2, 15],
      [rx + c * 8.5, ry + s * 8.5, 5],
      GANTRY_RED,
      true
    );
  }
  for (const side of [-1, 1]) {
    drum(b, rx + side * 6, ry, 5, 24, 1.8, 1.8, 8, ROCKET_WHITE);
    drum(b, rx + side * 6, ry, 24, 28, 1.8, 0.2, 8, ROCKET_WHITE);
  }
  // The gantry: four posts, braced, its arms to the rocket, its red light
  const [gx, gy, gh] = [px - 9, py, 58];
  for (const [sx, sy] of [
    [-2.6, -2.6],
    [2.6, -2.6],
    [2.6, 2.6],
    [-2.6, 2.6],
  ]) {
    b.prism(
      [gx + sx, gy + sy, 2],
      [gx + sx, gy + sy, gh],
      0.5,
      0.5,
      4,
      GANTRY_RED
    );
  }
  for (let z = 8; z < gh; z += 8) {
    for (const sy of [-2.6, 2.6]) {
      b.prism(
        [gx - 2.6, gy + sy, z - 8],
        [gx + 2.6, gy + sy, z],
        0.3,
        0.3,
        3,
        GANTRY_RED
      );
      b.prism(
        [gx - 2.6, gy + sy, z],
        [gx + 2.6, gy + sy, z],
        0.35,
        0.35,
        3,
        GANTRY_RED
      );
    }
  }
  for (const z of [26, 46]) {
    b.box([(gx + rx) / 2 - 1, gy, z], rx - gx - 5, 2, 1.2, 0, STEEL_DARK);
  }
  b.box([gx, gy, gh], 6.4, 6.4, 1, 0, GANTRY_RED);
  b.blob([gx, gy, gh + 2], 0.9, 0.9, LAMP_RED, 0.05, true);
}

/**
 * Half 50 x 26, ~58 high: the gala's palace, a grand hotel of cream stone, its lit
 * windows in three floors, a central pavilion under a gilded dome, two corner pavilions
 * under slate roofs; a portico of columns under a pediment at the front (+y) (its
 * cornice, raking cornices, a lit rose window, gilded acroteria), the red
 * carpet down its steps out to the road (beyond its solid), gilded posts along it, lit
 * lanterns by the door; its searchlights on the dome sweeping the sky at night
 * (SPINNING)
 */
function galaPalace(b: LowPolyBuilder) {
  const [hx, hy, wall] = [42, 18, 24];
  b.box([0, 0, 0], hx * 2 + 4, hy * 2 + 4, 1.5, 0, PALACE_TRIM);
  b.box([0, 0, 0], hx * 2, hy * 2, wall, 0, PALACE_WALL);
  band(b, hx, hy, 0, 2.5, PALACE_TRIM);
  band(b, hx, hy, wall - 1.5, wall, PALACE_TRIM);
  // The windows, three floors (lit), the pilasters between them
  for (let x = -hx + 5; x < hx; x += 6) {
    for (const z of [5, 11.5, 18]) {
      if (Math.abs(x) < 10 && z < 12) {
        continue;
      }
      panel(b, hx, hy, "front", x, 2.6, z, z + 3.8, LIT_WARM, true);
      panel(b, hx, hy, "back", x, 2.6, z, z + 3.8, LIT_WARM, true);
    }
    panel(
      b,
      hx,
      hy,
      "front",
      x + 3,
      1,
      2.5,
      wall - 1.5,
      PALACE_TRIM,
      false,
      0.4
    );
  }
  // A mansard roof over the main body
  roof(
    b,
    [
      [-hy - 1, wall],
      [-hy + 4, wall + 7],
      [hy - 4, wall + 7],
      [hy + 1, wall],
    ],
    hx,
    PALACE_ROOF
  );
  ends(
    b,
    [
      [-hy - 1, wall],
      [-hy + 4, wall + 7],
      [hy - 4, wall + 7],
      [hy + 1, wall],
    ],
    hx,
    PALACE_ROOF
  );
  // The corner pavilions, a little taller, forward, their pointed slate roofs
  for (const side of [-1, 1]) {
    const x = side * 41;
    b.box([x, 2, 0], 18, 40, wall + 6, 0, PALACE_WALL);
    b.box([x, 2, wall + 4.5], 19, 41, 1.5, 0, PALACE_TRIM);
    for (const z of [5, 11.5, 18, 24.5]) {
      for (const dx of [-4, 4]) {
        quad(
          b,
          [x + dx - 1.3, 22.3, z],
          [x + dx + 1.3, 22.3, z],
          [x + dx + 1.3, 22.3, z + 3.8],
          [x + dx - 1.3, 22.3, z + 3.8],
          LIT_WARM,
          true
        );
      }
    }
    b.pyramid([x, 2, wall + 6], 19, 12, 0, PALACE_ROOF);
    b.prism([x, 2, wall + 18], [x, 2, wall + 22], 0.3, 0.2, 4, PALACE_GOLD);
  }
  // The central pavilion and its gilded dome, the searchlights' drum on top
  b.box([0, 0, 0], 22, 38, wall + 8, 0, PALACE_WALL);
  b.box([0, 0, wall + 6.5], 23, 39, 1.5, 0, PALACE_TRIM);
  drum(b, 0, 0, wall + 8, wall + 13, 9, 9, 12, PALACE_TRIM);
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 2 + (k / 6) * Math.PI * 2;
    quad(
      b,
      [Math.cos(a - 0.15) * 9.1, Math.sin(a - 0.15) * 9.1, wall + 9],
      [Math.cos(a + 0.15) * 9.1, Math.sin(a + 0.15) * 9.1, wall + 9],
      [Math.cos(a + 0.15) * 9.1, Math.sin(a + 0.15) * 9.1, wall + 12],
      [Math.cos(a - 0.15) * 9.1, Math.sin(a - 0.15) * 9.1, wall + 12],
      LIT_WARM,
      true
    );
  }
  dome(b, 0, 0, wall + 13, 8.6, 4, PALACE_GOLD);
  drum(
    b,
    0,
    0,
    wall + 21,
    wall + 24,
    1.8,
    1.6,
    8,
    ROBOT_JOINT,
    SEARCHLIGHT,
    false
  );
  b.blob([0, 0, wall + 24], 1.5, 1.2, SEARCHLIGHT, 0.05, true);
  // The portico: steps, six columns, the entablature and the pediment
  for (let k = 0; k < 3; k++) {
    b.box(
      [0, hy + 4 + k * 1.2, 0],
      26 - k * 2,
      8 - k * 2.4,
      1.5 - k * 0.5 + 0.01,
      0,
      PALACE_TRIM
    );
  }
  // (the columns on their bases, under their capitals)
  for (const x of [-10, -6, -2, 2, 6, 10]) {
    b.box([x, hy + 6, 1.5], 2.6, 2.6, 0.7, 0, PALACE_WALL);
    b.prism([x, hy + 6, 2.2], [x, hy + 6, 16.2], 1.05, 0.95, 8, PALACE_TRIM);
    b.box([x, hy + 6, 16.2], 2.8, 2.8, 0.8, 0, PALACE_WALL);
  }
  // (the entablature: architrave, a frieze with its gilded band, the cornice standing
  // out, its dentils)
  const front = hy + 7.2;
  b.box([0, hy + 4, 17], 24.4, 6.4, 1.2, 0, PALACE_TRIM);
  b.box([0, hy + 4, 18.2], 24, 6, 1.4, 0, PALACE_WALL);
  quad(
    b,
    [-11.6, hy + 7.05, 18.7],
    [11.6, hy + 7.05, 18.7],
    [11.6, hy + 7.05, 19.1],
    [-11.6, hy + 7.05, 19.1],
    PALACE_GOLD
  );
  for (let x = -11; x <= 11; x += 2) {
    b.box([x, hy + 7.1, 19.2], 0.8, 0.5, 0.4, 0, PALACE_TRIM);
  }
  b.box([0, hy + 4, 19.6], 26.4, 7.6, 0.9, 0, PALACE_TRIM);
  // The pediment: its tympanum set back a little, its raking cornices, the roof's two
  // slopes back to the wall, gilded acroteria on its corners and apex
  const [pz, apex, half] = [20.5, 26, 13];
  b.tri(
    [half - 0.8, front - 0.3, pz],
    [-half + 0.8, front - 0.3, pz],
    [0, front - 0.3, apex - 0.5],
    PALACE_WALL
  );
  b.tri(
    [-half, hy + 0.5, pz],
    [half, hy + 0.5, pz],
    [0, hy + 0.5, apex],
    PALACE_WALL
  );
  for (const side of [-1, 1]) {
    b.prism(
      [side * half, front, pz - 0.2],
      [0, front, apex + 0.2],
      0.55,
      0.55,
      4,
      PALACE_TRIM
    );
    quad(
      b,
      [side * half, hy + 0.5, pz],
      [side * half, front + 0.3, pz],
      [0, front + 0.3, apex + 0.3],
      [0, hy + 0.5, apex + 0.3],
      PALACE_ROOF,
      false,
      true
    );
    b.blob([side * (half - 0.4), front, pz + 0.9], 0.7, 0.9, PALACE_GOLD, 0.05);
  }
  b.blob([0, front, apex + 1.1], 0.8, 1.1, PALACE_GOLD, 0.05);
  // (its rose window, lit at night, in a gilded ring with its spokes)
  const [rz, rr] = [pz + 2.3, 1.7];
  b.prism(
    [0, front - 0.4, rz],
    [0, front - 0.05, rz],
    rr + 0.5,
    rr + 0.5,
    12,
    PALACE_GOLD
  );
  for (let k = 0; k < 12; k++) {
    const a0 = (k / 12) * Math.PI * 2;
    const a1 = ((k + 1) / 12) * Math.PI * 2;
    b.tri(
      [0, front, rz],
      [Math.cos(a0) * rr, front, rz + Math.sin(a0) * rr],
      [Math.cos(a1) * rr, front, rz + Math.sin(a1) * rr],
      k % 3 ? LIT_WARM : PALACE_GOLD,
      true,
      k % 3 !== 0
    );
  }
  b.blob([0, front + 0.1, rz], 0.45, 0.45, PALACE_GOLD, 0.05);
  // The great door (lit), the lanterns beside it
  panel(b, hx, hy, "front", 0, 7, 0, 10, LIT_WARM, true, 0.3);
  for (const x of [-5.5, 5.5]) {
    b.blob([x, hy + 1, 8.5], 0.9, 1.1, LANTERN, 0.05, true);
  }
  // The red carpet down the steps and out to the road, gilded posts and ropes
  quad(
    b,
    [-3, hy + 0.5, 1.6],
    [3, hy + 0.5, 1.6],
    [3, hy + 8, 1.6],
    [-3, hy + 8, 1.6],
    CARPET
  );
  quad(
    b,
    [-3, hy + 8, 1.6],
    [3, hy + 8, 1.6],
    [3, 44, 0.5],
    [-3, 44, 0.5],
    CARPET
  );
  for (let y = hy + 12; y <= 42; y += 6) {
    for (const x of [-4.6, 4.6]) {
      b.prism([x, y, 0], [x, y, 3.2], 0.3, 0.3, 4, PALACE_GOLD);
      b.blob([x, y, 3.4], 0.45, 0.45, PALACE_GOLD, 0.05);
    }
    if (y + 6 <= 42) {
      for (const x of [-4.6, 4.6]) {
        b.prism([x, y, 2.8], [x, y + 6, 2.8], 0.18, 0.18, 3, CARPET);
      }
    }
  }
}

/** The water mill's wheel: its axle's height, its radius, its two rims (model y) */
const MILL_WHEEL = { z: 8, radius: 9.6, y0: 9.4, y1: 12.6 };
/** Station orbitale's dish antennas: one slow turn of their head in this long (s) */
const ORBIT_DISH_TURN = 90;
/**
 * The parts blinking at night (PropPart `move`): their flashes' period (s, a divisor of
 * the hub's clock's wrap), the share of it they are on
 */
const BLINK = 3;
const BLINK_PERIOD = 1.5;
const BLINK_ON = 0.3;

/**
 * The props with a part turning (the windmills' sails, the water mills' wheels, the
 * lighthouses' beams): that part's model, added after the prop's own (its vertices
 * marked `hubSpin` = 1), turned
 * in the vertex shader around a horizontal axis along the model's y, through x = 0,
 * z = `height` (or, `upright`, around the model's z axis, reaching out at night only):
 * about one turn in 7 s in a calm, faster in the wind, each instance at its own angle;
 * `current`: turned by the stream, not the wind (one slow, steady turn in CURRENT_TURN
 * s on the hub's clock, whatever the weather); `turn`: one steady turn in this long (s
 * on the hub's clock, a divisor of its wrap); `day`: an upright part shown by day too
 * (not folded into its axis).
 */
const SPINNING: Record<
  string,
  {
    height: number;
    upright?: boolean;
    current?: boolean;
    turn?: number;
    day?: boolean;
    build: (b: LowPolyBuilder) => void;
  }
> = {
  watermill: {
    height: MILL_WHEEL.z,
    current: true,
    /** The paddle wheel in front of the house, over its race */
    build: (b) => millWheel(b),
  },
  windmill: {
    height: 30,
    /** The hub, the four sails (an X), facing +y */
    build: (b) => {
      b.prism([0, 6, 30], [0, 9.2, 30], 1.3, 1.1, 5, WOOD_DARK);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const at = (along: number, across: number, y: number): Vec => [
          c * along - s * across,
          y,
          30 + s * along + c * across,
        ];
        quad(
          b,
          at(0, -0.4, 9.3),
          at(15, -0.4, 9.3),
          at(15, 0.4, 9.3),
          at(0, 0.4, 9.3),
          WOOD_DARK,
          false,
          true
        );
        quad(
          b,
          at(3, 0.5, 9.1),
          at(15, 0.5, 9.1),
          at(15, 3.6, 9.1),
          at(3, 3, 9.1),
          SAIL,
          false,
          true
        );
      }
    },
  },
  lighthouse: {
    height: 51,
    upright: true,
    /** Two beams from the lantern, opposite, widening (a cross of thin wedges) */
    build: (b) => {
      for (const side of [1, -1]) {
        const tip = side * 72;
        b.tri([0, 0, 51], [tip, -7, 51], [tip, 7, 51], BEAM, true, true);
        b.tri([0, 0, 51], [tip, 0, 45], [tip, 0, 57], BEAM, true, true);
      }
    },
  },
  galapalace: {
    height: 48,
    upright: true,
    /**
     * Two searchlights' beams from the drum on the dome, sweeping the sky (thin
     * crossed wedges reaching up and out, a little apart)
     */
    build: (b) => {
      for (const [side, tilt] of [
        [1, 1.05],
        [-1, 1.2],
      ]) {
        const reach = 150;
        const [x, z] = [
          side * Math.cos(tilt) * reach,
          48 + Math.sin(tilt) * reach,
        ];
        b.tri([0, 0, 48], [x, -6, z], [x, 6, z], SEARCHLIGHT, true, true);
        b.tri(
          [0, 0, 48],
          [x - side * 5, 0, z + 3],
          [x + side * 5, 0, z - 3],
          SEARCHLIGHT,
          true,
          true
        );
      }
    },
  },
  orbitdish: {
    height: 0,
    upright: true,
    turn: ORBIT_DISH_TURN,
    day: true,
    /** The dish's head: its turntable, yoke and dish looking up, its feed */
    build: (b) => orbitDishHead(b),
  },
};

/**
 * A prop's part drawn by `draw`: shown when its variant's (a prop's 6th number) bit
 * `mask` is `want` (0 or 1; `mask` 0: always), moved along the cable car's line
 * (`move` 1: up from the valley station, 2: down from the summit; 0: not moved) or
 * blinking at night (`move` BLINK: a beacon's light, steady by day)
 */
type PropPart = (
  mask: number,
  want: number,
  move: number,
  draw: () => void
) => void;

const BIRCH_BARK = "#ece8dc";
const BIRCH_MARK = "#34302c";
const BIRCH_LEAF = "#a9d46a";
const BIRCH_LEAF_DARK = "#8cc052";
const AUTUMN = ["#c4602a", "#e08a34", "#d9a93c", "#a8462a"];
const DEAD_GREY = "#8f8a84";
const DEAD_GREY_DARK = "#6d6964";
const STUMP_CUT = "#b89c74";
const MOSS_LIGHT = "#7aa646";

/**
 * The woods' variety (woodland.py), one shown each: a clump of three slender birches
 * (1), an autumn broadleaf (2), a dead tree, grey and bare (4), a mossy trunk fallen
 * along x, its root plate up (8), a mossy stump (16); each within its solid
 * (island.ts SOLID_VARIANTS)
 */
function woodlandParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    const stems: [number, number, number, number, number][] = [
      [0, 0, 27, 1.15, 0.6],
      [2.2, 1.3, 22, 0.9, -0.4],
      [-1.6, 1.9, 18, 0.8, 0.9],
    ];
    for (const [x, y, h, r, lean] of stems) {
      const tx = x + Math.cos(lean) * 1.6;
      const ty = y + Math.sin(lean) * 1.6;
      b.prism([x, y, 0], [tx, ty, h], r, r * 0.6, 5, BIRCH_BARK);
      // (the black marks on the white bark)
      for (const t of [0.18, 0.37, 0.55]) {
        const z = h * t;
        const mx = x + (tx - x) * t;
        const my = y + (ty - y) * t;
        b.prism(
          [mx, my, z],
          [mx, my, z + 0.7],
          r * 1.05,
          r * 1.02,
          5,
          BIRCH_MARK
        );
      }
      b.blob(
        [tx, ty, h - 3],
        4.2 + h * 0.08,
        5.6 + h * 0.12,
        BIRCH_LEAF,
        CROWN_ROUGHNESS
      );
      b.blob(
        [tx + 1.6, ty - 1, h - 7],
        3.2,
        3.6,
        BIRCH_LEAF_DARK,
        CROWN_ROUGHNESS
      );
    }
  });
  part(2, 1, 0, () => {
    // (rounder for the drawn style's outlines, 3f: its trunk in one tube bending
    // into the crown, its branches hidden in it, its balls barely rough)
    roundTree(
      b,
      [
        {
          path: [
            [0, 0, 0],
            [0, 0, 11],
            [2.5, 1, 17],
          ],
          radii: [2.3, 1.7, 1.1],
          sides: 8,
          color: BARK_DARK,
        },
      ],
      [
        [[0, 0, 22], 11, 7.5, AUTUMN[0]],
        [[6, 2.5, 19], 7.5, 5.5, AUTUMN[1]],
        [[-5, -3, 18], 7, 5, AUTUMN[2]],
        [[1.5, -4, 26], 5.5, 4, AUTUMN[3]],
      ]
    );
    // (a few leaves fallen round its foot)
    for (let k = 0; k < 7; k++) {
      const a = k * 2.3 + 0.4;
      const d = 4 + (k % 3) * 2.2;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      b.tri(
        [x - 0.9, y - 0.4, 0.15],
        [x + 0.9, y - 0.3, 0.15],
        [x, y + 1, 0.2],
        AUTUMN[k % AUTUMN.length],
        true
      );
    }
  });
  part(4, 1, 0, () => {
    // (the trunk, snapped high, its bare limbs and twigs)
    b.prism([0, 0, 0], [0.6, 0.3, 21], 2.4, 1.1, 6, DEAD_GREY);
    b.prism([0.6, 0.3, 21], [0.9, 0.2, 23.5], 1.1, 0.4, 5, DEAD_GREY_DARK);
    const limbs: [Vec, Vec, number][] = [
      [[0.2, 0.1, 9], [7, 2, 16], 0.9],
      [[0.4, 0.2, 13], [-6, -2.5, 20], 0.8],
      [[0.5, 0.2, 17], [3, -5, 23], 0.6],
      [[0.3, 0.1, 6], [-5, 3, 9], 0.6],
    ];
    for (const [a, c, r] of limbs) {
      b.prism(a, c, r, r * 0.35, 4, DEAD_GREY);
      // (a twig forking off near its end)
      const m: Vec = [
        a[0] + (c[0] - a[0]) * 0.7,
        a[1] + (c[1] - a[1]) * 0.7,
        a[2] + (c[2] - a[2]) * 0.7,
      ];
      b.prism(
        m,
        [m[0] + (c[1] - a[1]) * 0.3, m[1] - (c[0] - a[0]) * 0.3, m[2] + 3],
        r * 0.4,
        0.1,
        3,
        DEAD_GREY_DARK
      );
    }
    // (its roots gripping the ground)
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + 0.4;
      b.prism(
        [Math.cos(a) * 1.4, Math.sin(a) * 1.4, 1.6],
        [Math.cos(a) * 4, Math.sin(a) * 4, -0.5],
        0.9,
        0.35,
        4,
        DEAD_GREY_DARK
      );
    }
  });
  part(8, 1, 0, () => {
    // (the trunk lying along x, its end broken, the root plate standing up)
    b.prism([-11, 0, 2.6], [12.5, 0.4, 2.2], 2.7, 2.1, 7, BARK);
    b.prism([12.5, 0.4, 2.2], [13.6, 0.4, 2.3], 2.1, 1.2, 7, WOOD_CUT);
    b.prism(
      [-12.4, 0, 3.4],
      [-11.2, 0, 3.4],
      4.6,
      4.6,
      8,
      BARK_DARK,
      BARK_DARK
    );
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + 0.3;
      b.prism(
        [-12.6, Math.cos(a) * 3, 3.4 + Math.sin(a) * 3],
        [-13.6, Math.cos(a) * 4.8, 3.4 + Math.sin(a) * 4.8],
        0.6,
        0.2,
        3,
        BARK_DARK
      );
    }
    // (the moss over its top, a broken branch, mushrooms along its side)
    for (const [x, r] of [
      [-6, 2.6],
      [0, 2.2],
      [6, 2.4],
    ] as [number, number][]) {
      b.blob([x, 0.2, 4.4], r, 1, x === 0 ? MOSS_LIGHT : MOSS, 0.15);
    }
    b.prism([3, 0.5, 3.6], [5.5, 2.8, 6], 0.7, 0.3, 4, BARK_DARK);
    for (const [x, h] of [
      [-3, 1.4],
      [-2, 1],
      [8, 1.2],
    ]) {
      b.prism(
        [x, -2.3, 1.4],
        [x, -2.5, 1.4 + h],
        0.25 * h,
        0.2 * h,
        4,
        MUSHROOM_STEM
      );
      b.blob([x, -2.5, 1.4 + h], 0.65 * h, 0.35 * h, MUSHROOM_CAP, 0.1);
    }
  });
  part(16, 1, 0, () => {
    b.prism([0, 0, -0.8], [0, 0, 3.6], 2.9, 2.5, 7, BARK, STUMP_CUT);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + 0.2;
      b.prism(
        [Math.cos(a) * 1.6, Math.sin(a) * 1.6, 1.8],
        [Math.cos(a) * 4.4, Math.sin(a) * 4.4, -0.5],
        0.9,
        0.35,
        4,
        BARK_DARK
      );
    }
    b.blob([1, 0.6, 3.8], 1.5, 0.6, MOSS, 0.15);
    b.blob([-1.6, 2, 1.6], 1.4, 1.2, MOSS_LIGHT, 0.15);
    smallMushroom(b, 3.1, -1.2, 1.3);
  });
}

// ---- The countryside's landmarks (landmarks_country.py) ----

const MILL_STONE = "#a39a8a";
const MILL_STONE_DARK = "#857d70";
const PLASTER = "#efe3c6";
const TIMBER = "#4a3222";
const MILL_ROOF = "#8e4a34";
const MILL_ROOF_DARK = "#6e3626";
const RACE_WATER = "#4f8fc0";
const RACE_WATER_LIGHT = "#7fb6dc";
const RACE_FLOOR = "#4a4640";

/**
 * Half 12 × 8, ~27 high, its race out to y 16.5 (front +y): a water mill, its ground
 * floor of stone and its upper floor half-timbered (plaster between dark beams, braces
 * on the long walls), a tiled roof with its ridge along x, a door and small windows; in
 * front, a short millrace along x between the house's wall and a low stone wall, its
 * water, a sluice gate upstream (the wheel: SPINNING)
 */
function watermill(b: LowPolyBuilder) {
  const [hx, hy] = [12, 8];
  b.box([0, 0, -3], hx * 2, hy * 2, 12, 0, MILL_STONE);
  band(b, hx, hy, 8, 9.2, MILL_STONE_DARK);
  // (the upper floor overhanging a little: plaster, its frame of beams)
  const [ux, uy] = [hx + 0.6, hy + 0.6];
  b.box([0, 0, 9], ux * 2, uy * 2, 8.5, 0, PLASTER);
  band(b, ux, uy, 9, 9.8, TIMBER);
  band(b, ux, uy, 16.7, 17.5, TIMBER);
  for (const side of ["front", "back"] as const) {
    for (const u of [-12.2, -6, 0, 6, 12.2]) {
      panel(b, ux, uy, side, u, 0.8, 9.8, 16.7, TIMBER);
    }
  }
  for (const side of ["left", "right"] as const) {
    for (const u of [-8.2, 0, 8.2]) {
      panel(b, ux, uy, side, u, 0.8, 9.8, 16.7, TIMBER);
    }
  }
  // (the braces between the posts, on the long walls)
  for (const y of [uy + 0.3, -uy - 0.3]) {
    for (const [x0, x1] of [
      [-12, -6.2],
      [6.2, 12],
    ]) {
      diagonal(b, [x0, y, 9.8], [x1, y, 16.7], 0.7, TIMBER);
    }
  }
  // (the windows: upstairs between the braces, a small one below; the door at -x)
  for (const side of ["front", "back"] as const) {
    lampPanel(
      b,
      side === "front" ? 0 : 2,
      ux,
      uy,
      side,
      -3,
      2.6,
      12,
      14.6,
      WINDOW_DARK,
      0.35
    );
    lampPanel(
      b,
      side === "front" ? 1 : 3,
      ux,
      uy,
      side,
      3,
      2.6,
      12,
      14.6,
      WINDOW_DARK,
      0.35
    );
  }
  lampPanel(b, 4, hx, hy, "back", 6, 2.4, 3, 5.6, WINDOW_DARK);
  panel(b, hx, hy, "left", -2, 4, -1, 6.5, WOOD_DARK);
  panel(b, hx, hy, "left", -2, 4.8, 6.5, 7.1, MILL_STONE_DARK, false, 0.4);
  // (the roof: its ridge along x, the gables plastered, a chimney)
  roof(
    b,
    [
      [-uy - 1.6, 16.6],
      [0, 26.5],
      [uy + 1.6, 16.6],
    ],
    ux + 1.4,
    MILL_ROOF
  );
  ends(
    b,
    [
      [-uy, 17.4],
      [0, 26],
      [uy, 17.4],
    ],
    ux,
    PLASTER
  );
  b.prism(
    [-ux - 1.4, 0, 26.5],
    [ux + 1.4, 0, 26.5],
    0.6,
    0.6,
    4,
    MILL_ROOF_DARK
  );
  b.box([6, -3, 21], 2.6, 2.6, 8, 0, MILL_STONE_DARK);
  // The race in front: its floor, its water, the low wall beyond, the sluice upstream
  const [r0, r1, rx] = [hy, 15, 17.5];
  quad(
    b,
    [-rx, r0, 0.15],
    [rx, r0, 0.15],
    [rx, r1, 0.15],
    [-rx, r1, 0.15],
    RACE_FLOOR
  );
  quad(
    b,
    [-rx, r0, 1.1],
    [rx, r0, 1.1],
    [rx, r1, 1.1],
    [-rx, r1, 1.1],
    RACE_WATER
  );
  for (const x of [-14, -4, 8, 15]) {
    quad(
      b,
      [x - 1.6, r0 + 2.4, 1.15],
      [x + 1.6, r0 + 2.4, 1.15],
      [x + 1.6, r0 + 3, 1.15],
      [x - 1.6, r0 + 3, 1.15],
      RACE_WATER_LIGHT
    );
  }
  b.box([0, r1 + 0.75, -1], rx * 2, 1.5, 3.6, 0, MILL_STONE);
  for (const x of [-rx + 0.75, rx - 0.75]) {
    b.box([x, (r0 + r1) / 2, -1], 1.5, r1 - r0, 2.4, 0, MILL_STONE_DARK);
  }
  for (const y of [r0 + 0.4, r1 - 0.4]) {
    b.prism([-15, y, 0], [-15, y, 6.5], 0.45, 0.45, 4, WOOD_DARK);
  }
  b.box([-15, (r0 + r1) / 2, 2.6], 0.6, r1 - r0, 2.6, 0, WOOD);
  b.prism([-15, r0 + 0.4, 6.2], [-15, r1 - 0.4, 6.2], 0.35, 0.35, 4, WOOD_DARK);
  // (the axle's bearing on the wall)
  b.box([0, hy, MILL_WHEEL.z - 1.6], 2.6, 1, 3.2, 0, WOOD_DARK);
}

/**
 * The water mill's paddle wheel (SPINNING, about the model's y axis at MILL_WHEEL.z):
 * its axle from the wall, two rims of 12 segments, spokes, 12 paddles between them
 */
function millWheel(b: LowPolyBuilder) {
  const { z, radius, y0, y1 } = MILL_WHEEL;
  b.prism([0, 8.4, z], [0, y1 + 0.9, z], 0.8, 0.8, 6, WOOD_DARK);
  const n = 12;
  const at = (a: number, r: number, y: number): Vec => [
    Math.cos(a) * r,
    y,
    z + Math.sin(a) * r,
  ];
  for (const y of [y0, y1]) {
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2;
      const a1 = ((k + 1) / n) * Math.PI * 2;
      b.prism(
        at(a0, radius - 1, y),
        at(a1, radius - 1, y),
        0.4,
        0.4,
        4,
        WOOD_DARK
      );
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.26;
      b.prism([0, y, z], at(a, radius - 1, y), 0.32, 0.32, 4, WOOD);
    }
  }
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    quad(
      b,
      at(a, radius - 3, y0 - 0.2),
      at(a, radius, y0 - 0.2),
      at(a, radius, y1 + 0.2),
      at(a, radius - 3, y1 + 0.2),
      WOOD_LIGHT,
      false,
      true
    );
  }
}

const CASTLE_STONE = "#a8a294";
const CASTLE_STONE_LIGHT = "#bdb7a8";
const CASTLE_STONE_DARK = "#837d72";
/** The courtyard's worn ground between its flagstones */
const CASTLE_GROUND = "#8c7f69";
const IVY = "#3f6e2e";
const IVY_LIGHT = "#5a8a3a";

/**
 * The castle's curtain wall: its half side, its walls' half thickness, its towers'
 * radius, the breach's half width (as island.ts CASTLE_WALLS)
 */
const CASTLE = { half: 40, wall: 2, tower: 7.5, breach: 8 };

/**
 * A stretch of the ruined curtain wall from (x0, y0) to (x1, y1) (along x or y), in
 * sections of its own heights, a few stubs of merlons on the highest
 */
function ruinedWall(
  b: LowPolyBuilder,
  from: [number, number],
  to: [number, number],
  heights: number[]
) {
  const [x0, y0] = from;
  const [x1, y1] = to;
  const n = heights.length;
  const alongX = y0 === y1;
  const length = Math.hypot(x1 - x0, y1 - y0) / n;
  const thick = CASTLE.wall * 2;
  for (const [k, h] of heights.entries()) {
    const t = (k + 0.5) / n;
    const [cx, cy] = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    const [sx, sy] = alongX ? [length + 0.1, thick] : [thick, length + 0.1];
    const color = k % 3 === 1 ? CASTLE_STONE_LIGHT : CASTLE_STONE;
    b.box([cx, cy, -1], sx, sy, h + 1, 0, color);
    if (h >= 14) {
      const [mx, my] = alongX ? [length * 0.22, 0] : [0, length * 0.22];
      const [wx, wy] = alongX ? [2.2, 3.6] : [3.6, 2.2];
      b.box([cx - mx, cy - my, h], wx, wy, 2.4, 0, CASTLE_STONE);
      b.box([cx + mx, cy + my, h], wx, wy, 1.4, 0, CASTLE_STONE_DARK);
    }
  }
}

/** A chipped round tower at (x, y): `h` high, the stubs of its rim at their heights */
function ruinedTower(
  b: LowPolyBuilder,
  x: number,
  y: number,
  h: number,
  rim: number[]
) {
  const r = CASTLE.tower;
  drum(b, x, y, -1, h, r, r - 0.6, 9, CASTLE_STONE, CASTLE_STONE_DARK);
  drum(b, x, y, -1, 2.5, r + 0.4, r + 0.2, 9, CASTLE_STONE_DARK);
  for (const [k, top] of rim.entries()) {
    const a = (k / rim.length) * Math.PI * 2 + 0.4;
    b.box(
      [x + Math.cos(a) * (r - 1.8), y + Math.sin(a) * (r - 1.8), h - 0.2],
      2.6,
      2.6,
      top,
      a,
      k % 2 ? CASTLE_STONE_LIGHT : CASTLE_STONE
    );
  }
  // (its arrow slits looking out)
  for (const a of [0.8, 2.4, 4]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const out = r - 0.2;
    for (const z of [h * 0.35, h * 0.7]) {
      quad(
        b,
        [x + c * out - s * 0.4, y + s * out + c * 0.4, z],
        [x + c * out + s * 0.4, y + s * out - c * 0.4, z],
        [x + c * out + s * 0.4, y + s * out - c * 0.4, z + 2.6],
        [x + c * out - s * 0.4, y + s * out + c * 0.4, z + 2.6],
        WINDOW_DARK,
        false,
        true
      );
    }
  }
}

/**
 * Ivy over a wall: a few flat clumps climbing from (x, y), `up` high, straying along
 * the wall (along x, or y)
 */
function ivy(
  b: LowPolyBuilder,
  x: number,
  y: number,
  up: number,
  alongY = false
) {
  for (let z = 0.5, k = 0; z < up; z += 2.6, k++) {
    const stray = Math.sin(k * 1.7) * 1.2;
    b.blob(
      [alongY ? x : x + stray, alongY ? y + stray : y, z + 1.2],
      1.9 - (z / up) * 0.6,
      1.6,
      k % 2 ? IVY_LIGHT : IVY,
      0.3
    );
  }
}

/**
 * The castle's courtyard paved (within `r` of its centre: island.ts FLOOR_PROPS, no
 * grass on it): worn ground, its flagstones in an 8 × 8 grid, of uneven shades and
 * sizes, about one in four gone
 */
function courtyardPaving(b: LowPolyBuilder, r: number) {
  quad(
    b,
    [-r, -r, 0.6],
    [r, -r, 0.6],
    [r, r, 0.6],
    [-r, r, 0.6],
    CASTLE_GROUND
  );
  const n = 8;
  const step = (r * 2) / n;
  const shades = [CASTLE_STONE, CASTLE_STONE_LIGHT, CASTLE_STONE_DARK];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const hash =
        Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43_758.5453) % 1;
      if (hash < 0.25) {
        continue;
      }
      const [cx, cy] = [-r + (i + 0.5) * step, -r + (j + 0.5) * step];
      const h = step / 2 - 0.35 - (hash % 0.1) * 6;
      const z = 0.75 + (hash % 0.05);
      quad(
        b,
        [cx - h, cy - h, z],
        [cx + h, cy - h, z],
        [cx + h, cy + h, z],
        [cx - h, cy + h, z],
        shades[Math.floor(hash * 7) % 3]
      );
    }
  }
}

/**
 * The ruined castle on its hill (landmarks_country.py), one piece per variant (the
 * prop's 6th number, a bit each):
 *
 * - 1: its curtain wall, half 40 (CASTLE), crumbled to uneven heights, four chipped
 *   round towers at its corners (one fallen low), a breach 16 wide in its front (+y)
 *   down to a low heap of rubble the kart drives over into the courtyard (island.ts
 *   CASTLE_WALLS), ivy on it, its courtyard paved with worn flagstones;
 * - 2: its truncated keep, half 11 (13 with its buttresses and ivy), ~44 high, its
 *   broken top, buttresses, slits and door (+y), ivy up its west side;
 * - 4: a few fallen blocks, tumbled, within radius 5;
 * - 8: a stone watchtower alone on a crest (landmarks_hills.py, see stoneLookout())
 */
function castleParts(b: LowPolyBuilder, part: PropPart) {
  const { half, tower, breach, wall } = CASTLE;
  part(1, 1, 0, () => {
    const c = half - tower + 1;
    ruinedWall(b, [-c, -half], [c, -half], [15, 17, 12, 16, 10, 14, 17, 13]);
    ruinedWall(b, [-half, -c], [-half, c], [14, 16, 11, 7, 12, 16, 15, 13]);
    ruinedWall(b, [half, -c], [half, c], [16, 13, 15, 17, 11, 9, 14, 12]);
    ruinedWall(b, [-c, half], [-breach, half], [15, 12, 9, 5]);
    ruinedWall(b, [c, half], [breach, half], [16, 13, 8, 4]);
    ruinedTower(b, -half, -half, 26, [3, 1.5, 4, 2.5, 1]);
    ruinedTower(b, half, -half, 21, [2, 3.5, 1, 2.5]);
    ruinedTower(b, -half, half, 23, [4, 2, 1, 3]);
    ruinedTower(b, half, half, 12, [1.5, 3, 0.8]);
    courtyardPaving(b, half - wall);
    // (the breach's rubble, low: the kart drives over it)
    for (const [x, y, r] of [
      [-6, half + 2.5, 2.6],
      [5.5, half - 1.5, 2.2],
      [-1, half + 4.5, 1.8],
      [3, half + 3, 1.6],
      [-4, half - 3, 1.4],
    ]) {
      b.blob([x, y, 0], r, 1.2, CASTLE_STONE_DARK, 0.3);
    }
    // (the ivy over the walls, outside and in)
    for (const [x, y, up] of [
      [-22, -half - wall, 12],
      [10, -half - wall, 14],
      [-half - wall, 14, 11],
      [half + wall, -18, 12],
      [-22, half + wall, 10],
      [half - wall, 20, 9],
      [-12, -half + wall, 13],
    ]) {
      ivy(
        b,
        x,
        y,
        up,
        Math.abs(x) === half - wall || Math.abs(x) === half + wall
      );
    }
  });
  part(2, 1, 0, () => {
    const k = 11;
    b.box([0, 0, -1], k * 2, k * 2, 35, 0, CASTLE_STONE);
    band(b, k, k, -1, 3, CASTLE_STONE_DARK, 0.6);
    band(b, k, k, 22, 23, CASTLE_STONE_DARK, 0.3);
    // (the buttresses at its corners)
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      b.box(
        [x * (k - 0.6), y * (k - 0.6), -1],
        3,
        3,
        x + y === 0 ? 14 : 20,
        Math.PI / 4,
        CASTLE_STONE_DARK
      );
    }
    // (its broken top: the stubs of its walls, one corner fallen)
    for (const [x, y, sx, sy, top] of [
      [-7, -k + 1.2, 8, 2.4, 9],
      [2, -k + 1.2, 10, 2.4, 6],
      [k - 1.2, -6, 2.4, 10, 7],
      [k - 1.2, 5, 2.4, 8, 3],
      [-k + 1.2, -2, 2.4, 14, 8],
      [-4, k - 1.2, 10, 2.4, 4],
    ]) {
      b.box([x, y, 34], sx, sy, top, 0, CASTLE_STONE_LIGHT);
    }
    // (the slits, the door facing the courtyard (+y))
    for (const side of SIDES) {
      for (const [u, z] of [
        [-4, 12],
        [4, 26],
        [0, 33],
      ]) {
        panel(b, k, k, side, u, 1, z, z + 3.4, WINDOW_DARK);
      }
    }
    panel(b, k, k, "front", 0, 4.4, -1, 7, WOOD_DARK, false, 0.35);
    panel(b, k, k, "front", 0, 5.6, 7, 8, CASTLE_STONE_DARK, false, 0.4);
    // (the ivy up its west side)
    for (const y of [-6, -1, 5]) {
      ivy(b, -k - 0.4, y, 20 + y, true);
    }
  });
  part(4, 1, 0, () => {
    b.box([-2, 1, -0.5], 4, 3.4, 3.2, 0.4, CASTLE_STONE);
    b.box([2.2, -1.4, -0.5], 3.4, 3, 2.6, -0.3, CASTLE_STONE_LIGHT);
    b.box([0.6, 2.8, -0.5], 2.6, 2.2, 2, 1.1, CASTLE_STONE_DARK);
    b.box([-1.2, -2.6, -0.5], 2.2, 2, 1.6, 0.7, CASTLE_STONE);
    b.blob([-2, 1, 3], 1.6, 0.8, IVY, 0.25);
    b.blob([3.2, 1.6, 0], 1.2, 0.8, CASTLE_STONE_DARK, 0.3);
  });
  part(8, 1, 0, () => stoneLookout(b));
}

/** The stone watchtower's shaft: its radius at its foot and under its parapet, the
 * parapet's top (as island.ts SOLID_VARIANTS castle 8: radius 8.6 with its footing) */
const LOOKOUT = { foot: 7.2, top: 6.4, deck: 36, rim: 7.8 };

/**
 * A stone watchtower on a crest (landmarks_hills.py, the castle's variant 8), ~50 high:
 * its round shaft tapering a little on a battered footing carried down under the
 * ground (footings.py PLINTHS), two string courses, arrow slits, its door facing the
 * road (+y) under a lit slit (lamp(): lit at night), a corbelled parapet with its
 * merlons, and on its top the signal fire in an iron basket on a stone post (its
 * flames and embers bright: glowing at night)
 */
function stoneLookout(b: LowPolyBuilder) {
  const { foot, top, deck, rim } = LOOKOUT;
  drum(b, 0, 0, FOOTING_Z, 3, foot + 1.4, foot + 0.6, 10, CASTLE_STONE_DARK);
  drum(b, 0, 0, 3, deck - 2, foot, top, 10, CASTLE_STONE, CASTLE_STONE_DARK);
  for (const z of [14, 26]) {
    const r = foot + ((top - foot) * (z - 3)) / (deck - 5);
    drum(b, 0, 0, z, z + 0.9, r + 0.35, r + 0.3, 10, CASTLE_STONE_LIGHT);
  }
  // (the corbels under the parapet, the parapet's ring, its floor)
  for (let k = 0; k < 10; k++) {
    const a = ((k + 0.5) / 10) * Math.PI * 2 + Math.PI / 2;
    b.box(
      [Math.cos(a) * (top + 0.4), Math.sin(a) * (top + 0.4), deck - 3.4],
      1.4,
      1.4,
      1.4,
      a,
      CASTLE_STONE_DARK
    );
  }
  drum(b, 0, 0, deck - 2, deck, top + 0.4, rim, 10, CASTLE_STONE_LIGHT);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    b.box(
      [Math.cos(a) * (rim - 0.9), Math.sin(a) * (rim - 0.9), deck - 0.1],
      2.6,
      1.6,
      k % 3 === 1 ? 2.4 : 3.2,
      a + Math.PI / 2,
      k % 2 ? CASTLE_STONE : CASTLE_STONE_LIGHT
    );
  }
  // (the slits looking out, the door and its lintel, the slit lit above it)
  for (const [a, z] of [
    [0.4, 10],
    [2.2, 19],
    [3.6, 12],
    [4.9, 22],
    [5.9, 30],
  ]) {
    const r = foot + ((top - foot) * (z - 3)) / (deck - 5) + 0.15;
    b.box(
      [Math.cos(a) * r, Math.sin(a) * r, z],
      0.8,
      0.5,
      2.8,
      a + Math.PI / 2,
      WINDOW_DARK
    );
  }
  b.box([0, foot - 0.25, 0], 3.4, 1.2, 6.4, 0, WOOD_DARK);
  b.box([0, foot, 6.3], 4.6, 1.4, 1, 0, CASTLE_STONE_DARK);
  lamp(b, 0, () => b.box([0, foot - 0.6, 15.5], 1.1, 1.2, 3, 0, WINDOW_DARK));
  // (a little ivy up its back)
  ivy(b, -foot * 0.6, -foot * 0.85, 14);
  // (the signal fire: its stone post, iron basket, logs, embers and flames)
  drum(b, 0, 0, deck, deck + 2.6, 1.6, 1.3, 6, CASTLE_STONE_DARK);
  drum(b, 0, 0, deck + 2.6, deck + 4.6, 2, 3.2, 8, NORD_IRON, POT_EMBER);
  for (const a of [0.3, 1.9, 3.5]) {
    b.prism(
      [Math.cos(a) * 2.4, Math.sin(a) * 2.4, deck + 4.2],
      [-Math.cos(a) * 1.4, -Math.sin(a) * 1.4, deck + 5.6],
      0.5,
      0.45,
      4,
      WOOD_DARK
    );
  }
  b.blob([0, 0, deck + 4.6], 2.4, 0.9, POT_EMBER, 0.2, true);
  for (const [x, y, r, h] of [
    [0, 0, 1.9, 7.5],
    [1.2, 0.8, 1.2, 5],
    [-1.1, 0.9, 1.2, 5.5],
    [0.3, -1.3, 1.1, 4.5],
  ]) {
    flame(b, x, y, deck + 4.8, r, h, FLAME);
  }
  glowBox(b, [0, 0, deck + 4.8], 2.2, 2.2, 3, FLAME);
}

const LEEK_WHITE = "#f1efdc";
const LEEK_ROOT = "#d9d2b4";
const LEEK_PALE = "#cfe3a0";
const LEEK_GREEN = "#4f9a3a";
const LEEK_DARK = "#2f6f2c";
const LEEK_BELL = "#a9d260";
const LEEK_GLOW = "#f2ffa6";
const CABBAGE = ["#8fc46a", "#6fae52", "#b5d98a", "#5a9a46"];
const PUMPKIN = "#e8781e";
const PUMPKIN_DARK = "#c05e12";
const PUMPKIN_STEM = "#5d7a2a";
const GOURD_GLOW = "#ffb340";
const GOURD_NECK = "#e08a24";
const FENCE_WHITE = "#fbf6e6";
const FENCE_WHITE_DARK = "#e2d9c0";

/**
 * Forêt Potage's circuit's own pieces (tools/hub/potage_lights.py), one per variant
 * (the prop's 6th number, a bit each), each within its solid (island.ts
 * SOLID_VARIANTS), its front +y (toward the track):
 *
 * - 1: a giant leek lamp, ~44 high: a white bulb and shaft (radius 3.4), green leaves
 *   fanned at its top, one arching over its front, a bell of leaves hanging from it,
 *   a glowing heart in the bell (bright: lit at night, a pool of light on the ground,
 *   the island's glow map);
 * - 2: a leek without a lamp, ~36 high;
 * - 4: a round cabbage (radius 7, ~9 high): a pale heart in darker open leaves;
 * - 8: three small pumpkins in a clump (the kart drives through);
 * - 16: a low wall's section, 16 long along x, its three thick logs ~10 high between
 *   two dark posts ~12 high (18 px on the island: seen from far along the track);
 * - 32: the same, its logs painted white (bright between its dark posts);
 * - 64: a gourd lantern hung from a wooden gallows, ~20 high, its arm toward its
 *   front, the orange gourd glowing (bright)
 */
function potagePropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => giantLeek(b, 1, true));
  part(2, 1, 0, () => giantLeek(b, 0.8, false));
  part(4, 1, 0, () => cabbage(b));
  part(8, 1, 0, () => pumpkins(b));
  part(16, 1, 0, () => logWall(b, [WOOD, WOOD_LIGHT, WOOD], WOOD_DARK));
  part(32, 1, 0, () =>
    logWall(b, [FENCE_WHITE, FENCE_WHITE_DARK, FENCE_WHITE], WOOD_DARK)
  );
  part(64, 1, 0, () => gourdLantern(b));
}

/** A leaf's blade from a through its bend m to its tip t, `w` wide at its bend */
function leafBlade(
  b: LowPolyBuilder,
  a: Vec,
  m: Vec,
  t: Vec,
  w: number,
  color: string,
  under: string
) {
  // (its width across its way, seen from above)
  const dx = t[0] - a[0];
  const dy = t[1] - a[1];
  const d = Math.hypot(dx, dy) || 1;
  const sx = (-dy / d) * w;
  const sy = (dx / d) * w;
  const l: Vec = [m[0] - sx, m[1] - sy, m[2]];
  const r: Vec = [m[0] + sx, m[1] + sy, m[2]];
  const a0: Vec = [a[0] - sx * 0.5, a[1] - sy * 0.5, a[2]];
  const a1: Vec = [a[0] + sx * 0.5, a[1] + sy * 0.5, a[2]];
  b.tri(a0, a1, r, color, true);
  b.tri(a0, r, l, color, true);
  b.tri(l, r, t, under, true);
}

/** A giant leek (see potagePropParts), `k` its size, its lamp or not */
function giantLeek(b: LowPolyBuilder, k: number, lit: boolean) {
  const top = 30 * k;
  // (the roots' skirt, the white bulb, the shaft paler then green)
  drum(b, 0, 0, -1, 1.6 * k, 4.6 * k, 3.6 * k, 8, LEEK_ROOT);
  drum(b, 0, 0, 1.6 * k, 9 * k, 3.6 * k, 3.2 * k, 8, LEEK_WHITE);
  drum(b, 0, 0, 9 * k, 19 * k, 3.2 * k, 2.8 * k, 8, LEEK_PALE);
  drum(b, 0, 0, 19 * k, top, 2.8 * k, 2.5 * k, 8, LEEK_GREEN, LEEK_DARK);
  // (the bulb's split sheath, a collar round the shaft)
  drum(b, 0, 0, 8.4 * k, 9.4 * k, 3.5 * k, 3.5 * k, 8, LEEK_ROOT);
  // (the leaves fanned at its top, drooping out)
  const fan: [number, number, number][] = [
    [Math.PI * 0.95, 13, 15],
    [Math.PI * 1.3, 11, 11],
    [Math.PI * 1.7, 12, 13],
    [Math.PI * 0.1, 10, 12],
    [Math.PI * 0.72, 9, 16],
    [Math.PI * 1.5, 5, 17],
  ];
  for (const [n, [a, out, up]] of fan.entries()) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    leafBlade(
      b,
      [c * 1.6 * k, s * 1.6 * k, top - 3 * k],
      [c * out * 0.55 * k, s * out * 0.55 * k, top + up * 0.75 * k],
      [c * out * k, s * out * k, top + (up - 7) * 0.6 * k],
      2.6 * k,
      n % 2 ? LEEK_GREEN : LEEK_DARK,
      LEEK_GREEN
    );
  }
  if (!lit) {
    // (a last leaf straight up)
    leafBlade(
      b,
      [0, 1.4 * k, top - 3 * k],
      [0, 3 * k, top + 10 * k],
      [0, 7 * k, top + 15 * k],
      2.4 * k,
      LEEK_GREEN,
      LEEK_DARK
    );
    return;
  }
  // (the leaf arching over its front, the bell hanging at its end)
  const arch: Vec[] = [
    [0, 1.2, top - 2],
    [0, 5.5, top + 8],
    [0, 11, top + 9],
    [0, 14, top + 3],
  ];
  for (let i = 0; i + 1 < arch.length; i++) {
    b.prism(arch[i], arch[i + 1], 1.5 - i * 0.3, 1.2 - i * 0.3, 5, LEEK_GREEN);
  }
  leafBlade(
    b,
    arch[0],
    [0, 7, top + 10.5],
    [0, 13, top + 8],
    3.4,
    LEEK_DARK,
    LEEK_GREEN
  );
  const by = 14;
  const bz = top - 9;
  // (the bell: a hood of leaves, wider at its open foot, petals round its rim)
  drum(b, 0, by, bz + 6, bz + 12.5, 5.6, 1.4, 7, LEEK_BELL, LEEK_GREEN);
  drum(b, 0, by, bz + 3.5, bz + 6, 6.6, 5.6, 7, LEEK_GREEN);
  for (let n = 0; n < 7; n++) {
    const a = (n / 7) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    b.tri(
      [Math.cos(a - 0.4) * 6.4, by + Math.sin(a - 0.4) * 6.4, bz + 3.6],
      [Math.cos(a + 0.4) * 6.4, by + Math.sin(a + 0.4) * 6.4, bz + 3.6],
      [c * 8.2, by + s * 8.2, bz + 0.8],
      n % 2 ? LEEK_BELL : LEEK_GREEN,
      true
    );
  }
  // (its glowing heart: lit at night)
  b.blob([0, by, bz + 5], 4.3, 4.6, LEEK_GLOW, 0.1, true);
}

/** A round cabbage (see potagePropParts) */
function cabbage(b: LowPolyBuilder) {
  b.blob([0, 0, 3.6], 5, 4.6, CABBAGE[2], 0.12);
  b.blob([0.4, -0.3, 5.4], 3.4, 3.2, CABBAGE[0], 0.15);
  // (the open leaves round its heart, the lowest lying on the ground)
  for (let n = 0; n < 7; n++) {
    const a = (n / 7) * Math.PI * 2 + 0.2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const low = n % 2 === 0;
    leafBlade(
      b,
      [c * 2.2, s * 2.2, 0.2],
      [c * (low ? 6.4 : 5.4), s * (low ? 6.4 : 5.4), low ? 2.6 : 5.2],
      [c * (low ? 8 : 5.6), s * (low ? 8 : 5.6), low ? 1.2 : 8.4],
      low ? 3.6 : 3.2,
      CABBAGE[low ? 3 : 1],
      CABBAGE[low ? 1 : 0]
    );
  }
}

/** Three small pumpkins in a clump (see potagePropParts) */
function pumpkins(b: LowPolyBuilder) {
  const clump: [number, number, number][] = [
    [-2.2, 0.4, 2.3],
    [2, -0.8, 1.8],
    [0.6, 2.6, 1.4],
  ];
  for (const [n, [x, y, r]] of clump.entries()) {
    b.blob([x, y, r * 0.62], r, r * 0.72, n % 2 ? PUMPKIN_DARK : PUMPKIN, 0.1);
    b.prism(
      [x, y, r * 1.2],
      [x + 0.3, y + 0.2, r * 1.2 + 0.9],
      0.34,
      0.24,
      4,
      PUMPKIN_STEM
    );
  }
}

/**
 * A low wall's section along x (see potagePropParts): three thick logs between two
 * posts standing over them (seen from far along the track)
 */
function logWall(b: LowPolyBuilder, logs: string[], post: string) {
  for (const x of [-6.8, 6.8]) {
    b.prism([x, 0, -1], [x, 0, 12.4], 1.5, 1.3, 5, post, WOOD_LIGHT);
  }
  for (const [n, color] of logs.entries()) {
    const z = 1.9 + n * 3.1;
    b.prism([-8, 0, z], [8, 0, z], 1.5, 1.5, 5, color, WOOD_LIGHT);
  }
}

/** A gourd lantern on its gallows (see potagePropParts) */
function gourdLantern(b: LowPolyBuilder) {
  b.prism([0, 0, -1], [0, 0, 20], 0.9, 0.7, 5, WOOD_DARK);
  b.prism([0, -0.6, 19], [0, 7, 20.4], 0.6, 0.5, 5, WOOD);
  b.prism([0, 0, 15], [0, 3.4, 19.6], 0.4, 0.4, 4, WOOD_DARK);
  // (its cord, the gourd: a neck over a round belly, glowing)
  b.prism([0, 6.2, 20], [0, 6.2, 16.6], 0.14, 0.14, 3, WOOD_DARK);
  b.prism([0, 6.2, 16.8], [0, 6.2, 15.6], 0.5, 0.8, 5, GOURD_NECK);
  b.blob([0, 6.2, 14.9], 1.25, 1.3, GOURD_GLOW, 0.06, true);
  b.blob([0, 6.2, 12.8], 2.1, 2.2, GOURD_GLOW, 0.06, true);
}

const POT_IRON = "#34323a";
const POT_IRON_DARK = "#24232a";
const POT_IRON_LIGHT = "#4a4852";
const SOUP = "#e8842c";
const SOUP_LIGHT = "#f4a447";
const HEARTH_STONE = "#8a8378";
const HEARTH_STONE_DARK = "#6c665e";
const HEARTH_ASH = "#4a4440";
const POT_EMBER = "#ff7a26";
const FLAME = "#ffc04a";
const STEAM = "#f2f0ea";
const CARROT = "#ee7a22";
const CARROT_DARK = "#c85e16";
const CARROT_CORE = "#f6a64a";
const CARROT_LEAF = "#5aa83a";
const CARROT_LEAF_DARK = "#3f8a2e";
const CARROT_SOIL = "#6b4a2e";
const CARROT_SOIL_DARK = "#533823";
const BROCCOLI_STALK = "#a9c97a";
const BROCCOLI_STALK_DARK = "#8db262";
const BROCCOLI = ["#3f7d32", "#4f9a3a", "#356b2a", "#5aa844"];
const PEA = "#7cc24a";
const ONION = "#efe4d0";
const ONION_SKIN = "#b0623a";
const POTATO = "#c9a064";

/** The soup pot's belly: its rings (radius, z), from its foot to its rim */
const POT_BELLY: readonly (readonly [number, number])[] = [
  [9, 8],
  [13, 10],
  [16, 13],
  [17.5, 17],
  [17.6, 22],
  [16.6, 26],
  [15.4, 29],
];

/**
 * Forêt Potage's soup kitchen (soup_forest.py), one piece per variant (the prop's 6th
 * number, a bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1: the great soup pot, ~55 high with its steam: a cast-iron cauldron on three legs
 *   over a log fire (its flames and embers glowing at night) in a ring of hearth stones
 *   (radius 23), full of an orange soup with carrot rounds and peas floating, a giant
 *   wooden ladle leaning out toward its front (+y), puffs of steam above;
 * - 2: a giant carrot, ~27 high: its orange shoulder out of a mound of soil (radius 6),
 *   its tall feathery leaves;
 * - 4: a giant broccoli tree, ~38 high: a pale stalk (radius 4) branching into a dome of
 *   dark green florets (radius ~14, from 17 up: the kart passes under its edge);
 * - 8: a heap of chopped vegetables (radius 6): carrot rounds, a halved onion,
 *   potatoes, peas
 */
function soupPropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => soupPot(b));
  part(2, 1, 0, () => giantCarrot(b));
  part(4, 1, 0, () => giantBroccoli(b));
  part(8, 1, 0, () => vegetableHeap(b));
}

/** The great soup pot on its hearth (see soupPropParts) */
function soupPot(b: LowPolyBuilder) {
  // (the hearth stones in a ring, the ash inside, carried down under the ground)
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    b.blob(
      [Math.cos(a) * 20.5, Math.sin(a) * 20.5, 0.4],
      2.4,
      1.9,
      k % 3 ? HEARTH_STONE : HEARTH_STONE_DARK,
      0.25
    );
  }
  drum(b, 0, 0, FOOTING_Z, 0.3, 19, 19, 14, HEARTH_ASH);
  // (the logs crossed under the pot, the embers, the flames: glowing at night)
  for (const a of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    b.prism([c * 12, s * 12, 0.8], [c * 2, s * 2, 3.4], 1.3, 1.1, 6, WOOD_DARK);
  }
  b.blob([0, 0, 0.6], 6, 1.6, POT_EMBER, 0.3, true);
  for (const [x, y, h, r] of [
    [0, 0, 9, 2.6],
    [2.6, 1.4, 6.5, 1.8],
    [-2.4, 1.8, 7, 1.9],
    [0.6, -2.8, 6, 1.7],
  ]) {
    b.prism([x, y, 1.5], [x * 0.6, y * 0.6, 1.5 + h], r, 0.15, 5, FLAME);
    glowBox(b, [x, y, 1.5], r * 1.2, r * 1.2, h * 0.5, FLAME);
  }
  // (the three legs, the belly in rings of drums, the rim, its two handles)
  for (const a of [Math.PI / 2, Math.PI / 2 + 2.094, Math.PI / 2 + 4.189]) {
    b.prism(
      [Math.cos(a) * 15, Math.sin(a) * 15, 0],
      [Math.cos(a) * 12, Math.sin(a) * 12, 12],
      1.4,
      1.8,
      5,
      POT_IRON_DARK
    );
  }
  const [r0, z0] = POT_BELLY[0];
  drum(b, 0, 0, z0 - 0.6, z0, 4, r0, 12, POT_IRON_DARK);
  for (let k = 0; k + 1 < POT_BELLY.length; k++) {
    const [ra, za] = POT_BELLY[k];
    const [rb, zb] = POT_BELLY[k + 1];
    drum(b, 0, 0, za, zb, ra, rb, 12, k % 2 ? POT_IRON : POT_IRON_LIGHT);
  }
  drum(b, 0, 0, 29, 30.6, 16.6, 16.4, 12, POT_IRON_DARK, SOUP);
  for (const x of [-1, 1]) {
    b.prism([x * 16.8, 0, 26], [x * 19.5, 0, 27.5], 1, 1, 5, POT_IRON_DARK);
    b.prism(
      [x * 19.5, -1.6, 27.5],
      [x * 19.5, 1.6, 27.5],
      0.9,
      0.9,
      5,
      POT_IRON
    );
  }
  // (carrot rounds, peas and a floret floating in the soup)
  for (const [x, y] of [
    [-6, 3],
    [4, -7],
    [8, 5],
    [-3, -9],
    [-10, -3],
  ]) {
    drum(b, x, y, 30.6, 31.3, 2.2, 2.2, 8, CARROT_DARK, CARROT);
  }
  for (const [x, y] of [
    [1, 6],
    [-8, 7],
    [10, -2],
    [6, -10],
    [-5, -4],
    [3, 1],
  ]) {
    b.blob([x, y, 31], 1, 0.8, PEA, 0.15);
  }
  b.blob([-1, -2, 31.2], 2.4, 1.6, BROCCOLI[1], 0.3);
  b.blob([2.5, 9, 31], 2, 1.2, SOUP_LIGHT, 0.2);
  // (the giant ladle: its bowl in the soup, its handle leaning out over the front)
  b.blob([2, 4, 30.6], 4.2, 1.4, WOOD, 0.1);
  b.prism([2, 4, 31], [4, 19, 47], 0.9, 0.8, 6, WOOD_LIGHT);
  b.prism([4, 19, 47], [4.3, 21, 49.2], 1.1, 0.9, 6, WOOD);
  // (the steam puffing above)
  for (const [x, y, z, r] of [
    [-3, -2, 36, 5],
    [-6, -4, 42, 4.2],
    [-3, -7, 48, 3.4],
    [-7, -9, 53, 2.6],
    [5, -3, 38, 3.6],
  ]) {
    b.blob([x, y, z], r, r * 0.75, STEAM, 0.2);
  }
}

/** A giant carrot in its mound of soil (see soupPropParts) */
function giantCarrot(b: LowPolyBuilder) {
  b.blob([0, 0, 0], 6, 2.2, CARROT_SOIL, 0.25);
  b.blob([1.5, -1, 0.4], 3, 1.4, CARROT_SOIL_DARK, 0.3);
  drum(b, 0, 0, -1, 4, 4.4, 4.6, 9, CARROT);
  drum(b, 0, 0, 4, 7, 4.6, 3.4, 9, CARROT);
  drum(b, 0, 0, 7, 8, 3.4, 2.4, 9, CARROT, CARROT_CORE);
  for (const z of [0.5, 2.2]) {
    drum(b, 0, 0, z, z + 0.35, 4.6, 4.65, 9, CARROT_DARK);
  }
  // (the leaves: stalks splaying out, feathery fronds along their top)
  for (const [a, lean, h] of [
    [0, 0, 27],
    [0.6, 1.2, 24],
    [2.2, 1, 22],
    [3.4, 1.3, 19],
    [4.2, 0.9, 23],
    [5.5, 1.1, 20],
  ]) {
    const tx = Math.cos(a) * lean * 3.5;
    const ty = Math.sin(a) * lean * 3.5;
    b.prism(
      [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 7.5],
      [tx, ty, h - 4],
      0.4,
      0.25,
      4,
      CARROT_LEAF
    );
    b.blob([tx, ty, h - 5], 2.6, 3.4, CARROT_LEAF, 0.35);
    b.blob([tx * 0.75, ty * 0.75, h - 9], 2.1, 2.4, CARROT_LEAF_DARK, 0.35);
  }
}

/** A giant broccoli tree (see soupPropParts) */
function giantBroccoli(b: LowPolyBuilder) {
  b.prism([0, 0, -1], [0, 0, 15], 4, 3.1, 7, BROCCOLI_STALK);
  drum(b, 0, 0, -1, 1.2, 4, 3.8, 7, BROCCOLI_STALK_DARK);
  for (const [a, r] of [
    [0.3, 7],
    [2.4, 7.5],
    [4.4, 6.5],
  ]) {
    b.prism(
      [0, 0, 13],
      [Math.cos(a) * r, Math.sin(a) * r, 21],
      1.8,
      1.3,
      6,
      BROCCOLI_STALK
    );
  }
  // (the crown: a dome of florets, the lower ones wider)
  b.blob([0, 0, 24], 12.5, 7, BROCCOLI[2], 0.2);
  for (const [k, [x, y, z, r]] of [
    [0, 0, 31, 6.5],
    [7, 2, 27, 5.5],
    [-6, 5, 27.5, 5.5],
    [-3, -7, 27, 5.6],
    [5, -6, 28.5, 5],
    [9, -2, 23, 4.6],
    [-9, -2, 23.5, 4.6],
    [2, 9, 23, 4.8],
    [-2, 3, 33, 4.4],
    [3, -2, 33.5, 4],
  ].entries()) {
    b.blob([x, y, z], r, r * 0.8, BROCCOLI[k % BROCCOLI.length], 0.3);
  }
  // (the small florets budding all over the dome's top)
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.3;
    const r = k % 2 ? 9 : 5.5;
    b.blob(
      [Math.cos(a) * r, Math.sin(a) * r, 34.5 - r * 0.7],
      2.6,
      2.2,
      BROCCOLI[(k + 1) % BROCCOLI.length],
      0.3
    );
  }
}

/** A heap of chopped vegetables (see soupPropParts) */
function vegetableHeap(b: LowPolyBuilder) {
  for (const [x, y, z, tilt] of [
    [-3, 1, 0, 0],
    [-1.4, 2.6, 0, 0.4],
    [-3.6, -1.4, 0.6, 0.9],
    [-2, 0, 1.1, 0.2],
  ]) {
    b.prism(
      [x, y, z],
      [x + tilt * 0.8, y, z + 0.9],
      1.8,
      1.8,
      8,
      CARROT_DARK,
      CARROT_CORE
    );
  }
  b.blob([2.6, -1, 0], 2.8, 2.6, ONION_SKIN, 0.12);
  drum(b, 2.6, -1, 0, 1.6, 2.7, 2.6, 9, ONION, ONION);
  b.blob([1, 3, 0.6], 2, 1.5, POTATO, 0.25);
  b.blob([3.6, 2.6, 0.4], 1.6, 1.2, POTATO, 0.25);
  for (const [x, y] of [
    [0, -3.6],
    [-0.6, -2.4],
    [0.8, -4.2],
    [-4.4, 2.4],
    [4.6, 0.4],
  ]) {
    b.blob([x, y, 0.5], 0.7, 0.6, PEA, 0.15);
  }
}

const NORD_WOOD = "#5c4030";
const NORD_WOOD_DARK = "#3f2b20";
const NORD_WOOD_LIGHT = "#8a643f";
const NORD_ROOF = "#4d4242";
const NORD_ROOF_DARK = "#3a3132";
const NORD_STONE = "#7f8791";
const NORD_STONE_DARK = "#626973";
const NORD_GOLD = "#d9a441";
const NORD_IRON = "#3c3f46";
const RUNE_GLOW = "#8ad0ff";
const HALL_FIRE = "#ffb04a";
const BRAZIER_FLAME = "#ff8a2a";
const BRAZIER_CORE = "#ffd860";
const SAIL_RED = "#b03a30";
const GHOST_BARK = "#9fb2c2";
const GHOST_BARK_DARK = "#7f93a4";
const GHOST_GLOW = "#bfe6ff";
const NORD_SHIELDS = ["#b8352c", "#2f5c9c", "#e6dcc4", "#d6a637", "#3f7a4a"];

/**
 * A flat disc at c, its face turned along (nx, ny) (a unit vector in the ground's
 * plane): `sides` triangles round its centre
 */
function disc(
  b: LowPolyBuilder,
  c: Vec,
  nx: number,
  ny: number,
  r: number,
  sides: number,
  color: string
) {
  const ring: Vec[] = Array.from({ length: sides + 1 }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return [
      c[0] - ny * Math.cos(a) * r,
      c[1] + nx * Math.cos(a) * r,
      c[2] + Math.sin(a) * r,
    ];
  });
  for (let i = 0; i < sides; i++) {
    b.tri(c, ring[i], ring[i + 1], color, true);
  }
}

/**
 * A round shield at c facing along (nx, ny): its painted face, its wooden back and
 * rim, its iron boss
 */
function roundShield(
  b: LowPolyBuilder,
  c: Vec,
  nx: number,
  ny: number,
  r: number,
  color: string
) {
  const t = 0.3;
  const front: Vec = [c[0] + nx * t, c[1] + ny * t, c[2]];
  const back: Vec = [c[0] - nx * t, c[1] - ny * t, c[2]];
  b.prism(back, front, r, r, 10, NORD_WOOD_DARK, color);
  disc(b, back, -nx, -ny, r, 10, NORD_WOOD);
  b.blob(
    [front[0] + nx * 0.25, front[1] + ny * 0.25, c[2]],
    r * 0.26,
    r * 0.26,
    NORD_IRON,
    0.1
  );
}

/** A flame: a bright four-sided spike from its base (x, y, z), r wide, h high */
function flame(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  color: string
) {
  const base: Vec[] = [0, 1, 2, 3].map((k) => {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
  });
  const tip: Vec = [x + r * 0.15, y - r * 0.1, z + h];
  for (let k = 0; k < 4; k++) {
    b.tri(base[k], base[(k + 1) % 4], tip, color, true, true);
  }
}

/**
 * A slab standing in the plane y = 0, from its outline in (x, z) (convex, in turn),
 * between y0 and y1: its two faces and its edges
 */
function slab(
  b: LowPolyBuilder,
  outline: [number, number][],
  y0: number,
  y1: number,
  color: string,
  edge: string
) {
  for (let i = 1; i + 1 < outline.length; i++) {
    for (const y of [y0, y1]) {
      b.tri(
        [outline[0][0], y, outline[0][1]],
        [outline[i][0], y, outline[i][1]],
        [outline[i + 1][0], y, outline[i + 1][1]],
        color,
        true
      );
    }
  }
  for (const [i, [x0, z0]] of outline.entries()) {
    const [x1, z1] = outline[(i + 1) % outline.length];
    quad(b, [x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], edge);
  }
}

/**
 * A glowing stroke on a face y = constant, from (x0, z0) to (x1, z1), w wide (or a
 * painted one: its `color`, not `bright`)
 */
function runeStroke(
  b: LowPolyBuilder,
  y: number,
  from: [number, number],
  to: [number, number],
  w = 0.36,
  color = RUNE_GLOW,
  bright = true
) {
  const [x0, z0] = from;
  const [x1, z1] = to;
  const length = Math.hypot(x1 - x0, z1 - z0) || 1;
  const nx = (-(z1 - z0) / length) * (w / 2);
  const nz = ((x1 - x0) / length) * (w / 2);
  quad(
    b,
    [x0 + nx, y, z0 + nz],
    [x1 + nx, y, z1 + nz],
    [x1 - nx, y, z1 - nz],
    [x0 - nx, y, z0 - nz],
    color,
    bright,
    true
  );
}

/**
 * The hall's numbers (model units): its walls' half width at their middle and at the
 * gables (bowed), its half length, the walls' foot and top, the eaves' overhang and
 * height, the ridge's height at its middle and at its ends (a saddle)
 */
const LONGHALL = {
  mid: 14,
  end: 12,
  half: 34,
  foot: 1.2,
  top: 12.6,
  overhang: 2.6,
  eave: 12,
  ridge: 31,
  ridgeEnd: 34.5,
};

/** The hall's walls' half width at y (bowed: widest at its middle) */
function hallHalf(y: number): number {
  const t = y / LONGHALL.half;
  return LONGHALL.mid - (LONGHALL.mid - LONGHALL.end) * t * t;
}

/** The hall's ridge's height at y (lowest at its middle, its ends raised) */
function hallRidge(y: number): number {
  const t = y / LONGHALL.half;
  return LONGHALL.ridge + (LONGHALL.ridgeEnd - LONGHALL.ridge) * t * t;
}

/** The hall's roof's height over (x, y) */
function hallRoof(x: number, y: number): number {
  const reach = hallHalf(y) + LONGHALL.overhang;
  return (
    LONGHALL.eave + (hallRidge(y) - LONGHALL.eave) * (1 - Math.abs(x) / reach)
  );
}

/**
 * Valhalla's great hall (valhalla_hall.py), its front (+y) toward the site: bowed
 * walls of dark tarred planks on a stone plinth (carried down under the ground),
 * raking posts along them, round shields hung under the eaves, a long roof of dark
 * shingles whose ridge sags between its raised ends, crossed carved bargeboards at
 * both gables ending in gilded dragon heads; its front doors open on the fire inside
 * (glowing at night), a few glowing slits under the eaves. Within half 17 x 37
 * (island.ts SOLID_VARIANTS)
 */
function greatHall(b: LowPolyBuilder) {
  const { half, foot, top, overhang, eave, ridgeEnd } = LONGHALL;
  b.box([0, 0, FOOTING_Z], 30, 71, foot - FOOTING_Z, 0, NORD_STONE);
  b.box([0, 0, foot - 0.4], 29.2, 70, 0.4, 0, NORD_STONE_DARK);
  // The bowed walls: planks in strips, a dark sill
  const n = 12;
  for (let k = 0; k < n; k++) {
    const y0 = -half + (2 * half * k) / n;
    const y1 = -half + (2 * half * (k + 1)) / n;
    const color = k % 2 ? NORD_WOOD : NORD_WOOD_DARK;
    for (const s of [-1, 1]) {
      const x0 = s * hallHalf(y0);
      const x1 = s * hallHalf(y1);
      quad(
        b,
        [x0, y0, foot],
        [x1, y1, foot],
        [x1, y1, top],
        [x0, y0, top],
        color
      );
      quad(
        b,
        [x0 * 1.01, y0, foot],
        [x1 * 1.01, y1, foot],
        [x1 * 1.01, y1, foot + 1.4],
        [x0 * 1.01, y0, foot + 1.4],
        NORD_STONE_DARK
      );
    }
  }
  // (the gables: their walls up to the roof, boards on them)
  for (const s of [-1, 1]) {
    const y = s * half;
    const w = hallHalf(y);
    const outline: Vec[] = [
      [-w, y, foot],
      [w, y, foot],
      [w, y, hallRoof(w, y)],
      [0, y, hallRidge(y) - 0.3],
      [-w, y, hallRoof(w, y)],
    ];
    for (let i = 1; i + 1 < outline.length; i++) {
      b.tri(outline[0], outline[i], outline[i + 1], NORD_WOOD, true);
    }
    for (const x of [-8, -4.5, 4.5, 8]) {
      const zt = hallRoof(x, y) - 0.4;
      const yy = y + s * 0.2;
      quad(
        b,
        [x - 0.4, yy, foot],
        [x + 0.4, yy, foot],
        [x + 0.4, yy, zt],
        [x - 0.4, yy, zt],
        NORD_WOOD_DARK
      );
    }
  }
  // The roof: its two sides in three courses each, past the gables
  const m = 14;
  for (let k = 0; k < m; k++) {
    const y0 = -half - 1.5 + ((2 * half + 3) * k) / m;
    const y1 = -half - 1.5 + ((2 * half + 3) * (k + 1)) / m;
    for (const s of [-1, 1]) {
      const p = (y: number, t: number): Vec => {
        const reach = hallHalf(y) + overhang;
        return [s * reach * (1 - t), y, eave + (hallRidge(y) - eave) * t];
      };
      for (let c = 0; c < 3; c++) {
        quad(
          b,
          p(y0, c / 3),
          p(y1, c / 3),
          p(y1, (c + 1) / 3),
          p(y0, (c + 1) / 3),
          (c + k) % 2 ? NORD_ROOF : NORD_ROOF_DARK,
          false,
          true
        );
      }
    }
    // (the ridge's cap)
    b.prism(
      [0, y0, hallRidge(y0) + 0.2],
      [0, y1, hallRidge(y1) + 0.2],
      0.7,
      0.7,
      4,
      NORD_WOOD_DARK
    );
  }
  // (the smoke vent on the ridge's middle)
  b.box([0, 0, hallRidge(0) - 0.5], 3, 5, 2.4, 0, NORD_WOOD_DARK);
  b.box([0, 0, hallRidge(0) + 1.9], 4, 6, 0.6, 0, NORD_ROOF_DARK);
  // The raking posts along the walls, up to the eaves
  for (const y of [-26, -13, 0, 13, 26]) {
    for (const s of [-1, 1]) {
      const w = hallHalf(y);
      b.prism(
        [s * (w + 2.5), y, -0.5],
        [s * (w + 0.4), y, eave - 0.6],
        0.5,
        0.45,
        5,
        NORD_WOOD_LIGHT
      );
    }
  }
  // The shields under the eaves, both walls
  let paint = 0;
  for (let y = -29; y <= 29; y += 6.5) {
    for (const s of [-1, 1]) {
      roundShield(
        b,
        [s * (hallHalf(y) + 0.35), y, 8],
        s,
        0,
        2.2,
        NORD_SHIELDS[paint++ % NORD_SHIELDS.length]
      );
    }
  }
  // The glowing slits under the eaves (the fire inside)
  for (const y of [-20, -6.5, 6.5, 20]) {
    for (const s of [-1, 1]) {
      const x = s * (hallHalf(y) + 0.3);
      quad(
        b,
        [x, y - 1.2, 9.8],
        [x, y + 1.2, 9.8],
        [x, y + 1.2, 11],
        [x, y - 1.2, 11],
        HALL_FIRE,
        true
      );
    }
  }
  // The doors: the front's wide open on the fire, its carved posts and lintel, gilded
  // knots over it; the back's closed
  const front = half + 0.25;
  quad(
    b,
    [-3.2, front, foot],
    [3.2, front, foot],
    [3.2, front, foot + 9],
    [-3.2, front, foot + 9],
    HALL_FIRE,
    true
  );
  for (const x of [-3.9, 3.9]) {
    b.box([x, front + 0.2, foot - 0.2], 1.4, 1.2, 10.4, 0, NORD_WOOD_LIGHT);
    b.blob([x, front + 0.7, foot + 10.4], 0.9, 0.9, NORD_GOLD, 0.15);
  }
  b.box([0, front + 0.2, foot + 9], 9.2, 1.2, 1.4, 0, NORD_WOOD_LIGHT);
  for (const x of [-2.2, 0, 2.2]) {
    b.blob([x, front + 0.8, foot + 11.6], 0.8, 0.8, NORD_GOLD, 0.2);
  }
  panel(
    b,
    0,
    half,
    "back",
    0,
    4.4,
    foot,
    foot + 7.5,
    NORD_WOOD_DARK,
    false,
    0.3
  );
  // The crossed bargeboards at both gables, their dragon heads
  for (const s of [-1, 1]) {
    const y = s * (half + 1.7);
    const reach = hallHalf(s * half) + overhang;
    const apex = ridgeEnd + 0.4;
    const slope = (apex - eave) / reach;
    for (const side of [-1, 1]) {
      const start: Vec = [side * reach, y, eave - 0.3];
      const tip: Vec = [-side * 4.2, y, apex + 4.2 * slope];
      b.prism(start, tip, 0.55, 0.45, 4, NORD_WOOD_LIGHT);
      const curl: Vec = [-side * 5.6, y, apex + 4.2 * slope + 2.4];
      b.prism(tip, curl, 0.5, 0.35, 4, NORD_WOOD_LIGHT);
      b.blob(curl, 0.9, 0.7, NORD_GOLD, 0.2);
    }
  }
}

/**
 * Valhalla's longship drawn up on its rollers (valhalla_hall.py), along y, its dragon
 * prow toward +y: a clinker hull in strakes, its sheer rising to the stem and the
 * curled stern, a deck, the mast and its striped sail, a row of shields along each
 * gunwale, props holding it upright (`beached`; afloat, none: the Viking village's
 * drakkar). Within half 10 x 34 (island.ts SOLID_VARIANTS)
 */
function longship(
  b: LowPolyBuilder,
  beached = true,
  shield: typeof roundShield = roundShield
) {
  const half = 30;
  const beam = (y: number) =>
    Math.max(0.4, 7 * Math.pow(Math.max(0, 1 - (y / half) ** 2), 0.7));
  const sheer = (y: number) => 7.5 + 4 * (y / half) ** 4;
  const keel = (y: number) => 1.4 + 1.4 * (y / half) ** 2;
  const deckAt = (y: number) => keel(y) + (sheer(y) - keel(y)) * 0.55;
  // (keel, bilge, wale, gunwale: across, up the side)
  const across = [0, 0.78, 0.95, 1];
  const up = [0, 0.3, 0.65, 1];
  const strakes = [NORD_WOOD_DARK, NORD_WOOD, NORD_WOOD_DARK];
  const n = 16;
  for (let k = 0; k < n; k++) {
    const y0 = -half + (2 * half * k) / n;
    const y1 = -half + (2 * half * (k + 1)) / n;
    for (const s of [-1, 1]) {
      const at = (y: number, t: number): Vec => [
        s * beam(y) * across[t],
        y,
        keel(y) + (sheer(y) - keel(y)) * up[t],
      ];
      for (let t = 0; t < 3; t++) {
        quad(b, at(y0, t), at(y1, t), at(y1, t + 1), at(y0, t + 1), strakes[t]);
      }
      // (the gunwale's rail)
      b.prism(
        [s * beam(y0), y0, sheer(y0)],
        [s * beam(y1), y1, sheer(y1)],
        0.3,
        0.3,
        4,
        NORD_WOOD_LIGHT
      );
    }
    // (the deck)
    const w0 = beam(y0) * 0.9;
    const w1 = beam(y1) * 0.9;
    quad(
      b,
      [-w0, y0, deckAt(y0)],
      [w0, y0, deckAt(y0)],
      [w1, y1, deckAt(y1)],
      [-w1, y1, deckAt(y1)],
      NORD_WOOD_LIGHT
    );
  }
  // The stem and its dragon head (+y), its eyes glowing; the curled stern (-y)
  const end = sheer(half);
  const prow: Vec[] = [
    [0, half, end],
    [0, half + 1.6, end + 4],
    [0, half + 1.4, end + 7.5],
  ];
  b.prism(prow[0], prow[1], 0.9, 0.8, 5, NORD_WOOD_DARK);
  b.prism(prow[1], prow[2], 0.8, 0.8, 5, NORD_WOOD_DARK);
  b.prism(prow[2], [0, half + 3.6, end + 8.6], 1.1, 0.45, 5, NORD_WOOD_DARK);
  b.blob([0, half + 1.3, end + 8.4], 1, 1, NORD_GOLD, 0.2);
  for (const x of [-0.55, 0.55]) {
    b.blob([x, half + 2.4, end + 8.9], 0.3, 0.3, RUNE_GLOW, 0, true);
  }
  const stern: Vec[] = [
    [0, -half, end],
    [0, -half - 1.6, end + 3.6],
    [0, -half - 0.8, end + 6.2],
    [0, -half + 0.8, end + 6],
  ];
  for (let k = 0; k + 1 < stern.length; k++) {
    b.prism(
      stern[k],
      stern[k + 1],
      0.8 - k * 0.15,
      0.65 - k * 0.15,
      5,
      NORD_WOOD_DARK
    );
  }
  // The mast, its yard and the striped sail, filled a little toward the prow
  b.prism([0, 2, deckAt(2)], [0, 2, 30], 0.6, 0.4, 6, NORD_WOOD_DARK);
  b.prism([-9, 2, 27], [9, 2, 27], 0.35, 0.35, 5, NORD_WOOD_DARK);
  const fill = (x: number) => 2.2 * (1 - (x / 9) ** 2);
  const stripes = 6;
  for (let k = 0; k < stripes; k++) {
    const x0 = -8.5 + (17 * k) / stripes;
    const x1 = -8.5 + (17 * (k + 1)) / stripes;
    const color = k % 2 ? TRIM : SAIL_RED;
    quad(
      b,
      [x0, 2.3, 26.8],
      [x1, 2.3, 26.8],
      [x1, 2.3 + fill(x1), 20],
      [x0, 2.3 + fill(x0), 20],
      color,
      false,
      true
    );
    quad(
      b,
      [x0, 2.3 + fill(x0), 20],
      [x1, 2.3 + fill(x1), 20],
      [x1, 2.3 + fill(x1) * 0.4, 13],
      [x0, 2.3 + fill(x0) * 0.4, 13],
      color,
      false,
      true
    );
  }
  // The shields along both gunwales
  let paint = 0;
  for (let y = -20; y <= 20; y += 5) {
    for (const s of [-1, 1]) {
      shield(
        b,
        [s * (beam(y) + 0.3), y, sheer(y) - 1.4],
        s,
        0,
        1.6,
        NORD_SHIELDS[paint++ % NORD_SHIELDS.length]
      );
    }
  }
  // The rollers under its keel, the props holding it upright
  if (!beached) {
    return;
  }
  for (const y of [-17, 0, 17]) {
    b.prism([-8, y, 0.7], [8, y, 0.7], 0.7, 0.7, 6, WOOD_DARK);
  }
  for (const y of [-10, 10]) {
    for (const s of [-1, 1]) {
      b.prism(
        [s * 9.6, y, -0.5],
        [s * beam(y) * 0.85, y, 4.6],
        0.35,
        0.35,
        4,
        NORD_WOOD_LIGHT
      );
    }
  }
}

/**
 * Valhalla's hall and its longship (valhalla_hall.py), one per variant (the prop's
 * 6th number, a bit each): the great hall (1, see greatHall), the longship drawn up on
 * its rollers (2, see longship)
 */
function longhallParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => greatHall(b));
  part(2, 1, 0, () => longship(b));
}

/**
 * Valhalla's small pieces (valhalla_hall.py), one per variant (the prop's 6th number,
 * a bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1: a runestone, grey, its front (+y) carved with a serpent's band and runes glowing
 *   blue (the circuit's own), a few on its back;
 * - 2: an iron brazier on its three legs, its coals and flames glowing;
 * - 4: a shield rack: two posts and a rail, three round shields hung on it, a spear;
 * - 8: a palisade's section along x, 24 long: sharpened stakes, two rails behind;
 * - 16: the palisade's gate: two carved posts 22 apart ending in dragon heads, the
 *   lintel and its shield, runes glowing on the posts (the kart drives between them);
 * - 32: a spectral tree, pale, bare, its twigs' tips glowing
 */
function nordPropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => runestone(b));
  part(2, 1, 0, () => {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.3;
      b.prism(
        [Math.cos(a) * 2.1, Math.sin(a) * 2.1, -0.5],
        [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 5.2],
        0.25,
        0.22,
        4,
        NORD_IRON
      );
    }
    drum(b, 0, 0, 4.8, 6.6, 1, 2.3, 8, NORD_IRON);
    drum(b, 0, 0, 6.3, 6.6, 2.1, 2.1, 8, EMBER, EMBER, true);
    flame(b, 0, 0, 6.5, 1.4, 4.6, BRAZIER_FLAME);
    flame(b, 0.2, 0.1, 6.5, 0.8, 3.2, BRAZIER_CORE);
    flame(b, -1, 0.6, 6.5, 0.6, 2.4, BRAZIER_FLAME);
    flame(b, 0.9, -0.7, 6.5, 0.55, 2, BRAZIER_CORE);
  });
  part(4, 1, 0, () => {
    for (const x of [-6, 6]) {
      b.prism([x, 0, -1], [x, 0, 8], 0.45, 0.4, 5, NORD_WOOD_DARK);
    }
    b.prism([-6.4, 0.4, 7], [6.4, 0.4, 7], 0.35, 0.35, 4, NORD_WOOD);
    for (const [k, x] of [-4, 0, 4].entries()) {
      roundShield(
        b,
        [x, 0.9, 4.6],
        0,
        1,
        2.2,
        NORD_SHIELDS[(k * 2 + 1) % NORD_SHIELDS.length]
      );
    }
    b.prism([5.2, -0.9, 0], [6.5, 0.5, 11], 0.18, 0.18, 4, WOOD_DARK);
    b.prism([6.5, 0.5, 11], [6.62, 0.63, 12.6], 0.35, 0.02, 4, NORD_IRON);
  });
  part(8, 1, 0, () => {
    for (let k = 0; k < 7; k++) {
      const x = -10.3 + k * 3.43;
      const h = 10 + (k % 3) * 0.9 - (k === 4 ? 0.7 : 0);
      const color = k % 2 ? NORD_WOOD : NORD_WOOD_DARK;
      b.prism([x, 0, -6], [x, 0, h], 1.7, 1.6, 6, color);
      b.prism([x, 0, h], [x, 0, h + 2.2], 1.6, 0.05, 6, NORD_WOOD_LIGHT);
    }
    for (const z of [3, 7.5]) {
      b.prism([-11.5, -1.4, z], [11.5, -1.4, z], 0.4, 0.4, 4, NORD_WOOD_DARK);
    }
  });
  part(16, 1, 0, () => palisadeGate(b));
  part(32, 1, 0, () => ghostTree(b));
}

/** A runestone (see nordPropParts, its variant 1) */
function runestone(b: LowPolyBuilder) {
  const outline: [number, number][] = [
    [-2.5, -2],
    [2.5, -2],
    [2.8, 6.5],
    [2.1, 10.2],
    [0.6, 11.8],
    [-1.5, 11.2],
    [-2.6, 7.8],
  ];
  slab(b, outline, -0.9, 0.9, NORD_STONE, NORD_STONE_DARK);
  // (the serpent's band round the front, inside its edge; the runes in it)
  const band: [number, number][] = [
    [-1.7, 0.4],
    [-1.9, 7.4],
    [-1.1, 10],
    [0.5, 10.9],
    [1.6, 9.6],
    [2, 6.2],
    [1.7, 0.4],
  ];
  for (let k = 0; k + 1 < band.length; k++) {
    runeStroke(b, 0.93, band[k], band[k + 1]);
  }
  const front: [number, number][][] = [
    [
      [-0.8, 2],
      [-0.8, 5],
    ],
    [
      [-0.8, 4],
      [0, 3.2],
    ],
    [
      [0.6, 1.8],
      [0.6, 4.8],
    ],
    [
      [0.6, 4.8],
      [1.2, 4],
    ],
    [
      [-0.6, 6],
      [0.8, 7.6],
    ],
    [
      [0.8, 6],
      [-0.6, 7.6],
    ],
  ];
  for (const [from, to] of front) {
    runeStroke(b, 0.93, from, to, 0.3);
  }
  const back: [number, number][][] = [
    [
      [-0.6, 3],
      [-0.6, 7],
    ],
    [
      [0.7, 3],
      [0.7, 7],
    ],
    [
      [-0.6, 5],
      [0.7, 6],
    ],
  ];
  for (const [from, to] of back) {
    runeStroke(b, -0.93, from, to, 0.3);
  }
  b.blob([1.2, 0.5, 0.2], 1.1, 0.7, MOSS, 0.3);
}

/** The palisade's gate (see nordPropParts, its variant 16) */
function palisadeGate(b: LowPolyBuilder) {
  for (const s of [-1, 1]) {
    const x = s * 11;
    b.prism([x, 0, -4], [x, 0, 21], 1.8, 1.6, 8, NORD_WOOD_DARK);
    // (the post's head curling out, a gilded dragon's head)
    b.prism([x, 0, 21], [x + s * 1.6, 0, 24], 1.2, 0.8, 6, NORD_WOOD_DARK);
    b.prism(
      [x + s * 1.6, 0, 24],
      [x + s * 2.4, 0.6, 24.6],
      0.8,
      0.4,
      5,
      NORD_WOOD_DARK
    );
    b.blob([x + s * 1.9, 0.2, 24.5], 0.9, 0.8, NORD_GOLD, 0.2);
    // (its runes down the front)
    for (let z = 5; z < 16; z += 3.2) {
      runeStroke(b, 1.72, [x - 0.4, z], [x + 0.4, z + 1.2], 0.28);
      runeStroke(b, 1.72, [x - 0.4, z + 1.2], [x + 0.4, z], 0.28);
    }
  }
  b.box([0, 0, 18], 25, 2.2, 2, 0, NORD_WOOD);
  b.box([0, 0, 20], 26, 2.6, 0.6, 0, NORD_WOOD_DARK);
  roundShield(b, [0, 1.4, 19], 0, 1, 2.6, NORD_SHIELDS[0]);
}

/** A spectral tree (see nordPropParts, its variant 32) */
function ghostTree(b: LowPolyBuilder) {
  b.prism([0, 0, -1], [0.3, 0.2, 13], 1.7, 0.95, 6, GHOST_BARK);
  b.prism([0.3, 0.2, 13], [-0.6, 0.8, 22], 0.95, 0.35, 5, GHOST_BARK);
  const twigs: [Vec, Vec, number][] = [
    [[0.2, 0.1, 9], [5.5, -1.5, 16], 0.5],
    [[5.5, -1.5, 16], [8.2, -0.5, 20.5], 0.28],
    [[0.3, 0.2, 12], [-5.8, 2, 17.5], 0.5],
    [[-5.8, 2, 17.5], [-7.6, 0.6, 22.6], 0.26],
    [[-0.3, 0.5, 17], [3.4, 3.6, 24.5], 0.35],
    [[-0.5, 0.7, 19], [-3.6, -3, 25], 0.3],
    [[0.25, 0.15, 6], [-3.4, -3.2, 10.5], 0.38],
  ];
  for (const [from, to, r] of twigs) {
    b.prism(from, to, r, r * 0.4, 4, GHOST_BARK_DARK);
  }
  const tips: Vec[] = [
    [8.2, -0.5, 20.5],
    [-7.6, 0.6, 22.6],
    [3.4, 3.6, 24.5],
    [-3.6, -3, 25],
    [-0.6, 0.8, 22],
    [-3.4, -3.2, 10.5],
  ];
  for (const tip of tips) {
    b.blob(tip, 0.6, 0.6, GHOST_GLOW, 0.2, true);
  }
}

// ---- Valhalla's crater (tools/hub/valhalla_decor.py) ----

const HEL_MIST = "#bfeedb";
const HEL_MIST_LIGHT = "#e2f6ee";
/** The crater's mist's sheets: x, y, radius, height, z (model units) */
const HEL_MIST_SHEETS: [number, number, number, number, number][] = [
  [0, 0, 13, 2.2, 1.6],
  [-11, 5, 9, 1.8, 2.2],
  [10, -6, 10, 2, 1.8],
  [4, 9, 8, 1.6, 3.2],
  [-7, -9, 8.5, 1.7, 2.8],
];
const HEL_BLOCK = "#4c505d";
const HEL_BLOCK_DARK = "#363941";
const HEL_SNOW = "#e6edf4";
const HEL_WOOD = "#332c2e";
const HEL_WOOD_LIGHT = "#51464a";
const HEL_BANNER = "#1f5148";
const HEL_BANNER_DARK = "#163a34";
const HEL_BANNER_MARK = "#a9e6cf";
const FROST_BARK = "#4b474e";
const FROST_BARK_DARK = "#37343a";
const FROST_WHITE = "#e2ecf4";
const SPIRIT_GLOW = "#8dffcc";
const SPIRIT_CORE = "#dcfff0";

/**
 * A low wall's section along x (16 long): three blocks of dark stone, a cap of snow
 * on each, runes glowing blue on both faces (`runes`). Within ±8 x ±1.9
 * (island.ts SOLID_VARIANTS)
 */
function runeBlocks(b: LowPolyBuilder, runes: boolean) {
  const blocks: [number, number, number, number][] = [
    [-5.4, 5, 3.3, 5.2],
    [0, 5.2, 3.6, 5.9],
    [5.4, 5, 3.2, 4.9],
  ];
  for (const [k, [cx, length, thick, high]] of blocks.entries()) {
    b.box(
      [cx, 0, -3],
      length,
      thick,
      high + 3,
      0,
      k % 2 ? HEL_BLOCK : HEL_BLOCK_DARK
    );
    b.box([cx, 0, high], length - 0.6, thick - 0.6, 0.5, 0, HEL_SNOW);
    if (!runes) {
      continue;
    }
    for (const side of [-1, 1]) {
      const y = side * (thick / 2 + 0.05);
      const x = cx - 0.4 + (k - 1) * 0.3;
      runeStroke(b, y, [x - 1.1, 1.1], [x - 1.1, high - 1], 0.5);
      runeStroke(b, y, [x - 1.1, high - 1], [x, high - 2.2], 0.45);
      runeStroke(b, y, [x + 0.9, 1.1], [x + 0.9, high - 1], 0.5);
      runeStroke(b, y, [x + 0.9, high * 0.55], [x + 1.9, high - 1.1], 0.45);
      runeStroke(b, y, [x + 0.9, high * 0.55], [x + 1.9, 1.2], 0.45);
    }
  }
}

/** A brazier burning green: an iron bowl on three legs (radius 2.4) */
function helBrazier(b: LowPolyBuilder) {
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.3;
    b.prism(
      [Math.cos(a) * 2.1, Math.sin(a) * 2.1, -2],
      [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 5.2],
      0.25,
      0.22,
      4,
      NORD_IRON
    );
  }
  drum(b, 0, 0, 4.8, 6.6, 1, 2.3, 8, NORD_IRON);
  drum(b, 0, 0, 6.3, 6.6, 2.1, 2.1, 8, HEL_EMBER, HEL_EMBER, true);
  flame(b, 0, 0, 6.5, 1.5, 5.4, HEL_GLOW);
  flame(b, 0.2, 0.1, 6.5, 0.8, 3.6, HEL_FLAME_CORE);
  flame(b, -1, 0.6, 6.5, 0.6, 2.8, HEL_GLOW);
  flame(b, 0.9, -0.7, 6.5, 0.55, 2.2, HEL_FLAME_CORE);
}

/** A post carved in a dragon's head, its snout toward its front (+y), runes down it */
function dragonPost(b: LowPolyBuilder) {
  b.prism([0, 0, -3], [0, 0, 6], 1.6, 1.4, 6, HEL_WOOD);
  b.prism([0, 0, 6], [0, 0.3, 14.5], 1.4, 1.1, 6, HEL_WOOD_LIGHT);
  b.prism([0, 0, 5.6], [0, 0, 6.6], 1.75, 1.75, 6, NORD_IRON);
  vikingDragonHead(b, [0, 0.3, 14.5], 0, 1, 2.3, HEL_WOOD, HEL_GLOW);
  for (const z of [8, 11]) {
    runeStroke(b, 1.36, [-0.6, z], [0.6, z + 1.8], 0.4);
    runeStroke(b, 1.36, [-0.6, z + 1.8], [0.6, z], 0.4);
  }
}

/** A banner on its mast: a tattered dark green cloth from a crossbar, a pale mark */
function helBanner(b: LowPolyBuilder) {
  b.prism([0, 0, -3], [0, 0, 22], 0.5, 0.4, 5, HEL_WOOD);
  b.prism([0, 0, 22], [0, 0, 24.4], 0.5, 0.02, 4, NORD_IRON);
  b.prism([-3.6, 0, 20.4], [3.6, 0, 20.4], 0.3, 0.3, 4, HEL_WOOD_LIGHT);
  const y = 0.45;
  quad(
    b,
    [-3.1, y, 20.2],
    [3.1, y, 20.2],
    [3.1, y, 10],
    [-3.1, y, 10],
    HEL_BANNER,
    false,
    true
  );
  // (its tattered foot)
  for (const [x0, x1, z] of [
    [-3.1, -1.2, 6.6],
    [-1.2, 0.9, 8],
    [0.9, 3.1, 5.8],
  ]) {
    b.tri(
      [x0, y, 10],
      [x1, y, 10],
      [(x0 + x1) / 2, y, z],
      HEL_BANNER_DARK,
      true
    );
  }
  for (const face of [y + 0.06, y - 0.06]) {
    runeStroke(b, face, [0, 12], [0, 18.6], 0.5, HEL_BANNER_MARK, false);
    runeStroke(b, face, [0, 18.6], [-1.6, 16.6], 0.45, HEL_BANNER_MARK, false);
    runeStroke(b, face, [0, 18.6], [1.6, 16.6], 0.45, HEL_BANNER_MARK, false);
    runeStroke(
      b,
      face,
      [-1.5, 13.2],
      [1.5, 14.8],
      0.45,
      HEL_BANNER_MARK,
      false
    );
  }
}

/** A dead tree white with frost, its roots out of the ground (radius 3) */
function frostTree(b: LowPolyBuilder) {
  b.prism([0, 0, -2], [0.5, 0.3, 10], 2.3, 1.3, 6, FROST_BARK);
  b.prism([0.5, 0.3, 10], [-0.8, 1, 18.5], 1.3, 0.45, 5, FROST_BARK);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.5;
    b.prism(
      [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 2.6],
      [Math.cos(a) * 5.4, Math.sin(a) * 5.4, -1.6],
      0.9,
      0.3,
      4,
      FROST_BARK_DARK
    );
  }
  const boughs: [Vec, Vec, number][] = [
    [[0.3, 0.2, 7.5], [6.2, -1.6, 13.5], 0.6],
    [[6.2, -1.6, 13.5], [9.4, -0.2, 17.6], 0.32],
    [[6.2, -1.6, 13.5], [8.6, -3.6, 12.6], 0.26],
    [[0.4, 0.3, 9.5], [-6.4, 2.2, 14.6], 0.6],
    [[-6.4, 2.2, 14.6], [-8.8, 0.4, 19.4], 0.3],
    [[-6.4, 2.2, 14.6], [-9.2, 4, 14], 0.26],
    [[-0.2, 0.6, 14], [3.6, 4.2, 20.6], 0.4],
    [[-0.5, 0.8, 16], [-3.8, -3.4, 21.4], 0.34],
    [[0.3, 0.2, 5.4], [-3.6, -3.6, 9.4], 0.42],
  ];
  for (const [from, to, r] of boughs) {
    b.prism(from, to, r, r * 0.4, 4, FROST_BARK_DARK);
    // (the frost along its top)
    b.prism(
      [from[0], from[1], from[2] + r * 0.9],
      [to[0], to[1], to[2] + r * 0.6],
      r * 0.55,
      r * 0.25,
      3,
      FROST_WHITE
    );
  }
  b.blob([-0.8, 1, 18.6], 0.8, 0.6, FROST_WHITE, 0.2);
  b.blob([0.4, 0.2, 10.4], 1.5, 0.7, FROST_WHITE, 0.2);
}

/**
 * A fallen warrior's spirit, glowing, floating over the ground: a wisp widening up
 * to its shoulders, its head and horned helmet, a round shield, a spear
 */
function warriorSpirit(b: LowPolyBuilder) {
  drum(b, 0, 0, 4, 11.5, 0.25, 1.7, 5, SPIRIT_GLOW, SPIRIT_GLOW, true);
  drum(b, 0, 0, 11.5, 14.4, 1.9, 1.3, 5, SPIRIT_GLOW, SPIRIT_CORE, true);
  b.blob([0, 0, 15.6], 1.25, 1.3, SPIRIT_CORE, 0.1, true);
  for (const x of [-1, 1]) {
    flame(b, x * 1, 0, 16.2, 0.35, 1.9, SPIRIT_GLOW);
  }
  glowBox(b, [-2.4, 0.9, 9.6], 3, 0.4, 3.2, SPIRIT_CORE);
  glowBox(b, [2.5, 0.4, 5], 0.3, 0.3, 14, SPIRIT_GLOW);
  flame(b, 2.5, 0.4, 19, 0.5, 2, SPIRIT_CORE);
}

/**
 * Valhalla's crater's pieces (valhalla_decor.py), one shown each: a low wall's
 * section of rune blocks (1; bare: 2), a brazier burning green (4), a dragon post
 * (8), a banner (16), a dead tree white with frost (32), a warrior's spirit (64);
 * each within its solid (island.ts SOLID_VARIANTS)
 */
/**
 * A span of the crater's wooden bridges (tools/hub/valhalla_detour.py; the model's x
 * along the bridge): its numbers (model units, a map px each 1.5 at scale 100): its
 * length, its deck's half width, its railings' place and height (low: the camera sees
 * over them; island.ts SOLID_VARIANTS stops the kart on them), its posts' depth down
 * into the lake
 */
export const HEL_BRIDGE = {
  length: 32,
  half: 33.5,
  rail: 32.6,
  high: 4.6,
  deep: 96,
};
const HEL_PLANKS = ["#6f5d4f", "#5f5045", "#675648"];

/**
 * A span of the crater's wooden bridge: planks across it, a low railing each side (a
 * post at each end and in the middle, a rail on them, frost on it), two beams under
 * the planks, a trestle of two tall posts braced in a cross down into the lake
 */
function helBridgeSpan(b: LowPolyBuilder) {
  const { length, half, rail, high, deep } = HEL_BRIDGE;
  const planks = 8;
  // (no ribbon of the road under them: circuits.py _track)
  const top = 0.5;
  for (let k = 0; k < planks; k++) {
    const x0 = -length / 2 + (length * k) / planks;
    const x1 = x0 + length / planks;
    // (each a little shorter or longer than its neighbours: uneven ends)
    const y = half - (k % 3 === 1 ? 0.9 : 0);
    quad(
      b,
      [x0, -y, top],
      [x1, -y, top],
      [x1, y, top],
      [x0, y, top],
      HEL_PLANKS[k % HEL_PLANKS.length]
    );
  }
  for (const side of [-1, 1]) {
    // (the deck's edge, the beam under it)
    b.box([0, side * (half - 0.7), -1.6], length, 1.4, 2, 0, HEL_WOOD);
    for (const x of [-length / 2 + 1, 0, length / 2 - 1]) {
      b.prism(
        [x, side * rail, top],
        [x, side * rail, high + 0.9],
        0.8,
        0.7,
        4,
        HEL_WOOD_LIGHT
      );
    }
    b.box([0, side * rail, high - 0.9], length, 0.9, 0.9, 0, HEL_WOOD);
    b.box([0, side * rail, high], length - 2.4, 0.7, 0.2, 0, HEL_SNOW);
    // (the trestle's post on this side, leaning out a little)
    b.prism(
      [0, side * (half - 7), -1.6],
      [0, side * (half - 2.6), -deep],
      1.5,
      1.3,
      4,
      HEL_WOOD
    );
  }
  // (its braces: a beam across under the deck, a cross between the posts)
  b.box([0, 0, -9], 1.6, 2 * half - 9, 1.6, 0, HEL_WOOD_LIGHT);
  for (const side of [-1, 1]) {
    quad(
      b,
      [0, side * (half - 7), -10],
      [0, side * (half - 7), -12],
      [0, -side * (half - 5), -52],
      [0, -side * (half - 5), -50],
      HEL_WOOD_LIGHT,
      false,
      true
    );
  }
}

/**
 * The rock footing under a portal of the crater's lap's tunnels (tools/hub/
 * valhalla_detour.py; the model's +y out of the mountain, its origin on the deck
 * `face` model units out of the portal's face, at the floor's height): its numbers
 * (model units): the face's place, its half width, how far down it goes (into the
 * lake under the high portals, 134 px over it)
 */
export const HEL_FOOT = { face: -16, half: 58, deep: 100 };
const HEL_ROCK = ["#2b2e36", "#33363f", "#3c3f49", "#454853"];

/**
 * A portal's rock footing: the spur's end under the portal is no ground (its facets
 * left out for the mouth, the deck before it the water under it), so the mass of
 * rock under the floor is this: a core behind the face, buttresses leaning on it,
 * fallen blocks and boulders down to the lake, uneven (no flat wall), nothing over
 * the floor
 */
function helRockFoot(b: LowPolyBuilder) {
  const { face, half, deep } = HEL_FOOT;
  // (the core: under the portal's block and the tube's first stretch)
  b.box([0, face - 14, -deep], half * 2, 32, deep - 0.6, 0, HEL_ROCK[0]);
  // (buttresses: wide at the lake, leaning in under the floor; x, how far out of the
  // face at their foot, their top under the floor, their radii, their sides)
  const buttresses: [number, number, number, number, number, number][] = [
    [-47, 9, -3, 17, 9, 5],
    [-22, 15, -9, 20, 8, 6],
    [6, 12, -5, 22, 10, 5],
    [33, 16, -12, 19, 7, 6],
    [52, 7, -2, 15, 8, 5],
    [-60, -6, -1, 16, 9, 5],
    [61, -8, -1, 17, 9, 6],
  ];
  buttresses.forEach(([x, out, top, r0, r1, sides], k) => {
    b.prism(
      [x * 1.08, face + out, -deep],
      [x, face - 2, top],
      r0,
      r1,
      sides,
      HEL_ROCK[(k % 3) + 1],
      HEL_ROCK[(k + 1) % 3]
    );
  });
  // (fallen blocks and boulders on them, ledge after ledge down to the lake)
  const blocks: [number, number, number, number, number][] = [
    [-38, 14, -14, 9, 7],
    [-8, 19, -22, 11, 8],
    [24, 21, -19, 10, 9],
    [48, 15, -26, 9, 7],
    [-52, 12, -34, 12, 9],
    [-20, 25, -40, 13, 10],
    [12, 27, -47, 12, 9],
    [40, 24, -56, 14, 10],
    [-36, 26, -66, 15, 11],
    [0, 30, -76, 16, 12],
    [30, 29, -86, 15, 11],
    [-56, 20, -84, 13, 10],
  ];
  blocks.forEach(([x, out, z, radius, height], k) => {
    b.blob([x, face + out, z], radius, height, HEL_ROCK[(k + 2) % 4], 0.34);
  });
}

function valhallaPropParts(b: LowPolyBuilder, part: PropPart) {
  part(128, 1, 0, () => helBridgeSpan(b));
  part(256, 1, 0, () => helRockFoot(b));
  part(1, 1, 0, () => runeBlocks(b, true));
  part(2, 1, 0, () => runeBlocks(b, false));
  part(4, 1, 0, () => helBrazier(b));
  part(8, 1, 0, () => dragonPost(b));
  part(16, 1, 0, () => helBanner(b));
  part(32, 1, 0, () => frostTree(b));
  part(64, 1, 0, () => warriorSpirit(b));
}

// ---- Skjaldvik, the Viking village in the taiga (tools/hub/viking_village.py) ----

const VIK_LOG = "#6b4a30";
const VIK_LOG_LIGHT = "#86603c";
const VIK_LOG_DARK = "#463022";
const VIK_THATCH = ["#5b4a30", "#4a3c26"];
const VIK_SHINGLE = [NORD_ROOF, NORD_ROOF_DARK];
const VIK_TURF = "#4f6a3a";
const VIK_SHUTTER = "#3a2a1e";
const VIK_HIDE = "#b48a5a";
const VIK_HIDE_DARK = "#8f6a42";
const VIK_PAINT_RED = "#a8302a";
/** The shields' paints: each face in two of them (vikingShield) */
const VIK_SHIELDS = [
  ["#b8352c", "#e6dcc4"],
  ["#2f5c9c", "#e6dcc4"],
  ["#d6a637", "#1f1f24"],
  ["#3f7a4a", "#d6a637"],
  ["#e6dcc4", "#b8352c"],
] as const;

/**
 * The village's pieces (model units, a map px each 1.5 at scale 100): the variants'
 * bits; a longhouse's and the great hall's numbers (vikingHouse: their walls' half
 * width and half length, their walls' height, their ridge's, the roof's overhang);
 * the drakkar's draft (its model sunk so, its keel under the water); the pier (its
 * half width, from y0 to y1 along +y, its land end at the origin, its deck's height);
 * the gate's posts (at x ±post)
 */
export const VIKING_VILLAGE = {
  bits: { house: 1, hall: 2, drakkar: 4, pier: 8, gate: 16 },
  house: { w: 7.5, l: 18, wall: 6, ridge: 15, over: 1.6 },
  hall: { w: 13, l: 29, wall: 8.5, ridge: 24, over: 2.2 },
  draft: 4.2,
  pier: { half: 4.5, y0: -4, y1: 52, deck: 1.4 },
  gate: { post: 12 },
};
/**
 * The village's small pieces' bits; a palisade's section's length (along x)
 */
export const VIKING_PROP = {
  bits: {
    palisade: 1,
    rack: 2,
    barrels: 4,
    campfire: 8,
    brazier: 16,
    hide: 32,
    woodpile: 64,
    runestone: 128,
  },
  palisade: 36,
};

type VikingHouseSize = typeof VIKING_VILLAGE.house;

/**
 * A painted round shield at c facing along (nx, ny): its face in eight sectors of its
 * two paints (a pinwheel), a rim of dark wood, a small iron boss (roundShield's
 * lighter cousin: a few dozen on a hall)
 */
function vikingShield(
  b: LowPolyBuilder,
  c: Vec,
  nx: number,
  ny: number,
  r: number,
  color: string
) {
  const pair = VIK_SHIELDS.find(([first]) => first === color) ?? VIK_SHIELDS[0];
  const t = 0.25;
  const at = (a: number, rr: number, out: number): Vec => [
    c[0] + nx * out - ny * Math.cos(a) * rr,
    c[1] + ny * out + nx * Math.cos(a) * rr,
    c[2] + Math.sin(a) * rr,
  ];
  const sides = 8;
  const centre: Vec = [c[0] + nx * t, c[1] + ny * t, c[2]];
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    b.tri(centre, at(a0, r, t), at(a1, r, t), pair[i % 2], true);
    quad(
      b,
      at(a0, r, t),
      at(a1, r, t),
      at(a1, r * 1.05, -t),
      at(a0, r * 1.05, -t),
      NORD_WOOD_DARK,
      false,
      true
    );
  }
  const tip: Vec = [c[0] + nx * (t + 0.6), c[1] + ny * (t + 0.6), c[2]];
  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * Math.PI * 2 + 0.4;
    const a1 = ((i + 1) / 4) * Math.PI * 2 + 0.4;
    b.tri(at(a0, r * 0.28, t), at(a1, r * 0.28, t), tip, NORD_IRON, true);
  }
}

/**
 * A carved dragon's head at the end of a gable's board (its base), its neck rising
 * out along x (`sx`), its snout out of the gable along y (`sy`), k its size
 */
function vikingDragonHead(
  b: LowPolyBuilder,
  base: Vec,
  sx: number,
  sy: number,
  k: number,
  color: string,
  eye: string
) {
  const neck: Vec = [base[0] + sx * 0.7 * k, base[1], base[2] + 1.6 * k];
  b.prism(base, neck, 0.42 * k, 0.4 * k, 4, color);
  const snout: Vec = [
    neck[0] + sx * 0.3 * k,
    neck[1] + sy * 2.6 * k,
    neck[2] + 0.1 * k,
  ];
  b.prism(neck, snout, 0.55 * k, 0.16 * k, 4, color);
  // (its open jaw, its crest behind, its eyes)
  b.prism(
    [neck[0], neck[1], neck[2] - 0.35 * k],
    [neck[0] + sx * 0.2 * k, neck[1] + sy * 2 * k, neck[2] - 1 * k],
    0.3 * k,
    0.08 * k,
    3,
    color
  );
  b.tri(
    [neck[0], neck[1], neck[2] + 0.3 * k],
    [neck[0], neck[1] - sy * 1.3 * k, neck[2] + 0.2 * k],
    [neck[0], neck[1] - sy * 0.4 * k, neck[2] + 1.5 * k],
    color,
    true
  );
  for (const side of [-1, 1]) {
    b.tri(
      [neck[0] + side * 0.5 * k, neck[1] + sy * 0.6 * k, neck[2] + 0.35 * k],
      [neck[0] + side * 0.5 * k, neck[1] + sy * 1 * k, neck[2] + 0.35 * k],
      [neck[0] + side * 0.45 * k, neck[1] + sy * 0.8 * k, neck[2] + 0.6 * k],
      eye,
      true
    );
  }
}

/**
 * A longhouse (`hall`: the great hall) along y, its door at its front gable (+y): its
 * stone footing carried down under the ground, walls of round logs (their courses
 * crossing at the corners, their cut ends out), boarded gables, a steep roof (dark
 * thatch with a turf ridge on a house, dark shingles on the hall) past the gables,
 * crossed bargeboards at both gables ending in carved dragon heads, a smoke hole, its
 * shutters lit at night (lamp); the hall's doors open on its fire (glowing), its
 * carved posts, painted shields under its eaves. Within its walls' half width + 1.1,
 * half length + 1.1 (island.ts SOLID_VARIANTS)
 */
function vikingHouse(b: LowPolyBuilder, s: VikingHouseSize, hall: boolean) {
  const { w, l, wall, ridge, over } = s;
  const foot = 0.6;
  const roof = hall ? VIK_SHINGLE : VIK_THATCH;
  b.box(
    [0, 0, FOOTING_Z],
    2 * w + 1.4,
    2 * l + 1.4,
    foot - FOOTING_Z,
    0,
    NORD_STONE_DARK
  );
  b.box([0, 0, foot], 2 * w - 0.6, 2 * l - 0.6, wall - foot, 0, VIK_LOG_DARK);
  // The log walls: the long walls' courses, the gables' between them
  const courses = hall ? 6 : 4;
  const r = (wall - foot) / (2 * courses);
  for (let k = 0; k < courses; k++) {
    const z = foot + r * (2 * k + 1);
    for (const side of [-1, 1]) {
      b.prism(
        [side * w, -side * (l + 1), z],
        [side * w, side * (l + 1), z],
        r * 1.1,
        r * 1.1,
        5,
        k % 2 ? VIK_LOG : VIK_LOG_LIGHT,
        STUMP_CUT
      );
      b.prism(
        [-side * (w + 1), side * l, z + r * 0.5],
        [side * (w + 1), side * l, z + r * 0.5],
        r,
        r,
        5,
        k % 2 ? VIK_LOG_LIGHT : VIK_LOG,
        STUMP_CUT
      );
    }
  }
  // The gables: boarded up to the roof
  const reach = w + over;
  const eave = wall + 0.2;
  const roofAt = (x: number) =>
    eave + (ridge - eave) * (1 - Math.abs(x) / reach);
  for (const side of [-1, 1]) {
    const y = side * (l + 0.2);
    const outline: Vec[] = [
      [-w, y, wall],
      [w, y, wall],
      [w, y, roofAt(w)],
      [0, y, ridge - 0.3],
      [-w, y, roofAt(w)],
    ];
    for (let i = 1; i + 1 < outline.length; i++) {
      b.tri(outline[0], outline[i], outline[i + 1], VIK_LOG_DARK, true);
    }
    for (const x of [-w * 0.5, 0, w * 0.5]) {
      const yy = y + side * 0.12;
      quad(
        b,
        [x - 0.3, yy, wall],
        [x + 0.3, yy, wall],
        [x + 0.3, yy, roofAt(x) - 0.4],
        [x - 0.3, yy, roofAt(x) - 0.4],
        VIK_LOG
      );
    }
  }
  // The roof: its two sides past the gables, in strips and two courses, the eaves'
  // thick edge, its ridge (turf on a house, a beam on the hall), the smoke hole
  const len = l + over + 0.6;
  const strips = hall ? 6 : 4;
  for (let k = 0; k < strips; k++) {
    const y0 = -len + (2 * len * k) / strips;
    const y1 = -len + (2 * len * (k + 1)) / strips;
    for (const side of [-1, 1]) {
      const at = (y: number, t: number): Vec => [
        side * reach * (1 - t),
        y,
        eave + (ridge - eave) * t,
      ];
      for (let c = 0; c < 2; c++) {
        quad(
          b,
          at(y0, c / 2),
          at(y1, c / 2),
          at(y1, (c + 1) / 2),
          at(y0, (c + 1) / 2),
          roof[(k + c) % 2],
          false,
          true
        );
      }
      quad(
        b,
        [side * reach, y0, eave],
        [side * reach, y1, eave],
        [side * reach, y1, eave - 0.9],
        [side * reach, y0, eave - 0.9],
        roof[1],
        false,
        true
      );
    }
  }
  b.prism(
    [0, -len, ridge + 0.2],
    [0, len, ridge + 0.2],
    0.8,
    0.8,
    4,
    hall ? NORD_WOOD_DARK : VIK_TURF
  );
  b.box([0, hall ? 0 : -l * 0.3, ridge - 0.6], 2.4, 3.2, 1.8, 0, VIK_LOG_DARK);
  // The crossed bargeboards at both gables, their carved dragon heads
  const k = hall ? 1.5 : 1;
  for (const side of [-1, 1]) {
    const y = side * (len + 0.15);
    const slope = (ridge - eave) / reach;
    for (const across of [-1, 1]) {
      const start: Vec = [across * reach, y, eave - 0.3];
      const cross = 3 * k;
      const tip: Vec = [-across * cross, y, ridge + cross * slope];
      b.prism(start, tip, 0.45 * k, 0.4 * k, 4, VIK_LOG_LIGHT);
      vikingDragonHead(
        b,
        tip,
        -across,
        side,
        k,
        hall ? NORD_WOOD_LIGHT : VIK_LOG_LIGHT,
        hall ? NORD_GOLD : VIK_PAINT_RED
      );
    }
  }
  // The door at the front gable, its posts and lintel
  const front = l + r + 0.2;
  const dw = hall ? 3.2 : 1.8;
  const dh = hall ? 7 : 4.6;
  quad(
    b,
    [-dw, front, foot],
    [dw, front, foot],
    [dw, front, foot + dh],
    [-dw, front, foot + dh],
    hall ? HALL_FIRE : VIK_SHUTTER,
    hall
  );
  for (const x of [-dw - 0.5, dw + 0.5]) {
    b.box([x, front, foot - 0.2], 1, 0.9, dh + 0.8, 0, NORD_WOOD_DARK);
    if (hall) {
      b.prism(
        [x, front + 0.5, foot + dh + 0.6],
        [x, front + 1.6, foot + dh + 2.2],
        0.5,
        0.15,
        4,
        NORD_GOLD
      );
    }
  }
  b.box([0, front, foot + dh], 2 * dw + 2.2, 0.9, 1, 0, NORD_WOOD_DARK);
  // The shutters along the long walls, lit at night
  const shutters = hall ? [-18, -6, 6, 18] : [-9, 7];
  const zs = hall ? [4.4, 6.4] : [2.8, 4.4];
  let id = 0;
  for (const y of shutters) {
    for (const side of [-1, 1]) {
      const x = side * (w + r * 1.1 + 0.15);
      lamp(b, id++, () =>
        quad(
          b,
          [x, y - 0.9, zs[0]],
          [x, y + 0.9, zs[0]],
          [x, y + 0.9, zs[1]],
          [x, y - 0.9, zs[1]],
          VIK_SHUTTER,
          false,
          true
        )
      );
    }
  }
  // The hall's painted shields under its eaves, both walls
  if (hall) {
    let paint = 0;
    for (let y = -24; y <= 24; y += 8) {
      for (const side of [-1, 1]) {
        vikingShield(
          b,
          [side * (w + r * 1.1 + 0.4), y + 2.5, wall - 1.6],
          side,
          0,
          1.7,
          VIK_SHIELDS[paint++ % VIK_SHIELDS.length][0]
        );
      }
    }
  }
}

/** The pier (VIKING_VILLAGE.pier): planks on two beams on piles, two mooring posts */
function vikingPier(b: LowPolyBuilder) {
  const { half, y0, y1, deck } = VIKING_VILLAGE.pier;
  const n = 10;
  for (let k = 0; k < n; k++) {
    const a = y0 + ((y1 - y0) * k) / n;
    const c = y0 + ((y1 - y0) * (k + 1)) / n;
    quad(
      b,
      [-half, a, deck],
      [half, a, deck],
      [half, c, deck],
      [-half, c, deck],
      k % 2 ? NORD_WOOD_LIGHT : VIK_LOG_LIGHT
    );
  }
  for (const s of [-1, 1]) {
    b.prism(
      [s * (half - 0.3), y0, deck - 0.6],
      [s * (half - 0.3), y1, deck - 0.6],
      0.5,
      0.5,
      4,
      NORD_WOOD_DARK
    );
    for (let y = y0 + 6; y <= y1; y += 10) {
      b.prism(
        [s * (half - 0.2), y, -9],
        [s * (half - 0.2), y, deck + 0.4],
        0.55,
        0.55,
        5,
        VIK_LOG_DARK
      );
    }
    b.prism(
      [s * (half - 0.6), y1 - 1, deck],
      [s * (half - 0.6), y1 - 1, deck + 3],
      0.6,
      0.5,
      5,
      VIK_LOG,
      STUMP_CUT
    );
  }
}

/**
 * The palisade's gate: two great posts (x ±post) ending in carved dragon heads, a
 * lintel and its little roof with crossed boards, a shield on it; the kart drives
 * between the posts
 */
function vikingGate(b: LowPolyBuilder) {
  const { post } = VIKING_VILLAGE.gate;
  for (const s of [-1, 1]) {
    b.prism([s * post, 0, -5], [s * post, 0, 19], 1.8, 1.6, 6, VIK_LOG);
    b.prism([s * post, 0, 19], [s * post, 0, 20.5], 1.6, 0.6, 6, VIK_LOG_LIGHT);
    vikingDragonHead(
      b,
      [s * post, 1.2, 17],
      0,
      1,
      1.3,
      VIK_LOG_LIGHT,
      VIK_PAINT_RED
    );
    // (its knotwork painted down the front)
    for (let z = 4; z < 14; z += 3) {
      runeStroke(
        b,
        1.65,
        [s * post - 0.6, z],
        [s * post + 0.6, z + 1.4],
        0.3,
        VIK_PAINT_RED,
        false
      );
    }
  }
  b.box([0, 0, 14.5], 2 * post + 2.5, 2.4, 1.8, 0, VIK_LOG);
  // (the lintel's little roof)
  for (const s of [-1, 1]) {
    quad(
      b,
      [-post - 2, s * 2.2, 16.1],
      [post + 2, s * 2.2, 16.1],
      [post + 2, 0, 18.2],
      [-post - 2, 0, 18.2],
      NORD_ROOF,
      false,
      true
    );
  }
  for (const s of [-1, 1]) {
    b.prism(
      [s * (post + 2), -2.4, 16],
      [s * (post + 3.5), 0, 19.5],
      0.35,
      0.3,
      4,
      VIK_LOG_LIGHT
    );
  }
  vikingShield(b, [0, 1.4, 15.4], 0, 1, 2.4, VIK_SHIELDS[0][0]);
}

/**
 * Skjaldvik's buildings (tools/hub/viking_village.py), one per variant (the prop's
 * 6th number, a bit each, VIKING_VILLAGE.bits), each within its solid (island.ts
 * SOLID_VARIANTS): a longhouse (1), the great hall (2), the drakkar moored at the
 * pier (4: Valhalla's longship afloat, its painted shields, its keel under the water),
 * the pier (8: the kart rolls over it), the palisade's gate (16: the kart drives
 * between its posts)
 */
function vikingVillageParts(b: LowPolyBuilder, part: PropPart) {
  const { bits, house, hall, draft } = VIKING_VILLAGE;
  part(bits.house, 1, 0, () => vikingHouse(b, house, false));
  part(bits.hall, 1, 0, () => vikingHouse(b, hall, true));
  part(bits.drakkar, 1, 0, () => {
    const from = b.vertexCount;
    longship(b, false, vikingShield);
    b.lift(from, -draft);
  });
  part(bits.pier, 1, 0, () => vikingPier(b));
  part(bits.gate, 1, 0, () => vikingGate(b));
}

/**
 * Skjaldvik's small pieces (tools/hub/viking_village.py), one per variant (the prop's
 * 6th number, a bit each, VIKING_PROP.bits), each within its solid (island.ts
 * SOLID_VARIANTS):
 *
 * - 1: a palisade's section along x (VIKING_PROP.palisade long): sharpened stakes, two
 *   rails behind;
 * - 2: a rack of painted round shields, a spear;
 * - 4: three barrels, one lying;
 * - 8: the campfire: a ring of stones, logs in a tipi, flames and embers glowing, two
 *   log benches;
 * - 16: an iron brazier on its three legs, glowing;
 * - 32: a hide stretched on its frame of poles;
 * - 64: a woodpile, its cut ends out;
 * - 128: a runestone, its serpent's band and runes painted red
 */
function vikingPropParts(b: LowPolyBuilder, part: PropPart) {
  const bits = VIKING_PROP.bits;
  part(bits.palisade, 1, 0, () => {
    const half = VIKING_PROP.palisade / 2;
    const stakes = 9;
    for (let k = 0; k < stakes; k++) {
      const x = -half + ((k + 0.5) * VIKING_PROP.palisade) / stakes;
      const h = 10.5 + ((k * 5) % 3) * 0.8;
      b.prism(
        [x, 0, -6],
        [x, 0, h],
        1.45,
        1.4,
        4,
        k % 2 ? VIK_LOG : VIK_LOG_DARK
      );
      b.prism([x, 0, h], [x, 0, h + 2.4], 1.4, 0.05, 4, VIK_LOG_LIGHT);
    }
    for (const z of [3, 7.5]) {
      b.prism([-half, -1.6, z], [half, -1.6, z], 0.4, 0.4, 4, NORD_WOOD_DARK);
    }
  });
  part(bits.rack, 1, 0, () => {
    for (const x of [-6, 6]) {
      b.prism([x, 0, -1], [x, 0, 8], 0.45, 0.4, 4, NORD_WOOD_DARK);
    }
    b.prism([-6.4, 0.4, 7], [6.4, 0.4, 7], 0.35, 0.35, 4, VIK_LOG);
    for (const [k, x] of [-4, 0, 4].entries()) {
      vikingShield(
        b,
        [x, 0.9, 4.6],
        0,
        1,
        2.2,
        VIK_SHIELDS[(k * 2 + 1) % VIK_SHIELDS.length][0]
      );
    }
    b.prism([5.2, -0.9, 0], [6.5, 0.5, 11], 0.18, 0.18, 4, WOOD_DARK);
    b.prism([6.5, 0.5, 11], [6.62, 0.63, 12.6], 0.35, 0.02, 4, NORD_IRON);
  });
  part(bits.barrels, 1, 0, () => {
    for (const [x, y] of [
      [-1.4, -0.6],
      [1.5, -0.9],
    ]) {
      drum(b, x, y, 0, 3.6, 1.25, 1.25, 8, VIK_LOG_LIGHT, VIK_LOG);
      drum(b, x, y, 1.6, 2.1, 1.33, 1.33, 8, NORD_IRON);
    }
    b.prism(
      [-1.8, 2.2, 1.2],
      [1.8, 2.2, 1.2],
      1.2,
      1.2,
      8,
      VIK_LOG_LIGHT,
      VIK_LOG
    );
  });
  part(bits.campfire, 1, 0, () => {
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      b.box(
        [Math.cos(a) * 3.2, Math.sin(a) * 3.2, -0.3],
        1.5,
        1.1,
        1.2,
        a,
        k % 2 ? NORD_STONE : NORD_STONE_DARK
      );
    }
    drum(b, 0, 0, -0.1, 0.4, 2.4, 2.2, 6, EMBER, EMBER, true);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      b.prism(
        [Math.cos(a) * 2.3, Math.sin(a) * 2.3, 0.2],
        [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 3.4],
        0.35,
        0.25,
        4,
        VIK_LOG_DARK
      );
    }
    flame(b, 0, 0, 0.4, 1.6, 5.2, BRAZIER_FLAME);
    flame(b, 0.3, 0.2, 0.4, 0.9, 3.6, BRAZIER_CORE);
    flame(b, -0.9, 0.6, 0.4, 0.7, 2.6, BRAZIER_FLAME);
    for (const s of [-1, 1]) {
      b.prism(
        [-3, s * 7, 0.7],
        [3, s * 7, 0.7],
        0.8,
        0.8,
        5,
        VIK_LOG,
        STUMP_CUT
      );
    }
  });
  part(bits.brazier, 1, 0, () => {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.3;
      b.prism(
        [Math.cos(a) * 2.1, Math.sin(a) * 2.1, -0.5],
        [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 5.2],
        0.25,
        0.22,
        4,
        NORD_IRON
      );
    }
    drum(b, 0, 0, 4.8, 6.6, 1, 2.3, 8, NORD_IRON);
    drum(b, 0, 0, 6.3, 6.6, 2.1, 2.1, 8, EMBER, EMBER, true);
    flame(b, 0, 0, 6.5, 1.4, 4.6, BRAZIER_FLAME);
    flame(b, 0.2, 0.1, 6.5, 0.8, 3.2, BRAZIER_CORE);
    flame(b, -1, 0.6, 6.5, 0.6, 2.4, BRAZIER_FLAME);
  });
  part(bits.hide, 1, 0, () => {
    for (const x of [-4.2, 4.2]) {
      b.prism([x, 0, -0.5], [x * 0.95, 0, 9], 0.3, 0.25, 4, VIK_LOG_DARK);
    }
    for (const z of [1.2, 8.4]) {
      b.prism([-4.6, 0, z], [4.6, 0, z], 0.25, 0.25, 4, VIK_LOG_DARK);
    }
    const hide: Vec[] = [
      [0, 0, 4.8],
      [-3.3, 0, 2.2],
      [-1, 0, 1.8],
      [1.4, 0, 2],
      [3.4, 0, 2.6],
      [3, 0, 5],
      [3.5, 0, 7.6],
      [0.6, 0, 7.4],
      [-2.2, 0, 7.8],
      [-3.4, 0, 5.4],
      [-3.3, 0, 2.2],
    ];
    for (let k = 1; k + 1 < hide.length; k++) {
      b.tri(
        hide[0],
        hide[k],
        hide[k + 1],
        k % 3 ? VIK_HIDE : VIK_HIDE_DARK,
        true
      );
    }
    for (const [x0, z0, x1, z1] of [
      [-3.3, 2.2, -4.2, 1.2],
      [3.4, 2.6, 4.2, 1.2],
      [3.5, 7.6, 4.2, 8.4],
      [-2.2, 7.8, -4.1, 8.4],
    ]) {
      b.prism([x0, 0, z0], [x1, 0, z1], 0.1, 0.1, 3, ROPE);
    }
  });
  part(bits.woodpile, 1, 0, () => {
    for (let row = 0; row < 3; row++) {
      const n = 4 - row;
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 1.3;
        const z = 0.6 + row * 1.1;
        b.prism(
          [x, -1.6, z],
          [x, 1.6, z],
          0.6,
          0.6,
          5,
          (i + row) % 2 ? VIK_LOG : VIK_LOG_LIGHT,
          STUMP_CUT
        );
      }
    }
    for (const x of [-3, 3]) {
      b.prism([x, 0, -0.5], [x, 0, 3.8], 0.25, 0.2, 4, VIK_LOG_DARK);
    }
  });
  part(bits.runestone, 1, 0, () => {
    const outline: [number, number][] = [
      [-2.4, -2],
      [2.4, -2],
      [2.7, 6.5],
      [1.9, 10],
      [0.4, 11.2],
      [-1.6, 10.6],
      [-2.5, 7.4],
    ];
    slab(b, outline, -0.9, 0.9, NORD_STONE, NORD_STONE_DARK);
    const band: [number, number][] = [
      [-1.6, 0.4],
      [-1.8, 7.2],
      [-1, 9.6],
      [0.5, 10.3],
      [1.6, 9.2],
      [1.9, 6],
      [1.6, 0.4],
    ];
    for (let k = 0; k + 1 < band.length; k++) {
      runeStroke(b, 0.93, band[k], band[k + 1], 0.4, VIK_PAINT_RED, false);
    }
    for (const [from, to] of [
      [
        [-0.7, 2],
        [-0.7, 5],
      ],
      [
        [-0.7, 4],
        [0.1, 3.2],
      ],
      [
        [0.6, 2],
        [0.6, 5.2],
      ],
      [
        [-0.5, 6.2],
        [0.8, 7.8],
      ],
      [
        [0.8, 6.2],
        [-0.5, 7.8],
      ],
    ] as [number, number][][]) {
      runeStroke(b, 0.93, from, to, 0.3, VIK_PAINT_RED, false);
    }
  });
}

const FROST_WALL = "#c9ced6";
const FROST_WALL_DARK = "#a9b0ba";
const FROST_STONE = "#7d838c";
const FROST_DOME = "#dfe6ee";
const FROST_SLIT = "#2b3440";
const FROST_METAL = "#4a5563";
const FROST_ICE = "#bfe3f5";
const FROST_SNOW_SHADE = "#d3dfea";
const FROST_WOOD = "#5a4636";
const FROST_POLE_RED = "#d23a32";
const FROST_LOUVRE = "#c3cad1";
const FROST_PENNANTS = ["#2f6fb8", "#e8eef4", "#d8402f", "#e8b730", "#3f9a5a"];

/**
 * Frost Peak's observatory and weather mast (frost_pass.py), one per variant (the
 * prop's 6th number, a bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1: the observatory, within half 17 × 17 (see observatory);
 * - 2: the weather mast, within a radius 3.8 (see weatherMast)
 */
function frostPeakParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => observatory(b));
  part(2, 1, 0, () => weatherMast(b));
}

/**
 * The observatory: a stone station house in front (+y), its flat roof snowed under,
 * icicles along its eaves, its windows and door lit at night, a radio mast and its red
 * light on its roof; a round tower behind it under a silver dome, its slit open on a
 * telescope; its plinth carried down under the ground (FOOTING_Z)
 */
function observatory(b: LowPolyBuilder) {
  b.box([0, 0, FOOTING_Z], 33, 33, 2 - FOOTING_Z, 0, FROST_STONE);
  // The house: its walls, its snowed roof, the steps to its door
  b.box([0, 6, 2], 30, 10, 11, 0, FROST_WALL);
  b.box([0, 6, 2], 30.4, 10.4, 1.4, 0, FROST_WALL_DARK);
  b.box([0, 6, 13], 31, 11, 1.3, 0, SNOW);
  b.box([0, 12.6, 0], 6, 3, 2, 0, FROST_STONE);
  b.box([0, 12.3, 8.6], 5.4, 2.6, 0.5, 0, SNOW);
  const front = 11.05;
  for (const x of [-11, -6, 6, 11]) {
    quad(
      b,
      [x - 1.2, front, 6],
      [x + 1.2, front, 6],
      [x + 1.2, front, 9.4],
      [x - 1.2, front, 9.4],
      LAMP_WARM,
      true
    );
  }
  quad(
    b,
    [-1.7, front, 2],
    [1.7, front, 2],
    [1.7, front, 8],
    [-1.7, front, 8],
    LIT_WARM,
    true
  );
  for (const s of [-1, 1]) {
    const x = s * 15.05;
    quad(
      b,
      [x, 4.8, 6],
      [x, 7.2, 6],
      [x, 7.2, 9.4],
      [x, 4.8, 9.4],
      LAMP_WARM,
      true
    );
  }
  // (icicles along the front eaves)
  for (let x = -14; x <= 14; x += 2.33) {
    const length = 1.2 + (Math.abs(x * 7.3) % 1.1);
    b.prism([x, 11.4, 13], [x, 11.4, 13 - length], 0.35, 0.03, 3, FROST_ICE);
  }
  // (the radio mast on the roof, its red light)
  b.prism([11, 8, 14.2], [11, 8, 26], 0.28, 0.12, 4, STEEL_DARK);
  b.prism([9.6, 8, 22], [12.4, 8, 22], 0.1, 0.1, 3, STEEL_DARK);
  b.prism([10, 8, 24.5], [12, 8, 24.5], 0.1, 0.1, 3, STEEL_DARK);
  b.blob([11, 8, 26.3], 0.45, 0.45, LAMP_RED, 0.1, true);
  // The tower behind: its walls, a lit window toward the front, its snowed rim
  drum(b, 0, -6, 2, 24, 10, 9.6, 12, FROST_WALL, FROST_WALL);
  drum(b, 0, -6, 2, 3.4, 10.3, 10.3, 12, FROST_WALL_DARK);
  for (const a of [Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const r = 9.75;
    const at = (dx: number, z: number): Vec => [
      c * r - s * dx,
      -6 + s * r + c * dx,
      z,
    ];
    quad(
      b,
      at(-0.9, 16.5),
      at(0.9, 16.5),
      at(0.9, 20),
      at(-0.9, 20),
      LAMP_WARM,
      true
    );
  }
  drum(b, 0, -6, 23.6, 24.8, 10.3, 10.3, 12, SNOW);
  // The dome, its slit from its top down toward the front, the telescope out of it
  dome(b, 0, -6, 24.6, 9.6, 4, FROST_DOME);
  const n = 6;
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * (Math.PI / 2) * 0.92;
    const a1 = ((k + 1) / n) * (Math.PI / 2) * 0.92;
    const at = (a: number, x: number): Vec => [
      x,
      -6 + Math.sin(a) * 9.8,
      24.6 + Math.cos(a) * 9.8,
    ];
    quad(b, at(a0, -1.5), at(a0, 1.5), at(a1, 1.5), at(a1, -1.5), FROST_SLIT);
  }
  b.prism([0, -6, 27], [0, 1.4, 32.4], 1.35, 1.1, 6, FROST_METAL);
  b.prism([0, 1.2, 32.25], [0, 1.6, 32.55], 1.2, 1.2, 6, FROST_SLIT);
}

/**
 * The weather mast: a lattice tower of three legs on a concrete foot (carried down
 * under the ground), a solar panel, a white radar ball on its platform, an anemometer
 * and a wind vane on top, its red light at night
 */
function weatherMast(b: LowPolyBuilder) {
  b.box([0, 0, FOOTING_Z], 7, 7, 1.5 - FOOTING_Z, 0, CONCRETE);
  const top = 40;
  const leg = (k: number, z: number): Vec => {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
    const r = 3.1 - (2.1 * (z - 1.5)) / (top - 1.5);
    return [Math.cos(a) * r, Math.sin(a) * r, z];
  };
  for (let k = 0; k < 3; k++) {
    b.prism(leg(k, 1.5), leg(k, top), 0.3, 0.22, 4, STEEL);
  }
  // (its braces: a ring and a diagonal every few units)
  for (let z = 1.5; z + 0.1 < top; z += 4.85) {
    const z1 = Math.min(top, z + 4.85);
    for (let k = 0; k < 3; k++) {
      b.prism(leg(k, z1), leg((k + 1) % 3, z1), 0.1, 0.1, 3, STEEL_DARK);
      b.prism(leg(k, z), leg((k + 1) % 3, z1), 0.09, 0.09, 3, STEEL_DARK);
    }
  }
  // (the solar panel on its side)
  quad(
    b,
    [0.9, -1.4, 17],
    [3.4, -1.4, 18.6],
    [3.4, 1.4, 18.6],
    [0.9, 1.4, 17],
    GLASS_DARK,
    false,
    true
  );
  // (the platform, the radar ball on it)
  drum(b, 0, 0, top - 0.6, top, 2.6, 2.6, 6, STEEL_DARK);
  b.blob([0, 0, top + 3.2], 3, 3, TRIM, 0.04);
  // (the anemometer: its rod, three arms and their cups; the wind vane above)
  b.prism([0, 0, top + 6], [0, 0, top + 12.5], 0.18, 0.14, 4, STEEL_DARK);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const tip: Vec = [Math.cos(a) * 2.2, Math.sin(a) * 2.2, top + 9.5];
    b.prism([0, 0, top + 9.5], tip, 0.08, 0.08, 3, STEEL_DARK);
    b.blob(tip, 0.55, 0.45, TRIM, 0.1);
  }
  b.prism(
    [-2.3, 0, top + 11.5],
    [2.3, 0, top + 11.5],
    0.15,
    0.06,
    4,
    FROST_METAL
  );
  b.tri(
    [-2.3, 0, top + 11.5],
    [-3.4, 0, top + 12.6],
    [-3.4, 0, top + 10.6],
    FROST_POLE_RED,
    true
  );
  b.blob([0, 0, top + 12.9], 0.45, 0.45, LAMP_RED, 0.1, true);
}

/**
 * Frost Peak's small pieces (frost_pass.py), one per variant (the prop's 6th number, a
 * bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1: a snowdrift carved by the wind along x, low (the kart drives over it);
 * - 2: a snow pole banded red and white, its reflector on top (bends: stops nothing);
 * - 4: a lantern hanging from its post's arm (toward +y), lit at night;
 * - 8: a line of pennants along x between two poles 24 apart, high over the kart;
 * - 16: an instrument shelter: a white louvred box on its four legs
 */
function frostPropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    b.blob([-4, 0.3, 0], 5.6, 2.4, SNOW, 0.15);
    b.blob([1.8, -0.2, 0], 6.6, 3.3, SNOW, 0.15);
    b.blob([7.2, 0.4, 0], 3.6, 1.7, FROST_SNOW_SHADE, 0.15);
    b.blob([-8.4, -0.4, 0], 2.4, 1.1, FROST_SNOW_SHADE, 0.15);
  });
  part(2, 1, 0, () => {
    for (let k = 0; k < 7; k++) {
      const color = k % 2 ? SNOW : FROST_POLE_RED;
      b.prism([0, 0, k * 1.5 - 0.5], [0, 0, k * 1.5 + 1], 0.3, 0.3, 5, color);
    }
    b.box([0, 0.2, 8.6], 0.8, 0.3, 0.8, 0, LAMP_WARM);
  });
  part(4, 1, 0, () => {
    b.prism([0, 0, -0.5], [0, 0, 10], 0.45, 0.36, 5, FROST_WOOD);
    b.prism([0, -0.3, 9.4], [0, 2.8, 9.4], 0.2, 0.2, 4, FROST_WOOD);
    b.blob([0, 0, 10.1], 0.7, 0.35, SNOW, 0.1);
    b.prism([0, 2.6, 9.2], [0, 2.6, 8.6], 0.06, 0.06, 3, FROST_METAL);
    drum(b, 0, 2.6, 5.8, 6.2, 0.95, 0.95, 4, FROST_METAL);
    drum(b, 0, 2.6, 6.2, 8.1, 0.8, 0.8, 4, LAMP_WARM, LAMP_WARM, true);
    b.pyramid([0, 2.6, 8.1], 2.2, 0.9, 0, FROST_METAL);
  });
  part(8, 1, 0, () => {
    for (const x of [-12, 12]) {
      b.prism([x, 0, -0.5], [x, 0, 14], 0.4, 0.28, 5, FROST_WOOD);
      b.blob([x, 0, 14.1], 0.55, 0.3, SNOW, 0.1);
    }
    const n = 12;
    const rope = (t: number): Vec => [
      -12 + 24 * t,
      0,
      13.4 - 2.4 * (1 - (2 * t - 1) ** 2),
    ];
    for (let k = 0; k < n; k++) {
      b.prism(rope(k / n), rope((k + 1) / n), 0.07, 0.07, 3, FROST_WOOD);
    }
    for (let k = 1; k < n; k++) {
      const [x, y, z] = rope(k / n);
      const color = FROST_PENNANTS[k % FROST_PENNANTS.length];
      b.tri([x - 0.7, y, z], [x + 0.7, y, z], [x, y, z - 1.9], color, true);
    }
  });
  part(16, 1, 0, () => {
    for (const [x, y] of [
      [-1.8, -1.3],
      [1.8, -1.3],
      [1.8, 1.3],
      [-1.8, 1.3],
    ]) {
      b.prism([x, y, -0.5], [x, y, 5.2], 0.2, 0.2, 4, TRIM);
    }
    b.box([0, 0, 5], 4.4, 3.4, 3.2, 0, TRIM);
    for (let z = 5.5; z < 8; z += 0.6) {
      quad(
        b,
        [-2, 1.72, z],
        [2, 1.72, z],
        [2, 1.72, z + 0.22],
        [-2, 1.72, z + 0.22],
        FROST_LOUVRE
      );
    }
    b.box([0, 0, 8.2], 5, 4, 0.4, 0, TRIM);
    b.box([0, 0, 8.6], 5, 4, 0.5, 0, SNOW);
  });
}

const PORT_STEEL = "#4a505c";
const PORT_STEEL_DARK = "#2a2e36";
const PORT_CONCRETE = "#8e9098";
const PORT_CONCRETE_TOP = "#a4a6ad";
const PORT_HAZARD = "#e0b22c";
const PORT_RUBBER = "#1d1d22";
const PORT_CRANE = "#c4392c";
const PORT_CRANE_WHITE = "#d8dce2";
const PORT_LAMP = "#ffd9a0";
const PORT_RED_LIGHT = "#ff2a3a";
const PORT_GREEN_LIGHT = "#38ff7a";
const PORT_WINDOW = "#ffd27a";
const PORT_WINDOW_COOL = "#9cefff";
const PORT_NEON_PINK = "#ff3fa8";
const PORT_NEON_CYAN = "#28e0ff";
const PORT_HULL = "#24365a";
const PORT_HULL_RED = "#9a2e2a";
const PORT_DECK = "#5e6a6e";
const PORT_NET = "#3a6a5a";
const PORT_FLOAT = "#ff7a1e";
/** The containers' paints (main, its doors' end a shade darker) */
const PORT_PAINTS: [string, string][] = [
  ["#b0362c", "#82261f"],
  ["#2d558f", "#203e6a"],
  ["#cc7222", "#9a5418"],
  ["#327f4e", "#245c38"],
  ["#21767f", "#18565c"],
  ["#c09a2e", "#8e7120"],
  ["#70747e", "#52555c"],
  ["#74303e", "#55222d"],
];
/** The gantry crane's legs: at x ±PORT_LEG.x, y ±PORT_LEG.y, PORT_LEG.half a side */
const PORT_LEG = { x: 11, y: 8, half: 1.3, top: 27 };

/**
 * A box from (x0, y0, z0) to (x1, y1, z1), its 5 faces (no bottom), lit by the sun or
 * `bright` (glowing at night)
 */
function portBox(
  b: LowPolyBuilder,
  [x0, x1, y0, y1, z0, z1]: readonly number[],
  color: string,
  bright = false,
  top = color
) {
  quad(b, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], top, bright);
  quad(
    b,
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y0, z1],
    [x0, y0, z1],
    color,
    bright
  );
  quad(
    b,
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y1, z1],
    [x1, y1, z1],
    color,
    bright
  );
  quad(
    b,
    [x1, y0, z0],
    [x1, y1, z0],
    [x1, y1, z1],
    [x1, y0, z1],
    color,
    bright
  );
  quad(
    b,
    [x0, y1, z0],
    [x0, y0, z0],
    [x0, y0, z1],
    [x0, y1, z1],
    color,
    bright
  );
}

/**
 * A shipping container (12 × 5 × 5.2, along x) standing at (x, y, z): its paint, its
 * doors' end (+x, or -x `flip`) darker, a lighter roof
 */
function shippingContainer(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  paint: number,
  flip = false
) {
  const [main, doors] = PORT_PAINTS[paint % PORT_PAINTS.length];
  b.box([x, y, z], 12, 5, 5.2, 0, main);
  const end = x + (flip ? -6.03 : 6.03);
  quad(
    b,
    [end, y - 2.3, z + 0.3],
    [end, y + 2.3, z + 0.3],
    [end, y + 2.3, z + 4.9],
    [end, y - 2.3, z + 4.9],
    doors,
    false,
    true
  );
}

/**
 * A hull along y (its bow at +y): its half outline at the deck (x ≥ 0, from the stern
 * to the bow's tip on x 0), drawn down through `levels` (z, the outline's share, the
 * band's colour above it), its deck closed at the top level
 */
function portHull(
  b: LowPolyBuilder,
  half: readonly [number, number][],
  levels: readonly [number, number, string][],
  deck: string
) {
  const outline: [number, number][] = [
    ...half,
    ...half
      .slice(0, -1)
      .reverse()
      .map(([x, y]): [number, number] => [-x, y]),
  ];
  const ring = ([z, k]: readonly [number, number, string]): Vec[] =>
    outline.map(([x, y]) => [x * k, y * (0.9 + 0.1 * k), z]);
  for (let l = 1; l < levels.length; l++) {
    const lo = ring(levels[l - 1]);
    const hi = ring(levels[l]);
    for (let i = 0; i < outline.length; i++) {
      const j = (i + 1) % outline.length;
      quad(b, lo[i], lo[j], hi[j], hi[i], levels[l][2], false, true);
    }
  }
  const top = ring(levels.at(-1));
  for (let i = 1; i + 1 < top.length; i++) {
    b.tri(top[0], top[i], top[i + 1], deck, true);
  }
}

/** A small light (a bright box `r` a side) at c */
function portLight(b: LowPolyBuilder, c: Vec, r: number, color: string) {
  portBox(
    b,
    [c[0] - r, c[0] + r, c[1] - r, c[1] + r, c[2] - r, c[2] + r],
    color,
    true
  );
}

/**
 * Neon Harbour's big pieces (neon_harbour.py), one per variant (the prop's 6th number,
 * a bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1: a ship-to-shore gantry crane, its boom out over the water toward +y (see
 *   gantryCrane);
 * - 2: a container ship moored, its bow at +y, on the water (see containerShip);
 * - 4: a dockside warehouse, its doors and neon sign on its front +y (see
 *   portWarehouse)
 */
function portCraneParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => gantryCrane(b));
  part(2, 1, 0, () => containerShip(b));
  part(4, 1, 0, () => portWarehouse(b));
}

/**
 * The gantry crane (see portCraneParts, its variant 1): a portal of four red legs (x
 * ±11, y ±8, carried down under the ground: FOOTING_Z) on their bogies, the kart
 * driving between them; a white boom at 29-31 from 20 back over the quay to 58 out
 * over the water, its truss, the machinery house at its back, an A-frame up to 46 and
 * its stays; the driver's cab under the boom, the trolley and its spreader holding a
 * container out over the water; floodlights under the boom, red lights on top (lit at
 * night)
 */
function gantryCrane(b: LowPolyBuilder) {
  const { x: lx, y: ly, half, top } = PORT_LEG;
  for (const x of [-lx, lx]) {
    // (the rail along the quay under each pair of legs)
    portBox(b, [x - 0.5, x + 0.5, -ly - 3, ly + 3, -0.2, 0.4], PORT_STEEL_DARK);
    for (const y of [-ly, ly]) {
      portBox(
        b,
        [x - half, x + half, y - half, y + half, FOOTING_Z, top],
        PORT_CRANE
      );
      portBox(b, [x - 1.8, x + 1.8, y - 2.6, y + 2.6, 0, 1.6], PORT_STEEL_DARK);
      portBox(
        b,
        [x - 1.45, x + 1.45, y - 1.45, y + 1.45, 3, 4.4],
        PORT_HAZARD,
        false,
        PORT_HAZARD
      );
    }
    // (the portal's beams along y, a sill along each side)
    portBox(
      b,
      [x - 1.1, x + 1.1, -ly - 1.1, ly + 1.1, top - 3, top],
      PORT_CRANE
    );
    portBox(b, [x - 0.7, x + 0.7, -ly, ly, 12, 13.4], PORT_CRANE);
  }
  for (const y of [-ly, ly]) {
    portBox(
      b,
      [-lx - 1.1, lx + 1.1, y - 1.1, y + 1.1, top - 3, top],
      PORT_CRANE
    );
  }
  // The boom: two girders, cross members, its truss over the water
  for (const x of [-2.2, 2.2]) {
    portBox(b, [x - 0.7, x + 0.7, -20, 58, 29, 31], PORT_CRANE_WHITE);
    for (let y = 10; y < 58; y += 12) {
      b.prism([x, y, 31], [x, y + 6, 34], 0.25, 0.25, 3, PORT_CRANE_WHITE);
      b.prism([x, y + 6, 34], [x, y + 12, 31], 0.25, 0.25, 3, PORT_CRANE_WHITE);
    }
    b.prism([x, 10, 34], [x, 58, 31.5], 0.3, 0.3, 3, PORT_CRANE_WHITE);
  }
  for (const y of [-18, 0, 20, 40, 56]) {
    portBox(b, [-2.2, 2.2, y - 0.4, y + 0.4, 29.4, 30.6], PORT_STEEL);
  }
  // (the machinery house at its back, its counterweight)
  portBox(
    b,
    [-3.6, 3.6, -19.5, -10, 31, 35.5],
    PORT_CRANE_WHITE,
    false,
    PORT_STEEL
  );
  portBox(b, [-3.65, 3.65, -19.55, -9.95, 32.6, 33.4], PORT_CRANE);
  // The A-frame from the portal's corners, its stays to the boom's ends
  const apex = (x: number): Vec => [x, -2, 46];
  for (const s of [-1, 1]) {
    for (const y of [-ly, ly]) {
      b.prism([s * lx, y, top], apex(s * 2.6), 0.8, 0.6, 4, PORT_CRANE);
    }
    for (const y of [58, 30, -20]) {
      b.prism(apex(s * 2.6), [s * 2.2, y, 31], 0.2, 0.2, 3, PORT_STEEL);
    }
    portLight(b, [s * 2.6, -2, 46.8], 0.55, PORT_RED_LIGHT);
    portLight(b, [s * 2.2, 57.6, 31.8], 0.45, PORT_RED_LIGHT);
  }
  portBox(b, [-3, 3, -2.6, -1.4, 45, 46.2], PORT_CRANE);
  // The cab under the boom, its windows lit
  portBox(b, [-1.8, 1.8, 13, 16.4, 25.6, 29], PORT_CRANE_WHITE);
  quad(
    b,
    [-1.6, 16.45, 26.2],
    [1.6, 16.45, 26.2],
    [1.6, 16.45, 28.4],
    [-1.6, 16.45, 28.4],
    PORT_WINDOW_COOL,
    true,
    true
  );
  // The trolley, its ropes, the spreader and its container over the water
  portBox(b, [-2.6, 2.6, 36, 40, 31, 32.4], PORT_STEEL_DARK);
  for (const x of [-1.4, 1.4]) {
    b.prism([x, 38, 29], [x * 2.6, 38, 15.2], 0.12, 0.12, 3, PORT_STEEL_DARK);
  }
  portBox(b, [-6.2, 6.2, 37, 39, 14.4, 15.2], PORT_HAZARD);
  shippingContainer(b, 0, 38, 9.2, 0);
  // (floodlights under the boom)
  for (const y of [22, 46]) {
    portBox(b, [-1.4, 1.4, y - 1, y + 1, 28.4, 29], PORT_LAMP, true);
  }
}

/**
 * The container ship (see portCraneParts, its variant 2), 19 wide, 100 long along y
 * (its bow at +y): its hull dark blue, red below the waterline (z 0, the water's
 * surface: drawn down to -4), its deck at 7; bays of containers in many colours, its
 * accommodation block at the stern (decks of lit windows, the bridge and its wings),
 * the funnel, a mast at the bow, its lights lit at night
 */
function containerShip(b: LowPolyBuilder) {
  portHull(
    b,
    [
      [8.6, -48],
      [9.4, -40],
      [9.4, 30],
      [8, 39],
      [4.6, 46],
      [0, 50],
    ],
    [
      [-4, 0.78, PORT_HULL_RED],
      [0.8, 0.94, PORT_HULL_RED],
      [7.6, 1, PORT_HULL],
    ],
    PORT_DECK
  );
  // (the bulwark's white line)
  for (const x of [-9.42, 9.42]) {
    quad(
      b,
      [x, -40, 6.4],
      [x, 30, 6.4],
      [x, 30, 7.2],
      [x, -40, 7.2],
      PORT_CRANE_WHITE,
      false,
      true
    );
  }
  // The bays: stacks of containers along the ship, three across, their tiers varied
  const tiers = [3, 2, 3, 3, 1, 2, 3, 2, 2, 3, 1, 2, 3, 2, 3];
  let k = 0;
  for (let bay = 0; bay < 5; bay++) {
    const y = -24 + bay * 12.6;
    for (const x of [-5.6, 0, 5.6]) {
      for (let t = 0; t < tiers[k]; t++) {
        const [main, doors] = PORT_PAINTS[(k * 3 + t * 5) % PORT_PAINTS.length];
        b.box([x, y, 7.6 + t * 5.2], 5.2, 12, 5.2, 0, t % 2 ? doors : main);
      }
      k++;
    }
  }
  // The accommodation block at the stern, its decks of lit windows, the bridge
  portBox(b, [-7, 7, -44, -33, 7.6, 22], PORT_CRANE_WHITE, false, PORT_STEEL);
  portBox(
    b,
    [-9.8, 9.8, -38, -33.6, 22, 25],
    PORT_CRANE_WHITE,
    false,
    PORT_STEEL
  );
  for (const z of [10, 13.5, 17, 20.4]) {
    quad(
      b,
      [-6, -32.95, z],
      [6, -32.95, z],
      [6, -32.95, z + 1.2],
      [-6, -32.95, z + 1.2],
      z > 15 ? PORT_WINDOW : PORT_WINDOW_COOL,
      true,
      true
    );
  }
  quad(
    b,
    [-9.4, -33.55, 23],
    [9.4, -33.55, 23],
    [9.4, -33.55, 24.4],
    [-9.4, -33.55, 24.4],
    PORT_WINDOW_COOL,
    true,
    true
  );
  // (the funnel, its band, a mast on the bridge)
  portBox(
    b,
    [-2.2, 2.2, -45, -40.4, 22, 29],
    PORT_HULL_RED,
    false,
    PORT_RUBBER
  );
  portBox(b, [-2.25, 2.25, -45.05, -40.35, 25, 26.4], PORT_CRANE_WHITE);
  b.prism([0, -36, 25], [0, -36, 31], 0.25, 0.2, 4, PORT_STEEL);
  portLight(b, [0, -36, 31.4], 0.5, PORT_LAMP);
  // The bow's mast and its light, the stern's light, the sidelights (red to port:
  // -x, green to starboard: +x)
  b.prism([0, 44, 7.6], [0, 44, 17], 0.3, 0.25, 4, PORT_STEEL);
  portLight(b, [0, 44, 17.4], 0.55, PORT_LAMP);
  portLight(b, [0, -47.6, 8.6], 0.5, PORT_LAMP);
  portLight(b, [-9.9, -35, 23.4], 0.5, PORT_RED_LIGHT);
  portLight(b, [9.9, -35, 23.4], 0.5, PORT_GREEN_LIGHT);
}

/**
 * The dockside warehouse (see portCraneParts, its variant 4), 40 × 26: walls of
 * blue-grey cladding on a concrete base (carried down under the ground: FOOTING_Z), a
 * low gabled roof along x, two roller doors on its front (+y) in hazard frames, the
 * neon sign over them (pink and cyan, lit at night), a band of lit windows high on
 * its sides and back, lamps over the doors
 */
function portWarehouse(b: LowPolyBuilder) {
  const wall = "#5e7686";
  const wallDark = "#4c6070";
  const roof = "#474c56";
  portBox(b, [-20.4, 20.4, -13.4, 13.4, FOOTING_Z, 1], PORT_CONCRETE);
  portBox(b, [-20, 20, -13, 13, 1, 13], wall, false, roof);
  // (the cladding's ribs on the long walls)
  for (let x = -18; x <= 18; x += 4) {
    for (const y of [-13.05, 13.05]) {
      quad(
        b,
        [x - 0.3, y, 1],
        [x + 0.3, y, 1],
        [x + 0.3, y, 13],
        [x - 0.3, y, 13],
        wallDark,
        false,
        true
      );
    }
  }
  // The gabled roof along x, its gable ends
  for (const s of [-1, 1]) {
    quad(
      b,
      [-20.6, s * 13.8, 12.6],
      [20.6, s * 13.8, 12.6],
      [20.6, 0, 18],
      [-20.6, 0, 18],
      roof,
      false,
      true
    );
    b.tri([s * 20, -13, 13], [s * 20, 13, 13], [s * 20, 0, 18], wall, true);
  }
  // The roller doors in their hazard frames, the neon sign over them, lamps
  for (const x of [-9, 9]) {
    quad(
      b,
      [x - 5.6, 13.06, 1],
      [x + 5.6, 13.06, 1],
      [x + 5.6, 13.06, 10.2],
      [x - 5.6, 13.06, 10.2],
      PORT_HAZARD,
      false,
      true
    );
    quad(
      b,
      [x - 4.8, 13.1, 1],
      [x + 4.8, 13.1, 1],
      [x + 4.8, 13.1, 9.4],
      [x - 4.8, 13.1, 9.4],
      "#8c9198",
      false,
      true
    );
    for (let z = 2.6; z < 9.4; z += 1.6) {
      quad(
        b,
        [x - 4.8, 13.14, z],
        [x + 4.8, 13.14, z],
        [x + 4.8, 13.14, z + 0.3],
        [x - 4.8, 13.14, z + 0.3],
        "#6c7178",
        false,
        true
      );
    }
    portLight(b, [x, 13.5, 11], 0.45, PORT_LAMP);
  }
  quad(
    b,
    [-3.4, 13.12, 3.5],
    [3.4, 13.12, 3.5],
    [3.4, 13.12, 12.2],
    [-3.4, 13.12, 12.2],
    PORT_RUBBER,
    false,
    true
  );
  quad(
    b,
    [-3, 13.16, 10.6],
    [3, 13.16, 10.6],
    [3, 13.16, 11.8],
    [-3, 13.16, 11.8],
    PORT_NEON_PINK,
    true,
    true
  );
  quad(
    b,
    [-3, 13.16, 4.2],
    [3, 13.16, 4.2],
    [3, 13.16, 4.6],
    [-3, 13.16, 4.6],
    PORT_NEON_CYAN,
    true,
    true
  );
  for (let k = 0; k < 4; k++) {
    const z = 5.6 + k * 1.2;
    quad(
      b,
      [-2.4 + (k % 2) * 0.6, 13.16, z],
      [2.4 - (k % 2) * 0.6, 13.16, z],
      [2.4 - (k % 2) * 0.6, 13.16, z + 0.45],
      [-2.4 + (k % 2) * 0.6, 13.16, z + 0.45],
      k % 2 ? PORT_NEON_CYAN : PORT_NEON_PINK,
      true,
      true
    );
  }
  // (the high windows, lit: along its sides and back)
  for (const x of [-20.05, 20.05]) {
    quad(
      b,
      [x, -10, 9.6],
      [x, 10, 9.6],
      [x, 10, 11.2],
      [x, -10, 11.2],
      PORT_WINDOW,
      true,
      true
    );
  }
  quad(
    b,
    [-17, -13.1, 9.6],
    [17, -13.1, 9.6],
    [17, -13.1, 11.2],
    [-17, -13.1, 11.2],
    PORT_WINDOW,
    true,
    true
  );
}

/**
 * Neon Harbour's small pieces (neon_harbour.py), one per variant (the prop's 6th
 * number, a bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1, 2, 4: stacks of shipping containers (along x): two by two and one on top;
 *   three across and two on them; a column of three and one beside it;
 * - 8: a mooring bollard; 16: a quay's floodlight mast, its lamps lit at night;
 * - 32: a rack of fishing nets drying, orange floats, a heap of nets at its foot;
 * - 64, 128: a channel buoy, red or green, its light lit at night (on the water);
 * - 256: a tug moored, its bow at +y (on the water), its wheelhouse lit;
 * - 512: a quay's section along x, 24 long: a concrete apron to y 4, its face down
 *   into the water, a yellow edge line, rubber fenders (the kart drives on it)
 */
function portPropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    shippingContainer(b, 0, -2.6, 0, 0);
    shippingContainer(b, 0, 2.6, 0, 1, true);
    shippingContainer(b, 0, -2.6, 5.2, 4);
    shippingContainer(b, 0, 2.6, 5.2, 2);
    shippingContainer(b, 0, -2.6, 10.4, 5, true);
  });
  part(2, 1, 0, () => {
    shippingContainer(b, 0, -5.2, 0, 3);
    shippingContainer(b, 0, 0, 0, 6, true);
    shippingContainer(b, 0, 5.2, 0, 7);
    shippingContainer(b, 0, -5.2, 5.2, 1);
    shippingContainer(b, 0, 0, 5.2, 2, true);
  });
  part(4, 1, 0, () => {
    shippingContainer(b, 0, -2.6, 0, 5);
    shippingContainer(b, 0, -2.6, 5.2, 0, true);
    shippingContainer(b, 0, -2.6, 10.4, 4);
    shippingContainer(b, 0, 2.6, 0, 7, true);
  });
  part(8, 1, 0, () => {
    drum(b, 0, 0, -0.5, 1.6, 1.05, 0.85, 7, PORT_STEEL_DARK);
    drum(b, 0, 0, 1.6, 2.2, 1.35, 1.35, 7, PORT_STEEL_DARK, PORT_HAZARD);
  });
  part(16, 1, 0, () => {
    portBox(b, [-1.1, 1.1, -1.1, 1.1, -0.5, 1.2], PORT_CONCRETE);
    b.prism([0, 0, 1.2], [0, 0, 20], 0.42, 0.3, 6, PORT_STEEL);
    portBox(b, [-3.4, 3.4, -0.3, 0.3, 19.6, 20.2], PORT_STEEL);
    for (const x of [-2.6, 2.6]) {
      portBox(b, [x - 1, x + 1, -0.2, 0.9, 18.8, 19.7], PORT_STEEL_DARK);
      quad(
        b,
        [x - 0.85, 0.92, 18.9],
        [x + 0.85, 0.92, 18.9],
        [x + 0.85, 0.92, 19.6],
        [x - 0.85, 0.92, 19.6],
        PORT_LAMP,
        true,
        true
      );
      quad(
        b,
        [x - 0.85, -0.15, 18.75],
        [x + 0.85, -0.15, 18.75],
        [x + 0.85, 0.85, 18.75],
        [x - 0.85, 0.85, 18.75],
        PORT_LAMP,
        true,
        true
      );
    }
  });
  part(32, 1, 0, () => {
    for (const x of [-5, 5]) {
      b.prism([x, 0, -0.5], [x, 0, 6.4], 0.3, 0.26, 4, "#5a4a3a");
    }
    b.prism([-5.4, 0, 6.2], [5.4, 0, 6.2], 0.2, 0.2, 4, "#6a5a48");
    for (const s of [-1, 1]) {
      quad(
        b,
        [-4.6, 0, 6.1],
        [4.6, 0, 6.1],
        [4.2, s * 1.3, 1.4],
        [-4.4, s * 1.2, 1.8],
        PORT_NET,
        false,
        true
      );
    }
    for (let k = 0; k < 6; k++) {
      portBox(
        b,
        [-4 + k * 1.6 - 0.3, -4 + k * 1.6 + 0.3, -0.35, 0.35, 5.3, 5.9],
        PORT_FLOAT
      );
    }
    b.blob([2.6, 2.2, 0.4], 1.6, 0.9, PORT_NET, 0.3);
    b.blob([3.4, 2.6, 0.9], 0.4, 0.4, PORT_FLOAT, 0.1);
  });
  for (const [bit, color] of [
    [64, "#c8322c"],
    [128, "#2a8a4a"],
  ] as const) {
    part(bit, 1, 0, () => {
      drum(b, 0, 0, -1.2, 1.2, 1.7, 1.6, 7, color, "#e8e8e8");
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        b.prism(
          [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 1.2],
          [0, 0, 4.6],
          0.14,
          0.14,
          3,
          color
        );
      }
      drum(b, 0, 0, 3.4, 4.4, 0.8, 0.8, 5, color);
      portLight(
        b,
        [0, 0, 4.9],
        0.42,
        bit === 64 ? PORT_RED_LIGHT : PORT_GREEN_LIGHT
      );
    });
  }
  part(256, 1, 0, () => {
    portHull(
      b,
      [
        [2.6, -9],
        [3.1, -7],
        [3.1, 3.5],
        [2.2, 7],
        [0, 9.4],
      ],
      [
        [-1.6, 0.8, PORT_HULL_RED],
        [0.4, 0.95, PORT_HULL_RED],
        [2.6, 1, PORT_RUBBER],
      ],
      "#7a6a58"
    );
    portBox(
      b,
      [-2.2, 2.2, -4.6, 0.6, 2.6, 5.6],
      PORT_CRANE_WHITE,
      false,
      PORT_CRANE
    );
    portBox(
      b,
      [-1.7, 1.7, -3.8, 0, 5.6, 7.6],
      PORT_CRANE_WHITE,
      false,
      PORT_CRANE
    );
    quad(
      b,
      [-1.5, 0.05, 6.1],
      [1.5, 0.05, 6.1],
      [1.5, 0.05, 7.2],
      [-1.5, 0.05, 7.2],
      PORT_WINDOW,
      true,
      true
    );
    portBox(
      b,
      [-0.6, 0.6, -6.6, -5.4, 2.6, 7.2],
      PORT_RUBBER,
      false,
      PORT_RUBBER
    );
    b.prism([0, -1.9, 7.6], [0, -1.9, 10.6], 0.15, 0.12, 3, PORT_STEEL);
    portLight(b, [0, -1.9, 10.9], 0.35, PORT_LAMP);
    // (old tyres as fenders along its sides)
    for (const y of [-5, -1, 3]) {
      for (const x of [-3.15, 3.15]) {
        portBox(b, [x - 0.25, x + 0.25, y - 0.7, y + 0.7, 0.6, 2], PORT_RUBBER);
      }
    }
  });
  part(512, 1, 0, () => {
    portBox(
      b,
      [-12, 12, -8, 4, -12, 0.5],
      PORT_CONCRETE,
      false,
      PORT_CONCRETE_TOP
    );
    quad(
      b,
      [-12, 3.1, 0.52],
      [12, 3.1, 0.52],
      [12, 3.8, 0.52],
      [-12, 3.8, 0.52],
      PORT_HAZARD
    );
    for (const x of [-6, 6]) {
      portBox(b, [x - 1.2, x + 1.2, 4, 4.7, -3, 0.2], PORT_RUBBER);
    }
  });
}

const TINA_RED = "#d81e28";
const TINA_RED_DARK = "#a8161e";
const TINA_WHITE = "#f2f2f2";
const TINA_BLACK = "#1d1d22";
const TINA_GREY = "#c9ccd2";
const TINA_ASPHALT = "#3c3f46";
const TINA_ASPHALT_EDGE = "#2c2e34";
const TINA_STEEL = "#5a606c";
const TINA_SEAT = ["#2f5fb4", "#e8e8ee", "#d81e28"];
const TINA_CROWD = [
  "#f2c94c",
  "#e0503a",
  "#3a8ad8",
  "#f4f1ea",
  "#58b05a",
  "#b04ad8",
  "#ff8a3a",
];
const TINA_SKIN = "#e8b894";
const TINA_LAMP = "#fff1c4";
/**
 * Circuit Tina's floodlight masts (tinaPropParts 8): the mast's height (its head's
 * foot), its head's lamps (columns, rows, their pitch, a lamp's half side): a stadium's
 * banks of lamps, read from across the track at night (their light on the ground:
 * tina_ring.py flood_light)
 */
const TINA_FLOOD = { top: 34, cols: 4, rows: 2, pitch: 2.8, lamp: 1.2 };
const TINA_GLASS = "#9ce6ff";
const TINA_BOARD = "#ffd84a";
const TINA_GOLD = "#e8b730";
const TINA_SILVER = "#c3c8d0";
const TINA_BRONZE = "#b8743c";
const TINA_SIGN_BLUE = "#2f5fb4";

/**
 * A chequered flag or banner in the plane y = `y` from (x0, z0) up and along +x,
 * `cols` × `rows` squares of `s` (two-sided), waving a little along x (`wave`)
 */
function chequer(
  b: LowPolyBuilder,
  [x0, y, z0]: Vec,
  cols: number,
  rows: number,
  s: number,
  wave = 0
) {
  const at = (c: number, r: number): Vec => [
    x0 + c * s,
    y + Math.sin(c * 1.3) * wave * c,
    z0 + r * s,
  ];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      quad(
        b,
        at(c, r),
        at(c + 1, r),
        at(c + 1, r + 1),
        at(c, r + 1),
        (c + r) % 2 ? TINA_WHITE : TINA_BLACK,
        false,
        true
      );
    }
  }
}

/**
 * Circuit Tina's big pieces (tina_ring.py), one per variant (the prop's 6th number, a
 * bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1: the covered grandstand, its seats toward +y (see tinaGrandstand);
 * - 2: the timing tower, its position board lit at night (see tinaTimingTower);
 * - 4: the pit building, its garages open toward +y (see tinaPits);
 * - 8: the start gantry over the track (along y), its two legs at x ±19.5, its start
 *   lights (see tinaGantry)
 */
function tinaStandParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => tinaGrandstand(b));
  part(2, 1, 0, () => tinaTimingTower(b));
  part(4, 1, 0, () => tinaPits(b));
  part(8, 1, 0, () => tinaGantry(b));
}

/**
 * The grandstand (half 38 × 13): six rows of painted seats stepping up toward the back
 * (-y), a crowd of bright shirts on them, a white wall with a red band at the front,
 * the back wall and its posts, a red roof cantilevered from them over the rows, a
 * chequered fascia, floodlights under it (lit at night); its plinth carried down under
 * the ground (FOOTING_Z)
 */
function tinaGrandstand(b: LowPolyBuilder) {
  portBox(b, [-38, 38, -13, 13, FOOTING_Z, 1.5], TINA_GREY);
  // (the front wall, its red band)
  portBox(b, [-38, 38, 11.4, 13, 1.5, 4], TINA_WHITE);
  quad(
    b,
    [-38, 13.02, 2.4],
    [38, 13.02, 2.4],
    [38, 13.02, 3.4],
    [-38, 13.02, 3.4],
    TINA_RED
  );
  // The rows, their seats in blocks of colour, the crowd on them
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const y1 = 11.4 - r * 3.4;
    const z1 = 2.5 + r * 2.2;
    portBox(b, [-37, 37, y1 - 3.4, y1, 1.5, z1], "#b9bcc4", false, "#d4d6dc");
    for (let k = 0; k < 6; k++) {
      const x0 = -36 + k * 12.2;
      portBox(
        b,
        [x0, x0 + 11, y1 - 3.2, y1 - 2.6, z1, z1 + 1.2],
        TINA_SEAT[(k + r) % TINA_SEAT.length]
      );
      // (the spectators: a shirt and a head, on most seats)
      for (let s = 0; s < 5; s++) {
        if ((k * 7 + r * 3 + s * 5) % 4 === 0) {
          continue;
        }
        const x = x0 + 1.2 + s * 2.1;
        const shirt = TINA_CROWD[(k * 5 + r * 3 + s) % TINA_CROWD.length];
        if (lighterModels) {
          // (the lighter profiles: one block, its top the head's color; 10
          // triangles, not 30)
          portBox(
            b,
            [x - 0.6, x + 0.6, y1 - 2.4, y1 - 1.4, z1, z1 + 2.5],
            shirt,
            false,
            TINA_SKIN
          );
          continue;
        }
        portBox(b, [x - 0.6, x + 0.6, y1 - 2.4, y1 - 1.4, z1, z1 + 1.7], shirt);
        b.blob([x, y1 - 1.9, z1 + 2.2], 0.5, 0.5, TINA_SKIN, 0.05);
      }
    }
  }
  // The back wall, its posts and the roof over the rows
  const back = 11.4 - rows * 3.4;
  portBox(b, [-38, 38, -13, back, 1.5, 24], TINA_GREY);
  for (const x of [-36, -18, 0, 18, 36]) {
    portBox(b, [x - 0.9, x + 0.9, back, back + 1.6, 1.5, 25], TINA_STEEL);
  }
  const roof = (x: number, y: number): Vec => [x, y, 25.6 - (y + 13) * 0.08];
  const eave = roof(0, 13)[2];
  quad(
    b,
    roof(-38.5, -13),
    roof(38.5, -13),
    roof(38.5, 13),
    roof(-38.5, 13),
    TINA_RED,
    false,
    true
  );
  quad(
    b,
    [-38.5, -13, 22],
    [38.5, -13, 22],
    roof(38.5, -13),
    roof(-38.5, -13),
    TINA_RED_DARK,
    false,
    true
  );
  // (the chequered fascia along the roof's front, its floodlights under it)
  chequer(b, [-38.5, 13.05, eave - 2.2], 44, 2, 77 / 44);
  for (let x = -33; x <= 33; x += 11) {
    portBox(
      b,
      [x - 1.6, x + 1.6, 10.6, 12.2, eave - 2.9, eave - 2.3],
      TINA_LAMP,
      true
    );
  }
}

/**
 * The timing tower (half 4.5): a white column on its plinth (FOOTING_Z), its red
 * bands, a black position board near its top (rows of positions and names lit at
 * night) on its four faces, a chequered crown, a mast and its red light on top
 */
function tinaTimingTower(b: LowPolyBuilder) {
  portBox(b, [-4.5, 4.5, -4.5, 4.5, FOOTING_Z, 2], TINA_GREY);
  portBox(b, [-2.6, 2.6, -2.6, 2.6, 2, 46], TINA_WHITE);
  for (const z of [8, 18, 28]) {
    portBox(b, [-2.7, 2.7, -2.7, 2.7, z, z + 2.4], TINA_RED);
  }
  // The board, wider than the column, its rows lit on each face
  portBox(b, [-4.2, 4.2, -4.2, 4.2, 46, 62], TINA_BLACK);
  for (let f = 0; f < 4; f++) {
    const [c, s] = [Math.cos((f * Math.PI) / 2), Math.sin((f * Math.PI) / 2)];
    // (u along the face, from its left seen from outside)
    const at = (u: number, z: number): Vec => [
      c * 4.23 - s * u,
      s * 4.23 + c * u,
      z,
    ];
    for (let r = 0; r < 6; r++) {
      const z = 47.4 + r * 2.3;
      const width = 2.4 + ((r * 5 + f * 3) % 4) * 0.7;
      quad(
        b,
        at(3.5, z),
        at(2.3, z),
        at(2.3, z + 1.3),
        at(3.5, z + 1.3),
        TINA_BOARD,
        true
      );
      quad(
        b,
        at(1.6, z),
        at(1.6 - width, z),
        at(1.6 - width, z + 1.3),
        at(1.6, z + 1.3),
        TINA_WHITE,
        true
      );
    }
  }
  // (the crown: two chequered rings, the board's red lid, the mast and its light)
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * Math.PI * 2;
    const a1 = ((k + 1) / 8) * Math.PI * 2;
    const r = 4.6;
    for (let l = 0; l < 2; l++) {
      quad(
        b,
        [Math.cos(a0) * r, Math.sin(a0) * r, 62 + l * 1.4],
        [Math.cos(a1) * r, Math.sin(a1) * r, 62 + l * 1.4],
        [Math.cos(a1) * r, Math.sin(a1) * r, 63.4 + l * 1.4],
        [Math.cos(a0) * r, Math.sin(a0) * r, 63.4 + l * 1.4],
        (k + l) % 2 ? TINA_WHITE : TINA_BLACK,
        false,
        true
      );
    }
  }
  quad(
    b,
    [-4.4, -4.4, 62.2],
    [4.4, -4.4, 62.2],
    [4.4, 4.4, 62.2],
    [-4.4, 4.4, 62.2],
    TINA_RED
  );
  b.prism([0, 0, 62.2], [0, 0, 70], 0.25, 0.12, 4, TINA_STEEL);
  b.blob([0, 0, 70.3], 0.5, 0.5, LAMP_RED, 0.1, true);
}

/**
 * The pit building (half 30 × 9): six garages open toward +y (their insides lit at
 * night), a red band, the race control's glass room upstairs (lit), the terrace's
 * rail, team flags on its roof; its plinth carried down (FOOTING_Z)
 */
function tinaPits(b: LowPolyBuilder) {
  portBox(b, [-30, 30, -9, 9, FOOTING_Z, 1], TINA_GREY);
  portBox(b, [-30, 30, -9, 7, 1, 10], TINA_WHITE);
  for (let k = 0; k < 6; k++) {
    const x = -25 + k * 10;
    // (the garage's opening, lit inside, its door rolled up, its team's colour)
    quad(
      b,
      [x - 3.8, 7.02, 1],
      [x + 3.8, 7.02, 1],
      [x + 3.8, 7.02, 7],
      [x - 3.8, 7.02, 7],
      LIT_WARM,
      true
    );
    portBox(b, [x - 4, x + 4, 7, 7.6, 7, 8], TINA_STEEL);
    portBox(b, [x - 0.6, x + 0.6, 7, 7.4, 8.1, 9.6], TINA_CROWD[k]);
  }
  quad(
    b,
    [-30, 7.02, 8.2],
    [30, 7.02, 8.2],
    [30, 7.02, 10],
    [-30, 7.02, 10],
    TINA_RED
  );
  // The race control upstairs, set back: its glass all round, lit, its roof
  portBox(b, [-18, 18, -8, 2, 10, 11], TINA_STEEL);
  portBox(b, [-18, 18, -8, 2, 11, 16], TINA_GLASS, true);
  for (let x = -18; x <= 18; x += 4) {
    portBox(b, [x - 0.3, x + 0.3, 1.9, 2.3, 11, 16], TINA_WHITE);
  }
  portBox(b, [-19, 19, -9, 3.4, 16, 17.2], TINA_WHITE, false, TINA_GREY);
  // (the terrace's rail along the front)
  for (let x = -29; x <= 29.1; x += 2.9) {
    b.prism([x, 8.4, 10], [x, 8.4, 11.6], 0.12, 0.12, 3, TINA_STEEL);
  }
  b.prism([-29.5, 8.4, 11.6], [29.5, 8.4, 11.6], 0.15, 0.15, 3, TINA_WHITE);
  // (the team flags on the roof)
  for (const [x, color] of [
    [-14, TINA_SEAT[0]],
    [-5, TINA_RED],
    [5, TINA_CROWD[0]],
    [14, TINA_CROWD[4]],
  ] as const) {
    b.prism([x, -3, 17.2], [x, -3, 24], 0.12, 0.1, 3, TINA_STEEL);
    quad(
      b,
      [x, -3, 21.4],
      [x + 3.2, -3, 21.6],
      [x + 3.2, -3, 23.6],
      [x, -3, 23.8],
      color,
      false,
      true
    );
  }
}

/**
 * The start gantry: two red and white legs at x ±19.5 (the kart drives between them,
 * along y), a beam across at 15-18.5 with five pairs of start lights on both faces
 * (red, lit at night), chequered banners under it
 */
function tinaGantry(b: LowPolyBuilder) {
  for (const s of [-1, 1]) {
    const x = s * 19.5;
    portBox(b, [x - 1.4, x + 1.4, -1.4, 1.4, -1, 1], TINA_STEEL);
    for (let k = 0; k < 6; k++) {
      portBox(
        b,
        [x - 1, x + 1, -1, 1, 1 + k * 2.4, 3.4 + k * 2.4],
        k % 2 ? TINA_WHITE : TINA_RED
      );
    }
  }
  portBox(b, [-20.5, 20.5, -1.4, 1.4, 15, 18.5], TINA_BLACK, false, TINA_RED);
  for (const face of [-1, 1]) {
    const y = face * 1.45;
    for (let k = 0; k < 5; k++) {
      const x = -6 + k * 3;
      for (const z of [15.9, 17.6]) {
        portBox(
          b,
          [x - 0.55, x + 0.55, y - 0.1, y + 0.1, z - 0.55, z + 0.55],
          LAMP_RED,
          true
        );
      }
    }
    chequer(b, [-18, y, 12.8], 10, 2, 1.1);
    chequer(b, [7, y, 12.8], 10, 2, 1.1);
  }
}

/**
 * Circuit Tina's small pieces (tina_ring.py), one per variant (the prop's 6th number,
 * a bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1: a section of the practice ring's track along x (24 × 34), flat (the kart drives
 *   on it), red and white kerbs along its two edges, its skirt down into the ground;
 * - 2: a wall of three stacks of tyres along x, red or white on top;
 * - 4: a chequered flag on its pole (its pole stops the kart);
 * - 8: a tall floodlight mast, its head's two rows of lamps toward +y (glowing, bright
 *   at night: TINA_FLOOD);
 * - 16: a billboard facing +y on its two legs, its strip light lit at night;
 * - 32: the podium, its three steps (gold in the middle)
 */
function tinaPropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    portBox(
      b,
      [-12, 12, -17, 17, -6, 0.6],
      TINA_ASPHALT_EDGE,
      false,
      TINA_ASPHALT
    );
    for (const s of [-1, 1]) {
      const [y0, y1] = s > 0 ? [14.2, 17] : [-17, -14.2];
      for (let k = 0; k < 8; k++) {
        const x = -12 + k * 3;
        portBox(b, [x, x + 3, y0, y1, -1, 0.8], k % 2 ? TINA_WHITE : TINA_RED);
      }
      const y = s * 13.4;
      quad(
        b,
        [-12, y - 0.4, 0.63],
        [12, y - 0.4, 0.63],
        [12, y + 0.4, 0.63],
        [-12, y + 0.4, 0.63],
        TINA_WHITE
      );
    }
  });
  part(2, 1, 0, () => {
    for (let k = 0; k < 3; k++) {
      const x = -4.2 + k * 4.2;
      const band = k % 2 ? TINA_WHITE : TINA_RED;
      for (let l = 0; l < 4; l++) {
        const top = l < 3 ? TINA_BLACK : band;
        drum(
          b,
          x,
          0,
          -0.3 + l * 1.15,
          0.8 + l * 1.15,
          2.05,
          2.05,
          8,
          "#2a2a30",
          top
        );
      }
    }
  });
  part(4, 1, 0, () => {
    b.prism([0, 0, -0.5], [0, 0, 15], 0.3, 0.2, 5, TINA_STEEL);
    b.blob([0, 0, 15.2], 0.35, 0.35, TINA_GOLD, 0.1);
    chequer(b, [0.25, 0, 10.4], 6, 4, 1.15, 0.12);
  });
  part(8, 1, 0, () => {
    const { top, cols, rows, pitch, lamp: l } = TINA_FLOOD;
    portBox(b, [-1.4, 1.4, -1.4, 1.4, -0.5, 1], TINA_GREY);
    b.prism([0, 0, 1], [0, 0, top], 0.65, 0.35, 6, TINA_STEEL);
    const hx = (cols * pitch) / 2 + 0.4;
    const z0 = top - 0.6;
    const z1 = z0 + rows * pitch + 0.4;
    portBox(b, [-hx, hx, -0.4, 0.3, z0, z1], TINA_STEEL);
    // (its service walkway under the lamps)
    portBox(b, [-hx, hx, -0.4, 1.8, z0 - 0.6, z0 - 0.2], TINA_STEEL);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = -((cols - 1) * pitch) / 2 + c * pitch;
        const z = z0 + 0.2 + (r + 0.5) * pitch;
        quad(
          b,
          [x - l, 0.32, z - l],
          [x + l, 0.32, z - l],
          [x + l, 0.32, z + l],
          [x - l, 0.32, z + l],
          TINA_LAMP,
          true
        );
      }
    }
    // (the lamps' housings glowing along the head's top, seen from behind too)
    portBox(b, [-hx, hx, -0.5, 0.4, z1, z1 + 0.5], TINA_LAMP, true);
  });
  part(16, 1, 0, () => {
    for (const x of [-5, 5]) {
      b.prism([x, 0, -0.5], [x, 0, 4], 0.3, 0.3, 4, TINA_STEEL);
    }
    portBox(b, [-7, 7, -0.6, 0.4, 4, 9.5], TINA_RED);
    quad(
      b,
      [-7, 0.42, 5],
      [7, 0.42, 5],
      [7, 0.42, 6.2],
      [-7, 0.42, 6.2],
      TINA_WHITE
    );
    quad(
      b,
      [-6, 0.42, 6.8],
      [1, 0.42, 6.8],
      [1, 0.42, 8.8],
      [-6, 0.42, 8.8],
      TINA_SIGN_BLUE
    );
    portBox(b, [-7.2, 7.2, -0.7, 0.7, 9.5, 9.9], TINA_LAMP, true);
  });
  part(32, 1, 0, () => {
    for (const [x, h, top] of [
      [-4.6, 2.2, TINA_SILVER],
      [0, 3.4, TINA_GOLD],
      [4.6, 1.4, TINA_BRONZE],
    ] as const) {
      portBox(
        b,
        [x - 2.3, x + 2.3, -2.6, 2.6, -0.5, h],
        TINA_WHITE,
        false,
        top
      );
    }
    quad(
      b,
      [-6.9, 2.62, 0.2],
      [6.9, 2.62, 0.2],
      [6.9, 2.62, 0.9],
      [-6.9, 2.62, 0.9],
      TINA_RED
    );
  });
}

const ROOF_CONCRETE = "#3a3c48";
const ROOF_CONCRETE_DARK = "#2c2e38";
const ROOF_SLAB = "#555766";
const ROOF_HAZARD = "#c9a227";
const ROOF_HAZARD_DARK = "#24242a";
const ROOF_METAL = "#5a5e6a";
const ROOF_METAL_DARK = "#26282f";
const ROOF_GLASS = "#1a2636";
const ROOF_BRICK = "#584250";
const ROOF_BRICK_DARK = "#463440";
const ROOF_TANK = "#6a4a32";
const ROOF_LAMP = "#fff1c0";
const NEON_PINK = "#ff3fa8";
const NEON_CYAN = "#28e0ff";
const NEON_GREEN = "#4dff7a";
/** The parked cars' paints (roofCar) and their windows' tint */
const ROOF_CAR_PAINTS = ["#d0306e", "#1f9aa8", "#e0b22c", "#7a5ad8", "#d8dce2"];
const ROOF_CAR_GLASS = "#18232e";
/** A chunky 3 × 5 font for the neon letters (roofText): each row's lit columns */
const ROOF_FONT: Record<string, string[]> = {
  E: ["111", "100", "110", "100", "111"],
  H: ["101", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"],
  L: ["100", "100", "100", "100", "111"],
  N: ["101", "111", "111", "111", "101"],
  O: ["111", "101", "101", "101", "111"],
  T: ["111", "010", "010", "010", "010"],
};

/**
 * How far Toit Néon's flat pieces (windows, neon plates, letters) stand out of the
 * face they are laid on, and out of each other when laid on each other (a window on
 * its band): model units, ~0.25 in the world at the pieces' scale. At a hundredth of
 * that they fought the face for the depth buffer (their colors flickering through
 * each other, more the farther)
 */
const ROOF_SKIN = 0.15;

/**
 * An upright rectangle in the plane y = `y`, from x0 to x1 and z0 to z1, facing +y
 * (`face` 1) or -y (-1)
 */
function roofPlate(
  b: LowPolyBuilder,
  [x0, x1, z0, z1]: readonly number[],
  y: number,
  face: number,
  color: string,
  bright = false
) {
  if (face > 0) {
    quad(b, [x1, y, z0], [x0, y, z0], [x0, y, z1], [x1, y, z1], color, bright);
  } else {
    quad(b, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], color, bright);
  }
}

/**
 * Neon letters (ROOF_FONT, a pixel `px` a side, a pixel's gap between letters) in the
 * plane y = `y` facing +y (`face` 1) or -y (-1), centred on x = 0, from z0 up, read
 * left to right from the side they face; lit at night
 */
function roofText(
  b: LowPolyBuilder,
  text: string,
  y: number,
  face: number,
  z0: number,
  px: number,
  color: string
) {
  const width = (text.length * 4 - 1) * px;
  [...text].forEach((ch, k) => {
    ROOF_FONT[ch]?.forEach((row, r) => {
      [...row].forEach((on, c) => {
        if (on === "1") {
          // (from the reader's left: +x seen from +y, -x seen from -y)
          const u = -width / 2 + (k * 4 + c) * px;
          const x0 = face > 0 ? -u - px : u;
          const z = z0 + (4 - r) * px;
          roofPlate(b, [x0, x0 + px, z, z + px], y, face, color, true);
        }
      });
    });
  });
}

/**
 * Neon letters stacked from the top down (ROOF_FONT, a pixel `px`, a pixel's gap
 * between letters) in the plane y = `y` facing `face`, centred on x = `x`, their top
 * at z1; lit at night
 */
function roofTextDown(
  b: LowPolyBuilder,
  text: string,
  x: number,
  y: number,
  face: number,
  z1: number,
  px: number,
  color: string
) {
  [...text].forEach((ch, k) => {
    ROOF_FONT[ch]?.forEach((row, r) => {
      [...row].forEach((on, c) => {
        if (on === "1") {
          const u = (c - 1.5) * px;
          const x0 = x + (face > 0 ? -u - px : u);
          const z = z1 - (k * 6 + r + 1) * px;
          roofPlate(b, [x0, x0 + px, z, z + px], y, face, color, true);
        }
      });
    });
  });
}

/**
 * A parked car along x (half 5.5 × 2.6), its nose toward +x, standing at z: its body,
 * its cabin's windows, its wheels, its headlights and tail lights lit at night
 */
function roofCar(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  paint: string
) {
  portBox(b, [x - 5.5, x + 5.5, y - 2.5, y + 2.5, z + 0.7, z + 2.5], paint);
  portBox(
    b,
    [x - 3, x + 2, y - 2.2, y + 2.2, z + 2.5, z + 4.1],
    ROOF_CAR_GLASS
  );
  portBox(b, [x - 2.8, x + 1.8, y - 2, y + 2, z + 4.1, z + 4.3], paint);
  for (const s of [-1, 1]) {
    for (const wx of [-3.4, 3.4]) {
      portBox(
        b,
        [
          x + wx - 1,
          x + wx + 1,
          y + s * 2.2 - 0.4,
          y + s * 2.2 + 0.4,
          z,
          z + 1.6,
        ],
        ROOF_METAL_DARK
      );
    }
    const ly = y + s * 1.8;
    portBox(
      b,
      [x + 5.5, x + 5.6, ly - 0.5, ly + 0.5, z + 1.4, z + 2],
      ROOF_LAMP,
      true
    );
    portBox(
      b,
      [x - 5.6, x - 5.5, ly - 0.5, ly + 0.5, z + 1.4, z + 2],
      LAMP_RED,
      true
    );
  }
}

/**
 * A fire escape against the wall x = `x` (its landings out to x + 4.5, from y -12 to
 * 12): a landing at each of `levels` (z), a flight of steps up from each to the next,
 * zigzagging, a rail along each landing
 */
function roofFireEscape(b: LowPolyBuilder, x: number, levels: number[]) {
  levels.forEach((z, k) => {
    portBox(b, [x, x + 4.5, -12, 12, z - 0.4, z], ROOF_METAL_DARK);
    b.prism(
      [x + 4.3, -12, z + 2.4],
      [x + 4.3, 12, z + 2.4],
      0.15,
      0.15,
      3,
      ROOF_METAL
    );
    for (const y of [-12, 0, 12]) {
      b.prism(
        [x + 4.3, y, z],
        [x + 4.3, y, z + 2.4],
        0.12,
        0.12,
        3,
        ROOF_METAL
      );
    }
    const next = levels[k + 1];
    if (next !== undefined) {
      const [y0, y1] = k % 2 ? [10, -10] : [-10, 10];
      quad(
        b,
        [x + 0.6, y0, z],
        [x + 3.8, y0, z],
        [x + 3.8, y1, next - 0.4],
        [x + 0.6, y1, next - 0.4],
        ROOF_METAL,
        false,
        true
      );
    }
  });
}

/**
 * A parapet round a roof (half hx × hy) on the roof at z, its top at z + 2.6: its
 * walls, a hazard band on top, a neon tube along it (pink along x, cyan along y, lit
 * at night)
 */
function roofParapet(b: LowPolyBuilder, hx: number, hy: number, z: number) {
  const t = 1.2;
  for (const s of [-1, 1]) {
    const y0 = s > 0 ? hy - t : -hy;
    portBox(
      b,
      [-hx, hx, y0, y0 + t, z, z + 2.2],
      ROOF_CONCRETE,
      false,
      ROOF_HAZARD
    );
    portBox(
      b,
      [-hx, hx, y0 + 0.35, y0 + 0.85, z + 2.2, z + 2.6],
      NEON_PINK,
      true
    );
    const x0 = s > 0 ? hx - t : -hx;
    portBox(
      b,
      [x0, x0 + t, -hy + t, hy - t, z, z + 2.2],
      ROOF_CONCRETE,
      false,
      ROOF_HAZARD_DARK
    );
    portBox(
      b,
      [x0 + 0.35, x0 + 0.85, -hy + t, hy - t, z + 2.2, z + 2.6],
      NEON_CYAN,
      true
    );
  }
}

/**
 * A water tower on four legs at (x, y) on the roof at z: its tank (radius r), its
 * conical lid, a neon ring round it (lit at night) or two hoops
 */
function roofWaterTower(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  r: number,
  tank: string,
  ring?: string
) {
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    b.prism(
      [x + dx * r * 0.75, y + dy * r * 0.75, z],
      [x + dx * r * 0.6, y + dy * r * 0.6, z + 7],
      0.25,
      0.22,
      4,
      ROOF_METAL_DARK
    );
  }
  const z1 = z + 7 + r * 1.6;
  drum(b, x, y, z + 7, z1, r, r, 8, tank);
  drum(b, x, y, z1, z1 + 2 + r * 0.3, r * 1.08, 0.4, 8, ROOF_METAL_DARK);
  if (ring) {
    const zr = z + 7 + r * 0.7;
    drum(b, x, y, zr, zr + 0.8, r + 0.12, r + 0.12, 8, ring, ring, true);
  } else {
    for (const k of [0.35, 1.1]) {
      const zr = z + 7 + r * k;
      drum(b, x, y, zr, zr + 0.4, r + 0.1, r + 0.1, 8, ROOF_METAL);
    }
  }
}

/** An AC unit at (x, y) on z (half 1.6 × 1.4): its box, its fan's grill on top */
function roofAc(b: LowPolyBuilder, x: number, y: number, z: number) {
  portBox(
    b,
    [x - 1.6, x + 1.6, y - 1.4, y + 1.4, z, z + 2.6],
    "#8a8e98",
    false,
    "#9ea2ac"
  );
  drum(b, x, y, z + 2.6, z + 2.75, 1.05, 1.05, 8, ROOF_METAL_DARK);
}

/**
 * Toit Néon's big pieces (neon_rooftop.py), one per variant (the prop's 6th number, a
 * bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1: the arena's tower (half 25 × 22), its rooftop car park on top (see
 *   roofArenaTower);
 * - 2: a lower block (half 24.5 × 16), its fire escape, its HOTEL sign (see roofBlock)
 */
function roofTowerParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => roofArenaTower(b));
  part(2, 1, 0, () => roofBlock(b));
}

/**
 * The arena's tower: a dark concrete shaft (half 20) on its plinth (FOOTING_Z), its
 * floors' window bands (a few lit), neon strips up its four corners and the lobby's
 * lit glass under a canopy on its front (+y), a fire escape zigzagging up its east
 * side (+x, out to 24.5); on its roof (96) the arena: a parapet and its neon tube,
 * parked cars in painted bays, lamp posts, a water tower with its neon ring, the
 * stairwell and its green EXIT light, AC units, an antenna and its red light, and the
 * big « TOIT NEON » sign along its front, lit at night
 */
function roofArenaTower(b: LowPolyBuilder) {
  const top = 96;
  portBox(b, [-20, 20, -20, 20, FOOTING_Z, top], ROOF_CONCRETE);
  // The floors' window bands, a few windows lit (warm, pink or cyan)
  const lit = [LIT_WARM, NEON_PINK, NEON_CYAN, LIT_WARM];
  for (let f = 0; f < 10; f++) {
    const z = 12 + f * 8.2;
    for (let side = 0; side < 4; side++) {
      const c = Math.cos((side * Math.PI) / 2);
      const s = Math.sin((side * Math.PI) / 2);
      // (u along the face, `out` off the wall: the band a skin out, its windows two)
      const at = (u: number, h: number, out = ROOF_SKIN): Vec => [
        c * (20 + out) - s * u,
        s * (20 + out) + c * u,
        h,
      ];
      quad(
        b,
        at(-17, z),
        at(17, z),
        at(17, z + 3.6),
        at(-17, z + 3.6),
        ROOF_GLASS
      );
      for (let w = 0; w < 6; w++) {
        if ((f * 7 + side * 5 + w * 3) % 5 !== 0) {
          continue;
        }
        const u = -15 + w * 6;
        quad(
          b,
          at(u - 2.4, z + 0.3, 2 * ROOF_SKIN),
          at(u + 2.4, z + 0.3, 2 * ROOF_SKIN),
          at(u + 2.4, z + 3.3, 2 * ROOF_SKIN),
          at(u - 2.4, z + 3.3, 2 * ROOF_SKIN),
          lit[(f + side + w) % lit.length],
          true
        );
      }
    }
  }
  // The neon strips up the corners (pink at the front, cyan at the back)
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const x = sx * 20.2;
      const y = sy * 20.2;
      portBox(
        b,
        [x - 0.6, x + 0.6, y - 0.6, y + 0.6, 4, top],
        sy > 0 ? NEON_PINK : NEON_CYAN,
        true
      );
    }
  }
  // The lobby: its lit glass, the canopy and its neon edge
  roofPlate(b, [-8, 8, 0, 7], 20 + ROOF_SKIN, 1, LIT_WARM, true);
  portBox(b, [-10, 10, 20, 22, 7.4, 8.6], ROOF_METAL_DARK);
  roofPlate(b, [-10, 10, 7.4, 8.6], 22 + ROOF_SKIN, 1, NEON_PINK, true);
  // The fire escape up its east side
  roofFireEscape(
    b,
    20,
    Array.from({ length: 8 }, (_, k) => 12 + k * 10.6)
  );
  // The roof: its slab, its parapet, the car park's bays and cars
  portBox(
    b,
    [-21, 21, -21, 21, top, top + 1.2],
    ROOF_CONCRETE_DARK,
    false,
    ROOF_SLAB
  );
  const deck = top + 1.2;
  roofParapet(b, 21, 21, deck);
  for (let k = 0; k < 5; k++) {
    const y = -14.5 + k * 7;
    quad(
      b,
      [-18.5, y - 0.2, deck + 0.04],
      [-5.5, y - 0.2, deck + 0.04],
      [-5.5, y + 0.2, deck + 0.04],
      [-18.5, y + 0.2, deck + 0.04],
      ROOF_HAZARD
    );
  }
  [-11, -4, 3, 10].forEach((y, k) => {
    if (k !== 2) {
      roofCar(
        b,
        -12,
        y,
        deck,
        ROOF_CAR_PAINTS[(k * 2) % ROOF_CAR_PAINTS.length]
      );
    }
  });
  // The lamp posts, the water tower, the stairwell, the AC units, the antenna
  for (const y of [-16, 12]) {
    b.prism([-2, y, deck], [-2, y, deck + 9], 0.3, 0.22, 5, ROOF_METAL);
    b.blob([-2, y, deck + 9.4], 0.8, 0.5, ROOF_LAMP, 0.05, true);
  }
  roofWaterTower(b, [12, -11, deck], 4, ROOF_METAL, NEON_CYAN);
  portBox(b, [8, 17, 3, 11, deck, deck + 7], ROOF_CONCRETE, false, ROOF_SLAB);
  roofPlate(b, [9.5, 12.5, deck, deck + 5], 11 + ROOF_SKIN, 1, LIT_WARM, true);
  roofPlate(
    b,
    [9.8, 12.2, deck + 5.5, deck + 6.5],
    11 + ROOF_SKIN,
    1,
    NEON_GREEN,
    true
  );
  roofAc(b, 3, -17, deck);
  roofAc(b, 3, 6, deck);
  b.prism([-16, -17, deck], [-16, -17, deck + 24], 0.8, 0.2, 4, ROOF_METAL);
  for (const z of [6, 12, 18]) {
    b.prism(
      [-18, -17, deck + z],
      [-14, -17, deck + z],
      0.15,
      0.15,
      3,
      ROOF_METAL
    );
  }
  b.blob([-16, -17, deck + 24.4], 0.6, 0.6, LAMP_RED, 0.1, true);
  // The big sign along the front, on its legs: its panel, its pink frame, its letters
  // on both faces
  const sz0 = deck + 5;
  const sz1 = sz0 + 7.5;
  for (const x of [-12, 0, 12]) {
    b.prism([x, 17.6, deck], [x, 17.6, sz0], 0.35, 0.3, 4, ROOF_METAL_DARK);
  }
  portBox(b, [-16.5, 16.5, 17, 18.2, sz0, sz1], ROOF_HAZARD_DARK);
  for (const [y, face] of [
    [18.2 + ROOF_SKIN, 1],
    [17 - ROOF_SKIN, -1],
  ] as const) {
    roofPlate(b, [-16.5, 16.5, sz0, sz0 + 0.5], y, face, NEON_PINK, true);
    roofPlate(b, [-16.5, 16.5, sz1 - 0.5, sz1], y, face, NEON_PINK, true);
    roofPlate(b, [-16.5, -16, sz0, sz1], y, face, NEON_PINK, true);
    roofPlate(b, [16, 16.5, sz0, sz1], y, face, NEON_PINK, true);
    roofText(b, "TOIT NEON", y, face, sz0 + 1.6, 0.85, NEON_CYAN);
  }
}

/**
 * A lower block: a plum brick shaft (half 20 × 16) on its plinth (FOOTING_Z), five
 * floors of windows (a few lit) and a lit shop front, a fire escape up its east side
 * (+x, out to 24.5), a vertical HOTEL sign out from its west side near its front (-x,
 * out to -23.6, its letters lit at night); on its roof (52) a parapet, a wooden water
 * tower, AC units and an antenna
 */
function roofBlock(b: LowPolyBuilder) {
  const top = 52;
  portBox(b, [-20, 20, -16, 16, FOOTING_Z, top], ROOF_BRICK);
  const lit = [LIT_WARM, NEON_PINK, LIT_WARM, NEON_CYAN];
  for (let f = 0; f < 5; f++) {
    const z = 7 + f * 9;
    portBox(b, [-20.1, 20.1, -16.1, 16.1, z + 6.2, z + 7], ROOF_BRICK_DARK);
    for (const face of [1, -1]) {
      for (let w = 0; w < 5; w++) {
        const x = -16 + w * 8;
        const on = (f * 3 + w * 2 + (face > 0 ? 0 : 1)) % 4 === 0;
        roofPlate(
          b,
          [x - 2, x + 2, z, z + 4.6],
          face * (16 + ROOF_SKIN),
          face,
          on ? lit[(f + w) % lit.length] : ROOF_GLASS,
          on
        );
      }
    }
  }
  // The shop front at the foot of its front: a lit window under a pink strip
  roofPlate(b, [-14, 4, 0.5, 4.5], 16 + ROOF_SKIN, 1, LIT_WARM, true);
  roofPlate(b, [-15, 5, 4.8, 5.5], 16 + ROOF_SKIN, 1, NEON_PINK, true);
  roofFireEscape(b, 20, [9, 18, 27, 36, 45]);
  // The HOTEL sign: a dark blade out from the west wall, its edge cyan
  portBox(b, [-23.6, -20, 9.4, 10.6, 16, 49], ROOF_HAZARD_DARK);
  for (const [y, face] of [
    [10.6 + ROOF_SKIN, 1],
    [9.4 - ROOF_SKIN, -1],
  ] as const) {
    roofPlate(b, [-23.6, -23.2, 16, 49], y, face, NEON_CYAN, true);
    roofTextDown(b, "HOTEL", -21.6, y, face, 47.5, 1, NEON_PINK);
  }
  // The roof: its parapet, a wooden water tower, AC units, an antenna
  portBox(
    b,
    [-20.4, 20.4, -16, 16, top, top + 1],
    ROOF_CONCRETE_DARK,
    false,
    ROOF_SLAB
  );
  const deck = top + 1;
  roofParapet(b, 20.4, 16, deck);
  roofWaterTower(b, [9, -5, deck], 4.2, ROOF_TANK);
  roofAc(b, -10, -9, deck);
  roofAc(b, -5, -9, deck);
  roofAc(b, -10, 8, deck);
  b.prism([-15, 4, deck], [-15, 4, deck + 16], 0.6, 0.15, 4, ROOF_METAL);
  b.blob([-15, 4, deck + 16.3], 0.5, 0.5, LAMP_RED, 0.1, true);
}

/**
 * Toit Néon's small pieces (neon_rooftop.py), one per variant (the prop's 6th number,
 * a bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1: a neon sign on its two legs facing ±y, its pink frame and « NEON » lit at night;
 * - 2, 4: a parked car along x (pink, teal), its lights lit at night;
 * - 8: a concrete barrier along x, its hazard stripes, a pink neon tube on top;
 * - 16: two AC units and a vent;
 * - 32: a neon lamp post, its cyan tube and its lamp lit at night
 */
function roofPropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    for (const x of [-5, 5]) {
      b.prism([x, 0, -0.5], [x, 0, 4.2], 0.3, 0.3, 4, ROOF_METAL_DARK);
    }
    portBox(b, [-6.5, 6.5, -0.6, 0.6, 4, 10.5], ROOF_HAZARD_DARK);
    for (const face of [1, -1]) {
      const y = face * (0.6 + ROOF_SKIN);
      roofPlate(b, [-6.5, 6.5, 4, 4.5], y, face, NEON_PINK, true);
      roofPlate(b, [-6.5, 6.5, 10, 10.5], y, face, NEON_PINK, true);
      roofPlate(b, [-6.5, -6, 4, 10.5], y, face, NEON_PINK, true);
      roofPlate(b, [6, 6.5, 4, 10.5], y, face, NEON_PINK, true);
      roofText(b, "NEON", y, face, 5.4, 0.75, NEON_CYAN);
    }
  });
  part(2, 1, 0, () => roofCar(b, 0, 0, -0.3, ROOF_CAR_PAINTS[0]));
  part(4, 1, 0, () => roofCar(b, 0, 0, -0.3, ROOF_CAR_PAINTS[1]));
  part(8, 1, 0, () => {
    portBox(
      b,
      [-6, 6, -1, 1, -0.5, 1],
      ROOF_CONCRETE_DARK,
      false,
      ROOF_CONCRETE
    );
    portBox(b, [-6, 6, -0.6, 0.6, 1, 2.6], ROOF_CONCRETE);
    for (const face of [1, -1]) {
      for (let k = 0; k < 6; k++) {
        const x = -5.6 + k * 2;
        roofPlate(
          b,
          [x, x + 1, 1.2, 2.3],
          face * (0.6 + ROOF_SKIN),
          face,
          k % 2 ? ROOF_HAZARD_DARK : ROOF_HAZARD
        );
      }
    }
    portBox(b, [-6, 6, -0.25, 0.25, 2.6, 3.1], NEON_PINK, true);
  });
  part(16, 1, 0, () => {
    roofAc(b, -2.2, -1.4, -0.3);
    roofAc(b, 2.2, -1.4, -0.3);
    b.prism([0, 1.8, -0.3], [0, 1.8, 4.5], 0.7, 0.7, 6, ROOF_METAL);
    drum(b, 0, 1.8, 4.5, 5.2, 1.1, 1.1, 6, ROOF_METAL_DARK);
  });
  part(32, 1, 0, () => {
    portBox(b, [-0.6, 0.6, -0.6, 0.6, -0.5, 0.8], ROOF_CONCRETE);
    b.prism([0, 0, 0.8], [0, 0, 15], 0.3, 0.2, 5, ROOF_METAL_DARK);
    portBox(b, [-0.2, 0.2, -0.2, 0.2, 4, 13], NEON_CYAN, true);
    b.prism([0, 0, 15], [2.4, 0, 15.4], 0.18, 0.18, 4, ROOF_METAL_DARK);
    b.blob([2.4, 0, 15], 0.7, 0.45, ROOF_LAMP, 0.05, true);
  });
}

/**
 * Toit Néon's car park building's façades (circuits.py ROOF_SHELL): a section's half
 * length along x (16 px at scale 100), its depth out from the deck's edge (+y, past
 * the walls' one cell of slope: 19.5 px), its face carried down this far under the
 * deck (the ground 26 to 77 px below it), its floors' height
 */
const ROOF_SHELL = { half: 32 / 3, depth: 13, low: -56, floor: 8 };
/**
 * Its ramp's walls (circuits.py ROOF_RAMP_WALL): a section's half length along y
 * (16 px at scale 100), from its origin on the ramp (34 px from its centreline) its
 * parapet's inner face, its thickness and height over the ramp, the wall's outer face
 * (+x: 77.5 px from the ramp's centreline), its face carried down as the façades'
 */
const ROOF_RAMP_WALL = {
  half: 32 / 3,
  inner: 2,
  parapet: 2.4,
  height: 4,
  outer: 29,
};
/** Its floors' bands (lighter than the wall) */
const ROOF_SPANDREL = "#4a4c5a";

/**
 * An upright rectangle in the plane x = `x`, from y0 to y1 and z0 to z1, facing +x
 * (`face` 1) or -x (-1)
 */
function roofSidePlate(
  b: LowPolyBuilder,
  [y0, y1, z0, z1]: readonly number[],
  x: number,
  face: number,
  color: string,
  bright = false
) {
  if (face > 0) {
    quad(b, [x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1], color, bright);
  } else {
    quad(b, [x, y1, z0], [x, y0, z0], [x, y0, z1], [x, y1, z1], color, bright);
  }
}

/**
 * A façade's floors on its face (`plate`: a rectangle [u0, u1, z0, z1] along it, its
 * colour, lit or not, how far out of the face: its lights a skin out of the glass
 * they are laid on) from the deck's edge down: a band at the deck, the floors'
 * concrete bands and their open levels in the dark, a few lights in them
 * (`lit(floor, k)`: the light of the k-th of two bays, or none)
 */
function roofFloors(
  plate: (
    rect: readonly number[],
    color: string,
    bright: boolean,
    out: number
  ) => void,
  u0: number,
  u1: number,
  lit: (floor: number, k: number) => string | undefined
) {
  const { floor, low } = ROOF_SHELL;
  plate([u0, u1, -1.3, -0.7], NEON_PINK, true, ROOF_SKIN);
  const bay = (u1 - u0) / 2;
  for (let f = 0; -2.5 - (f + 1) * floor > low; f++) {
    const top = -2.5 - f * floor;
    plate([u0, u1, top - 3, top], ROOF_SPANDREL, false, ROOF_SKIN);
    plate(
      [u0 + 0.6, u1 - 0.6, top - floor, top - 3],
      ROOF_GLASS,
      false,
      ROOF_SKIN
    );
    for (let k = 0; k < 2; k++) {
      const color = lit(f, k);
      if (color) {
        const u = u0 + bay * (k + 0.5);
        plate(
          [u - bay * 0.32, u + bay * 0.32, top - 6.8, top - 4.2],
          color,
          true,
          2 * ROOF_SKIN
        );
      }
    }
  }
}

/**
 * Toit Néon's car park building round its raised deck (circuits.py ROOF_SHELL), one
 * per variant (the prop's 6th number, a bit each), its top at the deck's edge (the
 * prop's ground), its front (+y) outward, its face carried down under the ground,
 * each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1, 2: a section of façade (half 10.7 along x, 13 deep): its wall over the walls'
 *   slope, a kerb along its edge, a neon band under it, the floors' concrete bands
 *   and their open levels, a few lit (two patterns);
 * - 4: a corner's pillar (13 × 13 from the corner, +x and +y outward), a cyan neon
 *   strip down its edge;
 * - 8: half a section (half 5.3 along x: a run of an odd number of cells, beside a
 *   step of the deck's level), its bays lit as the others;
 * - 16: a section of its ramp's walls (along y, half 10.7; +x outward from its origin
 *   on the ramp), leaning with the ramp (island.ts SLOPED_PROPS): a concrete parapet
 *   along the ramp (hazard paint on its top), the wall's top out to its face, a pink
 *   neon band under its edge, the floors' concrete bands down its face
 */
/**
 * Toit Néon's immense tower under its raised deck (circuits.py ROOF_SPIRE): its body's
 * half side (its faces just behind the façades' (ROOF_SHELL: 339.5 px from its middle
 * at scale 100), its top under their face's foot, down past the ground: the deck 520
 * px over it, its middle on the helipad), its floors' height, the ground's height (the
 * deck 520 px over it), its corners' masts out from its middle (on the façades'
 * parapets); its main door's half width and height (its front on the façade, +y)
 */
const ROOF_SPIRE = {
  half: 226,
  top: -54,
  bottom: -460,
  floor: 8,
  ground: -347,
  deck: 238.6,
};
const ROOF_DOOR = { half: 10, height: 18 };
/** The tower's corners (signs of x, y) */
const SPIRE_CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
/** Its windows' day glass (lit at night: lamp()) */
const SPIRE_WINDOW = "#3c5a78";
/**
 * Its runs of windows in turn: a neon sign (glowing day and night), or undefined: a
 * window lit at night
 */
const SPIRE_SIGNS = [
  undefined,
  NEON_CYAN,
  undefined,
  NEON_PINK,
  undefined,
  undefined,
];

/** Its floor `f`'s band: a neon band (cyan, pink in turn) every 8 floors, or none */
function spireBand(f: number): string | undefined {
  return f % 8 === 4 ? (f % 16 === 4 ? NEON_CYAN : NEON_PINK) : undefined;
}

/** One of the tower's faces (`side` 0..3 round it): a point on it, u along it */
function spireFace(side: number, half: number) {
  const c = Math.cos((side * Math.PI) / 2);
  const s = Math.sin((side * Math.PI) / 2);
  return (u: number, h: number, out = half): Vec => [
    c * out - s * u,
    s * out + c * u,
    h,
  ];
}

/**
 * Toit Néon's tower (circuits.py ROOF_SPIRE), one per variant:
 *
 * - 1: its body under the façades (a landmark): dark glass from under their face down
 *   past the ground, its floors' bands, runs of lit windows, neon strips up its
 *   corners (its poorer model afar: farRoofSpireParts);
 * - 2: its main door at its foot (its front +y out of the façade, at the ground's
 *   level): a lit doorway in a concrete frame, a neon outline, a pink arrow up over
 *   it, a canopy, a cyan frame on the ground before it (where the kart is taken up)
 */
function roofSpireParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    const { half, top, bottom, floor, ground, deck } = ROOF_SPIRE;
    portBox(b, [-half, half, -half, half, bottom, top], ROOF_GLASS);
    for (let side = 0; side < 4; side++) {
      const at = spireFace(side, half);
      let f = 0;
      for (let z = top - 4; z > ground + floor; z -= floor, f++) {
        // (its floors' bands, a neon band every few floors)
        const band = spireBand(f);
        quad(
          b,
          at(-half, z - (band ? 2 : 1.4), half + ROOF_SKIN),
          at(half, z - (band ? 2 : 1.4), half + ROOF_SKIN),
          at(half, z + (band ? 0.6 : 0), half + ROOF_SKIN),
          at(-half, z + (band ? 0.6 : 0), half + ROOF_SKIN),
          band ?? ROOF_SPANDREL,
          band !== undefined
        );
        // (a few runs of windows by floor and side: neon signs, or lit at night)
        for (let k = 0; k < 6; k++) {
          const seed = (f * 37 + side * 11 + k * 23) % 29;
          if (seed > 17) {
            continue;
          }
          const u =
            -half +
            8 +
            (((seed * 53 + k * 89) % 1000) / 1000) * (2 * half - 40);
          const w = 6 + (seed % 4) * 6;
          const sign = SPIRE_SIGNS[(f + side + k) % SPIRE_SIGNS.length];
          const pane = (color: string, bright: boolean) =>
            quad(
              b,
              at(u, z - 6, half + ROOF_SKIN),
              at(u + w, z - 6, half + ROOF_SKIN),
              at(u + w, z - 3, half + ROOF_SKIN),
              at(u, z - 3, half + ROOF_SKIN),
              color,
              bright
            );
          if (sign) {
            pane(sign, true);
          } else {
            lamp(b, f * 5 + side * 3 + k, () => pane(SPIRE_WINDOW, false));
          }
        }
      }
      // (neon strips up its corners, each face's two edges)
      for (const u of [half - 2.5, -half]) {
        quad(
          b,
          at(u, ground - 2, half + 2 * ROOF_SKIN),
          at(u + 2.5, ground - 2, half + 2 * ROOF_SKIN),
          at(u + 2.5, top, half + 2 * ROOF_SKIN),
          at(u, top, half + 2 * ROOF_SKIN),
          side % 2 ? NEON_CYAN : NEON_PINK,
          true
        );
      }
    }
    // (a mast on each corner of the façades' top, out of the deck)
    for (const [sx, sy] of SPIRE_CORNERS) {
      b.prism(
        [sx * deck, sy * deck, 0],
        [sx * deck, sy * deck, 9],
        0.45,
        0.3,
        4,
        ROOF_METAL_DARK
      );
    }
  });
  // (their red lights, blinking at night: the tower seen from afar)
  part(1, 1, BLINK, () => {
    for (const [sx, sy] of SPIRE_CORNERS) {
      b.blob(
        [sx * ROOF_SPIRE.deck, sy * ROOF_SPIRE.deck, 9.8],
        1.3,
        1.3,
        LAMP_RED,
        0.05,
        true
      );
    }
  });
  part(2, 1, 0, () => {
    const { half: w, height: h } = ROOF_DOOR;
    // (the doorway, lit, set in the façade; its frame, its lintel, its canopy)
    quad(
      b,
      [-w, 0.2, 0],
      [w, 0.2, 0],
      [w, 0.2, h],
      [-w, 0.2, h],
      "#9cefff",
      true,
      true
    );
    portBox(b, [-w - 2.5, -w, -0.5, 2, -2, h + 3], ROOF_CONCRETE);
    portBox(b, [w, w + 2.5, -0.5, 2, -2, h + 3], ROOF_CONCRETE);
    portBox(b, [-w - 2.5, w + 2.5, -0.5, 2, h, h + 3], ROOF_CONCRETE);
    portBox(b, [-w - 5, w + 5, -0.5, 7, h + 3, h + 4], ROOF_SLAB);
    // (its neon outline)
    for (const [x0, x1, z0, z1] of [
      [-w - 0.8, -w, 0, h],
      [w, w + 0.8, 0, h],
      [-w - 0.8, w + 0.8, h, h + 0.8],
    ]) {
      quad(
        b,
        [x0, 2.05, z0],
        [x1, 2.05, z0],
        [x1, 2.05, z1],
        [x0, 2.05, z1],
        NEON_CYAN,
        true,
        true
      );
    }
    // (an arrow up over it: the deck's way)
    const z = h + 6;
    b.tri([-5, 0.3, z], [5, 0.3, z], [0, 0.3, z + 7], NEON_PINK, true, true);
    quad(
      b,
      [-2, 0.3, z - 5],
      [2, 0.3, z - 5],
      [2, 0.3, z],
      [-2, 0.3, z],
      NEON_PINK,
      true,
      true
    );
    // (a cyan frame on the ground before it)
    for (const [x0, x1, y0, y1] of [
      [-w, w, 3, 4],
      [-w, w, 15, 16],
      [-w, -w + 1, 3, 16],
      [w - 1, w, 3, 16],
    ]) {
      quad(
        b,
        [x0, y0, 0.15],
        [x1, y0, 0.15],
        [x1, y1, 0.15],
        [x0, y1, 0.15],
        NEON_CYAN,
        true,
        true
      );
    }
  });
}

/**
 * Toit Néon's tower's body afar (roofSpireParts 1), seen from across the island: its
 * box (out to the façades' faces), the façades' block on top (their pink band at the deck's edge), rows of big
 * windows lit at night (lamp(): a beacon of lights in the dark), its neon bands and
 * corners' strips (chunkier than near: still a few pixels from 4 000 px), its
 * corners' red lights blinking at night
 */
function farRoofSpireParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    // (its faces at the façades' (the deck's sheer ground just behind them would hide
    // the body's, afar: beyond the façades' range)
    const { top, bottom, floor, ground, deck } = ROOF_SPIRE;
    const half = deck + 0.7;
    portBox(b, [-half, half, -half, half, bottom, top], ROOF_GLASS);
    portBox(
      b,
      [-half, half, -half, half, ROOF_SHELL.low, 0.15],
      ROOF_CONCRETE,
      false,
      ROOF_SLAB
    );
    for (let side = 0; side < 4; side++) {
      const at = spireFace(side, half);
      quad(
        b,
        at(-half, -3, half + ROOF_SKIN),
        at(half, -3, half + ROOF_SKIN),
        at(half, 0, half + ROOF_SKIN),
        at(-half, 0, half + ROOF_SKIN),
        NEON_PINK,
        true
      );
      // (rows of windows, every 3 floors, a few left out)
      for (let row = 0; top - 8 - row * 3 * floor > ground + 12; row++) {
        const z = top - 8 - row * 3 * floor;
        for (let k = 0; k < 7; k++) {
          if ((row * 5 + k * 3 + side * 7) % 11 < 3) {
            continue;
          }
          const u = -half + 34 + k * 62;
          lamp(b, row * 7 + k + side * 3, () =>
            quad(
              b,
              at(u, z - 9, half + ROOF_SKIN),
              at(u + 34, z - 9, half + ROOF_SKIN),
              at(u + 34, z, half + ROOF_SKIN),
              at(u, z, half + ROOF_SKIN),
              SPIRE_WINDOW
            )
          );
        }
      }
      // (its neon bands, as near)
      for (let f = 0; top - 4 - f * floor > ground + floor; f++) {
        const band = spireBand(f);
        if (band) {
          const z = top - 4 - f * floor;
          quad(
            b,
            at(-half, z - 3.5, half + 2 * ROOF_SKIN),
            at(half, z - 3.5, half + 2 * ROOF_SKIN),
            at(half, z + 1, half + 2 * ROOF_SKIN),
            at(-half, z + 1, half + 2 * ROOF_SKIN),
            band,
            true
          );
        }
      }
      for (const u of [half - 5, -half]) {
        quad(
          b,
          at(u, ground - 2, half + 3 * ROOF_SKIN),
          at(u + 5, ground - 2, half + 3 * ROOF_SKIN),
          at(u + 5, top, half + 3 * ROOF_SKIN),
          at(u, top, half + 3 * ROOF_SKIN),
          side % 2 ? NEON_CYAN : NEON_PINK,
          true
        );
      }
    }
  });
  part(1, 1, BLINK, () => {
    for (const [sx, sy] of SPIRE_CORNERS) {
      farGlow(b, [sx * ROOF_SPIRE.deck, sy * ROOF_SPIRE.deck, 10], 6, LAMP_RED);
    }
  });
}

function roofShellParts(b: LowPolyBuilder, part: PropPart) {
  const { half: h, depth: d, low } = ROOF_SHELL;
  const lights = [LIT_WARM, NEON_CYAN, LIT_WARM, NEON_PINK];
  for (const [bit, seed, hx] of [
    [1, 0, h],
    [2, 1, h],
    [8, 2, h / 2],
  ] as const) {
    part(bit, 1, 0, () => {
      portBox(b, [-hx, hx, 0, d, low, 0.15], ROOF_CONCRETE, false, ROOF_SLAB);
      portBox(
        b,
        [-hx, hx, d - 1.2, d, 0.15, 1.4],
        ROOF_CONCRETE_DARK,
        false,
        ROOF_HAZARD
      );
      roofFloors(
        (rect, color, bright, out) =>
          roofPlate(b, rect, d + out, 1, color, bright),
        -hx,
        hx,
        (f, k) =>
          (f * 3 + k * 2 + seed * 5) % 4 === 0
            ? lights[(f + k + seed) % lights.length]
            : undefined
      );
    });
  }
  part(16, 1, 0, () => {
    const { half: w, inner, parapet, height, outer } = ROOF_RAMP_WALL;
    portBox(
      b,
      [inner, outer, -w, w, low, 0.3],
      ROOF_CONCRETE,
      false,
      ROOF_SLAB
    );
    portBox(
      b,
      [inner, inner + parapet, -w, w, 0.3, height],
      ROOF_CONCRETE_DARK,
      false,
      ROOF_HAZARD
    );
    roofFloors(
      (rect, color, bright, out) =>
        roofSidePlate(b, rect, outer + out, 1, color, bright),
      -w,
      w,
      () => undefined
    );
  });
  part(4, 1, 0, () => {
    portBox(b, [0, d, 0, d, low, 0.15], ROOF_CONCRETE, false, ROOF_SLAB);
    portBox(
      b,
      [0, d, d - 1.2, d, 0.15, 1.4],
      ROOF_CONCRETE_DARK,
      false,
      ROOF_HAZARD
    );
    portBox(
      b,
      [d - 1.2, d, 0, d - 1.2, 0.15, 1.4],
      ROOF_CONCRETE_DARK,
      false,
      ROOF_HAZARD
    );
    const none = () => undefined;
    roofFloors(
      (rect, color, bright, out) =>
        roofPlate(b, rect, d + out, 1, color, bright),
      0,
      d - 0.6,
      none
    );
    roofFloors(
      (rect, color, bright, out) =>
        roofSidePlate(b, rect, d + out, 1, color, bright),
      0,
      d - 0.6,
      none
    );
    portBox(
      b,
      [d - 0.6, d + 0.4, d - 0.6, d + 0.4, low, -0.4],
      NEON_CYAN,
      true
    );
  });
}

/**
 * Toit Néon's pieces on its raised deck (circuits.py VARIANT_TYPES, at the circuit's
 * places), one per variant (the prop's 6th number, a bit each), each within its solid
 * (island.ts SOLID_VARIANTS):
 *
 * - 1: the stairwell (half 9.3 × 12, 15 high), its door at the front (+y) under its
 *   cyan light, its windows lit along its sides, a green EXIT sign on its roof;
 * - 2: a water tower on four legs (the kart drives between them), a cyan neon ring
 *   round its tank;
 * - 4: a radio mast (~34 high): three legs braced, red lights up it, a dish
 */
function roofGearParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    portBox(b, [-9.3, 9.3, -12, 12, -0.5, 14], ROOF_CONCRETE, false, ROOF_SLAB);
    portBox(
      b,
      [-10, 10, -12.7, 12.7, 14, 15],
      ROOF_CONCRETE_DARK,
      false,
      ROOF_SLAB
    );
    roofPlate(b, [-2.7, 2.7, 0, 8.7], 12.02, 1, ROOF_METAL_DARK);
    roofPlate(b, [-1.8, 1.8, 9.4, 10.1], 12.02, 1, NEON_CYAN, true);
    for (const face of [-1, 1]) {
      for (const y of [-6.7, 0, 6.7]) {
        roofSidePlate(
          b,
          [y - 1.7, y + 1.7, 7.5, 9.1],
          face * 9.32,
          face,
          LIT_WARM,
          true
        );
      }
    }
    portBox(b, [-4, 4, 10.6, 11.6, 15, 18.4], ROOF_HAZARD_DARK);
    roofText(b, "EXIT", 11.62, 1, 15.6, 0.45, NEON_GREEN);
  });
  part(2, 1, 0, () => roofWaterTower(b, [0, 0, -0.3], 6, ROOF_TANK, NEON_CYAN));
  part(4, 1, 0, () => {
    portBox(b, [-2.6, 2.6, -2.6, 2.6, -0.5, 0.6], ROOF_CONCRETE);
    const height = 28;
    const legs = [0, 1, 2].map((k) => (k * Math.PI * 2) / 3 + 0.3);
    const foot = (a: number, z: number): Vec => {
      const spread = 2.1 * (1 - z / height) + 0.3;
      return [Math.cos(a) * spread, Math.sin(a) * spread, z];
    };
    for (const a of legs) {
      b.prism(foot(a, 0.6), foot(a, height), 0.3, 0.2, 4, ROOF_METAL_DARK);
    }
    for (let z = 4; z < height - 2; z += 5) {
      for (let k = 0; k < 3; k++) {
        b.prism(
          foot(legs[k], z),
          foot(legs[(k + 1) % 3], z + 2.4),
          0.14,
          0.14,
          3,
          ROOF_METAL
        );
      }
    }
    b.prism([0, 0, height], [0, 0, height + 5.3], 0.17, 0.1, 4, ROOF_METAL);
    for (const z of [height / 3, (height * 2) / 3, height + 5.6]) {
      b.blob([0, 0, z], 0.75, 0.75, LAMP_RED, 0, true);
    }
    const dish = foot(legs[0], height * 0.55);
    b.prism(
      dish,
      [dish[0] + 1.3, dish[1] + 0.7, dish[2] + 0.4],
      2,
      0.4,
      8,
      "#8a8e98"
    );
  });
}

const ORBIT_CONCRETE = "#cfc8bc";
const ORBIT_CONCRETE_DARK = "#8e8980";
const ORBIT_ORANGE = "#e2762c";
const ORBIT_BERM = "#c9a468";
/** The control centre's screens behind its glass: blue, green, amber */
const ORBIT_SCREENS = ["#8fe0ff", "#7cf09a", "#ffbe55"];
/** The launch pad's rocket (its axis) and service tower (its axis, its top) */
const ORBIT_ROCKET = { x: 7, y: 0 };
const ORBIT_TOWER = { x: -15, y: 0, half: 3.5, top: 124 };

/** A ball at (x, y, z), radius r, in bands of drums */
function orbitBall(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  color: string
) {
  const bands = 6;
  for (let k = 0; k < bands; k++) {
    const a0 = -Math.PI / 2 + (k / bands) * Math.PI;
    const a1 = -Math.PI / 2 + ((k + 1) / bands) * Math.PI;
    drum(
      b,
      x,
      y,
      z + Math.sin(a0) * r,
      z + Math.sin(a1) * r,
      Math.max(0.01, Math.cos(a0) * r),
      Math.max(0.01, Math.cos(a1) * r),
      10,
      color
    );
  }
}

/**
 * Station orbitale's space centre (orbital_base.py), one shown each: the heavy launch
 * pad and its rocket by its service tower (1), the control centre (2), the propellant
 * tanks (4), the bunker (8), a beacon (16), a section of the pad's low fence (32); their
 * red lights blinking at night (BLINK);
 * each within its solid (island.ts SOLID_VARIANTS)
 */
function orbitPadParts(b: LowPolyBuilder, part: PropPart) {
  const { x: tx, y: ty, top } = ORBIT_TOWER;
  part(1, 1, 0, () => orbitLaunchPad(b));
  part(1, 1, BLINK, () => {
    b.blob([tx, ty, top + 21], 1.2, 1.2, LAMP_RED, 0.05, true);
    b.blob([tx + 12.6, ty, top + 3.4], 0.9, 0.9, LAMP_RED, 0.05, true);
    b.blob([tx - 8.6, ty, top + 3.4], 0.9, 0.9, LAMP_RED, 0.05, true);
  });
  part(2, 1, 0, () => orbitControl(b));
  part(2, 1, BLINK, () => {
    b.blob([-18, -6, 40.8], 0.8, 0.8, LAMP_RED, 0.05, true);
  });
  part(4, 1, 0, () => orbitTanks(b));
  part(8, 1, 0, () => orbitBunker(b));
  part(16, 1, 0, () => {
    portBox(b, [-0.9, 0.9, -0.9, 0.9, -0.5, 0.8], ORBIT_CONCRETE);
    b.prism([0, 0, 0.8], [0, 0, 14], 0.28, 0.2, 6, STEEL_DARK);
    // (red and white bands up the mast)
    for (let k = 0; k < 5; k++) {
      const z = 2 + k * 2.3;
      drum(
        b,
        0,
        0,
        z,
        z + 1.1,
        0.34,
        0.34,
        6,
        k % 2 ? ROCKET_WHITE : GANTRY_RED
      );
    }
    drum(b, 0, 0, 14, 14.4, 0.55, 0.55, 6, STEEL_DARK);
  });
  part(16, 1, BLINK, () => {
    b.blob([0, 0, 15.1], 0.8, 0.8, LAMP_RED, 0.05, true);
  });
  part(32, 1, 0, () => orbitFence(b));
}

/**
 * A section of the pad's low wire fence along x, 16 long (sections laid end to end):
 * a steel post at each end, a top and a bottom rail, the wire's mesh as thin crossed
 * strands between them, a red and white band along the top rail
 */
function orbitFence(b: LowPolyBuilder) {
  for (const x of [-8, 8]) {
    b.prism([x, 0, -0.5], [x, 0, 5.4], 0.32, 0.22, 4, STEEL_DARK);
  }
  b.prism([-8, 0, 5.1], [8, 0, 5.1], 0.16, 0.16, 4, STEEL);
  b.prism([-8, 0, 0.5], [8, 0, 0.5], 0.12, 0.12, 4, STEEL);
  for (let k = 0; k < 4; k++) {
    const x0 = -8 + k * 4;
    b.prism([x0, 0, 0.5], [x0 + 4, 0, 5.1], 0.06, 0.06, 3, STEEL_DARK);
    b.prism([x0 + 4, 0, 0.5], [x0, 0, 5.1], 0.06, 0.06, 3, STEEL_DARK);
  }
  for (let k = 0; k < 4; k++) {
    const x = -8 + k * 4;
    portBox(
      b,
      [x, x + 2, -0.08, 0.08, 4.4, 4.8],
      k % 2 ? ROCKET_WHITE : GANTRY_RED
    );
  }
}

/**
 * The heavy launch pad (half 30, ~145 high): a concrete pad raised on its plinth
 * (FOOTING_Z), hazard stripes along its edges, its flame trench out the back (-y), the
 * launch mount; on it a three-stage rocket (white, black and orange bands, its fairing
 * and red tip) and its two boosters; beside it the red lattice service tower, its two
 * swing arms reaching the rocket (the crew's cabin at the upper one), a hammerhead
 * crane and a lightning mast on top; floodlights at the pad's corners
 */
function orbitLaunchPad(b: LowPolyBuilder) {
  const { x: rx, y: ry } = ORBIT_ROCKET;
  const { x: tx, y: ty, half: th, top } = ORBIT_TOWER;
  portBox(
    b,
    [-30, 30, -30, 30, FOOTING_Z, 3],
    ORBIT_CONCRETE_DARK,
    false,
    ORBIT_CONCRETE
  );
  // (the flame trench, the hazard stripes along the front and the sides)
  portBox(b, [rx - 4, rx + 4, -29.6, -7, 3, 3.08], ROCKET_BLACK);
  for (let k = 0; k < 14; k++) {
    const u = -28 + k * 4;
    const color = k % 2 ? ROCKET_BLACK : HAZARD_YELLOW;
    portBox(b, [u, u + 4, 28.4, 29.6, 3, 3.1], color);
    portBox(b, [28.4, 29.6, u, u + 4, 3, 3.1], color);
    portBox(b, [-29.6, -28.4, u, u + 4, 3, 3.1], color);
  }
  // The launch mount
  portBox(b, [rx - 8, rx + 8, ry - 6, ry + 6, 3, 9], STEEL_DARK);
  // The rocket: its core in bands, its upper stage, its fairing and tip
  drum(b, rx, ry, 9, 78, 5.2, 5.2, 10, ROCKET_WHITE);
  for (const [z0, z1, color] of [
    [18, 21, ROCKET_BLACK],
    [50, 53, ORBIT_ORANGE],
    [75, 78, ROCKET_BLACK],
  ] as [number, number, string][]) {
    drum(b, rx, ry, z0, z1, 5.35, 5.35, 10, color);
  }
  drum(b, rx, ry, 78, 82, 5.2, 4.4, 10, ROCKET_BLACK);
  drum(b, rx, ry, 82, 104, 4.4, 4.4, 10, ROCKET_WHITE);
  drum(b, rx, ry, 96, 98, 4.55, 4.55, 10, GANTRY_RED);
  drum(b, rx, ry, 104, 114, 4.8, 4.8, 10, ROCKET_WHITE);
  drum(b, rx, ry, 114, 126, 4.8, 0.6, 10, ROCKET_WHITE);
  drum(b, rx, ry, 126, 129, 0.6, 0.1, 6, GANTRY_RED);
  // (its two boosters, their struts and fins)
  for (const side of [-1, 1]) {
    const bx = rx + side * 8.6;
    drum(b, bx, ry, 7, 62, 2.8, 2.8, 8, ROCKET_WHITE);
    drum(b, bx, ry, 7, 12, 2.95, 2.95, 8, ROCKET_BLACK);
    drum(b, bx, ry, 62, 70, 2.8, 0.3, 8, ROCKET_WHITE);
    for (const z of [22, 56]) {
      b.prism(
        [rx + side * 5, ry, z],
        [bx - side * 2.6, ry, z],
        0.5,
        0.5,
        4,
        STEEL_DARK
      );
    }
    b.tri(
      [bx + side * 2.6, ry, 9],
      [bx + side * 2.6, ry, 19],
      [bx + side * 5.8, ry, 9],
      GANTRY_RED,
      true
    );
  }
  // The service tower: four posts, braced, on the pad
  const corners = [
    [-th, -th],
    [th, -th],
    [th, th],
    [-th, th],
  ];
  for (const [sx, sy] of corners) {
    b.prism(
      [tx + sx, ty + sy, 3],
      [tx + sx, ty + sy, top],
      0.55,
      0.55,
      4,
      GANTRY_RED
    );
  }
  for (let z = 13; z <= top; z += 10) {
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = corners[k];
      const [cx, cy] = corners[(k + 1) % 4];
      b.prism(
        [tx + ax, ty + ay, z],
        [tx + cx, ty + cy, z],
        0.32,
        0.32,
        3,
        GANTRY_RED
      );
      b.prism(
        [tx + ax, ty + ay, z - 10],
        [tx + cx, ty + cy, z],
        0.26,
        0.26,
        3,
        GANTRY_RED
      );
    }
  }
  // (its swing arms to the rocket, the crew's cabin at the upper one)
  for (const z of [70, 100]) {
    const [x0, x1] = [tx + th, rx - 4.6];
    b.box([(x0 + x1) / 2, ty, z], x1 - x0, 2.6, 1.4, 0, STEEL_DARK);
    b.box(
      [(x0 + x1) / 2, ty - 1.2, z + 1.4],
      x1 - x0,
      0.25,
      1.4,
      0,
      HAZARD_YELLOW
    );
  }
  b.box([rx - 7, ty, 101.4], 3.4, 3.6, 3.6, 0, BASE_WHITE);
  // (the hammerhead crane and the lightning mast on top)
  portBox(
    b,
    [
      tx - th - 0.6,
      tx + th + 0.6,
      ty - th - 0.6,
      ty + th + 0.6,
      top,
      top + 1.2,
    ],
    GANTRY_RED
  );
  portBox(b, [tx - 9, tx + 13, ty - 1, ty + 1, top + 1.2, top + 3], GANTRY_RED);
  portBox(
    b,
    [tx - 9, tx - 5, ty - 1.6, ty + 1.6, top - 1.6, top + 1.2],
    ROCKET_BLACK
  );
  b.prism(
    [tx + 12.6, ty, top + 1.2],
    [tx + 12.6, ty, top - 14],
    0.12,
    0.12,
    3,
    STEEL_DARK
  );
  b.prism([tx, ty, top + 3], [tx, ty, top + 20], 0.5, 0.15, 4, STEEL_DARK);
  // The floodlights at the pad's corners
  for (const [sx, sy] of [
    [-27, -27],
    [27, -27],
    [27, 27],
    [-27, 27],
  ]) {
    b.prism([sx, sy, 3], [sx, sy, 16], 0.4, 0.3, 4, STEEL_DARK);
    b.blob([sx, sy, 16.6], 1, 0.7, LAMP_WARM, 0.05, true);
  }
}

/**
 * The control centre (half 26 x 14, ~41 high): a long white building on its plinth
 * (FOOTING_Z), its slanted glass front (+y) lit by rows of screens (blue, green,
 * amber), an orange band over it, its door under a canopy; an upper floor and its lit
 * window band, a radome, a mast (its light blinking: BLINK)
 */
function orbitControl(b: LowPolyBuilder) {
  portBox(
    b,
    [-26, 26, -14, 14, FOOTING_Z, 0.6],
    ORBIT_CONCRETE_DARK,
    false,
    ORBIT_CONCRETE
  );
  portBox(b, [-24, 24, -12, 10, 0.6, 13], BASE_WHITE, false, BASE_GREY);
  portBox(b, [-24, 24, 10, 13.6, 0.6, 2.5], BASE_GREY);
  // The slanted glass front, from the sill (y 13.4, z 2.5) up to the roof (y 10, z 12.6)
  const at = (u: number, t: number, out = 0): Vec => [
    u,
    13.4 - 3.4 * t + 0.948 * out,
    2.5 + 10.1 * t + 0.319 * out,
  ];
  quad(b, at(-24, 0), at(24, 0), at(24, 1), at(-24, 1), GLASS_DARK);
  for (const [t0, t1] of [
    [0.12, 0.42],
    [0.56, 0.86],
  ]) {
    for (let k = 0; k < 10; k++) {
      const u = -21.5 + k * 4.8;
      if (k === 4 || k === 5) {
        continue;
      }
      quad(
        b,
        at(u - 1.7, t0, 0.05),
        at(u + 1.7, t0, 0.05),
        at(u + 1.7, t1, 0.05),
        at(u - 1.7, t1, 0.05),
        ORBIT_SCREENS[(k + (t0 > 0.5 ? 1 : 0)) % ORBIT_SCREENS.length],
        true
      );
    }
  }
  glowBox(b, [0, 10.4, 12.6], 48, 0.4, 0.9, ORBIT_ORANGE);
  // (its door between the screens, under a canopy)
  portBox(b, [-3.4, 3.4, 13.4, 13.9, 0.6, 6], GLASS);
  portBox(b, [-5, 5, 9, 14, 6.4, 7.2], BASE_GREY);
  // The upper floor, its lit window band
  portBox(b, [-14, 10, -10, 4, 13, 21], BASE_WHITE, false, BASE_GREY);
  glowBox(b, [-2, 4.05, 16], 22, 0.3, 2.4, BASE_LIGHT);
  // The radome on its drum
  drum(b, 16, -4, 13, 16, 4.6, 4.6, 10, BASE_GREY);
  orbitBall(b, 16, -4, 20.6, 5.4, BASE_WHITE);
  // The mast and its cross arms
  b.prism([-18, -6, 13], [-18, -6, 40], 0.5, 0.25, 4, STEEL_DARK);
  for (const z of [30, 36]) {
    b.prism([-21, -6, z], [-15, -6, z], 0.18, 0.18, 3, STEEL_DARK);
  }
}

/**
 * The propellant tanks (half 16 x 9, ~19 high): two white spheres on their legs, an
 * orange band round each, the pipes between them, a ladder, on a concrete slab
 */
function orbitTanks(b: LowPolyBuilder) {
  portBox(b, [-16, 16, -9, 9, -1, 0.4], ORBIT_CONCRETE);
  for (const x of [-8, 8]) {
    for (const [sx, sy] of [
      [-4.6, -4.6],
      [4.6, -4.6],
      [4.6, 4.6],
      [-4.6, 4.6],
    ]) {
      b.prism(
        [x + sx, sy, 0.4],
        [x + sx * 0.7, sy * 0.7, 10],
        0.45,
        0.4,
        4,
        STEEL_DARK
      );
    }
    orbitBall(b, x, 0, 12, 6.8, ROCKET_WHITE);
    drum(b, x, 0, 11.4, 12.6, 6.85, 6.85, 10, ORBIT_ORANGE);
    b.prism([x, 0, 5.3], [x, 0, 1.4], 0.6, 0.6, 5, STEEL);
  }
  b.prism([-8, 0, 1.4], [8, 0, 1.4], 0.6, 0.6, 5, STEEL);
  b.prism([0, 0, 1.4], [0, 8.6, 1.4], 0.6, 0.6, 5, STEEL);
  // (a ladder up the east sphere)
  for (const sy of [-0.7, 0.7]) {
    b.prism([14.6, sy, 0.4], [14.6, sy, 12], 0.12, 0.12, 3, STEEL_DARK);
  }
  for (let z = 1.6; z < 12; z += 1.6) {
    b.prism([14.6, -0.7, z], [14.6, 0.7, z], 0.1, 0.1, 3, STEEL_DARK);
  }
}

/**
 * The bunker (half 11 x 8, ~14 high): a concrete blockhouse on its plinth
 * (FOOTING_Z), its thick roof, its viewing slit (+y) lit, sand berms heaped against its
 * back and sides, a periscope and its small light
 */
function orbitBunker(b: LowPolyBuilder) {
  portBox(
    b,
    [-11, 11, -8, 8, FOOTING_Z, 0.4],
    ORBIT_CONCRETE_DARK,
    false,
    ORBIT_BERM
  );
  portBox(b, [-8, 8, -5, 5, 0.4, 6.5], ORBIT_CONCRETE);
  portBox(b, [-8.8, 8.8, -5.8, 5.8, 6.5, 8.2], ORBIT_CONCRETE_DARK);
  glowBox(b, [0, 5.05, 3.6], 12, 0.25, 1.3, LIT_WARM);
  // (the berms: against the back and the sides, down to the plinth's edge)
  quad(
    b,
    [-8, -5.8, 6.5],
    [8, -5.8, 6.5],
    [11, -8, 0.4],
    [-11, -8, 0.4],
    ORBIT_BERM
  );
  for (const side of [-1, 1]) {
    quad(
      b,
      [side * 8.8, -5.8, 6.5],
      [side * 8.8, 4, 6.5],
      [side * 11, 6, 0.4],
      [side * 11, -8, 0.4],
      ORBIT_BERM,
      false,
      true
    );
  }
  b.prism([4.5, -2, 8.2], [4.5, -2, 14], 0.3, 0.25, 4, STEEL_DARK);
  b.box([4.5, -1.2, 13.2], 0.8, 1.6, 0.8, 0, STEEL_DARK);
  b.blob([4.5, -2, 14.4], 0.45, 0.45, LAMP_RED, 0.05, true);
}

/** The dish antenna's pedestal (half 6): its concrete base, its white column, its door */
function orbitDishPedestal(b: LowPolyBuilder) {
  drum(b, 0, 0, -1, 1.6, 6, 5.4, 10, ORBIT_CONCRETE);
  drum(b, 0, 0, 1.6, 14, 3.2, 2.4, 10, BASE_WHITE);
  drum(b, 0, 0, 14, 15.2, 3.4, 3.4, 10, BASE_GREY);
  b.box([0, 2.7, 1.6], 1.6, 0.6, 3, 0, BASE_GREY);
}

/**
 * The dish antenna's head, turning about the model's z axis (SPINNING): its turntable,
 * its yoke, a dish 10 across its rim tilted up toward +y, three struts holding its
 * feed at its focus, a red light on it
 */
function orbitDishHead(b: LowPolyBuilder) {
  drum(b, 0, 0, 15.2, 16.4, 3, 3, 10, STEEL_DARK);
  for (const side of [-1, 1]) {
    b.prism([side * 2.6, 0, 16.4], [side * 2.6, 0, 22], 0.6, 0.5, 4, BASE_GREY);
  }
  b.prism([-2.9, 0, 21.6], [2.9, 0, 21.6], 1.1, 1.1, 6, STEEL_DARK);
  const c: Vec = [0, 1.2, 22.5];
  const n = [0, 0.64, 0.77];
  const v = [0, 0.77, -0.64];
  const rim = (k: number, r: number, lift: number): Vec => {
    const a = (k / 14) * Math.PI * 2;
    return [
      c[0] + Math.cos(a) * r + n[0] * lift,
      c[1] + Math.sin(a) * v[1] * r + n[1] * lift,
      c[2] + Math.sin(a) * v[2] * r + n[2] * lift,
    ];
  };
  const back: Vec = [c[0] - n[0] * 1.4, c[1] - n[1] * 1.4, c[2] - n[2] * 1.4];
  for (let k = 0; k < 14; k++) {
    b.tri(c, rim(k, 10, 3), rim(k + 1, 10, 3), BASE_WHITE, true);
    b.tri(back, rim(k + 1, 9.6, 2.6), rim(k, 9.6, 2.6), BASE_GREY);
  }
  const focus: Vec = [c[0] + n[0] * 9, c[1] + n[1] * 9, c[2] + n[2] * 9];
  for (const k of [0, 14 / 3, 28 / 3]) {
    b.prism(rim(k, 9.8, 3), focus, 0.18, 0.18, 3, STEEL_DARK);
  }
  b.blob(focus, 0.9, 0.9, BASE_GREY, 0.05);
  b.blob(
    [focus[0] + n[0] * 1.1, focus[1] + n[1] * 1.1, focus[2] + n[2] * 1.1],
    0.45,
    0.45,
    LAMP_RED,
    0.05,
    true
  );
}

const TOUR_STONE = "#e8dfca";
const TOUR_STONE_DARK = "#b8ab92";
const TOUR_BRICK = "#b4644a";
const TOUR_SLATE = "#4c5a6c";
const TOUR_GOLD = "#e2b440";
const TOUR_IRON = "#2e4a3c";
const TOUR_ROOF = "#3f7a5c";
const TOUR_WATER = "#5ab4dc";
const TOUR_SPRAY = "#d4f0fc";
const TOUR_CURTAIN = "#a4d8ee";
const TOUR_POOL_LIGHT = "#9ae8ff";
const TOUR_CLOCK = "#f6f0dc";
const TOUR_HANDS = "#1e1e24";
const TOUR_PAVING = "#cdbb9c";
const TOUR_PAVING_LIGHT = "#ddcdb2";
const TOUR_PAVING_DARK = "#9f8d74";
const TOUR_BUS_RED = "#c8262e";
const TOUR_BUS_YELLOW = "#f2c230";
const TOUR_SEAT = "#2f5fa8";
const TOUR_SIGN = "#ffb84a";
const TOUR_MAP = "#efe6c8";
const TOUR_INFO = "#2f6fc8";
const TOUR_RATTAN = "#a87a44";
/** The strings of lights' bulbs (lit at night), in turn */
const TOUR_BULBS = ["#ffd86a", "#ff8a5a", "#9ae0ff", "#ffe9a6", "#ff7ab8"];
/** The parasols' cloth: café 2 (red and white), café 4 (green and cream) */
const TOUR_PARASOLS = [
  ["#d23a34", "#f4efe4"],
  ["#2f8a5a", "#efe4c4"],
];

/**
 * A clock's face at c turned along (nx, ny) (a unit vector in the ground's plane): its
 * gilded ring, its face lit at night (lamp(), its id), its two hands (ten past ten)
 */
function tourClock(
  b: LowPolyBuilder,
  c: Vec,
  nx: number,
  ny: number,
  id: number
) {
  disc(b, c, nx, ny, 4.8, 12, TOUR_GOLD);
  lamp(b, id, () =>
    disc(
      b,
      [c[0] + nx * 0.05, c[1] + ny * 0.05, c[2]],
      nx,
      ny,
      4.2,
      12,
      TOUR_CLOCK
    )
  );
  // (u: the viewer's right across the face, v up; just in front of the face)
  const at = (u: number, v: number): Vec => [
    c[0] - ny * u + nx * 0.1,
    c[1] + nx * u + ny * 0.1,
    c[2] + v,
  ];
  for (const [du, dv, w] of [
    [-2.3, 1.3, 0.35],
    [2.9, 2.2, 0.25],
  ]) {
    const len = Math.hypot(du, dv);
    const [pu, pv] = [(-dv / len) * w, (du / len) * w];
    quad(
      b,
      at(-pu, -pv),
      at(pu, pv),
      at(du + pu, dv + pv),
      at(du - pu, dv - pv),
      TOUR_HANDS,
      false,
      true
    );
  }
}

/**
 * The clock tower (half 8, ~104 high, a landmark): its stone plinth (FOOTING_Z), a
 * pale stone shaft (half 6.5) and its brick quoins, its door on its front (+y) under
 * a lit fanlight, narrow windows up its four sides lit at night, a cornice, the clock's
 * stage and its four faces lit at night, the open belfry and its bell, a slate spire,
 * its gilded finial and a red pennant
 */
function tourClockTower(b: LowPolyBuilder) {
  portBox(b, [-8, 8, -8, 8, FOOTING_Z, 2.4], TOUR_STONE_DARK);
  portBox(b, [-6.5, 6.5, -6.5, 6.5, 2.4, 60], TOUR_STONE);
  // The quoins up the corners, a brick block every 8 high
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (let z = 4; z < 58; z += 8) {
        const [x0, x1] = sx > 0 ? [5.2, 6.8] : [-6.8, -5.2];
        const [y0, y1] = sy > 0 ? [5.2, 6.8] : [-6.8, -5.2];
        portBox(b, [x0, x1, y0, y1, z, z + 3], TOUR_BRICK);
      }
    }
  }
  // The door, its fanlight lit at night
  roofPlate(b, [-2, 2, 2.4, 9.5], 6.52, 1, WOOD_DARK);
  lamp(b, 0, () => roofPlate(b, [-1.7, 1.7, 9.8, 11.4], 6.52, 1, LIT_WARM));
  // The windows up the four sides, lit at night
  SIDES.forEach((side, k) => {
    [20, 33, 46].forEach((z, level) => {
      lampPanel(
        b,
        1 + k * 3 + level,
        6.5,
        6.5,
        side,
        0,
        2.2,
        z,
        z + 5,
        WINDOW_DARK
      );
    });
  });
  // The cornice, the clock's stage and its four faces
  portBox(b, [-7.2, 7.2, -7.2, 7.2, 58.8, 60.4], TOUR_STONE_DARK);
  portBox(b, [-7, 7, -7, 7, 60.4, 72], TOUR_STONE);
  for (const [nx, ny] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ] as const) {
    tourClock(b, [nx * 7.05, ny * 7.05, 66.2], nx, ny, 13 + nx + ny * 2);
  }
  portBox(b, [-7.6, 7.6, -7.6, 7.6, 72, 73.4], TOUR_STONE_DARK);
  // The belfry: its four corner piers, its bell
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const [x0, x1] = sx > 0 ? [4.6, 6.6] : [-6.6, -4.6];
      const [y0, y1] = sy > 0 ? [4.6, 6.6] : [-6.6, -4.6];
      portBox(b, [x0, x1, y0, y1, 73.4, 82], TOUR_STONE);
    }
  }
  b.prism([0, 0, 79.4], [0, 0, 82], 0.3, 0.3, 4, TOUR_HANDS);
  drum(b, 0, 0, 75.4, 79.6, 2.8, 1.3, 8, TOUR_GOLD);
  // The spire, its finial and pennant
  portBox(b, [-7.6, 7.6, -7.6, 7.6, 82, 83.4], TOUR_STONE_DARK);
  b.pyramid([0, 0, 83.4], 15, 16.5, 0, TOUR_SLATE);
  b.prism([0, 0, 98], [0, 0, 104.4], 0.3, 0.15, 4, TOUR_GOLD);
  b.blob([0, 0, 101], 0.9, 0.9, TOUR_GOLD, 0.05);
  b.tri([0.2, 0, 104.2], [0.2, 0, 102.4], [3.6, 0, 103.3], AWNING_RED, true);
}

/**
 * The fountain (radius 10): its octagonal stone basin, its water and the lights under
 * it (lit at night), four jets arching in from its rim, its pedestal, a wide bowl
 * spilling its curtain of water, a small bowl on top and its jet
 */
function tourFountain(b: LowPolyBuilder) {
  drum(b, 0, 0, -1, 1.8, 10, 10, 8, TOUR_STONE_DARK, TOUR_STONE);
  drum(b, 0, 0, 1.8, 1.9, 8.9, 8.9, 8, TOUR_WATER);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    b.blob([c * 6.6, s * 6.6, 1.9], 0.5, 0.2, TOUR_POOL_LIGHT, 0.05, true);
    const a2 = a + Math.PI / 4;
    const [c2, s2] = [Math.cos(a2), Math.sin(a2)];
    b.prism(
      [c2 * 9.3, s2 * 9.3, 1.9],
      [c2 * 7.4, s2 * 7.4, 4.6],
      0.3,
      0.25,
      4,
      TOUR_SPRAY
    );
    b.prism(
      [c2 * 7.4, s2 * 7.4, 4.6],
      [c2 * 5.6, s2 * 5.6, 1.9],
      0.25,
      0.2,
      4,
      TOUR_SPRAY
    );
  }
  b.prism([0, 0, 1.9], [0, 0, 6], 1.4, 0.9, 8, TOUR_STONE);
  drum(b, 0, 0, 1.9, 6.6, 5.1, 4.4, 10, TOUR_CURTAIN);
  drum(b, 0, 0, 6, 7.2, 1.2, 4.6, 10, TOUR_STONE, TOUR_WATER);
  b.prism([0, 0, 7.2], [0, 0, 10.4], 0.7, 0.5, 6, TOUR_STONE);
  drum(b, 0, 0, 10.4, 11.2, 0.6, 2.2, 8, TOUR_STONE, TOUR_WATER);
  b.prism([0, 0, 11.2], [0, 0, 14.2], 0.45, 0.1, 5, TOUR_SPRAY);
  b.blob([0, 0, 14], 1.1, 0.8, TOUR_SPRAY, 0.2);
}

/**
 * The bandstand (radius 9.5): its octagonal stone base and the steps up to it on its
 * front (+y), eight cast-iron columns and the railing between them (open at the
 * steps), its frieze and its green roof, a gilded finial, a lantern hung under the
 * roof (lit at night) and bulbs round its eaves (lit at night)
 */
function tourBandstand(b: LowPolyBuilder) {
  drum(b, 0, 0, -1.5, 2, 9.2, 9, 8, TOUR_STONE_DARK, TOUR_PAVING_LIGHT);
  portBox(b, [-2, 2, 8.2, 9.2, -1.5, 1], TOUR_STONE_DARK, false, TOUR_STONE);
  const corner = (k: number, r: number): [number, number] => {
    const a = Math.PI / 2 + ((k + 0.5) / 8) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  for (let k = 0; k < 8; k++) {
    const [x, y] = corner(k, 8.2);
    b.prism([x, y, 2], [x, y, 11], 0.35, 0.3, 6, TOUR_IRON);
    // (the railing to the next column; none across the steps)
    if (k === 7) {
      continue;
    }
    const [x2, y2] = corner(k + 1, 8.2);
    for (const z of [3.2, 4.4]) {
      b.prism([x, y, z], [x2, y2, z], 0.12, 0.12, 4, TOUR_IRON);
    }
  }
  drum(b, 0, 0, 11, 11.9, 8.9, 8.9, 8, TOUR_STONE, TOUR_IRON);
  drum(b, 0, 0, 11.9, 17.2, 9.4, 0.35, 8, TOUR_ROOF);
  b.prism([0, 0, 17], [0, 0, 19.6], 0.25, 0.12, 4, TOUR_GOLD);
  b.blob([0, 0, 18.4], 0.6, 0.6, TOUR_GOLD, 0.05);
  b.prism([0, 0, 10.2], [0, 0, 11.9], 0.08, 0.08, 3, TOUR_HANDS);
  lamp(b, 0, () => drum(b, 0, 0, 8.8, 10.2, 0.7, 0.55, 6, LAMP_WARM));
  for (let k = 0; k < 16; k++) {
    const a = Math.PI / 2 + (k / 16) * Math.PI * 2;
    const [x, y] = [Math.cos(a) * 9, Math.sin(a) * 9];
    portBox(
      b,
      [x - 0.28, x + 0.28, y - 0.28, y + 0.28, 11.1, 11.6],
      TOUR_BULBS[k % TOUR_BULBS.length],
      true
    );
  }
}

/**
 * The open-top double-decker tour bus (half 16 × 4.6) along x, its nose toward +x: its
 * red body and yellow band, its lower deck's windows lit at night, its windscreen, its
 * destination sign lit at night, its head and tail lights (lit at night), its wheels;
 * the open upper deck: its low walls, its rows of blue seats
 */
function tourBus(b: LowPolyBuilder) {
  for (const x of [-10, 10]) {
    for (const s of [-1, 1]) {
      b.prism([x, s * 3.7, 1.5], [x, s * 4.5, 1.5], 1.5, 1.5, 8, TOUR_HANDS);
    }
  }
  portBox(b, [-15.6, 15.6, -4.2, 4.2, 1, 8], TOUR_BUS_RED);
  // The band, the lower deck's windows (on both sides) lit at night
  for (const [y, face] of [
    [4.21, 1],
    [-4.21, -1],
  ] as const) {
    roofPlate(b, [-15.6, 15.6, 3.2, 3.8], y, face, TOUR_BUS_YELLOW);
    for (let k = 0; k < 6; k++) {
      const x = -13.5 + k * 4.4;
      lamp(b, k + (face > 0 ? 0 : 6), () =>
        roofPlate(b, [x, x + 3.6, 4.2, 7.2], y, face, ROOF_CAR_GLASS)
      );
    }
  }
  // The windscreen, the destination sign, the lights
  quad(
    b,
    [15.62, -3.6, 3.8],
    [15.62, 3.6, 3.8],
    [15.62, 3.6, 7.2],
    [15.62, -3.6, 7.2],
    ROOF_CAR_GLASS
  );
  lamp(b, 12, () =>
    quad(
      b,
      [15.63, -2.8, 7.4],
      [15.63, 2.8, 7.4],
      [15.63, 2.8, 7.9],
      [15.63, -2.8, 7.9],
      TOUR_SIGN
    )
  );
  for (const s of [-1, 1]) {
    portBox(
      b,
      [15.6, 15.75, s * 3.2 - 0.6, s * 3.2 + 0.6, 1.8, 2.6],
      ROOF_LAMP,
      true
    );
    portBox(
      b,
      [-15.75, -15.6, s * 3.2 - 0.6, s * 3.2 + 0.6, 1.8, 2.6],
      LAMP_RED,
      true
    );
  }
  // The upper deck: its floor, its low walls, its seats
  portBox(b, [-15.6, 15.6, -4.2, 4.2, 8, 8.3], TOUR_STONE_DARK);
  for (const s of [-1, 1]) {
    const [y0, y1] = s > 0 ? [3.8, 4.2] : [-4.2, -3.8];
    portBox(b, [-15.6, 15.6, y0, y1, 8.3, 10.6], TOUR_BUS_RED);
    portBox(b, [-15.6, 15.6, y0, y1, 10.6, 10.9], TOUR_BUS_YELLOW);
  }
  portBox(b, [14.8, 15.6, -3.8, 3.8, 8.3, 10.6], TOUR_BUS_RED);
  portBox(b, [-15.6, -14.8, -3.8, 3.8, 8.3, 10.6], TOUR_BUS_RED);
  for (let k = 0; k < 6; k++) {
    const x = -12.5 + k * 4.6;
    portBox(b, [x - 0.8, x + 0.8, -3.5, 3.5, 8.3, 9.4], TOUR_SEAT);
    portBox(b, [x - 1, x - 0.6, -3.5, 3.5, 9.4, 10.8], TOUR_SEAT);
  }
}

/**
 * A square's paving (half 29.5, the kart drives on it: island.ts FLOOR_PROPS): its
 * slab carried down into the ground on its edges, its border of darker slabs, a
 * chequer of lighter slabs across it
 */
function tourPaving(b: LowPolyBuilder) {
  const h = 29.5;
  portBox(b, [-h, h, -h, h, -4, 0.5], TOUR_PAVING_DARK, false, TOUR_PAVING);
  const z = 0.55;
  for (const [x0, x1, y0, y1] of [
    [-h, h, -h, -h + 2.5],
    [-h, h, h - 2.5, h],
    [-h, -h + 2.5, -h + 2.5, h - 2.5],
    [h - 2.5, h, -h + 2.5, h - 2.5],
  ]) {
    quad(
      b,
      [x0, y0, z],
      [x1, y0, z],
      [x1, y1, z],
      [x0, y1, z],
      TOUR_PAVING_DARK
    );
  }
  const n = 6;
  const step = (2 * (h - 2.5)) / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if ((i + j) % 2) {
        continue;
      }
      const x0 = -h + 2.5 + i * step + 0.3;
      const y0 = -h + 2.5 + j * step + 0.3;
      const [x1, y1] = [x0 + step - 0.6, y0 + step - 0.6];
      quad(
        b,
        [x0, y0, z],
        [x1, y0, z],
        [x1, y1, z],
        [x0, y1, z],
        TOUR_PAVING_LIGHT
      );
    }
  }
}

/**
 * Visite Urbaine's big pieces (urban_tour.py), one per variant (the prop's 6th number,
 * a bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1: the clock tower (half 8, a landmark: see tourClockTower);
 * - 2: the fountain (radius 10, see tourFountain);
 * - 4: the bandstand (radius 9.5, see tourBandstand);
 * - 8: the open-top tour bus (half 16 × 4.6, see tourBus);
 * - 16: a square's paving (half 29.5, flat: the kart drives on it, see tourPaving)
 */
function tourPlaceParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => tourClockTower(b));
  part(2, 1, 0, () => tourFountain(b));
  part(4, 1, 0, () => tourBandstand(b));
  part(8, 1, 0, () => tourBus(b));
  part(16, 1, 0, () => tourPaving(b));
}

/**
 * A café table and its three chairs under a parasol (radius 3.6), its cloth in two
 * colours (TOUR_PARASOLS)
 */
function tourCafe(b: LowPolyBuilder, [cloth, trim]: readonly string[]) {
  b.prism([0, 0, 0], [0, 0, 2.6], 0.15, 0.15, 4, TOUR_HANDS);
  drum(b, 0, 0, 2.6, 2.8, 1.3, 1.3, 8, TOUR_STONE);
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3 + 0.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    b.box([c * 2.3, s * 2.3, 0], 1.1, 1.1, 1.5, a, TOUR_RATTAN);
    b.box([c * 2.85, s * 2.85, 1.5], 0.25, 1.1, 1.4, a, TOUR_RATTAN);
  }
  b.prism([0, 0, 2.8], [0, 0, 7.4], 0.1, 0.1, 4, TOUR_HANDS);
  const tip: Vec = [0, 0, 7.6];
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * Math.PI * 2;
    const a1 = ((k + 1) / 8) * Math.PI * 2;
    b.tri(
      tip,
      [Math.cos(a0) * 3.5, Math.sin(a0) * 3.5, 5.9],
      [Math.cos(a1) * 3.5, Math.sin(a1) * 3.5, 5.9],
      k % 2 ? trim : cloth,
      true
    );
  }
}

/**
 * Visite Urbaine's small pieces (urban_tour.py), one per variant (the prop's 6th
 * number, a bit each), each within its solid (island.ts SOLID_VARIANTS):
 *
 * - 1: an information board on its two posts facing ±y, its town map on both faces
 *   lit at night, its blue « i » sign on top;
 * - 2, 4: a café table and its chairs under a parasol (red and white, green and
 *   cream);
 * - 8: a string of lights along x between its two posts (at x ±10), its bulbs lit at
 *   night
 */
function tourPropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    for (const x of [-2.7, 2.7]) {
      b.prism([x, 0, -0.5], [x, 0, 7.6], 0.25, 0.25, 4, TOUR_IRON);
    }
    portBox(b, [-3.2, 3.2, -0.4, 0.4, 3, 7.4], TOUR_IRON);
    portBox(b, [-3.4, 3.4, -0.7, 0.7, 7.4, 7.8], TOUR_IRON);
    for (const face of [1, -1]) {
      const y = face * 0.42;
      lamp(b, face > 0 ? 0 : 1, () =>
        roofPlate(b, [-2.8, 2.8, 3.4, 7], y, face, TOUR_MAP)
      );
      const yy = y + face * 0.02;
      roofPlate(b, [-2.2, -0.6, 4.2, 5.6], yy, face, KIOSK_GREEN);
      roofPlate(b, [-2.6, 2.6, 5.8, 6.1], yy, face, TOUR_WATER);
      roofPlate(b, [0.6, 1.2, 4, 4.6], yy, face, AWNING_RED);
    }
    portBox(b, [-1, 1, -0.3, 0.3, 7.8, 9.8], TOUR_INFO);
    for (const face of [1, -1]) {
      const y = face * 0.32;
      roofPlate(b, [-0.25, 0.25, 8.2, 9], y, face, TRIM);
      roofPlate(b, [-0.25, 0.25, 9.2, 9.5], y, face, TRIM);
    }
  });
  part(2, 1, 0, () => tourCafe(b, TOUR_PARASOLS[0]));
  part(4, 1, 0, () => tourCafe(b, TOUR_PARASOLS[1]));
  part(8, 1, 0, () => {
    for (const x of [-10, 10]) {
      b.prism([x, 0, -0.5], [x, 0, 9.2], 0.25, 0.2, 5, TOUR_IRON);
      b.blob([x, 0, 9.3], 0.4, 0.4, TOUR_IRON, 0.05);
    }
    // (the wire sagging between the posts, a bulb hung under each of its joints)
    const sag = (x: number) => 8.8 - 2 * (1 - (x / 10) ** 2);
    const n = 10;
    for (let k = 0; k < n; k++) {
      const x0 = -10 + (k * 20) / n;
      const x1 = -10 + ((k + 1) * 20) / n;
      b.prism([x0, 0, sag(x0)], [x1, 0, sag(x1)], 0.06, 0.06, 3, TOUR_HANDS);
      if (k > 0) {
        portBox(
          b,
          [x0 - 0.25, x0 + 0.25, -0.25, 0.25, sag(x0) - 0.7, sag(x0) - 0.1],
          TOUR_BULBS[k % TOUR_BULBS.length],
          true
        );
      }
    }
  });
}

// ---- The crossroads' signposts (signposts.py) ----

const SIGN_POST = "#7a5230";
const SIGN_POST_DARK = "#4e331c";
const SIGN_BOARD = "#e2c594";
const SIGN_EDGE = "#9a6a3a";
const SIGN_STONE = "#8d877c";
/** The city's signs: a metal post, white plates, their grey rims, a concrete foot */
const SIGN_METAL = "#5f656e";
const SIGN_METAL_DARK = "#3d424a";
const SIGN_PLATE = "#eef0ec";
const SIGN_PLATE_EDGE = "#8a919a";
const SIGN_CONCRETE = "#a19d94";
/**
 * The arrows: from the post's side (y) to the board's end and to the tip, half their
 * height, half their thickness; the top arrow's middle, the step down to the next
 */
const SIGN_FROM = 0.9;
const SIGN_END = 15.4;
const SIGN_TIP = 18.6;
const SIGN_HALF = 1.9;
const SIGN_THICK = 0.3;
const SIGN_TOP = 23.2;
const SIGN_STEP = 4.6;
/**
 * An arrow's variant over this: its site's index in the island's sites (64 at most);
 * over SIGNPOST_KM: its distance in km (rounded, SIGN_KM_MAX at most; 0: none shown)
 */
export const SIGNPOST_SITE = 1024;
export const SIGNPOST_KM = SIGNPOST_SITE * 64;
const SIGN_KM_MAX = 12;
/**
 * The names' atlas (setSignpostSites): three columns, a row per site (and per km in
 * the third), this many texels high; a column's width (an arrow's face's
 * proportions); the board's share of it (the tip after it); the share of the board's
 * text left to the distance on an arrow showing one
 */
const SIGN_ROW = 64;
const SIGN_WIDTH = Math.round(
  (SIGN_ROW * (SIGN_TIP - SIGN_FROM)) / (SIGN_HALF * 2)
);
const SIGN_TEXT = (SIGN_END - SIGN_FROM) / (SIGN_TIP - SIGN_FROM);
const SIGN_KM_SHARE = 0.3;
const SIGN_INK = "#3a2414";
/** How much the arrows' faces glow at full night (the post's lantern on them) */
const SIGN_NIGHT = 0.6;

/**
 * The faces of the model being built carrying a site's name (signpostMaterial): first
 * vertex, end, y0, y1, u at y0, u at y1, z at the top, height
 */
let labelMarks: number[][] = [];

/**
 * A face of an arrow showing its site's name: drawn by `draw`, its texture's u running
 * from u0 at y0 to u1 at y1 (along the atlas' row, signpostAtlas), v from its top at
 * zTop down `height`
 */
function signLabel(
  b: LowPolyBuilder,
  [y0, y1, u0, u1, zTop, height]: readonly number[],
  draw: () => void
) {
  const from = b.vertexCount;
  draw();
  labelMarks.push([from, b.vertexCount, y0, y1, u0, u1, zTop, height]);
}

/**
 * An arrow pointing along +y from the post's side, its middle at z: a board, its tip;
 * on both faces its site's name (signLabel: read left to right from either side, the
 * board's text mirrored on the back, the tip painted in the site's colour)
 */
function signArrow(
  b: LowPolyBuilder,
  z: number,
  board = SIGN_BOARD,
  rim = SIGN_EDGE
) {
  const [z0, z1] = [z - SIGN_HALF, z + SIGN_HALF];
  const t = SIGN_THICK;
  const tip = [SIGN_END, SIGN_TIP, SIGN_TEXT, 1, z1, z1 - z0];
  signLabel(b, [SIGN_FROM, SIGN_END, 0, SIGN_TEXT, z1, z1 - z0], () =>
    quad(
      b,
      [t, SIGN_FROM, z0],
      [t, SIGN_END, z0],
      [t, SIGN_END, z1],
      [t, SIGN_FROM, z1],
      board
    )
  );
  signLabel(b, tip, () =>
    b.tri([t, SIGN_END, z0], [t, SIGN_TIP, z], [t, SIGN_END, z1], board)
  );
  // (the back: its text mirrored, read from -x; its tip as the front's)
  signLabel(b, [SIGN_FROM, SIGN_END, SIGN_TEXT, 0, z1, z1 - z0], () =>
    quad(
      b,
      [-t, SIGN_END, z0],
      [-t, SIGN_FROM, z0],
      [-t, SIGN_FROM, z1],
      [-t, SIGN_END, z1],
      board
    )
  );
  signLabel(b, tip, () =>
    b.tri([-t, SIGN_END, z0], [-t, SIGN_END, z1], [-t, SIGN_TIP, z], board)
  );
  // (its edges: the top, the bottom, its end by the post, the tip's two slants)
  const edges: Vec[][] = [
    [
      [-t, SIGN_FROM, z1],
      [t, SIGN_FROM, z1],
      [t, SIGN_END, z1],
      [-t, SIGN_END, z1],
    ],
    [
      [t, SIGN_FROM, z0],
      [-t, SIGN_FROM, z0],
      [-t, SIGN_END, z0],
      [t, SIGN_END, z0],
    ],
    [
      [-t, SIGN_FROM, z0],
      [t, SIGN_FROM, z0],
      [t, SIGN_FROM, z1],
      [-t, SIGN_FROM, z1],
    ],
    [
      [t, SIGN_END, z1],
      [t, SIGN_TIP, z],
      [-t, SIGN_TIP, z],
      [-t, SIGN_END, z1],
    ],
    [
      [-t, SIGN_END, z0],
      [-t, SIGN_TIP, z],
      [t, SIGN_TIP, z],
      [t, SIGN_END, z0],
    ],
  ];
  for (const [p0, p1, p2, p3] of edges) {
    quad(b, p0, p1, p2, p3, rim);
  }
}

/**
 * A crossroads' signpost (signposts.py), one piece per instance (its variant, the
 * prop's 6th number):
 *
 * - 1: the wooden post (half 0.8: its solid, island.ts SOLID_VARIANTS), a small
 *   lantern on top (glowing), its arrows' brackets, a few stones round its foot;
 * - 2, 4, 8, 16: an arrow, from the top down (each an instance at the post's place,
 *   turned toward its road), pointing along +y; its site's index times SIGNPOST_SITE
 *   added to the variant, the site's name written on it (signpostMaterial), and its
 *   distance in km times SIGNPOST_KM (the far sites: written after the name);
 * - 32: the city's metal post (half 0.8: its solid), a cap, its plates' clamps, a
 *   concrete foot; 64, 128, 256, 512: its white plates (as the arrows, at the same
 *   heights)
 */
function signpostParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    b.box([0, 0, -3], 1.6, 1.6, 29.4, 0, SIGN_POST);
    // (its lantern on top, glowing: its arrows' names readable at night,
    // signpostMaterial; its base, its glass, its pointed roof)
    b.box([0, 0, 26.4], 1.7, 1.7, 0.4, 0, SIGN_POST_DARK);
    glowBox(b, [0, 0, 26.8], 1.3, 1.3, 1.7, LAMP_WARM);
    b.prism([0, 0, 28.5], [0, 0, 30], 1.2, 0.1, 4, SIGN_POST_DARK);
    for (let k = 0; k < 4; k++) {
      const z = SIGN_TOP - k * SIGN_STEP;
      b.box([0, 0, z - 0.6], 1.75, 1.75, 1.2, 0, SIGN_POST_DARK);
    }
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + 0.3;
      b.blob(
        [Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0],
        0.75,
        0.55,
        SIGN_STONE,
        0.2
      );
    }
  });
  for (let k = 0; k < 4; k++) {
    part(2 ** (k + 1), 1, 0, () => signArrow(b, SIGN_TOP - k * SIGN_STEP));
  }
  part(32, 1, 0, () => {
    b.box([0, 0, -1], 2.4, 2.4, 1.6, 0, SIGN_CONCRETE);
    b.prism([0, 0, 0], [0, 0, SIGN_TOP + 2.6], 0.55, 0.5, 8, SIGN_METAL);
    b.prism(
      [0, 0, SIGN_TOP + 2.6],
      [0, 0, SIGN_TOP + 3.2],
      0.7,
      0.3,
      8,
      SIGN_METAL_DARK
    );
    for (let k = 0; k < 4; k++) {
      const z = SIGN_TOP - k * SIGN_STEP;
      for (const dz of [-1.2, 1.2]) {
        b.box([0, 0.2, z + dz - 0.25], 1.1, 1.2, 0.5, 0, SIGN_METAL_DARK);
      }
    }
  });
  for (let k = 0; k < 4; k++) {
    part(2 ** (k + 6), 1, 0, () =>
      signArrow(b, SIGN_TOP - k * SIGN_STEP, SIGN_PLATE, SIGN_PLATE_EDGE)
    );
  }
}

/**
 * The props drawn in variants (their parts marked `hubPart`, the instance's variant
 * `hubHue`): the chalets' walls and roofs, the cable car's cables and cabins (the
 * valley station's only), the gardens' swing, bench, clothesline and fruit tree (one
 * shown each), the city's bench, bin, hydrant or planter and its bus shelter or kiosk
 * (one shown each), the ruined castle's walls, keep and fallen blocks, added after the
 * prop's own model
 */
const PARTS: Record<string, (b: LowPolyBuilder, part: PropPart) => void> = {
  livestock: livestockParts,
  chalet: chaletParts,
  cablestation: cableStationParts,
  gardenprop: gardenPropParts,
  parapet: parapetParts,
  petrified: petrifiedParts,
  streetprop: streetPropParts,
  busstop: busStopParts,
  dojohall: dojoHallParts,
  dojowall: dojoWallParts,
  minecart: minecartParts,
  ninjaprop: ninjaPropParts,
  woodland: woodlandParts,
  castle: castleParts,
  soupprop: soupPropParts,
  longhall: longhallParts,
  nordprop: nordPropParts,
  frostpeak: frostPeakParts,
  frostprop: frostPropParts,
  portcrane: portCraneParts,
  portprop: portPropParts,
  tinastand: tinaStandParts,
  tinaprop: tinaPropParts,
  rooftower: roofTowerParts,
  roofprop: roofPropParts,
  orbitpad: orbitPadParts,
  tourplace: tourPlaceParts,
  tourprop: tourPropParts,
  signpost: signpostParts,
  tunnel: tunnelParts,
  tunnelsection: tunnelSectionParts,
  cliffgallery: cliffGalleryParts,
  galaprop: galaPropParts,
  culvert: culvertParts,
  roofshell: roofShellParts,
  roofgear: roofGearParts,
  frostvault: frostVaultParts,
  frostrun: frostRunParts,
  castlewall: ninjaWallParts,
  castlekeep: ninjaKeepParts,
  roofspire: roofSpireParts,
  harbourkit: harbourKitParts,
  harbourtunnel: harbourTunnelParts,
  harbourbox: harbourBoxParts,
  dragonbone: dragonBoneParts,
  vikingvillage: vikingVillageParts,
  vikingprop: vikingPropParts,
  potageprop: potagePropParts,
  valhallaprop: valhallaPropParts,
  gorgeworks: gorgeWorksParts,
  gorgeprop: gorgePropParts,
  gorgesteam: gorgeSteamParts,
  gorgehouse: gorgeHouseParts,
  gorgemine: gorgeMineParts,
  marsbase: marsBaseParts,
  alpinesite: alpineSiteParts,
  highsite: highSiteParts,
  opensite: openSiteParts,
  pirateprop: piratePropParts,
  bamboogrove: bambooGroveParts,
  tundraprop: tundraParts,
  basaltprop: basaltParts,
  sandstoneprop: sandstoneParts,
  lavaworks: (b, part) => lavaWorksParts(b, part),
  lavaprop: (b, part) => lavaPropParts(b, part),
  potager: potagerParts,
};

/** A material drawing a prop's variant parts (PARTS), moving the cable car's cabins */
function partMaterial(): MeshBasicMaterial {
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    hubNodes()?.props.parts()
  );
}

/** The sites' names written on the signposts' arrows: the atlas, its rows */
const NO_SIGNS = new DataTexture(new Uint8Array(4), 1, 1);
NO_SIGNS.needsUpdate = true;
const SIGNPOST_NAMES = {
  uSignNames: { value: NO_SIGNS as Texture },
  uSignRows: { value: 1 },
};

/**
 * The signposts' material: their variant parts (as partMaterial), the site's name
 * (the arrow's variant over SIGNPOST_SITE: its row in the atlas, setSignpostSites)
 * written on the faces marked `hubLabel` (signLabel), over the board's wood
 */
function signpostMaterial(): MeshBasicMaterial {
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    hubNodes()?.props.signpost(SIGNPOST_NAMES)
  );
}

/**
 * The sites' names for the signposts' arrows (an island's sites, in its order): one
 * atlas, a row each, its name in dark ink on the board's left, the tip painted in its
 * column of light's colour (hub-markers.ts SITE_COLORS); none without a 2D canvas
 */
export function setSignpostSites(
  sites: readonly Pick<IslandSite, "name" | "kind">[]
) {
  disposeSignpostSites();
  const canvas =
    typeof document === "undefined" ? null : document.createElement("canvas");
  const context = canvas?.getContext("2d");
  if (!canvas || !context || sites.length === 0) {
    return;
  }
  const rows = Math.max(sites.length, SIGN_KM_MAX);
  canvas.width = SIGN_WIDTH * 3;
  canvas.height = SIGN_ROW * rows;
  const text = SIGN_WIDTH * SIGN_TEXT;
  const short = text * (1 - SIGN_KM_SHARE);
  context.textBaseline = "middle";
  const fits = (line: string, size: number, width: number) => {
    context.font = `bold ${size}px sans-serif`;
    return context.measureText(line).width <= width - 14;
  };
  // (a site's name centred in `width` from `left`: on one line if it fits large
  // enough, else on two)
  const write = (name: string, left: number, top: number, width: number) => {
    let size = 40;
    while (size > 26 && !fits(name, size, width)) {
      size -= 2;
    }
    let lines = [name];
    if (!fits(name, size, width)) {
      const words = name.split(" ");
      let best = 1;
      for (let n = 1; n < words.length; n++) {
        const before = words.slice(0, n).join(" ").length;
        const bestBefore = words.slice(0, best).join(" ").length;
        if (
          Math.abs(before * 2 - name.length) <
          Math.abs(bestBefore * 2 - name.length)
        ) {
          best = n;
        }
      }
      lines = [words.slice(0, best).join(" "), words.slice(best).join(" ")];
      size = 28;
      while (size > 12 && !lines.every((line) => fits(line, size, width))) {
        size -= 2;
      }
    }
    context.font = `bold ${size}px sans-serif`;
    context.fillStyle = SIGN_INK;
    context.textAlign = "center";
    lines.forEach((line, n) => {
      const y = top + SIGN_ROW / 2 + (n - (lines.length - 1) / 2) * size * 1.05;
      context.fillText(line, left + width / 2, y + 1);
    });
  };
  sites.forEach((site, k) => {
    const top = k * SIGN_ROW;
    // (its name over the whole board, then over its left part only (the distance
    // after it: the third column); the tip: the site's colour, a dark rim on its
    // side)
    for (const [column, width] of [
      [0, text],
      [1, short],
    ]) {
      const left = column * SIGN_WIDTH;
      context.fillStyle = SITE_COLORS[site.kind];
      context.fillRect(left + text, top, SIGN_WIDTH - text, SIGN_ROW);
      context.fillStyle = SIGN_INK;
      context.fillRect(left + text, top, 3, SIGN_ROW);
      write(site.name, left, top, width);
    }
  });
  // (the distances, a row per km: on the board's right, after the short name)
  context.textAlign = "right";
  for (let km = 1; km <= SIGN_KM_MAX; km++) {
    const line = `${km} km`;
    let size = 34;
    while (size > 16 && !fits(line, size, text - short + 6)) {
      size -= 2;
    }
    context.font = `bold ${size}px sans-serif`;
    context.fillStyle = SIGN_INK;
    context.fillText(
      line,
      SIGN_WIDTH * 2 + text - 8,
      (km - 1) * SIGN_ROW + SIGN_ROW / 2 + 1
    );
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 4;
  SIGNPOST_NAMES.uSignNames.value = texture;
  SIGNPOST_NAMES.uSignRows.value = rows;
}

export function disposeSignpostSites() {
  if (SIGNPOST_NAMES.uSignNames.value !== NO_SIGNS) {
    SIGNPOST_NAMES.uSignNames.value.dispose();
    SIGNPOST_NAMES.uSignNames.value = NO_SIGNS;
    SIGNPOST_NAMES.uSignRows.value = 1;
  }
}

/**
 * A material drawing a prop's variant parts (PARTS) swaying in the wind as SWAY's
 * (the woods' trees): the parts not shown stay folded into the foot, unmoved
 */
function partSwayMaterial(height: number, sway: Sway): MeshBasicMaterial {
  const uniforms = {
    uSwayHeight: { value: Math.max(1, sway.height ?? height) },
    uSwayBend: { value: sway.bend },
    uSwayLeaves: { value: sway.leaves },
    uSwayStill: { value: sway.still ?? 0 },
  };
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    hubNodes()?.props.partSway(uniforms)
  );
}

/** The spinning parts' speed (rad per unit of the wind's phase: ~0.85 a second calm) */
const SPIN_SPEED = 1.05;
/**
 * The parts turned by the stream (SPINNING `current`): one turn in this long (s, on the
 * hub's clock: its wrap a whole number of turns, never a jump)
 */
const CURRENT_TURN = 8;

/** A prop's material swaying in the wind (its model's height, its bends) */
function swayMaterial(height: number, sway: Sway): MeshBasicMaterial {
  const uniforms = {
    uSwayHeight: { value: Math.max(1, height) },
    uSwayBend: { value: sway.bend },
    uSwayLeaves: { value: sway.leaves },
    uSwayTrample: { value: sway.trample ?? 0 },
  };
  // (the low plants: laid down by the kart too, see hub-trample.ts)
  const trample = (sway.trample ?? 0) > 0;
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    hubNodes()?.props.sway(uniforms, trample)
  );
}

/**
 * A material turning a prop's spinning part (`hubSpin` = 1) around its axis (along the
 * model's y, at `height`), by the wind's phase (turning faster in the wind, never
 * jumping) or, `current`, by the hub's clock (a slow, steady turn: the same program,
 * only its uniforms differ), each instance at its own angle (from its foot's position)
 */
function spinMaterial(
  height: number,
  upright = false,
  current = false,
  turn = 0,
  day = false
): MeshBasicMaterial {
  const clock = turn || (current ? CURRENT_TURN : 0);
  const uniforms = {
    uSpinHeight: { value: height },
    uSpinSpeed: { value: clock ? (Math.PI * 2) / clock : SPIN_SPEED },
    uSpinCurrent: { value: clock ? 1 : 0 },
    uSpinDay: { value: day ? 1 : 0 },
  };
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    hubNodes()?.props.spin(uniforms, upright)
  );
}

/** A material whose glowing parts take the instance's tint (`hubTint`) */
function tintMaterial(): MeshBasicMaterial {
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    hubNodes()?.props.tint()
  );
}

/**
 * The props seen afar in a poorer model (FAR_MODELS): drawn so beyond this distance of
 * the kart (px), their full model within it (the near view unchanged)
 */
export const FAR_MODEL_FROM = 420;

/**
 * The big buildings standing out as landmarks (hub-landmarks.ts) seen in their poorer
 * model beyond this distance (px), farther than the small props (FAR_MODEL_FROM): big,
 * their switch would show nearer. Within every profile's props' range (1700 px at
 * least): the landmarks drawn beyond it are always in their poorer model.
 */
export const LANDMARK_FAR_FROM = 1200;

/**
 * The poorer models of the props filling the village and its farms (their own beyond
 * FAR_MODEL_FROM, same size and colors, the leafy bumps and the small pieces left out):
 * the gardens' hedges (100 triangles: 20), their rows of vegetables (110: 20), their
 * swing, bench, clothesline and fruit tree (one shown each, 491 triangles in all: 98);
 * and the woods' and Valhalla's pieces, thick round Valhalla (woodland: 936 triangles
 * down to ~150, nordprop: 1109 to ~170, every variant in one model as theirs).
 * The heaviest landmarks too, beyond their own distance (`from`: LANDMARK_FAR_FROM):
 * the castle and its watchtowers (3242 triangles down to ~580), Circuit Tina's
 * grandstand, timing tower, pits and gantry (6006 to ~640), Toit Néon's towers (2585
 * to ~460), the city's skyscrapers (tower: 195 to ~120, tower2: 324 to ~150), the
 * chalets (545 to ~160), Neon Harbour's crane, ship and warehouse (1287 to ~560),
 * Valhalla's hall and longship (3817 to ~500), the space centre (3196 to ~950).
 * Same materials as the full models (same variants, colors, lights).
 */
const FAR_MODELS: Record<
  string,
  {
    model: (b: LowPolyBuilder) => void;
    parts?: (b: LowPolyBuilder, part: PropPart) => void;
    /** Seen so beyond this distance (px; FAR_MODEL_FROM if not given) */
    from?: number;
  }
> = {
  tower: { model: farTower, from: LANDMARK_FAR_FROM },
  tower2: { model: farTower2, from: LANDMARK_FAR_FROM },
  castle: {
    model: () => undefined,
    parts: farCastleParts,
    from: LANDMARK_FAR_FROM,
  },
  tinastand: {
    model: () => undefined,
    parts: farTinaStandParts,
    from: LANDMARK_FAR_FROM,
  },
  rooftower: {
    model: () => undefined,
    parts: farRoofTowerParts,
    from: LANDMARK_FAR_FROM,
  },
  chalet: { model: farChalet, parts: farChaletParts, from: LANDMARK_FAR_FROM },
  portcrane: {
    model: () => undefined,
    parts: farPortCraneParts,
    from: LANDMARK_FAR_FROM,
  },
  longhall: {
    model: () => undefined,
    parts: farLonghallParts,
    from: LANDMARK_FAR_FROM,
  },
  orbitpad: {
    model: () => undefined,
    parts: farOrbitPadParts,
    from: LANDMARK_FAR_FROM,
  },
  // (the pirates' ship: its hull, masts, sails and flag, no cannon nor rigging)
  pirateship: { model: farPirateShip },
  // (Lava Works' pieces: their bands, stripes, ladders, bolts and small things left
  // out; their gears still turning, their trolley sliding)
  lavaworks: {
    model: () => undefined,
    parts: (b, part) => lavaWorksParts(b, part, true),
  },
  lavaprop: {
    model: () => undefined,
    parts: (b, part) => lavaPropParts(b, part, true),
  },
  castlekeep: {
    model: () => undefined,
    parts: farNinjaKeepParts,
    from: LANDMARK_FAR_FROM,
  },
  roofspire: {
    model: () => undefined,
    parts: farRoofSpireParts,
    from: LANDMARK_FAR_FROM,
  },
  hedge: {
    model: (b) => {
      b.box([0, 0, -0.5], 16.4, 3.6, 6.5, 0, HEDGE);
      b.box([0, 0, 6], 15.6, 3, 0.5, 0, HEDGE_TOP);
    },
  },
  croprow: {
    model: (b) => {
      b.box([0, 0, -0.4], 16, 3, 1, 0, SOIL);
      b.box([0, 0, 0.4], 14.4, 2.4, 2.2, 0, LEAF);
    },
  },
  gardenprop: {
    model: () => undefined,
    parts: (b, part) => {
      part(1, 1, 0, () => {
        // (the swing: its beam on two legs, its seat)
        for (const x of [-7, 7]) {
          b.box([x, 0, 0], 0.8, 4, 12, 0, WOOD);
        }
        b.box([0, 0, 11.6], 15.2, 1, 1, 0, WOOD_DARK);
        b.box([0, 0, 3.2], 4.6, 1.8, 0.5, 0, BARN_RED);
      });
      part(2, 1, 0, () => {
        // (the bench: its seat, its back)
        b.box([0, 0.25, 0], 6.2, 1.6, 1.9, 0, WOOD);
        b.box([0, -0.8, 1.9], 6.2, 0.25, 1.9, 0, WOOD_LIGHT);
      });
      part(4, 1, 0, () => {
        // (the clothesline: two posts, the washing as one sheet)
        for (const x of [-10, 10]) {
          b.box([x, 0, 0], 0.8, 0.8, 10, 0, WOOD);
        }
        b.box([0, 0, 6], 14, 0.2, 3.6, 0, LINEN[0]);
      });
      part(8, 1, 0, () => {
        // (the fruit tree: its trunk, its crown)
        b.prism([0, 0, 0], [0, 0, 8], 1.3, 1, 4, BARK);
        b.blob([0, 0, 12.5], 7.5, 6, LEAF, 0.2);
      });
      part(16, 1, 0, () => {
        // (a ford's mark: its taller stake, its pennant)
        b.box([5, 0, -3], 1.9, 1.9, 25, 0, WOOD_DARK);
        b.box([10, -0.4, 16.2], 8.6, 0.4, 4.8, 0, FORD_PENNANT);
      });
      part(32, 1, 0, () => {
        // (its cairn: a cone of stones, its red top)
        b.prism([0, 0, -1], [0, 0, 11.6], 5.6, 1.9, 4, FORD_STONE_DARK);
        b.box([0, 0, 11.6], 2.2, 2.2, 2.2, 0, FORD_PENNANT);
      });
    },
  },
  woodland: { model: () => undefined, parts: farWoodlandParts },
  nordprop: { model: () => undefined, parts: farNordPropParts },
  // (the talking characters: their body, head, hat and staff in a few facets)
  villager: { model: (b) => villager(b, true) },
  // (the hint steles: their plinth, their slab, their glyph still glowing: 34
  // triangles, 176 near)
  hintstele: { model: (b) => hintStele(b, true) },
  // (Wukong's bamboo grove: its canes in three facets, a diamond of leaves; the
  // shrine in three boxes)
  bamboogrove: { model: () => undefined, parts: farBambooGroveParts },
  // (la toundra : chaque pièce en une ou deux formes simples)
  tundraprop: { model: () => undefined, parts: farTundraParts },
  // (la côte de basalte : un ou deux prismes par groupe de colonnes, une forme simple
  // pour le reste)
  basaltprop: { model: () => undefined, parts: farBasaltParts },
  // (les piliers de grès : un prisme ou deux et un chapeau vert par pilier, une bande
  // courbe par arche ou griffe ; grands, vus ainsi de plus loin, comme les grands
  // bâtiments)
  sandstoneprop: {
    model: () => undefined,
    parts: farSandstoneParts,
    from: LANDMARK_FAR_FROM,
  },
};

/**
 * A crown seen afar: a diamond (two four-sided pyramids, 8 triangles) centred on c,
 * `r` wide, `h` high, turned by `a`
 */
function farCrown(
  b: LowPolyBuilder,
  c: Vec,
  r: number,
  h: number,
  color: string,
  a = 0.4
) {
  b.pyramid([c[0], c[1], c[2]], r * 1.6, h, a, color);
  b.pyramid([c[0], c[1], c[2]], r * 1.6, -h, a, color);
}

/** A glowing tip seen afar: two crossed triangles (lit at night), `s` big */
function farGlow(b: LowPolyBuilder, c: Vec, s: number, color: string) {
  const [x, y, z] = c;
  b.tri([x - s, y, z - s], [x + s, y, z - s], [x, y, z + s], color, true, true);
  b.tri([x, y - s, z - s], [x, y + s, z - s], [x, y, z + s], color, true, true);
}

/**
 * The woods' pieces seen afar (woodlandParts' poorer model, same bits, sizes and
 * colors: 936 triangles down to ~150): the birches' three stems and crowns, the
 * autumn tree's trunk and two crowns, the dead tree's trunk and two limbs, the fallen
 * log and its root plate, the stump
 */
function farWoodlandParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    const stems: [number, number, number, number, number][] = [
      [0, 0, 27, 1.15, 0.6],
      [2.2, 1.3, 22, 0.9, -0.4],
      [-1.6, 1.9, 18, 0.8, 0.9],
    ];
    for (const [x, y, h, r, lean] of stems) {
      const tx = x + Math.cos(lean) * 1.6;
      const ty = y + Math.sin(lean) * 1.6;
      b.prism([x, y, 0], [tx, ty, h - 4], r, r * 0.6, 3, BIRCH_BARK);
      farCrown(
        b,
        [tx, ty, h - 3],
        4.2 + h * 0.08,
        5.6 + h * 0.12,
        h > 20 ? BIRCH_LEAF : BIRCH_LEAF_DARK
      );
    }
  });
  part(2, 1, 0, () => {
    b.prism([0, 0, 0], [0, 0, 15], 2.3, 1.5, 4, BARK_DARK);
    farCrown(b, [0, 0, 22], 11, 7.5, AUTUMN[0]);
    farCrown(b, [5, 2, 19], 7.5, 5.5, AUTUMN[1], 1.1);
  });
  part(4, 1, 0, () => {
    b.prism([0, 0, 0], [0.6, 0.3, 23.5], 2.4, 0.5, 4, DEAD_GREY);
    b.prism([0.2, 0.1, 9], [7, 2, 16], 0.9, 0.3, 3, DEAD_GREY);
    b.prism([0.4, 0.2, 13], [-6, -2.5, 20], 0.8, 0.3, 3, DEAD_GREY_DARK);
  });
  part(8, 1, 0, () => {
    b.prism([-11, 0, 2.6], [13.6, 0.4, 2.2], 2.7, 2.1, 5, BARK, WOOD_CUT);
    b.prism([-12.4, 0, 3.4], [-11.2, 0, 3.4], 4.6, 4.6, 5, BARK_DARK);
    b.box([0, 0.2, 4.2], 14, 3, 1, 0, MOSS);
  });
  part(16, 1, 0, () => {
    b.prism([0, 0, -0.8], [0, 0, 3.6], 2.9, 2.5, 5, BARK, STUMP_CUT);
  });
}

/**
 * Valhalla's small pieces seen afar (nordPropParts' poorer model, same bits, sizes and
 * colors: 1109 triangles down to ~170): the runestone's slab, the brazier's bowl and its
 * flame (still glowing), the shield rack, the palisade's wall and its points, the gate's
 * posts, lintel and shield, the spectral tree and its glowing tips
 */
function farNordPropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    b.box([0, 0, -0.5], 5, 1.8, 11, 0, NORD_STONE);
    b.pyramid([0, 0, 10.5], 3.6, 1.5, 0, NORD_STONE_DARK);
  });
  part(2, 1, 0, () => {
    b.prism([0, 0, -0.5], [0, 0, 4.8], 1.6, 0.6, 3, NORD_IRON);
    b.prism([0, 0, 4.8], [0, 0, 6.6], 1, 2.3, 5, NORD_IRON, EMBER);
    farGlow(b, [0, 0, 8.6], 2, BRAZIER_FLAME);
  });
  part(4, 1, 0, () => {
    for (const x of [-6, 6]) {
      b.box([x, 0, -1], 0.9, 0.9, 9, 0, NORD_WOOD_DARK);
    }
    b.box([0, 0.4, 6.7], 12.8, 0.7, 0.7, 0, NORD_WOOD);
    for (const [k, x] of [-4, 0, 4].entries()) {
      b.box(
        [x, 0.9, 2.4],
        4.4,
        0.4,
        4.4,
        0,
        NORD_SHIELDS[(k * 2 + 1) % NORD_SHIELDS.length]
      );
    }
  });
  part(8, 1, 0, () => {
    b.box([0, 0, -6], 23.7, 3.2, 16, 0, NORD_WOOD_DARK);
    // (the stakes' points, one triangle each over the wall)
    for (let k = 0; k < 7; k++) {
      const x = -10.3 + k * 3.43;
      const h = 10 + (k % 3) * 0.9;
      b.tri(
        [x - 1.7, 0, h],
        [x + 1.7, 0, h],
        [x, 0, h + 2.2],
        NORD_WOOD_LIGHT,
        true
      );
    }
  });
  part(16, 1, 0, () => {
    for (const s of [-1, 1]) {
      b.prism([s * 11, 0, -4], [s * 11, 0, 21], 1.8, 1.6, 4, NORD_WOOD_DARK);
      b.prism(
        [s * 11, 0, 21],
        [s * 13.4, 0.6, 24.6],
        1.2,
        0.4,
        3,
        NORD_WOOD_DARK
      );
    }
    b.box([0, 0, 18], 25, 2.2, 2.6, 0, NORD_WOOD);
    b.box([0, 1.3, 17], 5.2, 0.4, 4.4, 0, NORD_SHIELDS[0]);
  });
  part(32, 1, 0, () => {
    b.prism([0, 0, -1], [-0.6, 0.8, 22], 1.7, 0.35, 4, GHOST_BARK);
    const twigs: [Vec, Vec][] = [
      [
        [0.2, 0.1, 9],
        [8.2, -0.5, 20.5],
      ],
      [
        [0.3, 0.2, 12],
        [-7.6, 0.6, 22.6],
      ],
      [
        [-0.3, 0.5, 17],
        [3.4, 3.6, 24.5],
      ],
    ];
    for (const [from, to] of twigs) {
      b.prism(from, to, 0.5, 0.2, 3, GHOST_BARK_DARK);
      farGlow(b, to, 0.7, GHOST_GLOW);
    }
  });
}

/**
 * The glass skyscraper seen afar (tower's poorer model: 195 triangles down to ~120):
 * its lobby, its shaft and fewer, wider dark bands, its lit windows, its crown and
 * setback, its antenna and red light
 */
function farTower(b: LowPolyBuilder) {
  const h = 21;
  b.box([0, 0, -3], 44, 44, 11, 0, "#34414c");
  panel(b, 22, 22, "front", 0, 10, 0, 7, LIT_WARM, true);
  panel(b, 22, 22, "front", 0, 14, 7, 8.5, "#d9dee2");
  b.box([0, 0, 8], h * 2, h * 2, 84, 0, GLASS);
  for (let z = 15; z < 92; z += 14) {
    band(b, h, h, z, z + 4, GLASS_DARK);
  }
  for (const [side, u, z] of [
    ["front", -12, 15],
    ["front", 6, 36],
    ["front", -4, 64],
    ["right", 9, 22],
    ["right", -13, 50],
    ["back", 2, 29],
    ["back", -10, 71],
    ["left", 12, 43],
    ["left", -6, 78],
  ] as [Side, number, number][]) {
    panel(b, h, h, side, u, 6, z, z + 4.5, LIT_WARM, true, 0.35);
  }
  b.box([0, 0, 92], 44, 44, 2, 0, "#c9d3da");
  b.box([0, 0, 94], 26, 26, 6, 0, "#5d7686");
  b.prism([4, -4, 100], [4, -4, 116], 0.8, 0.3, 3, "#d8dde2");
  farGlow(b, [4, -4, 116], 0.9, LAMP_RED);
}

/**
 * The sandstone office tower seen afar (tower2's poorer model: 324 triangles down to
 * ~150): its three tiers and cornices, its window columns, two lit at night per column
 * (each two or three floors of the near one, at their own moments), its lit windows,
 * its entrance and its flag
 */
function farTower2(b: LowPolyBuilder) {
  const tiers: [number, number, number][] = [
    [20, -3, 55],
    [15, 55, 68],
    [10, 68, 78],
  ];
  for (const [half, z0, z1] of tiers) {
    b.box([0, 0, z0], half * 2, half * 2, z1 - z0, 0, SANDSTONE);
    b.box([0, 0, z1], half * 2 + 1.6, half * 2 + 1.6, 1.5, 0, SANDSTONE_LIGHT);
  }
  SIDES.forEach((side, s) => {
    [-11, 0, 11].forEach((u, k) => {
      for (const [f, z0, z1] of [
        [1, 4, 27.5],
        [4, 29.5, 53],
      ]) {
        lampPanel(
          b,
          s * 5 + k * 3 + f,
          20,
          20,
          side,
          u,
          5,
          z0,
          z1,
          WINDOW_DARK
        );
      }
    });
    for (const u of [-6, 6]) {
      panel(b, 15, 15, side, u, 5, 58, 66, WINDOW_DARK);
    }
  });
  for (const [side, u, z] of [
    ["front", -11, 13],
    ["front", 11, 37],
    ["right", 0, 21],
    ["back", -11, 45],
    ["left", 11, 29],
    ["left", -6, 59],
  ] as [Side, number, number][]) {
    panel(
      b,
      z > 55 ? 15 : 20,
      z > 55 ? 15 : 20,
      side,
      u,
      5,
      z,
      z + 5,
      LIT_WARM,
      true,
      0.4
    );
  }
  panel(b, 20, 20, "front", 0, 6, -1, 8, "#3a4650", false, 0.4);
  b.prism([0, 0, 79.5], [0, 0, 90], 0.4, 0.3, 3, "#d8dde2");
  b.tri([0, 0, 89.8], [0, 0, 86.3], [0, 5, 88], "#d8342f", true);
}

/**
 * A stretch of the ruined curtain wall seen afar (ruinedWall's poorer model): its
 * sections two by two, each pair one box of their mean height (a little more where
 * merlons stood on them)
 */
function farRuinedWall(
  b: LowPolyBuilder,
  from: [number, number],
  to: [number, number],
  heights: number[]
) {
  const [x0, y0] = from;
  const [x1, y1] = to;
  const n = Math.ceil(heights.length / 2);
  const alongX = y0 === y1;
  const length = Math.hypot(x1 - x0, y1 - y0) / n;
  const thick = CASTLE.wall * 2;
  for (let k = 0; k < n; k++) {
    const pair = heights.slice(k * 2, k * 2 + 2);
    const h =
      pair.reduce((sum, value) => sum + value, 0) / pair.length +
      (pair.some((value) => value >= 14) ? 1 : 0);
    const t = (k + 0.5) / n;
    const [cx, cy] = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    const [sx, sy] = alongX ? [length + 0.1, thick] : [thick, length + 0.1];
    b.box(
      [cx, cy, -1],
      sx,
      sy,
      h + 1,
      0,
      k % 2 ? CASTLE_STONE_LIGHT : CASTLE_STONE
    );
  }
}

/**
 * A chipped round tower seen afar (ruinedTower's poorer model): its shaft in six
 * faces (as wide), two stubs of its rim
 */
function farRuinedTower(
  b: LowPolyBuilder,
  x: number,
  y: number,
  h: number,
  rim: number[]
) {
  const r = CASTLE.tower * 1.06;
  drum(b, x, y, -1, h, r, r - 0.6, 6, CASTLE_STONE, CASTLE_STONE_DARK);
  for (const k of [0, Math.floor(rim.length / 2)]) {
    const a = (k / rim.length) * Math.PI * 2 + 0.4;
    b.box(
      [x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2), h - 0.2],
      2.8,
      2.8,
      rim[k],
      a,
      k % 2 ? CASTLE_STONE_LIGHT : CASTLE_STONE
    );
  }
}

/**
 * Ivy over a wall seen afar (ivy()'s poorer model): one flat patch `up` high on the
 * wall's face through (x, y) (along x, or y), a little out of it toward `out` (±1)
 */
function farIvy(
  b: LowPolyBuilder,
  x: number,
  y: number,
  up: number,
  alongY: boolean,
  out: number
) {
  const at = (u: number, z: number): Vec =>
    alongY ? [x + out * 0.6, y + u, z] : [x + u, y + out * 0.6, z];
  quad(
    b,
    at(-2, 0),
    at(2, 0),
    at(1.4, up + 1.5),
    at(-1.6, up + 2),
    IVY,
    false,
    true
  );
}

/**
 * The ruined castle seen afar (castleParts' poorer model, same bits, sizes and colors:
 * 3242 triangles down to ~580): its curtain wall in boxes two sections each, its four
 * towers in six faces, its courtyard in four big slabs, the breach's rubble in one
 * heap, the ivy in flat patches; its keep, its buttresses and broken top, its slits
 * and door; the fallen blocks; the stone watchtower (see farStoneLookout)
 */
function farCastleParts(b: LowPolyBuilder, part: PropPart) {
  const { half, tower, breach, wall } = CASTLE;
  part(1, 1, 0, () => {
    const c = half - tower + 1;
    farRuinedWall(b, [-c, -half], [c, -half], [15, 17, 12, 16, 10, 14, 17, 13]);
    farRuinedWall(b, [-half, -c], [-half, c], [14, 16, 11, 7, 12, 16, 15, 13]);
    farRuinedWall(b, [half, -c], [half, c], [16, 13, 15, 17, 11, 9, 14, 12]);
    farRuinedWall(b, [-c, half], [-breach, half], [15, 12, 9, 5]);
    farRuinedWall(b, [c, half], [breach, half], [16, 13, 8, 4]);
    farRuinedTower(b, -half, -half, 26, [3, 1.5, 4, 2.5, 1]);
    farRuinedTower(b, half, -half, 21, [2, 3.5, 1, 2.5]);
    farRuinedTower(b, -half, half, 23, [4, 2, 1, 3]);
    farRuinedTower(b, half, half, 12, [1.5, 3, 0.8]);
    // (the courtyard: its worn ground, its flagstones as four slabs)
    const r = half - wall;
    quad(
      b,
      [-r, -r, 0.6],
      [r, -r, 0.6],
      [r, r, 0.6],
      [-r, r, 0.6],
      CASTLE_GROUND
    );
    const shades = [
      CASTLE_STONE,
      CASTLE_STONE_LIGHT,
      CASTLE_STONE_DARK,
      CASTLE_STONE,
    ];
    for (const [k, [sx, sy]] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].entries()) {
      const [cx, cy] = [(sx * r) / 2, (sy * r) / 2];
      const h = r / 2 - 2;
      quad(
        b,
        [cx - h, cy - h, 0.75],
        [cx + h, cy - h, 0.75],
        [cx + h, cy + h, 0.75],
        [cx - h, cy + h, 0.75],
        shades[k]
      );
    }
    b.box([0, half + 0.5, -0.6], 11, 7, 1.8, 0.15, CASTLE_STONE_DARK);
    for (const [x, y, up] of [
      [-22, -half - wall, 12],
      [10, -half - wall, 14],
      [-half - wall, 14, 11],
      [half + wall, -18, 12],
      [-22, half + wall, 10],
      [half - wall, 20, 9],
      [-12, -half + wall, 13],
    ]) {
      const alongY = Math.abs(x) === half - wall || Math.abs(x) === half + wall;
      const face = alongY ? x : y;
      farIvy(b, x, y, up, alongY, Math.sign(face - Math.sign(face) * half));
    }
  });
  part(2, 1, 0, () => {
    const k = 11;
    b.box([0, 0, -1], k * 2, k * 2, 35, 0, CASTLE_STONE);
    band(b, k, k, -1, 3, CASTLE_STONE_DARK, 0.6);
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      b.box(
        [x * (k - 0.6), y * (k - 0.6), -1],
        3,
        3,
        x + y === 0 ? 14 : 20,
        Math.PI / 4,
        CASTLE_STONE_DARK
      );
    }
    for (const [x, y, sx, sy, top] of [
      [-6, -k + 1.2, 10, 2.4, 8],
      [k - 1.2, -4, 2.4, 14, 6],
      [-k + 1.2, -2, 2.4, 14, 8],
    ]) {
      b.box([x, y, 34], sx, sy, top, 0, CASTLE_STONE_LIGHT);
    }
    for (const side of SIDES) {
      panel(b, k, k, side, 4, 1.2, 24, 29, WINDOW_DARK);
    }
    panel(b, k, k, "front", 0, 4.4, -1, 7, WOOD_DARK, false, 0.35);
    for (const y of [-6, -1, 5]) {
      farIvy(b, -k - 0.4, y, 20 + y, true, -1);
    }
  });
  part(4, 1, 0, () => {
    b.box([-1.2, 0.6, -0.5], 5.4, 4.6, 3.2, 0.4, CASTLE_STONE);
    b.box([2.2, -1.4, -0.5], 3.4, 3, 2.6, -0.3, CASTLE_STONE_LIGHT);
  });
  part(8, 1, 0, () => farStoneLookout(b));
}

/**
 * The stone watchtower seen afar (stoneLookout's poorer model: ~660 triangles down to
 * ~115): its footing, shaft and flared parapet in six faces (as wide), four merlons,
 * its door, its slit lit at night, its signal fire's basket and flames (glowing)
 */
function farStoneLookout(b: LowPolyBuilder) {
  const { foot, top, deck, rim } = LOOKOUT;
  const wide = 1.06;
  drum(
    b,
    0,
    0,
    FOOTING_Z,
    3,
    (foot + 1.4) * wide,
    (foot + 0.6) * wide,
    6,
    CASTLE_STONE_DARK
  );
  drum(
    b,
    0,
    0,
    3,
    deck - 2,
    foot * wide,
    top * wide,
    6,
    CASTLE_STONE,
    CASTLE_STONE_DARK
  );
  drum(
    b,
    0,
    0,
    deck - 2,
    deck,
    (top + 0.4) * wide,
    rim * wide,
    6,
    CASTLE_STONE_LIGHT
  );
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.2;
    b.box(
      [Math.cos(a) * (rim - 1), Math.sin(a) * (rim - 1), deck - 0.1],
      3.4,
      1.8,
      k % 2 ? 2.6 : 3.2,
      a + Math.PI / 2,
      k % 2 ? CASTLE_STONE : CASTLE_STONE_LIGHT
    );
  }
  // (the door, the slit lit above it: on the shaft's front face)
  const front = (z: number) =>
    (foot + ((top - foot) * (z - 3)) / (deck - 5)) *
      wide *
      Math.cos(Math.PI / 6) +
    0.3;
  quad(
    b,
    [-1.7, front(0), 0],
    [1.7, front(0), 0],
    [1.7, front(6.4), 6.4],
    [-1.7, front(6.4), 6.4],
    WOOD_DARK
  );
  lamp(b, 0, () =>
    quad(
      b,
      [-0.6, front(15.5), 15.5],
      [0.6, front(15.5), 15.5],
      [0.6, front(18.5), 18.5],
      [-0.6, front(18.5), 18.5],
      WINDOW_DARK
    )
  );
  drum(b, 0, 0, deck, deck + 4.6, 1.6, 3.2, 5, NORD_IRON, POT_EMBER);
  flame(b, 0, 0, deck + 4.6, 1.9, 7.5, FLAME);
  flame(b, 0.6, 0.4, deck + 4.6, 1.5, 5, FLAME);
  farGlow(b, [0, 0, deck + 6], 2.2, FLAME);
}

/**
 * A chequered strip seen afar (chequer()'s poorer model) in the plane y = `y` from
 * (x0, z0): `cols` × `rows` cells `w` wide, `h` high
 */
function farChequer(
  b: LowPolyBuilder,
  [x0, y, z0]: Vec,
  cols: number,
  rows: number,
  w: number,
  h: number
) {
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      quad(
        b,
        [x0 + c * w, y, z0 + r * h],
        [x0 + (c + 1) * w, y, z0 + r * h],
        [x0 + (c + 1) * w, y, z0 + (r + 1) * h],
        [x0 + c * w, y, z0 + (r + 1) * h],
        (c + r) % 2 ? TINA_WHITE : TINA_BLACK,
        false,
        true
      );
    }
  }
}

/**
 * Circuit Tina's big pieces seen afar (tinaStandParts' poorer model, same bits, sizes
 * and colors: 6006 triangles down to ~640): the grandstand's rows, its seats and crowd
 * as one coloured strip per block, its roof, a coarser chequered fascia and its
 * floodlights (lit); the timing tower, its board's rows (lit), its chequered
 * crown, its mast's red light; the pits, their garages (lit), the race control's glass
 * (lit), the terrace's rail, the team flags; the start gantry, its striped legs, its
 * start lights (lit) by pairs, its banners coarser
 */
function farTinaStandParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    portBox(b, [-38, 38, -13, 13, FOOTING_Z, 1.5], TINA_GREY);
    portBox(b, [-38, 38, 11.4, 13, 1.5, 4], TINA_WHITE);
    quad(
      b,
      [-38, 13.02, 2.4],
      [38, 13.02, 2.4],
      [38, 13.02, 3.4],
      [-38, 13.02, 3.4],
      TINA_RED
    );
    const rows = 6;
    for (let r = 0; r < rows; r++) {
      const y1 = 11.4 - r * 3.4;
      const z1 = 2.5 + r * 2.2;
      portBox(b, [-37, 37, y1 - 3.4, y1, 1.5, z1], "#b9bcc4", false, "#d4d6dc");
      for (let k = 0; k < 6; k++) {
        const x0 = -36 + k * 12.2;
        const y = y1 - 2.4;
        quad(
          b,
          [x0, y, z1],
          [x0 + 11, y, z1],
          [x0 + 11, y, z1 + 2.4],
          [x0, y, z1 + 2.4],
          (k + r) % 2
            ? TINA_CROWD[(k * 5 + r * 3) % TINA_CROWD.length]
            : TINA_SEAT[(k + r) % TINA_SEAT.length]
        );
      }
    }
    const back = 11.4 - rows * 3.4;
    portBox(b, [-38, 38, -13, back, 1.5, 24], TINA_GREY);
    const roof = (x: number, y: number): Vec => [x, y, 25.6 - (y + 13) * 0.08];
    const eave = roof(0, 13)[2];
    quad(
      b,
      roof(-38.5, -13),
      roof(38.5, -13),
      roof(38.5, 13),
      roof(-38.5, 13),
      TINA_RED,
      false,
      true
    );
    quad(
      b,
      [-38.5, -13, 22],
      [38.5, -13, 22],
      roof(38.5, -13),
      roof(-38.5, -13),
      TINA_RED_DARK,
      false,
      true
    );
    farChequer(b, [-38.5, 13.05, eave - 2.2], 11, 2, 7, 1.1);
    for (let x = -33; x <= 33; x += 11) {
      quad(
        b,
        [x - 1.6, 12.25, eave - 2.9],
        [x + 1.6, 12.25, eave - 2.9],
        [x + 1.6, 12.25, eave - 2.3],
        [x - 1.6, 12.25, eave - 2.3],
        TINA_LAMP,
        true
      );
    }
  });
  part(2, 1, 0, () => {
    portBox(b, [-4.5, 4.5, -4.5, 4.5, FOOTING_Z, 2], TINA_GREY);
    portBox(b, [-2.6, 2.6, -2.6, 2.6, 2, 46], TINA_WHITE);
    for (const z of [8, 18, 28]) {
      band(b, 2.6, 2.6, z, z + 2.4, TINA_RED, 0.1);
    }
    portBox(b, [-4.2, 4.2, -4.2, 4.2, 46, 62], TINA_BLACK);
    // (the board's rows: the positions, the names)
    for (let f = 0; f < 4; f++) {
      const [c, s] = [Math.cos((f * Math.PI) / 2), Math.sin((f * Math.PI) / 2)];
      const at = (u: number, z: number): Vec => [
        c * 4.23 - s * u,
        s * 4.23 + c * u,
        z,
      ];
      for (let r = 0; r < 6; r++) {
        const z = 47.4 + r * 2.3;
        const width = 2.4 + ((r * 5 + f * 3) % 4) * 0.7;
        quad(
          b,
          at(3.5, z),
          at(2.3, z),
          at(2.3, z + 1.3),
          at(3.5, z + 1.3),
          TINA_BOARD,
          true
        );
        quad(
          b,
          at(1.6, z),
          at(1.6 - width, z),
          at(1.6 - width, z + 1.3),
          at(1.6, z + 1.3),
          TINA_WHITE,
          true
        );
      }
    }
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2;
      const a1 = ((k + 1) / 8) * Math.PI * 2;
      const r = 4.6;
      quad(
        b,
        [Math.cos(a0) * r, Math.sin(a0) * r, 62],
        [Math.cos(a1) * r, Math.sin(a1) * r, 62],
        [Math.cos(a1) * r, Math.sin(a1) * r, 64.8],
        [Math.cos(a0) * r, Math.sin(a0) * r, 64.8],
        k % 2 ? TINA_WHITE : TINA_BLACK,
        false,
        true
      );
    }
    quad(
      b,
      [-4.4, -4.4, 62.2],
      [4.4, -4.4, 62.2],
      [4.4, 4.4, 62.2],
      [-4.4, 4.4, 62.2],
      TINA_RED
    );
    b.prism([0, 0, 62.2], [0, 0, 70], 0.25, 0.12, 3, TINA_STEEL);
    farGlow(b, [0, 0, 70.3], 0.6, LAMP_RED);
  });
  part(4, 1, 0, () => {
    portBox(b, [-30, 30, -9, 9, FOOTING_Z, 1], TINA_GREY);
    portBox(b, [-30, 30, -9, 7, 1, 10], TINA_WHITE);
    for (let k = 0; k < 6; k++) {
      const x = -25 + k * 10;
      quad(
        b,
        [x - 3.8, 7.02, 1],
        [x + 3.8, 7.02, 1],
        [x + 3.8, 7.02, 7],
        [x - 3.8, 7.02, 7],
        LIT_WARM,
        true
      );
    }
    quad(
      b,
      [-30, 7.04, 7],
      [30, 7.04, 7],
      [30, 7.04, 8.2],
      [-30, 7.04, 8.2],
      TINA_STEEL
    );
    quad(
      b,
      [-30, 7.02, 8.2],
      [30, 7.02, 8.2],
      [30, 7.02, 10],
      [-30, 7.02, 10],
      TINA_RED
    );
    portBox(b, [-18, 18, -8, 2, 10, 11], TINA_STEEL);
    portBox(b, [-18, 18, -8, 2, 11, 16], TINA_GLASS, true);
    portBox(b, [-19, 19, -9, 3.4, 16, 17.2], TINA_WHITE, false, TINA_GREY);
    quad(
      b,
      [-29.5, 8.4, 10],
      [29.5, 8.4, 10],
      [29.5, 8.4, 11.7],
      [-29.5, 8.4, 11.7],
      TINA_STEEL,
      false,
      true
    );
    for (const [x, color] of [
      [-14, TINA_SEAT[0]],
      [-5, TINA_RED],
      [5, TINA_CROWD[0]],
      [14, TINA_CROWD[4]],
    ] as const) {
      quad(
        b,
        [x, -3, 17.2],
        [x + 0.3, -3, 17.2],
        [x + 0.3, -3, 24],
        [x, -3, 24],
        TINA_STEEL,
        false,
        true
      );
      quad(
        b,
        [x, -3, 21.4],
        [x + 3.2, -3, 21.6],
        [x + 3.2, -3, 23.6],
        [x, -3, 23.8],
        color,
        false,
        true
      );
    }
  });
  part(8, 1, 0, () => {
    for (const s of [-1, 1]) {
      const x = s * 19.5;
      portBox(b, [x - 1, x + 1, -1, 1, -1, 15.4], TINA_WHITE);
      for (let k = 0; k < 6; k += 2) {
        portBox(
          b,
          [x - 1.05, x + 1.05, -1.05, 1.05, 1 + k * 2.4, 3.4 + k * 2.4],
          TINA_RED
        );
      }
    }
    portBox(b, [-20.5, 20.5, -1.4, 1.4, 15, 18.5], TINA_BLACK, false, TINA_RED);
    for (const face of [-1, 1]) {
      const y = face * 1.45;
      for (let k = 0; k < 5; k++) {
        const x = -6 + k * 3;
        quad(
          b,
          [x - 0.55, y, 15.35],
          [x + 0.55, y, 15.35],
          [x + 0.55, y, 18.15],
          [x - 0.55, y, 18.15],
          LAMP_RED,
          true
        );
      }
      farChequer(b, [-18, y, 12.8], 5, 1, 2.2, 2.2);
      farChequer(b, [7, y, 12.8], 5, 1, 2.2, 2.2);
    }
  });
}

/**
 * Toit Néon's big pieces seen afar (roofTowerParts' poorer model, same bits, sizes
 * and colors: 2585 triangles down to ~460): the arena's tower, its window bands two
 * floors each and a few lit, its neon corners, its lobby, its fire escape as one
 * cage, its roof's parapet and neon, the water tower and stairwell, the antenna, the
 * big sign (its letters as one lit strip); the lower block alike, its HOTEL sign
 */
function farRoofTowerParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    const top = 96;
    portBox(b, [-20, 20, -20, 20, FOOTING_Z, top], ROOF_CONCRETE);
    const lit = [LIT_WARM, NEON_PINK, NEON_CYAN, LIT_WARM];
    for (let f = 0; f < 5; f++) {
      const z = 12 + f * 16.4;
      for (let side = 0; side < 4; side++) {
        const c = Math.cos((side * Math.PI) / 2);
        const s = Math.sin((side * Math.PI) / 2);
        const at = (u: number, h: number, out = ROOF_SKIN): Vec => [
          c * (20 + out) - s * u,
          s * (20 + out) + c * u,
          h,
        ];
        quad(
          b,
          at(-17, z),
          at(17, z),
          at(17, z + 11.8),
          at(-17, z + 11.8),
          ROOF_GLASS
        );
        const u = -15 + ((f * 7 + side * 5) % 6) * 6;
        const h = z + ((f + side) % 2) * 8.2;
        quad(
          b,
          at(u - 2.4, h + 0.3, 2 * ROOF_SKIN),
          at(u + 2.4, h + 0.3, 2 * ROOF_SKIN),
          at(u + 2.4, h + 3.3, 2 * ROOF_SKIN),
          at(u - 2.4, h + 3.3, 2 * ROOF_SKIN),
          lit[(f + side) % lit.length],
          true
        );
      }
    }
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const x = sx * 20.2;
        const y = sy * 20.2;
        portBox(
          b,
          [x - 0.6, x + 0.6, y - 0.6, y + 0.6, 4, top],
          sy > 0 ? NEON_PINK : NEON_CYAN,
          true
        );
      }
    }
    roofPlate(b, [-8, 8, 0, 7], 20 + ROOF_SKIN, 1, LIT_WARM, true);
    portBox(b, [-10, 10, 20, 22, 7.4, 8.6], ROOF_METAL_DARK);
    roofPlate(b, [-10, 10, 7.4, 8.6], 22 + ROOF_SKIN, 1, NEON_PINK, true);
    portBox(b, [20, 24.5, -12, 12, 11.6, 86.6], ROOF_METAL_DARK);
    portBox(
      b,
      [-21, 21, -21, 21, top, top + 1.2],
      ROOF_CONCRETE_DARK,
      false,
      ROOF_SLAB
    );
    const deck = top + 1.2;
    farRoofParapet(b, 21, 21, deck);
    drum(b, 12, -11, deck, deck + 7 + 6.4, 4, 4, 6, ROOF_METAL);
    drum(b, 12, -11, deck + 13.4, deck + 16.6, 4.3, 0.4, 6, ROOF_METAL_DARK);
    portBox(b, [8, 17, 3, 11, deck, deck + 7], ROOF_CONCRETE, false, ROOF_SLAB);
    roofPlate(
      b,
      [9.5, 12.5, deck, deck + 6.5],
      11 + ROOF_SKIN,
      1,
      NEON_GREEN,
      true
    );
    b.prism([-16, -17, deck], [-16, -17, deck + 24], 0.8, 0.2, 3, ROOF_METAL);
    farGlow(b, [-16, -17, deck + 24.4], 0.8, LAMP_RED);
    const sz0 = deck + 5;
    const sz1 = sz0 + 7.5;
    portBox(b, [-16.5, 16.5, 17, 18.2, deck, sz0], ROOF_METAL_DARK);
    portBox(b, [-16.5, 16.5, 17, 18.2, sz0, sz1], ROOF_HAZARD_DARK);
    for (const [y, face] of [
      [18.2 + ROOF_SKIN, 1],
      [17 - ROOF_SKIN, -1],
    ] as const) {
      roofPlate(b, [-16.5, 16.5, sz0, sz1], y, face, NEON_PINK, true);
      roofPlate(
        b,
        [-14.5, 14.5, sz0 + 1.6, sz1 - 1.6],
        y + face * ROOF_SKIN,
        face,
        NEON_CYAN,
        true
      );
    }
  });
  part(2, 1, 0, () => {
    const top = 52;
    portBox(b, [-20, 20, -16, 16, FOOTING_Z, top], ROOF_BRICK);
    const lit = [LIT_WARM, NEON_PINK, LIT_WARM, NEON_CYAN];
    for (let f = 0; f < 5; f++) {
      const z = 7 + f * 9;
      band(b, 20, 16, z + 6.2, z + 7, ROOF_BRICK_DARK, 0.1);
      for (const face of [1, -1]) {
        roofPlate(
          b,
          [-18, 18, z, z + 4.6],
          face * (16 + ROOF_SKIN),
          face,
          ROOF_GLASS
        );
        const w = (f * 3 + (face > 0 ? 0 : 1)) % 5;
        const x = -16 + w * 8;
        roofPlate(
          b,
          [x - 2, x + 2, z, z + 4.6],
          face * (16 + 2 * ROOF_SKIN),
          face,
          lit[(f + w) % lit.length],
          true
        );
      }
    }
    roofPlate(b, [-14, 4, 0.5, 4.5], 16 + ROOF_SKIN, 1, LIT_WARM, true);
    roofPlate(b, [-15, 5, 4.8, 5.5], 16 + ROOF_SKIN, 1, NEON_PINK, true);
    portBox(b, [20, 24.5, -12, 12, 8.6, 45], ROOF_METAL_DARK);
    portBox(b, [-23.6, -20, 9.4, 10.6, 16, 49], ROOF_HAZARD_DARK);
    for (const [y, face] of [
      [10.6 + ROOF_SKIN, 1],
      [9.4 - ROOF_SKIN, -1],
    ] as const) {
      roofPlate(b, [-23.6, -23.2, 16, 49], y, face, NEON_CYAN, true);
      roofPlate(b, [-22.4, -20.8, 19, 47.5], y, face, NEON_PINK, true);
    }
    portBox(
      b,
      [-20.4, 20.4, -16, 16, top, top + 1],
      ROOF_CONCRETE_DARK,
      false,
      ROOF_SLAB
    );
    const deck = top + 1;
    farRoofParapet(b, 20.4, 16, deck);
    drum(b, 9, -5, deck, deck + 7 + 6.7, 4.2, 4.2, 6, ROOF_TANK);
    drum(b, 9, -5, deck + 13.7, deck + 17, 4.5, 0.4, 6, ROOF_METAL_DARK);
    portBox(
      b,
      [-11.6, -3.4, -10.4, -7.6, deck, deck + 2.6],
      "#8a8e98",
      false,
      "#9ea2ac"
    );
    b.prism([-15, 4, deck], [-15, 4, deck + 16], 0.6, 0.15, 3, ROOF_METAL);
    farGlow(b, [-15, 4, deck + 16.3], 0.6, LAMP_RED);
  });
}

/**
 * A parapet round a roof seen afar (roofParapet's poorer model): its four walls as one
 * ring of quads outside, its neon (pink along x, cyan along y, lit) along their tops
 */
function farRoofParapet(b: LowPolyBuilder, hx: number, hy: number, z: number) {
  const corners: [number, number][] = [
    [-hx, -hy],
    [hx, -hy],
    [hx, hy],
    [-hx, hy],
  ];
  for (let k = 0; k < 4; k++) {
    const [x0, y0] = corners[k];
    const [x1, y1] = corners[(k + 1) % 4];
    quad(
      b,
      [x0, y0, z],
      [x1, y1, z],
      [x1, y1, z + 2.2],
      [x0, y0, z + 2.2],
      ROOF_CONCRETE,
      false,
      true
    );
    quad(
      b,
      [x0, y0, z + 2.2],
      [x1, y1, z + 2.2],
      [x1, y1, z + 2.6],
      [x0, y0, z + 2.6],
      k % 2 ? NEON_CYAN : NEON_PINK,
      true,
      true
    );
  }
}

/** A thin flat strip from a to c, `w` high (a lattice's member seen afar) */
function farStrip(b: LowPolyBuilder, a: Vec, c: Vec, w: number, color: string) {
  const h = w / 2;
  quad(
    b,
    [a[0], a[1], a[2] - h],
    [c[0], c[1], c[2] - h],
    [c[0], c[1], c[2] + h],
    [a[0], a[1], a[2] + h],
    color,
    false,
    true
  );
}

/** A small round piece seen afar (a blob's place): an eight-faced gem, r big */
function farGem(
  b: LowPolyBuilder,
  c: Vec,
  r: number,
  color: string,
  bright = false
) {
  const ring: Vec[] = [0, 1, 2, 3].map((k) => [
    c[0] + Math.cos((k * Math.PI) / 2) * r,
    c[1] + Math.sin((k * Math.PI) / 2) * r,
    c[2],
  ]);
  for (const tip of [r, -r]) {
    for (let k = 0; k < 4; k++) {
      b.tri(
        ring[k],
        ring[(k + 1) % 4],
        [c[0], c[1], c[2] + tip],
        color,
        true,
        bright
      );
    }
  }
}

/** A round shield seen afar: a flat diamond at c on a wall facing x */
function farShield(b: LowPolyBuilder, c: Vec, r: number, color: string) {
  const [x, y, z] = c;
  quad(
    b,
    [x, y - r, z],
    [x, y, z - r],
    [x, y + r, z],
    [x, y, z + r],
    color,
    false,
    true
  );
}

/**
 * A chalet seen afar (chalet's poorer model, with farChaletParts: 545 triangles down
 * to ~165): its footing, gables, balcony (its glass door lit), door, windows (lit at
 * night, the same ids) on their shutters, chimney and woodpile
 */
function farChalet(b: LowPolyBuilder) {
  const [hx, hy] = [10.5, 8.5];
  b.box([0, 0, FOOTING_Z], 22, 18, 2 - FOOTING_Z, 0, STONE_GREY);
  ends(
    b,
    [
      [-hx, 13],
      [0, 27.5],
      [hx, 13],
    ],
    hy,
    WOOD_LIGHT,
    true
  );
  b.box([0, hy + 1.7, 12.2], 18, 3.4, 0.8, 0, WOOD_DARK);
  b.box([0, hy + 3.2, 13], 18, 0.7, 3.4, 0, WOOD_LIGHT);
  panel(b, hx, hy, "front", 0, 3.4, 13, 18.5, LIT_WARM, true);
  panel(b, hx, hy, "front", 5, 3.6, -1, 6.8, WOOD_DARK, false, 0.3);
  const windows: [Side, number][] = [
    ["front", -4.5],
    ["back", -3.5],
    ["back", 3.5],
    ["left", -3],
    ["left", 3],
    ["right", -3],
    ["right", 3],
  ];
  windows.forEach(([side, u], k) => {
    panel(b, hx, hy, side, u, 6.1, 3.4, 7.6, CHALET_SHUTTER, false, 0.3);
    lampPanel(b, k, hx, hy, side, u, 3, 3.6, 7.4, WINDOW_BLUE, 0.4);
  });
  b.box([-5, -3.5, 17], 2.8, 2.8, 14.8, 0, STONE_GREY);
  b.box([hx + 1.2, -3, -1], 2, 9, 6, 0, WOOD_CUT);
}

/** The chalet's variant parts seen afar: its walls (wood or stone), its roof (bare or snowed) */
function farChaletParts(b: LowPolyBuilder, part: PropPart) {
  const [hx, hy] = [10.5, 8.5];
  part(2, 0, 0, () => {
    b.box([0, 0, 2], hx * 2, hy * 2, 11, 0, CHALET_WOOD);
    band(b, hx, hy, 7.8, 8.25, CHALET_WOOD_DARK, 0.15);
  });
  part(2, 1, 0, () => {
    b.box([0, 0, 2], hx * 2, hy * 2, 11, 0, CHALET_STONE);
  });
  const slope: [number, number][] = [
    [-13.5, 11.5],
    [0, 29],
    [13.5, 11.5],
  ];
  for (const snowed of [0, 1]) {
    part(1, snowed, 0, () => {
      roof(b, slope, 11.5, snowed ? SNOW : CHALET_ROOF, true);
      const trim = snowed ? SNOW : WOOD_DARK;
      b.prism([0, -11.7, 29], [0, 11.7, 29], 0.7, 0.7, 3, trim);
      for (const side of [-1, 1]) {
        b.prism(
          [side * 13.4, -11.6, 11.6],
          [side * 13.4, 11.6, 11.6],
          0.6,
          0.6,
          3,
          trim
        );
      }
    });
  }
}

/**
 * Valhalla's hall and longship seen afar (longhallParts' poorer model, same bits:
 * 3817 triangles down to ~480): the hall's bowed walls in fewer strips, its roof
 * sagging between its raised ends, its gables, posts, shields, glowing slits and open
 * doors, its crossed bargeboards and their gilded heads; the longship's hull in its
 * three strakes, its deck, stem and dragon head (its eyes glowing), its stern, mast,
 * striped sail, shields and rollers
 */
function farLonghallParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    const { half, foot, top, overhang, eave, ridgeEnd } = LONGHALL;
    b.box([0, 0, FOOTING_Z], 30, 71, foot - FOOTING_Z, 0, NORD_STONE);
    const n = 6;
    for (let k = 0; k < n; k++) {
      const y0 = -half + (2 * half * k) / n;
      const y1 = -half + (2 * half * (k + 1)) / n;
      const color = k % 2 ? NORD_WOOD : NORD_WOOD_DARK;
      for (const s of [-1, 1]) {
        const x0 = s * hallHalf(y0);
        const x1 = s * hallHalf(y1);
        quad(
          b,
          [x0, y0, foot],
          [x1, y1, foot],
          [x1, y1, top],
          [x0, y0, top],
          color
        );
      }
    }
    for (const s of [-1, 1]) {
      const y = s * half;
      const w = hallHalf(y);
      const outline: Vec[] = [
        [-w, y, foot],
        [w, y, foot],
        [w, y, hallRoof(w, y)],
        [0, y, hallRidge(y) - 0.3],
        [-w, y, hallRoof(w, y)],
      ];
      for (let i = 1; i + 1 < outline.length; i++) {
        b.tri(outline[0], outline[i], outline[i + 1], NORD_WOOD, true);
      }
    }
    const m = 6;
    for (let k = 0; k < m; k++) {
      const y0 = -half - 1.5 + ((2 * half + 3) * k) / m;
      const y1 = -half - 1.5 + ((2 * half + 3) * (k + 1)) / m;
      for (const s of [-1, 1]) {
        const p = (y: number, t: number): Vec => {
          const reach = hallHalf(y) + overhang;
          return [s * reach * (1 - t), y, eave + (hallRidge(y) - eave) * t];
        };
        quad(
          b,
          p(y0, 0),
          p(y1, 0),
          p(y1, 1),
          p(y0, 1),
          k % 2 ? NORD_ROOF : NORD_ROOF_DARK,
          false,
          true
        );
      }
    }
    b.box([0, 0, hallRidge(0) - 0.5], 4, 6, 3, 0, NORD_WOOD_DARK);
    for (const y of [-26, 0, 26]) {
      for (const s of [-1, 1]) {
        const w = hallHalf(y);
        b.prism(
          [s * (w + 2.5), y, -0.5],
          [s * (w + 0.4), y, eave - 0.6],
          0.5,
          0.45,
          3,
          NORD_WOOD_LIGHT
        );
      }
    }
    let paint = 0;
    for (let y = -29; y <= 29; y += 6.5) {
      for (const s of [-1, 1]) {
        farShield(
          b,
          [s * (hallHalf(y) + 0.5), y, 8],
          2.2,
          NORD_SHIELDS[paint++ % NORD_SHIELDS.length]
        );
      }
    }
    for (const y of [-20, -6.5, 6.5, 20]) {
      for (const s of [-1, 1]) {
        const x = s * (hallHalf(y) + 0.3);
        quad(
          b,
          [x, y - 1.2, 9.8],
          [x, y + 1.2, 9.8],
          [x, y + 1.2, 11],
          [x, y - 1.2, 11],
          HALL_FIRE,
          true
        );
      }
    }
    const front = half + 0.25;
    quad(
      b,
      [-3.2, front, foot],
      [3.2, front, foot],
      [3.2, front, foot + 9],
      [-3.2, front, foot + 9],
      HALL_FIRE,
      true
    );
    for (const x of [-3.9, 3.9]) {
      b.box([x, front + 0.2, foot - 0.2], 1.4, 1.2, 10.4, 0, NORD_WOOD_LIGHT);
    }
    b.box([0, front + 0.2, foot + 9], 9.2, 1.2, 1.4, 0, NORD_WOOD_LIGHT);
    panel(
      b,
      0,
      half,
      "back",
      0,
      4.4,
      foot,
      foot + 7.5,
      NORD_WOOD_DARK,
      false,
      0.3
    );
    for (const s of [-1, 1]) {
      const y = s * (half + 1.7);
      const reach = hallHalf(s * half) + overhang;
      const apex = ridgeEnd + 0.4;
      const slope = (apex - eave) / reach;
      for (const side of [-1, 1]) {
        const start: Vec = [side * reach, y, eave - 0.3];
        const tip: Vec = [-side * 4.2, y, apex + 4.2 * slope];
        b.prism(start, tip, 0.6, 0.5, 3, NORD_WOOD_LIGHT);
        const curl: Vec = [-side * 5.6, y, apex + 4.2 * slope + 2.4];
        b.prism(tip, curl, 0.55, 0.4, 3, NORD_WOOD_LIGHT);
        farGem(b, curl, 0.9, NORD_GOLD);
      }
    }
  });
  part(2, 1, 0, () => {
    const half = 30;
    const beam = (y: number) =>
      Math.max(0.4, 7 * Math.pow(Math.max(0, 1 - (y / half) ** 2), 0.7));
    const sheer = (y: number) => 7.5 + 4 * (y / half) ** 4;
    const keel = (y: number) => 1.4 + 1.4 * (y / half) ** 2;
    const deckAt = (y: number) => keel(y) + (sheer(y) - keel(y)) * 0.55;
    const across = [0, 0.78, 0.95, 1];
    const up = [0, 0.3, 0.65, 1];
    const strakes = [NORD_WOOD_DARK, NORD_WOOD, NORD_WOOD_DARK];
    const n = 6;
    for (let k = 0; k < n; k++) {
      const y0 = -half + (2 * half * k) / n;
      const y1 = -half + (2 * half * (k + 1)) / n;
      for (const s of [-1, 1]) {
        const at = (y: number, t: number): Vec => [
          s * beam(y) * across[t],
          y,
          keel(y) + (sheer(y) - keel(y)) * up[t],
        ];
        for (let t = 0; t < 3; t++) {
          quad(
            b,
            at(y0, t),
            at(y1, t),
            at(y1, t + 1),
            at(y0, t + 1),
            strakes[t]
          );
        }
      }
      const w0 = beam(y0) * 0.9;
      const w1 = beam(y1) * 0.9;
      quad(
        b,
        [-w0, y0, deckAt(y0)],
        [w0, y0, deckAt(y0)],
        [w1, y1, deckAt(y1)],
        [-w1, y1, deckAt(y1)],
        NORD_WOOD_LIGHT
      );
    }
    const end = sheer(half);
    b.prism(
      [0, half, end],
      [0, half + 1.6, end + 4],
      0.9,
      0.8,
      3,
      NORD_WOOD_DARK
    );
    b.prism(
      [0, half + 1.6, end + 4],
      [0, half + 1.4, end + 7.5],
      0.8,
      0.8,
      3,
      NORD_WOOD_DARK
    );
    b.prism(
      [0, half + 1.4, end + 7.5],
      [0, half + 3.6, end + 8.6],
      1.1,
      0.45,
      3,
      NORD_WOOD_DARK
    );
    farGem(b, [0, half + 1.3, end + 8.4], 1, NORD_GOLD);
    farGlow(b, [0, half + 2.4, end + 8.9], 0.6, RUNE_GLOW);
    b.prism(
      [0, -half, end],
      [0, -half - 1.6, end + 3.6],
      0.8,
      0.65,
      3,
      NORD_WOOD_DARK
    );
    b.prism(
      [0, -half - 1.6, end + 3.6],
      [0, -half + 0.8, end + 6],
      0.65,
      0.4,
      3,
      NORD_WOOD_DARK
    );
    b.prism([0, 2, deckAt(2)], [0, 2, 30], 0.6, 0.4, 3, NORD_WOOD_DARK);
    b.prism([-9, 2, 27], [9, 2, 27], 0.35, 0.35, 3, NORD_WOOD_DARK);
    const stripes = 6;
    for (let k = 0; k < stripes; k++) {
      const x0 = -8.5 + (17 * k) / stripes;
      const x1 = -8.5 + (17 * (k + 1)) / stripes;
      const fill = (x: number) => 2.2 * (1 - (x / 9) ** 2);
      quad(
        b,
        [x0, 2.3, 26.8],
        [x1, 2.3, 26.8],
        [x1, 2.3 + fill(x1) * 0.7, 13],
        [x0, 2.3 + fill(x0) * 0.7, 13],
        k % 2 ? TRIM : SAIL_RED,
        false,
        true
      );
    }
    let paint = 0;
    for (let y = -20; y <= 20; y += 5) {
      for (const s of [-1, 1]) {
        farShield(
          b,
          [s * (beam(y) + 0.4), y, sheer(y) - 1.4],
          1.6,
          NORD_SHIELDS[paint++ % NORD_SHIELDS.length]
        );
      }
    }
    for (const y of [-17, 0, 17]) {
      b.prism([-8, y, 0.7], [8, y, 0.7], 0.7, 0.7, 3, WOOD_DARK);
    }
  });
}

/**
 * Neon Harbour's big pieces seen afar (portCraneParts' poorer model, same bits: 1287
 * triangles down to ~560): the gantry crane's legs, portal and sills, boom and its truss's
 * chords, machinery house, A-frame and stays, cab (lit), trolley, spreader and
 * container, its lights; the container ship's hull, its bays (a stack of each
 * column's colours), its accommodation block (lit), funnel and lights; the warehouse,
 * its roof, doors, neon sign and lit windows
 */
function farPortCraneParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    const { x: lx, y: ly, half, top } = PORT_LEG;
    for (const x of [-lx, lx]) {
      for (const y of [-ly, ly]) {
        portBox(
          b,
          [x - half, x + half, y - half, y + half, FOOTING_Z, top],
          PORT_CRANE
        );
      }
      portBox(
        b,
        [x - 1.1, x + 1.1, -ly - 1.1, ly + 1.1, top - 3, top],
        PORT_CRANE
      );
      portBox(b, [x - 0.7, x + 0.7, -ly, ly, 12, 13.4], PORT_CRANE);
    }
    for (const y of [-ly, ly]) {
      portBox(
        b,
        [-lx - 1.1, lx + 1.1, y - 1.1, y + 1.1, top - 3, top],
        PORT_CRANE
      );
    }
    portBox(b, [-2.9, 2.9, -20, 58, 29, 31], PORT_CRANE_WHITE);
    for (const x of [-2.2, 2.2]) {
      b.prism([x, 10, 34], [x, 58, 31.5], 0.3, 0.3, 3, PORT_CRANE_WHITE);
      farStrip(b, [x, 10, 32.5], [x, 58, 31.2], 2, PORT_CRANE_WHITE);
    }
    portBox(
      b,
      [-3.6, 3.6, -19.5, -10, 31, 35.5],
      PORT_CRANE_WHITE,
      false,
      PORT_STEEL
    );
    const apex = (x: number): Vec => [x, -2, 46];
    for (const s of [-1, 1]) {
      for (const y of [-ly, ly]) {
        b.prism([s * lx, y, top], apex(s * 2.6), 0.8, 0.6, 3, PORT_CRANE);
      }
      for (const y of [58, -20]) {
        b.prism(apex(s * 2.6), [s * 2.2, y, 31], 0.2, 0.2, 3, PORT_STEEL);
      }
      farGlow(b, [s * 2.6, -2, 46.8], 0.55, PORT_RED_LIGHT);
      farGlow(b, [s * 2.2, 57.6, 31.8], 0.45, PORT_RED_LIGHT);
    }
    portBox(b, [-3, 3, -2.6, -1.4, 45, 46.2], PORT_CRANE);
    portBox(b, [-1.8, 1.8, 13, 16.4, 25.6, 29], PORT_CRANE_WHITE);
    quad(
      b,
      [-1.6, 16.45, 26.2],
      [1.6, 16.45, 26.2],
      [1.6, 16.45, 28.4],
      [-1.6, 16.45, 28.4],
      PORT_WINDOW_COOL,
      true,
      true
    );
    portBox(b, [-2.6, 2.6, 36, 40, 31, 32.4], PORT_STEEL_DARK);
    portBox(b, [-6.2, 6.2, 37, 39, 14.4, 15.2], PORT_HAZARD);
    b.box([0, 38, 9.2], 12, 5, 5.2, 0, PORT_PAINTS[0][0]);
    for (const y of [22, 46]) {
      quad(
        b,
        [-1.4, y - 1, 28.6],
        [1.4, y - 1, 28.6],
        [1.4, y + 1, 28.6],
        [-1.4, y + 1, 28.6],
        PORT_LAMP,
        true,
        true
      );
    }
  });
  part(2, 1, 0, () => {
    portHull(
      b,
      [
        [8.6, -48],
        [9.4, -40],
        [9.4, 30],
        [4.6, 46],
        [0, 50],
      ],
      [
        [-4, 0.78, PORT_HULL_RED],
        [0.8, 0.94, PORT_HULL_RED],
        [7.6, 1, PORT_HULL],
      ],
      PORT_DECK
    );
    for (const x of [-9.42, 9.42]) {
      quad(
        b,
        [x, -40, 6.4],
        [x, 30, 6.4],
        [x, 30, 7.2],
        [x, -40, 7.2],
        PORT_CRANE_WHITE,
        false,
        true
      );
    }
    // (each column one stack, in its top container's colours, its sides its doors')
    const tiers = [3, 2, 3, 3, 1, 2, 3, 2, 2, 3, 1, 2, 3, 2, 3];
    let k = 0;
    for (let bay = 0; bay < 5; bay++) {
      const y = -24 + bay * 12.6;
      for (const x of [-5.6, 0, 5.6]) {
        const t = tiers[k] - 1;
        const [main, doors] = PORT_PAINTS[(k * 3 + t * 5) % PORT_PAINTS.length];
        b.box([x, y, 7.6], 5.2, 12, tiers[k] * 5.2, 0, t % 2 ? doors : main);
        k++;
      }
    }
    portBox(b, [-7, 7, -44, -33, 7.6, 22], PORT_CRANE_WHITE, false, PORT_STEEL);
    portBox(
      b,
      [-9.8, 9.8, -38, -33.6, 22, 25],
      PORT_CRANE_WHITE,
      false,
      PORT_STEEL
    );
    for (const z of [10, 13.5, 17, 20.4]) {
      quad(
        b,
        [-6, -32.95, z],
        [6, -32.95, z],
        [6, -32.95, z + 1.2],
        [-6, -32.95, z + 1.2],
        z > 15 ? PORT_WINDOW : PORT_WINDOW_COOL,
        true,
        true
      );
    }
    quad(
      b,
      [-9.4, -33.55, 23],
      [9.4, -33.55, 23],
      [9.4, -33.55, 24.4],
      [-9.4, -33.55, 24.4],
      PORT_WINDOW_COOL,
      true,
      true
    );
    portBox(
      b,
      [-2.2, 2.2, -45, -40.4, 22, 29],
      PORT_HULL_RED,
      false,
      PORT_RUBBER
    );
    farGlow(b, [0, -36, 31.4], 0.5, PORT_LAMP);
    farGlow(b, [0, 44, 17.4], 0.55, PORT_LAMP);
    farGlow(b, [0, -47.6, 8.6], 0.5, PORT_LAMP);
    farGlow(b, [-9.9, -35, 23.4], 0.5, PORT_RED_LIGHT);
    farGlow(b, [9.9, -35, 23.4], 0.5, PORT_GREEN_LIGHT);
  });
  part(4, 1, 0, () => {
    const wall = "#5e7686";
    const roofColor = "#474c56";
    portBox(b, [-20.4, 20.4, -13.4, 13.4, FOOTING_Z, 1], PORT_CONCRETE);
    portBox(b, [-20, 20, -13, 13, 1, 13], wall, false, roofColor);
    for (const s of [-1, 1]) {
      quad(
        b,
        [-20.6, s * 13.8, 12.6],
        [20.6, s * 13.8, 12.6],
        [20.6, 0, 18],
        [-20.6, 0, 18],
        roofColor,
        false,
        true
      );
      b.tri([s * 20, -13, 13], [s * 20, 13, 13], [s * 20, 0, 18], wall, true);
    }
    for (const x of [-9, 9]) {
      quad(
        b,
        [x - 5.6, 13.06, 1],
        [x + 5.6, 13.06, 1],
        [x + 5.6, 13.06, 10.2],
        [x - 5.6, 13.06, 10.2],
        PORT_HAZARD,
        false,
        true
      );
      quad(
        b,
        [x - 4.8, 13.1, 1],
        [x + 4.8, 13.1, 1],
        [x + 4.8, 13.1, 9.4],
        [x - 4.8, 13.1, 9.4],
        "#8c9198",
        false,
        true
      );
      farGlow(b, [x, 13.5, 11], 0.45, PORT_LAMP);
    }
    quad(
      b,
      [-3.4, 13.12, 3.5],
      [3.4, 13.12, 3.5],
      [3.4, 13.12, 12.2],
      [-3.4, 13.12, 12.2],
      PORT_RUBBER,
      false,
      true
    );
    for (const [z0, z1, color] of [
      [10.6, 11.8, PORT_NEON_PINK],
      [6.8, 7.25, PORT_NEON_CYAN],
      [4.2, 4.6, PORT_NEON_CYAN],
    ] as [number, number, string][]) {
      quad(
        b,
        [-3, 13.16, z0],
        [3, 13.16, z0],
        [3, 13.16, z1],
        [-3, 13.16, z1],
        color,
        true,
        true
      );
    }
    for (const x of [-20.05, 20.05]) {
      quad(
        b,
        [x, -10, 9.6],
        [x, 10, 9.6],
        [x, 10, 11.2],
        [x, -10, 11.2],
        PORT_WINDOW,
        true,
        true
      );
    }
    quad(
      b,
      [-17, -13.1, 9.6],
      [17, -13.1, 9.6],
      [17, -13.1, 11.2],
      [-17, -13.1, 11.2],
      PORT_WINDOW,
      true,
      true
    );
  });
}

/**
 * Station orbitale's space centre seen afar (orbitPadParts' poorer model, same bits
 * and blinking lights: 3196 triangles down to ~900): the launch pad, its hazard
 * stripes, the rocket on fewer faces in its bands, its boosters, the service tower's
 * posts and lattice as flat members, its arms, cabin, crane and mast, the floodlights;
 * the control centre (its screens, glass and lit bands, radome, mast), the tanks, the
 * bunker (its slit lit), the beacon and the fence
 */
function farOrbitPadParts(b: LowPolyBuilder, part: PropPart) {
  const { x: tx, y: ty, half: th, top } = ORBIT_TOWER;
  part(1, 1, 0, () => {
    const { x: rx, y: ry } = ORBIT_ROCKET;
    portBox(
      b,
      [-30, 30, -30, 30, FOOTING_Z, 3],
      ORBIT_CONCRETE_DARK,
      false,
      ORBIT_CONCRETE
    );
    const flat = (x0: number, x1: number, y0: number, y1: number, c: string) =>
      quad(b, [x0, y0, 3.1], [x1, y0, 3.1], [x1, y1, 3.1], [x0, y1, 3.1], c);
    flat(rx - 4, rx + 4, -29.6, -7, ROCKET_BLACK);
    // (the hazard stripes: a black band, its yellow stripes on it)
    flat(-28, 28, 28.4, 29.6, ROCKET_BLACK);
    flat(28.4, 29.6, -28, 28, ROCKET_BLACK);
    flat(-29.6, -28.4, -28, 28, ROCKET_BLACK);
    for (let k = 0; k < 14; k += 2) {
      const u = -28 + k * 4;
      const lift = (x0: number, x1: number, y0: number, y1: number) =>
        quad(
          b,
          [x0, y0, 3.15],
          [x1, y0, 3.15],
          [x1, y1, 3.15],
          [x0, y1, 3.15],
          HAZARD_YELLOW
        );
      lift(u, u + 4, 28.4, 29.6);
      lift(28.4, 29.6, u, u + 4);
      lift(-29.6, -28.4, u, u + 4);
    }
    portBox(b, [rx - 8, rx + 8, ry - 6, ry + 6, 3, 9], STEEL_DARK);
    const sides = 6;
    for (const [z0, z1, r0, r1, color] of [
      [9, 18, 5.2, 5.2, ROCKET_WHITE],
      [18, 21, 5.35, 5.35, ROCKET_BLACK],
      [21, 50, 5.2, 5.2, ROCKET_WHITE],
      [50, 53, 5.35, 5.35, ORBIT_ORANGE],
      [53, 75, 5.2, 5.2, ROCKET_WHITE],
      [75, 82, 5.35, 4.4, ROCKET_BLACK],
      [82, 96, 4.4, 4.4, ROCKET_WHITE],
      [96, 98, 4.55, 4.55, GANTRY_RED],
      [98, 104, 4.4, 4.4, ROCKET_WHITE],
      [104, 114, 4.8, 4.8, ROCKET_WHITE],
      [114, 126, 4.8, 0.6, ROCKET_WHITE],
    ] as [number, number, number, number, string][]) {
      drum(b, rx, ry, z0, z1, r0, r1, sides, color);
    }
    drum(b, rx, ry, 126, 129, 0.6, 0.1, 3, GANTRY_RED);
    for (const side of [-1, 1]) {
      const bx = rx + side * 8.6;
      drum(b, bx, ry, 7, 12, 2.95, 2.95, 5, ROCKET_BLACK);
      drum(b, bx, ry, 12, 62, 2.8, 2.8, 5, ROCKET_WHITE);
      drum(b, bx, ry, 62, 70, 2.8, 0.3, 5, ROCKET_WHITE);
      b.tri(
        [bx + side * 2.6, ry, 9],
        [bx + side * 2.6, ry, 19],
        [bx + side * 5.8, ry, 9],
        GANTRY_RED,
        true
      );
    }
    const corners = [
      [-th, -th],
      [th, -th],
      [th, th],
      [-th, th],
    ];
    for (const [sx, sy] of corners) {
      b.prism(
        [tx + sx, ty + sy, 3],
        [tx + sx, ty + sy, top],
        0.6,
        0.6,
        3,
        GANTRY_RED
      );
    }
    // (the lattice: a ring and a diagonal on each face every 20)
    for (let z = 23; z <= top; z += 20) {
      for (let k = 0; k < 4; k++) {
        const [ax, ay] = corners[k];
        const [cx, cy] = corners[(k + 1) % 4];
        farStrip(
          b,
          [tx + ax, ty + ay, z],
          [tx + cx, ty + cy, z],
          0.7,
          GANTRY_RED
        );
        farStrip(
          b,
          [tx + ax, ty + ay, z - 20],
          [tx + cx, ty + cy, z],
          0.6,
          GANTRY_RED
        );
      }
    }
    for (const z of [70, 100]) {
      const [x0, x1] = [tx + th, rx - 4.6];
      b.box([(x0 + x1) / 2, ty, z], x1 - x0, 2.6, 1.4, 0, STEEL_DARK);
    }
    b.box([rx - 7, ty, 101.4], 3.4, 3.6, 3.6, 0, BASE_WHITE);
    portBox(
      b,
      [
        tx - th - 0.6,
        tx + th + 0.6,
        ty - th - 0.6,
        ty + th + 0.6,
        top,
        top + 1.2,
      ],
      GANTRY_RED
    );
    portBox(
      b,
      [tx - 9, tx + 13, ty - 1, ty + 1, top + 1.2, top + 3],
      GANTRY_RED
    );
    portBox(
      b,
      [tx - 9, tx - 5, ty - 1.6, ty + 1.6, top - 1.6, top + 1.2],
      ROCKET_BLACK
    );
    b.prism([tx, ty, top + 3], [tx, ty, top + 20], 0.5, 0.15, 3, STEEL_DARK);
    for (const [sx, sy] of [
      [-27, -27],
      [27, -27],
      [27, 27],
      [-27, 27],
    ]) {
      b.prism([sx, sy, 3], [sx, sy, 16], 0.4, 0.3, 3, STEEL_DARK);
      farGlow(b, [sx, sy, 16.6], 1, LAMP_WARM);
    }
  });
  part(1, 1, BLINK, () => {
    farGlow(b, [tx, ty, top + 21], 1.2, LAMP_RED);
    farGlow(b, [tx + 12.6, ty, top + 3.4], 0.9, LAMP_RED);
    farGlow(b, [tx - 8.6, ty, top + 3.4], 0.9, LAMP_RED);
  });
  part(2, 1, 0, () => {
    portBox(
      b,
      [-26, 26, -14, 14, FOOTING_Z, 0.6],
      ORBIT_CONCRETE_DARK,
      false,
      ORBIT_CONCRETE
    );
    portBox(b, [-24, 24, -12, 10, 0.6, 13], BASE_WHITE, false, BASE_GREY);
    portBox(b, [-24, 24, 10, 13.6, 0.6, 2.5], BASE_GREY);
    const at = (u: number, t: number, out = 0): Vec => [
      u,
      13.4 - 3.4 * t + 0.948 * out,
      2.5 + 10.1 * t + 0.319 * out,
    ];
    quad(b, at(-24, 0), at(24, 0), at(24, 1), at(-24, 1), GLASS_DARK);
    // (the screens: two rows, each four bands of two, the door's gap between)
    for (const [t0, t1] of [
      [0.12, 0.42],
      [0.56, 0.86],
    ]) {
      for (let k = 0; k < 10; k += 2) {
        if (k === 4) {
          continue;
        }
        const u = -21.5 + k * 4.8;
        quad(
          b,
          at(u - 1.7, t0, 0.05),
          at(u + 4.8 + 1.7, t0, 0.05),
          at(u + 4.8 + 1.7, t1, 0.05),
          at(u - 1.7, t1, 0.05),
          ORBIT_SCREENS[(k + (t0 > 0.5 ? 1 : 0)) % ORBIT_SCREENS.length],
          true
        );
      }
    }
    glowBox(b, [0, 10.4, 12.6], 48, 0.4, 0.9, ORBIT_ORANGE);
    portBox(b, [-5, 5, 9, 14, 6.4, 7.2], BASE_GREY);
    portBox(b, [-14, 10, -10, 4, 13, 21], BASE_WHITE, false, BASE_GREY);
    glowBox(b, [-2, 4.05, 16], 22, 0.3, 2.4, BASE_LIGHT);
    drum(b, 16, -4, 13, 16, 4.6, 4.6, 6, BASE_GREY);
    b.blob([16, -4, 20.6], 5.4, 5.4, BASE_WHITE, 0);
    b.prism([-18, -6, 13], [-18, -6, 40], 0.5, 0.25, 3, STEEL_DARK);
  });
  part(2, 1, BLINK, () => {
    farGlow(b, [-18, -6, 40.8], 0.8, LAMP_RED);
  });
  part(4, 1, 0, () => {
    portBox(b, [-16, 16, -9, 9, -1, 0.4], ORBIT_CONCRETE);
    for (const x of [-8, 8]) {
      for (const [sx, sy] of [
        [-4.6, -4.6],
        [4.6, 4.6],
      ]) {
        b.prism(
          [x + sx, sy, 0.4],
          [x + sx * 0.7, sy * 0.7, 10],
          0.45,
          0.4,
          3,
          STEEL_DARK
        );
      }
      b.blob([x, 0, 12], 6.8, 6.8, ROCKET_WHITE, 0);
      drum(b, x, 0, 11.4, 12.6, 6.85, 6.85, 6, ORBIT_ORANGE);
    }
    b.prism([-8, 0, 1.4], [8, 0, 1.4], 0.6, 0.6, 3, STEEL);
    b.prism([0, 0, 1.4], [0, 8.6, 1.4], 0.6, 0.6, 3, STEEL);
  });
  part(8, 1, 0, () => {
    portBox(
      b,
      [-11, 11, -8, 8, FOOTING_Z, 0.4],
      ORBIT_CONCRETE_DARK,
      false,
      ORBIT_BERM
    );
    portBox(b, [-8, 8, -5, 5, 0.4, 6.5], ORBIT_CONCRETE);
    portBox(b, [-8.8, 8.8, -5.8, 5.8, 6.5, 8.2], ORBIT_CONCRETE_DARK);
    quad(
      b,
      [-6, 5.2, 3.6],
      [6, 5.2, 3.6],
      [6, 5.2, 4.9],
      [-6, 5.2, 4.9],
      LIT_WARM,
      true
    );
    quad(
      b,
      [-8, -5.8, 6.5],
      [8, -5.8, 6.5],
      [11, -8, 0.4],
      [-11, -8, 0.4],
      ORBIT_BERM
    );
    for (const side of [-1, 1]) {
      quad(
        b,
        [side * 8.8, -5.8, 6.5],
        [side * 8.8, 4, 6.5],
        [side * 11, 6, 0.4],
        [side * 11, -8, 0.4],
        ORBIT_BERM,
        false,
        true
      );
    }
    b.prism([4.5, -2, 8.2], [4.5, -2, 14], 0.3, 0.25, 3, STEEL_DARK);
    farGlow(b, [4.5, -2, 14.4], 0.45, LAMP_RED);
  });
  part(16, 1, 0, () => {
    portBox(b, [-0.9, 0.9, -0.9, 0.9, -0.5, 0.8], ORBIT_CONCRETE);
    b.prism([0, 0, 0.8], [0, 0, 14.4], 0.34, 0.25, 4, STEEL_DARK);
    for (let k = 0; k < 5; k += 2) {
      const z = 2 + k * 2.3;
      drum(b, 0, 0, z, z + 1.1, 0.36, 0.36, 4, GANTRY_RED);
    }
  });
  part(16, 1, BLINK, () => {
    farGlow(b, [0, 0, 15.1], 0.8, LAMP_RED);
  });
  part(32, 1, 0, () => {
    for (const x of [-8, 8]) {
      b.prism([x, 0, -0.5], [x, 0, 5.4], 0.32, 0.22, 3, STEEL_DARK);
    }
    farStrip(b, [-8, 0, 5.1], [8, 0, 5.1], 0.4, STEEL);
    farStrip(b, [-8, 0, 0.5], [8, 0, 0.5], 0.3, STEEL);
    farStrip(b, [-8, 0, 0.5], [8, 0, 5.1], 0.2, STEEL_DARK);
    farStrip(b, [8, 0, 0.5], [-8, 0, 5.1], 0.2, STEEL_DARK);
    for (let k = 0; k < 4; k++) {
      const x = -8 + k * 4;
      farStrip(
        b,
        [x, 0.1, 4.6],
        [x + 2, 0.1, 4.6],
        0.4,
        k % 2 ? ROCKET_WHITE : GANTRY_RED
      );
    }
  });
}

/**
 * The heavy props without a hand-made poorer model, made one from their own on the
 * lighter profiles (the phone's, the tablet's: hub-profile.ts `lighterFar`): their
 * pieces smaller than this left out (model units, hub-far-pieces.ts), seen so beyond
 * FAR_MODEL_FROM. Those whose pieces left out save the most: Gorge rouage's machinery,
 * mine and houses (~15–40 % of their triangles), the port's and the streets' props, the
 * roofs', the harbour's tunnel and fences (~30–60 %), the vegetable gardens (~40 %).
 * Not the types with variants drawn in their own mesh (SPLIT_VARIANTS)
 */
const AUTO_FAR: Record<string, number> = {
  gorgeprop: 3,
  gorgemine: 3,
  gorgehouse: 3,
  portprop: 3,
  streetprop: 2,
  roofprop: 2,
  harbourtunnel: 3,
  harbourfence: 2,
  potager: 2,
};

/**
 * A type drawn in one mesh per variant (SPLIT_VARIANTS) whose poorer model has at
 * least this many triangles (all its variants') is drawn afar in one mesh per variant
 * too: in one mesh, each instance ran every variant's far triangles, folded away in
 * the vertex shader (Lava Works' pieces, 1 673 and 890 a piece: ~55 000 triangles
 * from its start line, ~5 000 split). The light ones (a garden's, the woods': ~150)
 * stay in one mesh, a draw call each
 */
const FAR_SPLIT_FROM = 400;
const farSplitCache = new Map<string, boolean>();

/** A type's poorer model drawn afar in one mesh per variant (FAR_SPLIT_FROM) */
export function farSplits(type: string, lighter = false): boolean {
  if (!SPLIT_VARIANTS[type] || !hasFarModel(type, lighter)) {
    return false;
  }
  const key = `${type}:${lighter}`;
  let splits = farSplitCache.get(key);
  if (splits === undefined) {
    const model = propModel(type, true, undefined, lighter);
    splits =
      !!model && model.getAttribute("position").count / 3 >= FAR_SPLIT_FROM;
    model?.dispose();
    farSplitCache.set(key, splits);
  }
  return splits;
}

/**
 * The prop types drawn in a poorer model afar (FAR_MODELS; `lighter`: AUTO_FAR's
 * too, the lighter profiles)
 */
export function hasFarModel(type: string, lighter = false): boolean {
  return !!FAR_MODELS[type] || (lighter && !!AUTO_FAR[type]);
}

/**
 * The distance (px) beyond which a prop type is seen in its poorer model: the big
 * landmarks' own (LANDMARK_FAR_FROM), FAR_MODEL_FROM for the others; 0 if it has none
 */
export function farModelFrom(type: string, lighter = false): number {
  const poor = FAR_MODELS[type];
  if (poor) {
    return poor.from ?? FAR_MODEL_FROM;
  }
  return lighter && AUTO_FAR[type] ? FAR_MODEL_FROM : 0;
}

/**
 * A prop type's model (unlit colors, lit in the hub's shader), its spinning part's
 * vertices (SPINNING) marked `hubSpin` = 1, the others 0; null for an unknown type.
 * `far`: its poorer model seen afar (FAR_MODELS; null if it has none). `variant`: only
 * the parts (PARTS) an instance of that variant shows (SPLIT_VARIANTS: one mesh per
 * variant), the others left out of the model
 */
export function propModel(
  type: string,
  far = false,
  variant?: number,
  lighter = false
): BufferGeometry | null {
  const poor = far ? FAR_MODELS[type] : undefined;
  // (made from its own: its small pieces left out at the end)
  const pieces = far && !poor && lighter ? AUTO_FAR[type] : undefined;
  if (far && !poor && !pieces) {
    return null;
  }
  // (the lighter profiles' own model, near too: a grandstand's crowd in blocks)
  lighterModels = lighter && !far;
  try {
    const model = buildPropModel(type, poor, variant);
    return model && pieces ? withoutSmallPieces(model, pieces) : model;
  } finally {
    lighterModels = false;
  }
}

/** A type's whole model built (buildWholeModel), before its variants are cut from it */
interface WholeModel {
  geometry: BufferGeometry;
  /** Its parts' marks per vertex (mask, wanted bit, motion; empty: no parts) */
  marks: number[];
  parts: boolean;
}

/**
 * The whole models built while a layer's props are made (withModelCache): each type's
 * built once, its variants' own meshes (SPLIT_VARIANTS) and poorer models cut from it,
 * not built again each (a Mars base, Gorge rouage's works: a dozen times each):
 * openModelCache
 */
let wholeModels: Map<string, WholeModel | null> | null = null;

/**
 * The types' whole models built once each from now (HubProps' constructor: all its
 * meshes made at once), until the function returned is called (let go then)
 */
export function openModelCache(): () => void {
  const outer = wholeModels;
  wholeModels ??= new Map();
  return () => {
    wholeModels = outer;
  };
}

/** A prop type's model, its own or its hand-made poorer one (`poor`): propModel */
function buildPropModel(
  type: string,
  poor: (typeof FAR_MODELS)[string] | undefined,
  variant?: number
): BufferGeometry | null {
  const key = `${type}|${poor ? "poor" : ""}|${lighterModels}`;
  let whole = wholeModels?.get(key);
  const cached = whole !== undefined;
  if (!cached) {
    whole = buildWholeModel(type, poor);
    wholeModels?.set(key, whole);
  }
  if (!whole) {
    return null;
  }
  const { geometry, marks, parts } = whole;
  if (parts && variant === undefined && LOOSE_VARIANTS[type]) {
    return withoutVariants(
      geometry,
      marks,
      Object.keys(LOOSE_VARIANTS[type]).map(Number)
    );
  }
  if (parts && variant !== undefined) {
    return variantModel(geometry, marks, variant);
  }
  // (the cache's own kept as it is: the mesh adds its attributes to its copy)
  return wholeModels ? geometry.clone() : geometry;
}

/** A type's whole model, its variants' parts all in, their marks beside */
function buildWholeModel(
  type: string,
  poor: (typeof FAR_MODELS)[string] | undefined
): WholeModel | null {
  const build = poor ? poor.model : MODELS[type];
  const fauna = poor ? undefined : FAUNA[type];
  if (!build && !fauna) {
    return null;
  }
  const builder = new LowPolyBuilder(() => 0, type.length * 31);
  // (lit by the hour in the hub's shader)
  builder.albedo = true;
  // (the wood's grain along its posts and beams: hub-materials.ts)
  builder.grainAlong = GRAIN_ALONG_MATERIALS;
  lampMarks = [];
  labelMarks = [];
  uvMarks = [];
  turnMarks = [];
  puffMarks = [];
  mineMarks = [];
  build?.(builder, [0, 0, 0]);
  // (the creatures: each vertex's member and wing mark)
  const members: number[] = [];
  fauna?.build(builder, (member, wing, draw) => {
    const from = builder.vertexCount;
    draw();
    for (let i = from; i < builder.vertexCount; i++) {
      members.push(member, wing);
    }
  });
  // (the variant parts: each vertex's mask, wanted bit and motion)
  const parts = poor ? poor.parts : PARTS[type];
  const marks: number[] = [];
  if (parts) {
    marks.length = builder.vertexCount * 3;
    marks.fill(0);
    parts(builder, (mask, want, move, draw) => {
      const from = builder.vertexCount;
      draw();
      for (let i = from; i < builder.vertexCount; i++) {
        marks.push(mask, want, move);
      }
    });
  }
  const spin = poor ? undefined : SPINNING[type];
  const fixed = builder.vertexCount;
  spin?.build(builder);
  // (the windows lit at night of its model and of its parts)
  const lamps = lampMarks;
  lampMarks = [];
  const mesh = builder.mesh();
  if (!mesh) {
    return null;
  }
  (mesh.material as MeshBasicMaterial).dispose();
  // (the windows lit at night: their red + LAMP + 2 × id, decoded by the shader)
  const colors = mesh.geometry.getAttribute("color").array as Float32Array;
  for (const [from, to, id] of lamps) {
    for (let i = from; i < to; i++) {
      colors[i * 3] += LAMP + 2 * id;
    }
  }
  if (parts) {
    mesh.geometry.setAttribute(
      "hubPart",
      new BufferAttribute(new Float32Array(marks), 3)
    );
  }
  // (a textured model's faces, every vertex of it: their place in its atlas)
  const uvs = uvMarks;
  uvMarks = [];
  if (uvs.length > 0) {
    mesh.geometry.setAttribute(
      "uv",
      new BufferAttribute(new Float32Array(uvs), 2)
    );
  }
  // (the faces carrying a site's name: their place in the names' atlas' row, -1
  // elsewhere)
  const labels = labelMarks;
  labelMarks = [];
  if (labels.length > 0) {
    const position = mesh.geometry.getAttribute("position");
    const uv = new Float32Array(position.count * 2).fill(-1);
    for (const [from, to, y0, y1, u0, u1, zTop, height] of labels) {
      for (let i = from; i < to; i++) {
        // (the positions in single precision: kept within the row)
        const t = (position.getY(i) - y0) / (y1 - y0);
        const clamp = (value: number) => Math.min(1, Math.max(0, value));
        uv[i * 2] = clamp(u0 + (u1 - u0) * t);
        uv[i * 2 + 1] = clamp((zTop - position.getZ(i)) / height);
      }
    }
    mesh.geometry.setAttribute("hubLabel", new BufferAttribute(uv, 2));
  }
  if (spin) {
    const marks = new Float32Array(builder.vertexCount);
    marks.fill(1, fixed);
    mesh.geometry.setAttribute("hubSpin", new BufferAttribute(marks, 1));
  }
  // (the machinery's turning parts: each vertex's axis and speed, 0 elsewhere)
  const turns = turnMarks;
  turnMarks = [];
  if (turns.length > 0) {
    const turn = new Float32Array(builder.vertexCount * 3);
    for (const [from, to, x, z, speed] of turns) {
      for (let i = from; i < to; i++) {
        turn.set([x, z, speed], i * 3);
      }
    }
    mesh.geometry.setAttribute("hubTurn", new BufferAttribute(turn, 3));
  }
  // (the mine's moving parts: each vertex's motion and its numbers, 0 elsewhere; the
  // first marked wins; a cable's points over its cut left still)
  const mines = mineMarks;
  mineMarks = [];
  if (mines.length > 0) {
    const mine = new Float32Array(builder.vertexCount * 4);
    const position = mesh.geometry.getAttribute("position");
    for (const [from, to, motion, a, c, w, cut] of mines) {
      for (let i = from; i < to; i++) {
        if (mine[i * 4] === 0 && position.getZ(i) < cut) {
          mine.set([motion, a, c, w], i * 4);
        }
      }
    }
    mesh.geometry.setAttribute("hubMine", new BufferAttribute(mine, 4));
  }
  // (the steam's puffs: each vertex's puff's centre, its kind + phase, 0 elsewhere)
  const puffs = puffMarks;
  puffMarks = [];
  if (puffs.length > 0) {
    const puff = new Float32Array(builder.vertexCount * 4);
    for (const [from, to, x, y, z, kind] of puffs) {
      for (let i = from; i < to; i++) {
        puff.set([x, y, z, kind], i * 4);
      }
    }
    mesh.geometry.setAttribute("hubPuff", new BufferAttribute(puff, 4));
  }
  if (fauna) {
    mesh.geometry.setAttribute(
      "hubFauna",
      new BufferAttribute(new Float32Array(members), 2)
    );
  }
  return { geometry: mesh.geometry, marks, parts: !!parts };
}

/**
 * A type's model without the parts of its variants drawn only in their own mesh
 * (LOOSE_VARIANTS: those marked with one of their bits, wanted)
 */
function withoutVariants(
  geometry: BufferGeometry,
  marks: readonly number[],
  loose: readonly number[]
): BufferGeometry {
  const count = geometry.getAttribute("position").count;
  const kept: number[] = [];
  for (let i = 0; i < count; i++) {
    if (!(loose.includes(marks[i * 3] ?? 0) && marks[i * 3 + 1] === 1)) {
      kept.push(i);
    }
  }
  return keepVertices(geometry, kept);
}

/**
 * A model with only the vertices an instance of `variant` shows (its parts' `marks`:
 * mask, wanted bit and motion per vertex, as the parts' shader reads them; those past the
 * marks always shown), whole triangles (the models are not indexed)
 */
function variantModel(
  geometry: BufferGeometry,
  marks: readonly number[],
  variant: number
): BufferGeometry {
  const count = geometry.getAttribute("position").count;
  const kept: number[] = [];
  for (let i = 0; i < count; i++) {
    const mask = marks[i * 3] ?? 0;
    const want = marks[i * 3 + 1] ?? 0;
    const bit = mask > 0 ? Math.floor(variant / mask) % 2 : want;
    if (bit === want) {
      kept.push(i);
    }
  }
  return keepVertices(geometry, kept);
}

/** A model of the vertices `kept` only (the old one disposed) */
function keepVertices(
  geometry: BufferGeometry,
  kept: readonly number[]
): BufferGeometry {
  const model = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const size = attribute.itemSize;
    const from = attribute.array;
    const to = new Float32Array(kept.length * size);
    kept.forEach((i, k) => {
      for (let j = 0; j < size; j++) {
        to[k * size + j] = from[i * size + j];
      }
    });
    model.setAttribute(name, new BufferAttribute(to, size));
  }
  geometry.dispose();
  model.computeBoundingSphere();
  return model;
}

/** The falls' streaks: columns this wide, bands this tall (world px, any veil's scale) */
const FALL_COLUMN = 3;
const FALL_BAND = 16;

/**
 * The falls' veils: lighter streaks running down the water in columns across the veil
 * (its model's x in the world: FALL_COLUMN px wide whatever its scale), each its own
 * shade and phase, bands of world height (FALL_BAND px) moving with the wind's phase.
 * Water, not ground: no snow nor frost cover on it (the cold biomes whitened its
 * upper facets, flat as they are near the lip, in patches: blue and white triangles)
 */
function waterfallMaterial(): MeshBasicMaterial {
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    hubNodes()?.props.waterfall()
  );
}

/**
 * The falls' mist: translucent (no depth written, the water and the veil seen
 * through), its vertices swaying up and down in a slow wave and its sheets breathing
 * in and out on the hub's clock (HUB_TIME: periods of 8 and 6 s), each fall's own
 * phase from where it stands
 */
function mistMaterial(): MeshBasicMaterial {
  return litByHub(
    new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
      // (in one pass: two a frame each rebuild its shader's key, garbage)
      forceSinglePass: true,
      transparent: true,
      opacity: MIST_OPACITY,
      depthWrite: false,
    }),
    hubNodes()?.props.mist()
  );
}

/**
 * Tharsis' dust devils: translucent (as the mist: no depth written), each turning on
 * its axis, twisted up its height, breathing, its top swaying, wandering round its
 * loop (an ellipse round its prop, DUST_DEVIL.loop: mars_relief.py checked it whole)
 * and now and then falling away (lower, fainter) and rising again, on the hub's clock
 * (HUB_TIME); each its own phase and way round from where it stands. Faded out up its
 * column, soft (its facets' light evened out), no snow nor frost on it
 */
function dustDevilMaterial(): MeshBasicMaterial {
  return litByHub(
    new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
      // (in one pass: as the mist)
      forceSinglePass: true,
      transparent: true,
      opacity: DUST_DEVIL.opacity,
      depthWrite: false,
    }),
    hubNodes()?.props.dustDevil()
  );
}

/** A traffic light's heads show red, then green, this long each (s) */
const SIGNAL_HALF = 6;

/**
 * The traffic lights' material: their lit lamps (trafficLight: red on top, z 14.6,
 * green at the bottom, z 11.6; the +y head's at y 1.5, the +x head's at x 1.5) put
 * out (SIGNAL_OFF, no glow) but the one showing: the +y head red while the +x head is
 * green, then the other way round, on the hub's clock (HUB_TIME)
 */
function signalMaterial(): MeshBasicMaterial {
  const off = new Color().setStyle(SIGNAL_OFF, LinearSRGBColorSpace);
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    hubNodes()?.props.signal(off)
  );
}

// ---- The wildlife (fauna.py): moved in the vertex shader, nothing on the CPU ----

/** The birds: pale (a gull), their wing tips dark; tinted per instance */
const BIRD = "#e9edf0";
const BIRD_TIP = "#3b3f45";
const BIRD_BEAK = "#e0a43a";
/** The butterflies: pale wings (tinted per instance), a dark body */
const BUTTERFLY_WING = "#f4f1ea";
const BUTTERFLY_EDGE = "#3a3028";
/** The fish: a dark back, a silver belly */
const FISH_BACK = "#4c6e84";
const FISH_BELLY = "#d9e5ec";
/** The crabs: a pale shell (tinted per instance as red, orange, sandy) */
const CRAB = "#eaa47e";
const CRAB_DARK = "#b7714f";
/**
 * The will-o'-the-wisps: a pale green glow (bright), its red kept low: their tints
 * leave the red at 1 (the glow decoded unchanged), turning only its green and blue
 */
const WISP = "#5effc8";
const WISP_CORE = "#e8fff4";

/**
 * A part of a creature's model: its vertices marked with their member (one model holds
 * a flock, a swarm, two fish) and whether they flap (`wing` 1: their height follows
 * their distance from the body's axis, model x, turned by the shader's beat)
 */
type FaunaPart = (member: number, wing: number, draw: () => void) => void;

/** A bird facing +x: its body and tail (a cross of thin wedges), its two wings (a V) */
function bird(b: LowPolyBuilder, part: FaunaPart, k: number) {
  part(k, 0, () => {
    b.tri([2.6, 0, 0.3], [-1.6, 0, 0.7], [-1.6, 0, -0.3], BIRD, true);
    b.tri([2.6, 0, 0.3], [3.4, 0, 0.15], [2.6, 0, 0], BIRD_BEAK, true);
    b.tri([-1, 0, 0.2], [-3, 1.1, 0.3], [-3, -1.1, 0.3], BIRD, true);
  });
  part(k, 1, () => {
    for (const s of [1, -1]) {
      quad(
        b,
        [1.1, 0.3 * s, 0.3],
        [0.7, 2.8 * s, 0.7],
        [-0.6, 2.8 * s, 0.7],
        [-0.9, 0.3 * s, 0.3],
        BIRD,
        false,
        true
      );
      b.tri(
        [0.7, 2.8 * s, 0.7],
        [-1.4, 5.2 * s, 1],
        [-0.6, 2.8 * s, 0.7],
        BIRD_TIP,
        true
      );
    }
  });
}

/** A butterfly facing +x: its thin body, its fore- and hind wings */
function butterfly(b: LowPolyBuilder, part: FaunaPart, k: number) {
  // (small: a wingspan of about 3 model units)
  const s = 0.84;
  part(k, 0, () => {
    b.tri(
      [0.8 * s, 0, 0],
      [-0.9 * s, 0.09 * s, 0],
      [-0.9 * s, -0.09 * s, 0],
      BUTTERFLY_EDGE,
      true
    );
    b.tri(
      [0.8 * s, 0, 0],
      [-0.9 * s, 0, 0.14 * s],
      [-0.9 * s, 0, -0.07 * s],
      BUTTERFLY_EDGE,
      true
    );
  });
  part(k, 1, () => {
    for (const y of [1, -1]) {
      b.tri(
        [0.5 * s, 0.07 * s * y, 0],
        [0.9 * s, 1.6 * s * y, 0],
        [-0.2 * s, 1.5 * s * y, 0],
        BUTTERFLY_WING,
        true
      );
      b.tri(
        [0.9 * s, 1.6 * s * y, 0],
        [0.6 * s, 1.75 * s * y, 0],
        [0.4 * s, 1.55 * s * y, 0],
        BUTTERFLY_EDGE,
        true
      );
      b.tri(
        [0, 0.07 * s * y, 0],
        [-0.3 * s, 1.25 * s * y, 0],
        [-1 * s, 0.75 * s * y, 0],
        BUTTERFLY_WING,
        true
      );
    }
  });
}

/** A fish facing +x, flat across (its back, its belly, its tail, a little girth) */
function fish(b: LowPolyBuilder, part: FaunaPart, k: number) {
  part(k, 0, () => {
    b.tri([3, 0, 0], [0, 0, 1.2], [-2.2, 0, 0], FISH_BACK, true);
    b.tri([3, 0, 0], [-2.2, 0, 0], [0, 0, -0.9], FISH_BELLY, true);
    b.tri([-1.8, 0, 0], [-3.6, 0, 1.2], [-3.6, 0, -1.2], FISH_BACK, true);
    for (const y of [0.7, -0.7]) {
      b.tri([3, 0, 0], [0, y, 0.15], [-2.2, 0, 0], FISH_BELLY, true);
    }
  });
}

/** A crab, sideways along x: its shell, eyes, claws, six legs (they scuttle: `wing`) */
function crab(b: LowPolyBuilder, part: FaunaPart) {
  part(0, 0, () => {
    b.box([0, 0, 0.6], 3.4, 2.4, 1.1, 0, CRAB);
    b.box([0, 0.1, 1.7], 2.6, 1.8, 0.3, 0, CRAB_DARK);
    for (const x of [-1, 1]) {
      b.box([0.6 * x, 1.1, 1.7], 0.35, 0.35, 0.7, 0, BARK_DARK);
      b.box([2.3 * x, 1.5, 0.5], 1.3, 1.1, 0.9, 0.3 * x, CRAB);
      b.prism([1.5 * x, 0.7, 0.9], [2.2 * x, 1.3, 0.8], 0.3, 0.3, 4, CRAB_DARK);
    }
  });
  part(0, 1, () => {
    for (const x of [-1, 1]) {
      for (const y of [-0.8, 0, 0.8]) {
        b.prism(
          [1.5 * x, y, 0.9],
          [2.6 * x, y - 0.2, 0],
          0.25,
          0.2,
          4,
          CRAB_DARK
        );
      }
    }
  });
}

/** A wisp: a glowing ball, a brighter core poking out of it, two sparks trailing */
function wisp(b: LowPolyBuilder, part: FaunaPart, k: number) {
  part(k, 0, () => {
    b.blob([0, 0, 0], 1.8, 1.8, WISP, 0.15, true);
    b.blob([0.5, 0.4, 0.6], 1.1, 1.1, WISP_CORE, 0.1, true);
    b.blob([-3, 0.5, -0.8], 0.6, 0.6, WISP, 0.1, true);
    b.blob([-4.8, -0.3, -1.4], 0.4, 0.4, WISP, 0.1, true);
  });
}

/**
 * The wildlife's types: their models (members and wings marked: `hubFauna`), their
 * motion (a motion script: a small C-like language read by tsl/motion-script.ts and
 * turned into TSL, not a shader; model units, before the instance's matrix: `hubK` the member,
 * `hubWing` the wing mark, `hubSeed` 0..1 from the instance's foot, `hubT` the wind's
 * phase: about a second each; sets `hubP`), their colors per instance (the prop's 6th
 * number)
 */
const FAUNA: Record<
  string,
  {
    build: (b: LowPolyBuilder, part: FaunaPart) => void;
    motion: string;
    tints: readonly (readonly [number, number, number])[];
    /**
     * How far its motion takes a vertex from the prop's foot at most (model units,
     * round up): its mesh culled by the sphere of this radius round each foot
     */
    reach: number;
    /**
     * The tree it lives on, its prop at the tree's own place, scale and turn: moved
     * by the wind as the tree is at its height (SWAY)
     */
    rides?: string;
    /** Drawn within this share of the props' range (FAUNA_RANGE when not given) */
    range?: number;
  }
> = {
  // (the animals in their biomes: hub-wildlife.ts, wildlife.py)
  ...WILDLIFE,
  /**
   * A flock of 3 to 5 birds circling the prop (its centre), 60 to 90 high, each its
   * radius and height, one behind the other, beating their wings and gliding; gone
   * to roost at night
   */
  birds: {
    reach: 150,
    build: (b, part) => {
      for (let k = 0; k < 5; k++) {
        bird(b, part, k);
      }
    },
    motion: /* motion */ `
      float hubCount = 3.0 + floor(fract(hubSeed * 5.31) * 2.99);
      float hubShown = step(hubK, hubCount - 0.5) * (1.0 - smoothstep(0.55, 0.85, uNight));
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubR = 40.0 + 36.0 * fract(hubSeed * 7.31) + hubK * 4.0;
      float hubA = hubDir * (hubT * 24.0 / hubR - hubK * 0.32) + hubSeed * 6.2831;
      float hubBeat = sin(hubT * 9.0 + hubK * 1.9 + hubSeed * 6.0) * 0.65
        * (0.2 + 0.8 * smoothstep(-0.4, 0.2, sin(hubT * 0.8 + hubK * 2.3)));
      vec3 hubBody = hubTurn(hubFlap(transformed, hubWing, hubBeat), hubA + hubDir * 1.5708);
      hubP = (vec3(cos(hubA) * hubR, sin(hubA) * hubR,
        62.0 + 26.0 * fract(hubSeed * 13.7) + hubK * 2.5 + sin(hubT * 0.6 + hubK) * 3.0)
        + hubBody) * hubShown;`,
    // (a gull, dark, brown)
    tints: [
      [1, 1, 1],
      [0.3, 0.3, 0.34],
      [0.78, 0.6, 0.44],
    ],
  },
  /**
   * A swarm of four butterflies fluttering around the prop, low over the flowers
   * (wandering loops, a hop up at each beat), facing where they go; hidden at night
   */
  butterflies: {
    reach: 20,
    build: (b, part) => {
      for (let k = 0; k < 4; k++) {
        butterfly(b, part, k);
      }
    },
    motion: /* motion */ `
      float hubShown = 1.0 - smoothstep(0.4, 0.7, uNight);
      float hubU = hubT * 0.9 + hubK * 2.1 + hubSeed * 6.2831;
      float hubV = hubT * 0.7 + hubK * 1.3 + hubSeed * 3.7;
      float hubW = hubT * 2.3 + hubK * 4.1;
      vec3 hubC = vec3(sin(hubU) * 9.0 + sin(hubW) * 1.5,
        cos(hubV) * 9.0 + cos(hubW * 1.3) * 1.5,
        3.5 + 1.6 * sin(hubT * 1.7 + hubK * 0.9) + 0.8 * abs(sin(hubT * 5.0 + hubK)));
      vec2 hubGo = vec2(cos(hubU) * 8.1 + cos(hubW) * 3.45,
        -sin(hubV) * 6.3 - sin(hubW * 1.3) * 4.5);
      float hubBeat = 0.35 + 0.85 * sin(hubT * 24.0 + hubK * 2.0);
      hubP = (hubC + hubTurn(hubFlap(transformed, hubWing, hubBeat), atan(hubGo.y, hubGo.x)))
        * hubShown;`,
    // (yellow, orange, blue, white, pink)
    tints: [
      [1.12, 0.95, 0.28],
      [1.15, 0.55, 0.14],
      [0.32, 0.58, 1.15],
      [1.05, 1.05, 1.05],
      [1.1, 0.5, 0.85],
    ],
  },
  /**
   * Two fish leaping out of the water in turn, an arc each every ~9 s (nose up, then
   * down), a new heading at each leap; under the water the rest of the time (folded
   * away: nothing drawn)
   */
  fish: {
    reach: 30,
    build: (b, part) => {
      fish(b, part, 0);
      fish(b, part, 1);
    },
    motion: /* motion */ `
      float hubLeaps = hubT * 0.11 + hubSeed + hubK * 0.47;
      float hubCycle = fract(hubLeaps);
      float hubS = hubCycle / 0.09;
      float hubShown = step(hubCycle, 0.09);
      float hubX = (hubS - 0.5) * 12.0;
      float hubZ = 24.0 * hubS * (1.0 - hubS) - 1.5;
      float hubPitch = atan(2.0 * (1.0 - 2.0 * hubS));
      float hubCp = cos(hubPitch);
      float hubSp = sin(hubPitch);
      vec3 hubBody = vec3(transformed.x * hubCp - transformed.z * hubSp, transformed.y,
        transformed.x * hubSp + transformed.z * hubCp);
      float hubHead = (hubSeed + hubK * 0.37) * 6.2831 + floor(hubLeaps) * 2.4;
      vec2 hubAt = vec2(hubK * 14.0 - 7.0, sin(hubSeed * 40.0 + hubK) * 8.0);
      hubP = (hubTurn(hubBody + vec3(hubX, 0.0, hubZ), hubHead) + vec3(hubAt, 0.0))
        * hubShown;`,
    // (silver, golden)
    tints: [
      [1, 1, 1],
      [1.45, 0.92, 0.42],
    ],
  },
  /** A crab taking a slow step sideways and back, its legs scuttling as it goes */
  crabs: {
    reach: 10,
    build: (b, part) => crab(b, part),
    motion: /* motion */ `
      float hubStep = sin(hubT * 0.35 + hubSeed * 6.2831);
      float hubMoving = 1.0 - abs(hubStep);
      hubP = transformed + vec3(smoothstep(-0.6, 0.6, hubStep) * 4.0 - 2.0, 0.0,
        hubWing * max(0.0, sin(hubT * 9.0 + transformed.y * 3.0)) * 0.3 * hubMoving);`,
    // (red, orange, sandy)
    tints: [
      [1, 0.42, 0.3],
      [1.05, 0.72, 0.42],
      [1, 0.98, 0.86],
    ],
  },
  /**
   * Will-o'-the-wisps over the swamp's ponds (swamp_glow.py): 3 to 5 glowing balls
   * drifting slowly in wide wandering loops a few px over the water, bobbing and
   * pulsing, their sparks trailing behind; only at night (folded away by day)
   */
  wisps: {
    reach: 40,
    build: (b, part) => {
      for (let k = 0; k < 5; k++) {
        wisp(b, part, k);
      }
    },
    motion: /* motion */ `
      float hubCount = 3.0 + floor(fract(hubSeed * 3.71) * 2.99);
      float hubShown = step(hubK, hubCount - 0.5) * smoothstep(0.45, 0.75, uNight);
      float hubU = hubT * 0.21 + hubK * 1.9 + hubSeed * 6.2831;
      float hubV = hubT * 0.16 + hubK * 2.7 + hubSeed * 4.1;
      vec3 hubC = vec3(sin(hubU) * 20.0 + sin(hubV * 2.3) * 5.0,
        cos(hubV) * 20.0 + cos(hubU * 1.7) * 5.0,
        4.0 + 1.6 * sin(hubT * 0.9 + hubK * 1.3) + hubK * 0.5);
      vec2 hubGo = vec2(cos(hubU) * 4.2 + cos(hubV * 2.3) * 1.84,
        -sin(hubV) * 3.2 - sin(hubU * 1.7) * 1.8);
      float hubPulse = 0.8 + 0.3 * sin(hubT * 3.1 + hubK * 2.2 + hubSeed * 9.0);
      hubP = (hubC + hubTurn(transformed * hubPulse, atan(hubGo.y, hubGo.x))) * hubShown;`,
    // (green, blue, a yellow-green: the red at 1, see WISP)
    tints: [
      [1, 1, 1],
      [1, 0.72, 1.25],
      [1, 1.02, 0.5],
    ],
  },
};

/**
 * A creature's sphere (round its foot) for the culling: its model's farthest vertex
 * (`model`) carried as far as its motion goes (`reach`), with a margin
 */
export function faunaRadius(model: number, reach: number): number {
  return (model + reach) * 1.25;
}

/** A creature type's reach (FAUNA; 0 for any other) */
export function faunaReach(type: string): number {
  return FAUNA[type]?.reach ?? 0;
}

/** Les types de décor qui ont un modèle (MODELS) et la faune (FAUNA) : /debug/models */
export function propTypeNames(): { models: string[]; fauna: string[] } {
  return { models: Object.keys(MODELS), fauna: Object.keys(FAUNA) };
}

/**
 * The mesh slot a prop of `type` is drawn in (HubProps), `d2` its squared distance to
 * the kart: its poorer model's (`types + type`) beyond `farFrom` if it has one
 * (farModelFrom: 0 when it has none), its own (`type`) otherwise
 */
export function propSlot(
  type: number,
  types: number,
  d2: number,
  farFrom: number
): number {
  return farFrom > 0 && d2 > farFrom * farFrom ? types + type : type;
}

/**
 * The machinery's big pieces (`gorgeworks`, model units, a map px each 1.5 at scale
 * 100): the variants' bits; the paddle wheel (its axle's height, its radius, half its
 * width along the model's y, its frames' feet along x; `head`: the frame over it
 * carrying the shortcut's planks, its cap's top (two lantern posts go on up either
 * side of the planks)); the propeller (its hub's height, its
 * blades' radius); the gear block's three gears (centre x, z, pitch radius, teeth,
 * one turn in s: meshing, a tooth every 2π px of pitch circle)
 */
export const GORGE_WORKS = {
  bits: {
    wheel: 1,
    propeller: 2,
    tower: 4,
    gears: 8,
    stand: 16,
    head: 32,
    // (the enriched decor: a great gear flat against the rock, its pinion and its
    // idler meshing with it, the iron frame carrying it off the rock, a tall stack, a
    // beam engine, a pipes' gantry over the track)
    cliff: 64,
    pinion: 128,
    idler: 256,
    frame: 512,
    stack: 1024,
    engine: 2048,
    gantry: 4096,
    // (the airship going round the canyon high over its rims: drawn in its own
    // mesh, SPLIT_VARIANTS, its foot the loop's centre, gorge_sky.py)
    airship: 8192,
  },
  wheel: { z: 21, radius: 24, half: 4, feet: 13, turn: 18 },
  head: 58,
  propeller: { z: 40, radius: 17 },
  gears: [
    { x: -7, z: 17, r: 12, teeth: 12, turn: 24 },
    { x: 11.8, z: 10.2, r: 8, teeth: 8, turn: -16 },
    { x: 14.2, z: 24, r: 6, teeth: 6, turn: 12 },
  ],
  /**
   * The great gear's train against the rock (its face in the model's x–z plane, front
   * +y, the rock behind -y): the great gear (centre x, z, pitch radius, teeth, a turn
   * in s), its pinion meshing at its upper right, its idler at its upper left (the
   * same pitch, turning the other way); their faces from y 0.6 to 2.6
   */
  train: [
    { x: 0, z: 36, r: 22, teeth: 10, turn: 20 },
    { x: 27.03, z: 54.93, r: 11, teeth: 5, turn: -10 },
    { x: -31.9, z: 50.88, r: 13.2, teeth: 6, turn: -12 },
  ],
  /** The stack's mouth (its plume's start, gorgesteam) */
  stackTop: 88,
  /** The beam engine: a stroke's period (s, a divisor of the hub's clock's wrap), its
   * beam's pivot (x, z) and swing (rad either way), its boiler's stack's mouth */
  engine: { period: 3, pivot: [0, 30], swing: 0.3, stack: [-16, -6.5, 34] },
  /** The gantry: its towers' axes at ± `half` along x, its girder's underside, its
   * lowest pipe's underside (over the track), its valve's mouth */
  gantry: { half: 47, girder: 50, under: 45.4, valve: 55 },
  /**
   * The tower's clock (worksTower): its stage high over the brass tank on its belfry
   * shaft (half its side, its floor and its top: seen from the start straight over
   * the gear block), its four dials' centre's height and radius (a face on each side,
   * ±x and ±y), its stack's mouth (the steam's, GORGE_STEAM.bits.tower) going up
   * through the stage's roof
   */
  clock: { half: 11, floor: 58, top: 78, z: 68, radius: 8, stack: 97 },
  /**
   * The airship (worksAirship, its nose along +y, its envelope's axis at z 0): its
   * loop round its foot (an ellipse: half its span along x (east) and along y (north),
   * its height over the foot, model units: scale 150 % at its place, gorge_sky.py
   * mirrors them), a lap's period (s, a divisor of the hub's clock's wrap), its lean
   * into the turn and its slow sway and pitch (rad, their periods in s), its
   * propellers' speed (rad per s of the hub's clock: a turn a second)
   */
  airship: {
    a: 392,
    b: 312,
    z: 166,
    period: 240,
    lean: 0.06,
    sway: [0.025, 20],
    pitch: [0.03, 30],
    spin: Math.PI * 2,
  },
} as const;

/**
 * The steam's variants (gorgesteam: placed as the piece it rises from, its place,
 * turn and scale; Gorge rouage's, and the north-west heights' hot springs' over
 * their pool's and their upper basin's water, highlands_west.py STEAM): each its
 * mouth (model units of that piece) and its kind
 * (steamMaterial: 0 a plume rising high and wide, 1 a jet puffing up a moment now and
 * then, 2 a low steady vent, 3 a jet blown out along +y now and then), its puffs and
 * their size
 */
export const GORGE_STEAM = {
  bits: {
    stack: 1,
    tower: 2,
    block: 4,
    gauge: 8,
    vent: 16,
    boiler: 32,
    engine: 64,
    gantry: 128,
    drop: 256,
    pool: 512,
    terrace: 1024,
    // (Lava Works' smoke, dark, from its tall stack, its twin stacks and its blast
    // furnace; its welder's sparks spraying out of its seam: placed as their piece,
    // LAVA_WORKS, LAVA_PROP)
    lavastack: 2048,
    lavapair: 4096,
    furnace: 8192,
    sparks: 16_384,
  },
  kinds: { plume: 0, jet: 1, vent: 2, side: 3 },
} as const;

/**
 * The north mountain's pieces (model units, a map px each 1.5 at scale 100): the
 * variants' bits (alpine_north.py), one mesh each (SPLIT_VARIANTS); the hermitage's
 * hall (its half width and depth, its walls' height), the mine's mouth (its opening's
 * half width and height, its gallery's false depth), a prayer-flag line's half
 * length (its poles at x ±flags), a dry-stone wall's half length (along x)
 */
export const ALPINE_SITE = {
  bits: {
    hermitage: 1,
    belfry: 2,
    flags: 4,
    watchtower: 8,
    mine: 16,
    shed: 32,
    wagon: 64,
    fold: 128,
    wall: 256,
    cairn: 512,
    lantern: 1024,
    spoil: 2048,
  },
  hall: { w: 12, d: 8, wall: 10 },
  mine: { half: 4, high: 9, deep: 4.5 },
  flags: 12,
  wall: 9,
};

/**
 * The north-west heights' pieces (model units, a map px each 1.5 at scale 100): the
 * variants' bits (highlands_west.py), one mesh each (SPLIT_VARIANTS); a hot spring's
 * pool's and its upper basin's half sizes (their stones' ring), their rims' and
 * their water's heights (the macaques on the pool's rim, hub-wildlife.ts
 * MACAQUE_SEAT; the steam over the water, GORGE_STEAM pool, terrace)
 */
export const HIGH_SITE = {
  bits: {
    shrine: 1,
    fountain: 2,
    fox: 4,
    wishes: 8,
    pool: 16,
    bathhouse: 32,
    sawmill: 64,
    logpile: 128,
    chopping: 256,
    semaphore: 512,
    terrace: 1024,
  },
  pool: { rx: 10.5, ry: 8.5, rim: 3, water: 2.8 },
  terrace: { rx: 8.5, ry: 6.5, rim: 6.4, water: 6.2 },
};

/**
 * The open lands' pieces (model units, a map px each 1.5 at scale 100): the variants'
 * bits (open_lands.py), one mesh each (SPLIT_VARIANTS)
 */
export const OPEN_SITE = {
  bits: {
    diner: 1,
    pumps: 2,
    sign: 4,
    tank: 8,
    car: 16,
    pavilion: 32,
    bulbs: 64,
    table: 128,
    boat: 256,
    hives: 512,
    honey: 1024,
    observatory: 2048,
    mast: 4096,
  },
};

/**
 * The pirates' hideout's pieces (`pirateprop`, model units, a map px each 1.5 at scale
 * 100; the cave's: their front (+y) toward its mouth): the variants' bits
 * (pirate_cove.py), one mesh each (SPLIT_VARIANTS); the cave's walls (half its width)
 * and roof, a segment's half length (pirate_cove.py: 60 px), the mouth's face
 */
export const PIRATE_PROP = {
  bits: { mouth: 1, seg: 2, end: 4, chest: 8, ropes: 16 },
  wall: 26,
  roof: 27,
  seg: 20,
  face: { side: 48, top: 52, lid: 20 },
} as const;

/**
 * Lava Works' big factory pieces (`lavaworks`, model units, a map px each 1.5 at scale
 * 100), one mesh each (SPLIT_VARIANTS), their front +y: the variants' bits; the tall
 * brick stack's mouth (its smoke: gorgesteam `lavastack`); the twin steel stacks'
 * mouths (`lavapair`); the blast furnace's top (`furnace`) and its taphole; the gantry
 * crane's legs at ± `half` along x, its girder's underside, its trolley's slide (±
 * model units along x) and period (s); the great gear's train against the wall (the
 * wall behind -y, its faces from y 1 to 3.5: centre x, z, pitch radius, teeth, a turn
 * in s, negative the other way: meshing); the ladle's portal (its legs at y ± `legs`,
 * its beam's top), its pot's tilt axis along the model's y through (x, z) `pivot`
 * (to pour it later: worksMaterial's ROCK, or a motion of its own), its lip
 */
export const LAVA_WORKS = {
  bits: { stack: 1, pair: 2, furnace: 4, gantry: 8, gear: 16, ladle: 32 },
  stack: { top: 132 },
  pair: {
    tops: [
      [-9, 0, 96],
      [10, 1, 78],
    ],
  },
  furnace: { top: 93, tap: [0, 14.5, 4] },
  gantry: { half: 62, girder: 56, slide: 40, period: 24 },
  train: [
    { x: 0, z: 40, r: 26, teeth: 13, turn: 30 },
    { x: 27.58, z: 63.14, r: 10, teeth: 5, turn: -(30 * 10) / 26 },
    { x: -32.91, z: 59, r: 12, teeth: 6, turn: -(30 * 12) / 26 },
  ],
  ladle: { legs: 21, beam: 54, pivot: [0, 34], lip: [17, 46] },
} as const;

/**
 * Lava Works' small pieces (`lavaprop`, model units as `lavaworks`), one mesh each
 * (SPLIT_VARIANTS), their front +y: the variants' bits; a pipe run's section's half
 * length (along x), its catwalk's deck (its top); the welder's seam (its sparks:
 * gorgesteam `sparks`) and its arm's swing (a period, s); the foreman robot's line (a
 * character, not laid yet: the factory's foreman at the forges' tunnel's mouth)
 */
export const LAVA_PROP = {
  bits: {
    pipe: 1,
    elbow: 2,
    workshop: 4,
    welder: 8,
    foreman: 16,
    worker: 32,
  },
  pipe: { half: 20, deck: 11.6 },
  welder: { seam: [0, 9, 6.6], period: 4 },
  foreman: {
    name: "Contremaître Boulon",
    line: "Bienvenue à la fonderie ! Ici la fonte coule à 1 500 °C : casque vissé et pied au plancher.",
  },
} as const;

/**
 * The Mars base's pieces (`marsbase`, model units, a map px each 1.5 at scale 100):
 * the variants' bits; a dome's radius and height, the command dome's (the hub the
 * others gather round), the radio tower's top, a tube's half length and radius (its
 * axis' height), a greenhouse's half length and radius, a pad's radius and top, the
 * rocket's height
 */
export const MARS_BASE = {
  bits: {
    dome: 1,
    tube: 2,
    greenhouse: 4,
    dish: 8,
    rover: 16,
    lander: 32,
    rocket: 64,
    pad: 128,
    solar: 256,
    meteor: 512,
    mast: 1024,
    hub: 2048,
    tower: 4096,
    buggy: 8192,
  },
  dome: { radius: 14, height: 11 },
  hub: { radius: 20, height: 26 },
  tower: { top: 66 },
  tube: { half: 20, radius: 3.2, axis: 3.8 },
  greenhouse: { half: 15, radius: 7 },
  pad: { radius: 22, top: 0.6 },
  rocket: { top: 37 },
} as const;

/**
 * The bamboo grove round Wukong's clearing (`bamboogrove`, model units, a map px each
 * 1.5 at scale 100), one mesh each (SPLIT_VARIANTS): a clump of giant bamboo (`giant`:
 * the clearing's wall and the forest round it, its tallest cane `giantTop` high, ~75
 * px), a tall perch (`perch`: a thick cane cut flat at `perchTop`, the platform Wukong
 * lands on, its two younger canes and its root mound; bamboo_grove.py exports its top's
 * height), the ruined shrine at the clearing's back (`shrine`: mossy stone walls, an
 * arched door, a sagging tiled roof, its front +y), its rubble (`rubble`: a broken
 * pillar, a fallen drum, blocks) and young shoots (`shoots`: sharp sheaths, no solid);
 * its paper lanterns (glowing red and orange, `bright`): a garland (`garland`: a cord
 * `garland.span` long along x, tied at `garland.height` at its ends to two giant clumps
 * of the clearing's wall, sagging `garland.sag`, `garland.count` lanterns hung from it;
 * bamboo_grove.py stretches it to fit by its scale) and a lantern post (`post`: a
 * bamboo pole, its arm toward +y, a lantern hung from it: by the trail, before the
 * shrine). A lantern (`lampion`) ~3.6 wide, ~7 high with its string and tassel (~5 x
 * 10 px: a festival lantern read from the kart's camera), its middle `lampion.glow`
 * under the point it hangs from (its halo at night: hub-lampion-halos.ts); their light
 * on the ground at night the island's glow map
 */
export const BAMBOO_GROVE = {
  bits: {
    giant: 1,
    perch: 2,
    shrine: 4,
    rubble: 8,
    shoots: 16,
    garland: 32,
    post: 64,
  },
  giantTop: 50,
  perchTop: 32,
  garland: { span: 24, height: 21, sag: 5, count: 4 },
  post: { height: 12, arm: 3.4 },
  lampion: { glow: 3.3 },
} as const;

/**
 * La toundra (`tundraprop`, tools/hub/tundra_biome.py ; unités du modèle, 1,5 px de la
 * carte chacune à l'échelle 100), une variante par pièce, un maillage chacune
 * (SPLIT_VARIANTS) : un bouleau nain (`shrub` : une touffe basse et ronde, rousse et
 * orangée, ~4 de haut, ses tiges claires), un rocher à lichens (`lichen` : gris, ses
 * plaques jaunes et vert pâle, ~3 de haut), un crâne de caribou et ses bois tombés
 * (`antlers`, au sol), la tente du gardien (`lavvu` : un cône de toile sur ses perches,
 * `lavvu.radius` à sa base, `lavvu.high` de haut, sa porte vers +y) et une touffe de
 * linaigrettes (`cotton` : leurs têtes de coton blanc). Formes rondes (le style
 * dessiné : peu d'arêtes vives), couleurs claires
 */
export const TUNDRA_PROP = {
  bits: {
    shrub: 1,
    lichen: 2,
    antlers: 4,
    lavvu: 8,
    cotton: 16,
  },
  lavvu: { radius: 7.5, high: 15 },
} as const;

/**
 * La côte de basalte (`basaltprop`, tools/hub/basalt_biome.py ; unités du modèle, 1,5 px
 * de la carte chacune à l'échelle 100), une variante par pièce, un maillage chacune
 * (SPLIT_VARIANTS) : un groupe d'orgues (`organ` : douze colonnes hexagonales serrées
 * en nid d'abeilles, la plus haute ~`column.high` au milieu), des souches de colonnes
 * (`stumps` : sept, basses), un pavé de la chaussée (`pave` : sept dessus de colonnes à
 * fleur du sol, ce qu'on roule dessus), une touffe d'armérie (`tuft` : un coussin vert
 * et ses pompons roses), un bloc à lichens orange (`lichen`) et des filets qui sèchent
 * (`nets` : deux perches, le filet, ses flotteurs, un casier). Les colonnes : un prisme
 * à six pans chacune (`column.radius`), un trait par arête sous le style dessiné (des
 * orgues), leurs dessus plus clairs qui dessinent le nid d'abeilles
 */
export const BASALT_PROP = {
  bits: {
    organ: 1,
    stumps: 2,
    pave: 4,
    tuft: 8,
    lichen: 16,
    nets: 32,
  },
  column: { radius: 2.4, high: 26 },
} as const;

/**
 * Les piliers de grès (`sandstoneprop`, tools/hub/sandstone_biome.py ; unités du
 * modèle, 1,5 px de la carte chacune à l'échelle 100), une variante par pièce, un
 * maillage chacune (SPLIT_VARIANTS) : une aiguille de grès (`needle` : ~`needle.high`
 * de haut, pied de rayon `needle.radius`, ses strates ocre, rouille et crème, ses
 * ressauts, des pins sur son sommet), un pilier massif (`tower` : fendu, son sommet
 * boisé), un pilier bas (`stump`), une arche à deux pieds (`arch` : ses pieds à
 * x ±`arch.feet`, son sommet à `arch.high`), une griffe en porte-à-faux (`claw` : son
 * pied à l'origine, sa pointe vers +x à `claw.reach`), un pin de Huangshan (`pine`),
 * un bloc de grès (`boulder`) et une section de barrière en bois (`fence` : 16 de long
 * le long de x)
 */
export const SANDSTONE_PROP = {
  bits: {
    needle: 1,
    tower: 2,
    stump: 4,
    arch: 8,
    claw: 16,
    pine: 32,
    boulder: 64,
    fence: 128,
  },
  needle: { radius: 16, high: 180 },
  tower: { radius: 28, high: 150 },
  stump: { radius: 12, high: 60 },
  arch: { feet: 150, high: 140 },
  claw: { reach: 180, high: 100 },
} as const;

/**
 * The prop types drawn in one mesh per variant (their variants' values): each instance
 * runs only its own piece's vertices, not every variant's folded away in the shader
 * (PART_VERTEX). For the types of a few heavy pieces, each a variant of its own: the
 * dragon's skeleton (~3 600 vertices for its 8 pieces, 22 of them placed: ~79 000
 * vertices drawn near if each drew them all). A variant not listed is drawn in the
 * type's mesh, every part masked as for the others
 */
export const SPLIT_VARIANTS: Record<string, readonly number[]> = {
  // (the farms' animals, each its own model: LIVESTOCK_PARTS)
  livestock: [0, 1, 2, 3],
  dragonbone: Object.values(DRAGON_BONE.bits),
  // (Gorge rouage's airship going round the whole canyon, its own sphere; its tower
  // and its clock, one of it: ~2 200 vertices each only they show, LOOSE_VARIANTS)
  gorgeworks: [GORGE_WORKS.bits.airship, GORGE_WORKS.bits.tower],
  // (the north mountain's places: a few pieces each of very different heights, one
  // mesh each so that each one's height is its own: the kart jumps over a low wall,
  // not over the hermitage; alpine_north.py)
  alpinesite: Object.values(ALPINE_SITE.bits),
  // (the north-west heights' places: the same, the kart jumps over a log pile, not
  // over the shrine; highlands_west.py)
  highsite: Object.values(HIGH_SITE.bits),
  // (the open lands' places: the same, the kart drives under the canopy and over the
  // dance floor, not over the diner; open_lands.py)
  opensite: Object.values(OPEN_SITE.bits),
  // (the pirates' hideout's pieces, pirate_cove.py: the cave's mouth, segments and
  // end, its chest, the ropes on the landing)
  pirateprop: Object.values(PIRATE_PROP.bits),
  // (Lava Works' pieces, each its own height and its own few hundred triangles)
  lavaworks: Object.values(LAVA_WORKS.bits),
  lavaprop: Object.values(LAVA_PROP.bits),
  // (the hot springs' steam, highlands_west.py: its own meshes, not run by each of
  // Gorge rouage's plumes; LOOSE_VARIANTS)
  gorgesteam: [
    GORGE_STEAM.bits.pool,
    GORGE_STEAM.bits.terrace,
    // (Lava Works' smoke and sparks: LOOSE_VARIANTS)
    GORGE_STEAM.bits.lavastack,
    GORGE_STEAM.bits.lavapair,
    GORGE_STEAM.bits.furnace,
    GORGE_STEAM.bits.sparks,
  ],
  // (the Mars base's pieces, mars_base.py: in one mesh, each of its ~30 pieces ran the
  // whole base's ~13 500 vertices, the radio tower's lattice the most of it (~140 000
  // triangles drawn near Base Tharsis, ~75 % of the frame's); one mesh each, ~7 000.
  // And each one's height its own: the kart jumps over a row of solar panels, not over
  // the radio tower)
  marsbase: Object.values(MARS_BASE.bits),
  // (the themed lands' small pieces and buildings, one shown each: in one mesh, each
  // instance ran every piece's triangles, folded away in the vertex shader — Forêt
  // Potage's 700 carrots and broccoli the soup pot's 1 265 too, ~1 700 000 triangles
  // drawn near it in a race, the iPad's frame dropped (the island flashing); one mesh
  // each, ~330 000. Each one's height its own too)
  soupprop: [1, 2, 4, 8],
  woodland: [1, 2, 4, 8, 16],
  potageprop: [1, 2, 4, 8, 16, 32, 64],
  valhallaprop: [1, 2, 4, 8, 16, 32, 64, 128, 256],
  nordprop: [1, 2, 4, 8, 16, 32],
  gardenprop: [1, 2, 4, 8, 16, 32],
  dojohall: [1, 2, 4, 8, 16, 32],
  castlekeep: [1, 2, 4, 8, 16, 32, 64],
  tinaprop: [1, 2, 4, 8, 16, 32],
  // (Circuit Tina's grandstand, timing tower, pits and gantry, Lava Works' grandstands
  // and timing tower: in one mesh, each ran all four's ~6 000 triangles)
  tinastand: [1, 2, 4, 8],
  // (the ore line's rails, most of them without their wagon: 0 the wagon on its rails,
  // 1 the rails alone)
  minecart: [0, 1],
  vikingprop: [1, 2, 4, 8, 16, 32, 64, 128],
  ninjaprop: [1, 2, 4],
  // (Wukong's bamboo grove, bamboo_grove.py: its ~700 giant clumps never running the
  // shrine's triangles; each one's height its own)
  bamboogrove: Object.values(BAMBOO_GROVE.bits),
  // (la toundra, tundra_biome.py : ses ~1 000 bouleaux nains ne passant jamais par
  // les triangles de la tente ; la hauteur de chacun la sienne)
  tundraprop: Object.values(TUNDRA_PROP.bits),
  // (la côte de basalte, basalt_biome.py : ses ~400 touffes d'armérie et ses ~300 pavés
  // ne passant jamais par les colonnes des orgues)
  basaltprop: Object.values(BASALT_PROP.bits),
  // (les piliers de grès, sandstone_biome.py : ses centaines de pins et de blocs ne
  // passant jamais par les strates des aiguilles et des arches)
  sandstoneprop: Object.values(SANDSTONE_PROP.bits),
};

/**
 * Of the variants drawn in their own mesh (SPLIT_VARIANTS), those whose parts are
 * left out of their type's mesh (none of its other pieces folds them away in its
 * vertex shader, each instance), and how far their model's sphere reaches round its
 * foot if not as the others': [its centre's height, its radius] (model units: Gorge
 * rouage's airship going round its loop, GORGE_WORKS.airship, its own length and lean
 * beyond); null: as the others'
 */
export const LOOSE_VARIANTS: Record<
  string,
  Record<number, [number, number] | null>
> = {
  gorgeworks: {
    [GORGE_WORKS.bits.airship]: [
      GORGE_WORKS.airship.z,
      Math.max(GORGE_WORKS.airship.a, GORGE_WORKS.airship.b) + 48,
    ],
    [GORGE_WORKS.bits.tower]: null,
  },
  gorgesteam: {
    [GORGE_STEAM.bits.pool]: null,
    [GORGE_STEAM.bits.terrace]: null,
    [GORGE_STEAM.bits.lavastack]: null,
    [GORGE_STEAM.bits.lavapair]: null,
    [GORGE_STEAM.bits.furnace]: null,
    [GORGE_STEAM.bits.sparks]: null,
  },
};

/**
 * Per type (its index in `types`): its variants' own meshes' slots (SPLIT_VARIANTS),
 * numbered from `first` on; null for a type drawn in one mesh
 */
export function variantSlots(
  types: readonly string[],
  first: number
): (Map<number, number> | null)[] {
  let slot = first;
  return types.map((type) => {
    const variants = SPLIT_VARIANTS[type];
    return variants
      ? new Map(variants.map((variant) => [variant, slot++]))
      : null;
  });
}

/**
 * The slot a prop is drawn in: its variant's own mesh's (variantSlots) when it is drawn
 * in its type's own mesh (`slot`: not its poorer model's) and its variant has one
 */
export function variantSlot(
  slots: readonly (Map<number, number> | null)[],
  prop: { type: number; hue?: number },
  type: string,
  slot: number
): number {
  const own = slots[prop.type];
  if (!own || slot !== prop.type) {
    return slot;
  }
  return own.get(propVariant(prop.hue ?? 0, SLOPED_PROPS[type] ?? 0)) ?? slot;
}

/** The wildlife is drawn within this share of the props' range only */
const FAUNA_RANGE = 0.55;

/**
 * A creature's material: its vertices moved by its motion (FAUNA), the world position
 * (lighting, facets) and the screen position following
 */
function faunaMaterial(type: string, motion: string): MeshBasicMaterial {
  // (on a tree: the tree's own sway, at the creature's height on it)
  const tree = FAUNA[type]?.rides;
  const sway = tree ? SWAY[tree] : undefined;
  const ride = {
    uRideHeight: { value: 1 },
    uRideBend: { value: 0 },
    // (world px per model unit of the ones sized whatever their host's scale)
    uWildSize: { value: (WILD_SIZES as Record<string, number>)[type] ?? 1 },
  };
  if (tree && sway) {
    const model = propModel(tree);
    model?.computeBoundingBox();
    ride.uRideHeight.value = Math.max(
      1,
      sway.height ?? model?.boundingBox?.max.z ?? 20
    );
    ride.uRideBend.value = sway.bend;
    model?.dispose();
  }
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    hubNodes()?.fauna({
      motion,
      uniforms: { ...ride, ...CAVE_BAT_SCARE },
    })
  );
}

/**
 * The prop types drawn in their silhouette only under the drawn style's outlines
 * (render/outline.ts OUTLINE_SILHOUETTE_ALPHA; the roadmap's step 3f): their models
 * made of many small sharp pieces, a line on each edge even reworked. Their instances'
 * biome marked (OUTLINE_SILHOUETTE_BIOME added): no material nor pipeline of their own
 */
export const SILHOUETTE_ONLY: ReadonlySet<string> = new Set<string>([
  // (the small things on the ground, near the kart: DETAIL_TINTS)
  "flowers",
  "croprow",
  "deadwood",
  "pebbles",
  "bones",
  "reeds",
  "reed",
  "glowreed",
  // (the glowing mushrooms' clumps, the bamboo's canes, the street's benches, bins,
  // hydrants and planters: small pieces near the kart, 3f)
  "glowcluster",
  "bamboo",
  "streetprop",
  // (thin pieces: the harbour's fence, the street lights, torches, gardens)
  "harbourfence",
  "lamppost",
  "trafficlight",
  "torch",
  "potager",
  // (the sets of small pieces of wood and stone, planks, stakes and posts: the
  // gardens' swings, benches and lines, the gala garden's statues, yews and urns,
  // Skjaldvik's and Valhalla's palisades, racks and braziers, the woods' trunks and
  // stumps, the wooden bridges and the piers; a line each, 3f)
  "gardenprop",
  "galaprop",
  "vikingprop",
  "nordprop",
  "woodland",
  "bridgewood",
  "pier",
  // (the fences: their posts' corners and rails a line each; their silhouettes kept
  // against the ground and each other)
  "fence",
  // (the dead trees' bare limbs, the swamp trees' roots: each a line)
  "deadtree",
  "swamptree",
  // (the small creatures: each leg, ear, tail a line)
  "squirrel",
  "scorpion",
  "frog",
  "lizard",
  "ibex",
  "hare",
  "jerboa",
  "crabs",
  "fox",
  "snail",
  "turtle",
  "crocodile",
  "salamander",
  "pigeon",
  "dipper",
  "falcon",
  "marsbot",
  // (la bambouseraie : le panda roux, les grues)
  "redpanda",
  "crane",
  // (la toundra : ses pièces rondes, ses bœufs musqués, ses lagopèdes)
  "tundraprop",
  "muskox",
  "ptarmigan",
  // (la côte de basalte : ses macareux, ses phoques ; ses colonnes gardent leurs traits,
  // des orgues)
  "puffin",
  "seal",
  // (les piliers de grès : ses rhinopithèques, ses gorals ; ses piliers gardent leurs
  // traits, leurs strates)
  "goldmonkey",
  "goral",
]);

/** The prop types whose material reads the pixel-art grain (hub-materials.ts) */
const GRAINED = new Set(["gorgeworks", "gorgeprop", "gorgehouse", "gorgemine"]);

/**
 * The materials of a layer's props, built when a type first needs them (several types
 * share one), disposed together
 */
export class PropMaterials {
  /** The lighter profiles' poorer models afar too (AUTO_FAR) */
  constructor(private readonly lighter = false) {}

  readonly base = litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
  );
  private readonly own: MeshBasicMaterial[] = [];
  private tint: MeshBasicMaterial | null = null;
  private part: MeshBasicMaterial | null = null;
  private waterfall: MeshBasicMaterial | null = null;
  private mist: MeshBasicMaterial | null = null;
  private dust: MeshBasicMaterial | null = null;
  private signal: MeshBasicMaterial | null = null;
  private signpost: MeshBasicMaterial | null = null;
  private box: MeshBasicMaterial | null = null;
  private works: MeshBasicMaterial | null = null;
  private steam: MeshBasicMaterial | null = null;
  private mine: MeshBasicMaterial | null = null;
  private house: MeshBasicMaterial | null = null;

  /**
   * A prop type's mesh drawing at most `capacity` instances (none drawn yet), its
   * instance attributes added to its model; null for an unknown type. `far`: on its
   * poorer model seen afar (FAR_MODELS; null if it has none), same material.
   * `variant`: on that variant's parts only (SPLIT_VARIANTS), same material
   */
  mesh(
    type: string,
    capacity: number,
    far = false,
    variant?: number
  ): InstancedMesh | null {
    const geometry = propModel(type, far, variant, this.lighter);
    if (!geometry) {
      return null;
    }
    // (each instance's biome: the weather's ground, snow on the trees)
    geometry.setAttribute(
      "hubBiome",
      new InstancedBufferAttribute(new Float32Array(capacity), 1)
    );
    // (the pixel-art grain's materials: 0 on the faces without one)
    if (GRAINED.has(type) && !geometry.getAttribute("hubMaterial")) {
      geometry.setAttribute(
        "hubMaterial",
        new BufferAttribute(
          new Float32Array(geometry.getAttribute("position").count),
          1
        )
      );
    }
    const sway = SWAY[type];
    let material = this.base;
    if (TINTED.has(type)) {
      geometry.setAttribute(
        "hubTint",
        new InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
      );
      this.tint ??= tintMaterial();
      material = this.tint;
    } else if (PARTS[type]) {
      geometry.setAttribute(
        "hubHue",
        new InstancedBufferAttribute(new Float32Array(capacity), 1)
      );
      switch (type) {
        case "signpost": {
          this.signpost ??= signpostMaterial();
          material = this.signpost;

          break;
        }
        case "harbourbox": {
          this.box ??= harbourBoxMaterial();
          material = this.box;

          break;
        }
        case "gorgeworks":
        case "gorgeprop":
        case "lavaworks":
        case "lavaprop": {
          this.works ??= worksMaterial();
          material = this.works;

          break;
        }
        case "gorgesteam": {
          this.steam ??= steamMaterial();
          material = this.steam;

          break;
        }
        case "gorgemine": {
          this.mine ??= mineMaterial();
          material = this.mine;

          break;
        }
        case "gorgehouse": {
          this.house ??= houseMaterial();
          material = this.house;

          break;
        }
        default:
          if (sway) {
            geometry.computeBoundingBox();
            material = partSwayMaterial(
              geometry.boundingBox?.max.z ?? 20,
              sway
            );
            this.own.push(material);
          } else {
            this.part ??= partMaterial();
            material = this.part;
          }
      }
    } else if (SPINNING[type]) {
      const { height, upright, current, turn, day } = SPINNING[type];
      material = spinMaterial(height, upright, current, turn, day);
      this.own.push(material);
    } else
      switch (type) {
        case "waterfall":
        case "plungefall":
        case "lavafall": {
          this.waterfall ??= waterfallMaterial();
          material = this.waterfall;

          break;
        }
        case "mist":
        case "helmist": {
          this.mist ??= mistMaterial();
          material = this.mist;

          break;
        }
        case "dustdevil": {
          this.dust ??= dustDevilMaterial();
          material = this.dust;

          break;
        }
        case "trafficlight": {
          this.signal ??= signalMaterial();
          material = this.signal;

          break;
        }
        default:
          if (FAUNA[type]) {
            material = faunaMaterial(type, FAUNA[type].motion);
            this.own.push(material);
            // (each instance's hue: the mine's bats, CAVE_BAT_HUE)
            geometry.setAttribute(
              "hubHue",
              new InstancedBufferAttribute(new Float32Array(capacity), 1)
            );
          } else if (sway) {
            geometry.computeBoundingBox();
            material = swayMaterial(geometry.boundingBox?.max.z ?? 20, sway);
            this.own.push(material);
          }
      }
    const mesh = new InstancedMesh(geometry, material, capacity);
    // (leaning with its road: its hue's slope span, PropPlacer)
    mesh.userData["hubSlope"] = SLOPED_PROPS[type] ?? 0;
    // (its silhouette only under the drawn style's outlines: SILHOUETTE_ONLY)
    mesh.userData["hubSilhouette"] = SILHOUETTE_ONLY.has(type)
      ? OUTLINE_SILHOUETTE_BIOME
      : 0;
    if (DETAIL_TINTS[type] || PROP_TINTS[type] || FAUNA[type]) {
      mesh.instanceColor = new InstancedBufferAttribute(
        new Float32Array(capacity * 3).fill(1),
        3
      );
    }
    mesh.count = 0;
    mesh.visible = false;
    // Culled as a whole (the sphere round its instances, PropPlacer.commit), each
    // instance's sphere widened for the vertices the shader moves (the wind, a sail
    // turning round a hub off the model's centre); the creatures', round their foot
    // as far as they roam (FAUNA's reach)
    geometry.computeBoundingSphere();
    const sphere = geometry.boundingSphere;
    if (sphere && FAUNA[type]) {
      sphere.radius = faunaRadius(
        sphere.center.length() + sphere.radius,
        FAUNA[type].reach
      );
      sphere.center.set(0, 0, 0);
    } else if (sphere && type === "dustdevil") {
      // (round its whole loop, its sway, its full height)
      const { loop, height } = DUST_DEVIL;
      sphere.center.set(0, 0, height / 2);
      sphere.radius = Math.hypot(loop[0] + 22, height / 2 + 4);
    } else if (sphere) {
      sphere.radius *= SPINNING[type] ? SPIN_BOUNDS : MOVED_BOUNDS;
    }
    // (a piece going round a loop in the shader: its sphere round the whole loop)
    const loose =
      variant === undefined ? undefined : LOOSE_VARIANTS[type]?.[variant];
    if (sphere && loose) {
      sphere.center.set(0, 0, loose[0]);
      sphere.radius = loose[1];
    }
    return mesh;
  }

  /**
   * The mesh `old` holding `capacity` instances (none drawn yet): a new mesh on its
   * model and material (no shader compiled again), its instance attributes sized anew,
   * the old one's GPU buffers freed, in its place in the scene
   */
  resize(old: InstancedMesh, capacity: number): InstancedMesh {
    const geometry = old.geometry;
    // (the model's buffers sent again, its instance ones at their new size)
    geometry.dispose();
    for (const name of INSTANCE_ATTRIBUTES) {
      const attribute = geometry.getAttribute(name);
      if (attribute) {
        geometry.setAttribute(
          name,
          new InstancedBufferAttribute(
            new Float32Array(capacity * attribute.itemSize),
            attribute.itemSize
          )
        );
      }
    }
    const mesh = new InstancedMesh(geometry, old.material, capacity);
    if (old.instanceColor) {
      mesh.instanceColor = new InstancedBufferAttribute(
        new Float32Array(capacity * 3).fill(1),
        3
      );
    }
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = old.frustumCulled;
    // (its slope span kept: grown, the sloped props would lose their grade and lift,
    // the chairlift's spans and the tunnels' vaults lying flat on the ground)
    mesh.userData = { ...old.userData };
    old.parent?.add(mesh);
    old.removeFromParent();
    old.dispose();
    return mesh;
  }

  dispose() {
    for (const material of [
      this.base,
      this.tint,
      this.part,
      this.waterfall,
      this.mist,
      this.signal,
      this.signpost,
      this.box,
      this.works,
      this.steam,
      this.mine,
      ...this.own,
    ]) {
      material?.dispose();
    }
  }
}

/** A prop type's instances' colors (its 6th number: an index), if they have some */
export function propTints(type: string): PropTints | undefined {
  return DETAIL_TINTS[type] ?? PROP_TINTS[type] ?? FAUNA[type]?.tints;
}

/** A landmark's region is loaded (its props drawn from it within the range) */
export function landmarkLoaded(island: Island, landmark: Landmark): boolean {
  const size = island.info.region * island.info.cell;
  return !!island.region(
    Math.min(island.info.regionCols - 1, Math.floor(landmark.x / size)),
    Math.min(island.info.regionRows - 1, Math.floor(landmark.y / size))
  );
}

/** A landmark's ground: as the props' where its region is loaded, else exported */
export function landmarkGround(
  island: Island,
  landmark: Landmark,
  loaded: boolean
): number {
  // (a tunnel's portal or tube: on its floor, not the mountain over it)
  return loaded ? propGround(island, landmark) : landmark.z;
}

/** The props' instance attributes on their models (besides the matrix and color) */
const INSTANCE_ATTRIBUTES = ["hubBiome", "hubTint", "hubHue"];
/** Each instance's sphere widened this much for the culling: the wind, the parts... */
const MOVED_BOUNDS = 2;
/** ...the turning parts (round a hub anywhere in the model) */
const SPIN_BOUNDS = 3;

/** The first `count` instances of an attribute sent again to the GPU (not all) */
export function sendFirst(attribute: InstancedBufferAttribute, count: number) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

/** Writes the props' instances into their meshes (the scratch values kept) */
export class PropPlacer {
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly quaternion = new Quaternion();
  private readonly scale = new Vector3();
  private readonly up = new Vector3(0, 0, 1);
  private readonly shear = new Matrix4();

  /**
   * Instance `index` of `mesh`: the prop standing on the ground at height `z`; a
   * sloped one (SLOPED_PROPS) lifted onto its road's smoothed profile and sheared
   * along its model's y by its grade (its height raised by y × grade), its segments
   * following the road with no step between them
   */
  set(
    mesh: InstancedMesh,
    index: number,
    prop: IslandProp,
    z: number,
    biome: number,
    tints: PropTints | undefined
  ) {
    const [grade, lift] = propSlope(
      prop.hue ?? 0,
      Number(mesh.userData["hubSlope"] ?? 0)
    );
    this.position.set(prop.x, -prop.y, z - 0.5 + lift);
    this.quaternion.setFromAxisAngle(this.up, prop.rotation);
    this.scale.setScalar(prop.scale);
    this.matrix.compose(this.position, this.quaternion, this.scale);
    if (grade !== 0) {
      // (column-major: z += grade × y)
      this.shear.identity();
      this.shear.elements[6] = grade;
      this.matrix.multiply(this.shear);
    }
    mesh.setMatrixAt(index, this.matrix);
    (mesh.geometry.getAttribute("hubBiome").array as Float32Array)[index] =
      biome + Number(mesh.userData["hubSilhouette"] ?? 0);
    const tint = mesh.geometry.getAttribute("hubTint");
    if (tint) {
      const color = GLOW_TINTS[(prop.hue ?? 0) % GLOW_TINTS.length];
      (tint.array as Float32Array).set([color.r, color.g, color.b], index * 3);
    }
    const variant = mesh.geometry.getAttribute("hubHue");
    if (variant) {
      (variant.array as Float32Array)[index] = prop.hue ?? 0;
    }
    if (tints && mesh.instanceColor) {
      (mesh.instanceColor.array as Float32Array).set(
        tints[(prop.hue ?? 0) % tints.length],
        index * 3
      );
    }
  }

  /**
   * The mesh draws its first `count` instances, only them sent again to the GPU; none:
   * not drawn at all (no program bound, no buffer sent), culled as a whole by the
   * sphere round them
   */
  static commit(mesh: InstancedMesh, count: number) {
    mesh.count = count;
    mesh.visible = count > 0;
    if (count === 0) {
      return;
    }
    sendFirst(mesh.instanceMatrix, count);
    for (const name of INSTANCE_ATTRIBUTES) {
      const attribute = mesh.geometry.getAttribute(name);
      if (attribute) {
        sendFirst(attribute as InstancedBufferAttribute, count);
      }
    }
    if (mesh.instanceColor) {
      sendFirst(mesh.instanceColor, count);
    }
    if (mesh.frustumCulled) {
      mesh.computeBoundingSphere();
    }
  }
}

export class HubProps {
  /**
   * Per type: its mesh (null: no model), then per type again its poorer model's seen
   * afar (FAR_MODELS; null for most): slot `type` within FAR_MODEL_FROM, `types +
   * type` beyond (propSlot), then the variants' own of the types drawn in one mesh
   * per variant (SPLIT_VARIANTS, variantSlots)
   */
  private readonly meshes: (InstancedMesh | null)[];
  /** Per type: its variants' own meshes' slots (null: drawn in one mesh) */
  private readonly variants: (Map<number, number> | null)[];
  /** ...and their poorer models' (the types with one: FAR_MODELS, AUTO_FAR) */
  private readonly farVariants: (Map<number, number> | null)[];
  /** Per type: the squared distance its props are drawn within */
  private readonly ranges2: number[];
  /** Per variant's own mesh's slot (SPLIT_VARIANTS): its range, squared (variantRange) */
  private readonly variantRanges2: number[];
  /** Per type: the distance its poorer model is drawn beyond (0: none, farModelFrom) */
  private readonly farFrom: number[];
  /** Per type: its instances' colors (the small things on the ground) */
  private readonly tints: (PropTints | undefined)[];
  /**
   * Per type: a creature's, or a tunnel's tube (no weather on it: no biome, NO_BIOME;
   * no snow on the tube's floor)
   */
  private readonly fauna: boolean[];
  private readonly materials: PropMaterials;
  private readonly placer = new PropPlacer();
  private placedAt: [number, number] | null = null;
  /** The landmarks drawn here beyond the range up to `landmarkReach`, `far` beyond */
  private landmarks: readonly Landmark[] = [];
  private landmarkReach = 0;
  private far: HubLandmarks | null = null;
  /** The props out of the camera's sight, not placed (hideWhere) */
  private hider: PropHider | null = null;

  constructor(
    private readonly island: Island,
    parent: Object3D,
    /** Drawn within this distance (px): the profile */
    private readonly range = DEFAULT_RANGE,
    /** The low props drawn within this share of it (the profile's `lowRange`) */
    low = 1,
    /** The heavy props' poorer models made from their own too (`lighterFar`) */
    lighter = false,
    /** The poorer models' distances scaled by this (the settings' own) */
    farScale = 1
  ) {
    this.materials = new PropMaterials(lighter);
    const types = island.info.propTypes;
    // (each type's whole model built once, its variants and poorer models cut from it)
    const closeCache = openModelCache();
    this.meshes = [false, true].flatMap((far) =>
      types.map((type) => {
        const mesh =
          far && !hasFarModel(type, lighter)
            ? null
            : this.materials.mesh(type, FIRST_CAPACITY, far);
        if (mesh) {
          parent.add(mesh);
        }
        return mesh;
      })
    );
    // (the types drawn in one mesh per variant: theirs after those)
    this.variants = variantSlots(types, this.meshes.length);
    this.variants.forEach((slots, k) => {
      for (const [variant, slot] of slots ?? []) {
        const mesh = this.materials.mesh(
          types[k],
          FIRST_CAPACITY,
          false,
          variant
        );
        if (mesh) {
          parent.add(mesh);
        }
        this.meshes[slot] = mesh;
      }
    });
    // (their heavy poorer models afar one mesh per variant too, after those: farSplits)
    this.farVariants = variantSlots(
      types.map((type, k) =>
        this.meshes[types.length + k] && farSplits(type, lighter) ? type : ""
      ),
      this.meshes.length
    );
    this.farVariants.forEach((slots, k) => {
      for (const [variant, slot] of slots ?? []) {
        const mesh = this.materials.mesh(
          types[k],
          FIRST_CAPACITY,
          true,
          variant
        );
        if (mesh) {
          parent.add(mesh);
        }
        this.meshes[slot] = mesh;
      }
    });
    closeCache();
    this.ranges2 = island.info.propTypes.map((type, k) => {
      const geometry = this.meshes[k]?.geometry;
      geometry?.computeBoundingBox();
      const height = geometry?.boundingBox?.max.z ?? Infinity;
      const r = propTypeRange(type, range, height, low);
      return r * r;
    });
    // (a low variant in its own mesh, a row of solar panels, a cairn: as near as the
    // low props, its type's range set by its tallest)
    this.variantRanges2 = [];
    this.variants.forEach((slots, k) => {
      for (const [variant, slot] of slots ?? []) {
        const geometry = this.meshes[slot]?.geometry;
        geometry?.computeBoundingBox();
        // (the steam's puffs risen in the shader: not as low as their model)
        const height = geometry?.getAttribute("hubPuff")
          ? Infinity
          : (geometry?.boundingBox?.max.z ?? Infinity);
        const r = variantRange(types[k], variant, range, height, low);
        this.variantRanges2[slot] = r * r;
        // (its poorer model's within the same)
        const far = this.farVariants[k]?.get(variant);
        if (far !== undefined) {
          this.variantRanges2[far] = r * r;
        }
      }
    });
    this.farFrom = types.map((type, k) =>
      this.meshes[types.length + k] ? farModelFrom(type, lighter) * farScale : 0
    );
    this.tints = island.info.propTypes.map((type) => propTints(type));
    this.fauna = island.info.propTypes.map(
      (type) => !!FAUNA[type] || type === "tunnelsection"
    );
    // (the karts jump over the solids lower than them, Island.solidTop)
    island.solidHeight = (type, hue, box) => this.modelHeight(type, hue, box);
  }

  /**
   * The slot a prop is drawn in (`slot`: its type's own or its poorer model's,
   * propSlot): its variant's own mesh's of either if it has one (variantSlot)
   */
  private slotOf(
    prop: { type: number; hue?: number },
    name: string,
    slot: number
  ): number {
    if (slot === prop.type) {
      return variantSlot(this.variants, prop, name, slot);
    }
    const far = variantSlot(this.farVariants, prop, name, prop.type);
    return far === prop.type ? slot : far;
  }

  /** The models' heights (model units) by slot and footprint, measured once */
  private readonly heights = new Map<string, number | undefined>();

  /**
   * A prop's model's height (model units) over a footprint of it (model units: x,
   * y, half width, half depth; 0: a circle of radius the half width), by its type and
   * hue: its variant's own mesh's, else its type's (all its variants: the tallest);
   * the model's highest point over it (a gallery's low wall: not its roof; a round
   * one, a trunk: the whole model's, its crown); none: no model
   */
  modelHeight(
    type: number,
    hue: number,
    box: readonly [number, number, number, number] = [0, 0, Infinity, Infinity]
  ): number | undefined {
    const name = this.island.info.propTypes[type];
    const slot = variantSlot(this.variants, { type, hue }, name, type);
    const key = `${slot}:${box.join(",")}`;
    if (!this.heights.has(key)) {
      const position = this.meshes[slot]?.geometry.getAttribute("position");
      let top = -Infinity;
      if (position) {
        const [bx, by, hx, hy] = box;
        // (its edges' vertices too: a wall's faces stand on the footprint's sides)
        const margin = 0.5;
        for (let i = 0; i < position.count; i++) {
          const dx = position.getX(i) - bx;
          const dy = position.getY(i) - by;
          // (a round solid: a trunk, a post... its whole model over it, its crown)
          const inside =
            hy === 0 ||
            (Math.abs(dx) <= hx + margin && Math.abs(dy) <= hy + margin);
          if (inside) {
            top = Math.max(top, position.getZ(i));
          }
        }
      }
      this.heights.set(key, top > 0 ? top : undefined);
    }
    return this.heights.get(key);
  }

  /**
   * The landmarks seen from afar (hub-landmarks.ts): drawn here too beyond the props'
   * range up to `reach` (within the near camera's), the far layer drawing them beyond
   */
  setLandmarks(
    landmarks: readonly Landmark[],
    reach: number,
    far: HubLandmarks | null
  ) {
    this.landmarks = landmarks;
    this.landmarkReach = reach;
    this.far = far;
    this.placedAt = null;
  }

  /**
   * The props out of the camera's sight not placed while `hider` is set (Lava Works'
   * bowl seen from outside: hub-crater-cull.ts): all placed again at the next update
   * when it changes
   */
  hideWhere(hider: PropHider | null) {
    if (hider !== this.hider) {
      this.hider = hider;
      this.placedAt = null;
    }
  }

  /** A prop out of the hider's sight (its slot's model: its reach, its top) */
  private hides(prop: IslandProp, slot: number): boolean {
    const hider = this.hider;
    if (!hider) {
      return false;
    }
    const geometry = this.meshes[slot]?.geometry;
    if (!geometry) {
      return false;
    }
    if (!geometry.boundingSphere) {
      geometry.computeBoundingSphere();
    }
    const sphere = geometry.boundingSphere!;
    const reach =
      (Math.hypot(sphere.center.x, sphere.center.y) + sphere.radius) *
      prop.scale;
    if (!hider.within(prop.x, prop.y, reach)) {
      return false;
    }
    const height =
      this.modelHeight(prop.type, prop.hue ?? 0) ??
      sphere.center.z + sphere.radius;
    const ground = propGround(this.island, prop);
    return hider.holds(
      prop.x,
      prop.y,
      reach,
      ground + height * prop.scale,
      ground
    );
  }

  /** Places the props around the kart again when it has moved far enough */
  update(x: number, y: number, force = false) {
    if (
      !force &&
      this.placedAt &&
      Math.hypot(x - this.placedAt[0], y - this.placedAt[1]) < REPLACE_DISTANCE
    ) {
      return;
    }
    this.placedAt = [x, y];
    const island = this.island;
    const size = island.info.region * island.info.cell;
    const counts = this.meshes.map(() => 0);
    const names = island.info.propTypes;
    const types = names.length;
    const range = this.range;
    for (
      let ry = Math.floor((y - range) / size);
      ry <= Math.floor((y + range) / size);
      ry++
    ) {
      for (
        let rx = Math.floor((x - range) / size);
        rx <= Math.floor((x + range) / size);
        rx++
      ) {
        const region = island.region(rx, ry);
        if (!region) {
          island.ensureRegion(rx, ry);
          continue;
        }
        for (const prop of region.props) {
          const dx = prop.x - x;
          const dy = prop.y - y;
          const d2 = dx * dx + dy * dy;
          if (!this.meshes[prop.type] || d2 > this.ranges2[prop.type]) {
            continue;
          }
          // (afar: in its poorer model, if it has one; near, in its variant's own if
          // it has one)
          const slot = this.slotOf(
            prop,
            names[prop.type],
            propSlot(prop.type, types, d2, this.farFrom[prop.type])
          );
          if (
            d2 > (this.variantRanges2[slot] ?? Infinity) ||
            this.hides(prop, slot)
          ) {
            continue;
          }
          const mesh = this.meshes[slot]!;
          const index = counts[slot];
          if (index >= MAX_PER_TYPE) {
            continue;
          }
          counts[slot]++;
          // (beyond its mesh's capacity: counted, the mesh grown below)
          if (index >= mesh.instanceMatrix.count) {
            continue;
          }
          this.placer.set(
            mesh,
            index,
            prop,
            propGround(island, prop),
            this.fauna[prop.type]
              ? NO_BIOME
              : island.biomeIndexAt(prop.x, prop.y),
            this.tints[prop.type]
          );
        }
      }
    }
    // The landmarks beyond the range (or in a region not loaded yet) up to the reach
    const reach2 = this.landmarkReach * this.landmarkReach;
    for (const landmark of this.landmarks) {
      const dx = landmark.x - x;
      const dy = landmark.y - y;
      const d2 = dx * dx + dy * dy;
      const loaded = landmarkLoaded(island, landmark);
      // (afar: in its poorer model, if it has one; near, in its variant's own)
      const slot = this.slotOf(
        landmark,
        names[landmark.type],
        propSlot(landmark.type, types, d2, this.farFrom[landmark.type])
      );
      const mesh = this.meshes[slot];
      if (
        !mesh ||
        d2 > reach2 ||
        (loaded &&
          d2 <=
            Math.min(
              this.ranges2[landmark.type],
              this.variantRanges2[slot] ?? Infinity
            )) ||
        counts[slot] >= MAX_PER_TYPE ||
        this.hides(landmark, slot)
      ) {
        continue;
      }
      const index = counts[slot]++;
      if (index >= mesh.instanceMatrix.count) {
        continue;
      }
      this.placer.set(
        mesh,
        index,
        landmark,
        landmarkGround(island, landmark, loaded),
        landmark.biome,
        this.tints[landmark.type]
      );
    }
    // More props of a type than its mesh holds: grown, all placed again
    let grown = false;
    this.meshes.forEach((mesh, type) => {
      if (mesh && counts[type] > mesh.instanceMatrix.count) {
        this.meshes[type] = this.materials.resize(
          mesh,
          propCapacity(counts[type])
        );
        grown = true;
      }
    });
    if (grown) {
      this.update(x, y, true);
      return;
    }
    this.meshes.forEach((mesh, type) => {
      if (mesh) {
        PropPlacer.commit(mesh, counts[type]);
      }
    });
    this.far?.place(x, y, this.hider);
  }

  /**
   * Runs `compile` (the renderer compiling the scene's shaders) with every type's mesh
   * shown: their programs ready before a type first comes near (no hitch on the way)
   */
  compileAll(compile: () => void) {
    const meshes = this.meshes.filter((mesh) => mesh !== null);
    for (const mesh of meshes) {
      mesh.visible = true;
    }
    compile();
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0;
    }
  }

  /**
   * Its meshes by kind (the debug's measures: hubDebug.perfSweep): the animals, the
   * props' own models, their poorer models afar
   */
  perfMeshes(): {
    fauna: InstancedMesh[];
    near: InstancedMesh[];
    far: InstancedMesh[];
  } {
    const types = this.island.info.propTypes.length;
    const typeOf: number[] = [];
    const farSlots = new Set<number>();
    for (let k = 0; k < types; k++) {
      typeOf[k] = k;
      typeOf[types + k] = k;
      farSlots.add(types + k);
    }
    this.variants.forEach((slots, k) => {
      for (const slot of slots?.values() ?? []) {
        typeOf[slot] = k;
      }
    });
    this.farVariants.forEach((slots, k) => {
      for (const slot of slots?.values() ?? []) {
        typeOf[slot] = k;
        farSlots.add(slot);
      }
    });
    const result = {
      fauna: [] as InstancedMesh[],
      near: [] as InstancedMesh[],
      far: [] as InstancedMesh[],
    };
    this.meshes.forEach((mesh, slot) => {
      if (!mesh) {
        return;
      }
      if (this.fauna[typeOf[slot] ?? -1]) {
        result.fauna.push(mesh);
      } else if (farSlots.has(slot)) {
        result.far.push(mesh);
      } else {
        result.near.push(mesh);
      }
    });
    return result;
  }

  /** Placed again at the next update (new regions loaded) */
  invalidate() {
    this.placedAt = null;
  }

  dispose() {
    this.island.solidHeight = null;
    for (const mesh of this.meshes) {
      mesh?.geometry.dispose();
      mesh?.removeFromParent();
      mesh?.dispose();
    }
    this.materials.dispose();
  }
}

// ---- The tunnel under Frost Peak's pass (tunnels.py) ----

const TUNNEL_STONE = "#9d968a";
const TUNNEL_STONE_DARK = "#7a746b";
const TUNNEL_STONE_LIGHT = "#bdb5a5";
const TUNNEL_WALL = "#8f8b84";
const TUNNEL_VAULT = "#77736d";
const TUNNEL_RIB = "#5f5b56";
const TUNNEL_ASPHALT = "#4c4c52";
const TUNNEL_KERB = "#a9a59c";
const TUNNEL_LINE = "#e6dfc4";
const TUNNEL_LAMP = "#ffe6a0";
/**
 * The tube's shape (model units): its lane's floor at 0, its inner walls at ±inner,
 * their outer face at ±outer, the vault springing at `spring`, its crown inside at
 * `crown`, its shell `thick` above it, its facets across
 */
const TUNNEL = {
  inner: 27,
  outer: 30,
  spring: 17,
  crown: 28,
  thick: 3,
  facets: 6,
} as const;

/** The vault's arch at y: from one side's springing over to the other, `grow` out */
function tunnelArch(y: number, grow = 0): Vec[] {
  const { inner, spring, crown, facets } = TUNNEL;
  return Array.from({ length: facets + 1 }, (_, i): Vec => {
    const a = (i / facets) * Math.PI;
    return [
      Math.cos(a) * (inner + grow),
      y,
      spring + Math.sin(a) * (crown - spring + grow),
    ];
  });
}

/** A tunnel's colours */
interface TunnelLook {
  stone: string;
  stoneDark: string;
  stoneLight: string;
  wall: string;
  vault: string;
  rib: string;
  asphalt: string;
  kerb: string;
  line: string;
  lamp: string;
}

/** The pass's masonry */
const TUNNEL_LOOK: TunnelLook = {
  stone: TUNNEL_STONE,
  stoneDark: TUNNEL_STONE_DARK,
  stoneLight: TUNNEL_STONE_LIGHT,
  wall: TUNNEL_WALL,
  vault: TUNNEL_VAULT,
  rib: TUNNEL_RIB,
  asphalt: TUNNEL_ASPHALT,
  kerb: TUNNEL_KERB,
  line: TUNNEL_LINE,
  lamp: TUNNEL_LAMP,
};

/** The underworld's green fire (Valhalla's crater: its gate, its runes, its braziers) */
export const HEL_GLOW = "#5dffb0";
const HEL_FLAME_CORE = "#d6ffe6";
const HEL_EMBER = "#1f7a52";
const HEL_BONE = "#cfc8b4";
/** The tunnel of the underworld: dark rock, its floor bare, its lights green */
const HEL_LOOK: TunnelLook = {
  stone: "#3a3c47",
  stoneDark: "#25262e",
  stoneLight: "#51545f",
  wall: "#2c2d35",
  vault: "#1c1d23",
  rib: "#141519",
  asphalt: "#26272e",
  kerb: "#34363f",
  line: "#2c2d35",
  lamp: HEL_GLOW,
};

/**
 * A section of the tunnel's tube along y (32 long; the sections laid end to end,
 * stretched to fit): its floor (asphalt, its centre line dashed, a kerb along each
 * wall), its walls of stone, a vault of six facets and its outer shell, a rib round
 * it at one end. The kart drives on its floor between the walls (hub-tunnels.ts)
 */
function tunnelSection(b: LowPolyBuilder, look: TunnelLook) {
  const { inner, outer, spring, thick, facets } = TUNNEL;
  const half = 16;
  b.box([0, 0, -4], outer * 2, half * 2, 4, 0, look.asphalt);
  for (const y of [-8, 8]) {
    b.box([0, y, 0], 0.8, 8, 0.05, 0, look.line);
  }
  for (const x of [-1, 1]) {
    b.box([x * (inner - 3), 0, 0], 6, half * 2, 1, 0, look.kerb);
    b.box([x * (inner + 1.5), 0, 0], 3, half * 2, spring, 0, look.wall);
    b.box([x * (inner - 0.05), 0, 2.5], 0.1, half * 2, 0.5, 0, look.rib);
  }
  // The vault (inside, its outer shell), a rib at its -y end
  const front = tunnelArch(half);
  const back = tunnelArch(-half);
  const shellFront = tunnelArch(half, thick);
  const shellBack = tunnelArch(-half, thick);
  for (let i = 0; i < facets; i++) {
    quad(
      b,
      back[i],
      back[i + 1],
      front[i + 1],
      front[i],
      look.vault,
      false,
      true
    );
    quad(
      b,
      shellBack[i],
      shellBack[i + 1],
      shellFront[i + 1],
      shellFront[i],
      look.stoneDark
    );
  }
  const rib = tunnelArch(-half + 1, -0.4);
  for (let i = 0; i < facets; i++) {
    b.prism(rib[i], rib[i + 1], 0.9, 0.9, 4, look.rib);
  }
}

/**
 * A tunnel's section: the pass's masonry tube, or (bit 2) the tunnel of the underworld
 * into Valhalla's crater (valhalla_gate.py: dark rock, no line on its floor); its
 * lamps (bit 1: every other section of the pass's, of Gorge rouage's): one under the
 * crown, one on each wall, glowing; Gorge rouage's floor (bit 8: setts, as its
 * track's) and its dark lining (bit 16: sooty brick); the underworld's lights (bit 4: every other section of its own): a
 * green rune glowing on each wall, a faint green ember under the crown
 */
function tunnelSectionParts(b: LowPolyBuilder, part: PropPart) {
  const { inner, crown } = TUNNEL;
  part(2, 0, 0, () => tunnelSection(b, TUNNEL_LOOK));
  part(2, 1, 0, () => tunnelSection(b, HEL_LOOK));
  part(1, 1, 0, () => {
    const look = TUNNEL_LOOK;
    b.box([0, 0, crown - 1.4], 1, 1, 1.4, 0, look.rib);
    glowBox(b, [0, 0, crown - 2.6], 2.4, 7, 1.2, look.lamp);
    for (const x of [-1, 1]) {
      glowBox(b, [x * (inner - 0.35), 0, 12], 0.7, 3.4, 1.6, look.lamp);
    }
  });
  // (Gorge rouage's: setts over the floor, a joint across them; in the tube's
  // shade)
  part(8, 1, 0, () => {
    b.box([0, 0, 0], inner * 2 - 12, 32, 0.16, 0, GORGE_SOOT.sett);
    for (const y of [-10.6, 0, 10.6]) {
      b.box([0, y, 0], inner * 2 - 12, 0.7, 0.2, 0, GORGE_SOOT.joint);
    }
  });
  // (Gorge rouage's lining, bit 16: sooty brick over the walls and the vault, the
  // kerbs dark, a brass rib: a dark tube at noon, its lanterns the only light)
  part(16, 1, 0, () => {
    const half = 16;
    const { spring, facets } = TUNNEL;
    const front = tunnelArch(half, -0.3);
    const back = tunnelArch(-half, -0.3);
    for (let i = 0; i < facets; i++) {
      quad(
        b,
        back[i],
        back[i + 1],
        front[i + 1],
        front[i],
        GORGE_SOOT.vault,
        false,
        true
      );
    }
    for (const x of [-1, 1]) {
      const at = x * (inner - 0.3);
      quad(
        b,
        [at, -half, 1.02],
        [at, half, 1.02],
        [at, half, spring],
        [at, -half, spring],
        GORGE_SOOT.wall,
        false,
        true
      );
      b.box([x * (inner - 3), 0, 1], 6.1, half * 2, 0.04, 0, GORGE_SOOT.kerb);
    }
    const rib = tunnelArch(half - 1, -0.7);
    for (let i = 0; i < facets; i++) {
      b.prism(rib[i], rib[i + 1], 0.7, 0.7, 4, GORGE_SOOT.rib);
    }
  });
  part(4, 1, 0, () => {
    glowBox(b, [0, 0, crown - 1.6], 1.2, 2.4, 0.6, HEL_LOOK.lamp);
    for (const x of [-1, 1]) {
      // (a rune on the wall: a stave and two strokes, glowing)
      const at = x * (inner - 0.3);
      glowBox(b, [at, 0, 7], 0.5, 0.7, 9, HEL_LOOK.lamp);
      glowBox(b, [at, 2.2, 12.5], 0.5, 4, 0.7, HEL_LOOK.lamp);
      glowBox(b, [at, -2.2, 9.5], 0.5, 4, 0.7, HEL_LOOK.lamp);
    }
  });
}

/**
 * A tunnel's portal, its front (+y) out of the mountain, the tube going in along -y:
 * a stone headwall round the arched mouth (its voussoirs, a keystone, a cornice, two
 * lanterns), a masonry block behind it round the tube's first stretch under a hood
 * (the ground's facets there left out, tunnels.py), two wing walls stepping down along
 * the approach and an apron of asphalt in front. The wings stop the kart
 * (SOLID_PROPS); the mouth lets it in
 */
function tunnelPortal(b: LowPolyBuilder, look: TunnelLook) {
  const { inner, outer, spring, crown, facets } = TUNNEL;
  const wide = 50;
  const top = 40;
  const back = -21.5;
  // The headwall and the block behind it: its sides beside the tube, the spandrels
  // over the arch in front and at the back, the hood over it
  for (const x of [-1, 1]) {
    b.box(
      [(x * (outer + wide)) / 2, (back + 0.5) / 2, 0],
      wide - outer,
      0.5 - back,
      top,
      0,
      look.stone
    );
    b.box(
      [(x * (inner + outer)) / 2, 0.25, 0],
      outer - inner,
      0.5,
      spring,
      0,
      look.stone
    );
  }
  for (const y of [0.5, back]) {
    const color = y > 0 ? look.stone : look.stoneDark;
    const arch = tunnelArch(y);
    for (let i = 0; i < facets; i++) {
      quad(
        b,
        arch[i],
        arch[i + 1],
        [arch[i + 1][0], y, top],
        [arch[i][0], y, top],
        color,
        false,
        true
      );
    }
    for (const x of [-1, 1]) {
      quad(
        b,
        [x * inner, y, spring],
        [x * outer, y, spring],
        [x * outer, y, top],
        [x * inner, y, top],
        color,
        false,
        true
      );
    }
  }
  b.box([0, back / 2, top], wide * 2, 1 - back, 3, 0, look.stoneDark);
  b.box([0, 1, top], wide * 2 + 2, 3, 3.6, 0, look.stoneLight);
  // The voussoirs round the mouth, the keystone
  const ring = tunnelArch(0.9, 1.6);
  for (let i = 0; i < facets; i++) {
    b.prism(
      ring[i],
      ring[i + 1],
      1.7,
      1.7,
      4,
      i % 2 ? look.stoneLight : look.stone
    );
  }
  b.box([0, 1, crown + 0.6], 4, 2.4, 5, 0, look.stoneLight);
  // A plaque over the keystone, two lanterns either side of the mouth
  b.box([0, 0.7, crown + 6.4], 16, 0.6, 3.2, 0, look.rib);
  for (const x of [-1, 1]) {
    b.box([x * (outer + 3), 1.1, spring + 4], 0.8, 1.2, 3, 0, look.rib);
    glowBox(b, [x * (outer + 3), 2, spring + 1.6], 1.8, 1.8, 2.6, look.lamp);
  }
  // The wing walls along the approach, stepping down, their coping
  for (const x of [-1, 1]) {
    for (const [y, z] of [
      [4.5, 30],
      [13.5, 18],
    ]) {
      b.box(
        [(x * (inner + wide)) / 2, y, -6],
        wide - inner,
        9,
        z + 6,
        0,
        look.stone
      );
      b.box(
        [(x * (inner + wide)) / 2, y, z],
        wide - inner + 1,
        9.4,
        1.4,
        0,
        look.stoneLight
      );
    }
  }
  // The apron (over the strip of ground left out in front of the mouth), its kerbs
  b.box([0, 9, -4], inner * 2, 18, 4, 0, look.asphalt);
  for (const x of [-1, 1]) {
    b.box([x * (inner - 3), 9, 0], 6, 18, 1, 0, look.kerb);
  }
}

/**
 * The gate of the underworld (a portal's variant 2, over its dark stone): a dragon's
 * head over the keystone, its jaws open on a green glow, horns on the cornice's ends,
 * a skull on each wing wall, runes glowing green either side of the mouth, a brazier
 * burning green on each wing wall's end. Within the portal's own walls
 */
function helGate(b: LowPolyBuilder) {
  const { outer } = TUNNEL;
  const look = HEL_LOOK;
  const top = 43.6;
  // The dragon's head: its neck out of the headwall, its skull, its jaws, its horns
  b.prism([0, -4, top + 1], [0, 3, top + 7], 5, 4.4, 5, look.stone);
  b.prism([0, 3, top + 7], [0, 15, top + 5.5], 5.2, 2.6, 5, look.stoneLight);
  b.prism([0, 4, top + 3.6], [0, 13, top + 0.4], 3.4, 1.6, 4, look.stone);
  glowBox(b, [0, 8, top + 2.9], 3.6, 6, 1.6, look.lamp);
  for (const x of [-1, 1]) {
    b.prism(
      [x * 3, 2, top + 9],
      [x * 8, -5, top + 19],
      1.5,
      0.2,
      4,
      look.stoneLight
    );
    glowBox(b, [x * 2.9, 7.4, top + 7.6], 1.3, 1.6, 1.1, look.lamp);
    for (const y of [7, 10, 13]) {
      b.prism(
        [x * 1.8, y, top + 4.6],
        [x * 1.8, y + 0.3, top + 2.8],
        0.5,
        0.05,
        3,
        HEL_BONE
      );
    }
    // (the cornice's horns, the wing walls' skulls)
    b.prism(
      [x * 46, 0, top],
      [x * 53, 2, top + 14],
      2.4,
      0.3,
      4,
      look.stoneLight
    );
    b.blob([x * 38.5, 6, 33.6], 2.6, 2.6, HEL_BONE, 0.2);
    b.box([x * 38.5, 7.6, 31.4], 2.6, 1.4, 1.6, 0, HEL_BONE);
    // (the runes either side of the mouth, on the headwall's face)
    for (const [k, z] of [8, 17, 26].entries()) {
      const at = x * (outer + 8);
      runeStroke(b, 0.56, [at, z], [at, z + 6], 0.7, look.lamp);
      runeStroke(
        b,
        0.56,
        [at, z + (k % 2 ? 2 : 4)],
        [at + x * 2.6, z + (k % 2 ? 4.6 : 1.4)],
        0.6,
        look.lamp
      );
      runeStroke(b, 0.56, [at, z + 6], [at - x * 2.2, z + 3.8], 0.6, look.lamp);
    }
    // (the braziers on the wing walls' ends)
    drum(b, x * 38.5, 14, 19.4, 21.6, 2, 3.4, 6, look.rib);
    drum(b, x * 38.5, 14, 21.3, 21.7, 3, 3, 6, HEL_EMBER, HEL_EMBER, true);
    flame(b, x * 38.5, 14, 21.6, 2.2, 8, look.lamp);
    flame(b, x * 38.5 + 0.4, 14.2, 21.6, 1.3, 5.4, HEL_FLAME_CORE);
    flame(b, x * 38.5 - 1.4, 13.2, 21.6, 0.9, 3.6, look.lamp);
  }
}

/** Gorge rouage's setts (its track's decal, tools/hub/gorge_track.py), its brass */
const GORGE_SETT = "#7b7062";
const GORGE_SETT_DARK = "#5c544a";
/**
 * Gorge rouage's tunnel's inside (a section's bits 8 and 16): its setts in the
 * tube's shade, its lining of sooty brick, its kerbs, a rib of dull brass. Dark at
 * noon, as Valhalla's tunnels (the hub has no shadow: a tube is as dark as it is
 * painted)
 */
const GORGE_SOOT = {
  sett: "#4d463e",
  joint: "#38322c",
  wall: "#3b332e",
  vault: "#272220",
  kerb: "#463e37",
  rib: "#7d5f28",
} as const;
const GORGE_BRASS = "#b8903c";
/** A chevron board's red (the track's kerbs') */
const GORGE_CHEVRON = "#c4382e";
const GORGE_BRASS_DARK = "#8a6a2a";
/**
 * The gear round a portal's mouth (Gorge rouage's tunnel, its west portal: variant
 * bit 16): a great toothed crown standing on the ground before the headwall, its
 * rim of brass, its teeth of stone and brass in turn, an inner ring round the
 * voussoirs; flat against the headwall (within the portal's own depth)
 */
const GEAR = { z: 11, rim: 34, tooth: 41, teeth: 18, y: 2.6 } as const;

function gearCrown(b: LowPolyBuilder) {
  const { z, rim, tooth, teeth, y } = GEAR;
  const at = (angle: number, radius: number): Vec => [
    Math.cos(angle) * radius,
    y,
    z + Math.sin(angle) * radius,
  ];
  // (from the ground on one side over the mouth to the ground on the other)
  const from = -Math.asin(z / rim);
  const span = Math.PI - 2 * from;
  const steps = teeth * 2;
  for (let k = 0; k < steps; k++) {
    const a0 = from + (span * k) / steps;
    const a1 = from + (span * (k + 1)) / steps;
    b.prism(at(a0, rim), at(a1, rim), 3.2, 3.2, 4, GORGE_BRASS);
    b.prism(
      at(a0, rim - 4.4),
      at(a1, rim - 4.4),
      1.3,
      1.3,
      4,
      GORGE_BRASS_DARK
    );
    if (k % 2 === 0) {
      const mid = (a0 + a1) / 2;
      b.prism(
        at(mid, rim + 1.5),
        at(mid, tooth),
        3.6,
        2.4,
        4,
        k % 4 === 0 ? TUNNEL_STONE_LIGHT : GORGE_BRASS
      );
    }
  }
  // (its hub's bolts either side of the keystone's plaque)
  for (const x of [-1, 1]) {
    b.prism(
      [x * 12, y, 37.4],
      [x * 12, y + 1.4, 37.4],
      1.5,
      1.5,
      6,
      GORGE_BRASS
    );
  }
}

/**
 * A tunnel's portal: the pass's masonry, or (bit 2) the gate of the underworld; Gorge
 * rouage's (bit 8: setts on its apron; bit 16: the gear round its mouth)
 */
function tunnelParts(b: LowPolyBuilder, part: PropPart) {
  part(2, 0, 0, () => tunnelPortal(b, TUNNEL_LOOK));
  part(2, 1, 0, () => {
    tunnelPortal(b, HEL_LOOK);
    helGate(b);
  });
  part(8, 1, 0, () => {
    b.box([0, 9, 0], TUNNEL.inner * 2 - 12, 18, 0.16, 0, GORGE_SETT);
    b.box([0, 17.6, 0], TUNNEL.inner * 2 - 12, 0.8, 0.2, 0, GORGE_SETT_DARK);
  });
  part(16, 1, 0, () => gearCrown(b));
}

// ---- The half tunnels cut in the cliffs over the mountain roads (mountain_roads.py) ----

const CLIFF_ROCK = "#857d72";
const CLIFF_ROCK_DARK = "#6b645b";
const CLIFF_ROCK_LIGHT = "#9a9287";
const CLIFF_CUT = "#a29a8d";
const CLIFF_CUT_DARK = "#8b8377";
const CLIFF_IRON = "#3a3836";
const CLIFF_GLASS = "#ffd98a";
/**
 * The half tunnel across the road (model units, the road along y, its centre at 0):
 * the rock's cut face (the back wall, uphill) at `back`, the arcade's pillars
 * (downhill) at `front`, the vault's lip over them at `lip`; a segment of the vault
 * and a bay of the arcade `half` × 2 long (as island.ts CLIFF_GALLERY_WALLS)
 */
const CLIFF = { back: -21.5, front: 22.2, lip: 23.6, half: 12 } as const;
/** The vault's cut face, from the back wall's foot up over the road to its lip (x, z) */
const CLIFF_INSIDE: readonly [number, number][] = [
  [-21.5, -8],
  [-21.5, 4],
  [-20.6, 10],
  [-18.4, 15],
  [-14, 19.2],
  [-7, 22],
  [2, 23.4],
  [14, CLIFF.lip],
  [25, CLIFF.lip],
];
/**
 * The rock over it, from its lip back up the slope and down into it (x, z): the kart
 * drives on it (hub-platforms.ts PLATFORM_PROPS: its ridge)
 */
const CLIFF_OUTSIDE: readonly [number, number][] = [
  [25, CLIFF.lip],
  ...(PLATFORM_PROPS["cliffgallery"][1][0] as PlatformRidge).ridge.top,
];

/**
 * The half tunnel's pieces (mountain_roads.py lay_half_tunnels), a bit of the variant
 * each, the road along y, the void on +x:
 * - 1: a segment of its vault (24 long; the segments overlapping, one every 8): the
 *   rock's cut face rising from the road's uphill edge and curving over it into the
 *   overhang, its lip over the arcade, the rough rock above going back up into the
 *   slope;
 * - 8 (with 1): a lantern on its back wall, glowing (brighter at night);
 * - 2: a pillar of the arcade on the downhill edge, its plinth carried far down the
 *   cliff, a low wall along the bay, a half arch to each side (a quarter ellipse of
 *   voussoirs, CLIFF_ARCH) up to its crown at mid-bay, under the lip;
 * - 4, 16: a head, its opening toward +y (4) or -y (16): the rock's face round the
 *   opening, a masonry arch ring, a big pier and its half arch into the first bay, a
 *   glowing lantern.
 * The kart drives under it; its back wall and arcade stop it (SOLID_VARIANTS). Every
 * piece leans with the road and sits on its smoothed profile (island.ts
 * SLOPED_PROPS, the grade and lift in its hue over its variant's bits)
 */
function cliffGalleryParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => cliffVault(b));
  part(8, 1, 0, () => cliffLantern(b, 0));
  part(2, 1, 0, () => cliffPillar(b));
  part(4, 1, 0, () => cliffHead(b, 1));
  part(16, 1, 0, () => cliffHead(b, -1));
}

/** The vault's profile drawn along y from -half to half, its faces' colors by turns */
function cliffProfile(
  b: LowPolyBuilder,
  profile: readonly [number, number][],
  half: number,
  colors: readonly string[]
) {
  for (let i = 0; i + 1 < profile.length; i++) {
    const [x0, z0] = profile[i];
    const [x1, z1] = profile[i + 1];
    quad(
      b,
      [x0, -half, z0],
      [x1, -half, z1],
      [x1, half, z1],
      [x0, half, z0],
      colors[i % colors.length],
      false,
      true
    );
  }
}

/** A segment of the half tunnel's vault (see cliffGalleryParts) */
function cliffVault(b: LowPolyBuilder) {
  const { back, half } = CLIFF;
  cliffProfile(b, CLIFF_INSIDE, half, [CLIFF_CUT, CLIFF_CUT_DARK]);
  cliffProfile(b, CLIFF_OUTSIDE, half, [
    CLIFF_ROCK,
    CLIFF_ROCK_LIGHT,
    CLIFF_ROCK_DARK,
  ]);
  // (the gutter at the back wall's foot, a damp band along it)
  b.box([back + 1.3, 0, 0], 2.6, half * 2, 0.5, 0, CLIFF_ROCK_DARK);
  b.box([back + 0.05, 0, 5.5], 0.1, half * 2, 0.8, 0, CLIFF_ROCK_DARK);
  // (the rough rock on top)
  b.blob([-6, -3, 38.5], 8, 3.5, CLIFF_ROCK, 0.3);
  b.blob([-30, 4, 40], 8, 5, CLIFF_ROCK_DARK, 0.3);
  // (the rock's foot under it, from the back wall into the slope: its solid, island.ts
  // CLIFF_GALLERY_WALLS)
  b.box(
    [(back - 48.3) / 2, 0, -8],
    47.7 + back,
    half * 2,
    12,
    0,
    CLIFF_ROCK_DARK
  );
}

/** A lantern on the back wall, at y, its glass glowing (brighter at night) */
function cliffLantern(b: LowPolyBuilder, y: number) {
  const x = CLIFF.back + 2.3;
  b.box([CLIFF.back + 1, y, 13.4], 2.4, 0.6, 0.6, 0, CLIFF_IRON);
  b.box([x, y, 10.1], 2, 2, 0.5, 0, CLIFF_IRON);
  b.box([x, y, 12.6], 2, 2, 0.8, 0, CLIFF_IRON);
  glowBox(b, [x, y, 10.6], 1.5, 1.5, 2, CLIFF_GLASS);
}

/**
 * The arcade's arches (model units): springing at `spring` from the capitals (their
 * face `capital` from a pillar's axis), rising `rise` to their crown at mid-bay (an
 * elliptic arc in `steps` voussoirs a half), their ring `ring` thick, a little proud
 * of the spandrel (`proud`) that fills up to the vault's lip
 */
const CLIFF_ARCH = {
  spring: 13.2,
  rise: 7.4,
  ring: 1.5,
  proud: 0.25,
  capital: 2.3,
  steps: 4,
} as const;

/**
 * A half arch of the arcade, from its springing at y0 (a capital's or a pier's face)
 * to its crown at y1 (mid-bay): its soffit, its ring of voussoirs (light and dark by
 * turns) on both faces, the spandrel over it up to the lip
 */
function cliffHalfArch(b: LowPolyBuilder, y0: number, y1: number) {
  const { front, lip } = CLIFF;
  const { spring, rise, ring, proud, steps } = CLIFF_ARCH;
  const [inner, outer] = [front - 1.6, front + 1.6];
  const span = y1 - y0;
  const out = Math.sign(span) * ring;
  // (its intrados and extrados at the k-th joint: the ellipse round (y1, spring))
  const joint = (k: number, grow: number): [number, number] => {
    const t = (k / steps) * (Math.PI / 2);
    return [
      y1 - (span + grow * out) * Math.cos(t),
      spring + (rise + grow * ring) * Math.sin(t),
    ];
  };
  for (let k = 0; k < steps; k++) {
    const [ya, za] = joint(k, 0);
    const [yb, zb] = joint(k + 1, 0);
    const [ea, fa] = joint(k, 1);
    const [eb, fb] = joint(k + 1, 1);
    // (the soffit, under the arch)
    quad(
      b,
      [inner, ya, za],
      [outer, ya, za],
      [outer, yb, zb],
      [inner, yb, zb],
      BRIDGE_STONE_DARK,
      false,
      true
    );
    const voussoir = k % 2 ? BRIDGE_STONE : BRIDGE_STONE_LIGHT;
    for (const [x, ox] of [
      [inner, inner - proud],
      [outer, outer + proud],
    ]) {
      quad(
        b,
        [ox, ya, za],
        [ox, yb, zb],
        [ox, eb, fb],
        [ox, ea, fa],
        voussoir,
        false,
        true
      );
      // (the spandrel from the ring's back up to the lip)
      quad(
        b,
        [x, ea, fa],
        [x, eb, fb],
        [x, eb, lip],
        [x, ea, lip],
        BRIDGE_STONE,
        false,
        true
      );
    }
  }
}

/** A pillar of the arcade and its two half arches (see cliffGalleryParts) */
function cliffPillar(b: LowPolyBuilder) {
  const { front, half } = CLIFF;
  const { spring, capital } = CLIFF_ARCH;
  // (the low wall along the bay, its coping)
  b.box([front, 0, -14], 2.4, half * 2, 18.6, 0, BRIDGE_STONE_DARK);
  b.box([front, 0, 4.6], 3, half * 2, 0.8, 0, BRIDGE_STONE_LIGHT);
  // (the pillar on its plinth, its capital under the arches' springing)
  b.box([front, 0, -30], 4.8, 4.8, 31, 0, BRIDGE_STONE_DARK);
  b.box([front, 0, 1], 3.6, 3.6, spring - 2.4, 0, BRIDGE_STONE);
  b.box(
    [front, 0, spring - 1.4],
    capital * 2,
    capital * 2,
    1.4,
    0,
    BRIDGE_STONE_LIGHT
  );
  // (the half arches, from the capital up to the crown at the middle of the bay)
  for (const side of [-1, 1]) {
    cliffHalfArch(b, side * capital, side * half);
  }
}

/**
 * A head of the half tunnel, its opening toward `dir` × y (the vault on the other
 * side): the rock's face round the opening, a masonry arch ring along its cut, a big
 * pier at the arcade's end, a glowing lantern (see cliffGalleryParts)
 */
function cliffHead(b: LowPolyBuilder, dir: number) {
  const { front, lip } = CLIFF;
  // (the rock's face: the profile's outline filled from a point inside the rock)
  const outline = [...CLIFF_INSIDE, ...CLIFF_OUTSIDE.slice(1)];
  const y = 0.4 * dir;
  for (let i = 0; i < outline.length; i++) {
    const [x0, z0] = outline[i];
    const [x1, z1] = outline[(i + 1) % outline.length];
    b.tri([-30, y, 28], [x0, y, z0], [x1, y, z1], CLIFF_ROCK_DARK, true);
  }
  // (the arch ring along the cut, its stones by turns)
  for (let i = 1; i + 1 < CLIFF_INSIDE.length; i++) {
    const [x0, z0] = CLIFF_INSIDE[i];
    const [x1, z1] = CLIFF_INSIDE[i + 1];
    b.prism(
      [x0, 1 * dir, z0],
      [x1, 1 * dir, z1],
      1.7,
      1.7,
      4,
      i % 2 ? BRIDGE_STONE_LIGHT : BRIDGE_STONE
    );
  }
  // (the pier at the arcade's end, its cap under the lip; a stone over the opening)
  b.box([front, -1.5 * dir, -30], 6, 6, 31, 0, BRIDGE_STONE_DARK);
  b.box([front, -1.5 * dir, 1], 5, 5, lip - 1, 0, BRIDGE_STONE);
  b.box([front, -1.5 * dir, lip - 1.8], 6, 6, 1.8, 0, BRIDGE_STONE_LIGHT);
  b.box([6, 1.2 * dir, lip + 1.5], 7, 1.2, 4, 0, BRIDGE_STONE_LIGHT);
  // (the half arch from the pier's face to the crown of the first bay, inside)
  cliffHalfArch(b, -4 * dir, -CLIFF.half * dir);
  // (the rough rock round its top)
  b.blob([-14, 2 * dir, 42], 10, 5, CLIFF_ROCK, 0.3);
  b.blob([-38, 0, 30], 8, 9, CLIFF_ROCK_DARK, 0.3);
  cliffLantern(b, -5 * dir);
}

const GALA_MARBLE = "#f4f1ea";
const GALA_MARBLE_SHADE = "#d9d2c4";
const GALA_STONE = "#e6dcc6";
const GALA_STONE_DARK = "#bdb29c";
const GALA_YEW = "#3a6a33";
const GALA_YEW_LIGHT = "#4c8240";
const GALA_IRON = "#2c2e36";
const GALA_PLANTER = "#2f5e44";
const GALA_ORANGE = "#f39a2a";
const GALA_FLOWERS = ["#d8344a", "#f0a0b8", "#fff2f0"];

/**
 * The gala's French garden round its palace (gala_gardens.py), one piece per variant
 * (the prop's 6th number, a bit each), each within its solid (island.ts
 * SOLID_VARIANTS):
 *
 * - 1: a marble statue on its pedestal (half 2), its front +y: a draped figure, an arm
 *   raised holding a gilded laurel wreath;
 * - 2: a clipped yew cone (radius 2.6 at its foot, ~15 high), a ball on its tip;
 * - 4: an orange tree in its Versailles planter (half 2), its crown clipped round;
 * - 8: a cast-iron lantern post (radius 0.7 at its foot, ~14 high), its lantern
 *   glowing (as the circuit's gold lanterns);
 * - 16: a round pool (radius 8.5), its stone rim, a jet in its middle;
 * - 32: a stone urn on its pedestal (half 1.5), flowers in it
 */
function galaPropParts(b: LowPolyBuilder, part: PropPart) {
  part(1, 1, 0, () => {
    // (the pedestal: its base, die and cornice)
    b.box([0, 0, -0.5], 4, 4, 1.3, 0, GALA_STONE_DARK);
    b.box([0, 0, 0.8], 3.2, 3.2, 3.6, 0, GALA_STONE);
    b.box([0, 0, 4.4], 3.8, 3.8, 0.6, 0, GALA_STONE_DARK);
    // (the figure: its drapery falling to the plinth, its body, its head)
    b.box([0, 0, 5], 2.4, 2.4, 0.5, 0, GALA_MARBLE_SHADE);
    b.prism([0, 0, 5.5], [0, 0.2, 9.4], 1.15, 0.8, 7, GALA_MARBLE);
    b.prism([0, 0.2, 9.4], [0, 0.2, 11.4], 0.85, 0.7, 7, GALA_MARBLE);
    b.blob([0, 0.3, 12.2], 0.6, 0.7, GALA_MARBLE, 0.08);
    // (its arms: one down along its side, one raised, the wreath in its hand)
    b.prism(
      [-0.8, 0.2, 11.1],
      [-1, 0.5, 8.6],
      0.26,
      0.22,
      4,
      GALA_MARBLE_SHADE
    );
    b.prism(
      [0.8, 0.2, 11.1],
      [1.3, 0.7, 13.6],
      0.26,
      0.22,
      4,
      GALA_MARBLE_SHADE
    );
    b.prism([1.3, 0.7, 14], [1.3, 0.7, 14.4], 0.6, 0.6, 6, PALACE_GOLD);
  });
  part(2, 1, 0, () => {
    b.prism([0, 0, -0.5], [0, 0, 1.2], 0.6, 0.5, 5, BARK);
    b.prism([0, 0, 1], [0, 0, 13], 2.6, 0.3, 8, GALA_YEW, GALA_YEW);
    b.prism([0, 0, 4], [0, 0, 12], 2.0, 0.4, 8, GALA_YEW_LIGHT);
    b.blob([0, 0, 13.8], 0.9, 0.9, GALA_YEW, 0.1);
  });
  part(4, 1, 0, () => {
    // (the planter: its white posts and frame, its green panels, its ball finials)
    b.box([0, 0, -0.5], 3.4, 3.4, 4, 0, GALA_PLANTER);
    for (const [x, y] of [
      [-1.75, -1.75],
      [1.75, -1.75],
      [1.75, 1.75],
      [-1.75, 1.75],
    ]) {
      b.box([x, y, -0.5], 0.5, 0.5, 4.2, 0, GALA_MARBLE);
      b.blob([x, y, 4], 0.35, 0.35, GALA_MARBLE, 0.05);
    }
    b.box([0, 0, 3.3], 3.9, 3.9, 0.3, 0, GALA_MARBLE);
    // (its trunk and its clipped round crown, a few oranges on it)
    b.prism([0, 0, 3.5], [0, 0, 8], 0.35, 0.3, 5, BARK);
    b.blob([0, 0, 9.6], 2.9, 2.6, LEAF, 0.08);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      b.blob(
        [Math.cos(a) * 2.6, Math.sin(a) * 2.6, 8.8 + (k % 3) * 0.9],
        0.4,
        0.4,
        GALA_ORANGE,
        0.05
      );
    }
  });
  part(8, 1, 0, () => {
    // (its stone foot, its fluted iron post, a collar)
    drum(b, 0, 0, -0.5, 1, 0.7, 0.6, 6, GALA_STONE_DARK, GALA_STONE);
    b.prism([0, 0, 1], [0, 0, 10.4], 0.28, 0.22, 6, GALA_IRON);
    drum(b, 0, 0, 3.2, 3.6, 0.38, 0.38, 6, PALACE_GOLD);
    // (the lantern: its floor, its glowing glass, its roof and gilded finial)
    drum(b, 0, 0, 10.4, 10.8, 0.75, 0.75, 6, GALA_IRON);
    drum(b, 0, 0, 10.8, 12.6, 0.6, 0.75, 6, LAMP_WARM, LAMP_WARM, true);
    drum(b, 0, 0, 12.6, 13.4, 0.85, 0.15, 6, GALA_IRON);
    b.blob([0, 0, 13.6], 0.25, 0.3, PALACE_GOLD, 0.05);
  });
  part(16, 1, 0, () => {
    // (the rim, the water, the jet and its spray falling back)
    drum(b, 0, 0, -1, 1.3, 8.5, 8.5, 12, GALA_STONE_DARK, GALA_STONE);
    drum(b, 0, 0, 1.3, 1.35, 7.6, 7.6, 12, TOUR_WATER);
    drum(b, 0, 0, 1.35, 2.2, 1.4, 1.1, 8, GALA_STONE);
    b.prism([0, 0, 2.2], [0, 0, 9], 0.35, 0.12, 5, TOUR_SPRAY);
    b.blob([0, 0, 9], 0.8, 0.6, TOUR_SPRAY, 0.2);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      b.prism([0, 0, 8.6], [c * 2.2, s * 2.2, 5.4], 0.12, 0.12, 3, TOUR_SPRAY);
      b.prism(
        [c * 2.2, s * 2.2, 5.4],
        [c * 3, s * 3, 1.4],
        0.12,
        0.1,
        3,
        TOUR_SPRAY
      );
    }
  });
  part(32, 1, 0, () => {
    b.box([0, 0, -0.5], 2.6, 2.6, 0.8, 0, GALA_STONE_DARK);
    b.box([0, 0, 0.3], 2, 2, 3.4, 0, GALA_STONE);
    b.box([0, 0, 3.7], 2.4, 2.4, 0.4, 0, GALA_STONE_DARK);
    drum(b, 0, 0, 4.1, 4.6, 0.5, 0.4, 8, GALA_MARBLE_SHADE);
    drum(b, 0, 0, 4.6, 5.8, 0.6, 1.3, 8, GALA_MARBLE);
    drum(b, 0, 0, 5.8, 6.3, 1.3, 1.45, 8, GALA_MARBLE_SHADE);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      b.blob(
        [Math.cos(a) * 0.7, Math.sin(a) * 0.7, 6.7],
        0.6,
        0.5,
        GALA_FLOWERS[k % GALA_FLOWERS.length],
        0.2
      );
    }
    b.blob([0, 0, 7], 0.8, 0.6, LEAF, 0.2);
  });
}

// ---- Gorge rouage's machinery, stands and paddock (tools/hub/gorge_works.py) ----

const WORKS_WOOD = "#7d5632";
const WORKS_WOOD_DARK = "#54381f";
const WORKS_WOOD_LIGHT = "#a2733f";
const WORKS_CANVAS = "#e6d8b2";
const WORKS_CANVAS_SHADE = "#cdbd92";
const WORKS_CANVAS_RED = "#a84a30";
const WORKS_IRON = "#3d3b3c";
const WORKS_IRON_LIGHT = "#5a5552";
const WORKS_COPPER = "#b0633a";
const WORKS_COPPER_DARK = "#7e452a";
const WORKS_AMBER = "#ffb040";
const WORKS_CROWD = ["#c8553d", "#e8c15a", "#4f7cac", "#e6e0d0", "#6a994e"];

/**
 * The small pieces' bits (`gorgeprop`); a pipe run's section's length (along x)
 */
export const GORGE_PROP = {
  bits: {
    pipe: 1,
    riser: 2,
    lantern: 4,
    tent: 8,
    stores: 16,
    pennants: 32,
    chevrons: 64,
    // (the enriched decor: a pipe hung on the rock, a pipe down a cliff, a valve and
    // its gauge, a steam vent, a boiler, a horizontal steam engine)
    wallpipe: 128,
    drop: 256,
    gauge: 512,
    vent: 1024,
    boiler: 2048,
    piston: 4096,
  },
  pipe: 24,
  /** A pipe hung on the rock: its axis' height (over a kart: no obstacle), its
   * length (along x) */
  wallpipe: { z: 20, length: 72 },
  /** A pipe down a cliff: its top (scaled to the cliff), its foot's valve box's side
   * jet's mouth (y, z) */
  drop: { top: 100, jet: [4.2, 7] },
  /** The gauge's safety valve's mouth, the vent's mouth, the boiler's dome's valve and
   * stack's mouths (x, z), the horizontal engine's stroke's period (s) */
  gaugeTop: 15,
  ventTop: 10.4,
  boiler: { dome: [2, 13.8], stack: [7, 24] },
  piston: { period: 2 },
  /** A bend's chevron board: its posts' half span (along x), its board's bottom, top */
  chevrons: { half: 9, bottom: 5.5, top: 12.5 },
} as const;

/**
 * The machinery's turning parts of the model being built: [first vertex, end, the
 * axis' x and z (along the model's y), its speed] (worksMaterial: rad per s of the
 * hub's clock, a turn a divisor of its wrap; over 50: 100 + rad per unit of the wind's
 * phase, each prop at its own angle)
 */
let turnMarks: [number, number, number, number, number][] = [];

function turning(
  b: LowPolyBuilder,
  x: number,
  z: number,
  speed: number,
  draw: () => void
) {
  const from = b.vertexCount;
  draw();
  turnMarks.push([from, b.vertexCount, x, z, speed]);
}

/** A lantern's amber glass standing on o (sx by sy, sz high): glowing, day and night */
function worksGlow(
  b: LowPolyBuilder,
  o: Vec,
  sx: number,
  sy: number,
  sz: number
) {
  const [x0, x1] = [o[0] - sx / 2, o[0] + sx / 2];
  const [y0, y1] = [o[1] - sy / 2, o[1] + sy / 2];
  const [z0, z1] = [o[2], o[2] + sz];
  const ring: [number, number][] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = ring[k];
    const [cx, cy] = ring[(k + 1) % 4];
    quad(
      b,
      [ax, ay, z0],
      [cx, cy, z0],
      [cx, cy, z1],
      [ax, ay, z1],
      WORKS_AMBER,
      true
    );
  }
  quad(
    b,
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
    WORKS_AMBER,
    true
  );
}

/** A timber or a pipe from p to q, square (4 sides) */
function worksBeam(
  b: LowPolyBuilder,
  p: Vec,
  q: Vec,
  r: number,
  color: string
) {
  b.prism(p, q, r, r, 4, color);
}

/**
 * A pipe from a to c of `sides` faces (8: 45° apart, hardly a line down it), open at
 * its ends (joined to the next length, in the rock or the ground: no lid), the drawn
 * style's (3f)
 */
function gorgeTube(
  b: LowPolyBuilder,
  a: Vec,
  c: Vec,
  r: number,
  color: string,
  sides = 8,
  phase = 0.5
) {
  const axis = new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
  const helper =
    Math.abs(axis.z) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
  const u = new Vector3().crossVectors(axis, helper).normalize();
  const w = new Vector3().crossVectors(axis, u).normalize();
  const ring = (o: Vec): Vec[] =>
    Array.from({ length: sides }, (_, i) => {
      const angle = ((i + phase) / sides) * Math.PI * 2;
      const cos = Math.cos(angle) * r;
      const sin = Math.sin(angle) * r;
      return [
        o[0] + u.x * cos + w.x * sin,
        o[1] + u.y * cos + w.y * sin,
        o[2] + u.z * cos + w.z * sin,
      ];
    });
  const p = ring(a);
  const q = ring(c);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    b.tri(p[i], p[j], q[j], color);
    b.tri(p[i], q[j], q[i], color);
  }
}

/** The paddle wheel: two rims, their spokes, the paddles between them, the hub */
function worksWheel(b: LowPolyBuilder) {
  const { z, radius, half } = GORGE_WORKS.wheel;
  const sides = 12;
  const at = (k: number, r: number, y: number): Vec => {
    const a = (k / sides) * Math.PI * 2;
    return [Math.cos(a) * r, y, z + Math.sin(a) * r];
  };
  for (const y of [-half + 0.8, half - 0.8]) {
    for (let k = 0; k < sides; k++) {
      quad(
        b,
        at(k, radius - 5, y),
        at(k + 1, radius - 5, y),
        at(k + 1, radius, y),
        at(k, radius, y),
        k % 2 ? WORKS_WOOD : WORKS_WOOD_LIGHT,
        false,
        true
      );
      if (k % 2 === 0) {
        quad(
          b,
          at(k - 0.2, 2, y),
          at(k + 0.2, 2, y),
          at(k + 0.07, radius - 4.8, y),
          at(k - 0.07, radius - 4.8, y),
          WORKS_WOOD_DARK,
          false,
          true
        );
      }
    }
  }
  for (let k = 0; k < sides; k++) {
    quad(
      b,
      at(k + 0.5, radius - 6, -half),
      at(k + 0.5, radius - 6, half),
      at(k + 0.5, radius + 2, half),
      at(k + 0.5, radius + 2, -half),
      k % 3 ? WORKS_WOOD_LIGHT : GORGE_BRASS,
      false,
      true
    );
  }
  b.prism([0, -half - 1.4, z], [0, half + 1.4, z], 2.4, 2.4, 6, GORGE_BRASS);
}

/** The wheel's two A-frames and its axle's bearings */
function worksWheelFrame(b: LowPolyBuilder) {
  const { z, half, feet } = GORGE_WORKS.wheel;
  for (const y of [-half - 2.5, half + 2.5]) {
    for (const x of [-feet, feet]) {
      worksBeam(b, [x, y, -5], [0, y, z + 2], 1.1, WORKS_WOOD_DARK);
    }
    worksBeam(b, [-feet * 0.62, y, 8], [feet * 0.62, y, 8], 0.8, WORKS_WOOD);
    b.box([0, y, z - 1.6], 4, 1.6, 3.2, 0, WORKS_IRON);
  }
}

/** The frame over the wheel carrying the shortcut's planks: posts, a cap, braces */
function worksWheelHead(b: LowPolyBuilder) {
  const { z, half } = GORGE_WORKS.wheel;
  const top = GORGE_WORKS.head;
  for (const y of [-half - 2.5, half + 2.5]) {
    worksBeam(b, [0, y, z + 2], [0, y, top - 2], 1.1, WORKS_WOOD_DARK);
    for (const x of [-10, 10]) {
      worksBeam(b, [0, y, top - 16], [x, y * 0.4, top - 2.4], 0.7, WORKS_WOOD);
    }
  }
  b.box([0, 0, top - 4], 2, half * 2 + 7, 2, 0, WORKS_WOOD_DARK);
  b.box([0, 0, top - 2], 33, 2.4, 2, 0, WORKS_WOOD);
  // (two lantern posts either side of the planks, standing over them: the shortcut's
  // gate, seen from the lacets; just off the planks' edges)
  for (const x of [-15.4, 15.4]) {
    worksBeam(b, [x, 0, top - 2], [x, 0, top + 30], 0.7, WORKS_WOOD_DARK);
    worksGlow(b, [x, 0, top + 30], 2.2, 2.2, 2.8);
    b.pyramid([x, 0, top + 32.8], 3.2, 1.4, 0, WORKS_IRON);
  }
  worksGlow(b, [0, 0, top - 5.6], 1.6, 1.6, 1.6);
}

/** The propeller's mast: four leaning legs, two girts, the nacelle, its tail vane */
function worksMast(b: LowPolyBuilder) {
  const z = GORGE_WORKS.propeller.z;
  for (const [sx, sy] of [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ]) {
    worksBeam(
      b,
      [sx * 5, sy * 5, -2],
      [sx * 1.4, sy * 1.4, z - 2],
      0.8,
      WORKS_WOOD_DARK
    );
  }
  for (const [level, colour] of [
    [11, WORKS_WOOD],
    [24, WORKS_WOOD_LIGHT],
  ] as const) {
    const r = 5 - (3.6 * (level + 2)) / z;
    for (const s of [-1, 1]) {
      worksBeam(b, [-r, s * r, level], [r, s * r, level], 0.5, colour);
      worksBeam(b, [s * r, -r, level], [s * r, r, level], 0.5, colour);
    }
  }
  b.box([0, 0.5, z - 2.2], 3.6, 8, 4.4, 0, GORGE_BRASS_DARK);
  b.box([0, 0.5, z + 2.2], 4.2, 8.6, 0.6, 0, WORKS_COPPER);
  // (the tail vane, behind)
  b.tri(
    [0, -3.5, z],
    [0, -12, z + 4.5],
    [0, -12, z - 4.5],
    WORKS_CANVAS_RED,
    true
  );
  worksGlow(b, [0, 2.6, z - 4.4], 1.4, 1.4, 1.4);
}

/** The propeller: a brass hub, four blades of canvas on their spars, facing +y */
function worksPropeller(b: LowPolyBuilder) {
  const { z, radius } = GORGE_WORKS.propeller;
  b.prism([0, 4.5, z], [0, 7.6, z], 1.5, 0.9, 6, GORGE_BRASS);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (along: number, across: number, y: number): Vec => [
      c * along - s * across,
      y,
      z + s * along + c * across,
    ];
    quad(
      b,
      at(0, -0.4, 6.4),
      at(radius, -0.4, 6.4),
      at(radius, 0.4, 6.4),
      at(0, 0.4, 6.4),
      WORKS_WOOD_DARK,
      false,
      true
    );
    // (the canvas: wider at its tip, twisted a little off the spar)
    quad(
      b,
      at(3.4, 0.4, 6.3),
      at(radius, 0.4, 6.3),
      at(radius, 5.6, 5.4),
      at(4, 2.4, 5.9),
      k % 2 ? WORKS_CANVAS : WORKS_CANVAS_SHADE,
      false,
      true
    );
  }
}

/**
 * The tower: a stone base, a brass tank, its clock's stage over it (worksClock), its
 * stack going up through the stage's copper roof, lit windows
 */
function worksTower(b: LowPolyBuilder) {
  const { clock } = GORGE_WORKS;
  column(b, -4, 18, 9.4, 8.2, 8, TUNNEL_STONE, TUNNEL_STONE_DARK);
  column(b, 18, 19.4, 10.4, 10.4, 8, WORKS_WOOD_DARK, WORKS_WOOD);
  column(b, 19.4, 40, 7.4, 7.4, 8, GORGE_BRASS);
  for (const z of [24, 34]) {
    column(b, z, z + 1.2, 7.8, 7.8, 8, GORGE_BRASS_DARK);
  }
  column(b, 39.4, 41.4, 8.6, 8.6, 8, WORKS_COPPER_DARK);
  // (the belfry's shaft up to the clock: stone, a brass band half way)
  column(b, 41.4, clock.floor, 6, 5.6, 8, TUNNEL_STONE, TUNNEL_STONE_DARK);
  column(b, 49, 50.2, 6.3, 6.3, 8, GORGE_BRASS_DARK);
  worksClock(b);
  // (the stack beside it, up through the stage, its dark cap)
  const top = clock.stack - 2.5;
  b.prism([-6.2, -5.2, 19], [-6.2, -5.2, top], 2.1, 1.7, 6, WORKS_IRON_LIGHT);
  b.prism(
    [-6.2, -5.2, top],
    [-6.2, -5.2, clock.stack],
    2.5,
    2.5,
    6,
    WORKS_IRON
  );
  // (the door, the windows lit at night, the lantern over the door)
  const face = 9.4 * Math.cos(Math.PI / 8) - 0.3;
  quad(
    b,
    [-2.2, face, -1],
    [2.2, face, -1],
    [2.2, face - 0.3, 7.5],
    [-2.2, face - 0.3, 7.5],
    WORKS_WOOD_DARK
  );
  worksGlow(b, [0, face + 0.4, 8.6], 1.5, 1.5, 1.7);
  const tank = 7.4 * Math.cos(Math.PI / 8) + 0.2;
  for (const [k, z] of [
    [0, 27],
    [1, 36],
  ]) {
    lamp(b, k, () =>
      quad(
        b,
        [-1.5, tank, z],
        [1.5, tank, z],
        [1.5, tank, z + 4],
        [-1.5, tank, z + 4],
        WINDOW_DARK
      )
    );
    lamp(b, k + 2, () =>
      quad(
        b,
        [tank, 1.5, z],
        [tank, -1.5, z],
        [tank, -1.5, z + 4],
        [tank, 1.5, z + 4],
        WINDOW_DARK
      )
    );
    lamp(b, k + 4, () =>
      quad(
        b,
        [-tank, -1.5, z],
        [-tank, 1.5, z],
        [-tank, 1.5, z + 4],
        [-tank, -1.5, z + 4],
        WINDOW_DARK
      )
    );
  }
  // (a pipe down its side into the ground)
  worksBeam(b, [6.4, -4.6, 30], [9.6, -6.6, 30], 0.9, WORKS_COPPER);
  worksBeam(b, [9.6, -6.6, 30.6], [9.6, -6.6, -3], 0.9, WORKS_COPPER);
}

/**
 * `n` propeller blades round (cx, y, cz), in the model's x–z plane (their axis along
 * y), out to r, a little twisted
 */
function worksBlades(
  b: LowPolyBuilder,
  cx: number,
  y: number,
  cz: number,
  r: number,
  n: number,
  color: string
) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + 0.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (along: number, across: number, dy: number): Vec => [
      cx + c * along - s * across,
      y + dy,
      cz + s * along + c * across,
    ];
    quad(
      b,
      at(0.4, -0.35, 0),
      at(r, -0.7, -0.3),
      at(r, 0.7, 0.3),
      at(0.4, 0.35, 0),
      color,
      false,
      true
    );
  }
}

/**
 * The airship (GORGE_WORKS.airship), its nose along +y, its envelope's axis at z 0:
 * a spindle of pale and ochre canvas gores ringed with brass, a brass nose, four red
 * canvas fins at its tail and a pusher propeller; under it its wooden gondola on its
 * cables, brass portholes on its sides lit softly at night (NIGHT_LIT), an amber
 * lantern at its bow, two propellers on brass outriggers. Its propellers turn
 * (turning); the whole of it goes round its loop in the shader (worksMaterial)
 */
function worksAirship(b: LowPolyBuilder) {
  const { spin } = GORGE_WORKS.airship;
  // The envelope: stations from the nose (+y) to the tail, gores round it
  const stations: [number, number][] = [
    [34, 1.2],
    [30, 5.6],
    [24, 8.4],
    [16, 9.8],
    [6, 10.2],
    [-6, 10],
    [-16, 9],
    [-24, 7],
    [-30, 4.6],
    [-34, 1.4],
  ];
  const sides = 10;
  const ring = (y: number, r: number, k: number): Vec => {
    const a = (k / sides) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  for (let i = 0; i + 1 < stations.length; i++) {
    const [y0, r0] = stations[i];
    const [y1, r1] = stations[i + 1];
    for (let k = 0; k < sides; k++) {
      quad(
        b,
        ring(y0, r0, k),
        ring(y0, r0, k + 1),
        ring(y1, r1, k + 1),
        ring(y1, r1, k),
        k % 2 ? WORKS_CANVAS : WORKS_CANVAS_SHADE
      );
    }
  }
  // (its brass bands round it)
  for (const i of [2, 4, 6]) {
    const [y, r] = stations[i];
    for (let k = 0; k < sides; k++) {
      quad(
        b,
        ring(y + 0.5, r + 0.2, k),
        ring(y + 0.5, r + 0.2, k + 1),
        ring(y - 0.5, r + 0.2, k + 1),
        ring(y - 0.5, r + 0.2, k),
        GORGE_BRASS
      );
    }
  }
  // (its nose, its tail closed)
  for (let k = 0; k < sides; k++) {
    b.tri(ring(34, 1.2, k), ring(34, 1.2, k + 1), [0, 36, 0], GORGE_BRASS);
    b.tri(ring(-34, 1.4, k + 1), ring(-34, 1.4, k), [0, -34.6, 0], GORGE_BRASS);
  }
  // The four fins at its tail, their spars
  for (const [c, s] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ]) {
    const at = (y: number, out: number): Vec => [c * out, y, s * out];
    quad(
      b,
      at(-31, 4),
      at(-21, 7.6),
      at(-27, 13.2),
      at(-33.4, 12.4),
      WORKS_CANVAS_RED,
      false,
      true
    );
    worksBeam(b, at(-21, 7.6), at(-27, 13.2), 0.25, GORGE_BRASS_DARK);
    worksBeam(b, at(-27, 13.2), at(-33.4, 12.4), 0.25, GORGE_BRASS_DARK);
  }
  // (the pusher propeller behind its tail)
  b.prism([0, -34.4, 0], [0, -37.4, 0], 0.7, 0.5, 6, GORGE_BRASS_DARK);
  turning(b, 0, 0, spin, () =>
    worksBlades(b, 0, -37, 0, 5, 4, WORKS_WOOD_DARK)
  );
  // The gondola: a wooden cabin, its floor, its brass rail
  b.box([0, 1, -17.2], 6.4, 20, 4.8, 0, WORKS_WOOD);
  quad(
    b,
    [-3.2, -9, -17.2],
    [3.2, -9, -17.2],
    [3.2, 11, -17.2],
    [-3.2, 11, -17.2],
    WORKS_WOOD_DARK
  );
  b.box([0, 1, -12.6], 7, 20.6, 0.6, 0, GORGE_BRASS);
  b.box([0, 1, -17.6], 6.8, 20.4, 0.6, 0, GORGE_BRASS_DARK);
  // (its cables up to the envelope)
  for (const [x, y] of [
    [-2.8, -7],
    [2.8, -7],
    [-2.8, 9],
    [2.8, 9],
  ]) {
    worksBeam(b, [x, y, -12.2], [x * 1.5, y * 1.15, -8.6], 0.16, WORKS_IRON);
  }
  // (its portholes on both sides, lit softly at night)
  for (const side of [1, -1]) {
    for (const y of [-5.5, -1, 3.5, 8]) {
      const c: Vec = [side * 3.25, y, -14.8];
      worksRing(b, c, side, 0, 1.15, 1.6, 8, GORGE_BRASS);
      moving(b, 0, 0, NIGHT_LIT, () =>
        disc(b, [c[0] + side * 0.02, c[1], c[2]], side, 0, 1.15, 8, WINDOW_DARK)
      );
    }
    // (an outrigger aft, its propeller)
    const hub: Vec = [side * 10.4, -7, -13.4];
    worksBeam(b, [side * 3.2, -5, -15], hub, 0.35, GORGE_BRASS);
    worksBeam(b, [side * 3.2, -9, -13], hub, 0.3, GORGE_BRASS_DARK);
    b.prism(
      [hub[0], -5.6, hub[2]],
      [hub[0], -9.2, hub[2]],
      0.8,
      0.6,
      6,
      GORGE_BRASS
    );
    turning(b, hub[0], hub[2], side * spin, () =>
      worksBlades(b, hub[0], -9, hub[2], 3.8, 3, WORKS_WOOD_DARK)
    );
  }
  // (its lantern at the bow)
  worksBeam(b, [0, 11, -14], [0, 12.6, -14], 0.2, WORKS_IRON);
  worksGlow(b, [0, 12.6, -16.6], 1.7, 1.7, 2);
  b.pyramid([0, 12.6, -14.6], 2.4, 0.9, 0, WORKS_IRON);
  // (and a riding light at the top fin's tip)
  worksGlow(b, [0, -30, 13.3], 1.1, 1.1, 1.2);
}

/** The clock's dial, cream: lit softly at night (NIGHT_LIT), never grained */
const WORKS_DIAL = "#f1e8cc";

/**
 * A flat ring at c, its face turned along (nx, ny) (a unit vector in the ground's
 * plane), from radius r0 to r1, `sides` quads round
 */
function worksRing(
  b: LowPolyBuilder,
  c: Vec,
  nx: number,
  ny: number,
  r0: number,
  r1: number,
  sides: number,
  color: string
) {
  const at = (k: number, r: number): Vec => {
    const a = (k / sides) * Math.PI * 2;
    return [
      c[0] - ny * Math.cos(a) * r,
      c[1] + nx * Math.cos(a) * r,
      c[2] + Math.sin(a) * r,
    ];
  };
  for (let k = 0; k < sides; k++) {
    quad(
      b,
      at(k, r0),
      at(k + 1, r0),
      at(k + 1, r1),
      at(k, r1),
      color,
      false,
      true
    );
  }
}

/**
 * The tower's clock (GORGE_WORKS.clock): a square stone stage over the tank, its brass
 * bands, corners and brackets, its copper roof and finial; on each of its four sides a
 * dial in a brass frame, twelve brass marks (longer at 12, 3, 6 and 9), the hour and
 * the minute hands turned in the shader by the island's hour (worksMaterial: HAND +
 * 2 × the face + 1 for the minutes), the dial lit softly at night (NIGHT_LIT)
 */
function worksClock(b: LowPolyBuilder) {
  const { half, floor, top, z, radius } = GORGE_WORKS.clock;
  const corner = half * Math.SQRT2;
  column(
    b,
    floor,
    top,
    corner,
    corner,
    4,
    TUNNEL_STONE_LIGHT,
    WORKS_COPPER_DARK
  );
  // (its floor under the overhang, seen from below)
  quad(
    b,
    [-half, -half, floor],
    [-half, half, floor],
    [half, half, floor],
    [half, -half, floor],
    TUNNEL_STONE_DARK
  );
  column(b, floor, floor + 1, corner + 0.6, corner + 0.6, 4, GORGE_BRASS_DARK);
  column(b, top - 1, top, corner + 0.8, corner + 0.8, 4, GORGE_BRASS);
  for (const [sx, sy] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    b.prism(
      [sx * (half + 0.1), sy * (half + 0.1), floor + 1],
      [sx * (half + 0.1), sy * (half + 0.1), top - 1],
      0.9,
      0.9,
      4,
      GORGE_BRASS_DARK
    );
  }
  // (its roof, its finial)
  b.pyramid([0, 0, top], (half + 1) * 2, 9.5, 0, WORKS_COPPER);
  b.prism([0, 0, top + 9], [0, 0, top + 14], 0.5, 0.2, 4, WORKS_IRON);
  b.blob([0, 0, top + 10.4], 0.9, 0.9, GORGE_BRASS, 0.05);
  const faces: [number, number][] = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];
  faces.forEach(([nx, ny], face) => {
    // (a bracket under the overhang, the shaft to the stage's floor)
    worksBeam(
      b,
      [nx * 5.4, ny * 5.4, floor - 7],
      [nx * (half - 0.6), ny * (half - 0.6), floor],
      0.5,
      GORGE_BRASS_DARK
    );
    // (u: across the face, as disc's; off: out of the wall)
    const at = (u: number, v: number, off: number): Vec => [
      nx * (half + off) - ny * u,
      ny * (half + off) + nx * u,
      z + v,
    ];
    worksRing(b, at(0, 0, 0.12), nx, ny, radius, radius + 1.1, 16, GORGE_BRASS);
    moving(b, 0, 0, NIGHT_LIT, () =>
      disc(b, at(0, 0, 0.06), nx, ny, radius, 16, WORKS_DIAL)
    );
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const long = k % 3 === 0;
      const [r0, r1, w] = (long ? [0.7, 0.94, 0.06] : [0.81, 0.94, 0.035]).map(
        (k) => k * radius
      );
      const [cu, cv] = [Math.sin(a), Math.cos(a)];
      quad(
        b,
        at(cu * r0 - cv * w, cv * r0 + cu * w, 0.16),
        at(cu * r0 + cv * w, cv * r0 - cu * w, 0.16),
        at(cu * r1 + cv * w, cv * r1 - cu * w, 0.16),
        at(cu * r1 - cv * w, cv * r1 + cu * w, 0.16),
        GORGE_BRASS_DARK,
        false,
        true
      );
    }
    // (the hands at rest pointing up, at 12: the hour's short and wide, the
    // minutes' long and thin, over it; their axis across the face at its centre)
    for (const [minute, length, w, off] of [
      [0, 0.58 * radius, 0.08 * radius, 0.24],
      [1, 0.87 * radius, 0.05 * radius, 0.32],
    ]) {
      moving(b, 0, z, HAND + face * 2 + minute, () => {
        quad(
          b,
          at(-w, -1.3, off),
          at(w, -1.3, off),
          at(w * 0.6, length, off),
          at(-w * 0.6, length, off),
          WORKS_IRON,
          false,
          true
        );
        b.tri(
          at(-w * 1.3, length - 1.1, off),
          at(w * 1.3, length - 1.1, off),
          at(0, length + 0.6, off),
          WORKS_IRON,
          true
        );
      });
    }
    disc(b, at(0, 0, 0.4), nx, ny, 0.7, 6, GORGE_BRASS);
  });
}

/**
 * A gear in the model's x–z plane: its toothed outline (four points a tooth), both
 * faces, its rim, its brass boss; a tooth pointing along `phase` (rad)
 */
function worksGear(
  b: LowPolyBuilder,
  x: number,
  z: number,
  r: number,
  teeth: number,
  phase: number,
  y0: number,
  y1: number,
  color: string,
  dark: string
) {
  const outline: [number, number][] = [];
  const step = (Math.PI * 2) / teeth;
  for (let k = 0; k < teeth; k++) {
    const a = phase + k * step;
    for (const [da, radius] of [
      [-0.3, r - 1.2],
      [-0.17, r + 1.2],
      [0.17, r + 1.2],
      [0.3, r - 1.2],
    ]) {
      outline.push([
        x + Math.cos(a + da * step) * radius,
        z + Math.sin(a + da * step) * radius,
      ]);
    }
  }
  const count = outline.length;
  for (let k = 0; k < count; k++) {
    const [ax, az] = outline[k];
    const [cx, cz] = outline[(k + 1) % count];
    b.tri([x, y1, z], [ax, y1, az], [cx, y1, cz], color, true);
    b.tri([x, y0, z], [cx, y0, cz], [ax, y0, az], dark, true);
    quad(
      b,
      [ax, y0, az],
      [cx, y0, cz],
      [cx, y1, cz],
      [ax, y1, az],
      dark,
      false,
      true
    );
  }
  // (its boss and a ring of four bolts, turning with it)
  b.prism([x, y1, z], [x, y1 + 1, z], r * 0.3, r * 0.22, 6, GORGE_BRASS);
  for (let k = 0; k < 4; k++) {
    const a = phase + (k + 0.5) * (Math.PI / 2);
    b.box(
      [x + Math.cos(a) * r * 0.6, y1, z + Math.sin(a) * r * 0.6 - 0.5],
      1,
      0.6,
      1,
      0,
      GORGE_BRASS_DARK
    );
  }
}

/** The gear block: a stone plinth, an iron housing and its boiler, three great gears */
function worksGearBlock(b: LowPolyBuilder, part: PropPart) {
  const bit = GORGE_WORKS.bits.gears;
  part(bit, 1, 0, () => {
    b.box([0, 0, -4], 34, 11, 7, 0, TUNNEL_STONE_DARK);
    b.box([0, -2.4, 3], 31, 5, 17, 0, WORKS_IRON);
    b.box([0, -2.4, 20], 32, 5.6, 1, 0, WORKS_IRON_LIGHT);
    // (the timber frame holding the top gear's axle)
    worksBeam(b, [5.5, -1, 20], [14.2, -1, 33], 0.9, WORKS_WOOD_DARK);
    worksBeam(b, [16.5, -1, 20], [14.2, -1, 33], 0.9, WORKS_WOOD_DARK);
    // (the boiler lying on the housing, its stack, its gauge lit at night)
    b.prism([-15, -2.4, 24], [-1, -2.4, 24], 3.4, 3.4, 8, WORKS_COPPER);
    b.prism([-12, -2.4, 26], [-12, -2.4, 36], 1.2, 1, 6, WORKS_IRON_LIGHT);
    lamp(b, 1, () =>
      quad(
        b,
        [-9, 0.2, 5.5],
        [-5, 0.2, 5.5],
        [-5, 0.2, 8.5],
        [-9, 0.2, 8.5],
        WINDOW_DARK
      )
    );
    worksGlow(b, [15.4, 0.6, 3], 1.4, 1.4, 1.6);
    // (the axles)
    for (const gear of GORGE_WORKS.gears) {
      b.prism(
        [gear.x, -0.2, gear.z],
        [gear.x, 0.9, gear.z],
        1.3,
        1.3,
        6,
        WORKS_IRON_LIGHT
      );
    }
  });
  // (each gear meshing with the one before: a tooth of the first towards the second,
  // a gap of the second there, and so on)
  const gears = GORGE_WORKS.gears;
  let phase = Math.atan2(gears[1].z - gears[0].z, gears[1].x - gears[0].x);
  gears.forEach((gear, k) => {
    if (k > 0) {
      // (where they touch, this one's teeth half a pitch from the other's, its
      // pattern running the other way round)
      const from = gears[k - 1];
      const way = Math.atan2(gear.z - from.z, gear.x - from.x);
      const before = (way - phase) / ((Math.PI * 2) / from.teeth);
      phase = way + Math.PI - ((Math.PI * 2) / gear.teeth) * (0.5 - before);
    }
    const spin = phase;
    part(bit, 1, 0, () =>
      turning(b, gear.x, gear.z, (Math.PI * 2) / gear.turn, () =>
        worksGear(
          b,
          gear.x,
          gear.z,
          gear.r,
          gear.teeth,
          spin,
          1,
          3,
          k === 1 ? WORKS_COPPER : GORGE_BRASS,
          k === 1 ? WORKS_COPPER_DARK : GORGE_BRASS_DARK
        )
      )
    );
  });
}

/** A wooden stand facing +y: four tiers, its crowd, a striped canvas roof on posts */
function worksStand(b: LowPolyBuilder) {
  const half = 26;
  for (let k = 0; k < 4; k++) {
    b.box(
      [0, 6.5 - k * 4, -1],
      half * 2,
      4,
      3 + k * 2.6,
      0,
      k % 2 ? WORKS_WOOD : WORKS_WOOD_LIGHT
    );
    // (its crowd: a row of small upright boards of many colours)
    const z = 2 + k * 2.6;
    for (let n = 0; n < 15; n++) {
      if ((n * 7 + k * 5) % 6 === 0) {
        continue;
      }
      const x = -half + 3 + n * 3.3 + (k % 2) * 0.9;
      const y = 6.2 - k * 4;
      const tall = 2.1 + ((n * 3 + k) % 3) * 0.3;
      quad(
        b,
        [x - 0.8, y, z],
        [x + 0.8, y, z],
        [x + 0.6, y, z + tall],
        [x - 0.6, y, z + tall],
        WORKS_CROWD[(n * 3 + k * 2) % WORKS_CROWD.length],
        false,
        true
      );
    }
  }
  b.box([0, -8.5, -1], half * 2, 1, 15, 0, WORKS_WOOD_DARK);
  for (const x of [-half + 0.6, 0, half - 0.6]) {
    worksBeam(b, [x, 8.2, -1], [x, 8.2, 15.4], 0.6, WORKS_WOOD_DARK);
  }
  for (const x of [-half, half - 0.6]) {
    b.box([x + 0.3, -1, -1], 0.6, 16, 7, 0, WORKS_WOOD_DARK);
  }
  const stripes = 8;
  for (let k = 0; k < stripes; k++) {
    const x0 = -half - 1 + ((half * 2 + 2) * k) / stripes;
    const x1 = -half - 1 + ((half * 2 + 2) * (k + 1)) / stripes;
    const tint = k % 2 ? WORKS_CANVAS : WORKS_CANVAS_RED;
    quad(
      b,
      [x0, -9.4, 18.4],
      [x1, -9.4, 18.4],
      [x1, 9.6, 15.2],
      [x0, 9.6, 15.2],
      tint,
      false,
      true
    );
    quad(
      b,
      [x0, 9.6, 15.2],
      [x1, 9.6, 15.2],
      [x1, 9.6, 13.8],
      [x0, 9.6, 13.8],
      tint,
      false,
      true
    );
  }
  for (const x of [-half + 0.6, half - 0.6]) {
    worksGlow(b, [x, 9, 11.4], 1.3, 1.3, 1.5);
  }
}

/**
 * Draws a model's parts with a pixel-art grain by color (hub-materials.ts: WORKS_GRAIN,
 * HOUSE_GRAIN, MINE_GRAIN), the colors left out of the table plain
 */
function grained(
  b: LowPolyBuilder,
  grain: Readonly<Record<string, number>>,
  draw: () => void
) {
  const before = b.materialOf;
  b.materialOf = grain;
  draw();
  b.materialOf = before;
}

function gorgeWorksParts(b: LowPolyBuilder, part: PropPart) {
  grained(b, WORKS_GRAIN, () => gorgeWorksBits(b, part));
}

function gorgeWorksBits(b: LowPolyBuilder, part: PropPart) {
  const { bits, wheel, propeller } = GORGE_WORKS;
  // (the wheel under the shortcut wears both bits: its frame's head too)
  part(bits.wheel, 1, 0, () => worksWheelFrame(b));
  part(bits.wheel, 1, 0, () =>
    turning(b, 0, wheel.z, (Math.PI * 2) / wheel.turn, () => worksWheel(b))
  );
  part(bits.head, 1, 0, () => worksWheelHead(b));
  part(bits.propeller, 1, 0, () => worksMast(b));
  part(bits.propeller, 1, 0, () =>
    turning(b, 0, propeller.z, 100 + SPIN_SPEED, () => worksPropeller(b))
  );
  part(bits.tower, 1, 0, () => worksTower(b));
  worksGearBlock(b, part);
  part(bits.stand, 1, 0, () => worksStand(b));
  worksTrain(b, part);
  part(bits.stack, 1, 0, () => worksStack(b));
  worksEngine(b, part);
  worksGantry(b, part);
  part(bits.airship, 1, 0, () => worksAirship(b));
}

/** A lantern: an amber box glowing under its cap, at c */
function worksLantern(b: LowPolyBuilder, c: Vec) {
  worksGlow(b, c, 1.5, 1.5, 1.9);
  b.pyramid([c[0], c[1], c[2] + 1.9], 2.3, 1.1, 0, WORKS_IRON);
  b.box([c[0], c[1], c[2] - 0.3], 1.9, 1.9, 0.3, 0, WORKS_IRON);
}

function gorgePropParts(b: LowPolyBuilder, part: PropPart) {
  grained(b, WORKS_GRAIN, () => gorgePropBits(b, part));
}

function gorgePropBits(b: LowPolyBuilder, part: PropPart) {
  const { bits, pipe } = GORGE_PROP;
  // A pipe run's section along x: a brass main and a copper line on two iron trestles
  part(bits.pipe, 1, 0, () => {
    // (round and open, 3f: the lengths end to end; the copper line and the
    // trestles' legs two ribbons crossed, a line from any side)
    gorgeTube(b, [-pipe / 2, 0, 8.4], [pipe / 2, 0, 8.4], 1.8, GORGE_BRASS);
    cableLine(
      b,
      [-pipe / 2, 1.5, 11.4],
      [pipe / 2, 1.5, 11.4],
      0.7,
      WORKS_COPPER
    );
    for (const x of [-pipe / 2 + 0.5, pipe / 2 - 0.5]) {
      gorgeTube(b, [x - 0.5, 0, 8.4], [x + 0.5, 0, 8.4], 2.4, GORGE_BRASS_DARK);
    }
    for (const x of [-7, 7]) {
      for (const y of [-2.2, 2.2]) {
        cableLine(b, [x, y, -2], [x, 0, 7], 0.45, WORKS_IRON);
      }
    }
  });
  // A riser up the rock behind it (-y): its valve's wheel, its elbow into the cliff
  part(bits.riser, 1, 0, () => {
    gorgeTube(b, [0, 0, -2], [0, 0, 30], 1.8, GORGE_BRASS);
    gorgeTube(b, [0, 0, 29.4], [0, -9, 32], 1.8, GORGE_BRASS);
    for (const z of [0, 14, 28]) {
      gorgeTube(b, [0, 0, z], [0, 0, z + 1], 2.4, GORGE_BRASS_DARK);
    }
    cableLine(b, [0, 1.8, 9], [0, 3.4, 9], 0.5, WORKS_IRON);
    disc(b, [0, 3.4, 9], 0, 1, 2.6, 8, WORKS_COPPER);
    cableLine(b, [0, -1, 20], [0, -8, 20], 0.5, WORKS_IRON);
  });
  // A lantern on its iron post, an arm towards +y
  part(bits.lantern, 1, 0, () => {
    b.prism([0, 0, -2], [0, 0, 11], 0.55, 0.4, 5, WORKS_IRON);
    worksBeam(b, [0, 0, 10.6], [0, 2.4, 10.6], 0.3, WORKS_IRON);
    worksLantern(b, [0, 2.4, 7.8]);
    b.prism([0, 0, -1], [0, 0, 0.8], 1.1, 0.8, 5, WORKS_IRON_LIGHT);
  });
  // The paddock's tent: four posts, a striped canvas roof (its ridge along x), a
  // workbench under it, a lantern hung from the ridge
  part(bits.tent, 1, 0, () => {
    for (const x of [-9, 9]) {
      for (const y of [-6, 6]) {
        cableLine(b, [x, y, -1], [x, y, 8.4], 0.5, WORKS_WOOD_DARK);
      }
    }
    const stripes = 6;
    for (let k = 0; k < stripes; k++) {
      const x0 = -10 + (20 * k) / stripes;
      const x1 = -10 + (20 * (k + 1)) / stripes;
      const tint = k % 2 ? WORKS_CANVAS_RED : WORKS_CANVAS;
      for (const side of [-1, 1]) {
        quad(
          b,
          [x0, 0, 12.4],
          [x1, 0, 12.4],
          [x1, side * 7, 8.2],
          [x0, side * 7, 8.2],
          tint,
          false,
          true
        );
      }
    }
    for (const x of [-10, 10]) {
      b.tri([x, -7, 8.2], [x, 7, 8.2], [x, 0, 12.4], WORKS_CANVAS_SHADE, true);
    }
    b.box([0, -3.4, -1], 10, 3, 4.4, 0, WORKS_WOOD);
    b.box([0, -3.4, 3.4], 11, 3.6, 0.5, 0, WORKS_WOOD_LIGHT);
    b.box([-3, -3.4, 3.9], 2.4, 1.6, 1.4, 0, WORKS_IRON);
    b.prism([2.5, -3.4, 3.9], [2.5, -3.4, 4.5], 1.5, 1.5, 8, GORGE_BRASS);
    worksLantern(b, [0, 0, 9.4]);
  });
  // The stores: three barrels, two crates, a spare gear leaning on them
  part(bits.stores, 1, 0, () => {
    for (const [x, y, tall] of [
      [-3.6, 1.2, 4.6],
      [-0.8, 2.4, 4.6],
      [-2.2, -1.6, 4.2],
    ]) {
      b.prism(
        [x, y, -1],
        [x, y, tall],
        1.6,
        1.6,
        8,
        WORKS_WOOD,
        WORKS_WOOD_LIGHT
      );
      // (its hoop painted round it, 3f: no ledge)
      gorgeTube(
        b,
        [x, y, tall * 0.5],
        [x, y, tall * 0.5 + 0.5],
        1.63,
        WORKS_IRON,
        8,
        0
      );
    }
    b.box([3, -0.6, -1], 4.2, 4.2, 4.6, 0.2, WORKS_WOOD_LIGHT);
    b.box([3.2, -0.4, 3.6], 3, 3, 2.8, -0.3, WORKS_WOOD);
    worksGear(
      b,
      0.6,
      3.2,
      2.9,
      8,
      0.2,
      -3.9,
      -3.3,
      GORGE_BRASS,
      GORGE_BRASS_DARK
    );
  });
  // A bend's chevron board along x, on two iron posts: a cream
  // board in a brass frame, three red chevrons pointing +x (the bend's way) on both
  // faces: the tight bend before the lacets read from the viaduct
  part(bits.chevrons, 1, 0, () => {
    const { half, bottom, top } = GORGE_PROP.chevrons;
    for (const x of [-half, half]) {
      cableLine(b, [x, 0, -2], [x, 0, top + 0.6], 0.5, WORKS_IRON);
    }
    for (const z of [bottom - 0.5, top]) {
      b.box([0, 0, z], half * 2, 0.7, 0.5, 0, GORGE_BRASS);
    }
    quad(
      b,
      [-half, 0, bottom],
      [half, 0, bottom],
      [half, 0, top],
      [-half, 0, top],
      WORKS_CANVAS,
      false,
      true
    );
    const cells = 3;
    const cell = (half * 2) / cells;
    const mid = (bottom + top) / 2;
    const reach = (top - bottom) / 2 - 0.5;
    const bar = cell * 0.34;
    for (const y of [-0.12, 0.12]) {
      for (let k = 0; k < cells; k++) {
        const tip = -half + (k + 0.8) * cell;
        const back = -half + (k + 0.2) * cell;
        for (const sign of [-1, 1]) {
          quad(
            b,
            [back, y, mid + sign * reach],
            [back + bar, y, mid + sign * reach],
            [tip, y, mid],
            [tip - bar, y, mid],
            GORGE_CHEVRON,
            false,
            true
          );
        }
      }
    }
  });
  // The enriched decor's small pieces (gorge_machines.py)
  part(bits.wallpipe, 1, 0, () => worksWallPipe(b));
  worksDrop(b, part);
  worksValve(b, part);
  part(bits.vent, 1, 0, () => worksVent(b));
  part(bits.boiler, 1, 0, () => worksBoiler(b));
  worksPiston(b, part);
  // A line of pennants between two poles (along x)
  part(bits.pennants, 1, 0, () => {
    for (const x of [-12, 12]) {
      cableLine(b, [x, 0, -2], [x, 0, 13], 0.38, WORKS_WOOD_DARK);
    }
    const count = 8;
    for (let k = 0; k < count; k++) {
      const x0 = -12 + (24 * k) / count;
      const x1 = -12 + (24 * (k + 1)) / count;
      const sag = (t: number) => 12.6 - 2.2 * (1 - (2 * t - 1) ** 2);
      const [z0, z1] = [sag(k / count), sag((k + 1) / count)];
      b.tri(
        [x0 + 0.3, 0, z0],
        [x1 - 0.3, 0, z1],
        [(x0 + x1) / 2, 0, Math.min(z0, z1) - 2.6],
        [WORKS_CANVAS_RED, WORKS_CANVAS, GORGE_BRASS][k % 3],
        true
      );
    }
  });
}

// ---- Gorge rouage's enriched decor (tools/hub/gorge_machines.py) ----

const WORKS_BRICK = "#8c4a34";
const WORKS_SOOT = "#231e1c";
const WORKS_GAUGE = "#ece6d2";
const WORKS_STEAM = "#f4f4f0";
const WORKS_STEAM_SHADE = "#dcdcd8";

/**
 * The machinery's pixel-art grain by color (hub-materials.ts), on all its pieces
 * (gorgeworks, gorgeprop): brass, verdigris copper, riveted iron, timbers (their grain
 * along them), the stacks' bricks, the stone beds and plinths (the brick's courses:
 * dressed stone). Never the canvas, the crowds, the chevron boards, the gauges' faces,
 * the windows, the soot, the steam, nor what glows (not in the table)
 */
const WORKS_GRAIN: Readonly<Record<string, number>> = {
  [TUNNEL_STONE]: MATERIAL.brick,
  [TUNNEL_STONE_DARK]: MATERIAL.brick,
  [TUNNEL_STONE_LIGHT]: MATERIAL.brick,
  [GORGE_BRASS]: MATERIAL.brass,
  [GORGE_BRASS_DARK]: MATERIAL.brass,
  [WORKS_COPPER]: MATERIAL.copper,
  [WORKS_COPPER_DARK]: MATERIAL.copper,
  [WORKS_IRON]: MATERIAL.iron,
  [WORKS_IRON_LIGHT]: MATERIAL.iron,
  [WORKS_WOOD]: MATERIAL.wood,
  [WORKS_WOOD_DARK]: MATERIAL.wood,
  [WORKS_WOOD_LIGHT]: MATERIAL.wood,
  [WORKS_BRICK]: MATERIAL.brick,
};

/**
 * Motions of the machinery's parts on the hub's clock besides turning (worksMaterial,
 * hubTurn's third number): ROCK + ω a swing of the angle ± its rad round the axis
 * (x, z) (a beam, a gauge's needle); SLIDE_Z + ω, SLIDE_X + ω a slide of hubTurn's
 * first number (px of the model) along z or x, its second its phase (a piston rod)
 */
const ROCK = 200;
const SLIDE_Z = 300;
const SLIDE_X = 400;
/**
 * (worksMaterial, hubTurn's third number) NIGHT_LIT: a face lit softly at night (the
 * clock's dials), not moved; HAND + 2 × face + minute: a clock's hand turned by the
 * island's hour (uHubHour) round the axis across its face at (hubTurn.x, hubTurn.y):
 * along x and z for the faces ±y (0, 1), along y and z for the faces ±x (2, 3); its
 * hours' (0: two turns a day) or its minutes' (1: a turn an hour)
 */
export const NIGHT_LIT = 480;
export const HAND = 500;
/** A rocking part's swing (rad either way: worksMaterial) */
const ROCK_SWING = 0.3;

/** A part swinging (`rock`), sliding or turning: its vertices' motion (turnMarks) */
function moving(
  b: LowPolyBuilder,
  a: number,
  c: number,
  mode: number,
  draw: () => void
) {
  const from = b.vertexCount;
  draw();
  turnMarks.push([from, b.vertexCount, a, c, mode]);
}

/**
 * A gear of the great train in the model's x–z plane (its face from y 0.6 to 2.6, the
 * rock behind): its toothed outline (four points a tooth), its face (a ring and its
 * spokes, or whole), its rim, its brass boss; a tooth along `phase` (rad)
 */
function trainGear(
  b: LowPolyBuilder,
  x: number,
  z: number,
  r: number,
  teeth: number,
  phase: number,
  spokes: number,
  color: string,
  dark: string
) {
  const [y0, y1] = [0.6, 2.6];
  const step = (Math.PI * 2) / teeth;
  const depth = 0.16 * r * step;
  const outline: [number, number, number][] = [];
  for (let k = 0; k < teeth; k++) {
    const a = phase + k * step;
    for (const [da, radius] of [
      [-0.32, r - depth],
      [-0.14, r + depth],
      [0.14, r + depth],
      [0.32, r - depth],
    ]) {
      outline.push([
        x + Math.cos(a + da * step) * radius,
        z + Math.sin(a + da * step) * radius,
        a + da * step,
      ]);
    }
  }
  const inner = spokes > 0 ? r * 0.62 : 0;
  const count = outline.length;
  for (let k = 0; k < count; k++) {
    const [ax, az, aa] = outline[k];
    const [cx, cz, ca] = outline[(k + 1) % count];
    if (inner > 0) {
      quad(
        b,
        [ax, y1, az],
        [cx, y1, cz],
        [x + Math.cos(ca) * inner, y1, z + Math.sin(ca) * inner],
        [x + Math.cos(aa) * inner, y1, z + Math.sin(aa) * inner],
        color,
        false,
        true
      );
    } else {
      b.tri([x, y1, z], [cx, y1, cz], [ax, y1, az], color, true);
    }
    quad(
      b,
      [ax, y0, az],
      [cx, y0, cz],
      [cx, y1, cz],
      [ax, y1, az],
      dark,
      false,
      true
    );
  }
  for (let k = 0; k < spokes; k++) {
    const a = phase + ((k + 0.5) * Math.PI * 2) / spokes;
    worksBeam(
      b,
      [x, 1.6, z],
      [x + Math.cos(a) * inner, 1.6, z + Math.sin(a) * inner],
      0.07 * r,
      dark
    );
  }
  b.prism([x, y0, z], [x, y1 + 0.9, z], r * 0.2, r * 0.15, 6, GORGE_BRASS);
}

/**
 * The great gear's train (GORGE_WORKS.train): the great gear (`cliff`) on its iron
 * bearing block set in the rock, its pinion and its idler (their own bits), each
 * meshing with it and turning on the hub's clock
 */
function worksTrain(b: LowPolyBuilder, part: PropPart) {
  const { bits, train } = GORGE_WORKS;
  const [big, ...small] = train;
  const own = [bits.cliff, bits.pinion, bits.idler];
  train.forEach((gear, k) => {
    part(own[k], 1, 0, () => {
      const wide = k === 0 ? 9 : 5;
      b.box([gear.x, -6, gear.z - wide / 2], wide, 12, wide, 0, WORKS_IRON);
      b.prism(
        [gear.x, -0.4, gear.z],
        [gear.x, 0.8, gear.z],
        gear.r * 0.24,
        gear.r * 0.24,
        6,
        WORKS_IRON_LIGHT
      );
    });
  });
  // (the great gear's tooth towards its pinion; the others' gaps where they touch it)
  const first = Math.atan2(small[0].z - big.z, small[0].x - big.x);
  const bigStep = (Math.PI * 2) / big.teeth;
  train.forEach((gear, k) => {
    let phase = first;
    if (k > 0) {
      const way = Math.atan2(gear.z - big.z, gear.x - big.x);
      const before = (way - first) / bigStep;
      phase = way + Math.PI - ((Math.PI * 2) / gear.teeth) * (0.5 - before);
    }
    part(own[k], 1, 0, () =>
      turning(b, gear.x, gear.z, (Math.PI * 2) / gear.turn, () =>
        trainGear(
          b,
          gear.x,
          gear.z,
          gear.r,
          gear.teeth,
          phase,
          k === 0 ? 5 : 0,
          k === 1 ? WORKS_COPPER : GORGE_BRASS,
          k === 1 ? WORKS_COPPER_DARK : GORGE_BRASS_DARK
        )
      )
    );
  });
  // The iron frame carrying the great gear off the rock: its stone plinth, two legs
  // and a strut behind up to its bearing
  part(bits.frame, 1, 0, () => {
    b.box([0, -4, -4], 34, 14, 6, 0, TUNNEL_STONE_DARK);
    for (const sx of [-1, 1]) {
      worksBeam(b, [sx * 15, -3, 2], [0, -3, big.z + 1], 1.2, WORKS_IRON);
    }
    worksBeam(b, [-8.6, -3, 17], [8.6, -3, 17], 0.8, WORKS_IRON_LIGHT);
    worksBeam(b, [0, -10, 2], [0, -4, big.z + 1], 1, WORKS_IRON);
  });
}

/** A flywheel in the x–z plane at y (1.2 thick): its rim, spokes, boss */
function flywheel(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  sides: number,
  spokes: number,
  color: string,
  boss: string
) {
  const at = (k: number, radius: number, dy: number): Vec => {
    const a = (k / sides) * Math.PI * 2;
    return [x + Math.cos(a) * radius, y + dy, z + Math.sin(a) * radius];
  };
  for (let k = 0; k < sides; k++) {
    quad(
      b,
      at(k, r * 0.8, 0.6),
      at(k + 1, r * 0.8, 0.6),
      at(k + 1, r, 0.6),
      at(k, r, 0.6),
      color,
      false,
      true
    );
    quad(
      b,
      at(k, r, -0.6),
      at(k + 1, r, -0.6),
      at(k + 1, r, 0.6),
      at(k, r, 0.6),
      color,
      false,
      true
    );
  }
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2;
    worksBeam(
      b,
      [x, y, z],
      [x + Math.cos(a) * r * 0.82, y, z + Math.sin(a) * r * 0.82],
      0.09 * r,
      color
    );
  }
  b.prism([x, y - 0.8, z], [x, y + 1, z], r * 0.16, r * 0.16, 6, boss);
}

/** The tall stack: a stone plinth, a brick shaft banded in brass, an iron crown */
function worksStack(b: LowPolyBuilder) {
  const top = GORGE_WORKS.stackTop;
  column(b, -4, 8, 7.5, 7, 8, TUNNEL_STONE, TUNNEL_STONE_LIGHT);
  column(b, 8, top - 4, 4.8, 3.6, 8, WORKS_BRICK);
  for (const z of [26, 50, 74]) {
    const r = 4.8 - (1.2 * (z - 8)) / (top - 12);
    column(b, z, z + 1.6, r + 0.5, r + 0.45, 8, GORGE_BRASS);
  }
  column(b, top - 4, top, 4, 5, 8, WORKS_IRON, WORKS_SOOT);
  const face = 7 * Math.cos(Math.PI / 8) + 0.1;
  quad(
    b,
    [-1.6, face, -1],
    [1.6, face, -1],
    [1.6, face, 4.6],
    [-1.6, face, 4.6],
    WORKS_WOOD_DARK
  );
  worksGlow(b, [0, face + 0.5, 5.2], 1.2, 1.2, 1.5);
}

/**
 * The beam engine: a stone bed, its upright cylinder, the beam rocking on its
 * A-frames, the piston rod and the connecting rod going up and down with it, the
 * flywheel turning, the boiler behind and its stack
 */
function worksEngine(b: LowPolyBuilder, part: PropPart) {
  const bit = GORGE_WORKS.bits.engine;
  const { period, pivot, swing, stack } = GORGE_WORKS.engine;
  const w = (Math.PI * 2) / period;
  const [px, pz] = pivot;
  part(bit, 1, 0, () => {
    b.box([0, -1.5, -4], 36, 15, 7, 0, TUNNEL_STONE_DARK);
    b.prism(
      [-11, 0, 3],
      [-11, 0, 19],
      3.6,
      3.6,
      8,
      WORKS_IRON_LIGHT,
      WORKS_IRON
    );
    b.prism([-11, 0, 9], [-11, 0, 10.2], 3.9, 3.9, 8, GORGE_BRASS);
    for (const y of [-2.6, 2.6]) {
      for (const x of [-6, 6]) {
        worksBeam(b, [x, y, 3], [px, y * 0.5, pz - 1], 0.8, WORKS_WOOD_DARK);
      }
    }
    b.box([px, 0, pz - 2.6], 2.4, 4, 1.4, 0, WORKS_IRON);
    b.prism(
      [-17, -6.5, 7],
      [5, -6.5, 7],
      3.4,
      3.4,
      8,
      WORKS_COPPER,
      WORKS_COPPER_DARK
    );
    b.prism(
      [stack[0], stack[1], 9],
      [stack[0], stack[1], stack[2]],
      1.3,
      1.1,
      6,
      WORKS_IRON_LIGHT
    );
    worksGlow(b, [5.5, -6.5, 4.6], 0.3, 3, 3);
    b.box([10, 3, 3], 3, 2, 8, 0, WORKS_IRON);
  });
  part(bit, 1, 0, () =>
    moving(b, px, pz, ROCK + w, () => {
      b.box([px, 0, pz - 1.2], 34, 1.8, 2.4, 0, WORKS_WOOD);
      for (const x of [-16.5, 16.5]) {
        b.box([x, 0, pz - 1.5], 1.6, 2.4, 3, 0, GORGE_BRASS_DARK);
      }
    })
  );
  // (the rods hang from the beam's ends 11 from its pivot: they follow its swing)
  part(bit, 1, 0, () =>
    moving(b, -11 * swing, 0, SLIDE_Z + w, () =>
      b.prism([-11, 0, 19], [-11, 0, pz - 1.2], 0.6, 0.6, 4, WORKS_IRON_LIGHT)
    )
  );
  part(bit, 1, 0, () =>
    moving(b, 11 * swing, 0, SLIDE_Z + w, () =>
      b.prism([11, 1.6, pz - 1.2], [10.4, 3.4, 13], 0.5, 0.5, 4, WORKS_IRON)
    )
  );
  part(bit, 1, 0, () =>
    turning(b, 10, 11, w, () =>
      flywheel(b, 10, 4.6, 11, 7.6, 12, 4, WORKS_IRON, GORGE_BRASS)
    )
  );
}

/**
 * The pipes' gantry over the track (its towers either side of it, at ± half along
 * x): two lattice towers, an iron girder, a brass main and a copper line under it
 * going down the towers, a valve on top, gauges facing both ways, two lanterns
 */
function worksGantry(b: LowPolyBuilder, part: PropPart) {
  const bit = GORGE_WORKS.bits.gantry;
  const { half, girder, under, valve } = GORGE_WORKS.gantry;
  part(bit, 1, 0, () => {
    for (const sx of [-1, 1]) {
      const x = sx * half;
      for (const dx of [-2.4, 2.4]) {
        for (const dy of [-2.4, 2.4]) {
          worksBeam(
            b,
            [x + dx, dy, -2],
            [x + dx * 0.6, dy * 0.6, girder],
            0.55,
            WORKS_IRON
          );
        }
      }
      for (const dy of [-2.3, 2.3]) {
        worksBeam(
          b,
          [x - 2.3, dy, 2],
          [x + 1.7, dy * 0.75, girder * 0.5],
          0.35,
          WORKS_IRON_LIGHT
        );
        worksBeam(
          b,
          [x + 2, dy * 0.8, girder * 0.5],
          [x - 1.5, dy * 0.6, girder - 1],
          0.35,
          WORKS_IRON_LIGHT
        );
      }
      b.prism(
        [sx * (half + 2), -1, under + 1.6],
        [sx * (half + 2), -1, -2],
        1.6,
        1.6,
        6,
        GORGE_BRASS
      );
      b.prism(
        [sx * (half + 2), 1.4, under + 3.4],
        [sx * (half + 2), 1.4, -2],
        1,
        1,
        6,
        WORKS_COPPER
      );
      worksBeam(
        b,
        [x - sx * 1.5, 0, girder - 4],
        [x - sx * 4, 0, girder - 4],
        0.3,
        WORKS_IRON
      );
      worksLantern(b, [x - sx * 4, 0, girder - 7]);
    }
    b.box([0, 0, girder], half * 2 + 8, 3.4, 2.6, 0, WORKS_IRON_LIGHT);
    for (const y of [-1.75, 1.75]) {
      quad(
        b,
        [-12, y, girder + 0.4],
        [12, y, girder + 0.4],
        [12, y, girder + 2.2],
        [-12, y, girder + 2.2],
        GORGE_BRASS,
        false,
        true
      );
    }
    b.prism(
      [-half - 2, -1, under + 1.6],
      [half + 2, -1, under + 1.6],
      1.6,
      1.6,
      6,
      GORGE_BRASS
    );
    b.prism(
      [-half - 2, 1.4, under + 3.4],
      [half + 2, 1.4, under + 3.4],
      1,
      1,
      6,
      WORKS_COPPER
    );
    b.prism([0, 0, girder + 2.6], [0, 0, valve], 1, 0.6, 6, GORGE_BRASS);
    disc(b, [0, 0, girder + 4], 0, 1, 2, 8, GORGE_CHEVRON);
    for (const y of [-2.9, 2.9]) {
      disc(b, [0, y, under + 3.4], 0, 1, 2.1, 10, WORKS_IRON);
      disc(b, [0, y * 1.04, under + 3.4], 0, 1, 1.8, 10, WORKS_GAUGE);
    }
  });
  part(bit, 1, 0, () =>
    moving(b, 0, under + 3.4, ROCK + Math.PI, () => {
      for (const y of [-3.1, 3.1]) {
        b.tri(
          [-0.25, y, under + 3.4],
          [0.25, y, under + 3.4],
          [0, y, under + 5],
          WORKS_SOOT,
          true,
          true
        );
      }
    })
  );
}

/** A pipe hung on the rock along x, its brackets into the rock behind (-y) */
function worksWallPipe(b: LowPolyBuilder) {
  const { z, length } = GORGE_PROP.wallpipe;
  const half = length / 2;
  // (round and open, the copper line and the brackets ribbons: 3f)
  gorgeTube(b, [-half, 1.6, z], [half, 1.6, z], 1.8, GORGE_BRASS);
  cableLine(b, [-half, 3.2, z + 2.8], [half, 3.2, z + 2.8], 0.7, WORKS_COPPER);
  for (const x of [-half / 3, half / 3]) {
    gorgeTube(b, [x - 0.6, 1.6, z], [x + 0.6, 1.6, z], 2.4, GORGE_BRASS_DARK);
  }
  for (const x of [-half + 3, 0, half - 3]) {
    cableLine(b, [x, 3.4, z + 2.8], [x, -5, z + 0.5], 0.5, WORKS_IRON);
  }
}

/** A gauge's face at c facing +y and its needle swinging (the hub's clock) */
function worksGauge(
  b: LowPolyBuilder,
  part: PropPart,
  bit: number,
  c: Vec,
  r: number
) {
  part(bit, 1, 0, () => {
    disc(b, c, 0, 1, r * 1.18, 10, WORKS_IRON);
    disc(b, [c[0], c[1] + 0.1, c[2]], 0, 1, r, 10, WORKS_GAUGE);
  });
  part(bit, 1, 0, () =>
    moving(b, c[0], c[2], ROCK + Math.PI, () =>
      b.tri(
        [c[0] - 0.2, c[1] + 0.2, c[2]],
        [c[0] + 0.2, c[1] + 0.2, c[2]],
        [c[0], c[1] + 0.2, c[2] + r * 0.85],
        WORKS_SOOT,
        true,
        true
      )
    )
  );
}

/** A pipe down a cliff (scaled to it): its brackets, its elbow into the rock at the
 * top, its valve box at its foot (a red handwheel, a gauge, a steam cock) */
function worksDrop(b: LowPolyBuilder, part: PropPart) {
  const bit = GORGE_PROP.bits.drop;
  const { top, jet } = GORGE_PROP.drop;
  part(bit, 1, 0, () => {
    gorgeTube(b, [0, 1.8, 5], [0, 1.8, top], 1.8, GORGE_BRASS);
    for (const z of [30, 60, 90]) {
      cableLine(b, [0, 1.8, z], [0, -6, z], 0.6, WORKS_IRON);
    }
    gorgeTube(b, [0, 1.8, top - 0.6], [0, -8, top + 2], 1.8, GORGE_BRASS);
    b.box([0, 2.6, -1], 5, 5, 7, 0, WORKS_IRON);
    disc(b, [0, 5.2, 3.2], 0, 1, 1.9, 8, GORGE_CHEVRON);
    b.prism([0, 3, 5.6], [0, jet[0], jet[1]], 0.5, 0.4, 4, GORGE_BRASS_DARK);
  });
  worksGauge(b, part, bit, [0, 3.7, 11], 1.6);
}

/** A valve on its standpipe: a red handwheel, a gauge, a safety valve on top */
function worksValve(b: LowPolyBuilder, part: PropPart) {
  const bit = GORGE_PROP.bits.gauge;
  const top = GORGE_PROP.gaugeTop;
  part(bit, 1, 0, () => {
    gorgeTube(b, [0, 0, -2], [0, 0, 13], 1.2, GORGE_BRASS);
    b.prism([-3.4, 0, 8], [3.4, 0, 8], 1, 1, 6, GORGE_BRASS_DARK);
    disc(b, [3.6, 0, 8], 1, 0, 2.2, 8, GORGE_CHEVRON);
    b.prism([0, 0, 13], [0, 0, top], 0.9, 0.5, 6, GORGE_BRASS);
  });
  worksGauge(b, part, bit, [0, 1.4, 11], 2.2);
}

/** A boiler on its brick cradle: its firebox's door glowing, its dome and safety
 * valve, its stack */
function worksBoiler(b: LowPolyBuilder) {
  const { dome, stack } = GORGE_PROP.boiler;
  b.box([0, 0, -2], 20, 7, 4, 0, WORKS_BRICK);
  b.prism(
    [-9, 0, 6.4],
    [9, 0, 6.4],
    4.2,
    4.2,
    8,
    WORKS_COPPER,
    WORKS_COPPER_DARK
  );
  // (its bands painted round it, 3f: no ledge)
  for (const x of [-4, 4]) {
    // (on the body's faces: a prism's, phase 0)
    gorgeTube(b, [x, 0, 6.4], [x + 0.6, 0, 6.4], 4.25, GORGE_BRASS_DARK, 8, 0);
  }
  b.prism([dome[0], 0, 10], [dome[0], 0, 12.6], 1.8, 1.2, 6, GORGE_BRASS);
  b.prism(
    [dome[0], 0, 12.6],
    [dome[0], 0, dome[1]],
    0.5,
    0.3,
    4,
    GORGE_BRASS_DARK
  );
  b.prism(
    [stack[0], 0, 9],
    [stack[0], 0, stack[1]],
    1.1,
    0.9,
    8,
    WORKS_IRON_LIGHT,
    WORKS_SOOT
  );
  b.box([-11.5, 0, -2], 4, 7, 12, 0, WORKS_BRICK);
  worksGlow(b, [-13.6, 0, 1.2], 0.2, 3, 3);
}

/** A horizontal steam engine: its bed, cylinder, the rod and crosshead sliding, the
 * flywheel turning with them */
function worksPiston(b: LowPolyBuilder, part: PropPart) {
  const bit = GORGE_PROP.bits.piston;
  const w = (Math.PI * 2) / GORGE_PROP.piston.period;
  part(bit, 1, 0, () => {
    b.box([0, 0, -1], 22, 6, 4, 0, WORKS_IRON_LIGHT);
    b.prism([-10, 0, 6], [-3, 0, 6], 2.6, 2.6, 8, WORKS_IRON, GORGE_BRASS);
    b.box([-6.5, 0, 3], 4, 3, 1, 0, WORKS_IRON);
    b.box([2, 0, 4.6], 8, 2.6, 0.5, 0, GORGE_BRASS_DARK);
    b.box([5.5, 0.8, 3], 2.4, 2, 3.5, 0, WORKS_IRON);
  });
  part(bit, 1, 0, () =>
    moving(b, 2.5, Math.PI / 2, SLIDE_X + w, () => {
      b.prism([-3, 0, 6], [3, 0, 6], 0.45, 0.45, 4, WORKS_IRON_LIGHT);
      b.box([3, 0, 5.1], 1.6, 1.8, 1.8, 0, GORGE_BRASS);
    })
  );
  part(bit, 1, 0, () =>
    turning(b, 5.5, 6.5, w, () =>
      flywheel(b, 5.5, 3.2, 6.5, 5.4, 10, 3, WORKS_IRON, GORGE_BRASS)
    )
  );
}

/** A steam vent: a short iron pipe on its block, its sooty mouth */
function worksVent(b: LowPolyBuilder) {
  const top = GORGE_PROP.ventTop;
  b.box([0, 0, -2], 4.4, 4.4, 3, 0, TUNNEL_STONE_DARK);
  gorgeTube(b, [0, 0, 1], [0, 0, top - 2], 1.5, WORKS_IRON_LIGHT);
  gorgeTube(b, [0, 0, 4], [0, 0, 5], 1.9, GORGE_BRASS);
  b.prism([0, 0, top - 2], [0, 0, top], 1.5, 2.4, 6, WORKS_IRON, WORKS_SOOT);
}

/** The steam's puffs of the model being built: [first vertex, end, centre, 1 + its
 * kind + its phase] */
let puffMarks: [number, number, number, number, number, number][] = [];

/** `count` puffs of steam at the mouth c (`kind`, each its phase), radius r */
function puffs(
  b: LowPolyBuilder,
  c: Vec,
  kind: number,
  count: number,
  r: number,
  colors: readonly [string, string] = [WORKS_STEAM_SHADE, WORKS_STEAM],
  bright = false
) {
  for (let k = 0; k < count; k++) {
    const from = b.vertexCount;
    b.blob(
      c,
      r * (0.85 + (0.3 * ((k * 7) % 5)) / 4),
      r * 0.8,
      colors[k % 2],
      0.25,
      bright
    );
    puffMarks.push([
      from,
      b.vertexCount,
      c[0],
      c[1],
      c[2],
      1 + kind + k / count,
    ]);
  }
}

function gorgeSteamParts(b: LowPolyBuilder, part: PropPart) {
  const { bits, kinds } = GORGE_STEAM;
  const { stackTop, engine, gantry } = GORGE_WORKS;
  const { boiler } = GORGE_PROP;
  part(bits.stack, 1, 0, () =>
    puffs(b, [0, 0, stackTop + 1], kinds.plume, 6, 4.2)
  );
  part(bits.tower, 1, 0, () =>
    puffs(b, [-6.2, -5.2, GORGE_WORKS.clock.stack + 0.5], kinds.plume, 4, 3)
  );
  part(bits.block, 1, 0, () =>
    puffs(b, [-12, -2.4, 36.4], kinds.plume, 3, 2.2)
  );
  part(bits.gauge, 1, 0, () =>
    puffs(b, [0, 0, GORGE_PROP.gaugeTop + 0.4], kinds.jet, 4, 1.6)
  );
  part(bits.vent, 1, 0, () =>
    puffs(b, [0, 0, GORGE_PROP.ventTop + 0.4], kinds.vent, 3, 2.4)
  );
  part(bits.boiler, 1, 0, () => {
    puffs(b, [boiler.dome[0], 0, boiler.dome[1] + 0.3], kinds.jet, 3, 1.5);
    puffs(b, [boiler.stack[0], 0, boiler.stack[1] + 0.4], kinds.plume, 3, 1.8);
  });
  part(bits.engine, 1, 0, () =>
    puffs(
      b,
      [engine.stack[0], engine.stack[1], engine.stack[2] + 0.4],
      kinds.plume,
      4,
      2.2
    )
  );
  part(bits.gantry, 1, 0, () =>
    puffs(b, [0, 0, gantry.valve + 0.4], kinds.jet, 4, 2)
  );
  part(bits.drop, 1, 0, () =>
    puffs(
      b,
      [0, GORGE_PROP.drop.jet[0] + 0.4, GORGE_PROP.drop.jet[1]],
      kinds.side,
      4,
      1.5
    )
  );
  // (the hot springs' steam rising steadily off their water, seen by day: a few
  // mouths spread over it)
  const { pool, terrace } = HIGH_SITE;
  part(bits.pool, 1, 0, () => {
    for (const [x, y] of [
      [-4.5, -1.5],
      [2, 2.5],
      [4, -3],
    ]) {
      puffs(b, [x, y, pool.water + 0.8], kinds.vent, 2, 2.4);
    }
  });
  part(bits.terrace, 1, 0, () => {
    for (const [x, y] of [
      [-2.5, -1],
      [3, 1.5],
    ]) {
      puffs(b, [x, y, terrace.water + 0.8], kinds.vent, 2, 2.2);
    }
  });
  // (Lava Works' smoke, dark, rising high from its stacks and its furnace; its
  // welder's sparks, small and glowing, spraying out of its seam now and then)
  const smoke = [LW_SMOKE, LW_SMOKE_LIGHT] as const;
  part(bits.lavastack, 1, 0, () =>
    puffs(b, [0, 0, LAVA_WORKS.stack.top + 1.5], kinds.plume, 6, 5.4, smoke)
  );
  part(bits.lavapair, 1, 0, () => {
    for (const [x, y, top] of LAVA_WORKS.pair.tops) {
      puffs(b, [x, y, top + 1.2], kinds.plume, 4, 3.4, smoke);
    }
  });
  part(bits.furnace, 1, 0, () =>
    puffs(b, [0, 0, LAVA_WORKS.furnace.top + 1], kinds.plume, 5, 4, smoke)
  );
  const [sx, sy, sz] = LAVA_PROP.welder.seam;
  part(bits.sparks, 1, 0, () =>
    puffs(
      b,
      [sx, sy + 0.4, sz + 0.2],
      kinds.side,
      4,
      0.35,
      [LW_LAVA_HOT, LW_ARC],
      true
    )
  );
}

// ---- Gorge rouage's places (tools/hub/gorge_places.py) ----

const HOUSE_STONE = "#a9825e";
const HOUSE_STONE_DARK = "#7f5d42";
const HOUSE_PLASTER = "#e9dcc0";
const HOUSE_TIMBER = "#5b3b24";
const HOUSE_TIMBER_LIGHT = "#8a6038";
const HOUSE_ROOF = "#45596a";
const HOUSE_ROOF_GREEN = "#4f8f7a";
const HOUSE_GLASS = "#3c4a5a";
const HOUSE_SOIL = "#5a4030";
const HOUSE_GREENS = ["#5fa040", "#7cb84a", "#4f8a36"];
const HOUSE_FLOWER = "#d9543a";
const HOUSE_WATER = "#4fc4b4";
const HOUSE_RUST = "#8a4a2a";
const HOUSE_RUST_DARK = "#5e3320";

/**
 * The places' pieces (`gorgehouse`, model units, a map px each 1.5 at scale 100): the
 * variants' bits; a tower-house's two storeys over its stone base (their tops), its
 * roof's tip; the footbridge's deck (its top: level with the first tier at 100 %)
 */
export const GORGE_HOUSE = {
  bits: {
    tower: 1,
    cottage: 2,
    walkway: 4,
    garden: 8,
    lookout: 16,
    spring: 32,
    foundry: 64,
    wagon: 128,
    scrap: 256,
    lantern: 512,
    rail: 1024,
  },
  tower: { base: 12, top: 28, roof: 46 },
  walkway: { deck: 18.2, half: 16 },
} as const;

/** A rusty cog standing on its edge (its face in the x–z plane), cheaper than a works'
 * gear: no bolts */
function rustCog(
  b: LowPolyBuilder,
  x: number,
  z: number,
  r: number,
  teeth: number,
  y0: number,
  y1: number
) {
  const outline: [number, number][] = [];
  const step = (Math.PI * 2) / teeth;
  for (let k = 0; k < teeth; k++) {
    for (const [da, radius] of [
      [-0.3, r - 1],
      [-0.15, r + 1],
      [0.15, r + 1],
      [0.3, r - 1],
    ]) {
      outline.push([
        x + Math.cos((k + da) * step + 0.3) * radius,
        z + Math.sin((k + da) * step + 0.3) * radius,
      ]);
    }
  }
  const count = outline.length;
  for (let k = 0; k < count; k++) {
    const [ax, az] = outline[k];
    const [cx, cz] = outline[(k + 1) % count];
    b.tri([x, y1, z], [ax, y1, az], [cx, y1, cz], HOUSE_RUST, true);
    quad(
      b,
      [ax, y0, az],
      [cx, y0, cz],
      [cx, y1, cz],
      [ax, y1, az],
      HOUSE_RUST_DARK,
      false,
      true
    );
  }
  b.box([x, y1 - 0.2, z - r * 0.3], r * 0.5, 0.8, r * 0.6, 0, HOUSE_RUST_DARK);
}

/** A tower-house: a stone base, two timbered storeys, a pointed roof, a balcony */
function houseTower(b: LowPolyBuilder) {
  const { base, top, roof } = GORGE_HOUSE.tower;
  const half = 6.2;
  b.box([0, 0, -2], 11, 11, base + 2, 0, HOUSE_STONE);
  b.box([0, 0, base - 0.8], 11.8, 11.8, 0.8, 0, HOUSE_STONE_DARK);
  panel(b, 5.5, 5.5, "front", -2, 3, -1, 6, HOUSE_TIMBER, false, 0.3);
  lampPanel(b, 0, 5.5, 5.5, "front", 2.4, 1.8, 6, 9, HOUSE_GLASS, 0.3);
  b.box([0, 0, base], half * 2, half * 2, top - base, 0, HOUSE_PLASTER);
  for (const [x, y] of [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half],
  ]) {
    b.box([x, y, base], 0.9, 0.9, top - base, 0, HOUSE_TIMBER);
  }
  b.box([0, 0, 19.6], half * 2 + 0.3, half * 2 + 0.3, 0.7, 0, HOUSE_TIMBER);
  b.box(
    [0, 0, top - 0.6],
    half * 2 + 0.5,
    half * 2 + 0.5,
    0.8,
    0,
    HOUSE_TIMBER
  );
  // (its windows, lit at night one by one)
  let id = 1;
  for (const side of SIDES) {
    const across = side === "front" || side === "back" ? [-2.6, 2.6] : [0];
    for (const [z0, z1] of [
      [14, 18],
      [21.4, 25.6],
    ]) {
      for (const u of across) {
        lampPanel(b, id++, half, half, side, u, 2, z0, z1, HOUSE_GLASS, 0.3);
      }
    }
  }
  // (its roof: eight slopes to a brass tip)
  drum(b, 0, 0, top, roof, 9, 0.25, 8, HOUSE_ROOF);
  b.prism([0, 0, roof - 0.5], [0, 0, roof + 4], 0.45, 0.1, 4, GORGE_BRASS);
  // (a balcony on its front, a lantern under it; a copper pipe down its side)
  b.box([0, half + 1.2, 19.4], 6.4, 2.4, 0.6, 0, HOUSE_TIMBER_LIGHT);
  b.box([0, half + 2.3, 21.6], 6.4, 0.3, 0.3, 0, HOUSE_TIMBER);
  for (const x of [-3, 3]) {
    b.box([x, half + 2.3, 19.9], 0.3, 0.3, 1.8, 0, HOUSE_TIMBER);
  }
  worksLantern(b, [2.6, half + 1.4, 15.4]);
  b.prism(
    [half + 0.4, -3, top],
    [half + 0.4, -3, -1],
    0.35,
    0.35,
    4,
    WORKS_COPPER
  );
}

/** A cottage: a stone base, one timbered storey, a square pointed roof, its stack */
function houseCottage(b: LowPolyBuilder) {
  b.box([0, 0, -2], 10, 10, 11, 0, HOUSE_STONE);
  panel(b, 5, 5, "front", 1.6, 3, -1, 5.6, HOUSE_TIMBER, false, 0.3);
  b.box([0, 0, 9], 10.6, 10.6, 8, 0, HOUSE_PLASTER);
  b.box([0, 0, 16.4], 11, 11, 0.7, 0, HOUSE_TIMBER);
  SIDES.forEach((side, k) => {
    lampPanel(b, k, 5.3, 5.3, side, -1.6, 2, 11, 15, HOUSE_GLASS, 0.3);
  });
  b.pyramid([0, 0, 17], 14, 13, 0, HOUSE_ROOF_GREEN);
  b.prism([-3, -3, 14], [-3, -3, 31], 0.7, 0.7, 6, WORKS_COPPER);
  b.prism([-3, -3, 31], [-3, -3, 32.4], 1.2, 0.4, 6, WORKS_IRON);
}

/** A footbridge along x: its deck on two trestles, rope rails, posts */
function houseWalkway(b: LowPolyBuilder) {
  const { deck, half } = GORGE_HOUSE.walkway;
  b.box([0, 0, deck - 0.8], half * 2, 3.4, 0.8, 0, HOUSE_TIMBER_LIGHT);
  for (const y of [-1.6, 1.6]) {
    b.prism(
      [-half, y, deck + 2.4],
      [half, y, deck + 2.4],
      0.18,
      0.18,
      4,
      GORGE_BRASS
    );
    for (let x = -half; x <= half; x += 8) {
      b.box([x, y, deck], 0.4, 0.4, 2.6, 0, HOUSE_TIMBER);
    }
  }
  for (const x of [-11, 11]) {
    for (const y of [-1.6, 1.6]) {
      worksBeam(b, [x, y * 1.5, -2], [x, y, deck - 0.8], 0.4, HOUSE_TIMBER);
    }
    b.box([x, 0, deck - 3], 0.6, 4.6, 0.6, 0, HOUSE_TIMBER);
  }
}

/** A kitchen garden along x: its dry-stone wall at the front, its rows, a trellis */
function houseGarden(b: LowPolyBuilder) {
  b.box([0, 2.6, -1.5], 20.8, 1.2, 3.6, 0, HOUSE_STONE_DARK);
  b.box([0, 0.4, -1.5], 20, 4.2, 3.2, 0, HOUSE_SOIL);
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 7; k++) {
      const x = -8.6 + k * 2.8 + (row % 2) * 1.2;
      const y = -1 + row * 1.4;
      const color = HOUSE_GREENS[(k + row) % HOUSE_GREENS.length];
      b.tri([x - 0.8, y, 1.7], [x + 0.8, y, 1.7], [x, y, 3.3], color, true);
      b.tri([x, y - 0.8, 1.7], [x, y + 0.8, 1.7], [x, y, 3.1], color, true);
    }
  }
  for (const x of [-9.6, 9.6]) {
    b.box([x, -1.6, 1.6], 0.4, 0.4, 5, 0, HOUSE_TIMBER);
  }
  b.box([0, -1.6, 6.4], 19.6, 0.4, 0.4, 0, HOUSE_TIMBER);
  for (let k = 0; k < 5; k++) {
    const x = -8 + k * 4;
    b.tri(
      [x - 0.7, -1.6, 6],
      [x + 0.7, -1.6, 6],
      [x, -1.6, 7.4],
      HOUSE_FLOWER,
      true
    );
  }
}

/** A lookout facing +y: its flagstones, a bench, a brass spyglass, a lantern */
function houseLookout(b: LowPolyBuilder) {
  b.box([0, 0.5, -1.2], 22, 11, 1.6, 0, HOUSE_STONE);
  b.box([0, -2.2, 1.6], 8, 2, 0.6, 0, HOUSE_TIMBER_LIGHT);
  b.box([0, -3.1, 2.2], 8, 0.4, 2.6, 0, HOUSE_TIMBER_LIGHT);
  for (const x of [-3.4, 3.4]) {
    b.box([x, -2.4, 0], 0.6, 2.2, 1.6, 0, WORKS_IRON);
  }
  for (const [dx, dy] of [
    [-1, -0.8],
    [1, -0.8],
    [0, 1.1],
  ]) {
    b.prism([5 + dx, 3 + dy, 0], [5, 3, 5.4], 0.15, 0.15, 3, WORKS_IRON);
  }
  b.prism([5, 1.8, 5.6], [5, 5.6, 6.8], 0.4, 0.62, 6, GORGE_BRASS);
  b.prism([5, 5.6, 6.8], [5, 6, 6.9], 0.7, 0.7, 6, GORGE_BRASS_DARK);
  b.prism([-9, 3, -1], [-9, 3, 8], 0.5, 0.35, 5, WORKS_IRON);
  worksLantern(b, [-9, 3, 8.2]);
}

/** The spring-house: a stone basin, a brass pump and spout, a verdigris dome */
function houseSpring(b: LowPolyBuilder) {
  drum(b, 0, 0, -1.5, 2, 6, 6, 10, HOUSE_STONE, HOUSE_STONE_DARK);
  drum(b, 0, 0, 1.9, 2.1, 5.2, 5.2, 10, HOUSE_WATER);
  b.prism([0, 0, 2], [0, 0, 7], 0.9, 0.7, 6, GORGE_BRASS);
  b.prism([0, 0, 6.2], [0, 2.4, 5.4], 0.35, 0.3, 4, GORGE_BRASS);
  b.prism([0, 2.5, 5.3], [0, 3, 2.1], 0.15, 0.35, 4, HOUSE_WATER);
  disc(b, [1.1, 0, 4.6], 1, 0, 1.3, 8, WORKS_COPPER);
  disc(b, [-0.95, 0, 6], -1, 0, 0.7, 8, WORKS_GAUGE);
  for (const [x, y] of [
    [-4.4, -4.4],
    [4.4, -4.4],
    [4.4, 4.4],
    [-4.4, 4.4],
  ]) {
    worksBeam(b, [x, y, 1.5], [x, y, 11.2], 0.35, WORKS_IRON);
  }
  b.box([0, 0, 11.2], 9.8, 9.8, 0.7, 0, GORGE_BRASS_DARK);
  drum(b, 0, 0, 11.9, 15.6, 6.8, 1.4, 8, HOUSE_ROOF_GREEN);
  b.prism([0, 0, 15.4], [0, 0, 18], 0.5, 0.1, 4, GORGE_BRASS);
}

/** The foundry hall, ruined: broken brick walls open at the front (+y), its cold
 * chimney, three trusses left of its roof, its furnace, a rusty cog */
function houseFoundry(b: LowPolyBuilder) {
  const wall = (x: number, y: number, sx: number, sy: number, tall: number) =>
    b.box([x, y, -1.5], sx, sy, tall + 1.5, 0, WORKS_BRICK);
  wall(-8.7, -8.4, 9, 1.2, 14);
  wall(0, -8.4, 8.4, 1.2, 10.5);
  wall(8.7, -8.4, 9, 1.2, 13);
  wall(-12.4, -3.4, 1.2, 11, 14);
  wall(-12.4, 5.2, 1.2, 6.4, 8);
  wall(12.4, -4.6, 1.2, 8.6, 13);
  wall(12.4, 3.8, 1.2, 8.2, 6);
  wall(-9.4, 8.4, 5.2, 1.2, 4.5);
  wall(10.2, 8.4, 3.2, 1.2, 2.4);
  // (its window holes, dark, either face of the back wall)
  for (const x of [-8.7, 8.7]) {
    for (const y of [-9.05, -7.75]) {
      quad(
        b,
        [x - 1.6, y, 6],
        [x + 1.6, y, 6],
        [x + 1.6, y, 10],
        [x - 1.6, y, 10],
        WORKS_SOOT,
        false,
        true
      );
    }
  }
  drum(b, 8.4, -6.2, -1, 40, 2.9, 2.2, 8, WORKS_BRICK);
  drum(b, 8.4, -6.2, 40, 43, 2.5, 2.5, 8, WORKS_SOOT, WORKS_SOOT);
  // (three trusses left, one broken)
  for (const [y, from, to] of [
    [-5, -12.4, 12.4],
    [0, -12.4, 12.4],
    [5, -12.4, 1],
  ] as const) {
    worksBeam(b, [from, y, 13], [to, y, 13], 0.45, WORKS_IRON);
    worksBeam(b, [-12.4, y, 13], [Math.min(0, to), y, 18], 0.45, WORKS_IRON);
    if (to > 0) {
      worksBeam(b, [0, y, 18], [12.4, y, 13], 0.45, WORKS_IRON);
    }
  }
  b.box([-5, -5.4, -1], 6, 4.4, 7.4, 0, WORKS_BRICK);
  panel(b, 3, 2.2, "front", 0, 2.6, 0.4, 3.6, WORKS_SOOT, false, 0.2);
  rustCog(b, 3, 3.6, 4.2, 7, -7.4, -6.6);
  b.box([-2, 3, -1], 3, 3, 1.4, 0.4, HOUSE_RUST_DARK);
}

/** A rusty wagon, empty, on a rail's sleepers (minecartRails' height) */
function houseWagon(b: LowPolyBuilder) {
  for (const y of [-2.8, 2.8]) {
    b.prism([-3.4, y, 5.4], [3.4, y, 5.4], 1.4, 1.4, 6, WORKS_IRON);
  }
  b.box([0, 0, 5.4], 7.4, 9.4, 1, 0.06, HOUSE_RUST_DARK);
  b.box([0, 0, 6.4], 7.8, 9.8, 4.4, 0.06, HOUSE_RUST);
  b.box([0, 0, 10.8], 8.1, 10.1, 0.5, 0.06, HOUSE_RUST_DARK);
  quad(
    b,
    [-3.4, -4.4, 11.35],
    [3.4, -4.4, 11.35],
    [3.4, 4.4, 11.35],
    [-3.4, 4.4, 11.35],
    WORKS_SOOT
  );
}

/** A heap of scrap: two rusty cogs half sunk, a broken pipe, plates */
function houseScrap(b: LowPolyBuilder) {
  b.blob([0, 0, -0.4], 5.2, 1.6, HOUSE_RUST_DARK, 0.3);
  rustCog(b, -1.6, 1.6, 3.4, 6, -0.6, 0.4);
  rustCog(b, 2.2, 0.8, 2.4, 5, 1.2, 2);
  b.prism([-4, -2.4, 0.6], [3.4, -3.6, 2.2], 0.6, 0.6, 6, WORKS_COPPER_DARK);
  b.box([2.4, -1.4, 0], 3, 2.4, 0.4, 0.5, WORKS_IRON_LIGHT);
}

/** An amber lantern on its iron post (as the paddock's) */
function houseLantern(b: LowPolyBuilder) {
  b.prism([0, 0, -2], [0, 0, 11], 0.55, 0.4, 5, WORKS_IRON);
  b.prism([0, 0, -1], [0, 0, 0.8], 1.1, 0.8, 5, GORGE_BRASS_DARK);
  worksBeam(b, [0, 0, 10.6], [0, 2.4, 10.6], 0.3, WORKS_IRON);
  worksLantern(b, [0, 2.4, 7.8]);
}

/** A brass railing along x (24 long): its rail, a lower bar, seven posts */
function houseRail(b: LowPolyBuilder) {
  b.prism([-12, 0, 5.4], [12, 0, 5.4], 0.35, 0.35, 4, GORGE_BRASS);
  b.prism([-12, 0, 2.6], [12, 0, 2.6], 0.2, 0.2, 4, WORKS_IRON);
  for (let x = -12; x <= 12; x += 4) {
    b.prism([x, 0, -1.5], [x, 0, 5.6], 0.3, 0.3, 4, WORKS_IRON);
  }
}

/**
 * The places' pixel-art grain by color (hub-materials.ts), on all of them: the
 * tower-houses' stone (the brick's courses: dressed stone; the streaked rock read as
 * planks there), the bricks, the timbers (their grain along
 * them), the brass, the copper (and the green domes and roofs: verdigris), the iron
 * (the rusty wagons and cogs, the slate-blue roofs' sheet). Never the plaster, the
 * glass, the soil, the greens, the flowers, the water, the soot, the gauges, nor what
 * glows (not in the table)
 */
const HOUSE_GRAIN: Readonly<Record<string, number>> = {
  [HOUSE_STONE]: MATERIAL.brick,
  [HOUSE_STONE_DARK]: MATERIAL.brick,
  [WORKS_BRICK]: MATERIAL.brick,
  [HOUSE_TIMBER]: MATERIAL.wood,
  [HOUSE_TIMBER_LIGHT]: MATERIAL.wood,
  [GORGE_BRASS]: MATERIAL.brass,
  [GORGE_BRASS_DARK]: MATERIAL.brass,
  [WORKS_COPPER]: MATERIAL.copper,
  [WORKS_COPPER_DARK]: MATERIAL.copper,
  [HOUSE_ROOF_GREEN]: MATERIAL.copper,
  [WORKS_IRON]: MATERIAL.iron,
  [WORKS_IRON_LIGHT]: MATERIAL.iron,
  [HOUSE_RUST]: MATERIAL.iron,
  [HOUSE_RUST_DARK]: MATERIAL.iron,
  [HOUSE_ROOF]: MATERIAL.iron,
};

/**
 * The places' material (gorgehouse): its variant parts (as partMaterial), their grain
 * (HOUSE_GRAIN)
 */
function houseMaterial(): MeshBasicMaterial {
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    withMaterialGrain(hubNodes()?.props.parts())
  );
}

function gorgeHouseParts(b: LowPolyBuilder, part: PropPart) {
  grained(b, HOUSE_GRAIN, () => gorgeHouseBits(b, part));
}

function gorgeHouseBits(b: LowPolyBuilder, part: PropPart) {
  const { bits } = GORGE_HOUSE;
  part(bits.tower, 1, 0, () => houseTower(b));
  part(bits.cottage, 1, 0, () => houseCottage(b));
  part(bits.walkway, 1, 0, () => houseWalkway(b));
  part(bits.garden, 1, 0, () => houseGarden(b));
  part(bits.lookout, 1, 0, () => houseLookout(b));
  part(bits.spring, 1, 0, () => houseSpring(b));
  part(bits.foundry, 1, 0, () => houseFoundry(b));
  part(bits.wagon, 1, 0, () => houseWagon(b));
  part(bits.scrap, 1, 0, () => houseScrap(b));
  part(bits.lantern, 1, 0, () => houseLantern(b));
  part(bits.rail, 1, 0, () => houseRail(b));
}

// ---- Gorge rouage's copper mine, « Mine de la Veine rousse » (gorge_mine.py) ----

const MINE_ROCK = ["#5b4c3f", "#4f4236", "#66564a"] as const;
const MINE_ROCK_DARK = "#3f342b";
const MINE_FLOOR = "#3c3329";
/** The rubble's gravel, a hole in the roof */
const MINE_GRAVEL = ["#5e5144", "#6b5d4f"] as const;
const MINE_HOLE = "#1a1410";
const MINE_TIMBER = "#6e4c2c";
const MINE_TIMBER_DARK = "#4c341f";
const MINE_PLANK = ["#3e2d1f", "#46331f"] as const;
const MINE_RAIL = "#77716a";
const MINE_SLEEPER = "#3a2a1c";
/** The copper ore (dull, set in the rock), its verdigris */
const MINE_COPPER = "#c46d34";
const MINE_COPPER_DARK = "#8a4724";
const MINE_VERDIGRIS = "#4f8c76";
const MINE_ORE = "#8a4a2a";
/** A wagon's tub (rusty iron) */
const MINE_TUB = "#8f4c28";
/** A nugget's tip: the faint sheen of the copper */
const MINE_COPPER_SHEEN = "#e3a06a";
const MINE_SIGN = "#2e2118";
const MINE_IRON = "#2f2b28";

/**
 * The mine's pieces (`gorgemine`, model units, 1.5 px at scale 100; their front (+y)
 * toward the mouth or the trunk, a gallery going on along -y): the variants' bits
 * (gorge_mine.py BITS); a gallery's walls (x), its roof, a segment's length; a
 * junction's; a room's walls, roof, length; the mouth's hood
 */
export const GORGE_MINE = {
  bits: {
    seg: 1,
    lamp: 2,
    end: 4,
    veinLeft: 8,
    veinRight: 16,
    shaft: 32,
    junction: 64,
    arrowFront: 128,
    arrowBack: 256,
    room: 512,
    roomVeins: 1024,
    mouth: 2048,
    cart: 4096,
    ore: 8192,
    tools: 16_384,
    outside: 32_768,
    heapLeft: 65_536,
    heapRight: 131_072,
    blocks: 262_144,
    roomRubble: 524_288,
    caveIn: 1_048_576,
    rolling: 2_097_152,
    lift: 4_194_304,
    drips: 8_388_608,
  },
  wall: 22,
  roof: 22,
  seg: 16,
  junction: 28,
  /** A switch's rails: pieces along their quarter turn (mineSwitch) */
  points: 16,
  room: { wall: 44, roof: 30, half: 24 },
  hood: 16,
  /**
   * A wagon (at the kart's scale): its tub's width and length, its rim's height (the
   * gauge of its rails the galleries': ±3)
   */
  cart: { tub: [7, 9], rim: 5.1 },
  /**
   * The rubble's high parts (over 2 px: an obstacle's height, model units): capsules
   * [bit, x0, y0, x1, y1, radius], all off the galleries' lanes (gorge_mine.py RUBBLE,
   * its check): the heaps at a segment's wall's foot, the blocks in a junction's
   * corners, a room's corners, the cave-in at a gallery's end (its corners, its walls'
   * feet); their low gravel only reaches the lanes
   */
  rubble: [
    [65_536, -20.7, -14, -20.7, -3, 2],
    [131_072, 20.7, 3, 20.7, 14, 2],
    [262_144, 20.4, -24, 20.4, -24, 1.7],
    [262_144, 20.4, 22.5, 20.4, 22.5, 1.7],
    [262_144, -20.4, -25.6, -20.4, -25.6, 1.7],
    [262_144, -20.4, 25.8, -20.4, 25.8, 1.7],
    [524_288, -44, -24, -44, -24, 9.5],
    [524_288, 44, -24, 44, -24, 9.5],
    [524_288, -41.5, 20, -41.5, 20, 2.3],
    [524_288, 41.5, -8, 41.5, -8, 2.3],
    [1_048_576, -22, -16, -22, -16, 4.5],
    [1_048_576, 22, -16, 22, -16, 4.5],
    [1_048_576, -20.7, -14, -20.7, -5, 2],
    [1_048_576, 20.7, -14, 20.7, -5, 2],
  ],
  /**
   * The lanterns (model units: the glowing lamp of each, by the bit drawing it), the
   * mine's real lights hang there (hub-lamps.ts): a segment's on its left wall, a
   * junction's on its right one, a room's two, the mouth's two on its frame
   */
  lanterns: [
    [2, -19.8, 0.6, 14.4],
    [64, 19.4, -5.4, 14.4],
    [512, -39.2, 7.6, 14.4],
    [512, 39.2, 7.6, 14.4],
    [2048, -24.1, 3.4, 12],
    [2048, 24.1, 3.4, 12],
  ],
  /**
   * The openings of the pieces' shells (model units: the middle of the opening on the
   * floor, its way out; `wall` either side, up to `roof`): [bit, x, y, nx, ny]. Each
   * meets another piece's (gorge_mine.py PORTS, its check: the gap between them): a
   * segment's two ends (the -y one shut by `end`), the shaft's way in, a junction's
   * two ends and its branch, a room's way in (its front wall's opening, flush with its
   * floor's edge), the mouth's way in (its front: the open air)
   */
  ports: [
    [1, 0, 16, 0, 1],
    [1, 0, -16, 0, -1],
    [32, 0, 16, 0, 1],
    [64, 0, 28, 0, 1],
    [64, 0, -28, 0, -1],
    [64, -22, 0, -1, 0],
    [512, 0, 24, 0, 1],
    [2048, 0, -16, 0, -1],
  ],
  /**
   * The air shaft (its segment, `shaft`): the hole in the roof (half), its top over
   * the floor, the foot of the daylight falling down it; the daylight's real light
   * (hub-lamps.ts: a cold light under the hole, by day, a faint one by moonlight);
   * its timber set's y (toward its way in: off the hole and the lift's run)
   */
  /**
   * The ground the mouth lays in front of its face (half wide, out): over the island's
   * facets left out there (gorge_mine.py STRIP: 12 px out, 42 px either side)
   */
  apron: [31, 9],
  /**
   * The mouth's lining, closing the island's facets left out round its face
   * (gorge_mine.py LINING, its check against the exported relief): its face out to
   * `side` either side, up to `top`; a cheek of rock either side of the way in (from
   * `cheek[0]` to `cheek[1]` out, from the face to `out` in front of it, its top
   * sloping from `top` at the face to `low` at its front: the rims of the facets left
   * out in front of the face within it, under its top); a lid of rock over the face's
   * top back to `lid` behind it (the rims of the facets left out behind the face under
   * it, its edges in the relief)
   */
  lining: { side: 48, top: 50, cheek: [25.3, 33], out: 8.4, low: 14, lid: 20 },
  shaft: { hole: 6, top: 48, foot: [2, -2.5], light: [1, -1, 20], set: 10 },
  /**
   * The mine's life, moved on the hub's clock in the vertex shader (mineMaterial; each
   * cycle a divisor of its wrap, each piece at its own moment):
   * - `rolling`, a wagon and its load on a room's siding (off the lane): its piece the
   *   middle of its run, `travel` either way along y, a round trip every `cycle` s,
   *   resting at each end (`rest`: the share of a half), slowing into it; its wheels
   *   (their radius) turning as it rolls;
   * - `lift`, the air shaft's cage on its cable: its floor `low` over the gallery's
   *   (over a kart's camera), up `rise` and down every `cycle` s, resting at the top
   *   and the bottom; its size (x, y, high), its middle (x, y: the cable's foot); the
   *   pulley at the shaft's top (x, z: its axle along y), its radius, turning as the
   *   cable runs;
   * - `drips`, a segment's drops falling from its roof into a puddle: [x, y, its
   *   cycle's index] each; the cycles (s); a share of the drops left out at random
   *   (`skip`: intermittent)
   */
  life: {
    wagon: { travel: 8.5, cycle: 48, rest: 0.4, wheel: 0.95 },
    lift: {
      low: 16,
      rise: 18,
      cycle: 40,
      rest: 0.3,
      cage: [7.8, 8.4, 7],
      middle: [-1.1, 0],
      pulley: [-0.2, 44.6],
      r: 0.9,
    },
    drips: [
      [-9, 7, 0],
      [8.5, -9, 2],
    ],
    dripCycles: [2.4, 3, 4],
    skip: 0.3,
  },
} as const;

/** A deterministic 0..1 of a point (the rock's roughness, the same for every piece) */
function mineHash(a: number, b: number, c: number): number {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43_758.5453;
  return s - Math.floor(s);
}

/**
 * A rough face of rock: the quad from `o` along `du` (nu cells) and `dv` (nv cells),
 * its inner points pushed along `inward` by up to `depth` (its outline kept flat: the
 * faces beside it meet it)
 */
function mineFace(
  b: LowPolyBuilder,
  o: Vec,
  du: Vec,
  dv: Vec,
  nu: number,
  nv: number,
  inward: Vec,
  depth: number
) {
  const at = (i: number, j: number): Vec => {
    const edge = i === 0 || j === 0 || i === nu || j === nv;
    const k = edge
      ? 0
      : depth * (0.35 + 0.65 * mineHash(o[0] + i * 3.1, o[1] + j * 1.7, o[2]));
    return [
      o[0] + du[0] * i + dv[0] * j + inward[0] * k,
      o[1] + du[1] * i + dv[1] * j + inward[1] * k,
      o[2] + du[2] * i + dv[2] * j + inward[2] * k,
    ];
  };
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      quad(
        b,
        at(i, j),
        at(i + 1, j),
        at(i + 1, j + 1),
        at(i, j + 1),
        MINE_ROCK[(i + 2 * j) % MINE_ROCK.length]
      );
    }
  }
}

/** A gallery's side wall at x = side * wall, from y0 to y1 (rough, up to its roof) */
function mineWall(b: LowPolyBuilder, side: number, y0: number, y1: number) {
  const { wall, roof } = GORGE_MINE;
  const cells = Math.max(1, Math.round((y1 - y0) / 11));
  mineFace(
    b,
    [side * wall, y0, 0],
    [0, (y1 - y0) / cells, 0],
    [0, 0, roof / 2],
    cells,
    2,
    [-side, 0, 0],
    1.3
  );
}

/** A floor of beaten earth from y0 to y1, `half` wide, its two rails and sleepers */
function mineFloor(b: LowPolyBuilder, half: number, y0: number, y1: number) {
  quad(
    b,
    [-half, y0, 0],
    [half, y0, 0],
    [half, y1, 0],
    [-half, y1, 0],
    MINE_FLOOR
  );
  // (its edges going on a little under the walls, sloping down: no hairline between
  // their feet and the floor, and never flat over another floor (a branch's, a room's,
  // the junction's gap): no two faces fighting there)
  for (const x of [-1, 1]) {
    quad(
      b,
      [x * half, y0, 0],
      [x * (half + 0.4), y0, -0.4],
      [x * (half + 0.4), y1, -0.4],
      [x * half, y1, 0],
      MINE_FLOOR
    );
  }
  mineRails(b, 0, y0, y1);
}

/**
 * A beam (a box on its bottom face at o: sx across, sy along, sz high), its underside
 * drawn: the materials are two-sided, a box without its bottom would show its top
 * from inside, against the roof over it (fighting it: the beams flickering)
 */
function mineBeam(
  b: LowPolyBuilder,
  o: Vec,
  sx: number,
  sy: number,
  sz: number,
  color: string
) {
  b.box(o, sx, sy, sz, 0, color);
  const x = sx / 2;
  const y = sy / 2;
  quad(
    b,
    [o[0] - x, o[1] - y, o[2]],
    [o[0] + x, o[1] - y, o[2]],
    [o[0] + x, o[1] + y, o[2]],
    [o[0] - x, o[1] + y, o[2]],
    color
  );
}

/**
 * Two rails along y at x, from y0 to y1, on sleepers every 6; on a ground `lift(y)`
 * high (bent at `bends`: the mouth's rails over its apron, rising to the bank)
 */
function mineRails(
  b: LowPolyBuilder,
  x: number,
  y0: number,
  y1: number,
  lift: (y: number) => number = () => 0,
  bends: readonly number[] = []
) {
  for (let y = y0 + 3; y < y1 - 1; y += 6) {
    const z0 = lift(y - 0.7) + 0.2;
    const z1 = lift(y + 0.7) + 0.2;
    quad(
      b,
      [x - 4.4, y - 0.7, z0],
      [x + 4.4, y - 0.7, z0],
      [x + 4.4, y + 0.7, z1],
      [x - 4.4, y + 0.7, z1],
      MINE_SLEEPER
    );
  }
  // (each rail its head and its inner side)
  const ys = [y0, ...bends.filter((y) => y > y0 && y < y1), y1];
  for (const r of [-3, 3]) {
    const xr = x + r;
    const xi = xr - Math.sign(r) * 0.3;
    for (let k = 0; k + 1 < ys.length; k++) {
      const [ya, yb] = [ys[k], ys[k + 1]];
      const [za, zb] = [lift(ya), lift(yb)];
      quad(
        b,
        [xr - 0.3, ya, za + 0.8],
        [xr + 0.3, ya, za + 0.8],
        [xr + 0.3, yb, zb + 0.8],
        [xr - 0.3, yb, zb + 0.8],
        MINE_RAIL
      );
      quad(
        b,
        [xi, ya, za + 0.2],
        [xi, yb, zb + 0.2],
        [xi, yb, zb + 0.8],
        [xi, ya, za + 0.8],
        MINE_IRON
      );
    }
  }
}

/** A flat roof of planks (z) over x in ±half, y0 to y1, its joints across */
function mineRoof(
  b: LowPolyBuilder,
  half: number,
  y0: number,
  y1: number,
  z: number
) {
  const boards = Math.max(1, Math.round((y1 - y0) / 8));
  const step = (y1 - y0) / boards;
  for (let k = 0; k < boards; k++) {
    quad(
      b,
      [-half, y0 + k * step, z],
      [half, y0 + k * step, z],
      [half, y0 + (k + 1) * step, z],
      [-half, y0 + (k + 1) * step, z],
      MINE_PLANK[k % 2]
    );
  }
}

/** A timber set across a gallery at y: two posts, its cap under the roof */
function mineSet(b: LowPolyBuilder, y: number, half: number, top: number) {
  // (the posts up into the cap, the cap up into the roof: no face of one flush with
  // another's)
  for (const x of [-1, 1]) {
    b.box([x * (half - 1.1), y, 0], 2, 2, top - 1, 0, MINE_TIMBER);
    b.prism(
      [x * (half - 1.1), y, top - 6],
      [x * (half - 5), y, top - 1.9],
      0.5,
      0.5,
      4,
      MINE_TIMBER_DARK
    );
  }
  mineBeam(b, [0, y, top - 1.9], half * 2 - 0.8, 2.4, 2.4, MINE_TIMBER);
}

/**
 * An amber lantern on a post's side at (x, y), facing `inward` (its glowing lamp: its
 * light on the walls and the floor is a real one, hub-lamps.ts, GORGE_MINE.lanterns)
 */
function mineLamp(b: LowPolyBuilder, x: number, y: number, inward: number) {
  b.box([x, y, 17.2], 1.2 * Math.abs(inward) + 0.4, 0.5, 0.5, 0, MINE_IRON);
  // (a little off the post's middle: its sides not flush with the post's)
  worksLantern(b, [x + inward * 1.2, y + 0.6, 14.4]);
}

/**
 * A small cluster of copper ore set in the rock (a wall's plane through `o`, facing
 * `n` (unit, into the gallery), `u` along it): a dark boss of rock half in the wall,
 * a few short nuggets and crystals of copper standing out of it (dull, their tips a
 * little lighter: a faint sheen), one of verdigris now and then; not glowing (lit by
 * the lanterns as the rock)
 */
function mineCluster(b: LowPolyBuilder, o: Vec, n: Vec, u: Vec, seed: number) {
  const h = (k: number) => mineHash(seed, k, 3.7);
  const at = (along: number, up: number, out: number): Vec => [
    o[0] + u[0] * along + n[0] * out,
    o[1] + u[1] * along + n[1] * out,
    o[2] + up + n[2] * out,
  ];
  b.blob(at(0, 0, -0.6), 1.6 + 0.4 * h(1), 1.3 + 0.3 * h(2), MINE_ROCK[1], 0.3);
  const nuggets = 4 + Math.floor(h(3) * 2.99);
  for (let k = 0; k < nuggets; k++) {
    const a = (k / nuggets) * Math.PI * 2 + h(4 + k) * 1.2;
    const r = 0.3 + 0.6 * h(9 + k);
    const base = at(Math.cos(a) * r, Math.sin(a) * r * 0.9, 0.4);
    const lean = 0.5 + 0.5 * h(14 + k);
    const tip = at(
      Math.cos(a) * (r + lean),
      Math.sin(a) * (r + lean) * 0.9,
      1 + 0.5 * h(19 + k)
    );
    const green = k === 1 && h(24) > 0.45;
    let color: string = k % 2 ? MINE_COPPER_DARK : MINE_COPPER;
    if (green) {
      color = MINE_VERDIGRIS;
    }
    b.prism(
      base,
      tip,
      0.55 + 0.3 * h(25 + k),
      0.12,
      4,
      color,
      green ? MINE_VERDIGRIS : MINE_COPPER_SHEEN
    );
  }
}

/**
 * Copper ore on a wall at x = side * at (facing the gallery), over y0..y1: a cluster
 * every 16 or so, at a height of its own (mineCluster)
 */
function mineVeins(
  b: LowPolyBuilder,
  side: number,
  at: number,
  y0: number,
  y1: number,
  zTop: number,
  seed: number
) {
  const count = Math.max(1, Math.round((y1 - y0) / 16));
  for (let k = 0; k < count; k++) {
    const y = y0 + ((y1 - y0) * (k + 0.3 + 0.4 * mineHash(seed, k, 1))) / count;
    const z = 3.5 + (zTop - 7) * mineHash(seed, k, 2);
    mineCluster(
      b,
      [side * (at - 0.6), y, z],
      [-side, 0, 0],
      [0, 1, 0],
      seed * 7 + k
    );
  }
}

/**
 * A segment of gallery (32 long): its walls, floor, rails, roof, timber set (across it
 * at `set`: its middle, but the shaft's off its hole, the lift's run)
 */
function mineSegment(b: LowPolyBuilder, roof = true, set = 0) {
  const { wall, seg } = GORGE_MINE;
  mineWall(b, -1, -seg, seg);
  mineWall(b, 1, -seg, seg);
  mineFloor(b, wall, -seg, seg);
  if (roof) {
    mineRoof(b, wall, -seg, seg, GORGE_MINE.roof);
  }
  mineSet(b, set, wall, GORGE_MINE.roof);
}

/**
 * The segment under the air shaft: its roof open on a shaft lined with planks, up to
 * its top (dark: the daylight, its ray down to the floor and the dust in it are drawn
 * over it by hub-lamps.ts, by the hour, with a real light under the hole), a ladder
 */
function mineShaft(b: LowPolyBuilder) {
  const { wall, seg, roof } = GORGE_MINE;
  const { hole, top, set } = GORGE_MINE.shaft;
  // (its timber set toward its way in, off the hole: the lift's cage comes down the
  // hole to under the roof, a cap across it would cut through it)
  mineSegment(b, false, set);
  // (the roof round the hole)
  mineRoof(b, wall, -seg, -hole, roof);
  mineRoof(b, wall, hole, seg, roof);
  for (const x of [-1, 1]) {
    quad(
      b,
      [x * hole, -hole, roof],
      [x * wall, -hole, roof],
      [x * wall, hole, roof],
      [x * hole, hole, roof],
      MINE_PLANK[0]
    );
  }
  // (the shaft's lining, its top)
  const corners: [number, number][] = [
    [-hole, -hole],
    [hole, -hole],
    [hole, hole],
    [-hole, hole],
  ];
  for (let k = 0; k < 4; k++) {
    const [x0, y0] = corners[k];
    const [x1, y1] = corners[(k + 1) % 4];
    quad(
      b,
      [x0, y0, roof],
      [x1, y1, roof],
      [x1, y1, top],
      [x0, y0, top],
      MINE_PLANK[k % 2]
    );
  }
  quad(
    b,
    [-hole, -hole, top],
    [hole, -hole, top],
    [hole, hole, top],
    [-hole, hole, top],
    MINE_HOLE
  );
  // (a ladder up one side of the shaft)
  for (const y of [-2.2, 2.2]) {
    b.prism(
      [hole - 0.6, y, roof - 6],
      [hole - 0.6, y, top - 0.5],
      0.3,
      0.3,
      4,
      MINE_TIMBER
    );
  }
  for (let z = roof - 4; z < top; z += 4) {
    b.prism(
      [hole - 0.6, -2.2, z],
      [hole - 0.6, 2.2, z],
      0.2,
      0.2,
      4,
      MINE_TIMBER
    );
  }
}

/** The far end of a gallery shut by the rock (at y = -seg) */
function mineEnd(b: LowPolyBuilder) {
  const { wall, seg, roof } = GORGE_MINE;
  mineFace(
    b,
    [-wall, -seg, 0],
    [(wall * 2) / 3, 0, 0],
    [0, 0, roof / 2],
    3,
    2,
    [0, 1, 0],
    1.6
  );
}

/**
 * A junction on the trunk (48 long): its right wall whole, its left open on a branch
 * (36 wide) with its corner posts, the rails' switch curving into it, a lantern and a
 * board « sortie » on the right wall (its arrow: arrowFront / arrowBack)
 */
function mineJunction(b: LowPolyBuilder) {
  const { wall, junction, roof } = GORGE_MINE;
  mineWall(b, 1, -junction, junction);
  for (const [y0, y1] of [
    [-junction, -wall],
    [wall, junction],
  ]) {
    mineWall(b, -1, y0, y1);
  }
  mineFloor(b, wall, -junction, junction);
  mineRoof(b, wall, -junction, junction, roof);
  for (const y of [-wall - 1.3, wall + 1.3]) {
    // (thinner than the cap along it: their faces not flush with its)
    b.box([-wall + 1.3, y, 0], 2.8, 2, roof - 1, 0, MINE_TIMBER);
    b.box([wall - 1.3, y, 0], 1.8, 2, roof - 1, 0, MINE_TIMBER);
    mineBeam(b, [0, y, roof - 1.9], wall * 2 - 0.4, 2.4, 2.4, MINE_TIMBER);
  }
  mineSwitch(b);
  // (the lantern and the board on the right wall, facing the branch)
  mineLamp(b, wall - 1.4, -6, -1);
  b.box([wall - 0.9, 6, 10], 0.6, 10, 4.2, 0, MINE_SIGN);
}

/**
 * The switch of a junction (GORGE_MINE.points): a pair of rails leaving the trunk's
 * track at y = wall and curving a quarter turn into the branch (its rails on the
 * branch's at x = -wall), a circle round (-wall, wall), each rail cut in `points`
 * short pieces end to end (its head and its inner side, as mineRails'), its blade
 * tapering from nothing where it leaves the trunk's rail; its sleepers across the
 * curve every 6 along it, a lever by the trunk's track
 */
function mineSwitch(b: LowPolyBuilder) {
  const { wall, points } = GORGE_MINE;
  const at = (radius: number, t: number, z: number): Vec => {
    const a = (-t * Math.PI) / 2;
    return [-wall + radius * Math.cos(a), wall + radius * Math.sin(a), z];
  };
  for (const r of [-3, 3]) {
    const rail = wall + r;
    // (its inner side: toward the track's middle)
    const inside = -Math.sign(r);
    for (let k = 0; k < points; k++) {
      const t0 = k / points;
      const t1 = (k + 1) / points;
      // (the blade: from nothing to the rail's width over its first pieces)
      const w0 = 0.3 * Math.min(1, k / 3);
      const w1 = 0.3 * Math.min(1, (k + 1) / 3);
      // (a little over the trunk's rails (0.8) where it leaves them along them, its
      // inner side from the sleepers': no face flush with theirs)
      const z = 1;
      quad(
        b,
        at(rail - w0, t0, z),
        at(rail + w0, t0, z),
        at(rail + w1, t1, z),
        at(rail - w1, t1, z),
        MINE_RAIL
      );
      quad(
        b,
        at(rail + inside * w0, t0, 0.45),
        at(rail + inside * w1, t1, 0.45),
        at(rail + inside * w1, t1, z),
        at(rail + inside * w0, t0, z),
        MINE_IRON
      );
    }
  }
  const length = (wall * Math.PI) / 2;
  for (let s = 3; s < length - 1; s += 6) {
    const t = s / length;
    const a = (-t * Math.PI) / 2;
    // (along the curve, across it)
    const along: Vec = [-Math.sin(a) * 0.7, Math.cos(a) * 0.7, 0];
    // (over the trunk's sleepers (0.2) where they cross them)
    const p0 = at(wall - 4.4, t, 0.45);
    const p1 = at(wall + 4.4, t, 0.45);
    quad(
      b,
      [p0[0] - along[0], p0[1] - along[1], 0.45],
      [p1[0] - along[0], p1[1] - along[1], 0.45],
      [p1[0] + along[0], p1[1] + along[1], 0.45],
      [p0[0] + along[0], p0[1] + along[1], 0.45],
      MINE_SLEEPER
    );
  }
  // (the lever by the right wall, off the lane)
  b.box([wall - 2, 15, 0], 1.6, 2.4, 1.6, 0, MINE_TIMBER_DARK);
  b.prism(
    [wall - 2, 15, 1.5],
    [wall - 2.4, 16.6, 5.2],
    0.25,
    0.25,
    4,
    MINE_IRON
  );
  b.blob([wall - 2.4, 16.6, 5.4], 0.5, 0.5, MINE_COPPER_DARK, 0.1);
}

/** The board's arrow (on the junction's right wall), toward its front (+1) or back */
function mineArrow(b: LowPolyBuilder, way: number) {
  // (0.25 off the board's face (wall - 1.2): not flush with it)
  const x = GORGE_MINE.wall - 1.45;
  const pts: Vec[] = [
    [x, 6 - way * 3.6, 11.4],
    [x, 6 + way * 1.2, 11.4],
    [x, 6 + way * 1.2, 12.8],
    [x, 6 - way * 3.6, 12.8],
  ];
  quad(b, pts[0], pts[1], pts[2], pts[3], "#e8dcc0", true, true);
  b.tri(
    [x, 6 + way * 1.2, 10.4],
    [x, 6 + way * 4.2, 12.1],
    [x, 6 + way * 1.2, 13.8],
    "#e8dcc0",
    true,
    true
  );
}

/**
 * A room (48 long, 80 wide, 28 high) off a gallery: its front wall (+y) open on the
 * gallery's width, its rough walls, its roof on three beams and their posts, the
 * rails down its middle and a siding along each wall, two lanterns
 */
function mineRoom(b: LowPolyBuilder) {
  const { wall: inner, roof: low } = GORGE_MINE;
  const { wall, roof, half } = GORGE_MINE.room;
  for (const side of [-1, 1]) {
    mineFace(
      b,
      [side * wall, -half, 0],
      [0, 12, 0],
      [0, 0, roof / 2],
      4,
      2,
      [-side, 0, 0],
      2.4
    );
  }
  mineFace(
    b,
    [-wall, -half, 0],
    [wall / 2, 0, 0],
    [0, 0, roof / 2],
    4,
    2,
    [0, 1, 0],
    2.4
  );
  // (the front wall round the gallery's mouth, facing in)
  const y = half - 0.5;
  for (const [x0, x1, z0] of [
    [-wall, -inner, 0],
    [inner, wall, 0],
    [-inner, inner, low],
  ]) {
    quad(
      b,
      [x0, y, z0],
      [x1, y, z0],
      [x1, y, roof],
      [x0, y, roof],
      MINE_ROCK_DARK
    );
  }
  // (its opening's reveal, from the wall back to its floor's edge (y = half): the
  // gallery's walls and roof, or the trunk's, meet it there, no slit between them)
  for (const x of [-inner, inner]) {
    quad(
      b,
      [x, y, 0],
      [x, half, 0],
      [x, half, low],
      [x, y, low],
      MINE_ROCK_DARK
    );
  }
  quad(
    b,
    [-inner, y, low],
    [inner, y, low],
    [inner, half, low],
    [-inner, half, low],
    MINE_ROCK_DARK
  );
  quad(
    b,
    [-wall, -half, 0],
    [wall, -half, 0],
    [wall, half, 0],
    [-wall, half, 0],
    MINE_FLOOR
  );
  mineRoof(b, wall, -half, half, roof);
  // (the beams up into the roof, the posts up into the beams: their tops were flush
  // with the roof, seen from inside the open box, fighting it)
  for (const yb of [-14, 0, 14]) {
    mineBeam(b, [0, yb, roof - 2.2], wall * 2 - 1, 2.4, 2.7, MINE_TIMBER);
    for (const x of [-1, 1]) {
      b.box([x * (wall - 2), yb, 0], 2.4, 2, roof - 1.2, 0, MINE_TIMBER_DARK);
    }
  }
  mineRails(b, 0, -half, half);
  for (const x of [-1, 1]) {
    mineRails(b, x * 34.7, -half + 2, half - 4);
    mineLamp(b, x * (wall - 3.6), 7, -x);
  }
}

/** The filon's room: more ore on its walls, the back wall the richest */
function mineRoomVeins(b: LowPolyBuilder) {
  const { wall, roof, half } = GORGE_MINE.room;
  mineVeins(b, -1, wall - 1.2, -half + 2, half - 8, roof - 4, 11);
  mineVeins(b, 1, wall - 1.2, -half + 2, half - 8, roof - 4, 23);
  // (the back wall's, y = -half, facing +y)
  for (let k = 0; k < 4; k++) {
    const x = -wall + 10 + k * 22 + mineHash(37, k, 1) * 6;
    const z = 4 + mineHash(37, k, 2) * 14;
    mineCluster(b, [x, -half + 1.8, z], [0, 1, 0], [1, 0, 0], 40 + k);
  }
}

/**
 * A rough sheet of rock between four corners (a, b, c, d, round it): nu x nv cells,
 * its inner points pushed along `inward` by up to `depth`, its outline kept (mineFace
 * for any four-sided outline: a cheek's sloping top)
 */
function mineSheet(
  b: LowPolyBuilder,
  corners: readonly [Vec, Vec, Vec, Vec],
  nu: number,
  nv: number,
  inward: Vec,
  depth: number
) {
  const [p0, p1, p2, p3] = corners;
  const at = (i: number, j: number): Vec => {
    const u = i / nu;
    const v = j / nv;
    const edge = i === 0 || j === 0 || i === nu || j === nv;
    const k = edge
      ? 0
      : depth *
        (0.35 + 0.65 * mineHash(p0[0] + i * 3.1, p0[1] + j * 1.7, p0[2]));
    const out: Vec = [0, 0, 0];
    for (let n = 0; n < 3; n++) {
      out[n] =
        p0[n] * (1 - u) * (1 - v) +
        p1[n] * u * (1 - v) +
        p2[n] * u * v +
        p3[n] * (1 - u) * v +
        inward[n] * k;
    }
    return out;
  };
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      quad(
        b,
        at(i, j),
        at(i + 1, j),
        at(i + 1, j + 1),
        at(i, j + 1),
        MINE_ROCK[(i + 2 * j) % MINE_ROCK.length]
      );
    }
  }
}

/**
 * The mouth's lining (GORGE_MINE.lining): the island's facets round the face are left
 * out (gorge_mine.py STRIP) and the relief's rims there, the cliff rising steeply from
 * the bank's points in front of the face to those behind it, stood out of it beside
 * the way in with nothing under them, nor over the face's top: the sky and the cliff's
 * back were seen there. A cheek of rock either side of the way in, from the face out
 * past the rims' foot, its top over them; a lid of rock over the face's top, back into
 * the relief
 */
function mineLining(b: LowPolyBuilder, face: number) {
  const { side, top, cheek, out, low, lid } = GORGE_MINE.lining;
  const [inner, outer] = cheek;
  for (const x of [-1, 1]) {
    const xi = x * inner;
    const xo = x * outer;
    // (its side toward the way in, its front, its top, its outer side)
    mineSheet(
      b,
      [
        [xi, face, 0],
        [xi, out, 0],
        [xi, out, low],
        [xi, face, top],
      ],
      3,
      3,
      [-x, 0, 0],
      // (flat: the lanterns hang by it, none of their faces flush with a bump of it)
      0
    );
    mineSheet(
      b,
      [
        [xi, out, 0],
        [xo, out, 0],
        [xo, out, low],
        [xi, out, low],
      ],
      2,
      2,
      [0, 1, 0],
      1.2
    );
    mineSheet(
      b,
      [
        [xi, face, top],
        [xi, out, low],
        [xo, out, low],
        [xo, face, top],
      ],
      3,
      2,
      [0, 0.6, 0.8],
      1.2
    );
    mineSheet(
      b,
      [
        [xo, face, 0],
        [xo, face, top],
        [xo, out, low],
        [xo, out, 0],
      ],
      3,
      3,
      [x, 0, 0],
      1.2
    );
  }
  // (the lid, its back edge in the relief)
  mineSheet(
    b,
    [
      [-side, face, top],
      [side, face, top],
      [side, -lid, top],
      [-side, -lid, top],
    ],
    4,
    3,
    [0, 0, 1],
    1.5
  );
}

/**
 * The mouth, its face at y = 0 (out of the rock along +y, the trunk going in along
 * -y): the rough rock round the opening (it hides the facets left out, gorge_mine.py
 * STRIP), its lining (mineLining: the cheeks beside the way in, the lid over the
 * face), the hood's walls, floor and roof, two timber frames, their braces, two
 * lanterns on the posts, the mine's board over the lintel (two crossed picks of
 * copper), the rails going out onto the bank
 */
function mineMouth(b: LowPolyBuilder) {
  const { wall, roof, hood } = GORGE_MINE;
  const { side, top } = GORGE_MINE.lining;
  const open = wall + 1.5;
  const face = 0.4;
  for (const x of [-1, 1]) {
    mineFace(
      b,
      [x * open, face, 0],
      [(x * (side - open)) / 3, 0, 0],
      [0, 0, top / 3],
      3,
      3,
      [0, 1, 0],
      3
    );
  }
  mineFace(
    b,
    [-open, face, roof + 4],
    [(open * 2) / 3, 0, 0],
    [0, 0, (top - roof - 4) / 2],
    3,
    2,
    [0, 1, 0],
    3
  );
  // (the opening's reveal: the rock between the face and the frame)
  for (const x of [-1, 1]) {
    quad(
      b,
      [x * open, face, 0],
      [x * wall, -2, 0],
      [x * wall, -2, roof + 4],
      [x * open, face, roof + 4],
      MINE_ROCK_DARK
    );
  }
  quad(
    b,
    [-open, face, roof + 4],
    [open, face, roof + 4],
    [wall, -2, roof + 4],
    [-wall, -2, roof + 4],
    MINE_ROCK_DARK
  );
  mineLining(b, face);
  // (the rocks fallen at the cheeks' foot, off the lane)
  for (const [x, y, r] of [
    [-23.6, 7.2, 1.5],
    [23.8, 6.4, 1.2],
  ]) {
    b.blob([x, y, 0.6], r, r * 0.7, MINE_ROCK[1], 0.35);
  }
  // (behind the reveal's top, over the hood's roof: shut, the rock's inside unseen)
  quad(
    b,
    [-wall, -2, roof],
    [wall, -2, roof],
    [wall, -2, roof + 4],
    [-wall, -2, roof + 4],
    MINE_ROCK_DARK
  );
  // (the ground in front of the face: the island's facets of the portal's strip are
  // left out there (gorge_mine.py STRIP: 12 px out of the face), its edge sunk under
  // theirs beyond; rising from the hood's floor to the bank's (the props stand
  // 0.5 px low))
  const [ax, ay] = GORGE_MINE.apron;
  quad(
    b,
    [-ax, 0, 0.04],
    [ax, 0, 0.04],
    [ax, ay, 0.36],
    [-ax, ay, 0.36],
    MINE_FLOOR
  );
  // (its back edge going on down under the hood's floor, sloping: no hairline of
  // light between the two floors at the face, and never flat under it)
  quad(
    b,
    [-ax, -1, -0.4],
    [ax, -1, -0.4],
    [ax, 0, 0.04],
    [-ax, 0, 0.04],
    MINE_FLOOR
  );
  // (under the reveal, beside the hood's floor)
  for (const [x0, x1] of [
    [-open - 0.2, -wall],
    [wall, open + 0.2],
  ]) {
    quad(
      b,
      [x0, -2, 0.04],
      [x1, -2, 0.04],
      [x1, 0, 0.04],
      [x0, 0, 0.04],
      MINE_FLOOR
    );
  }
  quad(
    b,
    [-ax, ay, 0.36],
    [ax, ay, 0.36],
    [ax, ay + 2, -0.6],
    [-ax, ay + 2, -0.6],
    MINE_FLOOR
  );
  // (the hood)
  mineWall(b, -1, -hood, -2);
  mineWall(b, 1, -hood, -2);
  mineFloor(b, wall, -hood, 0);
  mineRoof(b, wall, -hood, 0, roof);
  mineSet(b, -9, wall, roof);
  // (the frame at the face: its posts, lintel, braces)
  for (const x of [-1, 1]) {
    // (up into the lintel)
    b.box([x * (wall + 0.2), 1.6, 0], 2.8, 2.8, roof + 3, 0, MINE_TIMBER);
    b.prism(
      [x * (wall + 0.2), 2.8, roof - 5],
      [x * (wall - 4), 2.8, roof + 0.6],
      0.6,
      0.6,
      4,
      MINE_TIMBER_DARK
    );
    worksLantern(b, [x * (wall + 2.1), 3.4, 12]);
    b.box([x * (wall + 1.8), 2.6, 15.2], 1.6, 1.4, 0.5, 0, MINE_IRON);
  }
  // (deeper than the posts going up into it: their faces not flush with its)
  mineBeam(b, [0, 1.6, roof + 2.2], (wall + 4) * 2, 3.6, 2.6, MINE_TIMBER);
  // (the board over the lintel, its crossed picks)
  b.box([0, 1.8, roof + 5], 22, 1, 6.4, 0, MINE_SIGN);
  for (const x of [-1, 1]) {
    b.prism(
      [x * 4.5, 2.5, roof + 5.8],
      [-x * 3.2, 2.5, roof + 10.6],
      0.35,
      0.35,
      4,
      MINE_TIMBER
    );
    b.prism(
      [-x * 4.6, 2.5, roof + 9.4],
      [-x * 1.4, 2.5, roof + 11.6],
      0.55,
      0.2,
      4,
      MINE_COPPER_DARK
    );
  }
  // (0.2 out of the board's face)
  glowBox(b, [0, 2.7, roof + 6.2], 1.6, 0.4, 1.6, MINE_COPPER);
  // (the rails out onto the bank, on the apron rising to it: their sleepers over it,
  // never flush with it)
  const [, rise] = GORGE_MINE.apron;
  mineRails(
    b,
    0,
    0,
    30,
    (y) => 0.04 + (0.32 * Math.min(Math.max(y, 0), rise)) / rise,
    [rise]
  );
}

/**
 * A mine wagon on its rails (along y), at the kart's scale (its rim ~7.7 px high, the
 * kart and its driver ~7.5): its tub of riveted iron, banded, on four small wheels on
 * the rails (their gauge the galleries'); (ore) heaped with copper ore
 */
function mineCart(
  b: LowPolyBuilder,
  wheels: (y: number, draw: () => void) => void = (_y, draw) => draw()
) {
  const { tub, rim } = GORGE_MINE.cart;
  for (const y of [-2.7, 2.7]) {
    wheels(y, () =>
      b.prism([-3.5, y, 1.15], [3.5, y, 1.15], 0.95, 0.95, 6, MINE_IRON)
    );
  }
  b.box([0, 0, 1.6], tub[0] - 0.8, tub[1] - 1, 0.6, 0, MINE_IRON);
  b.box([0, 0, 2.2], tub[0], tub[1], rim - 2.6, 0, MINE_TUB);
  b.box([0, 0, rim - 0.4], tub[0] + 0.4, tub[1] + 0.4, 0.4, 0, MINE_IRON);
  // (its bands 0.2 out of its sides, under its top: no face flush with the tub's)
  for (const y of [-2.4, 2.4]) {
    b.box([0, y, 2.2], tub[0] + 0.4, 0.5, rim - 2.8, 0, MINE_IRON);
  }
}

/** Its load: a low heap of ore over the rim, a few dull nuggets of copper in it */
function mineOre(b: LowPolyBuilder) {
  const { rim } = GORGE_MINE.cart;
  b.blob([0.2, 0.4, rim - 0.3], 3, 0.95, MINE_ORE, 0.35);
  b.blob([-1, -2.2, rim - 0.4], 2, 0.8, MINE_ROCK_DARK, 0.35);
  for (const [x, y, k] of [
    [1.2, -1.4, 0],
    [-1.3, 1.6, 1],
    [0.9, 2.4, 2],
  ]) {
    b.prism(
      [x, y, rim + 0.2],
      [x + 0.3, y - 0.2, rim + 1.1],
      0.45,
      0.1,
      4,
      k === 1 ? MINE_VERDIGRIS : MINE_COPPER,
      k === 1 ? MINE_VERDIGRIS : MINE_COPPER_SHEEN
    );
  }
}

/** Tools by a wall: a crate, a barrel, two picks and a shovel leaning on them */
function mineTools(b: LowPolyBuilder) {
  b.box([0, 0, 0], 5.6, 5.6, 5, 0.2, MINE_TIMBER);
  b.box([0, 0, 5], 5.8, 5.8, 0.5, 0.2, MINE_TIMBER_DARK);
  drum(b, 4.6, 4.2, 0, 6.4, 2.2, 2.2, 6, MINE_TIMBER_DARK, MINE_TIMBER);
  for (const [x, y, lean] of [
    [-3.4, 2.6, 0.9],
    [-1.2, 3.2, 1.4],
  ]) {
    const top: Vec = [x + lean, y + 0.4, 8.6];
    b.prism([x, y - 2.4, 0], top, 0.3, 0.3, 4, MINE_TIMBER);
    b.prism(
      [top[0] - 2.6, top[1], top[2] - 0.8],
      [top[0] + 2.6, top[1], top[2] - 0.6],
      0.5,
      0.2,
      4,
      MINE_IRON
    );
  }
  b.prism([3, -3, 0.4], [1.8, -3.4, 9], 0.3, 0.3, 4, MINE_TIMBER);
  b.box([3.1, -2.9, 0], 2, 0.3, 2.6, 0.2, MINE_IRON);
}

/**
 * A talus of rocks and gravel at the foot of a gallery's wall (x = side * wall), from
 * y0 to y1: up to `high` against the wall, down to nothing 5.3 out (its part over 2 px
 * within 3.3 of the wall: off the lane), tapering at its ends; a few stones on it, a
 * little gravel strewn beyond
 */
function mineTalus(
  b: LowPolyBuilder,
  side: number,
  y0: number,
  y1: number,
  high: number,
  seed: number
) {
  const { wall } = GORGE_MINE;
  const rows: [number, number][] = [
    [0, 1],
    [1.6, 0.55],
    [3.3, 0.19],
    [5.3, 0],
  ];
  const cells = Math.max(2, Math.round((y1 - y0) / 2.5));
  const at = (i: number, j: number): Vec => {
    const t = i / cells;
    const taper = Math.pow(Math.sin(Math.PI * t), 0.6);
    const [d, k] = rows[j];
    const jitter =
      j === 0 || j === rows.length - 1 ? 1 : 0.85 + 0.3 * mineHash(seed, i, j);
    // (its foot sunk under the floor, its ends over it: never flat on it)
    const foot = j === rows.length - 1 ? -0.3 : 0.25;
    return [
      side * (wall - d),
      y0 + (y1 - y0) * t,
      foot + high * k * taper * jitter,
    ];
  };
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j + 1 < rows.length; j++) {
      quad(
        b,
        at(i, j),
        at(i + 1, j),
        at(i + 1, j + 1),
        at(i, j + 1),
        j === 0
          ? MINE_ROCK[(i + seed) % MINE_ROCK.length]
          : MINE_GRAVEL[(i + j) % 2]
      );
    }
  }
  for (let k = 0; k < Math.max(1, Math.floor(cells / 2)); k++) {
    const t =
      (k + 0.5 + 0.4 * (mineHash(seed, k, 9) - 0.5)) /
      Math.floor(cells / 2 || 1);
    const y = y0 + (y1 - y0) * Math.min(0.85, Math.max(0.15, t));
    const r = 0.9 + 0.3 * mineHash(seed, k, 10);
    b.blob([side * 21, y, high * 0.6], r, r * 0.8, MINE_ROCK[k % 3], 0.25);
  }
  mineGravel(b, side * (wall - 7), (y0 + y1) / 2, y1 - y0, seed);
}

/** A little gravel strewn on the floor round (x, y) over `spread` along y (flat) */
function mineGravel(
  b: LowPolyBuilder,
  x: number,
  y: number,
  spread: number,
  seed: number
) {
  for (let k = 0; k < 4; k++) {
    const gx = x + (mineHash(seed, k, 21) - 0.5) * 3;
    const gy = y + (mineHash(seed, k, 22) - 0.5) * spread * 0.8;
    const r = 0.5 + 0.4 * mineHash(seed, k, 23);
    // (each a little over the one before: none flush with another, nor the floor)
    const z = 0.15 + 0.15 * k;
    b.tri(
      [gx - r, gy - r * 0.6, z],
      [gx + r, gy - r * 0.3, z],
      [gx, gy + r, z + 0.24],
      MINE_GRAVEL[k % 2]
    );
  }
}

/**
 * A pile of fallen rock in a corner (its foot at (x, y)): a rough cone, `high` at its
 * top, down to nothing `reach` out (steep: half its height at 0.4 × reach)
 */
function mineCone(
  b: LowPolyBuilder,
  x: number,
  y: number,
  reach: number,
  high: number,
  seed: number
) {
  const sides = 7;
  const top: Vec = [x, y, high];
  const ring = (r: number, z: number, n: number): Vec[] =>
    Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2 + mineHash(seed, k, n) * 0.4;
      const rr = r * (0.92 + 0.08 * mineHash(seed, k, n + 1));
      return [x + Math.cos(a) * rr, y + Math.sin(a) * rr, z];
    });
  const mid = ring(reach * 0.4, high * 0.5, 1);
  const foot = ring(reach, 0.05, 3);
  for (let k = 0; k < sides; k++) {
    const l = (k + 1) % sides;
    b.tri(top, mid[k], mid[l], MINE_ROCK[k % MINE_ROCK.length]);
    quad(b, mid[k], foot[k], foot[l], mid[l], MINE_GRAVEL[k % 2]);
  }
}

/** Fallen blocks of rock: [x, y, radius] each, on the floor */
function mineBlocks(b: LowPolyBuilder, blocks: readonly (readonly number[])[]) {
  blocks.forEach(([x, y, r], k) => {
    b.blob(
      [x, y, r * 0.55],
      r,
      r * 0.75,
      MINE_ROCK[k % MINE_ROCK.length],
      0.22
    );
  });
}

/** The blocks fallen in a junction's corners (by its walls' feet) */
function mineJunctionBlocks(b: LowPolyBuilder) {
  mineBlocks(b, [
    [20.4, -24, 1.25],
    [20.4, 22.5, 1.1],
    [-20.4, -25.6, 1.2],
    [-20.4, 25.8, 1.1],
  ]);
  mineGravel(b, 15.5, -20, 6, 61);
  mineGravel(b, -15.5, 22, 5, 62);
}

/** A room's rubble: the rock fallen in its back corners, blocks by its walls */
function mineRoomRubble(b: LowPolyBuilder) {
  const { wall, half } = GORGE_MINE.room;
  for (const x of [-1, 1]) {
    mineCone(b, x * wall, -half, 10, 11, 70 + x);
    mineBlocks(b, [
      [x * (wall - 6.5), -half + 2.4, 1.6],
      [x * (wall - 3), -half + 7, 1.3],
    ]);
  }
  mineBlocks(b, [
    [-41.5, 20, 1.7],
    [41.5, -8, 1.6],
  ]);
  mineGravel(b, -24, -18, 8, 73);
  mineGravel(b, 25, -16, 8, 74);
}

/**
 * A gallery's end fallen in, in part (its end wall at y = -seg): the rock heaped in
 * its two corners up to the roof's half, taluses along its walls' feet, a cap of its
 * timber set broken and leaning in a corner, the roof open over a corner (a dark hole,
 * rocks hanging in it, over the kart's head), gravel across its foot
 */
function mineCaveIn(b: LowPolyBuilder) {
  const { wall, seg, roof } = GORGE_MINE;
  for (const x of [-1, 1]) {
    mineCone(b, x * wall, -seg, 5, 14, 80 + x);
    mineTalus(b, x, -seg + 1, -seg + 11.5, 6, 82 + x);
    b.blob([x * 20.6, -seg + 1.6, 5.5], 1.2, 1, MINE_ROCK_DARK, 0.2);
  }
  // (gravel across the end wall's foot: low, the kart's nose over it)
  for (let k = 0; k < 6; k++) {
    const x = -wall + 3 + k * 7.6;
    quad(
      b,
      [x - 3.5, -seg, 0.4],
      [x + 3.5, -seg, 0.4],
      [x + 3, -seg + 2.6, 0.4],
      [x - 3, -seg + 2.6, 0.4 + 0.9 * mineHash(85, k, 1)],
      MINE_GRAVEL[k % 2]
    );
  }
  // (the broken cap, leaning in the left corner along the wall)
  b.prism(
    [-20.6, -4.5, 0.6],
    [-20.9, -14.2, 11],
    0.75,
    0.75,
    4,
    MINE_TIMBER_DARK
  );
  // (the hole in the roof over the right corner, rocks hanging in it)
  quad(
    b,
    [6, -seg, roof - 0.45],
    [wall, -seg, roof - 0.45],
    [wall, -seg + 8, roof - 0.45],
    [8, -seg + 6, roof - 0.45],
    MINE_HOLE
  );
  b.blob([13, -seg + 3, roof - 1.4], 2.2, 1.3, MINE_ROCK[1], 0.3);
  b.blob([18, -seg + 4.5, roof - 1.6], 1.8, 1.2, MINE_ROCK[2], 0.3);
}

// ---- The mine's life (GORGE_MINE.life, mineMaterial) ----

const MINE_PUDDLE = "#55646c";
const MINE_RIPPLE = "#9db3bd";
const MINE_DROP = "#cfe4ee";
const MINE_CABLE = "#24201d";

/**
 * The motions of the mine's moving parts (`hubMine`'s first number, mineMaterial): the
 * rolling wagon's body and its wheels (turning round their axle: y, z), the lift's
 * cage, its pulley (turning round its axle: x, z), its cable (its points under the
 * cut: with the cage), a drop, its ripple, a puddle (glinting)
 */
const MINE_WAGON = 1;
const MINE_WHEEL = 2;
const MINE_CAGE = 3;
const MINE_PULLEY = 4;
const MINE_CABLE_FOOT = 5;
const MINE_DROP_FALL = 6;
const MINE_RIPPLE_RING = 7;
const MINE_PUDDLE_GLINT = 8;

/**
 * The mine's moving parts of the model being built: [first vertex, end, motion, its
 * two numbers (an axle, a drop's place), its fourth (a drop's cycle's index + its
 * phase), a cut (z: a cable's points under it move, the others stay)]. The first
 * marked wins (a wheel in its wagon)
 */
let mineMarks: [number, number, number, number, number, number, number][] = [];

function mineMoving(
  b: LowPolyBuilder,
  motion: number,
  draw: () => void,
  a = 0,
  c = 0,
  w = 0,
  cut = Infinity
) {
  const from = b.vertexCount;
  draw();
  mineMarks.push([from, b.vertexCount, motion, a, c, w, cut]);
}

/**
 * A wagon of ore rolling to and fro on its siding (`rolling`: its piece the middle of
 * its run), its wheels turning, a pale bar on each wheel's outer face to show it
 */
function mineRollingCart(b: LowPolyBuilder) {
  const from = b.vertexCount;
  mineCart(b, (y, draw) =>
    mineMoving(
      b,
      MINE_WHEEL,
      () => {
        draw();
        // (0.17 off the wheel's face, 0.2 thick: no face flush with another)
        b.box([3.77, y, 0.35], 0.2, 0.35, 1.6, 0, MINE_RAIL);
        b.box([-3.77, y, 0.35], 0.2, 0.35, 1.6, 0, MINE_RAIL);
      },
      y,
      1.15
    )
  );
  mineOre(b);
  mineMarks.push([from, b.vertexCount, MINE_WAGON, 0, 0, 0, Infinity]);
}

/**
 * The air shaft's lift (`lift`): a timber cage (its floor, four posts, a frame on top,
 * slats on three sides, open toward the trunk), slung from a hook by four chains, on
 * a cable up to a pulley under a beam across the shaft's top; the cable's other fall
 * going on up out of the shaft. Drawn at its lowest
 */
function mineLift(b: LowPolyBuilder) {
  const { low, cage, middle, pulley, r } = GORGE_MINE.life.lift;
  const [sx, sy, high] = cage;
  const [mx, my] = middle;
  const [px, pz] = pulley;
  const top = low + high;
  const hook = top + 1.6;
  mineMoving(b, MINE_CAGE, () => {
    b.box([mx, my, low], sx, sy, 0.5, 0, MINE_TIMBER_DARK);
    // (each part's faces 0.15 at least off the others' parallel to them: none
    // flush, MINE_FLUSH)
    const cx = sx / 2 - 0.45;
    const cy = sy / 2 - 0.45;
    for (const [x, y] of [
      [-cx, -cy],
      [cx, -cy],
      [cx, cy],
      [-cx, cy],
    ]) {
      b.box([mx + x, my + y, low + 0.5], 0.6, 0.6, high - 0.65, 0, MINE_TIMBER);
      // (its chain to the hook)
      b.prism(
        [mx + x, my + y, top - 0.2],
        [mx, my, hook],
        0.1,
        0.1,
        3,
        MINE_IRON
      );
    }
    // (its frame on top, its slats: the back (-x) and both sides, the sides' a
    // little higher than the back's)
    for (const y of [-cy, cy]) {
      b.box([mx, my + y, top - 0.5], sx - 0.9, 0.3, 0.5, 0, MINE_TIMBER);
    }
    for (const x of [-cx, cx]) {
      b.box([mx + x, my, top - 0.8], 0.3, sy - 0.9, 0.5, 0, MINE_TIMBER);
    }
    for (const z of [low + 2.2, low + 4.4]) {
      b.box([mx - cx, my, z], 0.3, sy - 0.9, 0.7, 0, MINE_PLANK[1]);
      for (const y of [-cy, cy]) {
        b.box([mx, my + y, z + 0.25], sx - 0.9, 0.3, 0.7, 0, MINE_PLANK[0]);
      }
    }
    b.blob([mx, my, hook], 0.35, 0.35, MINE_IRON, 0.1);
  });
  // (the cable: its foot on the hook, with the cage; its head on the pulley's side)
  mineMoving(
    b,
    MINE_CABLE_FOOT,
    () => b.prism([mx, my, hook], [px - r, my, pz], 0.12, 0.12, 4, MINE_CABLE),
    0,
    0,
    0,
    hook + 1
  );
  b.prism(
    [px + r, my, pz],
    [px + r, my, GORGE_MINE.shaft.top + 2],
    0.12,
    0.12,
    4,
    MINE_CABLE
  );
  // (the pulley, its axle along y: two halves (each its cap), a pale spoke across)
  mineMoving(
    b,
    MINE_PULLEY,
    () => {
      b.prism([px, 0, pz], [px, 0.4, pz], r, r, 8, MINE_IRON);
      b.prism([px, 0, pz], [px, -0.4, pz], r, r, 8, MINE_IRON);
      // (0.15 off its sides)
      for (const y of [-0.65, 0.65]) {
        b.box([px, y, pz - r * 0.8], 0.3, 0.2, r * 1.6, 0, MINE_RAIL);
      }
    },
    px,
    pz
  );
  // (its beam across the shaft, its ends in the rock)
  b.box([px, 0, pz + r + 0.3], 0.9, 13.2, 0.9, 0, MINE_TIMBER_DARK);
}

/**
 * A segment's drips (`drips`): over each puddle (GORGE_MINE.life.drips) a drop
 * swelling under the roof, falling, a ripple spreading on the puddle where it lands;
 * the puddle a little pale (wet: the lanterns' light on it), glinting
 */
function mineDrips(b: LowPolyBuilder) {
  const { roof } = GORGE_MINE;
  GORGE_MINE.life.drips.forEach(([x, y, cycle], k) => {
    // (a puddle: 0.13 over the floor, not flush with it)
    mineMoving(b, MINE_PUDDLE_GLINT, () => {
      const sides = 8;
      const ring: Vec[] = Array.from({ length: sides }, (_, i) => {
        const a = (i / sides) * Math.PI * 2;
        const f = 0.8 + 0.35 * mineHash(x, y, i);
        return [x + Math.cos(a) * 2.6 * f, y + Math.sin(a) * 2 * f, 0.13];
      });
      for (let i = 0; i < sides; i++) {
        b.tri([x, y, 0.13], ring[i], ring[(i + 1) % sides], MINE_PUDDLE);
      }
    });
    // (its cycle's index and a phase of its own)
    const phase = 0.37 * (k + 1) + 0.11 * Math.abs(x);
    const w = cycle + (phase - Math.floor(phase)) * 0.98;
    // (its ripple: a thin ring, 0.13 over the puddle)
    mineMoving(
      b,
      MINE_RIPPLE_RING,
      () => {
        const sides = 10;
        const at = (a: number, r: number): Vec => [
          x + Math.cos(a) * r,
          y + Math.sin(a) * r * 0.8,
          0.26,
        ];
        for (let i = 0; i < sides; i++) {
          const a0 = (i / sides) * Math.PI * 2;
          const a1 = ((i + 1) / sides) * Math.PI * 2;
          quad(b, at(a0, 1.7), at(a1, 1.7), at(a1, 2), at(a0, 2), MINE_RIPPLE);
        }
      },
      x,
      y,
      w
    );
    // (the drop: a small spindle under the roof)
    mineMoving(
      b,
      MINE_DROP_FALL,
      () => {
        const z = roof - 0.7;
        const top: Vec = [x, y, z + 0.55];
        const foot: Vec = [x, y, z - 0.65];
        const side: Vec[] = [0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          return [x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, z - 0.15];
        });
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          b.tri(top, side[i], side[j], MINE_DROP);
          b.tri(foot, side[j], side[i], MINE_DROP);
        }
      },
      x,
      y,
      w
    );
  });
}

/**
 * The mine's pixel-art grain by color (hub-materials.ts): its timber sets, planks,
 * sleepers and the lift's cage (wood), its wagons' tubs, rails, pulley and iron
 * (riveted iron), its walls, roofs, floor, rubble and talus (the streaked rock), its
 * ore (verdigris copper). Never the sign boards, the arrows, the holes, the cable, the
 * puddles, the drops, the ore's sheen, nor what glows (not in the table)
 */
const MINE_GRAIN: Readonly<Record<string, number>> = {
  [MINE_TIMBER]: MATERIAL.wood,
  [MINE_TIMBER_DARK]: MATERIAL.wood,
  [MINE_PLANK[0]]: MATERIAL.wood,
  [MINE_PLANK[1]]: MATERIAL.wood,
  [MINE_SLEEPER]: MATERIAL.wood,
  [MINE_TUB]: MATERIAL.iron,
  [MINE_IRON]: MATERIAL.iron,
  [MINE_RAIL]: MATERIAL.iron,
  [MINE_ROCK[0]]: MATERIAL.rock,
  [MINE_ROCK[1]]: MATERIAL.rock,
  [MINE_ROCK[2]]: MATERIAL.rock,
  [MINE_ROCK_DARK]: MATERIAL.rock,
  [MINE_FLOOR]: MATERIAL.rock,
  [MINE_GRAVEL[0]]: MATERIAL.rock,
  [MINE_GRAVEL[1]]: MATERIAL.rock,
  [MINE_COPPER]: MATERIAL.copper,
  [MINE_COPPER_DARK]: MATERIAL.copper,
  [MINE_VERDIGRIS]: MATERIAL.copper,
  [MINE_ORE]: MATERIAL.copper,
};

function gorgeMineParts(b: LowPolyBuilder, part: PropPart) {
  grained(b, MINE_GRAIN, () => gorgeMineBits(b, part));
}

function gorgeMineBits(b: LowPolyBuilder, part: PropPart) {
  const { bits, wall, seg, roof } = GORGE_MINE;
  part(bits.seg, 1, 0, () => mineSegment(b));
  part(bits.lamp, 1, 0, () => mineLamp(b, -wall + 1, 0, 1));
  part(bits.end, 1, 0, () => mineEnd(b));
  part(bits.veinLeft, 1, 0, () =>
    mineVeins(b, -1, wall, -seg, seg, roof - 2, 5)
  );
  part(bits.veinRight, 1, 0, () =>
    mineVeins(b, 1, wall, -seg, seg, roof - 2, 7)
  );
  part(bits.shaft, 1, 0, () => mineShaft(b));
  part(bits.junction, 1, 0, () => mineJunction(b));
  part(bits.arrowFront, 1, 0, () => mineArrow(b, 1));
  part(bits.arrowBack, 1, 0, () => mineArrow(b, -1));
  part(bits.room, 1, 0, () => mineRoom(b));
  part(bits.roomVeins, 1, 0, () => mineRoomVeins(b));
  part(bits.mouth, 1, 0, () => mineMouth(b));
  part(bits.cart, 1, 0, () => mineCart(b));
  // (the wagon outside on its own rails; those in the rooms on the rooms' sidings: no
  // rails of theirs over them)
  part(bits.outside, 1, 0, () => mineRails(b, 0, -12, 12));
  part(bits.ore, 1, 0, () => mineOre(b));
  part(bits.tools, 1, 0, () => mineTools(b));
  part(bits.heapLeft, 1, 0, () => mineTalus(b, -1, -14, -3, 5, 91));
  part(bits.heapRight, 1, 0, () => mineTalus(b, 1, 3, 14, 4.6, 92));
  part(bits.blocks, 1, 0, () => mineJunctionBlocks(b));
  part(bits.roomRubble, 1, 0, () => mineRoomRubble(b));
  part(bits.caveIn, 1, 0, () => mineCaveIn(b));
  part(bits.rolling, 1, 0, () => mineRollingCart(b));
  part(bits.lift, 1, 0, () => mineLift(b));
  part(bits.drips, 1, 0, () => mineDrips(b));
}

// ---- The north mountain's places (tools/hub/alpine_north.py) ----

const ALP_WHITE = "#ece6d8";
const ALP_WHITE_DARK = "#cfc6b4";
const ALP_MAROON = "#8a3a2c";
const ALP_ROOF = "#4a4f5c";
const ALP_ROOF_DARK = "#373b46";
const ALP_GOLD = "#e0b44a";
const ALP_STONE = "#8d8a84";
const ALP_STONE_DARK = "#6a6761";
const ALP_STONE_PALE = "#aaa69c";
const ALP_WOOD = "#8a6440";
const ALP_WOOD_DARK = "#5a3e26";
const ALP_ROCK = "#7c7770";
const ALP_SPOIL = "#9a8c78";
const ALP_RUST = "#9a5a32";
const ALP_RAIL = "#4c4a48";
const ALP_HOLE = "#1c1a1a";
const ALP_GALLERY = "#3a332d";
const ALP_GALLERY_DARK = "#29231f";
const ALP_GALLERY_WOOD = "#3b2a1b";
const ALP_BLACK = "#0b0a09";
const ALP_FLAME = "#ffcf6a";
/** The prayer flags' cloths, in turn */
const ALP_FLAGS = ["#3f7fd0", "#f4f1e8", "#d8463a", "#4fa05a", "#e8c040"];

/** A gabled roof over x from -l to l: its eaves at ±w (z0), its ridge at z1 */
function alpineGable(
  b: LowPolyBuilder,
  w: number,
  l: number,
  z0: number,
  z1: number,
  color: string,
  gable: string
) {
  const profile: [number, number][] = [
    [-w, z0],
    [0, z1],
    [w, z0],
  ];
  roof(b, profile, l, color);
  ends(b, profile, l - 0.6, gable);
  b.prism([-l, 0, z1 + 0.1], [l, 0, z1 + 0.1], 0.35, 0.35, 4, ALP_ROOF_DARK);
}

/**
 * The hermitage's hall: a stone plinth, whitewashed walls under a maroon band, a
 * hipped roof in two tiers, the upper chapel's own with its gilded finial, a porch on
 * its front (+y), small dark windows
 */
function alpineHermitage(b: LowPolyBuilder) {
  const { w, d, wall } = ALPINE_SITE.hall;
  b.box([0, 0, -4], 2 * w + 6, 2 * d + 6, 6, 0, ALP_STONE_DARK);
  b.box([0, 0, 2], 2 * w, 2 * d, wall, 0, ALP_WHITE);
  b.box([0, 0, wall + 1], 2 * w + 0.6, 2 * d + 0.6, 1.4, 0, ALP_MAROON);
  b.box([0, 0, wall + 2.4], 2 * w + 3, 2 * d + 3, 0.7, 0, ALP_ROOF_DARK);
  alpineGable(
    b,
    d + 1.5,
    w + 1.5,
    wall + 3.1,
    wall + 7,
    ALP_ROOF,
    ALP_WHITE_DARK
  );
  // (the upper chapel at the back, its own roof, the finial)
  b.box([0, -2.5, wall + 3], 10, 7, 7, 0, ALP_WHITE);
  b.box([0, -2.5, wall + 9.4], 10.6, 7.6, 1.2, 0, ALP_MAROON);
  b.pyramid([0, -2.5, wall + 10.6], 12.5, 5, 0, ALP_ROOF);
  b.prism([0, -2.5, wall + 15], [0, -2.5, wall + 19], 0.8, 0.15, 6, ALP_GOLD);
  b.blob([0, -2.5, wall + 16], 1, 1, ALP_GOLD, 0.05);
  // (the porch: two maroon posts, its little roof, the door)
  for (const x of [-4, 4]) {
    b.prism([x, d + 3.4, 2], [x, d + 3.4, 8.4], 0.5, 0.5, 4, ALP_MAROON);
  }
  b.box([0, d + 1.8, 8.4], 10.6, 4.4, 0.8, 0, ALP_ROOF_DARK);
  b.box([0, d + 0.1, 2], 4, 0.4, 5.6, 0, ALP_WOOD_DARK);
  // (its windows: dark, framed maroon)
  for (const x of [-8.5, 8.5]) {
    b.box([x, d + 0.05, 5], 2.4, 0.4, 2.8, 0, ALP_MAROON);
    b.box([x, d + 0.2, 5.4], 1.6, 0.4, 2, 0, ALP_HOLE);
  }
  for (const y of [-4, 3]) {
    for (const s of [-1, 1]) {
      b.box([s * (w + 0.05), y, 5], 0.4, 2.4, 2.8, 0, ALP_MAROON);
    }
  }
}

/** Its belfry: a stone tower, its open bell chamber, the bell, a pointed roof */
function alpineBelfry(b: LowPolyBuilder) {
  b.box([0, 0, -4], 7, 7, 22, 0, ALP_STONE);
  b.box([0, 0, 17.4], 7.6, 7.6, 0.8, 0, ALP_STONE_DARK);
  for (const x of [-3, 3]) {
    for (const y of [-3, 3]) {
      b.prism([x, y, 18], [x, y, 23.4], 0.55, 0.55, 4, ALP_MAROON);
    }
  }
  drum(b, 0, 0, 19.2, 22.4, 1.9, 1.1, 6, ALP_GOLD);
  b.box([0, 0, 23.4], 8.4, 8.4, 0.8, 0, ALP_ROOF_DARK);
  b.pyramid([0, 0, 24.2], 8.4, 6, 0, ALP_ROOF);
  b.prism([0, 0, 30], [0, 0, 32], 0.4, 0.1, 4, ALP_GOLD);
}

/** A prayer-flag line between its two poles (along x), sagging, its cloths hanging */
function alpineFlags(b: LowPolyBuilder) {
  const half = ALPINE_SITE.flags;
  for (const x of [-half, half]) {
    b.prism([x, 0, -1], [x, 0, 11.5], 0.3, 0.22, 4, ALP_WOOD_DARK);
  }
  const n = 11;
  const z = (x: number) => 10.8 - 3 * (1 - (x / half) ** 2);
  for (let k = 0; k < n; k++) {
    const x0 = -half + ((k + 0.5) * 2 * half) / (n + 1);
    const x1 = x0 + (1.6 * half) / (n + 1);
    const mid = (x0 + x1) / 2;
    b.tri(
      [x0, 0, z(x0)],
      [x1, 0, z(x1)],
      [mid, 0.2, z(mid) - 2.4],
      ALP_FLAGS[k % ALP_FLAGS.length],
      true
    );
  }
}

/**
 * The watchtower: a stone shaft, its door and arrow slits, a timber lookout on top
 * (its posts, rails and a pyramid roof), its watch fire lit in a brazier, a pennant
 * on a mast
 */
function alpineWatchtower(b: LowPolyBuilder) {
  b.box([0, 0, -4], 12, 12, 24, 0, ALP_STONE);
  b.box([0, 0, -4], 13, 13, 5, 0, ALP_STONE_DARK);
  b.box([0, 0, 20], 13, 13, 1.2, 0, ALP_STONE_DARK);
  b.box([0, 6.05, 1], 3.2, 0.4, 5.4, 0, ALP_WOOD_DARK);
  for (const z of [9, 15]) {
    b.box([0, 6.05, z], 0.8, 0.4, 2.6, 0, ALP_HOLE);
    b.box([6.05, 0, z + 2], 0.4, 0.8, 2.6, 0, ALP_HOLE);
    b.box([-6.05, 0, z + 2], 0.4, 0.8, 2.6, 0, ALP_HOLE);
  }
  b.box([0, 0, 21.2], 15, 15, 1, 0, ALP_WOOD);
  for (const x of [-6.8, 6.8]) {
    for (const y of [-6.8, 6.8]) {
      b.prism([x, y, 22], [x, y, 28.4], 0.5, 0.5, 4, ALP_WOOD_DARK);
    }
  }
  for (const s of [-1, 1]) {
    b.box([0, s * 6.8, 24], 14, 0.4, 0.6, 0, ALP_WOOD_DARK);
    b.box([s * 6.8, 0, 24], 0.4, 14, 0.6, 0, ALP_WOOD_DARK);
  }
  // (its watch fire in an iron brazier on the lookout's floor, lit (bright): seen
  // from afar at night between the posts, its light on the ground round the tower,
  // alpine_north.py FIRE_LIGHT)
  b.prism([0, 0, 22.2], [0, 0, 23.6], 0.5, 0.5, 4, ALP_RAIL);
  b.box([0, 0, 23.6], 4.2, 4.2, 0.6, 0, ALP_RAIL);
  flame(b, 0, 0, 24.2, 2.2, 4, ALP_FLAME);
  flame(b, 1, -0.7, 24.2, 1.3, 2.8, ALP_FLAME);
  b.pyramid([0, 0, 28.4], 17, 6.5, 0, ALP_ROOF_DARK);
  b.prism([0, 0, 34], [0, 0, 39], 0.2, 0.15, 4, ALP_WOOD_DARK);
  b.tri([0, 0, 39], [0, 0, 37], [3.6, 0, 38.2], ALP_MAROON, true);
}

/**
 * The abandoned mine's mouth dug into its rock face (alpine_north.py raises the
 * escarpment behind it: its model's back sunk in the face): rock masses round it and
 * a brow over it, its timbered portal (two posts, a lintel, a plank hood), a gallery
 * going in, narrowing and darkening to a black end (a false depth, its timber sets
 * smaller and smaller), the rails running out of it, a lantern hung by its door (lit:
 * bright)
 */
function alpineMine(b: LowPolyBuilder) {
  const { half, high, deep } = ALPINE_SITE.mine;
  // (the rock round the mouth, its back in the escarpment)
  b.blob([-11.5, -5, 4], 7, 10, ALP_ROCK, 0.22);
  b.blob([11.5, -5, 3.5], 7, 9.5, ALP_STONE_DARK, 0.22);
  b.blob([-15, -8, 12], 6, 8, ALP_STONE_DARK, 0.25);
  b.blob([15, -8, 11], 6, 8, ALP_ROCK, 0.25);
  b.blob([0, -7, 18.5], 12, 7, ALP_ROCK, 0.2);
  b.blob([-6, -10, 22], 9, 5, ALP_STONE_DARK, 0.2);
  b.blob([7, -10, 21], 8, 5, ALP_ROCK, 0.2);
  // (the face round the opening: flat slabs of rock, so the portal reads)
  b.box([-half - 2.6, -1.4, -1], 5.2, 2.6, high + 3, 0.04, ALP_STONE);
  b.box([half + 2.6, -1.4, -1], 5.2, 2.6, high + 3, -0.05, ALP_STONE);
  b.box([0, -1.4, high + 1.2], 2 * half + 9, 2.6, 4.4, 0, ALP_STONE);
  // The gallery: its walls, ceiling and floor narrowing from the portal to its black
  // end (dark rock, darker and darker), two timber sets inside
  const end = { x: half * 0.62, z: high * 0.66 };
  const front = [
    [-half, 0, 0],
    [half, 0, 0],
    [half, 0, high],
    [-half, 0, high],
  ] as Vec[];
  const back = [
    [-end.x, -deep, 0],
    [end.x, -deep, 0],
    [end.x, -deep, end.z],
    [-end.x, -deep, end.z],
  ] as Vec[];
  quad(b, front[0], back[0], back[3], front[3], ALP_GALLERY, false, true);
  quad(b, back[1], front[1], front[2], back[2], ALP_GALLERY, false, true);
  quad(b, front[3], back[3], back[2], front[2], ALP_GALLERY_DARK, false, true);
  quad(b, front[0], front[1], back[1], back[0], ALP_GALLERY_DARK, false, true);
  quad(b, back[0], back[1], back[2], back[3], ALP_BLACK, false, true);
  for (const t of [0.35, 0.7]) {
    const x = half + (end.x - half) * t;
    const z = high + (end.z - high) * t;
    const y = -deep * t + 0.2;
    for (const s of [-1, 1]) {
      b.box([s * (x - 0.3), y, 0], 0.5, 0.4, z, 0, ALP_GALLERY_WOOD);
    }
    b.box([0, y, z - 0.5], 2 * x, 0.4, 0.5, 0, ALP_GALLERY_WOOD);
  }
  // (its rails going in, to the dark)
  for (const x of [-1.6, 1.6]) {
    b.box([x * 0.85, -deep / 2 + 0.6, 0], 0.35, deep + 1.4, 0.35, 0, ALP_RAIL);
  }
  // The portal: its posts, its lintel, the plank hood over it
  for (const s of [-1, 1]) {
    b.prism(
      [s * (half + 0.4), 0.5, -1],
      [s * (half + 0.3), 0.5, high + 0.4],
      0.7,
      0.6,
      4,
      ALP_WOOD_DARK
    );
  }
  b.box([0, 0.5, high], 2 * half + 3, 1.4, 1.4, 0, ALP_WOOD_DARK);
  quad(
    b,
    [-half - 2, 0, high + 2.6],
    [half + 2, 0, high + 2.6],
    [half + 2, 3.6, high + 1],
    [-half - 2, 3.6, high + 1],
    ALP_WOOD,
    false,
    true
  );
  // (a lantern hung on a bracket by the door, lit)
  b.box([half + 1.8, 0.8, high - 1.6], 0.3, 1.8, 0.3, 0, ALP_RAIL);
  b.box([half + 1.8, 1.6, high - 3.4], 0.2, 0.2, 1.8, 0, ALP_RAIL);
  b.box([half + 1.8, 1.6, high - 5.2], 1.1, 1.1, 0.25, 0, ALP_RAIL);
  flame(b, half + 1.8, 1.6, high - 5, 0.4, 1.4, ALP_FLAME);
  b.pyramid([half + 1.8, 1.6, high - 3.6], 1.4, 0.8, 0, ALP_ROOF_DARK);
}

/**
 * The mine's spoil heap: a mound of grey rubble tipped out of its wagons, a few big
 * stones rolled down its foot, a shovel left stuck in it
 */
function alpineSpoil(b: LowPolyBuilder) {
  b.blob([0, 0, 0], 7, 4.6, ALP_SPOIL, 0.25);
  b.blob([-2, 1.4, 2], 4.4, 3, ALP_STONE_DARK, 0.3);
  b.blob([2.6, -1.6, 1.4], 3.6, 2.6, ALP_SPOIL, 0.3);
  for (const [x, y, r] of [
    [6.2, 2, 1.2],
    [-5.8, -3, 1],
    [4, 5.6, 0.9],
    [-3, 5.8, 1.1],
  ]) {
    b.blob([x, y, 0.3], r, r * 0.8, ALP_STONE, 0.3);
  }
  b.prism([1.2, 0.6, 3.2], [2.4, 1.4, 7.4], 0.18, 0.18, 4, ALP_WOOD);
  b.box([1, 0.45, 2.2], 1.2, 0.3, 1.6, 0.6, ALP_RAIL);
}

/** A plank shed: its walls, a lean-to roof of rusty iron, its door on the front */
function alpineShed(b: LowPolyBuilder) {
  b.box([0, 0, -2], 12, 8, 9, 0, ALP_WOOD);
  for (const x of [-6, 0, 6]) {
    b.box([x, 0, -2], 0.6, 8.3, 9, 0, ALP_WOOD_DARK);
  }
  roof(
    b,
    [
      [-5.2, 9.8],
      [5.2, 7.2],
    ],
    7.2,
    ALP_RUST
  );
  for (const x of [-6, 6]) {
    b.tri([x, -4, 7], [x, 4, 7], [x, -4, 9.5], ALP_WOOD_DARK, true);
    b.tri([x, 4, 7], [x, 4, 7.5], [x, -4, 9.5], ALP_WOOD_DARK, true);
  }
  b.box([2.5, 4.05, -0.5], 3, 0.4, 5.6, 0, ALP_WOOD_DARK);
}

/** A rusty wagon on its rails (along y): sleepers, two rails, its tub full of ore */
function alpineWagon(b: LowPolyBuilder) {
  for (let y = -8; y <= 8; y += 4) {
    b.box([0, y, -0.4], 4.4, 0.9, 0.5, 0, ALP_WOOD_DARK);
  }
  for (const x of [-1.6, 1.6]) {
    b.box([x, 0, 0], 0.4, 18, 0.4, 0, ALP_RAIL);
  }
  for (const x of [-1.9, 1.9]) {
    for (const y of [-0.8, 2.8]) {
      b.box([x, y, 0.3], 0.5, 1.2, 1.2, 0, ALP_RAIL);
    }
  }
  b.box([0, 1, 1.2], 4.4, 6, 3, 0, ALP_RUST);
  b.box([0, 1, 4.1], 4.8, 6.4, 0.4, 0, ALP_RAIL);
  b.blob([0, 1, 4.2], 1.9, 1, ALP_STONE_DARK, 0.3);
}

/** The shepherd's hut: dry-stone walls, a slate gable roof, its door, a chimney */
function alpineFold(b: LowPolyBuilder) {
  b.box([0, 0, -3], 18, 12, 10, 0, ALP_STONE);
  b.box([0, 0, -3], 18.6, 12.6, 3, 0, ALP_STONE_DARK);
  for (const [x, z] of [
    [-6, 2],
    [3, 4.5],
    [7, 1],
    [-2, 5.5],
  ]) {
    b.box([x, 6.05, z], 2.6, 0.3, 1, 0, ALP_STONE_PALE);
  }
  alpineGable(b, 7.2, 10, 6.6, 11.4, ALP_ROOF_DARK, ALP_STONE);
  b.box([-2, 6.1, -1], 3, 0.4, 6, 0, ALP_WOOD_DARK);
  b.box([4.5, 6.1, 2.6], 2, 0.4, 1.8, 0, ALP_HOLE);
  b.box([6, -2, 8], 2, 2, 6, 0, ALP_STONE_DARK);
}

/** A dry-stone wall's section (along x): stones in two courses, a capping row */
function alpineWall(b: LowPolyBuilder) {
  const half = ALPINE_SITE.wall;
  const colors = [ALP_STONE, ALP_STONE_DARK, ALP_STONE_PALE];
  for (let k = 0; k < 6; k++) {
    const x = -half + (k + 0.5) * ((2 * half) / 6);
    b.box(
      [x, 0, -1],
      3.1,
      2.2,
      2.4 + (k % 2) * 0.3,
      0.05 * (k - 2),
      colors[k % 3]
    );
    b.box(
      [x + 1.4, 0, 1.6],
      2.8,
      1.9,
      1.6,
      -0.06 * (k - 3),
      colors[(k + 1) % 3]
    );
  }
}

/** A cairn: stones piled up, smaller and smaller */
function alpineCairn(b: LowPolyBuilder) {
  let z = 0.2;
  for (const [r, h] of [
    [1.6, 0.9],
    [1.3, 0.8],
    [1, 0.7],
    [0.75, 0.6],
    [0.5, 0.5],
  ]) {
    b.blob([0, 0, z], r, h, z > 2 ? ALP_STONE_PALE : ALP_STONE, 0.2);
    z += h * 1.5;
  }
}

/** A lantern on its post, its flame lit (bright) */
function alpineLantern(b: LowPolyBuilder) {
  b.prism([0, 0, -1], [0, 0, 7.4], 0.3, 0.25, 4, ALP_WOOD_DARK);
  b.box([0, 0, 7.4], 1.4, 1.4, 0.3, 0, ALP_RAIL);
  for (const x of [-0.6, 0.6]) {
    for (const y of [-0.6, 0.6]) {
      b.box([x, y, 7.7], 0.15, 0.15, 1.8, 0, ALP_RAIL);
    }
  }
  flame(b, 0, 0, 7.7, 0.45, 1.5, ALP_FLAME);
  b.pyramid([0, 0, 9.5], 1.8, 1, 0, ALP_ROOF_DARK);
}

/**
 * The north mountain's places (tools/hub/alpine_north.py), one piece per variant (the
 * prop's 6th number, a bit each, ALPINE_SITE.bits), each within its solid (island.ts
 * SOLID_VARIANTS): the hermitage's hall (1) and belfry (2), a prayer-flag line (4: the
 * kart drives under it), the watchtower (8), the mine's mouth in its rock (16), a shed
 * (32), a wagon on its rails (64), the shepherd's hut (128), a dry-stone wall's
 * section (256), a cairn (512), a lantern on its post (1024), the mine's spoil heap
 * (2048)
 */
function alpineSiteParts(b: LowPolyBuilder, part: PropPart) {
  const bits = ALPINE_SITE.bits;
  part(bits.hermitage, 1, 0, () => alpineHermitage(b));
  part(bits.belfry, 1, 0, () => alpineBelfry(b));
  part(bits.flags, 1, 0, () => alpineFlags(b));
  part(bits.watchtower, 1, 0, () => alpineWatchtower(b));
  part(bits.mine, 1, 0, () => alpineMine(b));
  part(bits.shed, 1, 0, () => alpineShed(b));
  part(bits.wagon, 1, 0, () => alpineWagon(b));
  part(bits.fold, 1, 0, () => alpineFold(b));
  part(bits.wall, 1, 0, () => alpineWall(b));
  part(bits.cairn, 1, 0, () => alpineCairn(b));
  part(bits.lantern, 1, 0, () => alpineLantern(b));
  part(bits.spoil, 1, 0, () => alpineSpoil(b));
}

// ---- The north-west heights' places (tools/hub/highlands_west.py) ----

const HW_VERMILION = "#d4472e";
const HW_VERMILION_DARK = "#a3321f";
const HW_BARK = "#5c4536";
const HW_BARK_DARK = "#3d2e24";
const HW_WOOD = "#b48a58";
const HW_WOOD_DARK = "#6c4b2e";
const HW_STONE = "#9b978d";
const HW_STONE_DARK = "#75716a";
const HW_STONE_PALE = "#b8b4a8";
const HW_ROPE = "#d9c58c";
const HW_PAPER = "#f7f4ec";
const HW_WATER = "#62c8c2";
const HW_WATER_DEEP = "#3f9fa8";
const HW_FOAM = "#eef8f6";
const HW_GOLD = "#e2b64c";
const HW_LOG = "#9c7148";
const HW_LOG_END = "#e2c38c";
const HW_BLADE = "#c9cdd2";
const HW_SAWDUST = "#e4cd98";
const HW_DARK = "#2b2725";
const HW_FOX = "#f3efe6";
const HW_BIB = "#d6392a";
const HW_TILE = "#4a5562";
const HW_TILE_DARK = "#36404b";
const HW_NOREN = "#2f4c7c";
const HW_LIGHT = "#ffd27a";
const HW_IRON = "#4a4846";
/** The wishes' plaques' painted marks, in turn */
const HW_MARKS = ["#d4472e", "#2f4c7c", "#3f8a4a", "#e2b64c", "#2b2725"];

/**
 * The fox shrine's hall (Inari's): a stone base, its floor raised on vermilion posts,
 * plank walls, a gable roof of dark bark along x with its crossed boards (chigi) at
 * both ends and three logs (katsuogi) on its ridge, the twisted rope over its door
 * with its paper zigzags, steps and an offering box on its front (+y)
 */
function highShrine(b: LowPolyBuilder) {
  b.box([0, 0, -3], 18, 14, 3.6, 0, HW_STONE_DARK);
  b.box([0, 0, 0.6], 15, 11, 1.6, 0, HW_VERMILION_DARK);
  b.box([0, 0, 2.2], 14.4, 10.4, 0.8, 0, HW_WOOD_DARK);
  b.box([0, 0, 3], 12, 8, 6, 0, HW_WOOD);
  for (const x of [-6.4, 6.4]) {
    for (const y of [-4.4, 4.4]) {
      b.prism([x, y, 0.6], [x, y, 9.6], 0.6, 0.6, 6, HW_VERMILION);
    }
  }
  b.box([0, 0, 9], 13.6, 9.6, 0.8, 0, HW_VERMILION);
  const profile: [number, number][] = [
    [-7.6, 9.4],
    [0, 14.2],
    [7.6, 9.4],
  ];
  roof(b, profile, 9.2, HW_BARK);
  ends(b, profile, 7.2, HW_WOOD);
  b.prism([-9.2, 0, 14.4], [9.2, 0, 14.4], 0.5, 0.5, 4, HW_BARK_DARK);
  // (the crossed boards out of each gable, the logs across the ridge)
  for (const x of [-8.6, 8.6]) {
    for (const s of [-1, 1]) {
      b.prism(
        [x, s * 2.6, 12.6],
        [x, -s * 1.6, 17.6],
        0.3,
        0.3,
        4,
        HW_BARK_DARK
      );
    }
  }
  for (const x of [-4.5, 0, 4.5]) {
    b.prism([x, -1.3, 14.9], [x, 1.3, 14.9], 0.55, 0.55, 6, HW_GOLD);
  }
  // (the door's bars, the rope and its paper zigzags)
  b.box([0, 4.05, 3.2], 5, 0.3, 5.2, 0, HW_VERMILION_DARK);
  for (const x of [-1.6, -0.5, 0.5, 1.6]) {
    b.box([x, 4.2, 3.4], 0.3, 0.3, 4.8, 0, HW_DARK);
  }
  b.prism([-5.6, 5, 8.4], [5.6, 5, 8.4], 0.55, 0.55, 5, HW_ROPE);
  for (const x of [-3.6, 0, 3.6]) {
    b.tri([x - 0.5, 5.1, 8], [x + 0.5, 5.1, 8], [x, 5.15, 6.2], HW_PAPER, true);
  }
  // (the steps up to it, the offering box)
  for (let k = 0; k < 3; k++) {
    b.box([0, 6.6 + k * 1.3, -1], 6, 1.4, 3.6 - k * 1.1, 0, HW_STONE);
  }
  b.box([0, 8.6, 2.6], 4.2, 1.8, 1.8, 0, HW_WOOD_DARK);
  b.box([0, 8.6, 4.4], 4.6, 2.2, 0.4, 0, HW_DARK);
}

/**
 * The purification fountain: a stone basin full of water, a bamboo spout, under a
 * small gable roof on four vermilion posts
 */
function highFountain(b: LowPolyBuilder) {
  b.box([0, 0, -1], 6, 3.2, 3.2, 0, HW_STONE);
  quad(
    b,
    [-2.5, -1.1, 2.25],
    [2.5, -1.1, 2.25],
    [2.5, 1.1, 2.25],
    [-2.5, 1.1, 2.25],
    HW_WATER
  );
  b.prism([-3.4, -0.4, 4.2], [-1.4, -0.2, 3.4], 0.3, 0.3, 5, "#8aa04a");
  for (const x of [-3.4, 3.4]) {
    for (const y of [-2.2, 2.2]) {
      b.prism([x, y, -1], [x, y, 6.6], 0.35, 0.35, 4, HW_VERMILION);
    }
  }
  const profile: [number, number][] = [
    [-3.4, 6.4],
    [0, 8.6],
    [3.4, 6.4],
  ];
  roof(b, profile, 4.4, HW_BARK);
  ends(b, profile, 3.6, HW_WOOD);
}

/** A white fox on its stone pedestal, sitting, facing +y, its red bib, its tail up */
function highFox(b: LowPolyBuilder) {
  b.box([0, 0, -1], 3, 3, 3.2, 0, HW_STONE);
  b.box([0, 0, 2.2], 3.3, 3.3, 0.4, 0, HW_STONE_DARK);
  b.prism([0, -0.2, 2.6], [0, 0.2, 5.6], 1, 0.6, 6, HW_FOX);
  b.box([0, 0.4, 5.4], 1.3, 1.3, 1.2, 0, HW_FOX);
  b.prism([0, 0.9, 5.9], [0, 1.9, 5.8], 0.45, 0.15, 4, HW_FOX);
  for (const x of [-0.45, 0.45]) {
    b.tri(
      [x - 0.3, 0.3, 6.6],
      [x + 0.3, 0.3, 6.6],
      [x, 0.2, 7.5],
      HW_FOX,
      true
    );
  }
  b.tri([-0.8, 0.75, 4.6], [0.8, 0.75, 4.6], [0, 1.2, 3.6], HW_BIB, true);
  b.prism([0, -0.9, 3], [0, -1.4, 5.6], 0.55, 0.3, 4, HW_FOX);
  b.blob([0, -1.3, 5.8], 0.4, 0.5, HW_PAPER, 0.1);
}

/** The wishes' rack (along x): two posts, a little roof, rows of small plaques */
function highWishes(b: LowPolyBuilder) {
  for (const x of [-4, 4]) {
    b.prism([x, 0, -1], [x, 0, 6.2], 0.3, 0.3, 4, HW_WOOD_DARK);
  }
  for (const [row, z] of [2.4, 4.4].entries()) {
    b.box([0, 0, z], 8.4, 0.3, 0.3, 0, HW_WOOD_DARK);
    for (let k = 0; k < 7; k++) {
      const x = -3.3 + k * 1.1;
      b.box([x, 0.25, z - 1.3], 0.9, 0.15, 1.2, 0, HW_WOOD);
      b.box([x, 0.34, z - 0.9], 0.4, 0.05, 0.4, 0, HW_MARKS[(k + 2 * row) % 5]);
    }
  }
  const profile: [number, number][] = [
    [-0.9, 6],
    [0, 6.8],
    [0.9, 6],
  ];
  roof(b, profile, 4.8, HW_BARK);
}

/**
 * A ring of dressed stones round an ellipse (half sizes rx, ry), from z0 to z1: `n`
 * blocks set along it, `thick` across, alternately pale and dark; capped with flat
 * slabs (`cap`: their colour) a little proud of the wall, uneven, a rounded stone
 * on every fourth, but where `gap` (its angle, radians, and the height its block
 * stops at: the front's spill) leaves a notch
 */
function stoneRing(
  b: LowPolyBuilder,
  rx: number,
  ry: number,
  z0: number,
  z1: number,
  thick: number,
  n: number,
  cap: string,
  gap?: { a: number; z: number }
) {
  const length = ((2 * Math.PI * Math.hypot(rx, ry)) / Math.SQRT2 / n) * 1.12;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const r = Math.atan2(ry * c, -rx * s);
    const color = k % 3 ? HW_STONE : HW_STONE_DARK;
    const off = gap ? Math.abs(a - gap.a) % (2 * Math.PI) : Math.PI;
    const notch = gap && Math.min(off, 2 * Math.PI - off) < Math.PI / n;
    const lift = (((k * 7) % 3) - 1) * 0.12;
    const top = notch ? gap.z : z1 - 0.5 + lift;
    b.box([c * rx, s * ry, z0], length, thick, top - z0, r, color);
    if (!notch) {
      b.box([c * rx, s * ry, top], length * 0.96, thick + 0.5, 0.5, r, cap);
      if (k % 4 === 1) {
        const out = 1 + (thick * 0.4) / Math.hypot(rx, ry);
        b.blob([c * rx * out, s * ry * out, top + 0.6], 1.1, 0.8, color, 0.3);
      }
    }
  }
}

/** A hot spring's water: an ellipse (half sizes rx, ry) at z, turquoise, deeper in
 * its middle, glowing a little (bright: warm, the snow never lies on it) */
function springWater(b: LowPolyBuilder, rx: number, ry: number, z: number) {
  const n = 14;
  for (let k = 0; k < n; k++) {
    const [a0, a1] = [(k / n) * Math.PI * 2, ((k + 1) / n) * Math.PI * 2];
    const ring = (a: number, f: number, dz: number): Vec => [
      Math.cos(a) * rx * f,
      Math.sin(a) * ry * f,
      z + dz,
    ];
    b.tri([0, 0, z], ring(a0, 1, 0), ring(a1, 1, 0), HW_WATER, false, true);
    b.tri(
      [0, 0, z + 0.05],
      ring(a0, 0.5, 0.05),
      ring(a1, 0.5, 0.05),
      HW_WATER_DEEP,
      false,
      true
    );
  }
}

/**
 * A hot spring's pool: its turquoise water raised in a basin of dressed stones (its
 * rim at the kart's eye: the water seen over it from the kart), flat slabs capping
 * it, a broad sitting stone at its +x end (the macaques', hub-wildlife.ts
 * MACAQUE_RING), boulders round its foot
 */
function highPool(b: LowPolyBuilder) {
  const { rx, ry, rim, water } = HIGH_SITE.pool;
  b.box([0, 0, -1], 1.38 * rx, 1.38 * ry, water - 0.6, 0, HW_STONE_DARK);
  stoneRing(b, rx, ry, -1, rim, 2.6, 14, HW_STONE_PALE);
  springWater(b, rx - 1.2, ry - 1.2, water);
  b.box([rx + 0.4, 0, rim - 0.7], 4.4, 5.4, 0.75, 0.05, HW_STONE_PALE);
  for (const [x, y, r] of [
    [rx - 1.5, ry + 0.4, 2.4],
    [-rx - 0.4, ry - 1.6, 2.6],
    [-rx + 1, -ry - 0.2, 2.2],
    [rx + 1.6, -ry + 1, 2],
  ]) {
    b.blob([x, y, 0], r, r * 0.9, HW_STONE_PALE, 0.3);
  }
}

/**
 * The hot springs' upper basin: raised on a plinth of dressed stones (two courses), its
 * water higher than the pools', spilling over a notch at its front (+y) down the wall
 * in a turquoise sheet to a foam of white at its foot (into the pool below it); a few
 * stone steps up its side (+x)
 */
function highTerrace(b: LowPolyBuilder) {
  const { rx, ry, rim, water } = HIGH_SITE.terrace;
  b.box([0, 0, -1.5], 1.38 * rx, 1.38 * ry, water - 0.4, 0, HW_STONE_DARK);
  stoneRing(b, rx + 0.5, ry + 0.5, -1.5, rim * 0.55, 3.2, 16, HW_STONE_DARK);
  stoneRing(b, rx, ry, rim * 0.55 - 0.5, rim, 2.6, 16, HW_STONE_PALE, {
    a: Math.PI / 2,
    z: water - 0.5,
  });
  springWater(b, rx - 1.2, ry - 1.2, water);
  // (the spill: a lip in the notch, the sheet falling down the wall, its foam)
  b.box([0, ry - 0.4, water - 0.5], 3.2, 2.2, 0.5, 0, HW_WATER);
  quad(
    b,
    [-1.5, ry + 0.7, water],
    [1.5, ry + 0.7, water],
    [1.9, ry + 2.6, 0.4],
    [-1.9, ry + 2.6, 0.4],
    HW_WATER,
    true,
    true
  );
  b.blob([0, ry + 2.8, 0.2], 2.2, 0.8, HW_FOAM, 0.3);
  // (its steps up the side)
  for (let k = 0; k < 3; k++) {
    b.box(
      [rx + 3.6 - k * 1.3, 1, -1],
      1.6,
      3.4,
      1 + ((k + 1) * (rim - 1)) / 3,
      0,
      k % 2 ? HW_STONE : HW_STONE_PALE
    );
  }
}

/**
 * The bathhouse: plank walls on a stone footing, a dark tiled roof along x, its
 * indigo curtain at the door (+y), a paper lantern hung by it, lit at night (bright)
 */
function highBathhouse(b: LowPolyBuilder) {
  b.box([0, 0, -3], 15, 10, 4, 0, HW_STONE_DARK);
  b.box([0, 0, 1], 14, 9, 7, 0, HW_WOOD);
  for (const x of [-7, -2.4, 2.4, 7]) {
    b.box([x, 0, 1], 0.6, 9.3, 7, 0, HW_WOOD_DARK);
  }
  const profile: [number, number][] = [
    [-6.2, 7.6],
    [0, 11.4],
    [6.2, 7.6],
  ];
  roof(b, profile, 8.6, HW_TILE);
  ends(b, profile, 6.8, HW_WOOD);
  b.prism([-8.8, 0, 11.6], [8.8, 0, 11.6], 0.5, 0.5, 4, HW_TILE_DARK);
  // (the door's curtain, split in three, its white mark)
  for (const x of [-1.6, 0, 1.6]) {
    quad(
      b,
      [x - 0.75, 4.75, 7.6],
      [x + 0.75, 4.75, 7.6],
      [x + 0.75, 4.75, 4.4],
      [x - 0.75, 4.75, 4.4],
      HW_NOREN,
      false,
      true
    );
  }
  b.box([0, 4.6, 5.4], 1, 0.3, 1, 0, HW_PAPER);
  b.box([0, 4.6, 1], 4.4, 0.3, 3.4, 0, HW_DARK);
  // (the lantern by the door)
  b.prism([3.8, 5.4, 7.6], [3.8, 5.4, 6.6], 0.1, 0.1, 3, HW_DARK);
  drum(b, 3.8, 5.4, 4.8, 6.6, 0.7, 0.7, 6, HW_LIGHT, HW_LIGHT, true);
  for (const x of [-4.6, 4.6]) {
    b.box([x, 4.6, 3.6], 2.2, 0.3, 1.6, 0, HW_PAPER);
  }
}

/**
 * The sawmill: an open shed of six posts under a plank roof along x; under it a log
 * on its carriage running on two rails, the big circular saw in its frame, sawdust
 * heaped, sawn planks stacked
 */
function highSawmill(b: LowPolyBuilder) {
  b.box([0, 0, -1.6], 24, 11, 2, 0, HW_WOOD_DARK);
  for (const x of [-11, 0, 11]) {
    for (const y of [-5, 5]) {
      b.prism([x, y, 0], [x, y, 10], 0.6, 0.6, 4, HW_WOOD_DARK);
    }
  }
  const profile: [number, number][] = [
    [-7, 9.6],
    [0, 13.2],
    [7, 9.6],
  ];
  roof(b, profile, 12.6, HW_WOOD);
  ends(b, profile, 11.6, HW_WOOD_DARK);
  b.prism([-12.6, 0, 13.4], [12.6, 0, 13.4], 0.4, 0.4, 4, HW_WOOD_DARK);
  for (const y of [-1.2, 1.2]) {
    b.box([0, y, 0.4], 22, 0.4, 0.4, 0, HW_IRON);
  }
  b.box([-4, 0, 0.8], 9, 3.2, 0.8, 0, HW_WOOD_DARK);
  b.prism([-9.5, 0, 3.2], [1.2, 0, 3.2], 1.6, 1.6, 7, HW_LOG, HW_LOG_END);
  // (the saw: its frame, its blade upright across the log's way)
  b.box([4, 0, 0.4], 2, 5, 2.4, 0, HW_IRON);
  disc(b, [4, 0, 4.6], 0, 1, 3.4, 12, HW_BLADE);
  b.prism([4, -2.6, 4.6], [4, 2.6, 4.6], 0.35, 0.35, 5, HW_IRON);
  b.blob([6.4, 3, 0.2], 2.2, 1.2, HW_SAWDUST, 0.3);
  for (let k = 0; k < 4; k++) {
    b.box([7.6, -2.6, 0.4 + k * 0.6], 6, 2.6, 0.55, 0.04 * k, HW_LOG_END);
  }
}

/** A pile of logs along x, three, two then one, their sawn ends pale, held by stakes */
function highLogpile(b: LowPolyBuilder) {
  for (const [y, z, n] of [
    [0, 1, 3],
    [0, 3.1, 2],
    [0, 5.2, 1],
  ]) {
    for (let k = 0; k < n; k++) {
      const yy = y + (k - (n - 1) / 2) * 2.3;
      b.prism([-6, yy, z], [6, yy, z], 1.15, 1.15, 6, HW_LOG, HW_LOG_END);
      b.prism([6, yy, z], [-6, yy, z], 1.15, 1.15, 6, HW_LOG, HW_LOG_END);
    }
  }
  for (const x of [-6.4, 6.4]) {
    for (const y of [-3, 3]) {
      b.prism([x, y, -1], [x, y, 4.6], 0.25, 0.2, 4, HW_WOOD_DARK);
    }
  }
}

/**
 * The woodcutter's corner: a chopping stump, its axe stuck in it, split logs round
 * it; a sawhorse holding a log, a bucksaw against it
 */
function highChopping(b: LowPolyBuilder) {
  drum(b, -1.6, 0, -0.5, 2, 1.5, 1.4, 7, HW_LOG, HW_LOG_END);
  b.prism([-1.4, 0, 2.2], [-0.2, 0.4, 4.4], 0.16, 0.16, 4, HW_WOOD);
  b.box([-1.5, 0, 1.8], 0.25, 1.1, 0.8, 0, HW_IRON);
  for (const [x, y, a] of [
    [-3.2, 1.2, 0.4],
    [-0.4, -1.6, 1.2],
  ]) {
    b.box([x, y, 0], 1.6, 0.8, 0.8, a, HW_LOG_END);
  }
  for (const x of [1.6, 3.6]) {
    for (const s of [-1, 1]) {
      b.prism(
        [x, s * 0.9, -0.4],
        [x, -s * 0.5, 2.4],
        0.16,
        0.16,
        4,
        HW_WOOD_DARK
      );
    }
  }
  b.prism([0.6, 0, 2.5], [4.6, 0, 2.5], 0.65, 0.65, 6, HW_LOG, HW_LOG_END);
  b.prism([4.6, 1, 0], [4.8, 1.2, 2.6], 0.12, 0.12, 3, HW_IRON);
}

/**
 * The semaphore: a stone footing, its tall mast and its ladder, a railed platform
 * halfway, the regulator beam at its top set at an angle, an arm at each of its ends
 * (black, their tips white), a pennant
 */
function highSemaphore(b: LowPolyBuilder) {
  b.box([0, 0, -3], 7, 7, 5, 0, HW_STONE_DARK);
  b.box([0, 0, 2], 5, 5, 1, 0, HW_STONE);
  b.prism([0, 0, 3], [0, 0, 33], 0.9, 0.7, 4, HW_WOOD_DARK);
  for (const x of [-0.6, 0.6]) {
    b.prism([x, 1.4, 3], [x, 1.4, 21], 0.12, 0.12, 3, HW_WOOD);
  }
  for (let z = 4; z < 21; z += 1.6) {
    b.box([0, 1.4, z], 1.3, 0.15, 0.15, 0, HW_WOOD);
  }
  b.box([0, 0, 21], 5.6, 5.6, 0.5, 0, HW_WOOD);
  for (const s of [-1, 1]) {
    b.box([0, s * 2.7, 22.2], 5.6, 0.2, 0.25, 0, HW_WOOD_DARK);
    b.box([s * 2.7, 0, 22.2], 0.2, 5.6, 0.25, 0, HW_WOOD_DARK);
  }
  const tilt = 0.35;
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  const top = 31;
  b.prism(
    [-7 * c, 0.9, top - 7 * s],
    [7 * c, 0.9, top + 7 * s],
    0.45,
    0.45,
    4,
    HW_DARK
  );
  for (const k of [-1, 1]) {
    const [ex, ez] = [7 * c * k, top + 7 * s * k];
    const [dx, dz] = k > 0 ? [-0.2, -1] : [0.6, 0.8];
    b.prism(
      [ex, 1.2, ez],
      [ex + dx * 3.6, 1.2, ez + dz * 3.6],
      0.3,
      0.3,
      4,
      HW_DARK
    );
    b.prism(
      [ex + dx * 3.6, 1.2, ez + dz * 3.6],
      [ex + dx * 4.8, 1.2, ez + dz * 4.8],
      0.3,
      0.3,
      4,
      HW_PAPER
    );
  }
  b.prism([0, 0, 33], [0, 0, 37], 0.15, 0.1, 3, HW_DARK);
  b.tri([0, 0, 37], [0, 0, 35.4], [3, 0, 36.4], HW_VERMILION, true);
}

/**
 * The north-west heights' places (tools/hub/highlands_west.py), one piece per variant
 * (the prop's 6th number, a bit each, HIGH_SITE.bits), each within its solid
 * (island.ts SOLID_VARIANTS): the fox shrine's hall (1), its fountain (2), a white
 * fox (4), the wishes' rack (8), a hot spring's pool (16), the bathhouse (32), the
 * sawmill (64), a pile of logs (128), the woodcutter's stump and sawhorse (256), the
 * semaphore (512), the hot springs' upper basin (1024)
 */
function highSiteParts(b: LowPolyBuilder, part: PropPart) {
  const bits = HIGH_SITE.bits;
  part(bits.shrine, 1, 0, () => highShrine(b));
  part(bits.fountain, 1, 0, () => highFountain(b));
  part(bits.fox, 1, 0, () => highFox(b));
  part(bits.wishes, 1, 0, () => highWishes(b));
  part(bits.pool, 1, 0, () => highPool(b));
  part(bits.bathhouse, 1, 0, () => highBathhouse(b));
  part(bits.sawmill, 1, 0, () => highSawmill(b));
  part(bits.logpile, 1, 0, () => highLogpile(b));
  part(bits.chopping, 1, 0, () => highChopping(b));
  part(bits.semaphore, 1, 0, () => highSemaphore(b));
  part(bits.terrace, 1, 0, () => highTerrace(b));
}

// ---- The open lands' places (tools/hub/open_lands.py) ----

const OP_CREAM = "#f2ead8";
const OP_RED = "#d8443a";
const OP_RED_DARK = "#a52f28";
const OP_CHROME = "#c9ced4";
const OP_CHROME_DARK = "#8a9098";
const OP_CONCRETE = "#b9b2a4";
const OP_DARK = "#2a2a30";
const OP_GLASS = "#3a4a5a";
const OP_WINDOW = "#ffe2a0";
const OP_NEON_PINK = "#ff5cbe";
const OP_NEON_CYAN = "#5cf0ff";
const OP_NEON_YELLOW = "#ffe45c";
const OP_SIGN = "#23305a";
const OP_STEEL = "#7d838a";
const OP_TANK = "#b8c0c6";
const OP_PAINT = "#6aa6c8";
const OP_TYRE = "#232326";
/** The planted cars' tags, in turn */
const OP_TAGS = [
  "#ff5cbe",
  "#5cf0ff",
  "#ffe45c",
  "#7be05a",
  "#ff9a3a",
  "#f4f1ea",
];
const OP_WOOD = "#b48a58";
const OP_WOOD_DARK = "#6c4b2e";
const OP_PLANK = "#c9a06a";
const OP_STRIPE = "#f4efe4";
const OP_BULB = "#ffc46e";
const OP_BULB_PINK = "#ffb0c8";
const OP_BOAT = "#3f78b0";
const OP_HIVES = ["#f2c84a", "#7fb6e0", "#f4f1ea"];
const OP_HONEY = "#e8a52a";
const OP_ROOF_TILE = "#b5523a";
const OP_ORANGE = "#e8742e";
const OP_WHITE = "#eeeeea";
const OP_SOLAR = "#2c3f74";
const OP_BEACON = "#ff3a2e";

/**
 * A box from its six bounds moved by `at` (a point's own transform: the planted cars'
 * tilt), each face drawn both ways (a tilted box's winding not worked out)
 */
function openBox(
  b: LowPolyBuilder,
  [x0, x1, y0, y1, z0, z1]: readonly number[],
  color: string,
  at: (p: Vec) => Vec,
  bright = false
) {
  const c = (x: number, y: number, z: number) => at([x, y, z]);
  const faces: [Vec, Vec, Vec, Vec][] = [
    [c(x0, y0, z1), c(x1, y0, z1), c(x1, y1, z1), c(x0, y1, z1)],
    [c(x0, y0, z0), c(x1, y0, z0), c(x1, y0, z1), c(x0, y0, z1)],
    [c(x1, y1, z0), c(x0, y1, z0), c(x0, y1, z1), c(x1, y1, z1)],
    [c(x1, y0, z0), c(x1, y1, z0), c(x1, y1, z1), c(x1, y0, z1)],
    [c(x0, y1, z0), c(x0, y0, z0), c(x0, y0, z1), c(x0, y1, z1)],
    [c(x0, y0, z0), c(x0, y1, z0), c(x1, y1, z0), c(x1, y0, z0)],
  ];
  for (const [p0, p1, p2, p3] of faces) {
    quad(b, p0, p1, p2, p3, color, bright, true);
  }
}

/**
 * The roadside diner: a cream body on a chrome plinth, a red band round it, its long
 * row of big windows on the front (+y, lit at night: bright) under a striped awning,
 * its glass door, a flat roof with a red sign board and its neon letters (lit), an air
 * unit
 */
function openDiner(b: LowPolyBuilder) {
  b.box([0, 0, -2], 24, 12.4, 2.6, 0, OP_CHROME_DARK);
  b.box([0, 0, 0.6], 23, 11, 7, 0, OP_CREAM);
  b.box([0, 0, 2], 23.4, 11.4, 1, 0, OP_RED);
  b.box([0, 0, 7.4], 24, 12, 0.9, 0, OP_CHROME);
  b.box([0, 0, 8.3], 23.2, 11.2, 0.4, 0, OP_RED_DARK);
  // (its windows on the front, lit, their frames between them)
  portBox(b, [-10.6, 6, 5.5, 5.75, 3.2, 6.4], OP_WINDOW, true);
  for (let x = -10.6; x <= 6.1; x += 3.3) {
    b.box([x, 5.75, 3.1], 0.4, 0.3, 3.4, 0, OP_CHROME);
  }
  // (and on its sides)
  for (const s of [-1, 1]) {
    portBox(
      b,
      [s * 11.55 - 0.1, s * 11.55 + 0.1, -3, 3, 3.2, 6.4],
      OP_WINDOW,
      true
    );
  }
  // (the door: glass in a chrome frame, two steps)
  b.box([8.6, 5.6, 0.6], 3, 0.4, 5.8, 0, OP_CHROME);
  portBox(b, [7.5, 9.7, 5.8, 6, 0.9, 6], OP_GLASS);
  b.box([8.6, 6.6, -0.6], 4, 1.8, 1.2, 0, OP_CONCRETE);
  // (the striped awning over the windows)
  for (let k = 0; k < 8; k++) {
    const x0 = -11 + k * 2.2;
    quad(
      b,
      [x0, 5.6, 7.2],
      [x0 + 2.2, 5.6, 7.2],
      [x0 + 2.2, 7.6, 6.2],
      [x0, 7.6, 6.2],
      k % 2 ? OP_STRIPE : OP_RED,
      false,
      true
    );
  }
  // (the sign board on the roof, its neon letters lit)
  for (const x of [-5, 5]) {
    b.prism([x, -1, 8.6], [x, -1, 10], 0.25, 0.25, 4, OP_STEEL);
  }
  b.box([0, -1, 10], 14, 0.8, 3.4, 0, OP_RED);
  for (let k = 0; k < 5; k++) {
    const x = -5.6 + k * 2.4;
    portBox(
      b,
      [x, x + 1.4, -0.62, -0.5, 10.6, 12.8],
      k % 2 ? OP_NEON_CYAN : OP_NEON_YELLOW,
      true
    );
  }
  // (an air unit at the back)
  b.box([-7, -3.5, 8.7], 3.4, 2.6, 1.8, 0, OP_CHROME_DARK);
}

/**
 * The filling station's pumps: a concrete island, two red pumps on it (their lit
 * displays, a hose each), under a white canopy on four posts (its red edge, its lights
 * underneath lit): the kart drives under it, round the island
 */
function openPumps(b: LowPolyBuilder) {
  b.box([0, 0, -0.6], 13, 3.4, 1.2, 0, OP_CONCRETE);
  for (const x of [-3.6, 3.6]) {
    b.box([x, 0, 0.6], 2.2, 1.5, 4.4, 0, OP_RED);
    b.box([x, 0, 5], 2.4, 1.7, 0.5, 0, OP_CREAM);
    for (const s of [-1, 1]) {
      portBox(
        b,
        [x - 0.7, x + 0.7, s * 0.76 - 0.04, s * 0.76 + 0.04, 3.3, 4.4],
        OP_NEON_YELLOW,
        true
      );
    }
    b.prism([x + 1.1, 0.5, 3.6], [x + 1.6, 0.9, 1.4], 0.12, 0.12, 4, OP_DARK);
  }
  for (const x of [-7.6, 7.6]) {
    for (const y of [-4.6, 4.6]) {
      b.prism([x, y, -0.6], [x, y, 10], 0.45, 0.45, 6, OP_CHROME);
    }
  }
  b.box([0, 0, 10], 18, 12, 1.3, 0, OP_WHITE);
  b.box([0, 0, 10.3], 18.3, 12.3, 0.7, 0, OP_RED);
  for (const x of [-4.5, 4.5]) {
    for (const y of [-3, 3]) {
      portBox(
        b,
        [x - 1.6, x + 1.6, y - 0.8, y + 0.8, 9.9, 10],
        OP_WINDOW,
        true
      );
    }
  }
}

/**
 * The tall neon sign by the road: its steel pole, a dark blue board framed in pink neon,
 * a cyan arrow pointing down at the station and a yellow star on top (lit: bright,
 * seen from afar at night)
 */
function openSign(b: LowPolyBuilder) {
  b.prism([0, 0, -1], [0, 0, 19], 0.6, 0.45, 6, OP_STEEL);
  b.box([0, 0, 19], 11, 1, 7.4, 0, OP_SIGN);
  for (const s of [-1, 1]) {
    const y = s * 0.55;
    portBox(b, [-5.5, 5.5, y - 0.05, y + 0.05, 19, 19.4], OP_NEON_PINK, true);
    portBox(b, [-5.5, 5.5, y - 0.05, y + 0.05, 26, 26.4], OP_NEON_PINK, true);
    portBox(b, [-5.5, -5.1, y - 0.05, y + 0.05, 19, 26.4], OP_NEON_PINK, true);
    portBox(b, [5.1, 5.5, y - 0.05, y + 0.05, 19, 26.4], OP_NEON_PINK, true);
    // (the arrow, its shaft and its head toward the pumps: +x, open_lands.py)
    portBox(b, [-2.6, 3, y - 0.06, y + 0.06, 22.2, 23.2], OP_NEON_CYAN, true);
    b.tri(
      [4.6, y, 22.7],
      [2.8, y, 24.4],
      [2.8, y, 21],
      OP_NEON_CYAN,
      true,
      true
    );
  }
  // (the star on top, its five points)
  const points: Vec[] = [];
  for (let k = 0; k < 10; k++) {
    const a = Math.PI / 2 + (k * Math.PI) / 5;
    const r = k % 2 ? 1.3 : 3.2;
    points.push([Math.cos(a) * r, 0, 30.2 + Math.sin(a) * r]);
  }
  for (let k = 0; k < 10; k++) {
    b.tri(
      [0, 0, 30.2],
      points[k],
      points[(k + 1) % 10],
      OP_NEON_YELLOW,
      true,
      true
    );
  }
  b.prism([0, 0, 26.4], [0, 0, 27.4], 0.3, 0.3, 4, OP_STEEL);
}

/** The water tower: four steel legs braced, a silver tank, its cone roof, a ladder */
function openTank(b: LowPolyBuilder) {
  for (const x of [-3.6, 3.6]) {
    for (const y of [-3.6, 3.6]) {
      b.prism([x, y, -1], [x * 0.72, y * 0.72, 16], 0.35, 0.3, 4, OP_STEEL);
    }
  }
  for (const z of [5, 11]) {
    const k = 1 - (z / 17) * 0.28;
    for (const s of [-1, 1]) {
      b.box([0, s * 3.6 * k, z], 7.2 * k, 0.25, 0.25, 0, OP_STEEL);
      b.box([s * 3.6 * k, 0, z], 0.25, 7.2 * k, 0.25, 0, OP_STEEL);
    }
  }
  drum(b, 0, 0, 16, 16.8, 4.4, 4.4, 10, OP_CHROME_DARK);
  drum(b, 0, 0, 16.8, 23.4, 4.2, 4.2, 10, OP_TANK);
  drum(b, 0, 0, 20.2, 21.2, 4.3, 4.3, 10, OP_RED);
  drum(b, 0, 0, 23.4, 26.4, 4.5, 0.4, 10, OP_CHROME_DARK);
  for (const x of [-0.6, 0.6]) {
    b.box([x, 4.4, 4], 0.15, 0.15, 19.4, 0, OP_DARK);
  }
}

/**
 * A car planted nose down in the sand (its rear wheels to the sky, leaning ~58°): an
 * old long body with its tail fins and chrome bumper, its cabin, its tyres, tags of
 * every colour all over it
 */
function openCar(b: LowPolyBuilder) {
  const a = (58 * Math.PI) / 180;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  // (built lying along y, its nose at -5; turned up about its nose, sunk 2.2 deep,
  // centred over its foot)
  const at = ([x, y, z]: Vec): Vec => [
    x,
    (y + 5) * ca - z * sa - 2.4,
    (y + 5) * sa + z * ca - 2.2,
  ];
  openBox(b, [-1.9, 1.9, -5, 5, 0.6, 1.9], OP_PAINT, at);
  openBox(b, [-1.6, 1.6, -1.2, 2.4, 1.9, 3.1], OP_GLASS, at);
  openBox(b, [-1.65, 1.65, -0.9, 2.1, 3.1, 3.3], OP_PAINT, at);
  for (const s of [-1, 1]) {
    openBox(b, [s * 1.7 - 0.15, s * 1.7 + 0.15, 3, 5, 1.9, 2.9], OP_PAINT, at);
    for (const y of [-3.3, 3.3]) {
      openBox(
        b,
        [s * 1.95 - 0.35, s * 1.95 + 0.35, y - 0.7, y + 0.7, 0, 1.4],
        OP_TYRE,
        at
      );
    }
    openBox(b, [s * 1.3 - 0.4, s * 1.3 + 0.4, 5, 5.1, 1.2, 1.6], OP_BEACON, at);
  }
  openBox(b, [-2, 2, 5, 5.3, 0.6, 1.1], OP_CHROME, at);
  // (its tags: patches of paint on its sides, its roof and its boot)
  let k = 0;
  for (const s of [-1, 1]) {
    for (const [y, z, l, h] of [
      [-3.8, 1.2, 1.8, 0.6],
      [-1.4, 0.8, 2.2, 0.8],
      [1, 1.3, 1.6, 0.5],
      [3.4, 1, 1.4, 0.7],
    ]) {
      const x = s * 1.92;
      openBox(
        b,
        [x - 0.04, x + 0.04, y - l / 2, y + l / 2, z - h / 2, z + h / 2],
        OP_TAGS[k++ % OP_TAGS.length],
        at
      );
    }
  }
  for (const [x, y, w, l] of [
    [-0.6, 0.4, 1.4, 1.6],
    [0.7, 1.4, 1, 1],
    [0.2, 4.1, 2.4, 1.2],
    [-0.9, -3.6, 1.6, 1.4],
  ]) {
    const z = y > 2.4 || y < -1.2 ? 1.92 : 3.32;
    openBox(
      b,
      [x - w / 2, x + w / 2, y - l / 2, y + l / 2, z, z + 0.05],
      OP_TAGS[k++ % OP_TAGS.length],
      at
    );
  }
  // (the sand heaped round where it went in)
  b.blob([0, -2.2, -0.6], 3, 1.2, "#e2c48c", 0.25);
}

/**
 * The guinguette's pavilion: a plank dance floor, timber posts, a gabled roof striped
 * red and white along x, pennants along its front eave and bulbs under it (lit), the
 * bar at its back with its bottles; open on its front (+y): the kart rolls onto the
 * floor
 */
function openPavilion(b: LowPolyBuilder) {
  b.box([0, 0, -1.2], 24, 18, 1.8, 0, OP_WOOD_DARK);
  for (let y = -8; y <= 8; y += 2) {
    b.box([0, y, 0.6], 23.6, 0.12, 0.02, 0, OP_WOOD);
  }
  for (const x of [-11, 0, 11]) {
    for (const y of [-8, 8]) {
      if (x === 0 && y === 8) {
        continue;
      }
      b.prism([x, y, 0.6], [x, y, 9], 0.5, 0.45, 6, OP_WOOD);
    }
  }
  // (the bar: its counter, its top, the shelf of bottles behind)
  b.box([0, -6.4, 0.6], 13, 2.2, 3.6, 0, OP_WOOD_DARK);
  b.box([0, -6.4, 4.2], 13.6, 2.6, 0.4, 0, OP_PLANK);
  b.box([0, -8.3, 0.6], 13, 0.8, 6, 0, OP_WOOD);
  for (let k = 0; k < 9; k++) {
    b.box(
      [-5.6 + k * 1.4, -7.8, 4.4],
      0.5,
      0.5,
      1.2,
      0,
      OP_TAGS[k % OP_TAGS.length]
    );
  }
  // (the roof: its slopes striped along x, its gables)
  const eave = 9;
  const ridge = 13.4;
  const half = 10.4;
  for (let k = 0; k < 10; k++) {
    const x0 = -12.5 + k * 2.5;
    const x1 = x0 + 2.5;
    const color = k % 2 ? OP_STRIPE : OP_RED;
    quad(
      b,
      [x0, -half, eave],
      [x1, -half, eave],
      [x1, 0, ridge],
      [x0, 0, ridge],
      color,
      false,
      true
    );
    quad(
      b,
      [x0, half, eave],
      [x0, 0, ridge],
      [x1, 0, ridge],
      [x1, half, eave],
      color,
      false,
      true
    );
  }
  for (const x of [-12.5, 12.5]) {
    b.tri(
      [x, -half + 1, eave],
      [x, half - 1, eave],
      [x, 0, ridge - 0.4],
      OP_CREAM,
      true
    );
  }
  b.box([0, 0, 9], 25, 0.6, 0.6, 0, OP_WOOD_DARK);
  for (const y of [-8, 8]) {
    b.box([0, y, 8.6], 23, 0.5, 0.5, 0, OP_WOOD_DARK);
  }
  // (the pennants and the bulbs along its front)
  for (let k = 0; k < 12; k++) {
    const x = -11 + k * 2;
    b.tri(
      [x - 0.8, half - 0.2, eave - 0.1],
      [x + 0.8, half - 0.2, eave - 0.1],
      [x, half - 0.1, eave - 1.6],
      OP_TAGS[k % OP_TAGS.length],
      true
    );
    portBox(
      b,
      [x + 0.7, x + 1.3, 8.2, 8.8, 7.6, 8.2],
      k % 3 ? OP_BULB : OP_BULB_PINK,
      true
    );
  }
}

/**
 * A string of bulbs between two poles (along x), sagging, its bulbs lit (bright): the
 * kart drives under it
 */
function openBulbs(b: LowPolyBuilder) {
  const half = 12;
  for (const x of [-half, half]) {
    b.prism([x, 0, -1], [x, 0, 10.6], 0.3, 0.24, 4, OP_WOOD_DARK);
  }
  const z = (x: number) => 10 - 2.6 * (1 - (x / half) ** 2);
  const n = 12;
  for (let k = 0; k < n; k++) {
    const x0 = -half + (k * 2 * half) / n;
    const x1 = x0 + (2 * half) / n;
    b.prism([x0, 0, z(x0)], [x1, 0, z(x1)], 0.06, 0.06, 3, OP_DARK);
    const mid = (x0 + x1) / 2;
    portBox(
      b,
      [mid - 0.35, mid + 0.35, -0.35, 0.35, z(mid) - 1, z(mid) - 0.3],
      k % 3 === 1 ? OP_BULB_PINK : OP_BULB,
      true
    );
  }
}

/** A bistro table under its parasol: round top, two chairs, the parasol's stripes */
function openTable(b: LowPolyBuilder) {
  b.prism([0, 0, -0.5], [0, 0, 3], 0.2, 0.2, 4, OP_DARK);
  drum(b, 0, 0, 3, 3.3, 1.6, 1.6, 8, OP_WHITE);
  for (const s of [-1, 1]) {
    b.box([s * 2.4, 0, -0.4], 1.4, 1.4, 2.2, 0, OP_WOOD_DARK);
    b.box([s * 3, 0, 1.8], 0.3, 1.4, 2, 0, OP_WOOD_DARK);
  }
  b.prism([0, 0, 3.3], [0, 0, 7.6], 0.12, 0.12, 4, OP_WOOD);
  const n = 8;
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2;
    const a1 = ((k + 1) / n) * Math.PI * 2;
    b.tri(
      [Math.cos(a0) * 2.8, Math.sin(a0) * 2.8, 6.4],
      [Math.cos(a1) * 2.8, Math.sin(a1) * 2.8, 6.4],
      [0, 0, 7.6],
      k % 2 ? OP_STRIPE : OP_RED,
      true
    );
  }
}

/** A rowboat pulled up on the bank (along y, its bow at -y): blue hull, its seats, oars */
function openBoat(b: LowPolyBuilder) {
  b.box([0, 0.2, -0.3], 2.4, 9, 0.8, 0, OP_WOOD_DARK);
  for (const s of [-1, 1]) {
    quad(
      b,
      [s * 1.2, -4.5, 0.4],
      [s * 1.2, 4.6, 0.4],
      [s * 2, 4.6, 1.9],
      [s * 2, -4, 1.9],
      OP_BOAT,
      false,
      true
    );
    b.tri([s * 1.2, -4.5, 0.4], [s * 2, -4, 1.9], [0, -6, 1.9], OP_BOAT, true);
    b.box([s * 2, 0.3, 1.9], 0.3, 8.6, 0.3, 0, OP_STRIPE);
  }
  quad(
    b,
    [-1.2, 4.6, 0.4],
    [1.2, 4.6, 0.4],
    [2, 4.6, 1.9],
    [-2, 4.6, 1.9],
    OP_BOAT,
    false,
    true
  );
  b.tri([-1.2, -4.5, 0.4], [1.2, -4.5, 0.4], [0, -6, 1.9], OP_BOAT, true);
  for (const y of [-2, 1.4, 3.8]) {
    b.box([0, y, 1.2], 3.4, 0.8, 0.25, 0, OP_PLANK);
  }
  for (const s of [-1, 1]) {
    b.prism([s * 0.6, -3.6, 1.6], [s * 0.9, 3.4, 1.6], 0.1, 0.1, 4, OP_WOOD);
    b.box([s * 0.9, 3.6, 1.5], 0.5, 1.4, 0.15, 0, OP_WOOD);
  }
}

/** A row of three beehives on their bench: painted boxes, their lids, their doors */
function openHives(b: LowPolyBuilder) {
  for (const y of [-0.9, 0.9]) {
    b.box([0, y, -0.6], 15, 0.5, 1.6, 0, OP_WOOD_DARK);
  }
  for (let k = 0; k < 3; k++) {
    const x = -5 + k * 5;
    const color = OP_HIVES[k];
    b.box([x, 0, 1], 3, 3, 1.2, 0, color);
    b.box([x, 0, 2.3], 3, 3, 1.2, 0, color);
    b.box([x, 0, 2.2], 3.1, 3.1, 0.12, 0, OP_WOOD_DARK);
    b.box([x, 0, 3.5], 3.6, 3.6, 0.5, 0, OP_WHITE);
    b.box([x, 0, 4], 3.2, 3.2, 0.3, 0, OP_CHROME_DARK);
    b.box([x, 1.52, 1.1], 1.4, 0.1, 0.3, 0, OP_DARK);
  }
}

/**
 * The beekeeper's honey hut: plank walls, a red tiled gable roof, its door and window,
 * a honey pot sign on its bracket, jars of honey on a little table by the door
 */
function openHoney(b: LowPolyBuilder) {
  b.box([0, 0, -1], 11.4, 8.4, 1.4, 0, OP_CONCRETE);
  b.box([0, 0, 0.4], 11, 8, 6.4, 0, OP_PLANK);
  for (let x = -4.5; x <= 4.6; x += 1.5) {
    b.box([x, 4.02, 0.4], 0.15, 0.1, 6.4, 0, OP_WOOD);
  }
  roof(
    b,
    [
      [-5.3, 6.4],
      [0, 9.6],
      [5.3, 6.4],
    ],
    6.4,
    OP_ROOF_TILE
  );
  ends(
    b,
    [
      [-4.1, 6.8],
      [0, 9.2],
      [4.1, 6.8],
    ],
    5.5,
    OP_PLANK
  );
  b.box([-2, 4.1, 0.4], 2.4, 0.3, 4.6, 0, OP_WOOD_DARK);
  b.box([2.6, 4.1, 2.8], 2, 0.3, 1.8, 0, OP_GLASS);
  // (the sign: a golden pot on a board hung from its bracket)
  b.box([5.9, 4.4, 5.4], 1.8, 0.2, 0.2, 0, OP_DARK);
  b.box([6.6, 4.4, 3.4], 1.6, 0.2, 1.8, 0, OP_WOOD);
  b.blob([6.6, 4.6, 4.2], 0.7, 0.6, OP_HONEY, 0.1);
  // (the jars' table)
  b.box([2.6, 5.4, -0.4], 3, 1.4, 2.6, 0, OP_WOOD_DARK);
  for (let k = 0; k < 4; k++) {
    b.box([1.6 + k * 0.7, 5.4, 2.2], 0.5, 0.5, 0.7, 0, OP_HONEY);
  }
}

/**
 * The volcanologists' observatory: a steel platform on four legs, its orange and white
 * hut, its windows (lit at night), a railing, the steps down to its front (+y), the
 * instruments on its roof: a small dish, an anemometer, a solar panel
 */
function openObservatory(b: LowPolyBuilder) {
  for (const x of [-7, 7]) {
    for (const y of [-5, 5]) {
      b.prism([x, y, -2], [x, y, 3.2], 0.4, 0.4, 4, OP_STEEL);
    }
  }
  b.box([0, 0, 3.2], 16, 12, 0.7, 0, OP_STEEL);
  b.box([-1, -1.4, 3.9], 12, 7.6, 5.8, 0, OP_WHITE);
  b.box([-1, -1.4, 6], 12.2, 7.8, 1.2, 0, OP_ORANGE);
  b.box([-1, -1.4, 9.7], 12.8, 8.4, 0.6, 0, OP_ORANGE);
  portBox(b, [-5.6, 1.4, 2.42, 2.55, 5, 7], OP_WINDOW, true);
  b.box([3.4, 2.5, 3.9], 2, 0.2, 4.4, 0, OP_DARK);
  // (its railing round the platform's front)
  for (const x of [-7.6, 7.6]) {
    b.box([x, 0, 3.9], 0.2, 11.6, 0.2, 0, OP_ORANGE);
    b.box([x, 0, 5.8], 0.2, 11.6, 0.2, 0, OP_ORANGE);
  }
  b.box([-2.4, 5.8, 5.8], 10.6, 0.2, 0.2, 0, OP_ORANGE);
  // (the steps down)
  for (let k = 0; k < 4; k++) {
    b.box([5.6, 6.4 + k * 1.1, 2.4 - k * 0.8], 2.4, 1.1, 0.3, 0, OP_STEEL);
  }
  // (its instruments)
  b.prism([-5, -3, 10.3], [-5, -3, 11.4], 0.2, 0.2, 4, OP_STEEL);
  drum(b, -5, -3, 11.4, 12, 1.6, 1.9, 8, OP_WHITE);
  b.prism([2.6, -3.6, 10.3], [2.6, -3.6, 14.4], 0.12, 0.12, 4, OP_STEEL);
  for (const [dx, dy] of [
    [1, 0],
    [-0.5, 0.87],
    [-0.5, -0.87],
  ]) {
    b.box([2.6 + dx * 0.9, -3.6 + dy * 0.9, 14.2], 0.5, 0.5, 0.4, 0, OP_DARK);
  }
  quad(
    b,
    [0, 0, 10.4],
    [4, 0, 10.4],
    [4, 2.2, 12.2],
    [0, 2.2, 12.2],
    OP_SOLAR,
    false,
    true
  );
}

/** The volcano observatory's mast's top, under its beacon (model z) */
const OPEN_MAST_TOP = 30;

/**
 * The observatory's mast: a lattice of three steel legs and their braces, a sensor box
 * and its small panel halfway, its beacon's cap on top (the beacon: openMastBeacon)
 */
function openMast(b: LowPolyBuilder) {
  const top = OPEN_MAST_TOP;
  const leg = (k: number, z: number): Vec => {
    const a = (k / 3) * Math.PI * 2 + 0.3;
    const r = 1.1 - (z / top) * 0.6;
    return [Math.cos(a) * r, Math.sin(a) * r, z];
  };
  for (let k = 0; k < 3; k++) {
    b.prism(leg(k, -1), leg(k, top), 0.14, 0.1, 4, OP_STEEL);
    for (let z = 0; z < top - 2; z += 3) {
      b.prism(leg(k, z), leg((k + 1) % 3, z + 3), 0.06, 0.06, 3, OP_STEEL);
    }
  }
  b.box([0.9, 0, 12], 1.4, 1, 1.6, 0, OP_WHITE);
  quad(
    b,
    [-0.6, 0.6, 16],
    [-0.6, 2.8, 16],
    [-1.8, 2.8, 17.6],
    [-1.8, 0.6, 17.6],
    OP_SOLAR,
    false,
    true
  );
  b.box([0, 0, top], 1, 1, 0.4, 0, OP_DARK);
}

/** The mast's beacon, on its top (blinking at night, steady by day: BLINK) */
function openMastBeacon(b: LowPolyBuilder) {
  b.blob([0, 0, OPEN_MAST_TOP + 1.1], 0.7, 0.7, OP_BEACON, 0.05, true);
}

/**
 * The open lands' places (tools/hub/open_lands.py), one piece per variant (the prop's
 * 6th number, a bit each, OPEN_SITE.bits), each within its solid (island.ts
 * SOLID_VARIANTS): the roadside diner (1), its pumps under their canopy (2), its neon
 * sign (4), its water tower (8), a car planted nose down (16), the guinguette's
 * pavilion (32), a string of bulbs (64), a bistro table (128), a rowboat (256), a row
 * of hives (512), the honey hut (1024), the volcano observatory (2048), its mast (4096),
 * its beacon blinking at night (BLINK)
 */
function openSiteParts(b: LowPolyBuilder, part: PropPart) {
  const bits = OPEN_SITE.bits;
  part(bits.diner, 1, 0, () => openDiner(b));
  part(bits.pumps, 1, 0, () => openPumps(b));
  part(bits.sign, 1, 0, () => openSign(b));
  part(bits.tank, 1, 0, () => openTank(b));
  part(bits.car, 1, 0, () => openCar(b));
  part(bits.pavilion, 1, 0, () => openPavilion(b));
  part(bits.bulbs, 1, 0, () => openBulbs(b));
  part(bits.table, 1, 0, () => openTable(b));
  part(bits.boat, 1, 0, () => openBoat(b));
  part(bits.hives, 1, 0, () => openHives(b));
  part(bits.honey, 1, 0, () => openHoney(b));
  part(bits.observatory, 1, 0, () => openObservatory(b));
  part(bits.mast, 1, 0, () => openMast(b));
  part(bits.mast, 1, BLINK, () => openMastBeacon(b));
}

/**
 * The machinery's material: its variant parts (as partMaterial), its turning parts
 * (`hubTurn`: the axis' x and z, along the model's y, and its speed, see turnMarks)
 * turned in the vertex stage before anything else, on the hub's clock (the wheels,
 * the gears: steady, meshing) or by the wind (the propellers, each at its own angle)
 */
function worksMaterial(): MeshBasicMaterial {
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    withMaterialGrain(hubNodes()?.props.works())
  );
}

/**
 * The mine's material (gorgemine): its variant parts (as partMaterial), its life
 * (`hubMine`, GORGE_MINE.life) moved on the hub's clock before anything else, each
 * piece at its own moment (a hash of its foot): the wagon rolling on its siding, its
 * wheels turning; the lift's cage up and down the shaft, its cable's foot with it, its
 * pulley turning; the drops swelling, falling, their ripples spreading (some cycles
 * left out); the puddles glinting. No loop: a few lines per vertex (and the timbers' and
 * wagons' grain, hub-materials.ts)
 */
function mineMaterial(): MeshBasicMaterial {
  return litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    withMaterialGrain(hubNodes()?.props.mine())
  );
}

/**
 * The steam's puffs' kinds (GORGE_STEAM.kinds, steamMaterial): a puff's life (s, a
 * divisor of the hub's clock's wrap), its rise, out along +y, drift downwind (model
 * units), its size at its birth and at its end; its valve's cycle (s, a divisor of
 * the wrap; 0: always open) and the share of it open
 */
export const STEAM_KINDS = [
  { life: 6, rise: 50, out: 0, drift: 10, from: 1, to: 3.4, cycle: 0, open: 1 },
  {
    life: 1.5,
    rise: 20,
    out: 0,
    drift: 5,
    from: 0.5,
    to: 2.3,
    cycle: 9,
    open: 0.3,
  },
  {
    life: 4,
    rise: 11,
    out: 0,
    drift: 6,
    from: 0.9,
    to: 2.5,
    cycle: 0,
    open: 1,
  },
  {
    life: 1.2,
    rise: 7,
    out: 12,
    drift: 4,
    from: 0.4,
    to: 2.1,
    cycle: 8,
    open: 0.35,
  },
] as const;
/** The steam's opacity (one pass, no depth written: the puffs seen through) */
const STEAM_OPACITY = 0.42;
/**
 * At night (× uNight): what the steam adds to its light, the moon's scattered (a
 * grey-blue a little paler than the night's sky: time-of-day.ts NIGHT, its horizon
 * 0.08, 0.11, 0.22), and this much more of the lanterns' glow round it (the glow map,
 * hub-light.ts): it reads against the dark rock without shining as a lamp
 */
const STEAM_NIGHT = [0.11, 0.13, 0.19] as const;
const STEAM_LANTERNS = 0.6;

/**
 * Gorge rouage's steam (gorgesteam): its variant parts (as partMaterial), its puffs
 * (`hubPuff`: their mouth, their kind + phase) born at their mouth, rising (out along
 * +y first for a side jet), drifting downwind, growing then shrinking away, on the
 * hub's clock; a jet's puffs born only while its valve is open (its cycle, each prop
 * at its own moment). Translucent, as a fall's mist
 */
function steamMaterial(): MeshBasicMaterial {
  return litByHub(
    new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
      // (in one pass: as the mist)
      forceSinglePass: true,
      transparent: true,
      opacity: STEAM_OPACITY,
      depthWrite: false,
    }),
    hubNodes()?.props.steam()
  );
}

/**
 * The numbers the props' shaders compile in (hub/tsl/hub-props.tsl.ts: their motions,
 * their constants)
 */
export function propShaderNumbers() {
  return {
    blink: { mark: BLINK, period: BLINK_PERIOD, on: BLINK_ON },
    cable: CABLE,
    sign: { site: SIGNPOST_SITE, km: SIGNPOST_KM, night: SIGN_NIGHT },
    fall: { column: FALL_COLUMN, band: FALL_BAND },
    dustDevil: DUST_DEVIL,
    signalHalf: SIGNAL_HALF,
    works: {
      hand: HAND,
      nightLit: NIGHT_LIT,
      rock: ROCK,
      rockSwing: ROCK_SWING,
      slideZ: SLIDE_Z,
      slideX: SLIDE_X,
      airshipBit: GORGE_WORKS.bits.airship,
      airship: GORGE_WORKS.airship,
    },
    mine: {
      life: GORGE_MINE.life,
      roof: GORGE_MINE.roof,
      wagon: MINE_WAGON,
      wheel: MINE_WHEEL,
      cage: MINE_CAGE,
      pulley: MINE_PULLEY,
      cableFoot: MINE_CABLE_FOOT,
      dropFall: MINE_DROP_FALL,
      rippleRing: MINE_RIPPLE_RING,
    },
    steam: { kinds: STEAM_KINDS, night: STEAM_NIGHT, lanterns: STEAM_LANTERNS },
  };
}

/** The props' shaders' numbers (propShaderNumbers) */
export type PropShaderNumbers = ReturnType<typeof propShaderNumbers>;

// ---- The Mars of the south-west's wasteland (tools/hub/mars_base.py) ----

const MARS_WHITE = "#ece6dc";
const MARS_PANEL = "#d2c8b8";
const MARS_ORANGE = "#e2793a";
const MARS_ORANGE_DARK = "#b4552a";
const MARS_STEEL = "#8d96a3";
const MARS_STEEL_DARK = "#59616d";
const MARS_GLASS = "#4f7488";
const MARS_GREENHOUSE = "#a6dccd";
const MARS_PLANTS = ["#5fae4a", "#7cc35a", "#4e9a3e"] as const;
const MARS_GROW = "#ff70d4";
const MARS_SOLAR = "#2c3f74";
const MARS_SOLAR_LINE = "#7f98cf";
const MARS_FOIL = "#e0b84a";
const MARS_FOIL_DARK = "#b88f2e";
const MARS_SAND = "#c0663e";
const MARS_SAND_DARK = "#9c4f30";
const MARS_ROCK = "#3e3437";
const MARS_ROCK_DARK = "#2a2326";
const MARS_EMBER = "#ff8a2a";
const MARS_PAD = "#8c8782";
const MARS_PAD_DARK = "#6f6a66";
const MARS_PAD_MARK = "#f0e8d8";
const MARS_LIGHT = "#fff2c4";

/** A point turned about z by `a` (radians) */
function marsTurn(p: Vec, a: number): Vec {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
}

/** A red light blinking at night on top of a piece (steady by day) */
function marsBeacon(b: LowPolyBuilder, at: Vec, r = 0.7) {
  b.blob(at, r, r, LAMP_RED, 0.05, true);
}

/**
 * A habitat dome: its steel footing, a squashed dome of white and pale panels, an
 * orange band, a ring of windows lit at night, its airlock facing +y, a mast on top
 */
function marsDome(b: LowPolyBuilder) {
  const { radius: r, height } = MARS_BASE.dome;
  drum(b, 0, 0, -1.5, 1.2, r + 0.4, r + 0.4, 12, MARS_STEEL_DARK);
  drum(b, 0, 0, 1.2, 4.2, r, r - 0.6, 12, MARS_WHITE);
  drum(b, 0, 0, 4.2, 4.9, r - 0.6, r - 0.9, 12, MARS_ORANGE);
  const bands = 4;
  for (let k = 0; k < bands; k++) {
    const a0 = (k / bands) * (Math.PI / 2);
    const a1 = ((k + 1) / bands) * (Math.PI / 2);
    drum(
      b,
      0,
      0,
      4.9 + Math.sin(a0) * (height - 4.9),
      4.9 + Math.sin(a1) * (height - 4.9),
      Math.cos(a0) * (r - 0.9),
      Math.max(0.01, Math.cos(a1) * (r - 0.9)),
      12,
      k % 2 ? MARS_PANEL : MARS_WHITE
    );
  }
  // (its windows round its wall, each lit at its own moment)
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.31;
    if (Math.abs(Math.sin(a) - 1) < 0.2) {
      continue;
    }
    const w = 0.12;
    const at = (da: number, z: number): Vec => [
      Math.cos(a + da) * (r - 0.1),
      Math.sin(a + da) * (r - 0.1),
      z,
    ];
    lamp(b, k + 1, () =>
      quad(b, at(-w, 2.1), at(w, 2.1), at(w, 3.7), at(-w, 3.7), MARS_GLASS)
    );
  }
  // (the airlock: a short white box out of its wall, its orange door, a lamp over it)
  b.box([0, r + 0.6, -1], 6, 5.4, 7, 0, MARS_WHITE);
  b.box([0, r + 0.6, 5.9], 6.6, 6, 0.7, 0, MARS_STEEL);
  panel(b, 3, 3.3, "front", 0, 3.4, 0, 5, MARS_ORANGE, false, r + 0.05);
  lamp(b, 11, () =>
    panel(b, 3, 3.3, "front", 0, 1.6, 3.2, 4.4, MARS_GLASS, false, r + 0.1)
  );
  b.blob([0, r + 3.4, 5.4], 0.5, 0.4, MARS_LIGHT, 0.05, true);
  // (its mast and dish on top)
  b.prism(
    [2, -2, height - 0.8],
    [2, -2, height + 5],
    0.35,
    0.25,
    4,
    MARS_STEEL
  );
  disc(b, [-2.4, 1.4, height + 0.6], 0.6, 0.8, 1.8, 8, MARS_WHITE);
}

/**
 * The command dome, the hub the others gather round: a tall drum wall (its ring of
 * windows lit at night, an orange band), a high dome striped orange, a glass lookout
 * on top (lit), its wide airlock facing +y, its door framed in lights, a lamp over it
 */
function marsHub(b: LowPolyBuilder) {
  const { radius: r, height } = MARS_BASE.hub;
  const wall = 8;
  const look = height - 4;
  drum(b, 0, 0, -1.5, 1.2, r + 0.6, r + 0.6, 12, MARS_STEEL_DARK);
  drum(b, 0, 0, 1.2, wall, r, r - 0.3, 12, MARS_WHITE);
  drum(b, 0, 0, wall, wall + 1.3, r - 0.3, r - 0.6, 12, MARS_ORANGE);
  const bands = 5;
  for (let k = 0; k < bands; k++) {
    const a0 = (k / bands) * (Math.PI / 2);
    const a1 = ((k + 1) / bands) * (Math.PI / 2);
    const rr = r - 0.6;
    const top = (a: number) => wall + 1.3 + Math.sin(a) * (look - wall - 1.3);
    const plain = k % 2 ? MARS_PANEL : MARS_WHITE;
    drum(
      b,
      0,
      0,
      top(a0),
      top(a1),
      Math.max(6, Math.cos(a0) * rr),
      Math.max(6, Math.cos(a1) * rr),
      12,
      k === 2 ? MARS_ORANGE : plain
    );
  }
  // (its windows round the wall, each lit at its own moment; none over the airlock)
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2 + 0.22;
    if (Math.abs(Math.sin(a) - 1) < 0.12) {
      continue;
    }
    const w = 0.09;
    const at = (da: number, z: number): Vec => [
      Math.cos(a + da) * (r - 0.05),
      Math.sin(a + da) * (r - 0.05),
      z,
    ];
    lamp(b, k + 1, () =>
      quad(b, at(-w, 3.4), at(w, 3.4), at(w, 6.2), at(-w, 6.2), MARS_GLASS)
    );
  }
  // (the glass lookout on top, lit; its roof, an antenna and a small dish)
  lamp(b, 15, () => drum(b, 0, 0, look, look + 3, 6, 5.6, 10, MARS_GLASS));
  drum(b, 0, 0, look + 3, look + 4, 6.6, 5, 10, MARS_STEEL, MARS_STEEL_DARK);
  b.prism([0, 0, look + 4], [0, 0, look + 10], 0.35, 0.2, 4, MARS_STEEL);
  disc(b, [3.4, -2.6, look + 5.2], -0.6, -0.8, 2.2, 8, MARS_WHITE);
  b.prism(
    [3, -2.2, look + 3.8],
    [3.4, -2.6, look + 5.2],
    0.2,
    0.2,
    3,
    MARS_STEEL
  );
  // (the airlock: a white box out of the wall, its roof, its orange door framed in
  // lights, a lamp over it)
  const y0 = r - 1;
  const depth = 8;
  b.box([0, y0 + depth / 2, -1.2], 9, depth, 9.6, 0, MARS_WHITE);
  b.box([0, y0 + depth / 2, 8.4], 10, depth + 0.8, 0.9, 0, MARS_STEEL);
  b.box([0, y0 + depth / 2, 9.3], 7, depth - 1, 0.6, 0, MARS_ORANGE);
  const front = y0 + depth;
  quad(
    b,
    [-2.4, front + 0.06, 0],
    [2.4, front + 0.06, 0],
    [2.4, front + 0.06, 6.4],
    [-2.4, front + 0.06, 6.4],
    MARS_ORANGE_DARK
  );
  lamp(b, 16, () =>
    quad(
      b,
      [-1.6, front + 0.12, 3.6],
      [1.6, front + 0.12, 3.6],
      [1.6, front + 0.12, 5.6],
      [-1.6, front + 0.12, 5.6],
      MARS_GLASS
    )
  );
  // (its frame of lights, lit day and night)
  for (const [x0, x1, z0, z1] of [
    [-3.1, -2.5, 0, 7],
    [2.5, 3.1, 0, 7],
    [-3.1, 3.1, 6.5, 7.1],
  ]) {
    quad(
      b,
      [x0, front + 0.1, z0],
      [x1, front + 0.1, z0],
      [x1, front + 0.1, z1],
      [x0, front + 0.1, z1],
      MARS_LIGHT,
      true
    );
  }
  b.blob([0, front + 0.8, 7.9], 0.7, 0.5, MARS_LIGHT, 0.05, true);
  // (a stripe of hazard paint on the ground before the door)
  for (let k = 0; k < 4; k++) {
    const x = -3.6 + k * 2.4;
    quad(
      b,
      [x, front + 0.4, 0.06],
      [x + 1.2, front + 0.4, 0.06],
      [x + 2, front + 2.2, 0.06],
      [x + 0.8, front + 2.2, 0.06],
      MARS_FOIL
    );
  }
}

/**
 * The radio tower: a tall lattice mast on four legs (the kart drives between them),
 * painted in orange and white storeys (read from afar), two dishes and panel
 * antennas half way up, a whip on top; its hut at its foot, a lit window
 */
function marsTower(b: LowPolyBuilder) {
  const { top } = MARS_BASE.tower;
  const storeys = 8;
  const legs: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const leg = (k: number, t: number): Vec => {
    const [sx, sy] = legs[k % 4];
    const w = 5 - 3.8 * t;
    return [sx * w, sy * w, t * top];
  };
  for (let k = 0; k < 4; k++) {
    b.box([legs[k][0] * 5, legs[k][1] * 5, -1.5], 2, 2, 2, 0, MARS_PAD_DARK);
    for (let s = 0; s < storeys; s++) {
      const [t0, t1] = [s / storeys, (s + 1) / storeys];
      const paint = s % 2 ? MARS_WHITE : MARS_ORANGE;
      b.prism(leg(k, t0), leg(k, t1), 0.45, 0.4, 3, paint);
      b.prism(leg(k, t0), leg(k + 1, t1), 0.16, 0.16, 3, MARS_STEEL_DARK);
      if (s % 2) {
        b.prism(leg(k, t1), leg(k + 1, t1), 0.22, 0.22, 3, paint);
      }
    }
  }
  // (its platform half way, two dishes and panel antennas on it)
  const mid = top * 0.55;
  const w = 5 - 3.8 * 0.55;
  b.box([0, 0, mid], w * 2 + 1.6, w * 2 + 1.6, 0.6, 0, MARS_STEEL_DARK);
  disc(b, [w + 1.6, 0, mid + 3], 1, 0, 2.6, 10, MARS_WHITE);
  b.prism([w, 0, mid + 3], [w + 1.5, 0, mid + 3], 0.3, 0.3, 4, MARS_STEEL);
  disc(b, [0, -w - 1.4, mid + 5], 0, -1, 2, 10, MARS_WHITE);
  b.prism([0, -w, mid + 5], [0, -w - 1.3, mid + 5], 0.3, 0.3, 4, MARS_STEEL);
  for (const [x, y] of [
    [-w - 0.6, 0],
    [0, w + 0.6],
  ]) {
    b.box([x, y, mid + 4], 1.2, 1.2, 4.2, 0, MARS_PANEL);
  }
  // (its top: a cap, the whip)
  b.box([0, 0, top], 3.2, 3.2, 0.8, 0, MARS_STEEL_DARK);
  b.prism([0, 0, top + 0.8], [0, 0, top + 7], 0.3, 0.12, 4, MARS_STEEL);
  // (its hut: a white box, its orange door, a lit window)
  b.box([0, 8.8, -1.2], 5.4, 4.4, 5.6, 0, MARS_WHITE);
  b.box([0, 8.8, 4.4], 6, 5, 0.6, 0, MARS_STEEL);
  quad(
    b,
    [-1, 11.05, 0],
    [1, 11.05, 0],
    [1, 11.05, 3.6],
    [-1, 11.05, 3.6],
    MARS_ORANGE
  );
  lamp(b, 1, () =>
    quad(
      b,
      [2.75, 9.6, 1.8],
      [2.75, 8, 1.8],
      [2.75, 8, 3.2],
      [2.75, 9.6, 3.2],
      MARS_GLASS
    )
  );
}

/**
 * The base's rover parked by the airlock: a pressurised cab along x on six wheels, its
 * orange stripe, its windscreen (lit at night) and headlights toward +x, a rack and a
 * small dish on its roof
 */
function marsBuggy(b: LowPolyBuilder) {
  for (const x of [-4.6, 0, 4.6]) {
    for (const y of [-1, 1]) {
      b.prism([x, y * 3, 1.6], [x, y * 4.4, 1.6], 1.7, 1.7, 6, MARS_STEEL_DARK);
      b.prism([x, y * 4.4, 1.6], [x, y * 4.6, 1.6], 0.8, 0.8, 6, MARS_STEEL);
    }
  }
  b.box([0, 0, 1.6], 13, 6, 1, 0, MARS_STEEL_DARK);
  b.box([-0.6, 0, 2.6], 11.4, 6.2, 4, 0, MARS_WHITE);
  b.box([-0.6, 0, 3.6], 11.6, 6.4, 0.8, 0, MARS_ORANGE);
  // (its cab's nose sloping to the windscreen)
  quad(
    b,
    [5.1, -3.1, 6.6],
    [5.1, 3.1, 6.6],
    [6.8, 3.1, 3.4],
    [6.8, -3.1, 3.4],
    MARS_WHITE,
    false,
    true
  );
  lamp(b, 1, () =>
    quad(
      b,
      [5.3, -2.6, 6.2],
      [5.3, 2.6, 6.2],
      [6.5, 2.6, 4],
      [6.5, -2.6, 4],
      MARS_GLASS,
      false,
      true
    )
  );
  b.box([6, 0, 2.6], 1.8, 6.2, 0.8, 0, MARS_WHITE);
  for (const y of [-2.2, 2.2]) {
    b.blob([6.95, y, 3], 0.5, 0.4, MARS_LIGHT, 0.05, true);
  }
  // (its roof rack, a crate on it, a small dish)
  b.box([-1.6, 0, 6.6], 7, 5, 0.4, 0, MARS_STEEL);
  b.box([-3, 0.6, 7], 2.6, 2.6, 1.8, 0.2, MARS_FOIL_DARK);
  b.prism([1.2, -1.4, 7], [1.2, -1.4, 8.6], 0.15, 0.15, 3, MARS_STEEL);
  disc(b, [1.2, -1.4, 9], 0.5, 0.6, 1.3, 8, MARS_WHITE);
}

/** A pressurised tube along x: white, its steel ribs, little feet, lit portholes */
function marsTube(b: LowPolyBuilder) {
  const { half, radius, axis } = MARS_BASE.tube;
  b.prism([-half, 0, axis], [half, 0, axis], radius, radius, 8, MARS_WHITE);
  for (let x = -half + 2; x <= half - 2; x += 6) {
    b.prism(
      [x - 0.4, 0, axis],
      [x + 0.4, 0, axis],
      radius + 0.3,
      radius + 0.3,
      8,
      MARS_STEEL
    );
  }
  // (its orange collars at both ends, where it meets a wall: read from afar)
  for (const x of [-half + 0.6, half - 3]) {
    b.prism(
      [x, 0, axis],
      [x + 2.4, 0, axis],
      radius + 0.45,
      radius + 0.45,
      8,
      MARS_ORANGE
    );
  }
  for (let x = -half + 5; x < half; x += 10) {
    b.box([x, 0, -1.2], 1.6, radius * 1.2, axis - 1, 0, MARS_STEEL_DARK);
  }
  let id = 1;
  for (const x of [-11, 1, 13]) {
    for (const y of [-1, 1]) {
      lamp(b, id++, () =>
        quad(
          b,
          [x - 1, y * (radius + 0.05), axis - 0.5],
          [x + 1, y * (radius + 0.05), axis - 0.5],
          [x + 1, y * (radius + 0.05), axis + 0.7],
          [x - 1, y * (radius + 0.05), axis + 0.7],
          MARS_GLASS,
          false,
          true
        )
      );
    }
  }
}

/**
 * A greenhouse along x: a glass vault on its footing (its panes lit at night), the
 * plants seen through its lowest row, its steel arches, a pink grow light along its
 * ridge, its white ends and door
 */
function marsGreenhouse(b: LowPolyBuilder) {
  const { half, radius } = MARS_BASE.greenhouse;
  b.box(
    [0, 0, -1.5],
    half * 2 + 0.6,
    radius * 2 + 0.6,
    2.3,
    0,
    MARS_STEEL_DARK
  );
  const steps = 6;
  const at = (x: number, k: number): Vec => {
    const a = (k / steps) * Math.PI;
    return [x, Math.cos(a) * radius, 0.8 + Math.sin(a) * radius];
  };
  const sections = [-half, -half / 3, half / 3, half];
  let id = 1;
  for (let s = 0; s + 1 < sections.length; s++) {
    const [x0, x1] = [sections[s], sections[s + 1]];
    for (let k = 0; k < steps; k++) {
      const low = k === 0 || k === steps - 1;
      if (low) {
        quad(
          b,
          at(x0, k),
          at(x1, k),
          at(x1, k + 1),
          at(x0, k + 1),
          MARS_PLANTS[(s + k) % MARS_PLANTS.length],
          false,
          true
        );
      } else {
        lamp(b, id++, () =>
          quad(
            b,
            at(x0, k),
            at(x1, k),
            at(x1, k + 1),
            at(x0, k + 1),
            MARS_GREENHOUSE,
            false,
            true
          )
        );
      }
    }
  }
  // (its arches)
  for (const x of sections) {
    for (let k = 0; k < steps; k++) {
      b.prism(at(x, k), at(x, k + 1), 0.3, 0.3, 4, MARS_STEEL);
    }
  }
  b.prism(
    [-half, 0, 0.8 + radius],
    [half, 0, 0.8 + radius],
    0.35,
    0.35,
    4,
    MARS_STEEL
  );
  // (its grow light along the ridge)
  quad(
    b,
    [-half + 1, -0.5, 0.95 + radius],
    [half - 1, -0.5, 0.95 + radius],
    [half - 1, 0.5, 0.95 + radius],
    [-half + 1, 0.5, 0.95 + radius],
    MARS_GROW,
    true
  );
  // (its ends: white fans, a door at -x)
  for (const x of [-half, half]) {
    for (let k = 0; k < steps; k++) {
      b.tri([x, 0, 0.8], at(x, k), at(x, k + 1), MARS_WHITE, true);
    }
  }
  quad(
    b,
    [-half - 0.1, -1.6, 0.8],
    [-half - 0.1, 1.6, 0.8],
    [-half - 0.1, 1.6, 5.4],
    [-half - 0.1, -1.6, 5.4],
    MARS_ORANGE,
    false,
    true
  );
}

/**
 * The giant dish: a lattice tower on four legs (the kart drives between them), its
 * platform, its turntable, a great white dish looking up the sky toward +y, its feed
 * on three struts, a red light blinking on it
 */
function marsDish(b: LowPolyBuilder) {
  const top = 26;
  const legs: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const leg = (k: number, t: number): Vec => {
    const [sx, sy] = legs[k % 4];
    const w = 7 - 4.5 * t;
    return [sx * w, sy * w, t * top];
  };
  for (let k = 0; k < 4; k++) {
    b.prism(leg(k, 0), leg(k, 1), 0.7, 0.5, 4, MARS_STEEL);
    b.box(
      [legs[k][0] * 7, legs[k][1] * 7, -1.5],
      2.4,
      2.4,
      2,
      0,
      MARS_PAD_DARK
    );
    // (the cross braces of its face to the next leg, three storeys)
    for (const [t0, t1] of [
      [0.04, 0.36],
      [0.36, 0.68],
      [0.68, 1],
    ]) {
      b.prism(leg(k, t0), leg(k + 1, t1), 0.22, 0.22, 3, MARS_STEEL_DARK);
      b.prism(leg(k + 1, t0), leg(k, t1), 0.22, 0.22, 3, MARS_STEEL_DARK);
      b.prism(leg(k, t1), leg(k + 1, t1), 0.25, 0.25, 3, MARS_STEEL);
    }
  }
  b.box([0, 0, top], 7.4, 7.4, 1.2, 0, MARS_STEEL_DARK);
  drum(b, 0, 0, top + 1.2, top + 3, 3.4, 3, 10, MARS_WHITE);
  for (const side of [-1, 1]) {
    b.prism(
      [side * 3.2, 0, top + 3],
      [side * 3.2, 0, top + 9],
      0.8,
      0.6,
      4,
      MARS_PANEL
    );
  }
  b.prism(
    [-3.6, 0, top + 8.6],
    [3.6, 0, top + 8.6],
    1.2,
    1.2,
    6,
    MARS_STEEL_DARK
  );
  // (the dish: its face tilted up toward +y)
  const c: Vec = [0, 1.5, top + 10];
  const n = [0, 0.57, 0.82];
  const v = [0, 0.82, -0.57];
  const radius = 20;
  const sides = 18;
  const rim = (k: number, r: number, lift: number): Vec => {
    const a = (k / sides) * Math.PI * 2;
    return [
      c[0] + Math.cos(a) * r + n[0] * lift,
      c[1] + Math.sin(a) * v[1] * r + n[1] * lift,
      c[2] + Math.sin(a) * v[2] * r + n[2] * lift,
    ];
  };
  const back: Vec = [c[0] - n[0] * 2, c[1] - n[1] * 2, c[2] - n[2] * 2];
  for (let k = 0; k < sides; k++) {
    b.tri(
      c,
      rim(k, radius * 0.5, 1.4),
      rim(k + 1, radius * 0.5, 1.4),
      MARS_PANEL,
      true
    );
    quad(
      b,
      rim(k, radius * 0.5, 1.4),
      rim(k, radius, 5),
      rim(k + 1, radius, 5),
      rim(k + 1, radius * 0.5, 1.4),
      k % 2 ? MARS_WHITE : MARS_PANEL,
      false,
      true
    );
    b.tri(
      back,
      rim(k + 1, radius - 0.6, 4.4),
      rim(k, radius - 0.6, 4.4),
      MARS_STEEL
    );
  }
  const focus: Vec = [c[0] + n[0] * 15, c[1] + n[1] * 15, c[2] + n[2] * 15];
  for (const k of [sides / 4, (sides * 7) / 12, (sides * 11) / 12]) {
    b.prism(rim(k, radius - 0.4, 5), focus, 0.3, 0.3, 3, MARS_STEEL_DARK);
  }
  b.prism(
    [focus[0] - n[0] * 1.5, focus[1] - n[1] * 1.5, focus[2] - n[2] * 1.5],
    focus,
    1.6,
    1,
    6,
    MARS_WHITE
  );
}

/** The dish's red light, on its feed (blinking at night) */
function marsDishLight(b: LowPolyBuilder) {
  const c: Vec = [0, 1.5, 36];
  marsBeacon(b, [c[0], c[1] + 0.57 * 16, c[2] + 0.82 * 16], 0.9);
}

/**
 * The rover abandoned half sunk in the red sand: its body sunk and dusted, six wheels
 * (those on its +y side under the drift), its mast and camera, a solar wing broken,
 * the drift piled against it
 */
function marsRover(b: LowPolyBuilder) {
  b.box([0, 0, -1.6], 12, 7, 4.4, 0, MARS_WHITE);
  b.box([0, 0, 2.8], 12.6, 7.6, 0.6, 0, MARS_STEEL);
  quad(
    b,
    [-6, -3.8, 3.42],
    [1, -3.8, 3.42],
    [1, 3.8, 3.42],
    [-6, 3.8, 3.42],
    MARS_SAND
  );
  for (const x of [-4.6, 0, 4.6]) {
    for (const y of [-1, 1]) {
      const z = y > 0 ? -0.6 : 0.4;
      b.prism([x, y * 3.8, z], [x, y * 5.4, z], 2, 2, 8, MARS_STEEL_DARK);
      b.prism([x, y * 5.4, z], [x, y * 5.6, z], 1, 1, 8, MARS_STEEL);
    }
  }
  // (its mast, its camera head looking down, dead)
  b.prism([4, -2, 3.4], [4, -2, 9], 0.4, 0.3, 4, MARS_STEEL);
  b.box([4.6, -2, 8.6], 2.6, 1.6, 1.4, 0.3, MARS_WHITE);
  b.box([5.9, -1.6, 8.8], 0.3, 0.9, 0.7, 0.3, MARS_ROCK_DARK);
  disc(b, [-3.6, -2, 5], 0.4, -0.6, 1.6, 8, MARS_PANEL);
  b.prism([-3.6, -2, 3.4], [-3.6, -2, 4.6], 0.2, 0.2, 3, MARS_STEEL);
  // (its solar wings: one flat, one broken, hanging to the ground)
  quad(
    b,
    [-6, -3.8, 3.5],
    [3, -3.8, 3.5],
    [3, -7.8, 3.3],
    [-6, -7.8, 3.3],
    MARS_SOLAR,
    false,
    true
  );
  quad(
    b,
    [-6, 3.8, 3.4],
    [-1, 3.8, 3.4],
    [-0.5, 6.4, 0.4],
    [-6.5, 6.6, 0.2],
    MARS_SOLAR,
    false,
    true
  );
  b.prism([-6, -5.8, 3.56], [3, -5.8, 3.56], 0.1, 0.1, 3, MARS_SOLAR_LINE);
  // (the drift against its side and nose)
  b.blob([1, 5.4, -0.4], 7, 2.8, MARS_SAND, 0.2);
  b.blob([-5.6, 4, -0.6], 4.4, 2.2, MARS_SAND_DARK, 0.2);
  b.blob([6.6, 1.6, -0.6], 3.6, 2, MARS_SAND, 0.2);
}

/**
 * The landing module on four splayed legs: its gold foil body, its white cabin with
 * lit windows, its hatch, a small dish, its engine's bell under it, a ladder
 */
function marsLander(b: LowPolyBuilder) {
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    b.prism(
      [sx * 3, sy * 3, 6],
      [sx * 7.2, sy * 7.2, 0.4],
      0.35,
      0.3,
      4,
      MARS_STEEL
    );
    b.prism(
      [sx * 3.4, sy * 3.4, 4],
      [sx * 6, sy * 6, 2.2],
      0.2,
      0.2,
      3,
      MARS_STEEL
    );
    drum(b, sx * 7.2, sy * 7.2, -0.4, 0.5, 1.4, 1.1, 6, MARS_STEEL_DARK);
  }
  b.prism([0, 0, 4.2], [0, 0, 2.4], 1, 2, 8, MARS_STEEL_DARK);
  drum(b, 0, 0, 4, 9, 4.6, 4.6, 8, MARS_FOIL, MARS_FOIL_DARK);
  drum(b, 0, 0, 6.2, 6.8, 4.75, 4.75, 8, MARS_FOIL_DARK);
  drum(b, 0, 0, 9, 13, 4, 3, 8, MARS_WHITE);
  let id = 1;
  for (const side of SIDES) {
    lamp(b, id++, () =>
      panel(b, 3.2, 3.2, side, 0, 1.6, 10.4, 11.8, MARS_GLASS, false, 0.5)
    );
  }
  drum(b, 0, 0, 13, 14, 1.4, 1.2, 8, MARS_STEEL);
  b.prism([2, -1, 13], [2, -1, 16.4], 0.15, 0.15, 3, MARS_STEEL);
  disc(b, [-1.8, 1.4, 14.4], 0.5, 0.7, 1.5, 8, MARS_WHITE);
  // (the ladder down its front leg)
  for (let z = 1; z < 6; z += 1.2) {
    b.box(
      [4 + (6 - z) * 0.5, 4 + (6 - z) * 0.5, z],
      1.6,
      0.3,
      0.25,
      -Math.PI / 4,
      MARS_STEEL_DARK
    );
  }
}

/**
 * The rocket standing on its pad: its white body and orange bands, its nose cone,
 * three fins, its engine's bell on a stand, a lit porthole
 */
function marsRocket(b: LowPolyBuilder) {
  for (const a of [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]) {
    const p = marsTurn([4, 0, 0], a);
    b.box([p[0], p[1], -0.5], 1.4, 1.4, 3, a, MARS_STEEL_DARK);
  }
  b.prism([0, 0, 0.8], [0, 0, 3.2], 1.8, 2.6, 8, MARS_STEEL_DARK);
  b.prism([0, 0, 3], [0, 0, 30], 3.4, 3.4, 10, MARS_WHITE);
  for (const [z0, z1] of [
    [9, 11.4],
    [22, 23.2],
  ]) {
    b.prism([0, 0, z0], [0, 0, z1], 3.5, 3.5, 10, MARS_ORANGE);
  }
  b.prism([0, 0, 30], [0, 0, MARS_BASE.rocket.top], 3.4, 0.2, 10, MARS_ORANGE);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.3;
    const p0 = marsTurn([3.2, 0, 12], a);
    const p1 = marsTurn([3.2, 0, 3], a);
    const p2 = marsTurn([7, 0, 1.2], a);
    const p3 = marsTurn([7, 0, 6], a);
    quad(b, p0, p1, p2, p3, MARS_ORANGE_DARK, false, true);
  }
  lamp(b, 1, () => {
    const p = marsTurn([3.45, 0, 26], Math.PI / 2);
    disc(b, p, 0, 1, 0.9, 8, MARS_GLASS);
  });
}

/** A landing pad: an octagonal slab, its painted ring and cross, its edge lights */
function marsPad(b: LowPolyBuilder) {
  const { radius: r, top } = MARS_BASE.pad;
  drum(b, 0, 0, -1.5, top, r, r, 8, MARS_PAD_DARK, MARS_PAD);
  const z = top + 0.05;
  for (let k = 0; k < 16; k++) {
    const a0 = (k / 16) * Math.PI * 2;
    const a1 = ((k + 1) / 16) * Math.PI * 2;
    quad(
      b,
      [Math.cos(a0) * 15, Math.sin(a0) * 15, z],
      [Math.cos(a1) * 15, Math.sin(a1) * 15, z],
      [Math.cos(a1) * 17, Math.sin(a1) * 17, z],
      [Math.cos(a0) * 17, Math.sin(a0) * 17, z],
      MARS_PAD_MARK
    );
  }
  quad(
    b,
    [-9, -1.2, z],
    [9, -1.2, z],
    [9, 1.2, z],
    [-9, 1.2, z],
    MARS_PAD_MARK
  );
  quad(
    b,
    [-1.2, -9, z],
    [1.2, -9, z],
    [1.2, 9, z],
    [-1.2, 9, z],
    MARS_PAD_MARK
  );
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    b.blob(
      [Math.cos(a) * (r - 1.6), Math.sin(a) * (r - 1.6), top + 0.3],
      0.5,
      0.35,
      MARS_LIGHT,
      0.05,
      true
    );
  }
}

/** A row of solar panels along x: three panels tilted toward -y on their posts */
function marsSolar(b: LowPolyBuilder) {
  for (const x of [-8.4, 0, 8.4]) {
    for (const px of [x - 3, x + 3]) {
      b.prism([px, 0.6, -1], [px, 0.6, 3.4], 0.25, 0.25, 4, MARS_STEEL);
    }
    const [x0, x1] = [x - 4, x + 4];
    quad(
      b,
      [x0, -2.6, 2],
      [x1, -2.6, 2],
      [x1, 2.6, 4.6],
      [x0, 2.6, 4.6],
      MARS_SOLAR,
      false,
      true
    );
    for (const t of [0.33, 0.66]) {
      const y = -2.6 + 5.2 * t;
      const zz = 2.05 + 2.6 * t;
      b.prism([x0, y, zz], [x1, y, zz], 0.08, 0.08, 3, MARS_SOLAR_LINE);
    }
    b.prism([x, -2.6, 2.05], [x, 2.6, 4.65], 0.08, 0.08, 3, MARS_SOLAR_LINE);
  }
  b.prism([-12.4, 0.6, 3.2], [12.4, 0.6, 3.2], 0.3, 0.3, 4, MARS_STEEL_DARK);
}

/**
 * The meteorite half sunk in its crater: a dark rough stone, its cracks glowing
 * orange (lit day and night), embers round it
 */
function marsMeteor(b: LowPolyBuilder) {
  b.blob([0, 0, 1.4], 5.4, 4, MARS_ROCK, 0.24);
  b.blob([2.8, -1.6, 0.6], 3, 2.4, MARS_ROCK_DARK, 0.26);
  const cracks: [number, number, number, number][] = [
    [0.2, 4.6, 1.2, 0.9],
    [2.1, 4.1, 1.8, 0.7],
    [3.9, 4.4, 2.6, 0.8],
    [5.2, 3.6, 3.4, 0.6],
  ];
  for (const [a, r, z, w] of cracks) {
    const p: Vec = [Math.cos(a) * r, Math.sin(a) * r, z];
    const q: Vec = [
      Math.cos(a + 0.5) * (r - 0.6),
      Math.sin(a + 0.5) * (r - 0.6),
      z + 1.6,
    ];
    b.tri(p, q, [p[0], p[1], p[2] + w], MARS_EMBER, true, true);
    b.tri(
      [0, 0, 5.6],
      q,
      [q[0] * 0.6, q[1] * 0.6, 5.2],
      MARS_EMBER,
      true,
      true
    );
  }
  for (let k = 0; k < 6; k++) {
    const a = k * 1.1 + 0.4;
    const d = 6.4 + (k % 3) * 1.3;
    b.blob(
      [Math.cos(a) * d, Math.sin(a) * d, 0.1],
      0.5,
      0.3,
      MARS_EMBER,
      0.2,
      true
    );
  }
}

/** A light mast: its pole, a floodlight lit day and night, its red light on top */
function marsMast(b: LowPolyBuilder) {
  b.box([0, 0, -1.2], 1.8, 1.8, 1.6, 0, MARS_STEEL_DARK);
  b.prism([0, 0, 0], [0, 0, 16], 0.45, 0.3, 5, MARS_STEEL);
  b.box([0, 0.5, 14.2], 2.4, 1.4, 1.4, 0, MARS_STEEL_DARK);
  quad(
    b,
    [-1.1, 1.25, 14.3],
    [1.1, 1.25, 14.3],
    [1.1, 1.25, 15.5],
    [-1.1, 1.25, 15.5],
    MARS_LIGHT,
    true,
    true
  );
}

function marsBaseParts(b: LowPolyBuilder, part: PropPart) {
  const { bits } = MARS_BASE;
  part(bits.dome, 1, 0, () => marsDome(b));
  part(bits.dome, 1, BLINK, () =>
    marsBeacon(b, [2, -2, MARS_BASE.dome.height + 5.4])
  );
  part(bits.tube, 1, 0, () => marsTube(b));
  part(bits.greenhouse, 1, 0, () => marsGreenhouse(b));
  part(bits.dish, 1, 0, () => marsDish(b));
  part(bits.dish, 1, BLINK, () => marsDishLight(b));
  part(bits.rover, 1, 0, () => marsRover(b));
  part(bits.lander, 1, 0, () => marsLander(b));
  part(bits.rocket, 1, 0, () => marsRocket(b));
  part(bits.rocket, 1, BLINK, () =>
    marsBeacon(b, [0, 0, MARS_BASE.rocket.top + 0.4])
  );
  part(bits.pad, 1, 0, () => marsPad(b));
  part(bits.solar, 1, 0, () => marsSolar(b));
  part(bits.meteor, 1, 0, () => marsMeteor(b));
  part(bits.mast, 1, 0, () => marsMast(b));
  part(bits.mast, 1, BLINK, () => marsBeacon(b, [0, 0, 16.6], 0.6));
  part(bits.hub, 1, 0, () => marsHub(b));
  part(bits.hub, 1, BLINK, () =>
    marsBeacon(b, [0, 0, MARS_BASE.hub.height + 6.4], 0.6)
  );
  part(bits.tower, 1, 0, () => marsTower(b));
  part(bits.tower, 1, BLINK, () => {
    marsBeacon(b, [0, 0, MARS_BASE.tower.top + 7.6], 1.3);
    marsBeacon(b, [0, 0, MARS_BASE.tower.top + 1.4], 0.9);
  });
  part(bits.buggy, 1, 0, () => marsBuggy(b));
}

// ---- The pirates' hideout on the north-east coast (tools/hub/pirate_cove.py) ----

const PIR_HULL = "#4a3222";
const PIR_HULL_DARK = "#33221a";
const PIR_HULL_LOW = "#2a1f19";
const PIR_BAND = "#7a2b22";
const PIR_DECK = "#8a6a46";
const PIR_PORT = "#141010";
const PIR_IRON = "#2b2b2e";
const PIR_MAST = "#5e4330";
const PIR_SAIL = "#3a3534";
const PIR_SAIL_DARK = "#2a2627";
const PIR_FLAG = "#141414";
const PIR_BONE = "#ece6d6";
const PIR_GOLD = "#ffcf4a";
const PIR_LAMP = "#ffc46a";
const PIR_ROCK = "#5c5650";
const PIR_ROCK_DARK = "#403b37";
const PIR_ROCK_LIGHT = "#78716a";
const PIR_FLOOR = "#3b332c";
const PIR_WOOD = "#7a5636";
const PIR_ROPE = "#c8a46a";

/**
 * The ship's hull (model units, along x, its bow +x; the waterline z 0): its sections
 * (x, half beam, gunwale's height), the keel's depth
 */
const PIRATE_HULL: readonly [number, number, number][] = [
  [-52, 11, 17],
  [-42, 14, 17],
  [-30, 15, 15.5],
  [-18, 15, 10],
  [0, 15, 9],
  [18, 14.5, 9],
  [34, 11.5, 10.5],
  [46, 6.5, 12.5],
  [56, 0.6, 14],
];
const PIRATE_KEEL = -5;

/** A point of the hull: section k, its side (±1), its level (0 keel, 1 waterline, 2 gunwale) */
function pirateHullPoint(k: number, side: number, level: number): Vec {
  const [x, w, g] = PIRATE_HULL[k];
  if (level === 0) {
    return [x, side * w * 0.35, PIRATE_KEEL + (x > 40 ? (x - 40) * 0.3 : 0)];
  }
  if (level === 1) {
    return [x, side * w * 0.96, 0];
  }
  return [x, side * w, g];
}

/** The hull: its planking (dark below the water), its red band, its deck, its transom */
function pirateHull(b: LowPolyBuilder, ports: boolean) {
  const n = PIRATE_HULL.length;
  for (let k = 0; k + 1 < n; k++) {
    for (const side of [-1, 1]) {
      const p = (kk: number, level: number) => pirateHullPoint(kk, side, level);
      const [a, c] = side > 0 ? [k, k + 1] : [k + 1, k];
      quad(b, p(a, 0), p(c, 0), p(c, 1), p(a, 1), PIR_HULL_LOW);
      // (the band under the gunwale: the gun ports' row)
      const band = (kk: number): Vec => {
        const lo = p(kk, 1);
        const hi = p(kk, 2);
        return [hi[0], hi[1], lo[2] + (hi[2] - lo[2]) * 0.62];
      };
      quad(b, p(a, 1), p(c, 1), band(c), band(a), PIR_HULL);
      quad(b, band(a), band(c), p(c, 2), p(a, 2), k % 2 ? PIR_BAND : PIR_HULL);
    }
    // (the deck, a little under the gunwale)
    const d = (kk: number, side: number): Vec => {
      const [x, w, g] = PIRATE_HULL[kk];
      return [x, side * w * 0.92, g - 1.6];
    };
    quad(b, d(k, 1), d(k + 1, 1), d(k + 1, -1), d(k, -1), PIR_DECK);
  }
  // (the transom, its stern windows lit at night)
  const t = (side: number, level: number) => pirateHullPoint(0, side, level);
  quad(b, t(1, 0), t(-1, 0), t(-1, 2), t(1, 2), PIR_HULL_DARK);
  for (const y of [-6, 0, 6]) {
    lamp(b, y + 7, () =>
      quad(
        b,
        [-52.3, y - 1.6, 10.5],
        [-52.3, y + 1.6, 10.5],
        [-52.3, y + 1.6, 13.5],
        [-52.3, y - 1.6, 13.5],
        PIR_LAMP
      )
    );
  }
  // (the castles' rails, aft and fore)
  b.box([-41, 0, 15.4], 22, 29, 0.9, 0, PIR_HULL_DARK);
  b.box([44, 0, 11.4], 8, 12, 0.9, 0, PIR_HULL_DARK);
  if (!ports) {
    return;
  }
  // The gun ports and their cannons, five a side
  for (const x of [-22, -10, 2, 14, 26]) {
    const w = x < 20 ? 15 : 13.6;
    for (const side of [-1, 1]) {
      b.box([x, side * (w + 0.1), 4.2], 2.6, 0.5, 2.4, 0, PIR_PORT);
      b.prism(
        [x, side * (w - 0.5), 5.4],
        [x, side * (w + 2.6), 5.4],
        0.55,
        0.45,
        5,
        PIR_IRON
      );
    }
  }
  // (the rudder)
  b.box([-53, 0, PIRATE_KEEL], 1.6, 1, 15, 0, PIR_HULL_DARK);
}

/**
 * A square sail hanging from its yard (along y, `half` wide) at x, from z0 to z1,
 * bellied toward the bow (+x) in its middle; its yard
 */
function pirateSail(
  b: LowPolyBuilder,
  x: number,
  z0: number,
  z1: number,
  half: number,
  color: string
) {
  const belly = (z1 - z0) * 0.22;
  const zm = (z0 + z1) / 2;
  const tl: Vec = [x + 0.6, -half, z1];
  const tr: Vec = [x + 0.6, half, z1];
  const ml: Vec = [x + belly, -half * 0.95, zm];
  const mr: Vec = [x + belly, half * 0.95, zm];
  const bl: Vec = [x + 0.8, -half * 0.9, z0];
  const br: Vec = [x + 0.8, half * 0.9, z0];
  // (a tear in the lower corner: a pirate's sail)
  const cut: Vec = [x + 0.8, half * 0.45, z0 + 1.6];
  b.tri(tl, tr, mr, color, true);
  b.tri(tl, mr, ml, color, true);
  b.tri(ml, mr, cut, color, true);
  b.tri(ml, cut, bl, color, true);
  b.tri(mr, br, cut, PIR_SAIL_DARK, true);
  b.prism(
    [x + 0.6, -half - 1.5, z1],
    [x + 0.6, half + 1.5, z1],
    0.4,
    0.4,
    4,
    PIR_MAST
  );
}

/** The black flag at the main mast's top, its skull and crossbones (both sides) */
function pirateFlag(b: LowPolyBuilder, x: number, z: number) {
  const len = 11;
  const high = 7;
  const wave = (u: number): number => Math.sin(u * 0.5) * 0.8;
  const cols = 3;
  for (let k = 0; k < cols; k++) {
    const u0 = (k / cols) * len;
    const u1 = ((k + 1) / cols) * len;
    quad(
      b,
      [x - u0, wave(u0), z],
      [x - u1, wave(u1), z],
      [x - u1, wave(u1), z + high],
      [x - u0, wave(u0), z + high],
      PIR_FLAG,
      false,
      true
    );
  }
  // (the skull and its crossbones, white, on each face)
  const cx = x - len / 2;
  const cz = z + high / 2 + 0.6;
  for (const side of [-1, 1]) {
    const y = wave(len / 2) + side * 0.12;
    const ring: Vec[] = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return [cx + Math.cos(a) * 1.5, y, cz + 0.4 + Math.sin(a) * 1.4];
    });
    for (let i = 1; i + 1 < 6; i++) {
      b.tri(ring[0], ring[i], ring[i + 1], PIR_BONE, true);
    }
    quad(
      b,
      [cx - 0.8, y, cz - 1.6],
      [cx + 0.8, y, cz - 1.6],
      [cx + 0.8, y, cz - 0.6],
      [cx - 0.8, y, cz - 0.6],
      PIR_BONE,
      false,
      true
    );
    for (const [ex, ez] of [
      [-0.55, 0.5],
      [0.55, 0.5],
    ]) {
      const ey = y + side * 0.05;
      b.tri(
        [cx + ex - 0.4, ey, cz + ez - 0.3],
        [cx + ex + 0.4, ey, cz + ez - 0.3],
        [cx + ex, ey, cz + ez + 0.4],
        PIR_FLAG,
        true
      );
    }
    for (const dir of [-1, 1]) {
      quad(
        b,
        [cx - 2.6, y, cz - 2.6 * dir - 0.3],
        [cx + 2.6, y, cz + 2.6 * dir - 0.3],
        [cx + 2.6, y, cz + 2.6 * dir + 0.3],
        [cx - 2.6, y, cz - 2.6 * dir + 0.3],
        PIR_BONE,
        false,
        true
      );
    }
  }
}

/** A mast (x, from the deck to `top`), its tapering column */
function pirateMast(b: LowPolyBuilder, x: number, deck: number, top: number) {
  b.prism([x, 0, deck - 1], [x, 0, top], 1.2, 0.7, 6, PIR_MAST);
}

/**
 * The pirates' ship moored in their canal (`pirateship`, model units, a map px each
 * 1.5 at scale 100, along x, its bow +x, the waterline z 0): its dark hull and red
 * band, ten gun ports and cannons, its castles, two masts with dark torn sails, its
 * crow's nest, the black flag (skull and crossbones) on the main mast, a bowsprit and
 * its jib, rigging, two stern lanterns and its stern windows lit at night. Solid
 * (island.ts SOLID_PROPS), all of it on the water (check_island.py SHIPS)
 */
function pirateShip(b: LowPolyBuilder) {
  pirateHull(b, true);
  const main = -6;
  const fore = 24;
  pirateMast(b, main, 8, 76);
  pirateMast(b, fore, 8, 62);
  pirateMast(b, -40, 15, 46);
  pirateSail(b, main, 22, 42, 17, PIR_SAIL);
  pirateSail(b, main, 45, 62, 13, PIR_SAIL);
  pirateSail(b, fore, 20, 36, 14, PIR_SAIL);
  pirateSail(b, fore, 39, 52, 10, PIR_SAIL);
  pirateSail(b, -40, 24, 40, 9, PIR_SAIL_DARK);
  // (the crow's nest)
  drum(b, main, 0, 64, 66.5, 3, 3.4, 6, PIR_HULL_DARK);
  pirateFlag(b, main, 77);
  // (the bowsprit and its jib to the fore mast)
  b.prism([50, 0, 12], [72, 0, 20], 0.8, 0.4, 5, PIR_MAST);
  b.tri([70, 0, 19.4], [fore + 1, 0, 56], [fore + 2, 0, 16], PIR_SAIL, true);
  // (the rigging: from the mast tops down to the gunwales)
  for (const [x, top] of [
    [main, 70],
    [fore, 56],
  ]) {
    for (const side of [-1, 1]) {
      b.prism(
        [x, 0, top],
        [x - 10, side * 14.6, 10],
        0.18,
        0.18,
        3,
        PIR_HULL_DARK
      );
    }
  }
  b.prism([main, 0, 74], [fore, 0, 60], 0.18, 0.18, 3, PIR_HULL_DARK);
  // (the stern lanterns, lit)
  for (const y of [-9, 9]) {
    b.box([-51.5, y, 17], 1, 1, 2.6, 0, PIR_IRON);
    b.blob([-51.5, y, 21], 1.1, 1.4, PIR_LAMP, 0.05, true);
  }
}

/** The ship seen afar (FAR_MODELS): its hull, its masts and sails, its flag */
function farPirateShip(b: LowPolyBuilder) {
  pirateHull(b, false);
  pirateMast(b, -6, 8, 76);
  pirateMast(b, 24, 8, 62);
  for (const [x, z0, z1, half] of [
    [-6, 22, 42, 17],
    [-6, 45, 62, 13],
    [24, 20, 36, 14],
    [24, 39, 52, 10],
  ]) {
    quad(
      b,
      [x + 1, -half, z0],
      [x + 1, half, z0],
      [x + 1, half, z1],
      [x + 1, -half, z1],
      PIR_SAIL,
      false,
      true
    );
  }
  quad(
    b,
    [-6, 0, 77],
    [-17, 0, 77],
    [-17, 0, 84],
    [-6, 0, 84],
    PIR_FLAG,
    false,
    true
  );
}

/** A small pseudo-random offset from integers (the rock's jitter, the same each build) */
function pirateJitter(i: number, j: number): number {
  const s = Math.sin(i * 12.9898 + j * 78.233) * 43_758.5453;
  return s - Math.floor(s) - 0.5;
}

/**
 * The cave's wall on one side (x = side * wall), rough between its ends (y ±half,
 * where it meets the next piece's: no jitter there), from the floor to the roof's edge
 */
function pirateCaveWall(
  b: LowPolyBuilder,
  side: number,
  half: number,
  wall: number,
  roof: number
) {
  const ys = [-half, -half / 2, 0, half / 2, half];
  const zs = [0, roof * 0.45, roof * 0.85];
  const at = (iy: number, iz: number): Vec => {
    const inner = iy > 0 && iy < ys.length - 1;
    const bulge = iz === 1 ? -1.5 : 0;
    const j = inner ? pirateJitter(iy + side * 7, iz) * 4 : 0;
    return [side * (wall + bulge + j), ys[iy], zs[iz]];
  };
  for (let iy = 0; iy + 1 < ys.length; iy++) {
    for (let iz = 0; iz + 1 < zs.length; iz++) {
      const color = [PIR_ROCK_DARK, PIR_ROCK, PIR_ROCK_LIGHT][(iy + iz) % 3];
      quad(
        b,
        at(iy, iz),
        at(iy + 1, iz),
        at(iy + 1, iz + 1),
        at(iy, iz + 1),
        color
      );
    }
    // (up to the roof's edge, leaning in)
    const top = (k: number): Vec => [side * (wall - 6), ys[k], roof];
    quad(b, at(iy, 2), at(iy + 1, 2), top(iy + 1), top(iy), PIR_ROCK_DARK);
  }
}

/** A lantern hung on a bracket out of a wall (x, y, z: its flame), glowing */
function pirateLantern(b: LowPolyBuilder, x: number, y: number, z: number) {
  const out = Math.sign(x);
  b.box([x + out * 1.6, y, z + 2.2], 3.4, 0.5, 0.5, 0, PIR_IRON);
  b.box([x, y, z - 0.9], 1.6, 1.6, 0.4, 0, PIR_IRON);
  flame(b, x, y, z - 0.5, 0.6, 1.8, PIR_LAMP);
  b.pyramid([x, y, z + 1.4], 2, 1, 0, PIR_IRON);
}

/** The cave's floor between y0 and y1 (its walls' width), dark sand */
function pirateCaveFloor(b: LowPolyBuilder, y0: number, y1: number) {
  const w = PIRATE_PROP.wall + 2;
  quad(
    b,
    [-w, y0, 0.05],
    [w, y0, 0.05],
    [w, y1, 0.05],
    [-w, y1, 0.05],
    PIR_FLOOR
  );
}

/**
 * The cave's mouth (its face on y 0, the cave behind -y): a rough rock face round an
 * arched opening as wide as the cave, its lid back over the strip of the island left
 * out (pirate_cove.py STRIP), its apron of gravel in front, a skull carved over the
 * arch, two lanterns hung either side (glowing)
 */
function pirateMouth(b: LowPolyBuilder) {
  const { wall, roof } = PIRATE_PROP;
  const { side, top, lid } = PIRATE_PROP.face;
  const opening: [number, number][] = [
    [-wall, 0],
    [-wall, roof * 0.6],
    [-wall * 0.7, roof * 0.92],
    [0, roof + 2],
    [wall * 0.7, roof * 0.92],
    [wall, roof * 0.6],
    [wall, 0],
  ];
  const outline: [number, number][] = [
    [-side, 0],
    [-side - 2, top * 0.55],
    [-side * 0.62, top * 0.95],
    [0, top + 2],
    [side * 0.6, top * 0.92],
    [side + 2, top * 0.5],
    [side, 0],
  ];
  for (let k = 0; k + 1 < opening.length; k++) {
    const o0 = opening[k];
    const o1 = opening[k + 1];
    const p0 = outline[k];
    const p1 = outline[k + 1];
    const color = k % 2 ? PIR_ROCK : PIR_ROCK_LIGHT;
    // (its front, a little out at the outline: rough)
    quad(
      b,
      [o0[0], 0.4, o0[1]],
      [p0[0], 2.5 + pirateJitter(k, 1) * 2, p0[1]],
      [p1[0], 2.5 + pirateJitter(k + 1, 1) * 2, p1[1]],
      [o1[0], 0.4, o1[1]],
      color
    );
    // (the opening's reveal, back to the first segment)
    quad(
      b,
      [o0[0], 0.4, o0[1]],
      [o1[0], 0.4, o1[1]],
      [o1[0], -6, o1[1]],
      [o0[0], -6, o0[1]],
      PIR_ROCK_DARK
    );
  }
  // (the lid over the strip, back into the cliff)
  b.box([0, -lid / 2, top - 6], side * 2 + 4, lid, 7, 0, PIR_ROCK_DARK);
  // (rocks heaped round its feet and its brow)
  for (const [x, y, z, r] of [
    [-side + 2, 3, 2, 6],
    [side - 2, 3, 2, 7],
    [-side * 0.5, 2, top * 0.9, 7],
    [side * 0.45, 2, top * 0.86, 6],
  ]) {
    b.blob([x, y, z], r, r * 0.8, PIR_ROCK, 0.25);
  }
  // (the apron of gravel in front, over the strip's front)
  b.box([0, 6, -0.8], side * 2, 14, 1, 0, PIR_FLOOR);
  pirateCaveFloor(b, -6, 0.4);
  // (a skull carved over the arch)
  b.blob([0, 2.8, roof + 8], 3, 3.2, PIR_BONE, 0.08);
  for (const x of [-1.2, 1.2]) {
    b.box([x, 5.6, roof + 8], 1.2, 0.6, 1.2, 0, PIR_FLAG);
  }
  for (const x of [-wall - 3, wall + 3]) {
    pirateLantern(b, x, 3, roof * 0.7);
  }
}

/** A segment of the cave (y ±seg): its floor, rough walls, low roof, stalactites, a lantern on its right wall */
function pirateSegment(b: LowPolyBuilder) {
  const { wall, roof, seg } = PIRATE_PROP;
  pirateCaveFloor(b, -seg, seg);
  pirateCaveWall(b, -1, seg, wall, roof);
  pirateCaveWall(b, 1, seg, wall, roof);
  // (the roof, its ridge a little higher)
  const r = wall - 6;
  for (const [y0, y1] of [
    [-seg, 0],
    [0, seg],
  ]) {
    quad(
      b,
      [-r, y0, roof],
      [0, y0, roof + 3],
      [0, y1, roof + 3],
      [-r, y1, roof],
      PIR_ROCK_DARK
    );
    quad(
      b,
      [0, y0, roof + 3],
      [r, y0, roof],
      [r, y1, roof],
      [0, y1, roof + 3],
      PIR_ROCK_DARK
    );
  }
  for (const [x, y, len] of [
    [-8, -9, 6],
    [6, 5, 8],
    [12, -14, 5],
  ]) {
    b.prism([x, y, roof + 1], [x, y, roof + 1 - len], 1.4, 0.1, 4, PIR_ROCK);
  }
  pirateLantern(b, wall - 2.5, 0, roof * 0.6);
  // (stones at its walls' feet, off the lane)
  b.blob([-wall + 2, 8, 1], 2.4, 1.6, PIR_ROCK_DARK, 0.3);
  b.blob([wall - 2, -12, 1], 2, 1.4, PIR_ROCK_DARK, 0.3);
}

/** The cave's end: its back wall (y 0) and the rubble at its feet */
function pirateEnd(b: LowPolyBuilder) {
  const { wall, roof } = PIRATE_PROP;
  const xs = [-wall - 2, -wall / 2, 0, wall / 2, wall + 2];
  const zs = [0, roof * 0.5, roof + 3];
  const at = (ix: number, iz: number): Vec => [
    xs[ix],
    pirateJitter(ix, iz + 3) * 3,
    zs[iz],
  ];
  for (let ix = 0; ix + 1 < xs.length; ix++) {
    for (let iz = 0; iz + 1 < zs.length; iz++) {
      quad(
        b,
        at(ix, iz),
        at(ix + 1, iz),
        at(ix + 1, iz + 1),
        at(ix, iz + 1),
        (ix + iz) % 2 ? PIR_ROCK_DARK : PIR_ROCK
      );
    }
  }
  b.blob([-wall + 4, 3, 1], 4, 2.6, PIR_ROCK, 0.3);
  b.blob([wall - 5, 3, 1], 3.4, 2.2, PIR_ROCK_DARK, 0.3);
}

/**
 * The treasure chest, open (its front +y): its wooden box banded in gold, its lid
 * thrown back, its heap of gold coins and gems glowing, coins spilled round it
 */
function pirateChest(b: LowPolyBuilder) {
  b.box([0, 0, 0], 8, 5, 4.2, 0, PIR_WOOD);
  for (const x of [-3, 3]) {
    b.box([x, 0, -0.05], 0.8, 5.3, 4.4, 0, PIR_GOLD);
  }
  // (the lid thrown back)
  const c = Math.cos(1.9);
  const s = Math.sin(1.9);
  const lid = (x: number, y: number, z: number): Vec => [
    x,
    -2.5 + y * c - z * s,
    4.2 + y * s + z * c,
  ];
  quad(
    b,
    lid(-4, 0, 0),
    lid(4, 0, 0),
    lid(4, 5, 0),
    lid(-4, 5, 0),
    PIR_WOOD,
    false,
    true
  );
  quad(
    b,
    lid(-4, 0, 1.4),
    lid(4, 0, 1.4),
    lid(4, 5, 1.4),
    lid(-4, 5, 1.4),
    PIR_WOOD,
    false,
    true
  );
  // (the gold heaped in it, its gems: glowing)
  b.blob([0, 0, 4.2], 3.6, 1.6, PIR_GOLD, 0.15, true);
  b.blob([-1.6, 0.6, 5.4], 0.6, 0.6, "#ff4a5a", 0.05, true);
  b.blob([1.4, -0.4, 5.3], 0.6, 0.6, "#4affa8", 0.05, true);
  for (const [x, y] of [
    [5.6, 2],
    [-5.2, 3.4],
    [2.4, 4.6],
    [-1.4, 5.2],
  ]) {
    drum(b, x, y, 0, 0.3, 0.8, 0.8, 6, PIR_GOLD, PIR_GOLD, true);
  }
}

/** The ropes on the landing: two coils, a cargo net heaped, an anchor leaning */
function pirateRopes(b: LowPolyBuilder) {
  for (const [x, y] of [
    [-3, 0],
    [2.6, 2.4],
  ]) {
    drum(b, x, y, 0, 0.9, 2.4, 2.2, 8, PIR_ROPE);
    drum(b, x, y, 0.9, 1.6, 2, 1.6, 8, PIR_ROPE, PIR_HULL_DARK);
  }
  b.blob([3, -3.4, 0.6], 3.4, 1.4, "#4f5a3c", 0.25);
  // (the anchor, leaning on a crate's height)
  b.prism([-6, -3, 0.4], [-6, -3, 9], 0.5, 0.5, 4, PIR_IRON);
  b.prism([-8.6, -3, 1.6], [-3.4, -3, 1.6], 0.45, 0.45, 4, PIR_IRON);
  b.box([-6, -3, 8.4], 3, 0.6, 0.6, 0, PIR_IRON);
}

/**
 * The pirates' hideout (tools/hub/pirate_cove.py), one piece per variant (the prop's
 * 6th number, a bit each, PIRATE_PROP.bits): the cave's mouth (1), a segment of the
 * cave (2), its end (4), the treasure chest (8), the ropes and anchor on the landing
 * (16). None solid: the cave's walls are its lane's edges (hub-tunnels.ts)
 */
function piratePropParts(b: LowPolyBuilder, part: PropPart) {
  const bits = PIRATE_PROP.bits;
  part(bits.mouth, 1, 0, () => pirateMouth(b));
  part(bits.seg, 1, 0, () => pirateSegment(b));
  part(bits.end, 1, 0, () => pirateEnd(b));
  part(bits.chest, 1, 0, () => pirateChest(b));
  part(bits.ropes, 1, 0, () => pirateRopes(b));
}

// ---- Lava Works' factory in the volcano's crater (its models, to be laid) ----

const LW_RUST = "#7a4632";
const LW_RUST_DARK = "#53301f";
const LW_STEEL = "#5a5862";
const LW_STEEL_DARK = "#35343b";
const LW_CONCRETE = "#5d5856";
const LW_CONCRETE_DARK = "#433f3e";
const LW_GRATE = "#2c2a2e";
const LW_YELLOW = "#f2c230";
const LW_YELLOW_DARK = "#b88a1c";
const LW_BLACK = "#1e1c20";
const LW_SOOT = "#262224";
const LW_NEON = "#4fd8ff";
const LW_WINDOW = "#ffb257";
const LW_BEACON = "#ff3a2a";
const LW_LAVA = "#ff6a1a";
const LW_LAVA_HOT = "#ffb03a";
const LW_LAVA_DEEP = "#e0401a";
const LW_CRUST = "#3a2420";
const LW_ORANGE = "#e8742a";
const LW_ORANGE_DARK = "#a9501c";
const LW_SKIN = "#d9a27a";
const LW_ARC = "#d8f4ff";
const LW_SMOKE = "#3e383c";
const LW_SMOKE_LIGHT = "#5a5358";

/**
 * Black and yellow stripes, slanted, on the plane from o along u (length) and up v
 * (height), a little out along their normal (the face's own drawn under them)
 */
function lavaHazard(
  b: LowPolyBuilder,
  o: Vec,
  u: Vec,
  v: Vec,
  length: number,
  height: number,
  stripes: number
) {
  const w = length / stripes;
  const slant = Math.min(w, height);
  const at = (s: number, t: number): Vec => {
    const c = Math.min(length, Math.max(0, s));
    return [
      o[0] + u[0] * c + v[0] * t,
      o[1] + u[1] * c + v[1] * t,
      o[2] + u[2] * c + v[2] * t,
    ];
  };
  quad(
    b,
    at(0, 0),
    at(length, 0),
    at(length, height),
    at(0, height),
    LW_BLACK,
    false,
    true
  );
  for (let k = -1; k <= stripes; k += 2) {
    const s0 = k * w;
    const s1 = s0 + w;
    const lift = (p: Vec): Vec => {
      // (a hair in front of the black: along the plane's normal)
      const n: Vec = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      return [p[0] + n[0] * 0.05, p[1] + n[1] * 0.05, p[2] + n[2] * 0.05];
    };
    quad(
      b,
      lift(at(s0, 0)),
      lift(at(s1, 0)),
      lift(at(s1 + slant, height)),
      lift(at(s0 + slant, height)),
      LW_YELLOW,
      false,
      true
    );
  }
}

/** Hazard rings round an upright drum (x, y): `count` bands from z, alternating */
function lavaHazardRings(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  count: number,
  band: number
) {
  for (let k = 0; k < count; k++) {
    const z0 = z + k * band;
    drum(b, x, y, z0, z0 + band, r, r, 8, k % 2 ? LW_BLACK : LW_YELLOW);
  }
}

/** The tall brick stack: its plinth striped, its banded shaft, its sooty crown glowing, its beacon */
function lavaStack(b: LowPolyBuilder, part: PropPart, far: boolean) {
  const bit = LAVA_WORKS.bits.stack;
  const top = LAVA_WORKS.stack.top;
  part(bit, 1, 0, () => {
    b.box([0, 0, FOOTING_Z], 22, 22, 10 - FOOTING_Z, 0, LW_CONCRETE);
    b.prism([0, 0, 10], [0, 0, top - 4], 9, 6, 8, FORGE_BRICK);
    drum(b, 0, 0, top - 4, top, 6.8, 7.4, 8, LW_SOOT, LW_SOOT);
    drum(b, 0, 0, top, top + 0.3, 5.6, 5.6, 8, FURNACE, FURNACE, true);
    if (far) {
      return;
    }
    for (const [x0, y0, ux, uy] of [
      [-11, 11.01, 1, 0],
      [11.01, 11, 0, -1],
      [11, -11.01, -1, 0],
      [-11.01, -11, 0, 1],
    ]) {
      lavaHazard(b, [x0, y0, 5.5], [ux, uy, 0], [0, 0, 1], 22, 3, 6);
    }
    for (const z of [42, 80, 112]) {
      const r = 9 - (3 * (z - 10)) / (top - 14);
      drum(b, 0, 0, z, z + 1.8, r + 0.6, r + 0.6, 8, LW_STEEL_DARK);
    }
    // (its ladder up the front)
    for (const x of [-1.2, 1.2]) {
      b.prism([x, 9.4, 10], [x, 6.6, top - 6], 0.25, 0.25, 3, LW_STEEL_DARK);
    }
  });
  // (the red beacon on its crown, blinking at night)
  part(bit, 1, BLINK, () =>
    glowBox(b, [0, 7.2, top], 1.4, 1.4, 1.4, LW_BEACON)
  );
}

/** The twin steel stacks on their boiler house: lit windows, a blue neon, hazard rings */
function lavaPair(b: LowPolyBuilder, part: PropPart, far: boolean) {
  const bit = LAVA_WORKS.bits.pair;
  const [hx, hy, wall] = [15, 9, 22];
  part(bit, 1, 0, () => {
    b.box(
      [0, 0, FOOTING_Z],
      hx * 2 + 2,
      hy * 2 + 2,
      1 - FOOTING_Z,
      0,
      LW_CONCRETE_DARK
    );
    b.box([0, 0, 1], hx * 2, hy * 2, wall - 1, 0, LW_RUST);
    b.box([0, 0, wall], hx * 2 + 1, hy * 2 + 1, 1.2, 0, LW_RUST_DARK);
    const [first, second] = LAVA_WORKS.pair.tops;
    for (const [[x, y, top], r] of [
      [first, 4.6],
      [second, 4],
    ] as const) {
      b.prism([x, y, wall], [x, y, top - 1], r, r * 0.88, 8, LW_STEEL);
      drum(b, x, y, top - 1, top, r * 0.95, r, 8, LW_SOOT, LW_SOOT);
      drum(
        b,
        x,
        y,
        top,
        top + 0.2,
        r * 0.8,
        r * 0.8,
        8,
        FURNACE,
        FURNACE,
        true
      );
      if (!far) {
        lavaHazardRings(b, x, y, top - 9, r * 0.92, 4, 1.6);
        drum(
          b,
          x,
          y,
          wall + 10,
          wall + 11.2,
          r + 0.4,
          r + 0.4,
          8,
          LW_RUST_DARK
        );
      }
    }
    // (the pipe joining them)
    b.prism([first[0], 0, 52], [second[0], 0.6, 52], 1.4, 1.4, 6, LW_RUST_DARK);
    for (const side of ["front", "back"] as const) {
      for (let k = 0; k < 4; k++) {
        panel(b, hx, hy, side, -11 + k * 7.3, 4, 9, 15, LW_WINDOW, true, 0.2);
      }
    }
    panel(b, hx, hy, "front", 0, hx * 2 - 2, 17.5, 18.4, LW_NEON, true, 0.3);
    if (!far) {
      for (const side of ["left", "right"] as const) {
        for (let k = 0; k < 3; k++) {
          panel(
            b,
            hx,
            hy,
            side,
            -6 + k * 6,
            1.2,
            1,
            wall - 1,
            LW_RUST_DARK,
            false,
            0.15
          );
        }
      }
      // (its door, glowing orange inside)
      panel(b, hx, hy, "front", 0, 5, 1, 7, LW_LAVA, true, 0.25);
    }
  });
}

/**
 * The blast furnace: its plinth, its hearth with the taphole and its runner glowing
 * (+y), its bosh and conical shaft banded, the ring main and its tuyeres, four
 * uptakes joining over its top, the downcomer down to the dust catcher (+x), its skip
 * bridge climbing from -x
 */
function lavaFurnace(b: LowPolyBuilder, part: PropPart, far: boolean) {
  const bit = LAVA_WORKS.bits.furnace;
  const top = LAVA_WORKS.furnace.top;
  const sides = far ? 8 : 10;
  part(bit, 1, 0, () => {
    drum(b, 0, 0, FOOTING_Z, 4, 20, 20, sides, LW_CONCRETE_DARK);
    drum(b, 0, 0, 4, 20, 14, 14, sides, LW_RUST_DARK);
    drum(b, 0, 0, 20, 30, 14, 16.5, sides, LW_RUST);
    drum(b, 0, 0, 30, 70, 16.5, 10, sides, LW_RUST);
    drum(b, 0, 0, 70, 76, 10, 8.5, sides, LW_STEEL_DARK);
    drum(b, 0, 0, 76, 79, 8.5, 5, sides, LW_STEEL_DARK, LW_SOOT);
    // (the taphole and its runner to the front, glowing)
    const [tx, ty, tz] = LAVA_WORKS.furnace.tap;
    glowBox(b, [tx, ty, tz], 4, 1.4, 4, FURNACE_HOT);
    b.box([0, 22, 0], 5, 16, 1.2, 0, LW_CONCRETE_DARK);
    quad(
      b,
      [-1.6, 14.4, 1.25],
      [1.6, 14.4, 1.25],
      [1.6, 30, 1.25],
      [-1.6, 30, 1.25],
      LW_LAVA,
      true
    );
    // (the uptakes from its top, joining in their header)
    for (const [x, y] of [
      [6, 6],
      [-6, 6],
      [-6, -6],
      [6, -6],
    ]) {
      b.prism([x, y, 74], [x * 0.4, y * 0.4, top - 4], 1.8, 1.6, 6, LW_STEEL);
    }
    drum(b, 0, 0, top - 5, top - 1, 4, 3.6, 8, LW_STEEL_DARK, LW_SOOT);
    drum(b, 0, 0, top - 1, top - 0.8, 2.6, 2.6, 8, FURNACE, FURNACE, true);
    // (the downcomer, over to the dust catcher and down)
    b.prism([2, 0, top - 3], [26, 0, 60], 2, 2, 6, LW_STEEL);
    b.prism([26, 0, 60], [30, 0, 36], 2, 2, 6, LW_STEEL);
    drum(b, 30, 0, 0, 30, 6, 6, 8, LW_RUST_DARK);
    drum(b, 30, 0, 30, 37, 6, 2, 8, LW_RUST_DARK);
    drum(b, 30, 0, FOOTING_Z, 0, 6.6, 6.6, 8, LW_CONCRETE_DARK);
    // (the skip bridge, climbing to the top from -x)
    for (const y of [-2.5, 2.5]) {
      b.prism([-44, y, 0], [-9, y, 80], 0.8, 0.8, 4, LW_YELLOW_DARK);
    }
    if (far) {
      return;
    }
    for (let k = 1; k < 8; k++) {
      const t = k / 8;
      const p: Vec = [-44 + 35 * t, 0, 80 * t];
      b.box([p[0], 0, p[2] - 0.4], 0.8, 5.6, 0.8, 0, LW_YELLOW_DARK);
      b.prism([p[0], -2.5, 0], [p[0], -2.5, p[2]], 0.4, 0.4, 3, LW_STEEL_DARK);
    }
    // (its skip car halfway up)
    b.box([-26, 0, 40.4], 5, 4, 3.4, 0, LW_RUST_DARK);
    // (the bands, the ring main and its tuyeres glowing at their noses)
    for (const z of [40, 54]) {
      const r = 16.5 - (6.5 * (z - 30)) / 40;
      drum(b, 0, 0, z, z + 1.6, r + 0.5, r + 0.5, sides, LW_STEEL_DARK);
    }
    const ring = 19;
    for (let k = 0; k < 10; k++) {
      const a0 = (k / 10) * Math.PI * 2;
      const a1 = ((k + 1) / 10) * Math.PI * 2;
      b.prism(
        [Math.cos(a0) * ring, Math.sin(a0) * ring, 24],
        [Math.cos(a1) * ring, Math.sin(a1) * ring, 24],
        1.6,
        1.6,
        5,
        LW_STEEL
      );
      if (k % 2 === 0) {
        const a = a0 + 0.3;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        b.prism(
          [c * ring, s * ring, 23],
          [c * 14.6, s * 14.6, 16],
          0.6,
          0.6,
          4,
          LW_STEEL_DARK
        );
        glowBox(b, [c * 14.4, s * 14.4, 15.4], 1, 1, 1, FURNACE_HOT);
      }
    }
    // (glowing slits in its shell)
    for (const a of [0.6, 1.9, 2.6, 4.1, 5.2]) {
      const r = 15.7;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      quad(
        b,
        [c * r - s * 1.2, s * r + c * 1.2, 33],
        [c * r + s * 1.2, s * r - c * 1.2, 33],
        [c * (r - 1.3) + s * 1.2, s * (r - 1.3) - c * 1.2, 38],
        [c * (r - 1.3) - s * 1.2, s * (r - 1.3) + c * 1.2, 38],
        FURNACE,
        true,
        true
      );
    }
    // (a stripe round its hearth)
    lavaHazardRings(b, 0, 0, 17.5, 14.15, 2, 1.2);
  });
}

/**
 * The gantry crane, yellow, its girder along x over ± (half + 12): two A-frame legs
 * on their bogies (x ± half, braced), its girder striped at its ends, its cab under
 * it lit blue; its trolley, cable and hook sliding to and fro along the girder
 * (worksMaterial SLIDE_X)
 */
function lavaGantry(b: LowPolyBuilder, part: PropPart, far: boolean) {
  const bit = LAVA_WORKS.bits.gantry;
  const { half, girder, slide, period } = LAVA_WORKS.gantry;
  const span = half + 12;
  part(bit, 1, 0, () => {
    for (const x of [-half, half]) {
      b.box([x, 0, 0], 5, 20, 3, 0, LW_STEEL_DARK);
      for (const y of [-8, 8]) {
        b.prism([x, y, 3], [x, y * 0.3, girder], 1.4, 1.1, 4, LW_YELLOW);
      }
      b.box([x, 0, girder * 0.45], 2, 13, 1.6, 0, LW_YELLOW_DARK);
      if (!far) {
        for (const y of [-8, 8]) {
          drum(b, x - 1.6, y, -0.2, 0.3, 1.5, 1.5, 6, LW_BLACK);
          drum(b, x + 1.6, y, -0.2, 0.3, 1.5, 1.5, 6, LW_BLACK);
        }
        b.prism(
          [x, -7.4, 6],
          [x, 6.8, girder * 0.42],
          0.5,
          0.5,
          4,
          LW_YELLOW_DARK
        );
      }
    }
    b.box([0, 0, girder], span * 2, 7, 6, 0, LW_YELLOW);
    b.box([0, 0, girder + 6], span * 2, 7.4, 0.6, 0, LW_YELLOW_DARK);
    // (its cab hung under it, its glass lit blue)
    b.box([half - 12, 4, girder - 7], 6, 5, 7, 0, LW_STEEL_DARK);
    panel(
      b,
      3,
      6.5,
      "front",
      half - 12,
      4.6,
      girder - 5,
      girder - 1.6,
      LW_NEON,
      true,
      0.2
    );
    if (far) {
      return;
    }
    for (const [x0, dir] of [
      [-span, 1],
      [span, -1],
    ]) {
      for (const y of [-3.51, 3.51]) {
        lavaHazard(
          b,
          [x0, y, girder + 0.8],
          [dir, 0, 0],
          [0, 0, 1],
          12,
          4.4,
          4
        );
      }
    }
    // (its rails on the girder)
    for (const y of [-2.2, 2.2]) {
      b.box([0, y, girder + 6.6], span * 2 - 4, 0.6, 0.6, 0, LW_STEEL_DARK);
    }
  });
  // (the trolley, its cable and hook)
  part(bit, 1, 0, () =>
    moving(b, slide, 0, SLIDE_X + (Math.PI * 2) / period, () => {
      b.box([0, 0, girder + 7.2], 9, 9, 4, 0, LW_RUST);
      b.box([0, 0, girder + 11.2], 7, 7, 1, 0, LW_RUST_DARK);
      for (const y of [-1, 1]) {
        b.prism([0, y, girder], [0, y, 24], 0.2, 0.2, 3, LW_STEEL_DARK);
      }
      b.box([0, 0, 20], 3.6, 3.6, 4, 0, LW_YELLOW);
      if (!far) {
        lavaHazard(b, [-1.8, 1.81, 20.5], [1, 0, 0], [0, 0, 1], 3.6, 3, 3);
      }
      b.prism([0, 0, 20], [0, 0, 17], 0.6, 0.6, 4, LW_STEEL_DARK);
      b.prism([0, 0, 17], [1.8, 0, 15.6], 0.5, 0.5, 4, LW_STEEL_DARK);
      b.prism([1.8, 0, 15.6], [1.4, 0, 18], 0.5, 0.4, 4, LW_STEEL_DARK);
    })
  );
}

/**
 * The great gear's phase so that it meshes with `with` (phase `at`): a tooth of each
 * into the other's gap where they touch
 */
function lavaMeshPhase(
  gear: { x: number; z: number; r: number; teeth: number },
  driver: { x: number; z: number; r: number; teeth: number },
  at: number
): number {
  const theta = Math.atan2(gear.z - driver.z, gear.x - driver.x);
  const step = (Math.PI * 2) / driver.teeth;
  const gap = at + step / 2;
  const delta = (((theta - gap) % step) + step) % step;
  return theta + Math.PI + (delta * driver.r) / gear.r;
}

/**
 * The great gear's train against the wall (its faces in the model's x–z plane, the
 * wall behind -y): an iron plate bolted on the rock, the great gear and its two
 * smaller ones meshing, turning (worksMaterial), their axles' brackets, a warning
 * lamp glowing
 */
function lavaGear(b: LowPolyBuilder, part: PropPart, far: boolean) {
  const bit = LAVA_WORKS.bits.gear;
  const [great, pinion, idler] = LAVA_WORKS.train;
  part(bit, 1, 0, () => {
    // (the plate, its outline round the three)
    const outline: [number, number][] = [
      [-48, 46],
      [-40, 74],
      [-14, 72],
      [8, 80],
      [42, 76],
      [42, 50],
      [30, 14],
      [0, 8],
      [-30, 16],
    ];
    for (let k = 1; k + 1 < outline.length; k++) {
      const [ax, az] = outline[0];
      const [bx, bz] = outline[k];
      const [cx, cz] = outline[k + 1];
      b.tri([ax, 0.5, az], [bx, 0.5, bz], [cx, 0.5, cz], LW_STEEL_DARK, true);
    }
    for (const g of LAVA_WORKS.train) {
      b.prism(
        [g.x, 0.5, g.z],
        [g.x, 1.2, g.z],
        g.r * 0.4,
        g.r * 0.36,
        6,
        LW_RUST_DARK
      );
    }
    if (!far) {
      for (const [x, z] of outline) {
        b.box([x * 0.92, 0.6, z * 0.96 + 1.5], 1.4, 0.6, 1.4, 0, LW_STEEL);
      }
      glowBox(b, [36, 1.2, 64], 2.4, 1, 2.4, LW_LAVA_HOT);
    }
  });
  const phase = 0.1;
  const gears: [
    { x: number; z: number; r: number; teeth: number; turn: number },
    number,
    string,
    string,
  ][] = [
    [great, phase, LW_RUST, LW_RUST_DARK],
    [pinion, lavaMeshPhase(pinion, great, phase), LW_STEEL, LW_STEEL_DARK],
    [idler, lavaMeshPhase(idler, great, phase), LW_YELLOW_DARK, LW_RUST_DARK],
  ];
  for (const [g, at, color, dark] of gears) {
    part(bit, 1, 0, () =>
      turning(b, g.x, g.z, (Math.PI * 2) / g.turn, () =>
        worksGear(b, g.x, g.z, g.r, g.teeth, at, 1.2, 3.5, color, dark)
      )
    );
  }
}

/**
 * The ladle's portal: two legs (y ± legs) and their beam, striped; the pot of molten
 * iron hung by its trunnions on its tilt axis (LAVA_WORKS.ladle.pivot, along y), its
 * spout at +x, glowing; still (its pour, a danger, to come)
 */
function lavaLadle(b: LowPolyBuilder, part: PropPart, far: boolean) {
  const bit = LAVA_WORKS.bits.ladle;
  const { legs, beam, pivot, lip } = LAVA_WORKS.ladle;
  const [px, pz] = pivot;
  part(bit, 1, 0, () => {
    for (const y of [-legs, legs]) {
      b.box([0, y, FOOTING_Z], 8, 6, 3 - FOOTING_Z, 0, LW_CONCRETE_DARK);
      b.box([0, y, 3], 4, 4, beam - 3, 0, LW_RUST_DARK);
      // (its bearing)
      b.box([px, y - Math.sign(y) * 2.6, pz - 2], 3, 1.4, 4, 0, LW_STEEL_DARK);
    }
    b.box([0, 0, beam - 4], 5, legs * 2 + 4, 4, 0, LW_YELLOW);
    if (!far) {
      for (const x of [-2.51, 2.51]) {
        lavaHazard(
          b,
          [x, -legs - 2, beam - 3.6],
          [0, 1, 0],
          [0, 0, 1],
          legs * 2 + 4,
          3.2,
          10
        );
      }
      lavaHazardRings(b, 0, -legs, 3, 2.9, 2, 1.4);
      lavaHazardRings(b, 0, legs, 3, 2.9, 2, 1.4);
    }
  });
  // (the pot on its trunnions, its tilt axis through (px, pz))
  part(bit, 1, 0, () => {
    drum(b, px, 0, 16, 18, 8, 10, 10, LW_RUST_DARK);
    drum(b, px, 0, 18, 44, 10, 14, 10, LW_RUST);
    drum(b, px, 0, 44, 45.4, 14.6, 14.6, 10, LW_STEEL_DARK);
    drum(b, px, 0, 45.4, 45.6, 12.6, 12.6, 10, LW_LAVA, LW_LAVA_HOT, true);
    for (const y of [-1, 1]) {
      b.prism(
        [px, y * 12, pz],
        [px, y * (legs - 2.6), pz],
        1.6,
        1.6,
        6,
        LW_STEEL_DARK
      );
    }
    // (the spout at +x, its molten lip)
    const [lx, lz] = lip;
    quad(
      b,
      [11, -3, 45.4],
      [11, 3, 45.4],
      [lx, 2, lz],
      [lx, -2, lz],
      LW_STEEL_DARK,
      false,
      true
    );
    quad(
      b,
      [11, -2, 45.6],
      [11, 2, 45.6],
      [lx - 0.4, 1.3, lz + 0.1],
      [lx - 0.4, -1.3, lz + 0.1],
      LW_LAVA_HOT,
      true,
      true
    );
    if (!far) {
      drum(b, px, 0, 30, 31.6, 13, 13, 10, LW_STEEL_DARK);
      b.blob([lx + 0.4, 0, lz - 2], 0.9, 1.6, LW_LAVA_HOT, 0.1, true);
    }
  });
}

/**
 * The ladle's model in its two pieces (model units, unlit colors): its portal, its pot
 * moved to its tilt axis (LAVA_WORKS.ladle.pivot at the origin). The pouring ladles
 * over Lava Works' high deck (traps/lava-traps.ts: the pot tipped as it pours)
 */
export function lavaLadlePieces(): {
  portal: BufferGeometry;
  pot: BufferGeometry;
} {
  const b = new LowPolyBuilder(() => 0, 41);
  const ends: number[] = [];
  lavaLadle(
    b,
    (_mask, _want, _move, draw) => {
      draw();
      ends.push(b.vertexCount);
    },
    false
  );
  const whole = b.mesh()?.geometry;
  const piece = (from: number, to: number, dx = 0, dz = 0) => {
    const geometry = new BufferGeometry();
    if (!whole || to <= from) {
      return geometry;
    }
    const position = whole
      .getAttribute("position")
      .array.slice(from * 3, to * 3) as Float32Array;
    for (let i = 0; i < position.length; i += 3) {
      position[i] -= dx;
      position[i + 2] -= dz;
    }
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setAttribute(
      "color",
      new BufferAttribute(
        whole.getAttribute("color").array.slice(from * 3, to * 3),
        3
      )
    );
    geometry.computeBoundingSphere();
    return geometry;
  };
  const [px, pz] = LAVA_WORKS.ladle.pivot;
  const pieces = {
    portal: piece(0, ends[0] ?? 0),
    pot: piece(ends[0] ?? 0, ends[1] ?? 0, px, pz),
  };
  whole?.dispose();
  return pieces;
}

/** Lava Works' big pieces (LAVA_WORKS.bits; `far`: their poorer models, FAR_MODELS) */
function lavaWorksParts(b: LowPolyBuilder, part: PropPart, far = false) {
  lavaStack(b, part, far);
  lavaPair(b, part, far);
  lavaFurnace(b, part, far);
  lavaGantry(b, part, far);
  lavaGear(b, part, far);
  lavaLadle(b, part, far);
}

/** A railing along x from x0 to x1 at y, its deck at z: posts, top and mid rails, yellow */
function lavaRail(
  b: LowPolyBuilder,
  x0: number,
  x1: number,
  y: number,
  z: number,
  far: boolean
) {
  b.prism([x0, y, z + 4], [x1, y, z + 4], 0.3, 0.3, 4, LW_YELLOW);
  if (far) {
    return;
  }
  b.prism([x0, y, z + 2], [x1, y, z + 2], 0.22, 0.22, 3, LW_YELLOW);
  const n = Math.max(1, Math.round(Math.abs(x1 - x0) / 8));
  for (let k = 0; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n;
    b.box([x, y, z], 0.5, 0.5, 4, 0, LW_YELLOW_DARK);
  }
}

/** A pipe's trestle at x (across y ± 5): two posts and a beam under the pipes */
function lavaTrestle(b: LowPolyBuilder, x: number, top: number) {
  for (const y of [-4.6, 4.6]) {
    b.box([x, y, 0], 1, 1, top, 0, LW_STEEL_DARK);
  }
  b.box([x, 0, 1.6], 1.2, 10.4, 1, 0, LW_STEEL_DARK);
}

/**
 * A pipe run's section along x (± LAVA_PROP.pipe.half): a big rusty pipe and a steel
 * one on their trestles, flanged, the catwalk over them (its grating deck, black and
 * yellow edges, its railings), a blue lamp on a post
 */
function lavaPipe(b: LowPolyBuilder, far: boolean) {
  const { half, deck } = LAVA_PROP.pipe;
  b.prism([-half, -2.4, 4.6], [half, -2.4, 4.6], 2.6, 2.6, 8, LW_RUST);
  b.prism([-half, 2.8, 3.8], [half, 2.8, 3.8], 1.8, 1.8, 6, LW_STEEL);
  for (const x of [-12, 12]) {
    lavaTrestle(b, x, deck - 0.6);
  }
  b.box([0, 0, deck - 0.6], half * 2, 7, 0.6, 0, LW_GRATE);
  for (const y of [-3.4, 3.4]) {
    lavaRail(b, -half, half, y, deck, far);
  }
  if (far) {
    return;
  }
  for (const x of [-8, 8]) {
    b.prism(
      [x - 0.4, -2.4, 4.6],
      [x + 0.4, -2.4, 4.6],
      3.1,
      3.1,
      8,
      LW_RUST_DARK
    );
  }
  for (const y of [-3.51, 3.51]) {
    lavaHazard(
      b,
      [-half, y, deck - 0.6],
      [1, 0, 0],
      [0, 0, 1],
      half * 2,
      0.6,
      10
    );
  }
  b.box([half - 2, 3.4, deck], 0.5, 0.5, 7, 0, LW_STEEL_DARK);
  glowBox(b, [half - 2, 3.4, deck + 7], 1, 1, 0.8, LW_NEON);
}

/**
 * A pipe run's corner: the pipes from -x turning round to +y (their bends round
 * (-6, 6)), the catwalk turning with them over them (its railings either side), a
 * valve's hand wheel on the bend, its trestles
 */
function lavaElbow(b: LowPolyBuilder, far: boolean) {
  const { half, deck } = LAVA_PROP.pipe;
  const bend = 6;
  // (a pipe `out` off the run's middle, on the turn's outer side if positive)
  const pipe = (
    out: number,
    z: number,
    radius: number,
    color: string,
    sides: number
  ) => {
    const steps = far ? 2 : 3;
    let last: Vec = [-bend, -out, z];
    b.prism([-half, -out, z], last, radius, radius, sides, color);
    for (let k = 1; k <= steps; k++) {
      const a = (k / steps) * (Math.PI / 2);
      const p: Vec = [
        -bend + Math.sin(a) * (bend + out),
        bend - Math.cos(a) * (bend + out),
        z,
      ];
      b.prism(last, p, radius, radius, sides, color);
      last = p;
    }
    b.prism(last, [out, half, z], radius, radius, sides, color);
  };
  pipe(2.4, 4.6, 2.6, LW_RUST, 8);
  pipe(-2.8, 3.8, 1.8, LW_STEEL, 6);
  lavaTrestle(b, -12, deck - 0.6);
  for (const x of [-4.6, 4.6]) {
    b.box([x, 12, 0], 1, 1, deck - 0.6, 0, LW_STEEL_DARK);
  }
  b.box([0, 12, 1.6], 10.4, 1.2, 1, 0, LW_STEEL_DARK);
  // (the deck: along x to the corner, then along y)
  b.box([-(half - 3.5) / 2, 0, deck - 0.6], half + 3.5, 7, 0.6, 0, LW_GRATE);
  b.box([0, (half + 3.5) / 2, deck - 0.6], 7, half - 3.5, 0.6, 0, LW_GRATE);
  // (its railings: outer, inner)
  lavaRail(b, -half, 3.4, -3.4, deck, far);
  lavaRail(b, -half, -3.4, 3.4, deck, far);
  b.prism([3.4, -3.4, deck + 4], [3.4, half, deck + 4], 0.3, 0.3, 4, LW_YELLOW);
  b.prism(
    [-3.4, 3.4, deck + 4],
    [-3.4, half, deck + 4],
    0.3,
    0.3,
    4,
    LW_YELLOW
  );
  if (far) {
    return;
  }
  for (const x of [-3.4, 3.4]) {
    b.prism(
      [x, x < 0 ? 3.4 : -3.4, deck + 2],
      [x, half, deck + 2],
      0.22,
      0.22,
      3,
      LW_YELLOW
    );
    for (const y of [x < 0 ? 3.4 : -3.4, 10, half]) {
      b.box([x, y, deck], 0.5, 0.5, 4, 0, LW_YELLOW_DARK);
    }
  }
  // (the valve's hand wheel on the big pipe's bend)
  const a = Math.PI / 4;
  const [vx, vy] = [
    -bend + Math.sin(a) * (bend + 2.4),
    bend - Math.cos(a) * (bend + 2.4),
  ];
  b.prism([vx, vy, 7.2], [vx, vy, 9.2], 0.4, 0.4, 4, LW_STEEL_DARK);
  drum(b, vx, vy, 9.2, 9.7, 1.8, 1.8, 8, LW_YELLOW, LW_BLACK);
}

/**
 * A workshop lit from inside: its rusty walls of corrugated sheets, its roof and
 * vent, its door rolled up on its forge's glow, its lit windows, a blue neon under its
 * eaves, a lamp over its door
 */
function lavaWorkshop(b: LowPolyBuilder, far: boolean) {
  const [hx, hy, wall] = [15, 9, 13];
  b.box(
    [0, 0, FOOTING_Z],
    hx * 2 + 2,
    hy * 2 + 2,
    1 - FOOTING_Z,
    0,
    LW_CONCRETE_DARK
  );
  b.box([0, 0, 1], hx * 2, hy * 2, wall - 1, 0, LW_RUST);
  const ridge = wall + 5;
  quad(
    b,
    [-hx - 1, -hy - 1, wall],
    [hx + 1, -hy - 1, wall],
    [hx + 1, 0, ridge],
    [-hx - 1, 0, ridge],
    LW_STEEL_DARK
  );
  quad(
    b,
    [hx + 1, hy + 1, wall],
    [-hx - 1, hy + 1, wall],
    [-hx - 1, 0, ridge],
    [hx + 1, 0, ridge],
    LW_STEEL_DARK
  );
  b.tri([hx, hy, wall], [hx, -hy, wall], [hx, 0, ridge], LW_RUST_DARK);
  b.tri([-hx, -hy, wall], [-hx, hy, wall], [-hx, 0, ridge], LW_RUST_DARK);
  // (the door rolled up on the forge's glow, the windows lit, the neon)
  panel(b, hx, hy, "front", -4, 10, 1, 9, FURNACE, true, 0.2);
  for (const u of [7, 12]) {
    panel(b, hx, hy, "front", u, 3, 5, 9, LW_WINDOW, true, 0.2);
  }
  panel(
    b,
    hx,
    hy,
    "front",
    0,
    hx * 2 - 1,
    wall - 1.6,
    wall - 0.9,
    LW_NEON,
    true,
    0.3
  );
  for (const u of [-7, 0, 7]) {
    panel(b, hx, hy, "back", u, 3.4, 5, 9, LW_WINDOW, true, 0.2);
  }
  // (its vent on the ridge)
  drum(b, 8, 0, ridge - 1, ridge + 4, 1.6, 1.4, 6, LW_STEEL, LW_SOOT);
  if (far) {
    return;
  }
  for (const side of SIDES) {
    const along = side === "front" || side === "back" ? hx : hy;
    for (let u = -along + 2; u < along - 1; u += 4) {
      if (side === "front" && u > -10 && u < 14) {
        continue;
      }
      panel(b, hx, hy, side, u, 1.1, 1, wall - 0.6, LW_RUST_DARK, false, 0.12);
    }
  }
  b.box([-4, hy + 0.4, 9.4], 11, 1, 1, 0, LW_STEEL_DARK);
  lavaHazard(b, [-9, hy + 0.95, 9.4], [1, 0, 0], [0, 0, 1], 10, 1, 6);
  b.box([-4, hy + 1.2, 11.2], 2, 1.6, 0.6, 0, LW_STEEL_DARK);
  glowBox(b, [-4, hy + 1.2, 10.7], 1.4, 1.2, 0.5, LW_WINDOW);
  // (barrels by the door)
  drum(b, 9.5, hy + 3, 0, 3.4, 1.4, 1.4, 6, LW_YELLOW, LW_BLACK);
  drum(b, 12.4, hy + 2.6, 0, 3.4, 1.4, 1.4, 6, LW_RUST_DARK);
}

/**
 * The welding robot: its striped base, its turret, its arm reaching over the girder
 * on its trestles in front (+y), sweeping along its seam (worksMaterial ROCK); its
 * torch's arc glowing (its sparks: gorgesteam `sparks`, at LAVA_PROP.welder.seam)
 */
function lavaWelder(b: LowPolyBuilder, part: PropPart, far: boolean) {
  const bit = LAVA_PROP.bits.welder;
  const [sx, sy, sz] = LAVA_PROP.welder.seam;
  part(bit, 1, 0, () => {
    drum(b, 0, 0, 0, 2.2, 3.2, 3, 8, LW_STEEL_DARK);
    drum(b, 0, 0, 2.2, 5.4, 2.6, 2.3, 8, LW_YELLOW);
    // (the girder on its two trestles)
    b.box([sx, sy, 4], 16, 1.6, 2.4, 0, LW_STEEL);
    for (const x of [-6, 6]) {
      b.box([x, sy, 0], 1.6, 2.6, 4, 0, LW_STEEL_DARK);
    }
    glowBox(b, [sx, sy, sz - 0.4], 2.6, 1.8, 0.2, LW_LAVA_HOT);
    if (!far) {
      lavaHazardRings(b, 0, 0, 0.6, 3.25, 1, 1.2);
    }
  });
  part(bit, 1, 0, () =>
    moving(b, 0, 5.4, ROCK + (Math.PI * 2) / LAVA_PROP.welder.period, () => {
      b.box([0, 0, 5.4], 3.4, 3.4, 2.4, 0, LW_YELLOW_DARK);
      b.prism([0, 0, 7], [0, 3.6, 12.4], 1, 0.9, 6, LW_YELLOW);
      drum(b, 0, 3.6, 11.4, 13.2, 1.2, 1.2, 6, LW_STEEL_DARK);
      b.prism([0, 3.6, 12.4], [0, sy - 0.6, sz + 3], 0.8, 0.7, 6, LW_YELLOW);
      b.prism(
        [0, sy - 0.6, sz + 3],
        [0, sy, sz + 0.4],
        0.4,
        0.25,
        4,
        LW_STEEL_DARK
      );
      b.blob([0, sy, sz + 0.2], 0.6, 0.6, LW_ARC, 0.1, true);
    })
  );
}

/**
 * The foreman robot (a character to come: LAVA_PROP.foreman, its line): on its tracks,
 * its striped yellow body, its head's blue visor glowing under its hard hat, a
 * clipboard in its left hand, its right raised; its antenna's light blinking at night
 */
function lavaForeman(b: LowPolyBuilder, part: PropPart, far: boolean) {
  const bit = LAVA_PROP.bits.foreman;
  part(bit, 1, 0, () => {
    for (const x of [-2.6, 2.6]) {
      b.box([x, 0, 0], 1.8, 6, 2.2, 0, LW_BLACK);
    }
    b.box([0, 0, 2.2], 4, 3, 1.4, 0, LW_STEEL_DARK);
    b.box([0, 0, 3.6], 6, 3.8, 6, 0, LW_YELLOW);
    b.box([0, 0, 9.6], 1.6, 1.6, 0.8, 0, LW_STEEL_DARK);
    b.box([0, 0, 10.4], 4.4, 3.6, 3.2, 0, LW_STEEL);
    panel(b, 2.2, 1.8, "front", 0, 3.4, 11.6, 12.8, LW_NEON, true, 0.1);
    // (its hard hat)
    drum(b, 0, 0, 13.6, 15, 2.6, 2, 8, LW_YELLOW);
    drum(b, 0, 0.4, 13.5, 13.9, 3.2, 3.2, 8, LW_YELLOW_DARK);
    // (its arms: the clipboard, the raised hand)
    b.prism([-3.4, 0, 8.6], [-4, 1.8, 5.6], 0.6, 0.6, 4, LW_STEEL_DARK);
    b.box([-4, 2.4, 5], 2.4, 0.3, 3, 0.2, TRIM);
    b.prism([3.4, 0, 8.6], [4.6, 0.6, 12.6], 0.6, 0.6, 4, LW_STEEL_DARK);
    b.box([4.6, 0.6, 12.6], 1, 1, 1, 0, LW_STEEL);
    if (!far) {
      lavaHazard(b, [-3, 1.91, 5], [1, 0, 0], [0, 0, 1], 6, 1.6, 4);
      b.prism([1.4, 0, 15], [1.8, 0, 17.4], 0.12, 0.12, 3, LW_STEEL_DARK);
    }
  });
  part(bit, 1, BLINK, () =>
    glowBox(b, [1.8, 0, 17.4], 0.5, 0.5, 0.5, LW_BEACON)
  );
}

/** A worker in orange overalls, hard hat on, a wrench in hand (about 9 high) */
function lavaWorker(b: LowPolyBuilder, far: boolean) {
  for (const x of [-0.7, 0.7]) {
    b.box([x, 0.2, 0], 0.9, 1.3, 0.6, 0, LW_BLACK);
    b.box([x, 0, 0.6], 0.8, 0.8, 3.4, 0, LW_ORANGE_DARK);
  }
  b.box([0, 0, 4], 2.4, 1.4, 2.8, 0, LW_ORANGE);
  b.box([0, 0, 5.4], 2.45, 1.45, 0.4, 0, LW_YELLOW);
  for (const x of [-1.5, 1.5]) {
    b.prism([x, 0, 6.4], [x * 1.1, 0.4, 3.8], 0.35, 0.3, 4, LW_ORANGE);
  }
  b.box([0, 0, 6.8], 1.2, 1.2, 1.2, 0, LW_SKIN);
  drum(b, 0, 0, 7.9, 8.8, 0.95, 0.75, 6, LW_YELLOW);
  if (!far) {
    drum(b, 0, 0.2, 7.85, 8.05, 1.2, 1.2, 6, LW_YELLOW_DARK);
    b.prism([1.65, 0.4, 3.8], [1.9, 1.6, 2.4], 0.2, 0.2, 3, LW_STEEL);
  }
}

/** Lava Works' small pieces (LAVA_PROP.bits; `far`: their poorer models, FAR_MODELS) */
function lavaPropParts(b: LowPolyBuilder, part: PropPart, far = false) {
  const bits = LAVA_PROP.bits;
  part(bits.pipe, 1, 0, () => lavaPipe(b, far));
  part(bits.elbow, 1, 0, () => lavaElbow(b, far));
  part(bits.workshop, 1, 0, () => lavaWorkshop(b, far));
  lavaWelder(b, part, far);
  lavaForeman(b, part, far);
  part(bits.worker, 1, 0, () => lavaWorker(b, far));
}

/**
 * A lava fall down the crater's wall (`lavafall`): the molten tongue over its lip (z
 * 20, from y -8 to -1.6), its veil falling all but straight to its foot (the origin,
 * the lava below), 14 wide, scaled to the drop; glowing, its streaks running down as a
 * fall's (`waterfallMaterial`); its crusted edges dark, its splash at its foot
 */
function lavaFall(b: LowPolyBuilder) {
  const rows = [0, 0.15, 0.4, 0.7, 1];
  const at = (c: number, r: number): Vec => {
    const t = rows[r];
    return [
      -7 + c * 3.5,
      -1.6 * (1 - Math.sqrt(t)) + ((c * 2 + r) % 3) * 0.12,
      20 - 20 * t,
    ];
  };
  for (let c = 0; c < 4; c++) {
    quad(
      b,
      [-7 + c * 3.5, -8, 20.25],
      [-3.5 + c * 3.5, -8, 20.25],
      at(c + 1, 0),
      at(c, 0),
      LW_LAVA_HOT,
      true
    );
    for (let r = 0; r < rows.length - 1; r++) {
      const edge = c === 0 || c === 3;
      quad(
        b,
        at(c, r),
        at(c + 1, r),
        at(c + 1, r + 1),
        at(c, r + 1),
        edge ? LW_LAVA_DEEP : LW_LAVA,
        true
      );
    }
  }
  // (the crust either side, dark)
  for (const x of [-7.6, 7.6]) {
    b.prism([x, -3, 20.6], [x * 1.05, 0.2, 0.4], 1.1, 1.6, 5, LW_CRUST);
  }
  // (its splash at its foot)
  b.blob([0, 1.6, 0.6], 4.6, 1.4, LW_LAVA_HOT, 0.25, true);
  b.blob([-3.4, 3.2, 0.3], 2, 0.8, LW_LAVA, 0.25, true);
  b.blob([3.6, 2.8, 0.3], 2.2, 0.8, LW_LAVA, 0.25, true);
}

/**
 * The old villager (`villager`, model units, his front +y): his height to his hat's
 * tip (the bubble's anchor, tools/hub/npcs.py VILLAGER_TOP), his colours (the mock-up's,
 * design/roam-riders.pen page 11)
 */
export const VILLAGER = { top: 9.6 } as const;
const VILLAGER_TUNIC = "#5b7fb8";
const VILLAGER_TUNIC_DARK = "#4a6a9e";
const VILLAGER_CLOTH = "#3a3050";
const VILLAGER_SKIN = "#f1c9a5";
const VILLAGER_BEARD = "#ededed";
const VILLAGER_HAT = "#c9a23a";
const VILLAGER_HAT_DARK = "#a8832a";
const VILLAGER_STAFF = "#7a5230";
const VILLAGER_EYE = "#2a2030";

/**
 * Vieux Brumaire (`far`: his poorer model, FAR_MODELS): an old villager a little bent,
 * his blue tunic belted, his conical straw hat wide over his white beard, his hands
 * on his staff at his right (about 9.6 high, 5 wide with the hat's brim)
 */
function villager(b: LowPolyBuilder, far: boolean) {
  const sides = far ? 4 : 7;
  if (!far) {
    // (his sandals, his legs under the tunic)
    for (const x of [-0.55, 0.55]) {
      b.box([x, 0.15, 0], 0.7, 1.1, 0.35, 0, VILLAGER_STAFF);
      b.box([x, 0, 0.35], 0.55, 0.55, 1.6, 0, VILLAGER_CLOTH);
    }
  }
  // (the tunic: wider at its hem, a darker hem, its belt)
  drum(b, 0, 0, far ? 0.2 : 1.6, 4.4, 1.75, 1.35, sides, VILLAGER_TUNIC);
  if (!far) {
    drum(b, 0, 0, 1.5, 1.9, 1.8, 1.78, sides, VILLAGER_TUNIC_DARK);
    drum(b, 0, 0, 4, 4.45, 1.42, 1.38, sides, VILLAGER_CLOTH);
  }
  // (the chest, bent a little forward)
  b.prism([0, 0, 4.3], [0, 0.35, 6.3], 1.38, 1.05, sides, VILLAGER_TUNIC);
  // (the arms down to his hands on the staff, at his right; his left by his side)
  b.prism([1.15, 0.3, 6], [1.85, 0.95, 4.6], 0.38, 0.32, 4, VILLAGER_TUNIC);
  b.prism([-1.15, 0.3, 6], [-1.45, 0.45, 4], 0.38, 0.32, 4, VILLAGER_TUNIC);
  if (!far) {
    b.blob([1.95, 1.05, 4.5], 0.36, 0.36, VILLAGER_SKIN, 0.1);
    b.blob([-1.5, 0.5, 3.85], 0.34, 0.34, VILLAGER_SKIN, 0.1);
  }
  // (the head, forward of the shoulders)
  drum(b, 0, 0.45, 6.3, 7.75, 0.78, 0.72, sides, VILLAGER_SKIN);
  // (the beard: a white wedge down his chest; his moustache)
  b.prism(
    [0, 1.05, 6.9],
    [0, 1.45, 4.7],
    0.72,
    0.08,
    far ? 3 : 5,
    VILLAGER_BEARD
  );
  if (!far) {
    b.box([0, 1.15, 6.85], 1.2, 0.3, 0.3, 0, VILLAGER_BEARD);
    for (const x of [-0.32, 0.32]) {
      b.box([x, 1.15, 7.2], 0.18, 0.1, 0.22, 0, VILLAGER_EYE);
    }
    // (his white eyebrows under the brim)
    b.box([0, 1.12, 7.48], 1, 0.14, 0.14, 0, VILLAGER_BEARD);
  }
  // (the conical straw hat: its wide brim, its band, its tip)
  drum(
    b,
    0,
    0.45,
    7.55,
    7.8,
    2.6,
    2.45,
    far ? 6 : 10,
    VILLAGER_HAT_DARK,
    VILLAGER_HAT
  );
  b.prism(
    [0, 0.45, 7.8],
    [0, 0.4, VILLAGER.top],
    2.3,
    0.05,
    far ? 6 : 10,
    VILLAGER_HAT
  );
  if (!far) {
    drum(b, 0, 0.45, 7.8, 8.15, 1.75, 1.6, 10, VILLAGER_HAT_DARK);
  }
  // (the staff, taller than him, its knob)
  b.prism([2.05, 1.2, 0], [1.95, 1.05, 8.4], 0.2, 0.16, 4, VILLAGER_STAFF);
  if (!far) {
    b.blob([1.95, 1.05, 8.5], 0.34, 0.3, VILLAGER_STAFF, 0.15);
  }
}

// ---- The hint steles (tools/hub/hint_steles.py, hint-steles.ts) ----

/**
 * A hint stele's measures (model units, its foot at the origin; at scale 100 a model
 * unit is 1.5 map px): its slab `width` x `depth`, its straight sides up to `shoulder`
 * then its rounded top (`width` / 2 round), on its plinth `plinth` high
 */
export const HINT_STELE = {
  width: 8,
  depth: 2.6,
  plinth: 1.6,
  shoulder: 13.4,
} as const;
const STELE_STONE = "#8e97a3";
const STELE_STONE_DARK = "#5c6570";
const STELE_CARVED = "#3a414a";
/** Its glyph's azure (the design's #BFF4FF light, #7FE3FF line): glowing softly */
const STELE_GLYPH = "#9eeaff";
const STELE_GLYPH_DIM = "#4fa9c4";

/**
 * A hint stele (`hintstele`, hint_steles.py): a grey stone slab on its plinth, its top
 * rounded, a fox's glyph glowing azure on both its faces (a diamond, two ears, a tail's
 * flick: bright triangles, the glow's), three engraved lines under it (the poem); moss
 * and two stones at its foot. ~20 map px high. `far`: its plinth, its slab and its
 * glyph only (FAR_MODELS)
 */
function hintStele(b: LowPolyBuilder, far: boolean) {
  const { width, depth, plinth, shoulder } = HINT_STELE;
  const half = width / 2;
  // (its plinth, sunk a little: a slope under it)
  b.box(
    [0, 0, -1.2],
    width + 3,
    depth + 2.4,
    plinth + 1.2,
    0,
    STELE_STONE_DARK
  );
  // (its slab up to its shoulders)
  b.box([0, 0, plinth], width, depth, shoulder - plinth, 0, STELE_STONE);
  if (far) {
    // (its top: a wedge)
    b.prism(
      [0, -depth / 2, shoulder],
      [0, depth / 2, shoulder],
      half,
      half,
      4,
      STELE_STONE
    );
  } else {
    // (its rounded top: a half drum across it, its lower half in the slab)
    b.prism(
      [0, -depth / 2, shoulder],
      [0, depth / 2, shoulder],
      half,
      half,
      10,
      STELE_STONE
    );
  }
  // The glyph on both faces, just off the stone: a fox's head (a diamond), its two
  // ears, a flick of its tail; a dimmer ring of light round it (near only)
  const gz = shoulder - 1.2;
  for (const side of [-1, 1]) {
    const y = side * (depth / 2 + 0.06);
    const at = (x: number, z: number): Vec => [x, y, gz + z];
    // (the head)
    quad(
      b,
      at(0, -2.1),
      at(1.7, 0),
      at(0, 1.3),
      at(-1.7, 0),
      STELE_GLYPH,
      true
    );
    if (far) {
      continue;
    }
    // (its ears)
    b.tri(
      at(-1.5, 0.3),
      at(-0.4, 1.1),
      at(-1.4, 2.4),
      STELE_GLYPH,
      false,
      true
    );
    b.tri(at(1.5, 0.3), at(1.4, 2.4), at(0.4, 1.1), STELE_GLYPH, false, true);
    // (the tail's flick under it)
    b.tri(
      at(0.3, -2.4),
      at(2.4, -3.3),
      at(0.9, -2.9),
      STELE_GLYPH,
      false,
      true
    );
    // (its halo: four dim strokes round it, as a light on the stone)
    const ys = side * (depth / 2 + 0.03);
    const ring = (x: number, z: number): Vec => [x, ys, gz + z];
    quad(
      b,
      ring(-2.6, -0.2),
      ring(-2.2, -0.2),
      ring(-2.2, 1.8),
      ring(-2.6, 1.8),
      STELE_GLYPH_DIM,
      true
    );
    quad(
      b,
      ring(2.2, -0.2),
      ring(2.6, -0.2),
      ring(2.6, 1.8),
      ring(2.2, 1.8),
      STELE_GLYPH_DIM,
      true
    );
  }
  if (far) {
    return;
  }
  // The engraved lines under the glyph (through the slab: on both faces)
  for (const [z, w] of [
    [shoulder - 5.6, 5.4],
    [shoulder - 7.2, 4.2],
    [shoulder - 8.8, 5],
  ] as const) {
    b.box([0, 0, z], w, depth + 0.16, 0.36, 0, STELE_CARVED);
  }
  // Moss and two stones at its foot
  b.blob([-half - 0.6, depth / 2 + 0.8, 0.3], 1.4, 0.7, MOSS, 0.25);
  b.blob([half + 0.2, -depth / 2 - 0.9, 0.2], 1.1, 0.6, MOSS_LIGHT, 0.25);
  b.blob([half + 1.9, depth / 2 + 1.6, 0], 0.9, 0.6, STELE_STONE_DARK, 0.3);
  b.blob([-half - 2.1, -depth / 2 - 1.2, 0], 0.7, 0.5, STELE_STONE, 0.3);
}

// ---- Wukong's bamboo grove (tools/hub/bamboo_grove.py) ----

const GROVE_CANE = "#7ea53c";
const GROVE_CANE_DARK = "#5f8a2c";
const GROVE_CANE_OLD = "#9fae4c";
const GROVE_CUT = "#d9d39a";
const GROVE_LEAF = "#4f9a36";
const GROVE_LEAF_DARK = "#3a7d2a";
const GROVE_LEAF_LIGHT = "#6fb447";
const GROVE_SHEATH = "#8a7a3e";
const GROVE_ROPE = "#e8e0c4";
const GROVE_EARTH = "#5d5a36";
const GROVE_STONE = "#8f938a";
const GROVE_STONE_DARK = "#6c7069";
const GROVE_STONE_DEEP = "#2c302b";
const GROVE_TILE = "#4d5754";
const GROVE_TILE_DARK = "#3b4442";
const GROVE_MOSS = "#5f8a3a";
const GROVE_MOSS_LIGHT = "#7aa646";

/** A spray's leaves: the light one, the others in turn */
const GROVE_LEAVES = [GROVE_LEAF_LIGHT, GROVE_LEAF, GROVE_LEAF_DARK];
/**
 * The paper lanterns: their glowing paper (in turn), its ribs (the darker faces, in the
 * same turn), caps, cord and tassel
 */
const GROVE_LAMPIONS = ["#ff4a2e", "#ff8c34"];
const GROVE_LAMPION_RIBS = ["#d8321f", "#ec6a1c"];
const GROVE_LAMPION_CAP = "#2b1a12";
const GROVE_CORD = "#3a2a1c";
const GROVE_TASSEL = "#e0a93a";
/**
 * The lantern's paper: its rings from its bottom to its top (a share of its height,
 * the radius): an oval swelling in the middle
 */
const LAMPION_RINGS: [number, number][] = [
  [0, 1.1],
  [0.27, 1.8],
  [0.73, 1.8],
  [1, 1.1],
];
/** Its paper's height, its sides (every other one a darker rib) */
const LAMPION_PAPER = 4.4;
const LAMPION_SIDES = 8;
/** The shrine's two lanterns: where they hang from under its eaves' front corners */
const GROVE_SHRINE_LAMPIONS: readonly Vec[] = [
  [-11, 10.4, 12.2],
  [11, 10.4, 12.2],
];

/**
 * A paper lantern hung from (x, y, top): its string, its dark top band, its oval paper
 * ribbed in two tones (glowing, `bright`: lit at night), its dark bottom band and its
 * tassel with a knot; ~3.6 wide, ~7.2 high, its paper's middle BAMBOO_GROVE.lampion.glow
 * under `top`
 */
function groveLampion(
  b: LowPolyBuilder,
  x: number,
  y: number,
  top: number,
  color: string
) {
  const rib = GROVE_LAMPION_RIBS[GROVE_LAMPIONS.indexOf(color)] ?? color;
  const z1 = top - 1.1;
  const z0 = z1 - LAMPION_PAPER;
  b.prism([x, y, top], [x, y, z1 + 0.5], 0.1, 0.1, 3, GROVE_CORD);
  drum(b, x, y, z1 - 0.05, z1 + 0.5, 1.15, 0.8, 6, GROVE_LAMPION_CAP);
  const ring = (t: number, r: number): Vec[] =>
    Array.from({ length: LAMPION_SIDES }, (_, i) => {
      const a = (i / LAMPION_SIDES) * Math.PI * 2;
      return [x + Math.cos(a) * r, y + Math.sin(a) * r, z0 + t * LAMPION_PAPER];
    });
  const rings = LAMPION_RINGS.map(([t, r]) => ring(t, r));
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let i = 0; i < LAMPION_SIDES; i++) {
      const j = (i + 1) % LAMPION_SIDES;
      quad(
        b,
        rings[k][i],
        rings[k][j],
        rings[k + 1][j],
        rings[k + 1][i],
        i % 2 ? rib : color,
        true
      );
    }
  }
  drum(b, x, y, z0 - 0.5, z0 + 0.05, 0.8, 1.15, 6, GROVE_LAMPION_CAP);
  drum(b, x, y, z0 - 0.85, z0 - 0.5, 0.3, 0.38, 4, GROVE_TASSEL);
  b.prism([x, y, z0 - 0.85], [x, y, z0 - 2.1], 0.42, 0.12, 4, GROVE_TASSEL);
}

/**
 * The paper lanterns' middles of a `bamboogrove` variant (model units, its frame; its
 * halos at night, hub-lampion-halos.ts): none but the garland's, the post's, the
 * shrine's
 */
export function groveLampionSpots(variant: number): readonly Vec[] {
  const { bits, post, lampion } = BAMBOO_GROVE;
  if (variant === bits.garland) {
    return garlandLamps().map((x): Vec => [x, 0, garlandAt(x) - lampion.glow]);
  }
  if (variant === bits.post) {
    return [[0, post.arm, post.height - 0.6 - lampion.glow]];
  }
  if (variant === bits.shrine) {
    return GROVE_SHRINE_LAMPIONS.map(([x, y, z]): Vec => [
      x,
      y,
      z - lampion.glow,
    ]);
  }
  return [];
}

/** The garland's cord's height at x (model units, see BAMBOO_GROVE.garland) */
function garlandAt(x: number): number {
  const { span, height, sag } = BAMBOO_GROVE.garland;
  const t = (2 * x) / span;
  return height - sag * (1 - t * t);
}

/** The garland's lanterns' x (evenly along its cord, off its ends) */
function garlandLamps(): number[] {
  const { span, count } = BAMBOO_GROVE.garland;
  return Array.from(
    { length: count },
    (_, k) => -span / 2 + (span * (k + 1)) / (count + 1)
  );
}

/** The giant clump's canes: x, y, height, radius, lean (its top's offset x, y) */
const GROVE_GIANT_CANES: [number, number, number, number, number, number][] = [
  [0, 0, BAMBOO_GROVE.giantTop, 1.15, 1.2, 0.6],
  [2.6, 1.2, 44, 1, 2.6, 1.6],
  [-2.2, 1.8, 39, 0.95, -2.4, 2],
  [0.6, -2.4, 31, 0.8, 0.8, -2.6],
];

/** The giant clump's canes' bands of colour (GROVE_GIANT_CANES, groveCane) */
const GROVE_GIANT_BANDS = [3, 2, 2, 1];

/** A leaf: a long thin diamond from `p` along `a` (radians), `l` long, drooping */
function groveLeaf(
  b: LowPolyBuilder,
  p: Vec,
  a: number,
  l: number,
  color: string
) {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const w = l * 0.16;
  const mid: Vec = [
    p[0] + dx * l * 0.45,
    p[1] + dy * l * 0.45,
    p[2] + l * 0.05,
  ];
  quad(
    b,
    p,
    [mid[0] - dy * w, mid[1] + dx * w, mid[2]],
    [p[0] + dx * l, p[1] + dy * l, p[2] - l * 0.35],
    [mid[0] + dy * w, mid[1] - dx * w, mid[2]],
    color,
    false,
    true
  );
}

/**
 * A bamboo cane from (x, y, 0) to its top (tx, ty, h): `segments` lengths in bands of
 * colour, one tube tapering from its flared foot, open at its cut top (the drawn style,
 * 3f: no ring nor lid at its nodes, no line round them); `sprays` of three leaves at its
 * upper nodes (placed as for `nodes` lengths)
 */
function groveCane(
  b: LowPolyBuilder,
  x: number,
  y: number,
  h: number,
  r: number,
  tx: number,
  ty: number,
  segments: number,
  sides: number,
  sprays: number,
  seed: number,
  nodes = segments
) {
  const at = (t: number): Vec => [x + (tx - x) * t, y + (ty - y) * t, h * t];
  const axis = new Vector3(tx - x, ty - y, h).normalize();
  const u = new Vector3().crossVectors(axis, new Vector3(1, 0, 0)).normalize();
  const w = new Vector3().crossVectors(axis, u).normalize();
  const ring = (t: number): Vec[] => {
    const c = at(t);
    const radius = r * (t === 0 ? 1.25 : 1.12 * (1 - t * 0.25));
    return Array.from({ length: sides }, (_, i) => {
      const a = ((i + 0.5) / sides) * Math.PI * 2;
      const cos = Math.cos(a) * radius;
      const sin = Math.sin(a) * radius;
      return [
        c[0] + u.x * cos + w.x * sin,
        c[1] + u.y * cos + w.y * sin,
        c[2] + u.z * cos + w.z * sin,
      ];
    });
  };
  let below = ring(0);
  for (let k = 0; k < segments; k++) {
    const above = ring((k + 1) / segments);
    const color = [GROVE_CANE_DARK, GROVE_CANE, GROVE_CANE_OLD][
      k === 0 ? 0 : 2 - (k % 2)
    ];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      b.tri(below[i], below[j], above[j], color);
      b.tri(below[i], above[j], above[i], color);
    }
    below = above;
  }
  for (let s = 0; s < sprays; s++) {
    const p = at(1 - (s + 0.5) / (nodes + 1.5));
    const a0 = seed + s * 2.3;
    for (let k = 0; k < 3; k++) {
      groveLeaf(
        b,
        p,
        a0 + k * 2.1,
        5 + ((k + s) % 3) * 1.2,
        GROVE_LEAVES[(k + s) % 3 === 0 ? 0 : 1 + (k % 2)]
      );
    }
  }
}

/** The ruined shrine (`bamboogrove` shrine): see BAMBOO_GROVE; its front +y */
function groveShrine(b: LowPolyBuilder) {
  // (its plinth, sunk a little; two steps up to its door)
  b.box([0, 0, -2.4], 28, 22, 3.6, 0, GROVE_STONE_DARK);
  b.box([0, 12.6, -2.4], 11, 3.2, 2.6, 0, GROVE_STONE_DARK);
  b.box([0, 14.6, -2.4], 11, 2.4, 1.4, 0, GROVE_STONE);
  const z = 1.2;
  const wall = 11;
  // (its back and its sides, the left one broken down at its front)
  b.box([0, -8.5, z], 22, 2, wall, 0, GROVE_STONE);
  b.box([10, 0, z], 2, 17, wall, 0, GROVE_STONE);
  b.box([-10, -3, z], 2, 11, wall, 0, GROVE_STONE);
  b.box([-10, 5.5, z], 2, 6, 6.4, 0, GROVE_STONE);
  b.box([-10, 4.2, z + 6.4], 2, 3.4, 1.8, 0.2, GROVE_STONE_DARK);
  // (its front: two piers, the arch over the door, the dark inside)
  b.box([-6.5, 8.5, z], 9, 2, wall, 0, GROVE_STONE);
  b.box([6.5, 8.5, z], 9, 2, wall, 0, GROVE_STONE);
  b.box([0, 8.5, z + 8.2], 4, 2, wall - 8.2, 0, GROVE_STONE);
  for (const side of [-1, 1]) {
    b.tri(
      [side * 2, 9.55, z + 6.6],
      [side * 2, 9.55, z + 8.2],
      [side * 0.9, 9.55, z + 8.2],
      GROVE_STONE,
      true
    );
  }
  b.box([0, 7, z], 4, 0.4, 8.2, 0, GROVE_STONE_DEEP);
  // (its eaves' slab, its hipped roof of dark tiles sagging on the broken side, its
  // corners turned up, its ridge)
  b.box([0, 0, z + wall], 27, 21, 1, 0, GROVE_TILE_DARK);
  const e = z + wall + 1;
  const ridgeL: Vec = [-6.5, 0, e + 4.2];
  const ridgeR: Vec = [7, 0, e + 5.8];
  const c = (x: number, y: number, dz = 0): Vec => [x, y, e + dz];
  quad(b, c(-13.5, 10.5), c(13.5, 10.5), ridgeR, ridgeL, GROVE_TILE);
  quad(b, c(13.5, -10.5), c(-13.5, -10.5), ridgeL, ridgeR, GROVE_TILE_DARK);
  b.tri(c(13.5, 10.5), c(13.5, -10.5), ridgeR, GROVE_TILE_DARK);
  b.tri(c(-13.5, -10.5), c(-13.5, 10.5), ridgeL, GROVE_TILE);
  for (const [x, y] of [
    [-13.5, 10.5],
    [13.5, 10.5],
    [13.5, -10.5],
    [-13.5, -10.5],
  ]) {
    const sx = Math.sign(x);
    const sy = Math.sign(y);
    b.tri(
      c(x - sx * 3, y, 0),
      c(x + sx * 1.6, y + sy * 1.6, 2.2),
      c(x, y - sy * 3, 0),
      GROVE_TILE_DARK,
      true
    );
  }
  b.prism(ridgeL, ridgeR, 0.7, 0.7, 4, GROVE_TILE_DARK);
  // (its roof's hole where it sagged: a dark patch; the tiles fallen at its foot)
  b.tri(
    [-9, 5.6, e + 1.6],
    [-4.5, 4.2, e + 3],
    [-7.6, 2.2, e + 3.4],
    GROVE_STONE_DEEP,
    true
  );
  b.box([-13.4, 9.4, -0.4], 5, 3, 1.2, 0.5, GROVE_TILE_DARK);
  b.box([-15.6, 4, -0.6], 3.4, 3.4, 2.4, 0.3, GROVE_STONE);
  // (moss on its roof, its walls' tops, at its foot)
  b.blob([-5, 3, e + 3.4], 3.4, 1, GROVE_MOSS, 0.1);
  b.blob([6.5, -4, e + 4], 3, 0.9, GROVE_MOSS_LIGHT, 0.1);
  b.blob([10, 6, z + wall - 0.4], 1.6, 0.8, GROVE_MOSS, 0.1);
  b.blob([-12.5, -6, 0.6], 2.6, 1.3, GROVE_MOSS, 0.1);
  b.blob([12.8, 7.5, 0.4], 2.2, 1.1, GROVE_MOSS_LIGHT, 0.1);
  b.blob([4.5, 15, 0.2], 1.8, 0.8, GROVE_MOSS, 0.1);
  // (two paper lanterns hung under its eaves' front corners)
  // (GROVE_SHRINE_LAMPIONS: from z + wall)
  for (const [x, y, top] of GROVE_SHRINE_LAMPIONS) {
    groveLampion(b, x, y, top, GROVE_LAMPIONS[0]);
  }
}

/**
 * Wukong's bamboo grove, one shown each (see BAMBOO_GROVE): its giant clump, its
 * perch, its ruined shrine, its rubble, its young shoots
 */
function bambooGroveParts(b: LowPolyBuilder, part: PropPart) {
  const { bits, perchTop } = BAMBOO_GROVE;
  part(bits.giant, 1, 0, () => {
    // (the youngest cane one spray; round canes of 8 sides, 3f: their bands 3, 2,
    // 2 and 1 — the same triangles as 11 lengths of 5 with their lids)
    GROVE_GIANT_CANES.forEach(([x, y, h, r, lx, ly], k) => {
      const young = k === GROVE_GIANT_CANES.length - 1;
      groveCane(
        b,
        x,
        y,
        h,
        r,
        x + lx,
        y + ly,
        GROVE_GIANT_BANDS[k],
        8,
        young ? 1 : 2,
        k * 1.7,
        young ? 2 : 3
      );
    });
  });
  part(bits.perch, 1, 0, () => {
    // (its root mound, its two younger canes)
    b.blob([0, 0, 0.2], 4, 1.4, GROVE_EARTH, 0.1);
    groveCane(b, 2.4, 1.2, 18, 0.8, 3.4, 2, 2, 5, 1, 0.6);
    groveCane(b, -2, 1.8, 13, 0.7, -2.8, 2.6, 2, 5, 1, 2.2);
    // (the perch: a thick cane, straight, cut flat at its top: where Wukong lands)
    // (one tube of 8 sides in four bands, 3f: no ring at its nodes; its cut top)
    const perchRing = (z: number, r: number): Vec[] =>
      Array.from({ length: 8 }, (_, i) => {
        const a = ((i + 0.5) / 8) * Math.PI * 2;
        return [Math.cos(a) * r, Math.sin(a) * r, z];
      });
    let lower = perchRing(0, 1.9);
    for (let k = 0; k < 4; k++) {
      const upper = perchRing((perchTop * (k + 1)) / 4, 1.6 - 0.05 * k);
      const color = k % 2 ? GROVE_CANE : GROVE_CANE_OLD;
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        b.tri(lower[i], lower[j], upper[j], color);
        b.tri(lower[i], upper[j], upper[i], color);
      }
      lower = upper;
    }
    for (let i = 1; i + 1 < 8; i++) {
      b.tri(lower[0], lower[i], lower[i + 1], GROVE_CUT);
    }
    // (a sacred rope round it under its top, its paper strips)
    drum(b, 0, 0, perchTop - 4.2, perchTop - 3.4, 1.62, 1.62, 6, GROVE_ROPE);
    for (const a of [0.4, 2.5, 4.6]) {
      const p: Vec = [Math.cos(a) * 1.7, Math.sin(a) * 1.7, perchTop - 3.8];
      b.tri(
        p,
        [p[0] * 1.1, p[1] * 1.1, p[2] - 2.6],
        [p[0] * 1.1 - Math.sin(a) * 0.8, p[1] * 1.1 + Math.cos(a) * 0.8, p[2]],
        GROVE_ROPE,
        true
      );
    }
    // (two sprays of leaves on its upper nodes)
    for (const [z, a] of [
      [perchTop * 0.75, 0.8],
      [perchTop * 0.55, 3.6],
    ]) {
      for (let k = 0; k < 3; k++) {
        groveLeaf(
          b,
          [Math.cos(a) * 1.5, Math.sin(a) * 1.5, z],
          a + (k - 1) * 0.7,
          6,
          k === 1 ? GROVE_LEAF_LIGHT : GROVE_LEAF
        );
      }
    }
  });
  part(bits.shrine, 1, 0, () => groveShrine(b));
  part(bits.rubble, 1, 0, () => {
    // (a pillar's stump, its fallen drum, two blocks, moss)
    drum(b, 0, 0, -1, 7.5, 2.2, 2, 6, GROVE_STONE, GROVE_STONE_DARK);
    b.prism([3.4, -1, 1.8], [9.4, 1.6, 1.8], 1.9, 1.9, 6, GROVE_STONE);
    b.box([-4.2, 3, -0.6], 3.6, 3.2, 2.8, 0.4, GROVE_STONE_DARK);
    b.box([-2.6, -4, -0.6], 2.6, 2.4, 1.8, 1.1, GROVE_STONE);
    b.blob([0, 0, 7.6], 2, 0.8, GROVE_MOSS, 0.1);
    b.blob([6.4, 0.4, 3.5], 1.8, 0.7, GROVE_MOSS_LIGHT, 0.1);
  });
  part(bits.shoots, 1, 0, () => {
    // (the two tallest in their green collar)
    [
      [0, 0, 7],
      [2.2, 1, 5],
      [-1.8, 1.6, 4.2],
      [0.8, -2, 3.4],
      [-2.4, -1.4, 2.6],
    ].forEach(([x, y, h], k) => {
      b.prism(
        [x, y, -0.4],
        [x * 1.08, y * 1.08, h],
        0.9,
        0.06,
        4,
        GROVE_SHEATH
      );
      if (k < 2) {
        b.prism([x, y, -0.4], [x, y, h * 0.45], 1, 0.7, 4, GROVE_CANE_DARK);
      }
    });
  });
  part(bits.garland, 1, 0, () => {
    // (the cord in sagging lengths, its lanterns)
    const { span } = BAMBOO_GROVE.garland;
    const lengths = 8;
    for (let k = 0; k < lengths; k++) {
      const x0 = -span / 2 + (span * k) / lengths;
      const x1 = -span / 2 + (span * (k + 1)) / lengths;
      cableLine(
        b,
        [x0, 0, garlandAt(x0)],
        [x1, 0, garlandAt(x1)],
        0.2,
        GROVE_CORD
      );
    }
    garlandLamps().forEach((x, k) =>
      groveLampion(b, x, 0, garlandAt(x), GROVE_LAMPIONS[k % 2])
    );
  });
  part(bits.post, 1, 0, () => {
    // (a bamboo pole on a stone, its arm toward +y, the lantern hung at its end)
    const { height, arm } = BAMBOO_GROVE.post;
    b.box([0, 0, -0.3], 2, 2, 0.9, 0.3, GROVE_STONE_DARK);
    groveCane(b, 0, 0, height, 0.45, 0, 0, 3, 5, 0, 0);
    b.prism(
      [0, -0.4, height - 0.6],
      [0, arm + 0.3, height - 0.6],
      0.2,
      0.2,
      4,
      GROVE_CANE_OLD
    );
    groveLampion(b, 0, arm, height - 0.6, GROVE_LAMPIONS[1]);
  });
}

/** A paper lantern seen afar (see groveLampion): its glowing paper, a box */
function farLampion(
  b: LowPolyBuilder,
  x: number,
  y: number,
  top: number,
  color: string
) {
  const z1 = top - 1.1;
  glowBox(b, [x, y, z1 - LAMPION_PAPER], 3.2, 3.2, LAMPION_PAPER, color);
}

/** Wukong's bamboo grove seen afar (see bambooGroveParts): its canes in three facets,
 * a diamond of leaves; the shrine's plinth, walls and roof; the rubble's stump */
function farBambooGroveParts(b: LowPolyBuilder, part: PropPart) {
  const { bits, perchTop } = BAMBOO_GROVE;
  part(bits.giant, 1, 0, () => {
    // (its canes two ribbons crossed, 3f: a stroke afar, no crease down them)
    GROVE_GIANT_CANES.slice(0, 3).forEach(([x, y, h, r, lx, ly], k) => {
      cableLine(b, [x, y, 0], [x + lx, y + ly, h], r, GROVE_CANE);
      farCrown(
        b,
        [x + lx * 0.85, y + ly * 0.85, h * 0.82],
        3.4,
        5,
        k ? GROVE_LEAF_DARK : GROVE_LEAF
      );
    });
  });
  part(bits.perch, 1, 0, () => {
    b.prism([0, 0, 0], [0, 0, perchTop], 1.8, 1.45, 4, GROVE_CANE, GROVE_CUT);
    farCrown(b, [1.6, 0, perchTop * 0.7], 2.6, 3, GROVE_LEAF);
  });
  part(bits.shrine, 1, 0, () => {
    b.box([0, 0, -2.4], 28, 22, 3.6, 0, GROVE_STONE_DARK);
    b.box([0, 0, 1.2], 22, 17, 11, 0, GROVE_STONE);
    b.pyramid([0, 0, 12.2], 27, 6, 0, GROVE_TILE);
    for (const [x, y, top] of GROVE_SHRINE_LAMPIONS) {
      farLampion(b, x, y, top, GROVE_LAMPIONS[0]);
    }
  });
  part(bits.rubble, 1, 0, () => {
    b.box([0, 0, -1], 4, 4, 8.5, 0, GROVE_STONE);
  });
  part(bits.shoots, 1, 0, () => {
    b.pyramid([0, 0, -0.4], 3, 7, 0, GROVE_SHEATH);
  });
  part(bits.garland, 1, 0, () => {
    const { span } = BAMBOO_GROVE.garland;
    const xs = [-span / 2, -span / 4, 0, span / 4, span / 2];
    for (let k = 0; k + 1 < xs.length; k++) {
      b.prism(
        [xs[k], 0, garlandAt(xs[k])],
        [xs[k + 1], 0, garlandAt(xs[k + 1])],
        0.22,
        0.22,
        3,
        GROVE_CORD
      );
    }
    garlandLamps().forEach((x, k) =>
      farLampion(b, x, 0, garlandAt(x), GROVE_LAMPIONS[k % 2])
    );
  });
  part(bits.post, 1, 0, () => {
    const { height, arm } = BAMBOO_GROVE.post;
    b.prism([0, 0, 0], [0, 0, height], 0.5, 0.4, 3, GROVE_CANE);
    farLampion(b, 0, arm, height - 0.6, GROVE_LAMPIONS[1]);
  });
}

// ---- La toundra (tools/hub/tundra_biome.py) ----

const TUNDRA_RUST = "#a8573a";
const TUNDRA_ORANGE = "#c47f45";
const TUNDRA_OLIVE = "#7f7c46";
const TUNDRA_STEM = "#d8cfbf";
const TUNDRA_STONE = "#9b9893";
const TUNDRA_STONE_DARK = "#7d7a76";
const TUNDRA_LICHEN = "#e0c552";
const TUNDRA_LICHEN_PALE = "#bfd39a";
const TUNDRA_BONE = "#efe8d8";
const TUNDRA_ANTLER = "#d9ccb2";
const TUNDRA_CANVAS = "#d8c7a4";
const TUNDRA_CANVAS_DARK = "#a58a64";
const TUNDRA_BAND = "#3f6fa8";
const TUNDRA_POLE = "#6e4b2e";
const TUNDRA_DOOR = "#4a3426";
const TUNDRA_COTTON = "#fbfaf5";
const TUNDRA_SEDGE = "#9a9a52";

/** Un bois de caribou (le gauche y = -1, le droit y = 1) : sa perche, ses andouillers */
function caribouAntler(b: LowPolyBuilder, side: number, far: boolean) {
  const beam: Vec[] = [
    [1.2, 0.5 * side, 0.9],
    [0.2, 2 * side, 2],
    [-1.6, 2.8 * side, 3.2],
    [-2.6, 2.4 * side, 4.9],
  ];
  for (let k = 0; k + 1 < beam.length; k++) {
    b.prism(beam[k], beam[k + 1], 0.32, 0.26, 3, TUNDRA_ANTLER);
  }
  if (far) {
    return;
  }
  // (ses andouillers vers l'avant et le haut ; sa pelle de front)
  for (const [k, dx, dy, dz] of [
    [1, 1.2, 0.5, 1.2],
    [2, 0.8, 0.2, 1.4],
    [2, -0.4, 0.8, 1.6],
  ] as const) {
    const p = beam[k];
    b.prism(
      p,
      [p[0] + dx, p[1] + dy * side, p[2] + dz],
      0.22,
      0.08,
      3,
      TUNDRA_ANTLER
    );
  }
  b.tri(
    [1, 0.7 * side, 1.1],
    [2.4, 0.9 * side, 1.9],
    [1.6, 0.4 * side, 2.6],
    TUNDRA_ANTLER,
    true
  );
}

/**
 * La tente du gardien (`tundraprop` lavvu, voir TUNDRA_PROP) : un cône de toile à
 * huit pans, une bande bleue, ses perches croisées dépassant au sommet, sa porte
 * sombre vers +y, quelques pierres qui tiennent sa toile
 */
function tundraLavvu(b: LowPolyBuilder, far: boolean) {
  const { radius, high } = TUNDRA_PROP.lavvu;
  const sides = far ? 5 : 8;
  drum(b, 0, 0, -0.6, 0.6, radius, radius * 0.95, sides, TUNDRA_CANVAS_DARK);
  drum(
    b,
    0,
    0,
    0.6,
    high * 0.3,
    radius * 0.95,
    radius * 0.68,
    sides,
    TUNDRA_CANVAS
  );
  if (far) {
    drum(b, 0, 0, high * 0.3, high, radius * 0.68, 0.3, sides, TUNDRA_CANVAS);
    return;
  }
  drum(
    b,
    0,
    0,
    high * 0.3,
    high * 0.36,
    radius * 0.68,
    radius * 0.62,
    sides,
    TUNDRA_BAND
  );
  drum(
    b,
    0,
    0,
    high * 0.36,
    high * 0.9,
    radius * 0.62,
    radius * 0.08,
    sides,
    TUNDRA_CANVAS
  );
  // (les perches : six, croisées au sommet, dépassant)
  for (let k = 0; k < 6; k++) {
    const a = ((k + 0.5) / 6) * Math.PI * 2;
    b.prism(
      [Math.cos(a) * radius * 0.9, Math.sin(a) * radius * 0.9, 0],
      [-Math.cos(a) * 1.2, -Math.sin(a) * 1.2, high + 2.4],
      0.2,
      0.16,
      3,
      TUNDRA_POLE
    );
  }
  // (la porte, un pan sombre vers +y)
  b.tri(
    [-1.9, radius * 0.97, 0.2],
    [1.9, radius * 0.97, 0.2],
    [0, radius * 0.74, 6.6],
    TUNDRA_DOOR,
    true
  );
  for (const a of [0.9, 2.4, 3.6, 5.2]) {
    ovoid(
      b,
      [Math.cos(a) * (radius + 0.4), Math.sin(a) * (radius + 0.4), 0.2],
      0.9,
      0.8,
      0.6,
      TUNDRA_STONE
    );
  }
}

/**
 * La toundra, une pièce chacune (voir TUNDRA_PROP) : le bouleau nain, le rocher à
 * lichens, le crâne de caribou et ses bois, la tente du gardien, les linaigrettes
 */
function tundraParts(b: LowPolyBuilder, part: PropPart) {
  const { bits } = TUNDRA_PROP;
  part(bits.shrub, 1, 0, () => {
    // (trois boules basses de feuilles d'automne, deux tiges claires entre elles)
    b.prism([0.4, 0.2, -0.3], [0.9, 0.6, 2.4], 0.22, 0.14, 3, TUNDRA_STEM);
    b.prism([-0.6, -0.4, -0.3], [-1.3, -0.7, 2], 0.2, 0.12, 3, TUNDRA_STEM);
    ovoid(b, [0, 0, 2.1], 2.6, 2.3, 1.7, TUNDRA_RUST, TUNDRA_ORANGE);
    ovoid(b, [1.9, 1, 1.4], 1.7, 1.6, 1.3, TUNDRA_ORANGE);
    ovoid(b, [-1.8, -0.9, 1.2], 1.6, 1.5, 1.1, TUNDRA_OLIVE, TUNDRA_RUST);
  });
  part(bits.lichen, 1, 0, () => {
    // (un rocher rond, à demi enterré, ses plaques de lichens sur le dessus)
    ovoid(b, [0, 0, 0.9], 3.6, 3, 2.4, TUNDRA_STONE, TUNDRA_STONE_DARK);
    ovoid(b, [0.9, 0.4, 2.85], 1.5, 1.2, 0.55, TUNDRA_LICHEN);
    ovoid(b, [-1.3, -0.6, 2.55], 1.1, 1, 0.5, TUNDRA_LICHEN_PALE);
  });
  part(bits.antlers, 1, 0, () => {
    // (le crâne couché, son museau vers +x, ses deux bois dressés en arrière)
    ovoid(b, [0.4, 0, 0.9], 1.4, 0.9, 0.85, TUNDRA_BONE);
    ovoid(b, [1.9, 0, 0.6], 0.9, 0.55, 0.5, TUNDRA_BONE);
    for (const side of [-1, 1]) {
      caribouAntler(b, side, false);
    }
  });
  part(bits.lavvu, 1, 0, () => tundraLavvu(b, false));
  part(bits.cotton, 1, 0, () => {
    // (une touffe de laîches, quatre têtes de coton blanc sur leurs tiges)
    for (const [x, y, h] of [
      [0, 0, 3.2],
      [0.9, 0.5, 2.6],
      [-0.8, 0.6, 2.9],
      [0.2, -0.9, 2.4],
    ] as const) {
      b.tri([x - 0.12, y, 0], [x + 0.12, y, 0], [x, y, h], TUNDRA_SEDGE, true);
      b.pyramid([x, y, h - 0.1], 0.9, 0.75, 0.6, TUNDRA_COTTON);
      b.pyramid([x, y, h - 0.1], 0.9, -0.55, 0.6, TUNDRA_COTTON);
    }
    b.tri([-1, -0.3, 0], [1, 0.2, 0], [0.1, 0, 1.4], TUNDRA_SEDGE, true);
  });
}

/** La toundra vue de loin (tundraParts en plus simple, mêmes variantes) */
function farTundraParts(b: LowPolyBuilder, part: PropPart) {
  const { bits } = TUNDRA_PROP;
  part(bits.shrub, 1, 0, () => {
    farCrown(b, [0, 0, 1.6], 2.4, 1.8, TUNDRA_RUST);
  });
  part(bits.lichen, 1, 0, () => {
    farCrown(b, [0, 0, 0.9], 2.6, 2.2, TUNDRA_STONE);
  });
  part(bits.antlers, 1, 0, () => {
    b.box([0.8, 0, 0], 2.6, 1.6, 1.4, 0, TUNDRA_BONE);
    for (const side of [-1, 1]) {
      caribouAntler(b, side, true);
    }
  });
  part(bits.lavvu, 1, 0, () => tundraLavvu(b, true));
  part(bits.cotton, 1, 0, () => {
    b.tri([-0.8, 0, 0], [0.8, 0, 0], [0, 0, 3], TUNDRA_COTTON, true);
  });
}

// ---- La côte de basalte (tools/hub/basalt_biome.py) ----

const BASALT_SIDE = "#47454e";
const BASALT_SIDE_DARK = "#3a3840";
const BASALT_TOP = "#6e6b76";
const BASALT_TOP_PALE = "#7d7a84";
const THRIFT_CUSHION = "#6f8a4a";
const THRIFT_CUSHION_DARK = "#5c7640";
const THRIFT_PINK = "#e98db6";
const THRIFT_PINK_PALE = "#f4b3cf";
const LICHEN_STONE = "#4d4b53";
const LICHEN_STONE_DARK = "#3e3c44";
const LICHEN_ORANGE = "#e3862c";
const LICHEN_YELLOW = "#efb444";
const NET_POLE = "#6e4b2e";
const NET_MESH = "#55685a";
const NET_ROPE = "#c9b98f";
const NET_FLOAT = "#e8642c";
const NET_FLOAT_PALE = "#f1efe4";
const NET_POT = "#8a6a42";

/**
 * Les places des colonnes en nid d'abeilles (unités de `BASALT_PROP.column.radius`) :
 * la première au milieu, ses six voisines, puis la couronne suivante. Le prisme de
 * `drum` a un sommet vers +x : ses faces plates regardent à 30°, 90°, 150°… ; ses
 * voisines y sont, à √3 rayons
 */
const HONEYCOMB: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [[0, 0]];
  const dir = (k: number): [number, number] => {
    const a = ((30 + 60 * k) * Math.PI) / 180;
    return [Math.cos(a) * Math.sqrt(3), Math.sin(a) * Math.sqrt(3)];
  };
  for (let k = 0; k < 6; k++) {
    out.push(dir(k));
  }
  for (let k = 0; k < 6; k++) {
    const [ax, ay] = dir(k);
    const [bx, by] = dir(k + 1);
    out.push([ax * 2, ay * 2], [ax + bx, ay + by]);
  }
  return out;
})();

/**
 * Des colonnes de basalte serrées en nid d'abeilles (HONEYCOMB), une hauteur chacune
 * (`heights`, la première au milieu), leur pied enterré à `foot` ; un peu plus fines que
 * leur place (un joint entre elles : leur trait sous le style dessiné)
 */
function basaltColumns(
  b: LowPolyBuilder,
  heights: readonly number[],
  foot: number,
  radius = BASALT_PROP.column.radius
) {
  heights.forEach((high, k) => {
    const [u, v] = HONEYCOMB[k];
    drum(
      b,
      u * radius,
      v * radius,
      foot,
      high,
      radius * 0.95,
      radius * 0.95,
      6,
      k % 3 === 1 ? BASALT_SIDE_DARK : BASALT_SIDE,
      k % 2 ? BASALT_TOP : BASALT_TOP_PALE
    );
  });
}

/** Les hauteurs des colonnes d'un groupe d'orgues (le milieu le plus haut) */
const ORGAN_HEIGHTS = [
  26, 22, 19, 24, 16, 20, 23, 12, 17, 9, 14, 11, 15,
] as const;

/**
 * Des filets qui sèchent (`basaltprop` nets, voir BASALT_PROP) : deux perches le long
 * de x, le filet tendu entre elles qui pend un peu, une corde dessus, des flotteurs, un
 * casier au pied
 */
function basaltNets(b: LowPolyBuilder, far: boolean) {
  for (const x of [-6, 6]) {
    b.prism([x, 0, -0.5], [x, 0, 9], 0.35, 0.3, far ? 3 : 4, NET_POLE);
  }
  quad(
    b,
    [-6, 0, 8.4],
    [6, 0, 8.4],
    [5.2, 0.2, 2.2],
    [-5.2, 0.2, 2.6],
    NET_MESH,
    false,
    true
  );
  if (far) {
    return;
  }
  b.prism([-6, 0, 8.6], [6, 0, 8.6], 0.14, 0.14, 3, NET_ROPE);
  for (const [x, z, color] of [
    [-3.5, 7.6, NET_FLOAT],
    [0, 7.5, NET_FLOAT_PALE],
    [3.5, 7.6, NET_FLOAT],
  ] as const) {
    ovoid(b, [x, 0.3, z], 0.6, 0.6, 0.6, color);
  }
  b.box([2.5, 2.6, 0], 3, 2.2, 2, 0.3, NET_POT);
  ovoid(b, [-3, 2.4, 0.5], 0.9, 0.9, 0.9, NET_FLOAT);
}

/**
 * La côte de basalte, une pièce chacune (voir BASALT_PROP) : les orgues, les souches,
 * le pavé de la chaussée, l'armérie, le bloc à lichens, les filets
 */
function basaltParts(b: LowPolyBuilder, part: PropPart) {
  const { bits } = BASALT_PROP;
  part(bits.organ, 1, 0, () => {
    basaltColumns(b, ORGAN_HEIGHTS, -4);
  });
  part(bits.stumps, 1, 0, () => {
    basaltColumns(b, [4.5, 3, 2, 3.8, 1.4, 2.6, 3.4], -3);
  });
  part(bits.pave, 1, 0, () => {
    // (à fleur du sol : leurs dessus d'un demi à un peu plus d'une unité)
    basaltColumns(b, [0.9, 0.5, 1.2, 0.6, 1, 0.4, 0.8], -2.5);
  });
  part(bits.tuft, 1, 0, () => {
    // (un coussin rond, quatre pompons roses sur leurs tiges)
    ovoid(b, [0, 0, 0.7], 1.9, 1.7, 1.1, THRIFT_CUSHION, THRIFT_CUSHION_DARK);
    for (const [x, y, z, color] of [
      [0.5, 0.3, 3.1, THRIFT_PINK],
      [-0.8, 0.5, 2.6, THRIFT_PINK_PALE],
      [0.2, -0.9, 2.8, THRIFT_PINK],
      [1.2, -0.2, 2.3, THRIFT_PINK_PALE],
    ] as const) {
      b.tri([x - 0.1, y, 1], [x + 0.1, y, 1], [x, y, z], THRIFT_CUSHION, true);
      ovoid(b, [x, y, z], 0.55, 0.55, 0.5, color);
    }
  });
  part(bits.lichen, 1, 0, () => {
    // (un bloc rond de basalte, ses plaques de lichens orange et jaune)
    ovoid(b, [0, 0, 0.9], 3.4, 2.8, 2.2, LICHEN_STONE, LICHEN_STONE_DARK);
    ovoid(b, [0.8, 0.5, 2.6], 1.4, 1.1, 0.5, LICHEN_ORANGE);
    ovoid(b, [-1.2, -0.7, 2.35], 1, 0.9, 0.45, LICHEN_YELLOW);
  });
  part(bits.nets, 1, 0, () => basaltNets(b, false));
}

/** La côte de basalte vue de loin (basaltParts en plus simple, mêmes variantes) */
function farBasaltParts(b: LowPolyBuilder, part: PropPart) {
  const { bits } = BASALT_PROP;
  const { radius } = BASALT_PROP.column;
  part(bits.organ, 1, 0, () => {
    // (le groupe en deux prismes : le haut milieu, le pourtour plus bas)
    drum(b, 0, 0, 12, 24, radius * 2, radius * 1.6, 6, BASALT_SIDE, BASALT_TOP);
    drum(b, 0, 0, -4, 12, radius * 3.6, radius * 3, 6, BASALT_SIDE, BASALT_TOP);
  });
  part(bits.stumps, 1, 0, () => {
    drum(
      b,
      0,
      0,
      -3,
      3.2,
      radius * 2.6,
      radius * 2.4,
      6,
      BASALT_SIDE,
      BASALT_TOP
    );
  });
  part(bits.pave, 1, 0, () => {
    drum(
      b,
      0,
      0,
      -2.5,
      0.8,
      radius * 2.6,
      radius * 2.6,
      6,
      BASALT_SIDE,
      BASALT_TOP
    );
  });
  part(bits.tuft, 1, 0, () => {
    farCrown(b, [0, 0, 0.8], 1.6, 1.4, THRIFT_CUSHION);
  });
  part(bits.lichen, 1, 0, () => {
    farCrown(b, [0, 0, 0.9], 2.6, 2.1, LICHEN_STONE);
  });
  part(bits.nets, 1, 0, () => basaltNets(b, true));
}

// ---- Les piliers de grès (tools/hub/sandstone_biome.py) ----

const GRES_OCHRE = "#d39a55";
const GRES_RUST = "#b8673a";
const GRES_CREAM = "#e8c48a";
const GRES_DARK = "#9c5a34";
const GRES_TOP = "#c99a62";
const GRES_CRACK = "#5e3826";
const GRES_MOSS = "#6f9a3c";
const GRES_MOSS_DARK = "#557d2e";
const GRES_PINE = "#3f7a3a";
const GRES_PINE_PALE = "#5c9a46";
const GRES_TRUNK = "#6a4a32";
const GRES_FENCE = "#8a6440";
const GRES_FENCE_DARK = "#6b4b2e";

/** Les strates du grès, de bas en haut (elles reviennent) */
const GRES_STRATA = [
  GRES_OCHRE,
  GRES_RUST,
  GRES_CREAM,
  GRES_OCHRE,
  GRES_DARK,
  GRES_CREAM,
  GRES_RUST,
] as const;

/** Un anneau de pilier : sa hauteur, son rayon, son décalage (le pilier penche un peu) */
type GresRing = readonly [z: number, r: number, dx?: number, dy?: number];

/**
 * Une colonne de grès en strates : ses anneaux de bas en haut (deux à la même hauteur :
 * un ressaut, une couronne plate entre eux), `sides` pans aux rayons un peu
 * irréguliers (fixes d'un anneau à l'autre : les arêtes restent droites, un trait
 * chacune sous le style dessiné), une couleur de strate par bande (GRES_STRATA à
 * partir de `from`), son dessus fermé
 */
function gresColumn(
  b: LowPolyBuilder,
  rings: readonly GresRing[],
  sides: number,
  from = 0,
  top = GRES_TOP
) {
  const wobble = Array.from(
    { length: sides },
    (_, i) => 0.86 + (0.28 * ((i * 7) % 5)) / 4
  );
  const ring = ([z, r, dx = 0, dy = 0]: GresRing): Vec[] =>
    Array.from({ length: sides }, (_, i) => {
      const a = ((i + 0.5) / sides) * Math.PI * 2;
      return [
        dx + Math.cos(a) * r * wobble[i],
        dy + Math.sin(a) * r * wobble[i],
        z,
      ];
    });
  const pts = rings.map(ring);
  for (let k = 0; k + 1 < pts.length; k++) {
    const ledge = rings[k][0] === rings[k + 1][0];
    const color = ledge
      ? GRES_TOP
      : GRES_STRATA[(from + k) % GRES_STRATA.length];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      quad(b, pts[k][i], pts[k][j], pts[k + 1][j], pts[k + 1][i], color);
    }
  }
  const last = pts.at(-1);
  for (let i = 1; i + 1 < sides; i++) {
    b.tri(last[0], last[i], last[i + 1], top);
  }
}

/**
 * Un pin de Huangshan au pied (x, y, z), `s` fois sa taille (28 de haut) : un tronc
 * tordu en deux tronçons, `layers` couronnes plates étagées (deux pyramides basses
 * chacune, larges et minces), la plus large en bas
 */
function gresPine(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  s: number,
  layers = 3,
  lean = 0.6
) {
  const knee: Vec = [x + 4 * s * lean, y + 1.5 * s, z + 13 * s];
  const head: Vec = [x - 2 * s * lean, y + 2.5 * s, z + 24 * s];
  b.prism([x, y, z - 1], knee, 1.3 * s, 1.0 * s, 3, GRES_TRUNK);
  b.prism(knee, head, 1.0 * s, 0.6 * s, 3, GRES_TRUNK);
  for (let k = 0; k < layers; k++) {
    const t = layers === 1 ? 1 : k / (layers - 1);
    const c: Vec = [
      knee[0] + (head[0] - knee[0]) * t + (k % 2 ? 3 : -2) * s,
      knee[1] + (head[1] - knee[1]) * t,
      knee[2] + (head[2] + 2 * s - knee[2]) * t,
    ];
    const r = (13 - 5 * t) * s;
    const color = k % 2 ? GRES_PINE_PALE : GRES_PINE;
    b.pyramid(c, r, 2.2 * s, 0.3 + k, color);
    b.pyramid(c, r, -1.6 * s, 0.3 + k, GRES_PINE);
  }
}

/** Le sommet boisé d'un pilier à la hauteur `z`, `r` de rayon : un coussin de mousse, ses pins */
function gresCrown(
  b: LowPolyBuilder,
  z: number,
  r: number,
  pines: readonly (readonly [number, number, number])[]
) {
  ovoid(
    b,
    [0, 0, z + 0.5],
    r * 0.95,
    r * 0.9,
    r * 0.28,
    GRES_MOSS,
    GRES_MOSS_DARK
  );
  for (const [u, v, s] of pines) {
    gresPine(b, u * r, v * r, z + r * 0.12, s, 2);
  }
}

/**
 * Une bande courbe de grès le long de `path` (ses points, leurs demi-largeurs `widths`
 * dans le plan y : `depth` x la demi-largeur en travers), `sides` pans, une strate par
 * tronçon : les arches, les griffes
 */
function gresBand(
  b: LowPolyBuilder,
  path: readonly Vec[],
  widths: readonly number[],
  sides: number,
  depth = 0.75
) {
  const rings = path.map((c, k) => {
    const prev = path[Math.max(0, k - 1)];
    const next = path[Math.min(path.length - 1, k + 1)];
    const tx = next[0] - prev[0];
    const tz = next[2] - prev[2];
    const n = Math.hypot(tx, tz) || 1;
    // (dans le plan x-z, la normale à la courbe ; y en travers)
    const nx = -tz / n;
    const nz = tx / n;
    const w = widths[k];
    return Array.from({ length: sides }, (_, i): Vec => {
      const a = ((i + 0.5) / sides) * Math.PI * 2;
      const u = Math.cos(a) * w;
      return [c[0] + nx * u, c[1] + Math.sin(a) * w * depth, c[2] + nz * u];
    });
  });
  for (let k = 0; k + 1 < rings.length; k++) {
    const color = GRES_STRATA[k % GRES_STRATA.length];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      quad(
        b,
        rings[k][i],
        rings[k][j],
        rings[k + 1][j],
        rings[k + 1][i],
        color
      );
    }
  }
}

/** Une stalactite de grès pendue sous (x, y, z), `l` de long */
function gresDrip(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  l: number
) {
  const r = l * 0.35;
  const a: Vec = [x - r, y - r * 0.6, z + 1];
  const c: Vec = [x + r, y - r * 0.6, z + 1];
  const d: Vec = [x, y + r, z + 1];
  const tip: Vec = [x + l * 0.1, y, z - l];
  b.tri(a, c, tip, GRES_DARK);
  b.tri(c, d, tip, GRES_RUST);
  b.tri(d, a, tip, GRES_DARK);
}

/** La courbe d'une arche (SANDSTONE_PROP.arch), `n` + 1 points d'un pied à l'autre */
function gresArchPath(n: number): Vec[] {
  const { feet, high } = SANDSTONE_PROP.arch;
  return Array.from({ length: n + 1 }, (_, k): Vec => {
    const t = k / n;
    // (un peu dissymétrique : le sommet décalé vers +x, une bosse)
    const x = -feet + 2 * feet * t;
    const z =
      -6 +
      (high + 6) * Math.pow(Math.sin(Math.PI * t), 0.75) +
      6 * Math.sin(t * 9.4);
    return [x + 18 * Math.sin(Math.PI * t), 0, z];
  });
}

/** La courbe d'une griffe (SANDSTONE_PROP.claw), du pied à la pointe */
const GRES_CLAW_PATH: readonly Vec[] = [
  [0, 0, -6],
  [3, 0, 30],
  [10, 0, 60],
  [28, 0, 88],
  [55, 0, 106],
  [88, 0, 114],
  [120, 0, 112],
  [150, 0, 104],
  [180, 0, 90],
];
const GRES_CLAW_WIDTHS = [21, 18, 16, 14, 12, 10, 7.5, 4.5, 0.6];

/**
 * Les piliers de grès, une pièce chacune (voir SANDSTONE_PROP) : l'aiguille, le
 * pilier massif, le pilier bas, l'arche, la griffe, le pin, le bloc, la barrière
 */
function sandstoneParts(b: LowPolyBuilder, part: PropPart) {
  const { bits } = SANDSTONE_PROP;
  part(bits.needle, 1, 0, () => {
    // (effilée, deux ressauts, des strates fines ; penchée de 3)
    gresColumn(
      b,
      [
        [-8, 16],
        [18, 15.4, 0.3],
        [40, 14.8, 0.5],
        [40, 12.8, 0.5],
        [58, 12.6, 0.8],
        [74, 12.2, 1],
        [92, 11.8, 1.3],
        [108, 11.3, 1.6],
        [108, 9.8, 1.6],
        [124, 9.6, 1.9],
        [140, 9.3, 2.2],
        [156, 9.0, 2.5],
        [170, 8.7, 2.8],
        [180, 8.4, 3],
      ],
      7
    );
    const top = 180;
    ovoid(b, [3, 0, top + 0.5], 8.6, 8.2, 2.6, GRES_MOSS, GRES_MOSS_DARK);
    gresPine(b, 3.5, -3, top + 1, 0.6, 3, 0.5);
    gresPine(b, -1, 3.5, top + 1, 0.45, 2, -0.8);
    gresPine(b, 6.5, 3, top + 1, 0.35, 1, 1);
    // (une touffe accrochée au premier ressaut, une autre au second)
    b.blob([10, 9, 42], 5, 3, GRES_MOSS, 0.2);
    gresPine(b, -9, -7, 108, 0.3, 2, -1);
  });
  part(bits.tower, 1, 0, () => {
    const { radius: r, high } = SANDSTONE_PROP.tower;
    gresColumn(
      b,
      [
        [-8, r],
        [14, r * 0.98],
        [30, r * 0.96],
        [30, r * 0.86],
        [48, r * 0.85],
        [66, r * 0.83],
        [84, r * 0.8],
        [100, r * 0.78],
        [100, r * 0.7],
        [118, r * 0.69],
        [134, r * 0.67],
        [high, r * 0.65],
      ],
      8,
      2
    );
    // (la fissure : une bande sombre qui descend sur la face +x)
    for (const [z0, z1, rr] of [
      [8, 30, r * 1.0],
      [34, 100, r * 0.87],
      [104, high - 6, r * 0.71],
    ] as const) {
      quad(
        b,
        [rr, -1.6, z0],
        [rr, 1.6, z0],
        [rr, 1.2, z1],
        [rr, -1.2, z1],
        GRES_CRACK,
        false,
        true
      );
    }
    gresCrown(b, high, r * 0.65, [
      [0.2, -0.3, 0.75],
      [-0.45, 0.25, 0.6],
      [0.45, 0.45, 0.5],
      [-0.2, -0.6, 0.45],
    ]);
    b.blob([-r * 0.86, 6, 32], 6, 3.5, GRES_MOSS, 0.2);
    b.blob([4, r * 0.72, 102], 5, 3, GRES_MOSS_DARK, 0.2);
  });
  part(bits.stump, 1, 0, () => {
    const { radius: r, high } = SANDSTONE_PROP.stump;
    gresColumn(
      b,
      [
        [-6, r],
        [10, r * 0.97],
        [24, r * 0.94],
        [38, r * 0.9],
        [50, r * 0.86],
        [high, r * 0.82],
      ],
      6,
      1
    );
    b.blob([0, 0, high + 2], r * 0.75, 3.5, GRES_MOSS, 0.2);
    gresPine(b, 2, -1, high + 1, 0.4, 2, 0.8);
  });
  part(bits.arch, 1, 0, () => {
    const path = gresArchPath(12);
    const widths = path.map(
      (_, k) => 16 - 7 * Math.sin((Math.PI * k) / (path.length - 1))
    );
    gresBand(b, path, widths, 5);
    // (ses pieds évasés)
    for (const x of [path[0][0], path.at(-1)[0]]) {
      drum(b, x, 0, -6, 14, 21, 15, 6, GRES_RUST, GRES_TOP);
    }
    // (des stalactites dessous, de la verdure dessus)
    for (const k of [3, 5, 7, 9]) {
      const [x, , z] = path[k];
      gresDrip(b, x, 0, z - widths[k] * 0.9, 9 + (k % 3) * 4);
    }
    for (const k of [4, 6, 8]) {
      const [x, , z] = path[k];
      b.blob([x, 0, z + widths[k] * 0.85], 9, 3.5, GRES_MOSS, 0.2);
    }
    const [px, , pz] = path[6];
    gresPine(b, px - 6, 1, pz + widths[6] * 0.8, 0.5, 2, 0.6);
    const [qx, , qz] = path[9];
    gresPine(b, qx, -1, qz + widths[9] * 0.8, 0.4, 2, -0.6);
  });
  part(bits.claw, 1, 0, () => {
    gresBand(b, GRES_CLAW_PATH, GRES_CLAW_WIDTHS, 6);
    drum(b, 0, 0, -6, 10, 25, 20, 6, GRES_RUST, GRES_TOP);
    for (const k of [4, 6]) {
      const [x, , z] = GRES_CLAW_PATH[k];
      gresDrip(b, x, 0, z - GRES_CLAW_WIDTHS[k] * 0.9, 10 + k);
    }
    const [ex, , ez] = GRES_CLAW_PATH[4];
    b.blob([ex - 4, 0, ez + GRES_CLAW_WIDTHS[4] * 0.8], 8, 3, GRES_MOSS, 0.2);
    gresPine(b, ex + 6, 0, ez + GRES_CLAW_WIDTHS[4] * 0.7, 0.5, 2, 0.8);
  });
  part(bits.pine, 1, 0, () => {
    gresPine(b, 0, 0, 0, 1, 3);
  });
  part(bits.boulder, 1, 0, () => {
    // (un bloc arrondi, une strate rouille qui le ceinture)
    b.blob([0, 0, 2.6], 8, 5.2, GRES_OCHRE, 0.18);
    drum(b, 0, 0, 1.4, 3.2, 8.2, 7.6, 7, GRES_RUST, GRES_RUST);
  });
  part(bits.fence, 1, 0, () => gresFence(b, false));
}

/** Une section de barrière (16 le long de x) : deux poteaux, deux lisses */
function gresFence(b: LowPolyBuilder, far: boolean) {
  if (!far) {
    for (const x of [-7.6, 7.6]) {
      b.box([x, 0, -0.6], 0.9, 0.9, 7.2, 0.15 * x, GRES_FENCE_DARK);
    }
  }
  b.box([0, 0, 5], 16.4, 0.6, 0.8, 0, GRES_FENCE);
  if (!far) {
    b.box([0, 0, 2.4], 16.4, 0.6, 0.7, 0.02, GRES_FENCE);
  }
}

/**
 * Une bande courbe vue de loin : `path` en tronçons de quatre pans (rayons `widths`),
 * deux strates
 */
function farGresBand(
  b: LowPolyBuilder,
  path: readonly Vec[],
  widths: readonly number[]
) {
  for (let k = 0; k + 1 < path.length; k++) {
    b.prism(
      path[k],
      path[k + 1],
      widths[k],
      widths[k + 1],
      4,
      k % 2 ? GRES_RUST : GRES_OCHRE
    );
  }
}

/** Les piliers de grès vus de loin (sandstoneParts en plus simple, mêmes variantes) */
function farSandstoneParts(b: LowPolyBuilder, part: PropPart) {
  const { bits } = SANDSTONE_PROP;
  part(bits.needle, 1, 0, () => {
    b.prism([0, 0, -8], [1.5, 0, 90], 15.5, 12, 5, GRES_RUST);
    b.prism([1.5, 0, 90], [3, 0, 180], 12, 8.4, 5, GRES_OCHRE, GRES_TOP);
    farCrown(b, [3, 0, 182], 6, 4, GRES_PINE);
  });
  part(bits.tower, 1, 0, () => {
    const { radius: r, high } = SANDSTONE_PROP.tower;
    b.prism([0, 0, -8], [0, 0, 75], r, r * 0.82, 6, GRES_RUST);
    b.prism([0, 0, 75], [0, 0, high], r * 0.82, r * 0.65, 6, GRES_OCHRE);
    farCrown(b, [0, 0, high + 2], r * 0.45, 5, GRES_PINE);
  });
  part(bits.stump, 1, 0, () => {
    const { radius: r, high } = SANDSTONE_PROP.stump;
    b.prism([0, 0, -6], [0, 0, high], r, r * 0.82, 5, GRES_OCHRE, GRES_MOSS);
    farCrown(b, [0, 0, high + 2], r * 0.4, 4, GRES_PINE);
  });
  part(bits.arch, 1, 0, () => {
    const path = gresArchPath(6);
    farGresBand(
      b,
      path,
      path.map((_, k) => 15 - 6 * Math.sin((Math.PI * k) / 6))
    );
  });
  part(bits.claw, 1, 0, () => {
    const idx = [0, 2, 4, 5, 6, 7, 8];
    farGresBand(
      b,
      idx.map((k) => GRES_CLAW_PATH[k]),
      idx.map((k) => Math.max(1, GRES_CLAW_WIDTHS[k]))
    );
  });
  part(bits.pine, 1, 0, () => {
    b.prism([0, 0, -1], [1, 1.5, 14], 1.3, 0.8, 3, GRES_TRUNK);
    farCrown(b, [0, 1.5, 18], 6, 3, GRES_PINE);
  });
  part(bits.boulder, 1, 0, () => {
    farCrown(b, [0, 0, 2.6], 5, 3.5, GRES_OCHRE);
  });
  part(bits.fence, 1, 0, () => gresFence(b, true));
}
