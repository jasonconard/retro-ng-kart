import { getAiActions, normalizeAngle } from "./ai-driver";
import { RacingLine } from "./racing-line";
import { MoveAction, Racer } from "../models/racer";

/** A straight line going down the map (+y), every 5 px */
const line: RacingLine = {
  points: Array.from({ length: 100 }, (_, i) => ({ x: 100, y: i * 5 })),
  clearance: Array.from({ length: 100 }, () => 30),
};

function aiRacer(rotation: number, speed = 1): Racer {
  return new Racer({
    x: 100,
    y: 100,
    rotation,
    speed,
    ai: { lineIndex: 20, offset: 0, skill: 1, stuckTicks: 0, recoverTicks: 0 },
  });
}

describe("getAiActions", () => {
  it("goes straight and accelerates when aligned with the line", () => {
    // rotation 0 heads to (sin 0, cos 0) = +y
    const actions = getAiActions(aiRacer(0), line, 2);
    expect(actions[MoveAction.no_turn]).toBe(true);
    expect(actions[MoveAction.go_forward]).toBe(true);
  });

  it("turns toward the line", () => {
    // Heading a bit to +x: must turn back (rotation decreases: right)
    expect(getAiActions(aiRacer(20), line, 2)[MoveAction.turn_right]).toBe(
      true
    );
    // Heading a bit to -x: rotation must increase (left)
    expect(getAiActions(aiRacer(340), line, 2)[MoveAction.turn_left]).toBe(
      true
    );
  });

  it("lifts off above its top speed", () => {
    const actions = getAiActions(aiRacer(0, 3), line, 2);
    expect(actions[MoveAction.no_move]).toBe(true);
  });

  it("backs up after being stuck", () => {
    const racer = aiRacer(0, 0);
    for (let i = 0; i < 50; i++) {
      getAiActions(racer, line, 2);
    }
    expect(getAiActions(racer, line, 2)[MoveAction.go_backward]).toBe(true);
  });
});

describe("normalizeAngle", () => {
  it("returns an angle in [-180, 180[", () => {
    expect(normalizeAngle(190)).toBe(-170);
    expect(normalizeAngle(-190)).toBe(170);
    expect(normalizeAngle(360)).toBe(0);
  });
});
