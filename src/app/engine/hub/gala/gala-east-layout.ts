import type { Bar, Post } from "../eastcoast/solids";
import {
  DOMAIN,
  gather,
  type Guest,
  outsidePosts,
  type Spot,
  TALL,
  TRACK,
  wallBars,
} from "./gala-layout";
import { edge } from "./gala-track";

/**
 * L'aile est du palais : la salle de banquet au sud, la galerie des glaces au nord, une
 * cloison de miroirs entre les deux, la grande arche où passe le demi-tour. Pur.
 */

export const EAST = { u0: 720, u1: 1200, v0: 900, v1: 1320 } as const;
export const EAST_DOORS = { north: 840, west: 1200 } as const;
export const EAST_MIDDLE: Spot = [960, 1110];
/** La cloison : pleine, puis deux arcades, puis la grande arche au-dessus de la piste */
export const PARTITION = {
  v: 1100,
  half: 3,
  solid: 950,
  posts: [950, 1003, 1056],
  /** L'arche : son milieu, la moitié de son passage, sa naissance, son sommet */
  arch: [1124, 57, 24, 54],
} as const;

/** Où les serveurs traversent la piste (features.json) : les passages des garde-corps */
export const CROSSINGS = { banquet: [845, 955], mirrors: [990] } as const;
const GATE = 13;
const RAIL = TRACK.half + 6;
const open = (u: number, at: readonly number[]) =>
  at.some((one) => Math.abs(u - one) < GATE);
/** Une ligne coupée là où les serveurs passent */
function gated(line: readonly Spot[], at: readonly number[]): Spot[][] {
  const out: Spot[][] = [[]];
  line.forEach((p, k) => {
    const last = line[k - 1];
    if (last && Math.abs(last[1] - p[1]) < 0.5) {
      for (const one of [...at].sort((a, b) => (p[0] - last[0]) * (a - b))) {
        const way = Math.sign(p[0] - last[0]);
        const [near, far] = [one - way * GATE, one + way * GATE];
        if ((near - last[0]) * way > 0 && (p[0] - far) * way > 0) {
          out.at(-1)!.push([near, p[1]]);
          out.push([[far, p[1]]]);
        }
      }
    }
    if (!open(p[0], at)) {
      out.at(-1)!.push(p);
    }
  });
  return out.filter((one) => one.length > 1);
}

const inEast = ([u, v]: Spot) => u > 734 && v > 912;
/** Le bord intérieur du demi-tour, d'une salle à l'autre, puis jusqu'à la porte du nord */
const inner = edge(RAIL, (p) => inEast(p) && p[0] < 1100, 400);
/** Le bord extérieur : le long des tables, le grand virage, sous les fenêtres du nord */
const outer = edge(-RAIL, inEast, 400);
const cutAt = (line: readonly Spot[], south: boolean) =>
  line.filter(([, v]) => v > PARTITION.v === south);
export const EAST_RAILS: readonly (readonly Spot[])[] = [
  ...gated(
    [[734, 1200 - RAIL], ...cutAt(inner, true), [1064, PARTITION.v]],
    CROSSINGS.banquet
  ),
  ...gated(
    [[1064, PARTITION.v], ...cutAt(inner, false), [840 - RAIL, 908]],
    CROSSINGS.mirrors
  ),
  ...gated(
    [[734, 1200 + RAIL], ...cutAt(outer, true), [1156, PARTITION.v]],
    CROSSINGS.banquet
  ),
  ...gated(
    [[1156, PARTITION.v], ...cutAt(outer, false), [840 + RAIL, 908]],
    CROSSINGS.mirrors
  ),
  // (les deux arcades : on voit d'une salle à l'autre, on ne coupe pas)
  [
    [953, PARTITION.v],
    [1000, PARTITION.v],
  ],
  [
    [1006, PARTITION.v],
    [1053, PARTITION.v],
  ],
];

/** Les longues tables du banquet (leur milieu) : la moitié d'une table, ses places */
export const TABLES: readonly Spot[] = [
  [780, 1289],
  [900, 1289],
  [1020, 1289],
];
export const TABLE = { half: 42, deep: 5.4, seats: 8, chair: 9.4 } as const;
/** Les dressoirs contre la cloison, la grande cheminée au mur est, la table au gâteau */
export const DRESSERS: readonly Spot[] = [
  [796, 1112],
  [900, 1112],
];
export const HEARTH = { v: 1230, half: 17, deep: 11 } as const;
export const CAKE = { u: 1140, v: 1288, r: 11 } as const;

/** Les torchères dorées de la galerie, les orangers en caisse d'argent (leur graine) */
export const TORCHERES: readonly Spot[] = [
  [806, 1086],
  [866, 1086],
  [926, 1086],
  [906, 926],
  [1026, 926],
  [1086, 926],
];
export const TREES: readonly (readonly [number, number, number])[] = [
  [738, 918, 1],
  [738, 1084, 2],
  [936, 918, 3],
  [1056, 918, 4],
  [1183, 918, 5],
  [1183, 1016, 6],
  [1183, 1186, 7],
  [738, 1304, 8],
  [738, 1120, 9],
];

export const EAST_GUESTS: readonly Guest[] = gather([
  [764, 958, 3],
  [758, 1030, 2],
  [820, 1068, 3],
  [898, 1070, 2],
  [958, 1072, 2],
  [1118, 930, 3],
  [1166, 958, 2],
  [962, 926, 2],
  [1178, 1056, 2],
  [764, 1134, 2],
  [1030, 1130, 3],
  [990, 1132, 2],
  [1176, 1150, 2],
  [1106, 1262, 3],
  [1172, 1270, 2],
  [872, 1262, 2],
]);

/** Les lustres (u, v, le bas de leur couronne, leur rayon) */
export const EAST_LAMPS = [
  [790, 1210, 57, 11],
  [900, 1210, 57, 11],
  [1010, 1210, 57, 11],
  [1130, 1240, 57, 11],
  [780, 1000, 59, 9],
  [870, 1000, 59, 9],
  [960, 1000, 59, 9],
  [1050, 1000, 59, 9],
  [1140, 1010, 59, 9],
] as const;

const TOP = DOMAIN.floor + TALL.eave;
const over = (tall: number) => DOMAIN.floor + tall;
const { u0, u1, v0, v1 } = EAST;
export const EAST_BARS: readonly Bar[] = [
  ...wallBars([u0, v0], [u1, v0], EAST_DOORS.north),
  ...wallBars([u0, v0], [u0, v1], EAST_DOORS.west),
  ...wallBars([u1, v0], [u1, v1]),
  ...wallBars([u0, v1], [u1, v1]),
  {
    a: [u0, PARTITION.v],
    b: [PARTITION.solid, PARTITION.v],
    half: PARTITION.half,
    over: TOP,
  },
  ...EAST_RAILS.flatMap((line) =>
    line
      .slice(1)
      .map((b, k): Bar => ({ a: line[k], b, half: 1, over: over(9) }))
  ),
  ...TABLES.map(([u, v]): Bar => ({
    a: [u - TABLE.half + 6, v],
    b: [u + TABLE.half - 6, v],
    half: TABLE.chair + 1,
    over: over(10),
  })),
  ...DRESSERS.map(([u, v]): Bar => ({
    a: [u - 30, v],
    b: [u + 30, v],
    half: 5,
    over: over(12),
  })),
  {
    a: [u1 - 5, HEARTH.v - HEARTH.half + 5],
    b: [u1 - 5, HEARTH.v + HEARTH.half - 5],
    half: HEARTH.deep - 3,
    over: over(30),
  },
];
export const EAST_POSTS: readonly Post[] = [
  ...PARTITION.posts.map((x): Post => ({
    x,
    y: PARTITION.v,
    r: 3,
    over: TOP,
  })),
  { x: 1064, y: PARTITION.v, r: 2.6, over: TOP },
  { x: 1184, y: PARTITION.v, r: 3, over: TOP },
  ...outsidePosts(EAST, EAST_DOORS.north, [u0 - 8, EAST_DOORS.west]),
  { x: CAKE.u, y: CAKE.v, r: CAKE.r, over: over(20) },
  ...TORCHERES.map(([x, y]): Post => ({ x, y, r: 2.4, over: over(20) })),
  ...TREES.map(([x, y]): Post => ({ x, y, r: 3.6, over: over(20) })),
];
