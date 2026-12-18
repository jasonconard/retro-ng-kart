import { ISLAND_AREA_GRID, ISLAND_AREAS, IslandPlace } from "./island-places";
import { ISLAND_PLACES } from "./place-names";

/** A named area as the HUD reads it: its name, its biome, its squares */
interface AreaZone {
  name: string;
  biome: string;
  /** "row:column" of each square of the grid any of its cells falls in */
  squares: Set<string>;
}

/** An area's runs ("row:from-to from-to|row:...") as its squares */
function squaresOf(runs: string): Set<string> {
  const squares = new Set<string>();
  for (const row of runs.split("|")) {
    const [r, spans] = row.split(":");
    for (const span of (spans ?? "").split(" ")) {
      const [from, to] = span.split("-").map(Number);
      for (let c = from; c <= to; c++) {
        squares.add(`${r}:${c}`);
      }
    }
  }
  return squares;
}

/**
 * The zone name of a point: the map's named area (« Plaine de Tharsis ») when the
 * point stands on its biome inside its squares, else the biome's own name (the
 * areas' edges as fine as the biomes': the squares only tell one area of a biome
 * from another, the east's red canyon from the south-west's)
 */
export class AreaNames {
  private readonly zones: AreaZone[];

  constructor(
    areas: readonly { id: string; runs: string }[],
    places: readonly IslandPlace[],
    private readonly grid: number
  ) {
    this.zones = [];
    for (const area of areas) {
      const place = places.find((p) => p.id === area.id);
      if (place) {
        this.zones.push({
          name: place.name,
          biome: place.biome,
          squares: squaresOf(area.runs),
        });
      }
    }
  }

  /** The point's zone name; `biome`: its biome's id and name */
  at(x: number, y: number, biome: { id: string; name: string }): string {
    const square = `${Math.floor(y / this.grid)}:${Math.floor(x / this.grid)}`;
    const zone = this.zones.find(
      (z) => z.biome === biome.id && z.squares.has(square)
    );
    return zone?.name ?? biome.name;
  }
}

let islandAreas: AreaNames | undefined;

/** The first island's zone names (read once, at the first call) */
export function islandAreaNames(): AreaNames {
  islandAreas ??= new AreaNames(ISLAND_AREAS, ISLAND_PLACES, ISLAND_AREA_GRID);
  return islandAreas;
}
