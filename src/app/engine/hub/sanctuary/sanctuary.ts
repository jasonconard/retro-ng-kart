import type { Actions } from "../../ai/ai-driver";
import type { Racer } from "../../models/racer";
import type { AbilityId } from "../progression/abilities";
import type { ClimbWall } from "../progression/climber";
import {
  type DiveMotion,
  type DiveWater,
  deepTop,
  diveKeys,
  diveMotion,
  diveStep,
  noDiveKeys,
  stopDive,
} from "../progression/dive";
import type { Updraft } from "../progression/glider";
import { SHRINK_FITS, TINY_WORLD } from "../progression/shrink";
import { Hollow, type HollowPiece } from "../tiny/hollow";

/**
 * LE SANCTUAIRE DES QUATRE SCEAUX, dans la jungle : quatre épreuves l'une derrière
 * l'autre, une par capacité. On plonge dans la nef noyée, on grimpe les deux parois de la
 * cour, on plane par-dessus le gouffre jusqu'à la tour, on rapetisse pour entrer dans son
 * petit temple, jusqu'au cœur. La grande porte ne s'ouvre qu'avec les quatre.
 *
 * Son repère : `u` en travers, `v` vers le fond, `z` au-dessus de `base`, en px de la
 * carte ; `way` est le cap de qui entre. Tout est fait de MASSES (des blocs et des tours
 * pleins, leur dessus se roule) : les roues, la caméra et le dessin
 * (sanctuary-models.ts) lisent la même liste. En données posées sur l'île, sans la
 * régénérer. Le déroulement (sceaux, chrono) : sanctuary-run.ts.
 */

export const SANCTUARY = {
  id: "sanctuaire-sceaux",
  name: "Le Sanctuaire des Quatre Sceaux",
  nameEn: "Sanctuary of the Four Seals",
  biome: "jungle",
  x: 20_816,
  y: 8944,
  way: 180,
  base: 81.5,
  /** Tout tient dans ce rayon */
  reach: 318,
} as const;
const S = SANCTUARY;

/** Les quatre capacités, dans l'ordre des épreuves et des sceaux */
export const SEALS = [
  "plongee",
  "grimpeur",
  "planeur",
  "rapetisser",
] as const satisfies readonly AbilityId[];

const RAD = Math.PI / 180;
const [COS, SIN] = [Math.cos(S.way * RAD), Math.sin(S.way * RAD)];

export const inSanctuary = (x: number, y: number) => {
  const dx = x - S.x;
  const dy = y - S.y;
  return { u: dx * COS - dy * SIN, v: dx * SIN + dy * COS };
};
export const fromSanctuary = (u: number, v: number) => ({
  x: S.x + u * COS + v * SIN,
  y: S.y + v * COS - u * SIN,
});

// ---- Les masses ----

/** Ce que c'est, pour son dessin */
export type MassKind =
  | "rampe"
  | "socle"
  | "mur"
  | "bassin"
  | "cloison"
  | "tour"
  | "colonne"
  | "stele"
  | "arche"
  | "brasero"
  | "gardien"
  | "fanal"
  | "sol";

interface MassBase {
  kind: MassKind;
  /** D'où elle part (sans : bien sous le sol) */
  z0?: number;
  /** Son dessus : une hauteur, ou son profil le long de v */
  top: number | readonly (readonly [v: number, z: number])[];
}
export interface BlockMass extends MassBase {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}
export interface RoundMass extends MassBase {
  u: number;
  v: number;
  r: number;
}
export type Mass = BlockMass | RoundMass;

/** Les hauteurs : le dessus du socle, la surface, le fond, les deux terrasses, la tour */
export const Z = {
  deck: 36,
  water: 32,
  deep: 2,
  first: 131,
  second: 206,
  tower: 138,
  chasm: 3,
  shrine: 170,
} as const;
/** La nef : son axe, sa demi-largeur, où elle commence et finit */
export const NAVE = { u: -60, half: 24, v0: -132, v1: 116 } as const;
/** La grande porte */
export const DOOR = { v: -136, half: 13, top: 68, wall: 88 } as const;
export const COURT = { u0: -100, u1: -20, v0: 116, v1: 196 } as const;
export const TOWER = { u: 80, v: -66, r: 62 } as const;
export const SHRINE = { u: 80, v: -94, r: 30 } as const;
const HIGH = { v0: 196, v1: 256 } as const;

/** Le fond de la nef : une pente douce, une marche dans le bleu, et pareil pour sortir */
const BASIN: readonly (readonly [number, number])[] = [
  [NAVE.v0 - 8, Z.deck],
  [-104, Z.deck],
  [-60, 22],
  [-44, Z.deep],
  [56, Z.deep],
  [72, 22],
  [NAVE.v1, Z.deck],
];

const block = (
  kind: MassKind,
  u: readonly [number, number],
  v: readonly [number, number],
  top: Mass["top"],
  z0?: number
): BlockMass => ({
  kind,
  u0: u[0],
  u1: u[1],
  v0: v[0],
  v1: v[1],
  top,
  ...(z0 === undefined ? {} : { z0 }),
});

/** Les cloisons noyées : dessous, dessus, dessous (le trou est du côté opposé) */
export const PARTITIONS = [
  { v: -26, low: true },
  { v: 8, low: false },
  { v: 42, low: true },
] as const;
const GAP = 16;

/** Les colonnes de l'avenue, plus ou moins cassées */
export const COLUMNS: readonly { u: number; v: number; tall: number }[] = [
  { u: -102, v: -292, tall: 46 },
  { u: -18, v: -292, tall: 21 },
  { u: -102, v: -250, tall: 30 },
  { u: -18, v: -250, tall: 52 },
  { u: -102, v: -208, tall: 54 },
  { u: -18, v: -208, tall: 40 },
];
const COLUMN_R = 6;
/** Les quatre stèles sur le parvis, deux de chaque côté de la porte (ordre de SEALS) */
export const STELES: readonly { u: number; v: number }[] = [
  { u: -101, v: -172 },
  { u: -84, v: -149 },
  { u: -36, v: -149 },
  { u: -19, v: -172 },
];
const STELE_R = 5;

/** Les braseros, un par étape : allumé quand son sceau l'est */
export const BRAZIERS = [
  { u: -84, v: 126, z: Z.deck },
  { u: 44, v: 242, z: Z.second },
  { u: 124, v: -58, z: Z.tower },
] as const;
/** Le gardien du parvis (sanctuary-folk.ts) */
export const KEEPER = { u: -103, v: -153, turn: 150, tall: 17 } as const;
/** Les portiques au-dessus de la nef ; le deuxième est tombé dans l'eau */
export const ARCHES = [
  { v: -78, whole: true },
  { v: -8, whole: false },
  { v: 74, whole: true },
] as const;
const PIER = { z0: Z.deck + 20, beam: 76, top: 85 } as const;

const upright = (
  kind: MassKind,
  { u, v }: { u: number; v: number },
  r: number,
  z0: number,
  top: number
): RoundMass => ({ kind, u, v, r, z0, top });

const ARCH_MASSES: readonly Mass[] = ARCHES.flatMap(({ v, whole }) => {
  const [west, east] = [NAVE.u - NAVE.half, NAVE.u + NAVE.half];
  return [
    block("arche", [west - 11, west - 2], [v - 5, v + 5], PIER.beam, PIER.z0),
    block(
      "arche",
      [east + 2, east + 11],
      [v - 5, v + 5],
      whole ? PIER.beam : PIER.z0 + 9,
      PIER.z0
    ),
    block(
      "arche",
      [west - 14, whole ? east + 14 : west + 9],
      [v - 6, v + 6],
      PIER.top,
      PIER.beam
    ),
  ];
});

export const MASSES: readonly Mass[] = [
  // Dehors : la rampe, le parvis, les colonnes, les stèles
  block(
    "rampe",
    [-86, -34],
    [-305, -190],
    [
      [-305, -1.5],
      [-190, Z.deck],
    ]
  ),
  block("socle", [-112, -8], [-190, -140], Z.deck),
  ...COLUMNS.map(({ u, v, tall }): Mass => ({
    kind: "colonne",
    u,
    v,
    r: COLUMN_R,
    top: tall,
  })),
  ...STELES.map(({ u, v }): Mass => ({
    kind: "stele",
    u,
    v,
    r: STELE_R,
    z0: Z.deck,
    top: Z.deck + 26,
  })),
  // Le mur de la grande porte
  block("mur", [-112, NAVE.u - DOOR.half], [-140, -132], DOOR.wall),
  block("mur", [NAVE.u + DOOR.half, -8], [-140, -132], DOOR.wall),
  block(
    "mur",
    [NAVE.u - DOOR.half, NAVE.u + DOOR.half],
    [-140, -132],
    DOOR.wall,
    DOOR.top
  ),
  // La nef noyée
  block(
    "bassin",
    [NAVE.u - NAVE.half, NAVE.u + NAVE.half],
    [-140, NAVE.v1],
    BASIN
  ),
  block("mur", [-100, NAVE.u - NAVE.half], [-132, NAVE.v1], Z.deck + 20),
  block("mur", [NAVE.u + NAVE.half, -20], [-132, NAVE.v1], Z.deck + 20),
  ...PARTITIONS.map(({ v, low }) =>
    block(
      "cloison",
      [NAVE.u - NAVE.half, NAVE.u + NAVE.half],
      [v - 3, v + 3],
      low ? Z.deck + 12 : GAP - 1,
      low ? Z.deep + GAP : undefined
    )
  ),
  // La cour, ses deux parois, ses terrasses
  block("socle", [COURT.u0, COURT.u1], [COURT.v0, COURT.v1], Z.deck),
  block("mur", [-100, -94], [COURT.v0, HIGH.v0], Z.deck + 20),
  block("mur", [-26, -20], [COURT.v0, HIGH.v0], Z.deck + 20),
  block("socle", [-100, -20], [HIGH.v0, HIGH.v1], Z.first),
  block("mur", [-100, -94], [HIGH.v0, HIGH.v1], Z.first + 13),
  block("mur", [-94, -20], [250, HIGH.v1], Z.first + 13),
  block("socle", [-20, 60], [HIGH.v0, HIGH.v1], Z.second),
  block("mur", [-20, 60], [250, HIGH.v1], Z.second + 13),
  block("mur", [54, 60], [HIGH.v0, 250], Z.second + 13),
  // Le gouffre : son fond, ses murs, la tour
  block("sol", [-20, 150], [-140, HIGH.v0], Z.chasm),
  block("mur", [150, 158], [-148, 204], 66),
  block("mur", [-8, 150], [-148, -140], 66),
  block("mur", [60, 150], [HIGH.v0, 204], 66),
  { kind: "tour", ...TOWER, top: Z.tower },
  // Ce qui s'y ajoute : les portiques, les braseros, le gardien, le fanal du temple
  ...ARCH_MASSES,
  ...BRAZIERS.map((one) => upright("brasero", one, 3.4, one.z, one.z + 8)),
  upright("gardien", KEEPER, 5, Z.deck, Z.deck + KEEPER.tall),
  upright("fanal", SHRINE, 5, Z.shrine, Z.shrine + 11),
];

const isRound = (mass: Mass): mass is RoundMass => "r" in mass;

function profile(line: readonly (readonly [number, number])[], v: number) {
  let k = 1;
  while (k < line.length - 1 && v > line[k][0]) {
    k++;
  }
  const [[v0, z0], [v1, z1]] = [line[k - 1], line[k]];
  return z0 + (z1 - z0) * Math.min(1, Math.max(0, (v - v0) / (v1 - v0)));
}

/** Le dessus d'une masse sous un point */
export const massTop = (mass: Mass, v: number): number =>
  typeof mass.top === "number" ? mass.top : profile(mass.top, v);

/** À combien le point est dedans (vu de dessus ; < 0 : dehors) */
export function massDepth(mass: Mass, u: number, v: number): number {
  return isRound(mass)
    ? mass.r - Math.hypot(u - mass.u, v - mass.v)
    : Math.min(u - mass.u0, mass.u1 - u, v - mass.v0, mass.v1 - v);
}

// ---- Les épreuves ----

/** Les deux parois de la cour (climber.ts), le courant du gouffre (glider.ts) */
export const SANCTUARY_WALLS: readonly ClimbWall[] = [
  {
    id: "sanctuaire-cour",
    ...fromSanctuary(-60, HIGH.v0),
    way: S.way,
    base: S.base + Z.deck,
    height: Z.first - Z.deck,
    width: 46,
    rock: 80,
    depth: 60,
    look: "roche",
    bare: true,
  },
  {
    id: "sanctuaire-terrasse",
    ...fromSanctuary(-20, 226),
    way: (S.way + 90) % 360,
    base: S.base + Z.first,
    height: Z.second - Z.first,
    width: 38,
    rock: 60,
    depth: 80,
    look: "roche",
    bare: true,
  },
];

export const SANCTUARY_DRAFT: Updraft = {
  id: "sanctuaire-gouffre",
  ...fromSanctuary(68, 88),
  radius: 58,
  base: S.base + Z.chasm,
  // (assez pour rejoindre la tour, sans la survoler de trop haut)
  top: S.base + Z.tower + 62,
};

/** Le petit temple de la tour, à l'échelle du petit monde (unités : TINY_WORLD px) */
export const HEART = { u: -22, v: 14, r: 54, tall: 46 } as const;
/** L'autel, au milieu ; la rune qui ramène dehors, au fond */
export const ALTAR = { u: HEART.u, v: HEART.v, r: 11 } as const;
const PIECES: readonly HollowPiece[] = [
  {
    kind: "lane",
    floor: 0,
    half: 6,
    tall: 9.5,
    points: [
      [0, -140],
      [0, -92],
    ],
  },
  {
    kind: "lane",
    floor: 0,
    half: 12,
    tall: 18,
    points: [
      [0, -94],
      [34, -84],
      [72, -54],
      [86, -6],
      [70, 44],
      [34, 72],
      [2, 52],
    ],
  },
  { kind: "room", floor: 0, ...HEART },
];
export const HEART_HOLLOW = new Hollow(PIECES);
/** Le repère du petit temple : son entrée regarde le fond du sanctuaire (+v) */
export const inShrine = (u: number, v: number) => ({
  s: (SHRINE.u - u) / TINY_WORLD,
  t: (SHRINE.v - v) / TINY_WORLD,
});
export const fromShrine = (s: number, t: number) => ({
  u: SHRINE.u - s * TINY_WORLD,
  v: SHRINE.v - t * TINY_WORLD,
});
export const MOUTH = { half: 6, tall: 9.5 } as const;

/** Les dalles qu'on touche en roulant dessus */
export const PADS = {
  /** Le sablier : une visite contre la montre */
  sablier: { u: -44, v: -117, z: Z.deck, r: 7 },
  /** Les runes : la dernière étape atteinte, sinon le parvis */
  rappel: { u: -76, v: -117, z: Z.deck, r: 7 },
  gouffre: { u: 130, v: 170, z: Z.chasm, r: 9 },
} as const;
export type PadId = keyof typeof PADS;
/** … et celle du cœur, dans le petit temple */
export const HEART_PAD = { s: HEART.u - 34, t: HEART.v, r: 8 } as const;

export interface SanctuarySpot {
  u: number;
  v: number;
  z: number;
  /** Son cap dans le repère d'ici (degrés : 0 vers le fond, 90 vers +u) */
  turn: number;
}
/** Le parvis, puis où l'on repart après chaque sceau */
export const STAGES: readonly SanctuarySpot[] = [
  { u: -60, v: -172, z: Z.deck, turn: 0 },
  { u: -60, v: 140, z: Z.deck, turn: 0 },
  { u: 8, v: 236, z: Z.second, turn: 170 },
  { u: 80, v: -30, z: Z.tower, turn: 180 },
];
/** Dehors, face au sanctuaire, en sortant du cœur */
export const OUTSIDE: SanctuarySpot = { u: -60, v: -178, z: Z.deck, turn: 180 };

export const onIsland = ({ u, v, z, turn }: SanctuarySpot) => ({
  ...fromSanctuary(u, v),
  h: S.base + z,
  way: (S.way + turn) % 360,
});

/** Rien ne pousse ici (px) */
export const SANCTUARY_CLEARINGS = [
  { x: S.x, y: S.y, r: 190 },
  { ...fromSanctuary(-60, -190), r: 135 },
  { ...fromSanctuary(20, 150), r: 175 },
  { ...fromSanctuary(70, -70), r: 120 },
];
/** L'herbe non plus (x0, y0, x1, y1) */
export const SANCTUARY_GRASSLESS: [number, number, number, number][] = [
  [S.x - 158, S.y - 256, S.x + 112, S.y + 148],
  [S.x + 8, S.y + 140, S.x + 112, S.y + 300],
];

// ---- Les règles ----

/** Un kart un peu sous un dessus s'y pose encore ; une marche plus haute est un mur */
const CATCH = 3;
/** Sa caisse : sa demi-largeur, sa hauteur (à sa taille) */
const KART = { span: 4.2, tall: 6 } as const;
/** Sous l'eau plus bas que ça ; il en ressort au-dessus */
const SINKS = Z.water - 7;
const SURFACES = Z.water - 6.4;
const TINY_INSET = 1.6;
const TINY_BODY = 3;
/** L'aide à l'entrée du petit temple (unités) */
const AIM = { ahead: 26, wide: 13, pull: 0.5 };

export class Sanctuary {
  /** La grande porte est ouverte (0 fermée … 1), la petite aussi */
  door = 0;
  gate = false;
  /** Il nage dans la nef */
  swimming = false;
  readonly motion: DiveMotion = diveMotion();
  private readonly keys = noDiveKeys();
  readonly water: DiveWater = {
    surface: S.base + Z.water,
    floorAt: (x, y) => S.base + this.basinAt(inSanctuary(x, y)),
    solid: (x, y, h) => {
      const { u, v } = inSanctuary(x, y);
      return this.hits(u, v, h - S.base, 1);
    },
  };

  near(x: number, y: number): boolean {
    return Math.abs(x - S.x) < S.reach + 30 && Math.abs(y - S.y) < S.reach + 30;
  }

  private basinAt({ u, v }: { u: number; v: number }): number {
    return Math.abs(u - NAVE.u) <= NAVE.half && v > -140 && v < NAVE.v1
      ? profile(BASIN, v)
      : Z.deck;
  }

  /** Le dessus le plus haut sous cette hauteur (NaN : le sol de l'île) */
  at(x: number, y: number, level: number): number {
    if (!this.near(x, y)) {
      return Number.NaN;
    }
    const { u, v } = inSanctuary(x, y);
    const z = level - S.base + CATCH;
    let best = Number.NaN;
    for (const mass of MASSES) {
      if (massDepth(mass, u, v) < 0) {
        continue;
      }
      const top = massTop(mass, v);
      if (top <= z && !(top <= best)) {
        best = top;
      }
    }
    // (le toit du petit temple)
    if (Z.shrine <= z && Math.hypot(u - SHRINE.u, v - SHRINE.v) < SHRINE.r) {
      best = Z.shrine;
    }
    return S.base + best;
  }

  /** Dans une masse (ses murs, ses cloisons, ses marches), gonflée du kart */
  private hits(u: number, v: number, z: number, size: number): boolean {
    for (const mass of MASSES) {
      if (this.within(mass, u, v, z, size) > 0) {
        return true;
      }
    }
    return false;
  }

  /** À combien il est dans cette masse à cette hauteur (≤ 0 : dehors) */
  private within(
    mass: Mass,
    u: number,
    v: number,
    z: number,
    size: number
  ): number {
    // (un dessus en pente se monte : lu sous le kart, sans sa largeur)
    const span = typeof mass.top === "number" ? KART.span * size : 0;
    const depth = massDepth(mass, u, v) + span;
    if (
      depth <= 0 ||
      massTop(mass, v) <= z + CATCH ||
      (mass.z0 ?? -Infinity) >= z + KART.tall * size
    ) {
      return 0;
    }
    return depth;
  }

  /** Le vide du petit temple, à la hauteur du kart */
  private tiny(u: number, v: number, z: number): number {
    const { s, t } = inShrine(u, v);
    const up = Math.max(0, z - Z.tower) / TINY_WORLD + TINY_BODY;
    const open = HEART_HOLLOW.clear(s, t, up);
    return Math.min(open, Math.hypot(s - ALTAR.u, t - ALTAR.v) - ALTAR.r);
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    if (!this.near(x, y)) {
      return false;
    }
    const size = racer.size ?? 1;
    const z = racer.h - S.base;
    const to = inSanctuary(x, y);
    const from = inSanctuary(racer.x, racer.y);
    for (const mass of MASSES) {
      const depth = this.within(mass, to.u, to.v, z, size);
      // (posé dedans : il en sort toujours)
      if (depth > 0 && depth > this.within(mass, from.u, from.v, z, size)) {
        return true;
      }
    }
    return this.shut(from, to, z, size) || this.shrine(from, to, z, size);
  }

  /** La grande porte fermée : de dehors seulement, de dedans elle s'ouvre toujours */
  private shut(
    from: { u: number; v: number },
    to: { u: number; v: number },
    z: number,
    size: number
  ): boolean {
    const edge = DOOR.v - 4 - KART.span * size;
    return (
      this.door < 0.6 &&
      from.v <= edge &&
      to.v > edge &&
      to.v < DOOR.v + 4 &&
      Math.abs(to.u - NAVE.u) < DOOR.half + KART.span &&
      z > Z.deck - 8 &&
      z < DOOR.top
    );
  }

  /** Le petit temple : son mur rond, ses galeries pour un petit kart, sa porte */
  private shrine(
    from: { u: number; v: number },
    to: { u: number; v: number },
    z: number,
    size: number
  ): boolean {
    if (z < Z.tower - CATCH || z > Z.shrine - CATCH) {
      return false;
    }
    const span = KART.span * size;
    const depth =
      SHRINE.r + span - Math.hypot(to.u - SHRINE.u, to.v - SHRINE.v);
    if (depth <= 0) {
      return false;
    }
    const was =
      SHRINE.r + span - Math.hypot(from.u - SHRINE.u, from.v - SHRINE.v);
    if (size < 1 && (size <= SHRINK_FITS || was > 0)) {
      const inside =
        was > 0 && this.tiny(from.u, from.v, z) > TINY_INSET - 0.05;
      const open = this.tiny(to.u, to.v, z);
      if (inside || this.gate) {
        if (open >= TINY_INSET) {
          return false;
        }
        if (inside) {
          return true;
        }
      }
      if (was > 0 && open > this.tiny(from.u, from.v, z)) {
        return false;
      }
    }
    return was <= 0 || depth > was;
  }

  /** Dans le petit temple : un lieu étroit */
  inside(x: number, y: number, h: number): boolean {
    const z = h - S.base;
    if (!this.near(x, y) || z < Z.tower - CATCH || z > Z.shrine - CATCH) {
      return false;
    }
    const { u, v } = inSanctuary(x, y);
    const { s, t } = inShrine(u, v);
    return (
      Math.hypot(u - SHRINE.u, v - SHRINE.v) < SHRINE.r + 0.5 &&
      HEART_HOLLOW.clear(s, t, (z - Z.tower) / TINY_WORLD + TINY_BODY) > 0
    );
  }

  room(x: number, y: number, h: number): boolean {
    const z = h - S.base;
    if (!this.near(x, y) || z < Z.tower - CATCH || z > Z.shrine - CATCH) {
      return true;
    }
    const { u, v } = inSanctuary(x, y);
    return Math.hypot(u - SHRINE.u, v - SHRINE.v) > SHRINE.r + KART.span;
  }

  /** Devant la petite porte, trop grand pour elle */
  refused(racer: Racer): boolean {
    if (
      !this.near(racer.x, racer.y) ||
      racer.airborne ||
      (racer.size ?? 1) <= SHRINK_FITS ||
      Math.abs(racer.h - S.base - Z.tower) > 4
    ) {
      return false;
    }
    const { u, v } = inSanctuary(racer.x, racer.y);
    return Math.abs(u - SHRINE.u) < 11 && v - SHRINE.v < SHRINE.r + 14;
  }

  /** Le petit kart ramené dans l'axe de la petite porte (px, sur l'île) */
  aim(racer: Racer): { dx: number; dy: number } | null {
    if (
      !this.near(racer.x, racer.y) ||
      (racer.size ?? 1) > SHRINK_FITS ||
      racer.speed <= 0 ||
      Math.abs(racer.h - S.base - Z.tower) > 3
    ) {
      return null;
    }
    const { u, v } = inSanctuary(racer.x, racer.y);
    const { s, t } = inShrine(u, v);
    const door = -SHRINE.r / TINY_WORLD;
    const facing = Math.cos((racer.rotation - S.way) * RAD);
    if (
      t < door - AIM.ahead ||
      t > door + 26 ||
      Math.abs(s) > AIM.wide ||
      Math.abs(facing) < 0.6
    ) {
      return null;
    }
    const to = fromShrine(s - Math.max(-AIM.pull, Math.min(AIM.pull, s)), t);
    const at = fromSanctuary(to.u, to.v);
    return { dx: at.x - racer.x, dy: at.y - racer.y };
  }

  /**
   * Un pas dans l'eau de la nef : vrai s'il y nage (le pas est fait). Il y entre en
   * descendant sous la surface, en ressort en roulant sur l'autre rive. Sans rien
   * demander : là-dedans, on ne se noie jamais
   */
  swim(racer: Racer, actions: Partial<Actions>): boolean {
    const { u, v } = inSanctuary(racer.x, racer.y);
    const pool =
      Math.abs(u - NAVE.u) <= NAVE.half && v > NAVE.v0 && v < NAVE.v1;
    if (!this.swimming) {
      if (!pool || racer.h - S.base > SINKS) {
        return false;
      }
      this.swimming = true;
      stopDive(this.motion);
      const push = Math.min(1.6, Math.max(-0.6, racer.speed));
      this.motion.vx = Math.sin(racer.rotation * RAD) * push;
      this.motion.vy = Math.cos(racer.rotation * RAD) * push;
      this.motion.vh = Math.max(-0.8, racer.vz);
      racer.airborne = false;
      racer.vz = 0;
      racer.jumpStart = -1;
      racer.glideVz = null;
    }
    diveStep(
      racer,
      this.motion,
      diveKeys(actions as Actions, this.keys),
      this.water,
      deepTop(racer.difficulty)
    );
    const at = inSanctuary(racer.x, racer.y);
    const shore = this.motion.onFloor && this.basinAt(at) > SURFACES;
    if (shore || Math.abs(at.u - NAVE.u) > NAVE.half + 1) {
      this.leaveWater();
      racer.airborne = false;
      racer.vz = 0;
    }
    return true;
  }

  leaveWater() {
    this.swimming = false;
    stopDive(this.motion);
  }

  /**
   * La caméra (`eye`, dans la scène : y vers le nord) ramenée vers le kart, jamais dans
   * un mur
   */
  keepCamera(
    kart: { x: number; y: number; h: number },
    eye: { x: number; y: number; z: number }
  ) {
    if (!this.near(kart.x, kart.y)) {
      return;
    }
    const a = inSanctuary(kart.x, kart.y);
    const b = inSanctuary(eye.x, -eye.y);
    const small = this.inside(kart.x, kart.y, kart.h);
    const za = kart.h - S.base + (small ? TINY_BODY * TINY_WORLD : 5);
    const zb = eye.z - S.base;
    const steps = 16;
    const open = (k: number) => {
      const t = k / steps;
      const u = a.u + (b.u - a.u) * t;
      const v = a.v + (b.v - a.v) * t;
      const z = za + (zb - za) * t;
      const { s, t: deep } = inShrine(u, v);
      const round = Math.hypot(u - SHRINE.u, v - SHRINE.v) < SHRINE.r + 1;
      if (round && z > Z.tower - 1 && z < Z.shrine + 1) {
        return HEART_HOLLOW.clear(s, deep, (z - Z.tower) / TINY_WORLD) > 0.7;
      }
      return !MASSES.some(
        (mass) =>
          massDepth(mass, u, v) > -1 &&
          massTop(mass, v) > z - 0.5 &&
          (mass.z0 ?? -Infinity) < z + 1
      );
    };
    let k = 0;
    while (k < steps && open(k + 1)) {
      k++;
    }
    if (k === steps) {
      return;
    }
    const t = k / steps;
    const at = fromSanctuary(a.u + (b.u - a.u) * t, a.v + (b.v - a.v) * t);
    eye.x = at.x;
    eye.y = -at.y;
    eye.z = S.base + za + (zb - za) * t;
  }
}
