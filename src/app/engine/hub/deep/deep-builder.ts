import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from "three";

/**
 * Le sculpteur du grand fond : des facettes de couleur, posées dans le repère de la
 * scène du fond (x : u, y : −v, z : la hauteur). Compact pour l'iPad : la normale et la
 * couleur tiennent en 4 octets chacune, avec le balancement (les algues, les
 * tentacules : 0 fixe, 1 au plus loin) et la lueur (0 : éclairé, 1 : il luit).
 */

export type Rgb = readonly [number, number, number];
export type P3 = readonly [number, number, number];

export function rgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function shade(color: Rgb, k: number): Rgb {
  return [
    Math.min(1, color[0] * k),
    Math.min(1, color[1] * k),
    Math.min(1, color[2] * k),
  ];
}

export function blend(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

/** Une place : (x, y, z) de la scène, son tour (rad), son échelle, son inclinaison */
export interface Placing {
  x: number;
  y: number;
  z: number;
  turn?: number;
  scale?: number;
  /** Penché vers +x (rad), après son tour autour de lui-même */
  lean?: number;
  /** Basculé vers +y (rad) */
  roll?: number;
}

/** Une place dans le plan (u, v) du fond */
export function placed(
  u: number,
  v: number,
  z: number,
  turn = 0,
  scale = 1,
  lean = 0,
  roll = 0
): Placing {
  return { x: u, y: -v, z, turn, scale, lean, roll };
}

type Matrix = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

function matrixOf(p: Placing): Matrix {
  const s = p.scale ?? 1;
  const ct = Math.cos(p.turn ?? 0);
  const st = Math.sin(p.turn ?? 0);
  const cl = Math.cos(p.lean ?? 0);
  const sl = Math.sin(p.lean ?? 0);
  const cr = Math.cos(p.roll ?? 0);
  const sr = Math.sin(p.roll ?? 0);
  // (roulis autour de x, puis penché autour de y, puis tourné autour de z)
  const m = [
    [cl, sl * sr, sl * cr],
    [0, cr, -sr],
    [-sl, cl * sr, cl * cr],
  ];
  const row = (a: number, b: number) =>
    [0, 1, 2].map((k) => (a * m[0][k] + b * m[1][k]) * s);
  const x = row(ct, -st);
  const y = row(st, ct);
  const z = m[2].map((one) => one * s);
  return [x[0], x[1], x[2], p.x, y[0], y[1], y[2], p.y, z[0], z[1], z[2], p.z];
}

function times(a: Matrix, b: Matrix): Matrix {
  const out = [...IDENTITY] as Matrix;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      out[r * 4 + c] =
        a[r * 4] * b[c] +
        a[r * 4 + 1] * b[4 + c] +
        a[r * 4 + 2] * b[8 + c] +
        (c === 3 ? a[r * 4 + 3] : 0);
    }
  }
  return out;
}

export class DeepBuilder {
  private size = 1024;
  private spots = new Float32Array(this.size * 3);
  private normals = new Int8Array(this.size * 4);
  private colors = new Uint8Array(this.size * 4);
  private count = 0;
  private m: Matrix = IDENTITY;
  /** Le balancement d'un point (dans le repère du modèle), 0..1 */
  sway: ((x: number, y: number, z: number) => number) | null = null;
  /** La lueur des facettes à venir (0..1) */
  glow = 0;

  get triangles(): number {
    return this.count / 3;
  }

  /** `draw` dans le repère d'une place */
  at(placing: Placing, draw: () => void) {
    const before = this.m;
    this.m = times(before, matrixOf(placing));
    draw();
    this.m = before;
  }

  /** `draw` avec une lueur */
  lit(glow: number, draw: () => void) {
    const before = this.glow;
    this.glow = glow;
    draw();
    this.glow = before;
  }

  /** `draw` balancé par l'eau */
  swaying(
    sway: ((x: number, y: number, z: number) => number) | null,
    draw: () => void
  ) {
    const before = this.sway;
    this.sway = sway;
    draw();
    this.sway = before;
  }

  tri(a: P3, b: P3, c: P3, color: Rgb) {
    if (this.count + 3 > this.size) {
      this.grow();
    }
    const m = this.m;
    const start = this.count * 3;
    let k = start;
    for (const p of [a, b, c]) {
      const [x, y, z] = p;
      this.spots[k++] = m[0] * x + m[1] * y + m[2] * z + m[3];
      this.spots[k++] = m[4] * x + m[5] * y + m[6] * z + m[7];
      this.spots[k++] = m[8] * x + m[9] * y + m[10] * z + m[11];
    }
    const s = this.spots;
    const ux = s[start + 3] - s[start];
    const uy = s[start + 4] - s[start + 1];
    const uz = s[start + 5] - s[start + 2];
    const vx = s[start + 6] - s[start];
    const vy = s[start + 7] - s[start + 1];
    const vz = s[start + 8] - s[start + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const long = Math.hypot(nx, ny, nz) || 1;
    let at = this.count * 4;
    for (const p of [a, b, c]) {
      this.normals[at] = Math.round((nx / long) * 127);
      this.normals[at + 1] = Math.round((ny / long) * 127);
      this.normals[at + 2] = Math.round((nz / long) * 127);
      this.normals[at + 3] = this.sway
        ? Math.round(
            Math.max(0, Math.min(1, this.sway(p[0], p[1], p[2]))) * 127
          )
        : 0;
      this.colors[at] = Math.round(color[0] * 255);
      this.colors[at + 1] = Math.round(color[1] * 255);
      this.colors[at + 2] = Math.round(color[2] * 255);
      this.colors[at + 3] = Math.round(this.glow * 255);
      at += 4;
    }
    this.count += 3;
  }

  quad(a: P3, b: P3, c: P3, d: P3, color: Rgb) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  /** Un pavé posé sur z0 : son milieu, ses demi-côtés, sa hauteur */
  box(
    x: number,
    y: number,
    z0: number,
    hx: number,
    hy: number,
    high: number,
    color: Rgb,
    top: Rgb = shade(color, 1.12)
  ) {
    const z1 = z0 + high;
    const p = (i: number, j: number, z: number): P3 => [
      x + i * hx,
      y + j * hy,
      z,
    ];
    this.quad(p(-1, -1, z0), p(1, -1, z0), p(1, -1, z1), p(-1, -1, z1), color);
    this.quad(p(1, -1, z0), p(1, 1, z0), p(1, 1, z1), p(1, -1, z1), color);
    this.quad(p(1, 1, z0), p(-1, 1, z0), p(-1, 1, z1), p(1, 1, z1), color);
    this.quad(p(-1, 1, z0), p(-1, -1, z0), p(-1, -1, z1), p(-1, 1, z1), color);
    this.quad(p(-1, -1, z1), p(1, -1, z1), p(1, 1, z1), p(-1, 1, z1), top);
    this.quad(p(-1, 1, z0), p(1, 1, z0), p(1, -1, z0), p(-1, -1, z0), color);
  }

  /**
   * Un corps tourné autour de z : ses rangées (rayon, hauteur) de bas en haut ;
   * `color` : par rangée et par côté, ou une seule
   */
  lathe(
    rows: readonly (readonly [r: number, z: number])[],
    sides: number,
    color: Rgb | ((row: number, side: number) => Rgb),
    caps = true,
    squash = 1
  ) {
    const paint = typeof color === "function" ? color : () => color;
    const p = (row: number, side: number): P3 => {
      const a = (side / sides) * Math.PI * 2;
      const [r, z] = rows[row];
      return [Math.cos(a) * r, Math.sin(a) * r * squash, z];
    };
    for (let row = 0; row + 1 < rows.length; row++) {
      for (let k = 0; k < sides; k++) {
        const c = paint(row, k);
        if (rows[row + 1][0] < 1e-3) {
          this.tri(p(row, k), p(row, k + 1), p(row + 1, k), c);
        } else if (rows[row][0] < 1e-3) {
          this.tri(p(row, k), p(row + 1, k + 1), p(row + 1, k), c);
        } else {
          this.quad(
            p(row, k),
            p(row, k + 1),
            p(row + 1, k + 1),
            p(row + 1, k),
            c
          );
        }
      }
    }
    if (!caps) {
      return;
    }
    for (const row of [0, rows.length - 1]) {
      const [r, z] = rows[row];
      if (r < 1e-3) {
        continue;
      }
      const c = paint(row === 0 ? 0 : rows.length - 2, 0);
      for (let k = 0; k < sides; k++) {
        if (row === 0) {
          this.tri([0, 0, z], p(row, k + 1), p(row, k), c);
        } else {
          this.tri([0, 0, z], p(row, k), p(row, k + 1), shade(c, 1.1));
        }
      }
    }
  }

  /** Une boule (rayons rx, ry, rz) */
  ball(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    sides: number,
    color: Rgb | ((row: number, side: number) => Rgb),
    rows = Math.max(3, Math.round(sides * 0.6))
  ) {
    const paint = typeof color === "function" ? color : () => color;
    const p = (row: number, side: number): P3 => {
      const lat = (row / rows - 0.5) * Math.PI;
      const a = (side / sides) * Math.PI * 2;
      return [
        x + Math.cos(lat) * Math.cos(a) * rx,
        y + Math.cos(lat) * Math.sin(a) * ry,
        z + Math.sin(lat) * rz,
      ];
    };
    for (let row = 0; row < rows; row++) {
      for (let k = 0; k < sides; k++) {
        const c = paint(row, k);
        if (row > 0) {
          this.tri(p(row, k), p(row, k + 1), p(row + 1, k + 1), c);
        }
        if (row < rows - 1) {
          this.tri(p(row, k), p(row + 1, k + 1), p(row + 1, k), c);
        }
      }
    }
  }

  /** Un tuyau le long de points, son rayon à chacun */
  tube(
    line: readonly P3[],
    radii: readonly number[],
    sides: number,
    color: Rgb | ((k: number, side: number) => Rgb),
    caps = true
  ) {
    const paint = typeof color === "function" ? color : () => color;
    const rings: P3[][] = [];
    // (son travers porté d'un anneau à l'autre : un tuyau qui se redresse ne se vrille pas)
    let last: P3 | null = null;
    for (const [k, at] of line.entries()) {
      const a = line[Math.max(0, k - 1)];
      const b = line[Math.min(line.length - 1, k + 1)];
      const w = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const s = acrossOf(w, last);
      last = s;
      const t = cross(w, s);
      const ring: P3[] = [];
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        const c = Math.cos(angle) * radii[k];
        const d = Math.sin(angle) * radii[k];
        ring.push([
          at[0] + s[0] * c + t[0] * d,
          at[1] + s[1] * c + t[1] * d,
          at[2] + s[2] * c + t[2] * d,
        ]);
      }
      rings.push(ring);
    }
    for (let k = 0; k + 1 < rings.length; k++) {
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.quad(
          rings[k][j],
          rings[k][i],
          rings[k + 1][i],
          rings[k + 1][j],
          paint(k, i)
        );
      }
    }
    if (caps) {
      const end = rings.length - 1;
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.tri(line[0], rings[0][i], rings[0][j], paint(0, i));
        this.tri(line[end], rings[end][j], rings[end][i], paint(end - 1, i));
      }
    }
  }

  /** La géométrie (null : vide), le sculpteur vidé */
  take(): BufferGeometry | null {
    if (this.count === 0) {
      return null;
    }
    const geometry = new BufferGeometry();
    const n = this.count;
    geometry.setAttribute(
      "position",
      new BufferAttribute(this.spots.slice(0, n * 3), 3)
    );
    geometry.setAttribute(
      "deepNormal",
      new BufferAttribute(this.normals.slice(0, n * 4), 4, true)
    );
    geometry.setAttribute(
      "deepColor",
      new BufferAttribute(this.colors.slice(0, n * 4), 4, true)
    );
    geometry.computeBoundingSphere();
    // (les algues se balancent au-delà de leurs points)
    const sphere = geometry.boundingSphere ?? new Sphere(new Vector3(), 1);
    sphere.radius += 26;
    this.count = 0;
    return geometry;
  }

  private grow() {
    this.size *= 2;
    const spots = new Float32Array(this.size * 3);
    spots.set(this.spots);
    this.spots = spots;
    const normals = new Int8Array(this.size * 4);
    normals.set(this.normals);
    this.normals = normals;
    const colors = new Uint8Array(this.size * 4);
    colors.set(this.colors);
    this.colors = colors;
  }
}

/** Le travers d'un tuyau qui va selon `w` : celui d'avant, redressé */
function acrossOf(w: P3, before: P3 | null): P3 {
  if (before) {
    const k = before[0] * w[0] + before[1] * w[1] + before[2] * w[2];
    const s: P3 = [
      before[0] - w[0] * k,
      before[1] - w[1] * k,
      before[2] - w[2] * k,
    ];
    if (Math.hypot(...s) > 0.05) {
      return unit(s);
    }
  }
  return unit(cross(w, Math.abs(w[2]) < 0.92 ? [0, 0, 1] : [1, 0, 0]));
}

function cross(a: P3, b: P3): P3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function unit(a: P3): P3 {
  const long = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
}
