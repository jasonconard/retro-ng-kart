import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { applyAiActions } from "../../ai/testing/ai-bench";
import { MoveAction } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { BARE, landOf } from "./land";
import { Piece } from "./pieces";
import {
  BenchIsland,
  bench,
  benchGame,
  benchIsland,
  why,
} from "./testing/track-bench";
import { at, forked, lay, loops, ring, trapped, walls } from "./testing/tracks";
import { loopOf } from "./track";
import { trackRace } from "./track-race";

/**
 * Sept adversaires sur les pièces spéciales : tous rentrent, presque jamais ramenés.
 * (Une boucle prise à l'envers donne la même course : track-extras.spec.ts.)
 */
describe("les adversaires sur les pièces spéciales", () => {
  let on: BenchIsland;

  beforeAll(async () => {
    const land = landOf(BARE);
    on = await benchIsland(() => land);
  }, 240_000);

  afterEach(() => {
    vi.useRealTimers();
  });

  for (const [name, pieces, ccs] of [
    ["les loopings", loops(), [Difficulty.cc100, Difficulty.cc200]],
    [
      "les parois et les tremplins",
      walls(),
      [Difficulty.cc100, Difficulty.cc200],
    ],
    ["les pièges", trapped(), [Difficulty.cc100, Difficulty.cc200]],
    ["le raccourci", forked(), [Difficulty.cc100]],
    ["le raccourci en hauteur", forked(1), [Difficulty.cc200]],
  ] as [string, Piece[], Difficulty[]][]) {
    for (const cc of ccs) {
      it(`${name}, ${Difficulty[cc]} : tous rentrent`, () => {
        const result = bench(on, pieces, cc);
        expect(result.home, why(result)).toBe(7);
        expect(result.carried.length, why(result)).toBeLessThanOrEqual(2);
        // (ils prennent les plaques, et contournent les pièges)
        const pads = pieces.filter(({ kind }) => kind === "boost").length;
        expect(result.boosts).toBeGreaterThanOrEqual(pads * 7 * 2);
        expect(result.hits).toBeLessThanOrEqual(3);
        // (à une fourche, à peu près un sur deux prend le raccourci)
        const forks = pieces.some(({ kind }) => kind === "fork");
        expect(result.cuts).toBeGreaterThanOrEqual(forks ? 7 : 0);
        expect(result.cuts).toBeLessThanOrEqual(forks ? 14 : 0);
      }, 240_000);
    }
  }

  it("un tremplin : un saut lancé, franchi même au ralenti", () => {
    const pieces = lay(at(0, -256), [
      ["straight"],
      ["ramp"],
      ["straight"],
      ["straight"],
    ]);
    const jump = (difficulty: Difficulty, from: number) => {
      const { racerService, terrain, base } = benchGame(on, pieces);
      const { checkpoints, racingLine } = trackRace(
        "a",
        "a",
        loopOf(ring()),
        base
      );
      racerService.course = { checkpoints, racingLine };
      const kart = gridRacer(
        checkpoints,
        difficulty,
        on.drivers[0],
        { x: base.x, y: base.y + from },
        0,
        {}
      );
      terrain.attend(base.h + 3);
      racerService.resetHeight(kart);
      let top = 0;
      for (let k = 0; k < 900 && kart.y < base.y + 500; k++) {
        vi.advanceTimersByTime(1000 / 60);
        terrain.attend(kart.h);
        applyAiActions(racerService, kart, { [MoveAction.go_forward]: true });
        racerService.updateHeight(kart);
        if (kart.airborne) {
          top = Math.max(top, kart.h - terrain.heightAt(kart.x, kart.y));
        }
      }
      return { through: kart.y - base.y >= 500, top };
    };
    // (au pied de la rampe, dans la cylindrée la plus lente)
    expect(jump(Difficulty.cc50, 10).through).toBe(true);
    const fast = jump(Difficulty.cc200, -240);
    expect(fast.through).toBe(true);
    expect(fast.top).toBeGreaterThan(20);
  }, 240_000);
});
