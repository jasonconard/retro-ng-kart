import {
  ATTR_BIOME,
  ATTR_BRIDGE,
  ATTR_LAVA,
  ATTR_ROAD,
  ATTR_WADE,
  ATTR_WATER,
  DEEP_GROUND,
  CARAVANSERAI_WALLS,
  CASTLE_WALLS,
  FLOOR_MARGIN,
  FLOOR_PROPS,
  HUB_PROP_SCALE,
  ICE_GRIP,
  ISLAND_FORMAT,
  Island,
  IslandRegion,
  NO_BIOME,
  decodeRegion,
  floorEntries,
  floorShape,
  isDeck,
  nearestFree,
  nearestShore,
  pointDepth,
  pointWords,
  solidBoxes,
  solidEntries,
  wadeGrip,
  wadeGround,
  wadeable,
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
  it("keeps each footprint in its model's units, in its entries' order", () => {
    const shape = [
      [0, 0, 8, 12],
      [0, 17, 6, 5],
    ] as const;
    const prop = { x: 100, y: 100, scale: 2, rotation: 0 };
    const entries = solidEntries(shape, prop);
    const boxes = solidBoxes(shape);
    expect(boxes).toEqual([
      [0, 0, 8, 12],
      [0, 17, 6, 5],
    ]);
    // (the second footprint's entry: its box at the prop's scale)
    expect(entries[1][2]).toBe(boxes[1][2] * 2);
    // (a pair either side, a circle)
    expect(solidBoxes([3, 4, 10])).toEqual([
      [10, 0, 3, 4],
      [-10, 0, 3, 4],
    ]);
    expect(solidBoxes(5)).toEqual([[0, 0, 5, 0]]);
  });

  it("tells only the solid asked about (`only`)", () => {
    const list = [100, 100, 10, 0, 0, 0, 200, 200, 10, 0, 0, 0];
    expect(Island.insideSolid(list, 200, 200, 0)).toBe(false);
    expect(Island.insideSolid(list, 200, 200, 6)).toBe(true);
  });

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

describe("island floors (no grass on them)", () => {
  it("finds a flat prop's floor by its variant (0: every variant)", () => {
    expect(floorShape(FLOOR_PROPS["tinaprop"], 1)).toEqual([12, 17]);
    expect(floorShape(FLOOR_PROPS["tinaprop"], 2)).toBe(0);
    expect(floorShape(FLOOR_PROPS["portprop"], 512)).toEqual([[0, -2, 12, 6]]);
    expect(floorShape(FLOOR_PROPS["portprop"], 8)).toBe(0);
    expect(floorShape(FLOOR_PROPS["castle"], 1)).toEqual([38, 38]);
    expect(floorShape(FLOOR_PROPS["castle"], 2)).toBe(0);
    expect(floorShape(FLOOR_PROPS["caravanserai"])).toBe(
      FLOOR_PROPS["caravanserai"][0]
    );
    expect(floorShape(FLOOR_PROPS["caravanserai"], 3)).toBe(
      FLOOR_PROPS["caravanserai"][0]
    );
    expect(floorShape(undefined, 1)).toBe(0);
    expect(floorEntries(0, { x: 0, y: 0, scale: 1, rotation: 0 })).toEqual([]);
  });

  it("covers a track's section, scaled and turned with it, a margin round it", () => {
    // (turned a quarter: its length (model x, 24) along the map's y, its width (34)
    // along x)
    const k = HUB_PROP_SCALE;
    const mask = floorEntries(FLOOR_PROPS["tinaprop"][1], {
      x: 1000,
      y: 2000,
      scale: k,
      rotation: Math.PI / 2,
    }).flat();
    const halfLong = 12 * k + FLOOR_MARGIN;
    const halfWide = 17 * k + FLOOR_MARGIN;
    expect(Island.insideSolid(mask, 1000, 2000)).toBe(true);
    expect(Island.insideSolid(mask, 1000, 2000 + halfLong - 1)).toBe(true);
    expect(Island.insideSolid(mask, 1000, 2000 - halfLong - 1)).toBe(false);
    expect(Island.insideSolid(mask, 1000 + halfWide - 1, 2000)).toBe(true);
    expect(Island.insideSolid(mask, 1000 - halfWide - 1, 2000)).toBe(false);
    // (not turned: the other way round)
    const straight = floorEntries(FLOOR_PROPS["tinaprop"][1], {
      x: 0,
      y: 0,
      scale: k,
      rotation: 0,
    }).flat();
    expect(Island.insideSolid(straight, halfLong - 1, 0)).toBe(true);
    expect(Island.insideSolid(straight, 0, halfLong + 1)).toBe(true);
    expect(Island.insideSolid(straight, halfLong + 1, 0)).toBe(false);
  });

  it("covers a quay's apron only (model y -8 to 4: map y -4 to 8, unturned)", () => {
    const mask = floorEntries(
      FLOOR_PROPS["portprop"][512],
      { x: 0, y: 0, scale: 1, rotation: 0 },
      0
    ).flat();
    expect(Island.insideSolid(mask, 0, 7)).toBe(true);
    expect(Island.insideSolid(mask, 11, -3)).toBe(true);
    expect(Island.insideSolid(mask, 0, 9)).toBe(false);
    expect(Island.insideSolid(mask, 0, -5)).toBe(false);
    expect(Island.insideSolid(mask, 13, 0)).toBe(false);
  });

  it("covers the caravanserai's courtyard and passage, not around it", () => {
    const mask = floorEntries(
      FLOOR_PROPS["caravanserai"][0],
      { x: 0, y: 0, scale: 1, rotation: 0 },
      0
    ).flat();
    expect(Island.insideSolid(mask, 10, 10)).toBe(true);
    // (the passage out through the gate, toward the model's +y: the map's -y)
    expect(Island.insideSolid(mask, 0, -30)).toBe(true);
    expect(Island.insideSolid(mask, 10, -30)).toBe(false);
    expect(Island.insideSolid(mask, 0, 40)).toBe(false);
    expect(Island.insideSolid(mask, 40, 0)).toBe(false);
  });

  it("grows the drawn floor by the margin, as the solids otherwise", () => {
    const prop = { x: 5, y: 6, scale: 2, rotation: 0.3 };
    const shape = FLOOR_PROPS["tinaprop"][1];
    expect(floorEntries(shape, prop, 0)).toEqual(solidEntries(shape, prop));
    const [grown] = floorEntries(shape, prop, 3);
    const [drawn] = solidEntries(shape, prop);
    expect(grown[2]).toBeCloseTo(drawn[2] + 3);
    expect(grown[3]).toBeCloseTo(drawn[3] + 3);
    expect(floorEntries(4, prop, 3)).toEqual([[5, 6, 11, 0, 0, 0]]);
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

describe("island ice (the snow biome's frozen water)", () => {
  const SNOW = 2;
  const MEADOW = 1;

  /** An island of 3 x 3 points (one region): each point's word by its column */
  function island(attr: (i: number) => number, height = 40): Island {
    const info = {
      cell: 16,
      cols: 3,
      rows: 3,
      region: 2,
      regionCols: 1,
      regionRows: 1,
      heightUnit: 1,
      roadGround: 1,
      propTypes: [],
      sites: [],
      biomes: [
        { id: "sea", ground: 0 },
        { id: "meadow", ground: 0.92 },
        { id: "snow", ground: 0.82 },
      ],
    };
    const make = Island as unknown as new (
      info: unknown,
      base: string
    ) => Island;
    const result = new make(info, "");
    const attrs = new Uint16Array(9).map((_, k) => attr(k % 3));
    const heights = new Int16Array(9).fill(height);
    (result as unknown as { regions: Map<number, IslandRegion> }).regions.set(
      0,
      new IslandRegion(heights, attrs)
    );
    return result;
  }

  it("rolls on the ice at its surface, slippery, smooth as a road", () => {
    const ice = island(() => ATTR_WATER | SNOW);
    expect(ice.isWater(16, 16)).toBe(false);
    expect(ice.isIce(16, 16)).toBe(true);
    expect(ice.ground(16, 16)).toBe(1);
    expect(ice.heightAt(16, 16)).toBe(40);
    expect(ice.gripAt(16, 16)).toBe(ICE_GRIP);
    expect(ICE_GRIP).toBeLessThan(0.5);
  });

  it("sinks in the liquid water, its grip left alone", () => {
    const lake = island(() => ATTR_WATER | MEADOW);
    expect(lake.isWater(16, 16)).toBe(true);
    expect(lake.isIce(16, 16)).toBe(false);
    // (driven on, slower, while the kart sinks: RacerService.sink)
    expect(lake.ground(16, 16)).toBe(DEEP_GROUND);
    expect(lake.waterDepth(16, 16)).toBeGreaterThan(1.5);
    expect(lake.gripAt(16, 16)).toBe(1);
  });

  it("a battle's slippery floor: its grip within its box only, the ice's kept", () => {
    const meadow = island(() => MEADOW);
    meadow.zoneGrip = { box: [0, 0, 20, 20], grip: 0.4 };
    expect(meadow.gripAt(16, 16)).toBe(0.4);
    expect(meadow.gripAt(30, 16)).toBe(1);
    meadow.zoneGrip = null;
    expect(meadow.gripAt(16, 16)).toBe(1);
    const ice = island(() => ATTR_WATER | SNOW);
    ice.zoneGrip = { box: [0, 0, 40, 40], grip: 0.4 };
    expect(ice.gripAt(16, 16)).toBe(ICE_GRIP);
  });

  it("follows the drawn shore: ice up to the waterline, then the bank", () => {
    // (ice on the first column of points, snowy ground beyond)
    const shore = island((i) => (i === 0 ? ATTR_WATER | SNOW : SNOW));
    expect(shore.isIce(2, 16)).toBe(true);
    expect(shore.isWater(2, 16)).toBe(false);
    expect(shore.isIce(30, 16)).toBe(false);
    expect(shore.gripAt(30, 16)).toBe(1);
    expect(shore.ground(30, 16)).toBe(0.82);
  });

  it("is never the water under a bridge's deck", () => {
    const deck = island(() => ATTR_WATER | ATTR_BRIDGE | ATTR_ROAD | SNOW);
    expect(deck.isIce(16, 16)).toBe(false);
    expect(deck.frozen(ATTR_WATER | ATTR_BRIDGE | SNOW)).toBe(false);
  });
});

describe("island shallows (the water the kart wades through)", () => {
  const MEADOW = 1;
  const SNOW = 2;
  /** A water point's word at a depth level (3: the shore's edge .. 1, 0: deep) */
  const wade = (level: number, biome = MEADOW) =>
    ATTR_WATER | (level << 10) | biome;

  /** An island of 3 x 3 points (one region): each point's word by its column */
  function island(
    attr: (i: number) => number,
    shore: ((i: number) => number) | null = null
  ): Island {
    const info = {
      cell: 16,
      cols: 3,
      rows: 3,
      region: 2,
      regionCols: 1,
      regionRows: 1,
      heightUnit: 1,
      roadGround: 1,
      propTypes: [],
      sites: [],
      biomes: [
        { id: "sea", ground: 0 },
        { id: "meadow", ground: 0.92 },
        { id: "snow", ground: 0.82 },
      ],
    };
    const make = Island as unknown as new (
      info: unknown,
      base: string
    ) => Island;
    const result = new make(info, "");
    const attrs = new Uint16Array(9).map((_, k) => attr(k % 3));
    (result as unknown as { regions: Map<number, IslandRegion> }).regions.set(
      0,
      new IslandRegion(
        new Int16Array(9).fill(20),
        attrs,
        shore ? new Int8Array(9).map((_, k) => shore(k % 3)) : null
      )
    );
    return result;
  }

  it("reads a point's depth from its level: the land 0, the deep water beyond", () => {
    expect(pointDepth(MEADOW)).toBe(0);
    expect(pointDepth(wade(3))).toBeCloseTo(1 / 3, 5);
    expect(pointDepth(wade(2))).toBeCloseTo(2 / 3, 5);
    expect(pointDepth(wade(1))).toBe(1);
    expect(wadeable(pointDepth(wade(1)))).toBe(true);
    expect(wadeable(pointDepth(wade(0)))).toBe(false);
    // (a bridge's deck: not water)
    expect(pointDepth(wade(2) | ATTR_BRIDGE)).toBe(0);
  });

  it("keeps the level's bits of the region files (format 2), none in the old ones", () => {
    const flags = Uint8Array.from([0x10 | 0x08, 0x10 | 0x04, 0x10]);
    const words = pointWords(flags, Uint8Array.from([1, 1, 1]));
    expect((words[0] & ATTR_WADE) >> 10).toBe(2);
    expect((words[1] & ATTR_WADE) >> 10).toBe(1);
    expect(words[2] & ATTR_WADE).toBe(0);
    // (format 1: those bits were the biome's, no level read: all deep)
    const old = pointWords(Uint8Array.from([0x10 | 0x0d]), null)[0];
    expect(old & ATTR_WADE).toBe(0);
    expect(old & ATTR_BIOME).toBe(13);
  });

  it("drives through a stream at its surface, slower and sliding a little", () => {
    const stream = island(() => wade(2));
    expect(stream.isWater(16, 16)).toBe(false);
    expect(stream.isWet(16, 16)).toBe(true);
    expect(stream.wadeAt(16, 16)).toBeCloseTo(2 / 3, 5);
    expect(stream.heightAt(16, 16)).toBe(20);
    expect(stream.ground(16, 16)).toBeCloseTo(wadeGround(2 / 3), 5);
    expect(stream.ground(16, 16)).toBeLessThan(0.92);
    expect(stream.gripAt(16, 16)).toBeCloseTo(wadeGrip(2 / 3), 5);
    expect(stream.gripAt(16, 16)).toBeLessThan(1);
  });

  it("slows down the more the deeper", () => {
    expect(wadeGround(1)).toBeLessThan(wadeGround(1 / 3));
    expect(wadeGrip(1)).toBeLessThan(wadeGrip(1 / 3));
    expect(wadeGround(1)).toBeGreaterThan(0.05);
    // (never beyond the limit's)
    expect(wadeGround(1.4)).toBe(wadeGround(1));
  });

  it("lets the kart sink in the deep water (and every water of an old file)", () => {
    const deep = island(() => wade(0));
    expect(deep.isWater(16, 16)).toBe(true);
    expect(deep.wadeAt(16, 16)).toBe(0);
    expect(deep.ground(16, 16)).toBe(DEEP_GROUND);
    expect(deep.waterDepth(16, 16)).toBe(2);
    expect(deep.gripAt(16, 16)).toBe(1);
  });

  it("goes from the shallows to the deep water halfway between their points", () => {
    // (the last wadeable ring, then the deep water)
    const edge = island((i) => (i === 0 ? wade(1) : wade(0)));
    expect(edge.isWater(2, 16)).toBe(false);
    expect(edge.wadeAt(2, 16)).toBeGreaterThan(0);
    expect(edge.isWater(30, 16)).toBe(true);
  });

  it("is shallower toward the bank, the land beyond it dry", () => {
    const bank = island((i) => (i === 2 ? MEADOW : wade(i === 0 ? 2 : 3)));
    expect(bank.wadeAt(2, 16)).toBeGreaterThan(bank.wadeAt(16, 16));
    expect(bank.isWet(30, 16)).toBe(false);
    expect(bank.ground(30, 16)).toBe(0.92);
  });

  it("drives down a beach into the sea's shallows (no wall on its bank)", () => {
    // (the waterline near the sea's first point: the dry bank nearest to it)
    const cut = (i: number) => (i === 0 ? -10 : 2);
    const SEA = 0;
    const beach = island(
      (i) => (i === 0 ? MEADOW : wade(i === 1 ? 3 : 2, SEA)),
      cut
    );
    expect(beach.isWet(11, 16)).toBe(false);
    expect(beach.ground(11, 16)).toBeGreaterThan(0.5);
    // (by the deep sea: the bank stays a wall, as before)
    const cliff = island((i) => (i === 0 ? MEADOW : wade(0, SEA)), cut);
    expect(cliff.ground(11, 16)).toBe(0);
  });

  it("leaves the ice as it was (a frozen stream's levels unread)", () => {
    const ice = island(() => wade(2, SNOW));
    expect(ice.isIce(16, 16)).toBe(true);
    expect(ice.wadeAt(16, 16)).toBe(0);
    expect(ice.gripAt(16, 16)).toBe(ICE_GRIP);
    expect(ice.isWet(16, 16)).toBe(false);
  });
});

describe("island sea (the open sea around it)", () => {
  const MEADOW = 1;

  /** An island of 3 x 3 points (one region): each point's word, height by column */
  function island(attr: (i: number) => number, height: (i: number) => number) {
    const info = {
      cell: 16,
      cols: 3,
      rows: 3,
      region: 2,
      regionCols: 1,
      regionRows: 1,
      heightUnit: 1,
      roadGround: 1,
      propTypes: [],
      sites: [],
      biomes: [
        { id: "sea", ground: 0 },
        { id: "meadow", ground: 0.92 },
      ],
    };
    const make = Island as unknown as new (
      info: unknown,
      base: string
    ) => Island;
    const result = new make(info, "");
    (result as unknown as { regions: Map<number, IslandRegion> }).regions.set(
      0,
      new IslandRegion(
        new Int16Array(9).map((_, k) => height(k % 3)),
        new Uint16Array(9).map((_, k) => attr(k % 3))
      )
    );
    return result;
  }

  it("sinks the kart in the deep sea as in a lake (driven on, slower)", () => {
    const sea = island(
      () => ATTR_WATER,
      () => 0
    );
    expect(sea.isSea(16, 16)).toBe(true);
    expect(sea.waterDepth(16, 16)).toBe(2);
    expect(sea.ground(16, 16)).toBe(DEEP_GROUND);
  });

  it("is never a lake, a river, a deck over the sea, nor the land", () => {
    const lake = island(
      () => ATTR_WATER | MEADOW,
      () => 0
    );
    expect(lake.isSea(16, 16)).toBe(false);
    const deck = island(
      () => ATTR_WATER | ATTR_BRIDGE,
      () => 0
    );
    expect(deck.isSea(16, 16)).toBe(false);
    const land = island(
      () => MEADOW,
      () => 0
    );
    expect(land.isSea(16, 16)).toBe(false);
    // (a water point of the sea's biome above its level: a pond the chunks draw)
    const high = island(
      () => ATTR_WATER,
      () => 30
    );
    expect(high.isSea(16, 16)).toBe(false);
  });

  it("fishes a kart drowned far out at sea back onto the coast", () => {
    // (the coast: x under 0, the sea beyond; drowned 1500 px out)
    const dry = (x: number) => x < 0;
    const shore = nearestShore(
      1500,
      0,
      (x) => dry(x),
      (x) => (dry(x) ? 4 : 0)
    );
    expect(shore).not.toBeNull();
    expect(shore!.x).toBeLessThan(0);
    expect(shore!.x).toBeGreaterThan(-60);
    expect(Math.abs(shore!.y)).toBeLessThan(200);
    // (facing the land, away from the water: west)
    expect(shore!.rotation).toBeGreaterThan(240);
    expect(shore!.rotation).toBeLessThan(300);
    expect(shore!.h).toBe(4);
  });

  it("takes a near beach over a cliff, finds none out of reach", () => {
    // (a cliff 40 px west, a beach 200 px east)
    const height = (x: number) => {
      if (x < -40) {
        return 300;
      }
      return x > 200 ? 2 : 0;
    };
    const shore = nearestShore(0, 0, (x) => x < -40 || x > 200, height);
    expect(shore!.x).toBeGreaterThan(200);
    expect(
      nearestShore(
        0,
        0,
        () => false,
        () => 0
      )
    ).toBeNull();
  });
});
