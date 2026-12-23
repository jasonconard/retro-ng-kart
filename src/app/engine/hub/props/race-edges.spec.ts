import { describe, expect, it } from "vitest";
import { propModel, SPLIT_VARIANTS } from "../hub-props";
import { SOLID_PROPS } from "../island";
import { RACE_EDGE } from "./race-edges";

describe("les bords de piste de nuit", () => {
  it("ont une variante un maillage, bas ou minces, et n'arrêtent rien", () => {
    expect(SPLIT_VARIANTS["raceedge"]).toEqual(Object.values(RACE_EDGE.bits));
    expect(SOLID_PROPS["raceedge"]).toBeUndefined();
    const geometry = propModel("raceedge");
    const position = geometry?.getAttribute("position");
    const parts = geometry?.getAttribute("hubPart");
    const color = geometry?.getAttribute("color");
    for (const bit of Object.values(RACE_EDGE.bits)) {
      const mine = Array.from(
        { length: position?.count ?? 0 },
        (_, i) => i
      ).filter((i) => parts?.getX(i) === bit);
      expect(mine.length, `${bit}`).toBeGreaterThan(0);
      expect(mine.length / 3, `${bit}`).toBeLessThan(90);
      // (chacune a sa part allumée la nuit)
      expect(mine.some((i) => (color?.getX(i) ?? 0) > 1.5)).toBe(true);
      expect(
        Math.max(...mine.map((i) => position?.getZ(i) ?? 0))
      ).toBeLessThanOrEqual(10);
    }
  });
});
