import {
  HUB_TRAMPLE,
  TRAMPLE_GLSL,
  TRAMPLE_MAX,
  TRAMPLE_RECOVER,
  TRAMPLE_STEP,
  TrampleTrail,
} from "./hub-trample";

/** Drives the trail east at `speed` px/s for `seconds` (60 frames a second) */
function drive(
  trail: TrampleTrail,
  from: number,
  speed: number,
  seconds: number,
  grounded = true
): number {
  let x = from;
  for (let k = 0; k < Math.round(seconds * 60); k++) {
    x += speed / 60;
    trail.advance(1 / 60, x, 100, grounded);
  }
  return x;
}

describe("TrampleTrail", () => {
  it("lays its points behind the kart, the way it went, the newest first", () => {
    const trail = new TrampleTrail();
    trail.advance(1 / 60, 0, 100, true);
    const x = drive(trail, 0, 300, 0.5);
    const [kart, newest] = HUB_TRAMPLE.uTrample.value;
    // (the kart now, in world coordinates: y = -map y; pressing the hardest, east)
    expect(kart.x).toBeCloseTo(x);
    expect(kart.y).toBeCloseTo(-100);
    expect(kart.z).toBeCloseTo(1);
    expect(kart.w).toBeCloseTo(0);
    expect(newest.x).toBeLessThanOrEqual(x);
    expect(trail.points.length).toBe(Math.floor(0.5 / TRAMPLE_STEP));
    expect(HUB_TRAMPLE.uTrampleCount.value).toBe(trail.points.length + 1);
    const box = HUB_TRAMPLE.uTrampleBox.value;
    expect(box.x).toBeLessThan(trail.points.at(-1).x);
    expect(box.z).toBeGreaterThan(x);
  });

  it("presses less slowly, not at all in the air", () => {
    const trail = new TrampleTrail();
    trail.advance(1 / 60, 0, 100, true);
    drive(trail, 0, 60, 0.3);
    expect(HUB_TRAMPLE.uTrample.value[0].z).toBeCloseTo(0.25);
    drive(trail, 18, 300, 0.2, false);
    expect(HUB_TRAMPLE.uTrample.value[0].z).toBe(0);
  });

  it("lets the blades stand up again", () => {
    const trail = new TrampleTrail();
    trail.advance(1 / 60, 0, 100, true);
    const x = drive(trail, 0, 300, 0.3);
    expect(trail.pressAt(0)).toBeGreaterThan(0.8);
    // (stopped: nothing laid any more, the old ones fade out and go)
    for (let k = 0; k < Math.ceil(TRAMPLE_RECOVER * 60) + 2; k++) {
      trail.advance(1 / 60, x, 100, true);
    }
    expect(trail.points.every((_, k) => trail.pressAt(k) < 0.05)).toBe(true);
    expect(HUB_TRAMPLE.uTrample.value[0].z).toBe(0);
  });

  it("keeps at most its points, none on the small devices", () => {
    const long = new TrampleTrail(3);
    long.advance(1 / 60, 0, 0, true);
    drive(long, 0, 200, 2);
    expect(long.points.length).toBeLessThanOrEqual(3);
    const none = new TrampleTrail(0);
    none.advance(1 / 60, 0, 0, true);
    drive(none, 0, 200, 1);
    expect(none.points.length).toBe(0);
    expect(HUB_TRAMPLE.uTrampleCount.value).toBe(1);
    expect(HUB_TRAMPLE.uTrample.value[TRAMPLE_MAX - 1].x).toBe(-1e6);
  });

  it("forgets its trail on a teleport", () => {
    const trail = new TrampleTrail();
    trail.advance(1 / 60, 0, 100, true);
    drive(trail, 0, 300, 0.5);
    trail.advance(1 / 60, 5000, 5000, true);
    expect(trail.points.length).toBe(0);
    expect(HUB_TRAMPLE.uTrample.value[0].z).toBe(0);
  });

  it("declares its uniforms for the shaders", () => {
    expect(TRAMPLE_GLSL).toContain(`uniform vec4 uTrample[${TRAMPLE_MAX}]`);
    expect(TRAMPLE_GLSL).toContain("vec2 hubTrample(vec2 xy)");
  });
});
