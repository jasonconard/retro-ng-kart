import type { ClimbWall } from "../progression/climber";
import { GROTTO_GATES } from "./grotto-deep";

/**
 * LA GROTTE ENGLOUTIE : un gros rocher creux sur la mer, au large de la côte nord. On
 * n'y entre que par-dessous (des remous à son pied, le boyau du grand fond :
 * grotto-deep.ts) et l'on ressort de l'eau dans son bassin. Une plage, une épave, un
 * puits de lumière ; à l'ouest, une falaise et sa paroi à griffes ; en haut, un ruisseau
 * court dans une brèche et tombe dehors, en cascade : le kart aussi.
 *
 * Tout est posé par le jeu, sans régénérer l'île. Pur, sans three.js. Repère : (x, y)
 * depuis GROTTO, x vers l'est, y vers le SUD (celui de la carte) ; hauteurs en px.
 */

export const GROTTO = { x: 9760, y: 830 } as const;

/** Le rocher vu de dessus, la caverne dedans : leurs demi-axes */
export const ROCK = { a: 246, b: 192 } as const;
export const CAVE = { a: 180, b: 134 } as const;
/** Le bassin : la vraie mer, sous la voûte ; autour, la plage monte en pente douce */
export const POOL = { x: 68, y: 8, a: 78, b: 64 } as const;
export const BEACH_TOP = 9;
/** À l'ouest de cette ligne, la falaise ; la hauteur de son balcon */
export const CLIFF_X = -92;
export const BALCONY = 94;
/** La brèche, du balcon à la cascade : son milieu, sa demi-largeur, où elle finit */
export const BREACH = {
  x: -128,
  half: 23,
  from: 70,
  to: 185,
  high: 38,
} as const;
/** Le puits de lumière, au-dessus de la plage */
export const SHAFT = { x: -26, y: -22, r: 40 } as const;
/** Le rocher : le haut de ses flancs, celui de son dôme */
export const SHOULDER = 150;
export const DOME = 206;
/** Un kart au-dessus de cette hauteur est sur le rocher, pas dessous */
const UPSTAIRS = 172;
/** L'épave : une chaloupe couchée sur la plage (son milieu, son cap, son encombrement) */
export const WRECK = { x: -8, y: 92, turn: 0.32, half: 30, r: 11 } as const;

const TAU = Math.PI * 2;

/** Un contour qui ondule : le rayon d'une ellipse à l'angle `a` */
function rim(a: number, half: { a: number; b: number }, lot: number): number {
  const wave =
    0.035 * Math.sin(a * 3 + lot) +
    0.03 * Math.sin(a * 5 + lot * 2.3) +
    0.02 * Math.sin(a * 9 + lot * 4.1);
  return (1 + wave) / Math.hypot(Math.cos(a) / half.a, Math.sin(a) / half.b);
}
export const rockRim = (a: number) => rim(a, ROCK, 1.3);
export const caveRim = (a: number) => rim(a, CAVE, 4.2);
export const poolRim = (a: number) => rim(a, POOL, 2.1);

/** Dans la brèche, jusqu'à sa lèvre au-dessus de la mer */
const inBreach = (x: number, y: number) =>
  Math.abs(x - BREACH.x) < BREACH.half && y > BREACH.from && y <= BREACH.to;
const inShaft = (x: number, y: number) =>
  Math.hypot(x - SHAFT.x, y - SHAFT.y) < SHAFT.r;

/** Le dessus du rocher */
export function domeTop(x: number, y: number): number {
  const part = Math.hypot(x, y) / rockRim(Math.atan2(y, x));
  return DOME - (DOME - SHOULDER) * Math.min(1, part) ** 2;
}

/** La voûte de la caverne, basse contre ses murs, haute au milieu */
export function vaultAt(x: number, y: number): number {
  const part = Math.min(1, Math.hypot(x, y) / caveRim(Math.atan2(y, x)));
  return 132 + 34 * (1 - part ** 2);
}

/** Le sable à `away` px du bord de l'eau */
export const sandAt = (away: number) => Math.min(BEACH_TOP, 0.6 + away * 0.2);

/** Le sol de la caverne : NaN, le bassin */
export function caveFloor(x: number, y: number): number {
  if (x < CLIFF_X) {
    return BALCONY;
  }
  const dx = x - POOL.x;
  const dy = y - POOL.y;
  const away = Math.hypot(dx, dy) - poolRim(Math.atan2(dy, dx));
  return away < 0 ? Number.NaN : sandAt(away);
}

/** Sous la roche : la caverne ou la brèche */
const hollow = (x: number, y: number) =>
  Math.hypot(x, y) < caveRim(Math.atan2(y, x)) || inBreach(x, y);

/**
 * Le sol du rocher pour un kart à la hauteur `level` : le sable, le balcon, la brèche ;
 * la roche pleine et le dôme ; NaN, la mer (dehors, dans le bassin)
 */
export function grottoTop(x: number, y: number, level: number): number {
  const u = x - GROTTO.x;
  const v = y - GROTTO.y;
  if (Math.abs(u) > 280 || Math.abs(v) > 220) {
    return Number.NaN;
  }
  const lip = inBreach(u, v);
  if (!lip && Math.hypot(u, v) > rockRim(Math.atan2(v, u))) {
    return Number.NaN;
  }
  if ((level < UPSTAIRS || inShaft(u, v)) && hollow(u, v)) {
    return lip ? BALCONY : caveFloor(u, v);
  }
  return domeTop(u, v);
}

/** Dans la caverne ou la brèche, sous la voûte (ni sur le dôme, ni dehors) */
export function inGrotto(x: number, y: number, h: number): boolean {
  const u = x - GROTTO.x;
  const v = y - GROTTO.y;
  return (
    h < UPSTAIRS &&
    Math.abs(u) < 200 &&
    v > -180 &&
    v < BREACH.to - 14 &&
    hollow(u, v)
  );
}

/** Sous la voûte : la pluie et le soleil n'entrent que par le puits */
export const underVault = (x: number, y: number, h: number) =>
  inGrotto(x, y, h) && !inShaft(x - GROTTO.x, y - GROTTO.y);

/** Une marche plus haute que ça est un mur (px) */
const STEP = 6;

/** L'épave arrête un kart */
function inWreck(u: number, v: number, h: number): boolean {
  const cos = Math.cos(WRECK.turn);
  const sin = Math.sin(WRECK.turn);
  const dx = u - WRECK.x;
  const dy = v - WRECK.y;
  return (
    h < 22 &&
    Math.abs(dx * cos + dy * sin) < WRECK.half &&
    Math.abs(dy * cos - dx * sin) < WRECK.r
  );
}

const shut = (x: number, y: number, h: number) =>
  grottoTop(x, y, h) > h + STEP || inWreck(x - GROTTO.x, y - GROTTO.y, h);

/**
 * La roche (ou l'épave) arrête ce kart en (x, y) ; déjà dedans, il peut en sortir. La
 * falaise aussi : on n'y monte qu'aux griffes
 */
export function grottoBlocks(
  kart: { x: number; y: number; h: number },
  x: number,
  y: number
): boolean {
  if (Math.abs(x - GROTTO.x) > 290 || Math.abs(y - GROTTO.y) > 230) {
    return false;
  }
  return shut(x, y, kart.h) && !shut(kart.x, kart.y, kart.h);
}

/** La caméra au plus à cette hauteur du kart quand la roche la presse (px) */
const EYE_OVER = 17;

/**
 * La caméra (`eye`, dans la scène : y vers le nord) ramenée vers le kart : jamais dans
 * la roche, ni au-dessus de la voûte. Loin du rocher ou sur son dôme : rien
 */
export function keepGrottoCamera(
  kart: { x: number; y: number; h: number },
  eye: { x: number; y: number; z: number }
) {
  if (
    Math.abs(kart.x - GROTTO.x) > 330 ||
    Math.abs(kart.y - GROTTO.y) > 270 ||
    kart.h > UPSTAIRS
  ) {
    return;
  }
  const over = kart.h + EYE_OVER;
  const dx = eye.x - kart.x;
  const dy = -eye.y - kart.y;
  let t = 0;
  while (
    t < 1 &&
    !(
      grottoTop(kart.x + dx * (t + 0.08), kart.y + dy * (t + 0.08), kart.h) >
      over - 3
    )
  ) {
    t += 0.08;
  }
  if (t < 1) {
    eye.x = kart.x + dx * t;
    eye.y = -(kart.y + dy * t);
    eye.z = Math.min(eye.z, over);
  }
  if (inGrotto(eye.x, -eye.y, kart.h) || inGrotto(kart.x, kart.y, kart.h)) {
    const u = eye.x - GROTTO.x;
    const v = -eye.y - GROTTO.y;
    const roof =
      inBreach(u, v) || v > 150 ? BALCONY + BREACH.high : vaultAt(u, v);
    eye.z = Math.min(eye.z, roof - 5);
  }
}

/** Sa paroi à griffes, dans la falaise ; son coffre, au fond du balcon */
export const GROTTO_WALLS: readonly ClimbWall[] = [
  {
    id: "grotte-paroi",
    x: GROTTO.x + CLIFF_X,
    y: GROTTO.y - 14,
    way: 270,
    base: BEACH_TOP,
    height: BALCONY - BEACH_TOP,
    width: 46,
    rock: 72,
    depth: 50,
    look: "roche",
    treasure: { coins: 200, name: "La paie de l'équipage", at: [-34, 60] },
    hold: { ...GROTTO, reach: 320 },
  },
];

/** Les remous dehors, le bassin ; là où l'on tombe de la cascade */
export const [GROTTO_DOOR, GROTTO_POOL] = GROTTO_GATES;
export const FALLS = {
  x: GROTTO.x + BREACH.x,
  y: GROTTO.y + BREACH.to,
} as const;

/** Les cristaux : (x, y, taille, couleur), contre les murs */
export const CRYSTALS: readonly (readonly [number, number, number, number])[] =
  [
    [-76, -84, 1.5, 0],
    [-46, -104, 1, 1],
    [8, -116, 1.7, 0],
    [34, -112, 1, 2],
    [112, -92, 1.2, 1],
    [146, -62, 1.6, 0],
    [160, 34, 1, 2],
    [134, 82, 1.5, 1],
    [66, 116, 1.1, 0],
    [-72, 92, 1.3, 2],
    [-138, -80, 1.2, 1],
    [-168, 32, 1.1, 0],
  ];

/**
 * Les tritons-lanternes, la bête discrète d'ici : pâles, une loupiote sous la gorge. Ils
 * dorment au bord de l'eau et y glissent quand un kart approche
 */
export interface Newt {
  x: number;
  y: number;
  /** Où il plonge */
  to: readonly [number, number];
}
export const NEWTS: readonly Newt[] = [
  { x: -24, y: -20, to: [14, -4] },
  { x: 22, y: -74, to: [46, -38] },
  { x: 146, y: 64, to: [112, 36] },
  { x: 44, y: 92, to: [56, 52] },
];
const SHY = { near: 62, calm: 120, flee: 1.5, back: 0.22 } as const;

/**
 * Sa peur après `dt` s : 0, il dort à sa place ; 1, il est sous l'eau. Le kart à `away`
 * px de sa place : il file ; loin, il revient sans se presser
 */
export function newtFear(fear: number, away: number, dt: number): number {
  if (away < SHY.near) {
    return Math.min(1, fear + dt * SHY.flee);
  }
  return away > SHY.calm ? Math.max(0, fear - dt * SHY.back) : fear;
}

/** Les points d'un contour, tous les `TAU / n` */
export const ringOf = (
  n: number,
  radius: (a: number) => number
): [number, number][] =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * TAU;
    return [Math.cos(a) * radius(a), Math.sin(a) * radius(a)];
  });
