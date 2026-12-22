import { describe, expect, it } from "vitest";
import races from "../../../../assets/hub/island1/races.json";
import { CITY_PASSERS, PASSER_GROUPS } from "./city-folk";
import { alongLoop } from "./village-folk";

/** Les lignes de course des deux quartiers (x, y à la suite) */
const LINES = ["city", "urban-tour"].map(
  (id) => (races.circuits.find((c) => c.id === id) as { line: number[] }).line
);

describe("les passants de la ville", () => {
  it("sont nombreux dans les deux quartiers", () => {
    const retro = CITY_PASSERS.filter((p) => p.path[0][1] < 13_600);
    expect(retro.length).toBeGreaterThan(40);
    expect(CITY_PASSERS.length - retro.length).toBeGreaterThan(40);
    for (const passer of CITY_PASSERS) {
      expect(PASSER_GROUPS[passer.group]).toBeDefined();
    }
  });

  it("restent sur les trottoirs, loin de la ligne de course", () => {
    const at = { x: 0, y: 0, rotation: 0 };
    for (const passer of CITY_PASSERS) {
      for (let d = 0; d < 1600; d += 20) {
        alongLoop(passer.path, d, at);
        let nearest = Infinity;
        for (const line of LINES) {
          for (let i = 0; i < line.length; i += 2) {
            nearest = Math.min(
              nearest,
              Math.hypot(line[i] - at.x, line[i + 1] - at.y)
            );
          }
        }
        expect(nearest).toBeGreaterThan(14);
      }
    }
  });
});
