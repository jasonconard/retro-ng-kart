import { bossInfo } from "./boss-catalog";
import { CARPE_HP } from "./carpe";
import { SimPilot, simulateCarpe } from "./carpe-sim";
import { fightSeed } from "./sim-seed";

/** En 200cc : un joueur correct, sans plus, et sans aucun objet */
const FAIR: SimPilot = { speed: 2.2, reaction: 420, dodge: 0.85, aims: true };
const HEARTS = bossInfo("carpe-celeste")!.playerHp!;
const fights = (pilot: SimPilot, count: number, limit = 600_000) =>
  Array.from({ length: count }, (_, k) =>
    simulateCarpe(fightSeed(k), pilot, limit, HEARTS)
  );
const mean = (list: number[]) =>
  list.reduce((sum, one) => sum + one, 0) / list.length;
const wins = (all: ReturnType<typeof fights>) =>
  all.filter((one) => one.won && one.hearts < HEARTS).length / all.length;

/*
 * Les limites sont prises loin du vrai taux (quatre écarts-types au moins), mesuré sur
 * 3000 combats au hasard bien mélangé, avec ses 7 cœurs du jeu (2026-12-26) : une autre
 * machine calcule les sinus à un cheveu près, ses combats tournent autrement, et le compte
 * change de quelques victoires. (Les 88 % et 17 % écrits ici avant venaient d'une mesure
 * faite avec 5 cœurs.)
 */
describe(
  "un combat entier contre la Carpe céleste",
  { timeout: 90_000 },
  () => {
    it("un pilote correct, sans objet, la bat le plus souvent, en deux à cinq minutes", () => {
      const all = fights(FAIR, 60);
      for (const one of all) {
        expect(one.won).toBe(true);
        expect(one.events["scale"]).toBe(CARPE_HP);
        expect(one.events["summit"]).toBeGreaterThan(0);
        expect(one.times.every((time) => time > 15)).toBe(true);
        for (const state of ["lock", "blow", "leap", "drink", "sky"] as const) {
          expect(one.states).toContain(state);
        }
      }
      const time = mean(all.map((one) => one.seconds));
      expect(time).toBeGreaterThan(120);
      expect(time).toBeLessThan(300);
      // (98 % en vrai)
      expect(wins(all)).toBeGreaterThan(0.9);
      expect(mean(all.map((one) => one.hearts))).toBeGreaterThan(1.5);
      // (la montée, le grand moment : assez longue pour être vécue)
      expect(mean(all.map((one) => one.climb))).toBeGreaterThan(22);
    });

    it("un joueur lent : une fois sur deux", () => {
      // (50 % en vrai)
      expect(
        wins(fights({ ...FAIR, speed: 1.9, reaction: 600, dodge: 0.6 }, 100))
      ).toBeGreaterThan(0.28);
    });

    it("qui ne bouge pas : perdu ; qui tourne en rond ne gagne jamais", () => {
      for (const one of fights({ ...FAIR, still: true }, 8, 200_000)) {
        expect(one.won).toBe(false);
        expect(one.events["scale"]).toBeUndefined();
        expect(one.lostAt).toBeLessThan(100);
      }
      expect(wins(fights({ ...FAIR, aims: false }, 10, 300_000))).toBe(0);
    });

    it("n'éviter rien coûte cher", () => {
      expect(wins(fights({ ...FAIR, dodge: 0 }, 30))).toBeLessThan(0.1);
    });
  }
);
