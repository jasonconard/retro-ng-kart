import { Scene } from "three";
import { describe, expect, it } from "vitest";
import { CircuitConveyor } from "../models/circuit";
import { Driver } from "../models/driver";
import { Difficulty } from "../models/rules";
import { MoveAction, Racer } from "../models/racer";
import { HIT_SAFE, HIT_SPIN, spinKart } from "../traps/trap";
import { beltPush } from "../world/belts";
import {
  boxDistance,
  FEATURE_HYSTERESIS,
  HubCircuitFeatures,
  HubFeatures,
  HubFeaturesHost,
  nextLive,
  unpackWalls,
  wallAt,
} from "./hub-features";

/** A slope going down along +x: 0.2 per map pixel */
const slope = (x: number) => -0.2 * x;

function kart(x: number, y: number): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3, speed: 3 } } as Driver,
    rotation: 0,
    difficulty: Difficulty.cc100,
  });
  racer.x = racer.prevX = x;
  racer.y = racer.prevY = y;
  racer.fallStart = -1;
  racer.outAt = -1;
  return racer;
}

const BELT: CircuitConveyor = {
  x: 1000,
  y: 1000,
  width: 40,
  height: 400,
  dx: 0,
  dy: -1,
  boost: 0.55,
  arrows: true,
};

/** A circuit's square at 1000..1400 with a snowball rolling +x and a belt up -y */
function circuit(): HubCircuitFeatures {
  return {
    id: "test",
    name: "Test",
    box: [1000, 1000, 1400, 1400],
    traps: [
      {
        type: "snowball",
        x: 1100,
        y: 1200,
        dx: 1,
        dy: 0,
        period: 1000,
        phase: 10,
      },
    ],
    conveyors: [BELT],
  };
}

function host(
  more: Partial<HubFeaturesHost> = {}
): HubFeaturesHost & { pushes: [number, number][] } {
  const pushes: [number, number][] = [];
  return {
    pushes,
    heightAt: slope,
    isWall: () => false,
    hit: (racer, now) => spinKart(racer, now),
    hopHeight: () => 0,
    active: () => true,
    sound: () => undefined,
    ready: () => true,
    push: (racer, dx, dy) => {
      pushes.push([dx, dy]);
      racer.x += dx;
      racer.y += dy;
    },
    ...more,
  };
}

describe("hub features: the circuits' traps and belts on the island", () => {
  it("measures the kart's distance to a circuit's square", () => {
    const box: HubCircuitFeatures["box"] = [1000, 1000, 1400, 1400];
    expect(boxDistance(box, 1200, 1200)).toBe(0);
    expect(boxDistance(box, 700, 1200)).toBe(300);
    expect(boxDistance(box, 1700, 1800)).toBe(500);
  });

  it("is built near a square, let go only a little further (hysteresis)", () => {
    expect(nextLive(false, 899, 900)).toBe(true);
    expect(nextLive(false, 901, 900)).toBe(false);
    // (live: kept up to the range and the hysteresis)
    expect(nextLive(true, 901, 900)).toBe(true);
    expect(nextLive(true, 900 + FEATURE_HYSTERESIS, 900)).toBe(true);
    expect(nextLive(true, 901 + FEATURE_HYSTERESIS, 900)).toBe(false);
  });

  it("gives the climbing walls of the nearest circuit, not the first one's", () => {
    // (Toit Néon's lanes under its deck, a neighbour before it in the list live too)
    const climb = (id: string, x: number): HubCircuitFeatures => ({
      id,
      name: id,
      box: [x, 1000, x + 400, 1400],
      traps: [],
      conveyors: [],
      antiGravity: [
        {
          kind: "fold",
          from: [x + 100, 1232],
          to: [x + 100, 1168],
          radius: 16,
          depth: 200,
          angle: -90,
          rise: 142,
          before: 40,
          shift: [0, 0],
          base: 37,
          under: true,
        },
      ],
    });
    const features = new HubFeatures(
      new Scene(),
      [climb("voisin", 2000), climb("tour", 1000)],
      host(),
      900
    );
    const player = kart(1200, 1200);
    features.tick(0, player);
    expect(features.live).toEqual(["voisin", "tour"]);
    expect(features.antiGravity()?.climbs.inLane(1200, 1200, 37)).toBe(true);
    player.x = 2200;
    features.tick(17, player);
    expect(features.antiGravity()?.climbs.inLane(2200, 1200, 37)).toBe(true);
  });

  it("builds a group's meshes only near it and frees them away", () => {
    const scene = new Scene();
    const features = new HubFeatures(scene, [circuit()], host(), 600);
    const player = kart(3000, 1200);
    features.tick(0, player);
    expect(features.live).toEqual([]);
    expect(scene.children.length).toBe(0);
    // (near: the snowballs' mesh and the belt's strip)
    player.x = 1950;
    features.tick(17, player);
    expect(features.live).toEqual(["test"]);
    const built = scene.children.length;
    expect(built).toBeGreaterThan(0);
    // (just beyond the range: kept)
    player.x = 2100;
    features.tick(34, player);
    expect(features.live).toEqual(["test"]);
    // (far: let go, nothing left in the scene)
    player.x = 2300;
    features.tick(51, player);
    expect(features.live).toEqual([]);
    expect(scene.children.length).toBe(0);
    features.dispose();
  });

  it("waits for the island's ground under a square before building it", () => {
    let ready = false;
    const scene = new Scene();
    const features = new HubFeatures(
      scene,
      [circuit()],
      host({ ready: () => ready }),
      600
    );
    const player = kart(1200, 1500);
    features.tick(0, player);
    expect(features.live).toEqual([]);
    ready = true;
    features.tick(17, player);
    expect(features.live).toEqual(["test"]);
    features.dispose();
    expect(scene.children.length).toBe(0);
  });

  it("shows the built track's traps while its building is open, moving with the game paused", () => {
    const scene = new Scene();
    const features = new HubFeatures(scene, [], host(), 600);
    const track = (id: string): HubCircuitFeatures => ({
      ...circuit(),
      id,
      conveyors: [],
      traps: [
        {
          type: "spikes",
          x: 1200,
          y: 1200,
          width: 42,
          depth: 40,
          period: 2600,
          on: 1000,
        },
      ],
    });
    // (building closed: only as the kart comes near, as any circuit's)
    features.setBuilt(0, track("made"));
    expect(features.live).toEqual([]);
    features.building = true;
    expect(features.live).toEqual(["made"]);
    // (no tick: the spikes come out and go back all the same)
    const player = kart(3000, 1200);
    const heights = new Set<string>();
    for (let now = 0; now < 2600; now += 100) {
      features.render(now, player);
      const scales: number[] = [];
      scene.traverse(({ scale }) => scales.push(scale.z));
      heights.add(scales.join(" "));
    }
    expect(heights.size).toBeGreaterThan(2);
    // (a piece placed: the new ones there at once, the old ones gone)
    const count = scene.children.length;
    features.setBuilt(0, track("again"));
    expect(features.live).toEqual(["again"]);
    expect(scene.children.length).toBe(count);
    features.building = false;
    features.tick(500, player);
    expect(features.live).toEqual([]);
    features.setBuilt(0, null);
    expect(scene.children.length).toBe(0);
    features.dispose();
  });

  it("spins out the kart a snowball runs into, as in the races", () => {
    const features = new HubFeatures(new Scene(), [circuit()], host(), 600);
    const player = kart(1160, 1200);
    let now = 1000;
    for (let i = 0; i < 400 && player.spinUntil < 0; i++) {
      now += 1000 / 60;
      features.tick(now, player);
      features.render(now, player);
    }
    expect(player.spinUntil).toBeGreaterThan(0);
    const hitAt = player.spinUntil - HIT_SPIN;
    expect(player.safeUntil).toBe(hitAt + HIT_SPIN + HIT_SAFE);
    features.dispose();
  });

  it("runs its traps on a race's clock when given (every side of a race together)", () => {
    // (a blade swinging along x over (1200, 1200): through its middle at 0, 1 100,
    // 2 200 ms..., at its reach a quarter period off)
    const blade: HubCircuitFeatures = {
      ...circuit(),
      traps: [
        {
          type: "pendulum",
          x: 1200,
          y: 1200,
          angle: 0,
          reach: 21,
          period: 2200,
          phase: 0,
        },
      ],
      conveyors: [],
    };
    const features = new HubFeatures(
      new Scene(),
      [blade],
      host({ heightAt: () => 0 }),
      600
    );
    const player = kart(1200, 1320);
    const other = kart(5000, 5000);
    let now = 0;
    for (let k = 0; k < 33; k++) {
      now += 1000 / 60;
      features.tick(now, player, [player, other]);
    }
    // (its own clock: 567 ms, the blade at its reach, clear of the middle)
    other.x = other.prevX = 1200;
    other.y = other.prevY = 1200;
    now += 1000 / 60;
    features.tick(now, player, [player, other]);
    expect(other.spinUntil).toBeLessThan(now);
    // (the race's clock: 2 200 ms, the blade through the middle)
    now += 1000 / 60;
    features.tick(now, player, [player, other], 2200);
    expect(other.spinUntil).toBeGreaterThan(now);
    features.dispose();
  });

  it("leaves a kart's keys as they are with no trap live", () => {
    const features = new HubFeatures(new Scene(), [circuit()], host(), 600);
    const player = kart(3000, 1200);
    features.tick(0, player);
    const actions = { [MoveAction.go_forward]: true };
    expect(features.aiActions(player, actions)).toBe(actions);
    features.dispose();
  });

  it("pushes the kart along a belt, against it a brake, not in the air", () => {
    const features = new HubFeatures(
      new Scene(),
      [{ ...circuit(), traps: [] }],
      host(),
      600
    );
    const player = kart(1020, 1300);
    features.tick(0, player);
    expect(player.y).toBeLessThan(1300);
    expect(player.x).toBe(1020);
    // (airborne: not pushed)
    const y = player.y;
    player.airborne = true;
    features.tick(17, player);
    expect(player.y).toBe(y);
    features.dispose();
  });

  it("walls a circuit's fenced banks, only while it is live", () => {
    // (2 px cells from (1000, 1000): row 0 cells 3..4 walled, row 1 open, row 2 from
    // cell 0 to the row's end)
    const walls = {
      x: 1000,
      y: 1000,
      cell: 2,
      cols: 6,
      rows: [[3, 2], [], [0, 6]],
    };
    const mask = unpackWalls(walls);
    expect([...mask.cells]).toEqual([
      0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1,
    ]);
    expect(wallAt(mask, 1006.5, 1001)).toBe(true);
    expect(wallAt(mask, 1005.9, 1001)).toBe(false);
    expect(wallAt(mask, 1006.5, 1003)).toBe(false);
    expect(wallAt(mask, 1011.9, 1005)).toBe(true);
    // (out of the mask: open)
    expect(wallAt(mask, 999, 1005)).toBe(false);
    expect(wallAt(mask, 1012, 1005)).toBe(false);
    expect(wallAt(mask, 1006, 1006)).toBe(false);
    const features = new HubFeatures(
      new Scene(),
      [{ ...circuit(), traps: [], conveyors: [], walls }],
      host(),
      600
    );
    const player = kart(3000, 3000);
    // (far: not live, nothing walled)
    features.tick(0, player);
    expect(features.blocks(player, 1007, 1001)).toBe(false);
    player.x = player.y = 1100;
    features.tick(17, player);
    expect(features.blocks(player, 1007, 1001)).toBe(true);
    expect(features.blocks(player, 1007, 1003)).toBe(false);
    features.dispose();
    expect(features.blocks(player, 1007, 1001)).toBe(false);
  });
});

describe("hub features: a circuit's gulf (Valhalla's crater)", () => {
  // (8 px cells from (1000, 1000), 6 x 4: the gulf its two middle columns, but the
  // third row: a bridge across it)
  const pit = {
    x: 1000,
    y: 1000,
    cell: 8,
    cols: 6,
    rows: [[2, 2], [2, 2], [], [2, 2]],
  };
  const group = () => ({ ...circuit(), traps: [], conveyors: [], pit });

  it("knows a kart at its bottom from one on the track, a bridge or out of it", () => {
    const features = new HubFeatures(new Scene(), [group()], host(), 600);
    features.tick(17, kart(1100, 1100));
    // (in the gulf: the lake's shore, the scree, the wall's foot)
    expect(features.pitAt(1020, 1004)).toBe(true);
    expect(features.pitAt(1031, 1012)).toBe(true);
    expect(features.pitAt(1017, 1030)).toBe(true);
    // (on the track either side, on the bridge across it, out of the mask)
    expect(features.pitAt(1010, 1004)).toBe(false);
    expect(features.pitAt(1034, 1004)).toBe(false);
    expect(features.pitAt(1020, 1020)).toBe(false);
    expect(features.pitAt(990, 1004)).toBe(false);
    expect(features.pitAt(1020, 1040)).toBe(false);
  });

  it("has none for a circuit without one, nor far from it (its mask let go)", () => {
    const without = new HubFeatures(
      new Scene(),
      [{ ...circuit(), traps: [], conveyors: [] }],
      host(),
      600
    );
    without.tick(17, kart(1100, 1100));
    expect(without.pitAt(1020, 1004)).toBe(false);
    const far = new HubFeatures(new Scene(), [group()], host(), 600);
    far.tick(17, kart(9000, 9000));
    expect(far.pitAt(1020, 1004)).toBe(false);
  });
});

describe("hub features: no slope masks", () => {
  it("never stops a kart on a steep bank: the physics' slopes do (racer.service)", () => {
    // (an old features.json's mask over the bank: ignored)
    const slopes = {
      x: 1000,
      y: 1000,
      cell: 2,
      cols: 6,
      rows: Array(6).fill([0, 6]),
    };
    const features = new HubFeatures(
      new Scene(),
      [
        {
          ...circuit(),
          traps: [],
          conveyors: [],
          slopes,
        } as HubCircuitFeatures,
      ],
      { ...host(), heightAt: (x) => 1.2 * (x - 1000) },
      600
    );
    features.tick(17, kart(1100, 1100));
    expect(features.blocks(kart(998, 1005), 1001, 1005)).toBe(false);
    features.dispose();
  });
});

describe("hub features: the races' shared rules", () => {
  it("spins a kart out once, not while it is safe or falling", () => {
    const racer = kart(0, 0);
    racer.accelerationLevel = 4;
    expect(spinKart(racer, 1000)).toBe(true);
    expect(racer.spinUntil).toBe(1000 + HIT_SPIN);
    expect(racer.accelerationLevel).toBe(1);
    expect(spinKart(racer, 1500)).toBe(false);
    expect(spinKart(racer, 1000 + HIT_SPIN + HIT_SAFE + 1)).toBe(true);
    const falling = kart(0, 0);
    falling.fallStart = 10;
    expect(spinKart(falling, 1000)).toBe(false);
  });

  it("pushes a belt's way by a share of the kart's top speed", () => {
    const racer = kart(1020, 1300);
    const push = beltPush(BELT, racer);
    expect(push).not.toBeNull();
    const [dx, dy] = push ?? [0, 0];
    expect(dx).toBeCloseTo(0);
    // (the way up: -y, 0.55 of (200 + 3.2 x 3) / cc100)
    expect(dy).toBeCloseTo((-0.55 * (200 + 3.2 * 3)) / Difficulty.cc100);
    expect(beltPush(BELT, kart(1100, 1300))).toBeNull();
    expect(beltPush({ ...BELT, boost: undefined }, racer)).toEqual([0, -1]);
  });
});
