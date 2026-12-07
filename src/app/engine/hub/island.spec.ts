import {
  ATTR_BIOME,
  ATTR_BRIDGE,
  ATTR_LAVA,
  ATTR_ROAD,
  ATTR_WATER,
  CARAVANSERAI_WALLS,
  CASTLE_WALLS,
  ISLAND_FORMAT,
  Island,
  NO_BIOME,
  decodeRegion,
  isDeck,
  nearestFree,
  solidEntries,
} from "./island";

describe("island bridges", () => {
  it("rolls on a bridge's deck over the water, falls in the water beside it", () => {
    const deck = ATTR_WATER | ATTR_BRIDGE | ATTR_ROAD | 3;
    expect(isDeck(deck)).toBe(true);
    expect(Island.wet(deck)).toBe(false);
    expect(Island.wet(ATTR_WATER | 3)).toBe(true);
    // (an old bridge, a road: dry, not a deck over water)
    expect(isDeck(ATTR_BRIDGE | ATTR_ROAD)).toBe(false);
    expect(Island.wet(ATTR_BRIDGE | ATTR_ROAD)).toBe(false);
  });
});

describe("island solids", () => {
  it("stops the kart on a trunk (a circle)", () => {
    const list = [100, 100, 10, 0, 0, 0];
    expect(Island.insideSolid(list, 105, 105)).toBe(true);
    expect(Island.insideSolid(list, 112, 100)).toBe(false);
  });

  it("stops the kart on a building's footprint, turned with it", () => {
    // A 40 x 10 px footprint (half 20, 5), turned a quarter (model x along the map's y)
    const turn = Math.PI / 2;
    const list = [0, 0, 20, 5, Math.cos(turn), Math.sin(turn)];
    expect(Island.insideSolid(list, 0, 15)).toBe(true);
    expect(Island.insideSolid(list, 0, -15)).toBe(true);
    expect(Island.insideSolid(list, 15, 0)).toBe(false);
    // Not turned: along the map's x
    const straight = [0, 0, 20, 5, 1, 0];
    expect(Island.insideSolid(straight, 15, 0)).toBe(true);
    expect(Island.insideSolid(straight, 0, 15)).toBe(false);
  });

  it("lets the kart into the ruined castle's courtyard through its breach only", () => {
    // (drawn at scale 1, its front (+y) facing the map's north at rotation 0)
    const walls = solidEntries(CASTLE_WALLS, {
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
    }).flat();
    // (the courtyard, the breach in the front wall, outside it)
    expect(Island.insideSolid(walls, 0, 0)).toBe(false);
    expect(Island.insideSolid(walls, 5, -40)).toBe(false);
    expect(Island.insideSolid(walls, 0, -50)).toBe(false);
    // (the walls all round, the towers at the corners)
    expect(Island.insideSolid(walls, 20, -40)).toBe(true);
    expect(Island.insideSolid(walls, -20, -40)).toBe(true);
    expect(Island.insideSolid(walls, 0, 40)).toBe(true);
    expect(Island.insideSolid(walls, 40, 0)).toBe(true);
    expect(Island.insideSolid(walls, -40, 10)).toBe(true);
    expect(Island.insideSolid(walls, 45, 45)).toBe(true);
  });

  it("lets the kart into a caravanserai's courtyard through its gate only", () => {
    // (drawn at scale 1, its front (+y) facing the map's north at rotation 0)
    const straight = solidEntries(CARAVANSERAI_WALLS, {
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
    }).flat();
    // (the courtyard, beside the basin; the gate's passage, the model's +y: map -y)
    expect(Island.insideSolid(straight, 12, 12)).toBe(false);
    expect(Island.insideSolid(straight, 0, -26)).toBe(false);
    expect(Island.insideSolid(straight, 0, -40)).toBe(false);
    // (the walls all round, the basin)
    expect(Island.insideSolid(straight, 0, 26)).toBe(true);
    expect(Island.insideSolid(straight, 26, 0)).toBe(true);
    expect(Island.insideSolid(straight, -26, 0)).toBe(true);
    expect(Island.insideSolid(straight, 15, -26)).toBe(true);
    expect(Island.insideSolid(straight, 0, 0)).toBe(true);
    expect(Island.insideSolid(straight, 34, 34)).toBe(true);
    // Turned a quarter: its gate on the map's west (-x), drawn bigger
    const turned = solidEntries(CARAVANSERAI_WALLS, {
      x: 100,
      y: 100,
      scale: 2,
      rotation: Math.PI / 2,
    }).flat();
    expect(Island.insideSolid(turned, 100 - 52, 100)).toBe(false);
    expect(Island.insideSolid(turned, 100 + 52, 100)).toBe(true);
    expect(Island.insideSolid(turned, 100, 100 - 52)).toBe(true);
    expect(Island.insideSolid(turned, 100 - 52, 100 + 30)).toBe(true);
  });

  it("keeps the other shapes as they were (a circle, one footprint, a pair)", () => {
    const prop = { x: 10, y: 20, scale: 2, rotation: 0 };
    expect(solidEntries(3, prop)).toEqual([[10, 20, 6, 0, 0, 0]]);
    expect(solidEntries(0, prop)).toEqual([]);
    expect(solidEntries([4, 5], prop)).toEqual([[10, 20, 8, 10, 1, 0]]);
    const pair = solidEntries([1, 2, 10], prop);
    expect(pair.map(([x, y]) => [x, y])).toEqual([
      [30, 20],
      [-10, 20],
    ]);
  });
});

describe("island region files", () => {
  /** A region file of 2 x 2 points: heights, flags, biomes (format 2), shore */
  function region(format: number, flags: number[], biomes: number[]) {
    const count = 4;
    const v2 = format >= 2;
    const bin = new ArrayBuffer(count * (v2 ? 5 : 4));
    new Int16Array(bin, 0, count).set([10, -20, 300, 4000]);
    new Uint8Array(bin, count * 2, count).set(flags);
    if (v2) {
      new Uint8Array(bin, count * 3, count).set(biomes);
    }
    new Int8Array(bin, count * (v2 ? 4 : 3), count).set([0, 5, -5, 127]);
    return bin;
  }

  it("reads a biome of its own byte (format 2), beyond 15", () => {
    const { heights, attrs, shore } = decodeRegion(
      region(2, [0, 0x10, 0x20 | 0x40, 0x80], [20, 0, 254, NO_BIOME]),
      2,
      ISLAND_FORMAT
    );
    expect([...heights]).toEqual([10, -20, 300, 4000]);
    expect([...attrs].map((a) => a & ATTR_BIOME)).toEqual([
      20,
      0,
      254,
      NO_BIOME,
    ]);
    expect(attrs[0] & (ATTR_WATER | ATTR_ROAD | ATTR_BRIDGE | ATTR_LAVA)).toBe(
      0
    );
    expect(attrs[1] & ATTR_WATER).toBe(ATTR_WATER);
    expect(attrs[2] & ATTR_ROAD && attrs[2] & ATTR_BRIDGE).toBeTruthy();
    expect(attrs[3] & ATTR_LAVA).toBe(ATTR_LAVA);
    expect([...shore!]).toEqual([0, 5, -5, 127]);
  });

  it("still reads the old files (format 1: the biome in the flags' low 4 bits)", () => {
    const { attrs, shore } = decodeRegion(
      region(1, [0x13, 0x0e, 0x2f, 0x80], []),
      2
    );
    expect([...attrs].map((a) => a & ATTR_BIOME)).toEqual([3, 14, NO_BIOME, 0]);
    expect(Island.wet(attrs[0])).toBe(true);
    expect(attrs[2] & ATTR_ROAD).toBe(ATTR_ROAD);
    expect(attrs[3] & ATTR_LAVA).toBe(ATTR_LAVA);
    expect([...shore!]).toEqual([0, 5, -5, 127]);
  });
});

describe("island teleport", () => {
  // (a house: a 60 x 50 px footprint centred on (100, 100))
  const house = (x: number, y: number) =>
    !(Math.abs(x - 100) < 30 && Math.abs(y - 100) < 25);

  it("keeps a free point as it is", () => {
    expect(nearestFree(300, 300, house, 240, 24)).toEqual({ x: 300, y: 300 });
  });

  it("takes a point inside a building, or against its walls, out of it", () => {
    for (const [x, y] of [
      [100, 100],
      [132, 100],
      [100, 78],
    ]) {
      const spot = nearestFree(x, y, house, 240, 24);
      expect(spot).not.toBeNull();
      if (spot) {
        // (out of the walls by the clearance all round, near where it was asked)
        expect(house(spot.x, spot.y)).toBe(true);
        expect(
          Math.abs(spot.x - 100) >= 30 + 24 || Math.abs(spot.y - 100) >= 25 + 24
        ).toBe(true);
        expect(Math.hypot(spot.x - x, spot.y - y)).toBeLessThan(80);
      }
    }
  });

  it("gives up when nothing is free within the search", () => {
    expect(nearestFree(0, 0, () => false, 240, 24)).toBeNull();
  });
});
