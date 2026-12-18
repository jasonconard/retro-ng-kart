import { compareRecords, nextTier, raceCoins } from "./race-rewards";

describe("race rewards", () => {
  it("gives coins by tier, the next one up", () => {
    expect([1, 2, 3, 4, 5, 6, 8].map(raceCoins)).toEqual([
      80, 40, 40, 20, 20, 10, 10,
    ]);
    expect(nextTier(1)).toBeNull();
    expect(nextTier(2)).toEqual({ place: 1, coins: 80 });
    expect(nextTier(5)).toEqual({ place: 3, coins: 40 });
    expect(nextTier(7)).toEqual({ place: 5, coins: 20 });
  });

  it("keeps the records: a first time, a better one, a slower one", () => {
    expect(compareRecords(undefined, 100, 30)).toEqual(
      expect.objectContaining({
        newRace: true,
        newLap: true,
        race: 100,
        lap: 30,
      })
    );
    expect(compareRecords({ race: 90, lap: 31 }, 100, 30)).toEqual(
      expect.objectContaining({
        newRace: false,
        newLap: true,
        race: 90,
        lap: 30,
        racePrevious: 90,
        lapPrevious: 31,
      })
    );
  });
});
