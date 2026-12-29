import { FLOOR } from "./kermesse-layout";

/**
 * LE GRAND TOUR, les montagnes russes de la kermesse : une voie fermée autour de la
 * cuvette, de la gare à la gare. Le kart y roule tout seul ; le joueur se penche pour
 * attraper les anneaux. Pur : px de la carte, hauteurs en px au-dessus de la mer, angles
 * d'un kart (rad : 0 au sud, il avance vers (sin, cos)).
 */

/** Ses points de passage : (x, y, hauteur sur le fond) ; le premier est la gare */
const KNOTS: readonly (readonly [number, number, number])[] = [
  [11_180, 21_122, 7],
  [11_085, 20_980, 22],
  [11_010, 20_790, 78],
  [10_840, 20_705, 124],
  [10_610, 20_730, 134],
  [10_390, 20_790, 78],
  [10_180, 20_870, 36],
  [9998, 20_986, 62],
  [9830, 21_108, 98],
  [9720, 21_260, 72],
  [9700, 21_430, 46],
  [9770, 21_590, 66],
  [9920, 21_730, 88],
  [10_100, 21_840, 52],
  [10_310, 21_930, 34],
  [10_560, 21_990, 62],
  [10_800, 22_010, 80],
  [11_045, 21_972, 46],
  [11_270, 21_985, 34],
  [11_500, 22_000, 66],
  [11_725, 21_955, 84],
  [11_930, 21_842, 52],
  [12_138, 21_768, 41],
  [12_260, 21_668, 58],
  [12_370, 21_568, 66],
  [12_405, 21_420, 74],
  [12_340, 21_260, 92],
  [12_240, 21_090, 72],
  [12_090, 20_900, 80],
  [11_880, 20_800, 88],
  [11_670, 20_800, 62],
  [11_520, 20_880, 46],
  [11_430, 20_985, 40],
  [11_345, 21_085, 27],
  [11_265, 21_122, 12],
];

/** Un point de la voie, tous les STEP px */
export interface RailPose {
  x: number;
  y: number;
  h: number;
  /** Le cap (rad), la pente (rad, + : ça monte), le dévers (rad, + : gauche levée) */
  way: number;
  slope: number;
  bank: number;
  /** L'allure (px/s) */
  speed: number;
}

const STEP = 4;
/** La chaîne qui hisse le kart jusqu'au sommet ; ensuite la pente fait le reste */
const CHAIN = 110;
const PULL = 135;
const DRAG = 0.055;
const SLOWEST = 118;
const FASTEST = 260;
/** Le frein de la gare, sur cette longueur (px) */
const BRAKES = 230;
const DOCKING = 34;
const BANK_MOST = 0.62;

/** Catmull-Rom centripète entre b et c */
function between(
  [a, b, c, d]: readonly (readonly [number, number, number])[],
  t: number
): [number, number, number] {
  const gap = (p: readonly number[], q: readonly number[]) =>
    Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])) || 1;
  const t1 = gap(a, b);
  const t2 = t1 + gap(b, c);
  const t3 = t2 + gap(c, d);
  const u = t1 + (t2 - t1) * t;
  const mix = (
    p: readonly number[],
    q: readonly number[],
    from: number,
    to: number
  ) => p.map((v, i) => (v * (to - u) + q[i] * (u - from)) / (to - from));
  const ab = mix(a, b, 0, t1);
  const bc = mix(b, c, t1, t2);
  const cd = mix(c, d, t2, t3);
  const abc = mix(ab, bc, 0, t2);
  const bcd = mix(bc, cd, t1, t3);
  return mix(abc, bcd, t1, t2) as [number, number, number];
}

function lay(): RailPose[] {
  const n = KNOTS.length;
  const fine: [number, number, number][] = [];
  for (let k = 0; k < n; k++) {
    const four = [-1, 0, 1, 2].map((d) => KNOTS[(k + d + n) % n]);
    for (let i = 0; i < 60; i++) {
      fine.push(between(four, i / 60));
    }
  }
  fine.push(fine[0]);
  const runs = [0];
  for (let k = 1; k < fine.length; k++) {
    const [p, q] = [fine[k - 1], fine[k]];
    runs.push(runs[k - 1] + Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]));
  }
  const total = runs.at(-1)!;
  const count = Math.round(total / STEP);
  const spots: [number, number, number][] = [];
  for (let k = 0, i = 1; k < count; k++) {
    const s = (k / count) * total;
    while (runs[i] < s) {
      i++;
    }
    const t = (s - runs[i - 1]) / (runs[i] - runs[i - 1] || 1);
    spots.push(
      fine[i - 1].map((v, j) => v + (fine[i][j] - v) * t) as [
        number,
        number,
        number,
      ]
    );
  }
  const at = (k: number) => spots[(k + count) % count];
  const poses = spots.map(([x, y, z], k): RailPose => {
    const [p, q] = [at(k - 1), at(k + 1)];
    const flat = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return {
      x,
      y,
      h: FLOOR + z,
      way: Math.atan2(q[0] - p[0], q[1] - p[1]),
      slope: Math.atan((q[2] - p[2]) / flat),
      bank: 0,
      speed: 0,
    };
  });
  // L'allure : la chaîne jusqu'au sommet, puis l'élan
  const top = poses.reduce((a, one, k) => (one.h > poses[a].h ? k : a), 0);
  const long = total / count;
  let speed = CHAIN;
  for (const [k, one] of poses.entries()) {
    if (k > top) {
      const fall = poses[k - 1].h - one.h;
      speed = Math.sqrt(
        Math.max(0, speed * speed + 2 * PULL * fall - DRAG * speed * long)
      );
      speed = Math.min(FASTEST, Math.max(SLOWEST, speed));
    }
    const left = (count - k) * long;
    const start = DOCKING + k * long * 0.9;
    const stop = Math.sqrt(
      DOCKING ** 2 + (SLOWEST ** 2 - DOCKING ** 2) * (left / BRAKES)
    );
    one.speed = Math.min(speed, start, left < BRAKES ? stop : Infinity);
  }
  // Le dévers : couché dans le virage selon l'allure, adouci
  const lean = poses.map((one, k) => {
    const next = poses[(k + 3) % count].way;
    const last = poses[(k - 3 + count) % count].way;
    const turn = Math.atan2(Math.sin(next - last), Math.cos(next - last));
    // (le cap qui baisse : à droite, sa gauche se lève)
    const bend = -turn / (6 * long);
    return Math.max(
      -BANK_MOST,
      Math.min(BANK_MOST, Math.atan((bend * one.speed ** 2) / 95))
    );
  });
  const wide = 14;
  for (const [k, one] of poses.entries()) {
    let sum = 0;
    for (let d = -wide; d <= wide; d++) {
      sum += lean[(k + d + count) % count];
    }
    one.bank = sum / (2 * wide + 1);
  }
  return poses;
}

export const RAIL: readonly RailPose[] = lay();
export const RAIL_STEP =
  RAIL.reduce((sum, one, k) => {
    const next = RAIL[(k + 1) % RAIL.length];
    return sum + Math.hypot(next.x - one.x, next.y - one.y, next.h - one.h);
  }, 0) / RAIL.length;
export const RAIL_LENGTH = RAIL_STEP * RAIL.length;
/** La gare : le premier point de la voie */
export const STATION = RAIL[0];
/** Combien dure un tour (s) */
export const RAIL_TIME = RAIL.reduce(
  (sum, one) => sum + RAIL_STEP / one.speed,
  0
);

const turned = (a: number, b: number, t: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** La voie à `s` px de la gare, écrite dans `out` (rien d'alloué) */
export function onRail(s: number, out: RailPose): RailPose {
  const n = RAIL.length;
  const k = Math.min(n - 1e-6, Math.max(0, s / RAIL_STEP));
  const i = Math.floor(k);
  const t = k - i;
  const [a, b] = [RAIL[i], RAIL[(i + 1) % n]];
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.h = a.h + (b.h - a.h) * t;
  out.way = turned(a.way, b.way, t);
  out.slope = a.slope + (b.slope - a.slope) * t;
  out.bank = a.bank + (b.bank - a.bank) * t;
  out.speed = a.speed + (b.speed - a.speed) * t;
  return out;
}

export const railPose = (): RailPose => ({ ...RAIL[0] });

// ---- Les anneaux ----

/** Penché à fond, le kart se décale de (px) ; un anneau se prend à moins de */
export const LEAN = 9;
export const RING_REACH = 6.5;
export interface RailRing {
  /** Où sur la voie (px), et de quel côté (-1 à gauche, 1 à droite, 0 au milieu) */
  s: number;
  side: -1 | 0 | 1;
}
/** Par groupes : on a le temps de lire, puis de se pencher */
export const RAIL_RINGS: readonly RailRing[] = (() => {
  const rings: RailRing[] = [];
  const sides = [0, 1, -1, 1, 0, -1, 1, -1, 0, 1, -1, 0, -1, 1] as const;
  const [first, last] = [620, RAIL_LENGTH - 420];
  const gap = (last - first) / (sides.length - 1);
  for (const [n, side] of sides.entries()) {
    for (let k = -1; k <= 1; k++) {
      rings.push({ s: first + n * gap + k * 34, side });
    }
  }
  return rings;
})();

/** Un point à `off` px à droite de la voie, `up` px au-dessus, couché avec elle */
export function besideRail(
  pose: RailPose,
  off: number,
  up: number
): { x: number; y: number; h: number } {
  const [s, c] = [Math.sin(pose.way), Math.cos(pose.way)];
  // (sa droite : (-cos, sin) ; le dévers lève la gauche)
  const [cb, sb] = [Math.cos(pose.bank), Math.sin(pose.bank)];
  const flat = off * cb + up * sb;
  return {
    x: pose.x - c * flat,
    y: pose.y + s * flat,
    h: pose.h - off * sb + up * cb,
  };
}
