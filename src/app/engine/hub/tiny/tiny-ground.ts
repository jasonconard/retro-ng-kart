import { TINY_WORLD } from "../progression/shrink";
import { TINY_CIRCUIT, TINY_REACH } from "./tiny-course";
import { TINY_VILLAGE } from "./tiny-village";

/**
 * La place du petit monde sur l'île : là où le jeu pose le village et le circuit
 * miniatures, rien d'autre ne pousse. island.json n'y change pas : le décor est retiré à
 * la lecture de l'île (boss/mushroom-glade.ts islandClearings), l'herbe n'y est pas semée.
 */

/** Rien ne pousse jusque-là au-delà du bord du chapeau (px) */
const PAST = 9;

/** Les ronds sans décor */
export const TINY_CLEARINGS: readonly { x: number; y: number; r: number }[] = [
  {
    x: TINY_VILLAGE.x,
    y: TINY_VILLAGE.y,
    r: TINY_VILLAGE.cap * TINY_WORLD + PAST,
  },
  // (le circuit : son dôme, son arche)
  { x: TINY_CIRCUIT.x, y: TINY_CIRCUIT.y, r: 78 },
];

/** Les emprises où l'herbe ne pousse pas (x0, y0, x1, y1) */
export function tinyGrassless(): [number, number, number, number][] {
  const { x, y, outer } = TINY_VILLAGE;
  const r = outer * TINY_WORLD + 1;
  const { u, v } = TINY_REACH;
  return [
    [x - r, y - r, x + r, y + r],
    [
      TINY_CIRCUIT.x - u,
      TINY_CIRCUIT.y - v,
      TINY_CIRCUIT.x + u,
      TINY_CIRCUIT.y + v,
    ],
  ];
}
