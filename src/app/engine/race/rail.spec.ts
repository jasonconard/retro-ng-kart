import { Driver } from "../models/driver";
import { Racer } from "../models/racer";
import { RacingLine } from "../ai/racing-line";
import { onRail, railStep } from "./rail";
import { topSpeed } from "./kart-items";

function kart(stats: Partial<Driver["stats"]>, x = 0, y = 0): Racer {
  const racer = new Racer({
    driver: {
      stats: {
        speed: 3,
        traction: 3,
        handling: 3,
        weight: 3,
        acceleration: 3,
        ...stats,
      },
    } as Driver,
    rotation: 0,
    difficulty: 100,
  });
  racer.x = x;
  racer.y = y;
  racer.fallStart = -1;
  return racer;
}

/** A square loop, 400 px a side, its corners at (0, 0) .. (400, 400) */
function squareLine(): RacingLine {
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i < 100; i++) points.push({ x: 0, y: i * 4 });
  for (let i = 0; i < 100; i++) points.push({ x: i * 4, y: 400 });
  for (let i = 0; i < 100; i++) points.push({ x: 400, y: 400 - i * 4 });
  for (let i = 0; i < 100; i++) points.push({ x: 400 - i * 4, y: 0 });
  return { points, clearance: points.map(() => 30) } as RacingLine;
}

function ride(racer: Racer, line: RacingLine | null, ticks: number) {
  const push = (dx: number, dy: number) => {
    racer.x += dx;
    racer.y += dy;
  };
  for (let t = 0; t < ticks; t++) {
    railStep(racer, line, 1000 + t, push);
  }
}

describe("rail (comet, elek ball)", () => {
  it("only with a comet or an elek ball, and a line", () => {
    const racer = kart({});
    const line = squareLine();
    expect(onRail(racer, line, 1000)).toBe(false);
    racer.cometUntil = 3000;
    expect(onRail(racer, line, 1000)).toBe(true);
    // (a battle: no line, the kart keeps its wheels)
    expect(railStep(racer, null, 1000, () => undefined)).toBe(false);
    racer.cometUntil = -1;
    racer.elekUntil = 6000;
    expect(onRail(racer, line, 1000)).toBe(true);
    expect(onRail(racer, line, 7000)).toBe(false);
  });

  it("rides the middle round the corners, back on it from aside", () => {
    const racer = kart({}, 12, 40);
    racer.bonus = 2;
    racer.cometUntil = 1e9;
    const line = squareLine();
    let worst = 0;
    ride(racer, line, 30);
    for (let t = 0; t < 400; t++) {
      ride(racer, line, 1);
      const off = Math.min(
        Math.abs(racer.x),
        Math.abs(racer.x - 400),
        Math.abs(racer.y),
        Math.abs(racer.y - 400)
      );
      worst = Math.max(worst, off);
    }
    expect(worst).toBeLessThan(0.5);
    // (at its top speed times the boost)
    expect(racer.speed).toBeCloseTo(topSpeed(racer) * 2, 2);
  });

  it("the same way whatever the handling, grip and weight", () => {
    const line = squareLine();
    const a = kart({ handling: 0, traction: 0, weight: 0 }, 5, 20);
    const b = kart({ handling: 6, traction: 6, weight: 6 }, 5, 20);
    for (const racer of [a, b]) {
      racer.bonus = 1.5;
      racer.elekUntil = 1e9;
      racer.speed = 1;
      ride(racer, line, 200);
    }
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.y).toBeCloseTo(b.y, 6);
    expect(a.rotation).toBeCloseTo(b.rotation, 6);
    // (its top speed still counts)
    const fast = kart({ speed: 6 }, 5, 20);
    fast.bonus = 1.5;
    fast.elekUntil = 1e9;
    fast.speed = 1;
    ride(fast, line, 200);
    expect(fast.speed).toBeGreaterThan(a.speed);
  });

  it("a jump: on at full speed, the line far under the kart (never held back)", () => {
    // (straight on, its line 80 px lower past y = 100)
    const points = Array.from({ length: 120 }, (_, i) => ({ x: 0, y: i * 5 }));
    const line = {
      points,
      clearance: points.map(() => 30),
      heights: points.map(({ y }) => (y < 100 ? 100 : 20)),
    } as unknown as RacingLine;
    const racer = kart({});
    racer.cometUntil = 1e6;
    racer.bonus = 2;
    racer.h = 100;
    let slowest = Infinity;
    for (let t = 0; t < 80; t++) {
      racer.airborne = racer.y >= 100;
      const from = racer.y;
      railStep(racer, line, 1000 + t, (dx, dy) => {
        racer.x += dx;
        racer.y += dy;
      });
      if (racer.airborne) {
        slowest = Math.min(slowest, racer.y - from);
      }
    }
    expect(racer.airborne).toBe(true);
    expect(slowest).toBeGreaterThan(topSpeed(racer) * 2 * 0.95);
  });
});
