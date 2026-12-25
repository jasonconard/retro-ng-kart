/**
 * Les décors posés sur une île construite : où ils tiennent, ce qui les refuse, le
 * pinceau qui en sème, celui sous le pointeur, leurs lignes dans la région (island.ts).
 * Leur liste : decor-catalog.ts. Repères : px depuis le milieu de l'île, y vers le sud,
 * caps en degrés comme les formes (0 au sud, 90 à l'est) : là où regarde leur façade.
 *
 * Un décor reste droit, même en pente : son dessous s'enfonce (`sink`) ; quand il n'y
 * en a pas assez pour le bas de la pente, il est refusé (« steep »).
 */
import type { IslandInfo } from "../island";
import { DecorInfo, Foot, decorInfo } from "./decor-catalog";
import { GRASS, LIQUID, Land } from "./land";
import { LAND_CELL, LAND_SIDE, gridAt } from "./paint";
import { LEVEL_HEIGHT, Piece, TRACK_HALF, TRACK_RIM, degrees } from "./pieces";
import { PLOT_SIZE, offShore } from "./plot-shape";
import { Aim, footprint } from "./track";
import { PlotBase, TRACK_LIFT } from "./track-line";

export interface Decor {
  id: number;
  /** Son `id` dans le catalogue */
  kind: string;
  /** Le rang de sa variante dans le catalogue */
  variant: number;
  x: number;
  y: number;
  dir: number;
  /** 1 : la taille habituelle sur l'île */
  scale: number;
}

/**
 * Les places d'une île. Un décor en prend une par 600 triangles (`room`) : 180 000 au
 * plus, un cinquième de ce qu'une tablette dessine en course
 */
export const MAX_DECOR = 300;
/** Des décors différents, au plus : chacun est un appel de dessin de plus */
export const MAX_DECOR_KINDS = 40;

export type DecorFault =
  /** Plus de place, trop de décors différents (les limites de l'île) */
  | "full"
  | "kinds"
  /** De l'eau, de la lave ; pour un décor d'eau : la terre */
  | "water"
  | "lava"
  | "dry"
  /** Le pied du ponton, le quai */
  | "landing"
  | "track"
  /** Contre un autre décor */
  | "tight"
  /** Un bord dans le vide, ou enterré */
  | "steep";

/** Ce sur quoi on pose */
export interface DecorGround {
  land: Land;
  pieces: readonly Piece[];
}

/** De la rambarde au décor, au moins (px) */
const TRACK_MARGIN = 6;
const CORRIDOR = TRACK_HALF + TRACK_RIM + TRACK_MARGIN;
/** Sous une piste en hauteur : l'épaisseur du tablier, un peu d'air (px) */
const DECK_ROOM = 10;
/** Un kart et sa caméra passent sous une arche de cette hauteur (px) */
const KART_ROOM = 40;
/** Deux pieds se chevauchent d'un rien : des barrières bout à bout, en angle (part, px) */
const SHRINK = 0.85;
const SLACK = 4;
/** Deux décors au même endroit (px) */
const TWIN = 4;
/** Le bord d'un décor au-dessus du sol, au plus (px) ; enterré, au plus (sa hauteur) */
const GAP = 4;
const BURIED = 0.6;
/** Le ponton, le bateau à quai : le passage gardé libre, à terre, en mer (px) */
const LANDING = { y: offShore(-Math.PI / 2, -24).y, inland: 110, sea: 90 };
const LANDING_HALF = 50;
/** Le doigt attrape un petit décor d'aussi loin (px) */
const PICK = 10;
const PICK_STEP = 10;
/** L'anneau autour d'un décor : ses points, à cette distance (px) */
const OUTLINE_POINTS = 48;
const OUTLINE_AWAY = 5;

const within = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

/** Un décor remis dans ses bornes */
export function clampDecor(decor: Decor): Decor {
  const { scale, variants } = decorInfo(decor.kind);
  const reach = PLOT_SIZE / 2;
  return {
    ...decor,
    variant: within(Math.round(decor.variant), 0, variants.length - 1),
    x: within(decor.x, -reach, reach),
    y: within(decor.y, -reach, reach),
    dir: degrees(decor.dir),
    scale: within(decor.scale, scale[0], scale[1]),
  };
}

/** Un décor neuf, à sa taille de départ, la façade au sud */
export function newDecor(
  kind: string,
  x: number,
  y: number,
  id: number,
  more: Partial<Pick<Decor, "variant" | "dir" | "scale">> = {}
): Decor {
  const [, , scale] = decorInfo(kind).scale;
  return clampDecor({ id, kind, variant: 0, x, y, dir: 0, scale, ...more });
}

/** Les places prises par des décors (la jauge : sur MAX_DECOR) */
export const decorRoom = (decor: readonly Decor[]): number =>
  decor.reduce((sum, { kind }) => sum + decorInfo(kind).room, 0);

/** Un pied sur l'île : un rectangle tourné, ou un cercle (`r`, hx et hy à 0) */
interface Base {
  x: number;
  y: number;
  hx: number;
  hy: number;
  r: number;
}

/** Les axes d'un décor sur la carte : sa largeur, sa façade */
function axesOf(dir: number): [number, number] {
  const angle = (dir * Math.PI) / 180;
  return [Math.sin(angle), Math.cos(angle)];
}

/** Le point du décor à `across` de côté et `ahead` devant lui (px) */
function pointOf(decor: Decor, across: number, ahead: number) {
  const [sin, cos] = axesOf(decor.dir);
  return {
    x: decor.x + across * cos + ahead * sin,
    y: decor.y - across * sin + ahead * cos,
  };
}

const sides = (foot: Foot): readonly number[] =>
  typeof foot === "number" ? [0, 0] : foot;

/** Ses pieds : un seul, deux pour une arche */
function basesOf(decor: Decor, { foot }: DecorInfo): Base[] {
  const { scale } = decor;
  const [hx, hy, gap = 0] = sides(foot).map((side) => side * scale);
  const r = typeof foot === "number" ? foot * scale : 0;
  return (gap > 0 ? [-gap, gap] : [0]).map((across) => ({
    ...pointOf(decor, across, 0),
    hx,
    hy,
    r,
  }));
}

/** D'un point au bord d'un pied tourné vers `dir` (px, négatif dedans) */
function toBase(base: Base, dir: number, x: number, y: number): number {
  const [sin, cos] = axesOf(dir);
  const [dx, dy] = [x - base.x, y - base.y];
  const qx = Math.abs(dx * cos - dy * sin) - base.hx;
  const qy = Math.abs(dx * sin + dy * cos) - base.hy;
  return (
    Math.hypot(Math.max(0, qx), Math.max(0, qy)) +
    Math.min(0, Math.max(qx, qy)) -
    base.r
  );
}

/** Tout ce qu'il couvre, vu du ciel : son pied élargi de ce qui en dépasse */
function coverOf(decor: Decor, { foot, reach }: DecorInfo): Base {
  const [hx, hy, gap = 0] = sides(foot);
  const wide = gap + hx;
  return {
    x: decor.x,
    y: decor.y,
    hx: wide * decor.scale,
    hy: hy * decor.scale,
    r: Math.max(0, reach - Math.hypot(wide, hy)) * decor.scale,
  };
}

/** Le tour de ce qu'il couvre, un peu au large (px depuis le milieu de l'île) */
export function decorOutline(decor: Decor): { x: number; y: number }[] {
  const { hx, hy, r } = coverOf(decor, decorInfo(decor.kind));
  const round = r + OUTLINE_AWAY;
  return Array.from({ length: OUTLINE_POINTS }, (_, k) => {
    const angle = (k / OUTLINE_POINTS) * 2 * Math.PI;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return pointOf(
      decor,
      (cos < 0 ? -hx : hx) + cos * round,
      (sin < 0 ? -hy : hy) + sin * round
    );
  });
}

/** D'un point au bord de ce que couvre un décor (px, négatif dessous) */
export const toDecor = (decor: Decor, x: number, y: number): number =>
  toBase(coverOf(decor, decorInfo(decor.kind)), decor.dir, x, y);

/** Le sol à cet endroit (px au-dessus de la mer) */
function groundAt({ heights }: Land, x: number, y: number): number {
  const at = (value: number) =>
    within((value + PLOT_SIZE / 2) / LAND_CELL, 0, LAND_SIDE - 1.001);
  const [u, v] = [at(x), at(y)];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const k = j * LAND_SIDE + i;
  const row = (from: number) =>
    heights[from] + (heights[from + 1] - heights[from]) * (u - i);
  return row(k) + (row(k + LAND_SIDE) - row(k)) * (v - j);
}

function liquidFault(
  decor: Decor,
  { foot, on }: DecorInfo,
  { liquid, shore }: Land
): DecorFault | null {
  const here = gridAt(decor.x, decor.y);
  if (liquid[here] === LIQUID.lava) {
    return "lava";
  }
  const [hx, hy, gap = 0] = sides(foot);
  const reach =
    (typeof foot === "number" ? foot : Math.max(gap + hx, hy)) * decor.scale;
  if (on === "land" && shore[here] < reach) {
    return "water";
  }
  return on === "water" && shore[here] > -reach ? "dry" : null;
}

/** Dans le passage du ponton : du quai à l'herbe */
function onLanding(cover: Base, dir: number): boolean {
  const { y, inland, sea } = LANDING;
  for (let py = -PLOT_SIZE / 2; py <= y + inland; py += LAND_CELL) {
    if (toBase(cover, dir, 0, py) < (py < y ? sea : LANDING_HALF)) {
      return true;
    }
  }
  return false;
}

/** Sur la piste, ou trop près ; dessous (un décor bas) et autour (une arche) : non */
function onTrack(
  decor: Decor,
  info: DecorInfo,
  { land, pieces }: DecorGround
): boolean {
  const ground = groundAt(land, decor.x, decor.y);
  const top = ground + info.high * decor.scale;
  const under = ground + info.open * decor.scale;
  const cover = coverOf(decor, info);
  const bases = basesOf(decor, info);
  const far = info.reach * decor.scale + CORRIDOR;
  return pieces.some((piece) =>
    footprint(piece).some(({ x, y, level, top: high = level }) => {
      if (Math.abs(x - decor.x) > far || Math.abs(y - decor.y) > far) {
        return false;
      }
      const deck = GRASS + TRACK_LIFT + level * LEVEL_HEIGHT;
      if (top + DECK_ROOM <= deck) {
        return false;
      }
      const roof = deck + (high - level) * LEVEL_HEIGHT;
      return info.open > 0 && roof + KART_ROOM <= under
        ? bases.some((base) => toBase(base, decor.dir, x, y) < CORRIDOR)
        : toBase(cover, decor.dir, x, y) < CORRIDOR;
    })
  );
}

/** Deux pieds se chevauchent (un axe qui les sépare : non) */
function overlap(a: Base, dirA: number, b: Base, dirB: number): boolean {
  const [sinA, cosA] = axesOf(dirA);
  const [sinB, cosB] = axesOf(dirB);
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const long = Math.hypot(dx, dy) || 1;
  const half = (base: Base, sin: number, cos: number, ux: number, uy: number) =>
    base.hx * Math.abs(cos * ux - sin * uy) +
    base.hy * Math.abs(sin * ux + cos * uy) +
    base.r;
  return [
    [cosA, -sinA],
    [sinA, cosA],
    [cosB, -sinB],
    [sinB, cosB],
    [dx / long, dy / long],
  ].every(([ux, uy]) => {
    const both = half(a, sinA, cosA, ux, uy) + half(b, sinB, cosB, ux, uy);
    return (
      Math.abs(dx * ux + dy * uy) <
      Math.min(both * SHRINK, Math.max(both - SLACK, both / 2))
    );
  });
}

/** Contre un autre : dans son pied ; deux décors qu'on traverse se mêlent */
function isTight(
  decor: Decor,
  info: DecorInfo,
  others: readonly Decor[]
): boolean {
  const bases = basesOf(decor, info);
  return others.some((other) => {
    if (other.id === decor.id) {
      return false;
    }
    const its = decorInfo(other.kind);
    const apart = Math.hypot(other.x - decor.x, other.y - decor.y);
    if (apart < TWIN) {
      return true;
    }
    const far = info.reach * decor.scale + its.reach * other.scale;
    return (
      apart < far * 1.5 &&
      (info.solid || its.solid) &&
      basesOf(other, its).some((base) =>
        bases.some((mine) => overlap(mine, decor.dir, base, other.dir))
      )
    );
  });
}

/** Un bord de son pied dans le vide, ou le décor presque enterré */
function isSteep(decor: Decor, info: DecorInfo, land: Land): boolean {
  const middle = groundAt(land, decor.x, decor.y);
  const { foot, sink, high } = info;
  const [hx, hy, gap = 0] =
    typeof foot === "number" ? [foot * 0.7, foot * 0.7] : foot;
  return [-1, 0, 1].some((across) =>
    [-1, 0, 1].some((ahead) => {
      const { x, y } = pointOf(
        decor,
        across * (gap + hx) * decor.scale,
        ahead * hy * decor.scale
      );
      const rise = groundAt(land, x, y) - middle;
      return (
        rise < -(sink * decor.scale + GAP) ||
        rise > Math.max(GAP, high * decor.scale * BURIED)
      );
    })
  );
}

/**
 * Ce qui empêche de poser ce décor là, null : rien. `others` : les décors de l'île ; le
 * même `id` y est ignoré (un décor qu'on déplace)
 */
export function decorFault(
  decor: Decor,
  others: readonly Decor[],
  ground: DecorGround
): DecorFault | null {
  const info = decorInfo(decor.kind);
  const kept = others.filter(({ id }) => id !== decor.id);
  if (decorRoom(kept) + info.room > MAX_DECOR) {
    return "full";
  }
  const kinds = new Set(kept.map(({ kind }) => kind));
  if (!kinds.has(decor.kind) && kinds.size >= MAX_DECOR_KINDS) {
    return "kinds";
  }
  const wet = liquidFault(decor, info, ground.land);
  if (wet) {
    return wet;
  }
  if (onLanding(coverOf(decor, info), decor.dir)) {
    return "landing";
  }
  if (onTrack(decor, info, ground)) {
    return "track";
  }
  if (isTight(decor, info, kept)) {
    return "tight";
  }
  return isSteep(decor, info, ground.land) ? "steep" : null;
}

/** Les décors qui tiennent encore quand le sol ou la piste a changé sous eux */
export function standing(
  decor: readonly Decor[],
  ground: DecorGround
): readonly Decor[] {
  const kept = decor.filter((one) => {
    const info = decorInfo(one.kind);
    return !(
      liquidFault(one, info, ground.land) ||
      onTrack(one, info, ground) ||
      isSteep(one, info, ground.land)
    );
  });
  return kept.length === decor.length ? decor : kept;
}

/** Le décor sous le pointeur (le plus près de l'œil), null : aucun */
export function decorAt(
  decor: readonly Decor[],
  aim: Aim,
  land: Land
): Decor | null {
  let found: Decor | null = null;
  let [top, near] = [-Infinity, Infinity];
  for (const one of decor) {
    const info = decorInfo(one.kind);
    const cover = coverOf(one, info);
    const foot = groundAt(land, one.x, one.y);
    const high = info.high * one.scale;
    const steps = Math.max(1, Math.ceil(high / PICK_STEP));
    // (le regard descend : plus il touche haut, plus le décor est devant)
    for (let n = steps; n >= 0; n--) {
      const h = foot + (high * n) / steps;
      if (h < top) {
        break;
      }
      const at = aim((h - GRASS - TRACK_LIFT) / LEVEL_HEIGHT);
      const away = at ? toBase(cover, one.dir, at.x, at.y) : Infinity;
      const middle = at ? Math.hypot(at.x - one.x, at.y - one.y) : Infinity;
      if ((away <= 0 || middle <= PICK) && (h > top || middle < near)) {
        found = one;
        top = h;
        near = middle;
        break;
      }
    }
  }
  return found;
}

/** Un coup du pinceau qui sème */
export interface Sowing {
  kind: string;
  variant: number;
  /** Leur taille, à peu près */
  scale: number;
  x: number;
  y: number;
  /** Jusqu'où, autour (px) ; combien, au plus */
  radius: number;
  count: number;
  /** Le tirage : le même donne toujours les mêmes décors */
  seed: number;
}

/** Autant d'essais par décor à semer : ensuite, il n'y a plus de place */
const TRIES = 14;
/** Leur taille varie d'autant ; leurs bords se mêlent un peu */
const VARY = 0.18;
const SPACING = 0.85;
/** Entre deux petits décors, au moins (px) */
const SPACED = 11;

/** De la place entre les décors semés, en plus du plus serré */
const AIRY = 1.9;
const SOW_RADIUS = [36, 420] as const;

/** Autour du pointeur, de quoi en semer autant sans les tasser (px) */
export function sowingRadius(
  kind: string,
  scale: number,
  count: number
): number {
  const apart = Math.max(SPACED, decorInfo(kind).reach * SPACING * 2 * scale);
  return within((apart / 2) * AIRY * Math.sqrt(count), ...SOW_RADIUS);
}

/** Un hasard reproductible (mulberry32) : de 0 à 1 */
function chance(seed: number): () => number {
  let state = seed;
  return () => {
    state += 0x6d_2b_79_f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Des décors semés autour d'un endroit, espacés entre eux et de ceux de la même
 * sorte déjà là, chacun à une place permise ; leurs numéros se suivent depuis `id`
 */
export function scatter(
  sowing: Sowing,
  others: readonly Decor[],
  ground: DecorGround,
  id: number
): Decor[] {
  const { kind, variant, scale, x, y, radius, count, seed } = sowing;
  const { reach } = decorInfo(kind);
  const random = chance(seed);
  const all = [...others];
  const sown: Decor[] = [];
  for (let n = 0; n < count * TRIES && sown.length < count; n++) {
    const angle = random() * 2 * Math.PI;
    const away = Math.sqrt(random()) * radius;
    const one = newDecor(
      kind,
      Math.round(x + Math.cos(angle) * away),
      Math.round(y + Math.sin(angle) * away),
      id + sown.length,
      {
        variant,
        dir: Math.floor(random() * 360),
        scale: Math.round(scale * (1 - VARY + 2 * VARY * random()) * 100) / 100,
      }
    );
    const crowded = all.some(
      (other) =>
        other.kind === kind &&
        Math.hypot(other.x - one.x, other.y - one.y) <
          Math.max(SPACED, reach * SPACING * (one.scale + other.scale))
    );
    if (!crowded && decorFault(one, all, ground) === null) {
      sown.push(one);
      all.push(one);
    }
  }
  return sown;
}

/** Les décors au format des régions (island.ts) : leurs lignes `props` */
export function decorProps(
  info: Pick<IslandInfo, "propTypes">,
  base: PlotBase,
  decor: readonly Decor[]
): number[][] {
  return decor.flatMap((one) => {
    const { type, variants } = decorInfo(one.kind);
    const rank = info.propTypes.indexOf(type);
    return rank < 0
      ? []
      : [
          [
            rank,
            Math.round(base.x + one.x),
            Math.round(base.y + one.y),
            Math.round(one.scale * 100),
            // (la façade des modèles regarde le nord)
            Math.round(degrees(one.dir + 180)),
            variants[one.variant],
          ],
        ];
  });
}
