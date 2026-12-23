import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Scene,
  ShapeUtils,
  Vector2,
} from "three";
import { FloatList } from "./float-list";

/**
 * Les rues de la ville (streets.json, tools/hub/city_sidewalks.py ; leur vocabulaire :
 * street_kit.py) : les trottoirs en relief (le dessus en dalles, la bordure de pierre,
 * sa face, le caniveau) et les lignes peintes (tirets, passages piétons, départs), en
 * géométrie : nettes de près comme de loin, le décalque du sol ne gardant que les
 * aplats de couleur, ce qu'on voit au-delà d'elles.
 *
 * `StreetSet` est la donnée et la hauteur (`lift`) : l'île l'ajoute à celle du sol
 * (Island.heightAt), donc tout ce qui s'y pose — les décors, les passants, les objets —
 * est sur le trottoir ; les karts y montent par une marche douce (RacerService `curb`).
 * `HubStreets` les dessine par carreaux autour du kart, un maillage chacun, dans le
 * matériau des tabliers (aucun autre à compiler).
 */

type Color3 = [number, number, number];

/** Un bloc : son style, ses anneaux (contour puis trous, x, y à la suite, 1/unit px) */
export interface StreetBlock {
  s: number;
  r: number[][];
  /** Par anneau, une lettre par arête : 1 le long d'une chaussée */
  c?: string[];
  /** Une cour en pelouse : un square */
  g?: number;
}

export interface StreetsInfo {
  unit: number;
  /** px : le dessus d'un trottoir, d'un bateau, au-dessus de la chaussée */
  height: number;
  low: number;
  /** Un bateau : sa demi-largeur, ses joues, sa profondeur (px) */
  drop: [number, number, number];
  gutter: Color3;
  styles: {
    slabs: Color3[];
    curb: Color3;
    face: Color3;
    court: Color3;
    /** La pelouse d'un square (`g`) */
    lawn: Color3;
  }[];
  /** Les couleurs des lignes */
  colors: Color3[];
  blocks: StreetBlock[];
  courts: StreetBlock[];
  /** [x, y, nx, ny] : au milieu de la bordure, la normale vers le trottoir */
  drops: [number, number, number, number][];
  /** [x, y, angle°, longueur, largeur, couleur] */
  marks: [number, number, number, number, number, number][];
}

type Drop = StreetsInfo["drops"][number];
type Point = [number, number];
/** Un sommet de polygone : x, y (px, carte) */
type Poly = Point[];

/** Le carreau de la hauteur : son côté (px), son pas ; ses points par ligne */
const LIFT_TILE = 256;
const LIFT_STEP = 2;
const LIFT_SIDE = LIFT_TILE / LIFT_STEP + 1;

/** Le carreau dessiné (px), sa case (celle du terrain) */
export const STREET_TILE = 512;
const CELL = 16;
const CELLS = STREET_TILE / CELL;
/** px : la bordure (sa largeur, ce qu'elle dépasse des dalles), le caniveau */
const CURB_WIDTH = 2;
const CURB_PROUD = 0.12;
const GUTTER_WIDTH = 1.8;
/** px : au-dessus du sol : le caniveau, les lignes ; une cour sur son bloc */
const GUTTER_LIFT = 0.25;
const MARK_LIFT = 0.4;
/** ...a mark laid over another (a start line's white squares on its black band) */
const MARK_OVER = 0.12;
const COURT_LIFT = 0.15;
/** px : la face descend sous le sol (aucun jour dessous) */
const FACE_DEPTH = 1;

/** Un anneau en px, ses arêtes, ses normales d'onglet (vers le dedans) */
interface Ring {
  x: Float64Array;
  y: Float64Array;
  nx: Float64Array;
  ny: Float64Array;
  curb: string;
}

interface Shape {
  s: number;
  lawn: boolean;
  rings: Ring[];
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function shapeOf(block: StreetBlock, unit: number): Shape {
  const shape: Shape = {
    s: block.s,
    lawn: !!block.g,
    rings: [],
    x0: Infinity,
    y0: Infinity,
    x1: -Infinity,
    y1: -Infinity,
  };
  for (const [k, flat] of block.r.entries()) {
    const n = flat.length / 2;
    const ring: Ring = {
      x: new Float64Array(n),
      y: new Float64Array(n),
      nx: new Float64Array(n),
      ny: new Float64Array(n),
      curb: block.c?.[k] ?? "",
    };
    for (let i = 0; i < n; i++) {
      const x = (ring.x[i] = flat[2 * i] / unit);
      const y = (ring.y[i] = flat[2 * i + 1] / unit);
      shape.x0 = Math.min(shape.x0, x);
      shape.y0 = Math.min(shape.y0, y);
      shape.x1 = Math.max(shape.x1, x);
      shape.y1 = Math.max(shape.y1, y);
    }
    for (let i = 0; i < n; i++) {
      const [ax, ay] = inward(ring, (i + n - 1) % n);
      const [bx, by] = inward(ring, i);
      const dot = Math.max(0.35, (1 + ax * bx + ay * by) / 2);
      ring.nx[i] = (ax + bx) / 2 / dot;
      ring.ny[i] = (ay + by) / 2 / dot;
    }
    shape.rings.push(ring);
  }
  return shape;
}

/** La normale d'une arête vers le dedans du trottoir (les anneaux de contours.py) */
function inward(ring: Ring, i: number): Point {
  const j = (i + 1) % ring.x.length;
  const dx = ring.x[j] - ring.x[i];
  const dy = ring.y[j] - ring.y[i];
  const length = Math.hypot(dx, dy) || 1;
  return [-dy / length, dx / length];
}

/** Les trottoirs et les lignes de l'île, la hauteur d'un point */
export class StreetSet {
  readonly blocks: readonly Shape[];
  readonly courts: readonly Shape[];
  private readonly box = [Infinity, Infinity, -Infinity, -Infinity];
  /** Les carreaux de hauteur faits (null : aucun trottoir) : 0 rien, 1 trottoir, 2 cour */
  private readonly tiles = new Map<number, Uint8Array | null>();
  private readonly dropsBy = new Map<number, Drop[]>();
  private lastKey = -1;
  private lastTile: Uint8Array | null = null;
  private lastDrops: Drop[] | undefined;

  constructor(readonly info: StreetsInfo) {
    this.blocks = info.blocks.map((block) => shapeOf(block, info.unit));
    this.courts = info.courts.map((block) => shapeOf(block, info.unit));
    for (const { x0, y0, x1, y1 } of this.blocks) {
      this.box[0] = Math.min(this.box[0], x0);
      this.box[1] = Math.min(this.box[1], y0);
      this.box[2] = Math.max(this.box[2], x1);
      this.box[3] = Math.max(this.box[3], y1);
    }
    const reach = this.dropReach;
    for (const drop of info.drops) {
      const seen = new Set<number>();
      for (const dx of [-reach, reach]) {
        for (const dy of [-reach, reach]) {
          seen.add(StreetSet.key(drop[0] + dx, drop[1] + dy));
        }
      }
      for (const key of seen) {
        const list = this.dropsBy.get(key);
        if (list) {
          list.push(drop);
        } else {
          this.dropsBy.set(key, [drop]);
        }
      }
    }
  }

  /** La description de l'île à `base` ; null : une île sans trottoir */
  static async load(base: string): Promise<StreetSet | null> {
    try {
      const response = await fetch(`${base}streets.json`);
      return response.ok ? new StreetSet(await response.json()) : null;
    } catch {
      return null;
    }
  }

  /** px : ce qu'un bateau touche autour de lui */
  get dropReach(): number {
    const [half, side, depth] = this.info.drop;
    return Math.max(half + side, depth);
  }

  private static key(x: number, y: number): number {
    return Math.floor(y / LIFT_TILE) * 4096 + Math.floor(x / LIFT_TILE);
  }

  /**
   * La hauteur du trottoir en un point (px au-dessus de la chaussée, son bateau
   * compris) ; 0 hors d'un trottoir
   */
  lift(x: number, y: number): number {
    const box = this.box;
    if (!(x >= box[0] && y >= box[1] && x <= box[2] && y <= box[3])) {
      return 0;
    }
    const key = StreetSet.key(x, y);
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.lastTile = this.tile(key);
      this.lastDrops = this.dropsBy.get(key);
    }
    const tile = this.lastTile;
    if (!tile) {
      return 0;
    }
    const gx = (x - Math.floor(x / LIFT_TILE) * LIFT_TILE) / LIFT_STEP;
    const gy = (y - Math.floor(y / LIFT_TILE) * LIFT_TILE) / LIFT_STEP;
    const i = Math.min(LIFT_SIDE - 2, Math.floor(gx));
    const j = Math.min(LIFT_SIDE - 2, Math.floor(gy));
    const fx = gx - i;
    const fy = gy - j;
    const at = j * LIFT_SIDE + i;
    const on = (k: number) => (tile[k] ? 1 : 0);
    const share =
      (on(at) * (1 - fx) + on(at + 1) * fx) * (1 - fy) +
      (on(at + LIFT_SIDE) * (1 - fx) + on(at + LIFT_SIDE + 1) * fx) * fy;
    return share ? share * this.top(x, y, this.lastDrops) : 0;
  }

  /** La hauteur du dessus d'un trottoir en un point (les bateaux de `drops`) */
  top(x: number, y: number, drops?: readonly Drop[]): number {
    const { height, low } = this.info;
    let dip = 0;
    if (drops) {
      const [half, side, depth] = this.info.drop;
      for (const [cx, cy, nx, ny] of drops) {
        const u = (x - cx) * nx + (y - cy) * ny;
        if (u < -4 || u > depth) {
          continue;
        }
        const t = Math.abs((y - cy) * nx - (x - cx) * ny);
        const across = Math.min(1, Math.max(0, (half + side - t) / side));
        dip = Math.max(dip, across * Math.min(1, 1 - u / depth));
      }
    }
    return height + (low - height) * dip;
  }

  /** Ce qu'il y a en un point : 0 rien, 1 un trottoir, 2 la cour d'un bloc (au pas près) */
  kindAt(x: number, y: number): number {
    const tile = this.tile(StreetSet.key(x, y));
    if (!tile) {
      return 0;
    }
    const i = (x - Math.floor(x / LIFT_TILE) * LIFT_TILE) / LIFT_STEP;
    const j = (y - Math.floor(y / LIFT_TILE) * LIFT_TILE) / LIFT_STEP;
    return tile[Math.round(j) * LIFT_SIDE + Math.round(i)];
  }

  private tile(key: number): Uint8Array | null {
    let tile = this.tiles.get(key);
    if (tile === undefined) {
      tile = this.rasterize(
        (key % 4096) * LIFT_TILE,
        Math.floor(key / 4096) * LIFT_TILE
      );
      this.tiles.set(key, tile);
    }
    return tile;
  }

  private rasterize(x0: number, y0: number): Uint8Array | null {
    let tile: Uint8Array | null = null;
    for (const [value, shapes] of [
      [1, this.blocks],
      [2, this.courts],
    ] as const) {
      for (const shape of shapes) {
        if (
          shape.x1 < x0 ||
          shape.y1 < y0 ||
          shape.x0 > x0 + LIFT_TILE ||
          shape.y0 > y0 + LIFT_TILE
        ) {
          continue;
        }
        tile ??= new Uint8Array(LIFT_SIDE * LIFT_SIDE);
        fillRows(shape, x0, y0, tile, value);
      }
    }
    return tile;
  }
}

/** Les points du carreau dans une forme (pair-impair, ligne par ligne) */
function fillRows(
  shape: Shape,
  x0: number,
  y0: number,
  tile: Uint8Array,
  value: number
) {
  const rows: number[][] = [];
  for (const { x, y } of shape.rings) {
    const n = x.length;
    for (let a = 0; a < n; a++) {
      const b = (a + 1) % n;
      const [lo, hi] = y[a] < y[b] ? [y[a], y[b]] : [y[b], y[a]];
      if (lo === hi) {
        continue;
      }
      // (les lignes j où lo <= y < hi)
      const j0 = Math.max(0, Math.ceil((lo - y0) / LIFT_STEP));
      const j1 = Math.min(LIFT_SIDE - 1, Math.ceil((hi - y0) / LIFT_STEP) - 1);
      for (let j = j0; j <= j1; j++) {
        const t = (y0 + j * LIFT_STEP - y[a]) / (y[b] - y[a]);
        (rows[j] ??= []).push(x[a] + (x[b] - x[a]) * t);
      }
    }
  }
  rows.forEach((cuts, j) => {
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((cuts[k] - x0) / LIFT_STEP));
      const i1 = Math.min(
        LIFT_SIDE - 1,
        Math.floor((cuts[k + 1] - x0) / LIFT_STEP)
      );
      if (i1 >= i0) {
        tile.fill(value, j * LIFT_SIDE + i0, j * LIFT_SIDE + i1 + 1);
      }
    }
  });
}

/** La part d'un polygone où a x + b y <= c (convexe ou non : Sutherland-Hodgman) */
function clip(poly: Poly, a: number, b: number, c: number): Poly {
  const out: Poly = [];
  for (let k = 0; k < poly.length; k++) {
    const p = poly[k];
    const q = poly[(k + 1) % poly.length];
    const dp = a * p[0] + b * p[1] - c;
    const dq = a * q[0] + b * q[1] - c;
    if (dp <= 0) {
      out.push(p);
    }
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

function areaOf(poly: Poly): number {
  let sum = 0;
  for (let k = 0; k < poly.length; k++) {
    const p = poly[k];
    const q = poly[(k + 1) % poly.length];
    sum += p[0] * q[1] - q[0] * p[1];
  }
  return sum / 2;
}

/** A point (px) within a mark: a rectangle x, y, angle (deg), length, width */
export function markCovers(
  [mx, my, angle, length, width]: readonly number[],
  x: number,
  y: number
): boolean {
  const a = (angle * Math.PI) / 180;
  const along = (x - mx) * Math.cos(a) + (y - my) * Math.sin(a);
  const across = (y - my) * Math.cos(a) - (x - mx) * Math.sin(a);
  return Math.abs(along) <= length / 2 && Math.abs(across) <= width / 2;
}

/** Des morceaux convexes coupés le long de lignes a x + b y = c */
function split(pieces: Poly[], lines: readonly Color3[]): Poly[] {
  for (const [a, b, c] of lines) {
    const next: Poly[] = [];
    for (const piece of pieces) {
      let under = false;
      let over = false;
      for (const [x, y] of piece) {
        const d = a * x + b * y - c;
        under ||= d < -1e-3;
        over ||= d > 1e-3;
      }
      if (under && over) {
        next.push(clip(piece, a, b, c), clip(piece, -a, -b, -c));
      } else {
        next.push(piece);
      }
    }
    pieces = next;
  }
  return pieces;
}

/** Les lignes où la pente d'un bateau change */
function dropLines(drop: Drop, info: StreetsInfo): Color3[] {
  const [cx, cy, nx, ny] = drop;
  const [half, side, depth] = info.drop;
  const t0 = cy * nx - cx * ny;
  const u0 = cx * nx + cy * ny;
  return [
    [nx, ny, u0 + depth],
    ...[-half - side, -half, half, half + side].map((t): Color3 => [
      -ny,
      nx,
      t0 + t,
    ]),
  ];
}

/** Une couleur de streets.json (0..255) comme les sommets du sol la portent (0..1) */
function shade([r, g, b]: Color3): Color3 {
  return [r / 255, g / 255, b / 255];
}

interface Tile {
  mesh: Mesh | null;
  x: number;
  y: number;
}

/** Ce qu'il faut du terrain pour dessiner les rues */
export interface StreetGround {
  /** La hauteur du sol sans les trottoirs (Island.groundHeight) */
  height(x: number, y: number): number;
  /** Le sol de ce point est chargé */
  loaded(x: number, y: number): boolean;
  /** Le biome (sa météo : mouillé, neige) */
  biome(x: number, y: number): number;
}

/** Les rues dans la scène, autour du kart */
export class HubStreets {
  private readonly tiles = new Map<number, Tile>();
  private job: { key: number; run: Generator<void, Mesh | null, void> } | null =
    null;
  private readonly blocksBy = new Map<number, Shape[]>();
  private readonly courtsBy = new Map<number, Shape[]>();
  private readonly marksBy = new Map<number, StreetsInfo["marks"]>();
  private readonly dropsBy = new Map<number, Drop[]>();
  private readonly styles: {
    slabs: Color3[];
    curb: Color3;
    face: Color3;
    court: Color3;
    lawn: Color3;
  }[];
  private readonly colors: Color3[];
  private readonly gutter: Color3;
  private readonly positions = new FloatList();
  private readonly shades = new FloatList();
  private lastX = Number.NaN;
  private lastY = Number.NaN;
  private pending = true;

  constructor(
    private readonly scene: Scene,
    private readonly set: StreetSet,
    private readonly ground: StreetGround,
    /** Le matériau des tabliers (hub-decks.ts HubDecks.look) */
    private readonly material: MeshBasicMaterial,
    /** px : dessinées jusque-là ; au-delà, les aplats du décalque */
    private readonly range: number,
    /** ms par image au plus */
    private readonly budget: number
  ) {
    const info = set.info;
    this.styles = info.styles.map((style) => ({
      slabs: style.slabs.map(shade),
      curb: shade(style.curb),
      face: shade(style.face),
      court: shade(style.court),
      lawn: shade(style.lawn),
    }));
    this.colors = info.colors.map(shade);
    this.gutter = shade(info.gutter);
    const put = <T>(by: Map<number, T[]>, key: number, item: T) => {
      const list = by.get(key);
      if (list) {
        list.push(item);
      } else {
        by.set(key, [item]);
      }
    };
    for (const [by, shapes] of [
      [this.blocksBy, set.blocks],
      [this.courtsBy, set.courts],
    ] as const) {
      for (const shape of shapes) {
        for (const key of keysOf(shape, CURB_WIDTH)) {
          put(by, key, shape);
        }
      }
    }
    for (const mark of info.marks) {
      put(this.marksBy, keyOf(mark[0], mark[1]), mark);
    }
    const reach = set.dropReach + CELL;
    for (const drop of info.drops) {
      const box = { x0: drop[0], y0: drop[1], x1: drop[0], y1: drop[1] };
      for (const key of keysOf(box, reach)) {
        put(this.dropsBy, key, drop);
      }
    }
  }

  /** Les triangles dessinables maintenant (la mesure) */
  get triangles(): number {
    let sum = 0;
    for (const { mesh } of this.tiles.values()) {
      sum += (mesh?.geometry.getAttribute("position").count ?? 0) / 3;
    }
    return sum;
  }

  /** Fait et défait les carreaux autour de (x, y) (px, carte), `budget` ms au plus */
  update(x: number, y: number, budget = this.budget) {
    const moved = Math.hypot(x - this.lastX, y - this.lastY);
    if (!this.pending && !this.job && moved < 48) {
      return;
    }
    this.lastX = x;
    this.lastY = y;
    const from = performance.now();
    for (const [key, tile] of this.tiles) {
      if (apart(tile.x, tile.y, x, y) > this.range + STREET_TILE / 2) {
        this.drop(tile);
        this.tiles.delete(key);
      }
    }
    do {
      if (!this.job) {
        const next = this.nearest(x, y);
        if (next < 0) {
          return;
        }
        this.job = { key: next, run: this.building(next) };
      }
      const step = this.job.run.next();
      if (step.done) {
        const [tx, ty] = placeOf(this.job.key);
        this.tiles.set(this.job.key, { mesh: step.value, x: tx, y: ty });
        if (step.value) {
          this.scene.add(step.value);
        }
        this.job = null;
      }
    } while (performance.now() - from < budget);
  }

  /** Le carreau à faire le plus proche, -1 : aucun (`pending` : le sol se charge) */
  private nearest(x: number, y: number): number {
    const r = Math.ceil(this.range / STREET_TILE);
    const ci = Math.floor(x / STREET_TILE);
    const cj = Math.floor(y / STREET_TILE);
    let best = -1;
    let near = this.range;
    this.pending = false;
    for (let j = Math.max(0, cj - r); j <= cj + r; j++) {
      for (let i = Math.max(0, ci - r); i <= ci + r; i++) {
        const key = j * 4096 + i;
        if (
          this.tiles.has(key) ||
          !(this.blocksBy.has(key) || this.marksBy.has(key))
        ) {
          continue;
        }
        const [tx, ty] = placeOf(key);
        const d = apart(tx, ty, x, y);
        if (d >= near) {
          continue;
        }
        const e = STREET_TILE;
        const ready =
          this.ground.loaded(tx, ty) &&
          this.ground.loaded(tx + e, ty) &&
          this.ground.loaded(tx, ty + e) &&
          this.ground.loaded(tx + e, ty + e);
        if (!ready) {
          this.pending = true;
          continue;
        }
        best = key;
        near = d;
      }
    }
    return best;
  }

  private drop(tile: Tile) {
    tile.mesh?.removeFromParent();
    tile.mesh?.geometry.dispose();
  }

  dispose() {
    for (const tile of this.tiles.values()) {
      this.drop(tile);
    }
    this.tiles.clear();
    this.job = null;
  }

  // ---- Un carreau ----

  private vertex(x: number, y: number, z: number, [r, g, b]: Color3) {
    this.positions.push(x, -y, z);
    this.shades.push(r, g, b);
  }

  /** Un polygone convexe à plat sur le sol, `lift` au-dessus de lui */
  private lay(
    poly: Poly,
    color: Color3,
    lift: (x: number, y: number) => number
  ) {
    const at = poly.map(([x, y]) => this.ground.height(x, y) + lift(x, y));
    for (let k = 2; k < poly.length; k++) {
      for (const n of [0, k - 1, k]) {
        this.vertex(poly[n][0], poly[n][1], at[n], color);
      }
    }
  }

  private *building(key: number): Generator<void, Mesh | null, void> {
    this.positions.clear();
    this.shades.clear();
    const [x0, y0] = placeOf(key);
    const blocks = this.blocksBy.get(key) ?? [];
    const courts = this.courtsBy.get(key) ?? [];
    const drops = this.dropsBy.get(key) ?? [];
    const set = this.set;
    const top = (x: number, y: number) => set.top(x, y, drops);
    const court = (x: number, y: number) => top(x, y) + COURT_LIFT;

    // Le dessus, case par case du terrain (sur ses facettes)
    for (let j = 0; j < CELLS; j++) {
      for (let i = 0; i < CELLS; i++) {
        const x = x0 + i * CELL;
        const y = y0 + j * CELL;
        const kind = this.whole(x, y);
        if (kind === 0) {
          continue;
        }
        const over = (shape: Shape) =>
          shape.x0 < x + CELL &&
          shape.y0 < y + CELL &&
          shape.x1 > x &&
          shape.y1 > y;
        const tone = ((x + y) / CELL) & 1;
        if (kind !== 2) {
          for (const block of blocks) {
            if (over(block)) {
              const color = this.styles[block.s].slabs[tone];
              this.top(block, x, y, kind === 1, color, top, drops);
            }
          }
        }
        if (kind !== 1) {
          for (const block of courts) {
            if (over(block)) {
              const style = this.styles[block.s];
              const color = block.lawn ? style.lawn : style.court;
              this.top(block, x, y, kind === 2, color, court, drops);
            }
          }
        }
      }
      yield;
    }
    // Les bords
    let count = 0;
    for (const block of blocks) {
      for (const ring of block.rings) {
        for (let k = 0; k < ring.x.length; k++) {
          if (this.edge(block, ring, k, x0, y0, drops) && ++count % 24 === 0) {
            yield;
          }
        }
      }
    }
    yield;
    // Les lignes
    const marks = this.marksBy.get(key) ?? [];
    for (const [n, mark] of marks.entries()) {
      const [x, y, angle, length, width, color] = mark;
      // (its middle on an earlier, larger mark: laid over it)
      const over = marks.some((under, m) => m < n && markCovers(under, x, y));
      const flat = () => (over ? MARK_LIFT + MARK_OVER : MARK_LIFT);
      const a = (angle * Math.PI) / 180;
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      const at = (s: number, t: number): Point => [
        x + (ux * s * length) / 2 - (uy * t * width) / 2,
        y + (uy * s * length) / 2 + (ux * t * width) / 2,
      ];
      const quad: Poly = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
      for (const piece of split([quad], gridLines(quad))) {
        this.lay(piece, this.colors[color], flat);
      }
      if (++count % 24 === 0) {
        yield;
      }
    }
    return this.meshOf(key);
  }

  private meshOf(key: number): Mesh | null {
    if (this.positions.length === 0) {
      return null;
    }
    const [x0, y0] = placeOf(key);
    const position = this.positions.copy();
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
    geometry.setAttribute(
      "color",
      new Float32BufferAttribute(this.shades.copy(), 3)
    );
    const biome = this.ground.biome(x0 + STREET_TILE / 2, y0 + STREET_TILE / 2);
    geometry.setAttribute(
      "hubBiome",
      new Float32BufferAttribute(
        new Float32Array(position.length / 3).fill(biome),
        1
      )
    );
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, this.material);
    mesh.name = "rues";
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  /** Une case toute d'un tenant : 0 vide, 1 trottoir, 2 cour ; -1 : un bord y passe */
  private whole(x: number, y: number): number {
    const kind = this.set.kindAt(x + 1, y + 1);
    for (let j = 0; j <= CELL; j += LIFT_STEP) {
      for (let i = 0; i <= CELL; i += LIFT_STEP) {
        if (this.set.kindAt(x + i, y + j) !== kind) {
          return -1;
        }
      }
    }
    return kind;
  }

  /** Le dessus d'un bloc dans une case */
  private top(
    shape: Shape,
    x: number,
    y: number,
    whole: boolean,
    color: Color3,
    lift: (x: number, y: number) => number,
    drops: readonly Drop[]
  ) {
    const e = CELL;
    let pieces: Poly[];
    if (whole) {
      // (la diagonale du terrain : Island.heightAt)
      pieces = [
        [
          [x, y],
          [x + e, y],
          [x + e, y + e],
        ],
        [
          [x, y],
          [x + e, y + e],
          [x, y + e],
        ],
      ];
    } else {
      const rings: Vector2[][] = [];
      for (const [k, ring] of shape.rings.entries()) {
        let poly: Poly = Array.from(ring.x, (v, n) => [v, ring.y[n]]);
        poly = clip(poly, 1, 0, x + e);
        poly = clip(poly, -1, 0, -x);
        poly = clip(poly, 0, 1, y + e);
        poly = clip(poly, 0, -1, -y);
        if (poly.length < 3 || Math.abs(areaOf(poly)) < 0.02) {
          if (k === 0) {
            return;
          }
          continue;
        }
        rings.push(poly.map(([px, py]) => new Vector2(px, py)));
      }
      const [contour, ...holes] = rings;
      const all = [...contour, ...holes.flat()];
      pieces = split(
        ShapeUtils.triangulateShape(contour, holes).map((face) =>
          face.map((n): Point => [all[n].x, all[n].y])
        ),
        [[1, -1, x - y]]
      );
    }
    for (const drop of drops) {
      const reach = this.set.dropReach;
      if (
        Math.abs(drop[0] - x - e / 2) < e / 2 + reach &&
        Math.abs(drop[1] - y - e / 2) < e / 2 + reach
      ) {
        pieces = split(pieces, dropLines(drop, this.set.info));
      }
    }
    for (const piece of pieces) {
      this.lay(piece, color, lift);
    }
  }

  /** Une arête d'un trottoir : sa face, sa bordure et son caniveau le long d'une rue */
  private edge(
    block: Shape,
    ring: Ring,
    k: number,
    x0: number,
    y0: number,
    drops: readonly Drop[]
  ): boolean {
    const n = (k + 1) % ring.x.length;
    const ax = ring.x[k];
    const ay = ring.y[k];
    const bx = ring.x[n];
    const by = ring.y[n];
    const e = STREET_TILE;
    if (
      Math.max(ax, bx) < x0 ||
      Math.max(ay, by) < y0 ||
      Math.min(ax, bx) > x0 + e ||
      Math.min(ay, by) > y0 + e
    ) {
      return false;
    }
    const lines = gridLines([
      [ax, ay],
      [bx, by],
    ]);
    for (const drop of drops) {
      lines.push(...dropLines(drop, this.set.info));
    }
    const cuts = [0, 1];
    for (const [a, b, c] of lines) {
      const da = a * ax + b * ay - c;
      const db = a * bx + b * by - c;
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        cuts.push(da / (da - db));
      }
    }
    cuts.sort((a, b) => a - b);
    const style = this.styles[block.s];
    const curb = ring.curb[k] === "1";
    const height = this.ground.height.bind(this.ground);
    const at = (t: number) => {
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      const nx = ring.nx[k] + (ring.nx[n] - ring.nx[k]) * t;
      const ny = ring.ny[k] + (ring.ny[n] - ring.ny[k]) * t;
      const lift = this.set.top(x, y, drops) + (curb ? CURB_PROUD : 0);
      const ground = height(x, y);
      const ix = x + nx * CURB_WIDTH;
      const iy = y + ny * CURB_WIDTH;
      const gx = x - nx * GUTTER_WIDTH;
      const gy = y - ny * GUTTER_WIDTH;
      return {
        x,
        y,
        top: ground + lift,
        foot: ground - FACE_DEPTH,
        ix,
        iy,
        inner: curb
          ? height(ix, iy) + this.set.top(ix, iy, drops) + CURB_PROUD
          : 0,
        gx,
        gy,
        gz: curb ? height(gx, gy) + GUTTER_LIFT : 0,
        ground: ground + GUTTER_LIFT,
      };
    };
    let p = at(0);
    for (let c = 1; c < cuts.length; c++) {
      if (cuts[c] - cuts[c - 1] < 1e-4) {
        continue;
      }
      const q = at(cuts[c]);
      const mx = (p.x + q.x) / 2;
      const my = (p.y + q.y) / 2;
      // (chaque morceau dans un seul carreau)
      if (mx >= x0 && mx < x0 + e && my >= y0 && my < y0 + e) {
        this.quad(
          [p.x, p.y, p.foot],
          [q.x, q.y, q.foot],
          [q.x, q.y, q.top],
          [p.x, p.y, p.top],
          style.face
        );
        if (curb) {
          this.quad(
            [p.x, p.y, p.top],
            [q.x, q.y, q.top],
            [q.ix, q.iy, q.inner],
            [p.ix, p.iy, p.inner],
            style.curb
          );
          this.quad(
            [p.gx, p.gy, p.gz],
            [q.gx, q.gy, q.gz],
            [q.x, q.y, q.ground],
            [p.x, p.y, p.ground],
            this.gutter
          );
        }
      }
      p = q;
    }
    return true;
  }

  private quad(a: Color3, b: Color3, c: Color3, d: Color3, color: Color3) {
    for (const [x, y, z] of [a, b, c, a, c, d]) {
      this.vertex(x, y, z, color);
    }
  }
}

/** Les lignes du terrain (ses cases, leurs diagonales) qu'un polygone traverse */
function gridLines(poly: Poly): Color3[] {
  const lines: Color3[] = [];
  for (const [a, b] of [
    [1, 0],
    [0, 1],
    [1, -1],
  ]) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const [x, y] of poly) {
      lo = Math.min(lo, a * x + b * y);
      hi = Math.max(hi, a * x + b * y);
    }
    for (let k = Math.floor(lo / CELL) + 1; k * CELL < hi; k++) {
      lines.push([a, b, k * CELL]);
    }
  }
  return lines;
}

function keyOf(x: number, y: number): number {
  return Math.floor(y / STREET_TILE) * 4096 + Math.floor(x / STREET_TILE);
}

function placeOf(key: number): Point {
  return [(key % 4096) * STREET_TILE, Math.floor(key / 4096) * STREET_TILE];
}

/** Du point (x, y) au carreau posé en (tx, ty) (px) */
function apart(tx: number, ty: number, x: number, y: number): number {
  return Math.hypot(
    Math.max(tx - x, 0, x - tx - STREET_TILE),
    Math.max(ty - y, 0, y - ty - STREET_TILE)
  );
}

function* keysOf(
  box: { x0: number; y0: number; x1: number; y1: number },
  pad: number
): Generator<number> {
  const at = (v: number) => Math.floor(v / STREET_TILE);
  for (let j = at(box.y0 - pad); j <= at(box.y1 + pad); j++) {
    for (let i = at(box.x0 - pad); i <= at(box.x1 + pad); i++) {
      yield j * 4096 + i;
    }
  }
}
