import { describe, expect, it } from "vitest";
import { PlatformSet } from "../hub-platforms";
import {
  DOCKS,
  HOME,
  HOME_DOCK,
  PLOT_DOCKS,
  berthOf,
  dockAt,
  ferryDecks,
  landing,
  pier,
} from "./ferry";
import { PLOTS, plotBase, plotMiddle, plotNear } from "./plot";
import { shoreDistance } from "./plot-shape";

const BASE = plotBase(PLOTS[0]);
const ALL = PLOTS.length;
const DECKS = DOCKS.map((dock) => pier(dock));

describe("la navette de l'archipel", () => {
  it("un ponton roulable du sable au large, au-dessus de l'eau", () => {
    const set = new PlatformSet([], DECKS);
    for (const [k, dock] of DOCKS.entries()) {
      const { line, half } = DECKS[k];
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

  it("ne pose au chargement que le ponton de la grande île", () => {
    expect(ferryDecks()).toEqual([pier(HOME_DOCK)]);
  });

  it("relie la plage du sud à l'île construite, chaque ponton vers l'autre", () => {
    const [home, plot] = DECKS.map(({ line }) => line);
    expect(home.at(-1)[1]).toBeGreaterThan(home[0][1]);
    expect(plot.at(-1)[1]).toBeLessThan(plot[0][1]);
    expect(home.at(-1)[1]).toBeLessThan(plot.at(-1)[1]);
    const ashore = ([x, y]: readonly number[]) =>
      shoreDistance(0, x - BASE.x, y - BASE.y);
    expect(ashore(plot[0])).toBeGreaterThan(0);
    expect(ashore(plot.at(-1))).toBeLessThan(-150);
  });

  it("laisse de l'eau entre le ponton d'une île et l'île d'en face", () => {
    for (const [k, dock] of PLOT_DOCKS.entries()) {
      const middle = plotMiddle(k);
      const [x, y] = DECKS[k + 1].line.at(-1);
      expect(shoreDistance(k, x - middle.x, y - middle.y)).toBeLessThan(-80);
      for (const other of PLOTS.keys()) {
        if (other !== k) {
          const away = plotMiddle(other);
          expect(shoreDistance(other, x - away.x, y - away.y)).toBeLessThan(
            -80
          );
        }
      }
      expect(dock.id).toBe(PLOTS[k].id);
    }
    // (l'île du prélude juste au nord de la troisième : un ponton court)
    expect(PLOT_DOCKS.map(({ segments }) => segments)).toEqual([
      15, 15, 8, 15, 15,
    ]);
    expect(DECKS[3].line.at(-1)[1]).toBeGreaterThan(22_640 + 100);
  });

  it("s'embarque du bout d'un ponton, pas de la plage ; débarque à terre", () => {
    for (const [k, { id }] of DOCKS.entries()) {
      const { line } = DECKS[k];
      expect(dockAt(line.at(-2)[0], line.at(-2)[1], ALL)).toBe(id);
      const on = landing(id);
      expect(dockAt(on.x, on.y, ALL)).toBeNull();
    }
    const on = landing(PLOTS[0].id);
    expect(shoreDistance(0, on.x - BASE.x, on.y - BASE.y)).toBeGreaterThan(20);
    expect(dockAt(HOME_DOCK.x + 60, HOME_DOCK.y + 200, ALL)).toBeNull();
  });

  it("ne connaît que les pontons des îles à soi", () => {
    const end = (k: number) => DECKS[k].line.at(-2);
    expect(dockAt(end(0)[0], end(0)[1], 1)).toBe(HOME);
    expect(dockAt(end(1)[0], end(1)[1], 1)).toBe(PLOTS[0].id);
    expect(dockAt(end(3)[0], end(3)[1], 2)).toBeNull();
    expect(dockAt(end(3)[0], end(3)[1], 3)).toBe(PLOTS[2].id);
  });

  it("sait sur quelle île on est, ponton compris", () => {
    for (const k of PLOTS.keys()) {
      const { x, y } = plotMiddle(k);
      expect(plotNear(x, y, ALL, 0)).toBe(k);
      expect(plotNear(x, y, k, 0)).toBe(-1);
      const [px, py] = DECKS[k + 1].line.at(-1);
      expect(plotNear(px, py, ALL, 240)).toBe(k);
    }
    expect(plotNear(HOME_DOCK.x, HOME_DOCK.y, ALL, 240)).toBe(-1);
  });

  it("amarre un bateau contre chaque ponton, sans mordre dessus", () => {
    for (const [k, dock] of DOCKS.entries()) {
      const { half, rim } = DECKS[k];
      const { x } = berthOf(dock);
      expect(Math.abs(x - dock.x)).toBeGreaterThan(half + rim + 18);
    }
  });
});
