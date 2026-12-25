import { computed, signal } from "@angular/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Decor, decorFault, newDecor } from "./decor";
import { decorInfo } from "./decor-catalog";
import { DecorHost, DecorTools, DecorView, SOW_COUNT } from "./decor-tools";
import { BARE, landOf } from "./land";
import type { Paint } from "./paint";
import { ring } from "./testing/tracks";

/** Un pointeur à la verticale de ce point : le même à toute hauteur */
const over = (x: number, y: number) => () => ({ x, y });

describe("les outils du décor", () => {
  const save = signal<{ decor: readonly Decor[] }>({ decor: [] });
  const land = landOf(BARE);
  let steps: (readonly Decor[])[];
  let tools: DecorTools;
  let pieces: ReturnType<typeof ring>;
  const view = {
    holdDecor: vi.fn<DecorView["holdDecor"]>(),
    chooseDecor: vi.fn<DecorView["chooseDecor"]>(),
    brushAt: vi.fn<DecorView["brushAt"]>(),
  };
  const show = vi.fn<DecorHost["show"]>();

  beforeEach(() => {
    vi.clearAllMocks();
    save.set({ decor: [] });
    steps = [];
    pieces = [];
    tools = new DecorTools({
      save,
      ground: () => ({ land, pieces }),
      view: () => view,
      show,
      apply: (decor) => {
        save.set({ decor });
        steps.push(decor);
        tools.restored();
      },
      known: computed(() => new Set<Paint>(["meadow", "beach", "sakura"])),
    });
    tools.show(true);
  });

  it("montre le décor sous le pointeur et le pose, autant qu'on veut", () => {
    expect(tools.take("sakura")).toBe(true);
    tools.point(over(100, 60));
    expect(tools.held()).toMatchObject({ kind: "sakura", x: 100, y: 60 });
    expect(show).toHaveBeenLastCalledWith([], tools.held());
    expect(tools.use(over(100, 60))).toBe(true);
    expect(tools.use(over(200, 60))).toBe(true);
    expect(steps).toHaveLength(2);
    expect(tools.decor().map(({ id }) => id)).toEqual([1, 2]);
    expect(tools.room()).toBe(2 * decorInfo("sakura").room);
  });

  it("garde fermés les décors d'un biome pas encore découvert", () => {
    expect(tools.open("oak")).toBe(true);
    expect(tools.open("cactus")).toBe(false);
    expect(tools.take("cactus")).toBe(false);
    expect(tools.kind()).toBe("oak");
  });

  it("refuse la piste et la mer, et dit pourquoi", () => {
    pieces = ring();
    const [{ x, y }] = pieces;
    expect(tools.use(over(x, y))).toBe(false);
    expect(tools.fault()).toBe("track");
    expect(view.holdDecor).toHaveBeenLastCalledWith(expect.anything(), true);
    expect(tools.use(over(0, 1000))).toBe(false);
    expect(tools.fault()).toBe("water");
    expect(steps).toHaveLength(0);
  });

  it("sur un décor déjà là, le choisit au lieu d'en poser un", () => {
    const oak = newDecor("oak", 0, 0, 5);
    save.set({ decor: [oak] });
    tools.point(over(0, 0));
    expect(tools.held()).toBeNull();
    expect(tools.use(over(0, 0))).toBe(false);
    expect(tools.tool()).toBe("pick");
    expect(tools.chosen()).toBe(oak);
  });

  it("déplace un décor en un seul geste ; mal placé, il revient", () => {
    pieces = ring();
    const free = { x: 40, y: 0 };
    const oak = newDecor("oak", free.x, free.y, 5);
    expect(decorFault(oak, [], { land, pieces })).toBeNull();
    save.set({ decor: [oak] });
    tools.setTool("pick");
    expect(tools.grab(over(500, 500))).toBe(false);
    expect(tools.grab(over(free.x, free.y))).toBe(true);
    tools.pull(over(free.x + 30, free.y + 10));
    tools.pull(over(free.x + 40, free.y + 10));
    expect(tools.chosen()).toMatchObject({ x: 80, y: 10 });
    expect(steps).toHaveLength(0);
    tools.release();
    expect(steps).toHaveLength(1);
    expect(tools.chosen()).toMatchObject({ id: 5, x: 80, y: 10 });
    tools.grab(over(80, 10));
    tools.pull(over(pieces[0].x, pieces[0].y));
    expect(tools.fault()).toBe("track");
    tools.release();
    expect(steps).toHaveLength(1);
    expect(tools.chosen()).toMatchObject({ x: 80, y: 10 });
    expect(show).toHaveBeenLastCalledWith(tools.decor(), null);
  });

  it("règle le décor choisi, une étape par geste, aucune à sa borne", () => {
    save.set({ decor: [newDecor("oak", 0, 0, 5)] });
    tools.setTool("pick");
    tools.use(over(0, 0));
    tools.tune({ scale: 1.2 });
    tools.tune({ scale: 1.3 });
    tools.release();
    expect(steps).toHaveLength(1);
    expect(tools.chosen()?.scale).toBe(1.3);
    tools.turn();
    expect(tools.chosen()?.dir).toBe(15);
    expect(steps).toHaveLength(2);
    tools.tune({ scale: 99 });
    tools.release();
    tools.grow(1);
    expect(steps).toHaveLength(3);
    expect(tools.chosen()?.scale).toBe(decorInfo("oak").scale[1]);
    tools.removeChosen();
    expect(tools.decor()).toHaveLength(0);
    expect(tools.chosen()).toBeNull();
  });

  it("règle le prochain décor tant qu'aucun n'est choisi", () => {
    tools.tune({ scale: 1.4 });
    tools.turn();
    tools.release();
    expect(steps).toHaveLength(0);
    tools.use(over(0, 0));
    expect(tools.decor()[0]).toMatchObject({ scale: 1.4, dir: 15 });
  });

  it("sème d'un toucher, ou le long d'un trait annulé d'un coup", () => {
    tools.setTool("sow");
    tools.setCount(6);
    expect(tools.use(over(-200, 0))).toBe(true);
    expect(steps).toHaveLength(1);
    expect(tools.decor().length).toBeGreaterThan(3);
    const before = tools.decor().length;
    expect(tools.grab(over(200, -200))).toBe(true);
    for (let y = -200; y <= 300; y += 20) {
      tools.pull(over(200, y));
    }
    expect(steps).toHaveLength(1);
    tools.release();
    expect(steps).toHaveLength(2);
    expect(tools.decor().length).toBeGreaterThan(before + 8);
    const ids = tools.decor().map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    tools.setCount(1000);
    expect(tools.count()).toBe(SOW_COUNT[1]);
  });

  it("dit pourquoi rien n'a poussé", () => {
    tools.setTool("sow");
    tools.setCount(2);
    expect(tools.use(over(0, 1010))).toBe(false);
    expect(tools.fault()).toBe("water");
    expect(steps).toHaveLength(0);
  });

  it("efface en glissant, en un seul geste ; à côté, laisse la vue", () => {
    const row = [0, 100, 200].map((x, k) => newDecor("oak", x, 0, k + 1));
    save.set({ decor: row });
    tools.setTool("erase");
    tools.point(over(0, 0));
    expect(view.holdDecor).toHaveBeenLastCalledWith(expect.anything(), true);
    expect(tools.grab(over(50, 200))).toBe(false);
    expect(tools.grab(over(0, 0))).toBe(true);
    tools.pull(over(100, 0));
    tools.release();
    expect(steps).toHaveLength(1);
    expect(tools.decor()).toEqual([row[2]]);
    expect(tools.use(over(200, 0))).toBe(true);
    expect(tools.decor()).toHaveLength(0);
  });
});
