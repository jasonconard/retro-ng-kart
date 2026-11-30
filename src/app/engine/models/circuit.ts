import { RacingLine } from "../ai/racing-line";
import { Checkpoint } from "./checkpoint";
import { Point } from "./point";
import { Item } from "./item";
import { Building } from "./building";
import { CircuitSprite } from "./circuitSprite";
import { MeshWrapper } from "./meshWrapper";
import { Lightmap } from "../world/lightmap";
import { Terrain } from "../world/terrain";

/** Weather of a circuit */
export interface CircuitWeather {
  type: "rain";
  /** 0..1, share of the drops falling */
  density: number;
  /**
   * 0..1, how fast the karts follow their direction (1: dry, at once): lower, the
   * ground is slippery (the traction stat helps)
   */
  grip: number;
}

/** The map's pixels of these colors are water: the karts fall in */
export interface CircuitWater {
  /** "#rrggbb" */
  colors: string[];
  /** Max difference per channel (0..255) */
  tolerance: number;
  /** Time (ms) before the kart is fished out and can go again */
  respawnDelay: number;
}

/** A sprite of the circuit giving light (a street lamp) */
export interface CircuitLightSource {
  /** Key of the sprite (circuit.sprites) */
  sprite: string;
  color: string;
  /** Map pixels lit around */
  radius: number;
  /** 0..1 */
  intensity: number;
  /** Position of the lamp's head in the sprite: sideways (sprite's x) and height */
  headX: number;
  headZ: number;
  /** Size of the glow around the head (world units) */
  glow: number;
  /** Color of the glow (additive: darker is fainter), default: the light's color */
  glowColor?: string;
}

/** Night: everything is dark (ambient) but around the lamps */
export interface CircuitLighting {
  /** 0..1 */
  ambient: number;
  ambientColor: string;
  lights: CircuitLightSource[];
  /** Light of the karts at least (0..1): always visible */
  minKartLight: number;
  /** Light of the background (sky and far city), 0..1 */
  skyLight: number;
}

/** Textures of the buildings' walls (2 texture pixels per map pixel) */
export interface BuildingFacade {
  /** Repeated on the whole wall */
  wall: string;
  /** Repeated along the bottom of the wall (shops) */
  ground?: string;
}

/**
 * The barriers drawn on the ground (the thin walls of the grounds) shown in relief:
 * boxes with the barrier's texture repeated (1 texture pixel per map pixel)
 */
export interface CircuitBarriers {
  texture: string;
  /** World units (a kart is about 8 high) */
  height: number;
  /** Light of the barriers at least (0..1): seen at night */
  minLight: number;
  /** [x, y, width, height] in map pixels */
  rects: [number, number, number, number][];
}

/**
 * Parts of the map raised (e.g. flower beds): boxes whose top shows the map itself and
 * whose sides stretch its edge pixels. They are walls in the grounds.
 */
export interface CircuitReliefs {
  /** World units (map pixels) */
  height: number;
  /**
   * Ground level the boxes stand on (their tops all `height` above it), default: the
   * highest ground under each box
   */
  base?: number;
  /** [x, y, width, height] in map pixels */
  rects: [number, number, number, number][];
}

export interface Circuit {
  id: string;
  name: string;
  width: number;
  height: number;
  map: string;
  normales: string;
  background: string;
  backgroundBottom: string;
  backgroundTop: string;
  background3d: MeshWrapper;
  bgColor: string;
  /** Music played in loop during the race */
  music?: string;
  musicVolume?: number;
  startPosition: Point;
  direction: number;
  mapGrounds: number[][];
  /** Computed once from the grounds and the checkpoints */
  racingLine?: RacingLine;
  three: MeshWrapper;
  checkpoints: Checkpoint[];
  items: Item[];
  sprites: Record<string, CircuitSprite>;
  buildings: Building[];
  weather?: CircuitWeather;
  water?: CircuitWater;
  /** Computed once from the map and the grounds: 1 = water, row by row */
  waterMap?: Uint8Array;
  lighting?: CircuitLighting;
  /** Computed once from the lighting */
  lightmap?: Lightmap;
  /** The map lit by the lightmap, computed once */
  litMap?: HTMLCanvasElement;
  facades?: Record<string, BuildingFacade>;
  barriers?: CircuitBarriers;
  reliefs?: CircuitReliefs;
  /** Relief: grey levels, 128 = ground level (the map's size) */
  heightmap?: string;
  /** World units for 127 grey levels */
  heightScale?: number;
  /** Computed once from the heightmap */
  terrain?: Terrain;
}
