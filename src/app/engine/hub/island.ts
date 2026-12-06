import { TerrainProvider } from "../terrain/terrain-provider";

/**
 * An island of the hub, as tools/hub/island1_map.py exports it: a grid of points every
 * `cell` map px (heights, biome and flags), cut in regions loaded around the kart,
 * and the props placed on it. Point (i, j) is at map (i * cell, j * cell); x east,
 * y south (world y = - map y, z up, 1 unit = 1 map px).
 */

export type Rgb = [number, number, number];

export interface IslandBiome {
  id: string;
  name: string;
  color: Rgb;
  /** Speed factor (1: a road) */
  ground: number;
}

export interface IslandSite {
  id: string;
  name: string;
  kind: "race" | "arena" | "village";
  x: number;
  y: number;
  h: number;
}

export interface IslandInfo {
  id: string;
  name: string;
  cell: number;
  cols: number;
  rows: number;
  region: number;
  regionCols: number;
  regionRows: number;
  heightUnit: number;
  biomes: IslandBiome[];
  roadColor: Rgb;
  roadGround: number;
  bridgeColor: Rgb;
  lavaColor: Rgb;
  waterColor: Rgb;
  iceColor: Rgb;
  sites: IslandSite[];
  spawn: { x: number; y: number; direction: number };
  roads: [number, number][][];
  rivers: [number, number][][];
  propTypes: string[];
  minimap: string;
  minimapScale: number;
}

/** A point's flags (its attribute byte; the low 4 bits: its biome) */
export const ATTR_BIOME = 0x0f;
export const ATTR_WATER = 0x10;
export const ATTR_ROAD = 0x20;
export const ATTR_BRIDGE = 0x40;
export const ATTR_LAVA = 0x80;

/** A prop: type (index in propTypes), map x, y, scale (1 = normal), rotation (rad) */
export interface IslandProp {
  type: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

/**
 * The props stopping the kart (model units, as drawn at scale 1): a number is a
 * trunk's radius, a pair a building's footprint (half its width along the model's x,
 * half its depth along y, turned with the prop)
 */
export const SOLID_PROPS: Record<string, number | readonly [number, number]> = {
  pine: 3,
  snowpine: 3,
  oak: 3,
  birch: 2.5,
  palm: 2.5,
  jungletree: 4,
  sakura: 3,
  cactus: 3,
  deadtree: 2.5,
  rock: 5,
  boulder: 9,
  mushroom: 6,
  lamppost: 1.5,
  tower: [22, 22],
  tower2: [20, 20],
  block: [26, 18],
  block2: [24, 16],
  shop: [20, 14],
  warehouse: [32, 22],
  house: [15, 12],
  house2: [15, 12],
  cottage: [12, 10],
  barn: [18, 13],
  stall: [8, 5],
  well: 5,
  windmill: 9,
};
/** The props are drawn this much bigger than on the circuits (the island is vast) */
export const HUB_PROP_SCALE = 1.5;
/** The solid props of a region, in buckets of this size (map px) */
const BUCKET = 64;

/** A solid's numbers in the buckets: x, y, then a radius and 0, or half width, half
 * depth and the rotation's cos and sin (a footprint) */
const SOLID_STRIDE = 6;

export class IslandRegion {
  /**
   * Solid props by bucket (every bucket each one covers, the island's bucket keys:
   * the buckets past the region's sides too), SOLID_STRIDE numbers each
   */
  readonly solids = new Map<number, number[]>();
  props: IslandProp[] = [];

  constructor(
    readonly heights: Int16Array,
    readonly attrs: Uint8Array
  ) {}
}

export class Island implements TerrainProvider {
  readonly ledges = false;
  /** The weather's grip where the kart is (set by the hub each frame) */
  grip = 1;
  /** Map size (px) */
  readonly width: number;
  readonly height: number;
  private readonly side: number;
  private readonly regions = new Map<number, IslandRegion>();
  private readonly loading = new Map<number, Promise<IslandRegion | null>>();
  private readonly solidShape: (number | readonly [number, number])[];
  /** The biggest solid's reach (px): the regions this close to a point are checked */
  private readonly solidReach: number;

  private constructor(
    readonly info: IslandInfo,
    private readonly base: string
  ) {
    this.side = info.region + 1;
    this.width = (info.cols - 1) * info.cell;
    this.height = (info.rows - 1) * info.cell;
    this.solidShape = info.propTypes.map((type) => SOLID_PROPS[type] ?? 0);
    this.solidReach =
      Math.max(
        ...this.solidShape.map((shape) =>
          typeof shape === "number" ? shape : Math.hypot(shape[0], shape[1])
        )
      ) *
      HUB_PROP_SCALE *
      2;
  }

  /** Loads the island's description (`base`: its folder, ending with /) */
  static async load(base: string): Promise<Island> {
    const response = await fetch(`${base}island.json`);
    if (!response.ok) {
      throw new Error(`Island not found: ${base}`);
    }
    return new Island(await response.json(), base);
  }

  // ---- Regions ----

  private key(rx: number, ry: number): number {
    return ry * this.info.regionCols + rx;
  }

  region(rx: number, ry: number): IslandRegion | undefined {
    return this.regions.get(this.key(rx, ry));
  }

  /** Loads a region (its points and props), once */
  ensureRegion(rx: number, ry: number): Promise<IslandRegion | null> {
    const { regionCols, regionRows } = this.info;
    if (rx < 0 || ry < 0 || rx >= regionCols || ry >= regionRows) {
      return Promise.resolve(null);
    }
    const key = this.key(rx, ry);
    const done = this.regions.get(key);
    if (done) {
      return Promise.resolve(done);
    }
    let pending = this.loading.get(key);
    if (!pending) {
      pending = this.fetchRegion(rx, ry).then(
        (region) => {
          this.regions.set(key, region);
          this.loading.delete(key);
          return region;
        },
        () => {
          this.loading.delete(key);
          return null;
        }
      );
      this.loading.set(key, pending);
    }
    return pending;
  }

  private async fetchRegion(rx: number, ry: number): Promise<IslandRegion> {
    const name = `${this.base}r${rx}-${ry}`;
    const [bin, props] = await Promise.all([
      fetch(`${name}.bin`).then((r) => r.arrayBuffer()),
      fetch(`${name}.props.json`)
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []),
    ]);
    const count = this.side * this.side;
    // (copied: the Int16 view must start on an even byte)
    const heights = new Int16Array(bin.slice(0, count * 2));
    const attrs = new Uint8Array(bin, count * 2, count);
    const region = new IslandRegion(heights, attrs);
    region.props = (props as number[][]).map(([type, x, y, scale, rot]) => ({
      type,
      x,
      y,
      scale: (scale / 100) * HUB_PROP_SCALE,
      rotation: (rot * Math.PI) / 180,
    }));
    for (const prop of region.props) {
      this.addSolid(region, prop);
    }
    return region;
  }

  /** A prop's solid in every bucket it covers */
  private addSolid(region: IslandRegion, prop: IslandProp) {
    const shape = this.solidShape[prop.type];
    // (the model's units drawn at prop.scale)
    const k = prop.scale;
    let entry: number[];
    let reach: number;
    if (typeof shape === "number") {
      if (shape <= 0) {
        return;
      }
      reach = shape * k;
      entry = [prop.x, prop.y, reach, 0, 0, 0];
    } else {
      const hx = shape[0] * k;
      const hy = shape[1] * k;
      reach = Math.hypot(hx, hy);
      entry = [
        prop.x,
        prop.y,
        hx,
        hy,
        Math.cos(prop.rotation),
        Math.sin(prop.rotation),
      ];
    }
    for (
      let by = Math.floor((prop.y - reach) / BUCKET);
      by <= Math.floor((prop.y + reach) / BUCKET);
      by++
    ) {
      for (
        let bx = Math.floor((prop.x - reach) / BUCKET);
        bx <= Math.floor((prop.x + reach) / BUCKET);
        bx++
      ) {
        const key = by * 4096 + bx;
        let list = region.solids.get(key);
        if (!list) {
          list = [];
          region.solids.set(key, list);
        }
        list.push(...entry);
      }
    }
  }

  private bucket(x: number, y: number): number {
    return Math.floor(y / BUCKET) * 4096 + Math.floor(x / BUCKET);
  }

  /** Loads the regions within `radius` map px of a point */
  ensureAround(x: number, y: number, radius: number): Promise<unknown> {
    const size = this.info.region * this.info.cell;
    const jobs: Promise<unknown>[] = [];
    for (
      let ry = Math.floor((y - radius) / size);
      ry <= Math.floor((y + radius) / size);
      ry++
    ) {
      for (
        let rx = Math.floor((x - radius) / size);
        rx <= Math.floor((x + radius) / size);
        rx++
      ) {
        jobs.push(this.ensureRegion(rx, ry));
      }
    }
    return Promise.all(jobs);
  }

  /** Forgets the regions far from a point (memory on the phones) */
  dropFar(x: number, y: number, radius: number) {
    const size = this.info.region * this.info.cell;
    for (const key of this.regions.keys()) {
      const rx = key % this.info.regionCols;
      const ry = Math.floor(key / this.info.regionCols);
      const cx = (rx + 0.5) * size;
      const cy = (ry + 0.5) * size;
      if (Math.max(Math.abs(cx - x), Math.abs(cy - y)) > radius + size) {
        this.regions.delete(key);
      }
    }
  }

  // ---- Points ----

  /** The region holding a point and the point's index in it (or -1) */
  private locate(i: number, j: number): [IslandRegion | undefined, number] {
    const { cols, rows, region: size, regionCols, regionRows } = this.info;
    i = Math.max(0, Math.min(cols - 1, i));
    j = Math.max(0, Math.min(rows - 1, j));
    const rx = Math.min(regionCols - 1, Math.floor(i / size));
    const ry = Math.min(regionRows - 1, Math.floor(j / size));
    const region = this.regions.get(this.key(rx, ry));
    return [region, (j - ry * size) * this.side + (i - rx * size)];
  }

  /** A point's height (map px; 0 where its region isn't loaded) */
  pointHeight(i: number, j: number): number {
    const [region, index] = this.locate(i, j);
    return region ? region.heights[index] * this.info.heightUnit : 0;
  }

  /** A point's attribute byte (sea where its region isn't loaded) */
  pointAttr(i: number, j: number): number {
    const [region, index] = this.locate(i, j);
    return region ? region.attrs[index] : ATTR_WATER;
  }

  /** Is this point's region loaded */
  pointLoaded(i: number, j: number): boolean {
    return this.locate(i, j)[0] !== undefined;
  }

  // ---- The terrain, as the karts feel it ----

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x <= this.width && y <= this.height;
  }

  /**
   * The ground's height, on the facets the mesh draws (each cell cut along its
   * diagonal from (i, j) to (i + 1, j + 1))
   */
  heightAt(x: number, y: number): number {
    const cell = this.info.cell;
    const gx = Math.max(0, Math.min(this.width, x)) / cell;
    const gy = Math.max(0, Math.min(this.height, y)) / cell;
    const i = Math.min(this.info.cols - 2, Math.floor(gx));
    const j = Math.min(this.info.rows - 2, Math.floor(gy));
    const fx = gx - i;
    const fy = gy - j;
    const h00 = this.pointHeight(i, j);
    const h11 = this.pointHeight(i + 1, j + 1);
    if (fx >= fy) {
      const h10 = this.pointHeight(i + 1, j);
      return h00 + fx * (h10 - h00) + fy * (h11 - h10);
    }
    const h01 = this.pointHeight(i, j + 1);
    return h00 + fy * (h01 - h00) + fx * (h11 - h01);
  }

  /** The nearest point's attribute byte */
  attrAt(x: number, y: number): number {
    const cell = this.info.cell;
    return this.pointAttr(Math.round(x / cell), Math.round(y / cell));
  }

  biomeIndexAt(x: number, y: number): number {
    return this.attrAt(x, y) & ATTR_BIOME;
  }

  biomeAt(x: number, y: number): IslandBiome {
    return this.info.biomes[this.attrAt(x, y) & ATTR_BIOME];
  }

  ground(x: number, y: number): number {
    if (!this.inside(x, y)) {
      return 0;
    }
    const attr = this.attrAt(x, y);
    if (attr & ATTR_BRIDGE) {
      return this.info.roadGround;
    }
    if (attr & (ATTR_WATER | ATTR_LAVA)) {
      return 0;
    }
    if (this.solidAt(x, y)) {
      return 0;
    }
    if (attr & ATTR_ROAD) {
      return this.info.roadGround;
    }
    return this.info.biomes[attr & ATTR_BIOME]?.ground ?? 1;
  }

  isWater(x: number, y: number): boolean {
    if (!this.inside(x, y)) {
      return false;
    }
    const attr = this.attrAt(x, y);
    return (
      (attr & (ATTR_WATER | ATTR_LAVA)) !== 0 && (attr & ATTR_BRIDGE) === 0
    );
  }

  /** A tree trunk, a rock... there */
  solidAt(x: number, y: number): boolean {
    const size = this.info.region * this.info.cell;
    const reach = this.solidReach;
    const key = this.bucket(x, y);
    // (the regions within the biggest solid's reach: a building may stand across a side)
    const rx0 = Math.max(0, Math.floor((x - reach) / size));
    const rx1 = Math.min(
      this.info.regionCols - 1,
      Math.floor((x + reach) / size)
    );
    const ry0 = Math.max(0, Math.floor((y - reach) / size));
    const ry1 = Math.min(
      this.info.regionRows - 1,
      Math.floor((y + reach) / size)
    );
    for (let ry = ry0; ry <= ry1; ry++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const list = this.regions.get(this.key(rx, ry))?.solids.get(key);
        if (list && Island.insideSolid(list, x, y)) {
          return true;
        }
      }
    }
    return false;
  }

  /** Is (x, y) (map px) inside one of the solids of a bucket */
  static insideSolid(list: number[], x: number, y: number): boolean {
    for (let k = 0; k < list.length; k += SOLID_STRIDE) {
      const ox = x - list[k];
      const oy = y - list[k + 1];
      const hy = list[k + 3];
      if (hy === 0) {
        const r = list[k + 2];
        if (ox * ox + oy * oy < r * r) {
          return true;
        }
        continue;
      }
      // (the footprint turned with the prop: the model's axes, the map's y down)
      const cos = list[k + 4];
      const sin = list[k + 5];
      const wy = -oy;
      const lx = cos * ox + sin * wy;
      const ly = -sin * ox + cos * wy;
      if (Math.abs(lx) < list[k + 2] && Math.abs(ly) < hy) {
        return true;
      }
    }
    return false;
  }

  /** The nearest site within `radius` map px */
  siteNear(x: number, y: number, radius: number): IslandSite | null {
    let best: IslandSite | null = null;
    let bestDist = radius;
    for (const site of this.info.sites) {
      const d = Math.hypot(site.x - x, site.y - y);
      if (d < bestDist) {
        best = site;
        bestDist = d;
      }
    }
    return best;
  }
}
