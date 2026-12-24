import { TINY_VILLAGE } from "./tiny-village";

/**
 * La place du petit monde sur l'île : là où le jeu pose le village et le circuit
 * miniatures, rien d'autre ne pousse. island.json n'y change pas : le décor est retiré à
 * la lecture de l'île (boss/mushroom-glade.ts islandClearings), l'herbe n'y est pas semée.
 */

/** Rien ne pousse jusque-là au-delà du bord du chapeau (px) */
const PAST = 16;

/** Les ronds sans décor */
export const TINY_CLEARINGS: readonly { x: number; y: number; r: number }[] = [
  { x: TINY_VILLAGE.x, y: TINY_VILLAGE.y, r: TINY_VILLAGE.cap + PAST },
];

/** Les emprises où l'herbe ne pousse pas (x0, y0, x1, y1) */
export function tinyGrassless(): [number, number, number, number][] {
  const { x, y, outer } = TINY_VILLAGE;
  const r = outer + 4;
  return [[x - r, y - r, x + r, y + r]];
}
