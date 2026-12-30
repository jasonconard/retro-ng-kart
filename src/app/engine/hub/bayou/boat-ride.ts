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
  [13_768, 16_498, Z],
  [13_740, 16_440, LEVEL - 0.6],
  [13_722, 16_400, LEVEL + 1.6],
  [13_690, 16_300, Z + 0.4],
  [13_640, 16_200, Z],
  [13_620, 16_090, Z],
  [13_720, 16_020, Z],
  [13_850, 15_990, Z],
  [13_800, 16_080, Z],
  [13_745, 16_180, Z],
  [13_800, 16_290, LEVEL + 1.4],
  [13_880, 16_400, LEVEL + 1.4],
  [13_914, 16_450, LEVEL - 0.6],
  [13_932, 16_497, Z],
];
export const BOAT_PLAN: LoopPlan = {
  id: "boat",
  points: [
    [...polar(DOCK.angle, DOCK.r - 30), Z],
    ...around(DOCK.angle + 14, DOCK.angle + 158),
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
