/**
 * La forme d'une île construite, dans sa case de 2 048 px : un carré arrondi à la
 * côte un peu irrégulière, la mer tout autour (les bords de la case sont partagés
 * avec ses voisines). Repères : px depuis son milieu, y vers le sud.
 */

export const PLOT_SIZE = 2048;
/** Du milieu à la côte, sur les axes (px) */
const SHORE = 900;

/** La distance à la côte (px) : positive à terre, négative en mer (approchée) */
export function shoreDistance(x: number, y: number): number {
  const angle = Math.atan2(y, x);
  const shore =
    SHORE + 24 * Math.sin(3 * angle + 1) + 16 * Math.sin(5 * angle + 2);
  return shore - Math.hypot(x * x, y * y) ** 0.5;
}
