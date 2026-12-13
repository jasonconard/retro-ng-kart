import { Point } from "./point";

export interface Checkpoint {
  a: Point;
  b: Point;
  /**
   * Its height (px), where the track has levels one over the other (the island's
   * Gorge rouage: its lacets on trestles over the gorge's floor, its wall's sheet
   * under its plateau): only a kart at that height drives through it (`onLevel`).
   * None: a line for every kart (every race's map, the island's other races)
   */
  h?: number;
}

/** A kart further than this from a checkpoint's height (px) is on another level */
export const CHECKPOINT_LEVELS = 40;

/** Is a kart `h` high (px; NaN: a map without heights) on the checkpoint's level */
export function onLevel(checkpoint: Checkpoint, h: number): boolean {
  return (
    checkpoint.h === undefined ||
    Number.isNaN(h) ||
    Math.abs(h - checkpoint.h) <= CHECKPOINT_LEVELS
  );
}
