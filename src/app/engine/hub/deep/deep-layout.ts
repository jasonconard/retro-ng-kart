import { ELBOW_CHEST, GROTTO_GATES } from "../grotto/grotto-deep";

/**
 * LE GRAND FOND (docs/nuit/2026-12-24-cadrage.md) : le monde sous-marin, un grand fond
 * À PART et pas le vrai fond de la mer de l'île. Ici, son plan : ses zones, ses chemins,
 * ses passages avec la mer, ses trésors. Pur, sans three.js.
 *
 * Son repère : (u, v) en px de carte, u vers l'est, v vers le sud, de 0 à DEEP_SIZE ; la
 * hauteur 0 est sa surface, le fond est négatif. Dans l'île, il est posé à DEEP_ORIGIN,
 * loin hors de la carte (rien de l'île n'est dessiné là).
 */

export const DEEP_SIZE = 3600;
/** Où il est posé dans le repère de l'île (px de carte) : à l'est, hors de la carte */
export const DEEP_ORIGIN = { x: 32_768, y: 8192 } as const;
/** Ses nombres au hasard, toujours les mêmes : la graine de l'île + 13000 à 13900 */
export const DEEP_SEED = 1987 + 13_000;

/** Un hasard reproductible (mulberry32), par lot : `lot` de 0 à 900 */
export function deepRandom(lot: number): () => number {
  let a = (DEEP_SEED + lot) * 2_654_435_761;
  return () => {
    a = Math.trunc(a + 0x6d_2b_79_f5);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export type DeepZoneId =
  | "coraux"
  | "algues"
  | "ruines"
  | "epaves"
  | "fosse"
  | "village"
  | "carrefour"
  | "boyau";

export interface DeepZone {
  id: DeepZoneId;
  name: string;
  nameEn: string;
  u: number;
  v: number;
  /** Son rayon (px), la hauteur de son fond */
  r: number;
  floor: number;
  /**
   * L'eau là : sa couleur au loin (rvb, 0..1), jusqu'où on y voit (px), la part du
   * soleil qui descend
   */
  water: readonly [number, number, number];
  sight: number;
  sun: number;
}

export const DEEP_ZONES: readonly DeepZone[] = [
  {
    id: "coraux",
    name: "Le Jardin de coraux",
    nameEn: "The Coral Garden",
    u: 780,
    v: 2560,
    r: 540,
    floor: -150,
    water: [0.13, 0.55, 0.72],
    sight: 640,
    sun: 1.12,
  },
  {
    id: "algues",
    name: "La Forêt d'algues",
    nameEn: "The Kelp Forest",
    u: 820,
    v: 1150,
    r: 520,
    floor: -225,
    water: [0.08, 0.42, 0.42],
    sight: 500,
    sun: 0.92,
  },
  {
    id: "ruines",
    name: "Les Ruines englouties",
    nameEn: "The Sunken Ruins",
    u: 1980,
    v: 740,
    r: 520,
    floor: -235,
    water: [0.1, 0.42, 0.62],
    sight: 640,
    sun: 1,
  },
  {
    id: "epaves",
    name: "Le Cimetière d'épaves",
    nameEn: "The Wreck Graveyard",
    u: 2880,
    v: 1420,
    r: 520,
    floor: -270,
    water: [0.12, 0.36, 0.5],
    sight: 560,
    sun: 0.86,
  },
  {
    id: "fosse",
    name: "La Fosse aux Lueurs",
    nameEn: "The Glowing Trench",
    u: 2100,
    v: 2520,
    r: 430,
    floor: -560,
    water: [0.03, 0.09, 0.23],
    sight: 420,
    sun: 0.12,
  },
  {
    id: "village",
    name: "Coquilleville",
    nameEn: "Shelltown",
    u: 3110,
    v: 2850,
    r: 270,
    floor: -430,
    water: [0.1, 0.36, 0.52],
    sight: 620,
    sun: 0.95,
  },
  {
    id: "carrefour",
    name: "Le Carrefour des Courants",
    nameEn: "The Crossing of Currents",
    u: 1760,
    v: 1620,
    r: 230,
    floor: -205,
    water: [0.11, 0.48, 0.66],
    sight: 640,
    sun: 1,
  },
  // (à part, dans la falaise : le chemin de la Grotte engloutie, grotto/)
  {
    id: "boyau",
    name: "Le Boyau des Murmures",
    nameEn: "The Whispering Gut",
    u: 3110,
    v: 466,
    r: 400,
    floor: -290,
    water: [0.07, 0.38, 0.47],
    sight: 430,
    sun: 0.55,
  },
];

export function deepZone(id: DeepZoneId): DeepZone {
  return DEEP_ZONES.find((zone) => zone.id === id)!;
}

/** Un point du plan */
export type DeepSpot = readonly [u: number, v: number];

/** Les chemins de sable clair, bordés de coquillages qui luisent (leur milieu) */
export const DEEP_PATHS: readonly (readonly DeepSpot[])[] = [
  // le carrefour vers les coraux, les algues, les ruines, les épaves, la fosse
  [
    [1760, 1620],
    [1560, 1800],
    [1330, 2060],
    [1080, 2300],
    [780, 2560],
  ],
  [
    [1760, 1620],
    [1520, 1520],
    [1250, 1340],
    [1040, 1240],
    [820, 1150],
  ],
  [
    [1760, 1620],
    [1790, 1380],
    [1880, 1120],
    [1980, 900],
    [1980, 740],
  ],
  [
    [1760, 1620],
    [2080, 1640],
    [2400, 1540],
    [2640, 1470],
    [2880, 1420],
  ],
  [
    [1760, 1620],
    [1850, 1840],
    [1940, 2020],
    [1990, 2150],
  ],
  // les coraux et les algues, les ruines et les épaves, sans passer par le carrefour
  [
    [780, 2560],
    [640, 2200],
    [600, 1850],
    [700, 1480],
    [820, 1150],
  ],
  [
    [1980, 740],
    // (entre deux piliers de l'aqueduc : city/city-course.ts)
    [2300, 844],
    [2372, 867],
    [2446, 891],
    [2620, 1040],
    [2880, 1420],
  ],
  // les épaves au bord de la fosse
  [
    [2880, 1420],
    [2820, 1760],
    [2640, 2020],
    [2430, 2200],
  ],
  // de chaque zone à sa colonne de bulles : la sortie
  [
    [780, 2560],
    [680, 2640],
    [560, 2740],
    [470, 2810],
  ],
  [
    [820, 1150],
    [700, 1080],
    [580, 1010],
    [470, 960],
  ],
  [
    [1980, 740],
    [1900, 760],
    [1800, 690],
    [1700, 480],
  ],
  [
    [2880, 1420],
    [3030, 1390],
    [3130, 1270],
    [3190, 1180],
  ],
];
/** Où mène un chemin : la couleur de ses balises (« bulles » : une sortie) */
export type PathMark =
  "coraux" | "algues" | "ruines" | "epaves" | "fosse" | "bulles" | "sable";
export const PATH_MARKS: readonly PathMark[] = [
  "coraux",
  "algues",
  "ruines",
  "epaves",
  "fosse",
  "sable",
  "sable",
  "fosse",
  "bulles",
  "bulles",
  "bulles",
  "bulles",
];
export const PATH_MARKS_ALL = [...new Set(PATH_MARKS)];
/** Leurs couleurs (claire, vive) : les balises, les planches du poteau du carrefour */
export const MARK_TONES: Record<PathMark, readonly [string, string]> = {
  coraux: ["#ff9ec0", "#ff6f91"],
  algues: ["#b8f07a", "#6fc24a"],
  ruines: ["#f4f1dc", "#9fc4e8"],
  epaves: ["#ffb46b", "#e07a3a"],
  fosse: ["#d3a8ff", "#9a6bff"],
  bulles: ["#c8fbff", "#4fdcff"],
  sable: ["#ffe9a8", "#ffc46b"],
};
/** La demi-largeur d'un chemin, et celle du couloir libre autour */
export const PATH_HALF = 26;
export const PATH_CLEAR = 95;

/** La fosse : une ellipse aux bords raides (demi-axes, son angle) */
export const TRENCH = { a: 460, b: 330, turn: 0.25 } as const;

/**
 * Le passage caché : du fond de la fosse au village, sous la roche (son milieu, sa
 * demi-largeur, la hauteur sous sa voûte)
 */
export const PASSAGE: readonly DeepSpot[] = [
  [2440, 2590],
  [2560, 2660],
  [2680, 2650],
  [2790, 2720],
  [2890, 2800],
  [2980, 2830],
];
export const PASSAGE_HALF = 34;
export const PASSAGE_HIGH = 46;

/** Un passage entre la mer de l'île et le fond : remous en haut, bulles en bas */
export interface DeepGate {
  id:
    | "coraux"
    | "algues"
    | "ruines"
    | "epaves"
    | "village"
    | "grotte"
    | "caverne";
  zone: DeepZoneId;
  /** En mer (px de carte de l'île) */
  sea: { x: number; y: number };
  /** Au fond (u, v), et où l'on arrive tourné (degrés : 0 sud, 90 est) */
  u: number;
  v: number;
  way: number;
  /** La hauteur du fond à son pied (absent : celle de sa zone) */
  floor?: number;
  /** Le cap du kart qui ressort en mer (absent : le sien) */
  out?: number;
  /** La hauteur de sa lumière en mer (part ; absent : 1) */
  beam?: number;
}

export const DEEP_GATES: readonly DeepGate[] = [
  // au large de la côte de basalte : le premier trouvé, chez le Kraken
  {
    id: "coraux",
    zone: "coraux",
    sea: { x: 27_900, y: 12_450 },
    u: 470,
    v: 2810,
    way: 125,
  },
  // à l'ouest, au large de la bambouseraie
  {
    id: "algues",
    zone: "algues",
    sea: { x: 1650, y: 5050 },
    u: 470,
    v: 960,
    way: 60,
  },
  // au sud, au large du désert
  {
    id: "ruines",
    zone: "ruines",
    sea: { x: 17_920, y: 20_160 },
    u: 1700,
    v: 480,
    way: 45,
  },
  // au sud-ouest, passé le vieux galion
  {
    id: "epaves",
    zone: "epaves",
    sea: { x: 2500, y: 18_900 },
    u: 3190,
    v: 1180,
    way: 310,
  },
];
/**
 * La colonne de bulles de Coquilleville : elle remonte à la mer des épaves, mais aucun
 * remous n'y descend (le village reste caché) ; sur les cartes une fois trouvé
 */
export const VILLAGE_LIFT: DeepGate = {
  id: "village",
  zone: "village",
  sea: DEEP_GATES[3].sea,
  u: 3290,
  v: 2965,
  way: 290,
};
/** Tous les remous en mer : ceux du fond, puis ceux de la Grotte engloutie */
export const SEA_GATES: readonly DeepGate[] = [...DEEP_GATES, ...GROTTO_GATES];
/** Toutes les colonnes de bulles, au fond : par là, on remonte */
export const DEEP_LIFTS: readonly DeepGate[] = [
  ...DEEP_GATES,
  VILLAGE_LIFT,
  ...GROTTO_GATES,
];
/** Celles que montrent les cartes, d'après les zones vues */
export function shownLifts(zones: ReadonlySet<string>): readonly DeepGate[] {
  return DEEP_LIFTS.filter(
    ({ zone }) => (zone !== "village" && zone !== "boyau") || zones.has(zone)
  );
}
/** Le rayon des remous (px) : le kart plonge en passant dedans */
export const GATE_SEA_RADIUS = 34;
/** Le rayon d'une colonne de bulles au fond : elle remonte le kart */
export const GATE_RADIUS = 26;

/** Un trésor : un coffre à ouvrir en s'en approchant */
export interface DeepChest {
  id: string;
  u: number;
  v: number;
  /** Au-dessus du fond (posé sur un pont, une corniche) */
  up: number;
  turn: number;
  coins: number;
}

export const DEEP_CHESTS: readonly DeepChest[] = [
  { id: "corail-arche", u: 1010, v: 2840, up: 0, turn: 0.6, coins: 60 },
  { id: "corail-table", u: 520, v: 2330, up: 0, turn: 2.2, coins: 60 },
  { id: "algues-clairiere", u: 610, v: 890, up: 0, turn: 1, coins: 60 },
  { id: "ruines-autel", u: 1980, v: 505, up: 14, turn: 0, coins: 100 },
  { id: "ruines-puits", u: 2330, v: 640, up: 0, turn: 2.6, coins: 60 },
  { id: "epaves-galion", u: 2826, v: 1290, up: 0, turn: 0.9, coins: 100 },
  { id: "epaves-dune", u: 3180, v: 1640, up: 0, turn: 3.8, coins: 60 },
  { id: "fosse-baleine", u: 1860, v: 2650, up: 0, turn: 5, coins: 120 },
  { id: "village-place", u: 3240, v: 3010, up: 0, turn: 4, coins: 150 },
  ELBOW_CHEST,
];
export const CHEST_REACH = 20;

/** Une distance à une ligne brisée, et la part de sa longueur au point le plus proche */
export function toLine(
  line: readonly DeepSpot[],
  u: number,
  v: number
): { d: number; t: number } {
  let best = Infinity;
  let at = 0;
  let run = 0;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, ay] = line[k];
    const bx = line[k + 1][0] - ax;
    const by = line[k + 1][1] - ay;
    const long = Math.hypot(bx, by);
    const t = Math.max(
      0,
      Math.min(1, ((u - ax) * bx + (v - ay) * by) / (long * long))
    );
    const d = Math.hypot(u - ax - bx * t, v - ay - by * t);
    if (d < best) {
      best = d;
      at = run + t * long;
    }
    run += long;
  }
  return { d: best, t: at / run };
}

/** La distance au chemin le plus proche */
export function toPath(u: number, v: number): number {
  let best = Infinity;
  for (const path of DEEP_PATHS) {
    best = Math.min(best, toLine(path, u, v).d);
  }
  return best;
}

/** La zone où l'on est (la plus proche, à sa taille ; la fosse par son ellipse) */
export function deepZoneAt(u: number, v: number): DeepZone {
  if (trenchAt(u, v) < 1) {
    return deepZone("fosse");
  }
  const inPassage = toLine(PASSAGE, u, v).d < PASSAGE_HALF + 20;
  if (inPassage) {
    return deepZone("fosse");
  }
  let best = DEEP_ZONES[0];
  let least = Infinity;
  for (const zone of DEEP_ZONES) {
    const d = Math.hypot(u - zone.u, v - zone.v) / zone.r;
    if (zone.id !== "fosse" && d < least) {
      least = d;
      best = zone;
    }
  }
  return best;
}

/** Où l'on est de l'ellipse de la fosse : 0 en son milieu, 1 à son bord */
export function trenchAt(u: number, v: number): number {
  const zone = DEEP_ZONES[4];
  const du = u - zone.u;
  const dv = v - zone.v;
  const cos = Math.cos(TRENCH.turn);
  const sin = Math.sin(TRENCH.turn);
  return Math.hypot(
    (du * cos + dv * sin) / TRENCH.a,
    (dv * cos - du * sin) / TRENCH.b
  );
}

/** Le nom d'une zone, dans la langue montrée */
export function deepZoneName(zone: DeepZone, english: boolean): string {
  return english ? zone.nameEn : zone.name;
}

/**
 * Un point du grand fond (repère de l'île), vu de l'île : la mer au-dessus du passage le
 * plus proche, et sa zone ; null : le point est sur l'île. Un autre joueur en ligne au
 * fond envoie sa vraie place, hors de toute carte
 */
export function deepSeenFromIsland(
  x: number,
  y: number
): { x: number; y: number; zone: DeepZone } | null {
  const u = x - DEEP_ORIGIN.x;
  const v = y - DEEP_ORIGIN.y;
  if (u < 0 || v < 0 || u > DEEP_SIZE || v > DEEP_SIZE) {
    return null;
  }
  let near = DEEP_GATES[0];
  for (const gate of SEA_GATES) {
    if (
      Math.hypot(gate.u - u, gate.v - v) < Math.hypot(near.u - u, near.v - v)
    ) {
      near = gate;
    }
  }
  return { ...near.sea, zone: deepZoneAt(u, v) };
}
