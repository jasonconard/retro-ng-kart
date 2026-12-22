import {
  beamPhase,
  clearsBeam,
  CRUSHER_FALL,
  CRUSHER_TOP,
  CRUSHER_WARN,
  crusherState,
  CrusherTrap,
  cycleTime,
  dangerDuring,
  exitPoints,
  firingState,
  inRect,
  laserBeams,
  laserState,
  LaserTrap,
  LASER_STACK,
  LASER_WARN,
  rayCircle,
  rayRect,
  raySegment,
  segmentDistance,
  segmentsCross,
  touchesBeam,
  walkerState,
  WalkerTrap,
} from "./trap";

describe("trap timing", () => {
  it("loops on the period, shifted by the phase (negative times too)", () => {
    expect(cycleTime(0, 1000)).toBe(0);
    expect(cycleTime(2500, 1000)).toBe(500);
    expect(cycleTime(2500, 1000, 300)).toBe(200);
    expect(cycleTime(-100, 1000)).toBe(900);
  });

  it("fires at the start of the loop, warns just before", () => {
    expect(firingState(100, 3000, 1000)).toEqual({ firing: true, warning: 0 });
    expect(firingState(1500, 3000, 1000)).toEqual({
      firing: false,
      warning: 0,
    });
    const warn = firingState(3000 - LASER_WARN / 2, 3000, 1000);
    expect(warn.firing).toBe(false);
    expect(warn.warning).toBeCloseTo(0.5);
  });

  it("staggers side by side beams, not stacked ones", () => {
    const laser: LaserTrap = {
      type: "laser",
      a: [0, 0],
      b: [0, 100],
      period: 3000,
      on: 500,
      phase: 100,
      beams: 3,
      spacing: 20,
      stagger: 200,
    };
    expect(beamPhase(laser, 2)).toBe(500);
    expect(laserState(laser, 150, 0).firing).toBe(true);
    expect(laserState(laser, 150, 2).firing).toBe(false);
    expect(beamPhase({ ...laser, spacing: 0 }, 2)).toBe(100);
  });

  it("moves a crusher: down, rising, up, warning, falling, then slams", () => {
    const crusher: CrusherTrap = {
      type: "crusher",
      x: 0,
      y: 0,
      width: 40,
      depth: 40,
      period: 4000,
      down: 500,
    };
    expect(crusherState(crusher, 100)).toEqual(
      expect.objectContaining({ stage: "down", height: 0 })
    );
    const rising = crusherState(crusher, 900);
    expect(rising.stage).toBe("rising");
    expect(rising.height).toBeGreaterThan(0);
    expect(rising.height).toBeLessThan(CRUSHER_TOP);
    expect(crusherState(crusher, 2500)).toEqual(
      expect.objectContaining({ stage: "up", height: CRUSHER_TOP })
    );
    expect(
      crusherState(crusher, 4000 - CRUSHER_FALL - CRUSHER_WARN / 2).stage
    ).toBe("warning");
    const falling = crusherState(crusher, 4000 - CRUSHER_FALL / 2);
    expect(falling.stage).toBe("falling");
    expect(falling.height).toBeLessThan(CRUSHER_TOP);
    expect(crusherState(crusher, 4000).stage).toBe("down");
  });

  it("keeps a short crusher loop in order", () => {
    const crusher: CrusherTrap = {
      type: "crusher",
      x: 0,
      y: 0,
      width: 40,
      depth: 40,
      period: 1500,
    };
    let last = -1;
    for (let t = 1499; t >= 0; t -= 10) {
      const height = crusherState(crusher, t).height;
      expect(height).toBeGreaterThanOrEqual(0);
      expect(height).toBeLessThanOrEqual(CRUSHER_TOP);
      last = height;
    }
    expect(last).toBe(0);
  });
});

describe("laser beams", () => {
  const base: LaserTrap = {
    type: "laser",
    a: [100, 0],
    b: [100, 120],
    period: 3000,
    on: 1000,
  };

  it("stacks beams by default, spreads them along the corridor with a spacing", () => {
    const stacked = laserBeams({ ...base, beams: 3 });
    expect(stacked.map((beam) => beam.z)).toEqual([
      3,
      3 + LASER_STACK,
      3 + 2 * LASER_STACK,
    ]);
    const spread = laserBeams({ ...base, beams: 2, spacing: 30 });
    expect(spread.map((beam) => beam.a[0])).toEqual([115, 85]);
    expect(spread.every((beam) => beam.z === 3)).toBe(true);
    expect(laserBeams({ ...base, beams: 9 }).length).toBe(3);
  });

  it("touches a kart close to it or driving through it in one tick", () => {
    expect(touchesBeam([90, 50], [98, 50], base.a, base.b)).toBe(true);
    expect(touchesBeam([90, 50], [94, 50], base.a, base.b)).toBe(false);
    expect(touchesBeam([90, 50], [110, 50], base.a, base.b)).toBe(true);
    // (past its end: the wall)
    expect(touchesBeam([90, 140], [110, 140], base.a, base.b)).toBe(false);
  });

  it("lets a hop clear a low beam, never a high one", () => {
    expect(clearsBeam(3, 0, false)).toBe(false);
    expect(clearsBeam(3, 0, true)).toBe(true);
    expect(clearsBeam(7.5, 1.3, true)).toBe(false);
    expect(clearsBeam(7.5, 7, false)).toBe(true);
    expect(clearsBeam(12, 0, false)).toBe(true);
  });
});

describe("trap geometry", () => {
  it("measures distances to segments, finds crossings", () => {
    expect(segmentDistance([5, 5], [0, 0], [10, 0])).toBe(5);
    expect(segmentDistance([15, 0], [0, 0], [10, 0])).toBe(5);
    expect(segmentsCross([5, -5], [5, 5], [0, 0], [10, 0])).toBe(true);
    expect(segmentsCross([15, -5], [15, 5], [0, 0], [10, 0])).toBe(false);
  });

  it("tells a point in a rectangle and the ways out of it, nearest first", () => {
    const rect = { x: 50, y: 50, width: 40, depth: 20 };
    expect(inRect([60, 55], rect)).toBe(true);
    expect(inRect([72, 50], rect)).toBe(false);
    expect(inRect([72, 50], rect, 4)).toBe(true);
    expect(exitPoints([65, 50], rect, 2)[0]).toEqual([72, 50]);
    expect(exitPoints([50, 44], rect, 2)[0]).toEqual([50, 38]);
  });

  it("casts rays at segments, rectangles and circles", () => {
    expect(raySegment([0, 0], [1, 0], [10, -5], [10, 5])).toBe(10);
    expect(raySegment([0, 0], [-1, 0], [10, -5], [10, 5])).toBeNull();
    expect(raySegment([0, 0], [1, 0], [10, 1], [10, 5])).toBeNull();
    const rect = { x: 50, y: 0, width: 20, depth: 20 };
    expect(rayRect([0, 0], [1, 0], rect)).toEqual([40, 60]);
    expect(rayRect([0, 30], [1, 0], rect)).toBeNull();
    expect(rayRect([100, 0], [1, 0], rect)).toBeNull();
    const span = rayCircle([0, 0], [0, 1], [0, 50], 10);
    expect(span?.[0]).toBeCloseTo(40);
    expect(span?.[1]).toBeCloseTo(60);
    expect(rayCircle([20, 0], [0, 1], [0, 50], 10)).toBeNull();
  });

  it("finds a danger in a time window", () => {
    const on = (t: number) => t >= 500 && t < 600;
    expect(dangerDuring(on, 0, 400)).toBe(false);
    expect(dangerDuring(on, 450, 700)).toBe(true);
    expect(dangerDuring(on, 0, 550)).toBe(true);
  });
});

describe("a walker (the gala's waiters)", () => {
  const trap: WalkerTrap = {
    type: "walker",
    a: [0, 0],
    b: [0, 100],
    period: 10_000,
    pause: 1000,
  };

  it("walks from a to b, rests, walks back, rests: the race clock's, the same for all", () => {
    expect(walkerState(trap, 0)).toMatchObject({ x: 0, y: 0, moving: true });
    const half = walkerState(trap, 2000);
    expect(half.y).toBeCloseTo(50);
    expect(half.dy).toBe(1);
    expect(walkerState(trap, 4500)).toMatchObject({ y: 100, moving: false });
    const back = walkerState(trap, 7000);
    expect(back.y).toBeCloseTo(50);
    expect(back.dy).toBe(-1);
    expect(walkerState(trap, 9500)).toMatchObject({ y: 0, moving: false });
    expect(walkerState(trap, 12_000)).toEqual(walkerState(trap, 2000));
  });
});
