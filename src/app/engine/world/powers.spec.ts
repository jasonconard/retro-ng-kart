import {
  BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Scene,
  Sprite,
  Vector3,
} from "three";
import { Racer } from "../models/racer";
import { Driver } from "../models/driver";
import {
  AIM_BACK,
  AIM_FORWARD,
  POWERS,
  POWER_IDS,
  drawPower,
  powerWeights,
} from "../models/power";
import { HubClimbs } from "../hub/hub-climb";
import { gorgeWall, WALL, wallPoint } from "../hub/testing/gorge-wall";
import { AntiGravity } from "./antigravity";
import { SurfacePlacer } from "./antigravity-place";
import { PowerHost, Powers, nearestAhead } from "./powers";

function kart(x: number, y: number, angle = 0): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3 } } as Driver,
    rotation: 0,
  });
  racer.x = x;
  racer.y = y;
  racer.angle = angle;
  racer.fallStart = -1;
  racer.accelerationLevel = 200;
  return racer;
}

const host: PowerHost = {
  heightAt: () => 0,
  isWall: () => false,
  setBonus: () => undefined,
  push: () => undefined,
  rankOf: () => 0.5,
  swap: () => undefined,
  sound: () => undefined,
};

describe("objects", () => {
  it("has one object per driver", () => {
    expect(POWER_IDS).toHaveLength(12);
    expect(new Set(POWER_IDS.map((id) => POWERS[id].driverId)).size).toBe(12);
  });

  it("gives more boosts to the last ones, more traps to the first ones", () => {
    const first = powerWeights(0);
    const last = powerWeights(1);
    expect(last.carrot).toBeGreaterThan(first.carrot);
    expect(first.oil).toBeGreaterThan(last.oil);
    expect(POWER_IDS).toContain(drawPower(0.5, 0.999));
  });

  it("finds the nearest kart ahead, not behind", () => {
    // Heading +y (angle 0)
    const me = kart(0, 0);
    const ahead = kart(0, 50);
    const behind = kart(0, -10);
    const far = kart(0, 500);
    expect(nearestAhead(me, [me, ahead, behind, far], 200)).toBe(ahead);
    expect(nearestAhead(me, [me, behind], 200)).toBeNull();
  });

  it("makes a kart hit spin out, unless its shield takes the hit", () => {
    const a = kart(0, 0);
    const b = kart(0, 5);
    const powers = new Powers(new Scene(), [a, b], host, null);
    expect(powers.hit(a, 1000, 800)).toBe(true);
    expect(a.spinUntil).toBe(1800);
    expect(a.accelerationLevel).toBeLessThan(200);

    b.shieldUntil = 5000;
    expect(powers.hit(b, 1000, 800)).toBe(false);
    expect(b.shieldUntil).toBeLessThan(1000);
    expect(b.spinUntil).toBeLessThan(1000);
  });

  it("keeps a kart safe a moment after a hit (it can get out of the oil)", () => {
    const a = kart(0, 0);
    const powers = new Powers(new Scene(), [a], host, null);
    expect(powers.hit(a, 1000, 800)).toBe(true);
    // Spinning, then safe 1.5 s more
    expect(powers.hit(a, 1500, 800)).toBe(false);
    expect(powers.hit(a, 3000, 800)).toBe(false);
    expect(powers.hit(a, 3400, 800)).toBe(true);
  });

  it("on a relief: a slick lies on the slope, over the ground; flat on a map", () => {
    // (the ground rises 1 for 2 px toward +x)
    const slope: PowerHost = { ...host, heightAt: (x) => x / 2 };
    const meshes = (scene: Scene) =>
      scene.children.filter((child): child is Mesh => child instanceof Mesh);
    const drop = (relief: boolean) => {
      const a = kart(100, 0);
      const scene = new Scene();
      const powers = new Powers(scene, [a], slope, null, { relief });
      a.power = "oil";
      a.powerUses = 1;
      powers.use(a, 1000);
      return meshes(scene)[0];
    };
    const flat = drop(false);
    expect(flat.position.z).toBeCloseTo(50.08, 5);
    expect(new Vector3(0, 0, 1).applyQuaternion(flat.quaternion).z).toBe(1);
    const laid = drop(true);
    const normal = new Vector3(0, 0, 1).applyQuaternion(laid.quaternion);
    // (the slope's normal: (-1, 0, 2) / sqrt(5))
    expect(normal.x).toBeCloseTo(-1 / Math.sqrt(5), 5);
    expect(normal.y).toBeCloseTo(0, 5);
    expect(normal.z).toBeCloseTo(2 / Math.sqrt(5), 5);
    expect(laid.position.z).toBeGreaterThan(50.5);
    expect((laid.material as MeshBasicMaterial).polygonOffset).toBe(true);
    expect((flat.material as MeshBasicMaterial).polygonOffset).toBe(false);
  });

  it("on a relief: the shockwave's ring is laid on the ground point by point", () => {
    // (a slope toward +x, a step up beyond x = 120)
    const ground = (x: number) => x / 2 + (x > 120 ? 10 : 0);
    const bumpy: PowerHost = { ...host, heightAt: (x) => ground(x) };
    const a = kart(100, 40);
    const scene = new Scene();
    const powers = new Powers(scene, [a], bumpy, null, { relief: true });
    a.power = "shockwave";
    a.powerUses = 1;
    powers.use(a, 1000);
    const ring = scene.children.find(
      (child): child is Mesh => child instanceof Mesh
    );
    const laid = () => {
      const position = ring.geometry.getAttribute(
        "position"
      ) as BufferAttribute;
      let reach = 0;
      for (let i = 0; i < position.count; i++) {
        // (the mesh at its centre, not turned: its points in the world)
        const x = ring.position.x + position.getX(i);
        expect(ring.position.z + position.getZ(i)).toBeCloseTo(
          ground(x) + 1.3,
          4
        );
        reach = Math.max(reach, Math.hypot(position.getX(i), position.getY(i)));
      }
      return reach;
    };
    expect(ring.position.x).toBe(100);
    expect(ring.position.y).toBe(-40);
    expect(new Vector3(0, 0, 1).applyQuaternion(ring.quaternion).z).toBe(1);
    const small = laid();
    // (it grows over the step: still on the ground all round)
    powers.update(1400);
    expect(laid()).toBeGreaterThan(Math.max(small * 3, 30));
    powers.update(1500);
    expect(scene.children).not.toContain(ring);
    // (on a flat map: the plane it was, grown by its scale)
    const flatScene = new Scene();
    const flat = new Powers(flatScene, [a], bumpy, null);
    a.power = "shockwave";
    a.powerUses = 1;
    flat.use(a, 2000);
    flat.update(2400);
    const plane = flatScene.children[0] as Mesh;
    expect(plane.scale.x).toBeGreaterThan(30);
    expect(
      (plane.geometry.getAttribute("position") as BufferAttribute).getZ(0)
    ).toBe(0);
  });

  it("on a relief: the snatch's ring is laid on the ground too; flat on a map", () => {
    // (a slope toward +y, a dip below y = 20)
    const ground = (y: number) => -y / 3 - (y < 20 ? 6 : 0);
    const bumpy: PowerHost = { ...host, heightAt: (_x, y) => ground(y) };
    const a = kart(60, 30);
    const scene = new Scene();
    const powers = new Powers(scene, [a], bumpy, null, { relief: true });
    a.power = "snatch";
    a.powerUses = 1;
    powers.use(a, 1000);
    powers.update(1300);
    const ring = scene.children.find(
      (child): child is Mesh => child instanceof Mesh
    );
    const position = ring.geometry.getAttribute("position") as BufferAttribute;
    let reach = 0;
    for (let i = 0; i < position.count; i++) {
      // (world y is the map's -y)
      const y = -(ring.position.y + position.getY(i));
      expect(ring.position.z + position.getZ(i)).toBeCloseTo(
        ground(y) + 1.3,
        4
      );
      reach = Math.max(reach, Math.hypot(position.getX(i), position.getY(i)));
    }
    // (grown past the dip's edge: its points on both sides of it)
    expect(reach).toBeGreaterThan(10);
    // (on a flat map: a plane, grown by its scale)
    const flatScene = new Scene();
    const flat = new Powers(flatScene, [a], bumpy, null);
    a.power = "snatch";
    a.powerUses = 1;
    flat.use(a, 2000);
    flat.update(2300);
    const plane = flatScene.children.find(
      (child): child is Mesh => child instanceof Mesh
    );
    expect(plane.scale.x).toBeGreaterThan(10);
    expect(
      (plane.geometry.getAttribute("position") as BufferAttribute).getZ(0)
    ).toBe(0);
  });

  describe("a track on two levels (two tunnels crossing, 88 px apart)", () => {
    /** Two floors everywhere: the one nearest the height asked at (none: the low) */
    const floors: PowerHost = {
      ...host,
      heightAt: (_x, _y, level) => ((level ?? 0) > 44 ? 88 : 0),
    };
    const LEVELS = { relief: true, levels: 40 };
    const on = (racer: Racer, h: number) => {
      racer.h = racer.prevH = h;
      return racer;
    };
    const give = (racer: Racer, power: Racer["power"]) => {
      racer.power = power;
      racer.powerUses = 1;
      racer.powerRollUntil = 0;
    };
    const things = (powers: Powers) =>
      (
        powers as unknown as {
          things: { kind: string; level: number; x: number; y: number }[];
        }
      ).things;

    it("a slick stays on the level it was dropped on: drawn there, hits there only", () => {
      // (heading +y: the slick 14 px behind, at y = -14)
      const owner = on(kart(0, 0), 88);
      const under = on(kart(0, -14), 0);
      const scene = new Scene();
      const powers = new Powers(scene, [owner, under], floors, null, LEVELS);
      give(owner, "oil");
      powers.use(owner, 1000);
      const slick = scene.children.find(
        (child): child is Mesh => child instanceof Mesh
      );
      expect(slick.position.z).toBeGreaterThan(88);
      expect(things(powers)[0].level).toBe(88);
      // (the kart in the tunnel under it drives through: nothing)
      powers.update(3000);
      expect(under.spinUntil).toBeLessThan(0);
      // (a kart on its level: it slips)
      on(under, 88);
      powers.update(3016);
      expect(under.spinUntil).toBeGreaterThan(3016);
    });

    it("a potion's cloud poisons its level only", () => {
      const owner = on(kart(0, 0), 0);
      const above = on(kart(0, -9), 88);
      const beside = on(kart(4, -9), 0);
      const scene = new Scene();
      const powers = new Powers(
        scene,
        [owner, above, beside],
        floors,
        null,
        LEVELS
      );
      give(owner, "potion");
      powers.use(owner, 1000, AIM_BACK);
      powers.update(1016);
      expect(things(powers).map((thing) => thing.kind)).toEqual(["cloud"]);
      // (the potion's sprite is gone with it: the cloud's is the only one left)
      const cloud = scene.children.find(
        (child): child is Sprite => child instanceof Sprite
      );
      expect(cloud.position.z).toBeLessThan(40);
      powers.update(1032);
      expect(beside.poisonUntil).toBeGreaterThan(1032);
      expect(above.poisonUntil).toBeLessThan(0);
    });

    it("a shuriken flies under the kart of the other level, hits the next one on its own", () => {
      const owner = on(kart(0, 0), 0);
      const above = on(kart(0, 40), 88);
      const ahead = on(kart(0, 90), 0);
      const scene = new Scene();
      const powers = new Powers(
        scene,
        [owner, above, ahead],
        floors,
        null,
        LEVELS
      );
      give(owner, "shuriken");
      powers.use(owner, 1000);
      const sprite = scene.children.at(-1);
      for (let i = 0; i < 60 && things(powers).length > 0; i++) {
        expect(sprite.position.z).toBeLessThan(40);
        powers.update(1000 + i * 16);
      }
      expect(above.spinUntil).toBeLessThan(0);
      expect(ahead.spinUntil).toBeGreaterThan(1000);
    });

    it("the hat swaps with a kart of its level, not the one over it", () => {
      const owner = on(kart(0, 0), 0);
      const above = on(kart(0, 30), 88);
      const ahead = on(kart(0, 70), 0);
      const swapped: Racer[][] = [];
      const powers = new Powers(
        new Scene(),
        [owner, above, ahead],
        { ...floors, swap: (a, b) => swapped.push([a, b]) },
        null,
        LEVELS
      );
      give(owner, "magicHat");
      powers.use(owner, 1000);
      for (let i = 0; i < 60 && things(powers).length > 0; i++) {
        powers.update(1000 + i * 16);
      }
      expect(swapped).toEqual([[owner, ahead]]);
    });

    it("the lightning, the shockwave, the snatch and the stars: its level's karts only", () => {
      const owner = on(kart(0, 0), 0);
      const above = on(kart(0, 20), 88);
      const ahead = on(kart(0, 30), 0);
      const powers = new Powers(
        new Scene(),
        [owner, above, ahead],
        floors,
        null,
        LEVELS
      );
      give(owner, "lightning");
      powers.use(owner, 1000);
      expect(above.spinUntil).toBeLessThan(0);
      expect(ahead.spinUntil).toBeGreaterThan(1000);
      give(owner, "shockwave");
      powers.use(owner, 1000);
      expect(above.knockY).toBe(0);
      expect(ahead.knockY).toBeGreaterThan(0);
      give(above, "carrot");
      give(ahead, "burger");
      give(owner, "snatch");
      powers.use(owner, 1000);
      expect(owner.power).toBe("burger");
      expect(above.power).toBe("carrot");
      // (the stars fall 45 px ahead, on both places: the kart over them is spared)
      ahead.spinUntil = ahead.safeUntil = -1;
      above.y = 45;
      ahead.y = 50;
      give(owner, "shootingStar");
      powers.use(owner, 9000);
      powers.update(9016);
      expect(above.spinUntil).toBeLessThan(0);
      expect(ahead.spinUntil).toBeGreaterThan(9016);
    });

    it("Gorge rouage's wall: a slick dropped on it stays on it, drawn on its face", () => {
      // (its sheet under the plateau: the ground of what is at its height there,
      // hub-climb.ts; the plateau's 220 px over it)
      const fold = gorgeWall();
      const climbs = new HubClimbs([fold]);
      const wall: PowerHost = {
        ...host,
        heightAt: (x, y, level) => {
          const sheet = climbs.heightAt(x, y, level);
          return Number.isNaN(sheet) ? (x < 19_272 ? 270 : 50) : sheet;
        },
      };
      // (halfway up the lane's last straight, heading up it: west)
      const [x, y] = wallPoint(WALL.exit - WALL.north, 150);
      const owner = on(kart(x, y, -Math.PI / 2), 50);
      // (on the plateau right over the slick's place on the map; on the wall there)
      const above = on(kart(x + 14, y), 270);
      const scene = new Scene();
      const powers = new Powers(scene, [owner, above], wall, null, {
        ...LEVELS,
        surface: new SurfacePlacer(new AntiGravity([fold])),
      });
      give(owner, "oil");
      powers.use(owner, 1000);
      const slick = scene.children.find(
        (child): child is Mesh => child instanceof Mesh
      );
      expect(things(powers)[0].level).toBe(50);
      // (on the face: east of the rim, between the terrace and the plateau)
      expect(slick.position.x).toBeGreaterThan(19_279);
      expect(slick.position.x).toBeLessThan(19_282);
      expect(slick.position.z).toBeGreaterThan(150);
      expect(slick.position.z).toBeLessThan(200);
      powers.update(3000);
      expect(above.spinUntil).toBeLessThan(0);
      on(above, 50);
      powers.update(3016);
      expect(above.spinUntil).toBeGreaterThan(3016);
      // (a slick dropped on the plateau over the sheet lies on the plateau)
      const high = on(kart(x, y, -Math.PI / 2), 270);
      const flat = new Scene();
      const over = new Powers(flat, [high], wall, null, {
        ...LEVELS,
        surface: new SurfacePlacer(new AntiGravity([fold])),
      });
      give(high, "oil");
      over.use(high, 1000);
      const laid = flat.children.find(
        (child): child is Mesh => child instanceof Mesh
      );
      expect(laid.position.x).toBeCloseTo(x + 14, 0);
      expect(laid.position.z).toBeGreaterThan(270);
    });

    it("an item box with a level stands on its level's ground, taken by its karts only", () => {
      // (Gorge rouage's boxes on a viaduct: not for the kart in the gorge under it)
      const spots = [{ x: 0, y: 0, level: 88 }];
      const under = on(kart(0, 0), 0);
      const scene = new Scene();
      const low = new Powers(scene, [under], floors, null, {
        ...LEVELS,
        spots,
      });
      low.update(1000);
      expect(under.power).toBeNull();
      expect(low.availableBoxes(1000)).toHaveLength(1);
      const box = scene.children.find(
        (child): child is Sprite => child instanceof Sprite
      );
      expect(box.position.z).toBeGreaterThan(88);
      const over = on(kart(0, 0), 88);
      const high = new Powers(new Scene(), [over], floors, null, {
        ...LEVELS,
        spots,
      });
      high.update(1000);
      expect(over.power).not.toBeNull();
      // (a box without a level, the other races': any kart's, as before)
      const any = new Powers(new Scene(), [under], floors, null, {
        ...LEVELS,
        spots: [{ x: 0, y: 0 }],
      });
      any.update(1000);
      expect(under.power).not.toBeNull();
    });

    it("a map without levels: everything touches as before", () => {
      const owner = on(kart(0, 0), 88);
      const under = on(kart(0, -14), 0);
      const powers = new Powers(new Scene(), [owner, under], floors, null);
      give(owner, "oil");
      powers.use(owner, 1000);
      expect(Number.isNaN(things(powers)[0].level)).toBe(true);
      powers.update(3000);
      expect(under.spinUntil).toBeGreaterThan(3000);
    });
  });

  it("a barrier (a dome): the hat turns back before it, a shuriken ends on it", () => {
    // (heading +y: the barrier 60 px ahead)
    const domed: PowerHost = {
      ...host,
      isWall: (_x, y) => y > 60,
      barrier: (_x, y) => y > 60,
    };
    const a = kart(0, 0);
    const powers = new Powers(new Scene(), [a], domed, null);
    const things = () =>
      (powers as unknown as { things: { kind: string; y: number }[] }).things;
    a.power = "magicHat";
    a.powerUses = 1;
    powers.use(a, 1000);
    let furthest = 0;
    for (let i = 0; i < 200 && things().length > 0; i++) {
      furthest = Math.max(furthest, things()[0].y);
      powers.update(1000 + i * 16);
    }
    expect(things()).toHaveLength(0);
    expect(furthest).toBeGreaterThan(40);
    expect(furthest).toBeLessThanOrEqual(60);
    a.power = "shuriken";
    a.powerUses = 1;
    powers.use(a, 5000);
    for (let i = 0; i < 30 && things().length > 0; i++) {
      powers.update(5000 + i * 16);
    }
    expect(things()).toHaveLength(0);
  });

  it("a pause over: the boxes taken and the slicks are as old as before it", () => {
    const a = kart(0, 0);
    const b = kart(500, 500);
    const powers = new Powers(new Scene(), [a, b], host, null, {
      spots: [{ x: 0, y: 0 }],
    });
    powers.update(1000);
    expect(a.power).not.toBeNull();
    expect(powers.availableBoxes(1000 + 2000)).toHaveLength(0);
    expect(powers.availableBoxes(1000 + 2600)).toHaveLength(1);
    // (paused 10 s, 2 s after it was taken: back 0.5 s after the pause)
    powers.shift(10_000);
    expect(powers.availableBoxes(13_000 + 400)).toHaveLength(0);
    expect(powers.availableBoxes(13_000 + 600)).toHaveLength(1);
    // (a slick: 20 s on the road, the pause not counted)
    a.power = "oil";
    a.powerUses = 1;
    a.powerRollUntil = 0;
    const things = () => (powers as unknown as { things: unknown[] }).things;
    a.x = 300;
    powers.use(a, 20_000);
    a.x = 0;
    expect(things()).toHaveLength(1);
    powers.shift(30_000);
    powers.update(20_000 + 30_000 + 19_000);
    expect(things()).toHaveLength(1);
    powers.update(20_000 + 30_000 + 21_000);
    expect(things()).toHaveLength(0);
  });

  it("shocks the kart touching a shield", () => {
    const a = kart(0, 0);
    const b = kart(0, 5);
    a.shieldUntil = 5000;
    const powers = new Powers(new Scene(), [a, b], host, null);
    powers.contact(a, b, 1000);
    expect(b.spinUntil).toBeGreaterThan(1000);
    expect(a.shieldUntil).toBeLessThan(1000);
  });

  describe("the aim", () => {
    type Moving = {
      kind: string;
      x: number;
      y: number;
      vx: number;
      vy: number;
    };
    const moving = (powers: Powers) =>
      (powers as unknown as { things: Moving[] }).things;
    const holding = (racer: Racer, power: Racer["power"]) => {
      racer.power = power;
      racer.powerUses = 1;
      racer.powerRollUntil = 0;
      racer.speed = 2;
    };

    it("a shuriken goes the way aimed (the kart's speed ahead kept), ahead by default", () => {
      const me = kart(0, 0);
      const powers = new Powers(new Scene(), [me], host, null);
      holding(me, "shuriken");
      powers.use(me, 1000);
      // (heading +y: ahead, as before the aim)
      expect(moving(powers)[0]).toMatchObject({ x: 0, y: 6, vx: 0, vy: 6.5 });
      holding(me, "shuriken");
      powers.use(me, 1000, { x: 1, y: 0, reach: 1 });
      const shot = moving(powers)[1];
      // (its right: -x on the map)
      expect(shot.x).toBeCloseTo(-6);
      expect(shot.vx).toBeCloseTo(-4.5);
      expect(shot.vy).toBeCloseTo(2);
      holding(me, "shuriken");
      powers.use(me, 1000, AIM_BACK);
      expect(moving(powers)[2].vy).toBeCloseTo(2 - 4.5);
    });

    it("the hat never goes behind", () => {
      const me = kart(0, 0);
      const powers = new Powers(new Scene(), [me], host, null);
      holding(me, "magicHat");
      powers.use(me, 1000, AIM_BACK);
      expect(moving(powers)[0].vy).toBeGreaterThan(0);
    });

    it("a rock thrown as far as its reach (1: its longest, as before)", () => {
      const me = kart(0, 0);
      const powers = new Powers(new Scene(), [me], host, null);
      holding(me, "rock");
      powers.use(me, 1000);
      holding(me, "rock");
      powers.use(me, 1000, { x: 0, y: 1, reach: 0 });
      const [far, near] = moving(powers);
      expect(far.vy).toBeCloseTo(2 + 2.4);
      expect(near.vy).toBeLessThan(far.vy);
      expect(near.vy).toBeGreaterThan(2);
    });

    it("a potion aimed behind is dropped there, aimed ahead thrown", () => {
      const me = kart(0, 0);
      const powers = new Powers(new Scene(), [me], host, null);
      holding(me, "potion");
      powers.use(me, 1000, { x: 0.3, y: -0.9, reach: 0.2 });
      expect(moving(powers)[0]).toMatchObject({ kind: "potion", y: -9 });
      holding(me, "potion");
      powers.use(me, 1000, { x: 0, y: 1, reach: 0.5 });
      expect(moving(powers)[1].kind).toBe("thrown");
    });

    it("the lightning strikes the nearest kart the way aimed", () => {
      const me = kart(0, 0);
      const ahead = kart(0, 60);
      // (on its right: -x)
      const aside = kart(-40, 0);
      const powers = new Powers(new Scene(), [me, ahead, aside], host, null);
      holding(me, "lightning");
      powers.use(me, 1000, { x: 1, y: 0, reach: 1 });
      expect(aside.spinUntil).toBeGreaterThan(1000);
      expect(ahead.spinUntil).toBeLessThan(1000);
    });

    it("each kind of aim its sight: a line, an arc and its landing, a target", () => {
      const me = kart(0, 0);
      const ahead = kart(0, 60);
      const powers = new Powers(new Scene(), [me, ahead], host, null);
      holding(me, "shuriken");
      const line = powers.sightOf(me, AIM_FORWARD);
      expect(line?.kind).toBe("line");
      expect(line?.points.every((p) => Math.abs(p.x) < 1e-9 && p.y > 0)).toBe(
        true
      );
      holding(me, "rock");
      const far = powers.sightOf(me, AIM_FORWARD);
      const near = powers.sightOf(me, { x: 0, y: 1, reach: 0 });
      expect(far?.kind).toBe("lob");
      expect(far?.spot?.y).toBeGreaterThan(near?.spot?.y ?? Infinity);
      // (where it lands: as far as the rock goes)
      expect(far?.spot?.y).toBeCloseTo(6 + (2 + 2.4) * 30);
      holding(me, "lightning");
      expect(powers.sightOf(me, AIM_FORWARD)).toMatchObject({
        kind: "lock",
        target: ahead,
        spot: null,
      });
      const none = powers.sightOf(me, AIM_BACK);
      expect(none?.target).toBe(ahead);
      ahead.x = 500;
      expect(powers.sightOf(me, AIM_FORWARD)?.spot).not.toBeNull();
      holding(me, "carrot");
      expect(powers.sightOf(me, AIM_FORWARD)).toBeNull();
    });

    it("draws the sight while held, hides it when let go", () => {
      const me = kart(0, 0);
      const ahead = kart(0, 60);
      const scene = new Scene();
      const powers = new Powers(scene, [me, ahead], host, null);
      // (nothing made before it shows)
      powers.sight(me, null);
      expect(scene.children).toHaveLength(0);
      holding(me, "rock");
      powers.sight(me, AIM_FORWARD, 100);
      const shown = () => scene.children.filter((child) => child.visible);
      // (12 dots, the landing's ring)
      expect(shown()).toHaveLength(13);
      holding(me, "lightning");
      powers.sight(me, AIM_FORWARD, 116);
      expect(shown()).toHaveLength(1);
      expect(shown()[0].position.y).toBeCloseTo(-60);
      powers.sight(me, null);
      expect(shown()).toHaveLength(0);
      powers.dispose();
      expect(scene.children).toHaveLength(0);
    });

    it("the AIs aim as before: ahead, a trap behind", () => {
      const ai = kart(0, 0);
      ai.ai = {} as Racer["ai"];
      const follower = kart(0, -30);
      const powers = new Powers(new Scene(), [ai, follower], host, null);
      holding(ai, "potion");
      ai.powerUseAt = 0;
      powers.updateAi(ai, 1000);
      expect(moving(powers)[0]).toMatchObject({ kind: "potion", y: -9 });
    });
  });
});
