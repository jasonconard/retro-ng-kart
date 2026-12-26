import { CUPS } from "../../../menu/catalog";
import { CUP_HOSTS } from "../../../engine/hub/cup/cup-hosts";
import type { MapPoi } from "./map-poi";

/** Les commissaires (un par circuit), chez qui les coupes se lancent : au nom de leur coupe */
export function cupPois(): MapPoi[] {
  return CUP_HOSTS.map((host) => ({
    id: `cup-${host.cup}-${host.circuit}`,
    kind: "cup",
    name: CUPS.find((cup) => cup.id === host.cup)?.name ?? host.name,
    x: host.x,
    y: host.y,
    rank: 2,
  }));
}
