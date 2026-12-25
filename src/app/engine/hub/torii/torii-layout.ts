import type { IslandDeck } from "../hub-platforms";
import type { ClimbWall, Crag } from "../progression/climber";
import { jitter } from "../progression/climb-models";

/**
 * L'ALLÉE DES MILLE TORIIS, sur la côte nord-ouest : un chemin en terrasse sous des
 * portiques rouges, du sentier du Renard blanc à celui des pêcheurs ; une pagode sur son
 * cap ; quatre sauts de rocher en rocher par-dessus la baie ; le torii géant, les pieds dans
 * la mer, au bout d'un gué ; l'îlot du Gong entre deux ponts en arc ; sept cloches à faire
 * sonner. tools/hub/torii_coast.py pose le sol (les mêmes nombres : WAY, SPUR, FORD,
 * ROUNDS) ; ici, ce que le jeu y pose. Pur : px de la carte, hauteurs au-dessus de la mer.
 * La vue : torii-view.ts ; le tout essayé sur la vraie île : torii.spec.ts.
 */

type Point3 = readonly [number, number, number];
type Line = [number, number, number][];

/** L'origine de ses modèles ; où on le trouve (carnet) */
export const TORII_HOME = { x: 8400, y: 1700 } as const;

export const WAY_HALF = 14;
/** L'allée : x, y, sa hauteur */
export const WAY: readonly Point3[] = [
  [7085, 2668, 172.4],
  [7146, 2588, 166],
  [7170, 2490, 151],
  [7138, 2390, 134],
  [7075, 2300, 117],
  [7038, 2205, 101],
  [7055, 2105, 85],
  [7120, 2030, 70],
  [7212, 1998, 60],
  [7300, 2005, 56],
  [7430, 2000, 53],
  [7560, 1985, 52.5],
  [7690, 1970, 54],
  [7800, 1925, 54],
  [7875, 1855, 51],
  [7925, 1780, 45.5],
  [8005, 1700, 38],
  [8110, 1630, 30],
  [8235, 1570, 24.5],
  [8360, 1525, 21],
  [8480, 1470, 17.5],
  [8600, 1435, 14.5],
  [8740, 1430, 13],
  [8880, 1435, 11.5],
  [9010, 1405, 8.5],
  [9140, 1370, 6.5],
  [9280, 1385, 5.5],
  [9420, 1375, 5],
  [9550, 1365, 5],
  [9650, 1420, 6.5],
  [9705, 1515, 9.5],
  [9780, 1610, 12.5],
  [9880, 1690, 15.5],
  [9985, 1765, 19],
  [10_075, 1860, 23],
  [10_135, 1955, 27],
  [10_196, 2041, 30.1],
];
/** De l'allée à la cour de la pagode, puis de la cour à l'élan des sauts, le long du bord */
export const SPUR: readonly Point3[] = [
  [7072, 2084, 81],
  [7010, 2020, 69],
  [6935, 1945, 56],
  [6872, 1898, 48.5],
  [6862, 1880, 48],
  [6935, 1876, 49.5],
  [7040, 1888, 54],
  [7150, 1889, 55.2],
];
/** Le gué : une boucle depuis la plage, sous le torii géant */
export const FORD: readonly (readonly [number, number])[] = [
  [8655, 1432],
  [8720, 1375],
  [8755, 1310],
  [8765, 1215],
  [8795, 1135],
  [8865, 1095],
  [8935, 1135],
  [8965, 1215],
  [8980, 1300],
  [9010, 1360],
  [9050, 1396],
];
/** Les sols aplanis : x, y, rayon, hauteur (la cour, l'élan des sauts, la paroi, les maisons) */
export const ROUNDS: readonly (readonly [number, number, number, number])[] = [
  [6812, 1864, 46, 48],
  [7152, 1889, 30, 55.2],
  [9400, 1470, 60, 6],
  [7205, 2236, 22, 104],
  [7552, 2066, 22, 64],
  [8286, 1646, 22, 34],
  [9868, 1806, 22, 19],
];

/** Une ligne douce par ces points (Catmull-Rom), comme torii_coast.py `smooth` */
export function smooth(
  points: readonly (readonly number[])[],
  step = 14
): Line {
  const out: Line = [];
  for (let k = 0; k + 1 < points.length; k++) {
    const [a, b, c, d] = [k - 1, k, k + 1, k + 2].map(
      (n) => points[Math.min(points.length - 1, Math.max(0, n))]
    );
    const cuts = Math.max(
      1,
      Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)
    );
    for (let i = 0; i < cuts; i++) {
      const t = i / cuts;
      const at = (n: number) => {
        const [p, q, r, s] = [a, b, c, d].map((one) => one[n] ?? 0);
        return (
          0.5 *
          (2 * q +
            (r - p) * t +
            (2 * p - 5 * q + 4 * r - s) * t * t +
            (3 * q - p - 3 * r + s) * t ** 3)
        );
      };
      out.push([at(0), at(1), at(2)]);
    }
  }
  const end = points.at(-1)!;
  out.push([end[0], end[1], end[2] ?? 0]);
  return out;
}

export const ALLEY = smooth(WAY);
export const COURT_WAY = smooth(SPUR);
export const FORD_WAY = smooth(FORD);

/** La distance d'un point à une ligne */
export function awayFrom(
  line: readonly (readonly number[])[],
  x: number,
  y: number
): number {
  let best = Infinity;
  for (let k = 1; k < line.length; k++) {
    const [ax, ay] = line[k - 1];
    const [dx, dy] = [line[k][0] - ax, line[k][1] - ay];
    const t = Math.min(
      1,
      Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))
    );
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}

const runOf = (line: Line) => {
  const run = [0];
  for (let k = 1; k < line.length; k++) {
    run.push(
      run[k - 1] +
        Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1])
    );
  }
  return run;
};
const RUN = runOf(ALLEY);
export const ALLEY_LONG = RUN.at(-1)!;

export interface OnWay {
  x: number;
  y: number;
  z: number;
  /** Son cap (rad, monde : 0 vers le nord, + vers l'ouest) */
  way: number;
}

/** Le point à `s` px du début d'une ligne, à `off` px à droite de sa marche */
export function along(
  s: number,
  off = 0,
  line: Line = ALLEY,
  run: readonly number[] = RUN
): OnWay {
  let k = 1;
  while (k < line.length - 1 && run[k] < s) {
    k++;
  }
  const [a, b] = [line[k - 1], line[k]];
  const t = Math.min(1, Math.max(0, (s - run[k - 1]) / (run[k] - run[k - 1])));
  // (le cap : adouci sur les voisins, les portiques ne tournent pas d'un coup)
  const [p, q] = [
    line[Math.max(0, k - 2)],
    line[Math.min(line.length - 1, k + 1)],
  ];
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
  const long = Math.hypot(dx, dy) || 1;
  return {
    x: a[0] + (b[0] - a[0]) * t - (dy / long) * off,
    y: a[1] + (b[1] - a[1]) * t + (dx / long) * off,
    z: a[2] + (b[2] - a[2]) * t,
    way: Math.atan2(-dx, -dy),
  };
}

// ---- Les rochers des sauts, les ponts, l'îlot ----

/** Les sauts de la baie : d'où, vers où (unité), le plat, la lèvre */
const LEAP = { x: 7232, y: 1879, ux: 0.9929, uy: -0.1184 } as const;
const [FLAT, LIP] = [56, 62];
/**
 * Le vide d'un saut (celui de Brumevase), un rocher, sa montée à chaque bout : lancé à
 * 200cc un saut porte 115 px, on retombe au milieu du rocher suivant
 */
export const GAP = 46;
const STONE = 127;
const RISE = 26;
export const STONES = 3;
const leap = (s: number, z: number): [number, number, number] => [
  LEAP.x + LEAP.ux * s,
  LEAP.y + LEAP.uy * s,
  z,
];
const LAST = GAP + STONES * (STONE + GAP);

const ISLET = { z: 18, half: 46 } as const;
const islet: Line = [8290, 8315, 8340, 8365, 8390].map((x) => [
  x,
  1290,
  ISLET.z,
]);
/** Un pont en arc : d'un bout à l'autre, plus haut de `rise` en son milieu */
const arc = (a: Point3, b: Point3, rise: number): Line =>
  Array.from({ length: 17 }, (_, k) => {
    const t = k / 16;
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t + rise * 4 * t * (1 - t),
    ];
  });

const deck = (
  id: string,
  half: number,
  line: Line,
  more: Partial<IslandDeck> = {}
): IslandDeck => ({
  id: `toriis-${id}`,
  style: "stone",
  half,
  rim: 0,
  line,
  rails: [],
  piers: [],
  ...more,
});

/** Les rochers plats : le bord du cap, trois dans la baie, la rampe de l'autre rive */
export const STACKS: readonly IslandDeck[] = [
  deck(
    "elan",
    24,
    [leap(-90, FLAT), leap(-58, FLAT), leap(-RISE, FLAT), leap(0, LIP)],
    { lip: "end", land: "toriis-pierre-0" }
  ),
  ...Array.from({ length: STONES }, (_, k) => {
    const from = GAP + k * (STONE + GAP);
    return deck(
      `pierre-${k}`,
      25,
      [
        leap(from, LIP),
        leap(from + RISE, FLAT),
        leap(from + STONE / 2, FLAT),
        leap(from + STONE - RISE, FLAT),
        leap(from + STONE, LIP),
      ],
      {
        lip: "end",
        catch: "start",
        bothWays: true,
        land: k + 1 < STONES ? `toriis-pierre-${k + 1}` : "toriis-rive",
      }
    );
  }),
  deck(
    "rive",
    25,
    [
      leap(LAST, LIP),
      leap(LAST + RISE, FLAT),
      leap(LAST + 62, 53.4),
      [7893, 1795, 50.4],
      [7925, 1774, 46.8],
    ],
    { catch: "start", bothWays: true }
  ),
];
/** L'îlot du Gong : un muret au nord ; ses deux ponts, de la plage et de la côte */
export const ISLET_DECK = deck("ilot", ISLET.half, islet, {
  rim: 5,
  rails: [[0, islet.length - 1, 1]],
});
export const BRIDGE_HALF = 15;
const BRIDGE_RIM = 3;
export const BRIDGES: readonly IslandDeck[] = [
  arc([8457, 1452, 17.9], [8372, 1318, ISLET.z], 9),
  arc([8178, 1534, 24.6], [8306, 1318, ISLET.z], 15),
].map((line, k) =>
  deck(`pont-${k}`, BRIDGE_HALF, line, {
    rim: BRIDGE_RIM,
    rails: [[1, line.length - 2, 3]],
  })
);

/** Ce qui se roule au-dessus de l'eau : le sol seulement, la vue les dessine */
export const toriisDecks = (): IslandDeck[] => [
  ...STACKS,
  ISLET_DECK,
  ...BRIDGES,
];
const DECKS = toriisDecks();
const offDecks = (x: number, y: number, more: number) =>
  DECKS.every((one) => awayFrom(one.line, x, y) > one.half + one.rim + more);

// ---- Les portiques ----

export interface Torii extends OnWay {
  /** De l'axe au milieu d'un pilier ; sa hauteur ; la grosseur d'un pilier */
  half: number;
  tall: number;
  post: number;
  /** Penché (rad) : sur le côté, vers l'avant */
  lean: number;
  pitch: number;
  /** Sa patine : 0 neuf, 1 passé, 2 moussu */
  age: number;
}

/** Le torii géant, les pieds dans la mer : le gué passe dessous, plein nord */
export const GREAT: Torii = {
  x: 8765,
  y: 1215,
  z: 0,
  way: 0,
  half: 58,
  tall: 150,
  post: 7.5,
  lean: 0,
  pitch: 0,
  age: 1,
};

/** Où ils se serrent, où ils s'espacent : de, à, tous les tant de px */
const ROWS: readonly (readonly [number, number, number])[] = [
  [62, 280, 14],
  [280, 415, 58],
  [420, 650, 13.5],
  [702, 765, 52],
  [806, 1141, 15],
  [1161, 1661, 64],
  [1706, 2051, 13.5],
  [2121, 3141, 98],
  [3221, 3541, 14],
  [3591, 4171, 82],
];
const DENSE = 20;

/** Rien ne pousse le portique sur la route, le gué, un pont ou un rocher */
const toriiClear = (one: Torii) =>
  [-1, 1].every((s) => {
    const { x, y } = foot(one, s);
    return (
      offDecks(x, y, 6) &&
      awayFrom(COURT_WAY, x, y) > 20 &&
      awayFrom(FORD_WAY, x, y) > 42 &&
      awayFrom(ALLEY, x, y) > WAY_HALF + 6
    );
  });

/** Le pied d'un pilier, sur la carte (`s` : -1 à gauche, 1 à droite) */
export const foot = ({ x, y, way, half }: Torii, s: number) => ({
  x: x + Math.cos(way) * half * s,
  y: y - Math.sin(way) * half * s,
});

export const TORIIS: readonly Torii[] = (() => {
  const out: Torii[] = [];
  for (const [n, [from, to, step]] of ROWS.entries()) {
    const dense = step < DENSE;
    for (let s = from, k = 0; s < to; k++) {
      const own = (seed: number) => jitter(k, n, seed);
      // (dans un virage, plus larges : on n'accroche pas un pilier en coupant)
      const turn = Math.abs(
        Math.sin(along(s + 34).way - along(Math.max(0, s - 34)).way)
      );
      const wide =
        (dense ? 25 + 1.6 * own(1) : 30 + 6 * own(1)) +
        13 * Math.min(1, turn * 1.4);
      const bent = own(2) > (dense ? 0.72 : 0.2);
      const one: Torii = {
        ...along(s),
        half: wide,
        tall: dense ? wide * 1.17 + 3 * own(3) : wide * (1.24 + 0.16 * own(3)),
        post: dense ? 1.25 + 0.2 * own(4) : wide * 0.062,
        lean: bent ? 0.075 * own(5) : 0.012 * own(5),
        pitch: bent ? 0.09 * own(6) : 0,
        age: own(7) > 0.55 ? 2 : own(7) > -0.1 ? 1 : 0,
      };
      if (toriiClear(one)) {
        out.push(one);
      }
      s += step * (1 + (dense ? 0.16 : 0.3) * own(8));
    }
  }
  // Ceux du retour du gué, de plus en plus petits, les pieds dans l'eau
  const back = runOf(FORD_WAY);
  for (const [k, s] of [505, 560, 612, 660].entries()) {
    out.push({
      ...along(s, 0, FORD_WAY, back),
      z: 0,
      half: 38 - k * 3,
      tall: 52 - k * 6,
      post: 2.6 - k * 0.2,
      lean: 0.05 * jitter(k, 3, 9),
      pitch: 0,
      age: 2,
    });
  }
  return out;
})();

// ---- Les sept cloches ----

export interface Bell {
  x: number;
  y: number;
  /** Le sol sous elle, sa hauteur au-dessus de lui */
  z: number;
  up: number;
  way: number;
  /** À cette distance, le kart la fait sonner */
  reach: number;
  size: number;
  /** Ses poteaux : à elle (une potence de torii), ou ceux d'un torii déjà là */
  hung: "torii" | "geant" | "gong";
}
const bellAt = (s: number): Bell => ({
  ...along(s),
  up: 23,
  reach: 20,
  size: 1,
  hung: "torii",
});
export const GONG = { x: 8340, y: 1262, z: ISLET.z } as const;
export const BELLS: readonly Bell[] = [
  bellAt(345),
  bellAt(674),
  bellAt(786),
  bellAt(1411),
  { ...GONG, up: 13, way: 0, reach: 26, size: 1.7, hung: "gong" },
  { ...GREAT, up: 88, reach: 50, size: 3.2, hung: "geant" },
  bellAt(3181),
];
/** Le torii d'une cloche : un peu plus grand que ses voisins */
const BELL_TORII = { half: 31, tall: 39, post: 1.9 } as const;
export const BELL_TORIIS: readonly Torii[] = BELLS.filter(
  ({ hung }) => hung === "torii"
).map(({ x, y, z, way }, k) => ({
  ...BELL_TORII,
  x,
  y,
  z,
  way,
  lean: 0,
  pitch: 0,
  age: k % 2,
}));
export const CARILLON = {
  id: "toriis-carillon",
  name: "Le carillon des Mille Toriis",
  coins: 150,
} as const;

// ---- La pagode, les maisons, la paroi ----

export const PAGODA = { x: 6800, y: 1852, z: 48, half: 15, tall: 112 } as const;
/** Elle regarde la cour (rad, monde : 0 vers le nord, + vers l'ouest) */
export const PAGODA_WAY = -2.1;

export interface Hut {
  x: number;
  y: number;
  z: number;
  way: number;
  tint: number;
}
/** De petites maisons seules, tournées vers l'allée */
export const HUTS: readonly Hut[] = ROUNDS.filter(([, , r]) => r === 22).map(
  ([x, y, , z], tint) => {
    const near = ALLEY.reduce((p, q) =>
      Math.hypot(q[0] - x, q[1] - y) < Math.hypot(p[0] - x, p[1] - y) ? q : p
    );
    return { x, y, z, tint, way: Math.atan2(-(near[0] - x), -(near[1] - y)) };
  }
);
export const HUT_HALF = 12;

/** Le rocher sacré, sur la plage : aux griffes, l'offrande de son petit autel */
export const SACRED_ROCK: ClimbWall = {
  id: "toriis-rocher",
  x: 9400,
  y: 1458,
  way: 0,
  base: 6,
  height: 70,
  width: 44,
  rock: 86,
  depth: 60,
  look: "roche",
  treasure: {
    coins: 80,
    name: "L'offrande du rocher sacré",
    at: [-20, 32],
  },
};
/** Son autel, en haut */
export const ALTAR = { x: 9418, y: 1496, z: 76 } as const;

/** Les rochers mariés, en mer, une corde de l'un à l'autre : x, y, rayon, hauteur */
export const WEDDED: readonly (readonly [number, number, number, number])[] = [
  [9205, 1238, 27, 54],
  [9276, 1252, 16, 29],
];
/** D'autres rochers au large, seuls ou par deux */
export const REEFS: readonly (readonly [number, number, number, number])[] = [
  [7330, 1748, 17, 30],
  [7352, 1772, 10, 14],
  [7610, 1700, 21, 40],
  [8060, 1400, 18, 26],
  [8030, 1424, 9, 11],
  [8560, 1165, 13, 19],
  [6700, 1700, 20, 34],
  [6728, 1722, 11, 13],
  [9560, 1190, 15, 17],
];

// ---- Les lumières ----

export interface Lamp {
  x: number;
  y: number;
  z: number;
  /** Le rayon de son halo */
  size: number;
  red?: boolean;
}

/** Les lanternes de pierre, entre les portiques : leur pied */
export const STONE_LAMPS: readonly OnWay[] = (() => {
  const out: OnWay[] = [];
  for (let s = 40, k = 0; s < ALLEY_LONG - 30; s += 62, k++) {
    for (const side of [k % 2 ? 1 : -1, k % 2 ? -1 : 1]) {
      const at = along(s, side * 24);
      if (
        [...TORIIS, ...BELL_TORIIS]
          .flatMap((one) => [foot(one, -1), foot(one, 1)])
          .every((one) => Math.hypot(one.x - at.x, one.y - at.y) > 6) &&
        awayFrom(ALLEY, at.x, at.y) > WAY_HALF + 6 &&
        awayFrom(COURT_WAY, at.x, at.y) > 18 &&
        awayFrom(FORD_WAY, at.x, at.y) > 30 &&
        offDecks(at.x, at.y, 5)
      ) {
        out.push(at);
        break;
      }
    }
  }
  // (deux à l'entrée de la cour, deux devant la pagode)
  return [
    ...out,
    { x: 6856, y: 1862, z: 48, way: -1.6 },
    { x: 6836, y: 1900, z: 48, way: -1.6 },
    { x: 6806, y: 1884, z: 48, way: -2 },
    { x: 6832, y: 1846, z: 48, way: -2 },
  ];
})();
export const STONE_LAMP_UP = 7.6;

/** Les lanternes de papier sur l'eau : autour du gué, de l'îlot, dans la baie */
export const FLOATING: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  for (const [n, [cx, cy, rx, ry, count]] of (
    [
      [8865, 1200, 175, 150, 34],
      [8330, 1300, 170, 95, 15],
      [7480, 1800, 210, 70, 18],
    ] as const
  ).entries()) {
    for (let k = 0; k < count; k++) {
      const a = k * 2.399_963 + n;
      const r = Math.sqrt((k + 0.5) / count);
      const x = cx + Math.cos(a) * r * rx + 9 * jitter(k, n, 21);
      const y = cy + Math.sin(a) * r * ry + 9 * jitter(k, n, 22);
      if (
        awayFrom(FORD_WAY, x, y) > 26 &&
        offDecks(x, y, 12) &&
        [...REEFS, ...WEDDED].every(
          ([rockX, rockY, rock]) => Math.hypot(rockX - x, rockY - y) > rock + 8
        ) &&
        // (en mer : le rivage remonte vers l'est, puis redescend)
        y < seaEdge(x) - 14
      ) {
        out.push([x, y]);
      }
    }
  }
  return out;
})();
/** À peu près le rivage : au nord de cette ligne, la mer */
function seaEdge(x: number): number {
  const shore: readonly (readonly [number, number])[] = [
    [7230, 1850],
    [7320, 1885],
    [7470, 1885],
    [7600, 1870],
    [7700, 1810],
    [7790, 1735],
    [7850, 1700],
    [8060, 1480],
    [8300, 1450],
    [8440, 1400],
    [8560, 1370],
    [8780, 1345],
    [8900, 1300],
    [9080, 1280],
  ];
  const k = Math.max(
    1,
    shore.findIndex(([at]) => at > x)
  );
  const [a, b] = [shore[k - 1], shore[k]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

/** Tous les halos de près, la nuit */
export function toriiLamps(): Lamp[] {
  return [
    ...STONE_LAMPS.map(({ x, y, z }) => ({
      x,
      y,
      z: z + STONE_LAMP_UP,
      size: 13,
    })),
    ...FLOATING.map(([x, y]) => ({ x, y, z: 4.4, size: 16 })),
    ...HUTS.map(({ x, y, z, way }) => ({
      x: x - Math.sin(way) * 15,
      y: y - Math.cos(way) * 15,
      z: z + 9,
      size: 18,
    })),
    { x: GONG.x - 17, y: GONG.y, z: GONG.z + 17, size: 17, red: true },
    { x: GONG.x + 17, y: GONG.y, z: GONG.z + 17, size: 17, red: true },
    { x: ALTAR.x, y: ALTAR.y, z: ALTAR.z + 9, size: 22 },
  ];
}

/** Les grands feux, vus de près comme de très loin : la pagode, le torii géant, la baie */
export function toriiBeacons(): Lamp[] {
  return [
    ...[14, 34, 52, 68, 82].map((up, k) => ({
      x: PAGODA.x,
      y: PAGODA.y,
      z: PAGODA.z + up,
      size: 40 - k * 4,
    })),
    ...[-1, 1].flatMap((s) => [
      {
        x: GREAT.x + s * GREAT.half,
        y: GREAT.y,
        z: 100,
        size: 46,
        red: true,
      },
      { x: GREAT.x + s * GREAT.half, y: GREAT.y, z: 12, size: 34, red: true },
    ]),
    { x: GREAT.x, y: GREAT.y, z: 132, size: 58, red: true },
  ];
}

// ---- Ce qui arrête le kart ----

/** Un carré tourné, un contour pour climber.ts */
const block = (
  x: number,
  y: number,
  half: number,
  deep: number,
  way: number,
  top: number
): Crag => ({
  kind: "mass",
  points: (
    [
      [-half, -deep],
      [half, -deep],
      [half, deep],
      [-half, deep],
    ] as const
  ).map(
    ([u, v]) =>
      [
        x + u * Math.cos(way) - v * Math.sin(way),
        y - u * Math.sin(way) - v * Math.cos(way),
      ] as const
  ),
  top,
});

/** Les gros morceaux (climber.ts) : la pagode, les maisons, les rochers de la mer */
export function toriiCrags(): Crag[] {
  return [
    block(
      PAGODA.x,
      PAGODA.y,
      PAGODA.half + 3,
      PAGODA.half + 3,
      PAGODA_WAY,
      PAGODA.z + 90
    ),
    ...HUTS.map(({ x, y, z, way }) =>
      block(x, y, HUT_HALF, HUT_HALF - 2, way, z + 17)
    ),
    ...[...WEDDED, ...REEFS].map(([x, y, r, top]): Crag => ({
      kind: "round",
      x,
      y,
      r: r * 0.86,
      top,
    })),
    // (le corps des rochers plats, sous leur dessus)
    ...[...STACKS.slice(1), ISLET_DECK].map((one): Crag => {
      // (la rive tourne vers l'allée au bout : sa première moitié seulement)
      const [a, b] = [
        one.line[0],
        one.id === "toriis-rive" ? one.line[2] : one.line.at(-1)!,
      ];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const long = Math.hypot(dx, dy);
      const w = one.half - 4;
      // (la rampe de la rive : seulement là où elle est haute)
      const cut = one.id === "toriis-rive" ? 52 : long - 4;
      const at = (s: number, off: number) =>
        [
          a[0] + (dx * s - dy * off) / long,
          a[1] + (dy * s + dx * off) / long,
        ] as const;
      return {
        kind: "mass",
        points: [at(4, -w), at(cut, -w), at(cut, w), at(4, w)],
        top: Math.min(...one.line.slice(0, 3).map(([, , z]) => z)) - 3,
      };
    }),
  ];
}

interface Post {
  x: number;
  y: number;
  r: number;
  low: number;
  top: number;
}

/** Tout ce qui est mince et debout, rangé par cases : l'allée en a des centaines */
const CELL = 64;
const POSTS: ReadonlyMap<number, readonly Post[]> = (() => {
  const map = new Map<number, Post[]>();
  const put = (x: number, y: number, r: number, low: number, tall: number) => {
    const post = { x, y, r, low: low - 6, top: low + tall };
    for (const i of new Set([x - r, x + r].map((v) => Math.floor(v / CELL)))) {
      for (const j of new Set(
        [y - r, y + r].map((v) => Math.floor(v / CELL))
      )) {
        const key = i * 1000 + j;
        map.set(key, [...(map.get(key) ?? []), post]);
      }
    }
  };
  const gates = [...TORIIS, GREAT, ...BELL_TORIIS];
  for (const one of gates) {
    for (const s of [-1, 1]) {
      const { x, y } = foot(one, s);
      put(x, y, one.post + 0.8, one.z, one.tall);
    }
  }
  for (const { x, y, z } of STONE_LAMPS) {
    put(x, y, 2.4, z, 10);
  }
  for (const s of [-1, 1]) {
    put(GONG.x + s * 13, GONG.y, 2, GONG.z, 24);
  }
  return map;
})();

/** Un pilier, une lanterne sur le chemin du kart vers (x, y) : on ne passe pas */
export function toriiBlocks(
  kart: { x: number; y: number; h: number },
  x: number,
  y: number
): boolean {
  const near = POSTS.get(Math.floor(x / CELL) * 1000 + Math.floor(y / CELL));
  if (!near) {
    return false;
  }
  for (const { x: px, y: py, r, low, top } of near) {
    if (
      kart.h < top &&
      kart.h > low &&
      Math.hypot(x - px, y - py) < r &&
      Math.hypot(kart.x - px, kart.y - py) >= r
    ) {
      return true;
    }
  }
  return false;
}

/** Sur l'allée, sa plage ou son gué : son nom à l'écran */
export const inToriis = (x: number, y: number, h: number) =>
  h < 320 &&
  x > 6640 &&
  x < 10_260 &&
  y > 1000 &&
  y < 2680 &&
  (awayFrom(ALLEY, x, y) < 130 ||
    awayFrom(FORD_WAY, x, y) < 130 ||
    Math.hypot(x - 8340, y - 1300) < 150 ||
    Math.hypot(x - PAGODA.x, y - PAGODA.y) < 90);
