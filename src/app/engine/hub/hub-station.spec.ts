import { describe, expect, it } from "vitest";
import info from "../../../assets/hub/island1/island.json";
import { PAD_LENGTH, PAD_WIDTH } from "./hub-boost";
import { SOLAR_HALF, solarPanels } from "./hub-station";

const station = info.station;
const deck = info.decks.find((d) => d.id === "station-circuit")!;
const line = deck.line as number[][];
const [x0, y0] = station.box;

describe("la Station orbitale : son décor et ses planches", () => {
  it("garde ses panneaux solaires hors de la route", () => {
    for (const [u, v] of solarPanels()) {
      for (const [x, y] of line) {
        const dx = Math.abs(x - x0 - u) - SOLAR_HALF[0];
        const dy = Math.abs(y - y0 - v) - SOLAR_HALF[1];
        const room = Math.hypot(Math.max(0, dx), Math.max(0, dy));
        // (le bord du muret, et de quoi passer)
        expect(room, `panneau (${u}, ${v})`).toBeGreaterThan(
          deck.half + deck.rim + 20
        );
      }
    }
  });

  it("pose ses planches à plat sur la route, la moitié au plus", () => {
    const [px0, py0, px1, py1] = station.plaza;
    expect(station.boosts.length).toBe(3);
    for (const [x, y, , back, front] of station.boosts) {
      expect(Math.abs(front - back)).toBeLessThan(PAD_LENGTH * 0.3);
      if (x > px0 && x < px1 && y > py0 && y < py1) {
        expect(back).toBe(station.z);
        continue;
      }
      const near = Math.min(
        ...line.map(([lx, ly]) => Math.hypot(lx - x, ly - y))
      );
      expect(near + PAD_WIDTH / 2).toBeLessThanOrEqual(deck.half);
      expect(PAD_WIDTH).toBeLessThanOrEqual(deck.half);
    }
  });
});
