import { propModel } from "./hub-props";

describe("hub props: the windmill's sails", () => {
  const geometry = propModel("windmill");
  const position = geometry?.getAttribute("position");
  const spin = geometry?.getAttribute("hubSpin");

  it("marks the hub and the sails (and only them) as spinning", () => {
    expect(position).toBeTruthy();
    expect(spin).toBeTruthy();
    let spinning = 0;
    for (let i = 0; i < (spin?.count ?? 0); i++) {
      const marked = spin?.getX(i) === 1;
      spinning += marked ? 1 : 0;
      // (the spinning part in front of the tower, the tower behind)
      if (marked) {
        expect(position?.getY(i)).toBeGreaterThanOrEqual(6);
      } else {
        expect(position?.getY(i)).toBeLessThan(9);
      }
    }
    expect(spinning).toBeGreaterThan(0);
    expect(spinning).toBeLessThan(spin?.count ?? 0);
  });

  it("turns the sails clear of the tower and the ground at any angle", () => {
    for (let i = 0; i < (spin?.count ?? 0); i++) {
      if (spin?.getX(i) !== 1) {
        continue;
      }
      const x = position?.getX(i) ?? 0;
      const y = position?.getY(i) ?? 0;
      const arm = Math.hypot(x, (position?.getZ(i) ?? 0) - 30);
      // (the lowest the vertex goes: well above the ground, a kart passes under)
      expect(30 - arm).toBeGreaterThan(12);
      // (off the axis: in front of the tower, at most 8.4 wide above its foot)
      if (arm > 1.5) {
        expect(y).toBeGreaterThan(8.4);
      }
    }
  });

  it("has no spinning part on the other props", () => {
    expect(propModel("oak")?.getAttribute("hubSpin")).toBeUndefined();
  });
});
