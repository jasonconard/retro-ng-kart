/** Le grand chaudron de Forêt Potage : sa variante de `soupprop` (hub-props.ts) */
const POT = 1;
/** Sa vapeur : sa variante de `gorgesteam` (hub-props.ts GORGE_STEAM) */
export const SOUP_STEAM = 32_768;

/**
 * La vapeur de chaque grand chaudron, à ajouter au décor d'une région : la même qu'à
 * Gorge rouage (elle monte et ondule), à la place, au tour et à l'échelle du chaudron
 */
export function soupSteam(
  propTypes: readonly string[],
  props: readonly number[][]
): number[][] {
  const pot = propTypes.indexOf("soupprop");
  const steam = propTypes.indexOf("gorgesteam");
  return pot < 0 || steam < 0
    ? []
    : props
        .filter(([type, , , , , variant]) => type === pot && variant === POT)
        .map(([, x, y, scale, turn]) => [steam, x, y, scale, turn, SOUP_STEAM]);
}
