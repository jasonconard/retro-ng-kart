import {
  SURF_LEAN_MAX,
  SURF_OFF,
  SURF_ON,
  stepSurf,
  surfMotion,
  surfs,
  turnTo,
} from "./wukong-surf";

const DT = 1 / 60;

/** `seconds` of frames moving at `speed` px a ms along `way` (or turning `turn` rad a s) */
function ride(
  m: ReturnType<typeof surfMotion>,
  speed: number,
  seconds: number,
  way: number,
  turn = 0
) {
  let x = m.x ?? 0;
  let y = m.y ?? 0;
  let a = way;
  stepSurf(m, x, y, DT);
  for (let t = 0; t < seconds; t += DT) {
    a += turn * DT;
    x += Math.sin(a) * speed * DT * 1000;
    y += Math.cos(a) * speed * DT * 1000;
    stepSurf(m, x, y, DT);
  }
  return m;
}

describe("Wukong surfing his cloud", () => {
  it("surfs above SURF_ON, stands again under SURF_OFF, never flickering in between", () => {
    expect(surfs(SURF_ON, false)).toBe(true);
    expect(surfs(SURF_ON - 0.001, false)).toBe(false);
    const between = (SURF_ON + SURF_OFF) / 2;
    expect(surfs(between, true)).toBe(true);
    expect(surfs(between, false)).toBe(false);
    expect(surfs(SURF_OFF, true)).toBe(false);
  });

  it("rides as he roams (0.1 px a ms), stands while he casts (still)", () => {
    const m = ride(surfMotion(), 0.1, 1, 0);
    expect(m.surfing).toBe(true);
    expect(m.speed).toBeCloseTo(0.1, 2);
    ride(m, 0, 1, 0);
    expect(m.surfing).toBe(false);
    expect(m.speed).toBeLessThan(SURF_OFF);
  });

  it("turns to his true way, not at once", () => {
    const m = ride(surfMotion(0), 0.1, 0.5, 0);
    expect(m.way).toBeCloseTo(0, 3);
    // (now going +x: PI / 2)
    ride(m, 0.1, 0.1, Math.PI / 2);
    expect(m.way).toBeGreaterThan(0.1);
    expect(m.way).toBeLessThan(Math.PI / 2 - 0.2);
    ride(m, 0.1, 1, Math.PI / 2);
    expect(m.way).toBeCloseTo(Math.PI / 2, 2);
  });

  it("leans into the turns (+: a left turn, his way growing), at most SURF_LEAN_MAX", () => {
    const left = ride(surfMotion(), 0.1, 1.5, 0, 1.2);
    expect(left.lean).toBeGreaterThan(0.05);
    const right = ride(surfMotion(), 0.1, 1.5, 0, -1.2);
    expect(right.lean).toBeLessThan(-0.05);
    const hard = ride(surfMotion(), 0.15, 1.5, 0, 3.5);
    expect(hard.lean).toBeLessThanOrEqual(SURF_LEAN_MAX + 1e-9);
    // (straight again: upright)
    ride(left, 0.1, 1.5, left.way);
    expect(Math.abs(left.lean)).toBeLessThan(0.01);
  });

  it("takes a teleport for no move", () => {
    const m = ride(surfMotion(), 0.1, 1, 0);
    stepSurf(m, (m.x ?? 0) + 200, m.y ?? 0, DT);
    expect(m.surfing).toBe(false);
    expect(m.speed).toBe(0);
  });

  it("turns his drawn yaw the shortest way, at most `rate`", () => {
    expect(turnTo(0, 1, 2, 0.1)).toBeCloseTo(0.2);
    expect(turnTo(3, -3, 10, 0.01)).toBeCloseTo(3.1);
    expect(turnTo(0, 0.05, 2, 0.1)).toBeCloseTo(0.05);
  });
});
