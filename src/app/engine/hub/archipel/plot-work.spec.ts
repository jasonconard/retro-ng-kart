import { describe, expect, it } from "vitest";
import { PlatformSet } from "../hub-platforms";
import { BuiltDecks } from "./built-decks";
import { newDecor } from "./decor";
import { PLOT_DOCKS, pier } from "./ferry";
import { BARE } from "./land";
import { PlotWork } from "./plot-work";

describe("ce qui reste à refaire sur une île construite", () => {
  it("rien tant qu'elle n'est pas à soi", () => {
    const work = new PlotWork(0);
    work.setLand(BARE, false);
    expect(work.waiting(false)).toBe(false);
    work.open = true;
    expect(work.waiting(false)).toBe(true);
  });

  it("son image de loin attend la fin de la construction", () => {
    const work = new PlotWork(0);
    work.open = true;
    work.far = true;
    expect(work.waiting(true)).toBe(false);
    expect(work.waiting(false)).toBe(true);
  });

  it("les mêmes décors redonnés ne refont rien de plus que la piste", () => {
    const work = new PlotWork(0);
    const decor = [newDecor("house", 0, 0, 1)];
    work.setDecor(decor, null);
    expect([work.planted, work.far]).toEqual([true, true]);
    work.planted = work.far = work.rest = false;
    work.setDecor([...decor], null);
    expect([work.planted, work.far]).toEqual([false, false]);
  });
});

describe("les tabliers des îles construites", () => {
  it("chaque île a les siens, refaits sans toucher aux autres", () => {
    const built = new BuiltDecks();
    const decks = PLOT_DOCKS.slice(0, 3).map((dock) => [pier(dock)]);
    built.lay(2, decks[2]);
    built.lay(0, decks[0]);
    const end = (k: number) => decks[k][0].line[7];
    const under = (k: number) =>
      built.floor(end(k)[0], end(k)[1], end(k)[2])?.h ?? null;
    expect(under(0)).toBeCloseTo(end(0)[2], 1);
    expect(under(1)).toBeNull();
    expect(under(2)).toBeCloseTo(end(2)[2], 1);
    built.lay(0, []);
    expect(under(0)).toBeNull();
    expect(under(2)).toBeCloseTo(end(2)[2], 1);
    // (au-dessus de la tête : comme un seul jeu)
    const alone = new PlatformSet([], decks[2]);
    const [x, y] = end(2);
    expect(built.over(x, y, -20)).toBe(alone.over(x, y, -20));
  });
});
