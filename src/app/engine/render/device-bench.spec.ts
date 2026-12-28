import { describe, expect, it } from "vitest";
import { DeviceKind, adviseProfile } from "./bench-advice";
import { measure } from "./device-bench";

/** Un appareil simulé : tant de ms par image, le temps qui passe avec lui */
function device(each: (batch: number) => number) {
  let clock = 0;
  let batches = 0;
  return {
    now: () => clock,
    draw: async (frames: number) => {
      clock += frames * each(batches++);
    },
    batches: () => batches,
  };
}

describe("le test de performances", () => {
  it.each([0.4, 4, 40, 300])("mesure une image de %s ms", async (each) => {
    const one = device(() => each);
    expect(await measure(one, one.now)).toBeCloseTo(each);
    // (moins de deux secondes, même sur un appareil très lent)
    expect(one.now()).toBeLessThan(2000);
  });

  it("ne compte pas un à-coup, ni la chauffe", async () => {
    const one = device((batch) => (batch < 3 || batch % 4 === 0 ? 20 : 5));
    expect(await measure(one, one.now)).toBeCloseTo(5);
  });

  it("conseille plus léger à mesure que l'image coûte", () => {
    const from = (kind: DeviceKind) =>
      [1, 4, 8, 15, 60].map((ms) => adviseProfile(kind, ms));
    expect(from("desktop")).toEqual([
      "ultra",
      "quality",
      "auto",
      "balanced",
      "eco",
    ]);
    expect(from("tablet")).toEqual(["quality", "auto", "auto", "auto", "eco"]);
    expect(from("phone")).toEqual([
      "balanced",
      "balanced",
      "auto",
      "auto",
      "eco",
    ]);
  });

  it("sans mesure, garde le profil habituel", () => {
    expect(adviseProfile("phone", null)).toBe("auto");
  });
});
