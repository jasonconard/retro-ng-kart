import { Vector3 } from "three";
import {
  FAUNA_TRACKS,
  FaunaTracker,
  faunaBearing,
  faunaSeedGuess,
} from "./hub-fauna-track";
import { faunaReach } from "./hub-props";

describe("Suivi des animaux découverts", () => {
  it("keeps every member within its prop's reach (the shaders' motions)", () => {
    const point = new Vector3();
    for (const [type, track] of Object.entries(FAUNA_TRACKS)) {
      const reach = faunaReach(type) || 12;
      for (const seed of [0.03, 0.31, 0.52, 0.77, 0.98]) {
        for (let t = 0; t < 200; t += 3.7) {
          for (let k = 0; k < track.members; k++) {
            track.at(k, seed, t, 0, point);
            expect(point.length()).toBeLessThanOrEqual(reach);
          }
        }
      }
    }
  });

  it("follows one bird of the flock, the nearest to the kart, as it flies", () => {
    const tracker = new FaunaTracker();
    const spot = { x: 5000, y: 3000, prop: "birds", scale: 1.5, rotation: 0.4 };
    tracker.watch(spot, 20, 0.37);
    tracker.update(10, 0, 5000, -3000, 20);
    const first = { ...tracker.focus };
    const flat = Math.hypot(first.x - 5000, first.y + 3000);
    // (on its ring round the foot, high up: not the foot itself)
    expect(flat).toBeGreaterThan(40 * 1.5);
    expect(flat).toBeLessThan(100 * 1.5);
    expect(first.z).toBeGreaterThan(20 + 60 * 1.5);
    expect(first.radius).toBeCloseTo(FAUNA_TRACKS["birds"].radius * 1.5);
    // (a moment later: the same bird, a little further along)
    tracker.update(10.2, 0, 5000, -3000, 20);
    const moved = Math.hypot(
      tracker.focus.x - first.x,
      tracker.focus.y - first.y
    );
    expect(moved).toBeGreaterThan(1);
    expect(moved).toBeLessThan(12);
  });

  it("watches the fish leaping, else the next one to leap", () => {
    const { rank } = FAUNA_TRACKS["fish"];
    // (seed 0: fish 0 leaps at the start of its cycle, fish 1 0.47 of a cycle later)
    expect(rank!(0, 0, 0.3)).toBeLessThan(rank!(1, 0, 0.3));
    expect(rank!(1, 0, 4)).toBeLessThan(rank!(0, 0, 4));
    expect(rank!(1, 0, 5)).toBe(-1);
  });

  it("stands on a farm animal turned and scaled with its prop", () => {
    const tracker = new FaunaTracker();
    tracker.watch({ x: 100, y: 200, prop: "livestock", scale: 2 }, 9.5, 0.5);
    tracker.update(0, 0, 0, 0, 0);
    expect(tracker.focus.x).toBeCloseTo(100);
    expect(tracker.focus.y).toBeCloseTo(-200 + 1.2);
    expect(tracker.focus.z).toBeCloseTo(9.5 + 8.6);
    tracker.stop();
    expect(tracker.active).toBe(false);
  });

  it("guesses a seed in 0..1", () => {
    const seed = faunaSeedGuess(12_345.6, -6789.2);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThan(1);
  });

  it("points at the animal as the camera sees the ground", () => {
    const right = new Vector3(1, 0, 0);
    const forward = new Vector3(0, 0.8, -0.6);
    // (ahead: up; to the right: a quarter turn clockwise; behind: half a turn)
    expect(faunaBearing(0, 50, right, forward)).toBeCloseTo(0);
    expect(faunaBearing(50, 0, right, forward)).toBeCloseTo(Math.PI / 2);
    expect(Math.abs(faunaBearing(0, -50, right, forward))).toBeCloseTo(Math.PI);
    expect(faunaBearing(-50, 0, right, forward)).toBeCloseTo(-Math.PI / 2);
    // (looking straight down: the screen's top is the camera's up)
    expect(faunaBearing(50, 0, right, new Vector3(0, 0, -1))).toBeCloseTo(
      Math.PI / 2
    );
  });
});
