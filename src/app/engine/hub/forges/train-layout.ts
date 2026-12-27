import type { Racer } from "../../models/racer";
import { type Bar, type Post, Solids } from "../eastcoast/solids";
import type { IslandStrip } from "../hub-platforms";
import { type Spot, type Worker } from "./foundry-layout";
import { PIERS, RAIL_STEP, RAILS, SITES } from "./train.data";

/**
 * Le petit train de minerai : sa voie (tools/hub/forge_train.py), sa gare, ses wagons, ce
 * qu'on roule et ce qui arrête le kart. Pur.
 */

export const LOOP = RAILS.length * RAIL_STEP;
/** La moitié de la voie, l'écart des rails à l'axe (px) */
export const TRACK = { half: 11, rail: 4.6 } as const;
/** Au-dessus du sol de plus que ça, la voie est un pont */
const RAISED = 1.8;

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Vers où elle va (rad, carte : 0 à l'est, un quart de tour au sud) */
  way: number;
  /** Sa montée (rad) */
  pitch: number;
}
export const pose = (): Pose => ({ x: 0, y: 0, z: 0, way: 0, pitch: 0 });

const wrap = (s: number) => ((s % LOOP) + LOOP) % LOOP;
/** D'un point de la voie à un autre, dans le sens de la marche (0 … LOOP) */
export const ahead = (from: number, to: number) => wrap(to - from);

/** Les rails à `s` px de l'origine : écrit x, y, z dans `out` */
export function railAt(s: number, out: Pose): Pose {
  const at = wrap(s) / RAIL_STEP;
  const k = Math.floor(at) % RAILS.length;
  const t = at - Math.floor(at);
  const [a, b] = [RAILS[k], RAILS[(k + 1) % RAILS.length]];
  out.x = a[0] + (b[0] - a[0]) * t;
  out.y = a[1] + (b[1] - a[1]) * t;
  out.z = a[2] + (b[2] - a[2]) * t;
  return out;
}

const tail = pose();
/** Une voiture posée sur ses deux essieux, à `axle` px de part et d'autre de `s` */
export function carPose(s: number, axle: number, out: Pose): Pose {
  railAt(s + axle, out);
  railAt(s - axle, tail);
  const [dx, dy, dz] = [out.x - tail.x, out.y - tail.y, out.z - tail.z];
  out.way = Math.atan2(dy, dx);
  out.pitch = Math.atan2(dz, Math.hypot(dx, dy));
  out.x -= dx / 2;
  out.y -= dy / 2;
  out.z -= dz / 2;
  return out;
}

/** Le point de la voie le plus proche de (x, y) : `s`, et l'écart */
export function nearestRail(
  x: number,
  y: number,
  out = { s: 0, off: 0 }
): { s: number; off: number } {
  out.off = Infinity;
  for (const [k, RAIL] of RAILS.entries()) {
    const d = Math.hypot(RAIL[0] - x, RAIL[1] - y);
    if (d < out.off) {
      out.off = d;
      out.s = k * RAIL_STEP;
    }
  }
  return out;
}

// ---- Les voitures ----

/** Le plancher d'un wagon plat au-dessus des rails ; la moitié de sa largeur roulée */
export const FLOOR = 6.5;
export const FLAT = { half: 13, long: 23 } as const;

export type CarKind = "engine" | "tender" | "flat" | "ore";
export interface Car {
  kind: CarKind;
  /** Son milieu, derrière le nez de la locomotive (px) */
  back: number;
  /** La moitié de sa longueur, de sa largeur ; de son milieu à un essieu */
  long: number;
  half: number;
  axle: number;
  /** Ce qui dépasse des rails (px) : plus haut, on lui passe au-dessus */
  high: number;
}
export const CARS: readonly Car[] = [
  { kind: "engine", back: 21, long: 21, half: 8.5, axle: 11, high: 24 },
  { kind: "tender", back: 55, long: 11, half: 8.5, axle: 6, high: 16 },
  { kind: "flat", back: 91, long: 23, half: 13, axle: 14, high: FLOOR },
  { kind: "flat", back: 140, long: 23, half: 13, axle: 14, high: FLOOR },
  { kind: "ore", back: 180, long: 14, half: 9.5, axle: 8, high: 17 },
  { kind: "ore", back: 211, long: 14, half: 9.5, axle: 8, high: 17 },
];
export const TRAIN = 225;

// ---- La gare ----

const middle = nearestRail(SITES.station[0], 7650).s;
/** Le nez de la locomotive quand le train est à quai : les wagons plats au milieu */
export const STOP = middle + 115.5;
const quay = carPose(middle, 40, pose());
/** La gare : u dans le sens de la marche, v vers la ville (à droite du train) */
export const STATION = {
  x: quay.x,
  y: quay.y,
  way: quay.way,
  /** Le dessus de ses rails, de son quai */
  rail: quay.z,
  top: quay.z + FLOOR,
  ground: SITES.station[2],
  /** Le quai : sa moitié, d'où à où (v), la longueur de ses rampes */
  long: 72,
  from: 13.4,
  to: 41,
  ramp: 42,
} as const;
const [COS, SIN] = [Math.cos(STATION.way), Math.sin(STATION.way)];
export const stationToMap = (u: number, v: number): Spot => [
  STATION.x + u * COS - v * SIN,
  STATION.y + u * SIN + v * COS,
];
/** Le bâtiment, derrière le quai : son milieu (u), sa moitié, d'où à où (v), sa hauteur */
export const HOUSE = { u: -8, half: 34, from: 48, to: 82, high: 27 } as const;
/** Les colonnes de la marquise (u), leur ligne (v) */
export const CANOPY = { at: [-54, -18, 18, 54], v: 38.5, high: 25 } as const;
/** La cloche du départ, au bout du quai */
export const STATION_BELL = { u: 63, v: 36, r: 4.6 } as const;

// ---- Les passages à niveau ----

/** Où une route coupe la voie : la route de la vallée, la rue de l'entrée */
export const CROSSINGS: readonly number[] = [
  nearestRail(24_834, 7550).s,
  nearestRail(25_166, 7338).s,
];
/** Leurs feux : un poteau de chaque côté, hors de la rue (x, y, sol) */
export const SIGNALS: readonly (readonly [number, number, number])[] =
  CROSSINGS.flatMap((s, n) =>
    [-1, 1].map((side) => {
      const { x, y, z, way } = carPose(s + side * (n ? 40 : 36), 8, pose());
      const off = side * 19;
      return [
        x - Math.sin(way) * off,
        y + Math.cos(way) * off,
        z - 0.6,
      ] as const;
    })
  );

// ---- Ce qui se roule ----

const high = (k: number) => RAILS[k][2] - RAILS[k][3];
/** Le viaduc se roule d'un point à l'autre : ses rebords, là où l'on tomberait */
export function railStrips(): IslandStrip[] {
  const out: IslandStrip[] = [];
  for (let k = 0; k < RAILS.length; k += 2) {
    const next = (k + 2) % RAILS.length;
    if (Math.max(high(k), high(next)) < RAISED) {
      continue;
    }
    const [a, b] = [RAILS[k], RAILS[next]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // (un rien plus long : pas de jour dans les virages)
    const [ex, ey] = [
      ((b[0] - a[0]) / long) * 1.6,
      ((b[1] - a[1]) / long) * 1.6,
    ];
    out.push({
      a: [a[0] - ex, a[1] - ey, a[2]],
      b: [b[0] + ex, b[1] + ey, b[2]],
      half: TRACK.half,
      ...(Math.min(high(k), high(next)) > 7
        ? { rims: [2, 2] as [number, number] }
        : {}),
    });
  }
  return out;
}
export function stationStrips(): IslandStrip[] {
  const { long, from, to, ramp, top, ground } = STATION;
  const v = (from + to) / 2;
  const half = (to - from) / 2;
  const end = (u: number, z: number): [number, number, number] => [
    ...stationToMap(u, v),
    z,
  ];
  return [
    { a: end(-long, top), b: end(long, top), half },
    { a: end(-long - ramp, ground), b: end(-long + 0.5, top), half },
    { a: end(long - 0.5, top), b: end(long + ramp, ground), half },
  ];
}

// ---- Ce qui arrête le kart ----

/** Le marteau-pilon : sa demi-base ; la grue : son pied ; la roue : ses jambes */
export const HAMMER_BASE = { u: 24, v: 15 } as const;
export const HAMMER_WAY = -0.35;
export const CRANE_BASE = 9;
export const WHEEL = {
  way: -0.72,
  r: 34,
  /** Son axe au-dessus du sol de la berge ; ses jambes de part et d'autre */
  axis: 30,
  legs: 11,
  /** Le chaudron où elle verse, sur la berge */
  pot: 40,
} as const;

const turned = (way: number, [x, y]: readonly number[], u: number, v: number) =>
  [
    x + u * Math.cos(way) - v * Math.sin(way),
    y + u * Math.sin(way) + v * Math.cos(way),
  ] as Spot;
export const hammerToMap = (u: number, v: number) =>
  turned(HAMMER_WAY, SITES.hammer, u, v);
export const wheelToMap = (u: number, v: number) =>
  turned(WHEEL.way, SITES.wheel, u, v);

/** Les taupes de la gare et des machines (carte) */
export const RAIL_WORKERS: readonly Worker[] = [
  // (le chef de gare agite son fanion, deux porteurs)
  at(stationToMap(44, 35), STATION.way - Math.PI / 2, "wave", STATION.top),
  at(stationToMap(-44, 34), STATION.way - 2.2, "carry", STATION.top),
  at(stationToMap(44, 70), STATION.way + 0.6, "carry", STATION.ground),
  // (le marteau-pilon : une au levier, une qui tient la pièce)
  at(hammerToMap(0, 34), HAMMER_WAY - Math.PI / 2, "lever", SITES.hammer[2]),
  at(hammerToMap(-36, 0), HAMMER_WAY, "pour", SITES.hammer[2]),
  // (la grue, la roue)
  at(turned(0, SITES.crane, 16, -12), 2.6, "lever", SITES.crane[2]),
  at(wheelToMap(-22, 42), WHEEL.way + 0.6, "shovel", SITES.wheel[2]),
];
function at([u, v]: Spot, way: number, job: Worker["job"], z: number): Worker {
  return { u, v, way, job, z };
}

const post = ([x, y]: readonly number[], r: number, over: number): Post => ({
  x,
  y,
  r,
  over,
});
const BARS: readonly Bar[] = [
  // (la gare : ses quatre murs)
  ...(
    [
      [-1, HOUSE.from, 1, HOUSE.from],
      [-1, HOUSE.to, 1, HOUSE.to],
      [-1, HOUSE.from, -1, HOUSE.to],
      [1, HOUSE.from, 1, HOUSE.to],
    ] as const
  ).map(([a, va, b, vb]): Bar => ({
    a: stationToMap(HOUSE.u + a * HOUSE.half, va),
    b: stationToMap(HOUSE.u + b * HOUSE.half, vb),
    half: 1.5,
    over: STATION.ground + HOUSE.high,
  })),
  // (le marteau-pilon)
  {
    a: hammerToMap(-HAMMER_BASE.u + HAMMER_BASE.v, 0),
    b: hammerToMap(HAMMER_BASE.u - HAMMER_BASE.v, 0),
    half: HAMMER_BASE.v,
    over: SITES.hammer[2] + 60,
  },
];
export const RAIL_POSTS: readonly Post[] = [
  ...CANOPY.at.map((u) =>
    post(stationToMap(u, CANOPY.v), 1.2, STATION.top + 25)
  ),
  post(
    stationToMap(STATION_BELL.u, STATION_BELL.v),
    STATION_BELL.r,
    STATION.top + 18
  ),
  ...SIGNALS.map(([x, y, z]) => post([x, y], 1.6, z + 22)),
  post(SITES.crane, CRANE_BASE, SITES.crane[2] + 40),
  post(SITES.mould, 9, SITES.mould[2] + 8),
  post(wheelToMap(0, WHEEL.pot), 10, SITES.wheel[2] + 16),
  ...[-1, 1].map((side) =>
    post(wheelToMap(side * 14, WHEEL.legs), 2.4, SITES.wheel[2] + 40)
  ),
  ...RAIL_WORKERS.map(({ u, v, z = 0 }) => post([u, v], 2.6, z + 10)),
  // (les piles du viaduc : deux jambes sous les rails)
  ...PIERS.flatMap((k) => {
    const { x, y, z, way } = carPose(k * RAIL_STEP, 8, pose());
    return [-1, 1].map((side) =>
      post(
        [x - Math.sin(way) * side * 8, y + Math.cos(way) * side * 8],
        2,
        z - 4
      )
    );
  }),
];
const solids = new Solids(BARS, RAIL_POSTS);
export const railBlocks = (
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
): boolean => solids.blocks(racer, x, y);

/** À la gare (le nom du lieu à l'écran) */
export function inStation(x: number, y: number, h: number): boolean {
  const [dx, dy] = [x - STATION.x, y - STATION.y];
  const [u, v] = [dx * COS + dy * SIN, dy * COS - dx * SIN];
  return (
    Math.abs(u) < STATION.long + STATION.ramp &&
    v > -16 &&
    v < HOUSE.to + 12 &&
    Math.abs(h - STATION.top) < 24
  );
}
