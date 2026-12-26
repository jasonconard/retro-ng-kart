import { bossInfo } from "./boss-catalog";
import { NEON_HP } from "./dj-neon";
import { SimPilot, simulateNeon } from "./dj-neon-sim";
import { fightSeed } from "./sim-seed";

/** En 200cc : un joueur correct, sans plus, et sans aucun objet */
const FAIR: SimPilot = { speed: 2.2, reaction: 420, dodge: 0.85, aims: true };
const HEARTS = bossInfo("dj-neon")!.playerHp!;
const fight = (pilot: SimPilot, k: number, limit = 600_000) =>
  simulateNeon(fightSeed(k), pilot, limit, HEARTS);
type Fight = ReturnType<typeof fight>;
/** Des combats de `from` à `to` (par lots : un test reste court sur une machine lente) */
const fights = (pilot: SimPilot, from: number, to: number, limit?: number) =>
  Array.from({ length: to - from }, (_, k) => fight(pilot, from + k, limit));
/** Déjà joués, pour ne pas les refaire d'un test à l'autre */
const PLAYED = new Map<string, Fight>();
const played = (name: string, pilot: SimPilot, from: number, to: number) =>
  Array.from({ length: to - from }, (_, n) => {
    const key = `${name} ${from + n}`;
    const one = PLAYED.get(key) ?? fight(pilot, from + n);
    PLAYED.set(key, one);
    return one;
  });
const mean = (list: number[]) =>
  list.reduce((sum, one) => sum + one, 0) / list.length;
const wins = (all: Fight[]) =>
  all.filter((one) => one.won && one.hearts < HEARTS).length / all.length;

/*
 * Les limites sont prises loin du vrai taux (quatre écarts-types au moins), mesuré sur
 * 3000 combats au hasard bien mélangé (2026-12-26) : une autre machine calcule les sinus à
 * un cheveu près, et le compte change de quelques victoires.
 */
describe("un combat entier contre DJ Néon", { timeout: 90_000 }, () => {
  it.each([0, 15, 30, 45])(
    "un pilote correct, combats %i et suivants : gagné, dans l'ordre",
    (from) => {
      for (const one of played("correct", FAIR, from, from + 15)) {
        expect(one.won).toBe(true);
        expect(one.events["hurt"]).toBe(NEON_HP);
        // (chaque fois : assez de dorées, puis ses prises, puis lui)
        expect(one.events["blurred"]).toBeGreaterThanOrEqual(4);
        expect(one.times.every((time) => time > 15)).toBe(true);
        for (const state of ["show", "cut", "blur", "switch"] as const) {
          expect(one.states).toContain(state);
        }
      }
    }
  );

  it("un pilote correct, sans objet, le bat le plus souvent, en deux minutes environ", () => {
    const all = played("correct", FAIR, 0, 60);
    const time = mean(all.map((one) => one.seconds));
    expect(time).toBeGreaterThan(90);
    expect(time).toBeLessThan(180);
    // (99 % en vrai)
    expect(wins(all)).toBeGreaterThan(0.9);
    expect(mean(all.map((one) => one.hearts))).toBeGreaterThan(0.3);
  });

  it("un joueur lent : le plus souvent aussi", () => {
    // (89 % en vrai)
    expect(
      wins(fights({ ...FAIR, speed: 1.9, reaction: 600, dodge: 0.6 }, 0, 40))
    ).toBeGreaterThan(0.67);
  });

  it("qui ne bouge pas : perdu, vite", () => {
    for (const one of fights({ ...FAIR, still: true }, 0, 8, 200_000)) {
      expect(one.won).toBe(false);
      expect(one.events["hurt"]).toBeUndefined();
      expect(one.lostAt).toBeLessThan(60);
    }
  });

  it("qui tourne en rond sans viser : perdu", () => {
    const round = fights({ ...FAIR, aims: false }, 0, 20, 400_000);
    expect(wins(round)).toBeLessThan(0.1);
    expect(
      round.filter((one) => one.lostAt < 400).length / round.length
    ).toBeGreaterThan(0.7);
  });

  const DEAF: SimPilot = { ...FAIR, dodge: 0 };
  it.each([0, 20])(
    "n'éviter rien, combats %i et suivants : plus de cœurs perdus que le pilote correct",
    (from) => {
      const lost = (all: Fight[]) => mean(all.map((one) => one.hearts));
      expect(lost(played("sourd", DEAF, from, from + 20))).toBeGreaterThan(
        lost(played("correct", FAIR, from, from + 20))
      );
    }
  );

  it("n'éviter rien coûte cher : perdu deux fois sur trois", () => {
    const lost = (all: Fight[]) => mean(all.map((one) => one.hearts));
    const deaf = played("sourd", DEAF, 0, 40);
    expect(lost(deaf)).toBeGreaterThan(
      2 * lost(played("correct", FAIR, 0, 40))
    );
    // (31 % de victoires en vrai ; 70 % quand les dalles ne brûlaient qu'un demi-temps)
    expect(wins(deaf)).toBeLessThan(0.62);
  });
});
