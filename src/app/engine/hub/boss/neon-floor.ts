import { BufferAttribute, BufferGeometry, Color } from "three";
import { SIDE, TILE, TILES } from "./neon-stage";

/**
 * La piste de DJ Néon : une seule surface, une couleur par dalle (son milieu plus clair
 * que ses bords). Chaque dalle dessinée est exactement celle de la règle (tileAt), celles
 * du bord taillées au rond de la scène. Repeinte sans rien créer (neon-floor.spec.ts).
 */

/** Le rond des dalles, l'écart entre deux (px) */
export const FLOOR_RADIUS = 306;
const GAP = 2.6;
const SIDES = 72;

type Spot = readonly [number, number];

/** Un polygone convexe coupé par la droite `n·p <= d` */
function clip(shape: Spot[], nx: number, ny: number, d: number): Spot[] {
  const out: Spot[] = [];
  for (let k = 0; k < shape.length; k++) {
    const a = shape[k];
    const b = shape[(k + 1) % shape.length];
    const da = a[0] * nx + a[1] * ny - d;
    const db = b[0] * nx + b[1] * ny - d;
    if (da <= 0) {
      out.push(a);
    }
    if (da < 0 !== db < 0 && da !== db) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** Le tour d'une dalle, `inset` px en dedans (y au sud) */
export function tileShape(k: number, inset = GAP / 2): Spot[] {
  const { i, j } = TILES[k];
  const far = FLOOR_RADIUS + 60;
  const low = (n: number) => (n === -SIDE ? -far : (n - 0.5) * TILE + inset);
  const high = (n: number) => (n === SIDE ? far : (n + 0.5) * TILE - inset);
  let shape: Spot[] = [
    [low(i), low(j)],
    [high(i), low(j)],
    [high(i), high(j)],
    [low(i), high(j)],
  ];
  // (à côté d'un coin : la moitié du coin est à elle, jusqu'à la diagonale)
  const beside =
    (Math.abs(i) === SIDE && Math.abs(j) === SIDE - 1) ||
    (Math.abs(j) === SIDE && Math.abs(i) === SIDE - 1);
  if (beside) {
    const sx = Math.sign(i);
    const sy = Math.sign(j);
    const [x0, y0] = [Math.min(low(i) * sx, high(i) * sx), 0];
    const wide = Math.abs(i) === SIDE;
    const near = wide ? x0 : Math.min(low(j) * sy, high(j) * sy);
    const side = (SIDE - 1.5) * TILE + inset;
    // (dans le quart x, y > 0 : le bord d'en bas, puis la diagonale)
    const quarter: Spot[] = [
      [near, side + y0],
      [far, side],
      [far, far - inset * 1.4],
      [near, near - inset * 1.4],
    ];
    shape = quarter.map(([a, b]) =>
      wide ? [a * sx, b * sy] : [b * sx, a * sy]
    );
  }
  for (let n = 0; n < SIDES; n++) {
    const a = ((n + 0.5) / SIDES) * Math.PI * 2;
    shape = clip(shape, Math.cos(a), Math.sin(a), FLOOR_RADIUS);
  }
  return shape;
}

export class NeonFloorPaint {
  readonly geometry = new BufferGeometry();
  private readonly colors: BufferAttribute;
  /** Les sommets de chaque dalle : le premier, leur nombre (le milieu d'abord) */
  private readonly spans: { from: number; count: number }[] = [];

  constructor() {
    const spots: number[] = [];
    const faces: number[] = [];
    for (let k = 0; k < TILES.length; k++) {
      const shape = tileShape(k);
      const from = spots.length / 3;
      const mid = shape.reduce((sum, p) => [sum[0] + p[0], sum[1] + p[1]], [
        0, 0,
      ] as Spot);
      // (le monde a son y au nord)
      spots.push(mid[0] / shape.length, -mid[1] / shape.length, 0);
      for (const [n, [x, y]] of shape.entries()) {
        spots.push(x, -y, 0);
        faces.push(from, from + 1 + n, from + 1 + ((n + 1) % shape.length));
      }
      this.spans.push({ from, count: shape.length + 1 });
    }
    this.colors = new BufferAttribute(new Float32Array(spots.length), 3);
    this.geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(spots), 3)
    );
    this.geometry.setAttribute("color", this.colors);
    this.geometry.setIndex(faces);
  }

  /** Une dalle : son milieu, ses bords */
  paint(k: number, middle: Color, edge: Color) {
    const { from, count } = this.spans[k];
    this.colors.setXYZ(from, middle.r, middle.g, middle.b);
    for (let n = 1; n < count; n++) {
      this.colors.setXYZ(from + n, edge.r, edge.g, edge.b);
    }
  }

  done() {
    this.colors.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
  }
}

/** Les couleurs de la piste au repos, une paire par phase : de plus en plus chaudes */
export const FLOOR_TONES: readonly [string, string][] = [
  ["#1d2a66", "#2b2160"],
  ["#17405f", "#2a2668"],
  ["#3a1f66", "#1f2a6b"],
  ["#4a1c5c", "#2a1f70"],
];
