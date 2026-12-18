import { POWER_IDS, POWERS, chanceTable } from "../../engine/models/power";
import {
  HELP_GENRES,
  HELP_ITEMS,
  HELP_TEXTS,
  receivedChart,
} from "./help-items";
import { HELP_TIPS } from "./help-tips";

describe("help data", () => {
  it("has a full card for each of the 19 objects", () => {
    expect(HELP_ITEMS).toHaveLength(19);
    expect(new Set(HELP_ITEMS.map((item) => item.id))).toEqual(
      new Set(POWER_IDS)
    );
    for (const item of HELP_ITEMS) {
      expect(HELP_TEXTS[item.id].effect.length).toBeGreaterThan(10);
      expect(item.tips.length).toBeGreaterThanOrEqual(2);
      expect(item.name).toBe(POWERS[item.id].name);
      expect(item.icon).toBe(POWERS[item.id].icon);
      expect(item.bars).toHaveLength(8);
      expect(item.received).toMatch(/^(Surtout|Du) /);
      expect(item.controls.map((c) => c.device)).toEqual([
        "touch",
        "pad",
        "keys",
      ]);
      for (const fact of [item.target, item.held, item.breakable]) {
        expect(fact.value && fact.note).toBeTruthy();
      }
    }
  });

  it("sorts the objects by kind, carrot and burger apart", () => {
    const order = HELP_GENRES.map((g) => g.kind);
    const kinds = HELP_ITEMS.map((item) => order.indexOf(item.genre.kind));
    expect(kinds).toEqual([...kinds].sort((a, b) => a - b));
    expect(HELP_ITEMS.slice(0, 2).map((item) => item.id)).toEqual([
      "carrot",
      "burger",
    ]);
    expect(HELP_ITEMS.find((i) => i.id === "tripleMissile")?.genreLabel).toBe(
      "Attaque · ×3"
    );
  });

  it("draws « Reçu surtout » from the real chances of the boxes", () => {
    const table = chanceTable(8);
    for (const id of POWER_IDS) {
      const chances = table.map((row) => row[id]);
      const best = chances.indexOf(Math.max(...chances)) + 1;
      const { bars } = receivedChart(id);
      expect(bars.find((bar) => bar.place === best)?.level).toBe("main");
      expect(Math.max(...bars.map((bar) => bar.height))).toBe(18);
    }
    expect(receivedChart("missile").label).toBe("Surtout 1er et 2e");
    expect(receivedChart("rock").label).toBe("Du 3e au 6e");
    const missile = receivedChart("missile").bars.map((bar) => bar.level);
    expect(missile).toEqual([
      "main",
      "some",
      "some",
      "some",
      "rare",
      "rare",
      "rare",
      "rare",
    ]);
  });

  it("gives each tip its steps and tips", () => {
    expect(HELP_TIPS.length).toBeGreaterThanOrEqual(4);
    for (const tip of HELP_TIPS) {
      expect(tip.steps.length).toBeGreaterThan(0);
      expect(tip.tips.length).toBeGreaterThan(0);
    }
  });
});
