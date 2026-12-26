import { bossInfo } from "./boss-catalog";
import { CAPITAINE_HP } from "./capitaine";
import { SimPilot, simulateCapitaine } from "./capitaine-sim";

/** En 200cc : un joueur correct, sans plus */
const FAIR: SimPilot = {
  speed: 2.2,
  reaction: 420,
  dodge: 0.85,
  aims: true,
  items: 25_000,
};
const HEARTS = bossInfo("capitaine")!.playerHp!;
const fights = (pilot: SimPilot, count: number, limit = 600_000) =>
  Array.from({ length: count }, (_, k) =>
    simulateCapitaine(k * 31 + 7, pilot, limit, HEARTS)
  );
const mean = (list: number[]) =>
  list.reduce((sum, one) => sum + one, 0) / list.length;

/*
 * Les limites sont prises loin du vrai taux, mesuré sur 400 combats au hasard bien
 * mélangé (2026-12-26) : une autre machine calcule les sinus à un cheveu près, ses
 * combats tournent autrement, et le compte change de quelques victoires.
 */
describe("un combat entier contre le Capitaine fantôme", () => {
  it("un pilote correct le bat avec ses cœurs, une fois sur deux, en passant par tout", () => {
    const all = fights(FAIR, 60);
    for (const one of all) {
      expect(one.won).toBe(true);
      expect(one.hits).toBe(CAPITAINE_HP);
      // (quatre barils pour la batterie, deux au moins pour l'abordage)
      expect(one.hulled).toBeGreaterThanOrEqual(6);
      expect(one.times.every((time) => time > 8)).toBe(true);
      for (const state of ["dazed", "whirl", "planted", "sabre", "lodged"]) {
        expect(one.states).toContain(state);
      }
    }
    const time = mean(all.map((one) => one.seconds));
    expect(time).toBeGreaterThan(180);
    expect(time).toBeLessThan(300);
    const wins = all.filter((one) => one.hearts < HEARTS).length;
    // (51 % en vrai)
    expect(wins / all.length).toBeGreaterThan(0.3);
    expect(mean(all.map((one) => one.hearts))).toBeGreaterThan(1.5);
  });

  it("sans aucun objet, un joueur lent : une fois sur trois environ", () => {
    // (36 % et 30 % en vrai)
    const bare = fights({ ...FAIR, items: Infinity }, 80);
    expect(
      bare.filter((one) => one.won && one.hearts < HEARTS).length
    ).toBeGreaterThan(12);
    const slow = fights({ ...FAIR, speed: 1.9, reaction: 600, dodge: 0.6 }, 80);
    expect(
      slow.filter((one) => one.won && one.hearts < HEARTS).length
    ).toBeGreaterThan(8);
  });

  it("qui ne bouge pas, qui tourne en rond sans viser, qui n'évite rien : perdu", () => {
    for (const one of fights({ ...FAIR, still: true }, 8, 200_000)) {
      expect(one.won).toBe(false);
      expect(one.hits).toBe(0);
      expect(one.lostAt).toBeLessThan(90);
    }
    const round = fights({ ...FAIR, aims: false }, 20, 400_000);
    expect(
      round.filter((one) => one.lostAt < Infinity && !one.won).length
    ).toBeGreaterThan(17);
    const careless = fights({ ...FAIR, dodge: 0, items: Infinity }, 20);
    expect(
      careless.filter((one) => one.hearts >= HEARTS).length
    ).toBeGreaterThan(14);
  });
});
