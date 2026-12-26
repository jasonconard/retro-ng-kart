import { CUPS } from "../../../menu/catalog";
import { CUP_HOSTS, CUP_ORGANISER } from "../../../engine/hub/cup/cup-hosts";
import type { MapPoi } from "./map-poi";

/**
 * Les commissaires (un par circuit), chez qui les coupes se lancent : au nom de leur
 * coupe ; et l'organisateur, chez qui l'on compose la sienne
 */
export function cupPois(): MapPoi[] {
  const { x, y } = CUP_ORGANISER;
  const own: MapPoi = {
    id: "cup-custom",
    kind: "cup",
    name: "Coupe à composer",
    x,
    y,
    rank: 2,
  };
  const hosts = CUP_HOSTS.map((host): MapPoi => ({
    id: `cup-${host.cup}-${host.circuit}`,
    kind: "cup",
    name: CUPS.find((cup) => cup.id === host.cup)?.name ?? host.name,
    x: host.x,
    y: host.y,
    rank: 2,
  }));
  return [own, ...hosts];
}
