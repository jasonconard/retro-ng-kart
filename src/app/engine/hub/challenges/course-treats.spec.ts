import { CHALLENGES } from "./challenge-catalog";
import { COURSE_TREATS, courseTreatStrips } from "./course-treats";
import { courseLine } from "./course-line";
import { REDRAWN } from "./redrawn-courses";

describe("les plaisirs des défis à trajet, les défis refaits", () => {
  const of = (id: string) => CHALLENGES.find((c) => c.id === id);

  it("chacun est sur un défi à trajet, près de sa ligne ou d'un raccourci", () => {
    for (const [id, { hops, bumps, coins }] of Object.entries(COURSE_TREATS)) {
      const line = courseLine(of(id)!)!;
      const off = (x: number, y: number) =>
        Math.min(...line.map(([lx, ly]) => Math.hypot(x - lx, y - ly)));
      for (const { a } of [...(hops ?? []), ...(bumps ?? [])]) {
        expect(off(a[0], a[1])).toBeLessThan(60);
      }
      expect(coins.length).toBeLessThanOrEqual(40);
      for (const [x, y] of coins) {
        expect(off(x, y)).toBeLessThan(400);
      }
    }
  });

  it("un mini-tremplin se contourne : jamais plus large que deux karts", () => {
    for (const { hops } of Object.values(COURSE_TREATS)) {
      for (const { half } of hops ?? []) {
        expect(half * 2).toBeLessThanOrEqual(28);
      }
    }
    expect(courseTreatStrips().length).toBeGreaterThan(0);
  });

  it("un défi refait existe encore, ses médailles d'avant en ordre", () => {
    for (const [id, { version, medals }] of Object.entries(REDRAWN)) {
      const challenge = of(id)!;
      expect(challenge).toBeDefined();
      expect(version).toBeGreaterThanOrEqual(1);
      const [bronze, silver, gold] = medals;
      expect(challenge.lower ? bronze > silver : bronze < silver).toBe(true);
      expect(challenge.lower ? silver > gold : silver < gold).toBe(true);
    }
  });
});
