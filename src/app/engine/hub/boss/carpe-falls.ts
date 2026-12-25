import type { Point } from "../../models/point";
import type { ClimbWall, Crag } from "../progression/climber";
import type { BossArena } from "./boss-catalog";

/**
 * Le Bassin de la Carpe, dans les collines sakura : une prairie ronde au pied d'une
 * falaise, une haute chute, un bassin (on y a pied tout autour, il est profond au milieu)
 * et le ruisseau qui donne sa source au grand fleuve. tools/hub/carp_falls.py pose le même
 * dans l'île (carpe-falls.spec.ts compare). À la fin du combat, une autre cascade tombe du
 * ciel devant le bassin : un mur d'eau que le kart remonte, les griffes prêtées
 * (progression/climber.ts), jusqu'à la Source, un lac posé sur les nuages. Celle-là
 * n'existe que pendant le combat. Pur.
 *
 * Tout est compté depuis le milieu de l'arène : x à l'est, y au sud (px), z au-dessus de
 * la prairie.
 */

export const CARPE_ID = "carpe-celeste";

export const CARPE_ARENA: BossArena = {
  id: CARPE_ID,
  name: "La Carpe céleste",
  zone: "sakura",
  x: 8080,
  y: 4048,
  radius: 300,
  // (le kart arrive par le sud, le bassin et la chute droit devant)
  direction: 180,
  floor: 106,
};

/** Le bassin : son milieu, son rayon ; plus près du milieu, le kart n'a plus pied */
export const POOL = { x: 0, y: -192, r: 112 } as const;
export const POOL_DEEP = 66;
/** Vers le pied de la falaise, au nord, il s'allonge (demi-largeur) */
export const LOBE = 58;
/** Le pied de la falaise (px du milieu), sa hauteur */
export const CLIFF = 320;
export const CLIFF_UP = 96;
/** Le ruisseau, du bassin à la source du grand fleuve */
export const BROOK: readonly (readonly [number, number])[] = [
  [-92, -226],
  [-160, -248],
  [-230, -224],
  [-292, -160],
  [-326, -76],
  [-338, 20],
];

export const inPool = (x: number, y: number): boolean =>
  Math.hypot(x - POOL.x, y - POOL.y) <= POOL.r ||
  (Math.abs(x) <= LOBE && y < POOL.y && Math.hypot(x, y) < CLIFF);

/** Le milieu du bassin : le kart y tombe à l'eau (on le repêche) */
export const inDeep = (x: number, y: number): boolean =>
  Math.hypot(x - POOL.x, y - POOL.y) < POOL_DEEP;

// ---- Où elle boit ----

/** Sa longueur, du museau à la queue (px) : dix fois celle d'un kart */
export const CARPE_LONG = 210;
/** Allongée sur la rive : le rayon de l'arc que suit son corps, autour du bassin */
export const SHORE = POOL.r + 15;
/** Sa tête se penche vers l'eau : si près du milieu du bassin, sur tant de px */
const SIP = 90;
const SIP_LONG = 46;

/** Une place où boire : l'angle de sa tête (degrés depuis le sud, + à l'est), son sens */
export interface DrinkSpot {
  head: number;
  way: 1 | -1;
}

export const DRINK_SPOTS: readonly DrinkSpot[] = [
  { head: -72, way: 1 },
  { head: 72, way: -1 },
  { head: -24, way: 1 },
  { head: 24, way: -1 },
];

/** Son corps allongé : à `s` px du museau, `out` px vers la prairie ; `nx, ny` : vers elle */
export function shoreSpot(
  spot: DrinkSpot,
  s: number,
  out = 0
): Point & { nx: number; ny: number } {
  const a =
    ((spot.head + (spot.way * s * 180) / (Math.PI * SHORE)) * Math.PI) / 180;
  const t = Math.min(1, Math.max(0, s / SIP_LONG));
  const r = SIP + (SHORE - SIP) * t * t * (3 - 2 * t) + out;
  const nx = Math.sin(a);
  const ny = Math.cos(a);
  return { x: POOL.x + nx * r, y: POOL.y + ny * r, nx, ny };
}

// ---- La cascade du ciel ----

/** Sa hauteur, sa largeur où l'on grimpe, la vitesse de son courant (px par pas) */
export const SKY_FALL = 840;
export const SKY_WIDTH = 132;
export const SKY_CURRENT = 0.86;
/** L'allure des griffes dans l'eau vive (celle d'une paroi : 1) */
export const SKY_PACE = 1.5;
/** Son pied (y), la Source derrière son bord : sa profondeur, sa largeur */
export const SKY_FOOT = -72;
export const SOURCE_DEEP = 190;
export const SOURCE_WIDE = 220;
/** Le milieu de la Source */
export const SOURCE = { x: 0, y: SKY_FOOT - SOURCE_DEEP / 2 } as const;

/** Le mur d'eau, sur la carte : une paroi à griffes, sans dessin à elle */
export function skyWall(arena: BossArena = CARPE_ARENA): ClimbWall {
  return {
    id: "cascade-celeste",
    x: arena.x,
    y: arena.y + SKY_FOOT,
    way: 180,
    base: arena.floor ?? CARPE_ARENA.floor!,
    height: SKY_FALL,
    width: SKY_WIDTH,
    rock: SOURCE_WIDE,
    depth: SOURCE_DEEP,
    look: "roche",
    bare: true,
    pace: SKY_PACE,
    current: SKY_CURRENT,
  };
}

/** Le sol de la Source, au sommet */
export const skyCrags = (wall: ClimbWall): Crag[] => [{ kind: "wall", wall }];

/** Dans la colonne d'eau, au sol (elle va tomber là : le kart en est écarté) */
export const underFall = (x: number, y: number, past = 0): boolean =>
  Math.abs(x) < SOURCE_WIDE / 2 + past &&
  y < SKY_FOOT + past &&
  y > SKY_FOOT - SOURCE_DEEP - past;

/** Sur le mur d'eau ou au-dessus : à quelle place en largeur (u, + à l'ouest) */
export const onFall = (x: number, y: number, h: number): boolean =>
  h > 5 && Math.abs(x) <= SKY_WIDTH / 2 + 4 && Math.abs(y - SKY_FOOT) < 12;

// ---- Le reste de l'arène ----

/** Où l'aimant repose un kart repêché : un anneau dans la prairie, loin de l'eau */
export const MEADOW = { x: 0, y: 85, r: 130 } as const;

const BOXES: readonly (readonly [number, number])[] = [
  [-232, 20],
  [232, 20],
  [-190, 142],
  [190, 142],
  [-78, 226],
  [78, 226],
  [-92, 62],
  [92, 62],
];

export const carpeBoxes = (arena: Point): Point[] =>
  BOXES.map(([x, y]) => ({ x: arena.x + x, y: arena.y + y }));

/** Les arènes de l'île, la sienne comprise (une carte pas encore régénérée) */
export function withCarpeFalls(arenas: readonly BossArena[]): BossArena[] {
  return arenas.some((arena) => arena.id === CARPE_ID)
    ? [...arenas]
    : [...arenas, CARPE_ARENA];
}
