import type { LoopPlan } from "../rides/loop-ride";
import type { RideShot } from "../rides/ride-camera";
import { BOARD, DOCK, LEVEL } from "./balloons-layout";

/**
 * LA PROMENADE EN BALLON : du camp, on monte au-dessus des piliers du désert, on passe sur
 * le bayou, puis les marais, et l'on revient. On saute quand on veut (une voile prêtée).
 */
const dock = [DOCK.x, DOCK.y, LEVEL + 3] as const;
export const BALLOON_PLAN: LoopPlan = {
  id: "balloon",
  points: [
    dock,
    [DOCK.x + 24, DOCK.y + 10, LEVEL + 60],
    [DOCK.x + 190, DOCK.y + 170, LEVEL + 190],
    [15_150, 14_900, LEVEL + 262],
    [15_420, 15_750, LEVEL + 250],
    [14_980, 16_560, LEVEL + 190],
    [14_250, 16_840, LEVEL + 150],
    [13_480, 16_380, LEVEL + 165],
    [13_080, 15_520, LEVEL + 200],
    [12_980, 14_640, LEVEL + 220],
    [13_300, 13_860, LEVEL + 225],
    [13_980, 13_560, LEVEL + 215],
    [14_560, 13_820, LEVEL + 175],
    [DOCK.x + 60, DOCK.y - 40, LEVEL + 92],
    [DOCK.x + 6, DOCK.y - 6, LEVEL + 40],
  ],
  pace: 88,
  ease: 260,
  seat: { ahead: 0, up: 1.8 },
  board: {
    x: BOARD.x,
    y: BOARD.y,
    h: LEVEL,
    rotation: BOARD.rotation,
    reach: 34,
  },
  sail: 45,
  bank: 0.1,
  sway: 0.022,
};
export const BALLOON_SHOT: RideShot = {
  back: 150,
  aim: 34,
  up: 62,
  least: LEVEL + 16,
};
