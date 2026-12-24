import { Difficulty } from "../../models/rules";
import { DIVE_RADIUS, shadowLead } from "./aigle";
import { simulateAigle, SimPlayer } from "./aigle-sim";

const AVERAGE: SimPlayer = {
  speed: 1.4,
  reaction: 380,
  dodge: 0.72,
  aim: 0.75,
  items: 6500,
};
const SEEDS = Array.from({ length: 40 }, (_, k) => k + 1);

describe("un combat entier contre l'Aigle des cimes", () => {
  const all = SEEDS.map((seed) => simulateAigle(seed, AVERAGE));
  const middle = (list: number[]) =>
    [...list].sort((a, b) => a - b)[list.length >> 1];

  it("se finit toujours, en quelques minutes, par toutes ses phases", () => {
    for (const one of all) {
      expect(one.won).toBe(true);
      expect(one.times.every((time) => time > 3)).toBe(true);
    }
    const time = middle(all.map((one) => one.seconds));
    expect(time).toBeGreaterThan(90);
    expect(time).toBeLessThan(300);
  });

  it("un joueur moyen le bat avec ses cinq cœurs, la plupart du temps", () => {
    const wins = all.filter((one) => one.hearts < 5).length;
    expect(wins / all.length).toBeGreaterThan(0.7);
    expect(middle(all.map((one) => one.hearts))).toBeGreaterThanOrEqual(1);
  });

  it("en 50cc, au moins aussi facile qu'en 100cc", () => {
    // (200 combats : à 40, le hasard pèse plus que la cylindrée)
    const seeds = Array.from({ length: 200 }, (_, k) => k + 1);
    const fights = (speed: number) => {
      const list = seeds.map((seed) =>
        simulateAigle(seed, { ...AVERAGE, speed })
      );
      return {
        wins: list.filter((one) => one.hearts < 5).length / list.length,
        hearts: list.reduce((sum, one) => sum + one.hearts, 0) / list.length,
      };
    };
    const slow = fights((AVERAGE.speed * Difficulty.cc100) / Difficulty.cc50);
    const usual = fights(AVERAGE.speed);
    expect(slow.wins).toBeGreaterThan(0.68);
    expect(slow.wins).toBeGreaterThanOrEqual(usual.wins);
    expect(slow.hearts).toBeLessThanOrEqual(usual.hearts);
  });

  it("qui évite tout ne perd presque rien ; qui n'évite rien perd", () => {
    const good = SEEDS.slice(0, 12).map((seed) =>
      simulateAigle(seed, { ...AVERAGE, dodge: 1, reaction: 260 })
    );
    const bad = SEEDS.slice(0, 12).map((seed) =>
      simulateAigle(seed, { ...AVERAGE, dodge: 0 }, 240_000)
    );
    expect(middle(good.map((one) => one.hearts))).toBeLessThanOrEqual(1);
    expect(middle(bad.map((one) => one.hearts))).toBeGreaterThan(4);
  });

  it("son ombre : qui file droit en sort à 50cc comme à 100cc ; dès 100cc rien ne change", () => {
    for (const [phase, most] of [22, 25, 28, 28].entries()) {
      for (const pace of [1.4, 1.6, 2.6]) {
        expect(shadowLead(phase, pace)).toBeCloseTo(most);
      }
      const gap = (pace: number) => (42 - shadowLead(phase, pace)) * pace;
      expect(gap(1.167)).toBeGreaterThan(gap(1.4));
      // (presque arrêté, il est toujours dessous)
      expect(gap(0.5)).toBeLessThan(DIVE_RADIUS);
      expect(shadowLead(phase, 0)).toBeGreaterThan(0);
    }
  });

  it("personne ne reste coincé, même mauvais tireur et sans objets", () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const one = simulateAigle(seed, {
        ...AVERAGE,
        aim: 0.3,
        items: 14_000,
        dodge: 0.4,
      });
      expect(one.won, `graine ${seed}`).toBe(true);
      // (jamais sur la paroi plus que le temps d'une montée)
      expect(one.stuck).toBeLessThan(9000);
      expect(one.climbs).toBeGreaterThanOrEqual(2);
    }
  });
});
