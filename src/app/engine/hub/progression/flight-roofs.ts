import { MASSIF_CELLS, MASSIF_TOP } from "../hub-mine-massif.data";

/**
 * Le dessus des grandes halles, pour le vol : sous leur toit, la carte n'a que leur sol.
 * La mine de cristaux a sa montagne (ses points, un par case), les autres leur toit plat.
 */

/** Le demi-côté de la grille du massif (px du milieu de la caverne) */
const HALF = 676;
/** Le milieu de la caverne (tools/hub/crystal_mine.py) */
export const MINE_AT = { x: 26_604, y: 14_394 };
/** Les autres halles : leur toit au-dessus de leur sol (px) */
export const HALL_ROOF = 130;
/** Un peu d'air au-dessus des rochers (px) */
const AIR = 5;

const ROW = MASSIF_CELLS + 1;
/** Chaque point, le plus haut de lui et de ses voisins : jamais dans une arête */
const PEAKS = peaks();

function peaks(): Float32Array {
  const tops = MASSIF_TOP.map((row) => row.split(" ").map(Number));
  const out = new Float32Array(ROW * ROW);
  for (let r = 0; r < ROW; r++) {
    for (let c = 0; c < ROW; c++) {
      let top = -Infinity;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          top = Math.max(top, tops[r + dr]?.[c + dc] ?? -Infinity);
        }
      }
      out[r * ROW + c] = top;
    }
  }
  return out;
}

/** Jamais plus bas en vol au-dessus d'une halle (px), son sol à `ground` */
export function roofUnder(x: number, y: number, ground: number): number {
  const u = (x - MINE_AT.x + HALF) / ((2 * HALF) / MASSIF_CELLS);
  const v = (y - MINE_AT.y + HALF) / ((2 * HALF) / MASSIF_CELLS);
  if (u < 0 || v < 0 || u > MASSIF_CELLS || v > MASSIF_CELLS) {
    return ground + HALL_ROOF;
  }
  return PEAKS[Math.round(v) * ROW + Math.round(u)] + AIR;
}
