import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  Object3D,
} from "three";
import { AMBIENT, DIFFUSE, SUN } from "../world/lowpoly";
import {
  ATTR_BIOME,
  ATTR_BRIDGE,
  ATTR_LAVA,
  ATTR_ROAD,
  ATTR_WATER,
  Island,
  Rgb,
} from "./island";

/**
 * The island's ground in chunks of CHUNK cells around the kart, low-poly: flat facets
 * colored by biome and lit by the sun (as the props), coarser further away (the level
 * of detail by ring), with skirts hiding the cracks between two levels. The open sea
 * is not built: a plane under the island (HubService) shows it.
 */

/** Cells per chunk side (1024 map px with 16 px cells) */
export const CHUNK = 64;
/** The skirts go down this far under a chunk's edges (map px) */
const SKIRT = 60;
/** Build at most this long per frame (ms), the nearest chunks first */
const BUILD_BUDGET = 6;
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
/** The roads' points every this many map px */
const ROAD_SAMPLE = 12;

interface Chunk {
  cx: number;
  cy: number;
  step: number;
  mesh: Mesh;
}

/** A road sampled every ROAD_SAMPLE px: positions and unit directions */
interface RoadSamples {
  x: Float64Array;
  y: Float64Array;
  dx: Float64Array;
  dy: Float64Array;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export class Chunks {
  private readonly chunks = new Map<number, Chunk>();
  private readonly material = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  private readonly colors: Rgb[];
  private readonly road: Rgb;
  private readonly bridge: Rgb;
  private readonly lava: Rgb;
  private readonly water: Rgb;
  private readonly ice: Rgb;
  private readonly snowBiome: number;
  private readonly roadSamples: RoadSamples[];
  private readonly ribbonMaterial = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  /** The chunk being built paints its road cells (no ribbon) */
  private paintRoads = true;
  private readonly color = new Color();
  private readonly chunkCols: number;
  private readonly chunkRows: number;

  constructor(
    private readonly island: Island,
    private readonly parent: Object3D,
    /** Chunks drawn around the kart's one (by ring) */
    private radius: number
  ) {
    const info = island.info;
    this.chunkCols = Math.ceil((info.cols - 1) / CHUNK);
    this.chunkRows = Math.ceil((info.rows - 1) / CHUNK);
    // (the island's colors as the textures: written as they are)
    this.colors = info.biomes.map((biome) => this.linear(biome.color));
    this.road = this.linear(info.roadColor);
    this.bridge = this.linear(info.bridgeColor);
    this.lava = this.linear(info.lavaColor);
    this.water = this.linear(info.waterColor);
    this.ice = this.linear(info.iceColor);
    this.snowBiome = info.biomes.findIndex((biome) => biome.id === "snow");
    this.roadSamples = info.roads.map((road) => Chunks.sampleRoad(road));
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

  /** The level of detail of a chunk this many rings away: its facets' size (cells) */
  static stepAt(ring: number): number {
    if (ring <= 1) {
      return 1;
    }
    if (ring === 2) {
      return 2;
    }
    return ring <= 4 ? 4 : 8;
  }

  /** Builds, rebuilds or drops the chunks around the kart (map px) */
  update(x: number, y: number) {
    const size = CHUNK * this.island.info.cell;
    const pcx = Math.floor(x / size);
    const pcy = Math.floor(y / size);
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
    // Drop the chunks out of reach (one ring kept: no rebuilding on the edge)
    for (const [key, chunk] of this.chunks) {
      const ring = Math.max(Math.abs(chunk.cx - pcx), Math.abs(chunk.cy - pcy));
      if (ring > this.radius + 1) {
        this.dispose(chunk);
        this.chunks.delete(key);
      }
    }
    // Build the missing or wrong-detail ones, the nearest first, within the budget
    wanted.sort((a, b) => a.ring - b.ring);
    const start = performance.now();
    for (const { cx, cy, ring } of wanted) {
      const key = cy * 4096 + cx;
      const step = Chunks.stepAt(ring);
      const current = this.chunks.get(key);
      if (current?.step === step) {
        continue;
      }
      if (performance.now() - start > BUILD_BUDGET && current) {
        continue;
      }
      if (!this.regionReady(cx, cy)) {
        continue;
      }
      const mesh = this.build(cx, cy, step);
      if (current) {
        this.dispose(current);
      }
      this.parent.add(mesh);
      this.chunks.set(key, { cx, cy, step, mesh });
      if (performance.now() - start > BUILD_BUDGET * 2) {
        break;
      }
    }
  }

  /** The chunk's points are loaded (asks for them otherwise) */
  private regionReady(cx: number, cy: number): boolean {
    const per = this.island.info.region / CHUNK;
    const rx = Math.floor(cx / per);
    const ry = Math.floor(cy / per);
    if (this.island.region(rx, ry)) {
      return true;
    }
    this.island.ensureRegion(rx, ry);
    return false;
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
    this.material.dispose();
    this.ribbonMaterial.dispose();
  }

  // ---- Building a chunk ----

  private build(cx: number, cy: number, step: number): Mesh {
    const island = this.island;
    const info = island.info;
    const cell = info.cell;
    const i0 = cx * CHUNK;
    const j0 = cy * CHUNK;
    const n = Math.min(CHUNK, info.cols - 1 - i0, info.rows - 1 - j0) / step;
    const span = Math.ceil(n);
    // The chunk's points (heights in map px, attributes), (span + 1)²
    const side = span + 1;
    const hs = new Float32Array(side * side);
    const as = new Uint8Array(side * side);
    for (let b = 0; b < side; b++) {
      for (let a = 0; a < side; a++) {
        const i = i0 + a * step;
        const j = j0 + b * step;
        hs[b * side + a] = island.pointHeight(i, j);
        as[b * side + a] = island.pointAttr(i, j);
      }
    }
    const positions: number[] = [];
    const colors: number[] = [];
    const len = step * cell;
    this.paintRoads = step > RIBBON_MAX_STEP;
    const tri = (
      a0: number,
      b0: number,
      a1: number,
      b1: number,
      a2: number,
      b2: number
    ) => {
      const p0 = b0 * side + a0;
      const p1 = b1 * side + a1;
      const p2 = b2 * side + a2;
      const attrs = [as[p0], as[p1], as[p2]];
      // The open sea: drawn by the plane under the island
      if (
        attrs.every((t) => t & ATTR_WATER && (t & ATTR_BIOME) === 0) &&
        hs[p0] <= 0 &&
        hs[p1] <= 0 &&
        hs[p2] <= 0
      ) {
        return;
      }
      const x0 = a0 * len;
      const y0 = -b0 * len;
      const x1 = a1 * len;
      const y1 = -b1 * len;
      const x2 = a2 * len;
      const y2 = -b2 * len;
      const z0 = hs[p0];
      const z1 = hs[p1];
      const z2 = hs[p2];
      this.pushTri(
        positions,
        colors,
        [x0, y0, z0],
        [x1, y1, z1],
        [x2, y2, z2],
        attrs,
        i0 + a0 * step,
        j0 + b0 * step
      );
    };
    for (let b = 0; b < span; b++) {
      for (let a = 0; a < span; a++) {
        // (the diagonal from (i, j) to (i + 1, j + 1): as Island.heightAt)
        tri(a, b, a + 1, b, a + 1, b + 1);
        tri(a, b, a + 1, b + 1, a, b + 1);
      }
    }
    this.skirts(positions, colors, hs, as, side, span, len);

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, this.material);
    // (a local origin: float32 vertices stay precise far from the map's corner)
    mesh.position.set(i0 * cell, -j0 * cell, 0);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    if (!this.paintRoads) {
      const ribbons = this.ribbons(i0 * cell, j0 * cell, CHUNK * cell);
      if (ribbons) {
        mesh.add(ribbons);
      }
    }
    return mesh;
  }

  // ---- The roads' ribbons ----

  private static sampleRoad(road: [number, number][]): RoadSamples {
    const xs: number[] = [];
    const ys: number[] = [];
    let carry = 0;
    for (let k = 0; k < road.length - 1; k++) {
      const [ax, ay] = road[k];
      const [bx, by] = road[k + 1];
      const length = Math.hypot(bx - ax, by - ay);
      let d = carry;
      while (d < length) {
        xs.push(ax + ((bx - ax) * d) / length);
        ys.push(ay + ((by - ay) * d) / length);
        d += ROAD_SAMPLE;
      }
      carry = d - length;
    }
    const last = road.at(-1);
    xs.push(last[0]);
    ys.push(last[1]);
    const n = xs.length;
    const samples: RoadSamples = {
      x: Float64Array.from(xs),
      y: Float64Array.from(ys),
      dx: new Float64Array(n),
      dy: new Float64Array(n),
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
    return samples;
  }

  /**
   * The roads crossing a chunk (its corner and size in map px) as ribbons: a dark edge
   * on each side, laid on the ground; one sample past the chunk's sides so the
   * neighbors join
   */
  private ribbons(x0: number, y0: number, size: number): Mesh | null {
    const island = this.island;
    const positions: number[] = [];
    const colors: number[] = [];
    const margin = ROAD_HALF + ROAD_SAMPLE;
    const inside = (x: number, y: number) =>
      x >= x0 && x <= x0 + size && y >= y0 && y <= y0 + size;
    const cell = island.info.cell;
    const height = (x: number, y: number, fallback: number) =>
      inside(x, y) ||
      island.pointLoaded(Math.round(x / cell), Math.round(y / cell))
        ? island.heightAt(x, y)
        : fallback;
    const edge: Rgb = [
      this.road[0] * 0.55,
      this.road[1] * 0.55,
      this.road[2] * 0.55,
    ];
    const offsets = [
      -ROAD_HALF,
      -ROAD_HALF + ROAD_EDGE,
      ROAD_HALF - ROAD_EDGE,
      ROAD_HALF,
    ];
    for (const road of this.roadSamples) {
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
      for (let k = 0; k < n; k++) {
        const cx = road.x[k];
        const cy = road.y[k];
        const near =
          inside(cx, cy) ||
          (k > 0 && inside(road.x[k - 1], road.y[k - 1])) ||
          (k < n - 1 && inside(road.x[k + 1], road.y[k + 1]));
        if (!near) {
          previous = null;
          continue;
        }
        const center = height(cx, cy, 0);
        // The 4 points across: left edge, left of the core, right of it, right edge
        const nx = -road.dy[k];
        const ny = road.dx[k];
        const row: number[] = [];
        for (const offset of offsets) {
          const px = cx + nx * offset;
          const py = cy + ny * offset;
          const z = Math.max(center, height(px, py, center)) + ROAD_LIFT;
          row.push(px - x0, -(py - y0), z);
        }
        const bridge = (island.attrAt(cx, cy) & ATTR_BRIDGE) !== 0;
        if (previous) {
          const core = bridge || previousBridge ? this.bridge : this.road;
          for (let strip = 0; strip < 3; strip++) {
            const rgb = strip === 1 ? core : edge;
            const a = strip * 3;
            const b = a + 3;
            this.quad(positions, colors, previous, row, a, b, rgb);
          }
        }
        previous = row;
        previousBridge = bridge;
      }
    }
    if (positions.length === 0) {
      return null;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.computeBoundingSphere();
    return new Mesh(geometry, this.ribbonMaterial);
  }

  /** A strip of a ribbon between two rows of points (indices into the rows) */
  private quad(
    positions: number[],
    colors: number[],
    from: number[],
    to: number[],
    a: number,
    b: number,
    rgb: Rgb
  ) {
    const p00 = [from[a], from[a + 1], from[a + 2]];
    const p01 = [from[b], from[b + 1], from[b + 2]];
    const p10 = [to[a], to[a + 1], to[a + 2]];
    const p11 = [to[b], to[b + 1], to[b + 2]];
    const ux = p10[0] - p00[0];
    const uy = p10[1] - p00[1];
    const uz = p10[2] - p00[2];
    const vx = p01[0] - p00[0];
    const vy = p01[1] - p00[1];
    const vz = p01[2] - p00[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    if (nz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const light =
      (nx * SUN.x + ny * SUN.y + nz * SUN.z) / (Math.hypot(nx, ny, nz) || 1);
    const shade = AMBIENT + DIFFUSE * Math.max(0, light);
    const r = Math.min(1, rgb[0] * shade);
    const g = Math.min(1, rgb[1] * shade);
    const bl = Math.min(1, rgb[2] * shade);
    positions.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
    for (let v = 0; v < 6; v++) {
      colors.push(r, g, bl);
    }
  }

  /** A facet: its color by what its points are, lit by the sun */
  private pushTri(
    positions: number[],
    colors: number[],
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    attrs: number[],
    i: number,
    j: number
  ) {
    const count = (flag: number) =>
      (attrs[0] & flag ? 1 : 0) +
      (attrs[1] & flag ? 1 : 0) +
      (attrs[2] & flag ? 1 : 0);
    let rgb: Rgb;
    let lit = true;
    if (count(ATTR_BRIDGE) >= 2) {
      rgb = this.bridge;
    } else if (count(ATTR_LAVA) >= 2) {
      rgb = this.lava;
      lit = false;
    } else if (count(ATTR_WATER) >= 2) {
      const frozen = (attrs[0] & ATTR_BIOME) === this.snowBiome;
      rgb = frozen ? this.ice : this.water;
      lit = false;
    } else if (this.paintRoads && count(ATTR_ROAD) >= 2) {
      rgb = this.road;
    } else {
      // The biome most of its points are in (the first one otherwise)
      const b0 = attrs[0] & ATTR_BIOME;
      const b1 = attrs[1] & ATTR_BIOME;
      const b2 = attrs[2] & ATTR_BIOME;
      rgb = this.colors[b1 === b2 ? b1 : b0];
    }
    // The normal (z up), facing the sky
    const ux = p1[0] - p0[0];
    const uy = p1[1] - p0[1];
    const uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0];
    const vy = p2[1] - p0[1];
    const vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    if (nz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const norm = Math.hypot(nx, ny, nz) || 1;
    const light = (nx * SUN.x + ny * SUN.y + nz * SUN.z) / norm;
    // (a little random per facet, always the same: the faces show)
    const jitter = (Chunks.hash(i, j, p0[1] - p2[1]) - 0.5) * 0.06;
    const shade = lit
      ? AMBIENT + DIFFUSE * Math.max(0, light) + jitter
      : 0.97 + jitter * 0.5;
    const r = Math.min(1, rgb[0] * shade);
    const g = Math.min(1, rgb[1] * shade);
    const b = Math.min(1, rgb[2] * shade);
    positions.push(...p0, ...p1, ...p2);
    colors.push(r, g, b, r, g, b, r, g, b);
  }

  /** Walls hanging under the 4 edges: no sky seen between two levels of detail */
  private skirts(
    positions: number[],
    colors: number[],
    hs: Float32Array,
    as: Uint8Array,
    side: number,
    span: number,
    len: number
  ) {
    const edges: [number, number, number, number][] = [];
    for (let k = 0; k < span; k++) {
      edges.push(
        [k, 0, k + 1, 0],
        [k, span, k + 1, span],
        [0, k, 0, k + 1],
        [span, k, span, k + 1]
      );
    }
    for (const [a0, b0, a1, b1] of edges) {
      const p0 = b0 * side + a0;
      const p1 = b1 * side + a1;
      if (
        as[p0] & ATTR_WATER &&
        as[p1] & ATTR_WATER &&
        hs[p0] <= 0 &&
        hs[p1] <= 0
      ) {
        continue;
      }
      const x0 = a0 * len;
      const y0 = -b0 * len;
      const x1 = a1 * len;
      const y1 = -b1 * len;
      const rgb = this.colors[as[p0] & ATTR_BIOME];
      const r = rgb[0] * 0.6;
      const g = rgb[1] * 0.6;
      const b = rgb[2] * 0.6;
      positions.push(
        x0,
        y0,
        hs[p0],
        x1,
        y1,
        hs[p1],
        x1,
        y1,
        hs[p1] - SKIRT,
        x0,
        y0,
        hs[p0],
        x1,
        y1,
        hs[p1] - SKIRT,
        x0,
        y0,
        hs[p0] - SKIRT
      );
      for (let v = 0; v < 6; v++) {
        colors.push(r, g, b);
      }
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
