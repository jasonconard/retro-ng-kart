import { RacingLine } from "../ai/racing-line";
import { Checkpoint } from "./checkpoint";
import { Point } from "./point";
import { Item } from "./item";
import { Building } from "./building";
import { CircuitSprite } from "./circuitSprite";
import { MeshWrapper } from "./meshWrapper";
import { Lightmap } from "../world/lightmap";
import { Terrain } from "../world/terrain";
import { LowPolyModel } from "../world/lowpoly";
import { CircuitVolcano } from "../world/volcano";
import { CircuitGenerator } from "../world/generator";
import { CircuitTrap } from "../traps/trap";
import { AntiGravitySection } from "../world/antigravity";

/** Weather of a circuit */
export interface CircuitWeather {
  /** Rain (drops, splashes) or snow (slow flakes drifting, no splash) */
  type: "rain" | "snow";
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
  /** 0..1: the glows flicker (failing lights), more often the higher */
  flicker?: number;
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
  /** The ambient under the shelters (tunnels: dark but for their lamps), × ambient */
  shelterAmbient?: number;
  /** Now and then the power fails: the screen goes dark a few blinks */
  flicker?: boolean;
}

/**
 * How a facade's textures fit the faces: "stretch" once per face (containers),
 * "tile" a whole number of times (warehouses, offices); see facadeRepeats
 */
export type FacadeFit = "stretch" | "tile";

/** Textures of the buildings' walls (2 texture pixels per map pixel) */
export interface BuildingFacade {
  /** Repeated on the whole wall */
  wall: string;
  /** Repeated along the bottom of the wall (shops), at its own pixel height */
  ground?: string;
  /** The whole short sides instead of wall and ground (container doors, gables) */
  end?: string;
  /** The top, its width along the building's longer side. None: a flat dark roof */
  roof?: string;
  /** None: the exact pixel size, the pattern cut anywhere (the former behavior) */
  fit?: FacadeFit;
  /** How the roof fits the top; none: tiled if fit is "tile", else stretched once */
  roofFit?: FacadeFit;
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

/**
 * A conveyor belt: a rectangle (map pixels) pushing the karts (pixels per tick); with
 * `boost`, (dx, dy) is only its way and it pushes by that share of each kart's top
 * speed (whatever the engine class: a kart going its way much faster, one going
 * against it held back)
 */
export interface CircuitConveyor {
  x: number;
  y: number;
  width: number;
  height: number;
  dx: number;
  dy: number;
  boost?: number;
  /** Arrows drawn over it, running its way (world/belts.ts); else painted in the map */
  arrows?: boolean;
}

/** A toxic puddle: the karts driving in are poisoned (blurred view, the AIs zigzag) */
export interface CircuitPoisonZone {
  x: number;
  y: number;
  radius: number;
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
  /**
   * The grounds' green channel is the grip there (255: dry; less: slippery, e.g. ice
   * patches), times the weather's
   */
  gripMap?: boolean;
  /** Computed once from the grounds (gripMap): the grip, 0..255, row by row */
  gripGrounds?: Uint8Array;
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
  /** Under a roof (tunnels): no rain there. [x, y, width, height] in map pixels */
  shelters?: [number, number, number, number][];
  conveyors?: CircuitConveyor[];
  poisonZones?: CircuitPoisonZone[];
  barriers?: CircuitBarriers;
  reliefs?: CircuitReliefs;
  /** Relief: grey levels, 128 = ground level (the map's size) */
  heightmap?: string;
  /** World units for 127 grey levels */
  heightScale?: number;
  /** The heightmap's green channel adds 1/256 of a grey level (high reliefs) */
  heightPrecise?: boolean;
  /** Map pixels between two points of the ground's mesh (default 4: a big low-poly
   * relief needs less) */
  terrainCell?: number;
  /** Computed once from the heightmap */
  terrain?: Terrain;
  /**
   * The ground's mesh from another heightmap (its cells: `meshCell`, default 4): the
   * physics reads `heightmap` (crisp cliffs, `terrainCell` 1), the mesh slopes down
   * inside the cliffs' walls
   */
  meshHeightmap?: string;
  meshCell?: number;
  /** Computed once from the meshHeightmap */
  meshTerrain?: Terrain;
  /** Low-poly props (palms, rocks, fences, a temple...) */
  models?: LowPolyModel[];
  /** A volcano: lava lake, smoke, eruptions throwing lava bombs on the track */
  volcano?: CircuitVolcano;
  /** An energy reactor in a shaft (alien ship): its core, rings and arcs, animated */
  generator?: CircuitGenerator;
  /** Traps on the track: lasers across it, crushers from the ceiling, electric plates */
  traps?: CircuitTrap[];
  /**
   * Its cliffs are ledges: a kart drives off them (it jumps), never up them (they stop
   * it as walls). Their grounds are just above a wall: the AIs' paths avoid them.
   */
  ledges?: boolean;
  /**
   * Its steep banks stop a kart climbing them, as ledges (a bank it sees rising before
   * it), and let it down them: no wall in its grounds there (a wall stopped it on a
   * brink too, with nothing in its way). The AIs' paths avoid them off the road only
   * (its road may be steep: a kicker's drop, a hairpin's banking)
   */
  banks?: boolean;
  /**
   * Anti-gravity sections: the road curls up into a banked wall there, or folds down a
   * wall past an edge (`kind: "fold"`: a façade); drawn only (the physics stays on the
   * flat map), the karts and the camera rolling or pitching with it
   */
  antiGravity?: AntiGravitySection[];
  /** An arena: where the karts start (the player first) */
  spawns?: (Point & { direction: number })[];
  /** An arena: its item boxes (else rows across the racing line) */
  itemSpots?: Point[];
  /** An arena: its floor (middle, radius where the karts drive) */
  arena?: { x: number; y: number; radius: number };
  /** An arena: two bases far apart (capture the flag) */
  bases?: Point[];
}
