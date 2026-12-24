import { RoadLooks, groundUnder } from "./ground-sounds";

describe("le sol sous les roues", () => {
  it("les ponts : le tablier d'abord, puis le bois ou la pierre", () => {
    const over = { biome: "gorge", platform: true };
    expect(groundUnder({ ...over, deck: "suspended" })).toBe("suspendu");
    expect(groundUnder({ ...over, deck: "trestle" })).toBe("bois");
    expect(groundUnder({ ...over, deck: "orbital" })).toBe("metal");
    expect(groundUnder({ biome: "meadow", bridge: true })).toBe("bois");
    expect(groundUnder({ biome: "city", bridge: true, stone: true })).toBe(
      "paves"
    );
  });

  it("l'asphalte, l'eau et la ville se taisent", () => {
    expect(groundUnder({ biome: "meadow", road: true, look: 3 })).toBeNull();
    expect(groundUnder({ biome: "beach", wet: true })).toBeNull();
    expect(groundUnder({ biome: "city" })).toBeNull();
    // (la piste d'un circuit)
    expect(groundUnder({ biome: "snow", road: true, look: null })).toBeNull();
  });

  it("un chemin selon sa terre, la nature selon le biome", () => {
    expect(groundUnder({ biome: "forest", road: true, look: 1 })).toBe(
      "gravier"
    );
    expect(groundUnder({ biome: "beach", road: true, look: 1 })).toBe("sable");
    expect(groundUnder({ biome: "city", road: true, look: 2 })).toBe("paves");
    expect(groundUnder({ biome: "meadow" })).toBe("herbe");
    expect(groundUnder({ biome: "snow" })).toBe("neige");
    expect(groundUnder({ biome: "snow", ice: true })).toBe("glace");
  });

  it("le revêtement le long d'une route, rien loin d'elle", () => {
    const looks = new RoadLooks({
      roads: [
        [
          [0, 0],
          [1000, 0],
        ],
        [
          [0, 500],
          [1000, 500],
        ],
      ],
      roadSurfaces: [
        [
          [0, 1],
          [400, 1],
          [600, 3],
        ],
        null,
      ],
    });
    expect(looks.at(200, 10)).toBe(1);
    expect(looks.at(500, -10)).toBeCloseTo(2, 0);
    expect(looks.at(900, 20)).toBe(3);
    expect(looks.at(300, 200)).toBeNull();
    expect(looks.at(300, 500)).toBeNull();
  });
});
