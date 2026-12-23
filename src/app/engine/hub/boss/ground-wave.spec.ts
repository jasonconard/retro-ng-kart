import { JUMP_DURATION } from "../../models/racer";
import { CUE_TIME, GroundWave } from "./ground-wave";

const TICK = 1000 / 60;
const SPEED = 0.13;
const REACH = 150;

/** A wave past a kart `away` px off, driving at `speed` px a tick from the wave (< 0:
 * toward it), hopping `after` ms past the cue (null: never) */
function run(away: number, speed: number, after: number | null) {
  const wave = new GroundWave(0, 0, SPEED, REACH);
  let x = away;
  let cued = -1;
  let hit = false;
  for (let t = 0; t < 1600; t += TICK) {
    x += speed;
    const hopping =
      after !== null &&
      cued >= 0 &&
      t >= cued + after &&
      t < cued + after + JUMP_DURATION;
    const radius = t * SPEED;
    const step = wave.step(t, TICK, radius <= REACH + 30 ? radius : 0, {
      x,
      y: 0,
      vx: speed,
      vy: 0,
      airborne: false,
      hopping,
    });
    if (step.cue && cued < 0) {
      cued = t;
    }
    hit ||= step.hit;
  }
  return { cued, hit };
}

describe("a wave on the ground", () => {
  it("strikes a kart that stays on the ground, told before", () => {
    const { cued, hit } = run(100, 0, null);
    expect(hit).toBe(true);
    expect(100 / SPEED - cued).toBeGreaterThan(CUE_TIME - 2 * TICK);
  });

  it("is cleared by any hop from the cue on: at once, or half a second late", () => {
    // (still, driving away from it: it comes from behind; toward it)
    for (const speed of [0, 0.9, -1.6]) {
      for (let after = 0; after <= 550; after += 50) {
        expect(run(105, speed, after).hit).toBe(false);
      }
    }
  });

  it("is not cleared by a hop far too late", () => {
    expect(run(100, 0, 900).hit).toBe(true);
  });

  it("says nothing to a kart it won't reach", () => {
    expect(run(200, 0, null)).toEqual({ cued: -1, hit: false });
  });

  it("strikes once, its clock moved by a pause", () => {
    const wave = new GroundWave(0, 0, SPEED, REACH);
    const prey = { x: 50, y: 0, vx: 0, vy: 0, airborne: false };
    let hits = 0;
    for (let t = 0; t < 420; t += TICK) {
      hits += wave.step(t, TICK, t * SPEED, prey).hit ? 1 : 0;
    }
    wave.shift(5000);
    expect(hits).toBe(0);
    for (let t = 420; t < 1100; t += TICK) {
      hits += wave.step(t + 5000, TICK, t * SPEED, prey).hit ? 1 : 0;
    }
    expect(hits).toBe(1);
  });
});
