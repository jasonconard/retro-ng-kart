import { CHALLENGES } from "./challenge-catalog";
import {
  COURSE_TREATS,
  courseTreatStrips,
  duringRun,
  standingHops,
} from "./course-treats";
import { courseLine } from "./course-line";
import { REDRAWN } from "./redrawn-courses";
import { HARD_TIMES, REFERENCE_TIMES } from "./challenge-times.data";
import { PlatformSet } from "../hub-platforms";
import { DuelRules, RoutePath } from "./theme-rules";
import { nearestArrow, routeArrows } from "./route-arrows";
import { themeRules } from "./theme-run";
import { REMATCHES, isRematch } from "./rematch";

describe("les plaisirs des défis à trajet, les défis refaits", () => {
  const of = (id: string) =>
    [...CHALLENGES, ...REMATCHES].find((c) => c.id === id);

  it("chacun est sur un défi à trajet, près de sa ligne ou d'un raccourci", () => {
    for (const [id, { hops, bumps, coins }] of Object.entries(COURSE_TREATS)) {
      const line = courseLine(of(id)!)!;
      const off = (x: number, y: number) =>
        Math.min(...line.map(([lx, ly]) => Math.hypot(x - lx, y - ly)));
      for (const { a } of [...(hops ?? []), ...(bumps ?? [])]) {
        expect(off(a[0], a[1])).toBeLessThan(60);
      }
      expect(coins.length).toBeLessThanOrEqual(45);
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

  it("les tremplins d'un grand tour ne portent le kart que pendant leur défi", () => {
    const strips = courseTreatStrips((id) => id === "trial-gres");
    const set = new PlatformSet(strips);
    const { a, b } = strips[0];
    const [x, y, h] = [0, 1, 2].map((k) => (a[k] + b[k]) / 2);
    expect(set.floor(x, y, h)).toBeNull();
    set.playing = "duel-gres";
    expect(set.floor(x, y, h)).toBeNull();
    set.playing = "trial-gres";
    expect(set.floor(x, y, h)?.h).toBeCloseTo(h, 1);
    set.playing = null;
    expect(set.floor(x, y, h)).toBeNull();
    // (ceux des itinéraires : toujours là)
    const standing = courseTreatStrips().filter(({ only }) => !only);
    expect(standing.length).toBeGreaterThanOrEqual(standingHops().length);
    expect(standingHops().length).toBeGreaterThan(0);
  });

  it("un grand tour : 4 s au moins de l'argent à l'or, l'or possible mais exigeant", () => {
    const tours = CHALLENGES.filter((c) => duringRun(c.id));
    expect(tours).toHaveLength(26);
    for (const tour of tours) {
      const clean = REFERENCE_TIMES[tour.id];
      const hard = HARD_TIMES[tour.id];
      const from = tour.theme ? (themeRules(tour) as DuelRules).rivalTime : 0;
      const [bronze, silver, gold] = tour.medals.map((m) => m + from);
      expect(silver - gold, tour.id).toBeGreaterThanOrEqual(4);
      // (le pilote d'essai y arrive, une conduite sans dérapage ni pièces : non)
      expect(gold, tour.id).toBeGreaterThan(hard);
      expect(gold, tour.id).toBeLessThan(clean - 1.5);
      expect(bronze, tour.id).toBeGreaterThan(clean);
    }
  });

  it("un tour qui se croise : les flèches et le classement suivent, sans sauter", () => {
    for (const tour of CHALLENGES.filter((c) => duringRun(c.id))) {
      const line = courseLine(tour)!;
      const arrows = routeArrows(line);
      const way = new RoutePath(line.map(([x, y]) => [x, y]));
      let [near, s] = [0, 0];
      for (let i = 1; i < line.length; i++) {
        const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
        for (const t of [0.25, 0.5, 0.75, 1]) {
          // (pas pile sur la ligne)
          const x = ax + (bx - ax) * t + 12;
          const y = ay + (by - ay) * t - 12;
          const next = nearestArrow(arrows, x, y, near);
          const along = way.progress(x, y, s);
          expect(Math.abs(next - near), tour.id).toBeLessThanOrEqual(2);
          expect(Math.abs(along - s), tour.id).toBeLessThan(90);
          [near, s] = [next, along];
        }
      }
      expect(near, tour.id).toBeGreaterThan(arrows.length - 3);
    }
  });

  it("un défi refait existe encore, ses médailles d'avant en ordre", () => {
    for (const [id, { version, medals }] of Object.entries(REDRAWN)) {
      const challenge = of(id)!;
      expect(challenge).toBeDefined();
      expect(version).toBeGreaterThanOrEqual(1);
      if (isRematch({ id })) {
        expect(medals).toEqual([0, 0, 0]);
        continue;
      }
      const [bronze, silver, gold] = medals;
      expect(challenge.lower ? bronze > silver : bronze < silver).toBe(true);
      expect(challenge.lower ? silver > gold : silver < gold).toBe(true);
    }
  });
});
