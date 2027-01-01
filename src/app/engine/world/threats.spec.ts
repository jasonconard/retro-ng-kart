import {
  IncomingCue,
  THREAT_AHEAD,
  Threat,
  sameThreats,
  shownThreats,
  sideOf,
  timeToHit,
} from "./threats";

describe("what is about to hit the player", () => {
  it("the side it comes from, nothing for what is ahead", () => {
    // (facing +y: its right is -x on the map)
    expect(sideOf(0, 0, -50)).toBe(0);
    expect(sideOf(0, -50, -5)).toBe(1);
    expect(sideOf(0, 50, -5)).toBe(-1);
    expect(sideOf(0, 0, 50)).toBeNull();
    expect(sideOf(Math.PI / 2, -50, 0)).toBe(0);
  });

  it("the time before a shot passes on the kart, none when it misses", () => {
    expect(timeToHit(0, -60, 0, 3, 9)).toBeCloseTo(20);
    expect(timeToHit(30, -60, 0, 3, 9)).toBe(Infinity);
    expect(timeToHit(0, 60, 0, 3, 9)).toBe(Infinity);
    expect(timeToHit(0, -60, 0, 0, 9)).toBe(Infinity);
  });

  it("a sound once as an object comes, none for those with their own", () => {
    const cue = new IncomingCue();
    const star: Threat = { power: "shootingStar", side: 0, eta: 500 };
    expect(cue.update([star], 0)).toBe(true);
    expect(cue.update([star], 500)).toBe(false);
    expect(cue.update([star], 1000)).toBe(false);
    expect(cue.update([], 1500)).toBe(false);
    expect(cue.update([star], 2000)).toBe(true);
    expect(cue.update([{ ...star, power: "missile" }], 9000)).toBe(false);
  });

  it("shows two at most, the nearest, one of each object and side", () => {
    const star = (eta: number, side: Threat["side"] = 0): Threat => ({
      power: "shootingStar",
      side,
      eta,
    });
    const missile: Threat = { power: "missile", side: 0, eta: 300 };
    expect(shownThreats([star(900), star(500), missile, star(700, 1)])).toEqual(
      [missile, star(500)]
    );
    expect(shownThreats([star(THREAT_AHEAD + 1)])).toEqual([]);
    expect(sameThreats([star(900)], [star(800)])).toBe(true);
    expect(sameThreats([star(900)], [star(300)])).toBe(false);
  });
});
