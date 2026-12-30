import {
  LEVEL,
  PLANES,
  RUNWAY,
  TARGET,
  type PlaneKind,
} from "./airport-layout";

/**
 * LES TRAJETS DES AVIONS : au sol, des lignes aux coins arrondis ; en l'air, une courbe
 * douce. Tout est posé une fois, tous les STEP px : place, cap, pente, inclinaison et
 * vitesse permise. Au sol tout tourne dans un seul sens (la voie vers le nord, la piste
 * vers le sud) : deux avions ne se font jamais face.
 */

const STEP = 10;
/** Leurs vitesses (px/s) : au pas, en virage, au décollage, en croisière */
const TAXI = 120;
const BEND = 72;
const ROLL = 270;
const CRUISE = 330;
const TOUR_CRUISE = 660;
/** Ce qu'ils gagnent, ce qu'ils perdent (px/s²) */
export const GAIN = 48;
export const LOSS = 60;
/** De cette hauteur au-dessus du sol, la vitesse de croisière est permise */
const HIGH = 260;

type Corner = readonly [x: number, y: number, r?: number];
type Stop = readonly [x: number, y: number, z: number];

export interface PlanePose {
  x: number;
  y: number;
  z: number;
  /** Où pointe son nez (rad, monde : 0 vers le nord, + vers l'ouest), nez levé, penché à droite */
  turn: number;
  pitch: number;
  roll: number;
  /** La vitesse permise ici (px/s) */
  limit: number;
}
export const planePose = (): PlanePose => ({
  x: 0,
  y: 0,
  z: LEVEL,
  turn: 0,
  pitch: 0,
  roll: 0,
  limit: 0,
});

export interface Route {
  length: number;
  /** Il attend là que la piste soit libre ; il l'a quittée en l'air ici (px ; -1 : non) */
  hold: number;
  clear: number;
  /** Il arrive : la piste est à lui d'ici … à là */
  approach: number;
  exit: number;
  at(s: number, out: PlanePose): PlanePose;
}

/** Les points d'une ligne aux coins arrondis, serrés */
function rounded(corners: readonly Corner[]): [number, number][] {
  const out: [number, number][] = [[corners[0][0], corners[0][1]]];
  for (let k = 1; k < corners.length; k++) {
    const [x, y, r = 0] = corners[k];
    const next = corners[k + 1];
    if (!next || !r) {
      out.push([x, y]);
      continue;
    }
    const [px, py] = corners[k - 1];
    const a = Math.hypot(x - px, y - py);
    const b = Math.hypot(next[0] - x, next[1] - y);
    const [ax, ay] = [(x - px) / a, (y - py) / a];
    const [bx, by] = [(next[0] - x) / b, (next[1] - y) / b];
    const bend = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by)));
    const cut = r * Math.tan(bend / 2);
    const side = Math.sign(ax * by - ay * bx);
    const [cx, cy] = [
      x - ax * cut - ay * r * side,
      y - ay * cut + ax * r * side,
    ];
    const from = Math.atan2(y - ay * cut - cy, x - ax * cut - cx);
    const steps = Math.max(2, Math.ceil((bend * r) / 3));
    for (let j = 0; j <= steps; j++) {
      const t = from + (side * bend * j) / steps;
      out.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
    }
  }
  return out;
}

/** Une courbe douce par ces points ; `before`, `after` : d'où il vient, où il va */
function curved(stops: readonly Stop[], before: Stop, after: Stop) {
  const all = [before, ...stops, after];
  const line: [number, number][] = [];
  const at: number[] = [];
  for (let k = 1; k + 2 < all.length; k++) {
    const [p, q, r, s] = [all[k - 1], all[k], all[k + 1], all[k + 2]];
    const n = Math.ceil(Math.hypot(r[0] - q[0], r[1] - q[1]) / 20);
    at.push(line.length);
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const mix = (i: 0 | 1) =>
        0.5 *
        (2 * q[i] +
          (r[i] - p[i]) * t +
          (2 * p[i] - 5 * q[i] + 4 * r[i] - s[i]) * t * t +
          (3 * q[i] - p[i] - 3 * r[i] + s[i]) * t ** 3);
      line.push([mix(0), mix(1)]);
    }
  }
  at.push(line.length);
  const last = stops.at(-1);
  line.push([last[0], last[1]]);
  return { line, at };
}

/** Une hauteur qui passe par ces clés sans jamais les dépasser (cubique monotone) */
function heights(keys: readonly (readonly [number, number])[]) {
  const n = keys.length;
  const slope = keys
    .slice(1)
    .map(([s, z], k) => (z - keys[k][1]) / (s - keys[k][0]));
  const lean = keys.map((_, k) => {
    if (k === 0 || k === n - 1 || slope[k - 1] * slope[k] <= 0) {
      return 0;
    }
    return (2 * slope[k - 1] * slope[k]) / (slope[k - 1] + slope[k]);
  });
  return (s: number) => {
    let k = 0;
    while (k < n - 2 && s > keys[k + 1][0]) {
      k++;
    }
    const wide = keys[k + 1][0] - keys[k][0];
    const t = Math.max(0, Math.min(1, (s - keys[k][0]) / wide));
    const u = 1 - t;
    return (
      keys[k][1] * (1 + 2 * t) * u * u +
      lean[k] * wide * t * u * u +
      keys[k + 1][1] * t * t * (3 - 2 * t) -
      lean[k + 1] * wide * t * t * u
    );
  };
}

interface Plan {
  /** Au sol jusqu'au bout de la piste, s'il part */
  out?: readonly Corner[];
  air: readonly Stop[];
  /** Au sol depuis le seuil de la piste, s'il arrive */
  back?: readonly Corner[];
  cruise: number;
  /** Il commence à arriver à ce point de `air` */
  approach?: number;
}

/** Les roues quittent la piste, la touchent (y) */
const LIFT = 13_640;
const TOUCH = 12_900;
const EXIT_AFTER = 130;

function route({ out, air, back, cruise, approach }: Plan): Route {
  const first = air[0];
  const last = air.at(-1);
  const lead: Stop = out ? [first[0], first[1] - 900, 0] : first;
  const tail: Stop = back ? [last[0], last[1] + 900, 0] : last;
  const { line, at } = curved(air, lead, tail);
  const ground = out ? rounded(out) : [];
  const raw = [...ground, ...line.slice(out ? 1 : 0)];
  const airAt = at.map((k) => k + Math.max(0, ground.length - 1));
  const touchdown = raw.length - 1;
  if (back) {
    raw.push(...rounded(back).slice(1));
  }
  const run = [0];
  for (let k = 1; k < raw.length; k++) {
    run.push(
      run[k - 1] +
        Math.hypot(raw[k][0] - raw[k - 1][0], raw[k][1] - raw[k - 1][1])
    );
  }
  const total = run.at(-1);
  const keys: [number, number][] = [];
  const outEnd = out ? run[ground.length - 1] : 0;
  if (out) {
    keys.push([0, LEVEL], [outEnd - (first[1] - LIFT), LEVEL]);
  }
  for (const [k, stop] of air.entries()) {
    keys.push([run[airAt[k]], stop[2]]);
  }
  const touch = run[touchdown] + TOUCH - last[1];
  if (back) {
    keys.push([touch, LEVEL], [total, LEVEL]);
  }
  const high = heights(keys);
  const n = Math.ceil(total / STEP) + 1;
  const wide = total / (n - 1);
  const [xs, ys, zs, turns, pitches, rolls, limits] = Array.from(
    { length: 7 },
    () => new Float64Array(n)
  );
  for (let k = 0, j = 0; k < n; k++) {
    const s = k * wide;
    while (j < raw.length - 2 && run[j + 1] < s) {
      j++;
    }
    const t = Math.min(1, (s - run[j]) / Math.max(1e-6, run[j + 1] - run[j]));
    xs[k] = raw[j][0] + (raw[j + 1][0] - raw[j][0]) * t;
    ys[k] = raw[j][1] + (raw[j + 1][1] - raw[j][1]) * t;
    zs[k] = high(s);
  }
  for (let k = 0; k < n; k++) {
    const [a, b] = [Math.max(0, k - 1), Math.min(n - 1, k + 1)];
    const turn = Math.atan2(xs[a] - xs[b], ys[a] - ys[b]);
    const was = k ? turns[k - 1] : turn;
    turns[k] = turn + Math.round((was - turn) / (2 * Math.PI)) * 2 * Math.PI;
    pitches[k] = Math.atan((zs[b] - zs[a]) / ((b - a) * wide));
  }
  const runway = (s: number, x: number) =>
    Math.abs(x - RUNWAY.x) < 2 && (!out || s > run[1] + 400);
  for (let k = 0; k < n; k++) {
    const reach = 24;
    const [a, b] = [Math.max(0, k - reach), Math.min(n - 1, k + reach)];
    const up = Math.min(1, (zs[k] - LEVEL) / HIGH);
    // (il se penche dans ses virages, jamais au sol)
    const rate = (turns[b] - turns[a]) / ((b - a) * wide);
    rolls[k] = Math.max(-0.4, Math.min(0.4, -rate * 620)) * up;
    const bends =
      Math.abs(turns[Math.min(n - 1, k + 1)] - turns[Math.max(0, k - 1)]) >
      0.02;
    const slow = bends ? BEND : TAXI;
    limits[k] =
      zs[k] > LEVEL + 0.2 || runway(k * wide, xs[k])
        ? ROLL + (cruise - ROLL) * up
        : slow;
  }
  if (back) {
    limits[n - 1] = 0;
  }
  if (out) {
    limits[0] = 24;
  }
  // (jamais plus vite que ce qu'il peut gagner, ou perdre avant la suite)
  for (let k = 1; k < n; k++) {
    limits[k] = Math.min(
      limits[k],
      Math.sqrt(limits[k - 1] ** 2 + 2 * GAIN * wide)
    );
  }
  for (let k = n - 2; k >= 0; k--) {
    limits[k] = Math.min(
      limits[k],
      Math.sqrt(limits[k + 1] ** 2 + 2 * LOSS * wide)
    );
  }
  const near = (s: number) => Math.max(0, Math.min(n - 1.000_001, s / wide));
  let hold = -1;
  let exit = -1;
  for (let k = 0; k < n; k++) {
    const s = k * wide;
    if (out && hold < 0 && s < outEnd && xs[k] < RUNWAY.x + RUNWAY.half + 62) {
      hold = s;
    }
    if (back && exit < 0 && s > touch && xs[k] > RUNWAY.x + EXIT_AFTER) {
      exit = s;
    }
  }
  return {
    length: total,
    hold,
    clear: out ? outEnd : -1,
    approach: back ? run[airAt[approach ?? 0]] : -1,
    exit,
    at(s, pose) {
      const f = near(s);
      const k = Math.floor(f);
      const t = f - k;
      const mix = (list: Float64Array) => list[k] + (list[k + 1] - list[k]) * t;
      pose.x = mix(xs);
      pose.y = mix(ys);
      pose.z = mix(zs);
      pose.turn = mix(turns);
      pose.pitch = mix(pitches);
      pose.roll = mix(rolls);
      pose.limit = mix(limits);
      return pose;
    },
  };
}

// ---- Les trajets ----

const X = RUNWAY.x;
/** La voie des avions, ses bretelles */
const LANE = 600;
const [NORTH, MIDDLE, SOUTH] = [12_720, 13_560, 14_400];
const END = 14_440;
const START = 12_640;
const standOf = (id: string) => PLANES.find((one) => one.id === id)!;
const TOUR = standOf("tour");

/** Le Grand Tour : du parking au parking, tout autour de l'île */
export const TOUR_ROUTE = route({
  cruise: TOUR_CRUISE,
  out: [
    [TOUR.x, TOUR.y],
    [TOUR.x, NORTH, 90],
    [X, NORTH, 80],
    [X, END],
  ],
  air: [
    [X, END, 66],
    [X, 15_800, 240],
    [1000, 17_600, 420],
    [4200, 18_600, 580],
    [9200, 18_300, 650],
    [15_000, 19_300, 700],
    [20_800, 18_500, 730],
    [24_600, 15_000, 790],
    [24_300, 10_600, 910],
    [22_300, 7300, 1110],
    [19_000, 5700, 1160],
    [14_300, 3300, 1080],
    [9800, 2700, 880],
    [4600, 3600, 740],
    [1500, 7000, 540],
    [X, 10_200, 300],
    [X, 11_500, 140],
    [X, START, 30],
  ],
  approach: 15,
  back: [
    [X, START],
    [X, MIDDLE, 80],
    [LANE, MIDDLE, 80],
    [LANE, 13_080, 80],
    [TOUR.x, 12_985, 80],
    [TOUR.x, TOUR.y],
  ],
});

/** L'atterrissage de précision : du nord droit vers la cible, puis au large */
export const JUMP_ROUTE = route({
  cruise: 190,
  air: [
    [TARGET.x, 11_900, 262],
    [TARGET.x, 13_200, 262],
    [TARGET.x, 14_700, 262],
    [800, 16_300, 420],
    [-900, 18_000, 640],
  ],
});
/** Il apparaît là ; juste avant la cible, il est trop tard pour attendre encore */
export const JUMP_FROM = 260;
export const JUMP_BY = 2300;

const away = (corners: readonly Corner[]): Route =>
  route({
    cruise: CRUISE,
    out: [...corners, [LANE, NORTH, 90], [X, NORTH, 80], [X, END]],
    air: [
      [X, END, 66],
      [X, 15_500, 210],
      [-150, 16_900, 380],
      [-1500, 18_300, 560],
    ],
  });
const home = (corners: readonly Corner[]): Route =>
  route({
    cruise: CRUISE,
    air: [
      [-1500, 8600, 560],
      [0, 10_000, 330],
      [X, 11_500, 140],
      [X, START, 30],
    ],
    back: [[X, START], ...corners],
  });
const [JAUNE, VERT] = [standOf("jaune"), standOf("vert")];

export interface Rounds {
  id: string;
  kind: PlaneKind;
  away: Route;
  home: Route;
}
/** Ceux qui vont et viennent */
export const ROUNDS: readonly Rounds[] = [
  {
    id: "jaune",
    kind: JAUNE.kind,
    away: away([
      [JAUNE.x, JAUNE.y],
      [LANE, JAUNE.y, 90],
    ]),
    home: home([
      [X, MIDDLE, 80],
      [858, MIDDLE, 40],
      [858, JAUNE.y, 40],
      [JAUNE.x, JAUNE.y],
    ]),
  },
  {
    id: "vert",
    kind: VERT.kind,
    away: away([
      [VERT.x, VERT.y],
      [LANE, VERT.y, 90],
    ]),
    home: home([
      [X, SOUTH, 80],
      [LANE, SOUTH, 80],
      [LANE, 13_900, 80],
      [858, 13_900, 54],
      [858, VERT.y, 54],
      [VERT.x, VERT.y],
    ]),
  },
];
