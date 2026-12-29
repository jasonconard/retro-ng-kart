import type { IslandSurface } from "../hub-platforms";
import type { Crag } from "../progression/climber";

/**
 * L'AÉROPORT DE RETRO CITY, sur son île plate à l'ouest de la ville : une aérogare aux
 * courbes blanches que la route traverse sous une grande horloge, une tour, un hangar qu'on
 * traverse aussi, des avions ronds. Le sol, les routes et le pont viennent de
 * tools/hub/airport.py (les mêmes nombres). Pur : px de la carte, hauteurs en px.
 */

export const MID = { x: 760, y: 13_560 } as const;
export const LEVEL = 10;
export const LAND = [262, 12_542, 1262, 14_578] as const;
export const CORNER = 110;

/** Jusqu'au bord de l'île (px, > 0 : dessus) */
export function landAt(x: number, y: number): number {
  const [x0, y0, x1, y1] = LAND;
  const dx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + CORNER;
  const dy = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + CORNER;
  const out =
    Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) +
    Math.min(Math.max(dx, dy), 0);
  return CORNER - out;
}
/** À l'aéroport : son nom à l'écran */
export const inAirport = (x: number, y: number, h: number) =>
  h < 260 && landAt(x, y) > 0;

export const RUNWAY = { x: 430, half: 85, from: 12_680, to: 14_440 } as const;

// ---- L'aérogare : un croissant, coupé en son milieu par la route ----

export const HALL = {
  x: 1010,
  y: 13_496,
  /** Du milieu à chaque bout ; la moitié du passage */
  long: 380,
  gate: 28,
  /** Ce qu'il déborde vers les avions, à ses bouts */
  bend: 55,
} as const;
/** Une tranche, à `v` px du milieu (vers le nord) : son axe, sa demi-largeur, son toit */
export function hallAt(v: number) {
  const t = (v / HALL.long) ** 2;
  return {
    x: HALL.x - HALL.bend * t,
    half: 44 - 14 * t,
    top: 46 - 10 * t,
  };
}
/** L'arche au-dessus de la route */
export const ARCH = {
  half: 40,
  high: 62,
  thick: 5,
  west: 56,
  east: 64,
} as const;
export const archTop = (v: number) => ARCH.high * (1 - (v / ARCH.half) ** 2);
/** La grande horloge, deux cadrans : vers la ville, vers les avions */
export const CLOCK = {
  x: HALL.x + 4,
  y: HALL.y,
  z: 90,
  r: 20,
  deep: 7,
} as const;

export const TOWER = { x: 985, y: 13_070, r: 14, high: 150 } as const;

/** Le hangar des bagages : un demi-tonneau couché d'ouest en est, ouvert aux deux bouts */
export const HANGAR = {
  x0: 700,
  x1: 950,
  y: 14_205,
  half: 95,
  high: 78,
} as const;
export const hangarTop = (v: number) =>
  HANGAR.high * Math.sqrt(Math.max(0, 1 - (v / HANGAR.half) ** 2));
/** Les tapis roulants, de part et d'autre de l'allée */
export const BELTS = { off: 46, half: 7, high: 6 } as const;

export const TARGET = { x: 1080, y: 14_390, r: 96 } as const;

// ---- Les avions garés ----

export type PlaneKind = "tour" | "helices" | "jet";
export interface ParkedPlane {
  id: string;
  kind: PlaneKind;
  x: number;
  y: number;
  /** Où pointe son nez (rad, monde : 0 vers le nord, + vers l'ouest) */
  turn: number;
  /** La couleur de sa compagnie */
  color: string;
  dark: string;
}
const WEST = Math.PI / 2;
export const PLANES: readonly ParkedPlane[] = [
  {
    id: "tour",
    kind: "tour",
    x: 762,
    y: 12_848,
    turn: 0,
    color: "#f0803c",
    dark: "#c95f25",
  },
  {
    id: "rouge",
    kind: "helices",
    x: 776,
    y: 13_202,
    turn: WEST,
    color: "#dd4a44",
    dark: "#b23530",
  },
  {
    id: "bleu",
    kind: "jet",
    x: 776,
    y: 13_350,
    turn: WEST,
    color: "#3f9fd8",
    dark: "#2c78aa",
  },
  {
    id: "jaune",
    kind: "jet",
    x: 776,
    y: 13_642,
    turn: WEST,
    color: "#f0bf3a",
    dark: "#c6972a",
  },
  {
    id: "vert",
    kind: "helices",
    x: 776,
    y: 13_790,
    turn: WEST,
    color: "#55ab62",
    dark: "#3e8349",
  },
];
/** Longueur, rayon du fuselage, hauteur de son axe, envergure */
export const PLANE_SIZES: Readonly<
  Record<PlaneKind, { long: number; r: number; axis: number; span: number }>
> = {
  tour: { long: 200, r: 17, axis: 31, span: 216 },
  helices: { long: 104, r: 9.5, axis: 23, span: 116 },
  jet: { long: 118, r: 8.5, axis: 22, span: 100 },
};

// ---- Ce qui est garé, posé, planté ----

export interface Parked {
  x: number;
  y: number;
  turn: number;
}
export const TAXIS: readonly Parked[] = [
  { x: 1108, y: 13_330, turn: 0 },
  { x: 1108, y: 13_364, turn: 0 },
  { x: 1108, y: 13_622, turn: 0 },
];
/** Un tracteur et ses chariots de valises, vers l'avant */
export const TUGS: readonly Parked[] = [
  { x: 700, y: 14_060, turn: WEST },
  { x: 868, y: 13_420, turn: 0 },
];
/** La porte d'un avion : sur son flanc gauche, à cette part de sa longueur */
export const DOOR = 0.33;
/** L'escalier monte vers sa porte : son haut touche le fuselage */
export const STAIRS: readonly Parked[] = ["rouge", "bleu"].map((id) => {
  const plane = PLANES.find((one) => one.id === id)!;
  const { long, r } = PLANE_SIZES[plane.kind];
  return { x: plane.x - long * DOOR, y: plane.y + r + 8, turn: 0 };
});
export const TANKER: Parked = { x: 668, y: 13_720, turn: 0.3 };
/** Trois chariots derrière un tracteur, tous les tant de px */
export const TRAIN = { cars: 3, step: 19 } as const;
export const WINDSOCK = { x: 306, y: 13_420 } as const;
export const FLAGS: readonly (readonly [number, number])[] = [-1, 1].flatMap(
  (s) => [0, 1, 2].map((k) => [1184 + k * 22, HALL.y + s * 44] as const)
);

/** Un point de l'objet garé : `u` vers l'avant, `v` vers sa droite (px de la carte) */
export const spotOf = (
  { x, y, turn }: Parked,
  u: number,
  v: number
): [number, number] => [
  x - Math.sin(turn) * u + Math.cos(turn) * v,
  y - Math.cos(turn) * u - Math.sin(turn) * v,
];

/** Ses trois jambes : vers l'avant, vers la droite, le rayon de leur roue */
export function gearOf(kind: PlaneKind): [number, number, number][] {
  const { long, r } = PLANE_SIZES[kind];
  return [
    [long * 0.36, 0, r * 0.34],
    [long * 0.02, -r * 0.9, r * 0.34],
    [long * 0.02, r * 0.9, r * 0.34],
  ];
}

// ---- Ce qui arrête le kart ----

/** Les tranches de l'aérogare d'un seul tenant, pour les roues */
const SLICES = 7;

export function airportCrags(): Crag[] {
  const box = (
    one: Parked,
    [u0, u1]: readonly [number, number],
    half: number,
    top: number
  ): Crag => ({
    kind: "mass",
    points: [
      spotOf(one, u0, -half),
      spotOf(one, u1, -half),
      spotOf(one, u1, half),
      spotOf(one, u0, half),
    ],
    top: LEVEL + top,
  });
  const crags: Crag[] = [
    { kind: "round", x: TOWER.x, y: TOWER.y, r: TOWER.r, top: LEVEL + 142 },
  ];
  for (const s of [-1, 1]) {
    for (let k = 0; k < SLICES; k++) {
      const step = (HALL.long - HALL.gate) / SLICES;
      const [a, c] = [HALL.gate + k * step, HALL.gate + (k + 1) * step];
      const [p, q] = [hallAt(a), hallAt(c)];
      crags.push({
        kind: "mass",
        points: [
          [p.x - p.half, HALL.y - s * a],
          [p.x + p.half, HALL.y - s * a],
          [q.x + q.half, HALL.y - s * c],
          [q.x - q.half, HALL.y - s * c],
        ],
        top: LEVEL + (p.top + q.top) / 2 + 3,
      });
    }
    const middle = { x: (HANGAR.x0 + HANGAR.x1) / 2, turn: -WEST };
    const long = (HANGAR.x1 - HANGAR.x0) / 2;
    crags.push(
      box({ ...middle, y: HANGAR.y + s * 92 }, [-long, long], 5, 34),
      box(
        { ...middle, y: HANGAR.y + s * BELTS.off },
        [-long + 26, long - 26],
        BELTS.half,
        BELTS.high
      )
    );
  }
  // (on roule sous les avions : seules leurs roues arrêtent)
  for (const plane of PLANES) {
    for (const [u, v, r] of gearOf(plane.kind)) {
      const [x, y] = spotOf(plane, u, v);
      crags.push({ kind: "round", x, y, r, top: LEVEL + r * 2 });
    }
  }
  for (const taxi of TAXIS) {
    crags.push(box(taxi, [-11, 11], 5.5, 11));
  }
  for (const tug of TUGS) {
    crags.push(box(tug, [-TRAIN.cars * TRAIN.step - 7, 8], 5, 9));
  }
  for (const stairs of STAIRS) {
    crags.push(box(stairs, [-15, 9], 4.5, 15));
  }
  crags.push(box(TANKER, [-17, 17], 6.5, 15));
  return crags;
}

/** L'arche, le hangar, le dos des avions garés : on s'y pose, on passe dessous */
export function airportRoofs(): IslandSurface[] {
  const grid = (
    [x0, x1]: readonly [number, number],
    [y0, y1]: readonly [number, number],
    cell: number,
    height: (y: number) => number
  ): IslandSurface => {
    const cols = Math.round((x1 - x0) / cell) + 1;
    const rows = Math.round((y1 - y0) / cell) + 1;
    return {
      x: x0,
      y: y0,
      cell,
      cols,
      heights: Array.from({ length: cols * rows }, (_, k) =>
        height(y0 + Math.floor(k / cols) * cell)
      ),
    };
  };
  return [
    grid(
      [HALL.x - ARCH.west, HALL.x + ARCH.east],
      [HALL.y - 28, HALL.y + 28],
      4,
      (y) => LEVEL + archTop(y - HALL.y) + ARCH.thick
    ),
    grid(
      [HANGAR.x0, HANGAR.x1 + 6],
      [HANGAR.y - 80, HANGAR.y + 80],
      8,
      (y) => LEVEL + hangarTop(y - HANGAR.y) + 3
    ),
    // (le Grand Tour décolle : pas de toit fixe à sa place)
    ...PLANES.filter((plane) => plane.kind !== "tour").map((plane) => {
      const { long, r, axis } = PLANE_SIZES[plane.kind];
      return grid(
        [plane.x - long * 0.44, plane.x + long * 0.3],
        [plane.y - r * 0.8, plane.y + r * 0.8],
        r * 0.4,
        () => LEVEL + axis + r
      );
    }),
  ];
}

/** La pelouse est tondue, sauf le long de l'eau */
export const AIRPORT_GRASSLESS: readonly [number, number, number, number][] = [
  [312, 12_590, 1190, 14_530],
];
