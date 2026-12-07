import { describe, expect, it } from "vitest";
import {
  AntiGravity,
  AntiGravityFold,
  foldSection,
} from "../world/antigravity";
import { CLIMB_AXIS, CLIMB_ROOM, HubClimbs, isClimb } from "./hub-climb";

/**
 * A lane as Toit Néon's (facade_climb.py): its corridor along +x from x 1000 (its
 * edge at 1040) at y 500, 64 px wide; drawn at the foot of a west face at x 312, y
 * 900 (its edge), up 538 px onto a deck
 */
function lane(): AntiGravityFold {
  const rise = 538;
  return {
    kind: "fold",
    from: [1040, 532],
    to: [1040, 468],
    radius: 16,
    depth: Math.PI * 16 + rise - 32 + 40,
    angle: -90,
    rise,
    before: 40,
    shift: [-728, 400],
    base: 37,
  };
}

describe("foldSection: a climbing lane's profile", () => {
  it("rises its height up the wall and bends back flat onto the deck", () => {
    const fold = lane();
    const theta = Math.PI / 2;
    const top = foldSection(fold.depth, 16, theta, false, undefined, fold.rise);
    expect(top.z).toBeCloseTo(538, 6);
    expect(top.phi).toBe(0);
    // (the wall's straight part vertical, 16 px past the edge)
    const wall = foldSection(200, 16, theta, false, undefined, fold.rise);
    expect(wall.along).toBeCloseTo(16, 6);
    expect(wall.phi).toBeCloseTo(theta, 6);
    // (its flat end: the same distance on, 32 px past the edge at its start)
    const end = foldSection(fold.depth - 40, 16, theta, false, undefined, 538);
    expect(end.along).toBeCloseTo(32, 6);
    expect(top.along - end.along).toBeCloseTo(40, 6);
  });

  it("goes on climbing without a height (the race's folds)", () => {
    const p = foldSection(1000, 16, Math.PI / 2, false);
    expect(p.z).toBeCloseTo(16 + 1000 - 8 * Math.PI, 6);
  });
});

describe("AntiGravity: a climbing lane", () => {
  it("draws its flat start shifted, on the ground; its wall up the face", () => {
    const track = new AntiGravity([lane()]);
    const pose = AntiGravity.blank();
    expect(track.pose(1010, 500, pose)).toBe(true);
    expect(pose.shiftX).toBeCloseTo(-728, 6);
    expect(pose.shiftY).toBeCloseTo(400, 6);
    expect(pose.lift).toBe(0);
    expect(track.pose(1040 + 300, 500, pose)).toBe(true);
    // (up the wall: drawn 16 px past its edge, its normal west)
    expect(1340 + pose.shiftX).toBeCloseTo(1040 - 728 + 16, 6);
    expect(pose.nx).toBeCloseTo(-1, 6);
    expect(pose.over).toBe(-Infinity);
    // (out of it: past its start and beside it)
    expect(track.pose(990, 500, pose)).toBe(false);
    expect(track.pose(1100, 560, pose)).toBe(false);
  });
});

describe("HubClimbs", () => {
  const climbs = new HubClimbs([lane()]);

  it("knows only the folds with a shift", () => {
    expect(isClimb(lane())).toBe(true);
    expect(isClimb({ ...lane(), shift: undefined })).toBe(false);
    expect(new HubClimbs([{ ...lane(), shift: undefined }]).any).toBe(false);
  });

  it("gives its corridor its own height, nowhere else", () => {
    expect(climbs.heightAt(1200, 500)).toBe(37);
    expect(climbs.heightAt(1000 - CLIMB_ROOM + 1, 500)).toBe(37);
    expect(climbs.heightAt(1200, 600)).toBeNaN();
  });

  it("walls its corridor: no way in from outside, none out through its sides", () => {
    expect(climbs.blocks(1200, 600, 1200, 520)).toBe(true);
    expect(climbs.blocks(1200, 500, 1200, 540)).toBe(true);
    expect(climbs.blocks(1200, 500, 1210, 510)).toBe(false);
    // (past its ends: the seams take it)
    expect(climbs.blocks(1001, 500, 995, 500)).toBe(false);
    expect(climbs.blocks(1200, 600, 1210, 600)).toBe(false);
  });

  it("takes the kart across its seams both ways, drawn where it was", () => {
    // (at the tower's foot, driving in: into its corridor's start)
    const into = climbs.seam(1000 - 728 + 5, 500 + 400, 2, 0)!;
    expect(into).toEqual({ dx: 728, dy: -400 });
    expect(climbs.seam(1000 - 728 - 5, 500 + 400, 2, 0)).toBeNull();
    // (out of its start: back at the foot)
    expect(climbs.seam(995, 500, -2, 0)).toEqual({ dx: -728, dy: 400 });
    // (out of its end: onto the deck, where its flat end is drawn)
    const fold = lane();
    const end = 1040 + fold.depth + 2;
    const out = climbs.seam(end, 500, 2, 0)!;
    const track = new AntiGravity([fold]);
    const pose = AntiGravity.blank();
    track.pose(end - 3, 500, pose);
    expect(end + out.dx).toBeCloseTo(end + pose.shiftX, 6);
    expect(500 + out.dy).toBeCloseTo(500 + pose.shiftY, 6);
    // (on the deck, driving onto its flat end: into the corridor's end)
    const back = climbs.seam(end + out.dx - 10, 500 + out.dy, -2, 0)!;
    expect(back.dx).toBeCloseTo(-out.dx, 6);
    // (in the corridor, on the way: none)
    expect(climbs.seam(1200, 500, 2, 0)).toBeNull();
  });

  it("takes the kart in only on purpose: its way, near its middle", () => {
    const x = 1000 - 728 + 5;
    const y = 500 + 400;
    // (driving past its foot, across it: stays on the island)
    expect(climbs.seam(x, y, 0, 2)).toBeNull();
    expect(climbs.seam(x, y, 0, -2)).toBeNull();
    // (going away from the wall, standing still)
    expect(climbs.seam(x, y, -2, 0)).toBeNull();
    expect(climbs.seam(x, y, 0, 0)).toBeNull();
    // (at an angle, within CLIMB_AIM: in)
    expect(climbs.seam(x, y, 2, 1)).toEqual({ dx: 728, dy: -400 });
    // (off its axis: by its side)
    expect(climbs.seam(x, y + CLIMB_AXIS + 4, 2, 0)).toBeNull();
    expect(climbs.seam(x, y - CLIMB_AXIS + 4, 2, 0)).toEqual({
      dx: 728,
      dy: -400,
    });
  });
});
