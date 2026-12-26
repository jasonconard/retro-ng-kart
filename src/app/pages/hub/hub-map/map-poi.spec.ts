import { CARNET_PLACES } from "../../../engine/hub/carnet/carnet-catalog";
import {
  ISLAND_PLACES,
  IslandPlace,
} from "../../../engine/hub/carnet/island-places";
import { IslandInfo } from "../../../engine/hub/island";
import { FR_ISLAND } from "../../../shared/i18n/areas/fr-island";
import {
  POI_KINDS,
  challengePois,
  formatCoord,
  islandPois,
  loadHiddenKinds,
  saveHiddenKinds,
  siteMapSpot,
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
  it("chaque sorte de repère a son nom dans les filtres", () => {
    for (const { kind } of POI_KINDS) {
      expect(Object.keys(FR_ISLAND)).toContain(`island.map.filter.${kind}`);
    }
  });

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

  it("never shows one name on two points (a cable car's two stations...)", () => {
    // Two points farther apart than this, the same name: two places (map px)
    const SAME_POINT = 300;
    // The names allowed on two points on purpose: name -> why
    const SHARED: Record<string, string> = {
      // One field of six windmills, one place on the map; the notebook's "Les moulins
      // à vent" finds it from two of its mills (8748, 12 186 and 7870, 11 467)
      "Moulins de Fontaugrain": "the notebook: two mills of the same field",
    };
    type Shown = { name: string; x: number; y: number; from: string };
    const twice = (shown: readonly Shown[]) =>
      shown.flatMap((a, i) =>
        shown
          .slice(i + 1)
          .filter(
            (b) =>
              b.name === a.name &&
              !(a.name in SHARED) &&
              Math.hypot(a.x - b.x, a.y - b.y) > SAME_POINT
          )
          .map((b) => `${a.name} (${a.from}, ${b.from})`)
      );
    // The map's points: its sites and places
    const map = islandPois(INFO).map((p) => ({ ...p, from: p.id }));
    expect(twice(map)).toEqual([]);
    // The notebook's named points (each named after the map's place there)
    const carnet = CARNET_PLACES.flatMap((place) =>
      place.points
        .filter((point) => point.name)
        .map((point) => ({
          name: point.name!,
          x: point.x,
          y: point.y,
          from: `carnet ${place.id}`,
        }))
    );
    expect(twice(carnet)).toEqual([]);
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

  it("place l'école des armes et les relais ouverts, toujours visibles", () => {
    const pois = challengePois({ x: 10, y: 20, name: "École des armes" }, [
      { zone: "campagne", name: "Relais · Campagne", x: 30, y: 40 },
    ]);
    expect(pois).toEqual([
      {
        id: "school",
        kind: "school",
        name: "École des armes",
        x: 10,
        y: 20,
        rank: 1,
      },
      {
        id: "relay-campagne",
        kind: "relay",
        name: "Relais · Campagne",
        x: 30,
        y: 40,
        rank: 1,
      },
    ]);
  });

  it("draws la Station orbitale (hidden over the sea) at the ship's teleporter", () => {
    const info = {
      ...INFO,
      sites: [
        ...INFO.sites,
        {
          id: "orbital-station",
          name: "Station orbitale",
          kind: "race",
          x: 2900,
          y: 22_900,
          h: 2600,
        },
      ],
      station: { box: [2200, 21_400, 4000, 23_200] },
      mothership: { teleporter: [18_900, 14_590, 1500] },
    } as unknown as IslandInfo;
    const station = islandPois(info, []).find(
      (p) => p.id === "site-orbital-station"
    );
    expect(station).toEqual(
      expect.objectContaining({ kind: "circuit", x: 18_900, y: 14_590 })
    );
    // (the others where they are)
    expect(siteMapSpot(info, { x: 1000, y: 1000 })).toEqual({
      x: 1000,
      y: 1000,
    });
  });
});
