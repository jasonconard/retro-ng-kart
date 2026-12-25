import { computed, signal } from "@angular/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BARE, landOf } from "./land";
import { LandSave, LandTools, LandView, groundPoint } from "./land-tools";
import { PAINTS, Paint, gridAt, isEmpty, paintIndex } from "./paint";
import { LEVEL_HEIGHT } from "./pieces";
import { newShape } from "./shapes";

/** Un pointeur à la verticale de ce point : le même à toute hauteur */
const over = (x: number, y: number) => () => ({ x, y });

describe("les outils du terrain", () => {
  const save = signal<LandSave>({ shapes: [], soft: null, paint: null });
  let steps: LandSave[];
  let tools: LandTools;
  let known: Paint[];
  const view = {
    holdShape: vi.fn<LandView["holdShape"]>(),
    chooseShape: vi.fn<LandView["chooseShape"]>(),
    brushAt: vi.fn<LandView["brushAt"]>(),
    showLevels: vi.fn<LandView["showLevels"]>(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    save.set({ shapes: [], soft: null, paint: null });
    steps = [];
    known = ["meadow", "beach", "snow"];
    tools = new LandTools({
      save,
      coast: () => 0,
      land: () => landOf({ ...BARE, ...save() }),
      view: () => view,
      preview: (change) => save.update((one) => ({ ...one, ...change })),
      apply: (change) => {
        save.update((one) => ({ ...one, ...change }));
        steps.push(save());
      },
      known: computed(() => new Set(known)),
    });
    tools.show("relief");
  });

  it("pose une forme, aussitôt choisie, réglée d'un seul coup annulable", () => {
    tools.take("plateau");
    tools.point(over(100, 60));
    expect(tools.held()).toMatchObject({ kind: "plateau", x: 100, y: 60 });
    expect(tools.use(over(100, 60))).toBe(true);
    expect(tools.reliefTool()).toBe("pick");
    expect(tools.chosen()).toMatchObject({ kind: "plateau", id: 1 });
    tools.tune({ height: 60 });
    tools.tune({ height: 90 });
    expect(tools.chosen()?.height).toBe(90);
    expect(steps).toHaveLength(1);
    tools.release();
    expect(steps).toHaveLength(2);
    expect(tools.chosen()?.height).toBe(90);
    tools.release();
    expect(steps).toHaveLength(2);
    // (à sa borne : plus rien à annuler)
    tools.tune({ height: 1e6 });
    tools.release();
    expect(steps).toHaveLength(3);
    tools.lift(1);
    tools.tune({ height: 1e6 });
    tools.release();
    expect(steps).toHaveLength(3);
  });

  it("règle la prochaine forme tant qu'aucune n'est choisie", () => {
    tools.take("hill");
    tools.tune({ size: 600, dir: 45 });
    tools.release();
    expect(steps).toHaveLength(0);
    tools.use(over(-200, 300));
    expect(save().shapes[0]).toMatchObject({ size: 600, dir: 45 });
  });

  it("déplace la forme sous le doigt, jamais en mer ; ailleurs, laisse la vue", () => {
    save.set({ shapes: [newShape("hill", 0, 0, 7)], soft: null, paint: null });
    tools.setReliefTool("pick");
    expect(tools.grab(over(600, 0))).toBe(false);
    expect(tools.grab(over(40, 20))).toBe(true);
    tools.pull(over(240, 20));
    expect(tools.chosen()).toMatchObject({ id: 7, x: 200, y: 0 });
    tools.pull(over(1500, 20));
    expect(tools.fault()).toBe("sea");
    tools.release();
    expect(steps).toHaveLength(1);
    expect(save().shapes[0]).toMatchObject({ x: 200, y: 0 });
    expect(tools.fault()).toBeNull();
  });

  it("met une crique sur la côte, tournée vers l'île", () => {
    tools.take("cove");
    tools.use(over(700, 0));
    const [cove] = save().shapes;
    expect(cove.x).toBeGreaterThan(850);
    expect(cove.dir).toBeCloseTo(270, 0);
    tools.take("cove");
    expect(tools.use(over(0, 0))).toBe(false);
    expect(tools.fault()).toBe("inland");
  });

  it("efface la forme touchée, et adoucit d'un trait", () => {
    save.set({ shapes: [newShape("hill", 0, 0, 1)], soft: null, paint: null });
    tools.setReliefTool("soften");
    expect(tools.grab(over(-100, 0))).toBe(true);
    tools.pull(over(0, 0));
    tools.pull(over(100, 0));
    tools.release();
    expect(steps).toHaveLength(1);
    expect(isEmpty(save().soft)).toBe(false);
    tools.setReliefTool("erase");
    tools.use(over(0, 0));
    expect(save().shapes).toHaveLength(0);
  });

  it("peint, remplit et prélève les biomes découverts seulement", () => {
    tools.show("biomes");
    expect(tools.takePaint("volcano")).toBe(false);
    expect(tools.takePaint("snow")).toBe(true);
    tools.setBrush({ radius: 100, edge: 0 });
    tools.grab(over(0, 0));
    tools.pull(over(200, 0));
    tools.release();
    expect(steps).toHaveLength(1);
    const snow = paintIndex("snow");
    expect(save().paint[gridAt(96, 0)]).toBe(snow);
    tools.takePaint("beach");
    tools.setBiomeTool("fill");
    expect(tools.use(over(96, 0))).toBe(true);
    expect(save().paint[gridAt(200, 0)]).toBe(paintIndex("beach"));
    expect(save().paint[gridAt(-400, 0)]).toBe(0);
    tools.setBiomeTool("sample");
    tools.use(over(-400, 0));
    expect(tools.paint()).toBe("meadow");
    expect(tools.biomeTool()).toBe("paint");
    // (un biome pas encore découvert ne se prélève pas)
    save.update((one) => ({
      ...one,
      paint: one.paint.map(() => PAINTS.indexOf("lava" as Paint) + 5),
    }));
    tools.setBiomeTool("sample");
    tools.use(over(0, 0));
    expect(tools.paint()).toBe("meadow");
  });

  it("vise le flanc d'une colline, pas le sol derrière elle", () => {
    const hill = { ...newShape("hill", 0, 0, 1), height: 120, size: 600 };
    const land = landOf({ ...BARE, shapes: [hill] });
    const height = (x: number, y: number) => land.heights[gridAt(x, y)] ?? 0;
    // (un regard à 45°, vers le nord : au sol en y = -200)
    const aim = (level: number) => ({ x: 0, y: -200 + level * LEVEL_HEIGHT });
    const at = groundPoint(aim, height);
    expect(at.y).toBeGreaterThan(-150);
    expect(height(at.x, at.y)).toBeGreaterThan(50);
    expect(groundPoint(() => null, height)).toBeNull();
  });
});
