import type { Clearing } from "../boss/mushroom-glade";
import type { Crag } from "../progression/climber";

/**
 * LE MUSÉE DES TRÉSORS, au sud-est du village, au bord du sentier : une rotonde où l'on
 * roule. Deux grandes portes face à face, un socle par trésor légendaire (treasures/)
 * contre le mur, le trophée au milieu ; on tourne entre les deux. Posé par le jeu, sans
 * régénérer l'île. Repère : (u, v) depuis son milieu, u vers l'est, v vers le SUD (celui
 * de la carte) ; hauteurs au-dessus de son sol. Pur, sans three.js.
 */

export const MUSEUM = {
  id: "musee-tresors",
  name: "Le Musée des Trésors",
  nameEn: "The Museum of Treasures",
  x: 11_550,
  y: 12_260,
  /** Son sol, juste au-dessus de l'herbe */
  floor: 81.7,
  /** La terrasse, dehors ; le mur : dedans, dehors */
  terrace: 112,
  inner: 92,
  outer: 98,
  /** La hauteur du mur, celle du sommet du dôme */
  wall: 42,
  dome: 92,
  /** Les portes : leur demi-largeur, leur linteau */
  half: 25,
  lintel: 30,
} as const;

/** Les portes (angle : 0 à l'est, vers le sud) : l'entrée côté sentier, la sortie */
export const MUSEUM_DOORS = [Math.PI, 0] as const;

export interface Plinth {
  u: number;
  v: number;
  /** L'angle où il est : il regarde le milieu */
  a: number;
}
export const PLINTH = { r: 6.5, tall: 11 } as const;
const RING = 78;
const COUNT = 13;
/** De la porte au premier socle (rad) */
const MARGIN = 0.5;

/** Les treize socles : sept au nord, six au sud, dans l'ordre des zones en entrant */
export const PLINTHS: readonly Plinth[] = Array.from(
  { length: COUNT },
  (_, k) => {
    const north = k < 7;
    const count = north ? 7 : 6;
    const t = (north ? k : k - 7) / (count - 1);
    const a =
      (north ? Math.PI + MARGIN : Math.PI - MARGIN) +
      (north ? 1 : -1) * t * (Math.PI - 2 * MARGIN);
    return { a, u: Math.cos(a) * RING, v: Math.sin(a) * RING };
  }
);

/** Le trophée au milieu : son socle */
export const TROPHY = { r: 13, tall: 7 } as const;

/** Les colonnes de l'entrée et de la sortie, hors du passage */
export const PORCH: readonly (readonly [number, number])[] = MUSEUM_DOORS.map(
  (a) => Math.cos(a)
).flatMap((side) => [-1, 1].map((k) => [side * 107, k * 31] as const));
const COLUMN = 3.4;
/** La part du kart */
const BODY = 3.5;

export const onMuseum = (u: number, v: number) => ({
  x: MUSEUM.x + u,
  y: MUSEUM.y + v,
});

const near = (x: number, y: number, r: number) =>
  Math.abs(x - MUSEUM.x) < r && Math.abs(y - MUSEUM.y) < r;

/** Dans l'embrasure d'une porte */
const inDoor = (v: number, gap: number) => Math.abs(v) < MUSEUM.half - gap;

/** Le mur, un socle ou une colonne, à `body` px de là */
export function museumSolid(x: number, y: number, body = BODY): boolean {
  if (!near(x, y, MUSEUM.terrace + 8)) {
    return false;
  }
  const u = x - MUSEUM.x;
  const v = y - MUSEUM.y;
  const r = Math.hypot(u, v);
  if (r > MUSEUM.inner - body && r < MUSEUM.outer + body && !inDoor(v, body)) {
    return true;
  }
  if (r < TROPHY.r + body) {
    return true;
  }
  for (const one of PLINTHS) {
    if (Math.hypot(u - one.u, v - one.v) < PLINTH.r + body) {
      return true;
    }
  }
  for (const [cu, cv] of PORCH) {
    if (Math.hypot(u - cu, v - cv) < COLUMN + body) {
      return true;
    }
  }
  return false;
}

/** Ce qui arrête un kart ; déjà dedans, il en sort. Par-dessus le mur, il passe */
export function museumBlocks(
  kart: { x: number; y: number; h: number },
  x: number,
  y: number
): boolean {
  return (
    near(x, y, MUSEUM.terrace + 8) &&
    kart.h < MUSEUM.floor + MUSEUM.wall &&
    museumSolid(x, y) &&
    !museumSolid(kart.x, kart.y)
  );
}

/** Sous le dôme */
export const inMuseum = (x: number, y: number, h: number): boolean =>
  near(x, y, MUSEUM.outer) &&
  Math.hypot(x - MUSEUM.x, y - MUSEUM.y) < MUSEUM.inner + 2 &&
  h > MUSEUM.floor - 12 &&
  h < MUSEUM.floor + MUSEUM.wall;

/** Le socle devant lequel est le kart (-1 : aucun) */
export function plinthNear(x: number, y: number): number {
  let best = -1;
  let least = 34;
  for (const [k, PLINTH_] of PLINTHS.entries()) {
    const away = Math.hypot(x - MUSEUM.x - PLINTH_.u, y - MUSEUM.y - PLINTH_.v);
    if (away < least) {
      least = away;
      best = k;
    }
  }
  return best;
}

/** Son sol : une dalle ronde, à peine plus haute que l'herbe */
export const museumCrags = (): Crag[] => [
  {
    kind: "round",
    x: MUSEUM.x,
    y: MUSEUM.y,
    r: MUSEUM.terrace,
    top: MUSEUM.floor,
  },
];

/** La caméra : sous la voûte, à cette hauteur du sol au plus */
const EYE = 34;
/** Un mur presse la caméra d'aussi près (px) */
const EYE_BODY = 3;

/**
 * La caméra (dans la scène : y vers le nord) ramenée vers le kart, jamais dans le mur, ni au
 * travers du dôme
 */
export function keepMuseumCamera(
  kart: { x: number; y: number; h: number },
  eye: { x: number; y: number; z: number }
) {
  if (
    !near(kart.x, kart.y, 260) ||
    kart.h < MUSEUM.floor - 12 ||
    kart.h > MUSEUM.floor + MUSEUM.wall
  ) {
    return;
  }
  const dx = eye.x - kart.x;
  const dy = -eye.y - kart.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
  let k = 0;
  while (
    k < steps &&
    !wallAt(
      kart.x + (dx * (k + 1)) / steps,
      kart.y + (dy * (k + 1)) / steps,
      EYE_BODY
    )
  ) {
    k++;
  }
  eye.x = kart.x + (dx * k) / steps;
  eye.y = -(kart.y + (dy * k) / steps);
  if (Math.hypot(eye.x - MUSEUM.x, -eye.y - MUSEUM.y) < MUSEUM.outer) {
    const door = inDoor(-eye.y - MUSEUM.y, 0);
    const r = Math.hypot(eye.x - MUSEUM.x, -eye.y - MUSEUM.y);
    eye.z = Math.min(
      eye.z,
      MUSEUM.floor + (door && r > MUSEUM.inner - 6 ? MUSEUM.lintel - 3 : EYE)
    );
  }
}

/** Le mur seul */
function wallAt(x: number, y: number, body: number): boolean {
  const v = y - MUSEUM.y;
  const r = Math.hypot(x - MUSEUM.x, v);
  return r > MUSEUM.inner - body && r < MUSEUM.outer + body && !inDoor(v, body);
}

/** Rien ne pousse dessous, ni devant ses portes */
export const MUSEUM_CLEARING: Clearing = {
  x: MUSEUM.x,
  y: MUSEUM.y,
  r: MUSEUM.terrace + 14,
};
export const MUSEUM_GRASSLESS: [number, number, number, number][] = [
  [
    MUSEUM.x - MUSEUM.terrace,
    MUSEUM.y - MUSEUM.terrace,
    MUSEUM.x + MUSEUM.terrace,
    MUSEUM.y + MUSEUM.terrace,
  ],
];
