import { CARNET_PLACES } from "../../../engine/hub/carnet/carnet-catalog";
import {
  ISLAND_PLACES,
  IslandPlace,
} from "../../../engine/hub/carnet/island-places";
import { IslandInfo } from "../../../engine/hub/island";
import {
  formatCoord,
  islandPois,
  loadHiddenKinds,
  saveHiddenKinds,
} from "./map-poi";

const INFO = {
  id: "island1",
  sites: [
    { id: "city", name: "Retro City", kind: "race", x: 1000, y: 1000, h: 0 },
    { id: "dojo", name: "Dojo", kind: "arena", x: 5000, y: 5000, h: 0 },
    { id: "village", name: "Village", kind: "village", x: 9000, y: 9000, h: 0 },
  ],
  propTypes: [],
} as unknown as IslandInfo;

const place = (
  type: IslandPlace["type"],
  name: string,
  rank: IslandPlace["rank"]
): IslandPlace => ({
  id: `${type}-1`,
  type,
  name,
  x: 100,
  y: 200,
  biome: "meadow",
  rank,
});

describe("map-poi: the map's points of interest", () => {
  beforeEach(() => localStorage.clear());

  it("lists the sites (rank 1), then the named places by kind", () => {
    const pois = islandPois(INFO, [
      place("lighthouse", "Phare de Brisecap", 1),
      place("fishing", "Écumevent", 2),
      place("farm", "Ferme de Prébrise", 3),
      place("tunnel", "Tunnel de Rochebise", 3),
      place("area", "Erg de Zerkoun", 2),
    ]);
    expect(pois.map((p) => [p.kind, p.name, p.rank])).toEqual([
      ["circuit", "Retro City", 1],
      ["arena", "Dojo", 1],
      ["town", "Village", 1],
      ["place", "Phare de Brisecap", 1],
      ["town", "Écumevent", 2],
      ["town", "Ferme de Prébrise", 3],
      ["bridge", "Tunnel de Rochebise", 3],
      ["nature", "Erg de Zerkoun", 2],
    ]);
    expect(pois.filter((p) => p.area).map((p) => p.name)).toEqual([
      "Erg de Zerkoun",
    ]);
  });

  it("names island n°1's places only, each its own name", () => {
    expect(islandPois(INFO).length).toBe(3 + ISLAND_PLACES.length);
    expect(islandPois({ ...INFO, id: "island2" }).length).toBe(3);
    const names = ISLAND_PLACES.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).not.toContain("Village");
    expect(names).not.toContain("Hameau");
  });

  it("names the notebook's points as the map does (the lighthouses' stamps)", () => {
    const lighthouses = CARNET_PLACES.find((p) => p.id === "phares")!;
    const stamps = lighthouses.points.map((p) => p.name);
    expect(stamps.every(Boolean)).toBe(true);
    for (const name of stamps) {
      expect(ISLAND_PLACES.some((p) => p.name === name)).toBe(true);
    }
    expect(new Set(stamps).size).toBe(stamps.length);
  });

  it("names each of the desert ruins' points as the map does", () => {
    const ruins = CARNET_PLACES.find((p) => p.id === "ruines")!;
    const names = ruins.points.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) {
      expect(
        ISLAND_PLACES.some((p) => p.type === "ruins" && p.name === name)
      ).toBe(true);
    }
  });

  it("remembers the kinds hidden", () => {
    expect(loadHiddenKinds().size).toBe(0);
    saveHiddenKinds(new Set(["place", "bridge"]));
    expect([...loadHiddenKinds()]).toEqual(["place", "bridge"]);
    localStorage.setItem("retro-ng-kart.hub-map.hidden.v1", '["nope","port"]');
    expect([...loadHiddenKinds()]).toEqual(["port"]);
  });

  it("shows the coordinates as integers, their thousands spaced", () => {
    expect(formatCoord(12_345.6)).toBe("12 346");
    expect(formatCoord(980)).toBe("980");
  });
});
