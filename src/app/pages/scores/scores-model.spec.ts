import { RaceResult } from "../../engine/models/raceResult";
import { GameMode } from "../../engine/models/rules";
import { compareRecords } from "../../engine/hub/race/race-rewards";
import {
  CONTINUE_GUARD,
  REWARDS_AT,
  ROW_STEP,
  ROWS_AT,
  SHOW_END,
  ScoresClock,
  TITLE_AT,
  coinsShown,
  scoresHeading,
  scoresLap,
  scoresRewards,
  scoresRows,
  scoresStep,
} from "./scores-model";

const NAMES = [
  ["Loki", "loki"],
  ["Turbo Tina", "turbo-tina"],
  ["Punk Fox", "punk-fox"],
  ["Ninja Drift", "ninja-drift"],
  ["Captain Bolt", "captain-bolt"],
  ["Luna Star", "luna-star"],
  ["Hat Trick", "hat-trick"],
  ["Tooney", "tooney"],
];

/** A race of 8: the player at `position`, each kart 1.5 s after the one before */
function race(position: number, unfinished = 0): RaceResult {
  const order = NAMES.slice(1);
  order.splice(position - 1, 0, NAMES[0]);
  return {
    mode: GameMode.race,
    position,
    raceTime: 151_840 + (position - 1) * 1500,
    lapTimes: [51_080, 49_620, 51_140],
    points: 0,
    itemNb: 0,
    standings: order.map(([name, driverId], i) => ({
      position: i + 1,
      name,
      driverId,
      isPlayer: driverId === "loki",
      time: i >= 8 - unfinished ? null : 151_840 + i * 1500,
    })),
  };
}

describe("scores' appearance", () => {
  it("goes through its four steps, then all shown", () => {
    expect(scoresStep(0)).toBe(1);
    expect(scoresStep(TITLE_AT - 1)).toBe(1);
    expect(scoresStep(TITLE_AT)).toBe(2);
    expect(scoresStep(ROWS_AT)).toBe(3);
    expect(scoresStep(REWARDS_AT)).toBe(4);
    expect(scoresStep(SHOW_END)).toBe(5);
    expect([TITLE_AT, ROWS_AT, REWARDS_AT, SHOW_END]).toEqual([
      1200, 1800, 2600, 4000,
    ]);
  });

  it("skips to the end, « Continuer » taken 0.4 s later only", () => {
    const clock = new ScoresClock(1000);
    expect(clock.elapsed(1500)).toBe(500);
    expect(clock.canContinue(1500)).toBe(false);
    expect(clock.skip(1500)).toBe(true);
    expect(clock.elapsed(1501)).toBe(SHOW_END);
    expect(scoresStep(clock.elapsed(1501))).toBe(5);
    expect(clock.canContinue(1500 + CONTINUE_GUARD - 1)).toBe(false);
    expect(clock.canContinue(1500 + CONTINUE_GUARD)).toBe(true);
    // (already skipped: nothing more)
    expect(clock.skip(1600)).toBe(false);
  });

  it("takes « Continuer » 0.4 s into step 4 without a skip", () => {
    const clock = new ScoresClock(0);
    expect(clock.canContinue(REWARDS_AT + CONTINUE_GUARD - 1)).toBe(false);
    expect(clock.canContinue(REWARDS_AT + CONTINUE_GUARD)).toBe(true);
    // (the end reached: no skip left)
    expect(clock.skip(SHOW_END + 10)).toBe(false);
  });

  it("counts the coins up during step 4", () => {
    expect(coinsShown(REWARDS_AT - 1, 80)).toBe(0);
    const half = coinsShown(REWARDS_AT + 500, 80);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(80);
    expect(coinsShown(SHOW_END - 200, 80)).toBe(80);
    expect(coinsShown(SHOW_END, 80)).toBe(80);
  });
});

describe("scores' data", () => {
  it("lists the 8 drivers: podium, colour, portrait, time, gap, the player last in", () => {
    const rows = scoresRows(race(5));
    expect(rows.length).toBe(8);
    expect(rows.map((r) => r.podium)).toEqual([
      "gold",
      "silver",
      "bronze",
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(rows[0].gap).toBe("—");
    expect(rows[1].gap).toBe("+1.50");
    expect(rows[4]).toEqual(
      expect.objectContaining({
        name: "Loki (toi)",
        isPlayer: true,
        time: "2:37.84",
        portrait: "assets/img/portraits/loki.webp",
        delay: 7 * ROW_STEP,
      })
    );
    expect(rows[0].color).toMatch(/^#/);
    // (the others one by one, in order)
    expect(rows.filter((r) => !r.isPlayer).map((r) => r.delay)).toEqual([
      0, 60, 120, 180, 240, 300, 360,
    ]);
  });

  it("shows the karts still racing as such", () => {
    const rows = scoresRows(race(1, 2));
    expect(rows[7].time).toBe("en course");
    expect(rows[7].gap).toBe("");
    expect(rows[5].gap).toBe("+7.50");
  });

  it("heads a win and another place", () => {
    const win = scoresHeading(race(1), "Circuit du phare", 3);
    expect(win).toEqual({
      victory: true,
      eyebrow: "1ER · CIRCUIT DU PHARE · 3 TOURS",
      rank: "1e",
      total: "/ 8",
      summary: "2:31.84 · 1,50 s d'avance",
    });
    const fifth = scoresHeading(race(5), "Circuit du phare", 3);
    expect(fifth.victory).toBe(false);
    expect(fifth.eyebrow).toBe("CIRCUIT DU PHARE · 3 TOURS");
    expect(fifth.rank + " " + fifth.total).toBe("5e / 8");
    expect(fifth.summary).toBe("Bien joué · à 3,00 s du podium");
  });

  it("tells the best lap against its record", () => {
    const records = compareRecords(
      { race: 160_000, lap: 50_310 },
      151_840,
      49_620
    );
    expect(scoresLap(49_620, records)).toEqual({
      time: "0:49.62",
      newRecord: true,
      note: "−0.69",
    });
    const slower = compareRecords(
      { race: 150_000, lap: 49_620 },
      151_840,
      51_080
    );
    expect(scoresLap(51_080, slower)).toEqual({
      time: "0:51.08",
      newRecord: false,
      note: "record 0:49.62 · +1.46",
    });
    expect(scoresLap(null, null)).toBeNull();
  });

  it("lists the rewards: the coins, a new record, the next tier", () => {
    const records = compareRecords(undefined, 151_840, 49_620);
    expect(
      scoresRewards(80, records, null).map((r) => [r.kind, r.value])
    ).toEqual([
      ["coins", "+80"],
      ["record", "2:31.84"],
    ]);
    const none = compareRecords({ race: 1 }, 151_840, null);
    expect(
      scoresRewards(20, none, { place: 3, coins: 40 }).map((r) => r.value)
    ).toEqual(["+20", "Top 3 · +40"]);
    expect(scoresRewards(0, records, null).map((r) => r.kind)).toEqual([
      "record",
    ]);
  });
});
