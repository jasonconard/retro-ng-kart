import {
  Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";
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
  screenLean,
  standOn,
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

describe("sprites standing on the anti-gravity sections", () => {
  /** A camera at `from` looking at `at`, its up `up` */
  function camera(
    from: Vector3,
    up: Vector3,
    at = new Vector3()
  ): PerspectiveCamera {
    const cam = new PerspectiveCamera();
    cam.position.copy(from);
    cam.up.copy(up);
    cam.lookAt(at);
    cam.updateMatrixWorld();
    return cam;
  }

  it("turns a sprite's up on screen to the wall's normal", () => {
    // (a wall facing +x: seen from the flat, side on, its normal goes right)
    const normal = new Vector3(1, 0, 0);
    const flat = camera(new Vector3(0, -50, 0), new Vector3(0, 0, 1));
    expect(screenLean(normal, flat)).toBeCloseTo(-Math.PI / 2);
    // (from a kart on the wall: the camera rolled with it, its up the normal)
    const rolled = camera(new Vector3(10, -50, 0), normal);
    expect(Math.abs(screenLean(normal, rolled))).toBeLessThan(0.05);
    // (the wall seen face on: the world's up, no flip)
    const facing = camera(new Vector3(50, 0, 0), new Vector3(0, 0, 1));
    expect(Math.abs(screenLean(normal, facing))).toBeLessThan(1e-6);
  });

  it("stands a sprite on the wall when drawn, upright again off it, its own spin kept", () => {
    const sprite = new Sprite(new SpriteMaterial());
    const placer = new SurfacePlacer(roofTrack);
    expect(placer.place(sprite, ...ON_FACADE, 0, 3)).toBe(true);
    // (the façade's normal: the world's -y; seen side on from the flat, along +x)
    const at = sprite.position.clone();
    const flat = camera(
      at.clone().add(new Vector3(-60, 0, 0)),
      new Vector3(0, 0, 1),
      at
    );
    sprite.material.rotation = 0.3;
    const render = () =>
      sprite.onBeforeRender(
        null as never,
        null as never,
        flat,
        null as never,
        sprite.material,
        null
      );
    render();
    const lean = screenLean(new Vector3(0, -1, 0), flat);
    expect(Math.abs(lean)).toBeGreaterThan(1.4);
    expect(sprite.material.rotation).toBeCloseTo(0.3 + lean);
    render();
    expect(sprite.material.rotation).toBeCloseTo(0.3 + lean);
    // (off the sections: its own turn only)
    expect(placer.place(sprite, 640, 686, 0, 3)).toBe(false);
    expect(sprite.material.rotation).toBeCloseTo(0.3);
    render();
    expect(sprite.material.rotation).toBeCloseTo(0.3);
    standOn(sprite, null);
    expect(sprite.material.rotation).toBeCloseTo(0.3);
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
    // (the wall's box: a cube standing on the wall, turned to its normal; a sprite
    // there would face the camera, flat on the wall seen from the roof or the city)
    const wall = scene.children.find((c) => c instanceof Mesh) as Mesh;
    const roof = scene.children.find((c) => c instanceof Sprite) as Sprite;
    expect(wall).toBeDefined();
    expect(roof.position.toArray()).toEqual([640, -686, 4]);
    const expected = new Object3D();
    new SurfacePlacer(roofTrack).place(expected, x, y, 0, 3.7, true);
    expect(wall.position.distanceTo(expected.position)).toBeLessThan(1e-6);
    // (down the façade: its up the wall's normal, the world's -y)
    expect(upOf(wall).y).toBeLessThan(-0.99);
  });

  it("spins a façade's box round the wall's normal, hides it once taken", () => {
    const scene = new Scene();
    const [x, y] = ON_FACADE;
    const racer = kart(x, y);
    const powers = new Powers(scene, [racer], host, null, {
      spots: [{ x, y }],
      surface: new SurfacePlacer(roofTrack),
    });
    const cube = scene.children.find((c) => c instanceof Mesh) as Mesh;
    const at = cube.position.clone();
    powers.render(650);
    expect(cube.position.distanceTo(at)).toBeLessThan(1e-6);
    expect(upOf(cube).y).toBeLessThan(-0.99);
    powers.update(1000);
    powers.render(1000);
    expect(cube.visible).toBe(false);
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
    // (its sheen: a rim and a glint, light added on the dark wall)
    expect(slick.children.length).toBe(2);
  });

  it("gives no sheen to a slick on the roof", () => {
    const scene = new Scene();
    const racer = kart(640, 686);
    racer.power = "oil";
    racer.powerUses = 1;
    racer.powerRollUntil = 0;
    racer.spinUntil = 0;
    const powers = new Powers(scene, [racer], host, null, {
      surface: new SurfacePlacer(roofTrack),
    });
    powers.use(racer, 1000);
    const slick = scene.children.find((c) => c instanceof Mesh) as Mesh;
    expect(slick.children.length).toBe(0);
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
