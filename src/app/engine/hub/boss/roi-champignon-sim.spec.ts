import { Difficulty } from "../../models/rules";
import { simulateKing, SimPlayer } from "./roi-champignon-sim";

const AVERAGE: SimPlayer = {
  speed: 1.4,
  reaction: 380,
  dodge: 0.72,
  eye: 0.75,
  items: 9000,
};
const HEARTS = 5;
const seeds = (count: number) => Array.from({ length: count }, (_, k) => k + 1);

describe("un combat entier contre le Roi champignon", () => {
  const fights = (player: SimPlayer, count = 60) =>
    seeds(count).map((seed) => simulateKing(seed, player, 500_000));
  const middle = (list: number[]) =>
    [...list].sort((a, b) => a - b)[list.length >> 1];

  for (const cc of ["cc50", "cc100", "cc150", "cc200"] as const) {
    it(`un joueur moyen le bat avec ses cinq cœurs, le plus souvent (${cc})`, () => {
      const speed = (AVERAGE.speed * Difficulty.cc100) / Difficulty[cc];
      const all = fights({ ...AVERAGE, speed });
      for (const one of all) {
        // (il se finit toujours, par toutes ses phases)
        expect(one.won).toBe(true);
        expect(one.times.every((time) => time > 5)).toBe(true);
        expect(one.crowns).toBe(12);
      }
      const time = middle(all.map((one) => one.seconds));
      expect(time).toBeGreaterThan(90);
      expect(time).toBeLessThan(300);
      const wins = all.filter((one) => one.hearts < HEARTS).length;
      expect(wins / all.length).toBeGreaterThan(0.7);
      expect(middle(all.map((one) => one.hearts))).toBeGreaterThanOrEqual(1);
    });
  }

  it("qui n'évite rien perd ; qui ne regarde pas les ombres éclate des faux", () => {
    const mean = (list: number[]) =>
      list.reduce((sum, one) => sum + one, 0) / list.length;
    const usual = fights(AVERAGE, 20);
    const blind = fights({ ...AVERAGE, eye: 0 }, 20);
    const careless = fights({ ...AVERAGE, dodge: 0 }, 20);
    expect(mean(blind.map((one) => one.fakes))).toBeGreaterThan(
      mean(usual.map((one) => one.fakes)) + 1
    );
    expect(mean(careless.map((one) => one.hearts))).toBeGreaterThan(HEARTS);
  });
});
