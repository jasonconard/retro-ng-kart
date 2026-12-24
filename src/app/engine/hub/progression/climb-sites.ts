import type { ClimbLook, ClimbStone, ClimbWall, Crag } from "./climber";

/**
 * LES LIEUX QU'ON N'ATTEINT QU'EN GRIMPANT (climber.ts) : l'Ermitage des Cimes et ses
 * quatre parois dans la montagne, un jardin sur une falaise de lierre, une grotte de
 * glace, une corniche peinte. De simples données : ce qui se conduit (`massifs`), ce qui
 * arrête le kart (`solids`), les parois et leurs trésors. Le sol (CragGround), le dessin
 * (climb-site-models.ts) et les essais (climb-sites.spec.ts) lisent les mêmes nombres.
 *
 * Le repère d'un lieu : son origine au pied de sa première paroi, `x` vers la DROITE de
 * qui la regarde, `y` vers l'intérieur du rocher, `z` au-dessus de `base` (px). Un massif
 * est convexe ; sa face, sous une paroi, est à BACK px derrière elle (la bande marquée
 * dépasse du rocher : on la voit).
 */

export type Spot = readonly [number, number];

export interface Massif {
  /** Son contour vu de dessus, dans le sens inverse des aiguilles (x à droite, y au fond) */
  points: readonly Spot[];
  /** De ce niveau (0 : il s'enfonce dans le sol) à son dessus plat */
  from: number;
  top: number;
  /** Sa pierre, son dessus */
  look: ClimbLook;
  stone?: ClimbStone;
  /** Une pointe au-dessus (px, dessinée seulement) : un éperon, on n'y roule pas */
  peak?: number;
}

/** Ce qui arrête un kart sur un replat : un disque ou un contour, jusqu'à `top` */
export type SiteSolid =
  | { x: number; y: number; r: number; top: number }
  | { points: readonly Spot[]; top: number };

export interface SiteWall {
  id: string;
  /** Le milieu de son pied ; son sens : 0 vers le fond, 90 vers la gauche, −90 la droite */
  x: number;
  y: number;
  turn: number;
  from: number;
  height: number;
  width: number;
  look: ClimbLook;
  stone?: ClimbStone;
  /** `x`, `y` : dans le repère du lieu */
  treasure?: { coins: number; name: string; x: number; y: number };
}

export type ClimbSiteId = "ermitage" | "jardin" | "grotte" | "fresques";

export interface ClimbSite {
  id: ClimbSiteId;
  /** La découverte du carnet (carnet-catalog.ts) */
  place: string;
  x: number;
  y: number;
  /** Le cap d'un kart qui va droit dans la première paroi */
  way: number;
  base: number;
  /** Tout le lieu tient dans ce cercle (px, autour de `middle`) */
  middle: Spot;
  reach: number;
  massifs: readonly Massif[];
  solids: readonly SiteSolid[];
  walls: readonly SiteWall[];
  /** Où l'on est arrivé : là où `hubDebug.cimes` pose le kart, son sens */
  summit: { x: number; y: number; z: number; turn: number };
}

export const BACK = 3;
/** Le rocher d'une paroi : plus large qu'elle, assez profond pour la tenir */
const SHOULDER = 36;
const DEPTH = 50;

/** Le symétrique d'un contour (x → −x) */
const mirrored = (points: readonly Spot[]): Spot[] =>
  points.map(([x, y]) => [-x, y]);

const box = (x0: number, y0: number, x1: number, y1: number): Spot[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

// ---- L'Ermitage des Cimes (les montagnes) ----

/** Ses replats : le dessus de chacun (px au-dessus du pied) */
export const TERRACES = [150, 290, 420, 560] as const;
const [T1, T2, T3, T4] = TERRACES;

/** Le refuge, tout en haut : son contour ; la tente du camp */
export const REFUGE = { x: 6, y: 545, wide: 96, deep: 48, tall: 34 } as const;
export const TENT = { x: -78, y: 168, wide: 40, deep: 34, tall: 20 } as const;
export const CAMPFIRE = { x: -14, y: 196 } as const;
export const BELL = { x: 74, y: 398 } as const;

/** Un éperon de roche contre la montagne : du sol jusqu'à `top`, puis sa pointe */
function spur(
  x: number,
  y: number,
  r: number,
  top: number,
  peak: number
): Massif {
  const points = [0, 1, 2, 3, 4, 5, 6].map((k): Spot => {
    const a = (k / 7) * Math.PI * 2 + x;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
  return { points, from: 0, top, look: "roche", stone: "neige", peak };
}

const ERMITAGE: ClimbSite = {
  id: "ermitage",
  place: "ermitage-cimes",
  x: 17_864,
  y: 7684,
  way: 180,
  base: 345,
  middle: [14, 305],
  reach: 430,
  massifs: [
    {
      points: [
        [-165, BACK],
        [145, BACK],
        [262, 78],
        [290, 220],
        [275, 475],
        [187, 600],
        [-130, 616],
        [-240, 515],
        [-262, 200],
        [-215, 60],
      ],
      from: 0,
      top: T1,
      look: "roche",
      stone: "neige",
    },
    {
      points: [
        [-165, 118],
        [100, 118],
        [163, 190],
        [163, 365],
        [128, 545],
        [45, 600],
        [-120, 603],
        [-228, 505],
        [-243, 215],
        [-225, 165],
      ],
      from: T1,
      top: T2,
      look: "roche",
      stone: "neige",
    },
    {
      points: [
        [-215, 303],
        [66, 303],
        [118, 365],
        [105, 540],
        [38, 592],
        [-116, 594],
        [-212, 500],
      ],
      from: T2,
      top: T3,
      look: "roche",
      stone: "neige",
    },
    {
      points: [
        [-85, 375],
        [-20, 325],
        [62, 325],
        [100, 375],
        [92, 535],
        [32, 580],
        [-50, 582],
        [-85, 540],
      ],
      from: T3,
      top: T4,
      look: "roche",
      stone: "neige",
    },
    // (des éperons, loin du chemin : une montagne, pas un gâteau)
    spur(-226, 330, 44, 250, 80),
    spur(214, 520, 50, 260, 95),
    spur(126, 470, 36, 385, 75),
    spur(98, 352, 25, 470, 65),
    spur(-206, 492, 33, 455, 80),
    spur(-32, 604, 34, 590, 105),
  ],
  solids: [
    // (le refuge ; la cloche ; les deux lanternes de la terrasse)
    {
      points: box(
        REFUGE.x - REFUGE.wide / 2,
        REFUGE.y - REFUGE.deep / 2,
        REFUGE.x + REFUGE.wide / 2,
        REFUGE.y + REFUGE.deep / 2
      ),
      top: T4 + REFUGE.tall,
    },
    { ...BELL, r: 9, top: T4 + 30 },
    { x: -34, y: 352, r: 4, top: T4 + 16 },
    { x: 58, y: 346, r: 4, top: T4 + 16 },
    // (le camp : la tente, le feu, les caisses)
    {
      points: box(
        TENT.x - TENT.wide / 2,
        TENT.y - TENT.deep / 2,
        TENT.x + TENT.wide / 2,
        TENT.y + TENT.deep / 2
      ),
      top: T2 + TENT.tall,
    },
    { ...CAMPFIRE, r: 6, top: T2 + 6 },
    { x: -112, y: 206, r: 7, top: T2 + 10 },
    // (les sapins des replats)
    ...ermitagePines().map(({ x, y, z, size }) => ({
      x,
      y,
      r: 3.4,
      top: z + 40 * size,
    })),
  ],
  walls: [
    {
      id: "ermitage-1",
      x: 0,
      y: 0,
      turn: 0,
      from: 0,
      height: T1,
      width: 64,
      look: "roche",
      stone: "neige",
    },
    {
      id: "ermitage-2",
      x: 163 + BACK,
      y: 278,
      turn: 90,
      from: T1,
      height: T2 - T1,
      width: 56,
      look: "glace",
      stone: "neige",
      treasure: { coins: 60, name: "La réserve du campement", x: -150, y: 262 },
    },
    {
      id: "ermitage-3",
      x: -155,
      y: 300,
      turn: 0,
      from: T2,
      height: T3 - T2,
      width: 56,
      look: "roche",
      stone: "neige",
    },
    {
      id: "ermitage-4",
      x: -85 - BACK,
      y: 455,
      turn: -90,
      from: T3,
      height: T4 - T3,
      width: 56,
      look: "glace",
      stone: "neige",
      treasure: { coins: 200, name: "Le coffre des Cimes", x: 74, y: 478 },
    },
  ],
  summit: { x: 0, y: 470, z: T4, turn: 180 },
};

/** Les sapins enneigés de l'Ermitage : où, sur quel replat, leur taille */
export function ermitagePines() {
  return [
    { x: -150, y: 52, z: 150, size: 1 },
    { x: -190, y: 92, z: 150, size: 0.8 },
    { x: -122, y: 34, z: 150, size: 0.7 },
    { x: 246, y: 442, z: 150, size: 1 },
    { x: 214, y: 500, z: 150, size: 0.8 },
    { x: 262, y: 130, z: 150, size: 0.75 },
    { x: -214, y: 196, z: 290, size: 0.85 },
    { x: 92, y: 142, z: 290, size: 0.8 },
    { x: -196, y: 330, z: 420, size: 0.7 },
    { x: 80, y: 520, z: 560, size: 0.6 },
  ] as const;
}

// ---- Le Jardin suspendu (les collines sakura) ----

const GARDEN = 115;
/** Le grand cerisier, la mare */
export const CHERRY = { x: -46, y: 142, r: 8 } as const;
export const POND = { x: 46, y: 116, r: 25 } as const;
const RIM_SIDE: Spot[] = [
  [-134, 62],
  [-106, 68],
  [-109, 160],
  [-138, 164],
];
const RIM_BACK: Spot[] = [
  [-137, 165],
  [-109, 160],
  [-76, 200],
  [-94, 226],
];

const JARDIN: ClimbSite = {
  id: "jardin",
  place: "jardin-suspendu",
  x: 4148,
  y: 7112,
  way: 270,
  base: 57,
  middle: [0, 115],
  reach: 190,
  massifs: [
    {
      points: [
        [-95, BACK],
        [95, BACK],
        [135, 60],
        [140, 165],
        [95, 228],
        [-95, 228],
        [-140, 165],
        [-135, 60],
      ],
      from: 0,
      top: GARDEN,
      look: "lierre",
    },
    // (la couronne de rochers qui le cache)
    ...[RIM_SIDE, mirrored(RIM_SIDE), RIM_BACK, mirrored(RIM_BACK)].map(
      (points, k) => ({
        points,
        from: GARDEN,
        top: GARDEN + (k < 2 ? 30 : 40),
        look: "lierre" as const,
      })
    ),
    {
      points: [
        [-76, 200],
        [76, 200],
        [94, 226],
        [-94, 226],
      ],
      from: GARDEN,
      top: GARDEN + 48,
      look: "lierre",
    },
  ],
  solids: [
    { ...CHERRY, top: GARDEN + 60 },
    { x: 88, y: 62, r: 4, top: GARDEN + 14 },
    { x: -88, y: 62, r: 4, top: GARDEN + 14 },
  ],
  walls: [
    {
      id: "jardin-lierre",
      x: 0,
      y: 0,
      turn: 0,
      from: 0,
      height: GARDEN,
      width: 62,
      look: "lierre",
      treasure: { coins: 100, name: "Le pot de Mamie Liseron", x: -84, y: 164 },
    },
  ],
  summit: { x: 0, y: 40, z: GARDEN, turn: 0 },
};

// ---- La Grotte Bleue (la toundra) ----

const CAVE = 130;
/** Le haut de ses murs, le haut de sa voûte (au-dessus du replat) */
export const CAVE_WALL = 34;
export const CAVE_VAULT = 58;
export const CAVE_SIDE: Spot[] = [
  [-94, 86],
  [-62, 84],
  [-60, 172],
  [-92, 174],
];
const CAVE_LIP: Spot[] = [
  [-66, 80],
  [-27, 78],
  [-30, 93],
  [-62, 96],
];
export const CAVE_CRYSTALS = [
  { x: -55, y: 102, size: 0.8 },
  { x: -44, y: 156, size: 1.15 },
  { x: 55, y: 102, size: 0.9 },
  { x: 48, y: 150, size: 1.2 },
  { x: -88, y: 40, size: 1 },
  { x: 92, y: 46, size: 0.9 },
] as const;

/** La charrette du glacier */
export const ICE_CART = { x: 26, y: 134 } as const;

const GROTTE: ClimbSite = {
  id: "grotte",
  place: "grotte-bleue",
  x: 14_388,
  y: 4720,
  way: 0,
  base: 228,
  middle: [0, 108],
  reach: 185,
  massifs: [
    {
      points: [
        [-90, BACK],
        [85, BACK],
        [118, 50],
        [122, 165],
        [85, 214],
        [-85, 214],
        [-120, 165],
        [-116, 50],
      ],
      from: 0,
      top: CAVE,
      look: "glace",
    },
    ...[CAVE_SIDE, mirrored(CAVE_SIDE), CAVE_LIP, mirrored(CAVE_LIP)].map(
      (points) => ({
        points,
        from: CAVE,
        top: CAVE + CAVE_WALL,
        look: "glace" as const,
      })
    ),
    {
      points: [
        [-92, 170],
        [92, 170],
        [70, 206],
        [-70, 206],
      ],
      from: CAVE,
      top: CAVE + CAVE_WALL,
      look: "glace",
    },
  ],
  solids: [
    ...CAVE_CRYSTALS.map(({ x, y, size }) => ({
      x,
      y,
      r: 6 * size,
      top: CAVE + 20 * size,
    })),
    { ...ICE_CART, r: 8, top: CAVE + 14 },
  ],
  walls: [
    {
      id: "grotte-glace",
      x: 0,
      y: 0,
      turn: 0,
      from: 0,
      height: CAVE,
      width: 58,
      look: "glace",
      treasure: { coins: 100, name: "Le trésor congelé", x: 4, y: 156 },
    },
  ],
  summit: { x: 0, y: 40, z: CAVE, turn: 0 },
};

// ---- La Corniche des Premiers Pilotes (le canyon rouge) ----

const LEDGE = 105;
/** La face peinte : à cette distance du pied, large de tant de part et d'autre */
export const FRESCO = { y: 84, half: 166, tall: 66 } as const;

const FRESQUES: ClimbSite = {
  id: "fresques",
  place: "corniche-pilotes",
  x: 21_876,
  y: 14_892,
  way: 0,
  base: 97,
  middle: [0, 78],
  reach: 215,
  massifs: [
    {
      points: [
        [-165, BACK],
        [165, BACK],
        [190, 30],
        [180, 150],
        [-180, 150],
        [-190, 30],
      ],
      from: 0,
      top: LEDGE,
      look: "roche",
      stone: "ocre",
    },
    {
      points: [
        [-172, FRESCO.y],
        [172, FRESCO.y],
        [160, 148],
        [-160, 148],
      ],
      from: LEDGE,
      top: LEDGE + FRESCO.tall,
      look: "roche",
      stone: "ocre",
    },
  ],
  solids: [
    // (l'échafaudage du professeur)
    { points: box(56, 70, 94, FRESCO.y), top: LEDGE + 26 },
  ],
  walls: [
    {
      id: "fresques-roche",
      x: -108,
      y: 0,
      turn: 0,
      from: 0,
      height: LEDGE,
      width: 58,
      look: "roche",
      stone: "ocre",
      treasure: { coins: 100, name: "Le premier volant", x: 158, y: 58 },
    },
  ],
  summit: { x: -108, y: 30, z: LEDGE, turn: -90 },
};

export const CLIMB_SITES: readonly ClimbSite[] = [
  ERMITAGE,
  JARDIN,
  GROTTE,
  FRESQUES,
];

export const climbSite = (id: ClimbSiteId): ClimbSite =>
  CLIMB_SITES.find((site) => site.id === id)!;

/** Un point du lieu sur la carte */
export function onMap(site: ClimbSite, x: number, y: number) {
  const a = (site.way * Math.PI) / 180;
  const [sin, cos] = [Math.sin(a), Math.cos(a)];
  return { x: site.x - cos * x + sin * y, y: site.y + sin * x + cos * y };
}

/** Et retour : un point de la carte dans le repère du lieu */
export function onSite(site: ClimbSite, x: number, y: number) {
  const a = (site.way * Math.PI) / 180;
  const [sin, cos] = [Math.sin(a), Math.cos(a)];
  const [dx, dy] = [x - site.x, y - site.y];
  return { x: dy * sin - dx * cos, y: dx * sin + dy * cos };
}

const spun = (degrees: number) => ((degrees % 360) + 360) % 360;

/** Un sens du lieu (0 : vers le fond) en cap de la carte */
export const wayOf = (site: ClimbSite, turn: number) => spun(site.way + turn);

/** Les parois d'un lieu, sur la carte (CLIMB_WALLS, climb-places.ts) */
export function siteWalls(site: ClimbSite): ClimbWall[] {
  const middle = onMap(site, ...site.middle);
  return site.walls.map((one) => {
    const foot = onMap(site, one.x, one.y);
    const wall: ClimbWall = {
      id: one.id,
      ...foot,
      way: wayOf(site, one.turn),
      base: site.base + one.from,
      height: one.height,
      width: one.width,
      rock: one.width + SHOULDER,
      depth: DEPTH,
      look: one.look,
      hold: { ...middle, reach: site.reach },
    };
    if (one.stone) {
      wall.stone = one.stone;
    }
    if (one.treasure) {
      const { coins, name, x, y } = one.treasure;
      const at = onMap(site, x, y);
      const a = (wall.way * Math.PI) / 180;
      const [dx, dy] = [at.x - foot.x, at.y - foot.y];
      wall.treasure = {
        coins,
        name,
        // (à gauche du pied, au-delà : climber.ts wallPoint)
        at: [
          dx * Math.cos(a) - dy * Math.sin(a),
          dx * Math.sin(a) + dy * Math.cos(a),
        ],
      };
    }
    return wall;
  });
}

/** Le sol d'un lieu : ses replats, et ce qui arrête dessus (ses parois sont à part) */
export function siteCrags(site: ClimbSite): Crag[] {
  const mass = (points: readonly Spot[], top: number): Crag => ({
    kind: "mass",
    points: points.map(([x, y]): [number, number] => {
      const at = onMap(site, x, y);
      return [at.x, at.y];
    }),
    top: site.base + top,
  });
  return [
    ...site.massifs.map((one) =>
      mass(one.points, one.top + (one.peak ?? 0) / 2)
    ),
    ...site.solids.map((one): Crag => {
      if ("points" in one) {
        return mass(one.points, one.top);
      }
      const { x, y } = onMap(site, one.x, one.y);
      return { kind: "round", x, y, r: one.r, top: site.base + one.top };
    }),
  ];
}
