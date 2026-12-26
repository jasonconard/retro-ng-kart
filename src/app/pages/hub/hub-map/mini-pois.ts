import type { MapPoi, PoiKind } from "./map-poi";

/**
 * Les points de la minimap : ceux de la grande carte, avec sa légende, mais sur un rond
 * de 168 px. Trop proches, le plus important reste seul. Leur écart se mesure en px de
 * carte : le choix ne bouge pas quand le kart roule ou que la carte tourne.
 */

/** Du plus important au moins important */
const ORDER: readonly PoiKind[] = [
  "boss",
  "circuit",
  "arena",
  "town",
  "school",
  "relay",
  "todo",
  "sky",
  "deep",
  "place",
  "museum",
  "cup",
  "shop",
  "port",
  "nature",
  "bridge",
  "won",
  "friend",
];

export function miniPois(
  pois: readonly MapPoi[],
  hidden: ReadonlySet<PoiKind>,
  /** Le défi suivi : toujours là, en premier */
  tracked: string | null,
  /** L'écart entre deux icônes (px de carte) */
  apart: number
): MapPoi[] {
  const weight = (poi: MapPoi) =>
    poi.id === tracked ? -1 : poi.rank * 100 + ORDER.indexOf(poi.kind);
  const sorted = pois
    .filter(
      (poi) =>
        poi.id === tracked ||
        // (les amis en ligne ont leurs propres ronds ; un grand paysage n'a qu'un nom)
        (!hidden.has(poi.kind) &&
          poi.kind !== "friend" &&
          !poi.area &&
          poi.rank < 3)
    )
    .sort((a, b) => weight(a) - weight(b));
  const kept: MapPoi[] = [];
  for (const poi of sorted) {
    if (
      kept.every((one) => Math.hypot(one.x - poi.x, one.y - poi.y) >= apart)
    ) {
      kept.push(poi);
    }
  }
  return kept;
}
