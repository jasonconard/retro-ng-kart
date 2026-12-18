import {
  AMBIENCE_VOLUME,
  AmbienceMix,
  ambienceTargets,
  circuitAmbience,
  thunderFor,
} from "./ambience";

const calm = { rain: 0, drizzle: 0, wind: 0.2, snow: 0, sand: 0 };

describe("ambience", () => {
  it("the ground's loop, the crickets in place of the forest's at night", () => {
    expect([
      ...ambienceTargets({ biome: "beach", night: 0, cave: false }),
    ]).toEqual([["waves", 1]]);
    const dusk = ambienceTargets({ biome: "forest", night: 0.5, cave: false });
    expect(dusk.get("forest")).toBeCloseTo(0.5);
    expect(dusk.get("night")).toBeCloseTo(0.5);
    // (the jungle keeps its own at night)
    const jungle = ambienceTargets({ biome: "jungle", night: 1, cave: false });
    expect([...jungle.keys()]).toEqual(["jungle"]);
  });

  it("the weather over it, as strong as it is; nothing for a calm air", () => {
    const calmDay = ambienceTargets({
      biome: "meadow",
      night: 0,
      cave: false,
      weather: calm,
    });
    expect([...calmDay.keys()]).toEqual(["wind"]);
    const storm = ambienceTargets({
      biome: "beach",
      night: 0,
      cave: false,
      weather: { ...calm, rain: 0.8, wind: 0.9 },
    });
    expect(storm.get("rain")).toBeCloseTo(0.8);
    expect(storm.get("wind")).toBeGreaterThan(0.8);
    expect(storm.get("waves")).toBe(1);
  });

  it("in a cave: the cave only, no weather", () => {
    const cave = ambienceTargets({
      biome: "forest",
      night: 0,
      cave: true,
      weather: { ...calm, rain: 1 },
    });
    expect([...cave.keys()]).toEqual(["cave"]);
  });

  it("crossfades from a ground to the next", () => {
    const mix = new AmbienceMix(1);
    mix.step(new Map([["waves", 1]]), 10);
    expect(mix.volumes.get("waves")).toBe(1);
    mix.step(new Map([["forest", 1]]), 0.5);
    expect(mix.volumes.get("waves")).toBeCloseTo(0.5);
    expect(mix.volumes.get("forest")).toBeCloseTo(0.5);
    mix.step(new Map([["forest", 1]]), 10);
    expect(mix.volumes.has("waves")).toBe(false);
    expect(mix.heard().get("forest")?.volume).toBeCloseTo(AMBIENCE_VOLUME);
  });

  it("a thunder: near more often in a strong storm, later the farther", () => {
    const near = thunderFor(1, () => 0.99);
    expect(near.kind).toBe("near");
    const far = thunderFor(0, () => 0.1);
    expect(far.kind).toBe("far");
    expect(far.delay).toBeGreaterThan(near.delay);
  });

  it("a circuit's loops and its weather; none indoors", () => {
    expect([...circuitAmbience("volcano-jungle", null).keys()]).toEqual([
      "lava",
      "jungle",
    ]);
    expect([...circuitAmbience("city", "rain").keys()]).toEqual([
      "wind",
      "rain",
    ]);
    expect(circuitAmbience("orbital-station", null).size).toBe(0);
  });
});
