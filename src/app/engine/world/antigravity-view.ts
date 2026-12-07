import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Texture,
  Vector3,
} from "three";
import {
  AntiGravity,
  AntiGravityZone,
  crossSection,
  CrossPoint,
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
/** The wall's back: its color, its outer face's shade */
const BACK_COLOR = [0.2, 0.24, 0.34];
const BACK_SIDE_SHADE = 0.7;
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
  private readonly turn = new Quaternion();
  private readonly up = new Vector3();
  private readonly z = new Vector3(0, 0, 1);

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
    this.neonMaterial = new MeshBasicMaterial({
      color: NEON_COLOR,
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
    if (!mesh) {
      mesh = new Mesh(this.glowGeometry, this.glowMaterial.clone());
      mesh.renderOrder = 2;
      this.glows[index] = mesh;
      this.scene.add(mesh);
    }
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

  /** The surface and its back tinted by a light (the island's hour: unlit otherwise) */
  setLight(light: Color) {
    this.surfaceMaterial.color.copy(light);
    this.backMaterial.color.copy(light);
  }

  /** Every frame: the neon pulses */
  render(now: number) {
    const wave = 0.5 + 0.5 * Math.sin((now / NEON_PERIOD) * Math.PI * 2);
    this.neonMaterial.opacity = NEON_LOW + (1 - NEON_LOW) * wave;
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
   * Quads between `rows` rows of `columns` points (positions row by row), but the
   * columns in `skip` (the gap after them: separate strips)
   */
  private static grid(
    positions: number[],
    rows: number,
    columns: number,
    skip: number[] = []
  ): BufferGeometry {
    const index: number[] = [];
    for (let i = 0; i < rows - 1; i++) {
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
