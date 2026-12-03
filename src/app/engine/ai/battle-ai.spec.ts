import { chooseGoal, clearPath, goalPoint, sameGoal } from "./battle-ai";
import { Racer } from "../models/racer";
import { Point } from "../models/point";

function kart(x: number, y: number, ai = true): Racer {
  return new Racer({
    x,
    y,
    rotation: 0,
    ai: ai
      ? { lineIndex: 0, offset: 0, skill: 1, stuckTicks: 0, recoverTicks: 0 }
      : null,
  });
}

describe("clearPath", () => {
  it("checks every step of the way", () => {
    // A wall at x = 50
    const passable = (_: Point, b: Point) => Math.abs(b.x - 50) > 3;
    expect(clearPath({ x: 0, y: 0 }, { x: 40, y: 0 }, passable)).toBe(true);
    expect(clearPath({ x: 0, y: 0 }, { x: 100, y: 0 }, passable)).toBe(false);
  });
});

describe("chooseGoal", () => {
  it("goes for the nearest box with nothing in hand", () => {
    const me = kart(0, 0);
    const goal = chooseGoal(
      me,
      [me, kart(300, 0)],
      [
        { x: 200, y: 0 },
        { x: 0, y: 80 },
      ],
      0
    );
    expect(goal).toEqual({ kind: "box", x: 0, y: 80 });
  });

  it("follows a kart much closer than any box", () => {
    const me = kart(0, 0);
    const near = kart(30, 0);
    expect(chooseGoal(me, [me, near], [{ x: 300, y: 0 }], 0)).toEqual({
      kind: "kart",
      racer: near,
    });
  });

  it("hunts the nearest kart in play with an object, the player first", () => {
    const me = kart(0, 0);
    me.power = "rock";
    const near = kart(40, 0);
    const out = kart(10, 0);
    out.outAt = 1000;
    expect(chooseGoal(me, [me, out, near], [], 0)).toEqual({
      kind: "kart",
      racer: near,
    });
    // The player a bit farther: still the one hunted
    const player = kart(0, 50, false);
    expect(chooseGoal(me, [me, near, player], [], 0)).toEqual({
      kind: "kart",
      racer: player,
    });
  });

  it("skips the goals given up on", () => {
    const me = kart(0, 0);
    me.power = "rock";
    const near = kart(40, 0);
    const other = kart(0, -120);
    const goal = chooseGoal(
      me,
      [me, near, other],
      [],
      0,
      (candidate) => candidate.kind === "kart" && candidate.racer === near
    );
    expect(goal).toEqual({ kind: "kart", racer: other });
  });

  it("tells the same goal", () => {
    const prey = kart(0, 0);
    expect(
      sameGoal({ kind: "kart", racer: prey }, { kind: "kart", racer: prey })
    ).toBe(true);
    expect(
      sameGoal({ kind: "box", x: 1, y: 2 }, { kind: "box", x: 1, y: 2 })
    ).toBe(true);
    expect(
      sameGoal({ kind: "box", x: 1, y: 2 }, { kind: "roam", x: 1, y: 2 })
    ).toBe(false);
  });

  it("aims ahead of a moving kart", () => {
    const prey = kart(0, 0);
    prey.speed = 2;
    prey.angle = 0;
    expect(goalPoint({ kind: "kart", racer: prey })).toEqual({ x: 0, y: 20 });
  });
});
