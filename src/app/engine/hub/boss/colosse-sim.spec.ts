import { SimPilot, simulateColosse } from "./colosse-sim";

/** En 200cc : un joueur correct, sans plus */
const FAIR: SimPilot = {
  speed: 2.2,
  reaction: 420,
  dodge: 0.8,
  bait: 0.6,
  items: 25_000,
};
const HEARTS = 5;
const fights = (pilot: SimPilot, count: number, limit = 600_000) =>
  Array.from({ length: count }, (_, k) =>
    simulateColosse(k * 31 + 7, pilot, limit)
  );
const mean = (list: number[]) =>
  list.reduce((sum, one) => sum + one, 0) / list.length;

/*
 * Les limites sont prises loin du vrai taux, mesuré sur 300 combats au hasard bien
 * mélangé (2026-12-26) : une autre machine calcule les sinus à un cheveu près, ses
 * combats tournent autrement, et le compte change de quelques victoires.
 */
describe("un combat entier contre le Colosse de givre", () => {
  it("un pilote correct le bat avec ses cinq cœurs, le plus souvent, en trois minutes", () => {
    const all = fights(FAIR, 60);
    for (const one of all) {
      expect(one.won).toBe(true);
      expect(one.times.every((time) => time > 10)).toBe(true);
      expect(one.hits).toBe(16);
      // (chaque écroulement vient d'un rocher ; le blizzard, de ses feux)
      expect(one.crashes).toBeGreaterThanOrEqual(8);
      expect(one.fires).toBeGreaterThanOrEqual(3);
    }
    const time = mean(all.map((one) => one.seconds));
    expect(time).toBeGreaterThan(140);
    expect(time).toBeLessThan(300);
    const wins = all.filter((one) => one.hearts < HEARTS).length;
    // (74 % en vrai)
    expect(wins / all.length).toBeGreaterThan(0.5);
    expect(mean(all.map((one) => one.hearts))).toBeGreaterThan(1);
  });

  it("sans aucun objet aussi", () => {
    // (61 % en vrai)
    const all = fights({ ...FAIR, items: Infinity }, 80);
    const wins = all.filter((one) => one.hearts < HEARTS).length;
    expect(wins / all.length).toBeGreaterThan(0.38);
  });

  it("qui ne bouge pas perd, sans l'entamer ; qui n'évite rien aussi", () => {
    for (const one of fights({ ...FAIR, still: true }, 8, 200_000)) {
      expect(one.won).toBe(false);
      expect(one.lostAt).toBeLessThan(120);
      expect(one.hits).toBeLessThanOrEqual(2);
    }
    // (91 % en vrai)
    const careless = fights({ ...FAIR, dodge: 0, items: Infinity }, 40);
    expect(
      careless.filter((one) => one.hearts >= HEARTS).length
    ).toBeGreaterThan(28);
  });
});
