import { IslandInfo } from "../../../engine/hub/island";
import {
  formatCoord,
  islandPois,
  loadHiddenKinds,
  saveHiddenKinds,
} from "./map-poi";

const INFO = {
  sites: [
    { id: "city", name: "Retro City", kind: "race", x: 1000, y: 1000, h: 0 },
    { id: "dojo", name: "Dojo", kind: "arena", x: 5000, y: 5000, h: 0 },
    { id: "village", name: "Village", kind: "village", x: 9000, y: 9000, h: 0 },
  ],
  propTypes: ["tree", "lighthouse", "portcrane", "bridgedeck"],
  tunnels: [{ a: [100, 100, 0], b: [300, 500, 0], half: 30, width: 48 }],
} as unknown as IslandInfo;

describe("map-poi: the map's points of interest", () => {
  beforeEach(() => localStorage.clear());

  it("lists the sites, the landmarks grouped, the tunnels", () => {
    const pois = islandPois(INFO, [
      [0, 20_000, 20_000], // a tree: not on the map
      [1, 15_000, 3000],
      [1, 25_000, 3000],
      [2, 12_000, 12_000],
      [2, 12_400, 12_200], // the same port
      [1, 1100, 1100], // the circuit's own: left out
      [3, 7000, 2000],
    ]);
    const by = (kind: string) => pois.filter((p) => p.kind === kind);
    expect(by("circuit").map((p) => p.name)).toEqual(["Retro City"]);
    expect(by("arena").map((p) => p.name)).toEqual(["Dojo"]);
    expect(by("town").map((p) => p.name)).toEqual(["Village"]);
    expect(by("place").map((p) => [p.name, p.x])).toEqual([
      ["Phare", 15_000],
      ["Phare", 25_000],
    ]);
    expect(by("port")).toEqual([
      expect.objectContaining({ name: "Port", x: 12_200, y: 12_100 }),
    ]);
    expect(by("bridge").map((p) => p.name)).toEqual(["Pont", "Tunnel"]);
    expect(by("bridge")[1]).toEqual(
      expect.objectContaining({ x: 200, y: 300 })
    );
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
