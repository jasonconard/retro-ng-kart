/**
 * Les courbes de niveau d'une île construite : sur chaque facette du terrain (chaque
 * case coupée de (i, j) à (i + 1, j + 1), comme le sol dessiné), le trait où il passe à
 * une hauteur ronde. Rien sur l'eau.
 */
import { GRASS, LIQUID, Land } from "./land";
import { LAND_CELL, LAND_SIDE } from "./paint";

/** Un trait tous les 5 m, un plus fort tous les 25 m ; l'herbe d'une île neuve : 0 m */
export const CONTOUR_STEP = 15;
const STRONG_EVERY = 5;

/** Un trait : ses deux bouts (px depuis le milieu de l'île), sa hauteur, fort ou non */
export type PutContour = (
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  height: number,
  strong: boolean
) => void;

const HALF = (LAND_SIDE - 1) / 2;
const px = (k: number) => ((k % LAND_SIDE) - HALF) * LAND_CELL;
const py = (k: number) => (Math.floor(k / LAND_SIDE) - HALF) * LAND_CELL;

export function contours({ heights, liquid }: Land, put: PutContour) {
  // (là où une arête passe cette hauteur ; ses deux points, dans l'ordre du trait)
  const ends = [0, 0, 0, 0];
  const cross = (a: number, b: number, level: number, at: number): boolean => {
    const [u, v] = [heights[a], heights[b]];
    if (u < level === v < level) {
      return false;
    }
    const t = (level - u) / (v - u);
    ends[at] = px(a) + (px(b) - px(a)) * t;
    ends[at + 1] = py(a) + (py(b) - py(a)) * t;
    return true;
  };
  const facet = (a: number, b: number, c: number) => {
    const low = Math.min(heights[a], heights[b], heights[c]) - GRASS;
    const high = Math.max(heights[a], heights[b], heights[c]) - GRASS;
    const first = Math.max(1, Math.floor(low / CONTOUR_STEP) + 1);
    for (let k = first; k * CONTOUR_STEP <= high; k++) {
      const level = GRASS + k * CONTOUR_STEP;
      let count = 0;
      for (const [from, to] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        if (count < 2 && cross(from, to, level, count * 2)) {
          count++;
        }
      }
      if (count === 2) {
        put(
          ...(ends as [number, number, number, number]),
          level,
          k % STRONG_EVERY === 0
        );
      }
    }
  };
  for (let j = 0; j < LAND_SIDE - 1; j++) {
    for (let i = 0; i < LAND_SIDE - 1; i++) {
      const k = j * LAND_SIDE + i;
      const corner = k + LAND_SIDE + 1;
      const dry =
        liquid[k] === LIQUID.none &&
        liquid[k + 1] === LIQUID.none &&
        liquid[k + LAND_SIDE] === LIQUID.none &&
        liquid[corner] === LIQUID.none;
      if (dry) {
        facet(k, k + 1, corner);
        facet(k, corner, k + LAND_SIDE);
      }
    }
  }
}
