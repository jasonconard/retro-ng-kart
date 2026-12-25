import type { Racer } from "../../models/racer";
import type { IslandDeck } from "../hub-platforms";
import type { Crag } from "../progression/climber";
import ground from "./sandworm-ground.json";

/**
 * LE GRAND DORMEUR, un ver des sables long d'un demi-kilomètre qui dort dans le désert du
 * centre : son dos sort des dunes en trois arches. On roule dessus, de la queue au museau, et
 * dessous ; autour de lui, une cuvette de sable et deux lignes de dunes à sauter l'une après
 * l'autre. Le sol est creusé par tools/hub/sandworm.py ; les mêmes nombres,
 * sandworm-ground.json. Pur : px de la carte, hauteurs en px. La vue : sandworm-view.ts ; le
 * tout roulé sur la vraie île : sandworm.spec.ts.
 */

export type Spot = readonly [number, number];
type Spots = readonly (readonly number[])[];

export const SAND = ground.level;
/** Le milieu du lieu, l'origine de son dessin ; où on le trouve : au campement */
export const WORM = { x: 17_640, y: 13_860 } as const;
export const WORM_PLACE = { x: 17_600, y: 13_850 } as const;
const CELL = 16;

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => {
  const k = clamp(t);
  return k * k * (3 - 2 * k);
};

// ---- Les dunes ----

export interface DuneLine {
  id: string;
  /** Le sens où elle se saute (unité, carte) */
  way: Spot;
  crests: readonly Spot[];
}
export const LINES = ground.lines as unknown as readonly DuneLine[];
export const CARAVAN = LINES[0];
const DUNE = ground.dune;
/** Les fanions d'une crête, de part et d'autre (px) */
export const FLAG_OFF = 66;

/** Une dune en croissant : montée douce, crête nette, revers en creux (sandworm.py : la même) */
function duneZ(line: DuneLine, crest: Spot, x: number, y: number): number {
  const [wx, wy] = line.way;
  const [dx, dy] = [x - crest[0], y - crest[1]];
  const v = Math.abs(dy * wx - dx * wy);
  if (v > DUNE.half + DUNE.fade) {
    return 0;
  }
  const u = dx * wx + dy * wy - DUNE.bow * v * v;
  if (u <= -DUNE.up || u >= DUNE.down) {
    return 0;
  }
  const rise =
    u < 0
      ? (1 + u / DUNE.up) ** 1.5
      : 0.5 + 0.5 * Math.cos((Math.PI * u) / DUNE.down);
  return DUNE.tall * rise * (1 - ease((v - DUNE.half) / DUNE.fade));
}

/** Le sol de la cuvette (sandworm.py sand_ground : le même) */
export function groundZ(x: number, y: number): number {
  let z = SAND;
  for (const line of LINES) {
    for (const crest of line.crests) {
      z += duneZ(line, crest, x, y);
    }
  }
  for (const [cx, cy, rx, ry, turn, tall] of ground.mounds) {
    const a = (turn * Math.PI) / 180;
    const [dx, dy] = [x - cx, y - cy];
    const out = Math.hypot(
      (dx * Math.cos(a) + dy * Math.sin(a)) / rx,
      (dy * Math.cos(a) - dx * Math.sin(a)) / ry
    );
    if (out < 1) {
      z += tall * (0.5 + 0.5 * Math.cos(Math.PI * out));
    }
  }
  return z;
}

/** Dans la cuvette, là où le sol est celui-là (1 : à son bord) */
export function inBasin(x: number, y: number): number {
  const { basin } = ground;
  return (
    (Math.abs((x - basin.x) / basin.rx) ** basin.power +
      Math.abs((y - basin.y) / basin.ry) ** basin.power) **
    (1 / basin.power)
  );
}

/** Un nœud de la grille de l'île, arrondi comme elle le garde */
const nodeZ = (i: number, j: number) =>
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

// ---- Le ver ----

/** Une ligne douce par ces points (Catmull-Rom), à pas réguliers de `step` px environ */
export function smooth(way: Spots, step: number): [number, number][] {
  const fine: [number, number][] = [];
  for (let k = 0; k + 1 < way.length; k++) {
    const [a, b, c, d] = [k - 1, k, k + 1, k + 2].map(
      (n) => way[Math.min(way.length - 1, Math.max(0, n))]
    );
    for (let i = 0; i < 40; i++) {
      const t = i / 40;
      const at = (n: 0 | 1) =>
        0.5 *
        (2 * b[n] +
          (c[n] - a[n]) * t +
          (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
          (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      fine.push([at(0), at(1)]);
    }
  }
  fine.push([way.at(-1)![0], way.at(-1)![1]]);
  const long = [0];
  for (let k = 1; k < fine.length; k++) {
    long.push(
      long[k - 1] +
        Math.hypot(fine[k][0] - fine[k - 1][0], fine[k][1] - fine[k - 1][1])
    );
  }
  const cuts = Math.round(long.at(-1)! / step);
  const out: [number, number][] = [];
  let k = 1;
  for (let n = 0; n <= cuts; n++) {
    const s = (long.at(-1)! * n) / cuts;
    while (k < long.length - 1 && long[k] < s) {
      k++;
    }
    const t = (s - long[k - 1]) / (long[k] - long[k - 1] || 1);
    out.push([
      fine[k - 1][0] + (fine[k][0] - fine[k - 1][0]) * t,
      fine[k - 1][1] + (fine[k][1] - fine[k - 1][1]) * t,
    ]);
  }
  return out;
}

/** Une ligne en relief adoucie de même : chaque nombre d'un point (x, y, hauteur, rayon...) */
export function soften(way: Spots, cuts: number): number[][] {
  const out: number[][] = [];
  for (let k = 0; k + 1 < way.length; k++) {
    const [a, b, c, d] = [k - 1, k, k + 1, k + 2].map(
      (n) => way[Math.min(way.length - 1, Math.max(0, n))]
    );
    for (let i = 0; i < cuts; i++) {
      const t = i / cuts;
      out.push(
        b.map(
          (v, n) =>
            0.5 *
            (2 * v +
              (c[n] - a[n]) * t +
              (2 * a[n] - 5 * v + 4 * c[n] - d[n]) * t * t +
              (3 * v - a[n] - 3 * c[n] + d[n]) * t ** 3)
        )
      );
    }
  }
  out.push([...way.at(-1)!]);
  return out;
}

const STEP = 10;
/** L'échine, de la queue au museau, un point tous les STEP px */
export const SPINE = smooth(ground.worm.path, STEP);
export const SPINE_LONG = (SPINE.length - 1) * STEP;

/** Une bosse du dos : d'où à où (px sur l'échine), sa hauteur, le rayon du corps */
export interface Hump {
  from: number;
  long: number;
  tall: number;
  r: number;
}
export const HUMPS: readonly Hump[] = ground.worm.humps;
/** La grande arche */
export const ARCH = HUMPS[1];

/** Un quart de sa demi-longueur pour quitter le sable, autant pour s'arrondir en haut */
const BEND = 0.25;
/** Le profil d'une bosse : 0 à ses pieds, 1 au milieu ; sa pente reste la même entre deux */
function humpShare(q: number): number {
  const slope = 1 / (1 - BEND);
  if (q < BEND) {
    return (slope * q * q) / (2 * BEND);
  }
  if (q > 1 - BEND) {
    return 1 - (slope * (1 - q) ** 2) / (2 * BEND);
  }
  return slope * (q - BEND / 2);
}

/** Le dessus de la tête et la pointe du museau (px sur l'échine) : de l'une à l'autre */
export const HEAD = {
  from: 1755,
  crown: 1850,
  tip: SPINE_LONG,
  tall: 41,
  r: 41,
} as const;

/** Le dessus du dos, au-dessus du sable, à `s` px de la queue (≤ 0 : sous le sable) */
export function backZ(s: number): number {
  let z = 0;
  for (const { from, long, tall } of HUMPS) {
    const q = 1 - Math.abs((s - from) / (long / 2) - 1);
    if (q > 0) {
      z = Math.max(z, tall * humpShare(q));
    }
  }
  if (s > HEAD.from - 120) {
    // (la nuque remonte vers le front, le museau descend jusqu'au sable)
    const up = ease((s - HEAD.from + 120) / (HEAD.crown - HEAD.from + 120));
    const down = 1 - ease((s - HEAD.crown - 12) / (HEAD.tip - HEAD.crown - 12));
    z = Math.max(z, HEAD.tall * (s < HEAD.crown ? up : down));
  }
  return z;
}

/** Le rayon du corps à `s` px de la queue */
export function girth(s: number): number {
  const knots: Spots = [
    [0, 26],
    [HUMPS[0].from + HUMPS[0].long / 2, HUMPS[0].r],
    [ARCH.from + ARCH.long / 2, ARCH.r],
    [HUMPS[2].from + HUMPS[2].long / 2, HUMPS[2].r],
    [HEAD.from, HEAD.r - 5],
    [HEAD.crown, HEAD.r],
    [HEAD.tip, 35],
  ];
  let k = 1;
  while (k < knots.length - 1 && s > knots[k][0]) {
    k++;
  }
  const [a, b] = [knots[k - 1], knots[k]];
  return a[1] + (b[1] - a[1]) * ease((s - a[0]) / (b[0] - a[0]));
}
/** Son épaisseur : un peu aplati */
export const thick = (s: number) => girth(s) * 1.5;

/** Le côté `side` (1 : la gauche de sa marche) de l'échine, à `off` px */
export function besideSpine(s: number, side: number): [number, number] {
  const t = Math.min(SPINE.length - 1.001, Math.max(0, s / STEP));
  const k = Math.floor(t);
  const [a, b] = [SPINE[k], SPINE[k + 1]];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [
    a[0] + (b[0] - a[0]) * (t - k) + ((b[1] - a[1]) / long) * side,
    a[1] + (b[1] - a[1]) * (t - k) - ((b[0] - a[0]) / long) * side,
  ];
}

/** Le dos se roule : trois tabliers, sans bord ; les écailles larges d'autant */
const FLAT = 4;
export const backHalf = (s: number) => girth(s) - FLAT;
const RIDES: readonly (readonly [string, number, number])[] = [
  ["ver-queue", HUMPS[0].from, HUMPS[0].from + HUMPS[0].long],
  ["ver-arche", ARCH.from, ARCH.from + ARCH.long],
  ["ver-tete", HUMPS[2].from, HEAD.tip],
];
const DECKS: readonly IslandDeck[] = RIDES.map(([id, from, to]) => {
  const cuts = Math.round((to - from) / STEP);
  const line = Array.from({ length: cuts + 1 }, (_, k) => {
    const s = from + ((to - from) * k) / cuts;
    const [x, y] = besideSpine(s, 0);
    return [x, y, SAND + 0.2 + backZ(s)] as [number, number, number];
  });
  return {
    id,
    style: "stone",
    half: Math.min(
      ...line.map((_, k) => backHalf(from + ((to - from) * k) / cuts))
    ),
    rim: 0,
    line,
    rails: [],
    piers: [],
  };
});
/** Le dos du ver, pour les roues (hub-tunnels.ts) ; c'est sandworm-models.ts qui le dessine */
export const sandwormDecks = (): IslandDeck[] => [...DECKS];

// ---- La queue, dressée hors du sable ----

/** Elle sort du sable, se dresse et se recourbe : x, y, hauteur au-dessus du sable, rayon */
const TAIL_KNOTS: readonly (readonly [number, number, number, number])[] = [
  [17_052, 13_548, -24, 20],
  [17_020, 13_572, 2, 19.5],
  [16_998, 13_604, 30, 17.5],
  [16_990, 13_640, 62, 15],
  [17_000, 13_676, 91, 12],
  [17_024, 13_704, 110, 8.5],
  [17_050, 13_720, 114, 5],
  [17_068, 13_728, 106, 1.5],
];
/** La même, adoucie : `cuts` tranches entre deux points */
export const TAIL = soften(TAIL_KNOTS, 4);
/** La grande lanterne pendue à son dard : x, y, hauteur au-dessus du sable */
export const TAIL_TIP = { x: 17_068, y: 13_728, z: 106 } as const;

// ---- Le campement ----

export const CAMP = {
  x: ground.camp[0],
  y: ground.camp[1],
  r: ground.camp[2],
} as const;
export const FIRE = { x: 17_590, y: 13_812 } as const;
/** Les tentes : x, y, leur porte (rad, monde), leur taille, leurs couleurs */
export const TENTS: readonly {
  x: number;
  y: number;
  turn: number;
  size: number;
  look: number;
}[] = [
  { x: 17_600, y: 13_732, turn: 0, size: 1.35, look: 0 },
  { x: 17_668, y: 13_752, turn: -0.75, size: 1, look: 1 },
  { x: 17_694, y: 13_814, turn: -1.5, size: 1.1, look: 2 },
  { x: 17_532, y: 13_746, turn: 0.7, size: 1.05, look: 3 },
];
export const TENT = { wide: 26, deep: 18, tall: 15 } as const;
/** Les perches de la guirlande, autour du feu */
export const POLES: readonly Spot[] = [
  [17_546, 13_790],
  [17_566, 13_764],
  [17_632, 13_770],
  [17_652, 13_800],
  [17_640, 13_852],
  [17_600, 13_872],
  [17_552, 13_856],
];
export const POLE_TALL = 17;
/** Les dromadaires : x, y, leur cap (rad, monde), couchés ou debout */
export const CAMELS: readonly {
  x: number;
  y: number;
  turn: number;
  rests: boolean;
}[] = [
  { x: 17_716, y: 13_862, turn: 0.5, rests: true },
  { x: 17_734, y: 13_880, turn: 0.9, rests: true },
  { x: 17_700, y: 13_886, turn: 0.2, rests: false },
  { x: 17_494, y: 13_720, turn: 2.4, rests: false },
];

/** Une chose ronde qui arrête le kart (px) */
const POSTS: readonly { x: number; y: number; r: number; tall: number }[] = [
  ...POLES.map(([x, y]) => ({ x, y, r: 0.8, tall: POLE_TALL })),
  ...CAMELS.map(({ x, y }) => ({ x, y, r: 3, tall: 8 })),
  { ...FIRE, r: 4, tall: 6 },
];

/** Ce que porte un corps au kart : sa demi-largeur à lui */
const BODY = 3;
/** Un kart plus bas que ça sous le ventre y touche */
const KART_TALL = 9;
/** Le dos ne fait mur que là où il est trop haut pour qu'on y monte de côté */
const LOW = 5;

/** Au plus près de l'échine : à combien de la queue, et de l'axe (px) */
export function onSpine(x: number, y: number): { s: number; off: number } {
  let [best, at] = [Infinity, 0];
  for (let k = 0; k + 1 < SPINE.length; k++) {
    const [a, b] = [SPINE[k], SPINE[k + 1]];
    if (Math.abs(a[0] - x) > 80 || Math.abs(a[1] - y) > 80) {
      continue;
    }
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy));
    const off = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
    if (off < best) {
      best = off;
      at = (k + t) * STEP;
    }
  }
  return { s: at, off: best };
}

/** De combien (x, y) est dans le corps, à la hauteur `h` (px, ≤ 0 : dehors) */
function bodyDeep(x: number, y: number, h: number): number {
  const { s, off } = onSpine(x, y);
  if (off > 60) {
    return 0;
  }
  const top = backZ(s);
  if (
    top < LOW ||
    // (sur le dos, ou au-dessus)
    h > SAND + top - LOW ||
    // (sous l'arche)
    h + KART_TALL < SAND + top - thick(s)
  ) {
    return 0;
  }
  return girth(s) + BODY - off;
}

/** Le kart ne peut pas aller là : le flanc du ver, une perche. Déjà dedans, il en sort */
export function sandwormBlocks(
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
): boolean {
  if (Math.abs(x - WORM.x) > 720 || Math.abs(y - WORM.y) > 520) {
    return false;
  }
  const deep = bodyDeep(x, y, racer.h);
  if (deep > 0 && deep > bodyDeep(racer.x, racer.y, racer.h)) {
    return true;
  }
  return POSTS.some((post) => {
    const off = Math.hypot(x - post.x, y - post.y);
    return (
      off < post.r + BODY &&
      racer.h < SAND + post.tall &&
      off < Math.hypot(racer.x - post.x, racer.y - post.y)
    );
  });
}

/** Un rectangle tourné sur la carte (`u` le long de son cap, `v` à sa gauche) */
export function box(
  x: number,
  y: number,
  turn: number,
  half: Spot
): [number, number][] {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return (
    [
      [-half[0], -half[1]],
      [half[0], -half[1]],
      [half[0], half[1]],
      [-half[0], half[1]],
    ] as const
  ).map(([u, v]) => [x + u * c - v * s, y - (u * s + v * c)]);
}

/** Les masses pleines (la caméra les évite aussi) : les tentes, le pied de la queue */
export function sandwormCrags(): Crag[] {
  return [
    ...TENTS.map(({ x, y, turn, size }): Crag => ({
      kind: "mass",
      points: box(x, y, turn, [(TENT.wide / 2) * size, (TENT.deep / 2) * size]),
      top: SAND + TENT.tall * size,
    })),
    ...TAIL_KNOTS.filter(([, , z, r]) => z - r < KART_TALL).map(
      ([x, y, z, r]): Crag => ({
        kind: "round",
        x,
        y,
        r: Math.sqrt(Math.max(0, r * r - Math.min(z, r - 9) ** 2)) + BODY,
        top: SAND + Math.max(8, z + r),
      })
    ),
  ];
}

/** Les emprises où l'herbe ne pousse pas (x0, y0, x1, y1) */
export const WORM_GRASSLESS: readonly [number, number, number, number][] = [
  [CAMP.x - 90, CAMP.y - 100, CAMP.x + 130, CAMP.y + 90],
];

/** Chez le Grand Dormeur : son nom à l'écran */
export const inSandworm = (x: number, y: number, h: number) =>
  h < 420 && inBasin(x, y) < 1;

// ---- Les lumières ----

/** Les lanternes des nomades, pendues au flanc du ver : s, côté */
export const FLANK_LAMPS: readonly Spot[] = RIDES.flatMap(([, from, to]) => {
  const out: Spot[] = [];
  for (let s = from + 95; s < to - 85; s += 62) {
    out.push([s, out.length % 2 ? 1 : -1]);
  }
  return out;
});
/** Une lanterne du flanc : x, y, hauteur au-dessus de la mer */
export function flankLamp([s, side]: Spot): [number, number, number] {
  const [x, y] = besideSpine(s, side * (girth(s) + 3));
  return [x, y, SAND + backZ(s) - 6];
}
/** La lanterne géante, pendue sous la grande arche : son milieu */
export const GREAT_LAMP = (() => {
  const s = ARCH.from + ARCH.long / 2;
  const [x, y] = besideSpine(s, 0);
  return { x, y, z: SAND + ARCH.tall - thick(s) - 13, r: 6 };
})();
/** Les deux mâts plantés au plus haut du dos, de part et d'autre : leur pomme */
export const MASTS: readonly (readonly [number, number, number])[] = [
  -1, 1,
].map((side) => {
  const s = ARCH.from + ARCH.long / 2;
  const [x, y] = besideSpine(s, side * (girth(s) - 1));
  return [x, y, SAND + ARCH.tall + 62];
});

/** Les fanions d'une crête de la ligne : leur pied, de part et d'autre */
export const crestFlags = (k: number): [Spot, Spot] => {
  const [[x, y], [wx, wy]] = [CARAVAN.crests[k], CARAVAN.way];
  return [
    [x - wy * FLAG_OFF, y + wx * FLAG_OFF],
    [x + wy * FLAG_OFF, y - wx * FLAG_OFF],
  ];
};
export const FLAG_TALL = 30;

/** Les repères de nuit, vus de loin : x, y, hauteur, taille */
export const BEACONS: readonly (readonly [number, number, number, number])[] = [
  [TAIL_TIP.x, TAIL_TIP.y, SAND + TAIL_TIP.z - 16, 92],
  ...MASTS.map(([x, y, z]) => [x, y, z, 74] as const),
  [GREAT_LAMP.x, GREAT_LAMP.y, GREAT_LAMP.z, 84],
  [FIRE.x, FIRE.y, SAND + 9, 100],
  ...[ARCH.from + 190, ARCH.from + ARCH.long - 190].map((s) => {
    const [x, y] = besideSpine(s, 0);
    return [x, y, SAND + backZ(s) + 4, 44] as const;
  }),
  ...[HUMPS[0].from + HUMPS[0].long / 2].map((s) => {
    const [x, y] = besideSpine(s, 0);
    return [x, y, SAND + backZ(s) + 4, 54] as const;
  }),
];

/** Tout ce qui a un petit halo la nuit : x, y, hauteur, taille */
export function sandwormLights(): [number, number, number, number][] {
  return [
    ...FLANK_LAMPS.map((one): [number, number, number, number] => [
      ...flankLamp(one),
      15,
    ]),
    ...POLES.map(([x, y]): [number, number, number, number] => [
      x,
      y,
      SAND + POLE_TALL,
      13,
    ]),
    ...TENTS.map(({ x, y, turn, size }): [number, number, number, number] => [
      x + Math.sin(turn) * TENT.deep * size * 0.62,
      y + Math.cos(turn) * TENT.deep * size * 0.62,
      SAND + 7,
      16,
    ]),
  ];
}
