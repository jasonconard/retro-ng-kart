import { describe, expect, it } from "vitest";
import { FarFacets } from "./hub-far";

describe("le relief lointain", () => {
  it("chaque facette porte son milieu sur ses trois sommets (le trou autour de la caméra)", () => {
    const facets = new FarFacets();
    facets.add(
      [
        [0, 0, 5],
        [30, 0, 9],
        [30, 60, 1],
      ],
      [10, 20, 30]
    );
    facets.add(
      [
        [300, -90, 0],
        [330, -90, 0],
        [330, -60, 0],
      ],
      [10, 20, 30]
    );
    const centres = facets.geometry().getAttribute("hubCentre");
    expect(centres.itemSize).toBe(2);
    expect([...centres.array]).toEqual([
      20, 20, 20, 20, 20, 20, 320, -80, 320, -80, 320, -80,
    ]);
  });
});
