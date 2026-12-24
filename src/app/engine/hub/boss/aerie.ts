import { Point } from "../../models/point";
import {
  ClimbWall,
  Crag,
  wallPoint,
  wallSpot,
  wallTop,
} from "../progression/climber";

/**
 * L'aire de l'Aigle des cimes : tout ce qui se dresse dans son arène, calculé depuis son
 * milieu, son rayon et le sens où le kart y entre (island.json ne donne que ça). Six
 * rochers où s'abriter du vent, trois perchoirs où il se pose, et au fond, face au kart
 * qui entre, l'aiguille du nid avec sa paroi marquée (progression/climber.ts). Pur : le
 * combat (aigle.ts), le sol (CragGround) et le dessin (aerie-view.ts) lisent la même.
 */

export interface AeriePost extends Point {
  r: number;
  /** Le sol à son pied, son dessus (px, en hauteur de la carte) */
  floor: number;
  top: number;
}

export interface Aerie {
  floor: number;
  rocks: readonly AeriePost[];
  perches: readonly AeriePost[];
  wall: ClimbWall;
  /** Où il se tient dans son nid (sur le dessus de l'aiguille) */
  nest: Point;
}

/** Ce que l'aire demande à l'arène */
export interface AerieArena extends Point {
  radius: number;
  direction?: number;
  /** Son sol, aplani (px : boss_arenas.py) */
  floor?: number;
}

/** (angle depuis l'entrée du kart, degrés ; distance au milieu, part du rayon) */
const ROCKS: readonly (readonly [number, number])[] = [
  [48, 0.46],
  [-48, 0.46],
  [100, 0.45],
  [-100, 0.45],
  [146, 0.46],
  [-146, 0.46],
];
const PERCHES: readonly (readonly [number, number])[] = [
  [66, 0.74],
  [-66, 0.74],
  [146, 0.8],
];
export const ROCK_RADIUS = 19;
export const ROCK_TALL = 27;
export const PERCH_RADIUS = 14;
export const PERCH_TALL = 52;
/** L'aiguille : son pied (part du rayon), ses mesures (px) */
const SPIRE_AT = 0.57;
export const SPIRE = { height: 210, width: 66, rock: 106, depth: 86 } as const;
/** Le nid, au-delà de l'arête (px) */
export const NEST_AT = 56;
/** Derrière un rocher, le vent ne passe pas aussi loin (px) */
export const LEE_LONG = 52;
/** Les anneaux des caisses d'objets : (angle, distance) */
const BOXES: readonly (readonly [number, number])[] = [
  [20, 0.24],
  [-20, 0.24],
  [160, 0.24],
  [-160, 0.24],
  [82, 0.68],
  [-82, 0.68],
  [122, 0.72],
  [-122, 0.72],
  [170, 0.6],
  [-170, 0.6],
];

export function aerieSpot(arena: AerieArena, angle: number, share: number) {
  const a = (((arena.direction ?? 0) + angle) * Math.PI) / 180;
  return {
    x: arena.x + Math.sin(a) * arena.radius * share,
    y: arena.y + Math.cos(a) * arena.radius * share,
  };
}

export function aerieOf(
  arena: AerieArena,
  heightAt?: (x: number, y: number) => number
): Aerie {
  const floor = arena.floor ?? heightAt?.(arena.x, arena.y) ?? 0;
  const ground = (at: Point) =>
    arena.floor === undefined ? (heightAt?.(at.x, at.y) ?? floor) : floor;
  const post =
    (r: number, tall: number) =>
    ([angle, share]: readonly [number, number]): AeriePost => {
      const at = aerieSpot(arena, angle, share);
      const under = ground(at);
      return { ...at, r, floor: under, top: under + tall };
    };
  const foot = aerieSpot(arena, 0, SPIRE_AT);
  const wall: ClimbWall = {
    id: "nid-aigle",
    x: foot.x,
    y: foot.y,
    way: arena.direction ?? 0,
    base: ground(foot),
    height: SPIRE.height,
    width: SPIRE.width,
    rock: SPIRE.rock,
    depth: SPIRE.depth,
    look: "roche",
  };
  return {
    floor,
    rocks: ROCKS.map(post(ROCK_RADIUS, ROCK_TALL)),
    perches: PERCHES.map(post(PERCH_RADIUS, PERCH_TALL)),
    wall,
    nest: wallSpot(wall, 0, NEST_AT),
  };
}

/** Les rochers et les perchoirs, pour le sol (l'aiguille y est avec sa paroi) */
export function aerieCrags(aerie: Aerie): Crag[] {
  return [...aerie.rocks, ...aerie.perches].map(({ x, y, r, top }) => ({
    kind: "round",
    x,
    y,
    r,
    top,
  }));
}

/** Ses caisses d'objets : jamais dans un rocher */
export function aerieBoxes(arena: AerieArena): Point[] {
  return BOXES.map(([angle, share]) => aerieSpot(arena, angle, share));
}

/** Un kart en (x, y) est à l'abri d'un vent qui va vers (wx, wy) : derrière une pierre */
export function sheltered(
  aerie: Aerie,
  x: number,
  y: number,
  wx: number,
  wy: number
): boolean {
  for (const list of [aerie.rocks, aerie.perches]) {
    for (const rock of list) {
      const dx = x - rock.x;
      const dy = y - rock.y;
      const along = dx * wx + dy * wy;
      const side = Math.abs(dx * wy - dy * wx);
      if (along > 0 && along < rock.r + LEE_LONG && side < rock.r + 2) {
        return true;
      }
    }
  }
  // (l'aiguille, large : tout ce qui est juste derrière elle)
  const { wall } = aerie;
  const mid = wallSpot(wall, 0, wall.depth / 2);
  const dx = x - mid.x;
  const dy = y - mid.y;
  const along = dx * wx + dy * wy;
  return (
    along > 0 &&
    along < wall.rock / 2 + LEE_LONG &&
    Math.abs(dx * wy - dy * wx) < wall.rock * 0.42
  );
}

/** Sur la paroi du nid : sa place en travers et sa hauteur, null : pas dessus */
export function onSpire(
  aerie: Aerie,
  x: number,
  y: number,
  h: number
): { u: number; up: number } | null {
  const { wall } = aerie;
  const { d, u } = wallPoint(wall, x, y);
  return Math.abs(d) < 12 &&
    Math.abs(u) < wall.width / 2 + 3 &&
    h > wall.base + 5 &&
    h < wallTop(wall) - 1
    ? { u, up: h - wall.base }
    : null;
}

/** Dans le nid, en haut de l'aiguille */
export function inNest(aerie: Aerie, x: number, y: number, h: number): boolean {
  const { wall } = aerie;
  const { d, u } = wallPoint(wall, x, y);
  return (
    h > wallTop(wall) - 4 &&
    d > -2 &&
    d < wall.depth + 6 &&
    Math.abs(u) < wall.rock / 2 + 6
  );
}

/** Au pied de la paroi */
export function atFoot(aerie: Aerie, x: number, y: number): boolean {
  const { d, u } = wallPoint(aerie.wall, x, y);
  return d < 4 && d > -95 && Math.abs(u) < aerie.wall.rock * 0.75;
}
