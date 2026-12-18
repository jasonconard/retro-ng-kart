import {
  ANIMAL_CALLS,
  AnimalCalls,
  TREANT_STEP,
  TreantSteps,
  WOOD_CRACK,
  heardAt,
  waterfallReach,
  treantStepSounds,
} from "./animal-sounds";
import { CARNET_FAUNA_PROPS } from "./carnet/carnet-catalog";
import { treantStride } from "./hub-wildlife";

describe("animal sounds", () => {
  it("every species called is one of the notebook's", () => {
    const species = new Set(
      Object.values(CARNET_FAUNA_PROPS).flatMap((f) => f.species)
    );
    for (const id of Object.keys(ANIMAL_CALLS)) {
      expect(species.has(id)).toBe(true);
    }
  });

  it("a call only now and then, its animal's, louder the nearer", () => {
    const calls = new AnimalCalls(() => 0);
    const cow = { species: "vache-brune", at: { x: 10, y: 0 } };
    // (the first one 20 s on)
    expect(calls.update(0, [cow], 0, 0)).toBeNull();
    const near = calls.update(20, [cow], 0, 0);
    expect(near?.url).toBe(ANIMAL_CALLS["vache-brune"].url);
    expect(calls.update(25, [cow], 0, 0)).toBeNull();
    const far = calls.update(40, [{ ...cow, at: { x: 150, y: 0 } }], 0, 0);
    expect(far!.volume).toBeLessThan(near!.volume);
  });

  it("none in reach or none that calls: tried again soon", () => {
    const calls = new AnimalCalls(() => 0);
    calls.update(0, [], 0, 0);
    expect(
      calls.update(20, [{ species: "papillon", at: { x: 1, y: 0 } }], 0, 0)
    ).toBeNull();
    expect(
      calls.update(23, [{ species: "renard", at: { x: 1, y: 0 } }], 0, 0)?.url
    ).toBe(ANIMAL_CALLS["renard"].url);
  });

  it("a treant's step each time a foot comes down while it walks", () => {
    const steps = new TreantSteps();
    let count = 0;
    let t = 0;
    for (; t < 40; t += 1 / 30) {
      const s = treantStride(0.3, t);
      if (steps.step("a", s.phase, s.moving)) {
        count++;
      }
    }
    expect(count).toBeGreaterThan(5);
    // (heard: its thud and a wood creak, quieter; nothing far away)
    const sounds = treantStepSounds(20, () => 0.5);
    expect(sounds.map((s) => s.url)).toEqual([TREANT_STEP, WOOD_CRACK]);
    expect(sounds[1].volume).toBeLessThan(sounds[0].volume);
    expect(treantStepSounds(1000)).toEqual([]);
  });

  it("heard less with the distance", () => {
    expect(heardAt(0, 100)).toBe(1);
    expect(heardAt(50, 100)).toBeCloseTo(0.25);
    expect(heardAt(150, 100)).toBe(0);
  });
});

describe("waterfalls", () => {
  it("a high fall heard farther than a low one", () => {
    expect(waterfallReach(3.85 * 1.5)).toBeGreaterThan(
      waterfallReach(0.5 * 1.5)
    );
    expect(waterfallReach(100)).toBe(500);
  });
});
