/**
 * La forme d'une île construite, dans sa case de 2 048 px : un carré arrondi à la
 * côte un peu irrégulière, la mer tout autour (les bords de la case sont partagés
 * avec ses voisines). Repères : px depuis son milieu, y vers le sud.
 */

export const PLOT_SIZE = 2048;
/** Du milieu à la côte, sur les axes (px) */
const SHORE = 900;

/** Un carré arrondi : la « distance » au milieu d'un point, égale sur toute la côte */
const spread = (x: number, y: number) => Math.hypot(x * x, y * y) ** 0.5;

const shoreAt = (angle: number) =>
  SHORE + 24 * Math.sin(3 * angle + 1) + 16 * Math.sin(5 * angle + 2);

/** La distance à la côte (px) : positive à terre, négative en mer (approchée) */
export function shoreDistance(x: number, y: number): number {
  return shoreAt(Math.atan2(y, x)) - spread(x, y);
}

/** Le point à `past` px au large de la côte, dans cette direction (rad) */
export function offShore(
  angle: number,
  past: number
): { x: number; y: number } {
  const [x, y] = [Math.cos(angle), Math.sin(angle)];
  const reach = (shoreAt(angle) + past) / spread(x, y);
  return { x: x * reach, y: y * reach };
}
