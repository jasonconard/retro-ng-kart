import {
  CARNET_BIOMES,
  CARNET_FAUNA_GROUPS,
  CARNET_PLACES,
  CARNET_REGIONS,
  CARNET_SPECIES,
  CarnetFaunaGroup,
  CarnetPicto,
  CarnetPlace,
  CarnetRegionId,
  CarnetSpecies,
  CarnetVariant,
} from "../../../engine/hub/carnet/carnet-catalog";
import {
  CarnetSave,
  placeThumb,
} from "../../../engine/hub/carnet/carnet.service";

/** The island's size (map px): the map's markers in % */
export const ISLAND_WIDTH = 28_672;
export const ISLAND_HEIGHT = 20_480;

/** A card of the notebook (a place or a species), as drawn */
export interface CarnetEntry {
  id: string;
  kind: "place" | "species";
  name: string;
  found: boolean;
  fresh: boolean;
  /** Its region's name (a place), where it lives (a species) */
  where: string;
  /** « 3 déc. », « Aujourd'hui » */
  date: string;
  /** When found (ms), 0: not yet */
  at: number;
  thumb?: string;
  picto?: CarnetPicto;
  tint?: string;
  /** Animals seen */
  count: number;
  /** A collection's colors, seen or not */
  variants: { variant: CarnetVariant; seen: boolean }[];
  curiosity: boolean;
  /** On the map (% of the island), a place's first point */
  mapX: number;
  mapY: number;
  region?: CarnetRegionId;
  group?: CarnetFaunaGroup;
  biome?: string;
  place?: CarnetPlace;
  species?: CarnetSpecies;
}

const DAY = 86_400_000;

/** « Aujourd'hui », « Hier », « 3 déc. » */
export function shortDate(at: number, now = Date.now()): string {
  if (!at) {
    return "";
  }
  const day = (t: number) => {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const days = Math.round((day(now) - day(at)) / DAY);
  if (days <= 0) {
    return "Aujourd'hui";
  }
  if (days === 1) {
    return "Hier";
  }
  return new Date(at)
    .toLocaleDateString("fr-FR", { day: "numeric", month: "short" })
    .replace(/\.$/, ".");
}

/** « aujourd'hui à 18:42 », « le 3 déc. à 18:42 » */
export function longDate(at: number, now = Date.now()): string {
  const time = new Date(at).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const date = shortDate(at, now);
  if (date === "Aujourd'hui") {
    return `aujourd'hui à ${time}`;
  }
  return date === "Hier" ? `hier à ${time}` : `le ${date} à ${time}`;
}

const REGION_NAMES = new Map(CARNET_REGIONS.map((r) => [r.id, r.name]));

export function placeEntries(
  save: Pick<CarnetSave, "places" | "species">,
  now = Date.now()
): CarnetEntry[] {
  return CARNET_PLACES.map((place) => {
    const record = save.places[place.id];
    return {
      id: place.id,
      kind: "place",
      name: place.name,
      found: !!record,
      fresh: !!record?.fresh,
      where: REGION_NAMES.get(place.region) ?? "",
      date: record ? shortDate(record.at, now) : "",
      at: record?.at ?? 0,
      thumb: placeThumb(place.id),
      count: record?.points.length ?? 0,
      variants: [],
      curiosity: false,
      mapX: (place.points[0].x / ISLAND_WIDTH) * 100,
      mapY: (place.points[0].y / ISLAND_HEIGHT) * 100,
      region: place.region,
      biome: place.biome,
      place,
    };
  });
}

export function speciesEntries(
  save: Pick<CarnetSave, "places" | "species">,
  now = Date.now()
): CarnetEntry[] {
  return CARNET_SPECIES.map((species) => {
    const record = save.species[species.id];
    return {
      id: species.id,
      kind: "species",
      name: species.name,
      found: !!record,
      fresh: !!record?.fresh,
      where: species.where,
      date: record ? shortDate(record.at, now) : "",
      at: record?.at ?? 0,
      picto: species.picto,
      tint: species.tint,
      count: record?.ids.length ?? 0,
      variants: species.variants.map((variant, k) => ({
        variant,
        seen: !!record?.variants.includes(k),
      })),
      curiosity: !!species.curiosity,
      mapX: 0,
      mapY: 0,
      group: species.group,
      species,
    };
  });
}

/** The biomes of the places (the Découvertes tab's X filter), in the catalog's order */
export const PLACE_BIOMES: string[] = [
  ...new Set(CARNET_PLACES.map((place) => place.biome)),
];

export function biomeName(id: string | null): string {
  return id ? (CARNET_BIOMES[id] ?? id) : "tous";
}

export const FAUNA_GROUP_NAMES = new Map(
  CARNET_FAUNA_GROUPS.map((g) => [g.id, g.name])
);
