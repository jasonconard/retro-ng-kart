import {
  BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Scene,
  Vector3,
} from "three";
import { Racer } from "../models/racer";
import { Driver } from "../models/driver";
import {
  AIM_BACK,
  AIM_FORWARD,
  POWERS,
  POWER_IDS,
  PowerId,
  battlePlace,
  chanceTable,
  drawCrazy,
  drawPower,
  powerWeights,
} from "../models/power";
import { HubClimbs } from "../hub/hub-climb";
import { gorgeWall, WALL, wallPoint } from "../hub/testing/gorge-wall";
import { AntiGravity } from "./antigravity";
import { SurfacePlacer } from "./antigravity-place";
import {
  PowerHost,
  Powers,
  RELIEF_LIFT,
  STRIKE,
  lobReach,
  nearestAhead,
} from "./powers";
import { HEAVY_SPIN, flipPose, flipping, spinTurn } from "../models/flip";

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

/** How high its middle is drawn (its points laid on the ground one by one) */
const heightOf = (mesh: Mesh) => {
  const points = mesh.geometry.getAttribute("position");
  return mesh.position.z + points.getZ((points.count - 1) / 2);
};

describe("objects", () => {
  it("has one object per driver (Luna Star two: the star and the three stars)", () => {
    expect(POWER_IDS).toHaveLength(19);
    expect(new Set(POWER_IDS.map((id) => POWERS[id].driverId)).size).toBe(12);
    expect(POWERS.tripleStar.driverId).toBe(POWERS.shootingStar.driverId);
  });

  it("gives more boosts to the last ones, more traps to the first ones", () => {
    const first = powerWeights(0);
    const last = powerWeights(1);
    const boosts = (weights: Record<PowerId, number>) =>
      POWER_IDS.filter((id) => POWERS[id].kind === "boost").reduce(
        (sum, id) => sum + weights[id],
        0
      );
    expect(boosts(last)).toBeGreaterThan(boosts(first) * 3);
    expect(first.oil).toBeGreaterThan(last.oil);
    expect(POWER_IDS).toContain(drawPower(0.5, 0.999));
  });

  it("draws each object mostly at its places (8 karts)", () => {
    const table = chanceTable(8);
    const top = (place: number, n: number) =>
      [...POWER_IDS]
        .sort((a, b) => table[place - 1][b] - table[place - 1][a])
        .slice(0, n);
    // Each place sums to 1, each object is drawn somewhere
    for (const row of table) {
      expect(POWER_IDS.reduce((sum, id) => sum + row[id], 0)).toBeCloseTo(1);
    }
    for (const id of POWER_IDS) {
      expect(Math.max(...table.map((row) => row[id]))).toBeGreaterThan(0.02);
    }
    // The catching-up objects rule the back (6th..8th)
    for (const place of [6, 7, 8]) {
      const best = top(place, 3);
      for (const id of ["rainbow", "elekBall", "comet"] as PowerId[]) {
        expect(best).toContain(id);
      }
    }
    // The oil and the shield ahead, the first almost never a UFO or a comet
    expect(top(1, 1)).toEqual(["oil"]);
    expect(top(2, 3)).toEqual(expect.arrayContaining(["oil", "shield"]));
    expect(table[0].ufo).toBeLessThan(0.002);
    expect(table[0].comet).toBeLessThan(0.002);
    expect(table[0].elekBall).toBeLessThan(0.002);
    // No missile for the first (nobody in front of it), whatever its luck
    expect(table[0].missile + table[0].tripleMissile).toBe(0);
    for (const luck of [1, 3, 5]) {
      for (let k = 0; k < 200; k++) {
        expect(drawPower(0, k / 200, luck)).not.toMatch(/missile/i);
      }
    }
    // The UFO very rare everywhere, more at the back
    for (const row of table) {
      expect(row.ufo).toBeLessThanOrEqual(0.03);
    }
    expect(table[7].ufo).toBeGreaterThan(table[3].ufo);
    // Single-target attacks mostly in the middle, boosts from the 4th on
    expect(table[4].shuriken).toBeGreaterThan(table[0].shuriken);
    expect(table[4].shuriken).toBeGreaterThan(table[7].shuriken);
    expect(table[2].missile).toBeGreaterThan(table[6].missile);
    expect(table[7].tripleMissile).toBeGreaterThan(table[1].tripleMissile);
    expect(table[4].carrot).toBeGreaterThan(table[1].carrot);
    // The shield: rarer for the first than the second
    expect(table[0].shield).toBeLessThan(table[1].shield / 2);
  });

  it("draws the same table for any number of karts at the same places", () => {
    expect(chanceTable(2)[0].oil).toBeCloseTo(chanceTable(8)[0].oil);
    expect(chanceTable(2)[1].comet).toBeCloseTo(chanceTable(8)[7].comet);
  });

  it("draws crazy objects among the attacks and the area ones only", () => {
    for (let i = 0; i < 50; i++) {
      expect(["attack", "area"]).toContain(POWERS[drawCrazy(i / 50)].kind);
    }
    expect(drawCrazy(0.999)).not.toBe("comet");
  });

  it("draws in a battle by the hearts lost, from the middle-front", () => {
    expect(battlePlace(3, 3)).toBeCloseTo(0.3);
    expect(battlePlace(1, 3)).toBeGreaterThan(battlePlace(2, 3));
    expect(battlePlace(0, 3)).toBe(1);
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
    // (each of its points a little over the ground under it)
    const points = laid.geometry.getAttribute("position");
    for (let i = 0; i < points.count; i++) {
      const x = laid.position.x + points.getX(i);
      expect(points.getZ(i)).toBeCloseTo(x / 2 + RELIEF_LIFT + 0.08, 4);
    }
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
          ground(x) + RELIEF_LIFT,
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
        ground(y) + RELIEF_LIFT,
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
      expect(heightOf(slick)).toBeGreaterThan(88);
      expect(things(powers)[0].level).toBe(88);
      // (the kart in the tunnel under it drives through: nothing)
      powers.update(3000);
      expect(under.spinUntil).toBeLessThan(0);
      // (a kart on its level: it slips)
      on(under, 88);
      powers.update(3016);
      expect(under.spinUntil).toBeGreaterThan(3016);
    });

    it("a potion's green puddle sickens its level only", () => {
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
      expect(things(powers).map((thing) => thing.kind)).toEqual([
        "puddle",
        "flash",
      ]);
      const puddle = scene.children.find(
        (child): child is Mesh => child instanceof Mesh
      );
      expect(puddle.position.z).toBeLessThan(40);
      powers.update(1032);
      expect(beside.poisonUntil).toBeGreaterThan(1032);
      expect(beside.slowUntil).toBe(1032 + 2000);
      expect(above.poisonUntil).toBeLessThan(0);
      expect(above.slowUntil).toBeLessThan(0);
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
      powers.update(1000 + STRIKE.time);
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
      // (the star flies under the kart over its way, hits the next one on its own)
      ahead.spinUntil = ahead.safeUntil = -1;
      above.y = 25;
      ahead.y = 50;
      give(owner, "shootingStar");
      powers.use(owner, 9000);
      for (let t = 9016; t < 9300; t += 16) {
        powers.update(t);
      }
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
      expect(heightOf(laid)).toBeGreaterThan(270);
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
      const box = scene.children.find((child) => child instanceof Mesh);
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

  describe("the objects reworked (heavy hits, held behind, broken)", () => {
    type Shot = {
      kind: string;
      x: number;
      y: number;
      vx: number;
      vy: number;
      bounces?: number;
      level: number;
    };
    const shots = (powers: Powers) =>
      (powers as unknown as { things: Shot[] }).things.filter(
        (thing) => thing.kind !== "flash"
      );
    const give = (racer: Racer, power: Racer["power"], uses = 1) => {
      racer.power = power;
      racer.powerUses = uses;
      racer.powerRollUntil = 0;
      racer.speed = 0;
    };
    const steps = (powers: Powers, from: number, to: number) => {
      for (let t = from; t <= to; t += 16) {
        powers.update(t);
      }
    };

    it("a heavy hit: a somersault, longer, its turn no spin; a shield takes it", () => {
      const a = kart(0, 0);
      const powers = new Powers(new Scene(), [a], host, null);
      expect(powers.hit(a, 1000, 1100, null, { heavy: true })).toBe(true);
      expect(a.spinUntil).toBe(1000 + HEAVY_SPIN);
      expect(flipping(a, 1200)).toBe(true);
      expect(spinTurn(a, 1200)).toBe(0);
      const top = flipPose(a, 1500);
      expect(top.lift).toBeCloseTo(9);
      expect(top.angle).toBeCloseTo(Math.PI);
      expect(flipPose(a, 2000).angle).toBeCloseTo(Math.PI * 2);
      // (a plain hit later: a spin again)
      expect(powers.hit(a, 9000, 1100)).toBe(true);
      expect(flipping(a, 9100)).toBe(false);
      expect(spinTurn(a, 9100)).not.toBe(0);
      const b = kart(0, 0);
      b.shieldUntil = 5000;
      const shielded = new Powers(new Scene(), [b], host, null);
      expect(shielded.hit(b, 1000, 1100, null, { heavy: true })).toBe(false);
      expect(b.shieldUntil).toBeLessThan(0);
    });

    it("the rock's blast: wider, a heavy hit", () => {
      const me = kart(0, 0);
      const near = kart(0, 0);
      const powers = new Powers(new Scene(), [me, near], host, null);
      give(me, "rock");
      me.x = -500;
      powers.use(me, 1000, { x: 0, y: 1, reach: 0 });
      // (it lands where `near` waits, 30 px off its blast's centre: hit)
      const rock = shots(powers)[0];
      near.x = rock.x + rock.vx * 30 + 30;
      near.y = rock.y + rock.vy * 30;
      steps(powers, 1016, 1016 + 31 * 16);
      expect(near.flipAt).toBeGreaterThan(1000);
      expect(near.spinUntil - near.flipAt).toBe(HEAVY_SPIN);
    });

    it("a rock held behind: a kart touching it somersaults; an object on it, its holder", () => {
      const me = kart(0, 0);
      const follower = kart(0, -30);
      const powers = new Powers(new Scene(), [me, follower], host, null);
      give(me, "rock");
      expect(powers.hold(me, 1000, true)).toBe(true);
      powers.update(1016);
      expect(me.holding).toBe(true);
      follower.y = -8;
      powers.update(1032);
      expect(follower.flipAt).toBe(1032);
      expect(me.power).toBeNull();
      expect(me.holding).toBe(false);
      // An object from behind on the rock held: its holder somersaults
      const holder = kart(100, 0);
      const thrower = kart(100, -60);
      const other = new Powers(new Scene(), [holder, thrower], host, null);
      give(holder, "rock");
      other.hold(holder, 2000, true);
      give(thrower, "shuriken");
      other.use(thrower, 2000);
      steps(other, 2016, 2400);
      expect(holder.flipAt).toBeGreaterThan(2000);
      expect(holder.power).toBeNull();
    });

    it("a star held behind takes a shuriken from behind in the kart's place; not one from ahead", () => {
      const me = kart(0, 0);
      const back = kart(0, -60);
      const powers = new Powers(new Scene(), [me, back], host, null);
      give(me, "shootingStar");
      powers.hold(me, 1000, true);
      give(back, "shuriken", 3);
      powers.use(back, 1000);
      steps(powers, 1016, 1400);
      expect(me.spinUntil).toBeLessThan(0);
      expect(me.power).toBeNull();
      // (nothing held now: the next one hits)
      powers.use(back, 2000);
      steps(powers, 2016, 2400);
      expect(me.spinUntil).toBeGreaterThan(2000);
      // From ahead: the kart hit, its hat kept
      const you = kart(200, 0);
      const front = kart(200, 60, Math.PI);
      const ahead = new Powers(new Scene(), [you, front], host, null);
      give(you, "magicHat");
      ahead.hold(you, 1000, true);
      give(front, "shuriken");
      ahead.use(front, 1000);
      steps(ahead, 1016, 1400);
      expect(you.spinUntil).toBeGreaterThan(1000);
      expect(you.power).toBe("magicHat");
    });

    it("a potion held behind: a kart touching it sickened, slowed 30 %", () => {
      const slowed: number[] = [];
      const me = kart(0, 0);
      const follower = kart(0, -8);
      const powers = new Powers(
        new Scene(),
        [me, follower],
        { ...host, setBonus: (_r, amount) => slowed.push(amount) },
        null
      );
      give(me, "potion");
      powers.hold(me, 1000, true);
      powers.update(1016);
      expect(follower.poisonUntil).toBeGreaterThan(1016);
      expect(follower.slowUntil).toBe(1016 + 2000);
      expect(slowed).toEqual([0.7]);
      expect(me.power).toBeNull();
    });

    it("a potion thrown breaks where it lands: a green puddle, as far as twice before", () => {
      const me = kart(0, 0);
      const powers = new Powers(new Scene(), [me], host, null);
      give(me, "potion");
      powers.use(me, 1000);
      const potion = shots(powers)[0];
      // (its longest throw: speed 4 for 22 ticks, twice the old 2)
      expect(potion.vy).toBeCloseTo(4);
      steps(powers, 1016, 1016 + 23 * 16);
      const puddle = shots(powers).find((thing) => thing.kind === "puddle");
      expect(puddle?.y).toBeCloseTo(6 + 4 * 22, 0);
    });

    it("a shooting star bounces off the walls, then hits the first kart (its thrower too)", () => {
      // (a wall across the way at y = 40: the star comes back down)
      const walled: PowerHost = { ...host, isWall: (_x, y) => y >= 40 };
      const me = kart(0, 0);
      const powers = new Powers(new Scene(), [me], walled, null);
      give(me, "shootingStar");
      powers.use(me, 1000);
      steps(powers, 1016, 1016 + 9 * 16);
      const star = shots(powers)[0];
      expect(star.vy).toBeLessThan(0);
      expect(star.bounces).toBe(3);
      steps(powers, 1016 + 10 * 16, 1600);
      expect(me.spinUntil).toBeGreaterThan(1000);
      // (no bounces left: gone on the next wall)
      const box: PowerHost = {
        ...host,
        isWall: (x, y) => Math.abs(x) > 20 || Math.abs(y) > 20,
      };
      const lone = kart(0, 0);
      const alone = new Powers(new Scene(), [], box, null);
      give(lone, "shootingStar");
      alone.use(lone, 1000, { x: 0.6, y: 0.8, reach: 1 });
      steps(alone, 1016, 3000);
      expect(shots(alone)).toHaveLength(0);
    });

    it("a shooting star bounces off an obstacle (a trap that stops the karts)", () => {
      const me = kart(0, 0);
      const powers = new Powers(
        new Scene(),
        [me],
        { ...host, obstacle: (_r, _x, y) => y >= 30 && y < 34 },
        null
      );
      give(me, "shootingStar");
      powers.use(me, 1000);
      steps(powers, 1016, 1016 + 8 * 16);
      expect(shots(powers)[0].vy).toBeLessThan(0);
    });

    it("a shooting star bounces off a wall thinner than its step", () => {
      const me = kart(0, 0);
      me.speed = 5;
      const powers = new Powers(
        new Scene(),
        [me],
        { ...host, isWall: (_x, y) => y >= 40 && y < 42.5 },
        null
      );
      give(me, "shootingStar");
      powers.use(me, 1000);
      steps(powers, 1016, 1016 + 8 * 16);
      expect(shots(powers)[0].vy).toBeLessThan(0);
    });

    it("an obstacle is met from where the star is, not its thrower", () => {
      const me = kart(0, 0);
      const from: number[] = [];
      const powers = new Powers(
        new Scene(),
        [me],
        {
          ...host,
          obstacle: (racer, _x, y) => {
            from.push(racer.y);
            return y >= 40 && racer.y < 40;
          },
        },
        null
      );
      give(me, "shootingStar");
      powers.use(me, 1000);
      steps(powers, 1016, 1016 + 12 * 16);
      expect(Math.max(...from)).toBeGreaterThan(30);
      expect(shots(powers)[0].vy).toBeLessThan(0);
      expect(me.y).toBe(0);
    });

    describe("on a relief", () => {
      const relief = (heightAt: (y: number) => number): PowerHost => ({
        ...host,
        heightAt: (_x, y) => heightAt(y),
      });
      const star = (heightAt: (y: number) => number, others: Racer[] = []) => {
        const me = kart(0, 0);
        me.h = heightAt(0);
        const powers = new Powers(
          new Scene(),
          [me, ...others],
          relief(heightAt),
          null,
          { levels: 40 }
        );
        give(me, "shootingStar");
        powers.use(me, 1000);
        return powers;
      };

      it("a cliff sends the star back, a hill does not", () => {
        // (its foot rounded, as the island's cells)
        const cliff = star((y) =>
          y < 40 ? 0 : Math.min(60, ((y - 40) * (y - 40)) / 3)
        );
        steps(cliff, 1016, 1016 + 14 * 16);
        expect(shots(cliff)[0].vy).toBeLessThan(0);
        const hill = star((y) => Math.max(0, y - 40));
        steps(hill, 1016, 1016 + 14 * 16);
        expect(shots(hill)[0].vy).toBeGreaterThan(0);
        expect(shots(hill)[0].level).toBeGreaterThan(10);
      });

      it("a star flies over a jump, over the kart far under it, and lands beyond", () => {
        // (Riviera: a deck 104 high, the landing 90 px further, 25 high)
        const gap = (y: number) => (y < 40 ? 104 : y < 130 ? 0 : 25);
        const under = kart(0, 80);
        under.h = 0;
        const powers = star(gap, [under]);
        steps(powers, 1016, 1016 + 29 * 16);
        const [flying] = shots(powers);
        expect(flying.y).toBeGreaterThan(110);
        expect(flying.level).toBeGreaterThan(90);
        expect(under.spinUntil).toBeLessThan(0);
        steps(powers, 1016 + 30 * 16, 1016 + 120 * 16);
        expect(shots(powers)[0].level).toBe(25);
      });

      it("a rock thrown off an edge bursts where it comes down", () => {
        const me = kart(0, 0);
        me.h = 100;
        const powers = new Powers(
          new Scene(),
          [me],
          relief((y) => (y < 40 ? 100 : 0)),
          null,
          { levels: 40 }
        );
        give(me, "rock");
        powers.use(me, 1000);
        steps(powers, 1016, 1016 + 45 * 16);
        const rock = shots(powers).find((thing) => thing.kind === "thrown");
        expect(rock?.level).toBeGreaterThan(0);
        steps(powers, 1016 + 46 * 16, 1016 + 140 * 16);
        expect(shots(powers).some((thing) => thing.kind === "thrown")).toBe(
          false
        );
      });

      it("a comet in the air leaves alone the kart far under it", () => {
        for (const [h, hit] of [
          [80, false],
          [4, true],
        ] as const) {
          const comet = kart(0, 0);
          comet.h = h;
          comet.airborne = true;
          comet.cometUntil = 5000;
          const under = kart(0, 4);
          under.h = 0;
          const powers = new Powers(
            new Scene(),
            [comet, under],
            relief(() => 0),
            null,
            { levels: 40 }
          );
          powers.update(1016);
          expect(under.spinUntil > 0, `${h} px`).toBe(hit);
        }
      });
    });

    it("the three stars turn round their kart: each press throws one straight, one touches a kart", () => {
      const me = kart(0, 0);
      const scene = new Scene();
      const powers = new Powers(scene, [me], host, null);
      give(me, "tripleStar", 3);
      powers.render(1000);
      const stars = () =>
        scene.children.filter(
          (child) =>
            // (the stars' look: painted colours, no light needed)
            child instanceof Mesh &&
            child.material instanceof MeshBasicMaterial &&
            child.material.vertexColors
        );
      expect(stars()).toHaveLength(3);
      powers.use(me, 1000, AIM_BACK);
      const star = shots(powers)[0];
      expect(star).toMatchObject({ kind: "star", bounces: 4 });
      expect(star.vy).toBeLessThan(0);
      expect(me.powerUses).toBe(2);
      powers.render(1016);
      // (two round it, the one thrown)
      expect(stars()).toHaveLength(3);
      const other = kart(0, 10);
      const two = new Powers(new Scene(), [me, other], host, null);
      two.update(2000);
      expect(other.spinUntil).toBeGreaterThan(2000);
      expect(me.powerUses).toBe(1);
    });

    it("the stars round a kart take a shot in its place, one star each", () => {
      const me = kart(0, 0);
      const back = kart(0, 60, Math.PI);
      const powers = new Powers(new Scene(), [me, back], host, null);
      give(me, "tripleStar", 3);
      give(back, "shuriken");
      powers.use(back, 1000);
      steps(powers, 1016, 1400);
      expect(me.spinUntil).toBeLessThan(0);
      expect(me.powerUses).toBe(2);
    });

    it("a shot breaks what breaks: a star and a hat break each other, a shuriken goes on", () => {
      const a = kart(0, 0);
      const b = kart(0, 80, Math.PI);
      const c = kart(0, 200, Math.PI);
      const powers = new Powers(new Scene(), [a, b], host, null);
      give(a, "shootingStar");
      give(b, "magicHat");
      powers.use(a, 1000);
      powers.use(b, 1000);
      steps(powers, 1016, 1300);
      expect(shots(powers)).toHaveLength(0);
      expect(a.spinUntil).toBeLessThan(0);
      expect(b.spinUntil).toBeLessThan(0);
      // A shuriken through a star: the star gone, the shuriken on to its kart
      const more = new Powers(new Scene(), [a, c], host, null);
      give(a, "shuriken");
      give(c, "shootingStar");
      more.use(a, 2000);
      more.use(c, 2000);
      steps(more, 2016, 2700);
      expect(c.spinUntil).toBeGreaterThan(2000);
      expect(a.spinUntil).toBeLessThan(0);
    });

    it("the rock's blast breaks the stars flying through it", () => {
      const me = kart(0, 0);
      const other = kart(500, 500);
      const powers = new Powers(new Scene(), [me, other], host, null);
      give(other, "shootingStar");
      other.angle = Math.PI;
      powers.use(other, 1000);
      const star = shots(powers)[0];
      star.vx = 0;
      star.vy = 0;
      give(me, "rock");
      me.x = star.x;
      me.y = star.y - 6 - 4.8 * 30;
      powers.use(me, 1000);
      steps(powers, 1016, 1016 + 32 * 16);
      expect(shots(powers).some((thing) => thing.kind === "star")).toBe(false);
    });

    it("the shockwave and the snatch reach twice as far", () => {
      const me = kart(0, 0);
      const far = kart(0, 60);
      const powers = new Powers(new Scene(), [me, far], host, null);
      give(me, "shockwave");
      powers.use(me, 1000);
      expect(far.knockY).toBeGreaterThan(0);
      give(far, "carrot");
      give(me, "snatch");
      powers.use(me, 1000);
      expect(me.power).toBe("carrot");
    });

    it("the lightning reaches twice as far", () => {
      const me = kart(0, 0);
      const far = kart(0, 300);
      const powers = new Powers(new Scene(), [me, far], host, null);
      give(me, "lightning");
      powers.use(me, 1000);
      powers.update(1000 + STRIKE.time);
      expect(far.spinUntil).toBeGreaterThan(1000);
    });

    describe("the lightning told before it falls", () => {
      /** A kart driving on at `speed`, then at `late` once the mark waits for it */
      const struck = (
        speed: number,
        late = speed,
        act: (racer: Racer, now: number) => void = () => undefined
      ) => {
        const me = kart(0, 0);
        const prey = kart(0, 100);
        prey.angle = Math.PI;
        const powers = new Powers(new Scene(), [me, prey], host, null);
        give(me, "lightning");
        powers.use(me, 1000);
        const marks = () =>
          shots(powers).filter((thing) => thing.kind === "strike");
        for (let t = 1000; t <= 1000 + STRIKE.time + 20; t += 1000 / 60) {
          const waits = t > 1000 + STRIKE.time - STRIKE.still + 20;
          prey.y += waits ? late : speed;
          act(prey, t);
          powers.update(t);
          if (t < 1000 + STRIKE.time - 20) {
            expect(prey.spinUntil).toBeLessThan(0);
            expect(marks()).toHaveLength(1);
          }
        }
        expect(marks()).toHaveLength(0);
        return prey.spinUntil > 0;
      };

      it("strikes the kart that drives on, or stands still", () => {
        expect(struck(1.4)).toBe(true);
        expect(struck(0)).toBe(true);
        expect(struck(2.2)).toBe(true);
      });

      it("braking or a boost once the mark waits: out of it", () => {
        expect(struck(1.4, 0.4)).toBe(false);
        expect(struck(1.4, 2.4)).toBe(false);
      });

      it("a shield taken out in time takes it; a kart fallen is left alone", () => {
        expect(struck(1.4, 1.4, (prey) => (prey.shieldUntil = 1e6))).toBe(
          false
        );
        const me = kart(0, 0);
        const prey = kart(0, 100);
        const powers = new Powers(new Scene(), [me, prey], host, null);
        give(me, "lightning");
        powers.use(me, 1000);
        prey.fallStart = 1100;
        powers.update(1100);
        expect(shots(powers)).toHaveLength(0);
      });
    });

    it("tells the player what comes from behind, not what it sees ahead", () => {
      const me = kart(0, 0);
      me.prevX = 0;
      me.prevY = 0;
      const foe = kart(0, -60);
      foe.prevX = 0;
      foe.prevY = -60;
      const powers = new Powers(new Scene(), [me, foe], host, null);
      const told = (now = 1000) =>
        powers.threatsTo(me, now).map(({ power, side }) => [power, side]);
      expect(told()).toEqual([]);
      give(foe, "shootingStar");
      powers.use(foe, 1000);
      expect(told()).toEqual([["shootingStar", 0]]);
      // (past the kart: no longer)
      shots(powers)[0].y = 20;
      expect(told()).toEqual([]);
      give(foe, "lightning");
      powers.use(foe, 2000);
      expect(told(2000)).toEqual([["lightning", 0]]);
      // (facing it: seen)
      shots(powers)[0].y = -50;
      me.angle = Math.PI;
      expect(told(2000)).toEqual([["lightning", 0]]);
    });

    it("the burger: the carrot's boost", () => {
      const boosts: [number, number][] = [];
      const me = kart(0, 0);
      const powers = new Powers(
        new Scene(),
        [me],
        {
          ...host,
          setBonus: (_r, amount, time) => boosts.push([amount, time]),
        },
        null
      );
      give(me, "burger");
      powers.use(me, 1000);
      give(me, "carrot");
      powers.use(me, 2000);
      expect(boosts).toEqual([
        [1.45, 1300],
        [1.45, 1300],
      ]);
    });

    it("an object held only if it is held (not the three stars), let go when used", () => {
      const me = kart(0, 0);
      const powers = new Powers(new Scene(), [me], host, null);
      give(me, "tripleStar", 3);
      expect(powers.hold(me, 1000, true)).toBe(false);
      give(me, "magicHat");
      expect(powers.hold(me, 1000, true)).toBe(true);
      powers.use(me, 1000);
      expect(me.holding).toBe(false);
      expect(lobReach(6, 4.8, 30)).toBe(0);
      expect(lobReach(1000, 4.8, 30)).toBe(1);
    });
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

    it("a rock thrown as far as its reach (1: its longest, twice the old one)", () => {
      const me = kart(0, 0);
      const powers = new Powers(new Scene(), [me], host, null);
      holding(me, "rock");
      powers.use(me, 1000);
      holding(me, "rock");
      powers.use(me, 1000, { x: 0, y: 1, reach: 0 });
      const [far, near] = moving(powers);
      expect(far.vy).toBeCloseTo(2 + 4.8);
      expect(near.vy).toBeLessThan(far.vy);
      expect(near.vy).toBeGreaterThan(2);
    });

    it("a potion aimed behind is broken there (its puddle), aimed ahead thrown", () => {
      const me = kart(0, 0);
      const powers = new Powers(new Scene(), [me], host, null);
      holding(me, "potion");
      powers.use(me, 1000, { x: 0.3, y: -0.9, reach: 0.2 });
      expect(moving(powers)[0]).toMatchObject({ kind: "puddle", y: -9 });
      holding(me, "potion");
      powers.use(me, 1000, { x: 0, y: 1, reach: 0.5 });
      expect(moving(powers).at(-1)?.kind).toBe("thrown");
    });

    it("the lightning strikes the nearest kart the way aimed", () => {
      const me = kart(0, 0);
      const ahead = kart(0, 60);
      // (on its right: -x)
      const aside = kart(-40, 0);
      const powers = new Powers(new Scene(), [me, ahead, aside], host, null);
      holding(me, "lightning");
      powers.use(me, 1000, { x: 1, y: 0, reach: 1 });
      powers.update(1000 + STRIKE.time);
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
      expect(far?.spot?.y).toBeCloseTo(6 + (2 + 4.8) * 30);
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

    it("the AIs: a kart close behind, the potion held there a moment, then broken there", () => {
      const ai = kart(0, 0);
      ai.ai = {} as Racer["ai"];
      const follower = kart(0, -30);
      const powers = new Powers(new Scene(), [ai, follower], host, null);
      holding(ai, "potion");
      ai.powerUseAt = 0;
      powers.updateAi(ai, 1000);
      expect(ai.holding).toBe(true);
      expect(moving(powers)).toHaveLength(0);
      powers.updateAi(ai, 3000);
      expect(ai.holding).toBe(false);
      expect(moving(powers)[0]).toMatchObject({ kind: "puddle", y: -9 });
    });

    it("the AIs throw the rock to land on the kart ahead", () => {
      const ai = kart(0, 0);
      ai.ai = {} as Racer["ai"];
      const target = kart(0, 100);
      const powers = new Powers(new Scene(), [ai, target], host, null);
      holding(ai, "rock");
      ai.speed = 0;
      ai.powerUseAt = 0;
      powers.updateAi(ai, 1000);
      const rock = moving(powers)[0];
      expect(rock.kind).toBe("thrown");
      // (where it lands: by the kart ahead, as a kart going its way sees it)
      expect(rock.y + rock.vy * 30).toBeCloseTo(100, 0);
    });
  });
});

describe("the objects under the water (the Cité engloutie)", () => {
  const swim = (items: (owner: Racer, other: Racer) => void) => {
    const owner = kart(100, 100);
    const other = kart(400, 400);
    owner.h = -90;
    other.h = -90;
    items(owner, other);
    const scene = new Scene();
    const powers = new Powers(
      scene,
      [owner, other],
      { ...host, heightAt: () => -100 },
      null,
      { levels: 40, water: true, spots: [] }
    );
    return { owner, other, scene, powers };
  };
  const meshes = (scene: Scene) =>
    scene.children.filter((one): one is Mesh => one instanceof Mesh);

  it("leaves the ink in a bubble at the kart's own height, not on the bottom", () => {
    const { owner, scene, powers } = swim((racer) => {
      racer.power = "oil";
      racer.powerUses = 1;
    });
    powers.use(owner, 1000);
    powers.render(3000);
    const [bubble] = meshes(scene);
    expect(Math.abs(bubble.position.z - -87)).toBeLessThan(2);
    // (round, not flat)
    expect(bubble.scale.z / bubble.scale.x).toBeGreaterThan(0.8);
  });

  it("bursts on the kart that touches it, not on one well over it", () => {
    const { owner, other, scene, powers } = swim((racer) => {
      racer.power = "oil";
      racer.powerUses = 1;
    });
    powers.use(owner, 1000);
    other.x = 100;
    other.y = 86;
    other.h = -40;
    powers.update(3000);
    expect(meshes(scene)).toHaveLength(1);
    other.h = -92;
    powers.update(3020);
    expect(meshes(scene)).toHaveLength(0);
    expect(other.spinUntil).toBeGreaterThan(3020);
  });
});
