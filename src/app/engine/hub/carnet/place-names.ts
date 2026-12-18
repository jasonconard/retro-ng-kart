import { PLACE_NAMES } from "../../data/data-files";
import { ISLAND_PLACES, IslandPlace } from "./island-places";

/**
 * The island's places with the names of src/data/lieux.json (hand-editable) laid over
 * the generated ones (island-places.ts, tools/hub/place_names.py: left untouched). The
 * same objects are renamed in place, so islandPlaceNear sees the new names too; import
 * ISLAND_PLACES from here.
 */
export function applyPlaceNames(
  places: readonly IslandPlace[],
  names: ReadonlyMap<string, string>
) {
  for (const place of places) {
    const name = names.get(place.id);
    if (name) {
      place.name = name;
    }
  }
}

applyPlaceNames(ISLAND_PLACES, PLACE_NAMES);

export { ISLAND_PLACES };
