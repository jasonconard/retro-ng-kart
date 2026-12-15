import { AreaNames, islandAreaNames } from "./area-names";
import { ISLAND_PLACES, IslandPlace } from "./island-places";

const CANYON = { id: "redcanyon", name: "Canyon rouge" };
const GORGE = { id: "gorge", name: "Gorge rouage" };

function place(id: string, name: string, biome: string): IslandPlace {
  return { id, type: "area", name, x: 0, y: 0, biome, rank: 2 };
}

describe("AreaNames", () => {
  // (two areas of the same biome: the west's rows 0-1, the east's row 0 far off)
  const names = new AreaNames(
    [
      { id: "area-1", runs: "0:0-1|1:0-0" },
      { id: "area-2", runs: "0:5-6" },
    ],
    [
      place("area-1", "Plaine de Tharsis", "redcanyon"),
      place("area-2", "Canyon d'Ailleurs", "redcanyon"),
    ],
    100
  );

  it("names a point inside an area by the area", () => {
    expect(names.at(150, 50, CANYON)).toBe("Plaine de Tharsis");
    expect(names.at(50, 150, CANYON)).toBe("Plaine de Tharsis");
    expect(names.at(620, 10, CANYON)).toBe("Canyon d'Ailleurs");
  });

  it("names a point by its biome off the areas or on another biome", () => {
    // (the same biome, outside the squares: a small unnamed patch)
    expect(names.at(350, 50, CANYON)).toBe("Canyon rouge");
    expect(names.at(150, 150, CANYON)).toBe("Canyon rouge");
    // (inside the squares, on another biome: the area's edge)
    expect(names.at(50, 50, GORGE)).toBe("Gorge rouage");
  });

  it("names the first island's south-west Mars plain, the east canyon and the gorge", () => {
    const island = islandAreaNames();
    expect(island.at(5600, 17_150, CANYON)).toBe("Plaine de Tharsis");
    const east = ISLAND_PLACES.find(
      (p) => p.type === "area" && p.biome === "redcanyon" && p.id !== "area-2"
    );
    expect(east).toBeDefined();
    if (east) {
      expect(island.at(east.x, east.y, CANYON)).toBe(east.name);
      expect(east.name).not.toBe("Plaine de Tharsis");
    }
    // (Gorge rouage: named by its site, no area of its own)
    expect(island.at(5600, 17_150, GORGE)).toBe("Gorge rouage");
  });
});
