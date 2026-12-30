import type { LoopPlan } from "../rides/loop-ride";
import type { RideShot } from "../rides/ride-camera";
import { BOARD, CHANNEL, DOCK, LEVEL, SURFACE, polar } from "./bayou-layout";

/**
 * LA PROMENADE EN BATEAU À HÉLICE : un tour de lagune sous les ponts, une glissade par-dessus
 * la berge jusqu'au lac du nord, puis retour au ponton. Le lac : les mêmes points que LAKE
 * de tools/hub/bayou.py (plus un arbre dessus).
 */
const Z = SURFACE + 0.6;
const around = (from: number, to: number): [number, number, number][] => {
  const n = Math.round((to - from) / 24);
  return Array.from({ length: n + 1 }, (_, k) => [
    ...polar(from + ((to - from) * k) / n, CHANNEL),
    Z,
  ]);
};
export const LAKE: readonly (readonly [number, number, number])[] = [
  [13_738, 16_505, Z],
  [13_744, 16_455, Z + 0.6],
  [13_727, 16_400, LEVEL + 1.6],
  [13_690, 16_300, Z + 0.4],
  [13_632, 16_190, Z],
  [13_600, 16_110, Z],
  [13_630, 16_045, Z],
  [13_705, 16_012, Z],
  [13_785, 16_016, Z],
  [13_828, 16_070, Z],
  [13_812, 16_140, Z],
  [13_790, 16_210, Z],
  [13_806, 16_290, LEVEL + 1.4],
  [13_862, 16_372, LEVEL + 1.4],
  [13_908, 16_446, Z + 0.6],
  [13_940, 16_500, Z],
];
export const BOAT_PLAN: LoopPlan = {
  id: "boat",
  points: [
    [...polar(DOCK.angle, CHANNEL + 9), Z],
    ...around(DOCK.angle + 14, DOCK.angle + 150),
    ...LAKE,
    ...around(322, 360 + DOCK.angle - 24),
  ],
  pace: 62,
  ease: 90,
  seat: { ahead: 9, up: 3.2 },
  board: {
    x: BOARD.x,
    y: BOARD.y,
    h: LEVEL,
    rotation: BOARD.rotation,
    reach: 26,
  },
  sail: null,
  bank: 0.12,
  sway: 0.014,
};
export const BOAT_SHOT: RideShot = {
  back: 82,
  aim: 14,
  up: 34,
  least: SURFACE + 12,
};
