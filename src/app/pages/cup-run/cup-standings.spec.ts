import { addRace } from "./cup-standings";

const POINTS = [15, 12, 10];

function standing(name: string, position: number, isPlayer = false) {
  return { name, driverId: name, position, isPlayer, time: null };
}

describe("cup standings", () => {
  it("adds the points by position, best first", () => {
    let entries = addRace(
      [],
      [standing("a", 1), standing("b", 2), standing("me", 3, true)],
      POINTS
    );
    entries = addRace(
      entries,
      [standing("me", 1, true), standing("b", 2), standing("a", 3)],
      POINTS
    );
    expect(entries.map((e) => [e.name, e.points, e.last])).toEqual([
      // 15 + 10 = 25 each: "me" was better at the last race
      ["me", 25, 15],
      ["a", 25, 10],
      ["b", 24, 12],
    ]);
  });

  it("gives nothing past the table of points", () => {
    const entries = addRace([], [standing("a", 4)], POINTS);
    expect(entries[0].points).toBe(0);
  });
});
