import {
  Group,
  InterleavedBufferAttribute,
  Mesh,
  StaticDrawUsage,
} from "three";
import {
  GRASS_CLUMP_TRIANGLES,
  GRASS_STRIDE,
  GRASS_TILE,
  GrassIsland,
  HubGrass,
} from "./hub-grass";
import {
  ATTR_ROAD,
  ATTR_WATER,
  FLOOR_PROPS,
  HUB_PROP_SCALE,
  Island,
  IslandInfo,
  floorEntries,
} from "./island";

/** A flat island of one biome (index 3: meadow), a road along y = 1000 */
function fakeIsland(biome = 3, water = false): GrassIsland {
  const info = {
    cell: 16,
    region: 128,
    biomes: [
      { id: "sea", name: "", color: [0, 0, 0], ground: 0 },
      { id: "beach", name: "", color: [0, 0, 0], ground: 1 },
      { id: "city", name: "", color: [0, 0, 0], ground: 1 },
      { id: "meadow", name: "", color: [143, 196, 94], ground: 1 },
      { id: "forest", name: "", color: [0, 0, 0], ground: 1 },
      { id: "sakura", name: "", color: [0, 0, 0], ground: 1 },
      { id: "taiga", name: "", color: [0, 0, 0], ground: 1 },
      { id: "rock", name: "", color: [0, 0, 0], ground: 1 },
      { id: "snow", name: "", color: [0, 0, 0], ground: 1 },
    ],
    roads: [
      [
        [0, 1000],
        [20_000, 1000],
      ],
    ],
  } as unknown as IslandInfo;
  return {
    info,
    width: 20_000,
    height: 20_000,
    heightAt: () => 50,
    attrAt: (_x: number, y: number) =>
      (water ? ATTR_WATER : 0) |
      (Math.abs(y - 3000) < 8 ? ATTR_ROAD : 0) |
      biome,
    solidAt: () => false,
    floorAt: () => false,
    pointLoaded: () => true,
    ensureRegion: () => Promise.resolve(null),
  };
}

describe("hub grass", () => {
  it("leaves the floor of an arena with puddles bare", () => {
    const at = (20 + 0.5) * GRASS_TILE;
    const island = fakeIsland();
    const arena = {
      id: "bourbeux",
      name: "",
      zone: "sud",
      x: at,
      y: at,
      radius: 260,
      direction: 0,
      puddles: [{ x: at, y: at, r: 20 }],
    };
    Object.assign(island.info, { bosses: [arena] });
    const grass = new HubGrass(island, new Group(), {
      radius: 400,
      density: 10,
    });
    expect(grass.buildTile(20, 20)?.length ?? 0).toBe(0);
    expect(grass.buildTile(26, 20)?.length).toBeGreaterThan(0);
    grass.dispose();
  });

  it("draws the same clumps in a tile each time", () => {
    const grass = new HubGrass(fakeIsland(), new Group(), {
      radius: 400,
      density: 10,
    });
    const a = grass.buildTile(20, 20);
    const b = grass.buildTile(20, 20);
    expect(a).not.toBeNull();
    expect(a!.length).toBeGreaterThan(0);
    expect([...a!]).toEqual([...b!]);
    // (sorted by rank)
    for (let i = 1; i < a!.length / GRASS_STRIDE; i++) {
      expect(a![i * GRASS_STRIDE + 5]).toBeGreaterThanOrEqual(
        a![(i - 1) * GRASS_STRIDE + 5]
      );
    }
    grass.dispose();
  });

  it("sends its buffer when its list changes only, not at each frame", () => {
    const scene = new Group();
    const grass = new HubGrass(fakeIsland(), scene, {
      radius: 400,
      density: 10,
    });
    const position = (scene.children[0] as Mesh).geometry.getAttribute("iPos");
    // (three sends a DynamicDrawUsage buffer whole at each render)
    expect((position as InterleavedBufferAttribute).data.usage).toBe(
      StaticDrawUsage
    );
    grass.dispose();
  });

  it("grows none on water, a bare biome, near a road", () => {
    const options = { radius: 400, density: 10 };
    expect(
      new HubGrass(fakeIsland(3, true), new Group(), options).buildTile(20, 20)!
        .length
    ).toBe(0);
    expect(
      new HubGrass(fakeIsland(8), new Group(), options).buildTile(20, 20)!
        .length
    ).toBe(0);
    const grass = new HubGrass(fakeIsland(), new Group(), options);
    // The road (a polyline) along map y 1000, a road's points along y 3000
    for (const ty of [
      Math.floor(1000 / GRASS_TILE),
      Math.floor(3000 / GRASS_TILE),
    ]) {
      for (let tx = 10; tx < 14; tx++) {
        const clumps = grass.buildTile(tx, ty)!;
        for (let i = 0; i < clumps.length; i += GRASS_STRIDE) {
          const y = -clumps[i + 1];
          expect(
            Math.min(Math.abs(y - 1000), Math.abs(y - 3000))
          ).toBeGreaterThan(9);
          expect(Math.abs(y - 1000)).toBeGreaterThan(36);
        }
      }
    }
  });

  it("grows none on a flat prop's floor, the same clumps everywhere else", () => {
    const options = { radius: 400, density: 10 };
    // (a track's section turned a quarter, astride two tiles)
    const mask = floorEntries(FLOOR_PROPS["tinaprop"][1], {
      x: 20 * GRASS_TILE + 10,
      y: 20 * GRASS_TILE + 60,
      scale: HUB_PROP_SCALE,
      rotation: Math.PI / 2,
    }).flat();
    const free = new HubGrass(fakeIsland(), new Group(), options);
    const floored = new HubGrass(
      {
        ...fakeIsland(),
        floorAt: (x: number, y: number) => Island.insideSolid(mask, x, y),
      },
      new Group(),
      options
    );
    let covered = 0;
    for (const tx of [19, 20]) {
      const all = free.buildTile(tx, 20)!;
      const kept = floored.buildTile(tx, 20)!;
      const outside: number[] = [];
      for (let i = 0; i < all.length; i += GRASS_STRIDE) {
        if (Island.insideSolid(mask, all[i], -all[i + 1])) {
          covered++;
        } else {
          outside.push(...all.subarray(i, i + GRASS_STRIDE));
        }
      }
      // (every clump off the floor kept as it was, none on it)
      expect([...kept]).toEqual(outside);
    }
    expect(covered).toBeGreaterThan(20);
    free.dispose();
    floored.dispose();
  });

  it("waits for the regions", () => {
    const island = { ...fakeIsland(), pointLoaded: () => false };
    const grass = new HubGrass(island, new Group(), {
      radius: 300,
      density: 8,
    });
    expect(grass.buildTile(5, 5)).toBeNull();
    grass.update(5000, 5000);
    expect(grass.stats.instances).toBe(0);
    expect(grass.stats.pending).toBeGreaterThan(0);
  });

  it("stays within the profiles' budgets (a meadow everywhere)", () => {
    const budgets: [number, number, number][] = [
      // (the profiles' radius, density; triangles at most)
      [300, 6.5, 25_000],
      [440, 9, 60_000],
      [640, 12, 150_000],
      [800, 12, 250_000],
    ];
    for (const [radius, density, max] of budgets) {
      const grass = new HubGrass(fakeIsland(), new Group(), {
        radius,
        density,
        budget: 1e9,
      });
      grass.update(10_000, 6000, 1, 0);
      const { triangles, pending, instances } = grass.stats;
      expect(pending).toBe(0);
      expect(instances).toBeGreaterThan(0);
      expect(triangles).toBeLessThanOrEqual(max);
      expect(triangles).toBe(instances * GRASS_CLUMP_TRIANGLES);
      // (nothing changes: nothing rebuilt)
      grass.update(10_001, 6001, 1, 0);
      expect(grass.stats.instances).toBe(instances);
      grass.dispose();
    }
  });
});
