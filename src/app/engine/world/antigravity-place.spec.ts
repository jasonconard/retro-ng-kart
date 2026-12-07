import { Mesh, Object3D, Scene, Sprite, Vector3 } from "three";
import {
  AntiGravity,
  AntiGravityFold,
  AntiGravitySection,
  AntiGravityZone,
} from "./antigravity";
import { AntiGravityRig } from "./antigravity-rig";
import {
  SHEET_CLEARANCE,
  SurfacePlacer,
  aboveObject,
  surfacePoint,
} from "./antigravity-place";
import { PowerHost, Powers } from "./powers";
import { Racer } from "../models/racer";
import { Driver } from "../models/driver";
import { arenaBounds } from "./minimap";
import tina from "../../../assets/json/maps/tina.json";
import rooftop from "../../../assets/json/maps/rooftop-arena.json";

const tinaTrack = new AntiGravity(tina.antiGravity as AntiGravitySection[]);
const roofTrack = new AntiGravity(rooftop.antiGravity as AntiGravitySection[]);
const facade = rooftop.antiGravity[0] as AntiGravityFold;

/** A point of Tina's first wall, high on it (map px): its centreline pushed up it */
function onTinaWall(): [number, number] {
  const zone = tina.antiGravity[0] as AntiGravityZone;
  const i = Math.floor(zone.points.length / 2);
  const [ax, ay] = zone.points[i];
  const [bx, by] = zone.points[i + 1];
  const length = Math.hypot(bx - ax, by - ay);
  // (the right of the way, map y down; the rising side's way)
  const rx = -(by - ay) / length;
  const ry = (bx - ax) / length;
  const u = zone.half * 0.9 * zone.side;
  return [ax + rx * u, ay + ry * u];
}

/** On the Façade, low down its vertical wall (map px) */
const ON_FACADE: [number, number] = [640, facade.from[1] + 150];

function upOf(obj: Object3D): Vector3 {
  return new Vector3(0, 0, 1).applyQuaternion(obj.quaternion);
}

describe("objects on the anti-gravity sections", () => {
  it("draws an object where a kart at its place is drawn (Tina's wall, the Façade)", () => {
    for (const [track, [x, y]] of [
      [tinaTrack, onTinaWall()],
      [roofTrack, ON_FACADE],
    ] as const) {
      const rig = new AntiGravityRig(track);
      const kart = new Object3D();
      kart.position.set(x, -y, 2 + 4);
      const pose = rig.placeKart(kart, x, y, 2);
      expect(pose).not.toBeNull();
      expect(pose!.angle).toBeGreaterThan(1);

      const placer = new SurfacePlacer(track);
      const box = new Object3D();
      expect(placer.place(box, x, y, 2, 4)).toBe(true);
      expect(box.position.distanceTo(kart.position)).toBeLessThan(1e-6);
      // (lying on the road: turned as the kart, clear of the surface's sheet)
      const slick = new Object3D();
      placer.place(slick, x, y, 2, 4 - SHEET_CLEARANCE, true);
      expect(slick.position.distanceTo(kart.position)).toBeLessThan(1e-6);
      expect(upOf(slick).distanceTo(upOf(kart))).toBeLessThan(1e-6);
    }
  });

  it("moves an object along the wall's normal by its height", () => {
    const placer = new SurfacePlacer(roofTrack);
    const [x, y] = ON_FACADE;
    const low = new Object3D();
    const high = new Object3D();
    placer.place(low, x, y, 0, 0);
    placer.place(high, x, y, 0, 5);
    // (down the façade: its normal outward, the map's +y, the world's -y)
    const step = high.position.clone().sub(low.position);
    expect(step.y).toBeCloseTo(-5, 3);
    expect(Math.abs(step.x) + Math.abs(step.z)).toBeLessThan(1e-3);
    // The wall well below the roof
    expect(low.position.z).toBeLessThan(-100);
  });

  it("leaves an object off the sections where its caller put it", () => {
    const placer = new SurfacePlacer(roofTrack);
    const box = new Object3D();
    box.position.set(1, 2, 3);
    expect(placer.place(box, 640, 686, 0, 4)).toBe(false);
    expect(box.position.toArray()).toEqual([1, 2, 3]);
    // (a mesh lying on the road: its own turn only)
    expect(placer.place(box, 640, 686, 0, 0, true, 0.5)).toBe(false);
    expect(box.rotation.z).toBeCloseTo(0.5);
    expect(upOf(box).z).toBeCloseTo(1);
    expect(placer.poseAt(640, 686)).toBeNull();
  });

  it("keeps a slick's own turn round the wall's normal", () => {
    const placer = new SurfacePlacer(roofTrack);
    const [x, y] = ON_FACADE;
    const a = new Object3D();
    const b = new Object3D();
    placer.place(a, x, y, 0, 0, true, 0);
    placer.place(b, x, y, 0, 0, true, 1.2);
    expect(upOf(a).distanceTo(upOf(b))).toBeLessThan(1e-6);
    const sideA = new Vector3(1, 0, 0).applyQuaternion(a.quaternion);
    const sideB = new Vector3(1, 0, 0).applyQuaternion(b.quaternion);
    expect(sideA.angleTo(sideB)).toBeCloseTo(1.2, 4);
  });

  it("gives the same point as the pose's own move", () => {
    const pose = AntiGravity.blank();
    expect(tinaTrack.pose(...onTinaWall(), pose)).toBe(true);
    const [x, y] = onTinaWall();
    const point = surfacePoint(pose, x, y, 1, 3, new Vector3());
    expect(point.x).toBeCloseTo(x + pose.shiftX + pose.nx * 3);
    expect(point.y).toBeCloseTo(-(y + pose.shiftY) + pose.ny * 3);
    expect(point.z).toBeCloseTo(1 + pose.lift + pose.nz * 3);
  });

  it("carries things over a kart's head along its up", () => {
    const kart = new Object3D();
    kart.position.set(10, -20, 5);
    expect(aboveObject(kart, 2, new Vector3()).toArray()).toEqual([10, -20, 7]);
    new AntiGravityRig(roofTrack).placeKart(kart, ...ON_FACADE, 0);
    const above = aboveObject(kart, 2, new Vector3()).sub(kart.position);
    expect(above.y).toBeCloseTo(-2, 3);
  });
});

describe("item boxes and objects on the anti-gravity sections", () => {
  const host: PowerHost = {
    heightAt: () => 0,
    isWall: () => false,
    setBonus: () => undefined,
    push: () => undefined,
    rankOf: () => 0.5,
    swap: () => undefined,
    sound: () => undefined,
  };

  function kart(x: number, y: number): Racer {
    const racer = new Racer({
      driver: { stats: { traction: 3, handling: 3 } } as Driver,
      rotation: 0,
    });
    racer.x = x;
    racer.y = y;
    racer.angle = 0;
    racer.fallStart = -1;
    return racer;
  }

  it("lays the boxes on the façade, the others on the roof as before", () => {
    const scene = new Scene();
    const [x, y] = ON_FACADE;
    new Powers(scene, [], host, null, {
      spots: [
        { x, y },
        { x: 640, y: 686 },
      ],
      surface: new SurfacePlacer(roofTrack),
    });
    const [wall, roof] = scene.children.filter((c) => c instanceof Sprite);
    const expected = new Object3D();
    new SurfacePlacer(roofTrack).place(expected, x, y, 0, 4);
    expect(wall.position.distanceTo(expected.position)).toBeLessThan(1e-6);
    expect(roof.position.toArray()).toEqual([640, -686, 4]);
  });

  it("lays an oil slick flat on the wall (turned to its normal)", () => {
    const scene = new Scene();
    const [x, y] = ON_FACADE;
    // (heading down the façade: the slick dropped behind, still on it)
    const racer = kart(x, y);
    racer.power = "oil";
    racer.powerUses = 1;
    racer.powerRollUntil = 0;
    racer.spinUntil = 0;
    const powers = new Powers(scene, [racer], host, null, {
      surface: new SurfacePlacer(roofTrack),
    });
    powers.use(racer, 1000);
    const slick = scene.children.find((c) => c instanceof Mesh) as Mesh;
    expect(slick).toBeDefined();
    const up = upOf(slick);
    // (down the façade: its normal the world's -y)
    expect(up.y).toBeLessThan(-0.99);
    expect(slick.position.z).toBeLessThan(-50);
  });
});

describe("the arena's mini-map", () => {
  it("frames the Toit Néon's façade unfolded below its roof", () => {
    const bounds = arenaBounds(rooftop.arena, [facade]);
    expect(bounds.y + bounds.height).toBeCloseTo(facade.from[1] + facade.depth);
    expect(bounds.x).toBeLessThanOrEqual(facade.from[0]);
    const plain = arenaBounds(rooftop.arena);
    expect(plain.width).toBeCloseTo(plain.height);
  });
});
