import {
  BLADE_LOW,
  FLAME_GROW,
  FLAME_WARN,
  FlameTrap,
  flameHits,
  flameJet,
  flameReach,
  flameState,
  pendulumCrossing,
  pendulumHits,
  pendulumState,
  PendulumTrap,
  SHURIKEN_WARN,
  shurikenHits,
  shurikensAt,
  shurikenWarning,
  ShurikenTrap,
  TRAPDOOR_SWING,
  TRAPDOOR_WARN,
  trapdoorHole,
  trapdoorState,
  trapdoorSwallows,
  TrapdoorTrap,
} from "./castle-trap";
import { KART_TOP } from "./trap";

describe("castle traps: pendulum", () => {
  // (swings along x, across a corridor running along y)
  const blade: PendulumTrap = {
    type: "pendulum",
    x: 100,
    y: 200,
    angle: 0,
    reach: 20,
    period: 2000,
  };

  it("swings from one side to the other on its period, low in the middle", () => {
    const middle = pendulumState(blade, 0);
    expect(middle.offset).toBeCloseTo(0);
    expect(middle.height).toBeCloseTo(BLADE_LOW);
    expect(pendulumState(blade, 500).offset).toBeCloseTo(20);
    expect(pendulumState(blade, 1500).offset).toBeCloseTo(-20);
    expect(pendulumState(blade, 2500).offset).toBeCloseTo(20);
    // (higher at the ends of its swing, fastest in the middle)
    expect(pendulumState(blade, 500).height).toBeGreaterThan(middle.height + 5);
    expect(middle.speed).toBeGreaterThan(pendulumState(blade, 450).speed);
  });

  it("hits a kart under the blade, not one on the other side or high up", () => {
    expect(pendulumHits(blade, 0, [100, 200])).toBe(true);
    expect(pendulumHits(blade, 0, [100, 210])).toBe(false);
    // (the blade is on the +x side at 500 ms)
    expect(pendulumHits(blade, 500, [80, 200])).toBe(false);
    expect(pendulumHits(blade, 0, [100, 200], KART_TOP)).toBe(false);
  });

  it("turns with its angle", () => {
    const across: PendulumTrap = { ...blade, angle: 90 };
    // (swings along y now: at 250 ms, toward +y; high at the ends)
    expect(pendulumHits(across, 250, [100, 200])).toBe(false);
    expect(pendulumHits(across, 250, [100, 214])).toBe(true);
  });

  it("finds where a kart driving up the corridor crosses the swing", () => {
    const crossing = pendulumCrossing(blade, [105, 260], [0, -1]);
    expect(crossing?.distance).toBeCloseTo(60);
    expect(crossing?.offset).toBeCloseTo(5);
    expect(pendulumCrossing(blade, [105, 260], [1, 0])).toBeNull();
    expect(pendulumCrossing(blade, [105, 160], [0, -1])).toBeNull();
  });
});

describe("castle traps: trapdoor", () => {
  const hatch: TrapdoorTrap = {
    type: "trapdoor",
    x: 50,
    y: 50,
    width: 30,
    depth: 20,
    period: 3000,
    open: 1000,
    exit: [100, 50],
  };

  it("opens at the start of the loop, rattles before", () => {
    expect(trapdoorState(hatch, 0).stage).toBe("open");
    expect(trapdoorState(hatch, TRAPDOOR_SWING / 2).open).toBeCloseTo(0.5);
    expect(trapdoorState(hatch, 500).open).toBe(1);
    expect(trapdoorState(hatch, 1500).stage).toBe("closed");
    const warning = trapdoorState(hatch, 3000 - TRAPDOOR_WARN / 2);
    expect(warning.stage).toBe("warning");
    expect(warning.warning).toBeCloseTo(0.5);
    expect(trapdoorHole(hatch, 500)).toBe(true);
    expect(trapdoorHole(hatch, 2000)).toBe(false);
  });

  it("swallows a kart on it while open, not one jumping or beside it", () => {
    expect(trapdoorSwallows(hatch, 500, [50, 50])).toBe(true);
    expect(trapdoorSwallows(hatch, 500, [50, 50], 3)).toBe(false);
    expect(trapdoorSwallows(hatch, 500, [50, 75])).toBe(false);
    expect(trapdoorSwallows(hatch, 2000, [50, 50])).toBe(false);
  });
});

describe("castle traps: shuriken", () => {
  const launcher: ShurikenTrap = {
    type: "shuriken",
    a: [0, 0],
    b: [60, 0],
    period: 2000,
    count: 3,
    gap: 100,
    speed: 0.3,
  };

  it("throws a volley at the start of the loop, one after the other", () => {
    expect(shurikensAt(launcher, 0).map((s) => s.index)).toEqual([0]);
    // (60 px at 0.3 px/ms: 200 ms of flight each)
    const later = shurikensAt(launcher, 150);
    expect(later.map((s) => s.index)).toEqual([0, 1]);
    expect(later[0].x).toBeCloseTo(45);
    expect(later[1].x).toBeCloseTo(15);
    expect(shurikensAt(launcher, 900)).toEqual([]);
    expect(shurikenWarning(launcher, 2000 - SHURIKEN_WARN / 2)).toBeCloseTo(
      0.5
    );
    expect(shurikenWarning(launcher, 900)).toBe(0);
  });

  it("hits a kart on its way, even between two ticks", () => {
    expect(shurikenHits(launcher, 100, [30, 2])).toBe(true);
    expect(shurikenHits(launcher, 100, [27, 0])).toBe(true);
    expect(shurikenHits(launcher, 100, [30, 12])).toBe(false);
    expect(shurikenHits(launcher, 900, [30, 0])).toBe(false);
  });
});

describe("castle traps: flame", () => {
  const lantern: FlameTrap = {
    type: "flame",
    x: 0,
    y: 0,
    to: [40, 0],
    width: 10,
    period: 3000,
    on: 1000,
  };

  it("breathes fire at the start of the loop, its jet growing, warns before", () => {
    expect(flameState(lantern, 500).firing).toBe(true);
    expect(flameReach(lantern, FLAME_GROW / 2)).toBeCloseTo(0.5);
    expect(flameReach(lantern, 500)).toBe(1);
    expect(flameJet(lantern, 1500)).toBeNull();
    expect(flameState(lantern, 3000 - FLAME_WARN / 2).warning).toBeCloseTo(0.5);
  });

  it("burns a kart in the jet, not past its reach or high above", () => {
    expect(flameHits(lantern, 500, [30, 3])).toBe(true);
    expect(flameHits(lantern, 500, [30, 14])).toBe(false);
    expect(flameHits(lantern, 500, [52, 0])).toBe(false);
    expect(flameHits(lantern, 500, [30, 0], 8)).toBe(false);
    // (still short: it just started)
    expect(flameHits(lantern, FLAME_GROW / 4, [30, 0])).toBe(false);
  });
});
