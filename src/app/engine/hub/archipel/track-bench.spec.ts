import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Difficulty } from "../../models/rules";
import { BARE, landOf } from "./land";
import { Piece } from "./pieces";
import { plotBase } from "./plot";
import { Shape, ShapeKind, newShape } from "./shapes";
import {
  BenchIsland,
  PLOT,
  bench,
  benchIsland,
  why,
} from "./testing/track-bench";
import { eight, ring, round, twisty } from "./testing/tracks";

/**
 * Sept adversaires sur des pistes construites, posées sur leur vraie île (sa région
 * fabriquée, le sol à étages du jeu) : tous rentrent, presque jamais ramenés. Les
 * pièces spéciales ont leur propre banc (track-bench-special.spec.ts).
 */

/** Le sol de l'île essayée */
let land = landOf(BARE);

describe("les adversaires sur une piste construite", () => {
  let on: BenchIsland;

  beforeAll(async () => {
    on = await benchIsland(() => land);
  }, 60_000);

  afterEach(() => {
    vi.useRealTimers();
  });

  it("pose l'île dans la mer, plate sous la piste", () => {
    const { island } = on;
    const base = plotBase(island.info, PLOT);
    expect(island.heightAt(base.x, base.y)).toBeCloseTo(base.h, 3);
    expect(island.heightAt(base.x + 700, base.y)).toBeCloseTo(base.h, 3);
    expect(island.isWater(base.x, base.y)).toBe(false);
    expect(island.isWater(base.x + 1000, base.y)).toBe(true);
    expect(island.ground(base.x, base.y)).toBeGreaterThan(0.5);
  });

  for (const [name, pieces] of [
    ["l'ovale", ring()],
    ["le huit", eight()],
    ["le rond", round()],
    ["la retorse", twisty()],
  ] as [string, Piece[]][]) {
    for (const cc of [Difficulty.cc100, Difficulty.cc200]) {
      it(`${name}, ${Difficulty[cc]} : tous rentrent`, () => {
        const result = bench(on, pieces, cc);
        expect(result.home, why(result)).toBe(7);
        expect(result.carried.length).toBeLessThanOrEqual(2);
      }, 60_000);
    }
  }

  it("sur une île de montagnes, de lacs et de rivières, tous rentrent aussi", () => {
    const { island } = on;
    const pieces = eight();
    const shape = (
      kind: ShapeKind,
      at: [number, number],
      more: Partial<Shape>
    ): Shape => ({ ...newShape(kind, ...at, 1), ...more });
    land = landOf({
      ...BARE,
      pieces,
      shapes: [
        shape("mountain", [0, 0], { size: 900, height: 300 }),
        shape("volcano", [500, 400], {}),
        shape("lake", [-300, 200], { size: 500 }),
        shape("river", [200, -200], { dir: 40, size: 1200 }),
        shape("cove", [890, 0], {}),
      ],
    });
    expect(island.refreshLocalRegion(PLOT.rx, PLOT.ry)).toBe(true);
    const base = plotBase(island.info, PLOT);
    // (la région est à neuf : le relief se voit, et la piste passe au-dessus)
    let [top, wet] = [0, 0];
    for (let x = -900; x < 900; x += 40) {
      for (let y = -900; y < 900; y += 40) {
        top = Math.max(top, island.heightAt(base.x + x, base.y + y));
        wet += island.isWater(base.x + x, base.y + y) ? 1 : 0;
      }
    }
    expect(top).toBeGreaterThan(80);
    expect(wet).toBeGreaterThan(80);
    const result = bench(on, pieces, Difficulty.cc100);
    expect(result.home, why(result)).toBe(7);
    expect(result.carried.length).toBeLessThanOrEqual(2);
    land = landOf(BARE);
    island.refreshLocalRegion(PLOT.rx, PLOT.ry);
  }, 60_000);
});
