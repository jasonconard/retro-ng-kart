import {
  BufferGeometry,
  Color,
  DoubleSide,
  BufferAttribute,
  LinearSRGBColorSpace,
  Mesh,
  Material,
  MeshBasicMaterial,
  Object3D,
} from "three";
import {
  ICE_PLAIN,
  hubMix,
  setHubGroundBiomes,
  withHubGround,
} from "./hub-ground";
import { FloatList } from "./float-list";
import { GLOW, litByHub } from "./hub-light";
import {
  earthColor,
  farRoadColor,
  lookAt,
  roadOffsets,
  roadProfile,
  ROAD_PLANKS,
} from "./hub-road-look";
import { RoadJunctions } from "./hub-junctions";
import { TUNNEL_MOUTH_REACH } from "./hub-tunnels";
import {
  CutAt,
  ShoreVertex,
  WATERLINE,
  clipShore,
  cutShare,
  lavaEdge,
} from "./hub-shore";
import {
  ATTR_BIOME,
  ATTR_BRIDGE,
  ATTR_LAVA,
  ATTR_PORTAL,
  ATTR_ROAD,
  ATTR_TUNNEL,
  ATTR_WATER,
  Island,
  NO_BIOME,
  Rgb,
  isDeck,
} from "./island";

/**
 * The island's ground in chunks of CHUNK cells around the kart, low-poly: flat facets
 * colored by biome and lit by the hour's sun and moon (as the props), coarser further away (the level
 * of detail by ring), with skirts hiding the cracks between two levels. The open sea
 * is not built: a plane under the island (HubService) shows it.
 */

/** Cells per chunk side (1024 map px with 16 px cells) */
export const CHUNK = 64;
/** The skirts go down this far under a chunk's edges (map px) */
const SKIRT = 60;
/**
 * ... over a tunnel's tube (ATTR_TUNNEL): no lower than this, the rock over it at
 * least 60 px thick (Gorge rouage's mine: a chunk's edge crosses its air shaft's
 * gallery, its skirt hung in it under the roof)
 */
export const TUNNEL_SKIRT = 20;
/**
 * The roads near the kart are smooth ribbons laid on the ground (their cells drawn as
 * the biome under them), far away the cells are painted: the levels of detail up to
 * this step get ribbons
 */
const RIBBON_MAX_STEP = 2;
/** A ribbon: half its width, its dark edges' width, its height above the ground (px) */
const ROAD_HALF = 26;
const ROAD_EDGE = 4;
const ROAD_LIFT = 1.2;
/**
 * A dirt trail's ribbon: its edges' width, a little lower than the roads' (a road
 * drawn over a trail starting under it), its colour when the island has none
 */
const TRAIL_EDGE = 3;
const TRAIL_LIFT = 0.9;
const TRAIL_COLOR: Rgb = [150, 112, 74];
/** Les routes à revêtement : un écart de hauteur chacune (px), pour le tri en Z */
const LIFT_STEPS = 7;
const LIFT_STEP = 0.05;
/** Le fondu de la terre d'un biome à l'autre : tant de points de part et d'autre */
const EARTH_BLEND = 6;
/**
 * The road under a great hall's roof (island.json `halls`: the robot factory's track,
 * seen all along its race): lighter than the island's, the hall lit only by its
 * skylights (the colour of its ribbons' vertices: no material of its own)
 */
const HALL_ROAD_LIFT = 1.3;
/** ...and its floor off the track (its biome's colour, linear: about the same lift) */
const HALL_FLOOR_LIFT = 1.15;
/**
 * The ground of a pit dug under a roof (island.json `pits`: the toxic lab's underground,
 * tools/hub/toxic_lab.py), the other way round: a dark green-grey concrete for its
 * floor, a little lighter for its track (sRGB; its vertices' colour: no material of
 * its own), even by day the underground of a survival horror
 */
const PIT_FLOOR: Rgb = [38, 46, 41];
const PIT_ROAD: Rgb = [54, 60, 57];
/**
 * A junction's disc (hub-junctions.ts): this much above the ribbons (px), its rings'
 * segments, its rings (shares of its radius: about a cell apart, on the ground)
 */
const JUNCTION_LIFT = 0.5;
const JUNCTION_SEGMENTS = 20;
const JUNCTION_RINGS = [0.3, 0.55, 0.8, 1];
/**
 * A ribbon's point across, on the ground (a level row floated over it downhill, on a
 * slope across the road): raised as much as the ground bulges over the straight line
 * between two points, sampled at these shares of the way
 */
const RIBBON_BULGE = [0.25, 0.5, 0.75];
/** The roads' points every this many map px */
const ROAD_SAMPLE = 12;
/**
 * No limit across a ribbon (`turnLimits`) between two rows turning less than this (the
 * sine of their angle: a turn's centre thousands of px away) or less than its square
 * root apart (px: a road's last point on its last sample)
 */
const TURN_MIN = 1e-6;
/** A river's or lake's points: their distance to the shore is searched this far (cells) */
const SHORE_REACH = 4;
/** The coarsest facets (cells): a chunk's points read this far past its sides */
const CHUNK_MARGIN_STEP = 8;
/**
 * A bank lower than this above its river or lake (px) stays natural ground (no rock on
 * its steep cut facets: `hubBank`); never in the city: its quays' walls (quays.py) cut
 * steep down to the water, its rock grey concrete
 */
const BANK_CLIFF = 20;
/**
 * Un point d'eau à son rivage (l'attribut `hubShore` des facettes d'eau) : sa distance
 * à la ligne d'eau (px), 1 si un rivage est à portée, 1 dans un bassin de port
 */
type Shore = [number, number, number];
const SHORE_STRIDE = 3;
/** Un bassin de port : l'eau de la ville au moins à tant de px d'une grande rivière */
const PORT_RIVER_CLEAR = 240;

/** Un point (map px) à moins de `clear` px d'une des polylignes des rivières */
export function nearRiver(
  rivers: readonly (readonly (readonly [number, number])[])[],
  x: number,
  y: number,
  clear: number
): boolean {
  const c2 = clear * clear;
  for (const river of rivers) {
    for (let k = 1; k < river.length; k++) {
      const [ax, ay] = river[k - 1];
      const [bx, by] = river[k];
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy;
      const t =
        l2 > 0
          ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l2))
          : 0;
      const ex = ax + dx * t - x;
      const ey = ay + dy * t - y;
      if (ex * ex + ey * ey < c2) {
        return true;
      }
    }
  }
  return false;
}

/** The water under a bridge's deck: its level searched this far around (cells) */
const DECK_REACH = 6;
/**
 * The joins between two biomes blend over a band this wide on each side (cells): a
 * vertex's share of each biome counted in a disc of this radius (hub-ground.ts hubMix;
 * at least a point away at the coarse levels of detail)
 */
const MIX_REACH = 3;

type Xyz = [number, number, number];

/**
 * A chunk's facets across and down at a level of detail: CHUNK cells a side, fewer on
 * the map's last column and last row, each axis on its own (the chunks tile the map
 * from its first point to its last, no gap between two of them)
 */
export function chunkSpans(
  info: { cols: number; rows: number },
  cx: number,
  cy: number,
  step: number
): [number, number] {
  return [
    Math.ceil(Math.min(CHUNK, info.cols - 1 - cx * CHUNK) / step),
    Math.ceil(Math.min(CHUNK, info.rows - 1 - cy * CHUNK) / step),
  ];
}

interface Chunk {
  cx: number;
  cy: number;
  step: number;
  mesh: Mesh;
}

/** A road sampled every ROAD_SAMPLE px: positions and unit directions */
interface RoadSamples {
  /** Half the ribbon's width (map px) */
  half: number;
  /** A dirt trail (its own colour, no bridge) */
  trail: boolean;
  /**
   * Each point: in a stretch through the town (1: the city's avenue painted there, no
   * ribbon between two such points)
   */
  town: Uint8Array;
  /** Chaque point : son revêtement (hub-road-look.ts ; 0 : une piste), sa distance */
  look: Float64Array;
  along: Float64Array;
  x: Float64Array;
  y: Float64Array;
  dx: Float64Array;
  dy: Float64Array;
  /**
   * Each point: how far across the ribbon's points may stand on either side (px along
   * its normal, `lo` <= 0 <= `hi`), no further than the centre of a tight turn
   * (`turnLimits`)
   */
  lo: Float64Array;
  hi: Float64Array;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * A facet's flat attributes (its biome, painted or not: flat varyings) made the same
 * at its three vertices, its last one's: the one a WebGL flat varying reads (its
 * provoking vertex), so nothing changes there; WebGPU reads the first one, and a
 * facet across two biomes would take the other one there (its weather, its look).
 * The geometry's triangles one after the other (not indexed). In place
 */
export function flatFacets(values: number[]): number[] {
  for (let k = 0; k + 2 < values.length; k += 3) {
    values[k] = values[k + 1] = values[k + 2];
  }
  return values;
}

export class Chunks {
  private readonly chunks = new Map<number, Chunk>();
  /** The chunk being built, slice by slice (`building`) */
  private job: {
    cx: number;
    cy: number;
    step: number;
    slices: Generator<void, Mesh, void>;
  } | null = null;
  /** Les morceaux dont le sol a changé (`redo`), à refaire ensemble */
  private readonly stale = new Set<number>();
  /** Ceux déjà refaits : montrés d'un coup avec le dernier (jamais une fente entre eux) */
  private readonly redone = new Map<number, Chunk>();
  private readonly material = litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    withHubGround("terrain")
  );
  private readonly colors: Rgb[];
  /** Each vertex's biome (the weather's ground), filled with the positions */
  /** The chunk being built: its positions and colors (kept: float-list.ts) */
  private readonly positions = new FloatList(65_536);
  private readonly vertexColors = new FloatList(65_536);
  /** Its ribbons' (built while the chunk's are in use) */
  private readonly ribbonPositions = new FloatList();
  private readonly ribbonColors = new FloatList();
  /** `hubRoad` de chaque point : en travers, le long (px), revêtement, demi-largeur */
  private readonly ribbonRoad = new FloatList();
  private readonly vertexBiomes = new FloatList();
  /** Each vertex: painted (road, bridge, ice: 1) or natural ground (0) */
  private readonly vertexPlain = new FloatList();
  /** Each vertex: a low bank by a river or lake (1: no rock) or not (0) */
  private readonly vertexBank = new FloatList();
  /** Each vertex: its facet's second biome and its share around (hub-ground.ts hubMix) */
  private readonly vertexMix = new FloatList();
  /**
   * The chunk being built: per point, how many of the points around it (MIX_REACH) are
   * of each natural biome (biomes.length per point)
   */
  private mixCounts = new Uint8Array(0);
  private readonly road: Rgb;
  private readonly hallRoad: Rgb;
  private readonly pitFloor: Rgb;
  private readonly pitRoad: Rgb;
  private readonly trail: Rgb;
  private readonly bridge: Rgb;
  private readonly lava: Rgb;
  private readonly water: Rgb;
  private readonly ice: Rgb;
  private readonly snowBiome: number;
  /** The city's biome: its streets' decal draws its crossings (no disc there) */
  private readonly cityBiome: number;
  private readonly roadSamples: RoadSamples[];
  /** La terre d'un chemin dans chaque biome (hub-road-look.ts) */
  private readonly earths: Rgb[];
  /** Where the roads meet: their rims left out on each other, a disc at each */
  private readonly junctions: RoadJunctions;
  private readonly ribbonMaterial = litByHub(
    new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    }),
    withHubGround("road")
  );
  /** The rivers' and lakes' facets (HubWater's material: set before building) */
  waterMaterial: Material | null = null;
  /** The chunk being built: its water facets */
  private readonly waterPositions = new FloatList();
  /** Their distance to the shore (px) and its weight (1; 0: the shore map's) */
  private readonly waterShore = new FloatList();
  /** The chunk being built paints its road cells (no ribbon) */
  private paintRoads = true;
  private readonly color = new Color();
  private readonly chunkCols: number;
  private readonly chunkRows: number;

  constructor(
    private readonly island: Island,
    private readonly parent: Object3D,
    /** Chunks drawn around the kart's one (by ring) */
    private radius: number,
    /** Rings of the finest detail, the building time per frame (ms): the profile */
    private readonly fineRings = 1,
    private readonly buildBudget = 6
  ) {
    const info = island.info;
    this.chunkCols = Math.ceil((info.cols - 1) / CHUNK);
    this.chunkRows = Math.ceil((info.rows - 1) / CHUNK);
    // (the island's colors as the textures: written as they are)
    this.colors = info.biomes.map((biome) => this.linear(biome.color));
    this.road = this.linear(info.roadColor);
    this.hallRoad = this.linear(
      info.roadColor.map((c) => Math.min(255, c * HALL_ROAD_LIFT)) as Rgb
    );
    this.pitFloor = this.linear(PIT_FLOOR);
    this.pitRoad = this.linear(PIT_ROAD);
    this.trail = this.linear(info.trailColor ?? TRAIL_COLOR);
    this.bridge = this.linear(info.bridgeColor);
    this.lava = this.linear(info.lavaColor);
    this.water = this.linear(info.waterColor);
    this.ice = this.linear(info.iceColor);
    this.snowBiome = info.biomes.findIndex((biome) => biome.id === "snow");
    this.cityBiome = info.biomes.findIndex((biome) => biome.id === "city");
    this.roadSamples = info.roads.map((road, k) =>
      Chunks.sampleRoad(
        road,
        info.roadHalves?.[k] ?? ROAD_HALF,
        info.roadStyles?.[k] === "trail",
        info.roadTown?.[k] ?? [],
        info.roadSurfaces?.[k] ?? null
      )
    );
    this.earths = info.biomes.map((biome) => this.linear(earthColor(biome.id)));
    this.junctions = new RoadJunctions(this.roadSamples);
    setHubGroundBiomes(info.biomes);
    const size = CHUNK * info.cell;
    const reach = TUNNEL_MOUTH_REACH;
    for (const tunnel of info.tunnels ?? []) {
      // (a mine's gallery: its shut ends are in the rock, no portal)
      const ends = [tunnel.a, tunnel.b].filter((_, k) => !tunnel.shut?.[k]);
      for (const [x, y] of ends) {
        for (const dy of [-reach, reach]) {
          for (const dx of [-reach, reach]) {
            this.portalChunks.add(
              Math.floor((y + dy) / size) * 4096 + Math.floor((x + dx) / size)
            );
          }
        }
      }
    }
  }

  /** Under a great hall's roof (island.json `halls`) */
  /**
   * The lava's colour at the cell (i, j): its tint where a box of island.json's
   * lavaTints holds it (the toxic lab's poison: tools/hub/toxic_lab.py), the lava's
   * otherwise
   */
  private lavaAt(i: number, j: number): Rgb {
    const cell = this.island.info.cell;
    const x = i * cell;
    const y = j * cell;
    for (const [k, tint] of (this.island.info.lavaTints ?? []).entries()) {
      if (
        x >= tint.x &&
        x <= tint.x + tint.width &&
        y >= tint.y &&
        y <= tint.y + tint.height
      ) {
        this.lavaTints[k] ??= this.linear(tint.color);
        return this.lavaTints[k];
      }
    }
    return this.lava;
  }

  private readonly lavaTints: Rgb[] = [];

  /** In a pit dug under a roof (island.json `pits`: the toxic lab's underground) */
  private inPit(x: number, y: number): boolean {
    for (const [x0, y0, x1, y1] of this.island.info.pits ?? []) {
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
        return true;
      }
    }
    return false;
  }

  /**
   * The floor off the track under a great hall's roof: its biome's colour lifted as
   * its road (HALL_ROAD_LIFT), painted plain (no weather's wet ground under a roof:
   * it stayed dark seen low, the factory's, 2026-12-22)
   */
  private hallFloor(biome: number): Rgb {
    return (this.hallFloors[biome] ??= this.colors[biome].map((c) =>
      Math.min(1, c * HALL_FLOOR_LIFT)
    ) as Rgb);
  }

  private readonly hallFloors: Rgb[] = [];

  /** Under a hall's roof, not in a cave (the mine's: its rock floor kept dark) */
  private hallFloorAt(x: number, y: number): boolean {
    return (
      this.underHall(x, y) &&
      !(this.island.info.caves ?? []).some(
        ([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1
      )
    );
  }

  private underHall(x: number, y: number): boolean {
    for (const [x0, y0, x1, y1] of this.island.info.halls ?? []) {
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
        return true;
      }
    }
    return false;
  }

  private linear(rgb: Rgb): Rgb {
    this.color.setRGB(
      rgb[0] / 255,
      rgb[1] / 255,
      rgb[2] / 255,
      LinearSRGBColorSpace
    );
    return [this.color.r, this.color.g, this.color.b];
  }

  /**
   * The chunks holding a tunnel's portal (their keys): always at the finest level of
   * detail. Only there are the facets of the portal's strip left out (ATTR_PORTAL,
   * finer than a coarse facet): coarser, a facet from the approach up to the slope
   * over the portal's face filled its mouth, seen from afar.
   */
  private readonly portalChunks = new Set<number>();

  /** The level of detail of a chunk this many rings away: its facets' size (cells) */
  stepAt(ring: number): number {
    const fine = this.fineRings;
    if (ring <= fine) {
      return 1;
    }
    if (ring === fine + 1) {
      return 2;
    }
    return ring <= fine + 3 ? 4 : 8;
  }

  private wanted: { cx: number; cy: number; ring: number }[] = [];
  private wantedFrom = { pcx: Number.NaN, pcy: 0, radius: 0 };

  /** Les morceaux à portée, la même liste tant que le kart reste dans le sien */
  private wantedAround(
    pcx: number,
    pcy: number
  ): { cx: number; cy: number; ring: number }[] {
    const from = this.wantedFrom;
    if (from.pcx === pcx && from.pcy === pcy && from.radius === this.radius) {
      return this.wanted;
    }
    this.wantedFrom = { pcx, pcy, radius: this.radius };
    const wanted: { cx: number; cy: number; ring: number }[] = [];
    for (let cy = pcy - this.radius; cy <= pcy + this.radius; cy++) {
      for (let cx = pcx - this.radius; cx <= pcx + this.radius; cx++) {
        if (cx < 0 || cy < 0 || cx >= this.chunkCols || cy >= this.chunkRows) {
          continue;
        }
        wanted.push({
          cx,
          cy,
          ring: Math.max(Math.abs(cx - pcx), Math.abs(cy - pcy)),
        });
      }
    }
    this.wanted = wanted;
    return wanted;
  }

  /**
   * Builds, rebuilds or drops the chunks around the kart (map px), working at most
   * `budget` ms (the profile's by default; more right after a teleport)
   */
  update(x: number, y: number, budget = this.buildBudget) {
    const size = CHUNK * this.island.info.cell;
    const pcx = Math.floor(x / size);
    const pcy = Math.floor(y / size);
    const wanted = this.wantedAround(pcx, pcy);
    // Drop the chunks out of reach (one ring kept: no rebuilding on the edge)
    for (const [key, chunk] of this.chunks) {
      const ring = Math.max(Math.abs(chunk.cx - pcx), Math.abs(chunk.cy - pcy));
      if (ring > this.radius + 1) {
        this.dispose(chunk);
        this.chunks.delete(key);
      }
    }
    // Build the missing ones first (a hole shows, a coarser chunk hardly), then the
    // wrong-detail ones, the nearest first. A chunk is built in slices within the
    // budget, going on at the next frame: a fast kart (200cc, boosted) crossing into a
    // chunk asks for a row of finer ones at once, a fine one costing more than a frame
    // on a slow computer; spread, no frame stalls.
    const built = (cx: number, cy: number) =>
      this.chunks.has(cy * 4096 + cx) ? 1 : 0;
    wanted.sort(
      (a, b) => built(a.cx, a.cy) - built(b.cx, b.cy) || a.ring - b.ring
    );
    const start = performance.now();
    if (this.stale.size > 0 && !this.redoing(wanted, start, budget)) {
      return;
    }
    // (at least a slice a call, however short the budget)
    let worked = false;
    const job = this.job;
    if (job) {
      // (gone out of reach or wanted at another level: dropped)
      const still = wanted.some(
        (w) =>
          w.cx === job.cx && w.cy === job.cy && this.stepFor(w) === job.step
      );
      if (still && !this.advance(start, budget)) {
        return;
      }
      worked = still;
      this.job = null;
    }
    for (const want of wanted) {
      if (worked && performance.now() - start > budget) {
        return;
      }
      const { cx, cy } = want;
      const step = this.stepFor(want);
      if (
        this.chunks.get(cy * 4096 + cx)?.step === step ||
        !this.regionReady(cx, cy)
      ) {
        continue;
      }
      this.job = { cx, cy, step, slices: this.building(cx, cy, step) };
      if (!this.advance(start, budget)) {
        return;
      }
      worked = true;
      this.job = null;
    }
  }

  /**
   * Le sol de cette boîte (px de la carte) a changé (une île construite) : ses morceaux
   * montrés sont refaits, l'ancien dessin gardé jusqu'à ce que tous soient prêts
   */
  redo([x0, y0, x1, y1]: readonly [number, number, number, number]) {
    const size = CHUNK * this.island.info.cell;
    // (celui en cours lisait peut-être l'ancien sol)
    this.job = null;
    this.dropRedone();
    for (const [key, { cx, cy }] of this.chunks) {
      if (
        cx * size < x1 &&
        (cx + 1) * size > x0 &&
        cy * size < y1 &&
        (cy + 1) * size > y0
      ) {
        this.stale.add(key);
      }
    }
  }

  /** Des morceaux attendent encore d'être refaits */
  get busy(): boolean {
    return this.stale.size > 0;
  }

  /** Les morceaux changés refaits, puis montrés ensemble ; false : pas encore */
  private redoing(
    wanted: readonly { cx: number; cy: number; ring: number }[],
    start: number,
    budget: number
  ): boolean {
    for (const key of this.stale) {
      const want = wanted.find((w) => w.cy * 4096 + w.cx === key);
      if (!want || !this.chunks.has(key)) {
        // (plus à portée : il reviendra à neuf)
        this.stale.delete(key);
        this.forget(key);
        const spare = this.redone.get(key);
        if (spare) {
          this.dispose(spare);
          this.redone.delete(key);
        }
        continue;
      }
      if (this.redone.has(key)) {
        continue;
      }
      const { cx, cy } = want;
      const step = this.stepFor(want);
      if (this.job?.cx !== cx || this.job.cy !== cy || this.job.step !== step) {
        this.job = { cx, cy, step, slices: this.building(cx, cy, step) };
      }
      const mesh = this.slice(start, budget);
      if (!mesh) {
        return false;
      }
      this.job = null;
      this.redone.set(key, { cx, cy, step, mesh });
      if (performance.now() - start > budget) {
        break;
      }
    }
    if (this.redone.size < this.stale.size) {
      return false;
    }
    for (const { cx, cy, step, mesh } of this.redone.values()) {
      this.install(cx, cy, step, mesh);
    }
    this.redone.clear();
    this.stale.clear();
    return true;
  }

  /** Un morceau hors de portée : le sien, montré, avec */
  private forget(key: number) {
    const chunk = this.chunks.get(key);
    if (chunk) {
      this.dispose(chunk);
      this.chunks.delete(key);
    }
  }

  private dropRedone() {
    for (const chunk of this.redone.values()) {
      this.dispose(chunk);
    }
    this.redone.clear();
  }

  /**
   * The chunk under way built on, slice by slice, until done (shown: true) or the
   * budget spent since `start` (false: on at the next frame)
   */
  private advance(start: number, budget: number): boolean {
    const { cx, cy, step } = this.job!;
    const mesh = this.slice(start, budget);
    if (!mesh) {
      return false;
    }
    this.install(cx, cy, step, mesh);
    return true;
  }

  /** Le morceau en cours, avancé ; null : à continuer à l'image suivante */
  private slice(start: number, budget: number): Mesh | null {
    const { slices } = this.job!;
    let next = slices.next();
    while (!next.done) {
      if (performance.now() - start > budget) {
        return null;
      }
      next = slices.next();
    }
    return next.value;
  }

  /** A chunk's level of detail (the portals' chunks always the finest) */
  private stepFor(want: { cx: number; cy: number; ring: number }): number {
    return this.portalChunks.has(want.cy * 4096 + want.cx)
      ? 1
      : this.stepAt(want.ring);
  }

  /**
   * Told of each chunk built and shown (the hub prepares it for the discoveries'
   * mirror meanwhile: else all those new since its last image prepared at once)
   */
  installed: ((mesh: Mesh) => void) | null = null;

  /** A chunk built: shown, in place of its other level of detail if any */
  private install(cx: number, cy: number, step: number, mesh: Mesh) {
    const key = cy * 4096 + cx;
    const current = this.chunks.get(key);
    if (current) {
      this.dispose(current);
    }
    this.parent.add(mesh);
    this.chunks.set(key, { cx, cy, step, mesh });
    this.installed?.(mesh);
  }

  /**
   * The chunk's points are loaded (asks for them otherwise): its own region's and its
   * neighbours' it reads too. A chunk on a region's side has its last row or column
   * of points in the next region (the shared point i = rx * region is located there),
   * and its margin (the shore's distances, a coarse facet's inland water) further: built
   * before that region came, its side read as the sea at height 0, a cut down the
   * region's side kept until the chunk's level of detail changed (x = 12 288).
   */
  private regionReady(cx: number, cy: number): boolean {
    const { region, regionCols, regionRows } = this.island.info;
    const margin = SHORE_REACH + 2 * CHUNK_MARGIN_STEP;
    const rx0 = Math.max(0, Math.floor((cx * CHUNK - margin) / region));
    const ry0 = Math.max(0, Math.floor((cy * CHUNK - margin) / region));
    const rx1 = Math.min(
      regionCols - 1,
      Math.floor(((cx + 1) * CHUNK + margin) / region)
    );
    const ry1 = Math.min(
      regionRows - 1,
      Math.floor(((cy + 1) * CHUNK + margin) / region)
    );
    let ready = true;
    for (let ry = ry0; ry <= ry1; ry++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        if (!this.island.region(rx, ry)) {
          this.island.ensureRegion(rx, ry);
          ready = false;
        }
      }
    }
    return ready;
  }

  /** How far from the kart chunks are drawn or kept (map px): their regions needed */
  /** The chunks' meshes shown now (the debug's measures: hubDebug.perfSweep) */
  meshes(): Mesh[] {
    return [...this.chunks.values()].map((chunk) => chunk.mesh);
  }

  reach(): number {
    return (this.radius + 1) * CHUNK * this.island.info.cell;
  }

  setRadius(radius: number) {
    this.radius = radius;
  }

  /** All the chunks around the kart are built at their level of detail */
  ready(x: number, y: number): boolean {
    const size = CHUNK * this.island.info.cell;
    const key = Math.floor(y / size) * 4096 + Math.floor(x / size);
    return this.chunks.has(key);
  }

  dispose(chunk?: Chunk) {
    if (chunk) {
      for (const child of chunk.mesh.children) {
        (child as Mesh).geometry.dispose();
      }
      chunk.mesh.geometry.dispose();
      chunk.mesh.removeFromParent();
      return;
    }
    for (const c of this.chunks.values()) {
      this.dispose(c);
    }
    this.chunks.clear();
    this.dropRedone();
    this.stale.clear();
    this.job = null;
    this.material.dispose();
    this.ribbonMaterial.dispose();
  }

  /**
   * One small triangle of each of the ground's meshes (the terrain, a road's ribbon,
   * the water), at (x, y) (map px), their geometries' attributes those of the chunks:
   * added to the scene for the loading's compile, then taken away — a start where
   * no chunk near has a road (the prelude's basin) has the ribbons' pipelines ready
   * all the same, none made at once when the first road comes near (the iPad rule)
   */
  samples(x: number, y: number, h: number): Mesh[] {
    const tri = (attributes: Record<string, number>) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute(
        "position",
        new BufferAttribute(
          new Float32Array([x, -y, h, x + 1, -y, h, x, -y - 1, h]),
          3
        )
      );
      for (const [name, size] of Object.entries(attributes)) {
        geometry.setAttribute(
          name,
          new BufferAttribute(new Float32Array(3 * size), size)
        );
      }
      geometry.computeBoundingSphere();
      return geometry;
    };
    const meshes: Mesh[] = [
      new Mesh(
        tri({ color: 3, hubBiome: 1, hubPlain: 1, hubBank: 1, hubMix: 1 }),
        this.material
      ),
      new Mesh(tri({ color: 3, hubBiome: 1, hubRoad: 4 }), this.ribbonMaterial),
    ];
    if (this.waterMaterial) {
      meshes.push(
        new Mesh(tri({ hubShore: SHORE_STRIDE }), this.waterMaterial)
      );
    }
    return meshes;
  }

  // ---- Building a chunk ----

  /**
   * Builds a chunk in slices (a row of its points or facets, a road's ribbon): the
   * generator yields between them, `update` going on within its budget (a frame) or at
   * the next frame; its mesh returned at the end
   */
  private *building(
    cx: number,
    cy: number,
    step: number
  ): Generator<void, Mesh, void> {
    const island = this.island;
    const info = island.info;
    const cell = info.cell;
    const i0 = cx * CHUNK;
    const j0 = cy * CHUNK;
    // The chunk's facets across and down: each axis cut at the map's own last point
    // (one count for both left the last column's chunks a row short, the map's
    // cols - 1 not a multiple of CHUNK: a 16 px trench along their south side, seen
    // on the east coast at y = 9 216), see `chunkSpans`
    const [spanX, spanY] = chunkSpans(info, cx, cy, step);
    const span = Math.max(spanX, spanY);
    // The chunk's points (heights in map px, attributes), (span + 1)²
    const side = span + 1;
    const hs = new Float32Array(side * side);
    const as = new Uint16Array(side * side);
    const len = step * cell;
    // (with a margin: a water point's distance to the shore looks beyond the chunk)
    const reach = Math.max(2, Math.ceil(SHORE_REACH / step));
    const ext = side + 2 * reach;
    const es = new Uint16Array(ext * ext);
    // (the smooth shore: where the shore's facets are cut)
    const ss = new Float32Array(side * side);
    this.shoreGrid = ss;
    for (let b = -reach; b < side + reach; b++) {
      for (let a = -reach; a < side + reach; a++) {
        const inside = a >= 0 && b >= 0 && a < side && b < side;
        const [h, t] = this.sample(i0 + a * step, j0 + b * step, step);
        es[(b + reach) * ext + a + reach] = t;
        if (inside) {
          hs[b * side + a] = h;
          as[b * side + a] = t;
          ss[b * side + a] = island.pointShore(i0 + a * step, j0 + b * step);
        }
      }
      yield;
    }
    const shore = this.shoreDistances(as, es, side, reach, len);
    this.markPorts(shore, as, side, i0, j0, step);
    this.countBiomes(es, side, reach, step);
    this.lavaGrid = lavaEdge(es, side, reach, ATTR_LAVA);
    // (the lists kept from one chunk to the next: float-list.ts)
    const positions = this.positions;
    const colors = this.vertexColors;
    positions.clear();
    colors.clear();
    this.vertexBiomes.clear();
    this.vertexPlain.clear();
    this.vertexBank.clear();
    this.vertexMix.clear();
    this.waterPositions.clear();
    this.waterShore.clear();
    this.paintRoads = step > RIBBON_MAX_STEP;
    const tri = (
      a0: number,
      b0: number,
      a1: number,
      b1: number,
      a2: number,
      b2: number
    ) => {
      const k = [b0 * side + a0, b1 * side + a1, b2 * side + a2];
      const attrs = [as[k[0]], as[k[1]], as[k[2]]];
      // A tunnel portal's strip: left out (its model hides the gap)
      if (attrs.every((t) => (t & ATTR_PORTAL) !== 0)) {
        return;
      }
      const wet = attrs.map((t) => (t & ATTR_WATER) !== 0);
      const wetCount = (wet[0] ? 1 : 0) + (wet[1] ? 1 : 0) + (wet[2] ? 1 : 0);
      // The open sea: drawn by the waves' grid and the plane under the island
      if (
        wetCount === 3 &&
        attrs.every((t) => (t & ATTR_BIOME) === 0) &&
        hs[k[0]] <= 0 &&
        hs[k[1]] <= 0 &&
        hs[k[2]] <= 0
      ) {
        return;
      }
      const p: Xyz[] = [
        [a0 * len, -b0 * len, hs[k[0]]],
        [a1 * len, -b1 * len, hs[k[1]]],
        [a2 * len, -b2 * len, hs[k[2]]],
      ];
      const i = i0 + a0 * step;
      const j = j0 + b0 * step;
      const hot = attrs.map((t) => (t & ATTR_LAVA) !== 0);
      const hotCount = (hot[0] ? 1 : 0) + (hot[1] ? 1 : 0) + (hot[2] ? 1 : 0);
      if (wetCount === 1 || wetCount === 2) {
        this.pushShore(positions, colors, p, attrs, wet, i, j, k, shore);
      } else if (wetCount === 0 && (hotCount === 1 || hotCount === 2)) {
        this.pushLavaEdge(positions, colors, p, attrs, hot, i, j, k);
      } else {
        this.pushTri(positions, colors, p, attrs, i, j, k, shore);
      }
    };
    for (let b = 0; b < spanY; b++) {
      for (let a = 0; a < spanX; a++) {
        // (the diagonal from (i, j) to (i + 1, j + 1): as Island.heightAt)
        tri(a, b, a + 1, b, a + 1, b + 1);
        tri(a, b, a + 1, b + 1, a, b + 1);
      }
      yield;
    }
    this.skirts(positions, colors, hs, as, side, spanX, spanY, len, shore);

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions.copy(), 3));
    geometry.setAttribute("color", new BufferAttribute(colors.copy(), 3));
    geometry.setAttribute(
      "hubBiome",
      new BufferAttribute(this.vertexBiomes.flatFacets().copy(), 1)
    );
    geometry.setAttribute(
      "hubPlain",
      new BufferAttribute(this.vertexPlain.flatFacets().copy(), 1)
    );
    geometry.setAttribute(
      "hubBank",
      new BufferAttribute(this.vertexBank.copy(), 1)
    );
    geometry.setAttribute(
      "hubMix",
      new BufferAttribute(this.vertexMix.copy(), 1)
    );
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, this.material);
    // (a local origin: float32 vertices stay precise far from the map's corner)
    mesh.position.set(i0 * cell, -j0 * cell, 0);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    if (this.waterPositions.length > 0 && this.waterMaterial) {
      const water = new BufferGeometry();
      water.setAttribute(
        "position",
        new BufferAttribute(this.waterPositions.copy(), 3)
      );
      water.setAttribute(
        "hubShore",
        new BufferAttribute(this.waterShore.copy(), SHORE_STRIDE)
      );
      water.computeBoundingSphere();
      mesh.add(new Mesh(water, this.waterMaterial));
    }
    if (!this.paintRoads) {
      yield;
      const ribbons = yield* this.ribbons(i0 * cell, j0 * cell, CHUNK * cell);
      if (ribbons) {
        mesh.add(ribbons);
      }
    }
    return mesh;
  }

  // ---- The roads' ribbons ----

  private static sampleRoad(
    road: [number, number][],
    half: number,
    trail = false,
    town: [number, number][] = [],
    surface: [number, number][] | null = null
  ): RoadSamples {
    const xs: number[] = [];
    const ys: number[] = [];
    // (each point's distance along the road)
    const along: number[] = [];
    let carry = 0;
    let done = 0;
    for (let k = 0; k < road.length - 1; k++) {
      const [ax, ay] = road[k];
      const [bx, by] = road[k + 1];
      const length = Math.hypot(bx - ax, by - ay);
      let d = carry;
      while (d < length) {
        xs.push(ax + ((bx - ax) * d) / length);
        ys.push(ay + ((by - ay) * d) / length);
        along.push(done + d);
        d += ROAD_SAMPLE;
      }
      carry = d - length;
      done += length;
    }
    const last = road.at(-1);
    xs.push(last[0]);
    ys.push(last[1]);
    along.push(done);
    const n = xs.length;
    const samples: RoadSamples = {
      half,
      trail,
      town: Uint8Array.from(along, (d) =>
        town.some(([from, to]) => d >= from && d <= to) ? 1 : 0
      ),
      look: Float64Array.from(along, (d) => (surface ? lookAt(surface, d) : 0)),
      along: Float64Array.from(along),
      x: Float64Array.from(xs),
      y: Float64Array.from(ys),
      dx: new Float64Array(n),
      dy: new Float64Array(n),
      lo: new Float64Array(n).fill(-Infinity),
      hi: new Float64Array(n).fill(Infinity),
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    };
    for (let k = 0; k < n; k++) {
      const a = Math.max(0, k - 1);
      const b = Math.min(n - 1, k + 1);
      const ddx = xs[b] - xs[a];
      const ddy = ys[b] - ys[a];
      const norm = Math.hypot(ddx, ddy) || 1;
      samples.dx[k] = ddx / norm;
      samples.dy[k] = ddy / norm;
    }
    Chunks.turnLimits(samples);
    return samples;
  }

  /** La couleur d'une route peinte sur les cases d'une tuile lointaine : son revêtement */
  private farRoad(i: number, j: number): Rgb {
    const cell = this.island.info.cell;
    const found = this.junctions.nearest(i * cell, j * cell);
    if (!found) {
      return this.road;
    }
    const look = this.roadSamples[found[0]].look[found[1]];
    if (look <= 0) {
      return this.road;
    }
    const biome =
      this.island.info.biomes[this.island.pointAttr(i, j) & ATTR_BIOME];
    return this.linear(farRoadColor(look, earthColor(biome?.id)));
  }

  /**
   * La terre d'une route à un de ses points : la teinte des biomes autour, le long
   * (un fondu d'un biome à l'autre)
   */
  private earthAt(road: RoadSamples, k: number): Rgb {
    const sum: Rgb = [0, 0, 0];
    let count = 0;
    const cell = this.island.info.cell;
    for (let n = -EARTH_BLEND; n <= EARTH_BLEND; n++) {
      const at = Math.min(road.x.length - 1, Math.max(0, k + n));
      const i = Math.round(road.x[at] / cell);
      const j = Math.round(road.y[at] / cell);
      const earth =
        this.earths[this.island.pointAttr(i, j) & ATTR_BIOME] ?? null;
      if (earth && this.island.pointLoaded(i, j)) {
        sum[0] += earth[0];
        sum[1] += earth[1];
        sum[2] += earth[2];
        count++;
      }
    }
    return count > 0
      ? [sum[0] / count, sum[1] / count, sum[2] / count]
      : this.trail;
  }

  /**
   * How far across a ribbon's points may stand at each row (`lo`, `hi`): no further
   * than where its line across meets the next row's or the one before's, the centre of
   * their turn. Past it, on the inner side of a turn tighter than the ribbon's half
   * width (a circuit's hairpin, a trail's sharp bend), the rows' points would cross:
   * the ribbon folded over itself, its triangles there turned over and drawn twice.
   * The ribbon is a fan round the turn's centre instead
   * (tools/hub/road_surface.py turn_limits, the same sums)
   */
  private static turnLimits(road: RoadSamples) {
    const { x, y, dx, dy, lo, hi } = road;
    for (let a = 0; a < x.length - 1; a++) {
      const b = a + 1;
      // (the two normals' cross product: the sine of the turn between the rows)
      const turn = dx[a] * dy[b] - dy[a] * dx[b];
      const sx = x[b] - x[a];
      const sy = y[b] - y[a];
      if (Math.abs(turn) < TURN_MIN || sx * sx + sy * sy < TURN_MIN) {
        continue;
      }
      const oa = (sx * dx[b] + sy * dy[b]) / turn;
      const ob = (sx * dx[a] + sy * dy[a]) / turn;
      // (a point at o across goes forward from a to b, along either row's way, up
      // to o = oa, ob on the turn's inner side; a row whose neighbour is behind it,
      // a bend back on itself: its inner side on its middle)
      if (turn > 0) {
        hi[a] = Math.min(hi[a], Math.max(oa, 0));
        hi[b] = Math.min(hi[b], Math.max(ob, 0));
      } else {
        lo[a] = Math.max(lo[a], Math.min(oa, 0));
        lo[b] = Math.max(lo[b], Math.min(ob, 0));
      }
    }
  }

  /**
   * The roads crossing a chunk (its corner and size in map px) as ribbons: a dark edge
   * on each side, laid on the ground; one sample past the chunk's sides so the
   * neighbors join; none along a road's stretches through the town (`roadTown`: the
   * city's avenues, painted on its streets' decal, tools/hub/city_streets.py)
   */
  private *ribbons(
    x0: number,
    y0: number,
    size: number
  ): Generator<void, Mesh | null, void> {
    const island = this.island;
    // (their own lists: the chunk's are built when its ribbons are)
    const positions = this.ribbonPositions;
    const colors = this.ribbonColors;
    const roads = this.ribbonRoad;
    positions.clear();
    colors.clear();
    roads.clear();
    this.vertexBiomes.clear();
    const margin =
      Math.max(ROAD_HALF, ...this.roadSamples.map((road) => road.half)) +
      ROAD_SAMPLE;
    const inside = (x: number, y: number) =>
      x >= x0 && x <= x0 + size && y >= y0 && y <= y0 + size;
    const cell = island.info.cell;
    const height = (x: number, y: number, fallback: number) =>
      inside(x, y) ||
      island.pointLoaded(Math.round(x / cell), Math.round(y / cell))
        ? island.groundHeight(x, y)
        : fallback;
    const edge: Rgb = [
      this.road[0] * 0.55,
      this.road[1] * 0.55,
      this.road[2] * 0.55,
    ];
    const trailEdge: Rgb = [
      this.trail[0] * 0.75,
      this.trail[1] * 0.75,
      this.trail[2] * 0.75,
    ];
    for (const [r, road] of this.roadSamples.entries()) {
      // (a footpath's rim: narrower, road_surface.py _offsets)
      const rim = road.trail
        ? Math.min(TRAIL_EDGE, road.half * 0.3)
        : ROAD_EDGE;
      const paved = road.look[0] > 0;
      // (deux routes l'une sur l'autre : la même devant partout)
      const lift =
        (road.trail ? TRAIL_LIFT : ROAD_LIFT) +
        (paved ? (r % LIFT_STEPS) * LIFT_STEP : 0);
      const wide = paved
        ? roadOffsets(road.half)
        : [-road.half, -road.half + rim, 0, road.half - rim, road.half];
      const middle = (wide.length - 1) / 2;
      const strips = wide.length - 1;
      if (
        road.maxX < x0 - margin ||
        road.minX > x0 + size + margin ||
        road.maxY < y0 - margin ||
        road.minY > y0 + size + margin
      ) {
        continue;
      }
      const n = road.x.length;
      let previous: number[] | null = null;
      let previousBridge = false;
      // (each point across: on another road, its rim left out)
      let previousOn: boolean[] = [];
      let previousLook = 0;
      let previousEarth: Rgb = this.trail;
      // (a trail's points on a road: only the last before it leaves the road kept, the
      // trail tucked under the road's edge; drawn to the road's centreline, its square
      // end, laid on the slope across the trail, came out over the road's surface)
      const under = (k: number) =>
        road.trail &&
        (this.junctions.covered(road.x[k], road.y[k], r) ||
          this.junctions.onTrail(road.x[k], road.y[k], r));
      for (let k = 0; k < n; k++) {
        const cx = road.x[k];
        const cy = road.y[k];
        const near =
          inside(cx, cy) ||
          (k > 0 && inside(road.x[k - 1], road.y[k - 1])) ||
          (k < n - 1 && inside(road.x[k + 1], road.y[k + 1]));
        const tucked = near && under(k);
        if (
          !near ||
          (tucked && (k === 0 || under(k - 1)) && (k === n - 1 || under(k + 1)))
        ) {
          previous = null;
          continue;
        }
        const center = height(cx, cy, 0);
        // The 5 points across: left edge, left of the core, its middle, right of it,
        // right edge (no further than the centre of a tight turn); each on the
        // ground, raised where it bulges between two of them
        const low = road.lo[k];
        const high = road.hi[k];
        const offsets = wide.map((offset) =>
          Math.min(Math.max(offset, low), high)
        );
        const nx = -road.dy[k];
        const ny = road.dx[k];
        const row: number[] = [];
        const attr = island.attrAt(cx, cy);
        const bridge = (attr & ATTR_BRIDGE) !== 0;
        const look = bridge ? 0 : road.look[k];
        const earth = paved ? this.earthAt(road, k) : this.trail;
        const on: boolean[] = [];
        const across = (offset: number) =>
          height(cx + nx * offset, cy + ny * offset, center);
        const ground = offsets.map((offset) =>
          offset === 0 ? center : across(offset)
        );
        const bulges = ground.slice(1).map((g1, s) => {
          let bulge = 0;
          for (const share of RIBBON_BULGE) {
            const offset = offsets[s] + (offsets[s + 1] - offsets[s]) * share;
            const line = ground[s] + (g1 - ground[s]) * share;
            bulge = Math.max(bulge, across(offset) - line);
          }
          return bulge;
        });
        for (const [p, offset] of offsets.entries()) {
          const px = cx + nx * offset;
          const py = cy + ny * offset;
          // (a trail's end under a road: on the ground, below the road's ribbon)
          const z =
            ground[p] +
            Math.max(bulges[p - 1] ?? 0, bulges[p] ?? 0) +
            (tucked ? 0 : lift + roadProfile(wide[p], road.half, look));
          row.push(px - x0, -(py - y0), z);
          // (the bridges and the trails keep their rims)
          on.push(!bridge && !road.trail && this.junctions.covered(px, py, r));
        }
        // (through the town: the city's avenue painted on the streets' decal there)
        if (previous && !(road.town[k - 1] && road.town[k])) {
          let core =
            bridge || previousBridge
              ? this.bridge
              : this.inPit(cx, cy)
                ? this.pitRoad
                : this.underHall(cx, cy)
                  ? this.hallRoad
                  : this.road;
          let side = edge;
          if (road.trail) {
            core = this.trail;
            side = trailEdge;
          }
          const s0 = road.along[k - 1];
          const s1 = road.along[k];
          for (let strip = 0; strip < strips; strip++) {
            const a = strip * 3;
            const b = a + 3;
            const inner = paved
              ? Math.abs(strip + 0.5 - middle) < middle - (middle > 4 ? 3 : 1)
              : strip > 0 && strip < strips - 1;
            const tint = (onRoad: boolean | undefined) =>
              inner || onRoad ? core : side;
            // (la terre : la teinte du biome à chaque rang, un fondu entre deux)
            const soil = previousLook > 0 || look > 0;
            this.quad(
              positions,
              colors,
              previous,
              row,
              a,
              b,
              soil ? previousEarth : tint(previousOn[strip]),
              soil ? previousEarth : tint(previousOn[strip + 1]),
              soil ? earth : tint(on[strip]),
              soil ? earth : tint(on[strip + 1])
            );
            const [o0, o1] = [wide[strip], wide[strip + 1]];
            // (un pont : des planches sur tout le rang, pas un fondu de pavés)
            const planks = bridge || previousBridge;
            const from = planks ? ROAD_PLANKS : previousLook;
            const to = planks ? ROAD_PLANKS : look;
            for (const [o, s, l] of [
              [o0, s0, from],
              [o0, s1, to],
              [o1, s1, to],
              [o0, s0, from],
              [o1, s1, to],
              [o1, s0, from],
            ]) {
              roads.push(o, s, l, road.half);
            }
            for (let v = 0; v < 6; v++) {
              this.vertexBiomes.push(attr & ATTR_BIOME);
            }
          }
        }
        previous = row;
        previousBridge = bridge;
        previousOn = on;
        previousLook = look;
        previousEarth = earth;
      }
      // (a road's ribbon done: the next one at the next slice)
      yield;
    }
    this.junctionDiscs(x0, y0, size, height, positions, colors, roads);
    if (positions.length === 0) {
      return null;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions.copy(), 3));
    geometry.setAttribute("color", new BufferAttribute(colors.copy(), 3));
    geometry.setAttribute(
      "hubBiome",
      new BufferAttribute(this.vertexBiomes.flatFacets().copy(), 1)
    );
    geometry.setAttribute("hubRoad", new BufferAttribute(roads.copy(), 4));
    geometry.computeBoundingSphere();
    return new Mesh(geometry, this.ribbonMaterial);
  }

  /**
   * A strip of a ribbon between two rows of points (indices into the rows), the
   * colour of each corner
   */
  private quad(
    positions: FloatList,
    colors: FloatList,
    from: number[],
    to: number[],
    a: number,
    b: number,
    c00: Rgb,
    c01: Rgb,
    c10: Rgb,
    c11: Rgb
  ) {
    // (the colors as they are: the hub's light shades them)
    positions.pushXyz(from, a);
    positions.pushXyz(to, a);
    positions.pushXyz(to, b);
    positions.pushXyz(from, a);
    positions.pushXyz(to, b);
    positions.pushXyz(from, b);
    colors.pushXyz(c00);
    colors.pushXyz(c10);
    colors.pushXyz(c11);
    colors.pushXyz(c00);
    colors.pushXyz(c11);
    colors.pushXyz(c01);
  }

  /**
   * The junctions centred in a chunk (its corner and size in map px): a disc of the
   * road's colour each, no rim, just above the ribbons, laid on the ground as they
   * are (its rings close enough to follow it); none
   * touching the water, the lava or a bridge (the bridges stay as they are), none in
   * the city (its streets' decal, tools/hub/city_streets.py, paints the sidewalks and
   * the carriageways up to the roads: a disc wider than the roads took that paint, cut
   * in steps, on its rim; the roads simply cross there, as its streets do)
   */
  private junctionDiscs(
    x0: number,
    y0: number,
    size: number,
    height: (x: number, y: number, fallback: number) => number,
    positions: FloatList,
    colors: FloatList,
    roads: FloatList
  ) {
    const island = this.island;
    for (const junction of this.junctions.within(x0, y0, size)) {
      // (le revêtement des routes qui s'y croisent)
      const found = this.junctions.nearest(junction.x, junction.y);
      const road = found && this.roadSamples[found[0]];
      const look = road ? road.look[found[1]] : 0;
      const rgb = road && look > 0 ? this.earthAt(road, found[1]) : this.road;
      const ring = (radius: number, s: number): [number, number] => {
        const angle = (2 * Math.PI * s) / JUNCTION_SEGMENTS;
        return [
          junction.x + Math.cos(angle) * radius,
          junction.y + Math.sin(angle) * radius,
        ];
      };
      const points: [number, number][] = [[junction.x, junction.y]];
      for (const share of JUNCTION_RINGS) {
        const radius = junction.r * share;
        for (let s = 0; s < JUNCTION_SEGMENTS; s++) {
          points.push(ring(radius, s));
        }
      }
      if (
        points.some(
          ([px, py]) =>
            (island.attrAt(px, py) & (ATTR_WATER | ATTR_LAVA | ATTR_BRIDGE)) !==
            0
        )
      ) {
        continue;
      }
      const base = height(junction.x, junction.y, 0);
      // (on the ground: a junction on a slope, its disc level at its centre's height
      // floated over the ground downhill, the kart sunk into it)
      const xyz = points.map(([px, py]) => [
        px - x0,
        -(py - y0),
        height(px, py, base) + ROAD_LIFT + JUNCTION_LIFT,
      ]);
      const biome = island.attrAt(junction.x, junction.y) & ATTR_BIOME;
      if (biome === this.cityBiome) {
        continue;
      }
      const triangle = (a: number, b: number, c: number) => {
        positions.pushXyz(xyz[a]);
        positions.pushXyz(xyz[b]);
        positions.pushXyz(xyz[c]);
        for (const v of [a, b, c]) {
          colors.push(rgb[0], rgb[1], rgb[2]);
          const share =
            v === 0
              ? 0
              : JUNCTION_RINGS[Math.floor((v - 1) / JUNCTION_SEGMENTS)];
          roads.push(junction.r * share, 0, look, -junction.r);
          this.vertexBiomes.push(biome);
        }
      };
      for (let s = 0; s < JUNCTION_SEGMENTS; s++) {
        const t = (s + 1) % JUNCTION_SEGMENTS;
        triangle(0, 1 + s, 1 + t);
        for (let k = 1; k < JUNCTION_RINGS.length; k++) {
          const inner = 1 + (k - 1) * JUNCTION_SEGMENTS;
          const outer = inner + JUNCTION_SEGMENTS;
          triangle(inner + s, outer + s, outer + t);
          triangle(inner + s, outer + t, inner + t);
        }
      }
    }
  }

  /**
   * A chunk's point at its level of detail: the point itself, or (coarser than 1, a
   * land point) the river or lake around it if any, at its lowest surface: the narrow
   * rivers stay drawn far away; under a bridge's deck, the water (the bridge is a
   * prop); on a raised arena's tower (coarser than 1), the ground round it
   */
  private sample(i: number, j: number, step: number): [number, number] {
    const island = this.island;
    const h = island.pointHeight(i, j);
    const t = island.pointAttr(i, j);
    if (isDeck(t)) {
      return this.underDeck(i, j, h, t);
    }
    if (step === 1 || t & (ATTR_WATER | ATTR_BRIDGE)) {
      return [h, t];
    }
    // (a raised arena's tower: at the ground round it, its deck left out (a coarse
    // facet would carry its walls far out as a slope, hiding its model seen afar)
    const cell = island.info.cell;
    for (const [x, y, reach, ground] of island.info.towers ?? []) {
      if (Math.max(Math.abs(i * cell - x), Math.abs(j * cell - y)) <= reach) {
        return [ground, t];
      }
    }
    const r = step >> 1;
    let surface = h;
    let attr = t;
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        const u = island.pointAttr(i + di, j + dj);
        // (inland water only: the coast is wide, and an unloaded point reads as sea)
        if (u & ATTR_WATER && (u & ATTR_BIOME) !== 0 && !isDeck(u)) {
          const s = island.pointHeight(i + di, j + dj);
          if (s < surface) {
            surface = s;
            attr = u;
          }
        }
      }
    }
    return [surface, attr];
  }

  /**
   * A point under a bridge's deck, drawn as the water beside it: at the surface of the
   * nearest water points (the lowest of the nearest ring); as a bridge's ground when
   * none is near
   */
  private underDeck(
    i: number,
    j: number,
    h: number,
    t: number
  ): [number, number] {
    const island = this.island;
    for (let r = 1; r <= DECK_REACH; r++) {
      let level = Infinity;
      for (let dj = -r; dj <= r; dj++) {
        // (the ring's points only: all of the top and bottom rows, the sides' ends)
        const by = dj === -r || dj === r ? 1 : 2 * r;
        for (let di = -r; di <= r; di += by) {
          const u = island.pointAttr(i + di, j + dj);
          if (
            u & ATTR_WATER &&
            !isDeck(u) &&
            island.pointLoaded(i + di, j + dj)
          ) {
            level = Math.min(level, island.pointHeight(i + di, j + dj));
          }
        }
      }
      if (level < Infinity) {
        return [level, t & ~ATTR_BRIDGE];
      }
    }
    return [h, t & ~ATTR_WATER];
  }

  /** Liquid water (the sea, a river, a lake; not ice) */
  private liquid(t: number): boolean {
    return (t & ATTR_WATER) !== 0 && (t & ATTR_BIOME) !== this.snowBiome;
  }

  /**
   * The water's points (sea, rivers, lakes): their distance to the waterline (px) and
   * 1 when a shore is within reach; 0, 0 otherwise (ice, the open water: the shore map
   * tells); then 1 for a port's basin (markPorts), 0 otherwise: SHORE_STRIDE floats a
   * point. `es`: the attributes with a margin of `reach` points
   */
  private shoreDistances(
    as: Uint16Array,
    es: Uint16Array,
    side: number,
    reach: number,
    len: number
  ): Float32Array {
    const out = new Float32Array(side * side * SHORE_STRIDE);
    const ext = side + 2 * reach;
    for (let b = 0; b < side; b++) {
      for (let a = 0; a < side; a++) {
        const t = as[b * side + a];
        if (!this.liquid(t)) {
          continue;
        }
        let best = Infinity;
        for (let dj = -reach; dj <= reach; dj++) {
          const row = (b + reach + dj) * ext + a + reach;
          for (let di = -reach; di <= reach; di++) {
            const r2 = di * di + dj * dj;
            if (r2 < best && !this.liquid(es[row + di])) {
              best = r2;
            }
          }
        }
        if (best < Infinity) {
          out[(b * side + a) * SHORE_STRIDE] =
            (Math.sqrt(best) - WATERLINE) * len;
          out[(b * side + a) * SHORE_STRIDE + 1] = 1;
        }
      }
    }
    return out;
  }

  /**
   * Les bassins de port (le style dessiné de l'eau, étape 3d : de l'eau profonde
   * jusqu'au pied des quais, pas de lagon turquoise) : les points d'eau de la ville
   * loin de toute grande rivière (island.json `rivers` : celle qui traverse la ville
   * garde son eau de rivière), notés 1 dans la 3e case de leur rivage
   */
  private markPorts(
    shore: Float32Array,
    as: Uint16Array,
    side: number,
    i0: number,
    j0: number,
    step: number
  ) {
    const cell = this.island.info.cell;
    for (let b = 0; b < side; b++) {
      for (let a = 0; a < side; a++) {
        const t = as[b * side + a];
        if (
          !this.liquid(t) ||
          (t & ATTR_BIOME) !== this.cityBiome ||
          this.cityBiome < 0
        ) {
          continue;
        }
        const x = (i0 + a * step) * cell;
        const y = (j0 + b * step) * cell;
        if (!nearRiver(this.island.info.rivers ?? [], x, y, PORT_RIVER_CLEAR)) {
          shore[(b * side + a) * SHORE_STRIDE + 2] = 1;
        }
      }
    }
  }

  /**
   * The natural biome of a point's word (not water, lava, a bridge, the sea's floor:
   * their edges stay sharp), or -1
   */
  private naturalBiome(t: number): number {
    const biome = t & ATTR_BIOME;
    return (t & (ATTR_WATER | ATTR_LAVA | ATTR_BRIDGE)) === 0 &&
      biome !== 0 &&
      biome < this.colors.length
      ? biome
      : -1;
  }

  /**
   * Counts the natural biomes around each of the chunk's points (a disc of MIX_REACH
   * cells, a point at least) into mixCounts. `es`: the words with a margin of `reach`
   */
  private countBiomes(
    es: Uint16Array,
    side: number,
    reach: number,
    step: number
  ) {
    const nb = this.colors.length;
    const r = Math.min(reach, Math.max(1, Math.round(MIX_REACH / step)));
    const ext = side + 2 * reach;
    const offsets: number[] = [];
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (di * di + dj * dj <= (r + 0.5) * (r + 0.5)) {
          offsets.push(dj * ext + di);
        }
      }
    }
    const counts = new Uint8Array(side * side * nb);
    for (let b = 0; b < side; b++) {
      for (let a = 0; a < side; a++) {
        const center = (b + reach) * ext + a + reach;
        const at = (b * side + a) * nb;
        for (const offset of offsets) {
          const biome = this.naturalBiome(es[center + offset]);
          if (biome >= 0) {
            counts[at + biome]++;
          }
        }
      }
    }
    this.mixCounts = counts;
  }

  /**
   * A natural facet's join (its points k): the biome other than its own most found
   * around its points, and at each point that biome's share of the two (hubMix); null
   * when none is near
   */
  private facetMix(biome: number, k: number[]): number[] | null {
    const nb = this.colors.length;
    if (biome >= nb) {
      return null;
    }
    const counts = this.mixCounts;
    const k0 = k[0] * nb;
    const k1 = k[1] * nb;
    const k2 = k[2] * nb;
    let other = -1;
    let most = 0;
    for (let b = 1; b < nb; b++) {
      if (b === biome) {
        continue;
      }
      const sum = counts[k0 + b] + counts[k1 + b] + counts[k2 + b];
      if (sum > most) {
        most = sum;
        other = b;
      }
    }
    if (other < 0) {
      return null;
    }
    return [k0, k1, k2].map((at) => {
      const own = counts[at + biome];
      const near = counts[at + other];
      return hubMix(other, own + near > 0 ? near / (own + near) : 0);
    });
  }

  /** A facet all water or all land: its color by what its points are */
  private pushTri(
    positions: FloatList,
    colors: FloatList,
    p: Xyz[],
    attrs: number[],
    i: number,
    j: number,
    k: number[],
    shore: Float32Array
  ) {
    const count = (flag: number) =>
      (attrs[0] & flag ? 1 : 0) +
      (attrs[1] & flag ? 1 : 0) +
      (attrs[2] & flag ? 1 : 0);
    let rgb: Rgb;
    let glow = 0;
    let plain = 1;
    // The biome most of its points are in (the first one otherwise)
    const b0 = attrs[0] & ATTR_BIOME;
    const b1 = attrs[1] & ATTR_BIOME;
    let biome = b1 === (attrs[2] & ATTR_BIOME) ? b1 : b0;
    if (count(ATTR_BRIDGE) >= 2) {
      rgb = this.bridge;
    } else if (count(ATTR_LAVA) >= 2) {
      rgb = this.lavaAt(i, j);
      glow = GLOW;
      biome = NO_BIOME;
    } else if (count(ATTR_WATER) >= 2) {
      const frozen = !this.liquid(attrs[0]);
      if (!frozen && this.waterMaterial) {
        this.waterPositions.pushXyz(p[0]);
        this.waterPositions.pushXyz(p[1]);
        this.waterPositions.pushXyz(p[2]);
        for (const q of k) {
          const o = q * SHORE_STRIDE;
          this.waterShore.push(shore[o], shore[o + 1], shore[o + 2]);
        }
        return;
      }
      rgb = frozen ? this.ice : this.water;
      biome = frozen ? biome : NO_BIOME;
      plain = frozen ? ICE_PLAIN : 1;
    } else if (
      this.inPit(i * this.island.info.cell, j * this.island.info.cell)
    ) {
      // (the toxic lab's underground: its dark floor, its track a little lighter)
      rgb =
        this.paintRoads && count(ATTR_ROAD) >= 2 ? this.pitRoad : this.pitFloor;
    } else if (this.paintRoads && count(ATTR_ROAD) >= 2) {
      rgb = this.farRoad(i, j);
    } else if (
      this.hallFloorAt(i * this.island.info.cell, j * this.island.info.cell)
    ) {
      rgb = this.hallFloor(biome);
    } else {
      rgb = this.colors[biome];
      plain = 0;
    }
    this.pushFacet(
      positions,
      colors,
      p[0],
      p[1],
      p[2],
      rgb,
      biome,
      plain,
      0,
      glow,
      i,
      j,
      plain === 0 ? this.facetMix(biome, k) : null
    );
  }

  /**
   * A facet on a shore (1 or 2 water points), cut along the waterline: the water part
   * flat at its surface, the land part down to it (a low bank by a river or lake stays
   * natural ground: no rock on its steep cut)
   */
  /** The chunk being built: its points' smooth shore (Island.pointShore) */
  private shoreGrid = new Float32Array(0);

  /** Where to cut a facet's edge from its water point to its land point (k: indices) */
  private cutter(k: number[]): CutAt {
    const ss = this.shoreGrid;
    return (w, l) => cutShare(ss[k[w]], ss[k[l]]);
  }

  private pushShore(
    positions: FloatList,
    colors: FloatList,
    p: Xyz[],
    attrs: number[],
    wet: boolean[],
    i: number,
    j: number,
    k: number[],
    shore: Float32Array
  ) {
    const w = wet.indexOf(true);
    const waterBiome = attrs[w] & ATTR_BIOME;
    const frozen = !this.liquid(attrs[w]);
    const land = attrs.filter((_, n) => !wet[n]);
    const every = (flag: number) => land.every((t) => t & flag);
    let top = -Infinity;
    let surface = -Infinity;
    for (let n = 0; n < 3; n++) {
      if (wet[n]) {
        surface = Math.max(surface, p[n][2]);
      } else {
        top = Math.max(top, p[n][2]);
      }
    }
    let biome = land[0] & ATTR_BIOME;
    let rgb: Rgb;
    let plain = 1;
    let glow = 0;
    if (every(ATTR_BRIDGE)) {
      rgb = this.bridge;
    } else if (every(ATTR_LAVA)) {
      rgb = this.lavaAt(i, j);
      glow = GLOW;
      biome = NO_BIOME;
    } else if (
      this.inPit(i * this.island.info.cell, j * this.island.info.cell)
    ) {
      rgb = this.paintRoads && every(ATTR_ROAD) ? this.pitRoad : this.pitFloor;
    } else if (this.paintRoads && every(ATTR_ROAD)) {
      rgb = this.farRoad(i, j);
    } else if (
      this.hallFloorAt(i * this.island.info.cell, j * this.island.info.cell)
    ) {
      rgb = this.hallFloor(biome);
    } else {
      rgb = this.colors[biome];
      plain = 0;
    }
    const bank =
      plain === 0 &&
      waterBiome !== 0 &&
      !frozen &&
      biome !== this.cityBiome &&
      top - surface < BANK_CLIFF
        ? 1
        : 0;
    const mix = plain === 0 ? this.facetMix(biome, k) : null;
    const xyz = (v: ShoreVertex): Xyz => [v.x, v.y, v.z];
    clipShore(
      p,
      wet,
      (a, b, c) => {
        if (frozen || !this.waterMaterial) {
          this.pushFacet(
            positions,
            colors,
            xyz(a),
            xyz(b),
            xyz(c),
            frozen ? this.ice : this.water,
            frozen ? waterBiome : NO_BIOME,
            frozen ? ICE_PLAIN : 1,
            0,
            0,
            i,
            j
          );
          return;
        }
        for (const v of [a, b, c]) {
          const q = k[v.from] * SHORE_STRIDE;
          this.waterPositions.push(v.x, v.y, v.z);
          this.waterShore.push(
            v.line ? 0 : shore[q],
            shore[q + 1],
            shore[q + 2]
          );
        }
      },
      (a, b, c) =>
        this.pushFacet(
          positions,
          colors,
          xyz(a),
          xyz(b),
          xyz(c),
          rgb,
          biome,
          plain,
          bank,
          glow,
          i,
          j,
          mix && [mix[a.from], mix[b.from], mix[c.from]]
        ),
      this.cutter(k)
    );
  }

  /** The chunk being built: its points' smooth lava edge (hub-shore.ts lavaEdge) */
  private lavaGrid: Float32Array = new Float32Array(0);

  /**
   * A facet on the lava's edge (1 or 2 lava points, no water), cut as a shore: the
   * lava part flat at its surface, glowing, the bank down to it (no lava climbing the
   * banks in teeth)
   */
  private pushLavaEdge(
    positions: FloatList,
    colors: FloatList,
    p: Xyz[],
    attrs: number[],
    hot: boolean[],
    i: number,
    j: number,
    k: number[]
  ) {
    const land = attrs.filter((_, n) => !hot[n]);
    const every = (flag: number) => land.every((t) => t & flag);
    let biome = land[0] & ATTR_BIOME;
    if (land.length === 2 && (land[1] & ATTR_BIOME) !== biome) {
      biome = attrs[0] & ATTR_BIOME;
    }
    let rgb: Rgb;
    let plain = 1;
    if (every(ATTR_BRIDGE)) {
      rgb = this.bridge;
    } else if (
      this.inPit(i * this.island.info.cell, j * this.island.info.cell)
    ) {
      rgb = this.paintRoads && every(ATTR_ROAD) ? this.pitRoad : this.pitFloor;
    } else if (this.paintRoads && every(ATTR_ROAD)) {
      rgb = this.farRoad(i, j);
    } else if (
      this.hallFloorAt(i * this.island.info.cell, j * this.island.info.cell)
    ) {
      rgb = this.hallFloor(biome);
    } else {
      rgb = this.colors[biome];
      plain = 0;
    }
    const mix = plain === 0 ? this.facetMix(biome, k) : null;
    const xyz = (v: ShoreVertex): Xyz => [v.x, v.y, v.z];
    const edge = this.lavaGrid;
    clipShore(
      p,
      hot,
      (a, b, c) =>
        this.pushFacet(
          positions,
          colors,
          xyz(a),
          xyz(b),
          xyz(c),
          this.lavaAt(i, j),
          NO_BIOME,
          1,
          0,
          GLOW,
          i,
          j
        ),
      (a, b, c) =>
        this.pushFacet(
          positions,
          colors,
          xyz(a),
          xyz(b),
          xyz(c),
          rgb,
          biome,
          plain,
          0,
          0,
          i,
          j,
          mix && [mix[a.from], mix[b.from], mix[c.from]]
        ),
      (w, l) => cutShare(edge[k[w]], edge[k[l]])
    );
  }

  /** A ground facet, lit by the sun */
  private pushFacet(
    positions: FloatList,
    colors: FloatList,
    p0: Xyz,
    p1: Xyz,
    p2: Xyz,
    rgb: Rgb,
    biome: number,
    plain: number,
    bank: number,
    glow: number,
    i: number,
    j: number,
    /** Its vertices' hubMix (none: no join) */
    mix: number[] | null = null
  ) {
    this.vertexBiomes.push(biome, biome, biome);
    this.vertexPlain.push(plain, plain, plain);
    this.vertexBank.push(bank, bank, bank);
    if (mix) {
      this.vertexMix.push(mix[0], mix[1], mix[2]);
    } else {
      const none = hubMix(biome, 0);
      this.vertexMix.push(none, none, none);
    }
    // (a little random per facet, always the same: the faces show; the hub's light
    // shades them by the hour)
    const jitter = (Chunks.hash(i, j, p0[1] - p2[1]) - 0.5) * 0.06;
    const shade = 1 + jitter;
    const r = Math.min(1, rgb[0] * shade) + glow;
    const g = Math.min(1, rgb[1] * shade);
    const b = Math.min(1, rgb[2] * shade);
    positions.pushXyz(p0);
    positions.pushXyz(p1);
    positions.pushXyz(p2);
    colors.push(r, g, b, r, g, b, r, g, b);
  }

  /**
   * Walls hanging under the 4 edges: no sky seen between two levels of detail (water
   * under a river's or lake's edge, cut at the waterline on a shore)
   */
  private skirts(
    positions: FloatList,
    colors: FloatList,
    hs: Float32Array,
    as: Uint16Array,
    side: number,
    spanX: number,
    spanY: number,
    len: number,
    shore: Float32Array
  ) {
    const edges: [number, number, number, number][] = [];
    for (let k = 0; k < spanX; k++) {
      edges.push([k, 0, k + 1, 0], [k, spanY, k + 1, spanY]);
    }
    for (let k = 0; k < spanY; k++) {
      edges.push([0, k, 0, k + 1], [spanX, k, spanX, k + 1]);
    }
    const at = (p: number): Shore => [
      shore[p * SHORE_STRIDE],
      shore[p * SHORE_STRIDE + 1],
      shore[p * SHORE_STRIDE + 2],
    ];
    for (const [a0, b0, a1, b1] of edges) {
      const p0 = b0 * side + a0;
      const p1 = b1 * side + a1;
      const w0 = (as[p0] & ATTR_WATER) !== 0;
      const w1 = (as[p1] & ATTR_WATER) !== 0;
      // (the open sea: the waves' grid and the plane)
      if (w0 && w1 && hs[p0] <= 0 && hs[p1] <= 0) {
        continue;
      }
      const top0: Xyz = [a0 * len, -b0 * len, hs[p0]];
      const top1: Xyz = [a1 * len, -b1 * len, hs[p1]];
      // (over a tunnel: short, out of its gallery)
      const depth =
        ((as[p0] | as[p1]) & ATTR_TUNNEL) === 0 ? SKIRT : TUNNEL_SKIRT;
      if (w0 === w1) {
        this.skirt(
          positions,
          colors,
          top0,
          top1,
          as[p0],
          at(p0),
          at(p1),
          depth
        );
        continue;
      }
      // A shore on the edge: the land's wall up to the waterline, the water's beyond
      const [pw, pl, tw, tl] = w0 ? [p0, p1, top0, top1] : [p1, p0, top1, top0];
      // (as the facets cut this edge)
      const t = cutShare(this.shoreGrid[pw], this.shoreGrid[pl]);
      const cut: Xyz = [
        tw[0] + (tl[0] - tw[0]) * t,
        tw[1] + (tl[1] - tw[1]) * t,
        hs[pw],
      ];
      this.skirt(positions, colors, cut, tl, as[pl], [0, 0, 0], [0, 0, 0]);
      this.skirt(positions, colors, tw, cut, as[pw], at(pw), [
        0,
        shore[pw * SHORE_STRIDE + 1],
        shore[pw * SHORE_STRIDE + 2],
      ]);
    }
  }

  /** A wall under a segment (its top points), as what it hangs from: water, ice, ground */
  private skirt(
    positions: FloatList,
    colors: FloatList,
    t0: Xyz,
    t1: Xyz,
    attr: number,
    shore0: Shore,
    shore1: Shore,
    depth = SKIRT
  ) {
    const quad = [
      ...t0,
      ...t1,
      t1[0],
      t1[1],
      t1[2] - depth,
      ...t0,
      t1[0],
      t1[1],
      t1[2] - depth,
      t0[0],
      t0[1],
      t0[2] - depth,
    ];
    const biome = attr & ATTR_BIOME;
    const water = (attr & ATTR_WATER) !== 0;
    if (water && this.liquid(attr)) {
      // (the sea: its grid and plane are below)
      if (biome === 0 || !this.waterMaterial) {
        return;
      }
      this.waterPositions.pushAll(quad);
      for (const s of [shore0, shore1, shore1, shore0, shore1, shore0]) {
        this.waterShore.push(s[0], s[1], s[2]);
      }
      return;
    }
    const rgb = water ? this.ice : this.colors[biome];
    positions.pushAll(quad);
    for (let v = 0; v < 6; v++) {
      this.vertexBiomes.push(biome);
      this.vertexPlain.push(water ? 1 : 0);
      this.vertexBank.push(0);
      this.vertexMix.push(hubMix(biome, 0));
      colors.push(rgb[0] * 0.75, rgb[1] * 0.75, rgb[2] * 0.75);
    }
  }

  private static hash(i: number, j: number, salt: number): number {
    let h =
      Math.imul(i, 374_761_393) ^
      Math.imul(j, 668_265_263) ^
      Math.imul(Math.round(salt), 1_013_904_223);
    h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
    return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
  }
}
