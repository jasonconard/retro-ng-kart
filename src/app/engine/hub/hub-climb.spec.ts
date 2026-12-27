import { describe, expect, it } from "vitest";
import { Object3D, PerspectiveCamera, Vector3 } from "three";
import { AntiGravityRig } from "../world/antigravity-rig";
import {
  AntiGravity,
  AntiGravityFold,
  foldSection,
} from "../world/antigravity";
import {
  CLIMB_AXIS,
  CLIMB_CAMERA_MARGIN,
  CLIMB_ROOM,
  HubClimbs,
  isClimb,
} from "./hub-climb";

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

  it("lies under its deck: a kart at its foot's height only, no wall elsewhere", () => {
    // (Toit Néon's: its edge at the tower's foot, x 312, unfolded under the deck)
    const fold: AntiGravityFold = {
      ...lane(),
      from: [312, 932],
      to: [312, 868],
      shift: [0, 0],
      under: true,
    };
    const tower = new HubClimbs([fold]);
    expect(tower.heightAt(600, 900, 37)).toBe(37);
    // (the karts on the deck over it, or over the meadow: not on it, never stopped)
    expect(tower.heightAt(600, 900, 575)).toBeNaN();
    expect(tower.blocks(600, 1000, 600, 900, 575)).toBe(false);
    expect(tower.blocks(600, 900, 600, 1000, 300)).toBe(false);
    // (driven into from its foot without a seam; along the foot, across it)
    expect(tower.blocks(310, 900, 316, 900, 37)).toBe(false);
    expect(tower.seam(300, 900, 2, 0, 37)).toBeNull();
    expect(tower.blocks(320, 960, 320, 940, 37)).toBe(false);
    expect(tower.blocks(320, 866, 320, 860, 37)).toBe(false);
    // (up the wall: its sides closed, from inside and from outside)
    expect(tower.blocks(500, 900, 500, 940, 37)).toBe(true);
    expect(tower.blocks(500, 900, 510, 910, 37)).toBe(false);
    expect(tower.blocks(345, 960, 345, 940, 37)).toBe(true);
    // (its top: onto the deck; back down only going its way, near its middle)
    const out = tower.seam(312 + fold.depth + 2, 900, 2, 0, 37)!;
    expect(out.h).toBeCloseTo(575, 6);
    expect(out.dy).toBeCloseTo(0, 6);
    const x = 312 + fold.depth + out.dx - 10;
    expect(x).toBeCloseTo(312 + 32 + 30, 6);
    expect(tower.seam(x, 900, -2, 0, 575)!.h).toBe(37);
    expect(tower.seam(x, 900, -1, 2, 575)).toBeNull();
    expect(tower.seam(x, 900 + CLIMB_AXIS + 4, -2, 0, 575)).toBeNull();
  });

  it("keeps the camera out of the tower: outside its wall or over its deck", () => {
    // (the lane drawn from x 312, its wall at 328, its deck at 37 + 538 px)
    const wall = 312 + 16 - CLIMB_CAMERA_MARGIN;
    const deck = 37 + 538 + CLIMB_CAMERA_MARGIN;
    const out = { x: wall - 4, y: -900, z: 300 };
    expect(climbs.keepOut(1300, 500, out)).toBe(false);
    expect(out.x).toBe(wall - 4);
    const inside = { x: wall + 7, y: -900, z: 300 };
    expect(climbs.keepOut(1300, 500, inside)).toBe(true);
    expect(inside.x).toBeCloseTo(wall, 6);
    expect(inside.y).toBe(-900);
    expect(inside.z).toBe(300);
    // (over the deck past the parapet: up)
    const edge = { x: wall + 26, y: -900, z: deck - 3 };
    expect(climbs.keepOut(1300, 500, edge)).toBe(true);
    expect(edge.x).toBe(wall + 26);
    expect(edge.z).toBeCloseTo(deck, 6);
    const over = { x: wall + 20, y: -900, z: deck + 1 };
    expect(climbs.keepOut(1300, 500, over)).toBe(false);
    // (the kart off the lanes: the camera left alone)
    expect(climbs.keepOut(500, 500, inside)).toBe(false);
  });
});

describe("AntiGravityRig: the camera on a climbing lane", () => {
  /** The camera's distance out from the lane's wall (world x 328), `d` px up it */
  function cameraOn(follow: boolean, d: number): number {
    const track = new AntiGravity([lane()]);
    const rig = new AntiGravityRig(track);
    const camera = new PerspectiveCamera();
    const target = new Vector3();
    const pose = AntiGravity.blank();
    // (driving up the wall at 4 px a tick, 16 ms each, the camera 8 px behind)
    for (let x = 1100; x <= 1100 + d; x += 4) {
      track.pose(x, 500, pose);
      camera.position.set(x - 8, -500, 37 + 8);
      target.set(x + 80, -500, 37);
      rig.placeCamera(camera, target, x, 500, 37, pose, 16, follow);
    }
    return 328 - camera.position.x;
  }

  it("follows the kart up the wall at once: out from it, never into the tower", () => {
    // (smoothed, its shift lags behind: into the wall)
    expect(cameraOn(false, 200)).toBeLessThan(0);
    expect(cameraOn(true, 200)).toBeCloseTo(8, 0);
  });

  /**
   * Driving from its deck over the parapet, down the wall and through its foot's
   * quarter pipe onto the flat (2 px a
   * tick): the camera's place from the kart, in the kart's frame, at each tick
   */
  function descent(follow: boolean): Vector3[] {
    const track = new AntiGravity([lane()]);
    const rig = new AntiGravityRig(track);
    const camera = new PerspectiveCamera();
    const target = new Vector3();
    const kart = new Object3D();
    const pose = AntiGravity.blank();
    const climbs = new HubClimbs([lane()]);
    const seen: Vector3[] = [];
    for (let x = 1040 + Math.floor(lane().depth) - 4; x >= 1010; x -= 2) {
      kart.position.set(x, -500, 37);
      kart.quaternion.identity();
      rig.placeKart(kart, x, 500, 37);
      // (going -x: the camera 8 px behind, 8 up)
      camera.position.set(x + 8, -500, 37 + 8);
      target.set(x - 80, -500, 37);
      track.pose(x, 500, pose);
      rig.placeCamera(camera, target, x, 500, 37, pose, 16, follow);
      if (follow) {
        // (kept out of the tower as in the hub: never pushed nearer the kart)
        climbs.keepOut(x, 500, camera.position);
      }
      seen.push(
        camera.position
          .clone()
          .sub(kart.position)
          .applyQuaternion(kart.quaternion.clone().invert())
      );
    }
    return seen;
  }

  it("turns with the kart through the quarter pipe: its sprite seen the same", () => {
    // (smoothed, its roll lags behind the kart's: seen from another angle, nearer)
    const lagging = descent(false).slice(-40);
    expect(
      Math.max(...lagging.map((v) => Math.abs(v.x - 8) + Math.abs(v.z - 8)))
    ).toBeGreaterThan(2);
    for (const v of descent(true)) {
      expect(v.x).toBeCloseTo(8, 3);
      expect(v.y).toBeCloseTo(0, 3);
      expect(v.z).toBeCloseTo(8, 3);
    }
  });
});
