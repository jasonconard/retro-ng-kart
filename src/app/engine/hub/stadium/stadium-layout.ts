import type { Crag } from "../progression/climber";

/**
 * Le Stade de la Casse, dans la prairie à l'est de Retro City : une piste de terre en
 * cuvette, son mur de pneus, ses gradins sur un talus, la casse de voitures à côté.
 * Les mêmes nombres que tools/hub/stadium.py (le sol). Carte en px, 0° à l'est, 90° au sud.
 */

export const STADIUM_ID = "stadium-arena";
export const MID = { x: 5870, y: 10_150 } as const;
export const LEVEL = 60;
/** Le mur de pneus ; le devant et le dos des gradins */
export const WALL = 306;
export const STANDS_FROM = 328;
export const BACK = 440;
const BANK = 14;
const BANK_FROM = 236;
const DIP = { r: 92, deep: 9 } as const;
const MOUNDS = { at: 172, r: 54, high: 14, angles: [45, 135, 225, 315] };
const GATE = 34;
const GATE_EASE = 40;
/** Les flaques de boue : (angle, distance du milieu, rayon) */
export const MUD: readonly (readonly [number, number, number])[] = [
  [0, 176, 27],
  [90, 168, 30],
  [180, 180, 28],
  [270, 172, 26],
  [68, 46, 22],
];
/** Les mêmes sur la carte : (x, y, rayon) */
export const MUD_SPOTS = MUD.map(([degrees, away, r]) => {
  const a = (degrees * Math.PI) / 180;
  return [MID.x + Math.cos(a) * away, MID.y + Math.sin(a) * away, r] as const;
});
/** Les gradins : de l'angle, à l'angle, combien de rangs */
export const STANDS = [
  { from: 22, to: 158, tiers: 7, roof: true },
  { from: 168, to: 246, tiers: 5, roof: false },
  // (plus bas : le défi de dérapage de la ville passe derrière)
  { from: 294, to: 338, tiers: 4, roof: false },
] as const;
export const TIER = { deep: 14, high: 8 } as const;
/** Les mâts d'éclairage */
export const MASTS = {
  r: 458,
  high: 128,
  angles: [15, 163, 251, 289],
} as const;

const RAD = Math.PI / 180;
export const polar = (degrees: number, r: number): [number, number] => [
  MID.x + Math.cos(degrees * RAD) * r,
  MID.y + Math.sin(degrees * RAD) * r,
];
const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/** Dans une porte (1), sur le talus (0) */
function gate(dx: number, dy: number): number {
  const off = Math.min(
    dy < 0 ? Math.abs(dx) : Infinity,
    dx > 0 ? Math.abs(dy) : Infinity
  );
  return 1 - smooth((off - GATE) / GATE_EASE);
}

/** La hauteur du sol, du milieu au dos des gradins (stadium.py `floor`) */
export function floorAt(x: number, y: number): number {
  const [dx, dy] = [x - MID.x, y - MID.y];
  const d = Math.hypot(dx, dy);
  let h = LEVEL - DIP.deep * (1 - smooth(d / DIP.r));
  for (const a of MOUNDS.angles) {
    const [cx, cy] = polar(a, MOUNDS.at);
    h += MOUNDS.high * (1 - smooth(Math.hypot(x - cx, y - cy) / MOUNDS.r));
  }
  const bank = smooth((d - BANK_FROM) / (WALL - 8 - BANK_FROM));
  return h + BANK * bank * (1 - gate(dx, dy));
}

/** Une porte ouverte dans le mur de pneus, à cet angle ? */
export const inGate = (degrees: number): boolean => {
  const [x, y] = polar(degrees, WALL);
  return gate(x - MID.x, y - MID.y) > 0.5;
};

export const inStadium = (x: number, y: number, h: number) =>
  h < 320 &&
  (Math.hypot(x - MID.x, y - MID.y) < BACK + 40 ||
    (x > YARD.x0 && x < YARD.x1 && y > YARD.y0 && y < YARD.y1) ||
    (x > MID.x && x <= YARD.x0 && Math.abs(y - MID.y) < 70));

// ---- La casse ----

export const YARD = { x0: 6560, y0: 9990, x1: 6840, y1: 10_330 } as const;
/** Les piles d'épaves : combien, tournées (rad, monde) */
export const STACKS = [
  { x: 6602, y: 10_212, cars: 4, turn: 0.1 },
  { x: 6602, y: 10_246, cars: 3, turn: -0.12 },
  { x: 6598, y: 10_284, cars: 5, turn: 0.05 },
  { x: 6652, y: 10_300, cars: 4, turn: 0.2 },
  { x: 6696, y: 10_304, cars: 2, turn: -0.15 },
  { x: 6812, y: 10_190, cars: 3, turn: 1.5 },
  { x: 6814, y: 10_232, cars: 5, turn: 1.62 },
  { x: 6812, y: 10_276, cars: 4, turn: 1.5 },
  { x: 6742, y: 10_020, cars: 3, turn: 0.3 },
  { x: 6790, y: 10_018, cars: 5, turn: -0.1 },
] as const;
export const CAR = { long: 30, wide: 15, high: 6.4 } as const;
export const CRANE = { x: 6730, y: 10_236, high: 74, reach: 62 } as const;
export const PRESS = {
  x: 6790,
  y: 10_096,
  long: 40,
  wide: 28,
  high: 34,
} as const;
export const HUT = {
  x: 6600,
  y: 10_044,
  long: 40,
  wide: 28,
  high: 22,
} as const;
/** La dépanneuse attend là, le nez vers le stade */
export const TRUCK_HOME = { x: 6530, y: 10_150 } as const;
/** Un pilier de chaque côté des deux portes */
export const PORTAL = { half: 50, y: MID.y - 446, high: 58 } as const;

type Corner = [number, number];
/** Un pavé tourné : ses quatre coins */
export function corners(
  at: { x: number; y: number },
  long: number,
  wide: number,
  turn = 0
): Corner[] {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([u, v]): Corner => {
    const [a, b] = [(u * long) / 2, (v * wide) / 2];
    return [at.x + a * c - b * s, at.y - a * s - b * c];
  });
}

const STEP = 8;
/** Ce qui arrête le kart */
export function stadiumCrags(): Crag[] {
  const arc = (from: number, to: number, r0: number, r1: number): Corner[] => [
    polar(from, r0),
    polar(to, r0),
    polar(to, r1),
    polar(from, r1),
  ];
  const crags: Crag[] = [];
  for (let a = 0; a < 360; a += STEP / 2) {
    if (!inGate(a + STEP / 4)) {
      crags.push({
        kind: "mass",
        points: arc(a, a + STEP / 2, WALL, WALL + 11),
        top: LEVEL + BANK + 12,
      });
    }
  }
  for (const { from, to, tiers } of STANDS) {
    const parts = Math.ceil((to - from) / STEP);
    const step = (to - from) / parts;
    for (let k = 0; k < parts; k++) {
      crags.push({
        kind: "mass",
        points: arc(
          from + k * step,
          from + (k + 1) * step,
          STANDS_FROM,
          STANDS_FROM + tiers * TIER.deep + 4
        ),
        top: LEVEL + BANK + tiers * TIER.high + 10,
      });
    }
  }
  for (const a of MASTS.angles) {
    const [x, y] = polar(a, MASTS.r);
    crags.push({ kind: "round", x, y, r: 5, top: LEVEL + MASTS.high });
  }
  for (const s of [-1, 1]) {
    crags.push({
      kind: "round",
      x: MID.x + s * PORTAL.half,
      y: PORTAL.y,
      r: 6,
      top: LEVEL + PORTAL.high,
    });
  }
  for (const one of STACKS) {
    crags.push({
      kind: "mass",
      points: corners(one, CAR.long, CAR.wide, one.turn),
      top: LEVEL + one.cars * CAR.high,
    });
  }
  crags.push(
    { kind: "round", x: CRANE.x, y: CRANE.y, r: 11, top: LEVEL + CRANE.high },
    {
      kind: "mass",
      points: corners(PRESS, PRESS.long, PRESS.wide),
      top: LEVEL + PRESS.high,
    },
    {
      kind: "mass",
      points: corners(HUT, HUT.long, HUT.wide),
      top: LEVEL + HUT.high,
    }
  );
  return crags;
}

/** Ni herbe dans la terre battue, ni dans la casse */
export const STADIUM_GRASSLESS: readonly [number, number, number, number][] = [
  [MID.x - 320, MID.y - 320, MID.x + 320, MID.y + 320],
  [MID.x - 440, MID.y - 180, MID.x + 440, MID.y + 180],
  [MID.x - 180, MID.y - 440, MID.x + 180, MID.y + 440],
  [6300, 10_100, 6570, 10_200],
  [YARD.x0 - 20, YARD.y0 - 20, YARD.x1 + 20, YARD.y1 + 20],
];
