import type { IslandDeck, IslandSurface } from "../hub-platforms";
import type { ClimbWall, Crag } from "../progression/climber";
import type { Updraft } from "../progression/glider";

/**
 * LE GRAND CANYON DES VENTS, au nord du canyon rouge : un canyon profond qu'on traverse
 * sous la voile, de colonne d'air en colonne d'air, et dont on remonte par des parois
 * marquées. tools/hub/wind_canyon.py creuse le relief (les mêmes nombres : ses paliers,
 * PADS et ROUNDS) ; ici, ce que le jeu y pose : courants, ponts, arches, aiguille, refuge,
 * parois, trésors. Pur : px de la carte, hauteurs en px au-dessus de la mer. La vue :
 * canyon-view.ts ; le tout essayé en 200cc sur la vraie île : canyon.spec.ts.
 *
 * Trois chemins : en roulant, de la bouche au cirque et retour (sans aucune capacité) ;
 * en planant, de courant en courant, jusqu'au refuge puis au cirque ; tout en haut, du
 * Grand Souffle à l'aiguille et son coffre.
 */

/** Le fond (à la bouche, au grand virage, au cirque), le plateau */
export const CANYON_FLOOR = 56;
export const CANYON_RIM = 270;
/** Le palier du refuge */
export const LEDGE = { x0: 21_692, y0: 11_770, x1: 21_812, y1: 12_084, z: 165 };
/** Où on le trouve : son grand virage ; où on y entre en roulant */
export const CANYON_PLACE = { x: 21_930, y: 11_880 };
export const CANYON_MOUTH = { x: 23_190, y: 10_862, way: 238 };

/** Du bas de la bouche au cirque : le milieu du fond */
export const CANYON_WAY: readonly (readonly [number, number])[] = [
  [23_190, 10_862],
  [22_990, 10_985],
  [22_700, 11_170],
  [22_400, 11_310],
  [22_110, 11_530],
  [21_930, 11_880],
  [22_060, 12_270],
  [22_360, 12_480],
  [22_600, 12_600],
];

/** Le sentier de la Table des Vents, de la route au belvédère */
export const TABLE_WAY: readonly (readonly [number, number])[] = [
  [24_010, 11_712],
  [23_880, 11_800],
  [23_700, 11_930],
  [23_520, 11_990],
  [23_340, 11_930],
  [23_190, 11_800],
  [23_040, 11_720],
  [22_880, 11_740],
  [22_700, 11_800],
];

/**
 * Ses courants, dans l'ordre de la traversée : on en quitte un sous le bord du canyon
 * (les ponts et les arches passent au-dessus), le dernier monte bien plus haut
 */
export const CANYON_DRAFTS: readonly Updraft[] = [
  {
    id: "canyon-porte",
    x: 22_620,
    y: 11_215,
    radius: 76,
    base: 59,
    top: 222,
  },
  {
    id: "canyon-coude",
    x: 22_130,
    y: 11_500,
    radius: 76,
    base: 55,
    top: 218,
  },
  {
    id: "canyon-refuge",
    x: 21_925,
    y: 11_900,
    radius: 84,
    base: 54,
    top: 238,
  },
  {
    id: "canyon-faucons",
    x: 22_110,
    y: 12_300,
    radius: 76,
    base: 54,
    top: 218,
  },
  {
    id: "canyon-grand-souffle",
    x: 22_520,
    y: 12_560,
    radius: 84,
    base: 57,
    top: 452,
    beacon: 640,
  },
];

/** Ses parois marquées : fond → refuge → plateau ; cirque → table */
/** Leur bande prend toute la face : rien, autour, qu'on ne puisse grimper */
export const CANYON_WALLS: readonly ClimbWall[] = [
  {
    id: "canyon-refuge",
    x: 21_829,
    y: 11_940,
    way: 270,
    base: 54,
    height: 111,
    width: 84,
    rock: 92,
    depth: 50,
    ledge: 39,
    look: "roche",
    stone: "ocre",
  },
  {
    id: "canyon-corniche",
    x: 21_707,
    y: 11_822,
    way: 270,
    base: 165,
    height: 105,
    width: 76,
    rock: 84,
    depth: 74,
    ledge: 27,
    look: "roche",
    stone: "ocre",
    treasure: { coins: 60, name: "La boîte à vent de Tante Bise" },
  },
  {
    id: "canyon-cirque",
    x: 22_640,
    y: 12_449,
    way: 180,
    base: 58,
    height: 212,
    width: 96,
    rock: 104,
    depth: 52,
    ledge: 19,
    look: "roche",
    stone: "ocre",
  },
];

/** L'aiguille du cirque : son pied, son fût ; son coffre tout en haut */
export const NEEDLE = {
  x: 22_716,
  y: 12_704,
  top: 356,
  r: 29,
  foot: { r: 42, top: 190 },
} as const;

/** La cabane du refuge, à demi au-dessus du vide (son milieu, ses côtés, son toit) */
export const CABIN = {
  x: 21_794,
  y: 12_046,
  wide: 60,
  deep: 58,
  tall: 34,
} as const;

/** Le Belvédère des Vents, au bout du sentier : son mât aux manches à air, vu de loin */
export const MAST = { x: 22_650, y: 11_816, tall: 92, r: 5 } as const;

/** Ce qui s'ajoute au sol, comme les rochers des parois */
export function canyonCrags(): Crag[] {
  const { x, y, r, top, foot } = NEEDLE;
  const [w, d] = [CABIN.wide / 2, CABIN.deep / 2];
  return [
    { kind: "round", x, y, r: foot.r, top: foot.top },
    { kind: "round", x, y, r, top },
    {
      kind: "round",
      x: MAST.x,
      y: MAST.y,
      r: MAST.r,
      top: CANYON_RIM + MAST.tall,
    },
    {
      kind: "mass",
      points: [
        [CABIN.x - w, CABIN.y - d],
        [CABIN.x + w, CABIN.y - d],
        [CABIN.x + w, CABIN.y + d],
        [CABIN.x - w, CABIN.y + d],
      ],
      top: LEDGE.z + CABIN.tall,
    },
  ];
}

// ---- Les ponts suspendus ----

type Spot = readonly [number, number];

/** D'un palier du bord à l'autre ; `sag` : ce qu'il pend au milieu */
const BRIDGES: readonly { id: string; from: Spot; to: Spot; sag: number }[] = [
  {
    id: "canyon-pont-porte",
    from: [22_482, 11_419],
    to: [22_318, 11_201],
    sag: 10,
  },
  {
    id: "canyon-pont-refuge",
    from: [22_129, 11_801],
    to: [21_847, 11_659],
    sag: 12,
  },
  {
    id: "canyon-pont-faucons",
    from: [22_439, 12_320],
    to: [22_241, 12_640],
    sag: 15,
  },
];
const BRIDGE_HALF = 20;
const BRIDGE_RIM = 6;
/** Ses portails : des poteaux plus loin que ses bords, plus hauts que lui */
const PORTAL_OUT = 5;
const PORTAL = 34;
const BRIDGE_STEP = 14;

/** Les tabliers posés par le jeu (hub-decks.ts les dessine, on les roule) */
export function canyonDecks(): IslandDeck[] {
  return BRIDGES.map(({ id, from, to, sag }) => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const cuts = Math.round(long / BRIDGE_STEP);
    const line = Array.from({ length: cuts + 1 }, (_, k) => {
      const t = k / cuts;
      return [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        CANYON_RIM + 0.3 - sag * (4 * t * (1 - t)) ** 2,
      ] as [number, number, number];
    });
    const [nx, ny] = [-(to[1] - from[1]) / long, (to[0] - from[0]) / long];
    const out = BRIDGE_HALF + BRIDGE_RIM + PORTAL_OUT;
    return {
      id,
      style: "suspended",
      half: BRIDGE_HALF,
      rim: BRIDGE_RIM,
      line,
      rails: [[0, cuts, 3]],
      piers: [from, to].map(([x, y]) => [
        x,
        y,
        CANYON_RIM + PORTAL,
        x - nx * out,
        y - ny * out,
        CANYON_RIM - 1,
        x + nx * out,
        y + ny * out,
        CANYON_RIM - 1,
      ]),
    };
  });
}

// ---- Les arches ----

/** Une arche de roche, son dos se roule : d'un bord à l'autre, bombée de `rise` */
export interface CanyonArch {
  id: string;
  from: Spot;
  to: Spot;
  rise: number;
  half: number;
  /** Où ses flancs touchent les parois (px sous son dos), son épaisseur au milieu */
  leg: number;
  thick: number;
}

export const CANYON_ARCHES: readonly CanyonArch[] = [
  {
    id: "porte",
    from: [23_016, 11_158],
    to: [22_834, 10_872],
    rise: 30,
    half: 21,
    leg: 118,
    thick: 26,
  },
  {
    id: "faucons",
    from: [22_206, 12_114],
    to: [21_792, 12_261],
    rise: 38,
    half: 19,
    leg: 126,
    thick: 24,
  },
];

/** Le dos d'une arche à `t` (0..1) de sa longueur */
export const archTop = (arch: CanyonArch, t: number) =>
  CANYON_RIM + 0.4 + arch.rise * Math.sin(Math.PI * t) ** 1.5;

/** Le dessous d'une arche à `t` : de ses pieds dans les parois à son milieu */
export const archUnder = (arch: CanyonArch, t: number) => {
  const mid = CANYON_RIM + arch.rise - arch.thick;
  const low = CANYON_RIM - arch.leg;
  return low + (mid - low) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
};

const ARCH_CELL = 6;

/** Le dos des arches, un sol de plus (hub-platforms.ts) */
export function canyonSurfaces(): IslandSurface[] {
  return CANYON_ARCHES.map((arch) => {
    const { from, to, half } = arch;
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [ux, uy] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    const x = Math.min(from[0], to[0]) - half - ARCH_CELL;
    const y = Math.min(from[1], to[1]) - half - ARCH_CELL;
    const span = (a: number, b: number) =>
      Math.ceil((Math.abs(a - b) + 2 * half + 2 * ARCH_CELL) / ARCH_CELL) + 1;
    const cols = span(from[0], to[0]);
    const rows = span(from[1], to[1]);
    return {
      x,
      y,
      cell: ARCH_CELL,
      cols,
      heights: Array.from({ length: cols * rows }, (_, k) => {
        const dx = x + (k % cols) * ARCH_CELL - from[0];
        const dy = y + Math.floor(k / cols) * ARCH_CELL - from[1];
        const t = (dx * ux + dy * uy) / long;
        const side = Math.abs(dx * uy - dy * ux);
        return side <= half && t >= 0 && t <= 1 ? archTop(arch, t) : null;
      }),
    };
  });
}

// ---- Les trésors ----

/** Le coffre de l'aiguille (climb.service.ts garde les trouvés) */
export const NEEDLE_CHEST = {
  id: "canyon-aiguille",
  name: "Le nid des faucons",
  coins: 200,
  x: NEEDLE.x + 12,
  y: NEEDLE.y + 12,
  z: NEEDLE.top,
  /** Il s'ouvre vers le Grand Souffle (deg, comme un kart) */
  way: 306,
} as const;
const CHEST_REACH = 15;

/** Le coffre de l'aiguille à portée du kart (null : non) */
export const canyonChestAt = (x: number, y: number, h: number) =>
  Math.abs(h - NEEDLE_CHEST.z) < 6 &&
  Math.hypot(x - NEEDLE_CHEST.x, y - NEEDLE_CHEST.y) < CHEST_REACH
    ? NEEDLE_CHEST
    : null;

/** Dans le canyon, sous son bord, ou sur son refuge : son nom à l'écran */
export function inCanyon(x: number, y: number, h: number): boolean {
  if (h > CANYON_RIM - 8) {
    return false;
  }
  for (let k = 1; k < CANYON_WAY.length; k++) {
    const [ax, ay] = CANYON_WAY[k - 1];
    const [bx, by] = CANYON_WAY[k];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.min(
      1,
      Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))
    );
    if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < 200) {
      return true;
    }
  }
  return false;
}
