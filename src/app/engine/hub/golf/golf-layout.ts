import type { Racer } from "../../models/racer";
import type { IslandDeck } from "../hub-platforms";
import type { Crag } from "../progression/climber";
import ground from "./golf-ground.json";

/**
 * LE GOLF DES GÉANTS, un mini-golf à la taille des karts dans la prairie de l'ouest : six
 * trous où l'on roule, l'un après l'autre autour du clubhouse. Le sol (allées et greens
 * de niveau, bosses, bacs à sable, entonnoir, mare) est creusé par
 * tools/hub/giants_golf.py ; les mêmes nombres, golf-ground.json. Ici, ce que le jeu y
 * pose : bordures, planches, moulin, clubhouse. Pur : px de la carte, hauteurs en px.
 * La vue : golf-view.ts ; le tout roulé sur la vraie île : golf.spec.ts.
 */

export type Spot = readonly [number, number];
type Point3 = readonly [number, number, number];

export const GOLF_LEVEL = ground.level;
/** Le milieu du golf, l'origine de son dessin ; où on le trouve : devant le clubhouse */
export const GOLF = { x: 7860, y: 9680 } as const;
export const GOLF_PLACE = { x: 7860, y: 9672 } as const;
const CELL = 16;

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const ease = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const bowl = (r: number) => 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, r));

/** Le sol du golf (giants_golf.py golf_ground : le même) */
export function groundZ(x: number, y: number): number {
  const { funnel, humps, bunkers } = ground;
  let z = GOLF_LEVEL;
  const out = Math.hypot(x - funnel.x, y - funnel.y) / funnel.r;
  if (out < 1) {
    z -= funnel.depth * bowl(out);
  }
  const [ax, ay] = humps.from;
  const [bx, by] = humps.to;
  const long = Math.hypot(bx - ax, by - ay);
  const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
  const t = ((x - ax) * ux + (y - ay) * uy) / long;
  if (t > 0 && t < 1) {
    const v = Math.abs((y - ay) * ux - (x - ax) * uy);
    z +=
      humps.tall *
      0.5 *
      (1 - Math.cos(2 * Math.PI * humps.count * t)) *
      (1 - ease((v - humps.half) / humps.fade));
  }
  for (const [cx, cy, rx, ry, turn, depth] of bunkers) {
    z -= depth * bowl(Math.max(0, inOval(x, y, cx, cy, rx, ry, turn)));
  }
  return z;
}

/** 0 au milieu d'un ovale, 1 à son bord */
export function inOval(
  x: number,
  y: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  turn: number
): number {
  const [c, s] = [Math.cos(rad(turn)), Math.sin(rad(turn))];
  const [dx, dy] = [x - cx, y - cy];
  return Math.hypot((dx * c + dy * s) / rx, (dy * c - dx * s) / ry);
}

/** Un nœud de la grille de l'île, arrondi comme elle le garde */
export const nodeZ = (i: number, j: number) =>
  Math.round(groundZ(i * CELL, j * CELL) * 10) / 10;

/** Le sol tel que l'île le dessine : les deux facettes de chaque case (island.ts) */
export function meshZ(x: number, y: number): number {
  const [i, j] = [Math.floor(x / CELL), Math.floor(y / CELL)];
  const [fx, fy] = [x / CELL - i, y / CELL - j];
  const [a, d] = [nodeZ(i, j), nodeZ(i + 1, j + 1)];
  if (fx >= fy) {
    const b = nodeZ(i + 1, j);
    return a + (b - a) * fx + (d - b) * fy;
  }
  const c = nodeZ(i, j + 1);
  return a + (d - c) * fx + (c - a) * fy;
}

// ---- Les trous ----

/** Une ligne douce par ces points (Catmull-Rom), un point tous les `step` px */
function smooth(way: readonly Spot[], step: number): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k + 1 < way.length; k++) {
    const [a, b, c, d] = [k - 1, k, k + 1, k + 2].map(
      (n) => way[Math.min(way.length - 1, Math.max(0, n))]
    );
    const cuts = Math.max(
      1,
      Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)
    );
    for (let i = 0; i < cuts; i++) {
      const t = i / cuts;
      const at = (n: 0 | 1) =>
        0.5 *
        (2 * b[n] +
          (c[n] - a[n]) * t +
          (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
          (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      out.push([at(0), at(1)]);
    }
  }
  out.push([...way.at(-1)!] as [number, number]);
  return out;
}

/** La distance d'un point à une ligne */
export function awayFrom(
  line: readonly (readonly number[])[],
  x: number,
  y: number
): number {
  let best = Infinity;
  for (let k = 1; k < line.length; k++) {
    best = Math.min(best, offSegment(line[k - 1], line[k], x, y));
  }
  return best;
}

function offSegment(
  a: readonly number[],
  b: readonly number[],
  x: number,
  y: number
): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.min(
    1,
    Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))
  );
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
}

export type CurbLook = "bois" | "brique" | "peint";

export interface Hole {
  id: string;
  name: string;
  nameEn: string;
  half: number;
  lanes: [number, number][][];
  /** Le tour de son green (irrégulier), vide : l'entonnoir */
  green: Spot[];
  cup: Spot;
  look: CurbLook;
}

/** Le numéro, le nom, la bordure de chacun ; par où l'on quitte son green */
const TELL: Readonly<
  Record<string, { name: string; nameEn: string; look: CurbLook; out?: Spot }>
> = {
  canard: {
    name: "Le Plongeoir du Canard",
    nameEn: "The Duck's Diving Board",
    look: "bois",
    out: [7640, 9425],
  },
  moulin: {
    name: "Le Moulin Coupe-Vent",
    nameEn: "The Windcutter Mill",
    look: "brique",
    out: [8140, 9330],
  },
  virage: {
    name: "Le Grand Virage",
    nameEn: "The Big Bend",
    look: "bois",
    out: [8066, 9590],
  },
  bacs: {
    name: "Les Trois Bacs à chat",
    nameEn: "The Three Litter Trays",
    look: "brique",
    out: [8080, 10_076],
  },
  evier: {
    name: "L'Évier du Géant",
    nameEn: "The Giant's Sink",
    look: "peint",
  },
  chameau: {
    name: "Le Dos du Chameau",
    nameEn: "The Camel's Back",
    look: "bois",
    out: [7340, 9760],
  },
};

const GREEN_SIDES = 36;
/** Le tour d'un green : un ovale un peu cabossé */
function outline(
  [cx, cy, rx, ry, turn]: readonly number[],
  seed: number
): Spot[] {
  const [c, s] = [Math.cos(rad(turn)), Math.sin(rad(turn))];
  return Array.from({ length: GREEN_SIDES }, (_, k) => {
    const a = (k / GREEN_SIDES) * Math.PI * 2;
    const r =
      1 + 0.07 * Math.sin(3 * a + seed) + 0.04 * Math.sin(5 * a + seed * 2.3);
    const [u, v] = [Math.cos(a) * rx * r, Math.sin(a) * ry * r];
    return [cx + u * c - v * s, cy + u * s + v * c] as const;
  });
}

const LANE_STEP = 14;
export const HOLES: readonly Hole[] = ground.holes.map((hole, k) => ({
  id: hole.id,
  name: TELL[hole.id].name,
  nameEn: TELL[hole.id].nameEn,
  look: TELL[hole.id].look,
  half: hole.half,
  lanes: hole.lanes.map((lane) =>
    smooth(lane as unknown as readonly Spot[], LANE_STEP)
  ),
  green: hole.green ? outline(hole.green, k * 1.7) : [],
  cup: hole.cup as unknown as Spot,
}));

export const FUNNEL = ground.funnel;
export const BUNKERS: readonly (readonly number[])[] = ground.bunkers;
export const POND = ground.pond;

export function inside(ring: readonly Spot[], x: number, y: number): boolean {
  let within = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      within = !within;
    }
  }
  return within;
}

/** Le côté `s` (1 : la gauche de sa marche) d'une ligne, à `off` px */
export function beside(
  line: readonly (readonly number[])[],
  k: number,
  s: number,
  off: number
): [number, number] {
  const a = line[Math.max(0, k - 1)];
  const b = line[Math.min(line.length - 1, k + 1)];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [
    line[k][0] + ((b[1] - a[1]) / long) * off * s,
    line[k][1] + ((b[0] - a[0]) / long) * -off * s,
  ];
}

// ---- Les deux planches : le plongeoir, le grand virage ----

const DECK_STEP = 9;
/** Le plongeoir : son pied, son sens (unité), sa longueur, sa lèvre */
const [RAMP_X, RAMP_Y] = [7264, 9542];
const RAMP_TURN = rad(-18);
export const RAMP = { long: 68, tall: 15, half: 26, rim: 5 } as const;
const ramp = (s: number, z: number): [number, number, number] => [
  RAMP_X + Math.cos(RAMP_TURN) * s,
  RAMP_Y + Math.sin(RAMP_TURN) * s,
  GOLF_LEVEL + z,
];
const RAMP_LINE = Array.from({ length: 9 }, (_, k) =>
  ramp((RAMP.long * k) / 8, 0.3 + (RAMP.tall - 0.3) * (k / 8) ** 1.25)
);
export const RAMP_LIP = RAMP_LINE.at(-1)!;

/** Le virage : sa boucle, relevée vers l'extérieur */
export const BEND = {
  x: 8290,
  y: 9430,
  r: 85,
  half: 26,
  rim: 6,
  tall: 14,
  bank: 0.34,
} as const;
const BEND_FROM = 8186;
const BEND_LINE: [number, number, number][] = [];
const BEND_BANK: number[] = [];
{
  const straight = BEND.x - BEND_FROM;
  const cuts = Math.round(straight / DECK_STEP);
  const arc = Math.round((Math.PI * BEND.r) / DECK_STEP);
  const share = (t: number) => ease(t / 0.8);
  const put = (x: number, y: number, k: number) => {
    BEND_LINE.push([x, y, GOLF_LEVEL + 0.3 + (BEND.tall - 0.3) * k]);
    BEND_BANK.push(BEND.bank * k);
  };
  for (let k = 0; k < cuts; k++) {
    put(BEND_FROM + (straight * k) / cuts, BEND.y - BEND.r, share(k / cuts));
  }
  for (let k = 0; k <= arc; k++) {
    const a = -Math.PI / 2 + (Math.PI * k) / arc;
    put(BEND.x + Math.cos(a) * BEND.r, BEND.y + Math.sin(a) * BEND.r, 1);
  }
  for (let k = cuts - 1; k >= 0; k--) {
    put(BEND_FROM + (straight * k) / cuts, BEND.y + BEND.r, share(k / cuts));
  }
}

const DECKS: readonly IslandDeck[] = [
  {
    id: "golf-plongeoir",
    style: "trestle",
    half: RAMP.half,
    rim: RAMP.rim,
    line: RAMP_LINE,
    rails: [[0, RAMP_LINE.length - 1, 3]],
    piers: [],
    lip: "end",
  },
  {
    id: "golf-virage",
    style: "trestle",
    half: BEND.half,
    rim: BEND.rim,
    line: BEND_LINE,
    bank: BEND_BANK,
    rails: [[0, BEND_LINE.length - 1, 3]],
    piers: [],
  },
];
/** Les planches posées par le jeu (hub-decks.ts les dessine, on les roule) */
export const golfDecks = (): IslandDeck[] => [...DECKS];

// ---- Ce qui arrête le kart, toujours visible ----

/** Un muret d'un point à l'autre : son pied et son dessus à chaque bout */
export interface Curb {
  a: Point3;
  b: Point3;
  tall: number;
  /** (`rien` : dessiné ailleurs, le tableau des scores) */
  look: CurbLook | "mur" | "rien";
  /** On passe par-dessus d'aussi haut (son sommet, à peu de chose près, sinon) */
  over?: number;
}
export const CURB_TALL = 8;
export const CURB_HALF = 3.5;
/** Le passage qu'on laisse pour quitter un green (px, de part et d'autre) */
const WAY_OUT = 30;

const curb = (
  a: readonly number[],
  b: readonly number[],
  look: CurbLook
): Curb => ({
  a: [a[0], a[1], meshZ(a[0], a[1])],
  b: [b[0], b[1], meshZ(b[0], b[1])],
  tall: CURB_TALL,
  look,
});

/** Les bordures d'un trou : ses allées et son green, ouvertes à chaque bout */
/**
 * La dernière porte du drift de Retro City (challenge-overrides.data.ts, "drift") donne
 * sur le Dos du Chameau : aucune bordure devant elle (px)
 */
export const DRIFT_END = { x: 7327.8, y: 9898.1, r: 94 } as const;

const pastDrift = ({ a, b }: Curb) =>
  [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]].every(
    ([x, y]) => Math.hypot(x - DRIFT_END.x, y - DRIFT_END.y) > DRIFT_END.r
  );

export function curbsOf(hole: Hole): Curb[] {
  const out: Curb[] = [];
  const { green, half, lanes, look } = hole;
  const onLane = (x: number, y: number) =>
    lanes.some((lane) => awayFrom(lane, x, y) < half + 1);
  for (const lane of lanes) {
    for (const s of [1, -1]) {
      for (let k = 0; k + 1 < lane.length; k++) {
        const a = beside(lane, k, s, half + CURB_HALF);
        const b = beside(lane, k + 1, s, half + CURB_HALF);
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
        if (
          !inside(green, ...mid) &&
          (hole.id !== "evier" ||
            Math.hypot(mid[0] - FUNNEL.x, mid[1] - FUNNEL.y) > FUNNEL.r)
        ) {
          out.push(curb(a, b, look));
        }
      }
    }
  }
  const exit = TELL[hole.id].out;
  const ring =
    green.length > 0
      ? green
      : // (le bord de l'entonnoir : ouvert à l'est, au nord, à l'ouest, au sud)
        Array.from({ length: 40 }, (_, k): Spot => {
          const a = (k / 40) * Math.PI * 2;
          return [
            FUNNEL.x + Math.cos(a) * (FUNNEL.r + 4),
            FUNNEL.y + Math.sin(a) * (FUNNEL.r + 4),
          ];
        });
  const [cx, cy] = ring.reduce(
    ([x, y], p) => [x + p[0] / ring.length, y + p[1] / ring.length],
    [0, 0]
  );
  for (let k = 0; k < ring.length; k++) {
    const [a, b] = [ring[k], ring[(k + 1) % ring.length]];
    const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const free = exit
      ? offSegment([cx, cy], exit, mx, my) < WAY_OUT
      : Math.min(Math.abs(mx - cx), Math.abs(my - cy)) < WAY_OUT + 6;
    if (!free && !onLane(mx, my)) {
      out.push(curb(a, b, look));
    }
  }
  return out.filter(pastDrift);
}

/** Les flancs des planches, en brique jusqu'au sol : rien ne passe dessous */
const SKIRTS: readonly Curb[] = DECKS.flatMap((deck) => {
  const { line, half, rim, bank } = deck;
  const reach = half + rim + 1;
  const edge = (k: number, s: number): Point3 => [
    ...beside(line, k, s, reach),
    line[k][2] + (bank?.[k] ?? 0) * s * reach,
  ];
  const wall = (p: Point3, q: Point3): Curb => ({
    a: [p[0], p[1], GOLF_LEVEL],
    b: [q[0], q[1], GOLF_LEVEL],
    tall: Math.min(p[2], q[2]) - GOLF_LEVEL - 0.6,
    look: "mur",
  });
  const out: Curb[] = [];
  for (const s of [1, -1]) {
    for (let k = 0; k + 1 < line.length; k++) {
      const one = wall(edge(k, s), edge(k + 1, s));
      if (one.tall > 1) {
        out.push(one);
      }
    }
  }
  if (deck.lip) {
    // (sous la lèvre : un mur, du côté de la mare)
    const end = line.length - 1;
    // (franchi dès le bas de la dernière planche : il a l'épaisseur du kart, et la
    // planche monte encore au-dessus de lui)
    out.push({
      ...wall(edge(end, 1), edge(end, -1)),
      over: Math.min(line[end - 1][2], line[end][2]) - 1,
    });
  }
  return out;
});

/** Le tableau des scores : un muret haut */
export const BOARD = { x: 7748, y: 9632, wide: 58, tall: 34 } as const;

export const CURBS: readonly Curb[] = [
  ...HOLES.flatMap(curbsOf),
  ...SKIRTS,
  {
    a: [BOARD.x - BOARD.wide / 2, BOARD.y, GOLF_LEVEL],
    b: [BOARD.x + BOARD.wide / 2, BOARD.y, GOLF_LEVEL],
    tall: BOARD.tall,
    look: "rien",
  },
];

/** Une chose ronde qui arrête le kart (px) */
interface Post {
  x: number;
  y: number;
  r: number;
  tall: number;
}

/** Les pancartes des départs : à gauche de chaque allée, tournées vers qui arrive */
export const SIGNS: readonly {
  x: number;
  y: number;
  turn: number;
  number: number;
}[] = HOLES.map((hole, k) => {
  const lane = hole.lanes[0];
  const [x, y] = beside(lane, 0, 1, hole.half + 16);
  return {
    x,
    y,
    // (sa face vers -y dans son modèle)
    turn:
      Math.atan2(-(lane[1][1] - lane[0][1]), lane[1][0] - lane[0][0]) -
      Math.PI / 2,
    number: k + 1,
  };
});

/** Les voiturettes : x, y, leur cap (rad, monde), leur couleur */
export const CARTS: readonly (readonly [number, number, number, string])[] = [
  [7930, 9634, 0.4, "#e8574a"],
  [7962, 9646, 0.25, "#f2efe2"],
  [7996, 9652, 0.7, "#4c9bd6"],
  [7632, 9474, -1.2, "#f2c23e"],
  [8216, 9778, 2.2, "#f2efe2"],
];

export const FLAG = { x: 7955, y: 9585, r: 4, tall: 262 } as const;
/** La balle géante sur son tee */
export const BALL = { x: 7580, y: 9600, r: 42, foot: 7, tee: 30 } as const;
/** Le clubhouse, sa façade au sud */
export const CLUB = {
  x: 7850,
  y: 9588,
  wide: 104,
  deep: 46,
  tall: 30,
} as const;
/** Le moulin : on passe dedans ; ses jambes de part et d'autre du passage */
export const MILL = {
  x: 7905,
  y: 9275,
  /** Le sens du passage (rad, monde) */
  turn: Math.atan2(22, 125),
  gap: 27,
  wide: 54,
  deep: 40,
  arch: 46,
  tall: 116,
  hub: 112,
  blade: 64,
} as const;

/** Les lampes basses des greens et de la place */
export const LAMPS: readonly Spot[] = [
  [7470, 9400],
  [7596, 9500],
  [8060, 9190],
  [8160, 9222],
  [8056, 9570],
  [8172, 9470],
  [8118, 10_132],
  [8236, 10_094],
  [7790, 9958],
  [8000, 9960],
  [7788, 10_186],
  [8004, 10_186],
  [7284, 9862],
  [7420, 9800],
  [7780, 9646],
  [7916, 9716],
  [7240, 9500],
  [8386, 9736],
];
export const LAMP_TALL = 19;

const POSTS: readonly Post[] = [
  ...SIGNS.map(({ x, y }) => ({ x, y, r: 3, tall: 20 })),
  ...CARTS.map(([x, y]) => ({ x, y, r: 9, tall: 13 })),
  ...LAMPS.map(([x, y]) => ({ x, y, r: 2, tall: LAMP_TALL })),
  { ...FLAG },
];

/** Ce que porte un muret au kart : dans son épaisseur, sa largeur à lui comprise */
const BODY = 3;
const TILE = 128;
interface Solid {
  /** De combien (x, y) est dedans (px, ≤ 0 : dehors) */
  deep(x: number, y: number): number;
  /** La hauteur où l'on passe par-dessus */
  over: number;
}
/** Rangés par carreau : à chaque pas, une poignée seulement */
const TILES = new Map<number, Solid[]>();
const tileOf = (x: number, y: number) =>
  Math.floor(y / TILE) * 4096 + Math.floor(x / TILE);
function shelve(solid: Solid, x0: number, y0: number, x1: number, y1: number) {
  for (let i = Math.floor(x0 / TILE); i <= Math.floor(x1 / TILE); i++) {
    for (let j = Math.floor(y0 / TILE); j <= Math.floor(y1 / TILE); j++) {
      const key = j * 4096 + i;
      const tile = TILES.get(key) ?? [];
      tile.push(solid);
      TILES.set(key, tile);
    }
  }
}
for (const { a, b, tall, over } of CURBS) {
  const reach = CURB_HALF + BODY;
  shelve(
    {
      deep: (x, y) => reach - offSegment(a, b, x, y),
      over: over ?? Math.max(a[2], b[2]) + tall - 1,
    },
    Math.min(a[0], b[0]) - reach,
    Math.min(a[1], b[1]) - reach,
    Math.max(a[0], b[0]) + reach,
    Math.max(a[1], b[1]) + reach
  );
}
for (const post of POSTS) {
  const reach = post.r + BODY;
  shelve(
    {
      deep: (x, y) => reach - Math.hypot(x - post.x, y - post.y),
      over: GOLF_LEVEL + post.tall,
    },
    post.x - reach,
    post.y - reach,
    post.x + reach,
    post.y + reach
  );
}

/** Le kart ne peut pas aller là : une bordure, une pancarte. Déjà dedans, il en sort */
export function golfBlocks(
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
): boolean {
  const tile = TILES.get(tileOf(x, y));
  if (!tile) {
    return false;
  }
  for (const solid of tile) {
    const deep = solid.deep(x, y);
    if (deep <= 0 || racer.h >= solid.over) {
      continue;
    }
    if (deep > solid.deep(racer.x, racer.y)) {
      return true;
    }
  }
  return false;
}

/** Un rectangle tourné sur la carte (`u` le long de son cap, `v` à sa gauche) */
function box(
  x: number,
  y: number,
  turn: number,
  [u0, u1]: Spot,
  [v0, v1]: Spot
): [number, number][] {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return (
    [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ] as const
  ).map(([u, v]) => [x + u * c - v * s, y - (u * s + v * c)]);
}

/** Les murs hauts (la caméra les évite aussi) : le clubhouse, le moulin, le tee */
export function golfCrags(): Crag[] {
  const { gap, wide, deep, tall } = MILL;
  const leg = (v: Spot): Crag => ({
    kind: "mass",
    points: box(MILL.x, MILL.y, MILL.turn, [-deep / 2, deep / 2], v),
    top: GOLF_LEVEL + tall,
  });
  return [
    leg([gap, wide]),
    leg([-wide, -gap]),
    {
      kind: "mass",
      points: box(
        CLUB.x,
        CLUB.y,
        0,
        [-CLUB.wide / 2, CLUB.wide / 2],
        [-CLUB.deep / 2 - 12, CLUB.deep / 2]
      ),
      top: GOLF_LEVEL + CLUB.tall + 14,
    },
    {
      kind: "round",
      x: BALL.x,
      y: BALL.y,
      r: BALL.foot + 2,
      top: GOLF_LEVEL + BALL.tee,
    },
  ];
}

/** Les emprises où l'herbe ne pousse pas (x0, y0, x1, y1) */
export function golfGrassless(): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  const add = (points: readonly (readonly number[])[], more: number) =>
    out.push([
      Math.min(...points.map((p) => p[0])) - more,
      Math.min(...points.map((p) => p[1])) - more,
      Math.max(...points.map((p) => p[0])) + more,
      Math.max(...points.map((p) => p[1])) + more,
    ]);
  for (const { lanes, half, green } of HOLES) {
    for (const lane of lanes) {
      for (let k = 0; k + 1 < lane.length; k += 4) {
        // (moins large que l'allée en biais : une touffe au bord ne gêne pas)
        add(lane.slice(k, k + 5), half * 0.8);
      }
    }
    if (green.length > 0) {
      add(green, -5);
    }
  }
  add([[FUNNEL.x, FUNNEL.y]], FUNNEL.r * 0.9);
  add(
    BEND_LINE.filter((_, k) => k % 2 === 0),
    22
  );
  add(RAMP_LINE, 20);
  add([[CLUB.x, CLUB.y]], 48);
  return out;
}

/** Sur le golf : son nom à l'écran */
export const inGolf = (x: number, y: number, h: number) =>
  h < 260 && ((x - 7800) / 700) ** 2 + ((y - 9670) / 600) ** 2 < 1;

/**
 * Les repères de nuit, vus de loin : la pomme et le mât du drapeau, la balle géante, le
 * moyeu du moulin (x, y, hauteur, taille) ; le bout de ses ailes tourne (golf-view.ts)
 */
export const BEACONS: readonly (readonly [number, number, number, number])[] = [
  [FLAG.x, FLAG.y, GOLF_LEVEL + FLAG.tall + 6, 64],
  ...[0.8, 0.6, 0.4, 0.2].map(
    (k) => [FLAG.x, FLAG.y, GOLF_LEVEL + FLAG.tall * k, 26] as const
  ),
  [BALL.x, BALL.y, GOLF_LEVEL + BALL.tee + BALL.r, 110],
  [MILL.x, MILL.y, GOLF_LEVEL + MILL.hub, 40],
];

/** Tout ce qui a un halo la nuit : x, y, hauteur, taille */
export function golfLights(): [number, number, number, number][] {
  const z = GOLF_LEVEL;
  return [
    ...LAMPS.map(([x, y]): [number, number, number, number] => [
      x,
      y,
      z + LAMP_TALL + 2,
      17,
    ]),
    ...[-42, -21, 0, 21, 42].map((dx): [number, number, number, number] => [
      CLUB.x + dx,
      CLUB.y + CLUB.deep / 2 + 13,
      z + 20,
      12,
    ]),
    ...[-1, 1].map((s): [number, number, number, number] => [
      MILL.x + Math.cos(MILL.turn) * s * 24,
      MILL.y - Math.sin(MILL.turn) * s * 24,
      z + MILL.arch + 4,
      20,
    ]),
  ];
}
