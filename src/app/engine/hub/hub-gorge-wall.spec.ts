import { Object3D, PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { Driver } from "../models/driver";
import { Racer } from "../models/racer";
import { Difficulty } from "../models/rules";
import { AntiGravity, FOLD_UNDER_LEVEL } from "../world/antigravity";
import { AntiGravityRig } from "../world/antigravity-rig";
import { AntiGravityView } from "../world/antigravity-view";
import { HubAntiGravity } from "./hub-antigravity";
import { CLIMB_ROOM, HubClimbs } from "./hub-climb";
import {
  gorgeWall,
  WALL,
  WALL_DEPTH,
  WALL_SEAM,
  wallLane,
  wallPoint,
} from "./testing/gorge-wall";

/** The terrace's height (the sheet's karts'), the plateau's (the karts driving over it) */
const LOW = WALL.base;
const HIGH = WALL.base + WALL.rise;

/** The lane's line where the physics has it, a point every 2 px */
function line(): [number, number][] {
  return wallLane(2).map(([t, d]) => wallPoint(t, d));
}

describe("Gorge rouage's wall: a sheet unfolded under the plateau", () => {
  const track = new AntiGravity([gorgeWall()]);
  const pose = AntiGravity.blank();

  it("is the lap's missing piece: from the track's end up to the plateau", () => {
    const points = wallLane();
    expect(points[0]).toEqual([WALL.entry - WALL.north, -WALL.before]);
    const [t, d] = points.at(-1);
    expect(t).toBeCloseTo(WALL.exit - WALL.north, 6);
    expect(d).toBeCloseTo(WALL_DEPTH, 6);
    // (the lane inside the sheet, borders and all)
    for (const [pt, pd] of points) {
      expect(pt - WALL.half).toBeGreaterThan(8);
      expect(pt + WALL.half).toBeLessThan(WALL.south - WALL.north - 8);
      expect(pd).toBeLessThanOrEqual(WALL_DEPTH + 1e-6);
    }
    // (drawn: its foot on the terrace where it is, its end on the plateau past the
    // rim, 220 px higher)
    const [fx, fy] = wallPoint(WALL.entry - WALL.north, -20);
    expect(track.pose(fx, fy, pose, LOW)).toBe(true);
    expect([pose.shiftX, pose.shiftY, pose.lift]).toEqual([0, 0, 0]);
    const [ex, ey] = wallPoint(WALL.exit - WALL.north, WALL_DEPTH - 1);
    expect(track.pose(ex, ey, pose, LOW)).toBe(true);
    expect(pose.lift).toBeCloseTo(WALL.rise, 6);
    expect(ex + pose.shiftX).toBeCloseTo(19_264 - WALL.after + 1, 6);
    expect(pose.shiftY).toBeCloseTo(0, 9);
    // (halfway up: on the face, 16 px in from the edge, its normal east)
    const [mx, my] = wallPoint(200, 120);
    expect(track.pose(mx, my, pose, LOW)).toBe(true);
    expect(mx + pose.shiftX).toBeCloseTo(19_280, 6);
    expect(pose.nx).toBeCloseTo(1, 6);
    expect(pose.nz).toBeCloseTo(0, 6);
  });

  it("holds only the karts at the terrace's height: not the plateau's above it", () => {
    const [x, y] = wallPoint(200, 120);
    expect(track.pose(x, y, pose, LOW)).toBe(true);
    expect(track.pose(x, y, pose, LOW + FOLD_UNDER_LEVEL - 1)).toBe(true);
    expect(track.pose(x, y, pose, HIGH)).toBe(false);
    expect(track.pose(x, y, pose, Number.NaN)).toBe(false);
    // (a race's fold has no such height: any kart there, as before)
    const plain = new AntiGravity([{ ...gorgeWall(), under: undefined }]);
    expect(plain.pose(x, y, pose, HIGH)).toBe(true);
    // (the kart on the plateau over the sheet is drawn where it is, upright)
    const rig = new AntiGravityRig(track);
    const kart = new Object3D();
    kart.position.set(x, -y, HIGH);
    expect(rig.placeKart(kart, x, y, HIGH)).toBeNull();
    expect(kart.position.toArray()).toEqual([x, -y, HIGH]);
    expect(rig.placeKart(kart, x, y, LOW)).not.toBeNull();
  });
});

describe("HubClimbs: the gorge's wall", () => {
  const climbs = new HubClimbs([gorgeWall()]);

  it("gives the sheet the terrace's height, to its own karts only", () => {
    const [x, y] = wallPoint(200, 120);
    expect(climbs.heightAt(x, y, LOW)).toBe(LOW);
    expect(climbs.heightAt(x, y, HIGH)).toBeNaN();
    expect(climbs.heightAt(x, y)).toBeNaN();
    // (off its lane too: the camera's ground behind the kart in a bend)
    const [ox, oy] = wallPoint(40, 60);
    expect(climbs.heightAt(ox, oy, LOW)).toBe(LOW);
    // (before its edge: the island's own ground, the same place)
    const [bx, by] = wallPoint(WALL.entry - WALL.north, -10);
    expect(climbs.heightAt(bx, by, LOW)).toBeNaN();
    expect(climbs.inLane(x, y, LOW)).toBe(true);
    expect(climbs.inLane(x, y, HIGH)).toBe(false);
  });

  it("has no seam at its foot: the terrace runs into it, any way the kart comes", () => {
    const t = WALL.entry - WALL.north;
    for (const off of [-WALL.half + 2, 0, WALL.half - 2]) {
      for (const [vx, vy] of [
        [-3, 0],
        [-2, 2],
        [-2, -2],
        [0, 0],
      ]) {
        const [x0, y] = wallPoint(t + off, -30);
        let x = x0;
        // (driven straight at the wall from the track: never moved, never stopped)
        for (let k = 0; k < 20; k++) {
          const nx = x - 2;
          expect(climbs.blocks(x, y, nx, y, LOW)).toBe(false);
          expect(climbs.seam(nx, y, vx, vy, LOW)).toBeNull();
          x = nx;
        }
        expect(climbs.heightAt(x, y, LOW)).toBe(LOW);
      }
    }
  });

  it("borders its lane all along the S: the centre line free, its sides walls", () => {
    const points = line();
    let walls = 0;
    for (let k = 1; k < points.length; k++) {
      const [ax, ay] = points[k - 1];
      const [bx, by] = points[k];
      // (along it, both ways)
      expect(climbs.blocks(ax, ay, bx, by, LOW)).toBe(false);
      expect(climbs.blocks(bx, by, ax, ay, LOW)).toBe(false);
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const nx = -(by - ay) / length;
      const ny = (bx - ax) / length;
      for (const side of [-1, 1]) {
        // (across it: free up to its border, a wall past it)
        const inX = bx + nx * side * (WALL.half - 3);
        const inY = by + ny * side * (WALL.half - 3);
        expect(climbs.blocks(bx, by, inX, inY, LOW)).toBe(false);
        const outX = bx + nx * side * (WALL.half + 3);
        const outY = by + ny * side * (WALL.half + 3);
        if (WALL.edge - outX > 0) {
          expect(climbs.blocks(inX, inY, outX, outY, LOW)).toBe(true);
          walls++;
          // (a kart put past it comes back in, goes no further out)
          expect(climbs.blocks(outX, outY, inX, inY, LOW)).toBe(false);
          expect(
            climbs.blocks(
              outX,
              outY,
              bx + nx * side * (WALL.half + 6),
              by + ny * side * (WALL.half + 6),
              LOW
            )
          ).toBe(true);
        }
      }
    }
    expect(walls).toBeGreaterThan(400);
    // (the karts of the plateau drive across the same places freely)
    const [x, y] = wallPoint(40, 60);
    expect(climbs.blocks(x - 4, y, x, y, HIGH)).toBe(false);
    // (the sheet's foot beside the lane: the plate's pipe, a wall for the terrace)
    const [px, py] = wallPoint(40, 8);
    expect(climbs.blocks(px + 12, py, px, py, LOW)).toBe(true);
    expect(climbs.blocks(px, py, px + 12, py, LOW)).toBe(false);
  });

  it("takes the kart onto the plateau past its end, drawn where it was", () => {
    const track = new AntiGravity([gorgeWall()]);
    const pose = AntiGravity.blank();
    const t = WALL.exit - WALL.north;
    const [x, y] = wallPoint(t, WALL_DEPTH + 1.5);
    const [bx, by] = wallPoint(t, WALL_DEPTH - 1.5);
    expect(climbs.seam(bx, by, -3, 0, LOW)).toBeNull();
    const jump = climbs.seam(x, y, -3, 0, LOW)!;
    expect(jump.dx).toBeCloseTo(WALL_SEAM, 6);
    expect(jump.dy).toBeCloseTo(0, 9);
    expect(jump.h).toBe(HIGH);
    // (where its flat end was drawn the tick before, 3 px on)
    expect(track.pose(bx, by, pose, LOW)).toBe(true);
    expect(x + jump.dx).toBeCloseTo(bx + pose.shiftX - 3, 6);
    expect(x + jump.dx).toBeCloseTo(19_264 - WALL.after - 1.5, 6);
    // (once on the plateau, going on: nothing more)
    expect(climbs.seam(x + jump.dx, y, -3, 0, HIGH)).toBeNull();
    // (anywhere across the lane, stopped too: a kart never stays past the end)
    expect(climbs.seam(x, y + WALL.half - 2, 0, 0, LOW)?.h).toBe(HIGH);
    // (a kart of the plateau at the same place on the map: nothing)
    expect(climbs.seam(x, y, -3, 0, HIGH)).toBeNull();
    expect(WALL_DEPTH + CLIMB_ROOM).toBeGreaterThan(WALL_DEPTH + 8);
  });

  it("takes a kart of the plateau down the wall: on its flat end, going its way", () => {
    const y = WALL.exit;
    // (the lane's flat end on the plateau: from the rim 32 px west)
    const x = 19_264 - 12;
    const jump = climbs.seam(x, y, 3, 0, HIGH)!;
    expect(jump.dx).toBeCloseTo(-WALL_SEAM, 6);
    expect(jump.h).toBe(LOW);
    // (in the sheet then, short of its end: no way back up at once)
    expect(climbs.inLane(x + jump.dx, y, LOW)).toBe(true);
    expect(climbs.seam(x + jump.dx, y, 3, 0, LOW)).toBeNull();
    // (askew, anywhere across the lane: in; backing down it too)
    expect(climbs.seam(x, y + WALL.half - 2, 2, 2, HIGH)?.h).toBe(LOW);
    expect(climbs.seam(x, y - WALL.half + 2, 2, -2, HIGH)?.h).toBe(LOW);
    // (coming up out of it, driving along the rim, standing: stays on the plateau)
    expect(climbs.seam(x, y, -3, 0, HIGH)).toBeNull();
    expect(climbs.seam(x, y, 0, 3, HIGH)).toBeNull();
    expect(climbs.seam(x, y, 0, 0, HIGH)).toBeNull();
    // (beside the lane, further in on the plateau)
    expect(climbs.seam(x, y + WALL.half + 4, 3, 0, HIGH)).toBeNull();
    expect(climbs.seam(19_264 - WALL.after - 6, y, 3, 0, HIGH)).toBeNull();
    // (a kart at the terrace's height is not on the plateau)
    expect(climbs.seam(x, y, 3, 0, LOW)).toBeNull();
  });

  it("drives the whole lane up and back down without a jolt in what is seen", () => {
    const track = new AntiGravity([gorgeWall()]);
    const pose = AntiGravity.blank();
    const points = line();
    let last: Vector3 | null = null;
    let top = 0;
    for (const [x, y] of points) {
      const at = new Vector3(x, y, 0);
      if (track.pose(x, y, pose, LOW)) {
        at.set(x + pose.shiftX, y + pose.shiftY, pose.lift);
        top = Math.max(top, pose.lift);
      }
      if (last) {
        // (2 px on the map: 2 px on the wall, the sheet is the map bent)
        expect(at.distanceTo(last)).toBeLessThan(2.6);
      }
      last = at;
    }
    expect(top).toBeCloseTo(WALL.rise, 3);
  });
});

describe("HubAntiGravity: the gorge's wall", () => {
  it("shows the kart on the face on the maps; its lights off up the wall", () => {
    const walls = new HubAntiGravity(new Scene(), [gorgeWall()], () => 0, null);
    const [x, y] = wallPoint(200, 120);
    const [dx, dy] = walls.drawnAt(x, y, LOW)!;
    expect(dx).toBeCloseTo(19_280, 6);
    expect(dy).toBe(y);
    expect(walls.drawnAt(x, y, HIGH)).toBeNull();
    expect(walls.onWall(x, y, LOW)).toBe(true);
    expect(walls.onWall(x, y, HIGH)).toBe(false);
    // (on the terrace before the pipe: lit as anywhere)
    const [fx, fy] = wallPoint(WALL.entry - WALL.north, -10);
    expect(walls.onWall(fx, fy, LOW)).toBe(false);
    // (its ground for the terrain: by the height asked at)
    expect(walls.overlay!(x, y, LOW)).toBe(LOW);
    expect(walls.overlay!(x, y, HIGH)).toBeNaN();
    walls.dispose();
  });

  it("gives the magnet a kart's place on the wall's face, not under the plateau", () => {
    const walls = new HubAntiGravity(new Scene(), [gorgeWall()], () => 0, null);
    const [x, y] = wallPoint(200, 120);
    const place = walls.drawnPlace(x, y, LOW)!;
    // (on the face, 16 px in from the fold's edge and a little out of it, east; up
    // the wall: over the terrace, under the plateau)
    expect(place.x).toBeGreaterThan(19_280);
    expect(place.x).toBeLessThan(19_280 + 12);
    expect(place.y).toBeCloseTo(y, 6);
    expect(place.z).toBeGreaterThan(LOW + 60);
    expect(place.z).toBeLessThan(HIGH - 60);
    // (the plateau's kart over the sheet, the terrace's before the pipe: where
    // they are)
    expect(walls.drawnPlace(x, y, HIGH)).toBeNull();
    const [fx, fy] = wallPoint(WALL.entry - WALL.north, -10);
    expect(walls.drawnPlace(fx, fy, LOW)).toBeNull();
    walls.dispose();
  });

  it("lays a race's kart against the wall for an eye off it: nose up the lane", () => {
    const walls = new HubAntiGravity(new Scene(), [gorgeWall()], () => 0, null);
    const [x, y] = wallPoint(200, 120);
    const kart = new Object3D();
    const plane = new Object3D();
    kart.add(plane);
    const place = () => {
      kart.position.set(x, -y, LOW + 4);
      plane.rotation.set(Math.PI / 2, 0, 0);
      walls.rig.placeKart(kart, x, y, LOW);
      kart.updateMatrixWorld(true);
    };
    /** The plane's axes in the world: its picture's up, its face */
    const axes = () => {
      kart.updateMatrixWorld(true);
      const turn = plane.getWorldQuaternion(new Quaternion());
      return {
        up: new Vector3(0, 1, 0).applyQuaternion(turn),
        face: new Vector3(0, 0, 1).applyQuaternion(turn),
      };
    };
    const camera = new PerspectiveCamera();
    // An eye on the terrace in front of the wall, upright; the kart heading west
    // on the map (270): up the wall where it is drawn
    place();
    camera.position.set(19_480, -y, LOW + 20);
    camera.up.set(0, 0, 1);
    expect(walls.seenOnWall(plane, kart, camera, x, y, LOW, 270)).toBe(true);
    let seen = axes();
    expect(seen.up.z).toBeGreaterThan(0.99);
    expect(seen.face.x).toBeGreaterThan(0.9);
    // Heading north on the map (180): along the wall, to the world's +y
    place();
    expect(walls.seenOnWall(plane, kart, camera, x, y, LOW, 180)).toBe(true);
    seen = axes();
    expect(seen.up.y).toBeGreaterThan(0.99);
    expect(seen.face.x).toBeGreaterThan(0.9);
    // An eye at the wall's foot far to the side: the plane turned toward it round
    // the kart's way, still leaning on the wall (never edge on, never off it)
    place();
    camera.position.set(19_290, -(y + 300), LOW + 100);
    expect(walls.seenOnWall(plane, kart, camera, x, y, LOW, 270)).toBe(true);
    seen = axes();
    expect(seen.up.z).toBeGreaterThan(0.99);
    expect(seen.face.x).toBeGreaterThan(0.3);
    expect(seen.face.y).toBeLessThan(-0.5);
    // The player's own camera on the wall (its up the wall's normal), a kart of
    // the plateau, a kart on the terrace before the pipe: left to the caller
    place();
    camera.up.set(1, 0, 0);
    expect(walls.seenOnWall(plane, kart, camera, x, y, LOW, 270)).toBe(false);
    camera.up.set(0, 0, 1);
    expect(walls.seenOnWall(plane, kart, camera, x, y, HIGH, 270)).toBe(false);
    const [fx, fy] = wallPoint(WALL.entry - WALL.north, -10);
    expect(walls.seenOnWall(plane, kart, camera, fx, fy, LOW, 270)).toBe(false);
    walls.dispose();
  });

  it("turns a kart stopped by a border along the lane: a rail, never a dead end", () => {
    const walls = new HubAntiGravity(new Scene(), [gorgeWall()], () => 0, null);
    const free = (racer: Racer) => (x: number, y: number) =>
      !walls.blocks(racer, x, y);
    // (in the lane's last straight, up the wall: its way west, its north border at
    // y = exit - half; the kart against it, its nose north-west)
    const racer = new Racer({
      driver: { stats: { traction: 3, handling: 3, speed: 3 } } as Driver,
      rotation: 225,
      difficulty: Difficulty.cc150,
    });
    const [x] = wallPoint(0, 250);
    racer.x = racer.prevX = x;
    racer.y = racer.prevY = WALL.exit - WALL.half + 1;
    racer.h = racer.prevH = LOW;
    racer.heading = 225;
    racer.againstWall = true;
    // (the hit has just bounced it: its engine's level turned round)
    racer.accelerationLevel = -40;
    expect(walls.settle(racer, free(racer))).toBe(true);
    // (turned toward the lane's way, west: 270; slid back in; going on forward)
    expect(racer.rotation).toBeGreaterThan(225);
    expect(racer.rotation).toBeLessThanOrEqual(270);
    expect(racer.y).toBeGreaterThan(WALL.exit - WALL.half + 1);
    expect(racer.accelerationLevel).toBeGreaterThan(0);
    for (let k = 0; k < 6; k++) {
      racer.againstWall = true;
      walls.settle(racer, free(racer));
    }
    expect(racer.rotation).toBeCloseTo(270, 6);
    // (its nose down the lane: turned the other way, down)
    racer.rotation = racer.heading = 120;
    racer.againstWall = true;
    walls.settle(racer, free(racer));
    expect(racer.rotation).toBeLessThan(120);
    // (not against a border, in the lane's middle, or a kart of the plateau there:
    // left alone)
    racer.againstWall = false;
    expect(walls.settle(racer, free(racer))).toBe(false);
    racer.againstWall = true;
    racer.y = WALL.exit;
    expect(walls.settle(racer, free(racer))).toBe(false);
    racer.y = WALL.exit - WALL.half + 1;
    racer.h = HIGH;
    expect(walls.settle(racer, free(racer))).toBe(false);
    walls.dispose();
  });

  it("rolls the camera with the kart through the foot's pipe, never a jump", () => {
    const walls = new HubAntiGravity(new Scene(), [gorgeWall()], () => 0, null);
    const camera = new PerspectiveCamera();
    const kart = new Object3D();
    const y = WALL.entry;
    let last: Vector3 | null = null;
    let rolled = 0;
    for (let x = WALL.edge + 30; x > WALL.edge - 80; x -= 1.5) {
      kart.position.set(x, -y, LOW + 2);
      camera.position.set(x + 8, -y, LOW + 10);
      const target = new Vector3(x - 20, -y, LOW + 4);
      walls.place(kart, camera, target, x, y, LOW, Math.PI, 16);
      if (last) {
        expect(camera.position.distanceTo(last)).toBeLessThan(4);
      }
      last = camera.position.clone();
      rolled = walls.rig.cameraRoll;
    }
    // (up the face: on its side, east of the wall)
    expect(rolled).toBeCloseTo(Math.PI / 2, 2);
    expect(camera.position.x).toBeGreaterThan(19_280);
    walls.dispose();
  });
});

describe("AntiGravityView: a bordered lane", () => {
  it("runs its neon lines along the lane's two borders, on the sheet", () => {
    const fold = gorgeWall();
    const track = new AntiGravity([fold]);
    const [sample] = track.foldSamples();
    const plain = AntiGravityView.foldSheet(
      { ...sample, fold: { ...fold, lane: undefined } },
      1,
      1
    );
    const lined = AntiGravityView.foldSheet(sample, 1, 1);
    // (the same sheet; other lines)
    expect(lined.surface.getAttribute("position").count).toBe(
      plain.surface.getAttribute("position").count
    );
    const neon = lined.neon.getAttribute("position");
    expect(neon.count).toBeGreaterThan(400);
    let low = Infinity;
    let high = -Infinity;
    for (let k = 0; k < neon.count; k++) {
      // (within the sheet: from the terrace to the plateau, between its two ends)
      expect(-neon.getY(k)).toBeGreaterThan(WALL.north);
      expect(-neon.getY(k)).toBeLessThan(WALL.south);
      low = Math.min(low, neon.getZ(k));
      high = Math.max(high, neon.getZ(k));
    }
    expect(low).toBeCloseTo(WALL.base, 0);
    expect(high).toBeCloseTo(WALL.base + WALL.rise, 0);
    // (mobiles first: the whole wall a few thousand triangles)
    const triangles =
      (lined.surface.getIndex()?.count ?? 0) / 3 +
      (lined.neon.getIndex()?.count ?? 0) / 3;
    expect(triangles).toBeLessThan(6000);
  });
});
