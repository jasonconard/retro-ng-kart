import type { Point } from "../../models/point";
import type { BossArena } from "./boss-catalog";

/**
 * Le cratère du Titan de lave, au pied sud du grand volcan : un petit cône à part, avec
 * son lac de lave (celui du Titan), quatre tertres de basalte, et une corniche taillée
 * dans la paroi, de la brèche d'entrée jusqu'au-dessus d'elle : la fuite de la fin.
 * tools/hub/titan_crater.py creuse le même dans l'île (titan-crater.spec.ts compare).
 * Pur : le combat (titan-lave.ts), ses essais et son dessin lisent le même.
 *
 * Tout est compté depuis le milieu : x vers l'est, y vers le sud (px), z au-dessus du
 * fond. Un angle : des degrés depuis le sud, dans le sens des aiguilles vu du ciel.
 */

export const TITAN_ID = "titan-lave";

export const TITAN_ARENA: BossArena = {
  id: TITAN_ID,
  name: "Le Titan de lave",
  zone: "volcan",
  x: 22_912,
  y: 8256,
  radius: 330,
  // (le kart entre par la brèche, au sud, le Titan droit devant)
  direction: 180,
  floor: 40,
};

/** Le pied de la paroi, la corniche (ses deux bords), le rebord */
export const FOOT = 338;
export const LEDGE_IN = 352;
export const LEDGE_OUT = 424;
const RIM_IN = 440;
export const RIM_OUT = 458;
/** La corniche : d'où à où (degrés), de combien elle monte (px) */
export const LEDGE_FROM = 10;
export const LEDGE_TO = 344;
export const LEDGE_RISE = 100;
const LEDGE_BANK = 5;
export const LEDGE_MIDDLE = (LEDGE_IN + LEDGE_OUT) / 2;
/** Sa longueur (px) */
export const LEDGE_LONG =
  ((LEDGE_TO - LEDGE_FROM) * Math.PI * LEDGE_MIDDLE) / 180;
/** Le dôme du combat : la corniche dedans, pour la fuite */
export const TITAN_DOME = 440;
/** La brèche : sa demi-largeur, ses bords */
export const BREACH = 46;
const BREACH_EDGE = 24;
/** Le lac, son îlot (x, y, rayon) */
export const LAKE = { x: 0, y: -230, r: 108 } as const;
export const LAKE_DEPTH = 8;
export const ISLET = { x: 0, y: -304, r: 20 } as const;
const ISLET_TOP = 3;
/** Les tertres : où, leur dessus, leur pied, leur hauteur */
export const MOUND_TOP = 44;
export const MOUND_FOOT = 84;
export const MOUND_HEIGHT = 26;

export interface Spot3 extends Point {
  z: number;
}

/** (x, y) depuis le milieu, à cet angle (degrés depuis le sud), à cette distance */
export function spotAt(degrees: number, away: number): Point {
  const a = (degrees * Math.PI) / 180;
  return { x: -Math.sin(a) * away, y: Math.cos(a) * away };
}

/** L'angle d'un point (degrés depuis le sud, 0 à 360) */
export const angleOf = (x: number, y: number): number =>
  ((Math.atan2(-x, y) * 180) / Math.PI + 360) % 360;

export const MOUNDS: readonly Point[] = [
  spotAt(58, 200),
  spotAt(302, 200),
  spotAt(112, 235),
  spotAt(248, 235),
];

/** Ses geysers : devant lui, à portée de ses poings */
export const GEYSERS: readonly Point[] = [
  { x: 0, y: -20 },
  { x: -135, y: -25 },
  { x: 135, y: -25 },
  { x: -72, y: 72 },
  { x: 72, y: 72 },
];

/** Les dalles à ressort de la pluie de braises */
export const PADS: readonly Point[] = [
  { x: 0, y: 52 },
  { x: -62, y: 0 },
  { x: 62, y: 0 },
  { x: -182, y: -4 },
  { x: 182, y: -4 },
];
export const PAD_RADIUS = 15;

/** Les caisses d'objets : ni dans la lave, ni sur un tertre, ni sur un geyser */
const BOXES: readonly Point[] = [
  { x: 0, y: 128 },
  { x: -132, y: 22 },
  { x: 132, y: 22 },
  { x: -88, y: 192 },
  { x: 88, y: 192 },
  { x: -278, y: 28 },
  { x: 278, y: 28 },
  { x: -46, y: -96 },
  { x: 46, y: -96 },
];

const share = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => {
  const u = share(t);
  return u * u * (3 - 2 * u);
};

/** La hauteur du sol du cratère au-dessus de son fond, dans la paroi intérieure */
export function craterZ(x: number, y: number): number {
  const r = Math.hypot(x, y);
  let floor = 0;
  for (const mound of MOUNDS) {
    const d = Math.hypot(x - mound.x, y - mound.y);
    floor = Math.max(
      floor,
      MOUND_HEIGHT * (1 - smooth((d - MOUND_TOP) / (MOUND_FOOT - MOUND_TOP)))
    );
  }
  const lake = Math.hypot(x - LAKE.x, y - LAKE.y);
  floor -= LAKE_DEPTH * (1 - smooth((lake - LAKE.r) / 16));
  if (Math.hypot(x - ISLET.x, y - ISLET.y) < ISLET.r) {
    floor = ISLET_TOP;
  }
  if (r <= FOOT) {
    return floor;
  }
  const phi = angleOf(x, y);
  const climb =
    LEDGE_RISE * share((phi - LEDGE_FROM) / (LEDGE_TO - LEDGE_FROM));
  const crest = Math.max(climb + 24, 84);
  let ledge =
    climb +
    LEDGE_BANK * share((r - LEDGE_MIDDLE) / ((LEDGE_OUT - LEDGE_IN) / 2));
  if (phi > LEDGE_TO) {
    ledge = LEDGE_RISE * (1 - share((phi - LEDGE_TO) / 2.4));
  } else if (phi < LEDGE_FROM) {
    ledge = 0;
  }
  let wall =
    r <= LEDGE_OUT
      ? floor + (ledge - floor) * share((r - FOOT) / (LEDGE_IN - FOOT))
      : ledge + (crest - ledge) * share((r - LEDGE_OUT) / (RIM_IN - LEDGE_OUT));
  if (y > 0) {
    wall = Math.min(wall, wall * smooth((Math.abs(x) - BREACH) / BREACH_EDGE));
  }
  return wall;
}

/** Dans le lac de lave (pas sur son îlot) */
export const inLake = (x: number, y: number): boolean =>
  Math.hypot(x - LAKE.x, y - LAKE.y) < LAKE.r &&
  Math.hypot(x, y) < FOOT &&
  Math.hypot(x - ISLET.x, y - ISLET.y) >= ISLET.r;

/** La hauteur de la corniche, `s` px après son pied */
export const ledgeZ = (s: number): number => LEDGE_RISE * share(s / LEDGE_LONG);

/** L'angle de la corniche `s` px après son pied */
export const ledgeAngle = (s: number): number =>
  LEDGE_FROM + (LEDGE_TO - LEDGE_FROM) * share(s / LEDGE_LONG);

/** Un point de la corniche : `s` px après son pied, `side` px vers le dehors */
export function ledgeSpot(s: number, side = 0): Spot3 {
  return { ...spotAt(ledgeAngle(s), LEDGE_MIDDLE + side), z: ledgeZ(s) };
}

/** Le sens de la montée là (degrés, ceux des karts : il file vers (sin, cos)) */
export function ledgeWay(s: number): number {
  const a = (ledgeAngle(s) * Math.PI) / 180;
  return ((Math.atan2(-Math.cos(a), -Math.sin(a)) * 180) / Math.PI + 360) % 360;
}

/** Sur la corniche : combien de px après son pied ; null : pas dessus */
export function onLedge(x: number, y: number, past = 0): number | null {
  const r = Math.hypot(x, y);
  const phi = angleOf(x, y);
  return r < LEDGE_IN - past || r > LEDGE_OUT + past || phi > LEDGE_TO + 1
    ? null
    : (Math.max(0, phi - LEDGE_FROM) * Math.PI * LEDGE_MIDDLE) / 180;
}

/** Les caisses, sur la carte */
export const titanBoxes = (arena: Point): Point[] =>
  BOXES.map(({ x, y }) => ({ x: arena.x + x, y: arena.y + y }));

/** Les arènes de l'île, la sienne comprise (une carte pas encore régénérée) */
export function withTitanCrater(arenas: readonly BossArena[]): BossArena[] {
  return arenas.some((arena) => arena.id === TITAN_ID)
    ? [...arenas]
    : [...arenas, TITAN_ARENA];
}
