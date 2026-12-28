import type { IslandSurface } from "../hub-platforms";
import { type SkyIslet, type Updraft, LIFT_SOFT } from "../progression/glider";

/**
 * LES JARDINS SUSPENDUS, la région céleste : sept îles (une grande, six petites) et un
 * escalier de marbre, au-dessus du centre de la grande île. De simples données, et leur
 * forme : le sol où roule le kart, le rocher qui l'arrête, et le dessin (sky-models.ts) lisent
 * les mêmes fonctions, rien ne peut donc flotter ni s'enfoncer.
 *
 * On y monte par le grand courant (SKY_GARDEN_DRAFTS), puis d'île en île au planeur et au
 * super saut ; les deux plus hautes demandent le vol. sky-flights.spec.ts le prouve.
 *
 * Repère d'une île : u vers l'est, v vers le sud, en px depuis son milieu ; hauteurs en px
 * au-dessus de la mer. 3,5 px font un mètre.
 */

export type SkyIsleId =
  | "seuil"
  | "jardins"
  | "verger"
  | "source"
  | "theatre"
  | "belvedere"
  | "couronne";

/** Une butte ronde : plate jusqu'à `flat`, en pente douce jusqu'à `foot` */
export interface SkyMound {
  u: number;
  v: number;
  flat: number;
  foot: number;
  rise: number;
}

export interface SkyIsle extends SkyIslet {
  id: SkyIsleId;
  name: string;
  nameEn: string;
  deep: number;
  /** Son bord : des vagues autour du rond (part du rayon, combien par tour, décalage) */
  wave: readonly (readonly [number, number, number])[];
  mounds: readonly SkyMound[];
  /** Des gradins en demi-cercle, au sud : de ce rayon à celui-ci, hauts d'autant */
  tiers?: { inner: number; outer: number; rise: number };
  /** On n'y vient qu'en volant */
  flight?: true;
  /** Où poser le kart d'essai (hubDebug.jardins), dans quel sens (0 : sud, 90 : est) */
  spot: { u: number; v: number; way: number };
}

export const SKY_ISLES: readonly SkyIsle[] = [
  {
    id: "seuil",
    name: "Le Seuil des Jardins",
    nameEn: "Garden Threshold",
    x: 14_336,
    y: 11_770,
    radius: 104,
    top: 470,
    deep: 118,
    wave: [
      [0.07, 3, 0.4],
      [0.04, 5, 2],
    ],
    mounds: [],
    spot: { u: 0, v: -40, way: 0 },
  },
  {
    id: "jardins",
    name: "Les Grands Jardins",
    nameEn: "The Great Gardens",
    x: 14_336,
    y: 12_310,
    radius: 318,
    top: 426,
    deep: 215,
    wave: [
      [0.05, 2, 1.2],
      [0.045, 3, 0.2],
      [0.02, 7, 1],
    ],
    mounds: [
      // (la terrasse de la fontaine, la colline des tilleuls, celle des cyprès)
      { u: 0, v: 0, flat: 78, foot: 116, rise: 8 },
      { u: -196, v: -118, flat: 16, foot: 92, rise: 21 },
      { u: 204, v: 52, flat: 18, foot: 84, rise: 15 },
    ],
    spot: { u: 0, v: -250, way: 0 },
  },
  {
    id: "verger",
    name: "Le Verger Volant",
    nameEn: "Flying Orchard",
    x: 13_848,
    y: 12_390,
    radius: 104,
    top: 434,
    deep: 126,
    wave: [
      [0.08, 2, 2.3],
      [0.05, 5, 0.6],
    ],
    mounds: [{ u: -34, v: -26, flat: 10, foot: 54, rise: 7 }],
    spot: { u: 62, v: 10, way: 270 },
  },
  {
    id: "source",
    name: "La Source aux Marches",
    nameEn: "Stairway Spring",
    x: 13_756,
    y: 12_664,
    radius: 112,
    top: 446,
    deep: 146,
    wave: [
      [0.06, 3, 1.4],
      [0.05, 4, 0.3],
    ],
    mounds: [],
    spot: { u: 20, v: -60, way: 180 },
  },
  {
    id: "theatre",
    name: "Le Théâtre des Nuées",
    nameEn: "Cloudborne Theatre",
    x: 14_696,
    y: 12_682,
    radius: 124,
    top: 410,
    deep: 128,
    wave: [
      [0.05, 2, 0.5],
      [0.05, 5, 2.4],
    ],
    mounds: [],
    tiers: { inner: 46, outer: 96, rise: 12 },
    spot: { u: -58, v: -10, way: 100 },
  },
  {
    id: "belvedere",
    name: "Le Belvédère Oublié",
    nameEn: "Forgotten Belvedere",
    x: 14_880,
    y: 11_990,
    radius: 90,
    top: 588,
    deep: 150,
    wave: [
      [0.07, 3, 2.6],
      [0.04, 7, 0],
    ],
    mounds: [{ u: 0, v: 0, flat: 34, foot: 58, rise: 6 }],
    flight: true,
    spot: { u: 0, v: 62, way: 270 },
  },
  {
    id: "couronne",
    name: "L'Arbre-Couronne",
    nameEn: "The Crown Tree",
    x: 13_790,
    y: 11_900,
    radius: 126,
    top: 604,
    deep: 172,
    wave: [
      [0.06, 2, 0.2],
      [0.05, 5, 1.7],
    ],
    mounds: [{ u: 0, v: 0, flat: 22, foot: 74, rise: 13 }],
    flight: true,
    spot: { u: 70, v: 60, way: 315 },
  },
];

const ISLES = new Map(SKY_ISLES.map((one) => [one.id, one]));

export function skyIsle(id: SkyIsleId): SkyIsle {
  return ISLES.get(id)!;
}

/** Le bord d'une île dans une direction (atan2(v, u)) : sa distance au milieu (px) */
export function isleRim(isle: SkyIsle, a: number): number {
  let share = 1;
  for (const [amount, turns, shift] of isle.wave) {
    share += amount * Math.sin(a * turns + shift);
  }
  return isle.radius * share;
}

/** Le relief voulu (les buttes, les gradins), avant d'être taillé en facettes */
function shapeRise(isle: SkyIsle, u: number, v: number): number {
  let rise = 0;
  for (const one of isle.mounds) {
    const d = Math.hypot(u - one.u, v - one.v);
    const t = Math.max(0, Math.min(1, (one.foot - d) / (one.foot - one.flat)));
    rise = Math.max(rise, one.rise * t * t * (3 - 2 * t));
  }
  const { tiers } = isle;
  if (tiers) {
    const t = (Math.hypot(u, v) - tiers.inner) / (tiers.outer - tiers.inner);
    // (en demi-cercle, ouvert vers le nord : ses deux bouts redescendent en douceur)
    const side = Math.min(
      1,
      Math.max(0, (Math.sin(Math.atan2(v, u)) - 0.05) * 2)
    );
    rise = Math.max(rise, tiers.rise * Math.max(0, Math.min(1, t)) * side);
  }
  return rise;
}

/** Les facettes du dessus d'une île : ses côtés, ses couronnes (parts du bord) */
export interface SkyFacets {
  sides: number;
  shares: readonly number[];
}

const evenly = (count: number) =>
  Array.from({ length: count + 1 }, (_, k) => k / count);
const WIDE_FACETS: SkyFacets = { sides: 72, shares: evenly(22) };
const ISLE_FACETS: SkyFacets = { sides: 28, shares: evenly(9) };

export function isleFacets(isle: SkyIsle): SkyFacets {
  return isle.radius > 200 ? WIDE_FACETS : ISLE_FACETS;
}

/** Un coin des facettes : (u, v), et sa hauteur au-dessus du niveau de l'île */
export function facetCorner(
  isle: SkyIsle,
  side: number,
  share: number
): [u: number, v: number, rise: number] {
  const { sides } = isleFacets(isle);
  const a = ((side % sides) / sides) * Math.PI * 2;
  const r = isleRim(isle, a) * share;
  const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
  return [u, v, shapeRise(isle, u, v)];
}

/** Où tombe un point sur les facettes : sa part du bord (0 au milieu, 1 au bord), son côté */
function facetAt(isle: SkyIsle, u: number, v: number) {
  const { sides } = isleFacets(isle);
  const step = (Math.PI * 2) / sides;
  const turn = (Math.atan2(v, u) + Math.PI * 2) % (Math.PI * 2);
  const side = Math.min(sides - 1, Math.floor(turn / step));
  const [a, b] = [side * step, (side + 1) * step];
  // (le point selon les deux rayons qui l'encadrent, en parts de leur bord)
  const cross = Math.sin(step);
  const p = (u * Math.sin(b) - v * Math.cos(b)) / cross / isleRim(isle, a);
  const q = (v * Math.cos(a) - u * Math.sin(a)) / cross / isleRim(isle, b);
  return { side, p, q, share: p + q };
}

/** La part du bord où se trouve un point : au-delà de 1, le vide */
export function isleShare(isle: SkyIsle, u: number, v: number): number {
  return facetAt(isle, u, v).share;
}

/**
 * L'herbe au-dessus du niveau de l'île, en (u, v) : sur les facettes mêmes qu'on dessine,
 * les roues ne flottent ni ne s'enfoncent
 */
export function isleRise(isle: SkyIsle, u: number, v: number): number {
  if (isle.mounds.length === 0 && !isle.tiers) {
    return 0;
  }
  const { shares } = isleFacets(isle);
  const { side, p, q, share } = facetAt(isle, u, v);
  const rows = shares.length - 1;
  const row = Math.min(rows - 1, Math.floor(share * rows));
  const [near, far] = [shares[row], shares[row + 1]];
  const high = (k: number, at: number) => facetCorner(isle, side + k, at)[2];
  const [c, d] = [high(0, far), high(1, far)];
  if (row === 0) {
    const middle = high(0, 0);
    return middle + ((c - middle) * p + (d - middle) * q) / far;
  }
  // (la case, coupée du coin proche du premier rayon au coin loin du second : p et q, ses
  // coordonnées, valent (near, 0), (0, near), (far, 0), (0, far) à ses quatre coins)
  const [a, b] = [high(0, near), high(1, near)];
  const wide = far - near;
  // (le côté du premier rayon : a, c, d ; celui du second : a, d, b)
  const ofD = q / far;
  const ofC = (p - near * (1 - ofD)) / wide;
  if (ofC >= 0) {
    return a * (1 - ofC - ofD) + c * ofC + d * ofD;
  }
  const ofA = p / near;
  const last = (q - near * (1 - ofA)) / wide;
  return a * ofA + d * last + b * (1 - ofA - last);
}

/** Le dessous d'une île : à cette part du bord, il descend de cette part de `deep` */
export const ISLE_KEEL: readonly (readonly [share: number, down: number])[] = [
  [1, 0.05],
  [0.93, 0.17],
  [0.74, 0.34],
  [0.5, 0.55],
  [0.24, 0.8],
  [0, 1],
];

/** De combien le rocher descend sous le niveau de l'île en (u, v) (NaN : hors d'elle) */
export function isleKeel(isle: SkyIsle, u: number, v: number): number {
  const share = isleShare(isle, u, v);
  if (share > 1) {
    return Number.NaN;
  }
  for (let k = 1; k < ISLE_KEEL.length; k++) {
    const [outer, high] = ISLE_KEEL[k - 1];
    const [inner, low] = ISLE_KEEL[k];
    if (share >= inner) {
      const t = (outer - share) / (outer - inner);
      return isle.deep * (high + (low - high) * t);
    }
  }
  return isle.deep;
}

// ---- L'escalier ----

/** Une marche : un disque de marbre qui flotte (px de la carte, son dessus) */
export interface SkyStep {
  x: number;
  y: number;
  top: number;
}

export const STEP_RADIUS = 40;
/** D'une marche à la suivante : on monte d'autant, on saute de milieu à milieu d'autant */
const STEP_RISE = 16;
const STEP_AWAY = 95;
const STEP_TURN = 140;
const STEP_COUNT = 6;

/** En spirale, au large de la Source, vers l'ouest */
export const SKY_STEPS: readonly SkyStep[] = Array.from(
  { length: STEP_COUNT },
  (_, k) => {
    const { x, y, top } = ISLES.get("source")!;
    const a = 0.75 + (k * STEP_AWAY) / STEP_TURN;
    return {
      x: Math.round(x - 276 + Math.cos(a) * STEP_TURN),
      y: Math.round(y - 62 + Math.sin(a) * STEP_TURN),
      top: top + STEP_RISE * (k + 1),
    };
  }
);

// ---- Les courants d'air ----

const seuil = skyIsle("seuil");
const jardins = skyIsle("jardins");
const LIFT_WIDE = 105;
const BACK_WIDE = 80;
/** Ce qui reste sous la voile en touchant l'île (px) ; un kart plané perd 1 px sur 4 */
const SPARE = 34;

function lift(
  id: string,
  x: number,
  y: number,
  radius: number,
  base: number,
  beacon?: number
): Updraft {
  const gap = Math.hypot(seuil.x - x, seuil.y - y) - radius - seuil.radius;
  const top = Math.round(
    seuil.top + LIFT_SOFT / 2 + SPARE + Math.max(0, gap) * 0.25
  );
  return { id, x, y, radius, base, top, ...(beacon ? { beacon } : {}) };
}

/** Le pied du grand courant, dans l'herbe, au bord de la route du centre */
export const LIFT_FOOT_AT = { x: 14_336, y: 11_440, ground: 72 };

/**
 * Le grand courant du sol au Seuil (son panache se voit de loin), et celui qui remonte des
 * Grands Jardins au Seuil : on refait le tour sans redescendre
 */
export const SKY_GARDEN_DRAFTS: readonly Updraft[] = [
  lift(
    "jardins-montee",
    LIFT_FOOT_AT.x,
    LIFT_FOOT_AT.y,
    LIFT_WIDE,
    LIFT_FOOT_AT.ground,
    720
  ),
  lift("jardins-retour", 14_146, 11_990, BACK_WIDE, jardins.top),
];

// ---- Le sol ----

/** Le pas des grilles (px) : la grande île, les autres, une marche */
const CELLS = { wide: 8, isle: 6, step: 5 };

function surface(
  x: number,
  y: number,
  reach: number,
  cell: number,
  heightAt: (u: number, v: number) => number | null
): IslandSurface {
  const mid = Math.ceil(reach / cell) + 1;
  const cols = 2 * mid + 1;
  return {
    x: x - mid * cell,
    y: y - mid * cell,
    cell,
    cols,
    heights: Array.from({ length: cols * cols }, (_, k) =>
      heightAt(((k % cols) - mid) * cell, (Math.floor(k / cols) - mid) * cell)
    ),
  };
}

/**
 * Le dessus des îles et des marches, en étages du terrain (hub-platforms.ts). Une case
 * ne porte que ses quatre coins tenus : un demi-pas de plus, et l'on roule jusqu'au bord
 */
export function skyGardenSurfaces(): IslandSurface[] {
  return [
    ...SKY_ISLES.map((isle) => {
      const cell = isle.radius > 200 ? CELLS.wide : CELLS.isle;
      return surface(isle.x, isle.y, isle.radius * 1.15, cell, (u, v) =>
        (isleShare(isle, u, v) - 1) * isle.radius <= cell * 0.45
          ? isle.top + isleRise(isle, u, v)
          : null
      );
    }),
    ...SKY_STEPS.map((step) =>
      surface(step.x, step.y, STEP_RADIUS, CELLS.step, (u, v) =>
        Math.hypot(u, v) <= STEP_RADIUS + CELLS.step * 0.45 ? step.top : null
      )
    ),
  ];
}

/** À cette hauteur sous l'herbe, on est encore « sur » l'île (px) ; au-dessus aussi */
const UNDER = 6;
const OVER = 110;

/** L'île sous un kart, à sa hauteur (null : aucune) */
export function skyIsleAt(x: number, y: number, h: number): SkyIsle | null {
  for (const isle of SKY_ISLES) {
    const u = x - isle.x;
    const v = y - isle.y;
    const d = Math.hypot(u, v);
    if (
      d <= isle.radius * 1.2 &&
      h >= isle.top - UNDER &&
      h < isle.top + OVER &&
      (isleShare(isle, u, v) - 1) * isle.radius <= 4
    ) {
      return isle;
    }
  }
  return null;
}

/** La marche sous un kart posé (-1 : aucune) */
export function skyStepAt(x: number, y: number, h: number): number {
  return SKY_STEPS.findIndex(
    (step) =>
      Math.abs(h - step.top) < 3 &&
      Math.hypot(x - step.x, y - step.y) <= STEP_RADIUS + 4
  );
}

/** Le rocher ou une marche dans lequel se trouve un point (NaN : l'air) : son dessous */
export function skyRockUnder(x: number, y: number, h: number): number {
  for (const isle of SKY_ISLES) {
    const u = x - isle.x;
    const v = y - isle.y;
    if (
      h < isle.top - UNDER &&
      h > isle.top - isle.deep &&
      Math.hypot(u, v) <= isle.radius * 1.2
    ) {
      const under = isle.top - isleKeel(isle, u, v);
      if (h > under) {
        return under;
      }
    }
  }
  return Number.NaN;
}

/** Un point d'une île sur la carte, à la hauteur de son herbe */
export function skySpot(
  id: SkyIsleId,
  u: number,
  v: number
): { x: number; y: number; h: number } {
  const isle = skyIsle(id);
  return { x: isle.x + u, y: isle.y + v, h: isle.top + isleRise(isle, u, v) };
}
