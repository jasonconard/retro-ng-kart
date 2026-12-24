import type { Vector3 } from "three";
import { isCaveBat } from "../hub-wildlife";
import type { Island, IslandProp, IslandRegion } from "../island";
import {
  CARNET_FAUNA_PROPS,
  CARNET_SPECIES,
  CarnetPlace,
} from "./carnet-catalog";

/** An animal seen within this distance of the kart (map px) */
export const FAUNA_RADIUS = 220;
/** The places' grid: a cell this size (map px, more than the biggest radius) */
const PLACE_CELL = 1024;

/** A place's point near the kart */
export interface PlaceHit {
  place: number;
  point: number;
}

/**
 * The places' points by cells of a coarse grid: around the kart, only its cell and its
 * eight neighbours' points measured (a handful), never the whole list.
 */
export class PlaceGrid {
  private readonly cells = new Map<number, PlaceHit[]>();

  constructor(private readonly places: readonly CarnetPlace[]) {
    places.forEach((place, index) =>
      place.points.forEach((point, k) => {
        const key = PlaceGrid.key(
          Math.floor(point.x / PLACE_CELL),
          Math.floor(point.y / PLACE_CELL)
        );
        const list = this.cells.get(key) ?? [];
        list.push({ place: index, point: k });
        this.cells.set(key, list);
      })
    );
  }

  private static key(cx: number, cy: number): number {
    return cy * 4096 + cx;
  }

  /** The points whose place's radius holds (x, y), `h` high enough for them */
  near(x: number, y: number, h = Infinity): PlaceHit[] {
    const hits: PlaceHit[] = [];
    const cx = Math.floor(x / PLACE_CELL);
    const cy = Math.floor(y / PLACE_CELL);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const hit of this.cells.get(PlaceGrid.key(cx + dx, cy + dy)) ??
          []) {
          const place = this.places[hit.place];
          const point = place.points[hit.point];
          const ddx = point.x - x;
          const ddy = point.y - y;
          if (
            ddx * ddx + ddy * ddy <= place.radius * place.radius &&
            h >= (point.min ?? -Infinity) &&
            // (sans hauteur donnée : au sol)
            (h === Infinity || h <= (point.max ?? Infinity))
          ) {
            hits.push(hit);
          }
        }
      }
    }
    return hits;
  }
}

/** Where an animal is: its prop's foot (map px), its prop's type and scale */
export interface FaunaSpot {
  x: number;
  y: number;
  prop: string;
  scale: number;
  /** Its prop's turn (radians, about the vertical) */
  rotation?: number;
  /** Its prop's hue (the mine's bats: hub-wildlife.ts isCaveBat) */
  hue?: number;
  /** Its body's middle now (world): a rare animal strolling about */
  live?: (out: Vector3) => void;
}

/**
 * A place found: its id, which of its points (map px), the radius it is found within
 * (its size: the discovery's mirror frames it, hub-place-view.ts)
 */
export interface PlaceSpot {
  id: string;
  point: number;
  x: number;
  y: number;
  radius: number;
}

/** An animal near the kart: its species, its variant, which one it is */
export interface FaunaSighting {
  species: string;
  variant: number;
  /** The same animal, every time (its prop's place) */
  key: string;
  /** Where it is (the discovery's rear-view mirror aims at it) */
  at?: FaunaSpot;
}

/** The night's share (0 day, 1 night) under which / over which a species shows */
const DAY_ONLY = 0.5;
const NIGHT_ONLY = 0.6;

const HOURS = new Map(CARNET_SPECIES.map((s) => [s.id, s.hours]));

/** Is a species out at this hour (the shaders' own: birds roost, wisps wake up) */
export function speciesShown(species: string, night: number): boolean {
  const hours = HOURS.get(species);
  if (hours === "day") {
    return night < DAY_ONLY;
  }
  return hours === "night" ? night > NIGHT_ONLY : true;
}

/** A prop's species and variant (null: not an animal) */
export function propSighting(
  type: string,
  prop: IslandProp
): FaunaSighting | null {
  const fauna = CARNET_FAUNA_PROPS[type];
  if (!fauna) {
    return null;
  }
  const variant = (prop.hue ?? 0) % fauna.variants;
  const many = fauna.species.length > 1;
  return {
    species: many ? fauna.species[variant] : fauna.species[0],
    variant: many ? 0 : variant,
    key: `${Math.round(prop.x).toString(36)}.${Math.round(prop.y).toString(36)}`,
    at: {
      x: prop.x,
      y: prop.y,
      prop: type,
      scale: prop.scale,
      rotation: prop.rotation,
      // (the mine's bats: their hue, their roost)
      ...(isCaveBat(type, prop.hue) ? { hue: prop.hue } : {}),
    },
  };
}

/** Per region loaded: its animals only (found once, kept with it) */
const regionFauna = new WeakMap<IslandRegion, IslandProp[]>();
/** Per island: is each prop type an animal */
const islandFauna = new WeakMap<Island, boolean[]>();

/**
 * The animals around (x, y) within `radius` out at this hour: only the regions already
 * loaded there (the kart's own ones), only their animals (a short list per region).
 */
export function faunaAround(
  island: Island,
  x: number,
  y: number,
  night: number,
  caveBatSeen: (prop: IslandProp) => boolean = () => false,
  radius = FAUNA_RADIUS
): FaunaSighting[] {
  const types = island.info.propTypes;
  let isFauna = islandFauna.get(island);
  if (!isFauna) {
    isFauna = types.map((type) => !!CARNET_FAUNA_PROPS[type]);
    islandFauna.set(island, isFauna);
  }
  const size = island.info.region * island.info.cell;
  const seen: FaunaSighting[] = [];
  const r2 = radius * radius;
  for (
    let ry = Math.floor((y - radius) / size);
    ry <= Math.floor((y + radius) / size);
    ry++
  ) {
    for (
      let rx = Math.floor((x - radius) / size);
      rx <= Math.floor((x + radius) / size);
      rx++
    ) {
      const region = island.region(rx, ry);
      if (!region) {
        continue;
      }
      let animals = regionFauna.get(region);
      if (!animals) {
        animals = region.props.filter((prop) => isFauna[prop.type]);
        regionFauna.set(region, animals);
      }
      for (const prop of animals) {
        const dx = prop.x - x;
        const dy = prop.y - y;
        if (dx * dx + dy * dy > r2) {
          continue;
        }
        const sighting = propSighting(types[prop.type], prop);
        // (the mine's bats: out at any hour, but found only flying, the kart in
        // their gallery: `caveBatSeen`, hub-mine-bats.ts seenFlying)
        const shown = isCaveBat(types[prop.type], prop.hue)
          ? caveBatSeen(prop)
          : sighting && speciesShown(sighting.species, night);
        if (sighting && shown) {
          seen.push(sighting);
        }
      }
    }
  }
  return seen;
}
