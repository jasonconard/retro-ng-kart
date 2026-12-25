import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Vector3,
} from "three";
import { WoodBuilder } from "./wood";
import { PROP_BUILDERS } from "./props";

/**
 * Low-poly props (Nintendo 64 style): palms, trees, rocks, fences, a temple... built
 * from a few faces with their flat shading baked in their colors (the scene has no
 * lights), all in one mesh. Map coordinates (y down), heights in world units.
 */
export type LowPolyType =
  | "palm"
  | "tree"
  | "bush"
  | "rock"
  | "boulder"
  | "basalt"
  | "fence"
  | "temple"
  | "hut"
  | "arch"
  | "torch"
  | "spire"
  | "cactus"
  | "crate"
  | "barrel"
  | "banner"
  | "cliff"
  /** An arena's own props (world/props/: see PROP_BUILDERS) */
  | (string & {});

export interface LowPolyModel {
  type: LowPolyType;
  x: number;
  y: number;
  /** Size factor (1: the usual size) */
  scale?: number;
  /** Degrees, around the vertical axis */
  rotation?: number;
  /** Fences: the posts' positions (map pixels); arches: the other foot */
  points?: [number, number][];
  /** "#rrggbb": the main color (rocks, fences) */
  color?: string;
  /** Cliffs: the top of the wall at each point (world units) */
  tops?: number[];
  /**
   * Nets (Frost Peak's): the height each point's post stands at (world units: the
   * ground along the net smoothed, level with the road along a cliff's brink)
   */
  feet?: number[];
  /**
   * Cliffs: the inner edge of the stone border on their top, a point for each one
   * (it covers the ground's mesh sloping down to the wall)
   */
  inner?: [number, number][];
}

export type Vec = [number, number, number];

/**
 * A prop built elsewhere (an arena's own: world/props/): the builder, the prop's
 * foot (world: x, -map y, ground height), its scale and rotation (radians)
 */
export type PropBuilder = (
  b: LowPolyBuilder,
  origin: Vec,
  scale: number,
  rotation: number,
  model: LowPolyModel
) => void;

/** The sun: from the south-west, high */
export const SUN = new Vector3(-0.45, -0.55, 0.7).normalize();
export const AMBIENT = 0.55;
export const DIFFUSE = 0.6;
/**
 * (hub) Added to a face's pixel-art material (its `hubMaterial`) when its motif runs
 * across the projection (LowPolyBuilder.grainAlong): over any material's number
 */
export const GRAIN_ALONG = 8;
const NO_MATERIALS: ReadonlySet<number> = new Set();

const WOOD = "#8a5a2b";
const WOOD_DARK = "#5e3a1c";
const LEAF = "#3fae3a";
const LEAF_DARK = "#2a7d2c";
const STONE = "#8d8f7a";
const MOSS = "#5f7d3c";
/** The rock's layers on the cliffs (desert reds), their height */
const STRATA = ["#c46c3e", "#a8532f", "#d68c54", "#8c4128", "#b8603a"];
const STRATA_HEIGHT = 3.2;
const CLIFF_BORDER = "#dcb47e";

/** Builds the triangles; `mesh()` merges them */
export class LowPolyBuilder {
  /** The props of textured wood (crates): `wood.mesh()` */
  readonly wood = new WoodBuilder();
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly color = new Color();
  private random: () => number;
  /**
   * The colors stored as they are, unlit (the hub lights them in its shader, by the
   * hour); the bright parts marked to glow (red + 2)
   */
  albedo = false;
  /**
   * (albedo) The colors' gain: over 1 for the pale parts that catch the sky's light
   * too (a white castle's walls turned from the sun still pale, not grey), kept under
   * the glow's threshold (1.5)
   */
  gain = 1;
  /**
   * (hub) The pixel-art material of the faces being built (hub-materials.ts MATERIAL:
   * a grain over their colors; 0, none: the glowing faces never), or picked by their
   * color (`materialOf`, over it): the `hubMaterial` attribute, only on a model that
   * has some
   */
  material = 0;
  materialOf: Readonly<Record<string, number>> | null = null;
  /**
   * (hub) The materials whose motif runs along a face's length (the wood's grain up a
   * post, along a beam): their faces longer across the shader's projection marked
   * + GRAIN_ALONG, the motif turned a quarter there (hub-materials.ts)
   */
  grainAlong: ReadonlySet<number> = NO_MATERIALS;
  /** Each vertex's material, from the first face that had one (null: none yet) */
  private materials: number[] | null = null;

  constructor(
    /** Height of the ground (the physics' relief) at a map position */
    readonly heightAt: (x: number, y: number) => number,
    seed = 1
  ) {
    this.random = LowPolyBuilder.seeded(seed);
  }

  /** A small deterministic random (the props look the same each race) */
  private static seeded(seed: number): () => number {
    let state = seed >>> 0 || 1;
    return () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 4_294_967_296;
    };
  }

  add(model: LowPolyModel) {
    const s = model.scale ?? 1;
    const r = ((model.rotation ?? 0) * Math.PI) / 180;
    const ground = this.heightAt(model.x, model.y);
    // (world: x = map x, y = - map y)
    const origin: Vec = [model.x, -model.y, ground];
    switch (model.type) {
      case "palm": {
        this.palm(origin, s, r);
        break;
      }
      case "tree": {
        this.tree(origin, s, r);
        break;
      }
      case "bush": {
        this.blob(
          [origin[0], origin[1], origin[2] + 2 * s],
          4 * s,
          3 * s,
          LEAF
        );
        this.blob(
          [origin[0] + 3 * s, origin[1] + 1 * s, origin[2] + 1.5 * s],
          3 * s,
          2.4 * s,
          LEAF_DARK
        );
        break;
      }
      case "rock": {
        this.blob(
          [origin[0], origin[1], origin[2] + 2 * s],
          6 * s,
          4.5 * s,
          model.color ?? "#6f6a72"
        );
        break;
      }
      case "boulder": {
        this.blob(
          [origin[0], origin[1], origin[2] + 5 * s],
          10 * s,
          9 * s,
          model.color ?? "#4b4450"
        );
        break;
      }
      case "basalt": {
        this.basalt(origin, s);
        break;
      }
      case "fence": {
        this.fence(model.points ?? [], s, model.color ?? WOOD);
        break;
      }
      case "temple": {
        this.temple(origin, s, r);
        break;
      }
      case "hut": {
        this.hut(origin, s, r);
        break;
      }
      case "arch": {
        this.arch(model, s);
        break;
      }
      case "torch": {
        this.torch(origin, s);
        break;
      }
      case "spire": {
        this.spire(origin, s, model.color ?? "#3b3238");
        break;
      }
      case "cactus": {
        this.cactus(origin, s, r);
        break;
      }
      case "crate": {
        // (textured wood: in its own mesh)
        this.wood.crate(origin, 11 * s, r);
        break;
      }
      case "barrel": {
        this.barrel(origin, s);
        break;
      }
      case "banner": {
        this.banner(origin, s, model.color ?? "#d8342f");
        break;
      }
      case "cliff": {
        this.cliff(model.points ?? [], model.tops ?? [], model.inner);
        break;
      }
      default: {
        PROP_BUILDERS[model.type]?.(this, origin, s, r, model);
      }
    }
  }

  /** The vertices added so far (3 per triangle) */
  get vertexCount(): number {
    return this.positions.length / 3;
  }

  /** Moves the vertices added since `from` (a vertexCount) up by `dz` */
  lift(from: number, dz: number) {
    for (let i = from * 3 + 2; i < this.positions.length; i += 3) {
      this.positions[i] += dz;
    }
  }

  /** Scales the vertices added since `from` (a vertexCount) about the foot by `k` */
  resize(from: number, k: number) {
    for (let i = from * 3; i < this.positions.length; i++) {
      this.positions[i] *= k;
    }
  }

  /** Moves the vertices added since `from` (a vertexCount) by (dx, dy) */
  shift(from: number, dx: number, dy: number) {
    for (let i = from * 3; i < this.positions.length; i += 3) {
      this.positions[i] += dx;
      this.positions[i + 1] += dy;
    }
  }

  /**
   * Turns the vertices added since `from` (a vertexCount) by `angle` (radians) round
   * the vertical axis through `c`, and grows them `factor` times from it
   */
  turn(from: number, c: Vec, angle: number, factor = 1) {
    const cos = Math.cos(angle) * factor;
    const sin = Math.sin(angle) * factor;
    for (let i = from * 3; i < this.positions.length; i += 3) {
      const x = this.positions[i] - c[0];
      const y = this.positions[i + 1] - c[1];
      this.positions[i] = c[0] + x * cos - y * sin;
      this.positions[i + 1] = c[1] + x * sin + y * cos;
      this.positions[i + 2] = c[2] + (this.positions[i + 2] - c[2]) * factor;
    }
  }

  /**
   * Leans the vertices added since `from` (a vertexCount) by `angle` (radians) round the
   * horizontal axis (y) through the origin: over 0, their top goes to +x
   */
  tilt(from: number, angle: number) {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    for (let i = from * 3; i < this.positions.length; i += 3) {
      const [x, z] = [this.positions[i], this.positions[i + 2]];
      this.positions[i] = x * cos + z * sin;
      this.positions[i + 2] = z * cos - x * sin;
    }
  }

  mesh(): Mesh | null {
    if (this.positions.length === 0) {
      return null;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute(this.positions, 3)
    );
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    if (this.materials) {
      geometry.setAttribute(
        "hubMaterial",
        new Float32BufferAttribute(this.materials, 1)
      );
    }
    geometry.computeBoundingSphere();
    const material = new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
    });
    return new Mesh(geometry, material);
  }

  // ---- Shapes ----

  private palm(o: Vec, s: number, r: number) {
    // A trunk bending away, in rings
    const lean = 7 * s;
    const height = 26 * s;
    const rings = 6;
    let previous: Vec = o;
    for (let i = 1; i <= rings; i++) {
      const t = i / rings;
      const bend = lean * t * t;
      const point: Vec = [
        o[0] + Math.cos(r) * bend,
        o[1] + Math.sin(r) * bend,
        o[2] + height * t,
      ];
      this.prism(
        previous,
        point,
        (1.9 - 0.7 * ((i - 1) / rings)) * s,
        (1.9 - 0.7 * t) * s,
        6,
        i % 2 ? WOOD : WOOD_DARK
      );
      previous = point;
    }
    const top = previous;
    // Fronds drooping all around
    const fronds = 7;
    for (let i = 0; i < fronds; i++) {
      const a = (i / fronds) * Math.PI * 2 + this.random() * 0.4;
      this.frond(
        top,
        a,
        (13 + this.random() * 4) * s,
        4.2 * s,
        i % 2 ? LEAF : LEAF_DARK
      );
    }
    // Coconuts
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      this.blob(
        [
          top[0] + Math.cos(a) * 1.6 * s,
          top[1] + Math.sin(a) * 1.6 * s,
          top[2] - 1.2 * s,
        ],
        1.1 * s,
        1.1 * s,
        "#6b4a24",
        0
      );
    }
  }

  /** A leaf: a strip going out from `top` and falling, wide in its middle */
  private frond(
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
      points.push([
        top[0] + dir[0] * out,
        top[1] + dir[1] * out,
        top[2] - drop,
      ]);
    }
    for (let i = 0; i < steps; i++) {
      const w0 = width * Math.sin((i / steps) * Math.PI) * 0.5 + 0.15;
      const w1 = width * Math.sin(((i + 1) / steps) * Math.PI) * 0.5 + 0.15;
      const a0 = points[i];
      const a1 = points[i + 1];
      const l0: Vec = [a0[0] + side[0] * w0, a0[1] + side[1] * w0, a0[2] - 0.6];
      const r0: Vec = [a0[0] - side[0] * w0, a0[1] - side[1] * w0, a0[2] - 0.6];
      const l1: Vec = [a1[0] + side[0] * w1, a1[1] + side[1] * w1, a1[2] - 0.6];
      const r1: Vec = [a1[0] - side[0] * w1, a1[1] - side[1] * w1, a1[2] - 0.6];
      // (a V: the spine above the edges)
      this.tri(a0, l0, l1, color, true);
      this.tri(a0, l1, a1, color, true);
      this.tri(a0, a1, r1, color, true);
      this.tri(a0, r1, r0, color, true);
    }
  }

  private tree(o: Vec, s: number, r: number) {
    const top: Vec = [o[0], o[1], o[2] + 16 * s];
    this.prism(o, top, 2.4 * s, 1.6 * s, 5, WOOD_DARK);
    this.blob([top[0], top[1], top[2] + 5 * s], 12 * s, 8 * s, LEAF_DARK);
    this.blob(
      [
        top[0] + Math.cos(r) * 6 * s,
        top[1] + Math.sin(r) * 6 * s,
        top[2] + 9 * s,
      ],
      8 * s,
      6 * s,
      LEAF
    );
    this.blob(
      [
        top[0] - Math.cos(r) * 5 * s,
        top[1] - Math.sin(r) * 4 * s,
        top[2] + 3 * s,
      ],
      7 * s,
      5 * s,
      "#4cbb44"
    );
  }

  /** Hexagonal columns, the middle ones higher */
  private basalt(o: Vec, s: number) {
    const columns = 5 + Math.floor(this.random() * 3);
    for (let i = 0; i < columns; i++) {
      const a = this.random() * Math.PI * 2;
      const d = i === 0 ? 0 : (3 + this.random() * 4) * s;
      const x = o[0] + Math.cos(a) * d;
      const y = o[1] + Math.sin(a) * d;
      const base = this.heightAt(x, -y) - 2;
      const h = (8 + this.random() * 14 - d * 0.8) * s;
      this.prism(
        [x, y, base],
        [x, y, base + Math.max(4, h)],
        2.6 * s,
        2.6 * s,
        6,
        "#3e3a44",
        "#6a6470"
      );
    }
  }

  private fence(points: [number, number][], s: number, color: string) {
    const posts: Vec[] = points.map(([x, y]) => [x, -y, this.heightAt(x, y)]);
    for (const p of posts) {
      this.box(p, 1.4 * s, 1.4 * s, 7 * s, 0, color);
    }
    for (let i = 0; i + 1 < posts.length; i++) {
      const a = posts[i];
      const b = posts[i + 1];
      for (const z of [3, 5.6]) {
        this.prism(
          [a[0], a[1], a[2] + z * s],
          [b[0], b[1], b[2] + z * s],
          0.5 * s,
          0.5 * s,
          4,
          i % 2 ? color : WOOD_DARK
        );
      }
    }
  }

  /** A stepped pyramid, its stairs facing `r`, a shrine on top */
  private temple(o: Vec, s: number, r: number) {
    const steps = 4;
    let z = o[2] - 3;
    for (let i = 0; i < steps; i++) {
      const size = (60 - i * 12) * s;
      const h = 9 * s;
      this.box([o[0], o[1], z], size, size, h, r, i % 2 ? STONE : MOSS);
      z += h;
    }
    // The stairs, up the front
    const dir: Vec = [Math.cos(r), Math.sin(r), 0];
    for (let i = 0; i < steps * 2; i++) {
      const out = (30 - i * 3) * s;
      this.box(
        [o[0] + dir[0] * out, o[1] + dir[1] * out, o[2] - 3 + i * 4.5 * s],
        10 * s,
        12 * s,
        4.5 * s,
        r,
        "#a7a68f"
      );
    }
    // The shrine: dark door, roof
    this.box([o[0], o[1], z], 14 * s, 14 * s, 10 * s, r, "#6f705e");
    this.box(
      [o[0] + dir[0] * 7.2 * s, o[1] + dir[1] * 7.2 * s, z],
      1 * s,
      5 * s,
      7 * s,
      r,
      "#1c1a16"
    );
    this.pyramid([o[0], o[1], z + 10 * s], 18 * s, 8 * s, r, "#8b3b2b");
    // Torches on each side of the stairs
    const side: Vec = [-dir[1], dir[0], 0];
    for (const k of [-1, 1]) {
      this.torch(
        [
          o[0] + dir[0] * 38 * s + side[0] * 9 * s * k,
          o[1] + dir[1] * 38 * s + side[1] * 9 * s * k,
          o[2],
        ],
        s
      );
    }
  }

  private hut(o: Vec, s: number, r: number) {
    // Stilts, the floor, the walls, a straw roof
    for (const [dx, dy] of [
      [-7, -7],
      [7, -7],
      [-7, 7],
      [7, 7],
    ]) {
      const c = Math.cos(r);
      const sn = Math.sin(r);
      this.box(
        [
          o[0] + (dx * c - dy * sn) * s,
          o[1] + (dx * sn + dy * c) * s,
          o[2] - 2,
        ],
        1.2 * s,
        1.2 * s,
        6 * s,
        r,
        WOOD_DARK
      );
    }
    this.box([o[0], o[1], o[2] + 4 * s], 18 * s, 18 * s, 1.4 * s, r, WOOD);
    this.box([o[0], o[1], o[2] + 5.4 * s], 14 * s, 14 * s, 8 * s, r, "#b08a4e");
    this.pyramid([o[0], o[1], o[2] + 13 * s], 24 * s, 11 * s, r, "#d8b75a");
  }

  /** A rock arch across the road: from (x, y) to its other foot */
  private arch(model: LowPolyModel, s: number) {
    const [fx, fy] = model.points?.[0] ?? [model.x + 80, model.y];
    const a: Vec = [model.x, -model.y, this.heightAt(model.x, model.y)];
    const b: Vec = [fx, -fy, this.heightAt(fx, fy)];
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const rise = span * 0.55 * s;
    const blocks = 11;
    const color = model.color ?? "#5b4f4a";
    for (let i = 0; i <= blocks; i++) {
      const t = i / blocks;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      const base = a[2] + (b[2] - a[2]) * t;
      const z = base + Math.sin(t * Math.PI) * rise;
      const size = (11 + this.random() * 4) * s;
      this.blob([x, y, z], size, size * 0.85, i % 2 ? color : "#6e625b");
    }
    // Its feet, down to the ground
    for (const foot of [a, b]) {
      this.blob([foot[0], foot[1], foot[2] + 6 * s], 13 * s, 10 * s, color);
    }
  }

  /** A tall jagged rock (the volcano's peaks): stacked, leaning, narrowing */
  private spire(o: Vec, s: number, color: string) {
    const levels = 4;
    const height = 46 * s;
    let previous: Vec = [o[0], o[1], o[2] - 4];
    let radius = 11 * s;
    for (let i = 1; i <= levels; i++) {
      const t = i / levels;
      const point: Vec = [
        o[0] + (this.random() - 0.5) * 5 * s,
        o[1] + (this.random() - 0.5) * 5 * s,
        o[2] + height * t,
      ];
      const next =
        i === levels ? 0.6 * s : radius * (0.62 + this.random() * 0.12);
      this.prism(
        previous,
        point,
        radius,
        next,
        5,
        i % 2 ? color : "#4a3f45",
        "#5a4c50"
      );
      previous = point;
      radius = next;
    }
  }

  /**
   * A rock wall along the points, from under the ground to its tops, in layers of
   * rock (strata: the same heights all round)
   */
  private cliff(
    points: [number, number][],
    tops: number[],
    inner?: [number, number][]
  ) {
    const base = (x: number, y: number) =>
      Math.min(
        this.heightAt(x, y),
        this.heightAt(x + 4, y),
        this.heightAt(x - 4, y),
        this.heightAt(x, y + 4),
        this.heightAt(x, y - 4)
      ) - 1;
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      const ta = tops[i] ?? 0;
      const tb = tops[i + 1] ?? ta;
      const bottom = Math.min(base(ax, ay), base(bx, by));
      const first = Math.floor(bottom / STRATA_HEIGHT);
      const last = Math.ceil(Math.max(ta, tb) / STRATA_HEIGHT);
      for (let level = first; level < last; level++) {
        const z0 = Math.max(bottom, level * STRATA_HEIGHT);
        const z1 = (level + 1) * STRATA_HEIGHT;
        // (each side clipped to its top: a ramp's side goes down to nothing)
        const a0 = Math.min(z0, ta);
        const b0 = Math.min(z0, tb);
        const a1 = Math.min(z1, ta);
        const b1 = Math.min(z1, tb);
        if (a1 - a0 <= 0.01 && b1 - b0 <= 0.01) {
          continue;
        }
        const color =
          STRATA[((level % STRATA.length) + STRATA.length) % STRATA.length];
        const p0: Vec = [ax, -ay, a0];
        const p1: Vec = [bx, -by, b0];
        const p2: Vec = [bx, -by, b1];
        const p3: Vec = [ax, -ay, a1];
        this.tri(p0, p1, p2, color, true);
        this.tri(p0, p2, p3, color, true);
      }
      const ia = inner?.[i];
      const ib = inner?.[i + 1];
      if (ia && ib && Math.max(ta, tb) > 0.5) {
        // The border, a little over the top (seen from the karts on it)
        const lift = 0.15;
        const o0: Vec = [ax, -ay, ta + lift];
        const o1: Vec = [bx, -by, tb + lift];
        const i1: Vec = [ib[0], -ib[1], tb + lift];
        const i0: Vec = [ia[0], -ia[1], ta + lift];
        this.tri(o0, o1, i1, CLIFF_BORDER, true);
        this.tri(o0, i1, i0, CLIFF_BORDER, true);
      }
    }
  }

  /** A saguaro: a ribbed trunk, two arms bending up */
  private cactus(o: Vec, s: number, r: number) {
    const green = "#4f9a3c";
    const dark = "#3b7a2e";
    const top: Vec = [o[0], o[1], o[2] + 15 * s];
    this.prism([o[0], o[1], o[2] - 1], top, 2 * s, 1.8 * s, 6, green, dark);
    this.blob([top[0], top[1], top[2]], 1.8 * s, 1.4 * s, green, 0.1);
    for (const [side, low, high] of [
      [1, 6, 11],
      [-1, 8, 13],
    ]) {
      const dx = Math.cos(r) * side;
      const dy = Math.sin(r) * side;
      const elbow: Vec = [o[0] + dx * 5 * s, o[1] + dy * 5 * s, o[2] + low * s];
      this.prism(
        [o[0] + dx * 1.2 * s, o[1] + dy * 1.2 * s, o[2] + (low - 1.5) * s],
        elbow,
        1.2 * s,
        1.2 * s,
        5,
        dark
      );
      const tip: Vec = [elbow[0], elbow[1], o[2] + high * s];
      this.prism(elbow, tip, 1.3 * s, 1.1 * s, 5, green, dark);
      this.blob(tip, 1.1 * s, 0.9 * s, green, 0.1);
    }
  }

  /** A red oil barrel, two dark hoops */
  private barrel(o: Vec, s: number) {
    const top = o[2] + 10 * s;
    this.prism(
      [o[0], o[1], o[2] - 0.5],
      [o[0], o[1], top],
      4 * s,
      4 * s,
      8,
      "#c4362c",
      "#8e231c"
    );
    for (const z of [2.5, 7.5]) {
      this.prism(
        [o[0], o[1], o[2] + (z - 0.5) * s],
        [o[0], o[1], o[2] + (z + 0.5) * s],
        4.25 * s,
        4.25 * s,
        8,
        "#3a2a26"
      );
    }
  }

  /** A pole and its pennant */
  private banner(o: Vec, s: number, color: string) {
    const top: Vec = [o[0], o[1], o[2] + 22 * s];
    this.prism(o, top, 0.5 * s, 0.4 * s, 5, "#e8e2d4");
    const a: Vec = [top[0], top[1], top[2] - 0.5 * s];
    const b: Vec = [top[0], top[1], top[2] - 7 * s];
    const tip: Vec = [top[0] + 10 * s, top[1] + 1.5 * s, top[2] - 3.5 * s];
    this.tri(a, b, tip, color, true);
    this.blob(
      [top[0], top[1], top[2] + 0.6 * s],
      0.9 * s,
      0.9 * s,
      "#f6c84a",
      0.1
    );
  }

  private torch(o: Vec, s: number) {
    this.prism(o, [o[0], o[1], o[2] + 9 * s], 0.8 * s, 0.6 * s, 5, WOOD_DARK);
    this.pyramid([o[0], o[1], o[2] + 9 * s], 3 * s, -2 * s, 0, "#3a2a1c");
    this.blob(
      [o[0], o[1], o[2] + 10.5 * s],
      1.6 * s,
      2.4 * s,
      "#ffb43a",
      0,
      true
    );
  }

  // ---- Primitives ----

  /** A rough ball (an icosahedron, its points moved at random): rocks, leaves */
  blob(
    c: Vec,
    radius: number,
    height: number,
    color: string,
    roughness = 0.28,
    bright = false
  ) {
    const t = (1 + Math.sqrt(5)) / 2;
    const raw: Vec[] = [
      [-1, t, 0],
      [1, t, 0],
      [-1, -t, 0],
      [1, -t, 0],
      [0, -1, t],
      [0, 1, t],
      [0, -1, -t],
      [0, 1, -t],
      [t, 0, -1],
      [t, 0, 1],
      [-t, 0, -1],
      [-t, 0, 1],
    ];
    const n = Math.hypot(1, t);
    const v: Vec[] = raw.map(([x, y, z]) => {
      const k = 1 + (this.random() * 2 - 1) * roughness;
      return [
        c[0] + (x / n) * radius * k,
        c[1] + (y / n) * radius * k,
        c[2] + (z / n) * height * k,
      ];
    });
    const faces = [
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
    for (const [i, j, k] of faces) {
      this.tri(v[i], v[j], v[k], color, false, bright);
    }
  }

  /**
   * A column from a to b, `sides` faces, its radius from ra to rb. Open at a (in the
   * ground, or in another piece), unless `closed`: a piece seen from under, or tipped over
   */
  prism(
    a: Vec,
    b: Vec,
    ra: number,
    rb: number,
    sides: number,
    color: string,
    topColor?: string,
    closed = false
  ) {
    const axis = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const helper =
      Math.abs(axis.z) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
    const u = new Vector3().crossVectors(axis, helper).normalize();
    const w = new Vector3().crossVectors(axis, u).normalize();
    const ring = (c: Vec, radius: number): Vec[] =>
      Array.from({ length: sides }, (_, i) => {
        const angle = (i / sides) * Math.PI * 2;
        const cos = Math.cos(angle) * radius;
        const sin = Math.sin(angle) * radius;
        return [
          c[0] + u.x * cos + w.x * sin,
          c[1] + u.y * cos + w.y * sin,
          c[2] + u.z * cos + w.z * sin,
        ];
      });
    const bottom = ring(a, ra);
    const top = ring(b, rb);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.tri(bottom[i], bottom[j], top[j], color);
      this.tri(bottom[i], top[j], top[i], color);
    }
    for (let i = 1; i + 1 < sides; i++) {
      this.tri(top[0], top[i], top[i + 1], topColor ?? color);
    }
    for (let i = 1; closed && i + 1 < sides; i++) {
      this.tri(bottom[0], bottom[i + 1], bottom[i], color);
    }
  }

  /** A box standing on (x, y, z), turned by r; no underside unless `closed` */
  box(
    o: Vec,
    sx: number,
    sy: number,
    sz: number,
    r: number,
    color: string,
    closed = false
  ) {
    const c = Math.cos(r);
    const sn = Math.sin(r);
    const corner = (dx: number, dy: number, dz: number): Vec => [
      o[0] + (dx * c - dy * sn),
      o[1] + (dx * sn + dy * c),
      o[2] + dz,
    ];
    const x = sx / 2;
    const y = sy / 2;
    const p = [
      corner(-x, -y, 0),
      corner(x, -y, 0),
      corner(x, y, 0),
      corner(-x, y, 0),
      corner(-x, -y, sz),
      corner(x, -y, sz),
      corner(x, y, sz),
      corner(-x, y, sz),
    ];
    const quads = [
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
      ...(closed ? [[3, 2, 1, 0]] : []),
    ];
    for (const [i, j, k, l] of quads) {
      this.tri(p[i], p[j], p[k], color);
      this.tri(p[i], p[k], p[l], color);
    }
  }

  /** A four-sided roof, its tip `height` above (below if negative) its base */
  pyramid(o: Vec, size: number, height: number, r: number, color: string) {
    const c = Math.cos(r);
    const sn = Math.sin(r);
    const h = size / 2;
    const corners: Vec[] = [
      [-h, -h],
      [h, -h],
      [h, h],
      [-h, h],
    ].map(([dx, dy]) => [
      o[0] + dx * c - dy * sn,
      o[1] + dx * sn + dy * c,
      o[2],
    ]);
    const tip: Vec = [o[0], o[1], o[2] + height];
    for (let i = 0; i < 4; i++) {
      this.tri(corners[i], corners[(i + 1) % 4], tip, color);
    }
  }

  /**
   * A triangle with its flat shading: lit by the sun (both sides for the thin leaves),
   * a little random so the faces show
   */
  tri(a: Vec, b: Vec, c: Vec, color: string, twoSided = false, bright = false) {
    const ab = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const ac = new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const normal = ab.cross(ac).normalize();
    let light = normal.dot(SUN);
    if (twoSided) {
      light = Math.abs(light);
    }
    const jitter = (this.random() - 0.5) * 0.06;
    let shade = bright ? 1 : AMBIENT + DIFFUSE * Math.max(0, light) + jitter;
    if (this.albedo) {
      shade = bright ? 1 : 1 + jitter;
    }
    // (as the textures: the colors as they are, the renderer outputs them so)
    this.color.setStyle(color, LinearSRGBColorSpace);
    const gain = this.albedo && !bright ? Math.min(this.gain, 1.4) : 1;
    const top = Math.max(1, gain);
    const r =
      Math.min(top, this.color.r * shade * gain) +
      (this.albedo && bright ? 2 : 0);
    const g = Math.min(top, this.color.g * shade * gain);
    const bl = Math.min(top, this.color.b * shade * gain);
    let material = bright ? 0 : (this.materialOf?.[color] ?? this.material);
    if (this.grainAlong.has(material) && grainAcross(a, b, c, normal)) {
      material += GRAIN_ALONG;
    }
    if (material !== 0 && !this.materials) {
      this.materials = Array.from<number>({ length: this.vertexCount }).fill(0);
    }
    this.materials?.push(material, material, material);
    this.positions.push(...a, ...b, ...c);
    this.colors.push(r, g, bl, r, g, bl, r, g, bl);
  }
}

/**
 * Whether a face is longer along the second axis of its grain's projection (the
 * shader's: along its normal's main axis, z: (x, y), x: (y, z), y: (x, z)) than along
 * the first, its motif to be turned a quarter to run along it
 */
function grainAcross(a: Vec, b: Vec, c: Vec, normal: Vector3): boolean {
  const n = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)];
  let axes: [number, number] = [0, 2];
  if (n[2] >= Math.max(n[0], n[1])) {
    axes = [0, 1];
  } else if (n[0] >= n[1]) {
    axes = [1, 2];
  }
  const extent = (k: number) =>
    Math.max(a[k], b[k], c[k]) - Math.min(a[k], b[k], c[k]);
  return extent(axes[1]) > extent(axes[0]);
}

/** All the props of a circuit in one mesh */
export function buildLowPoly(
  models: LowPolyModel[],
  heightAt: (x: number, y: number) => number
): Object3D | null {
  const builder = new LowPolyBuilder(heightAt, 7);
  for (const model of models) {
    builder.add(model);
  }
  const meshes = [builder.mesh(), builder.wood.mesh()].filter(
    (mesh): mesh is Mesh => mesh !== null
  );
  if (meshes.length === 0) {
    return null;
  }
  const group = new Group();
  group.add(...meshes);
  return group;
}
