import type { Racer } from "../../models/racer";
import type { ClimbWall } from "../progression/climber";
import { SHRINK_FITS, TINY_WORLD as S } from "../progression/shrink";
import { Hollow, type HollowPiece, type Spot, alongLine } from "../tiny/hollow";

/**
 * LE VIEIL ARBRE, un géant de la forêt : 26 karts de haut, des racines longues comme des
 * routes. Entre deux d'entre elles, une fente haute comme une carotte. Le kart rapetissé
 * (shrink.ts) y entre dans des galeries (tiny/hollow.ts) : la Goutte, le village
 * Sous-Écorce, la fourmilière, puis deux puits dans le tronc creux, grimpés aux griffes,
 * jusqu'à une branche en gouttière d'où l'on saute, et où l'on reprend sa taille.
 *
 * Son repère : `u` en travers, `v` vers le fond, `z` au-dessus de `base`, depuis le milieu
 * du tronc, posé sur l'île à l'échelle TINY_WORLD ; `way` est le cap de qui entre. En
 * données posées sur l'île, sans la régénérer. Ici les mesures et les murs ; le dessin
 * (les mêmes nombres) : old-tree-models.ts.
 */

export const OLD_TREE = {
  id: "vieil-arbre",
  name: "Les racines du vieil arbre",
  nameEn: "The Old Tree's Roots",
  village: "Sous-Écorce",
  biome: "forest",
  x: 14_880,
  y: 10_624,
  way: 180,
  base: 67.15,
  /** Le haut du tronc (au-delà : les branches et les feuilles, on passe au travers) */
  top: 1060,
  /** Le bout des plus longues racines */
  reach: 500,
} as const;
const T = OLD_TREE;

export const inTree = (x: number, y: number) => {
  const a = (T.way * Math.PI) / 180;
  const dx = (x - T.x) / S;
  const dy = (y - T.y) / S;
  return {
    u: dx * Math.cos(a) - dy * Math.sin(a),
    v: dx * Math.sin(a) + dy * Math.cos(a),
  };
};
export const fromTree = (u: number, v: number) => {
  const a = (T.way * Math.PI) / 180;
  return {
    x: T.x + (u * Math.cos(a) + v * Math.sin(a)) * S,
    y: T.y + (v * Math.cos(a) - u * Math.sin(a)) * S,
  };
};
export const treeZ = (h: number): number => (h - T.base) / S;
export const treeH = (z: number): number => T.base + z * S;

// ---- Le tronc et ses racines ----

/** Les étages de l'écorce : la hauteur, le rayon du tronc sans ses racines */
export const BARK_ROWS: readonly (readonly [z: number, r: number])[] = [
  [-20, 236],
  [0, 233],
  [18, 228],
  [40, 219],
  [70, 204],
  [110, 184],
  [165, 166],
  [240, 153],
  [340, 145],
  [440, 141],
  [560, 138],
  [720, 131],
  [900, 121],
  [T.top, 112],
];
export const BARK_SIDES = 96;
/** Le cap de la fente (rad, depuis −v vers +u) : le creux entre deux racines */
export const CRACK = -0.3;
/** Les racines : leur cap (comme CRACK), leur longueur au sol, leur demi-largeur (rad) */
export const ROOTS: readonly { a: number; long: number; wide: number }[] = [
  { a: CRACK - 0.3, long: 205, wide: 0.13 },
  { a: CRACK + 0.31, long: 240, wide: 0.14 },
  { a: 0.72, long: 130, wide: 0.17 },
  { a: 1.36, long: 262, wide: 0.15 },
  { a: 2.05, long: 170, wide: 0.19 },
  { a: 2.72, long: 236, wide: 0.15 },
  { a: 3.42, long: 150, wide: 0.18 },
  { a: 4.1, long: 255, wide: 0.15 },
  { a: 4.82, long: 180, wide: 0.17 },
  { a: 5.34, long: 122, wide: 0.13 },
];

/**
 * Celles qui s'arquent au-dessus de l'herbe, de plus de vingt pixels : seul leur pied
 * arrête. `up` : le haut de leur arche au tronc ; `bend` : elles tournent en descendant
 */
export const ROOT_FEET: readonly {
  u: number;
  v: number;
  r: number;
  up: number;
  bend: number;
}[] = [
  { u: 330, v: -330, r: 13, up: 210, bend: 0.12 },
  { u: 395, v: 215, r: 12, up: 230, bend: -0.14 },
  { u: -250, v: 390, r: 14, up: 220, bend: 0.13 },
  { u: -455, v: -110, r: 12, up: 200, bend: -0.12 },
];

const TURN = Math.PI * 2;
const wrap = (a: number) => a - TURN * Math.round(a / TURN);
const noise = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + 41.3) * 43_758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

/** Le rayon de l'écorce, étage par étage, tous les 1/BARK_SIDES de tour */
export const BARK: readonly (readonly number[])[] = BARK_ROWS.map(([z, r], j) =>
  Array.from({ length: BARK_SIDES }, (_, k) => {
    const a = (k / BARK_SIDES) * TURN;
    let out = 0;
    for (const [i, root] of ROOTS.entries()) {
      // (elles se tordent en montant)
      const off = wrap(
        a - root.a - Math.max(0, z) * 0.0011 * (i % 2 ? 1 : -0.7)
      );
      const bump = Math.exp(-((off / root.wide) ** 2));
      const rise = Math.max(0, z);
      out = Math.max(
        out,
        bump * (root.long * Math.exp(-rise / 62) + 26 * Math.exp(-rise / 420))
      );
    }
    // (des côtes et des creux d'écorce ; la fente reste nette)
    const near = Math.abs(wrap(a - CRACK)) < 0.12 && z < 60;
    const crag = near ? 0 : noise(k, j) * (j > 0 && j < 13 ? 5 : 3);
    return r + out + crag;
  })
);

/** Le rayon de l'écorce au cap `a`, à la hauteur `z` : celui de ses facettes */
export function barkRadius(a: number, z: number): number {
  let j = 1;
  while (j < BARK_ROWS.length - 1 && z > BARK_ROWS[j][0]) {
    j++;
  }
  const [z0, z1] = [BARK_ROWS[j - 1][0], BARK_ROWS[j][0]];
  const t = Math.min(1, Math.max(0, (z - z0) / (z1 - z0)));
  const turn = (((a / TURN) % 1) + 1) % 1;
  const at = turn * BARK_SIDES;
  const k = Math.floor(at) % BARK_SIDES;
  const s = at - Math.floor(at);
  const side = (row: readonly number[]) =>
    row[k] + (row[(k + 1) % BARK_SIDES] - row[k]) * s;
  return side(BARK[j - 1]) * (1 - t) + side(BARK[j]) * t;
}

/** Le cap d'un point autour du tronc (0 vers −v, +90° vers +u) */
export const barkTurn = (u: number, v: number): number => Math.atan2(u, -v);

/** De combien un point est dans l'écorce gonflée de `margin` (< 0 : dehors) */
export function barkDepth(
  u: number,
  v: number,
  z: number,
  margin: number
): number {
  return z > T.top
    ? -Infinity
    : barkRadius(barkTurn(u, v), z) + margin - Math.hypot(u, v);
}

// ---- Ses galeries ----

const out = (a: number, r: number): Spot => [Math.sin(a) * r, -Math.cos(a) * r];
/** Le bas de la fente, au bord de l'écorce */
export const MOUTH = {
  r: BARK_ROWS[1][1],
  half: 5.2,
  tall: 8.5,
  way: (CRACK * 180) / Math.PI,
};
/** Le sol des galeries, celui des deux étages (z) */
export const FLOORS = [5, 185, 445] as const;
const [F0, F1, F2] = FLOORS;

/** Le sol de l'île monte à celui des galeries entre ces deux rayons */
const RAMP = [238, 198] as const;

export const DROP = { u: 112, v: -46, r: 34 } as const;
export const VILLAGE = { u: 34, v: 118, r: 72, tall: 50 } as const;
export const ANTS = { u: -128, v: 84, r: 47, tall: 36 } as const;
export const AMBER = { u: -166, v: -24, r: 24 } as const;
/** Les deux puits ; `wall` : le pan plat où l'on grimpe (à `d` de leur milieu) */
export const SHAFT = { u: -30, v: -8, r: 46, d: 37 } as const;
export const SHAFT2 = { u: -26, v: 92, r: 37, d: 30 } as const;

const PIECES: readonly HollowPiece[] = [
  // (la fente : elle dépasse dehors, entre les deux racines)
  {
    kind: "lane",
    floor: 0,
    half: MOUTH.half,
    tall: MOUTH.tall,
    points: [
      out(CRACK, 262),
      out(CRACK, RAMP[0]),
      out(CRACK, RAMP[1]),
      [-46, -168],
    ],
    floors: [0, 0, F0, F0],
  },
  {
    kind: "lane",
    floor: F0,
    half: 12,
    tall: 15,
    points: [
      [-50, -172],
      [-32, -150],
      [0, -140],
      [38, -146],
      [74, -132],
      [100, -96],
      [DROP.u, DROP.v],
    ],
  },
  { kind: "room", floor: F0, ...DROP, tall: 30 },
  {
    kind: "lane",
    floor: F0,
    half: 12,
    tall: 15,
    points: [
      [DROP.u, DROP.v],
      [142, 0],
      [132, 48],
      [100, 82],
      [VILLAGE.u + 40, VILLAGE.v - 14],
    ],
  },
  { kind: "room", floor: F0, ...VILLAGE },
  {
    kind: "lane",
    floor: F0,
    half: 11.5,
    tall: 14,
    points: [
      [VILLAGE.u - 40, VILLAGE.v + 26],
      [-52, 158],
      [-92, 142],
      [ANTS.u + 6, ANTS.v + 20],
    ],
  },
  { kind: "room", floor: F0, ...ANTS },
  // (derrière la fourmilière, la chambre d'ambre)
  {
    kind: "lane",
    floor: F0,
    half: 9.5,
    tall: 11,
    points: [
      [ANTS.u - 18, ANTS.v - 28],
      [-178, 30],
      [AMBER.u, AMBER.v],
    ],
  },
  { kind: "room", floor: F0, ...AMBER, tall: 20 },
  // (de la fourmilière, et tout droit du village, au premier puits)
  {
    kind: "lane",
    floor: F0,
    half: 11.5,
    tall: 14,
    points: [
      [ANTS.u + 24, ANTS.v - 22],
      [-94, 26],
      [SHAFT.u - 24, SHAFT.v + 6],
    ],
  },
  {
    kind: "lane",
    floor: F0,
    half: 11.5,
    tall: 14,
    points: [
      [VILLAGE.u - 22, VILLAGE.v - 48],
      [2, 52],
      [SHAFT.u - 4, SHAFT.v + 26],
    ],
  },
  {
    kind: "room",
    floor: F0,
    u: SHAFT.u,
    v: SHAFT.v,
    r: SHAFT.r,
    tall: F1 - F0 + 62,
    cut: { nu: 1, nv: 0, d: SHAFT.d, to: F1 },
  },
  // (le premier étage : une galerie autour du puits)
  {
    kind: "lane",
    floor: F1,
    half: 11,
    tall: 18,
    points: [
      [SHAFT.u + SHAFT.d - 4, SHAFT.v],
      [38, -6],
      [64, 14],
      [70, 50],
      [48, 84],
      [SHAFT2.u + 16, SHAFT2.v],
    ],
  },
  {
    kind: "room",
    floor: F1,
    u: SHAFT2.u,
    v: SHAFT2.v,
    r: SHAFT2.r,
    tall: F2 - F1 + 52,
    cut: { nu: -1, nv: 0, d: SHAFT2.d, to: F2 },
  },
  // (le dernier : il sort de l'écorce, sur la branche)
  {
    kind: "lane",
    floor: F2,
    half: 11,
    tall: 20,
    points: [
      [SHAFT2.u - SHAFT2.d + 4, SHAFT2.v],
      [-74, 102],
      [-100, 140],
    ],
  },
];

export const TREE_HOLLOW = new Hollow(PIECES);

// ---- La branche ----

/** Son axe, en sortant du tronc ; une gouttière de mousse entre deux bourrelets */
export const BRANCH: {
  points: readonly Spot[];
  half: number;
  tip: number;
} = {
  points: [
    [-74, 102],
    [-104, 146],
    [-136, 214],
    [-150, 296],
    [-140, 384],
    [-112, 470],
  ],
  half: 11,
  tip: 9,
};
/** Le dessus porte un peu au-delà des bourrelets (un grand kart s'y pose) */
const BRANCH_PAST = 5;

/** Un point de la branche : à combien de son axe, et s'il en a passé le bout */
function branchAt(u: number, v: number) {
  const { away, k, t } = alongLine(BRANCH.points, u, v);
  return { away, past: k === BRANCH.points.length - 2 && t > 1.0001 };
}

// ---- Les deux parois ----

/** À l'échelle du petit kart (climber.ts `scale`), et l'allure de ses griffes */
const CLAWS = { scale: 0.12, pace: 0.27, bare: true } as const;

function trunkWall(
  id: string,
  shaft: { u: number; v: number; r: number; d: number },
  side: 1 | -1,
  low: number,
  high: number
): ClimbWall {
  const width = (Math.sqrt(shaft.r ** 2 - shaft.d ** 2) * 2 - 3) * S;
  return {
    id,
    ...fromTree(shaft.u + side * shaft.d, shaft.v),
    // (le cap d'un kart qui va vers +u, ou vers −u)
    way: (T.way + (side > 0 ? 90 : 270)) % 360,
    base: treeH(low),
    height: (high - low) * S,
    width,
    rock: width + 6 * S,
    depth: 10 * S,
    look: "lierre",
    ...CLAWS,
  };
}

export const TREE_WALLS: readonly ClimbWall[] = [
  trunkWall("arbre-puits", SHAFT, 1, F0, F1),
  trunkWall("arbre-coeur", SHAFT2, -1, F1, F2),
];

// ---- Ce qui arrête un petit kart dans les salles ----

export type RootHouse = "cosse" | "coquille" | "gland" | "ruche" | "puits";

export interface RootSolid {
  kind: RootHouse | "fourmiliere";
  u: number;
  v: number;
  r: number;
  color: string;
}

/** Les maisons, adossées au mur ; la fourmilière au milieu de sa salle */
export const ROOT_SOLIDS: readonly RootSolid[] = [
  { kind: "coquille", u: 2, v: 170, r: 12, color: "#e6b98a" },
  { kind: "cosse", u: 40, v: 181, r: 12, color: "#8fb85a" },
  { kind: "gland", u: 78, v: 164, r: 12, color: "#b9803f" },
  { kind: "ruche", u: 98, v: 128, r: 11, color: "#d9a441" },
  { kind: "cosse", u: 62, v: 62, r: 10, color: "#c98a4a" },
  { kind: "puits", u: 38, v: 122, r: 8, color: "#7fa7c9" },
  {
    kind: "fourmiliere",
    u: ANTS.u - 24,
    v: ANTS.v + 15,
    r: 14,
    color: "#8a5a34",
  },
];

export const AMBER_TREASURE = {
  u: AMBER.u,
  v: AMBER.v - 6,
  coins: 200,
  name: "La larme d'ambre",
} as const;
const TREASURE_REACH = 8;

/** Le dessin et les arbres alentour laissent la place : la clairière (px) */
export const TREE_CLEARING = { x: T.x, y: T.y, r: T.reach * S + 26 } as const;

/** L'herbe ne perce pas le sol des galeries (x0, y0, x1, y1) */
export const TREE_GRASSLESS: [number, number, number, number] = [
  T.x - 61,
  T.y - 61,
  T.x + 61,
  T.y + 61,
];

// ---- Les règles ----

/** Un kart un peu sous un sol s'y pose encore (unités) */
const CATCH = 3;
/** Le gabarit d'un kart à sa taille ; le petit frôle les murs */
const KART_SPAN = 2.5 / S;
export const TREE_INSET = 1.6;
/** Où le petit kart est jugé : au milieu de sa caisse */
const BODY = 3;
/** Pour regrandir : dehors d'autant */
const ROOM = 3.2 / S;
/** L'aide à l'entrée : devant la fente, vers son axe */
const AIM = { ahead: 26, wide: 14, pull: 0.55 };
const MOUTH_AT = out(CRACK, MOUTH.r);
const MOUTH_WAY = [-MOUTH_AT[0] / MOUTH.r, -MOUTH_AT[1] / MOUTH.r] as const;
const NEAR = T.reach * S + 40;

/** Le sol du bas : celui de l'île à la fente, puis celui des galeries */
export const lowFloor = (u: number, v: number): number =>
  F0 *
  Math.min(1, Math.max(0, (RAMP[0] - Math.hypot(u, v)) / (RAMP[0] - RAMP[1])));

/** Le vide des galeries pour les roues : sans les maisons, le sol de l'entrée en pente */
function free(u: number, v: number, z: number): number {
  let open = TREE_HOLLOW.clear(u, v, z);
  if (z < 60) {
    for (const one of ROOT_SOLIDS) {
      open = Math.min(open, Math.hypot(u - one.u, v - one.v) - one.r);
    }
  }
  return open;
}

/** Au-dessus d'un puits, à cet étage : aucun sol */
const overShaft = (floor: number, u: number, v: number): boolean => {
  const [shaft, side] = floor === F1 ? [SHAFT, 1] : [SHAFT2, -1];
  return (
    (u - shaft.u) * side < shaft.d &&
    Math.hypot(u - shaft.u, v - shaft.v) < shaft.r + 1
  );
};

export class OldTree {
  private near(x: number, y: number): boolean {
    return Math.abs(x - T.x) < NEAR && Math.abs(y - T.y) < NEAR;
  }

  /** Le sol à la hauteur demandée (NaN : celui de l'île) */
  at(x: number, y: number, level: number): number {
    if (!this.near(x, y)) {
      return Number.NaN;
    }
    const { u, v } = inTree(x, y);
    const z = treeZ(level) + CATCH;
    if (!(z >= -2)) {
      return Number.NaN;
    }
    if (z >= F2) {
      const { away, past } = branchAt(u, v);
      const within = barkDepth(u, v, F2, 0) > 0;
      if (
        (!past && away < BRANCH.half + BRANCH_PAST) ||
        (within && !overShaft(F2, u, v))
      ) {
        return treeH(F2);
      }
    }
    if (barkDepth(u, v, Math.min(z, F2), 6) <= 0) {
      return Number.NaN;
    }
    if (z >= F1 && !overShaft(F1, u, v)) {
      return treeH(F1);
    }
    return treeH(lowFloor(u, v));
  }

  /** Posé sur la branche, hors du tronc */
  onBranch(x: number, y: number, h: number): boolean {
    if (!this.near(x, y)) {
      return false;
    }
    const z = treeZ(h);
    if (z < F2 - CATCH || z > F2 + 24) {
      return false;
    }
    const { u, v } = inTree(x, y);
    const { away, past } = branchAt(u, v);
    return !past && away < BRANCH.half + BRANCH_PAST;
  }

  /** Le kart ne peut pas aller là : l'écorce, sauf ses galeries pour un petit */
  blocks(racer: Racer, x: number, y: number): boolean {
    if (!this.near(x, y)) {
      return false;
    }
    const z = treeZ(racer.h);
    if (z >= T.top) {
      return false;
    }
    const size = racer.size ?? 1;
    const small = size <= SHRINK_FITS;
    const to = inTree(x, y);
    const from = inTree(racer.x, racer.y);
    if (z < 40) {
      for (const foot of ROOT_FEET) {
        const away = Math.hypot(to.u - foot.u, to.v - foot.v);
        if (
          away < foot.r + KART_SPAN * size &&
          away < Math.hypot(from.u - foot.u, from.v - foot.v)
        ) {
          return true;
        }
      }
    }
    const up = Math.max(z, 0) + BODY;
    const margin = KART_SPAN * size;
    const was = barkDepth(from.u, from.v, up, margin);
    // (à sa taille, posé dans une galerie : il y rapetisse, shrink.ts)
    const within =
      size < 1 && was > 0 && free(from.u, from.v, up) > TREE_INSET - 0.05;
    const deep = barkDepth(to.u, to.v, up, margin);
    if (small && this.onBranch(racer.x, racer.y, racer.h)) {
      // (dans sa gouttière : on n'en tombe que par le bout)
      const { away, past } = branchAt(to.u, to.v);
      const before = branchAt(from.u, from.v).away;
      if (past || away <= BRANCH.half - TREE_INSET) {
        return false;
      }
      if (was <= 0 || deep <= 0) {
        return away >= before;
      }
    }
    if (deep <= 0) {
      return false;
    }
    if ((small || within) && free(to.u, to.v, up) >= TREE_INSET) {
      return false;
    }
    if (within) {
      return true;
    }
    // (posé dans un mur, ou regrandi contre lui : il en sort toujours)
    if (small && was > 0) {
      const open = free(from.u, from.v, up);
      if (free(to.u, to.v, up) > open) {
        return false;
      }
    }
    return (
      was <= 0 ||
      (deep > was && Math.hypot(to.u, to.v) <= Math.hypot(from.u, from.v))
    );
  }

  /** Dans les galeries, à tout étage : un lieu étroit */
  inside(x: number, y: number, h: number): boolean {
    if (!this.near(x, y)) {
      return false;
    }
    const { u, v } = inTree(x, y);
    const z = Math.max(0, treeZ(h));
    return (
      barkDepth(u, v, z + BODY, -2) > 0 && TREE_HOLLOW.clear(u, v, z + BODY) > 0
    );
  }

  /** La place de regrandir : hors de l'écorce, et pas sur la branche */
  room(x: number, y: number, h: number): boolean {
    if (!this.near(x, y)) {
      return true;
    }
    const { u, v } = inTree(x, y);
    return (
      barkDepth(u, v, Math.max(0, treeZ(h)) + BODY, ROOM) <= 0 &&
      !this.onBranch(x, y, h)
    );
  }

  /** Devant la fente, trop grand pour entrer */
  refused(racer: Racer): boolean {
    if (
      !this.near(racer.x, racer.y) ||
      racer.airborne ||
      (racer.size ?? 1) <= SHRINK_FITS
    ) {
      return false;
    }
    const { u, v } = inTree(racer.x, racer.y);
    return (
      Math.hypot(u - MOUTH_AT[0], v - MOUTH_AT[1]) < 16 / S &&
      treeZ(racer.h) < 30
    );
  }

  /** Le petit kart qui vise la fente, ramené dans son axe (px, sur l'île) */
  aim(racer: Racer): { dx: number; dy: number } | null {
    if (
      !this.near(racer.x, racer.y) ||
      (racer.size ?? 1) > SHRINK_FITS ||
      racer.speed <= 0 ||
      treeZ(racer.h) > 20
    ) {
      return null;
    }
    const { u, v } = inTree(racer.x, racer.y);
    const [du, dv] = [u - MOUTH_AT[0], v - MOUTH_AT[1]];
    const along = du * MOUTH_WAY[0] + dv * MOUTH_WAY[1];
    const side = du * MOUTH_WAY[1] - dv * MOUTH_WAY[0];
    const a = ((racer.rotation - T.way) * Math.PI) / 180;
    // (dans les deux sens : on ressort par la même fente)
    const facing = Math.sin(a) * MOUTH_WAY[0] + Math.cos(a) * MOUTH_WAY[1];
    if (
      along < -AIM.ahead ||
      along > 40 ||
      Math.abs(side) > AIM.wide ||
      Math.abs(facing) < 0.6
    ) {
      return null;
    }
    const push = Math.max(-AIM.pull, Math.min(AIM.pull, -side));
    const to = fromTree(u + push * MOUTH_WAY[1], v - push * MOUTH_WAY[0]);
    return { dx: to.x - racer.x, dy: to.y - racer.y };
  }

  treasureAt(racer: Racer): boolean {
    if (!this.near(racer.x, racer.y) || treeZ(racer.h) > 30) {
      return false;
    }
    const { u, v } = inTree(racer.x, racer.y);
    return (
      Math.hypot(u - AMBER_TREASURE.u, v - AMBER_TREASURE.v) < TREASURE_REACH
    );
  }

  /**
   * La caméra (`eye`, dans la scène : y vers le nord) ramenée vers le kart, jamais dans
   * le bois
   */
  keepCamera(
    kart: { x: number; y: number; h: number },
    eye: { x: number; y: number; z: number }
  ) {
    if (!this.near(kart.x, kart.y) || treeZ(kart.h) > T.top) {
      return;
    }
    const a = inTree(kart.x, kart.y);
    const b = inTree(eye.x, -eye.y);
    const za = Math.max(0, treeZ(kart.h)) + BODY;
    const zb = treeZ(eye.z);
    const open = (t: number) => {
      const [u, v, z] = [
        a.u + (b.u - a.u) * t,
        a.v + (b.v - a.v) * t,
        za + (zb - za) * t,
      ];
      return barkDepth(u, v, Math.max(0, z), 1) <= 0 || free(u, v, z) > 0.7;
    };
    const steps = 16;
    let k = 0;
    while (k < steps && open((k + 1) / steps)) {
      k++;
    }
    if (k === steps) {
      return;
    }
    const t = k / steps;
    const at = fromTree(a.u + (b.u - a.u) * t, a.v + (b.v - a.v) * t);
    eye.x = at.x;
    eye.y = -at.y;
    eye.z = treeH(za + (zb - za) * t);
  }

  /** À quel étage est ce kart (0, 1, 2), pour la vue et les habitants */
  static level(h: number): number {
    const z = treeZ(h) + CATCH;
    return z >= F2 ? 2 : z >= F1 ? 1 : 0;
  }
}
