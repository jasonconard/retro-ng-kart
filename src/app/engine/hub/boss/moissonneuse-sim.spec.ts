import { SIM_HEARTS, SimPilot, simulateMoissonneuse } from "./moissonneuse-sim";
import { BLADES, MOISSONNEUSE_HP } from "./moissonneuse";

/** En 200cc : un joueur correct, sans plus */
const FAIR: SimPilot = {
  speed: 2.2,
  reaction: 420,
  dodge: 0.8,
  bait: 0.6,
  items: 25_000,
};
const fights = (pilot: SimPilot, count: number, limit = 600_000) =>
  Array.from({ length: count }, (_, k) =>
    simulateMoissonneuse(k * 31 + 7, pilot, limit)
  );
const mean = (list: number[]) =>
  list.reduce((sum, one) => sum + one, 0) / list.length;
const wins = (all: ReturnType<typeof fights>) =>
  all.filter((one) => one.won && one.hearts < SIM_HEARTS).length / all.length;

/*
 * Les limites sont prises loin du vrai taux, mesuré sur 400 combats au hasard bien
 * mélangé (2026-12-26) : une autre machine calcule les sinus à un cheveu près, ses
 * combats tournent autrement, et le compte change de quelques victoires.
 */
describe("un combat entier contre la Moissonneuse", () => {
  it("un pilote correct la bat le plus souvent, en une minute et demie à trois minutes", () => {
    const all = fights(FAIR, 60);
    for (const one of all) {
      expect(one.won).toBe(true);
      expect(one.times.every((time) => time > 10)).toBe(true);
      // (deux chocs pour ses lames, le reste dans son moteur)
      expect(one.hits).toBe(MOISSONNEUSE_HP - BLADES);
      expect(one.crashes).toBeGreaterThanOrEqual(BLADES + 2 + 2 + 2);
      // (elle ne reste jamais bloquée, il y a toujours de quoi l'arrêter)
      expect(one.longest).toBeLessThan(9500);
      expect(one.fewest).toBeGreaterThanOrEqual(2);
    }
    const time = mean(all.map((one) => one.seconds));
    expect(time).toBeGreaterThan(90);
    expect(time).toBeLessThan(180);
    // (89 % en vrai)
    expect(wins(all)).toBeGreaterThan(0.55);
    expect(mean(all.map((one) => one.hearts))).toBeGreaterThan(1.5);
  });

  it("l'attirer dans les rocs va bien plus vite que la laisser faire", () => {
    const lured = fights({ ...FAIR, bait: 1 }, 30);
    const left = fights({ ...FAIR, bait: 0 }, 30);
    const charges = (all: typeof left) => mean(all.map((one) => one.charges));
    expect(charges(left)).toBeGreaterThan(charges(lured) * 1.4);
  });

  it("un bon pilote, sans objet, gagne presque toujours", () => {
    const good = { ...FAIR, reaction: 300, dodge: 0.95, bait: 0.9 };
    // (91 % en vrai)
    expect(wins(fights({ ...good, items: Infinity }, 60))).toBeGreaterThan(
      0.65
    );
  });

  it("qui ne bouge pas perd, sans l'entamer ; qui n'évite rien aussi", () => {
    for (const one of fights({ ...FAIR, still: true }, 8, 200_000)) {
      expect(one.won).toBe(false);
      expect(one.lostAt).toBeLessThan(120);
      expect(one.hits).toBe(0);
    }
    // (46 % en vrai : depuis ses 13 coups, le combat est plus court)
    const careless = fights({ ...FAIR, dodge: 0, items: Infinity }, 60);
    expect(wins(careless)).toBeLessThan(0.68);
  });
});
