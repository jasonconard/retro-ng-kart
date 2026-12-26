import {
  IslandPlace,
  IslandPlaceType,
} from "../../../engine/hub/carnet/island-places";
import { ISLAND_PLACES } from "../../../engine/hub/carnet/place-names";
import { IslandInfo, IslandSite } from "../../../engine/hub/island";

/**
 * The island map's points of interest: its sites (the circuits, the arenas, the hub's
 * village: island.json) and its named places (island-places.ts, generated from the
 * exported island by tools/hub/place_names.py: the lighthouses, villages, farms, ports,
 * oases, lakes, forests, passes, bridges..., each its own name, the notebook's too).
 * Each has a rank: 1 always on the map, 2 from a medium zoom, 3 only zoomed in
 * (declutter: the less important names hidden where they would overlap).
 */

export type PoiKind =
  | "todo"
  | "won"
  | "circuit"
  | "arena"
  | "boss"
  | "school"
  | "relay"
  | "place"
  | "town"
  | "port"
  | "bridge"
  | "nature"
  | "sky"
  | "deep"
  | "museum"
  | "shop"
  | "cup"
  | "friend";

export type PoiRank = 1 | 2 | 3;

export interface MapPoi {
  id: string;
  kind: PoiKind;
  name: string;
  /** Map px */
  x: number;
  y: number;
  rank: PoiRank;
  /** A wide area (a forest, a desert, the volcano): its name alone, no icon */
  area?: boolean;
  /** « Se téléporter » mène là plutôt (une île du ciel : le ventilateur qui y monte) */
  land?: { x: number; y: number };
}

/** The kinds in the legend's order, their names */
export const POI_KINDS: readonly { kind: PoiKind; label: string }[] = [
  // (the challenges' starts: the map's, not island.json's; the friends: an online
  // party's players)
  { kind: "todo", label: "Défis à faire" },
  { kind: "won", label: "Défis réussis" },
  { kind: "circuit", label: "Circuits" },
  { kind: "arena", label: "Arènes" },
  // (the bosses' arenas open: their zone's 3 challenges in bronze, boss-catalog.ts)
  { kind: "boss", label: "Boss" },
  // (the weapons school's range, the zones' relays open: challenges' étapes 2 and 3)
  { kind: "school", label: "École des armes" },
  { kind: "relay", label: "Relais" },
  { kind: "place", label: "Lieux" },
  { kind: "town", label: "Villages" },
  { kind: "port", label: "Ports" },
  { kind: "bridge", label: "Ponts et tunnels" },
  { kind: "nature", label: "Nature" },
  // (trouvés seulement ; avant, une tache ou un nuage sans nom : map-secrets.ts)
  { kind: "sky", label: "Ciel" },
  { kind: "deep", label: "Fonds marins" },
  // (le Musée des Trésors légendaires, toujours montré)
  { kind: "museum", label: "Musée" },
  // (chez qui la boutique s'ouvre sur les spécialités de la zone : zone-merchants.ts)
  { kind: "shop", label: "Marchands" },
  // (chez qui une coupe se lance : cup-hosts.ts)
  { kind: "cup", label: "Coupes" },
  { kind: "friend", label: "Amis" },
];

/** The sites' kinds on the map */
const SITE_KINDS: Record<IslandSite["kind"], PoiKind> = {
  race: "circuit",
  arena: "arena",
  village: "town",
  place: "place",
};

/** The named places' kinds on the map */
const PLACE_KINDS: Record<IslandPlaceType, PoiKind> = {
  lighthouse: "place",
  castle: "place",
  summit: "place",
  colossus: "place",
  forge: "place",
  canyon: "place",
  cablecar: "place",
  longhall: "place",
  windmills: "place",
  caravanserai: "place",
  watermill: "place",
  tower: "place",
  ruins: "place",
  camp: "place",
  rockarch: "place",
  wreck: "place",
  village: "town",
  fishing: "town",
  hamlet: "town",
  district: "town",
  farm: "town",
  vikingvillage: "town",
  port: "port",
  bridge: "bridge",
  tunnel: "bridge",
  volcano: "nature",
  area: "nature",
  lake: "nature",
  oasis: "nature",
  pass: "nature",
};

/** The places drawn as a wide area's name (no icon) */
const AREAS: ReadonlySet<IslandPlaceType> = new Set(["area", "volcano"]);

/** The island's places (island-places.ts describes island n°1 only) */
export function placesOf(info: IslandInfo): readonly IslandPlace[] {
  return info.id === "island1" ? ISLAND_PLACES : [];
}

/**
 * Where a site is drawn on the maps (pause map, minimap): where it is, but a site in
 * a volume apart (la Station orbitale, hidden high over the sea) at its way in, the
 * teleporter in the Vaisseau alien's hangar (not a dot in the sea)
 */
export function siteMapSpot(
  info: IslandInfo,
  site: { x: number; y: number }
): { x: number; y: number } {
  const station = info.station;
  const teleporter = info.mothership?.teleporter;
  if (station && teleporter) {
    const [x0, y0, x1, y1] = station.box;
    if (site.x >= x0 && site.x <= x1 && site.y >= y0 && site.y <= y1) {
      return { x: teleporter[0], y: teleporter[1] };
    }
  }
  return { x: site.x, y: site.y };
}

/** The island's points of interest: its sites, then its named places */
export function islandPois(
  info: IslandInfo,
  places: readonly IslandPlace[] = placesOf(info),
  /** Un lieu du carnet trouvé (les sites secrets) */
  found: (place: string) => boolean = () => false
): MapPoi[] {
  const sites = info.sites.filter((site) => !site.secret || found(site.secret));
  const pois: MapPoi[] = sites.map((site) => ({
    id: `site-${site.id}`,
    kind: SITE_KINDS[site.kind],
    name: site.name,
    ...siteMapSpot(info, site),
    rank: 1,
  }));
  for (const place of places) {
    pois.push({
      id: place.id,
      kind: PLACE_KINDS[place.type],
      name: place.name,
      x: place.x,
      y: place.y,
      rank: place.rank,
      ...(AREAS.has(place.type) ? { area: true } : {}),
    });
  }
  return pois;
}

const FILTERS_KEY = "retro-ng-kart.hub-map.hidden.v1";

/** The kinds hidden on the map (the legend's boxes unticked), as last left */
export function loadHiddenKinds(): Set<PoiKind> {
  try {
    const saved = JSON.parse(localStorage.getItem(FILTERS_KEY) ?? "[]");
    const kinds = new Set(POI_KINDS.map((k) => k.kind));
    return new Set(
      Array.isArray(saved)
        ? saved.filter((k): k is PoiKind => kinds.has(k))
        : []
    );
  } catch {
    return new Set();
  }
}

export function saveHiddenKinds(hidden: ReadonlySet<PoiKind>) {
  try {
    localStorage.setItem(FILTERS_KEY, JSON.stringify([...hidden]));
  } catch {
    // (no storage: the filters last as long as the page)
  }
}

/**
 * The challenges' places drawn as points: the weapons school's range, and the
 * zones' relays open (their fast travel: the Défis tab)
 */
export function challengePois(
  school: { x: number; y: number; name: string },
  relays: readonly { zone: string; name: string; x: number; y: number }[]
): MapPoi[] {
  return [
    {
      id: "school",
      kind: "school",
      name: school.name,
      x: school.x,
      y: school.y,
      rank: 1,
    },
    ...relays.map((relay): MapPoi => ({
      id: `relay-${relay.zone}`,
      kind: "relay",
      name: relay.name,
      x: relay.x,
      y: relay.y,
      rank: 1,
    })),
  ];
}

/** A map coordinate as shown: an integer, its thousands spaced (12 340) */
export function formatCoord(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
