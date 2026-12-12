import { Driver } from "../models/driver";
import { DriverStats } from "../models/driverStats";
import {
  MoveAction,
  Racer,
  RacerStatus,
  RotateDirection,
} from "../models/racer";
import { Difficulty } from "../models/rules";
import { getAiActions } from "./ai-driver";
import { RacingLine } from "./racing-line";
import { cornerSpeed, lineShape, speedPlan, turnRate } from "./speed-plan";

/**
 * A stadium: two straights of 600 px (x 100 and x 260) joined by two half circles of
 * radius 80, a point every 5 px; driven down the first straight (+y), then round to
 * the left of the kart (the rotation grows)
 */
function stadium(): RacingLine {
  const points: { x: number; y: number }[] = [];
  for (let y = 100; y < 700; y += 5) {
    points.push({ x: 100, y });
  }
  for (let a = 0; a < Math.PI; a += 5 / 80) {
    points.push({ x: 180 - Math.cos(a) * 80, y: 700 + Math.sin(a) * 80 });
  }
  for (let y = 700; y > 100; y -= 5) {
    points.push({ x: 260, y });
  }
  for (let a = 0; a < Math.PI; a += 5 / 80) {
    points.push({ x: 180 + Math.cos(a) * 80, y: 100 - Math.sin(a) * 80 });
  }
  return { points, clearance: points.map(() => 40) };
}

function kart(
  difficulty: Difficulty,
  index: number,
  speed: number,
  line: RacingLine,
  handling = 3
): Racer {
  const point = line.points[index];
  const next = line.points[(index + 1) % line.points.length];
  return new Racer({
    driver: new Driver({
      name: "Test",
      stats: { handling, traction: 3, speed: 3 } as DriverStats,
    }),
    x: point.x,
    y: point.y,
    rotation:
      ((Math.atan2(next.x - point.x, next.y - point.y) * 180) / Math.PI + 360) %
      360,
    speed,
    difficulty,
    status: RacerStatus.normal,
    driftDirection: RotateDirection.front,
    canJump: true,
    bonus: 1,
    ai: {
      lineIndex: index,
      offset: 0,
      skill: 1,
      stuckTicks: 0,
      recoverTicks: 0,
    },
  });
}

describe("the racing line's shape", () => {
  const line = stadium();
  const shape = lineShape(line);

  it("finds the straights and the two corners, bent the same way", () => {
    // (the middle of the first straight, of the first half circle)
    expect(shape.sides[60]).toBe(0);
    expect(shape.corners[60]).toBe(-1);
    const corner = 120 + 25;
    expect(shape.sides[corner]).not.toBe(0);
    expect(Math.abs(shape.bends[corner])).toBeCloseTo(1 / 80, 2);
    // (the other half circle turns the same way: a loop)
    expect(shape.sides[120 + 50 + 120 + 25]).toBe(shape.sides[corner]);
    expect(shape.corners[corner]).not.toBe(shape.corners[120 + 50 + 120 + 25]);
  });

  it("knows how much of a corner is left, how far the next one is", () => {
    expect(shape.cornerLeft[125]).toBeGreaterThan(shape.cornerLeft[160]);
    expect(shape.cornerLeft[160]).toBeGreaterThan(0);
    expect(shape.toCorner[20]).toBeGreaterThan(shape.toCorner[100]);
    expect(shape.toCorner[145]).toBe(0);
  });
});

describe("the speed plan", () => {
  const line = stadium();

  it("a kart turns a tighter bend slower, a kart with more handling faster", () => {
    const slow = turnRate(kart(Difficulty.cc200, 0, 1, line, 1));
    const sharp = turnRate(kart(Difficulty.cc200, 0, 1, line, 6));
    expect(cornerSpeed(1 / 40, slow)).toBeLessThan(cornerSpeed(1 / 120, slow));
    expect(cornerSpeed(1 / 60, slow)).toBeLessThan(cornerSpeed(1 / 60, sharp));
  });

  it("is lower in the corners, and comes down before them (the brakes)", () => {
    const plan = speedPlan(line, kart(Difficulty.cc200, 0, 1, line));
    const corner = plan[145];
    expect(corner).toBeLessThan(2.6);
    expect(plan[60]).toBeGreaterThan(corner * 1.5);
    // (just before the corner: between the two, going down)
    expect(plan[110]).toBeLessThan(plan[100]);
    expect(plan[110]).toBeGreaterThanOrEqual(corner - 0.01);
  });

  it("brakes later with stronger brakes (per map px: a slower engine class)", () => {
    const fast = speedPlan(line, kart(Difficulty.cc200, 0, 1, line));
    const slow = speedPlan(line, kart(Difficulty.cc50, 0, 1, line));
    expect(slow[100]).toBeLessThan(fast[100]);
  });
});

describe("an AI before and in a corner", () => {
  const line = stadium();

  it("brakes before the corner when it comes too fast (200cc)", () => {
    const racer = kart(Difficulty.cc200, 116, 2.7, line);
    const actions = getAiActions(racer, line, 2.6);
    expect(actions[MoveAction.go_backward]).toBe(true);
    expect(actions[MoveAction.go_forward]).toBeFalsy();
  });

  it("accelerates on the straight, far from the corner", () => {
    const racer = kart(Difficulty.cc200, 20, 2, line);
    expect(getAiActions(racer, line, 2.6)[MoveAction.go_forward]).toBe(true);
  });

  it("hops into a drift at the entry of a long corner (200cc)", () => {
    const racer = kart(Difficulty.cc200, 118, 1.6, line);
    // (already turning in: the target is to the corner's side)
    racer.rotation += 2;
    const actions = getAiActions(racer, line, 2.6);
    expect(actions[MoveAction.jump]).toBe(true);
    expect(actions[MoveAction.turn_left]).toBe(true);
    expect(racer.ai.drift).toBe(1);
  });

  it("does not drift in 50cc, nor on a straight", () => {
    const slow = kart(Difficulty.cc50, 118, 1, line);
    expect(getAiActions(slow, line, 1.15)[MoveAction.jump]).toBeFalsy();
    const straight = kart(Difficulty.cc200, 40, 2, line);
    expect(getAiActions(straight, line, 2.6)[MoveAction.jump]).toBeFalsy();
  });

  it("lets a drift go when it has turned too far (the target on the other side)", () => {
    const racer = kart(Difficulty.cc200, 130, 1.6, line);
    racer.ai.drift = 1;
    racer.ai.driftTicks = 30;
    racer.status = RacerStatus.drifting;
    racer.driftDirection = RotateDirection.left;
    racer.driftingTime = performance.now() - 300;
    racer.rotation += 60;
    const actions = getAiActions(racer, line, 2.6);
    expect(actions[MoveAction.jump]).toBeFalsy();
    expect(racer.ai.drift).toBe(0);
  });

  it("after a wall, comes back to the line before aiming far ahead", () => {
    // (off the line to the inside of the corner, the far target across it)
    const racer = kart(Difficulty.cc200, 130, 0.5, line);
    racer.againstWall = true;
    getAiActions(racer, line, 2.6);
    expect(racer.ai.rejoinTicks).toBeGreaterThan(0);
  });
});
