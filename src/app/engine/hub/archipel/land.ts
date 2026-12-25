/**
 * Le sol d'une île construite, calculé en entier à partir de ce qu'elle garde : ses
 * formes de relief, ses coups de pinceau, ses biomes peints, sa piste. Toujours le
 * même résultat pour les mêmes données. Dans l'ordre : la côte (et ses criques), le
 * relief, l'adouci, le sol aplati sous la piste, la lave, les lacs, les rivières.
 * Repères : px depuis le milieu de l'île, hauteurs en px au-dessus de la mer.
 */
import {
  LAND_CELL,
  LAND_SIDE,
  LandGrid,
  gridAt,
  paintIndex,
  placeOf,
} from "./paint";
import { LEVEL_HEIGHT, Piece, TRACK_HALF, TRACK_RIM } from "./pieces";
import { type Coast, DOCK_Y, shoreDistance } from "./plot-shape";
import {
  Shape,
  craterOf,
  cutOf,
  liftOf,
  reachOf,
  riverLine,
  waterDistance,
} from "./shapes";
import { footprint } from "./track";

export interface LandPlan {
  /** Sa côte : son rang (plot-shape.ts) */
  coast: Coast;
  shapes: readonly Shape[];
  /** Où le relief est adouci (0 à 255) ; null : nulle part */
  soft: LandGrid | null;
  /** Les biomes peints (paint.ts : rang + 1) ; null : aucun */
  paint: LandGrid | null;
  /** La piste : le sol s'aplatit dessous */
  pieces: readonly Piece[];
}

export const LIQUID = { none: 0, sea: 1, fresh: 2, lava: 3 } as const;

export interface Land {
  coast: Coast;
  /** Par point de la grille (paint.ts), en lignes */
  heights: Float32Array;
  liquid: Uint8Array;
  /** Le biome montré (rang + 1), 0 en mer */
  biomes: LandGrid;
  /** La distance signée à l'eau la plus proche (px) : négative dans l'eau */
  shore: Float32Array;
}

/** L'herbe à cette hauteur (px), la mer à 0 ; elle y monte sur cette distance (px) */
export const GRASS = 12;
const BEACH = 70;
/** La plage dépasse de l'eau d'autant (px), comme les côtes de l'île */
const BEACH_EDGE = 1.8;
/** Le sable s'arrête à cette distance de la côte (px) */
const SAND = 58;
/** Le relief atteint sa hauteur à cette distance de la côte (px) */
const CLIFF = 48;
/** Le sol le plus haut, le fond d'une vallée (px) */
export const LAND_TOP = 390;
const VALLEY_FLOOR = 2.2;
/** Deux eaux de mer se rejoignent en rond (px) */
const MELT = 36;

/** Le pied du ponton, son chemin vers l'herbe : ni forme, ni eau autour (px) */
const CLEAR = { from: -60, to: 130, near: 60, far: 150 };

/** Le sol aplati sous la piste (demi-largeur), sa pente au-delà (px par px) */
const BED = TRACK_HALF + TRACK_RIM + 6;
const CUT_SLOPE = 0.9;
/** Une tranchée va au plus jusque-là (px au-delà du lit) */
const CUT_REACH = 190;
/** L'eau douce, sous la piste, au moins d'autant (px) */
const UNDER_TRACK = 3;

/** L'eau d'un lac sous sa rive la plus basse (px), sa première rive au-dessus */
const LAKE_DROP = 4;
const BANK_RISE = 2.6;
const BANK_SLOPE = 0.7;
const BANK_REACH = 130;
/** Une eau douce reste au-dessus de la mer (px) */
const LAKE_LOW = 0.6;
/** Le tour d'un lac, sondé en autant de points, à cette distance de l'eau (px) */
const LAKE_PROBES = 32;
const LAKE_PROBE = 14;

const POINTS = LAND_SIDE * LAND_SIDE;
const HALF = (LAND_SIDE - 1) / 2;

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

/** 0 au ponton, 1 loin de lui */
function clearOf(x: number, y: number): number {
  const along = Math.max(DOCK_Y + CLEAR.from, Math.min(DOCK_Y + CLEAR.to, y));
  return smooth(
    (Math.hypot(x, y - along) - CLEAR.near) / (CLEAR.far - CLEAR.near)
  );
}

/** Les points de la grille à moins de `reach` d'un endroit (px) */
function near(
  x: number,
  y: number,
  reach: number,
  visit: (k: number, px: number, py: number) => void
) {
  const clip = (value: number) => Math.max(0, Math.min(LAND_SIDE - 1, value));
  const i0 = clip(Math.ceil((x - reach) / LAND_CELL + HALF));
  const i1 = clip(Math.floor((x + reach) / LAND_CELL + HALF));
  const j0 = clip(Math.ceil((y - reach) / LAND_CELL + HALF));
  const j1 = clip(Math.floor((y + reach) / LAND_CELL + HALF));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      visit(j * LAND_SIDE + i, (i - HALF) * LAND_CELL, (j - HALF) * LAND_CELL);
    }
  }
}

const everywhere = (value: (x: number, y: number) => number): Float32Array =>
  Float32Array.from({ length: POINTS }, (_, k) => {
    const { x, y } = placeOf(k);
    return value(x, y);
  });

/** Ce qui ne change jamais : la côte de chaque île neuve, le tour du ponton */
const coasts: Float32Array[] = [];
const bareCoast = (of: Coast): Float32Array =>
  (coasts[of] ??= everywhere((x, y) => shoreDistance(of, x, y)));
let clearing: Float32Array | null = null;
const clearGround = (): Float32Array => (clearing ??= everywhere(clearOf));

/** Le plus petit des deux, en rond là où ils se valent */
function melt(a: number, b: number): number {
  const h = Math.max(0, MELT - Math.abs(a - b)) / MELT;
  return Math.min(a, b) - (h * h * MELT) / 4;
}

/** La distance à la côte, criques comprises (px, négative en mer) */
export function coastDistance(
  of: Coast,
  shapes: readonly Shape[],
  x: number,
  y: number
): number {
  let coast = shoreDistance(of, x, y);
  for (const shape of shapes) {
    if (shape.kind === "cove") {
      coast = melt(
        coast,
        waterDistance(shape, x, y) + (1 - clearOf(x, y)) * 400
      );
    }
  }
  return coast;
}

/** La côte d'une île avec ses criques, en chaque point */
function coastOf({ coast: of, shapes }: LandPlan): Float32Array {
  const coast = bareCoast(of);
  const clear = clearGround();
  const coves = shapes.filter(({ kind }) => kind === "cove");
  if (coves.length === 0) {
    return coast;
  }
  const out = Float32Array.from(coast);
  for (const cove of coves) {
    near(cove.x, cove.y, reachOf(cove) + MELT * 3, (k, x, y) => {
      out[k] = melt(out[k], waterDistance(cove, x, y) + (1 - clear[k]) * 400);
    });
  }
  return out;
}

const beachRise = (coast: number) =>
  BEACH_EDGE + (GRASS - BEACH_EDGE) * smooth(coast / BEACH);

/** Le relief, sans piste ni eau douce */
function reliefOf(shapes: readonly Shape[], coast: Float32Array): Float32Array {
  const clear = clearGround();
  const lift = new Float32Array(POINTS);
  const valley = ({ kind }: Shape) => kind === "valley";
  for (const shape of shapes.filter((one) => !valley(one))) {
    near(shape.x, shape.y, reachOf(shape), (k, x, y) => {
      lift[k] += liftOf(shape, x, y);
    });
  }
  // (les vallées ensuite, dans tout ce qui s'élève)
  for (const shape of shapes.filter(valley)) {
    near(shape.x, shape.y, reachOf(shape), (k, x, y) => {
      lift[k] += liftOf(shape, x, y) - lift[k] * cutOf(shape, x, y);
    });
  }
  const heights = new Float32Array(POINTS);
  for (let k = 0; k < POINTS; k++) {
    if (coast[k] <= 0) {
      continue;
    }
    const base = beachRise(coast[k]);
    const ground = base + lift[k] * smooth(coast[k] / CLIFF) * clear[k];
    heights[k] = Math.max(
      Math.min(base, VALLEY_FLOOR),
      Math.min(LAND_TOP, ground)
    );
  }
  return heights;
}

const BLUR = 3;

/** Le sol adouci là où le pinceau est passé : la moyenne des terres voisines */
function soften(heights: Float32Array, coast: Float32Array, soft: LandGrid) {
  let [from, to] = [Float32Array.from(heights), new Float32Array(POINTS)];
  for (let pass = 0; pass < 2; pass++) {
    for (const step of [1, LAND_SIDE]) {
      for (let k = 0; k < POINTS; k++) {
        if (coast[k] <= 0) {
          continue;
        }
        let [sum, count] = [0, 0];
        for (let n = -BLUR; n <= BLUR; n++) {
          const near = k + n * step;
          // (les bords de la grille sont en mer : jamais pris)
          if (near >= 0 && near < POINTS && coast[near] > 0) {
            sum += from[near];
            count++;
          }
        }
        to[k] = sum / count;
      }
      [from, to] = [to, from];
    }
  }
  for (let k = 0; k < POINTS; k++) {
    if (soft[k] > 0 && coast[k] > 0) {
      heights[k] += (from[k] - heights[k]) * (soft[k] / 255);
    }
  }
}

/** (une liste de pièces n'est jamais modifiée sur place) */
const ceilings = new WeakMap<readonly Piece[], Float32Array>();

/**
 * Le plus haut que le sol peut monter sans gêner la piste (px) : plat sous elle, puis
 * de plus en plus haut de chaque côté ; Infinity : loin d'elle
 */
function ceilingOf(pieces: readonly Piece[]): Float32Array | null {
  if (pieces.length === 0) {
    return null;
  }
  const known = ceilings.get(pieces);
  if (known) {
    return known;
  }
  const ceiling = new Float32Array(POINTS).fill(Infinity);
  for (const piece of pieces) {
    for (const point of footprint(piece)) {
      const level = GRASS + point.level * LEVEL_HEIGHT;
      near(point.x, point.y, BED + CUT_REACH, (k, x, y) => {
        const past = Math.hypot(x - point.x, y - point.y) - BED;
        if (past <= CUT_REACH) {
          const top = level + Math.max(0, past) * CUT_SLOPE;
          if (top < ceiling[k]) {
            ceiling[k] = top;
          }
        }
      });
    }
  }
  ceilings.set(pieces, ceiling);
  return ceiling;
}

/** L'eau douce en train d'être posée */
class FreshWater {
  /** La distance signée à l'eau douce la plus proche, son niveau là */
  readonly distance = new Float32Array(POINTS).fill(Infinity);
  readonly level = new Float32Array(POINTS);

  constructor(
    private readonly heights: Float32Array,
    private readonly coast: Float32Array,
    private readonly ceiling: Float32Array | null
  ) {}

  /** Le sol à cet endroit ; Infinity en mer (elle ne retient pas un lac) */
  private ground(x: number, y: number): number {
    const k = gridAt(x, y);
    return k < 0 || this.coast[k] <= 0 ? Infinity : this.heights[k];
  }

  /** L'eau à cette distance, à ce niveau : la plus proche gagne */
  private put(k: number, distance: number, level: number) {
    const clear = clearGround();
    const kept = distance + (1 - clear[k]) * 200;
    if (kept < this.distance[k]) {
      this.distance[k] = kept;
      this.level[k] = level;
    }
  }

  lake(shape: Shape) {
    let level = Infinity;
    for (let n = 0; n < LAKE_PROBES; n++) {
      const angle = (n / LAKE_PROBES) * 2 * Math.PI;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const half = shape.size / 2;
      const out =
        half -
        waterDistance(shape, shape.x + cos * half, shape.y + sin * half) +
        LAKE_PROBE;
      level = Math.min(
        level,
        this.ground(shape.x + cos * out, shape.y + sin * out) - LAKE_DROP
      );
    }
    const reach = reachOf(shape);
    // (une piste traverse le lac : l'eau reste dessous)
    near(shape.x, shape.y, reach, (k, x, y) => {
      if (this.ceiling && waterDistance(shape, x, y) < 0) {
        level = Math.min(level, this.ceiling[k] - UNDER_TRACK);
      }
    });
    if (level === Infinity) {
      return;
    }
    const at = Math.max(LAKE_LOW, level);
    near(shape.x, shape.y, reach + BANK_REACH, (k, x, y) => {
      this.put(k, waterDistance(shape, x, y), at);
    });
  }

  river(shape: Shape) {
    const line = riverLine(shape);
    const half = shape.height / 2;
    let last = Infinity;
    const levels = line.map((point, k) => {
      const next = line[Math.min(line.length - 1, k + 1)];
      const back = line[Math.max(0, k - 1)];
      const long = Math.hypot(next.x - back.x, next.y - back.y) || 1;
      const [ox, oy] = [(next.y - back.y) / long, (back.x - next.x) / long];
      const here = gridAt(point.x, point.y);
      let level = Infinity;
      if (here >= 0 && this.distance[here] < 0) {
        // (dans un lac : son niveau)
        level = this.level[here];
      } else {
        for (const off of [0, half + 10, -half - 10]) {
          level = Math.min(
            level,
            this.ground(point.x + ox * off, point.y + oy * off) - LAKE_DROP
          );
        }
      }
      if (this.ceiling && here >= 0) {
        level = Math.min(level, this.ceiling[here] - UNDER_TRACK);
      }
      // (elle descend, ou reste à plat)
      last = Math.min(last, level === Infinity ? LAKE_LOW : level);
      last = Math.max(LAKE_LOW, last);
      return last;
    });
    const best = new Map<number, [number, number]>();
    for (const [n, point] of line.entries()) {
      near(point.x, point.y, half + BANK_REACH, (k, x, y) => {
        const d = Math.hypot(x - point.x, y - point.y) - half;
        const known = best.get(k);
        if (!known || d < known[0]) {
          best.set(k, [d, levels[n]]);
        }
      });
    }
    for (const [k, [distance, level]] of best) {
      this.put(k, distance, level);
    }
  }

  /** L'eau creusée dans le sol, ses rives ni trop basses ni trop raides */
  settle(liquid: Uint8Array) {
    const { heights, coast, distance, level } = this;
    for (let k = 0; k < POINTS; k++) {
      const d = distance[k];
      if (coast[k] <= 0 || d > BANK_REACH) {
        continue;
      }
      if (d < 0) {
        heights[k] = level[k];
        liquid[k] = LIQUID.fresh;
        continue;
      }
      if (liquid[k] === LIQUID.lava) {
        continue;
      }
      const low = level[k] + BANK_RISE;
      const high = low + d * BANK_SLOPE;
      const eased = Math.max(0, d - BANK_REACH / 2) / (BANK_REACH / 2);
      const cut = Math.min(heights[k], high);
      heights[k] = cut + (heights[k] - cut) * eased;
      if (d < LAND_CELL * 1.5) {
        heights[k] = Math.max(heights[k], low);
      }
    }
  }
}

/** La lave des volcans : plate, au fond de leur cratère */
function lavaOf(
  shapes: readonly Shape[],
  heights: Float32Array,
  coast: Float32Array,
  liquid: Uint8Array
) {
  for (const shape of shapes) {
    const middle = gridAt(shape.x, shape.y);
    if (shape.kind !== "volcano" || middle < 0 || coast[middle] <= 0) {
      continue;
    }
    const { lava } = craterOf(shape);
    const level = heights[middle];
    near(shape.x, shape.y, Math.max(lava, LAND_CELL), (k, x, y) => {
      if (Math.hypot(x - shape.x, y - shape.y) <= lava && coast[k] > 0) {
        liquid[k] = LIQUID.lava;
        heights[k] = Math.min(level, heights[k] + LAKE_DROP);
      }
    });
  }
}

/** Sans peinture : le sable, l'herbe ; une montagne enneigée, un volcan noir */
function biomesOf(
  plan: LandPlan,
  heights: Float32Array,
  coast: Float32Array
): LandGrid {
  const [meadow, beach, rock, snow, volcano] = (
    ["meadow", "beach", "rock", "snow", "volcano"] as const
  ).map((paint) => paintIndex(paint));
  const biomes = new Uint8Array(POINTS);
  for (let k = 0; k < POINTS; k++) {
    if (coast[k] > 0) {
      biomes[k] = coast[k] < SAND ? beach : meadow;
    }
  }
  for (const shape of plan.shapes) {
    if (shape.kind !== "mountain" && shape.kind !== "volcano") {
      continue;
    }
    near(shape.x, shape.y, shape.size / 2, (k, x, y) => {
      const share = liftOf(shape, x, y) / shape.height;
      if (coast[k] <= 0 || heights[k] < GRASS + shape.height * 0.1) {
        return;
      }
      if (shape.kind === "volcano") {
        biomes[k] = share > 0.12 ? volcano : biomes[k];
      } else if (share > 0.58) {
        biomes[k] = snow;
      } else if (share > 0.2) {
        biomes[k] = rock;
      }
    });
  }
  const { paint } = plan;
  if (paint) {
    for (let k = 0; k < POINTS; k++) {
      if (paint[k] > 0 && coast[k] > 0) {
        biomes[k] = paint[k];
      }
    }
  }
  return biomes;
}

const lands = new WeakMap<LandPlan, Land>();

/** Le sol d'un terrain voulu, calculé une fois (ni l'un ni l'autre ne changent) */
export function landFor(plan: LandPlan): Land {
  const land = lands.get(plan) ?? landOf(plan);
  lands.set(plan, land);
  return land;
}

export function landOf(plan: LandPlan): Land {
  const coast = coastOf(plan);
  const heights = reliefOf(plan.shapes, coast);
  if (plan.soft) {
    soften(heights, coast, plan.soft);
  }
  const ceiling = ceilingOf(plan.pieces);
  if (ceiling) {
    for (let k = 0; k < POINTS; k++) {
      heights[k] = Math.min(heights[k], ceiling[k]);
    }
  }
  const liquid = new Uint8Array(POINTS);
  for (let k = 0; k < POINTS; k++) {
    liquid[k] = coast[k] > 0 ? LIQUID.none : LIQUID.sea;
  }
  const biomes = biomesOf(plan, heights, coast);
  lavaOf(plan.shapes, heights, coast, liquid);
  const fresh = new FreshWater(heights, coast, ceiling);
  for (const shape of plan.shapes) {
    if (shape.kind === "lake") {
      fresh.lake(shape);
    }
  }
  for (const shape of plan.shapes) {
    if (shape.kind === "river") {
      fresh.river(shape);
    }
  }
  fresh.settle(liquid);
  const shore = new Float32Array(POINTS);
  for (let k = 0; k < POINTS; k++) {
    shore[k] = Math.min(coast[k], fresh.distance[k]);
  }
  return { coast: plan.coast, heights, liquid, biomes, shore };
}

/** La hauteur du sol, de l'eau, à cet endroit (px) */
export const heightOf = ({ heights }: Land, x: number, y: number) =>
  between(heights, x, y);

/** La distance signée à l'eau la plus proche (px, négative dans l'eau) */
export const shoreOf = ({ shore }: Land, x: number, y: number) =>
  between(shore, x, y);

/** Une valeur entre les points de la grille */
function between(heights: Float32Array, x: number, y: number): number {
  const clip = (value: number) =>
    Math.max(0, Math.min(LAND_SIDE - 1.001, value / LAND_CELL + HALF));
  const [u, v] = [clip(x), clip(y)];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [a, b] = [u - i, v - j];
  const k = j * LAND_SIDE + i;
  return (
    (heights[k] * (1 - a) + heights[k + 1] * a) * (1 - b) +
    (heights[k + LAND_SIDE] * (1 - a) + heights[k + LAND_SIDE + 1] * a) * b
  );
}

/** Les mêmes hauteurs, eaux et biomes, partout */
export const sameLand = (a: Land, b: Land): boolean =>
  a === b ||
  (["heights", "liquid", "biomes", "shore"] as const).every((key) => {
    const [one, other] = [a[key], b[key]];
    return one.every((value, k) => value === other[k]);
  });

/** Une île neuve : plate, sa plage, rien de posé */
export const bareOf = (coast: Coast): LandPlan => ({
  coast,
  shapes: [],
  soft: null,
  paint: null,
  pieces: [],
});
/** La première, telle qu'elle est offerte */
export const BARE = bareOf(0);
