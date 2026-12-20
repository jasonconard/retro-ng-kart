import { Mesh, Scene, Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Driver } from "../models/driver";
import { Racer } from "../models/racer";
import { CircuitVolcano, Volcano, VolcanoHost } from "./volcano";

function kart(x: number, y: number): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3 } } as Driver,
    rotation: 0,
  });
  racer.x = x;
  racer.y = y;
  racer.h = 0;
  racer.fallStart = -1;
  return racer;
}

/** A volcano at (500, 500), its one target on the track at (800, 500) */
const CONFIG: CircuitVolcano = {
  x: 500,
  y: 500,
  craterRadius: 100,
  lavaHeight: 90,
  rimHeight: 120,
  every: [1000, 1000],
  bombs: 1,
  targets: [[800, 500]],
};

/** The bombs' flight (volcano.ts BOMB_FLIGHT) and a little more */
const LANDED = 2700;

function volcano(
  heightAt: (x: number, y: number) => number,
  options?: ConstructorParameters<typeof Volcano>[3]
) {
  const scene = new Scene();
  const hits: Racer[] = [];
  const host: VolcanoHost = {
    heightAt,
    hit: (racer) => hits.push(racer),
  };
  return { scene, hits, volcano: new Volcano(scene, CONFIG, host, options) };
}

describe("Volcano", () => {
  afterEach(() => vi.restoreAllMocks());

  it("its own lava lake on a map apart, none where the ground has its lava (the island)", () => {
    const apart = volcano(() => 0);
    expect(apart.scene.children.length).toBe(1);
    const island = volcano(() => 0, { lake: false });
    expect(island.scene.children.length).toBe(0);
    apart.volcano.dispose();
    island.volcano.dispose();
    expect(apart.scene.children.length).toBe(0);
  });

  it("gives one bomb, its marks and a puff of each kind, hidden, to compile with the scene", () => {
    const { scene, volcano: made } = volcano(() => 0, { lake: false });
    const samples = made.samples();
    expect(samples.length).toBe(4);
    expect(samples.every((sample) => !sample.visible)).toBe(true);
    expect(made.samples()).toBe(samples);
    scene.add(...samples);
    made.dispose();
    expect(scene.children.length).toBe(0);
  });

  it("puts what it makes on its scene's layer (hidden with it while it waits for its shaders)", () => {
    const { scene, volcano: made } = volcano(() => 0, { lake: false });
    scene.layers.set(31);
    const [bomb, marker] = made.samples();
    expect(bomb.layers.mask).toBe((1 << 31) >>> 0);
    expect(marker.children[0].layers.mask).toBe((1 << 31) >>> 0);
    made.dispose();
  });

  it("erupts: a bomb lands on its target and spins out the kart next to it, not the far one", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { volcano: v, hits } = volcano(() => 0, { lake: false });
    const near = kart(805, 500);
    const far = kart(700, 500);
    v.tick(0, [near, far], far);
    v.tick(1000, [near, far], far);
    expect(hits).toEqual([]);
    v.tick(1000 + LANDED, [near, far], far);
    expect(hits).toEqual([near]);
    v.dispose();
  });

  it("a kart jumping over the bomb is out of its reach", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { volcano: v, hits } = volcano(() => 0, { lake: false });
    const high = kart(800, 500);
    high.h = 20;
    v.tick(0, [high], high);
    v.tick(1000, [high], high);
    v.tick(1000 + LANDED, [high], high);
    expect(hits).toEqual([]);
    v.dispose();
  });

  it("on a relief, its mark lies tilted on the slope under the bomb", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    // (the ground going up eastward: 1 px every 2)
    const slope = (x: number) => x / 2;
    const { volcano: v, scene } = volcano(slope, {
      lake: false,
      relief: true,
    });
    v.tick(0, [], kart(0, 0));
    v.tick(1000, [], kart(0, 0));
    v.render(1500);
    const marks = scene.children.filter(
      (child) => child instanceof Mesh && child.children.length > 0
    );
    expect(marks.length).toBe(1);
    const up = new Vector3(0, 0, 1).applyQuaternion(marks[0].quaternion);
    // (leaning back west, against the rise; over the ground)
    expect(up.x).toBeLessThan(-0.4);
    expect(marks[0].position.z).toBeGreaterThan(slope(800));
    v.dispose();
  });

  it("a bold mark (Lava Works) is big from the launch, a plain one grows from a dot", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const size = (bold: boolean) => {
      const { volcano: v, scene } = volcano(() => 0, { lake: false, bold });
      v.tick(0, [], kart(0, 0));
      v.tick(1000, [], kart(0, 0));
      v.render(1100);
      const mark = scene.children.find(
        (child) => child instanceof Mesh && child.children.length > 0
      );
      const scale = mark?.scale.x ?? 0;
      v.dispose();
      return scale;
    };
    expect(size(false)).toBeLessThan(0.5);
    expect(size(true)).toBeGreaterThan(1.1);
  });

  it("waits with the game's pause: its clocks moved on", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { volcano: v, hits } = volcano(() => 0, { lake: false });
    const near = kart(800, 500);
    v.tick(0, [near], near);
    v.tick(1000, [near], near);
    v.shift(5000);
    v.tick(1000 + LANDED, [near], near);
    expect(hits).toEqual([]);
    v.tick(6000 + LANDED, [near], near);
    expect(hits).toEqual([near]);
    v.dispose();
  });

  it("an eruption drawn ahead (`lead`) starts, and lands, that much later", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { volcano: v, hits } = volcano(() => 0, { lake: false, lead: 500 });
    const near = kart(800, 500);
    v.tick(0, [near], near);
    v.tick(1000, [near], near);
    v.tick(1000 + LANDED, [near], near);
    expect(hits).toEqual([]);
    v.tick(1500 + LANDED, [near], near);
    expect(hits).toEqual([near]);
    v.dispose();
  });

  it("from elsewhere (`remote`): draws none, plays the ones it hears of when their time comes", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const {
      volcano: v,
      hits,
      scene,
    } = volcano(() => 0, {
      lake: false,
      remote: true,
    });
    const near = kart(600, 300);
    for (let now = 0; now < 20_000; now += 500) {
      v.tick(now, [near], near);
    }
    expect(hits).toEqual([]);
    expect(scene.children.length).toBe(0);
    // (anywhere it is told, not its own targets)
    v.play({ at: 21_000, targets: [[600, 300]] });
    v.tick(20_500, [near], near);
    expect(scene.children.length).toBe(0);
    v.tick(21_000, [near], near);
    expect(scene.children.length).toBeGreaterThan(0);
    v.tick(21_000 + LANDED, [near], near);
    expect(hits).toEqual([near]);
    v.dispose();
  });

  it("an eruption heard of too late: its bombs landed already left out", () => {
    const { volcano: v, hits } = volcano(() => 0, {
      lake: false,
      remote: true,
    });
    const near = kart(800, 500);
    v.play({ at: 0, targets: [[800, 500]] });
    v.tick(LANDED + 100, [near], near);
    v.tick(LANDED + 200, [near], near);
    expect(hits).toEqual([]);
    v.dispose();
  });

  it("keeps its smoke and fire within its budget", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const { volcano: v, scene } = volcano(() => 0, {
      lake: false,
      puffs: 12,
    });
    for (let now = 0; now < 20_000; now += 100) {
      v.tick(now, [], kart(0, 0));
      v.render(now);
      expect(scene.children.length).toBeLessThan(12 + 8);
    }
    v.dispose();
    expect(scene.children.length).toBe(0);
  });
});
