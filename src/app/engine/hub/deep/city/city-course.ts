import type { RacingLine } from "../../../ai/racing-line";
import type { IslandSite } from "../../island";
import {
  type HubRaceCourse,
  type HubRaceEntry,
  decodeRace,
} from "../../race/hub-race-data";
import { DEEP_ORIGIN } from "../deep-layout";

/**
 * LA CITÉ ENGLOUTIE, la course sous-marine : un tour dans les ruines du grand fond, tout
 * en hauteur. On part sous la grande arche, on monte dans une colonne de bulles
 * au-dessus du Dormeur, on passe par les fenêtres d'une tour, on pique sous une colonne
 * tombée, on remonte, on descend en spirale autour de la tour de l'horloge, puis on
 * choisit : sous l'aqueduc (les boîtes à objets) ou dans son canal, tout en haut (le
 * courant). Tout le monde y plonge, la capacité est prêtée (abilities.ts COURSE_NEEDS).
 *
 * Son repère : (u, v) du fond (deep-layout.ts), h la hauteur (0 : la surface). Tout est
 * donné ici ; la vue (city-view.ts), les décors (city-places.ts) et la conduite
 * (city-race.ts) lisent les mêmes nombres. Pur, sans three.js.
 */

export const CITY_RACE = "sunken-city";
export const CITY_RACE_NAME = "La Cité engloutie";

/** Un point du tracé */
export interface CityPoint {
  u: number;
  v: number;
  h: number;
}

/** Un point tous les tant de px (à plat) */
export const CITY_STEP = 8;
/** L'eau libre de chaque côté du tracé (px), et au-dessus ou en dessous */
export const CITY_HALF = 34;
export const CITY_TALL = 14;

/** La tour de l'horloge, et la spirale qui en descend */
export const SPIRAL = {
  u: 2290,
  v: 480,
  /** Le rayon de la tour, celui du tracé */
  tower: 42,
  r: 106,
  top: -62,
  low: -212,
} as const;
/** La spirale part du nord et tourne d'un tour un quart, vers la droite */
const TURNS = 1.25;

type Knot = readonly [u: number, v: number, h: number];

const spiral: Knot[] = Array.from({ length: 11 }, (_, k): Knot => {
  const t = k / 10;
  const a = t * TURNS * Math.PI * 2;
  return [
    SPIRAL.u + Math.sin(a) * SPIRAL.r,
    SPIRAL.v - Math.cos(a) * SPIRAL.r,
    SPIRAL.top + (SPIRAL.low - SPIRAL.top) * t,
  ];
});

/** Le tour, depuis la ligne d'arrivée ; à l'aqueduc, le chemin du bas */
const LOW_ROAD: readonly Knot[] = [
  [2425, 600, -212],
  [2424, 680, -210],
  [2408, 752, -208],
  [2380, 842, -206],
  [2350, 936, -206],
  [2318, 1016, -207],
];
/** Le chemin du haut : dans le canal, au-dessus de la nef */
const HIGH_ROAD: readonly Knot[] = [
  [2425, 600, -178],
  [2424, 680, -140],
  [2408, 752, -129],
  [2380, 842, -131],
  [2350, 936, -130],
  [2318, 1016, -166],
];
const BEFORE: readonly Knot[] = [
  [2090, 1140, -207],
  [1960, 1142, -207],
  [1840, 1136, -200],
  [1735, 1090, -164],
  [1672, 1000, -118],
  [1636, 890, -100],
  [1598, 780, -98],
  [1578, 700, -98],
  [1572, 620, -98],
  [1570, 520, -96],
  [1584, 420, -94],
  [1640, 346, -96],
  [1730, 318, -122],
  [1830, 326, -178],
  [1930, 338, -198],
  [2020, 340, -194],
  [2110, 342, -146],
  [2195, 352, -84],
];
const AFTER: readonly Knot[] = [
  [2262, 1092, -206],
  [2190, 1132, -207],
];

/** L'aqueduc : son axe, ses arches, le fond de son canal */
export const AQUEDUCT = {
  from: { u: 2408, v: 752 },
  to: { u: 2350, v: 936 },
  /** Le haut des arches, le fond du canal, le haut de ses bords */
  arch: -160,
  floor: -141,
  rim: -126,
  half: 34,
} as const;

/** La tour aux fenêtres : son milieu, son demi-côté, le bas et le haut des fenêtres */
export const WINDOW_TOWER = {
  u: 1577,
  v: 690,
  /** Tournée comme le tracé qui la traverse (rad) */
  turn: 0.09,
  half: 46,
  sill: -122,
  lintel: -62,
  /** La demi-largeur d'une fenêtre */
  open: 30,
} as const;

/** La colonne géante tombée sur deux murs : on passe dessous */
export const FALLEN = {
  u: 1945,
  v: 338,
  /** Le dessous et le dessus de la colonne */
  low: -174,
  high: -136,
} as const;

/** L'arche du départ */
export const START_ARCH = { u: 2090, v: 1140, high: -134 } as const;
/** Devant elle, tourné vers la course : où la console et la remontée posent le kart */
export const START_WAY = { u: 2196, v: 1131, way: 270 } as const;

/** Les colonnes de bulles : elles portent le kart vers le haut (px par pas) */
export const CITY_VENTS = [
  { u: 1712, v: 1066, r: 62, lift: 0.42 },
  { u: 1666, v: 985, r: 58, lift: 0.42 },
  { u: 2112, v: 342, r: 66, lift: 0.5 },
] as const;
/** Le haut des bulles : au-delà, elles ne portent plus */
export const VENT_TOP = -74;

/** Le courant du canal : il emporte vers la sortie (px par pas) */
export const CANAL_FLOW = 0.62;

/** Un tracé fermé et lissé (Catmull-Rom), un point tous les `CITY_STEP` px à plat */
function lap(knots: readonly Knot[]): CityPoint[] {
  const n = knots.length;
  const fine: CityPoint[] = [];
  const mix = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 *
    (2 * b +
      (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (3 * b - a - 3 * c + d) * t * t * t);
  for (let k = 0; k < n; k++) {
    const p = [-1, 0, 1, 2].map((i) => knots[(k + i + n) % n]);
    for (let i = 0; i < 40; i++) {
      const at = (c: 0 | 1 | 2) =>
        mix(p[0][c], p[1][c], p[2][c], p[3][c], i / 40);
      fine.push({ u: at(0), v: at(1), h: at(2) });
    }
  }
  return spread(fine, null);
}

/** Les mêmes points, à distance égale (`count` : autant que ça, un tracé ouvert) */
function spread(fine: CityPoint[], count: number | null): CityPoint[] {
  const closed = count === null;
  const runs = [0];
  const last = closed ? fine.length : fine.length - 1;
  for (let k = 0; k < last; k++) {
    const a = fine[k];
    const b = fine[(k + 1) % fine.length];
    runs.push(runs[k] + Math.hypot(b.u - a.u, b.v - a.v));
  }
  const long = runs[last];
  const steps = count ?? Math.round(long / CITY_STEP);
  const out: CityPoint[] = [];
  let k = 0;
  for (let i = 0; i < steps; i++) {
    const s = (i / (closed ? steps : steps - 1)) * long;
    while (k + 1 < last && runs[k + 1] < s) {
      k++;
    }
    const t = Math.min(1, (s - runs[k]) / (runs[k + 1] - runs[k] || 1));
    const a = fine[k];
    const b = fine[(k + 1) % fine.length];
    out.push({
      u: a.u + (b.u - a.u) * t,
      v: a.v + (b.v - a.v) * t,
      h: a.h + (b.h - a.h) * t,
    });
  }
  return out;
}

const around = (road: readonly Knot[]) =>
  lap([...BEFORE, ...spiral, ...road, ...AFTER]);

/** Le point du tracé le plus proche de (u, v), à la hauteur h si elle compte */
export function cityIndex(
  track: readonly CityPoint[],
  u: number,
  v: number,
  h = Number.NaN
): number {
  let best = 0;
  let least = Infinity;
  for (const [k, p] of track.entries()) {
    const up = Number.isNaN(h) ? 0 : (p.h - h) ** 2;
    const d = (p.u - u) ** 2 + (p.v - v) ** 2 + up;
    if (d < least) {
      least = d;
      best = k;
    }
  }
  return best;
}

/** Le tour par le bas de l'aqueduc : celui des distances et des places */
export const CITY_TRACK: readonly CityPoint[] = around(LOW_ROAD);

/** Le choix : du bas de la spirale à la sortie de l'aqueduc (rangs du tracé) */
export const FORK = {
  from: cityIndex(CITY_TRACK, 2406, 530, -212),
  to: cityIndex(CITY_TRACK, 2276, 1078, -206),
} as const;

/** Le même tour par le canal : les mêmes rangs, seul le choix change */
export const CITY_HIGH: readonly CityPoint[] = (() => {
  const other = around(HIGH_ROAD);
  const a = CITY_TRACK[FORK.from];
  const b = CITY_TRACK[FORK.to];
  const part = other.slice(
    cityIndex(other, a.u, a.v, a.h),
    cityIndex(other, b.u, b.v, b.h) + 1
  );
  const same = spread(part, FORK.to - FORK.from + 1);
  return CITY_TRACK.map((p, k) =>
    k > FORK.from && k < FORK.to ? same[k - FORK.from] : p
  );
})();

/** Sa direction à plat en un point : (sin, cos) du cap */
export function cityWay(
  track: readonly CityPoint[],
  index: number
): { x: number; y: number } {
  const n = track.length;
  const a = track[(index - 1 + n) % n];
  const b = track[(index + 1) % n];
  const long = Math.hypot(b.u - a.u, b.v - a.v) || 1;
  return { x: (b.u - a.u) / long, y: (b.v - a.v) / long };
}

/** Une porte : un point du tracé, le dessin qui l'entoure */
export interface CityGate {
  index: number;
  /** Dessinée en anneau (sinon, un monument fait la porte) */
  ring: boolean;
}

const gateAt = (u: number, v: number, h: number, ring = true): CityGate => ({
  index: cityIndex(CITY_TRACK, u, v, h),
  ring,
});

/** Les portes, dans l'ordre du tour ; la dernière est la ligne d'arrivée */
export const CITY_GATES: readonly CityGate[] = [
  gateAt(1650, 930, -104),
  gateAt(1577, 690, -98, false),
  gateAt(1612, 376, -95),
  gateAt(1945, 338, -198, false),
  gateAt(2150, 346, -115),
  // la spirale : l'est, l'ouest, encore l'est mais tout en bas
  gateAt(SPIRAL.u + SPIRAL.r, SPIRAL.v, -92),
  gateAt(SPIRAL.u - SPIRAL.r, SPIRAL.v, -152),
  gateAt(SPIRAL.u + SPIRAL.r, SPIRAL.v, -212),
  gateAt(2276, 1078, -206),
  gateAt(START_ARCH.u, START_ARCH.v, -207, false),
];
/** Le rayon d'un anneau (px) */
export const CITY_RING = 40;
/** La demi-largeur d'une porte pour la course, et de sa ligne prolongée */
const GATE_HALF = 54;
const SEAL_HALF = 60;

/**
 * Les cercles de vitesse : à passer dedans, un coup de courant. Jamais au milieu de la
 * route (il faut les viser), dans les bouts où l'on file, jamais dans un virage serré ni
 * devant un mur. `off` : à droite (+) ou à gauche du tracé ; `up` : au-dessus.
 */
export interface CityBoost extends CityPoint {
  /** Le sens où il pousse : (sin, cos) du cap */
  way: { x: number; y: number };
  /** Son rang sur le tracé */
  index: number;
}
/** Leur rayon ; l'élan donné tout de suite (px par pas), la pointe d'après, sa durée (pas) */
export const CITY_BOOST = {
  radius: 15,
  push: 0.7,
  top: 1.3,
  ticks: 75,
} as const;

const boostAt = (
  track: readonly CityPoint[],
  [u, v, h]: readonly [number, number, number],
  off: number,
  up: number
): CityBoost => {
  const index = cityIndex(track, u, v, h);
  const p = track[index];
  const way = cityWay(track, index);
  return {
    u: p.u - way.y * off,
    v: p.v + way.x * off,
    h: p.h + up,
    way,
    index,
  };
};

export const CITY_BOOSTS: readonly CityBoost[] = [
  boostAt(CITY_TRACK, [1960, 1142, -207], 14, 4),
  boostAt(CITY_TRACK, [1880, 1140, -204], -14, 6),
  boostAt(CITY_TRACK, [1636, 890, -100], 13, 5),
  boostAt(CITY_TRACK, [1571, 470, -95], -14, -4),
  boostAt(CITY_TRACK, [1780, 320, -150], 14, 5),
  boostAt(CITY_TRACK, [2060, 341, -178], -13, 4),
  boostAt(CITY_TRACK, [2425, 610, -212], 13, 4),
  boostAt(CITY_TRACK, [2190, 1132, -207], -15, 5),
];

const GRID = { first: 26, slot: 17, side: 15 } as const;

/** Les boîtes à objets : rangées en travers, à la hauteur du tracé (rang, écarts) */
const BOX_ROWS: readonly [
  at: readonly [u: number, v: number, h: number],
  offs: readonly number[],
][] = [
  [
    [1572, 560, -97],
    [-22, 0, 22],
  ],
  [
    [2030, 340, -193],
    [-22, 0, 22],
  ],
  // (le chemin du bas : ses objets, contre le courant du haut)
  [
    [2424, 676, -210],
    [-18, 4],
  ],
  [
    [2306, 1040, -207],
    [-14, 10],
  ],
];

export const CITY_BOXES: readonly CityPoint[] = BOX_ROWS.flatMap(
  ([[u, v, h], offs]) => {
    const index = cityIndex(CITY_TRACK, u, v, h);
    const p = CITY_TRACK[index];
    const way = cityWay(CITY_TRACK, index);
    return offs.map((off) => ({
      u: p.u - way.y * off,
      v: p.v + way.x * off,
      h: p.h,
    }));
  }
);

/** Le cadre du tracé, un peu large : au-delà, on ne court plus */
const FRAME = { u0: 1400, v0: 190, u1: 2600, v1: 1300 } as const;

const lineOf = (track: readonly CityPoint[]): RacingLine["points"] =>
  track.map((p) => ({ x: DEEP_ORIGIN.x + p.u, y: DEEP_ORIGIN.y + p.v }));

/** La course comme celles de l'île (races.json), dans son repère à elle */
export function cityCourse(): HubRaceCourse {
  const { x: ox, y: oy } = DEEP_ORIGIN;
  const across = (index: number, half: number) => {
    const p = CITY_TRACK[index];
    const way = cityWay(CITY_TRACK, index);
    return [
      ox + p.u - way.y * half,
      oy + p.v + way.x * half,
      ox + p.u + way.y * half,
      oy + p.v - way.x * half,
    ];
  };
  const finish = CITY_GATES.at(-1)!;
  const start = CITY_TRACK[finish.index];
  const way = cityWay(CITY_TRACK, finish.index);
  const { u0, v0, u1, v1 } = FRAME;
  const entry: HubRaceEntry = {
    id: CITY_RACE,
    name: CITY_RACE_NAME,
    start: {
      x: ox + start.u,
      y: oy + start.v,
      direction: ((Math.atan2(way.x, way.y) * 180) / Math.PI + 360) % 360,
    },
    grid: Array.from({ length: 8 }, (_, k) => {
      const back = GRID.first + GRID.slot * k;
      const side = k % 2 ? GRID.side : -GRID.side;
      return [
        ox + start.u - way.x * back - way.y * side,
        oy + start.v - way.y * back + way.x * side,
      ];
    }),
    checkpoints: CITY_GATES.map(({ index }) => across(index, GATE_HALF)),
    gates: CITY_GATES.map(({ index }) => across(index, SEAL_HALF)),
    levels: CITY_GATES.map(({ index }) => CITY_TRACK[index].h),
    line: lineOf(CITY_TRACK).flatMap((p) => [p.x, p.y]),
    heights: CITY_TRACK.map((p) => p.h),
    clearance: CITY_TRACK.map(() => CITY_HALF),
    checkpointIndexes: CITY_GATES.map(({ index }) => index),
    boxes: CITY_BOXES.map((p) => [ox + p.u, oy + p.v]),
    boxLevels: CITY_BOXES.map((p) => p.h),
    // (la spirale : son dernier quart de tour passe sous son premier)
    over: [
      [
        cityIndex(CITY_TRACK, SPIRAL.u, SPIRAL.v - SPIRAL.r, -62),
        cityIndex(CITY_TRACK, SPIRAL.u + SPIRAL.r, SPIRAL.v, -92),
      ],
    ],
    music: "assets/m4a/pixel-speedster.m4a",
    musicVolume: 0.5,
    dome: [u0, v0, u1, v0, u1, v1, u0, v1].map((one, k) =>
      k % 2 ? oy + one : ox + one
    ),
    box: [ox + u0, oy + v0, ox + u1, oy + v1],
  };
  const course = decodeRace(entry);
  if (!course) {
    throw new Error("cité engloutie : tracé refusé");
  }
  course.solo = true;
  return course;
}

/** La ligne du canal, pour ceux qui le choisissent (les mêmes rangs) */
export function highLine(course: HubRaceCourse): RacingLine {
  return {
    ...course.racingLine,
    points: lineOf(CITY_HIGH),
    heights: CITY_HIGH.map((p) => p.h),
  };
}

/** Au sud du désert, sur le rivage près des remous des ruines : l'entrée d'en haut */
export const CITY_SHORE = { x: 18_100, y: 19_440, h: 4.8 } as const;

/** (l'arche regarde la mer, où sont les ruines) */
export function citySite(h: number): IslandSite {
  return {
    id: CITY_RACE,
    name: CITY_RACE_NAME,
    kind: "race",
    unsigned: true,
    x: CITY_SHORE.x,
    y: CITY_SHORE.y,
    h,
    archWay: [0, 1, 46],
  };
}

/** Au fond, devant l'arche du départ : là aussi, on peut lancer la course */
export function atCityStart(u: number, v: number): boolean {
  return Math.hypot(u - START_ARCH.u, v - START_ARCH.v) < 115;
}
