import { ISLAND_FOLK } from "../../../engine/hub/village/hub-village";
import { shopZone } from "../../../engine/hub/village/zone-merchants";
import type { MapPoi } from "./map-poi";

/** La garagiste et les marchands de zone, chez qui la boutique s'ouvre */
export function shopPois(english: boolean): MapPoi[] {
  return ISLAND_FOLK.filter((folk) => shopZone(folk.id)).map((folk) => ({
    id: `shop-${folk.id}`,
    kind: "shop",
    name: (english ? folk.nameEn : undefined) ?? folk.name,
    x: folk.x,
    y: folk.y,
    rank: 2,
  }));
}
