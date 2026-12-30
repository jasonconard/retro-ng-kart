import type { LoopPlan } from "../rides/loop-ride";
import type { RideShot } from "../rides/ride-camera";
import { BOARD, CHANNEL, DOCK, LEVEL, SURFACE, polar } from "./bayou-layout";

/**
 * LA PROMENADE EN BATEAU À HÉLICE : deux tours de lagune sous les ponts, toujours sur l'eau.
 * Le premier, large, le long de la berge et des maisons ; le second, serré, autour de l'île.
 */
const Z = SURFACE + 0.6;
/** Le rayon à chaque huitième de tour, depuis le ponton : le tour large, puis le serré */
const WIDE = [168, 170, 186, 170, 166, 170, 186, 168];
const CLOSE = [156, 140, 160, 140, 154, 140, 160, 150];
const lap = (radii: readonly number[], skip: number) =>
  radii
    .slice(skip)
    .map((r, k): [number, number, number] => [
      ...polar(90 + (k + skip) * 45, r),
      Z,
    ]);
export const BOAT_PLAN: LoopPlan = {
  id: "boat",
  points: [
    [...polar(DOCK.angle, CHANNEL + 9), Z],
    ...lap(WIDE, 0),
    ...lap(CLOSE, 0),
  ],
  pace: 50,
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
