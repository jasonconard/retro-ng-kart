import { describe, expect, it } from "vitest";
import { PlatformSet } from "../hub-platforms";
import { BERTHS, DOCKS, dockAt, ferryDecks, landing } from "./ferry";
import { PLOTS, plotBase } from "./plot";
import { shoreDistance } from "./plot-shape";

const BASE = plotBase({ region: 128, cell: 16 }, PLOTS[0]);

describe("la navette de l'archipel", () => {
  it("un ponton roulable du sable au large, au-dessus de l'eau", () => {
    const set = new PlatformSet([], ferryDecks());
    for (const [k, dock] of DOCKS.entries()) {
      const { line, half } = ferryDecks()[k];
      expect(line[0][2]).toBeLessThan(dock.h);
      for (let i = 0; i < line.length; i++) {
        const [x, y, h] = line[i];
        if (i > 0) {
          // (jamais une marche : 16 px d'un point à l'autre)
          expect(Math.abs(h - line[i - 1][2])).toBeLessThan(2);
        }
        for (const off of [-half + 2, 0, half - 2]) {
          expect(set.floor(x + off, y, h)?.h).toBeCloseTo(h, 0);
        }
      }
      expect(line.at(-1)[2]).toBeGreaterThan(5);
    }
  });

  it("relie la plage du sud à l'île construite, chaque ponton vers l'autre", () => {
    const [home, plot] = ferryDecks().map(({ line }) => line);
    expect(home.at(-1)[1]).toBeGreaterThan(home[0][1]);
    expect(plot.at(-1)[1]).toBeLessThan(plot[0][1]);
    expect(home.at(-1)[1]).toBeLessThan(plot.at(-1)[1]);
    const ashore = ([x, y]: readonly number[]) =>
      shoreDistance(x - BASE.x, y - BASE.y);
    expect(ashore(plot[0])).toBeGreaterThan(0);
    expect(ashore(plot.at(-1))).toBeLessThan(-150);
  });

  it("s'embarque du bout d'un ponton, pas de la plage ; débarque à terre", () => {
    for (const [k, { id }] of DOCKS.entries()) {
      const { line } = ferryDecks()[k];
      expect(dockAt(line.at(-2)[0], line.at(-2)[1])).toBe(id);
      const on = landing(id);
      expect(dockAt(on.x, on.y)).toBeNull();
    }
    const on = landing("plot");
    expect(shoreDistance(on.x - BASE.x, on.y - BASE.y)).toBeGreaterThan(20);
    expect(dockAt(DOCKS[0].x + 60, DOCKS[0].y + 200)).toBeNull();
  });

  it("amarre un bateau contre chaque ponton, sans mordre dessus", () => {
    for (const [k, { x }] of BERTHS.entries()) {
      const { half, rim } = ferryDecks()[k];
      expect(Math.abs(x - DOCKS[k].x)).toBeGreaterThan(half + rim + 18);
    }
  });
});
