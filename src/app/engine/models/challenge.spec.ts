import {
  ChallengeRules,
  criterionLabel,
  emptyStats,
  gateEnds,
  isFailed,
  starsWon,
} from "./challenge";

const rules: ChallengeRules = {
  id: "test",
  stars: [
    { kind: "falls", max: 0 },
    { kind: "time", max: 65_000 },
    { kind: "walls", max: 0 },
  ],
};

describe("challenge stars", () => {
  it("gives the stars in order, each one on top of the previous", () => {
    const stats = { ...emptyStats(), finished: true, time: 60_000 };
    expect(starsWon(rules, stats)).toBe(3);
    expect(starsWon(rules, { ...stats, walls: 2 })).toBe(2);
    expect(starsWon(rules, { ...stats, time: 70_000 })).toBe(1);
    // The 3rd criterion met but not the 2nd: 1 star only
    expect(starsWon(rules, { ...stats, time: 70_000, walls: 0 })).toBe(1);
    expect(starsWon(rules, { ...stats, falls: 1 })).toBe(0);
  });

  it("gives nothing without finishing the laps", () => {
    expect(starsWon(rules, { ...emptyStats(), time: 10_000 })).toBe(0);
  });

  it("fails at once when the first star can't be won anymore", () => {
    expect(isFailed(rules, emptyStats())).toBe(false);
    expect(isFailed(rules, { ...emptyStats(), falls: 1 })).toBe(true);
    // The other stars don't stop the race
    expect(isFailed(rules, { ...emptyStats(), walls: 3 })).toBe(false);
  });

  it("counts the collectibles", () => {
    const coins: ChallengeRules = {
      id: "coins",
      stars: [
        { kind: "coins", min: 10 },
        { kind: "coins", min: 20 },
        { kind: "coins", min: 30 },
      ],
    };
    const stats = { ...emptyStats(), finished: true, coins: 24 };
    expect(starsWon(coins, stats)).toBe(2);
  });

  it("names the criteria", () => {
    expect(criterionLabel({ kind: "time", max: 65_000 })).toBe(
      "En moins de 1:05"
    );
    expect(criterionLabel({ kind: "position", max: 1 })).toBe("Gagner");
    expect(criterionLabel({ kind: "falls", max: 0 })).toBe(
      "Sans tomber à l'eau"
    );
  });
});

describe("challenge gates", () => {
  it("puts a gate going right across the road (up and down)", () => {
    const { a, b } = gateEnds({ x: 100, y: 50, direction: 90, halfWidth: 20 });
    expect(a.x).toBeCloseTo(100);
    expect(b.x).toBeCloseTo(100);
    expect(Math.abs(a.y - b.y)).toBeCloseTo(40);
  });

  it("puts a gate going down the map across it (left and right)", () => {
    const { a, b } = gateEnds({ x: 100, y: 50, direction: 0, halfWidth: 10 });
    expect(a.y).toBeCloseTo(50);
    expect(b.y).toBeCloseTo(50);
    expect(Math.abs(a.x - b.x)).toBeCloseTo(20);
  });
});
