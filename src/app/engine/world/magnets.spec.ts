import {
  CARRY_DESCEND,
  CARRY_GRAB,
  CARRY_FLIGHT,
  CARRY_RELEASE,
  CarryPath,
  carryPose,
} from "./magnets";

describe("carryPose", () => {
  const path: CarryPath = {
    from: { x: 0, y: 0, z: 2 },
    to: { x: 100, y: 50, z: 10 },
    top: 30,
  };

  it("waits for the magnet where the kart left the road", () => {
    expect(carryPose(path, 0)).toEqual({ x: 0, y: 0, z: 2, progress: 0 });
    expect(carryPose(path, CARRY_DESCEND - 1).x).toBe(0);
  });

  it("is lifted, then carried over the highest ground on the way", () => {
    expect(carryPose(path, CARRY_DESCEND + CARRY_GRAB - 1).z).toBeGreaterThan(
      2
    );
    const middle = carryPose(
      path,
      CARRY_DESCEND + CARRY_GRAB + CARRY_FLIGHT / 2
    );
    expect(middle.x).toBeCloseTo(50);
    expect(middle.y).toBeCloseTo(25);
    expect(middle.z).toBeGreaterThan(path.top);
  });

  it("is put down on the road at the end", () => {
    const end = carryPose(path, CARRY_RELEASE);
    expect(end).toEqual({ x: 100, y: 50, z: 10, progress: 1 });
  });
});
