import type { Crag } from "../progression/climber";

/**
 * Le Camp des Montgolfières, au bord du plateau du désert, au-dessus du bayou : une
 * prairie ronde, le grand ballon amarré au milieu, l'hélice des ballons où l'on rebondit,
 * l'anneau des tremplins, puis les tentes. Les mêmes nombres que tools/hub/balloons.py
 * (le sol). Carte en px, 0° à l'est, 90° au sud.
 */

export const MID = { x: 14_140, y: 14_220 } as const;
export const LEVEL = 73;
/** La prairie à plat, puis là où le relief reprend */
export const FLAT = 372;
export const EDGE = 470;

const RAD = Math.PI / 180;
export const polar = (degrees: number, r: number): [number, number] => [
  MID.x + Math.cos(degrees * RAD) * r,
  MID.y + Math.sin(degrees * RAD) * r,
];
const round = ([x, y]: [number, number]) => ({
  x: Math.round(x),
  y: Math.round(y),
});

/** Le grand ballon : son enveloppe, et la terrasse de son sommet (l'arrivée) */
export const GIANT = { r: 62, belly: LEVEL + 170, top: LEVEL + 232 } as const;
export const CROWN = { x: MID.x, y: MID.y, r: 30, top: GIANT.top } as const;

/** Un ballon où l'on rebondit : son sommet */
export interface Top {
  x: number;
  y: number;
  r: number;
  top: number;
}
/** L'hélice : douze ballons, de plus en plus haut autour du grand */
export const HOPS: readonly Top[] = Array.from({ length: 12 }, (_, k) => ({
  ...round(polar(200 + k * 35, 168 - k * 4.5)),
  r: 23,
  top: LEVEL + 46 + k * 16,
}));
/** Un point de passage tous les trois ballons : on y remonte d'un seul coup de coussin */
export const STAGES: readonly number[] = [2, 5, 8, 11];
/** Les coussins d'air chaud, au sol : le départ, puis un au pied de chaque passage */
export const PADS: readonly (Top & { to: number })[] = [
  { ...round(polar(172, 176)), r: 19, top: LEVEL, to: HOPS[0].top },
  ...STAGES.slice(0, 3).map((k) => {
    const { x, y } = HOPS[k];
    const [dx, dy] = [x - MID.x, y - MID.y];
    const far = Math.hypot(dx, dy);
    return {
      x: Math.round(MID.x + (dx / far) * (far + 44)),
      y: Math.round(MID.y + (dy / far) * (far + 44)),
      r: 17,
      top: LEVEL,
      to: HOPS[k].top,
    };
  }),
];

/** Les tremplins : sur l'anneau, l'un après l'autre dans le même sens */
export const RAMP = { r: 262, long: 74, half: 21, high: 22 } as const;
export interface Ramp {
  foot: readonly [number, number];
  lip: readonly [number, number];
  /** Le sens du saut (unitaire, carte) */
  ux: number;
  uy: number;
}
export const RAMPS: readonly Ramp[] = [35, 125, 215, 305].map((a) => {
  const [x, y] = polar(a, RAMP.r);
  // (dans le sens des angles qui montent, un peu vers le dedans : l'anneau tourne)
  const way = (a + 90 + 9) * RAD;
  const [ux, uy] = [Math.cos(way), Math.sin(way)];
  const half = RAMP.long / 2;
  return {
    foot: [x - ux * half, y - uy * half],
    lip: [x + ux * half, y + uy * half],
    ux,
    uy,
  };
});

/** Les tentes : où, leur tour (rad, monde), leurs couleurs (balloons-models.ts) */
export const TENTS = [
  14, 29, 62, 80, 100, 118, 152, 168, 184, 222, 296, 318,
].map((a, k) => {
  const [x, y] = polar(a, 336 + (k % 3) * 7);
  return { x, y, r: 17 + (k % 2) * 4, turn: -a * RAD, tint: k };
});
/** Le ballon qui boude ; les trois sources d'air chaud ; la nacelle de la promenade */
export const SULKER = { ...round(polar(246, 326)), h: LEVEL } as const;
export const CHILI = { ...round(polar(44, 326)), h: LEVEL } as const;
export const TEAPOT = { ...round(polar(134, 326)), h: LEVEL } as const;
export const PODIUM = { ...round(polar(202, 330)), h: LEVEL } as const;
export const DOCK = { ...round(polar(344, 318)), h: LEVEL } as const;
export const DOCK_R = 17;
/** Où l'on monte dans la nacelle, où l'on en redescend */
export const BOARD = { ...round(polar(340, 288)), rotation: 270 } as const;

/** Les ballons du ciel : leur place, leur hauteur, leur taille, leur robe */
export interface Floating {
  x: number;
  y: number;
  z: number;
  size: number;
  tint: number;
}
const spread = (k: number, by: number) => (k * by) % 1;
export const FLOATING: readonly Floating[] = Array.from(
  { length: 38 },
  (_, k) => {
    const [x, y] = polar(k * 137.5, 300 + 430 * Math.sqrt(spread(k, 0.618)));
    return {
      x,
      y,
      z: LEVEL + 130 + 210 * spread(k + 1, 0.755),
      size: 0.9 + 0.75 * spread(k, 0.387),
      tint: k % 6,
    };
  }
);

export const inBalloons = (x: number, y: number, h: number) =>
  h < 420 && Math.hypot(x - MID.x, y - MID.y) < EDGE;

/** Ce qui arrête le kart, et les tremplins où il monte */
export function balloonCrags(): Crag[] {
  const stone = (x: number, y: number, r: number, high: number): Crag => ({
    kind: "round",
    x,
    y,
    r,
    top: LEVEL + high,
  });
  return [
    ...RAMPS.map(({ foot, lip }, k): Crag => ({
      kind: "run",
      run: {
        id: `lampions-${k}`,
        name: "tremplin",
        half: RAMP.half,
        foot: LEVEL - 4,
        points: [
          [...foot, LEVEL],
          [...lip, LEVEL + RAMP.high],
        ],
      },
    })),
    ...TENTS.map(({ x, y, r }) => stone(x, y, r, 30)),
    // (l'ancre du grand ballon)
    stone(MID.x, MID.y, 15, 14),
    stone(SULKER.x, SULKER.y, 20, 16),
    stone(CHILI.x, CHILI.y - 16, 10, 14),
    stone(TEAPOT.x, TEAPOT.y + 16, 10, 14),
    stone(PODIUM.x, PODIUM.y - 16, 10, 12),
    // (le quai de bois de la nacelle)
    stone(DOCK.x, DOCK.y, DOCK_R, 3),
  ];
}

/** Pas d'herbe sous les tentes ni sur l'anneau : elle les traverserait */
export const BALLOON_GRASSLESS: readonly [number, number, number, number][] = [
  [MID.x - 250, MID.y - 350, MID.x + 250, MID.y + 350],
  [MID.x - 350, MID.y - 250, MID.x + 350, MID.y + 250],
];
