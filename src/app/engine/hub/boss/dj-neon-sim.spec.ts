import { bossInfo } from "./boss-catalog";
import { NEON_HP } from "./dj-neon";
import { SimPilot, simulateNeon } from "./dj-neon-sim";

/** En 200cc : un joueur correct, sans plus, et sans aucun objet */
const FAIR: SimPilot = { speed: 2.2, reaction: 420, dodge: 0.85, aims: true };
const HEARTS = bossInfo("dj-neon")!.playerHp!;
const fights = (pilot: SimPilot, count: number, limit = 600_000) =>
  Array.from({ length: count }, (_, k) =>
    simulateNeon(k * 31 + 7, pilot, limit, HEARTS)
  );
const mean = (list: number[]) =>
  list.reduce((sum, one) => sum + one, 0) / list.length;
const wins = (all: ReturnType<typeof fights>) =>
  all.filter((one) => one.won && one.hearts < HEARTS).length / all.length;

describe("un combat entier contre DJ Néon", () => {
  it("un pilote correct, sans objet, le bat le plus souvent, en trois à cinq minutes", () => {
    const all = fights(FAIR, 60);
    for (const one of all) {
      expect(one.won).toBe(true);
      expect(one.events["hurt"]).toBe(NEON_HP);
      // (chaque fois : assez de dorées, puis ses prises, puis lui)
      expect(one.events["blurred"]).toBeGreaterThanOrEqual(6);
      expect(one.times.every((time) => time > 15)).toBe(true);
      for (const state of ["show", "cut", "blur", "switch"] as const) {
        expect(one.states).toContain(state);
      }
    }
    const time = mean(all.map((one) => one.seconds));
    expect(time).toBeGreaterThan(180);
    expect(time).toBeLessThan(300);
    expect(wins(all)).toBeGreaterThan(0.85);
    expect(mean(all.map((one) => one.hearts))).toBeGreaterThan(1);
  });

  it("un joueur lent : une fois sur trois au moins", () => {
    expect(
      wins(fights({ ...FAIR, speed: 1.9, reaction: 600, dodge: 0.6 }, 40))
    ).toBeGreaterThan(0.33);
  });

  it("qui ne bouge pas : perdu, vite", () => {
    for (const one of fights({ ...FAIR, still: true }, 8, 200_000)) {
      expect(one.won).toBe(false);
      expect(one.events["hurt"]).toBeUndefined();
      expect(one.lostAt).toBeLessThan(60);
    }
  });

  it("qui tourne en rond sans viser : perdu ; n'éviter rien coûte cher", () => {
    const round = fights({ ...FAIR, aims: false }, 20, 400_000);
    expect(wins(round)).toBeLessThan(0.1);
    expect(
      round.filter((one) => one.lostAt < 400).length / round.length
    ).toBeGreaterThan(0.7);
    const deaf = fights({ ...FAIR, dodge: 0 }, 40);
    expect(wins(deaf)).toBeLessThan(wins(fights(FAIR, 40)) - 0.3);
  });
});
