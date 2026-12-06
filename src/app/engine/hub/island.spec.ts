import { ATTR_BRIDGE, ATTR_ROAD, ATTR_WATER, Island, isDeck } from "./island";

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
});
