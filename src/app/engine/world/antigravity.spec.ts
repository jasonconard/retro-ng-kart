import { Object3D, PerspectiveCamera, Vector3 } from "three";
import {
  AntiGravity,
  AntiGravityFold,
  AntiGravitySection,
  AntiGravityZone,
  crossSection,
  foldSection,
  isFold,
  SurfacePose,
} from "./antigravity";
import { AntiGravityRig } from "./antigravity-rig";
import tina from "../../../assets/json/maps/tina.json";
import frostPeak from "../../../assets/json/maps/frost-peak.json";
import lavaWorks from "../../../assets/json/maps/lava-works.json";
import ninjaMaze from "../../../assets/json/maps/ninja-maze.json";
import soupForest from "../../../assets/json/maps/soup-forest.json";
import rooftop from "../../../assets/json/maps/rooftop-arena.json";

/** A straight zone along +x (map px), its left (map -y) rising to a vertical wall */
function straightZone(over: Partial<AntiGravityZone> = {}): AntiGravityZone {
  const points: [number, number][] = [];
  for (let x = 0; x <= 400; x += 8) {
    points.push([x, 0]);
  }
  return {
    points,
    half: 50,
    side: -1,
    angle: 90,
    flat: 0.5,
    ramp: 100,
    ...over,
  };
}

function poseAt(track: AntiGravity, x: number, y: number): SurfacePose | null {
  const pose = AntiGravity.blank();
  return track.pose(x, y, pose) ? pose : null;
}

describe("crossSection", () => {
  it("stays flat without a bank or on the flat share", () => {
    expect(crossSection(30, 50, 0.5, 0)).toEqual({ across: 30, z: 0, phi: 0 });
    expect(crossSection(-20, 50, 0.5, Math.PI / 2)).toEqual({
      across: -20,
      z: 0,
      phi: 0,
    });
  });

  it("curls up to the angle at the road's half, a quarter circle at 90°", () => {
    const radius = 50 / (Math.PI / 2);
    const top = crossSection(50, 50, 0.5, Math.PI / 2);
    expect(top.phi).toBeCloseTo(Math.PI / 2, 6);
    expect(top.across).toBeCloseTo(radius, 6);
    expect(top.z).toBeCloseTo(radius, 6);
  });

  it("keeps the map's distances along the surface (nothing stretched)", () => {
    let length = 0;
    let previous = crossSection(0, 50, 0.5, 1.2);
    for (let u = 0.5; u <= 50; u += 0.5) {
      const point = crossSection(u, 50, 0.5, 1.2);
      length += Math.hypot(
        point.across - previous.across,
        point.z - previous.z,
      );
      previous = point;
    }
    expect(length).toBeCloseTo(50, 1);
  });

  it("goes on straight at the wall's angle past the half (the curbs)", () => {
    const top = crossSection(50, 50, 0.5, Math.PI / 3);
    const curb = crossSection(56, 50, 0.5, Math.PI / 3);
    expect(curb.phi).toBeCloseTo(Math.PI / 3, 6);
    expect(curb.across - top.across).toBeCloseTo(6 * Math.cos(Math.PI / 3), 6);
    expect(curb.z - top.z).toBeCloseTo(6 * Math.sin(Math.PI / 3), 6);
  });
});

describe("AntiGravity", () => {
  it("lays the rising edge on the wall, its normal toward the road", () => {
    const track = new AntiGravity([straightZone()]);
    const radius = 50 / (Math.PI / 2);
    // (the left edge in the zone's middle: map -y, heading +x)
    const pose = poseAt(track, 200, -50);
    expect(pose).not.toBeNull();
    expect(pose!.strength).toBe(1);
    expect(pose!.lift).toBeCloseTo(radius, 4);
    expect(pose!.shiftX).toBeCloseTo(0, 6);
    expect(-50 + pose!.shiftY).toBeCloseTo(-radius, 4);
    expect(pose!.angle).toBeCloseTo(Math.PI / 2, 4);
    // Horizontal, toward the road's middle (map +y: world -y)
    expect(pose!.nx).toBeCloseTo(0, 6);
    expect(pose!.ny).toBeCloseTo(-1, 6);
    expect(pose!.nz).toBeCloseTo(0, 6);
  });

  it("leaves the flat share and the low side flat", () => {
    const track = new AntiGravity([straightZone()]);
    for (const y of [0, 20, 50]) {
      const pose = poseAt(track, 200, y)!;
      expect(pose.lift).toBe(0);
      expect(pose.shiftY).toBeCloseTo(0, 9);
      expect(pose.nz).toBe(1);
    }
  });

  it("rises on the right with side 1", () => {
    const track = new AntiGravity([straightZone({ side: 1 })]);
    const pose = poseAt(track, 200, 50)!;
    expect(pose.lift).toBeGreaterThan(30);
    expect(pose.ny).toBeCloseTo(1, 6);
    expect(poseAt(track, 200, -50)!.lift).toBe(0);
  });

  it("eases the bank in and out along its ramps", () => {
    const track = new AntiGravity([straightZone()]);
    const start = poseAt(track, 0, -50)!;
    const ramp = poseAt(track, 50, -50)!;
    const middle = poseAt(track, 200, -50)!;
    expect(start.strength).toBe(0);
    expect(start.lift).toBe(0);
    expect(ramp.strength).toBeCloseTo(0.5, 6);
    expect(ramp.angle).toBeCloseTo(Math.PI / 4, 4);
    expect(middle.lift).toBeGreaterThan(ramp.lift);
  });

  it("knows nothing off its zones (past their ends, beside them)", () => {
    const track = new AntiGravity([straightZone()]);
    expect(poseAt(track, -20, 0)).toBeNull();
    expect(poseAt(track, 430, 0)).toBeNull();
    expect(poseAt(track, 200, 120)).toBeNull();
    expect(poseAt(track, 200, -120)).toBeNull();
  });

  it("follows a curve: its normal across the way there", () => {
    // A quarter circle (radius 200) turning right (map y down: east, then south),
    // its left (outer) side rising
    const points: [number, number][] = [];
    for (let a = 0; a <= 90; a += 2) {
      const r = (a * Math.PI) / 180;
      points.push([200 * Math.sin(r), 200 - 200 * Math.cos(r)]);
    }
    const track = new AntiGravity([
      { points, half: 50, side: -1, angle: 80, flat: 0.3, ramp: 60 },
    ]);
    // Its middle (45°), on the outer edge
    const r = Math.PI / 4;
    const cx = 200 * Math.sin(r);
    const cy = 200 - 200 * Math.cos(r);
    const ox = cx + 50 * Math.sin(r);
    const oy = cy - 50 * Math.cos(r);
    const pose = poseAt(track, ox, oy)!;
    expect(pose.angle).toBeCloseTo((80 * Math.PI) / 180, 2);
    // The way there: (cos 45°, sin 45°) (map); the normal across it, leaning in
    expect(pose.tx * pose.nx + pose.ty * -pose.ny).toBeCloseTo(0, 2);
    const outward = { x: Math.sin(r), y: -Math.cos(r) };
    // (the normal's horizontal part points to the circle's centre: map -outward)
    expect(pose.nx * -outward.x + -pose.ny * -outward.y).toBeGreaterThan(0.9);
  });
});

/** A fold along the edge y = 100 from x 0 to 200, the map beyond (south) down a wall */
function southFold(over: Partial<AntiGravityFold> = {}): AntiGravityFold {
  return {
    kind: "fold",
    from: [0, 100],
    to: [200, 100],
    radius: 16,
    depth: 200,
    angle: 90,
    ...over,
  };
}

describe("foldSection", () => {
  it("stays flat before the edge", () => {
    expect(foldSection(-5, 16, Math.PI / 2)).toEqual({
      along: -5,
      z: 0,
      phi: 0,
    });
  });

  it("rounds the edge (a quarter pipe), then goes straight down", () => {
    const arc = (16 * Math.PI) / 2;
    const end = foldSection(arc, 16, Math.PI / 2);
    expect(end.along).toBeCloseTo(16, 6);
    expect(end.z).toBeCloseTo(-16, 6);
    expect(end.phi).toBeCloseTo(Math.PI / 2, 6);
    const low = foldSection(arc + 100, 16, Math.PI / 2);
    expect(low.along).toBeCloseTo(16, 6);
    expect(low.z).toBeCloseTo(-116, 6);
    // (up a wall: the same, mirrored)
    expect(foldSection(arc + 100, 16, Math.PI / 2, false).z).toBeCloseTo(
      116,
      6,
    );
  });

  it("keeps the map's distances along it (nothing stretched)", () => {
    let length = 0;
    let previous = foldSection(0, 16, Math.PI / 2);
    for (let d = 0.5; d <= 120; d += 0.5) {
      const point = foldSection(d, 16, Math.PI / 2);
      length += Math.hypot(point.along - previous.along, point.z - previous.z);
      previous = point;
    }
    expect(length).toBeCloseTo(120, 1);
  });
});

describe("AntiGravity: folds", () => {
  it("leaves the map before the edge and off its ends flat", () => {
    const track = new AntiGravity([southFold()]);
    expect(poseAt(track, 100, 90)).toBeNull();
    expect(poseAt(track, -40, 150)).toBeNull();
    expect(poseAt(track, 260, 150)).toBeNull();
    expect(poseAt(track, 100, 320)).toBeNull();
  });

  it("draws the map past the edge down the wall, its normal outward", () => {
    const track = new AntiGravity([southFold()]);
    const arc = (16 * Math.PI) / 2;
    const pose = poseAt(track, 120, 100 + arc + 60)!;
    // (drawn 16 px past the edge, 76 down; facing south: world -y)
    expect(100 + arc + 60 + pose.shiftY).toBeCloseTo(116, 6);
    expect(pose.shiftX).toBeCloseTo(0, 6);
    expect(pose.lift).toBeCloseTo(-76, 6);
    expect(pose.nx).toBeCloseTo(0, 6);
    expect(pose.ny).toBeCloseTo(-1, 6);
    expect(pose.nz).toBeCloseTo(0, 6);
    expect(pose.strength).toBeCloseTo(1, 6);
  });

  it("pitches the kart and the camera with the wall", () => {
    const rig = new AntiGravityRig(new AntiGravity([southFold()]));
    const obj = new Object3D();
    obj.position.set(120, -200, 0);
    const pose = rig.placeKart(obj, 120, 200, 0)!;
    const up = new Vector3(0, 0, 1).applyQuaternion(obj.quaternion);
    expect(up.y).toBeCloseTo(-1, 6);
    expect(obj.position.z).toBeCloseTo(pose.lift, 6);
    const camera = new PerspectiveCamera();
    const target = new Vector3();
    for (let i = 0; i < 200; i++) {
      // (behind the kart going down: north of it, over it)
      camera.position.set(120, -170, 10);
      target.set(120, -230, 0);
      rig.placeCamera(camera, target, 120, 200, 0, pose, 16);
    }
    // The camera up the wall from the kart, out from it; looking down it
    expect(camera.position.z).toBeGreaterThan(obj.position.z + 20);
    expect(camera.position.y).toBeLessThan(obj.position.y - 5);
    expect(target.z).toBeLessThan(obj.position.z);
  });

  it("keeps the banked sections as they were beside a fold", () => {
    const zone = straightZone();
    const alone = new AntiGravity([zone]);
    const both = new AntiGravity([
      southFold({ from: [0, 900], to: [200, 900] }),
      zone,
    ]);
    expect(both.folds.length).toBe(1);
    expect(both.zones.length).toBe(1);
    expect(poseAt(both, 200, -50)).toEqual(poseAt(alone, 200, -50));
  });
});

describe("AntiGravityRig", () => {
  it("stands the kart on the surface, its up the normal", () => {
    const rig = new AntiGravityRig(new AntiGravity([straightZone()]));
    const obj = new Object3D();
    // (its flat place: 5 over the ground at (200, -50); world y = -map y)
    obj.position.set(200, 50, 5);
    const pose = rig.placeKart(obj, 200, -50, 0)!;
    const up = new Vector3(0, 0, 1).applyQuaternion(obj.quaternion);
    expect(up.x).toBeCloseTo(pose.nx, 6);
    expect(up.y).toBeCloseTo(pose.ny, 6);
    expect(up.z).toBeCloseTo(pose.nz, 6);
    // The surface's point, then 5 along the normal
    expect(obj.position.x).toBeCloseTo(200 + pose.shiftX, 6);
    expect(obj.position.y).toBeCloseTo(50 - pose.shiftY + 5 * pose.ny, 6);
    expect(obj.position.z).toBeCloseTo(pose.lift + 5 * pose.nz, 6);
  });

  it("leaves a kart off the sections flat, upright", () => {
    const rig = new AntiGravityRig(new AntiGravity([straightZone()]));
    const obj = new Object3D();
    obj.quaternion.set(0.3, 0, 0, 1).normalize();
    obj.position.set(600, -600, 5);
    expect(rig.placeKart(obj, 600, 600, 0)).toBeNull();
    expect(obj.position.toArray()).toEqual([600, -600, 5]);
    expect(obj.quaternion.toArray()).toEqual([0, 0, 0, 1]);
  });

  it("rolls the camera smoothly toward the surface, upright again after", () => {
    const rig = new AntiGravityRig(new AntiGravity([straightZone()]));
    const camera = new PerspectiveCamera();
    const target = new Vector3();
    const obj = new Object3D();
    const pose = rig.placeKart(obj, 200, -50, 0);
    camera.position.set(192, 50, 8);
    target.set(280, 50, 0);
    rig.placeCamera(camera, target, 200, -50, 0, pose, 16);
    const first = rig.cameraRoll;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(Math.PI / 2);
    for (let i = 0; i < 200; i++) {
      rig.placeCamera(camera, target, 200, -50, 0, pose, 16);
    }
    expect(rig.cameraRoll).toBeCloseTo(Math.PI / 2, 3);
    expect(camera.up.y).toBeCloseTo(-1, 3);
    for (let i = 0; i < 200; i++) {
      rig.placeCamera(camera, target, 200, -50, 0, null, 16);
    }
    expect(rig.cameraRoll).toBe(0);
    expect(camera.up.toArray()).toEqual([0, 0, 1]);
  });
});

describe("Circuits' anti-gravity sections", () => {
  it("only Circuit Tina has some (the others drawn and driven as before)", () => {
    for (const circuit of [frostPeak, lavaWorks, ninjaMaze, soupForest]) {
      expect("antiGravity" in circuit).toBe(false);
    }
    const zones = tina.antiGravity as AntiGravityZone[];
    expect(zones.length).toBe(3);
    for (const zone of zones) {
      expect(zone.points.length).toBeGreaterThan(20);
      expect(zone.angle).toBeLessThanOrEqual(90);
      expect([1, -1]).toContain(zone.side);
    }
  });

  it("Circuit Tina: a flat start, a wall in La Paroi's middle", () => {
    const zones = tina.antiGravity as AntiGravityZone[];
    const track = new AntiGravity(zones);
    expect(
      poseAt(track, tina.startPosition.x, tina.startPosition.y),
    ).toBeNull();
    const paroi = zones[0];
    const middle = paroi.points[Math.floor(paroi.points.length / 2)];
    const next = paroi.points[Math.floor(paroi.points.length / 2) + 1];
    const way = Math.hypot(next[0] - middle[0], next[1] - middle[1]);
    // Its rising edge (the driving direction's left)
    const lx = middle[0] + ((next[1] - middle[1]) / way) * paroi.half;
    const ly = middle[1] - ((next[0] - middle[0]) / way) * paroi.half;
    const pose = poseAt(track, lx, ly)!;
    expect(pose.strength).toBe(1);
    expect((pose.angle * 180) / Math.PI).toBeGreaterThan(80);
  });

  it("Toit Néon: a flat deck, « La Façade » down its tower's wall", () => {
    const sections = rooftop.antiGravity as AntiGravitySection[];
    expect(sections.length).toBe(1);
    const fold = sections[0] as AntiGravityFold;
    expect(isFold(fold)).toBe(true);
    const track = new AntiGravity(sections);
    expect(
      poseAt(track, rooftop.startPosition.x, rooftop.startPosition.y),
    ).toBeNull();
    for (const spawn of rooftop.spawns) {
      expect(poseAt(track, spawn.x, spawn.y)).toBeNull();
    }
    // The bottom of its U-turn: on the wall, upright on it, far under the deck
    const middle = (fold.from[0] + fold.to[0]) / 2;
    const pose = poseAt(track, middle, fold.from[1] + fold.depth - 20)!;
    expect(pose.strength).toBeCloseTo(1, 6);
    expect(pose.nz).toBeCloseTo(0, 6);
    expect(pose.lift).toBeLessThan(-150);
  });

  it("an empty list changes nothing", () => {
    const track = new AntiGravity([]);
    expect(poseAt(track, 100, 100)).toBeNull();
  });
});
