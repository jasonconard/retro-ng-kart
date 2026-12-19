import { describe, expect, it } from "vitest";
import {
  AntiGravity,
  AntiGravityFold,
  AntiGravityZone,
} from "../world/antigravity";
import { HubClimbs } from "./hub-climb";

/**
 * Lava Works' furnace tower's wall as tools/hub/lava_tower.py lays it (the tests' own
 * numbers): its fold's edge along the map's x (west to east) at y 5 776, the tower
 * south of it, the sheet unfolded under its top at the lane's foot's height (157),
 * 118 px up to its top (275). Gorge rouage's wall faces east; this one faces north:
 * the same engine, its frame turned.
 */
const EDGE = { west: 22_352, east: 22_528, y: 5776 };
const RADIUS = 16;
const AFTER = 32;
const BEFORE = 80;
const BASE = 157;
const RISE = 118;
const HALF = 52;
const DEPTH = Math.PI * RADIUS + RISE - 2 * RADIUS + AFTER;
/** The lane's t (along the edge from its west end): straight up the wall there */
const LANE_T = 100;

/** A point of the sheet (t along the edge, d past it) on the map */
function at(t: number, d: number): [number, number] {
  return [EDGE.west + t, EDGE.y + d];
}

function towerWall(): AntiGravityFold {
  const points: [number, number][] = [];
  for (let d = -BEFORE; d < DEPTH; d += 6) {
    points.push([LANE_T, d]);
  }
  points.push([LANE_T, DEPTH]);
  return {
    kind: "fold",
    from: [EDGE.west, EDGE.y],
    to: [EDGE.east, EDGE.y],
    radius: RADIUS,
    depth: DEPTH,
    angle: -90,
    rise: RISE,
    before: BEFORE,
    shift: [0, 0],
    base: BASE,
    under: true,
    lane: { half: HALF, points },
  };
}

describe("Lava Works' tower wall: a sheet unfolded under the tower's top", () => {
  const track = new AntiGravity([towerWall()]);
  const climbs = new HubClimbs([towerWall()]);
  const pose = AntiGravity.blank();

  it("is drawn up the tower's north face, its normal to the north", () => {
    // (on the forecourt: where it is)
    const [fx, fy] = at(LANE_T, -20);
    expect(track.pose(fx, fy, pose, BASE)).toBe(true);
    expect([pose.shiftX, pose.shiftY, pose.lift]).toEqual([0, 0, 0]);
    // (halfway up: on the face, the foot's row, its normal north: the world's +y)
    const [mx, my] = at(LANE_T, 70);
    expect(track.pose(mx, my, pose, BASE)).toBe(true);
    expect(my + pose.shiftY).toBeCloseTo(EDGE.y + RADIUS, 6);
    expect(mx + pose.shiftX).toBeCloseTo(mx, 6);
    expect(pose.ny).toBeCloseTo(1, 6);
    expect(pose.nz).toBeCloseTo(0, 6);
    // (its end: on the top, past the rim)
    const [ex, ey] = at(LANE_T, DEPTH - 1);
    expect(track.pose(ex, ey, pose, BASE)).toBe(true);
    expect(pose.lift).toBeCloseTo(RISE, 6);
    expect(ey + pose.shiftY).toBeCloseTo(EDGE.y + 2 * RADIUS + AFTER - 1, 6);
    // (the karts on the tower's top, far higher: not on it)
    expect(track.pose(mx, my, pose, BASE + RISE)).toBe(false);
  });

  it("is ground at the foot's height only, its borders walls", () => {
    const [x, y] = at(LANE_T, 90);
    expect(climbs.heightAt(x, y, BASE)).toBe(BASE);
    expect(climbs.heightAt(x, y, BASE + RISE)).toBeNaN();
    // (off the lane on the sheet: a wall; back toward it from there: free)
    const [ox, oy] = at(LANE_T - HALF - 10, 90);
    expect(climbs.blocks(x, y, ox, oy, BASE)).toBe(true);
    expect(climbs.blocks(ox, oy, x, y, BASE)).toBe(false);
    // (the forecourt runs into it: no seam at the foot)
    const [bx, by] = at(LANE_T, -4);
    expect(climbs.blocks(bx, by, x, y, BASE)).toBe(false);
    expect(climbs.seam(bx, by + 6, 0, 6, BASE)).toBeNull();
  });

  it("has one seam, at the top, both ways", () => {
    const shift = DEPTH - AFTER - 2 * RADIUS;
    // (up: past the sheet's end, onto the top where it is drawn, north)
    const [ux, uy] = at(LANE_T, DEPTH + 4);
    const up = climbs.seam(ux, uy, 0, 4, BASE);
    expect(up).not.toBeNull();
    expect(up?.dx).toBeCloseTo(0, 9);
    expect(up?.dy).toBeCloseTo(-shift, 6);
    expect(up?.h).toBe(BASE + RISE);
    // (down: from the top's road onto the lane's flat end, heading north, into it)
    const [tx, ty] = at(LANE_T, 2 * RADIUS + AFTER - 4);
    const down = climbs.seam(tx, ty, 0, -4, BASE + RISE);
    expect(down).not.toBeNull();
    expect(down?.dy).toBeCloseTo(shift, 6);
    expect(down?.h).toBe(BASE);
    // (heading south on the top: stays there)
    expect(climbs.seam(tx, ty, 0, 4, BASE + RISE)).toBeNull();
  });
});

describe("Lava Works' twisted ribbon: a zone on a rock wall going down", () => {
  // (the right lane, heading south-west, curled up on its right: the crater's wall)
  const points: [number, number][] = [];
  for (let s = 0; s <= 480; s += 6) {
    points.push([22_700 - s * 0.5, 5000 + s * 0.866]);
  }
  const zone: AntiGravityZone = {
    points,
    half: 40,
    side: 1,
    angle: 60,
    flat: 0.25,
    ramp: 120,
    wall: true,
    neon: "#3aa8ff",
  };
  const track = new AntiGravity([zone]);
  const pose = AntiGravity.blank();

  it("curls its right edge up to 60 degrees in its middle, flat at its ends", () => {
    const [x, y] = points[40];
    // (the right of the way south-west, map y down: north-west)
    const rx = -0.866;
    const ry = -0.5;
    expect(track.pose(x + rx * 39, y + ry * 39, pose)).toBe(true);
    expect(pose.angle).toBeGreaterThan(1);
    expect(pose.angle).toBeLessThanOrEqual((60 * Math.PI) / 180 + 1e-9);
    expect(pose.lift).toBeGreaterThan(15);
    // (its left edge flat)
    expect(track.pose(x - rx * 39, y - ry * 39, pose)).toBe(true);
    expect(pose.lift).toBe(0);
    // (at its start: no bank yet)
    const [sx, sy] = points[0];
    expect(track.pose(sx + rx * 39, sy + ry * 39, pose)).toBe(true);
    expect(pose.angle).toBeCloseTo(0, 6);
  });
});
