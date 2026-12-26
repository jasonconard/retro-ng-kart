import { CHALLENGES, medalOf } from "./challenge-catalog";
import { REFERENCE_TIMES } from "./challenge-times.data";
import { REMATCHES, championPaint, courseIdOf, isRematch } from "./rematch";
import { DuelRules } from "./theme-rules";
import { themeRules } from "./theme-run";

describe("la revanche des champions", () => {
  const duels = CHALLENGES.filter((c) => c.kind === "duel");

  it("une par champion, sur le même tracé, à part des défis des zones", () => {
    expect(REMATCHES.map((c) => c.region)).toEqual(duels.map((c) => c.region));
    REMATCHES.forEach((rematch, i) => {
      const duel = duels[i];
      expect(courseIdOf(rematch)).toBe(duel.id);
      expect(rematch.start).toEqual(duel.start);
      expect(isRematch(rematch)).toBe(true);
      expect(isRematch(duel)).toBe(false);
      expect(rematch.name).toMatch(/^Revanche contre /);
      expect(rematch.nameEn).toMatch(/^Rematch against /);
      expect(CHALLENGES).not.toContain(rematch);
      const { giver } = rematch.theme!.entry;
      for (const line of [giver.crowned, giver.crownedEn]) {
        expect(line, rematch.id).toBeTruthy();
      }
      expect(giver.beatenEn?.length, rematch.id).toBe(giver.beaten?.length);
    });
    expect(new Set(REMATCHES.map((c) => championPaint(c.region))).size).toBe(
      REMATCHES.length
    );
  });

  it("se gagne d'une conduite propre, se perd d'une conduite molle", () => {
    for (const rematch of REMATCHES) {
      // (le temps du pilote propre, sans dérapage ni turbo : challenge-times.data.ts)
      const clean = REFERENCE_TIMES[courseIdOf(rematch)];
      const rival = (themeRules(rematch) as DuelRules).rivalTime;
      const duel = (
        themeRules(
          duels.find((c) => c.id === courseIdOf(rematch))!
        ) as DuelRules
      ).rivalTime;
      expect(rival, rematch.id).toBeLessThan(duel - 0.8);
      expect(medalOf(rematch, clean - rival), rematch.id).toBe(3);
      expect(medalOf(rematch, clean * 1.1 - rival), rematch.id).toBe(0);
    }
  });
});
