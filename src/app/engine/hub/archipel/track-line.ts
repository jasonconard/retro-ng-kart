/** Une suite de pièces mise bout à bout : une seule ligne, dans le sens de la marche */
import { LEVEL_HEIGHT, PathPoint, degrees } from "./pieces";
import type { Coast } from "./plot-shape";
import { LoopPart, trackPath } from "./track";

/** Où l'île construite est posée : son milieu sur la carte (px), son herbe (px), sa côte */
export interface PlotBase {
  x: number;
  y: number;
  h: number;
  /** Son rang (plot-shape.ts) */
  coast: Coast;
}

/** Le dessus de la piste au niveau 0, sur l'herbe (px) : on y monte sans marche */
export const TRACK_LIFT = 3;

export const levelHeight = (base: PlotBase, level: number) =>
  base.h + TRACK_LIFT + level * LEVEL_HEIGHT;

/** Les points de la suite, un seul à chaque jonction (le premier et le dernier compris) */
export function lineOf(parts: readonly LoopPart[]): PathPoint[] {
  const line: PathPoint[] = [];
  for (const { piece, back } of parts) {
    const path = back
      ? trackPath(piece)
          .map((point) => ({
            ...point,
            dir: degrees(point.dir + 180),
            ...(point.lane
              ? { lane: [-point.lane[1], -point.lane[0]] as const }
              : {}),
            ...(point.open ? { open: -point.open as 1 | -1 } : {}),
          }))
          .reverse()
      : trackPath(piece);
    line.push(...(line.length > 0 ? path.slice(1) : path));
  }
  return line;
}

/**
 * Une boucle à partir du milieu de sa plus longue pièce droite et à plat : la
 * couture (d'un tablier, d'un tour) n'y tombe pas dans un virage
 */
export function fromStraight(parts: readonly LoopPart[]): LoopPart[] {
  const plain = ["straight", "bridge", "short", "boost"];
  let best = -1;
  for (const kind of plain) {
    best = parts.findIndex((part) => part.piece.kind === kind);
    if (best >= 0) {
      break;
    }
  }
  return best < 0
    ? [...parts]
    : [...parts.slice(best), ...parts.slice(0, best)];
}
