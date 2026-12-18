import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Texture,
  TextureLoader,
  Vector3,
} from "three";
import {
  AntiGravity,
  AntiGravityFold,
  AntiGravityZone,
  crossSection,
  CrossPoint,
  FoldPoint,
  foldSection,
  FoldTrack,
} from "./antigravity";

/** Over the ground (world units): the surface drawn in front of the flat map */
const LIFT = 0.12;
/** The wall's back: its lip's width past the curbs (map px) */
const LIP = 3;
/** Columns of the curled part of the road (its arc) */
const ARC_COLUMNS = 10;
/** The neon lines: their width (map px), over the surface (world units) */
const NEON_WIDTH = 1.6;
const NEON_LIFT = 0.25;
const NEON_COLOR = "#38e8ff";
/** The neon's pulse: period (ms), its low share */
const NEON_PERIOD = 900;
const NEON_LOW = 0.55;
/**
 * At night (setNight 1: the island's), the neon brighter (its color this much more,
 * toward white) and its pulse's low share this high: read from afar in the dark
 */
const NEON_NIGHT_BOOST = 0.8;
const NEON_NIGHT_LOW = 0.85;
/** The wall's back: its color, its outer face's shade */
const BACK_COLOR = [0.2, 0.24, 0.34];
const BACK_SIDE_SHADE = 0.7;
/**
 * A fold's sheet: its columns' spacing along the edge, its rows' across past its arc
 * (map px), its arc's rows
 */
const FOLD_COLUMN = 8;
const FOLD_ROW = 12;
const FOLD_ARC_ROWS = 8;
/** A bordered lane's neon lines: a point this often along its borders (map px) */
const LANE_NEON_STEP = 4;
const LANE_NEON_WIDTH = 3;
/**
 * Its chevrons: one every this many px along it, half its width, how far back its
 * arms lean (px along the lane a px across), its line's width, its arms' rows, the
 * lane's ends left clear (their hazard stripes)
 */
const LANE_CHEVRON_STEP = 30;
const LANE_CHEVRON_HALF = 30;
const LANE_CHEVRON_SLANT = 0.8;
const LANE_CHEVRON_WIDE = 5;
const LANE_CHEVRON_ROWS = 4;
const LANE_CHEVRON_END = 8;
/** Its sides and lip (the gap between the sheet and the wall it stands out from) */
const FOLD_SIDE_COLOR = [0.09, 0.08, 0.16];
/** A kart's glow on the surface (world units): length behind, width; its color */
const GLOW_LENGTH = 22;
const GLOW_WIDTH = 11;
const GLOW_COLOR = "#4fb8ff";
/** Its strength at least for a glow (the bank's share) */
const GLOW_FROM = 0.15;

/** Where a map point (map px) reads the surface's texture: u, v */
export type SurfaceUv = (x: number, y: number) => [number, number];

/**
 * The surface's options (the island's: tools/hub/circuit_features.py lays a circuit's
 * sections on it; the races give none)
 */
export interface SurfaceOptions {
  /** Where a map point reads the texture (default: the map's own place on it) */
  uv?: SurfaceUv;
  /** The ground's height under a point of the centreline (world units; default 0) */
  base?: (x: number, y: number) => number;
}

/**
 * The anti-gravity sections drawn: the road curled up (the circuit's map on it, as
 * the flat ground shows it), the wall's back (a lip and its outer face down to the
 * ground), neon lines along its edges (pulsing), a bluish glow trailing under each
 * kart driving on it. Low poly: a few hundred quads per section, no shader.
 */
export class AntiGravityView {
  private readonly meshes: Mesh[] = [];
  private readonly neonMaterial: MeshBasicMaterial;
  private readonly surfaceMaterial: MeshBasicMaterial;
  private readonly backMaterial: MeshBasicMaterial;
  private readonly glowMaterial: MeshBasicMaterial;
  private readonly glowTexture: CanvasTexture;
  private readonly glowGeometry: PlaneGeometry;
  private readonly glows: Mesh[] = [];
  /** The folds' own materials and textures (their images) */
  private readonly foldMaterials: MeshBasicMaterial[] = [];
  private readonly foldTextures: Texture[] = [];
  private readonly turn = new Quaternion();
  private readonly up = new Vector3();
  private readonly z = new Vector3(0, 0, 1);
  /** The night's share (setNight) */
  private night = 0;
  /** The neon lines' color: the sections' own (the first one's), or the cyan */
  private readonly neonColor: string;

  constructor(
    private readonly scene: Object3D,
    readonly track: AntiGravity,
    mapTexture: Texture | null,
    mapWidth: number,
    mapHeight: number,
    options: SurfaceOptions = {}
  ) {
    this.surfaceMaterial = new MeshBasicMaterial({
      map: mapTexture,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.backMaterial = new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
    });
    this.neonColor = track.zones.find((zone) => zone.neon)?.neon ?? NEON_COLOR;
    this.neonMaterial = new MeshBasicMaterial({
      color: this.neonColor,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    for (const sample of track.samples()) {
      const geometries = AntiGravityView.surface(
        sample,
        mapWidth,
        mapHeight,
        options
      );
      this.add(geometries.surface, this.surfaceMaterial);
      this.add(geometries.back, this.backMaterial);
      this.add(geometries.neon, this.neonMaterial);
    }
    for (const sample of track.foldSamples()) {
      const geometries = AntiGravityView.foldSheet(sample, mapWidth, mapHeight);
      this.add(geometries.surface, this.foldMaterial(sample));
      this.add(geometries.back, this.backMaterial);
      this.add(geometries.neon, this.neonMaterial);
    }
    this.glowTexture = AntiGravityView.glowTexture();
    this.glowMaterial = new MeshBasicMaterial({
      map: this.glowTexture,
      color: GLOW_COLOR,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    this.glowGeometry = new PlaneGeometry(GLOW_WIDTH, GLOW_LENGTH);
    // (its bright end at the kart, trailing behind it: +y the kart's way)
    this.glowGeometry.translate(0, -GLOW_LENGTH * 0.35, 0);
    // (the first kart's glow made now, hidden: its shaders compiled with the
    // surface's, not at once the first time a kart rides up the wall)
    this.glowMesh(0).visible = false;
  }

  /**
   * The wall's opaque materials (the road on it, its back, the folds' sheets): the
   * island's mist set on them (the neon and the glows, additive, kept clear)
   */
  solidMaterials(): MeshBasicMaterial[] {
    return [this.surfaceMaterial, this.backMaterial, ...this.foldMaterials];
  }

  /** The kart number `index`'s glow mesh (made on its first use) */
  private glowMesh(index: number): Mesh {
    let mesh = this.glows[index];
    if (!mesh) {
      mesh = new Mesh(this.glowGeometry, this.glowMaterial.clone());
      mesh.renderOrder = 2;
      this.glows[index] = mesh;
      this.scene.add(mesh);
    }
    return mesh;
  }

  /** A fold's sheet's material: its own image (once loaded), or the map's */
  private foldMaterial(sample: FoldTrack) {
    const url = sample.fold.texture;
    if (!url) {
      return this.surfaceMaterial;
    }
    const material = new MeshBasicMaterial({
      side: DoubleSide,
      visible: false,
      // (a bordered lane's image is clear off the lane on its flat ends)
      alphaTest: sample.fold.lane ? 0.5 : 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.foldMaterials.push(material);
    const texture = new TextureLoader().load(url, () => {
      material.visible = true;
    });
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    // (its texture set at once, hidden until loaded: the material's shaders the same
    // before and after, compiled in advance; set on its load they would be made again,
    // at once, as it shows)
    material.map = texture;
    this.foldTextures.push(texture);
    return material;
  }

  private add(geometry: BufferGeometry, material: MeshBasicMaterial) {
    const mesh = new Mesh(geometry, material);
    this.meshes.push(mesh);
    this.scene.add(mesh);
  }

  /**
   * The kart number `index`'s glow: at the surface's point (world), its normal, the
   * kart's heading (world radians, 0 along +x), the bank's share (none: hidden)
   */
  glow(
    index: number,
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    heading: number,
    strength: number
  ) {
    let mesh = this.glows[index];
    if (strength < GLOW_FROM) {
      if (mesh) {
        mesh.visible = false;
      }
      return;
    }
    mesh = this.glowMesh(index);
    mesh.visible = true;
    mesh.position.set(x + nx * 0.3, y + ny * 0.3, z + nz * 0.3);
    // Turned to the heading (its +y the kart's way), then laid on the surface
    this.turn.setFromAxisAngle(this.z, heading - Math.PI / 2);
    this.up.set(nx, ny, nz);
    mesh.quaternion.setFromUnitVectors(this.z, this.up).multiply(this.turn);
    (mesh.material as MeshBasicMaterial).opacity = Math.min(1, strength * 1.2);
  }

  /**
   * The surface's texture (the island's decals' page: it may arrive after the meshes
   * are built)
   */
  setMap(texture: Texture | null) {
    if (this.surfaceMaterial.map !== texture) {
      this.surfaceMaterial.map = texture;
      this.surfaceMaterial.needsUpdate = true;
    }
  }

  /**
   * The surface, the folds' own images and the back tinted by a light (the island's
   * hour: unlit otherwise; the neon lines stay bright)
   */
  setLight(light: Color) {
    this.surfaceMaterial.color.copy(light);
    this.backMaterial.color.copy(light);
    for (const material of this.foldMaterials) {
      material.color.copy(light);
    }
  }

  /**
   * The night's share (0..1: the island's hour; the races keep 0): the neon lines
   * brighter and steadier in the dark
   */
  setNight(night: number) {
    if (night === this.night) {
      return;
    }
    this.night = night;
    this.neonMaterial.color
      .set(this.neonColor)
      .multiplyScalar(1 + NEON_NIGHT_BOOST * night);
  }

  /** Every frame: the neon pulses */
  render(now: number) {
    const wave = 0.5 + 0.5 * Math.sin((now / NEON_PERIOD) * Math.PI * 2);
    const low = NEON_LOW + (NEON_NIGHT_LOW - NEON_LOW) * this.night;
    this.neonMaterial.opacity = low + (1 - low) * wave;
  }

  dispose() {
    for (const mesh of this.meshes) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    for (const mesh of this.glows) {
      if (mesh) {
        this.scene.remove(mesh);
        (mesh.material as MeshBasicMaterial).dispose();
      }
    }
    this.glowGeometry.dispose();
    for (const material of this.foldMaterials) {
      material.dispose();
    }
    for (const texture of this.foldTextures) {
      texture.dispose();
    }
    this.glowTexture.dispose();
    this.glowMaterial.dispose();
    this.neonMaterial.dispose();
    this.backMaterial.dispose();
    // (the map's texture is the ground's: not ours)
    this.surfaceMaterial.dispose();
  }

  /**
   * A section's meshes: the road's surface (a grid along its points and across its
   * columns, the map's texture at each point's unfolded place), the wall's back and
   * the neon lines
   */
  static surface(
    sample: {
      zone: AntiGravityZone;
      xs: Float64Array;
      ys: Float64Array;
      wx: Float64Array;
      wy: Float64Array;
      arc: Float64Array;
      length: number;
    },
    mapWidth: number,
    mapHeight: number,
    options: SurfaceOptions = {}
  ): { surface: BufferGeometry; back: BufferGeometry; neon: BufferGeometry } {
    const { zone, xs, ys, wx, wy, arc, length } = sample;
    const uvAt: SurfaceUv =
      options.uv ?? ((x, y) => [x / mapWidth, 1 - y / mapHeight]);
    const baseAt = options.base ?? (() => 0);
    const half = zone.half;
    const curb = zone.curb ?? 0;
    const side = zone.side;
    const u0 = -half + zone.flat * 2 * half;
    const columns: number[] = [-(half + curb), -half];
    if (u0 > -half) {
      columns.push(u0);
    }
    for (let k = 1; k <= ARC_COLUMNS; k++) {
      columns.push(u0 + ((half - u0) * k) / ARC_COLUMNS);
    }
    if (curb > 0) {
      columns.push(half + curb);
    }
    const n = xs.length;
    const cross: CrossPoint = { across: 0, z: 0, phi: 0 };
    // Where (map px across, world z, angle) each column is at each point
    const positions: number[] = [];
    const uvs: number[] = [];
    const tops: number[][] = [];
    const neon: number[] = [];
    const neonAt = [-half, half];
    for (let i = 0; i < n; i++) {
      // (each row rigid on the ground's height under its centreline point)
      const base = baseAt(xs[i], ys[i]);
      const rx = -wy[i] * side;
      const ry = wx[i] * side;
      const theta =
        (Math.min(90, zone.angle) *
          Math.PI *
          AntiGravity.strengthAt(zone, arc[i], length)) /
        180;
      for (const u of columns) {
        crossSection(u, half, zone.flat, theta, cross);
        const x = xs[i] + rx * cross.across;
        const y = ys[i] + ry * cross.across;
        positions.push(x, -y, base + cross.z + LIFT * Math.cos(cross.phi));
        const mx = xs[i] + rx * u;
        const my = ys[i] + ry * u;
        uvs.push(...uvAt(mx, my));
      }
      // The wall's top (its curbs' outer edge), its lean
      const top = columns.at(-1);
      crossSection(top, half, zone.flat, theta, cross);
      tops.push([
        xs[i] + rx * cross.across,
        ys[i] + ry * cross.across,
        cross.z,
        rx,
        ry,
        base,
      ]);
      // The neon lines' two edges at each of their places across
      for (const at of neonAt) {
        for (const e of [-NEON_WIDTH / 2, NEON_WIDTH / 2]) {
          crossSection(at + e, half, zone.flat, theta, cross);
          const lean = -Math.sin(cross.phi);
          neon.push(
            xs[i] + rx * (cross.across + lean * NEON_LIFT),
            -(ys[i] + ry * (cross.across + lean * NEON_LIFT)),
            base + cross.z + Math.cos(cross.phi) * NEON_LIFT + LIFT
          );
        }
      }
    }
    const surface = AntiGravityView.grid(positions, n, columns.length);
    surface.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    const neonGeometry = AntiGravityView.grid(neon, n, 4, [1]);

    // The back: the lip out from the top, its outer face down to the ground
    const back: number[] = [];
    const colors: number[] = [];
    for (const [x, y, z, rx, ry, base] of tops) {
      const ox = x + rx * LIP;
      const oy = y + ry * LIP;
      back.push(
        x,
        -y,
        base + z + LIFT,
        ox,
        -oy,
        base + z + LIFT,
        ox,
        -oy,
        base
      );
      colors.push(...BACK_COLOR, ...BACK_COLOR);
      colors.push(...BACK_COLOR.map((c) => c * BACK_SIDE_SHADE));
    }
    const backGeometry = AntiGravityView.grid(back, n, 3);
    backGeometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    return { surface, back: backGeometry, neon: neonGeometry };
  }

  /**
   * A fold's meshes: its sheet (a grid along its edge and across it, folded down the
   * wall, its image on it: columns along the edge from its start, the edge its top
   * row; or the map's at each point's unfolded place), its sides and its lip (the gap
   * between the sheet and the edge's plane, the wall's: the sheet stands out from it
   * by its pipe's radius) and neon lines down its sides
   */
  static foldSheet(
    sample: FoldTrack,
    mapWidth: number,
    mapHeight: number
  ): { surface: BufferGeometry; back: BufferGeometry; neon: BufferGeometry } {
    const { fold, length, theta, down } = sample;
    const { ex, ey } = sample;
    // (drawn shifted: the island's climbing lanes)
    const ox = sample.ox + (fold.shift?.[0] ?? 0);
    const oy = sample.oy + (fold.shift?.[1] ?? 0);
    const base = fold.base ?? 0;
    const before = fold.before ?? 0;
    const nx = -ey;
    const ny = ex;
    const radius = fold.radius;
    const arc = Math.min(radius * theta, fold.depth);
    const rows = AntiGravityView.foldRows(fold, arc, theta);
    const columns = Math.max(1, Math.ceil(length / FOLD_COLUMN));
    const p: FoldPoint = { along: 0, z: 0, phi: 0 };
    /** A point of the sheet (world), `lift` off it along its normal */
    const at = (t: number, d: number, lift: number): number[] => {
      foldSection(d, radius, theta, down, p, fold.rise);
      const lean = (down ? 1 : -1) * Math.sin(p.phi);
      const x = ox + ex * t + nx * (p.along + lean * lift);
      const y = oy + ey * t + ny * (p.along + lean * lift);
      return [x, -y, base + p.z + Math.cos(p.phi) * lift];
    };
    const positions: number[] = [];
    const uvs: number[] = [];
    for (const d of rows) {
      for (let c = 0; c <= columns; c++) {
        const t = (length * c) / columns;
        positions.push(...at(t, d, LIFT));
        if (fold.texture) {
          uvs.push(t / length, 1 - (d + before) / (fold.depth + before));
        } else {
          uvs.push(
            (ox + ex * t + nx * d) / mapWidth,
            1 - (oy + ey * t + ny * d) / mapHeight
          );
        }
      }
    }
    const surface = AntiGravityView.grid(positions, rows.length, columns + 1);
    surface.setAttribute("uv", new Float32BufferAttribute(uvs, 2));

    // Its sides and lip: from the sheet back to the edge's plane (the wall's); a
    // climbing lane's from the sheet in to the wall behind its straight part (its
    // pipe's radius further in: the sheet stands out from the tower), where the
    // sheet is out from it only, no lip (its end flat on the deck)
    const back: number[] = [];
    const wall = fold.rise === undefined ? 0 : 2 * radius;
    const plane = (point: number[]): number[] => {
      const [x, wy, z] = point;
      const out = (x - ox) * nx + (-wy - oy) * ny - wall;
      return [x - nx * out, wy + ny * out, z];
    };
    const outside = (point: number[]) =>
      (point[0] - ox) * nx + (-point[1] - oy) * ny < wall;
    const quad = (a: number[], b: number[]) => {
      if (wall > 0 && (!outside(a) || !outside(b))) {
        return;
      }
      back.push(...a, ...b, ...plane(b), ...a, ...plane(b), ...plane(a));
    };
    for (const t of [0, length]) {
      for (let k = 0; k < rows.length - 1; k++) {
        quad(at(t, rows[k], 0), at(t, rows[k + 1], 0));
      }
    }
    const last = rows.at(-1);
    for (let c = 0; c < columns && fold.rise === undefined; c++) {
      quad(
        at((length * c) / columns, last, 0),
        at((length * (c + 1)) / columns, last, 0)
      );
    }
    const backGeometry = new BufferGeometry();
    backGeometry.setAttribute("position", new Float32BufferAttribute(back, 3));
    const colors: number[] = [];
    for (let k = 0; k < back.length / 3; k++) {
      colors.push(...FOLD_SIDE_COLOR);
    }
    backGeometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    backGeometry.computeBoundingSphere();

    if (fold.lane && fold.lane.points.length >= 2) {
      // (a bordered lane: its neon lines along its two borders instead)
      return {
        surface,
        back: backGeometry,
        neon: AntiGravityView.laneNeon(fold.lane, at),
      };
    }
    // The neon lines: down both sides, over the sheet (a strip each: rows of two)
    const neon: number[] = [];
    for (const t of [NEON_WIDTH / 2, length - NEON_WIDTH / 2]) {
      for (const d of rows) {
        neon.push(...at(t - NEON_WIDTH / 2, d, NEON_LIFT + LIFT));
        neon.push(...at(t + NEON_WIDTH / 2, d, NEON_LIFT + LIFT));
      }
    }
    const neonGeometry = AntiGravityView.grid(
      neon,
      rows.length * 2,
      2,
      [],
      rows.length
    );
    return { surface, back: backGeometry, neon: neonGeometry };
  }

  /**
   * A bordered lane's neon lines: a strip along each of its borders, over the sheet
   * (`at`: a point of the sheet, lifted off it), a point every LANE_NEON_STEP px
   * (its pipes' curve followed), and its chevrons
   */
  private static laneNeon(
    lane: { points: [number, number][]; half: number },
    at: (t: number, d: number, lift: number) => number[]
  ): BufferGeometry {
    // (its line every LANE_NEON_STEP px)
    const line: [number, number][] = [];
    for (let k = 0; k < lane.points.length - 1; k++) {
      const [at0, ad0] = lane.points[k];
      const [bt, bd] = lane.points[k + 1];
      const steps = Math.max(
        1,
        Math.ceil(Math.hypot(bt - at0, bd - ad0) / LANE_NEON_STEP)
      );
      for (let j = k === 0 ? 0 : 1; j <= steps; j++) {
        line.push([
          at0 + ((bt - at0) * j) / steps,
          ad0 + ((bd - ad0) * j) / steps,
        ]);
      }
    }
    const neon: number[] = [];
    const n = line.length;
    for (const side of [-1, 1]) {
      for (let k = 0; k < n; k++) {
        const a = line[Math.max(0, k - 1)];
        const b = line[Math.min(n - 1, k + 1)];
        const wl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        // (across the lane's way)
        const ct = (-(b[1] - a[1]) / wl) * side;
        const cd = ((b[0] - a[0]) / wl) * side;
        for (const off of [lane.half - LANE_NEON_WIDTH - 1, lane.half - 1]) {
          neon.push(
            ...at(
              line[k][0] + ct * off,
              line[k][1] + cd * off,
              NEON_LIFT + LIFT
            )
          );
        }
      }
    }
    const index: number[] = [];
    /** A strip of `rows` rows of two points from the point `first` */
    const strip = (first: number, rows: number) => {
      for (let k = 0; k < rows - 1; k++) {
        const p = first + 2 * k;
        index.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
      }
    };
    strip(0, n);
    strip(2 * n, n);

    // Its chevrons, bright too (lit at night as its borders: the sheet's image is
    // dimmed by the hour): a V every LANE_CHEVRON_STEP px along it, its point up the
    // lane, each arm a strip following the sheet (the image's own chevrons under them:
    // tools/hub/gorge_wall.py CHEVRON_STEP, CHEVRON_HALF, CHEVRON_WIDE)
    const along = [0];
    for (let k = 1; k < n; k++) {
      along.push(
        along[k - 1] +
          Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1])
      );
    }
    const length = along[n - 1];
    /** The lane's point `s` px along it, moved `u` px across and `w` px along */
    const point = (s: number, u: number, w: number): number[] => {
      let k = 1;
      while (k < n - 1 && along[k] < s) {
        k++;
      }
      const span = along[k] - along[k - 1] || 1;
      const share = (s - along[k - 1]) / span;
      const wt = (line[k][0] - line[k - 1][0]) / span;
      const wd = (line[k][1] - line[k - 1][1]) / span;
      return at(
        line[k - 1][0] +
          (line[k][0] - line[k - 1][0]) * share -
          wd * u +
          wt * w,
        line[k - 1][1] +
          (line[k][1] - line[k - 1][1]) * share +
          wt * u +
          wd * w,
        NEON_LIFT + LIFT
      );
    };
    const half = Math.min(LANE_CHEVRON_HALF, lane.half - LANE_NEON_WIDTH - 4);
    for (
      let s = LANE_CHEVRON_STEP + LANE_CHEVRON_WIDE / 2;
      s < length - LANE_CHEVRON_END;
      s += LANE_CHEVRON_STEP
    ) {
      if (s - LANE_CHEVRON_SLANT * half < LANE_CHEVRON_END) {
        continue;
      }
      for (const side of [-1, 1]) {
        const first = neon.length / 3;
        for (let j = 0; j <= LANE_CHEVRON_ROWS; j++) {
          const u = (half * j) / LANE_CHEVRON_ROWS;
          const centre = s - LANE_CHEVRON_SLANT * u;
          neon.push(
            ...point(centre, side * u, -LANE_CHEVRON_WIDE / 2),
            ...point(centre, side * u, LANE_CHEVRON_WIDE / 2)
          );
        }
        strip(first, LANE_CHEVRON_ROWS + 1);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(neon, 3));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    return geometry;
  }

  /**
   * A fold's rows (px past the edge): its flat start (if any), dense round the arc,
   * every FOLD_ROW down (or up) the wall; a climbing lane's dense round its top's
   * bend too, then its flat end
   */
  static foldRows(fold: AntiGravityFold, arc: number, theta: number) {
    const rows: number[] = [];
    const before = fold.before ?? 0;
    if (before > 0) {
      rows.push(-before);
    }
    for (let k = 0; k <= FOLD_ARC_ROWS; k++) {
      rows.push((arc * k) / FOLD_ARC_ROWS);
    }
    let end = fold.depth;
    if (fold.rise !== undefined) {
      const straight = Math.max(
        0,
        (fold.rise - 2 * fold.radius * (1 - Math.cos(theta))) /
          Math.max(Math.sin(theta), 1e-6)
      );
      end = Math.min(fold.depth, arc + straight);
    }
    for (let d = arc + FOLD_ROW; d < end; d += FOLD_ROW) {
      rows.push(d);
    }
    if (rows.at(-1) < end) {
      rows.push(end);
    }
    if (end < fold.depth) {
      for (let k = 1; k <= FOLD_ARC_ROWS; k++) {
        rows.push(Math.min(fold.depth, end + (arc * k) / FOLD_ARC_ROWS));
      }
      if (rows.at(-1) < fold.depth) {
        rows.push(fold.depth);
      }
    }
    return rows;
  }

  /**
   * Quads between `rows` rows of `columns` points (positions row by row), but the
   * columns in `skip` (the gap after them: separate strips) and across the row
   * `split` (the rows before it and from it: two strips)
   */
  private static grid(
    positions: number[],
    rows: number,
    columns: number,
    skip: number[] = [],
    split = -1
  ): BufferGeometry {
    const index: number[] = [];
    for (let i = 0; i < rows - 1; i++) {
      if (i === split - 1) {
        continue;
      }
      for (let j = 0; j < columns - 1; j++) {
        if (skip.includes(j)) {
          continue;
        }
        const a = i * columns + j;
        const b = a + 1;
        const c = a + columns;
        const d = c + 1;
        index.push(a, c, b, b, c, d);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    return geometry;
  }

  /** A soft round glow (white: the material's color tints it) */
  private static glowTexture(): CanvasTexture {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const gradient = ctx.createRadialGradient(
        size / 2,
        size / 2,
        0,
        size / 2,
        size / 2,
        size / 2
      );
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(0.5, "rgba(255,255,255,0.45)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);
    }
    return new CanvasTexture(canvas);
  }
}
