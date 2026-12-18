import { bounceOff, surfaceNormal } from "./bounce";

describe("bounce (shooting star)", () => {
  it("a straight wall: its normal out of it", () => {
    const n = surfaceNormal(11, 0, (x) => x >= 10);
    expect(n!.x).toBeCloseTo(-1, 6);
    expect(n!.y).toBeCloseTo(0, 6);
  });

  it("45° into a straight wall: the mirror angle out, speed kept", () => {
    const s = Math.SQRT1_2 * 4;
    const r = bounceOff(11, 0, s, s, (x) => x >= 10);
    expect(r.vx).toBeCloseTo(-s, 6);
    expect(r.vy).toBeCloseTo(s, 6);
  });

  it("a slanted wall: off its slant, not back the way it came", () => {
    // (the wall y >= x: a star going +y bounces off along +x)
    const r = bounceOff(5, 6, 0, 4, (x, y) => y >= x);
    expect(r.vx).toBeCloseTo(4, 6);
    expect(r.vy).toBeCloseTo(0, 6);
  });

  it("solid all round or nothing to tell: straight back", () => {
    expect(bounceOff(0, 0, 3, 1, () => true)).toEqual({ vx: -3, vy: -1 });
    expect(bounceOff(0, 0, 3, 1, () => false)).toEqual({ vx: -3, vy: -1 });
  });
});
