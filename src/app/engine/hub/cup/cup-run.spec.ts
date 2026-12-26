import {
  ME,
  cleanCup,
  cupCoins,
  cupOver,
  cupRivals,
  cupRows,
  newCup,
  scoreRace,
} from "./cup-run";

/** Une arrivée : les pilotes dans l'ordre, « me » le joueur */
const finish = (...ids: string[]) =>
  ids.map((id, i) => ({
    position: i + 1,
    driverId: id === ME ? "yoshi" : id,
    name: id,
    isPlayer: id === ME,
  }));

describe("une coupe", () => {
  const start = () => newCup("neon", "cc100", ["a", "b", "c", "d"]);

  it("cumule les points et garde les mêmes adversaires", () => {
    expect(cupRivals(start())).toBeNull();
    const one = scoreRace(start(), finish("x", ME, "y"));
    expect(cupRows(one).map(({ id, points }) => [id, points])).toEqual([
      ["x", 15],
      [ME, 12],
      ["y", 10],
    ]);
    expect(cupRivals(one)).toEqual(["x", "y"]);
    const two = scoreRace(one, finish(ME, "y", "x"));
    expect(
      cupRows(two).map(({ id, points, gained, moved }) => [
        id,
        points,
        gained,
        moved,
      ])
    ).toEqual([
      [ME, 27, 15, 1],
      ["x", 25, 10, -1],
      ["y", 22, 12, 0],
    ]);
  });

  it("départage une égalité par la dernière course", () => {
    let run = scoreRace(start(), finish("x", ME));
    run = scoreRace(run, finish(ME, "x"));
    expect(cupRows(run).map(({ id }) => id)).toEqual([ME, "x"]);
  });

  it("finit après sa dernière course, sans rien compter de plus", () => {
    let run = start();
    for (let i = 0; i < 4; i++) {
      expect(cupOver(run)).toBe(false);
      run = scoreRace(run, finish(ME, "x"));
    }
    expect(cupOver(run)).toBe(true);
    expect(cupRows(run)[0].points).toBe(60);
    expect(scoreRace(run, finish("x", ME))).toBe(run);
  });

  it("paie selon la place finale", () => {
    expect([1, 2, 3, 4, 8].map(cupCoins)).toEqual([300, 180, 100, 40, 40]);
  });

  it("ne reprend qu'une coupe entière et pas finie", () => {
    const run = scoreRace(start(), finish(ME, "x"));
    expect(cleanCup(JSON.parse(JSON.stringify(run)))).toEqual(run);
    expect(cleanCup(null)).toBeNull();
    expect(cleanCup("x")).toBeNull();
    expect(cleanCup({ ...run, done: 4 })).toBeNull();
    expect(cleanCup({ ...run, entries: [null] })).toBeNull();
  });
});
