import { Difficulty } from "../../models/rules";
import { TITAN_HP } from "./titan-lave";
import { TitanPlayer, simulateTitan } from "./titan-lave-sim";

/** Un joueur moyen, en 200cc (la balade et les boss s'y jouent) */
const AVERAGE: TitanPlayer = {
  speed: (1.3 * Difficulty.cc100) / Difficulty.cc200,
  reaction: 380,
  dodge: 0.72,
  lure: 0.6,
};
const HEARTS = 7;
const seeds = (count: number) => Array.from({ length: count }, (_, k) => k + 1);
const middle = (list: number[]) =>
  [...list].sort((a, b) => a - b)[list.length >> 1];

/*
 * Les limites sont prises loin du vrai taux, mesuré sur 400 combats au hasard bien
 * mélangé (2026-12-26) : une autre machine calcule les sinus à un cheveu près, ses
 * combats tournent autrement, et le compte change de quelques victoires.
 */
describe("un combat entier contre le Titan de lave, sans aucun objet", () => {
  const fights = (player: TitanPlayer, count = 40) =>
    seeds(count).map((seed) => simulateTitan(seed * 31, player));

  it("un joueur correct le bat avec ses sept cœurs, le plus souvent, en 200cc", () => {
    const all = fights(AVERAGE);
    for (const one of all) {
      expect(one.won).toBe(true);
      expect(one.times.every((time) => time > 8)).toBe(true);
      // (chaque phase a joué ce qu'elle a de neuf)
      expect(one.events["tideUp"]).toBeGreaterThan(0);
      expect(one.events["ember"]).toBeGreaterThan(3);
      expect(one.events["smashed"]).toBeGreaterThan(1);
      // (treize coups, moins ceux qui comptent double sous la pluie)
      expect(one.events["shattered"]).toBeGreaterThanOrEqual(TITAN_HP - 2);
      expect(one.events["shattered"]).toBeLessThanOrEqual(TITAN_HP);
    }
    const time = middle(all.map((one) => one.seconds));
    expect(time).toBeGreaterThan(115);
    expect(time).toBeLessThan(300);
    const wins = all.filter((one) => one.hearts < HEARTS).length;
    expect(wins / all.length).toBeGreaterThan(0.6);
    expect(middle(all.map((one) => one.hearts))).toBeGreaterThanOrEqual(1);
  });

  it("qui reste planté perd, et ne l'avance pas", () => {
    for (const seed of seeds(6)) {
      const one = simulateTitan(
        seed,
        { speed: 0, reaction: 300, dodge: 0, lure: 0, idle: true },
        120_000
      );
      expect(one.won).toBe(false);
      expect(one.events["shattered"]).toBeUndefined();
      expect(one.lostAt).toBeLessThan(60);
    }
  });

  it("qui n'attire pas ses poings et n'évite rien perd le plus souvent", () => {
    const careless = fights(
      { ...AVERAGE, reaction: 600, dodge: 0.1, lure: 0.15 },
      60
    );
    const lost = careless.filter((one) => one.hearts >= HEARTS).length;
    // (66 % en vrai)
    expect(lost / careless.length).toBeGreaterThan(0.45);
  });

  it("planté pendant la fuite : la lave le rattrape, il perd", () => {
    const one = simulateTitan(
      5,
      { speed: 0, reaction: 300, dodge: 0, lure: 0, idle: true },
      60_000,
      HEARTS,
      3
    );
    expect(one.won).toBe(false);
    expect(one.lostAt).toBeLessThan(60);
  });
});
