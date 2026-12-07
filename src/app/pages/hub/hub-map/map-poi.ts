import { IslandInfo, IslandSite } from "../../../engine/hub/island";

/**
 * The island map's points of interest, read from the island's own data (island.json:
 * its sites, its tunnels; landmarks.json: the props standing out): the circuits and
 * the arenas (their entrances), the places (lighthouses, temples, colossi...), the
 * towns, the ports, the bridges and the tunnels. The landmarks of a kind close to one
 * another are one point (their middle); those at a circuit's entrance left out.
 */

export type PoiKind =
  "circuit" | "arena" | "place" | "town" | "port" | "bridge";

export interface MapPoi {
  id: string;
  kind: PoiKind;
  name: string;
  /** Map px */
  x: number;
  y: number;
}

/** The kinds in the legend's order, their names */
export const POI_KINDS: readonly { kind: PoiKind; label: string }[] = [
  { kind: "circuit", label: "Circuits" },
  { kind: "arena", label: "Arènes" },
  { kind: "place", label: "Lieux" },
  { kind: "town", label: "Villes" },
  { kind: "port", label: "Ports" },
  { kind: "bridge", label: "Ponts et tunnels" },
];

/** A landmark's type (propTypes) shown on the map: its name, its kind, its grouping (px) */
const LANDMARKS: Record<
  string,
  { name: string; kind: PoiKind; group: number }
> = {
  lighthouse: { name: "Phare", kind: "place", group: 800 },
  temple: { name: "Temple de la jungle", kind: "place", group: 800 },
  rockarch: { name: "Arche rocheuse", kind: "place", group: 800 },
  colossus: { name: "Colosse", kind: "place", group: 800 },
  colossushead: { name: "Tête de colosse", kind: "place", group: 800 },
  castlekeep: { name: "Donjon", kind: "place", group: 800 },
  castle: { name: "Château", kind: "place", group: 3000 },
  caravanserai: { name: "Caravansérail", kind: "place", group: 800 },
  longhall: { name: "Halle viking", kind: "place", group: 800 },
  cablestation: { name: "Téléphérique", kind: "place", group: 1500 },
  forge: { name: "Forges", kind: "place", group: 2500 },
  stonearch: { name: "Arches du canyon", kind: "place", group: 3000 },
  obelisk: { name: "Obélisques", kind: "place", group: 4000 },
  windmill: { name: "Moulins", kind: "place", group: 3000 },
  frostpeak: { name: "Sommet glacé", kind: "place", group: 1500 },
  tower: { name: "Retro City", kind: "town", group: 3500 },
  tower2: { name: "Retro City", kind: "town", group: 3500 },
  chalet: { name: "Hameau", kind: "town", group: 1500 },
  portcrane: { name: "Port", kind: "port", group: 1500 },
  bridgedeck: { name: "Pont", kind: "bridge", group: 800 },
  bridgestone: { name: "Pont de pierre", kind: "bridge", group: 800 },
};

/** The sites' kinds on the map */
const SITE_KINDS: Record<IslandSite["kind"], PoiKind> = {
  race: "circuit",
  arena: "arena",
  village: "town",
};

/** A landmark this close to a site is part of it (its buildings): left out (px) */
const NEAR_SITE = 600;

/** A landmark as landmarks.json lists it: [type, x, y, ...] */
export type LandmarkRow = readonly number[];

/** The island's points of interest */
export function islandPois(
  info: IslandInfo,
  landmarks: readonly LandmarkRow[]
): MapPoi[] {
  const pois: MapPoi[] = info.sites.map((site) => ({
    id: `site-${site.id}`,
    kind: SITE_KINDS[site.kind],
    name: site.name,
    x: site.x,
    y: site.y,
  }));
  // The landmarks by name (towers and tower2 together), grouped
  const groups = new Map<
    string,
    { spec: (typeof LANDMARKS)[string]; points: [number, number, number][] }
  >();
  for (const [type, x, y] of landmarks) {
    const spec = LANDMARKS[info.propTypes[type] ?? ""];
    if (
      !spec ||
      info.sites.some((site) => Math.hypot(site.x - x, site.y - y) < NEAR_SITE)
    ) {
      continue;
    }
    const key = `${spec.kind}:${spec.name}`;
    const group = groups.get(key) ?? { spec, points: [] };
    groups.set(key, group);
    // [sum x, sum y, count]: the nearest cluster's middle within reach, else a new one
    const near = group.points.find(
      ([sx, sy, n]) => Math.hypot(sx / n - x, sy / n - y) < spec.group
    );
    if (near) {
      near[0] += x;
      near[1] += y;
      near[2]++;
    } else {
      group.points.push([x, y, 1]);
    }
  }
  for (const [key, { spec, points }] of groups) {
    points.forEach(([sx, sy, n], index) =>
      pois.push({
        id: `${key}-${index}`,
        kind: spec.kind,
        name: spec.name,
        x: Math.round(sx / n),
        y: Math.round(sy / n),
      })
    );
  }
  for (const [index, tunnel] of (info.tunnels ?? []).entries()) {
    pois.push({
      id: `tunnel-${index}`,
      kind: "bridge",
      name: "Tunnel",
      x: Math.round((tunnel.a[0] + tunnel.b[0]) / 2),
      y: Math.round((tunnel.a[1] + tunnel.b[1]) / 2),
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

/** A map coordinate as shown: an integer, its thousands spaced (12 340) */
export function formatCoord(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
