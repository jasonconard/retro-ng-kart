import type { Clearing } from "../boss/mushroom-glade";
import type { Crag, FrostRun } from "./climber";

/**
 * Les LANGUES DE GLACE de la grande île (les pneus à crampons, studs.ts) : des pentes
 * gelées, raides, balisées de bleu, qui coupent court dans les montagnes. Tout le monde
 * les descend en glissade ; il faut des crampons pour les monter : sans eux on glisse
 * jusqu'en bas, jamais coincé. De simples données (px de la carte, hauteurs en px) : une
 * ligne de plus ici suffit, le reste suit (sol : climber.ts `Crag` ; conduite : studs.ts ;
 * dessin : frost-runs-view.ts ; décors ôtés dessous : mushroom-glade.ts).
 *
 * `points` : le milieu de la langue, du bas vers le haut ; ses bouts posés sur le sol de
 * l'île, le reste au moins aussi haut que lui (frost-runs.spec.ts le vérifie).
 */
export const FROST_RUNS: readonly FrostRun[] = [
  // (de la route de la patinoire à celle du col : un grand virage de moins)
  {
    id: "langue-glacier",
    name: "La Langue du glacier",
    half: 17,
    points: [
      [17_780, 5580, 373.1],
      [17_803, 5561, 388.3],
      [17_826, 5541, 401.4],
      [17_849, 5522, 415],
      [17_871, 5503, 428.8],
      [17_894, 5484, 437.8],
      [17_917, 5464, 439.9],
      [17_940, 5445, 442.8],
      [17_963, 5426, 449.5],
      [17_986, 5406, 461.4],
      [18_009, 5387, 477.5],
      [18_031, 5368, 495.9],
      [18_054, 5349, 512.4],
      [18_077, 5329, 518.2],
      [18_100, 5310, 515.9],
    ],
  },
  // (de la route du col au sentier de l'Ermitage des Nuées, sans ses lacets)
  {
    id: "coulee-ermitage",
    name: "La Coulée de l'Ermitage",
    half: 17,
    points: [
      [17_560, 5040, 362.9],
      [17_569, 5012, 370],
      [17_579, 4984, 374.3],
      [17_588, 4955, 383],
      [17_598, 4927, 396.4],
      [17_607, 4899, 412.1],
      [17_616, 4871, 426.8],
      [17_626, 4842, 435],
      [17_635, 4814, 442.4],
      [17_645, 4786, 453.1],
      [17_654, 4758, 467],
      [17_664, 4729, 481.6],
      [17_673, 4701, 496.7],
      [17_682, 4673, 512.3],
      [17_692, 4645, 526],
      [17_701, 4616, 536.4],
      [17_711, 4588, 547.4],
      [17_720, 4560, 551.3],
    ],
  },
  // (dans la toundra, près du sentier du Colosse : une table de glace et son coffre)
  {
    id: "table-givre",
    name: "La Table de givre",
    half: 15,
    foot: 100,
    points: [
      [12_985, 5215, 115.6],
      [12_957, 5180, 139],
      [12_928, 5145, 163],
      [12_900, 5110, 186],
    ],
  },
  // (de l'autre côté du cercle de pierres : la table de l'Œuf d'aurore, treasures/)
  {
    id: "table-aurore",
    name: "La Table de l'aurore",
    half: 15,
    foot: 118,
    points: [
      [13_386, 5234, 122.8],
      [13_417, 5203, 150],
      [13_449, 5171, 178],
      [13_480, 5140, 205.7],
    ],
  },
];

/** Ce qu'on trouve en haut d'une langue, une fois (climb.service.ts le garde) */
export interface FrostTreasure {
  id: string;
  name: string;
  coins: number;
  x: number;
  y: number;
  z: number;
  /** Le coffre regarde de ce côté (deg, comme un kart) */
  way: number;
}

export const FROST_TREASURES: readonly FrostTreasure[] = [
  {
    id: "coffre-givre",
    name: "Le coffre pris dans la glace",
    coins: 100,
    x: 12_868,
    y: 5071,
    z: 186,
    way: 39,
  },
];
export const FROST_CHEST_REACH = 14;

export interface FrostTable {
  x: number;
  y: number;
  r: number;
  top: number;
  foot: number;
}
/** Le dessus de la table de givre : on en repart par la langue, ou en sautant */
export const FROST_TABLE: FrostTable = {
  x: 12_878,
  y: 5083,
  r: 36,
  top: 186,
  foot: 105,
};
export const FROST_TABLES: readonly FrostTable[] = [
  FROST_TABLE,
  { x: 13_500, y: 5120, r: 36, top: 205.7, foot: 128 },
];

/** Leur sol, posé sur l'île (KartClimb.crags) */
export function frostCrags(): Crag[] {
  return [
    ...FROST_RUNS.map((run): Crag => ({ kind: "run", run })),
    ...FROST_TABLES.map(({ x, y, r, top }): Crag => ({
      kind: "round",
      x,
      y,
      r,
      top,
    })),
  ];
}

/** Rien ne pousse dessous, ni juste au bord */
export const FROST_CLEARINGS: readonly Clearing[] = [
  ...FROST_RUNS.flatMap(({ points, half }) =>
    points.map(([x, y]) => ({ x, y, r: half + 13 }))
  ),
  ...FROST_TABLES.map(({ x, y, r }) => ({ x, y, r: r + 12 })),
];

/** Le trésor à portée du kart (null : aucun) */
export function frostTreasureAt(
  x: number,
  y: number,
  h: number
): FrostTreasure | null {
  for (const one of FROST_TREASURES) {
    if (
      Math.abs(h - one.z) < 6 &&
      Math.hypot(x - one.x, y - one.y) < FROST_CHEST_REACH
    ) {
      return one;
    }
  }
  return null;
}
