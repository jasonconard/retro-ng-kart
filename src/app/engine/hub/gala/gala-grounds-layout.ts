import type { Bar, Post } from "../eastcoast/solids";
import { chance, pickOf } from "../riviera/riviera-shapes";
import { DOMAIN, gather, type Guest, type Spot, TRACK } from "./gala-layout";
import { edge, START } from "./gala-track";

/**
 * Le dehors du palais : la cour d'honneur et son départ, le jardin à la française, son
 * labyrinthe, son mur. Ce qui se voit et ce qui arrête le kart viennent d'ici. Pur.
 */

export const COURT = { u0: 480, u1: 720, v0: 900, v1: 1320 } as const;
/** Une haie : son tracé, la moitié de son épaisseur, sa hauteur */
export interface Hedge {
  line: readonly Spot[];
  half: number;
  high: number;
}
/** Une grille, ouverte en balade, fermée en course : d'un bout à l'autre */
export type Gate = readonly [Spot, Spot];

/** Le milieu des deux grilles de la piste (v), la moitié de leur passage */
const PASS = { v: 560, half: 32 } as const;
const HEDGE = TRACK.half + 7;
const garden = ([, v]: Spot) => v < 894;
const along = edge(HEDGE, garden);
const first = along.findIndex(([, v]) => v < PASS.v - PASS.half);
const last =
  along.length -
  1 -
  [...along].reverse().findIndex(([, v]) => v < PASS.v - PASS.half);
const [EAST_U, WEST_U] = [840 - HEDGE, 240 + HEDGE];
/** Les haies du bord intérieur de la piste, d'une porte du palais à l'autre */
export const TRACK_HEDGES: readonly Hedge[] = [
  [
    [EAST_U, 895],
    [EAST_U, PASS.v + PASS.half],
  ] as Spot[],
  [
    [EAST_U, PASS.v - PASS.half] as Spot,
    ...along.slice(first, last + 1),
    [WEST_U, PASS.v - PASS.half] as Spot,
  ],
  [
    [WEST_U, PASS.v + PASS.half],
    [WEST_U, 895],
  ] as Spot[],
].map((line) => ({ line, half: 3.6, high: 9 }));

/** Le grand bassin, la fontaine d'Apollon, la statue de la cour (u, v, rayon) */
export const BASIN = { u: 540, v: 560, r: 36 } as const;
export const APOLLO = { u: 540, v: 146, r: 28 } as const;
export const STATUE = { u: 600, v: 985, r: 22 } as const;

/** Les quatre parterres : leur coin arrondi autour du grand bassin */
const SCOOP = 96;
const PARTERRES: readonly (readonly [Spot, Spot])[] = [
  [
    [318, 356],
    [500, 530],
  ],
  [
    [762, 356],
    [580, 530],
  ],
  [
    [318, 764],
    [500, 590],
  ],
  [
    [762, 764],
    [580, 590],
  ],
];
export interface Bed {
  outline: readonly Spot[];
  /** Son milieu, ses demi-mesures ; vers où est le bassin (±1) */
  middle: Spot;
  size: Spot;
  toward: Spot;
}
export const BEDS: readonly Bed[] = PARTERRES.map(([[a, b], [c, d]]) => {
  const [du, dv] = [c - BASIN.u, d - BASIN.v];
  const from = Math.atan2(dv, Math.sign(du) * Math.sqrt(SCOOP ** 2 - dv ** 2));
  const to = Math.atan2(Math.sign(dv) * Math.sqrt(SCOOP ** 2 - du ** 2), du);
  const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const scoop = Array.from({ length: 9 }, (_, k): Spot => {
    const at = from + (turn * k) / 8;
    return [BASIN.u + Math.cos(at) * SCOOP, BASIN.v + Math.sin(at) * SCOOP];
  });
  return {
    outline: [[a, b], [a, d], ...scoop, [c, b]],
    middle: [(a + c) / 2, (b + d) / 2],
    size: [Math.abs(c - a) / 2, Math.abs(d - b) / 2],
    toward: [Math.sign(c - a), Math.sign(d - b)],
  };
});

/** Les deux miroirs d'eau de la terrasse (milieu ; demi-mesures) */
export const POOLS: readonly Spot[] = [
  [390, 846],
  [690, 846],
];
export const POOL: Spot = [58, 18];

/** Les massifs de roses : u0, u1, v0, v1 */
export const ROSES: readonly (readonly [number, number, number, number])[] = [
  ...[250, 344, 438, 600, 694, 788].map((v) => [64, 122, v, v + 76] as const),
  [930, 1040, 846, 880],
  [1070, 1168, 846, 880],
  [486, 498, 924, 1136],
  [702, 714, 924, 1136],
];

/** Le labyrinthe : son coin, sa case, ses cases */
export const MAZE = { u: 922, v: 440, cell: 43, nx: 6, ny: 9 } as const;
export const MAZE_HEART: Spot = [MAZE.u + 3 * 43, MAZE.v + 5 * 43];
function maze(): Hedge[] {
  const { u, v, cell, nx, ny } = MAZE;
  const north = Array.from({ length: ny + 1 }, () =>
    Array<boolean>(nx).fill(true)
  );
  const west = Array.from({ length: ny }, () =>
    Array<boolean>(nx + 1).fill(true)
  );
  const seen = Array.from({ length: ny }, () => Array<boolean>(nx).fill(false));
  const stack: Spot[] = [[0, 0]];
  seen[0][0] = true;
  // (creusé en profondeur : un seul chemin d'une case à l'autre)
  for (let n = 0; stack.length > 0; n++) {
    const [j, i] = stack.at(-1)!;
    const next = (
      [
        [j + 1, i],
        [j - 1, i],
        [j, i + 1],
        [j, i - 1],
      ] as const
    ).filter(([a, b]) => seen[a]?.[b] === false);
    if (next.length === 0) {
      stack.pop();
      continue;
    }
    const [a, b] = pickOf(next, chance(n, 21) * 97);
    if (a === j) {
      west[j][Math.max(i, b)] = false;
    } else {
      north[Math.max(j, a)][i] = false;
    }
    seen[a][b] = true;
    stack.push([a, b]);
  }
  // (ses trois entrées ; la salle du milieu, quatre cases d'un tenant)
  west[4][0] = false;
  north[0][3] = false;
  north[ny][nx - 1] = false;
  north[5][2] = false;
  north[5][3] = false;
  west[4][3] = false;
  west[5][3] = false;
  const out: Spot[][] = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (north[j][i] && !(i > 0 && north[j][i - 1])) {
        let end = i;
        while (north[j][end + 1]) {
          end++;
        }
        out.push([
          [u + i * cell, v + j * cell],
          [u + (end + 1) * cell, v + j * cell],
        ]);
      }
    }
  }
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j < ny; j++) {
      if (west[j][i] && !(j > 0 && west[j - 1][i])) {
        let end = j;
        while (west[end + 1]?.[i]) {
          end++;
        }
        out.push([
          [u + i * cell, v + j * cell],
          [u + i * cell, v + (end + 1) * cell],
        ]);
      }
    }
  }
  return out.map((line) => ({ line, half: 3.4, high: 13 }));
}
export const MAZE_HEDGES: readonly Hedge[] = maze();

/** Les kiosques sous leurs guirlandes, leurs tables, les mâts des guirlandes */
export const KIOSKS: readonly Spot[] = [
  [985, 132],
  [1112, 262],
  [1112, 92],
];
export const KIOSK = { r: 17, high: 17 } as const;
export const CAFES: readonly Spot[] = [
  [930, 90],
  [936, 190],
  [1036, 196],
  [1048, 60],
  [1048, 300],
  [1166, 176],
  [1166, 330],
  [960, 292],
];
export const MASTS: readonly Spot[] = [
  [912, 48],
  [1070, 30],
  [1176, 40],
  [1176, 212],
  [1050, 160],
  [912, 230],
  [1012, 346],
  [1176, 352],
];
/** Les guirlandes de lumières, d'un mât à l'autre */
export const STRINGS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [1, 4],
  [4, 3],
  [0, 5],
  [5, 4],
  [5, 6],
  [6, 4],
  [6, 7],
  [7, 3],
];

/** La colonnade en deux arcs autour de la fontaine d'Apollon */
const arc = (r: number, from: number, to: number, count: number): Spot[] =>
  Array.from({ length: count }, (_, k) => {
    const a = ((from + ((to - from) * k) / (count - 1)) * Math.PI) / 180;
    return [APOLLO.u + Math.cos(a) * r, APOLLO.v + Math.sin(a) * r];
  });
export const COLONNADES: readonly {
  inner: readonly Spot[];
  outer: readonly Spot[];
}[] = [
  { inner: arc(98, 207, 253, 7), outer: arc(110, 207, 253, 7) },
  { inner: arc(98, 287, 333, 7), outer: arc(110, 287, 333, 7) },
];

/** Le mur du domaine : ses pans entre les trois grilles, toujours ouvertes */
const IN = 10;
export const WALLS: readonly (readonly Spot[])[] = [
  [
    [IN, 874],
    [IN, 592],
  ],
  [
    [IN, 528],
    [IN, IN],
    [508, IN],
  ],
  [
    [572, IN],
    [1190, IN],
    [1190, 374],
  ],
  [
    [1190, 436],
    [1190, 874],
  ],
];

export type TreeKind = "cone" | "ball" | "tall" | "round" | "orange";
/** Les arbres : où, leur sorte */
export const GROVE: readonly (readonly [number, number, TreeKind])[] = [
  // (le long du mur : des cyprès et de gros marronniers en alternance)
  ...[60, 122, 184, 246, 308, 370, 432, 494, 620, 682, 744, 806, 862].map(
    (v, k) => [30, v, k % 2 ? "tall" : "round"] as const
  ),
  ...[80, 140, 200, 262, 324, 386].map(
    (u, k) => [u, 32, k % 2 ? "round" : "tall"] as const
  ),
  ...[694, 752, 810, 868].map(
    (u, k) => [u, 32, k % 2 ? "round" : "tall"] as const
  ),
  [86, 96, "round"],
  [74, 160, "tall"],
  [128, 214, "ball"],
  // (le long des deux lignes droites, entre les lanternes)
  ...[260, 384, 508, 632, 756, 872].map((v) => [186, v, "orange"] as const),
  ...[260, 384, 508, 632, 756, 872].map((v) => [895, v, "cone"] as const),
  // (les coins des parterres et de la terrasse)
  ...BEDS.map(
    ({ middle: [u, v], size: [a, b], toward: [x, y] }) =>
      [u - x * (a - 13), v - y * (b - 13), "cone"] as const
  ),
  [310, 806, "ball"],
  [770, 806, "ball"],
  [470, 806, "cone"],
  [610, 806, "cone"],
  [532, 936, "orange"],
  [668, 936, "orange"],
  [532, 1040, "orange"],
  [668, 1040, "orange"],
];
/** Les lanternes : là où la carte des lueurs les attend (gala_palace.py light) */
export const LANTERNS: readonly Spot[] = [
  ...[322, 446, 570, 694, 818].flatMap((v): Spot[] => [
    [186, v],
    [894, v],
  ]),
  [540, 350],
  [540, 790],
  [300, 560],
  [780, 560],
  [700, 1148],
  [700, 1252],
];
/** Les statues (vers où elles regardent), les urnes, les bancs */
export const FIGURES_AT: readonly (readonly [number, number, number])[] = [
  ...[1, 3, 5, 7].map((k) => {
    const a = (k * Math.PI) / 4;
    return [
      BASIN.u + Math.cos(a) * 66,
      BASIN.v + Math.sin(a) * 66,
      a + Math.PI,
    ] as const;
  }),
  [150, 336, 0],
  [150, 686, 0],
];
export const URNS: readonly Spot[] = [
  [150, 432],
  [150, 780],
  [508, 846],
  [572, 846],
  [500, 216],
  [580, 216],
];
export const BENCHES: readonly (readonly [number, number, number])[] = [
  [150, 384, 0],
  [150, 640, 0],
  [150, 732, 0],
  [440, 890, -Math.PI / 2],
  [640, 890, -Math.PI / 2],
];

// ---- La cour d'honneur ----

/** Une tribune : son milieu, sa moitié, son bord côté piste, son dos (v) */
export const STANDS = [
  { u: 592, half: 62, front: 1118, back: 1082 },
  { u: 530, half: 33, front: 1264, back: 1300 },
  { u: 668, half: 31, front: 1264, back: 1300 },
] as const;
/** L'arche de départ : ses deux piles, son passage */
export const ARCH = {
  u: START.u,
  v: [1151, 1249],
  half: 4,
  under: 42,
  top: 58,
} as const;
/** Les cordons de velours du tapis rouge */
export const ROPES: readonly (readonly [Spot, Spot])[] = [
  [
    [530, 1152],
    [640, 1152],
  ],
  [
    [498, 1248],
    [562, 1248],
  ],
  [
    [662, 1248],
    [692, 1248],
  ],
];
/** La balustrade du nord, la grille du sud et ses piles */
export const BALUSTERS: readonly (readonly [Spot, Spot])[] = [
  [
    [505, 903],
    [568, 903],
  ],
  [
    [632, 903],
    [695, 903],
  ],
];
export const FENCE: readonly (readonly [Spot, Spot])[] = [
  [
    [505, 1317],
    [566, 1317],
  ],
  [
    [634, 1317],
    [695, 1317],
  ],
];

/** Les grilles qui se ferment pendant la course */
export const GATES: readonly Gate[] = [
  [
    [EAST_U, PASS.v - PASS.half],
    [EAST_U, PASS.v + PASS.half],
  ],
  [
    [WEST_U, PASS.v - PASS.half],
    [WEST_U, PASS.v + PASS.half],
  ],
  [
    [568, 903],
    [632, 903],
  ],
];

/** Les promeneurs du jardin et de la cour ; les serveurs des kiosques à la fin */
export const STROLLERS: readonly Guest[] = [
  ...gather([
    [560, 940, 2],
    [640, 1030, 3],
    [510, 1066, 2],
    [540, 872, 2],
    [600, 800, 2],
    [462, 560, 2],
    [622, 640, 2],
    [540, 460, 2],
    [960, 88, 2],
    [1080, 130, 3],
    [1080, 228, 2],
    [1012, 262, 2],
    [1140, 304, 2],
    [146, 560, 2],
    [44, 340, 2],
    [44, 740, 2],
    [600, 196, 2],
  ]),
  { u: 1010, v: 104, way: 2, lady: false },
  { u: 1140, v: 232, way: -0.8, lady: false },
];
export const GARDEN_WAITERS = 2;

// ---- Ce qui arrête le kart ----

const over = (tall: number) => DOMAIN.floor + tall;
const rows = (line: readonly Spot[], half: number, tall: number): Bar[] =>
  line.slice(1).map((b, k) => ({ a: line[k], b, half, over: over(tall) }));
const box = (
  [u0, u1, v0, v1]: readonly [number, number, number, number],
  tall: number
): Bar[] =>
  rows(
    [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
      [u0, v0],
    ],
    1.6,
    tall
  );
const post = ([x, y]: readonly number[], r: number, tall: number): Post => ({
  x,
  y,
  r,
  over: over(tall),
});
const HEDGES = [...TRACK_HEDGES, ...MAZE_HEDGES];
export const OUT_BARS: readonly Bar[] = [
  ...HEDGES.flatMap(({ line, half, high }) => rows(line, half, high)),
  ...BEDS.flatMap(({ outline }) => rows([...outline, outline[0]], 2, 6)),
  ...ROSES.flatMap((bed) => box(bed, 5)),
  ...POOLS.flatMap(([u, v]) =>
    box([u - POOL[0], u + POOL[0], v - POOL[1], v + POOL[1]], 5)
  ),
  ...COLONNADES.flatMap(({ inner, outer }) => [
    ...rows(inner, 1.2, 4),
    ...rows(outer, 1.2, 4),
  ]),
  ...WALLS.flatMap((line) => rows(line, 1.6, 14)),
  ...STANDS.flatMap(({ u, half, front, back }) =>
    box([u - half, u + half, Math.min(front, back), Math.max(front, back)], 24)
  ),
  ...ROPES.flatMap((line) => rows(line, 0.7, 6)),
  ...BALUSTERS.flatMap((line) => rows(line, 1.4, 9)),
  ...FENCE.flatMap((line) => rows(line, 1.4, 18)),
];
const TRUNK: Record<TreeKind, number> = {
  cone: 3,
  ball: 3.4,
  tall: 3.4,
  round: 2.2,
  orange: 3.6,
};
export const OUT_POSTS: readonly Post[] = [
  post([BASIN.u, BASIN.v], BASIN.r, 8),
  post([APOLLO.u, APOLLO.v], APOLLO.r, 8),
  post([STATUE.u, STATUE.v], STATUE.r, 10),
  post(MAZE_HEART, 7, 16),
  ...KIOSKS.map((at) => post(at, KIOSK.r, 30)),
  ...CAFES.map((at) => post(at, 6, 8)),
  ...MASTS.map((at) => post(at, 0.9, 26)),
  ...COLONNADES.flatMap(({ inner, outer }) =>
    [...inner, ...outer].map((at) => post(at, 2, 30))
  ),
  ...GROVE.map(([u, v, kind]) => post([u, v], TRUNK[kind], 20)),
  ...LANTERNS.map((at) => post(at, 1.1, 20)),
  ...FIGURES_AT.map((at) => post(at, 3, 16)),
  ...URNS.map((at) => post(at, 2.4, 10)),
  ...BENCHES.map((at) => post(at, 3.4, 6)),
  ...ARCH.v.map((v) => post([ARCH.u, v], ARCH.half + 0.6, 60)),
  ...GATES.flat().map((at) => post(at, 2.6, 16)),
];
export const GATE_BARS: readonly Bar[] = GATES.map(([a, b]) => ({
  a,
  b,
  half: 1.4,
  over: over(16),
}));
