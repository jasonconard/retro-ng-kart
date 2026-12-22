import {
  MASSIF_CELLS,
  MASSIF_CRYSTALS,
  MASSIF_LOW,
  MASSIF_STONES,
  MASSIF_TOP,
  MASSIF_X,
  MASSIF_Y,
} from "./hub-mine-massif.data";
import { farModelFrom, MINE, propModel } from "./hub-props";

/*
 * La montagne et la voûte de la Mine de cristaux (tools/hub/mine_massif.py)
 */
describe("the crystal mine's massif", () => {
  const numbers = (rows: readonly string[]) =>
    rows.map((row) => row.split(" ").map(Number));
  const top = numbers(MASSIF_TOP);
  const low = numbers(MASSIF_LOW);

  it("holds a full grid of points", () => {
    for (const rows of [MASSIF_X, MASSIF_Y, MASSIF_TOP, MASSIF_LOW]) {
      const grid = numbers(rows);
      expect(grid.length).toBe(MASSIF_CELLS + 1);
      expect(grid.every((row) => row.length === MASSIF_CELLS + 1)).toBe(true);
      expect(grid.flat().every((n) => Number.isFinite(n))).toBe(true);
    }
  });

  it("keeps the mountain over the vault, both uneven", () => {
    top.forEach((row, j) => {
      row.forEach((z, i) => expect(z).toBeGreaterThan(low[j][i]));
    });
    const spread = (rows: number[][]) =>
      Math.max(...rows.flat()) - Math.min(...rows.flat());
    expect(spread(top)).toBeGreaterThan(200);
    expect(spread(low)).toBeGreaterThan(100);
  });

  it("hangs its boulders and crystals inside the cave, over a kart's head", () => {
    for (const [x, y, z, size] of [...MASSIF_STONES, ...MASSIF_CRYSTALS]) {
      expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(600);
      expect(z - size).toBeGreaterThan(50);
    }
  });

  it("stays light, the vault seen from the whole cave", () => {
    for (const bit of [MINE.bits.summit, MINE.bits.vault]) {
      const model = propModel("mineprop", false, bit);
      const triangles = (model?.getAttribute("position").count ?? 0) / 3;
      expect(triangles).toBeGreaterThan(1000);
      expect(triangles).toBeLessThan(9000);
    }
    // (from a corner of the cave, or its portal, to its middle)
    expect(farModelFrom("mineprop")).toBeGreaterThan(1000);
  });
});
