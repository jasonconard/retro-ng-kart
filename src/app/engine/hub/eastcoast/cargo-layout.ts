import type { Racer } from "../../models/racer";
import type { IslandDeck } from "../hub-platforms";
import type { Crag } from "../progression/climber";
import ground from "./cargo-ground.json";
import { type Bar, type Post, Solids } from "./solids";

/**
 * L'AVION-CARGO ÉCHOUÉ, « Le Pélican posé », dans la jungle de l'est : le gros porteur s'est
 * posé sur le ventre, en trois morceaux, tout le monde va bien. On roule DANS sa soute, de la
 * cassure du nez à la porte arrière ; son aile couchée lance le kart ; l'autre, plantée debout,
 * se voit de loin. Son terrain (cour de niveau, sillon, étang, chemins) :
 * tools/hub/east_coast.py, les mêmes nombres (cargo-ground.json). Son repère : `u` vers le
 * nez, `v` vers sa gauche (le sud), depuis le milieu de la soute. Pur ; px de la carte.
 * Dessin : cargo-models.ts, cargo-view.ts.
 */

export const CARGO_LEVEL = ground.level;
const [CX, CY] = ground.center;
const [A, B] = ground.heading;
export const CARGO = { x: CX, y: CY } as const;
/** Le cap de l'avion (rad, monde : x vers l'est, y vers le nord) */
export const CARGO_TURN = Math.atan2(-B, A);

/** Un point de l'avion sur la carte ; et l'inverse */
export const onMap = (u: number, v: number): [number, number] => [
  CX + A * u + B * v,
  CY + B * u - A * v,
];
export const onPlane = (x: number, y: number): [number, number] => [
  (x - CX) * A + (y - CY) * B,
  (x - CX) * B - (y - CY) * A,
];

/** Où on le trouve : devant l'entrée de la soute */
export const CARGO_PLACE = { x: 25_690, y: 10_690 } as const;

// ---- La soute ----

/** Le tube : son rayon, son axe au-dessus du plancher, le plancher au-dessus du sol */
export const HULL = { r: 28, axis: 17, floor: 3.5 } as const;
export const FLOOR_Z = CARGO_LEVEL + HULL.floor;
export const AXIS_Z = FLOOR_Z + HULL.axis;
/** La soute (deux tronçons) et la queue, du nez vers la queue ; puis le nez */
type Pair = readonly [number, number];
export const MID: readonly [Pair, Pair] = [
  [95, 0],
  [-95, 0],
];
export const TAIL: readonly [Pair, Pair] = [
  [-150, -6],
  [-290, -40],
];
export const NOSE: readonly [Pair, Pair] = [
  [186, 24],
  [234, 45],
];
export const NOSE_TIP: Pair = [282, 66];
/** Le trou du crabe, devant son bec : la boîte noire (progression/nooks.ts) */
export const BLACK_BOX = onMap(284, -20).map(Math.round) as [number, number];
/** Le plancher où l'on roule : sa demi-largeur, son bord */
export const HOLD = { half: 15, rim: 4 } as const;

/** Un point tous les ~11 px le long d'une ligne (u, v, hauteur) */
function dense(line: readonly (readonly [number, number, number])[]) {
  const out: [number, number, number][] = [];
  for (let k = 0; k + 1 < line.length; k++) {
    const [p, q] = [line[k], line[k + 1]];
    const cuts = Math.max(
      1,
      Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 11)
    );
    for (let i = 0; i < cuts; i++) {
      const t = i / cuts;
      out.push([
        p[0] + (q[0] - p[0]) * t,
        p[1] + (q[1] - p[1]) * t,
        p[2] + (q[2] - p[2]) * t,
      ]);
    }
  }
  out.push([...line.at(-1)!]);
  return out;
}
const LOW = CARGO_LEVEL + 0.3;
/** Du sol, par la passerelle, à travers tout, jusqu'au bas de la porte de soute */
export const HOLD_LINE = dense(
  ground.axis.map(([u, v], k) => [
    u,
    v,
    k === 0 || k === ground.axis.length - 1 ? LOW : FLOOR_Z,
  ])
);

// ---- L'aile couchée : la rampe ----

export const WING = {
  v: 128,
  from: -330,
  to: -110,
  tall: 18,
  half: 21,
  rim: 3,
} as const;
const WING_LINE = Array.from({ length: 21 }, (_, k) => {
  const t = k / 20;
  return [
    WING.from + (WING.to - WING.from) * t,
    WING.v,
    LOW + (WING.tall - 0.3) * t ** 1.6,
  ] as [number, number, number];
});
export const WING_LIP = WING_LINE.at(-1)!;
export const WING_WAY = WING_LINE;

const laid = (line: readonly (readonly [number, number, number])[]) =>
  line.map(([u, v, z]) => [...onMap(u, v), z] as [number, number, number]);

const first = HOLD_LINE.findIndex(([, , z]) => z >= FLOOR_Z - 0.01);
const last =
  first + HOLD_LINE.filter(([, , z]) => z >= FLOOR_Z - 0.01).length - 1;
const DECKS: readonly IslandDeck[] = [
  {
    id: "cargo-soute",
    style: "iron",
    half: HOLD.half,
    rim: HOLD.rim,
    line: laid(HOLD_LINE),
    rails: [[first, last, 3]],
    piers: [],
  },
  {
    id: "cargo-aile",
    style: "iron",
    half: WING.half,
    rim: WING.rim,
    line: laid(WING_LINE),
    rails: [],
    piers: [],
    lip: "end",
  },
];
/** Ce qu'on y roule (l'avion se dessine lui-même : cargo-models.ts) */
export const cargoDecks = (): IslandDeck[] => [...DECKS];

// ---- Ce qui arrête le kart ----

/** L'aile debout : son pied, sa hauteur, de combien elle penche */
export const FIN_WING = { u: -90, v: -150, r: 22, tall: 244 } as const;
/** Les moteurs arrachés : u, v, leur cap, celui qui fume encore */
export const ENGINES: readonly {
  u: number;
  v: number;
  turn: number;
  smokes?: true;
}[] = [
  { u: -218, v: 62, turn: 0.5, smokes: true },
  { u: -14, v: 196, turn: -1.1 },
  { u: 232, v: -84, turn: 2.2 },
];
/** Le camp : le feu, la tente en parachute, la table, les bancs */
export const CAMP = {
  fire: [48, -112],
  tent: [4, -134],
  table: [16, -96],
  logs: [
    [64, -124, 0.9],
    [44, -94, 0.1],
  ],
} as const;
/** Les fusées de détresse, plantées : x, y, hauteur du sol */
export const FLARES = ground.flares as unknown as readonly (readonly [
  number,
  number,
  number,
])[];

/** Les caisses arrimées dans la cassure, de part et d'autre de la passerelle */
export const BREAK_CRATES: readonly (readonly [number, number, number])[] = [
  -106, -120, -135,
].flatMap((u, k) => {
  const v = (-6 * (-95 - u)) / 55;
  return [
    [u, v + 27, 11 + (k % 2) * 5],
    [u, v - 27, 14 - (k % 2) * 3],
  ] as const;
});

/** Les colis perdus : celui qui pend au bout du saut, puis les cinq autres */
export interface Parcel {
  id: string;
  x: number;
  y: number;
  /** Le sol dessous, la caisse au-dessus du sol */
  ground: number;
  up: number;
  /** Ce qui le retient : l'arbre à côté, l'étang, rien (son ballon) */
  look: "arbre" | "eau" | "air";
}
const JUMP_PARCEL = onMap(WING.to + 66, WING.v);
export const PARCELS: readonly Parcel[] = [
  {
    id: "saut",
    x: JUMP_PARCEL[0],
    y: JUMP_PARCEL[1],
    ground: CARGO_LEVEL,
    up: WING.tall + 8,
    look: "air",
  },
  ...ground.parcels.map((one, k) => ({
    id: one.id,
    x: one.x,
    y: one.y,
    ground: one.level,
    up: k === 0 ? 0.5 : 5,
    look: k === 0 ? ("eau" as const) : ("arbre" as const),
  })),
];
/** L'arbre qui retient un colis, à côté de lui (px) */
export const TREE_OFF = [15, 9] as const;

const bar = (
  a: readonly [number, number],
  b: readonly [number, number],
  half: number,
  over: number
): Bar => ({ a: onMap(...a), b: onMap(...b), half, over });

/** Les flancs de l'aile : de la terre, jusqu'au sol. Sous sa lèvre : son bord arraché */
const WING_BARS: Bar[] = WING_LINE.slice(0, -1).flatMap((p, k) => {
  const q = WING_LINE[k + 1];
  const over = p[2] - 1.2;
  return over < CARGO_LEVEL + 1.5
    ? []
    : [1, -1].map((s) =>
        bar(
          [p[0], p[1] + s * (WING.half + 6)],
          [q[0], q[1] + s * (WING.half + 6)],
          2.5,
          over
        )
      );
});
WING_BARS.push(
  // (épais d'un kart : franchi dès le bas du dernier pas de l'aile)
  bar(
    [WING.to - 6, WING.v - WING.half - 4],
    [WING.to - 6, WING.v + WING.half + 4],
    2.5,
    WING_LINE.at(-3)![2] - 2
  )
);

const POSTS: Post[] = [
  ...ENGINES.map(({ u, v }) => {
    const [x, y] = onMap(u, v);
    return { x, y, r: 9, over: CARGO_LEVEL + 17 };
  }),
  ...FLARES.map(([x, y, z]) => ({ x, y, r: 1, over: z + 6 })),
  ...PARCELS.filter(({ look }) => look === "arbre").map((one) => ({
    x: one.x + TREE_OFF[0],
    y: one.y + TREE_OFF[1],
    r: 3,
    over: one.ground + 60,
  })),
];
{
  const [x, y] = onMap(...CAMP.fire);
  POSTS.push({ x, y, r: 4, over: CARGO_LEVEL + 5 });
  const [tx, ty] = onMap(...CAMP.table);
  POSTS.push({ x: tx, y: ty, r: 5, over: CARGO_LEVEL + 6 });
}
const SOLIDS = new Solids(
  [
    ...WING_BARS,
    // (le tas de sable que le nez a poussé devant lui)
    bar(
      [NOSE_TIP[0] + 6, NOSE_TIP[1] - 18],
      [NOSE_TIP[0] + 6, NOSE_TIP[1] + 24],
      7,
      CARGO_LEVEL + 8
    ),
    ...CAMP.logs.map(([u, v, turn]) =>
      bar(
        [u - Math.cos(turn) * 8, v - Math.sin(turn) * 8],
        [u + Math.cos(turn) * 8, v + Math.sin(turn) * 8],
        1.6,
        CARGO_LEVEL + 3.5
      )
    ),
  ],
  POSTS
);
export const cargoBlocks = (
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
) => SOLIDS.blocks(racer, x, y);

/** Un pan de mur le long d'un tronçon, entre deux distances de son axe */
function side(
  [p, q]: readonly [Pair, Pair],
  v0: number,
  v1: number,
  top: number
): Crag {
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const [nu, nv] = [-(q[1] - p[1]) / long, (q[0] - p[0]) / long];
  const at = (one: Pair, v: number) => onMap(one[0] + nu * v, one[1] + nv * v);
  return {
    kind: "mass",
    points: [at(p, v0), at(q, v0), at(q, v1), at(p, v1)],
    top,
  };
}

/** Les murs hauts (la caméra les évite aussi) : le fuselage, le nez, l'aile debout, la tente */
export function cargoCrags(): Crag[] {
  const inner = HOLD.half + HOLD.rim;
  const top = AXIS_Z + HULL.r;
  const gap: readonly [Pair, Pair] = [MID[1], TAIL[0]];
  const [wx, wy] = onMap(FIN_WING.u, FIN_WING.v);
  const [tx, ty] = onMap(...CAMP.tent);
  return [
    ...[MID, TAIL].flatMap((one) =>
      [1, -1].map((s) => side(one, s * inner, s * (HULL.r + 1), top))
    ),
    ...[1, -1].map((s) => side(gap, s * inner, s * 33, FLOOR_Z + 11)),
    side([NOSE[0], NOSE_TIP], -(HULL.r - 2), HULL.r - 2, top - 4),
    {
      kind: "round",
      x: wx,
      y: wy,
      r: FIN_WING.r,
      top: CARGO_LEVEL + FIN_WING.tall,
    },
    { kind: "round", x: tx, y: ty, r: 15, top: CARGO_LEVEL + 15 },
  ];
}

/** Les emprises sans herbe (x0, y0, x1, y1) : le plancher, l'aile, le camp, le feu */
export function cargoGrassless(): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  const add = (
    list: readonly (readonly [number, number, number])[],
    m: number
  ) => {
    for (let k = 0; k < list.length - 1; k += 2) {
      const some = list
        .slice(k, k + 3)
        .map(([u, v]): [number, number] => onMap(u, v));
      out.push([
        Math.min(...some.map((p) => p[0])) - m,
        Math.min(...some.map((p) => p[1])) - m,
        Math.max(...some.map((p) => p[0])) + m,
        Math.max(...some.map((p) => p[1])) + m,
      ]);
    }
  };
  add(HOLD_LINE, 24);
  add(WING_LINE, 24);
  for (const [u, v, r] of [
    [234, 45, 40],
    [30, -114, 34],
  ]) {
    const [x, y] = onMap(u, v);
    out.push([x - r, y - r, x + r, y + r]);
  }
  return out;
}

/** Autour de l'épave : son nom à l'écran */
export const inCargo = (x: number, y: number, h: number) => {
  const [u, v] = onPlane(x, y);
  return h < 330 && ((u + 40) / 470) ** 2 + (v / 330) ** 2 < 1;
};
