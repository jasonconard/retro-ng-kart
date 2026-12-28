import { HALL_ROOF, MINE_AT, roofUnder } from "./flight-roofs";
import { FLIGHT_CEILING } from "./flight";

describe("le vol au-dessus des halles", () => {
  it("la montagne de la mine : au-dessus de ses pics, sous le plafond du ciel", () => {
    for (let k = -600; k <= 600; k += 50) {
      const roof = roofUnder(MINE_AT.x + k, MINE_AT.y - k, 8);
      expect(roof).toBeGreaterThan(300);
      expect(roof).toBeLessThan(FLIGHT_CEILING - 40);
    }
  });

  it("les autres : un toit plat", () => {
    expect(roofUnder(10_500, 18_000, 40)).toBe(40 + HALL_ROOF);
  });
});
