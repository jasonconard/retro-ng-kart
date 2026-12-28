import { Scene } from "three";
import { describe, expect, it } from "vitest";
import { PAD_LENGTH, PAD_WIDTH } from "../hub-boost";
import { FAIR_RACE, fairCourse } from "../prelude/fair-race";
import { RACE_TREATS } from "./race-treats";
import { COINS_MOST, RaceCoins } from "./race-treats-view";

const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as {
    readFileSync(path: string, encoding?: string): string | Uint8Array;
  };

describe("les plaisirs des courses", () => {
  it("laissent toujours un passage : jamais plus de la moitié de la route", async () => {
    const fs = await nodeFs();
    const { circuits } = JSON.parse(
      fs.readFileSync("src/assets/hub/island1/races.json", "utf8") as string
    ) as { circuits: { id: string; line: number[]; clearance: number[] }[] };
    const { racingLine } = fairCourse();
    const fair = {
      id: FAIR_RACE,
      line: racingLine.points.flatMap(({ x, y }) => [x, y]),
      clearance: racingLine.clearance,
    };
    for (const [id, { hops, pads, coins }] of Object.entries(RACE_TREATS)) {
      const course =
        circuits.find((c) => c.id === id) ?? (id === FAIR_RACE ? fair : null)!;
      const near = (x: number, y: number) => {
        let best = { far: Infinity, clear: 0 };
        for (let k = 0; k < course.clearance.length; k++) {
          const far = Math.hypot(
            course.line[2 * k] - x,
            course.line[2 * k + 1] - y
          );
          if (far < best.far) {
            best = { far, clear: course.clearance[k] };
          }
        }
        return best;
      };
      for (const { a, b, half } of hops) {
        const { far, clear } = near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        expect(half * 2).toBeLessThanOrEqual(clear);
        expect(far + half).toBeLessThanOrEqual(clear);
      }
      for (const [x, y] of pads) {
        const { far, clear } = near(x, y);
        expect(PAD_WIDTH).toBeLessThanOrEqual(clear);
        expect(PAD_LENGTH).toBeLessThan(60);
        expect(far + PAD_WIDTH / 2).toBeLessThanOrEqual(clear);
      }
      expect(coins.length).toBeLessThanOrEqual(COINS_MOST / 3);
      for (const [x, y] of coins) {
        const { far, clear } = near(x, y);
        expect(far).toBeLessThan(clear - 6);
      }
    }
  });

  it("chaque circuit de l'île a ses pièces", async () => {
    const fs = await nodeFs();
    const { circuits } = JSON.parse(
      fs.readFileSync("src/assets/hub/island1/races.json", "utf8") as string
    ) as { circuits: { id: string }[] };
    for (const { id } of circuits) {
      expect(RACE_TREATS[id]?.coins.length, id).toBeGreaterThanOrEqual(10);
    }
  });

  it("une pièce se prend une fois, revient au tour d'après, plafonnée", () => {
    const coins = new RaceCoins(new Scene(), [
      [100, 100, 14],
      [120, 100, 14],
    ]);
    expect(coins.tick({ x: 100, y: 104, h: 10 }, 1000)).toBe(true);
    expect(coins.tick({ x: 100, y: 104, h: 10 }, 1016)).toBe(false);
    expect(coins.tick({ x: 120, y: 100, h: 10 }, 1300)).toBe(true);
    expect([coins.taken, coins.streak]).toEqual([2, 1]);
    // (trop haut, elle reste)
    expect(coins.tick({ x: 100, y: 100, h: 60 }, 14_000)).toBe(false);
    for (let k = 1; k < 100; k++) {
      expect(coins.tick({ x: 100, y: 100, h: 10 }, 1000 + k * 13_000)).toBe(
        true
      );
    }
    expect(coins.taken).toBe(COINS_MOST);
    coins.render(5000);
    coins.dispose();
  });
});
