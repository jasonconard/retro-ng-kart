import type { Bar, Post } from "../eastcoast/solids";

/**
 * La salle de bal de la Soirée de Gala (l'aile ouest du palais) : ses mesures, la piste
 * qui la traverse, ce qui arrête le kart. Repère du domaine (tools/hub/gala_palace.py) :
 * u vers l'est, v vers le sud, px de la carte depuis son coin nord-ouest. Pur.
 */

export type Spot = readonly [number, number];

/** Le coin nord-ouest du domaine sur la carte, la hauteur de son sol */
export const DOMAIN = { x: 8900, y: 13_960, floor: 67 } as const;
/** Les murs de l'aile (leur milieu), la moitié de leur épaisseur */
export const WING = { u0: 0, u1: 480, v0: 900, v1: 1320, wall: 3 } as const;
export const MIDDLE: Spot = [240, 1110];
/** Une travée de façade */
export const BAY = 60;
/** Une porte : la moitié de son passage, la naissance et le haut de son arc */
export const DOOR = { half: 25.5, spring: 26, top: 39 } as const;
/** Leur milieu : au nord (u), à l'est (v) */
export const DOORS = { north: 240, east: 1200 } as const;
/** Les hauteurs (au-dessus du sol) : la galerie, la corniche, le plafond, la verrière */
export const TALL = {
  under: 39,
  gallery: 42,
  eave: 60,
  ceiling: 78,
  roof: 84,
  glass: 90,
  vault: 122,
} as const;
/** La verrière (u0, u1, v0, v1) */
export const GLASS = [132, 408, 996, 1184] as const;
/** La galerie : sa profondeur contre un mur, la ligne de ses colonnes */
export const GALLERY = 24;

/** La piste : la moitié de sa largeur ; son filet doré */
export const TRACK = { half: 40, gilt: 3 } as const;

const arc = (
  [u, v]: Spot,
  r: number,
  from: number,
  to: number,
  parts = 14
): Spot[] =>
  Array.from({ length: parts + 1 }, (_, k) => {
    const a = from + ((to - from) * k) / parts;
    return [u + Math.cos(a) * r, v + Math.sin(a) * r];
  });
/** L'axe de la piste dans l'aile, dans le sens de la course (gala_palace.py TRACK) */
export const AXIS: readonly Spot[] = [
  [240, 870],
  ...arc([175, 925], 65, 0, Math.PI / 2),
  ...arc([170, 1060], 70, -Math.PI / 2, -Math.PI),
  ...arc([180, 1120], 80, Math.PI, Math.PI / 2),
  [510, 1200],
];

/** La distance à l'axe de la piste (px) */
export function offTrack(u: number, v: number): number {
  let best = Infinity;
  for (let k = 1; k < AXIS.length; k++) {
    const [a, b] = [AXIS[k - 1], AXIS[k]];
    const [du, dv] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(
      1,
      Math.max(0, ((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv))
    );
    best = Math.min(best, Math.hypot(u - a[0] - du * t, v - a[1] - dv * t));
  }
  return best;
}

/** L'axe décalé de `off` px (à gauche du sens de la course : vers la piste de danse) */
export function beside(off: number): Spot[] {
  return AXIS.map((p, k) => {
    const a = AXIS[Math.max(0, k - 1)];
    const b = AXIS[Math.min(AXIS.length - 1, k + 1)];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [
      p[0] + ((b[1] - a[1]) / long) * off,
      p[1] - ((b[0] - a[0]) / long) * off,
    ];
  });
}

/** Un garde-corps doré à cette distance de l'axe */
const RAIL = TRACK.half + 6;
const keep = (line: readonly Spot[], ok: (p: Spot) => boolean) =>
  line.filter((p) => ok(p));
/** L'entrée de la piste de danse, face au grand escalier (v) */
export const GAP = [1062, 1118] as const;
/**
 * Les garde-corps : autour de la piste de danse (une seule entrée : aucun raccourci), à
 * l'extérieur des deux virages, le long du buffet (deux passages)
 */
export const RAILS: readonly (readonly Spot[])[] = [
  [
    [240 + RAIL, 912],
    ...keep(beside(RAIL), ([, v]) => v > 912 && v < GAP[0] - 2),
    [100 + RAIL, GAP[0]],
  ],
  [
    [100 + RAIL, GAP[1]],
    ...keep(beside(RAIL), ([u, v]) => v > GAP[1] + 2 && u < 440),
    [462, 1200 - RAIL],
  ],
  [
    [240 - RAIL, 926],
    ...keep(beside(-RAIL), ([u, v]) => v > 928 && v < 990 && u > 74),
  ],
  [...keep(beside(-RAIL), ([u, v]) => v > 1182 && u < 170), [196, 1200 + RAIL]],
  [
    [244, 1200 + RAIL],
    [382, 1200 + RAIL],
  ],
  [
    [430, 1200 + RAIL],
    [456, 1200 + RAIL],
  ],
];

/** Les colonnes de la galerie, sauf devant les portes et l'escalier */
export const COLUMNS: readonly Spot[] = [
  ...[GALLERY, 60, 120, 180, 300, 360, 420, 480 - GALLERY].map((u): Spot => [
    u,
    WING.v0 + GALLERY,
  ]),
  ...[GALLERY, 60, 120, 180, 240, 300, 360, 420, 480 - GALLERY].map(
    (u): Spot => [u, WING.v1 - GALLERY]
  ),
  ...[970, 1030, 1090, 1146, 1254].map((v): Spot => [480 - GALLERY, v]),
  ...[962, 1238].map((v): Spot => [GALLERY, v]),
];

/** Le grand escalier contre le mur ouest : ses deux volées montent vers le palier */
export const STAIR = {
  /** Du mur au bord des marches ; l'évasement du pied */
  u: [GALLERY - 2, 47],
  flare: 6,
  /** Les pieds des volées, le palier entre elles */
  feet: [1004, 1196],
  landing: [1072, 1128],
  steps: 14,
} as const;

/** Le bord des marches à la part `t` d'une volée (0 : le pied) */
export const stairEdge = (t: number) => STAIR.u[1] + STAIR.flare * (1 - t) ** 2;
/** L'escalier au sol, du mur au mur : le pied nord, le flanc, le pied sud */
const STAIR_FOOT: readonly Spot[] = [
  [WING.u0 + WING.wall, STAIR.feet[0]],
  ...[0, 0.25, 0.5, 1].map((t): Spot => [
    stairEdge(t) - 0.6,
    STAIR.feet[0] + (STAIR.landing[0] - STAIR.feet[0]) * t,
  ]),
  ...[1, 0.5, 0.25, 0].map((t): Spot => [
    stairEdge(t) - 0.6,
    STAIR.feet[1] + (STAIR.landing[1] - STAIR.feet[1]) * t,
  ]),
  [WING.u0 + WING.wall, STAIR.feet[1]],
];
/** Les côtés d'une ligne, deux points à la fois */
const outline = (line: readonly Spot[]) =>
  line.slice(1).map((b, k) => [line[k], b] as const);

/** L'estrade de l'orchestre, à gauche en entrant */
export const STAGE = { u: 396, v: 962, r: 42, high: 4 } as const;
/** La valse : son centre, les demi-axes de sa ronde, ses couples */
export const WALTZ = { u: 306, v: 1090, a: 82, b: 34, couples: 9 } as const;
/** La rosace au milieu de la piste de danse */
export const ROSE = { u: 306, v: 1090, r: 46 } as const;

/** Les tables du buffet : leur milieu, dans leur longueur vers l'est */
export const BUFFETS: readonly Spot[] = [
  [150, 1284],
  [330, 1284],
];
/** La pyramide de coupes, dans le coin nord-ouest */
export const PYRAMID: Spot = [62, 946];

export interface Guest {
  u: number;
  v: number;
  /** Vers où il regarde (0 : l'est, un quart de tour : le sud) */
  way: number;
  lady: boolean;
}
/** Des groupes qui bavardent : leur milieu, combien */
const GROUPS: readonly (readonly [number, number, number])[] = [
  [40, 926, 2],
  [90, 928, 3],
  [214, 1272, 3],
  [262, 1268, 2],
  [404, 1276, 3],
  [90, 1276, 3],
  [40, 1266, 2],
  [444, 1024, 3],
  [440, 1072, 2],
  [438, 1118, 3],
  [316, 1006, 2],
  [186, 1046, 2],
];
/** Des groupes tournés vers leur milieu */
export const gather = (
  groups: readonly (readonly [number, number, number])[]
): Guest[] =>
  groups.flatMap(([u, v, count], n) =>
    Array.from({ length: count }, (_, k): Guest => {
      const a = (k / count) * Math.PI * 2 + n * 1.7;
      return {
        u: u + Math.cos(a) * 5.5,
        v: v + Math.sin(a) * 5.5,
        way: a + Math.PI,
        lady: (n + k) % 2 === 0,
      };
    })
  );
export const GUESTS: readonly Guest[] = gather(GROUPS);
/** Ceux du balcon, accoudés */
export const LEANING: readonly Guest[] = [
  ...[44, 92, 148, 226, 254, 330, 384, 436].map((u, k): Guest => ({
    u,
    v: WING.v0 + GALLERY - 4,
    way: Math.PI / 2,
    lady: k % 3 !== 1,
  })),
  ...[70, 104, 168, 212, 276, 318, 372, 426].map((u, k): Guest => ({
    u,
    v: WING.v1 - GALLERY + 4,
    way: -Math.PI / 2,
    lady: k % 3 === 1,
  })),
  ...[986, 1006, 1056, 1112, 1186, 1212].map((v, k): Guest => ({
    u: 480 - GALLERY + 4,
    v,
    way: Math.PI,
    lady: k % 2 === 0,
  })),
];

/** Les plantes en caisse, dans les coins (leur graine) */
export const PLANTS = [
  [15, 978, 1],
  [15, 1222, 2],
  [15, 1306, 3],
  [464, 1306, 4],
  [286, 1306, 5],
  [466, 990, 6],
] as const;

/** Où sont les lustres (u, v, le bas de leur couronne, leur rayon) */
export const CHANDELIERS: readonly (readonly [
  number,
  number,
  number,
  number,
])[] = [
  [WALTZ.u, WALTZ.v, 62, 17],
  [100, 1100, 56, 10],
  [150, 962, 56, 10],
  [240, 932, 56, 8],
  [396, 956, 58, 10],
  [170, 1212, 56, 10],
  [310, 1222, 56, 10],
  [432, 1200, 56, 9],
];

const TOP = DOMAIN.floor + TALL.eave;
/** Un mur : son axe d'un bout à l'autre, une porte laissée ouverte en `door` */
export function wallBars(a: Spot, b: Spot, door?: number): Bar[] {
  // (épais : un kart lancé ne le traverse pas)
  const half = 4.5;
  const bar = (p: Spot, q: Spot): Bar => ({ a: p, b: q, half, over: TOP });
  if (door === undefined) {
    return [bar(a, b)];
  }
  const jamb = DOOR.half + half;
  return a[1] === b[1]
    ? [bar(a, [door - jamb, a[1]]), bar([door + jamb, a[1]], b)]
    : [bar(a, [a[0], door - jamb]), bar([a[0], door + jamb], b)];
}

/** Les pavillons aux coins d'une aile, tout entiers dehors */
export const corners = ({
  u0,
  u1,
  v0,
  v1,
}: Record<"u0" | "u1" | "v0" | "v1", number>): readonly Spot[] => [
  [u0 - 12, v0 - 12],
  [u1 + 12, v0 - 12],
  [u1 + 12, v1 + 12],
  [u0 - 12, v1 + 12],
];
/** Dehors : les pavillons, les colonnes du portail nord et de celui de la cour (u, v) */
export function outsidePosts(
  wing: Parameters<typeof corners>[0],
  north: number,
  [u, v]: Spot
): Post[] {
  return [
    ...corners(wing).flatMap(([x, y]): Post[] =>
      // (un pavillon est carré : quatre ronds, un au milieu)
      [
        [0, 0],
        [-6, -6],
        [6, -6],
        [6, 6],
        [-6, 6],
      ].map(([a, b]) => ({ x: x + a, y: y + b, r: 7, over: TOP }))
    ),
    ...[-1, 1].flatMap((side): Post[] => [
      { x: north + side * 32, y: wing.v0 - 8, r: 3, over: TOP },
      { x: u, y: v + side * 32, r: 3, over: TOP },
    ]),
  ];
}

const { u0, u1, v0, v1 } = WING;
const over = (tall: number) => DOMAIN.floor + tall;
/** Tout ce qui arrête le kart, dans le repère du domaine */
export const BARS: readonly Bar[] = [
  ...wallBars([u0, v0], [u1, v0], DOORS.north),
  ...wallBars([u1, v0], [u1, v1], DOORS.east),
  ...wallBars([u0, v0], [u0, v1]),
  ...wallBars([u0, v1], [u1, v1]),
  ...RAILS.flatMap((line) =>
    line
      .slice(1)
      .map((b, k): Bar => ({ a: line[k], b, half: 1, over: over(9) }))
  ),
  // (l'escalier et la cloison derrière lui : le contour qu'on voit)
  ...outline(STAIR_FOOT).map(([a, b]): Bar => ({ a, b, half: 1, over: TOP })),
  ...BUFFETS.map(([u, v]): Bar => ({
    a: [u - 30, v],
    b: [u + 30, v],
    half: 5,
    over: over(12),
  })),
];
export const POSTS: readonly Post[] = [
  ...COLUMNS.map(([x, y]): Post => ({ x, y, r: 2.4, over: TOP })),
  { x: STAGE.u, y: STAGE.v, r: STAGE.r, over: over(20) },
  { x: PYRAMID[0], y: PYRAMID[1], r: 7, over: over(20) },
  ...PLANTS.map(([x, y]): Post => ({ x, y, r: 3.6, over: over(20) })),
  // (les globes au pied de l'escalier, l'urne de sa niche)
  ...[-1.6, 1.6].map((off, k): Post => ({
    x: stairEdge(0) - 0.6,
    y: STAIR.feet[k] + off,
    r: 2,
    over: over(20),
  })),
  { x: STAIR.u[1] + 3, y: MIDDLE[1] - 10, r: 3.8, over: over(20) },
  ...outsidePosts(WING, DOORS.north, [u1 + 8, DOORS.east]),
];

/** Dans la salle (le nom du lieu à l'écran) */
export function inBallroom(x: number, y: number, h: number): boolean {
  const [u, v] = [x - DOMAIN.x, y - DOMAIN.y];
  return (
    u > u0 && u < u1 && v > v0 && v < v1 && h > DOMAIN.floor - 20 && h < TOP
  );
}

/** La part de la lumière des lustres (0..1) : toute dans la salle, elle s'efface aux portes */
export function ballroomLight(x: number, y: number, h: number): number {
  const [u, v] = [x - DOMAIN.x, y - DOMAIN.y];
  if (h < DOMAIN.floor - 20 || h > TOP) {
    return 0;
  }
  const deep = Math.min(u - u0, u1 - u, v - v0, v1 - v);
  return Math.min(1, Math.max(0, (deep + 12) / 24));
}

/** Une place dans la valse : où, vers où ; `time` (s), le couple `k`. Écrit dans `out` */
export function waltzAt(
  time: number,
  k: number,
  out: { u: number; v: number; way: number }
) {
  // (une ronde en 40 s, chaque couple tourne sur lui-même en trois temps)
  const a = (k / WALTZ.couples + time / 40) * Math.PI * 2;
  const near = k % 3 === 0 ? 0.62 : 1;
  out.u = WALTZ.u + Math.cos(a) * WALTZ.a * near;
  out.v = WALTZ.v + Math.sin(a) * WALTZ.b * near;
  out.way = time * 1.55 + k * 2.1;
}
