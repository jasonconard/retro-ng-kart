import type { IslandDeck } from "../hub-platforms";
import type { ClimbWall, Crag } from "../progression/climber";

/**
 * LES PILOTIS DE BRUMEVASE, le village de pêcheurs du marais du sud-ouest : des maisons
 * de bois au-dessus d'une lagune, reliées par des passerelles où l'on roule, un raccourci
 * à deux sauts, une vigie de travers à la lanterne verte. tools/hub/brumevase.py creuse
 * la lagune et trace les sentiers (les mêmes nombres : LAGOON, FORD, ISLET, ROUNDS) ;
 * ici, ce que le jeu y pose. Pur : px de la carte, hauteurs en px au-dessus de la mer.
 * La vue : brumevase-view.ts ; le tout essayé sur la vraie île : brumevase.spec.ts.
 *
 * Trois façons d'y passer : la grand-rue, de la porte du nord à celle de l'est ou de
 * l'ouest ; le raccourci des deux sauts, au sud ; et l'eau, pour le kart amphibie : elle
 * mène à l'îlot du Héron, dans l'étang du nord-est.
 */

/** L'eau de la lagune ; le milieu du village, l'origine de son dessin */
export const LAGOON_LEVEL = 12.3;
export const BRUMEVASE = { x: 8400, y: 18_650 } as const;
/** Où on le trouve : sur sa place */
export const BRUMEVASE_PLACE = { x: 8350, y: 18_640 } as const;

type Spot = readonly [number, number];
type Point3 = readonly [number, number, number];

/** Le bord des passerelles, au-delà de ce qui se roule */
export const WALK_RIM = 6;
const WALK_STEP = 9;
/** Un étai tous les tant de pas ; ses pieds sous l'eau */
const PIER_EVERY = 7;
const PIER_FOOT = LAGOON_LEVEL - 3;

/** L'élan des sauts : d'où, vers où (unité), la hauteur de la lèvre */
const LEAP = { x: 8516, y: 18_786, ux: 0.8815, uy: -0.4722 } as const;
const [FLAT, LIP] = [32.8, 39.4];
const along = (s: number, z: number): Point3 => [
  LEAP.x + LEAP.ux * s,
  LEAP.y + LEAP.uy * s,
  z,
];
/** Le vide d'un saut, la passerelle entre les deux, sa montée à chaque bout */
export const GAP = 46;
const HALFWAY = 120;
const RISE = 26;
const [ONE, TWO, THREE] = [GAP, GAP + HALFWAY, GAP + HALFWAY + GAP];

interface Walk {
  id: string;
  half: number;
  way: readonly Point3[];
  /** Un point tous les tant (px) : serrés là où des passerelles s'y branchent */
  step?: number;
  lip?: "start" | "end";
  catch?: "start" | "end";
  land?: string;
}

const WALKS: readonly Walk[] = [
  {
    id: "brumevase-nord",
    half: 24,
    way: [
      [8316, 18_446, 17.4],
      [8318, 18_480, 22],
      [8324, 18_520, 30],
      [8334, 18_560, 33.6],
      [8340, 18_612, 34],
    ],
  },
  {
    id: "brumevase-place",
    half: 48,
    step: 4,
    way: [
      [8258, 18_634, 34],
      [8350, 18_640, 34],
      [8442, 18_634, 34],
    ],
  },
  {
    id: "brumevase-ouest",
    half: 24,
    way: [
      [8272, 18_634, 34],
      [8210, 18_620, 33.7],
      [8140, 18_636, 33],
      [8078, 18_684, 32],
      [8028, 18_744, 27.6],
      [7976, 18_806, 16.4],
    ],
  },
  {
    id: "brumevase-est",
    half: 24,
    way: [
      [8428, 18_634, 34],
      [8505, 18_650, 33.7],
      [8590, 18_634, 33],
      [8668, 18_588, 32.6],
      [8760, 18_566, 32],
      [8850, 18_566, 27],
      [8928, 18_575, 17.4],
    ],
  },
  // Le raccourci : une rampe, un saut, un bout de passerelle, un autre saut
  {
    id: "brumevase-sud",
    half: 23,
    way: [
      [8350, 18_676, 34],
      [8354, 18_720, 33.6],
      [8376, 18_764, 33],
      [8424, 18_801, FLAT],
      [8462, 18_808, FLAT],
      along(-RISE, FLAT),
      along(0, LIP),
    ],
    lip: "end",
    land: "brumevase-saut",
  },
  {
    id: "brumevase-saut",
    half: 23,
    way: [
      along(ONE, LIP),
      along(ONE + RISE, FLAT),
      along((ONE + TWO) / 2, FLAT),
      along(TWO - RISE, FLAT),
      along(TWO, LIP),
    ],
    lip: "end",
    catch: "start",
    land: "brumevase-retour",
  },
  {
    id: "brumevase-retour",
    half: 23,
    way: [
      along(THREE, LIP),
      along(THREE + RISE, FLAT),
      [8754, 18_650, 32.6],
      [8770, 18_612, 32.3],
      [8772, 18_570, 32],
    ],
    catch: "start",
  },
];

/** Une ligne douce par ces points (Catmull-Rom), un point tous les WALK_STEP px */
function smooth(
  way: readonly Point3[],
  step: number
): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let k = 0; k + 1 < way.length; k++) {
    const [a, b, c, d] = [k - 1, k, k + 1, k + 2].map(
      (n) => way[Math.min(way.length - 1, Math.max(0, n))]
    );
    const cuts = Math.max(
      1,
      Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)
    );
    // (une montée droite jusqu'à une lèvre : ses hauteurs ne se courbent pas)
    for (let i = 0; i < cuts; i++) {
      const t = i / cuts;
      const at = (n: 0 | 1) =>
        0.5 *
        (2 * b[n] +
          (c[n] - a[n]) * t +
          (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
          (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      out.push([at(0), at(1), b[2] + (c[2] - b[2]) * t]);
    }
  }
  out.push([...way.at(-1)!]);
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
    const [ax, ay] = line[k - 1];
    const [bx, by] = line[k];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.min(
      1,
      Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))
    );
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}

interface Laid extends Walk {
  line: [number, number, number][];
}
const LAID: readonly Laid[] = WALKS.map((walk) => ({
  ...walk,
  line: smooth(walk.way, walk.step ?? WALK_STEP),
}));

/** Le côté `s` (1 : la gauche de sa marche) d'une passerelle, à `off` px de son axe */
function beside(line: Laid["line"], k: number, s: number, off: number) {
  const a = line[Math.max(0, k - 1)];
  const b = line[Math.min(line.length - 1, k + 1)];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return {
    x: line[k][0] + ((b[1] - a[1]) / long) * off * s,
    y: line[k][1] + ((b[0] - a[0]) / long) * -off * s,
  };
}

/** Un point est-il sur la voie d'une autre passerelle ? */
const onOther = (own: string, x: number, y: number, more: number) =>
  LAID.some(
    ({ id, half, line }) => id !== own && awayFrom(line, x, y) < half + more
  );

/** Un garde-corps entre d'autant sur l'autre voie avant de s'arrêter (px) */
const JOIN = 1;
const SAMPLES = [0, 0.33, 0.67, 1];

/**
 * Les garde-corps d'une passerelle : partout, sauf où une autre s'y branche. Chaque
 * tronçon une seule fois, ses deux côtés ensemble (hub-platforms.ts garde le dernier)
 */
function railsOf(walk: Laid): [number, number, number][] {
  const out: [number, number, number][] = [];
  const last = walk.line.length - 1;
  const clear = (k: number, s: number) =>
    // (un bout qui dépasse un peu sur l'autre voie plutôt qu'un trou dans l'angle)
    SAMPLES.some((t) => {
      const p = beside(walk.line, k, s, walk.half + WALK_RIM);
      const q = beside(walk.line, k + 1, s, walk.half + WALK_RIM);
      return !onOther(
        walk.id,
        p.x + (q.x - p.x) * t,
        p.y + (q.y - p.y) * t,
        -JOIN
      );
    });
  for (let k = 0; k < last; k++) {
    const sides = (clear(k, 1) ? 1 : 0) + (clear(k, -1) ? 2 : 0);
    const run = out.at(-1);
    if (run && run[1] === k && run[2] === sides) {
      run[1] = k + 1;
    } else if (sides) {
      out.push([k, k + 1, sides]);
    }
  }
  return out;
}

const DECKS: readonly IslandDeck[] = LAID.map((walk) => {
  const { id, half, line, lip, land } = walk;
  const piers: number[][] = [];
  for (
    let k = 2;
    k < line.length - 1;
    k += PIER_EVERY * Math.round(WALK_STEP / (walk.step ?? WALK_STEP))
  ) {
    if (line[k][2] < LAGOON_LEVEL + 13) {
      continue;
    }
    const [x, y, z] = line[k];
    const feet = [1, -1].map((s) => beside(line, k, s, half + 2));
    piers.push([
      x,
      y,
      z,
      ...feet.flatMap((foot) => [foot.x, foot.y, PIER_FOOT]),
    ]);
  }
  return {
    id,
    style: "trestle",
    half,
    rim: WALK_RIM,
    line,
    rails: railsOf(walk),
    piers,
    ...(lip ? { lip, land } : {}),
    ...(walk.catch ? { catch: walk.catch, bothWays: true } : {}),
  };
});

/** Les passerelles posées par le jeu (hub-decks.ts les dessine, on les roule) */
export const brumevaseDecks = (): IslandDeck[] => [...DECKS];

/** Les bouts de la place, de part et d'autre des passerelles : des caisses empilées */
export const PILES: readonly { a: Spot; b: Spot }[] = (() => {
  const { line, half } = LAID.find((walk) => walk.id === "brumevase-place")!;
  return [0, line.length - 1].flatMap((k) =>
    [1, -1].map((s) => {
      const out = k === 0 ? 1 : -1;
      const other = LAID.find(
        (walk) => walk.id === (k === 0 ? "brumevase-ouest" : "brumevase-est")
      )!;
      // (au ras de la voie de l'autre, là où elle sort de la place)
      const end = line[k];
      const cross = other.line.reduce((p, q) =>
        Math.abs(p[0] - end[0]) < Math.abs(q[0] - end[0]) ? p : q
      );
      const side = Math.sign(beside(line, k, s, 1).y - end[1]);
      const x = end[0] - out * 5;
      return {
        a: [x, cross[1] + side * (other.half + 1)] as const,
        b: [x, end[1] + side * (half + WALK_RIM)] as const,
      };
    })
  );
})();
export const PILE_TALL = 9;

// ---- Les maisons ----

export type HouseKind = "cabane" | "etage" | "halle" | "etal";

export interface House {
  id: string;
  x: number;
  y: number;
  /** Ses côtés (px), la hauteur de ses murs */
  wide: number;
  deep: number;
  tall: number;
  /** Son plancher */
  floor: number;
  /** De combien elle est posée de travers (deg) */
  askew: number;
  kind: HouseKind;
  /** Ses couleurs (brumevase-models.ts) */
  tint: number;
}

export const HOUSES: readonly House[] = [
  {
    id: "porte",
    x: 8262,
    y: 18_538,
    wide: 44,
    deep: 32,
    tall: 21,
    floor: 33,
    askew: 9,
    kind: "etage",
    tint: 0,
  },
  {
    id: "filets",
    x: 8394,
    y: 18_541,
    wide: 36,
    deep: 30,
    tall: 17,
    floor: 31,
    askew: -7,
    kind: "cabane",
    tint: 1,
  },
  {
    id: "criee",
    x: 8232,
    y: 18_732,
    wide: 64,
    deep: 38,
    tall: 23,
    floor: 32,
    askew: 4,
    kind: "halle",
    tint: 2,
  },
  {
    id: "nasses",
    x: 8128,
    y: 18_569,
    wide: 34,
    deep: 28,
    tall: 16,
    floor: 32,
    askew: -13,
    kind: "cabane",
    tint: 3,
  },
  {
    id: "tordue",
    x: 8176,
    y: 18_696,
    wide: 28,
    deep: 26,
    tall: 28,
    floor: 30,
    askew: 16,
    kind: "etage",
    tint: 4,
  },
  {
    id: "passeur",
    x: 8016,
    y: 18_652,
    wide: 38,
    deep: 28,
    tall: 17,
    floor: 29,
    askew: 11,
    kind: "cabane",
    tint: 5,
  },
  {
    id: "fumoir",
    x: 8482,
    y: 18_565,
    wide: 40,
    deep: 30,
    tall: 19,
    floor: 33,
    askew: 12,
    kind: "cabane",
    tint: 2,
  },
  {
    id: "jumelle",
    x: 8562,
    y: 18_576,
    wide: 30,
    deep: 27,
    tall: 25,
    floor: 32,
    askew: -10,
    kind: "etage",
    tint: 1,
  },
  {
    id: "corde",
    x: 8448,
    y: 18_724,
    wide: 36,
    deep: 29,
    tall: 18,
    floor: 31,
    askew: -15,
    kind: "cabane",
    tint: 0,
  },
  {
    id: "bleue",
    x: 8542,
    y: 18_701,
    wide: 32,
    deep: 26,
    tall: 16,
    floor: 30,
    askew: 14,
    kind: "cabane",
    tint: 3,
  },
  {
    id: "anguille",
    x: 8648,
    y: 18_790,
    wide: 37,
    deep: 30,
    tall: 24,
    floor: 30,
    askew: -8,
    kind: "etage",
    tint: 5,
  },
  {
    id: "levant",
    x: 8842,
    y: 18_639,
    wide: 42,
    deep: 31,
    tall: 19,
    floor: 29,
    askew: 13,
    kind: "cabane",
    tint: 4,
  },
  {
    id: "etang",
    x: 8716,
    y: 18_506,
    wide: 34,
    deep: 30,
    tall: 22,
    floor: 31,
    askew: -9,
    kind: "etage",
    tint: 2,
  },
  {
    id: "etal",
    x: 8300,
    y: 18_712,
    wide: 26,
    deep: 14,
    tall: 15,
    floor: 33.4,
    askew: 0,
    kind: "etal",
    tint: 1,
  },
];

/** Ce qui déborde d'une maison autour de ses murs : son plancher */
export const PORCH = 5;

/** Le point des passerelles le plus proche de (x, y) */
function nearestWalk(x: number, y: number): Spot {
  let best: Spot = [x, y + 1];
  let least = Infinity;
  for (const { line } of LAID) {
    for (const [px, py] of line) {
      const away = Math.hypot(px - x, py - y);
      if (away < least) {
        least = away;
        best = [px, py];
      }
    }
  }
  return best;
}

/** Le cap de sa façade (rad, monde : 0 vers le nord, + vers l'ouest) : la passerelle */
export function houseTurn({ x, y, askew }: House): number {
  const [px, py] = nearestWalk(x, y);
  return Math.atan2(-(px - x), -(py - y)) + (askew * Math.PI) / 180;
}

/** Les coins d'une maison sur la carte, à `more` px de ses murs */
export function houseCorners(house: House, more = PORCH): [number, number][] {
  const a = houseTurn(house);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const [w, d] = [house.wide / 2 + more, house.deep / 2 + more];
  return [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ].map(([u, v]) => [house.x + u * c - v * s, house.y - (u * s + v * c)]);
}

/** La vigie, de travers : son pied, ses étages (décalés), sa lanterne tout en haut */
export const TOWER = {
  x: 8296,
  y: 18_806,
  r: 24,
  floor: 34,
  lamp: 196,
} as const;

// ---- Le rocher aux grenouilles ----

export const FROG_ROCK: ClimbWall = {
  id: "brumevase-grenouilles",
  x: 7862,
  y: 18_636,
  way: 270,
  base: 21,
  height: 76,
  width: 46,
  rock: 90,
  depth: 62,
  look: "lierre",
  treasure: {
    coins: 60,
    name: "Le garde-manger du Grand Croâ",
    at: [-24, 34],
  },
};
/** Le Grand Croâ, en pierre, à côté de son garde-manger (px sur la carte, son rayon) */
export const FROG_IDOL = { x: 7818, y: 18_618, r: 13, top: 97 } as const;

// ---- L'îlot du Héron ----

export const HERON_ISLET = { x: 8806, y: 18_300, r: 30, top: 15.6 } as const;
export const HERON_CHEST = {
  id: "brumevase-heron",
  name: "Le magot du héron",
  coins: 150,
  x: HERON_ISLET.x + 5,
  y: HERON_ISLET.y + 5,
  z: HERON_ISLET.top,
  /** Il s'ouvre vers le village (deg, comme un kart) */
  way: 220,
} as const;
const CHEST_REACH = 15;

/** Le coffre de l'îlot à portée du kart (null : non) */
export const brumevaseChestAt = (x: number, y: number, h: number) =>
  Math.abs(h - HERON_CHEST.z) < 7 &&
  Math.hypot(x - HERON_CHEST.x, y - HERON_CHEST.y) < CHEST_REACH
    ? HERON_CHEST
    : null;

/** Ce qui arrête le kart : les maisons et leurs pilotis, la vigie, la statue */
export function brumevaseCrags(): Crag[] {
  return [
    ...HOUSES.map((house): Crag => ({
      kind: "mass",
      points: houseCorners(house),
      top: house.floor + (house.kind === "etal" ? 0 : house.tall + 5),
    })),
    ...PILES.map(({ a, b }): Crag => ({
      kind: "mass",
      points: [
        [a[0] - 3, a[1]],
        [a[0] + 3, a[1]],
        [b[0] + 3, b[1]],
        [b[0] - 3, b[1]],
      ],
      top: 34 + PILE_TALL,
    })),
    {
      kind: "round",
      x: TOWER.x,
      y: TOWER.y,
      r: TOWER.r,
      top: TOWER.floor + 84,
    },
    { kind: "round", ...FROG_IDOL, top: FROG_IDOL.top + 21 },
  ];
}

// ---- Les lanternes ----

/** Une lanterne : sa place sur la carte, sa hauteur, son éclat, sa couleur */
export interface Lantern {
  x: number;
  y: number;
  z: number;
  size: number;
  green?: boolean;
}

const POST_EVERY = 9;
/** Un poteau de lanterne : la hauteur de sa lampe au-dessus de la passerelle */
export const POST_LAMP = 17;
/** Au-delà du garde-corps */
const POST_OUT = 3;

/** Dans une maison ou contre elle */
const inHouse = (x: number, y: number) =>
  HOUSES.some((house) => {
    const a = houseTurn(house);
    const [dx, dy] = [x - house.x, -(y - house.y)];
    const u = dx * Math.cos(a) + dy * Math.sin(a);
    const v = dy * Math.cos(a) - dx * Math.sin(a);
    return (
      Math.abs(u) < house.wide / 2 + PORCH + 4 &&
      Math.abs(v) < house.deep / 2 + PORCH + 4
    );
  });

/** Le long des passerelles, d'un côté puis de l'autre, jamais à un branchement */
export const POSTS: readonly Lantern[] = LAID.flatMap(
  ({ id, half, line, step }) => {
    const out: Lantern[] = [];
    let side = 1;
    for (
      let k = 3;
      k < line.length - 2;
      k += POST_EVERY * Math.round(WALK_STEP / (step ?? WALK_STEP))
    ) {
      side = -side;
      for (const s of [side, -side]) {
        const { x, y } = beside(line, k, s, half + WALK_RIM + POST_OUT);
        if (
          !onOther(id, x, y, 10) &&
          !inHouse(x, y) &&
          Math.hypot(x - TOWER.x, y - TOWER.y) > TOWER.r + 6
        ) {
          out.push({ x, y, z: line[k][2] + POST_LAMP, size: 15 });
          break;
        }
      }
    }
    return out;
  }
);

/** Les trois portes : là où une passerelle quitte la rive */
export const GATES: readonly {
  x: number;
  y: number;
  z: number;
  way: number;
}[] = (
  [
    ["brumevase-nord", 1, 1],
    ["brumevase-ouest", -2, -1],
    ["brumevase-est", -2, -1],
  ] as const
).map(([id, at, step]) => {
  const { line } = LAID.find((walk) => walk.id === id)!;
  const here = line.at(at)!;
  const next = line.at(at + step * 2)!;
  return {
    x: here[0],
    y: here[1],
    z: here[2],
    way: Math.atan2(next[0] - here[0], -(next[1] - here[1])),
  };
});
export const GATE_TALL = 37;

/** Les lampes de papier posées sur l'eau, chacune sur son petit radeau */
export const FLOATING: readonly Spot[] = (
  [
    [8088, 18_600],
    [8066, 18_752],
    [8196, 18_575],
    [8318, 18_716],
    [8268, 18_776],
    [8408, 18_752],
    [8500, 18_716],
    [8524, 18_602],
    [8600, 18_698],
    [8636, 18_640],
    [8716, 18_628],
    [8764, 18_516],
    [8802, 18_680],
    [8740, 18_440],
    [8772, 18_396],
    [8850, 18_352],
  ] as const
).filter(([x, y]) => !inHouse(x, y));

/** Toutes les lumières qui ont un halo la nuit */
export function brumevaseLanterns(): Lantern[] {
  return [
    ...POSTS,
    ...FLOATING.map(([x, y]) => ({ x, y, z: LAGOON_LEVEL + 3.4, size: 13 })),
    ...GATES.flatMap(({ x, y, z, way }) =>
      [-1, 1].map((s) => ({
        x: x + Math.cos(way) * s * 21,
        y: y + Math.sin(way) * s * 21,
        z: z + GATE_TALL - 8,
        size: 16,
      }))
    ),
    { x: TOWER.x, y: TOWER.y, z: TOWER.lamp, size: 74, green: true },
    {
      x: HERON_ISLET.x - 15,
      y: HERON_ISLET.y - 8,
      z: HERON_ISLET.top + 21,
      size: 20,
      green: true,
    },
  ];
}

/** Dans le village ou sur sa lagune : son nom à l'écran */
export const inBrumevase = (x: number, y: number, h: number) =>
  h < 250 && ((x - 8410) / 560) ** 2 + ((y - 18_600) / 330) ** 2 < 1;
