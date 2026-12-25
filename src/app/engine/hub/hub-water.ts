import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Texture,
  TextureLoader,
  Vector2,
  Vector4,
} from "three";
import type { ShorePatch } from "./archipel/plot";
import { hubNodes } from "./hub-node-materials";
import { HUB_WIND } from "./hub-wind";
import { IslandInfo } from "./island";

/**
 * The island's water, toon-shaded: flat bands of color (deep, open, shallow by the
 * shore), white foam lapping on the shores (a steady line and a wave line coming and
 * going), foam patterns drifting on the open water, and low-poly waves on the sea
 * (rolling with the wind, foam on their crests), lit by the hour in two flat tones
 * with the sun's glints.
 *
 * The shallows the kart wades through (tools/hub/shallows.py: the shores' rings, the
 * brooks, the big rivers' fords from bank to bank, tools/hub/fords.py), told from the
 * deep water by their color: a light turquoise, the bed's pebbles showing through,
 * the lighter the shallower (the shore map's green: their depth level), easing into
 * the deep water's blue over a texel or so of the map (~32 px, a little wobble on it).
 *
 * The shore: the island's shore map (the water's signed distance to the land, made by
 * the island's tool), sampled by world position. Three users: the sea's waves (a grid
 * around the camera), the sea beyond (a plane), the rivers and lakes (the chunks'
 * water facets: near their shores, their own distance to the waterline the chunks cut,
 * the `hubShore` attribute, so the foam follows the drawn shore).
 */

/**
 * How many tinted waters' boxes the shaders read (a loop of that many: Valhalla's
 * crater's lake, Gorge rouage's torrent's two boxes, la rivière turquoise de la Mine
 * de cristaux)
 */
export const WATER_TINTS = 4;

/** Toon colors (linear): deep sea, open water, shallows, foam */
const DEEP_RGB = [0.015, 0.13, 0.36] as const;
const OPEN_RGB = [0.03, 0.27, 0.58] as const;
const SHALLOW_RGB = [0.1, 0.55, 0.68] as const;
/**
 * The rivers and lakes far away (hub-far.ts): their facets' own color (linear), the
 * open water's; the far ground's shader paints over it (`FAR_WATER`)
 */
export const FAR_RIVER: [number, number, number] = [0.03, 0.27, 0.58];
/** The shallows (linear): at their shallowest (the shore's edge), at their deepest */
const FORD_EDGE_RGB = [0.4, 0.82, 0.72] as const;
const FORD_LIMIT_RGB = [0.19, 0.66, 0.7] as const;
/**
 * The shore map's green (0..1, island1_map.py SHORE_WADE: 0 deep, 150 / 205 / 255
 * the levels 1..3): the shallows' color from FORD_IN[0] to FORD_IN[1] (all of it at
 * the deepest level's 0.59; none halfway to a deep texel: where the kart falls in),
 * their deepest tone at FORD_TONE[0], their lightest at FORD_TONE[1]
 */
const FORD_IN = [0.37, 0.57];
const FORD_TONE = [0.58, 1];
/** The bed's pebbles seen through the shallows: how much darker (share) */
const FORD_PEBBLES = 0.07;
/**
 * The bands' distances to the shore (px). The shore's own band a thin rim: the deep
 * water blue up to the banks, the light water is the one the kart wades through
 */
const SHALLOW_BAND = 14;
const OPEN_BAND = 420;
/** The waves: their height at a strong wind (px), faded beyond this (px) */
const WAVE_HEIGHT = 5.5;
/**
 * The swell's direction (world xy, unit): always the same. (Turned with the wind, as
 * it was, its phase far from the map's corner jumped with each breath: the waves slid
 * back and forth under a kart riding them; and the same waves for all, online.) The
 * wind only makes it higher
 */
export const SWELL_DIR: readonly [number, number] = [0.8, -0.6];
/** The sea's level reached this far from the shore (px): no step at the beach */
const SURFACE_EASE = 24;
/** The ridden waves' clock set at once to the drawn waves' one past this (s) */
const RIDE_RESYNC = 0.25;
/**
 * Calmed around the kart out at sea (HubWater.calm): none within WAVE_CALM[0] px of
 * it, all of them from WAVE_CALM[1] px on (the camera is close behind it, low: a
 * crest there would hide it, the kart sinking into the sea as into a river)
 */
export const WAVE_CALM: readonly [number, number] = [24, 120];

/*
 * Le style dessiné (étape 3d : hub-style.ts), l'eau vers l'illustration de référence :
 * - trois aplats doux selon la distance au rivage : un lagon turquoise le long des
 *   côtes, le bleu franc du large, le bleu profond loin des terres ;
 * - un liseré d'écume plus large le long des rivages, au bord en dentelle, qui respire
 *   doucement avec la vague (sa ligne qui va et vient plus continue) ;
 * - au large, des vagues en petits traits (des arcs couchés en travers du vent, qui
 *   naissent, glissent avec lui et s'effacent) au lieu des cellules d'écume ;
 * - des reflets en aplats : de larges taches plus claires du côté du soleil plutôt que
 *   des paillettes.
 * Mêlé par la part de style de l'eau (uWaveCalm.w : 0 éteint, 1 allumé ; setWaterStyle)
 * dans les mêmes shaders : rien à recompiler en basculant, l'eau d'origine au bit près
 * éteint. Ni la glace (le sol), ni la lave, ni les cascades (leur propre matériau).
 */
/** Les aplats du style (linéaire) : le lagon, le large, le profond */
const STYLE_LAGOON_RGB = [0.07, 0.62, 0.6] as const;
const STYLE_OPEN_RGB = [0.022, 0.29, 0.62] as const;
const STYLE_DEEP_RGB = [0.01, 0.115, 0.38] as const;
/** Leurs limites (px du rivage), la largeur de leur fondu (px) */
const STYLE_LAGOON_BAND = 64;
const STYLE_DEEP_BAND = 300;
const STYLE_BAND_SOFT = 14;
/** Le liseré d'écume du style : sa largeur (px), sa dentelle (px), sa respiration */
const STYLE_FOAM_WIDTH = 9;
const STYLE_FOAM_LACE = 4;
const STYLE_FOAM_BREATH = 2.5;
/** Celui des rivières et des lacs (les facettes d'eau des morceaux), plus fin */
const STYLE_FOAM_INLAND = 5.5;
const STYLE_FOAM_INLAND_BREATH = 1.5;
/** La mer le long des côtes : jusqu'à tant de px au-dessus de son niveau (fondu) */
const STYLE_SEA_ABOVE = [1.5, 4] as const;
/**
 * Les vagues en traits : la cellule de chacun (px, en travers du vent puis le long),
 * la part des cellules qui en ont un, sa demi-longueur et sa demi-épaisseur (px), sa
 * courbure, sa vitesse avec le vent (px/s), son cycle (s), leur fondu de loin (la
 * taille d'un pixel de l'écran en px de carte : plus de moiré), leur part la nuit
 */
const STYLE_STROKE_CELL = [86, 46] as const;
const STYLE_STROKE_SHARE = 0.35;
const STYLE_STROKE_HALF = 15;
const STYLE_STROKE_THICK = 1.15;
const STYLE_STROKE_BEND = 0.014;
const STYLE_STROKE_SPEED = 7;
const STYLE_STROKE_CYCLE = 7;
const STYLE_STROKE_FAR = [0.7, 1.6] as const;
const STYLE_STROKE_NIGHT = 0.5;
/**
 * Le bord des hauts-fonds plus fondu (le début de leur couleur : FORD_IN[0] sans le
 * style ; jamais avant mi-chemin d'un point profond, là où le kart tombe : 0,29)
 */
const STYLE_FORD_IN = 0.3;
/** L'écume des crêtes plus rare (son seuil : 0,62 sans le style) */
const STYLE_CREST = 0.7;
/**
 * The swell's relief, in flat tones by the waves' height (-1..1): the troughs darker,
 * the crests lighter then lagoon (light through them): from, share; gone from afar (px)
 */
const SWELL_LOW = [-0.2, 0.26] as const;
const SWELL_HIGH = [0.2, 0.14] as const;
const SWELL_TOP = [0.5, 0.2] as const;
const SWELL_FAR = [260, 1000] as const;
/** More foam on the crests the stronger the wind (their height lowered by it) */
const SWELL_FOAM = 0.14;
/** Les reflets en aplats : le lobe du soleil (cosinus), leur part, leur éclat */
const STYLE_SHEEN_LOBE = [0.9, 0.925] as const;
const STYLE_SHEEN_AMOUNT = 0.55;
const STYLE_SHEEN_GAIN = 1.3;

export interface HubWaterGridOptions {
  /** The waves' grid: half its side (px), its cell (px) */
  half: number;
  cell: number;
}

export const WATER_UNIFORMS = {
  uWaterTime: { value: 0 },
  uShore: { value: null as Texture | null },
  /** Map xy -> the shore map's uv: scale, offset (half a texel: a texel is a point) */
  uShoreScale: { value: new Vector2(1, 1) },
  uShoreOffset: { value: new Vector2(0, 0) },
  /** Shore map value per px of distance */
  uShoreUnit: { value: 1 },
  /** Where the waves fade out (px from the camera) */
  uWaveFar: { value: 1500 },
  /** Le bleu profond loin des terres ; 0 : le bleu du large partout (HubWater.whole) */
  uDeepSea: { value: 1 },
  /**
   * The waves calmed around the kart: its world xy, how much (0..1) ; w : la part du
   * style dessiné de l'eau (étape 3d, 0 éteint ; setWaterStyle)
   */
  uWaveCalm: { value: new Vector4(0, 0, 0, 0) },
  /**
   * The waters of another tint (island.json's `waterTints`, the first WATER_TINTS:
   * Valhalla's crater's spectral green, Gorge rouage's torrent's clear blue green):
   * their boxes (map px: x0, y0, x1, y1; all 0: none), their colours (linear, their
   * shallows'; their open water darker; w: glowing a little at night, 0 or 1)
   */
  uWaterTintBox: {
    value: Array.from({ length: WATER_TINTS }, () => new Vector4(0, 0, 0, 0)),
  },
  uWaterTint: {
    value: Array.from({ length: WATER_TINTS }, () => new Vector4(0, 0, 0, 0)),
  },
  /**
   * The box no sea is drawn over (map px: x0, y0, x1, y1; all 0: none): the toxic
   * lab's pit and its ramp (island.json `dryBox`, else its first `pits`), or the
   * prelude's tunnel while the camera is in it (`seaPassages`, HubWater.follow); the
   * sea's waves and plane at the sea's level would cut through them
   */
  uWaterDry: { value: new Vector4(0, 0, 0, 0) },
};
/** The tinted waters' boxes and colours for the shaders (island.json's waterTints) */
export function setWaterTints(tints: NonNullable<IslandInfo["waterTints"]>) {
  const color = new Color();
  for (let k = 0; k < WATER_TINTS; k++) {
    const tint = tints[k];
    const box = WATER_UNIFORMS.uWaterTintBox.value[k];
    const value = WATER_UNIFORMS.uWaterTint.value[k];
    if (!tint) {
      box.set(0, 0, 0, 0);
      value.set(0, 0, 0, 0);
      continue;
    }
    box.set(tint.x, tint.y, tint.x + tint.width, tint.y + tint.height);
    color
      .setRGB(tint.color[0] / 255, tint.color[1] / 255, tint.color[2] / 255)
      .convertSRGBToLinear();
    value.set(color.r, color.g, color.b, tint.glow ? 1 : 0);
  }
}

/** A tinted lake's box eased in over this far inside its sides (px) */
const TINT_EDGE = 24;
/** Its open water: this share of its colour; its glow at night (a share of it) */
const TINT_OPEN = 0.42;
const TINT_GLOW = 0.3;

/**
 * The far island's water (hub-far.ts, in the ground's shader: no water material
 * there), the same tones as up close so that a river keeps its colors as the kart
 * comes to it: the bands by the shore map's distance (the shore's rim, the open water,
 * the deep), a tinted lake's box, the shallows and the fords lighter (the shore map's
 * green, the pebbles' share evened out). No foam, no wobble, no waves: one texture
 * read. FAR_GAIN: the water material's light over the ground's on a flat facet
 * (its 1.15, its flat tone 0.9 on the sun)
 */
const FAR_GAIN = 1.07;
const FAR_PEBBLES = 1 - FORD_PEBBLES * 0.4;
export const FAR_WATER = {
  uniforms: {
    uShore: WATER_UNIFORMS.uShore,
    uShoreScale: WATER_UNIFORMS.uShoreScale,
    uShoreOffset: WATER_UNIFORMS.uShoreOffset,
    uShoreUnit: WATER_UNIFORMS.uShoreUnit,
    uWaterTintBox: WATER_UNIFORMS.uWaterTintBox,
    uWaterTint: WATER_UNIFORMS.uWaterTint,
    /** (w : la part du style dessiné de l'eau, étape 3d) */
    uWaveCalm: WATER_UNIFORMS.uWaveCalm,
  },
  /** Its numbers (rounded: hub/tsl/hub-ground.tsl.ts farWaterLit) */
  tones: {
    deep: DEEP_RGB,
    open: OPEN_RGB,
    shallow: SHALLOW_RGB,
    fordEdge: FORD_EDGE_RGB,
    fordLimit: FORD_LIMIT_RGB,
    shallowBand: SHALLOW_BAND,
    openBand: OPEN_BAND,
    tints: WATER_TINTS,
    tintEdge: TINT_EDGE,
    tintOpen: Number(TINT_OPEN.toFixed(2)),
    fordIn: [Number(FORD_IN[0].toFixed(2)), Number(FORD_IN[1].toFixed(2))],
    fordTone: [
      Number(FORD_TONE[0].toFixed(2)),
      Number(FORD_TONE[1].toFixed(2)),
    ],
    pebbles: Number(FAR_PEBBLES.toFixed(3)),
    gain: Number(FAR_GAIN.toFixed(2)),
    style: {
      lagoon: STYLE_LAGOON_RGB,
      open: STYLE_OPEN_RGB,
      deep: STYLE_DEEP_RGB,
      lagoonBand: STYLE_LAGOON_BAND,
      deepBand: STYLE_DEEP_BAND,
      soft: STYLE_BAND_SOFT,
    },
  },
};

/** The near water's uniforms and numbers (hub/tsl/hub-water.tsl.ts waterNodes) */
export const WATER_TSL = {
  uniforms: WATER_UNIFORMS,
  tones: {
    deep: DEEP_RGB,
    open: OPEN_RGB,
    shallow: SHALLOW_RGB,
    fordEdge: FORD_EDGE_RGB,
    fordLimit: FORD_LIMIT_RGB,
    fordIn: FORD_IN,
    fordTone: FORD_TONE,
    pebbles: FORD_PEBBLES,
    shallowBand: SHALLOW_BAND,
    openBand: OPEN_BAND,
    tints: WATER_TINTS,
    tintEdge: TINT_EDGE,
    tintOpen: TINT_OPEN,
    tintGlow: TINT_GLOW,
    waveHeight: WAVE_HEIGHT,
    waveCalm: WAVE_CALM,
    swell: SWELL_DIR,
    swellLow: SWELL_LOW,
    swellHigh: SWELL_HIGH,
    swellTop: SWELL_TOP,
    swellFar: SWELL_FAR,
    swellFoam: SWELL_FOAM,
    style: {
      lagoon: STYLE_LAGOON_RGB,
      open: STYLE_OPEN_RGB,
      deep: STYLE_DEEP_RGB,
      lagoonBand: STYLE_LAGOON_BAND,
      deepBand: STYLE_DEEP_BAND,
      soft: STYLE_BAND_SOFT,
      foamWidth: STYLE_FOAM_WIDTH,
      foamLace: STYLE_FOAM_LACE,
      foamBreath: STYLE_FOAM_BREATH,
      foamInland: STYLE_FOAM_INLAND,
      foamInlandBreath: STYLE_FOAM_INLAND_BREATH,
      seaAbove: STYLE_SEA_ABOVE,
      strokeCell: STYLE_STROKE_CELL,
      strokeShare: STYLE_STROKE_SHARE,
      strokeHalf: STYLE_STROKE_HALF,
      strokeThick: STYLE_STROKE_THICK,
      strokeBend: STYLE_STROKE_BEND,
      strokeSpeed: STYLE_STROKE_SPEED,
      strokeCycle: STYLE_STROKE_CYCLE,
      strokeFar: STYLE_STROKE_FAR,
      strokeNight: STYLE_STROKE_NIGHT,
      sheenLobe: STYLE_SHEEN_LOBE,
      sheenAmount: STYLE_SHEEN_AMOUNT,
      sheenGain: STYLE_SHEEN_GAIN,
      crest: STYLE_CREST,
      fordIn: STYLE_FORD_IN,
    },
  },
};

/** Le style dessiné de l'eau montré ou non (hubDebug.style : comparer sans l'étape 3d) */
let waterStyleShown = true;

/**
 * La part du style dessiné de l'eau (étape 3d) : 0 éteint, 1 allumé (hub-style.ts
 * updateHubStyle, à chaque image) ; un nombre dans un vecteur déjà lu, rien à compiler
 */
export function setWaterStyle(amount: number) {
  WATER_UNIFORMS.uWaveCalm.value.w = waterStyleShown ? amount : 0;
}

/** L'étape 3d montrée ou ôtée (hubDebug.style(true, true, true, false)) */
export function showWaterStyle(on: boolean) {
  waterStyleShown = on;
}

/**
 * A water material: the waves on (the sea's grid) or off (the plane, rivers, lakes);
 * `vertexShore`: the geometry has the `hubShore` attribute (the chunks' water facets)
 */
function waterMaterial(
  waves: boolean,
  hole?: { center: Vector2; half: { value: number } },
  vertexShore = false,
  seaLevel?: number
): MeshBasicMaterial {
  // (the chunks' facets wind clockwise seen from above (their y flipped): both sides)
  const material = new MeshBasicMaterial({
    color: 0xff_ff_ff,
    side: vertexShore ? DoubleSide : FrontSide,
  });
  // (its look in the material's node slots)
  hubNodes()?.water(material, { waves, hole, vertexShore, seaLevel });
  return material;
}

/** The waves' grid finer round its middle: this many cells each way, cut in so many */
const FINE_CELLS = 5;
const FINE_CUTS = 3;

/**
 * The lines of a grid of `cells` cells of `cell` px (its rows as its columns), centered
 * on 0; `fine`: closer together round the middle, where a kart rides the waves (drawn
 * where it feels them). The same lines both ways all across: no crack between them
 */
export function gridLines(cells: number, cell: number, fine = false): number[] {
  const half = (cells * cell) / 2;
  const lines: number[] = [];
  for (let k = 0; k < cells; k++) {
    const near = fine && Math.abs(k + 0.5 - cells / 2) < FINE_CELLS;
    const cuts = near ? FINE_CUTS : 1;
    for (let c = 0; c < cuts; c++) {
      lines.push((k + c / cuts) * cell - half);
    }
  }
  lines.push(half);
  return lines;
}

/** A square grid of `cells` × `cells` facets of `cell` px, centered on its origin */
function grid(cells: number, cell: number, fine = false): BufferGeometry {
  const positions: number[] = [];
  const lines = gridLines(cells, cell, fine);
  for (let b = 0; b < lines.length - 1; b++) {
    for (let a = 0; a < lines.length - 1; a++) {
      const x0 = lines[a];
      const y0 = lines[b];
      const x1 = lines[a + 1];
      const y1 = lines[b + 1];
      positions.push(
        x0,
        y0,
        0,
        x1,
        y0,
        0,
        x1,
        y1,
        0,
        x0,
        y0,
        0,
        x1,
        y1,
        0,
        x0,
        y1,
        0
      );
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  return geometry;
}

/**
 * The sea's waves at a point, as its shader draws them (hub/tsl/hub-water.tsl.ts
 * waterWaves; not faded with the distance to the camera: near the kart): how far
 * under the sea's level its surface is there (px, >= 0). `shore`: the point's
 * distance to the shore (px, + in the water), `time`: uWaterTime, the swell's
 * direction (world xy: SWELL_DIR), the wind's strength (HUB_WIND), `calm`: the share of the waves
 * calmed there (0..1, WAVE_CALM)
 */
export function seaWaveDrop(
  x: number,
  y: number,
  shore: number,
  time: number,
  windX: number,
  windY: number,
  windStrength: number,
  calm = 0
): number {
  const t = Math.min(1, Math.max(0, (shore - 10) / 130));
  const depth = t * t * (3 - 2 * t);
  const amp =
    WAVE_HEIGHT *
    (0.25 + 0.75 * Math.min(windStrength, 1.6)) *
    depth *
    (1 - calm);
  if (amp <= 0) {
    return 0;
  }
  // (world xy: y north, the map's -y)
  const px = x;
  const py = -y;
  const d1x = windX * 0.87 - windY * 0.5;
  const d1y = windX * 0.5 + windY * 0.87;
  const d2x = windX * 0.82 + windY * 0.57;
  const d2y = -windX * 0.57 + windY * 0.82;
  const w =
    Math.sin((px * windX + py * windY) * 0.024 - time * 1.5) * 0.55 +
    Math.sin((px * d1x + py * d1y) * 0.041 - time * 2.1 + 1.3) * 0.3 +
    Math.sin((px * d2x + py * d2y) * 0.067 - time * 2.7 + 4.1) * 0.15;
  return (1 - w) * amp;
}

/** Un morceau de l'image des distances : ses pixels, où il commence, sa taille */
export interface ShorePart {
  rgba: Uint8ClampedArray;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Les pixels de l'image des distances (sa taille) que couvre cette boîte */
function partBox(
  [x0, y0, x1, y1]: ShorePatch["box"],
  width: number,
  height: number
): Omit<ShorePart, "rgba"> {
  const scale = WATER_UNIFORMS.uShoreScale.value;
  const offset = WATER_UNIFORMS.uShoreOffset.value;
  const column = (x: number) => (x * scale.x + offset.x) * width - 0.5;
  const row = (y: number) => (y * scale.y + offset.y) * height - 0.5;
  // (ses bords restent au large : passé la carte, l'image y est étirée sans fin)
  const left = Math.max(1, Math.ceil(column(x0)));
  const top = Math.max(1, Math.ceil(row(y0)));
  return {
    left,
    top,
    width: Math.min(width - 2, Math.floor(column(x1))) - left + 1,
    height: Math.min(height - 2, Math.floor(row(y1))) - top + 1,
  };
}

/**
 * Le rivage d'une île construite écrit dans l'image des distances (large de `width`,
 * haute de `height` ; ici, un morceau, ce qui en déborde ignoré), aux mêmes valeurs :
 * 128 sur la côte, plus en mer (l'échelle des uniformes)
 */
export function patchShore(
  part: ShorePart,
  width: number,
  height: number,
  { box, distance }: ShorePatch
) {
  const { rgba } = part;
  const scale = WATER_UNIFORMS.uShoreScale.value;
  const offset = WATER_UNIFORMS.uShoreOffset.value;
  const unit = WATER_UNIFORMS.uShoreUnit.value;
  const mine = partBox(box, width, height);
  const left = Math.max(part.left, mine.left);
  const top = Math.max(part.top, mine.top);
  const right = Math.min(part.left + part.width, mine.left + mine.width);
  const bottom = Math.min(part.top + part.height, mine.top + mine.height);
  for (let j = top; j < bottom; j++) {
    for (let i = left; i < right; i++) {
      const x = ((i + 0.5) / width - offset.x) / scale.x;
      const y = ((j + 0.5) / height - offset.y) / scale.y;
      const value = 128 + distance(x, y) / unit;
      const k = ((j - part.top) * part.width + i - part.left) * 4;
      // (la côte seulement : au large, l'image connaît déjà les autres terres)
      if (value < rgba[k]) {
        rgba[k] = Math.max(0, value);
      }
    }
  }
}

/** A passage's boxes' union (map px: x0, y0, x1, y1) */
export function passageBox(
  parts: readonly (readonly number[])[]
): [number, number, number, number] {
  return [
    Math.min(...parts.map((p) => p[0])),
    Math.min(...parts.map((p) => p[1])),
    Math.max(...parts.map((p) => p[2])),
    Math.max(...parts.map((p) => p[3])),
  ];
}

export class HubWater {
  /** For the chunks' river and lake facets (no waves) */
  readonly material: MeshBasicMaterial;
  private readonly seaMaterial: MeshBasicMaterial;
  private readonly planeMaterial: MeshBasicMaterial;
  private readonly waves: Mesh;
  private readonly plane: Mesh;
  private readonly holeCenter = new Vector2();
  private readonly holeHalf = { value: 0 };
  /** La moitié du trou où passent les vagues proches (px) */
  private readonly wavesHalf: number;
  private readonly cell: number;
  /** The ridden waves' clock (s: tick) */
  private rideTime = 0;
  /** The shore map's distances (its red, read back once it has loaded; null before) */
  private shoreRed: Uint8Array | null = null;
  /** L'image des distances retouchée (reshore) ; ses distances sans les îles construites */
  private shoreImage: CanvasRenderingContext2D | null = null;
  private plainShore: Uint8Array | null = null;
  private shoreWidth = 0;
  private shoreHeight = 0;
  /** The box the sea is not drawn over by default (the lab's pit and its ramp) */
  private readonly dryBox: readonly number[] | null;
  /** The passages under the sea (their boxes, their union) */
  private readonly passages: {
    parts: readonly (readonly number[])[];
    box: readonly number[];
  }[];
  /**
   * A box of the sea drawn by someone else for now (the Kraken's arena, its whirlpool:
   * boss/kraken-water.ts), map px; null: none
   */
  apart: readonly number[] | null = null;
  /** The box the uniform holds now */
  private dry: readonly number[] | null = null;

  constructor(
    info: IslandInfo,
    shoreUrl: string,
    /** The near scene (the waves' grid), the far one (the plane beyond) */
    nearParent: Object3D,
    farParent: Object3D,
    /** The sea's level (px) */
    private readonly level: number,
    /** The plane's side (px) */
    planeSize: number,
    options: HubWaterGridOptions,
    /** Les îles construites : leur rivage, absent de l'image */
    private patches: readonly ShorePatch[] = []
  ) {
    this.material = waterMaterial(false, undefined, true, level);
    const stride = info.shoreStride ?? 2;
    const scale = info.shoreScale ?? 4;
    const texture = new TextureLoader().load(shoreUrl, (loaded) => {
      const patched = this.readShore(
        loaded.image as CanvasImageSource & { width: number }
      );
      if (patched) {
        (loaded as Texture).image = patched;
        loaded.needsUpdate = true;
      }
    });
    texture.flipY = false;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    WATER_UNIFORMS.uShore.value = texture;
    // (the image: a pixel every `stride` points, the first on the point 0)
    const width = Math.ceil(info.cols / stride);
    const height = Math.ceil(info.rows / stride);
    WATER_UNIFORMS.uShoreScale.value.set(
      1 / (width * stride * info.cell),
      1 / (height * stride * info.cell)
    );
    WATER_UNIFORMS.uShoreOffset.value.set(0.5 / width, 0.5 / height);
    WATER_UNIFORMS.uShoreUnit.value = info.cell / scale;
    WATER_UNIFORMS.uWaveFar.value = options.half * 0.95;
    setWaterTints(info.waterTints ?? []);
    this.dryBox = info.dryBox ?? info.pits?.[0] ?? null;
    this.passages = (info.seaPassages ?? []).map((parts) => ({
      parts,
      box: passageBox(parts),
    }));
    this.setDry(this.dryBox);

    this.cell = options.cell;
    const cells = Math.ceil((options.half * 2) / options.cell);
    this.seaMaterial = waterMaterial(true);
    this.waves = new Mesh(grid(cells, options.cell, true), this.seaMaterial);
    this.waves.position.z = level;
    this.waves.frustumCulled = false;
    this.wavesHalf = options.half - options.cell * 2;
    this.holeHalf.value = this.wavesHalf;
    this.planeMaterial = waterMaterial(false, {
      center: this.holeCenter,
      half: this.holeHalf,
    });
    this.plane = new Mesh(grid(1, planeSize), this.planeMaterial);
    this.plane.position.z = level;
    this.plane.frustumCulled = false;
    nearParent.add(this.waves);
    farParent.add(this.plane);
  }

  /**
   * The shore map's red read back (the kart's sea surface, surfaceDrop); l'image aux
   * rivages des îles construites dessinés, null : aucune (l'image telle quelle)
   */
  private readShore(
    image: CanvasImageSource & { width: number }
  ): HTMLCanvasElement | null {
    const width = image.width;
    const height = (image as { height?: number }).height ?? 0;
    const canvas =
      typeof document === "undefined" ? null : document.createElement("canvas");
    const context = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !context || !width || !height) {
      return null;
    }
    canvas.width = width;
    canvas.height = height;
    context.drawImage(image, 0, 0);
    const rgba = context.getImageData(0, 0, width, height).data;
    const red = new Uint8Array(width * height);
    for (let k = 0; k < red.length; k++) {
      red[k] = rgba[k * 4];
    }
    this.shoreRed = red;
    this.shoreWidth = width;
    this.shoreHeight = height;
    if (this.patches.length === 0) {
      return null;
    }
    this.shoreImage = context;
    this.plainShore = new Uint8Array(red);
    this.patch(this.patches);
    return canvas;
  }

  /**
   * Ces côtes d'îles construites ont changé (une crique, une île de plus) : l'image des
   * vagues suit
   */
  reshore(patches: readonly ShorePatch[]) {
    const boxes = new Set(patches.map(({ box }) => box.join(" ")));
    this.patches = [
      ...this.patches.filter(({ box }) => !boxes.has(box.join(" "))),
      ...patches,
    ];
    if (this.shoreImage) {
      this.patch(patches);
      WATER_UNIFORMS.uShore.value.needsUpdate = true;
    }
  }

  /** Une île construite de moins : la mer d'avant dans cette boîte (celle de sa côte) */
  unshore(box: ShorePatch["box"]) {
    const key = box.join(" ");
    this.patches = this.patches.filter((one) => one.box.join(" ") !== key);
    if (this.shoreImage) {
      this.patch([{ box, distance: () => Infinity }]);
      WATER_UNIFORMS.uShore.value.needsUpdate = true;
    }
  }

  /**
   * Vue de très haut (l'accueil de l'archipel) : le plan du large partout, sans le trou
   * où passent les vagues, d'un seul bleu clair (design/roam-riders.pen)
   */
  set whole(whole: boolean) {
    this.holeHalf.value = whole ? 0 : this.wavesHalf;
    WATER_UNIFORMS.uDeepSea.value = whole ? 0 : 1;
  }

  /**
   * Les environs de ces îles construites refaits dans l'image : ce qu'elle disait
   * d'abord, puis chaque île qui y touche (la plus proche côte l'emporte)
   */
  private patch(patches: readonly ShorePatch[]) {
    const { shoreImage, shoreRed, plainShore, shoreWidth, shoreHeight } = this;
    for (const patch of patches) {
      const { left, top, width, height } = partBox(
        patch.box,
        shoreWidth,
        shoreHeight
      );
      const pixels = shoreImage.getImageData(left, top, width, height);
      const rgba = pixels.data;
      const texel = (k: number) =>
        (top + Math.floor(k / width)) * shoreWidth + left + (k % width);
      for (let k = 0; k < width * height; k++) {
        rgba[k * 4] = plainShore[texel(k)];
      }
      const part = { rgba, left, top, width, height };
      for (const one of this.patches) {
        patchShore(part, shoreWidth, shoreHeight, one);
      }
      shoreImage.putImageData(pixels, left, top);
      for (let k = 0; k < width * height; k++) {
        shoreRed[texel(k)] = rgba[k * 4];
      }
    }
  }

  /**
   * How far under the sea's level its surface is at a map point now (px, >= 0: its
   * waves' troughs, as drawn), 0 before the shore map has loaded
   */
  surfaceDrop(x: number, y: number): number {
    const c = WATER_UNIFORMS.uWaveCalm.value;
    const span = WAVE_CALM[1] - WAVE_CALM[0];
    const u = Math.min(
      1,
      Math.max(0, (Math.hypot(x - c.x, -y - c.y) - WAVE_CALM[0]) / span)
    );
    return this.waveDrop(x, y, c.z * (1 - u * u * (3 - 2 * u)));
  }

  /**
   * The sea's surface a floating kart rides at a map point now (px, the scene's
   * height): its whole waves, whatever is calmed; eased to 0 at the shore
   */
  rideHeight(x: number, y: number): number {
    const ease = Math.min(1, Math.max(0, this.shoreAt(x, y) / SURFACE_EASE));
    return this.level * ease - this.waveDrop(x, y, 0, this.rideTime);
  }

  /**
   * A physics tick (s): the ridden waves' own clock, as steady as the kart's moves (the
   * drawn one goes by frames: two ticks in one, none in the next, and a kart was thrown
   * up by crests that were not there); drawn slowly to the drawn waves' one
   */
  tick(dt: number) {
    const drawn = WATER_UNIFORMS.uWaterTime.value;
    this.rideTime += dt;
    const gap = drawn - this.rideTime;
    this.rideTime += Math.abs(gap) > RIDE_RESYNC ? gap : gap * 0.02;
  }

  /** The distance to the shore there (px, + in the water), 0 before its map's loaded */
  private shoreAt(x: number, y: number): number {
    const red = this.shoreRed;
    if (!red) {
      return 0;
    }
    const scale = WATER_UNIFORMS.uShoreScale.value;
    const offset = WATER_UNIFORMS.uShoreOffset.value;
    // (between its texels, as the shaders read it: by whole ones, each edge was a step
    // that threw the kart up as it came ashore)
    const w = this.shoreWidth;
    const h = this.shoreHeight;
    const u = Math.min(w - 1, Math.max(0, (x * scale.x + offset.x) * w - 0.5));
    const v = Math.min(h - 1, Math.max(0, (y * scale.y + offset.y) * h - 0.5));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const i1 = Math.min(w - 1, i + 1);
    const j1 = Math.min(h - 1, j + 1);
    const top = red[j * w + i] + (red[j * w + i1] - red[j * w + i]) * (u - i);
    const low =
      red[j1 * w + i] + (red[j1 * w + i1] - red[j1 * w + i]) * (u - i);
    return (
      (top + (low - top) * (v - j) - 128) * WATER_UNIFORMS.uShoreUnit.value
    );
  }

  private waveDrop(
    x: number,
    y: number,
    calm: number,
    time = WATER_UNIFORMS.uWaterTime.value
  ): number {
    return seaWaveDrop(
      x,
      y,
      this.shoreAt(x, y),
      time,
      SWELL_DIR[0],
      SWELL_DIR[1],
      HUB_WIND.uWindStrength.value,
      calm
    );
  }

  /**
   * The waves calmed around the kart at a map point, by `share` (0..1; 0: none):
   * every frame, out at sea
   */
  calm(x: number, y: number, share: number) {
    // (w : la part du style, gardée)
    const c = WATER_UNIFORMS.uWaveCalm.value;
    c.set(x, -y, share, c.w);
  }

  /**
   * Each frame, the camera at map (x, y), height z: in a passage under the sea (one
   * of its boxes, under its height: in the tube or looking into it from a portal),
   * the sea not drawn over the whole passage — its level cut through the tube where it
   * goes down under it (a white sheet across); elsewhere over the default box. Only a
   * uniform changed: no shader compiled
   */
  follow(x: number, y: number, z: number) {
    const passage = this.passages.find((p) =>
      p.parts.some(
        ([x0, y0, x1, y1, top]) =>
          x >= x0 && x <= x1 && y >= y0 && y <= y1 && z < top
      )
    );
    this.setDry(passage ? passage.box : (this.apart ?? this.dryBox));
  }

  /** The box the sea is not drawn over now (map px), null: none */
  dryNow(): readonly number[] | null {
    return this.dry;
  }

  private setDry(box: readonly number[] | null) {
    if (box === this.dry) {
      return;
    }
    this.dry = box;
    WATER_UNIFORMS.uWaterDry.value.set(
      box?.[0] ?? 0,
      box?.[1] ?? 0,
      box?.[2] ?? 0,
      box?.[3] ?? 0
    );
  }

  /** The water's clock set (the debug views: the same waves and foam each capture) */
  setTime(time: number) {
    WATER_UNIFORMS.uWaterTime.value = time;
  }

  /** Each frame: the time goes on, the sea follows the camera (world x, y) */
  update(dt: number, cameraX: number, cameraY: number) {
    WATER_UNIFORMS.uWaterTime.value += dt;
    // (the grid by whole cells: its points stay on the same places of the waves)
    const x = Math.round(cameraX / this.cell) * this.cell;
    const y = Math.round(cameraY / this.cell) * this.cell;
    this.waves.position.x = x;
    this.waves.position.y = y;
    this.holeCenter.set(x, y);
    this.plane.position.x = cameraX;
    this.plane.position.y = cameraY;
  }

  /** The near waves and the far plane (the debug's measures: hubDebug.perfSweep) */
  meshes(): Mesh[] {
    return [this.waves, this.plane];
  }

  dispose() {
    this.waves.removeFromParent();
    this.plane.removeFromParent();
    this.waves.geometry.dispose();
    this.plane.geometry.dispose();
    this.material.dispose();
    this.seaMaterial.dispose();
    this.planeMaterial.dispose();
    WATER_UNIFORMS.uShore.value?.dispose();
    WATER_UNIFORMS.uShore.value = null;
    WATER_UNIFORMS.uWaveCalm.value.set(0, 0, 0, 0);
  }
}
