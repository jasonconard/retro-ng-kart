import { Scene } from "three";
import { describe, expect, it } from "vitest";
import { GRAVITY, MAX_RISE, TAKE_OFF_GAP } from "../models/racer";
import {
  HubPlatforms,
  IslandPlatform,
  IslandStrip,
  IslandSurface,
  PLATFORM_HEADROOM,
  PLATFORM_PROPS,
  PLATFORM_STEP,
  PlatformLens,
  PlatformRidge,
  PlatformSet,
  lensTop,
  platformStrips,
  surfaceAt,
} from "./hub-platforms";
import { propModel } from "./hub-props";
import { TunnelTerrain } from "./hub-tunnels";
import { ALIEN_SHIP_HULL, SOLID_PROPS } from "./island";
import type { Island } from "./island";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

/** A roof along x from 1000 to 1200 at y 500, 45 over a road at 100, rimmed */
const ROOF: IslandStrip = {
  a: [1000, 500, 145],
  b: [1200, 500, 145],
  half: 24,
  rims: [4, 4],
};
/** A ramp from the roof's end down to the ground */
const RAMP: IslandStrip = {
  a: [1200, 500, 145],
  b: [1300, 500, 100],
  half: 20,
};
/** A gangway rising from the ground at x 2000 to a lip 80 up at x 2200: a jump */
const JUMP: IslandStrip = {
  a: [2000, 500, 96],
  b: [2200, 500, 180],
  half: 20,
  rims: [4, 4],
  boost: [1.5, 3000],
  launch: 1,
};
/**
 * A hull from x 3000 to 3100 (y 450 to 550, a point every 10): rising 0.5 a px from
 * under the ground (95) at its west edge to 145 at its east one; a corner missing
 */
const HULL: IslandSurface = {
  x: 3000,
  y: 450,
  cell: 10,
  cols: 11,
  heights: Array.from({ length: 121 }, (_, n) =>
    n === 120 ? null : 95 + (n % 11) * 5
  ),
};

function fakeIsland(
  platforms: IslandPlatform[] = [ROOF, RAMP, JUMP, HULL]
): Island {
  return {
    ledges: false,
    grip: 1,
    info: { platforms, propTypes: [], roadGround: 1 },
    heightAt: () => 100,
    groundHeight: () => 100,
    // (a rock under the roof at x 1100, the hull's belly, a pond under the jump's
    // lip)
    ground: (x: number) =>
      (x > 1090 && x < 1110) || (x > 3040 && x < 3100) ? 0 : 0.7,
    isWater: (x: number) => x > 2150 && x < 2190,
    gripAt: () => 0.5,
    wadeAt: () => 0.3,
  } as unknown as Island;
}

/** A kart driven along y 500 from x0 to x1 at `speed`: the engine's rule */
function drive(terrain: TunnelTerrain, x0: number, x1: number, speed = 1.4) {
  let h = 100;
  let vz = 0;
  let airborne = false;
  const offs: number[] = [];
  const log: [number, number, number][] = [];
  const way = Math.sign(x1 - x0);
  for (let x = x0; (x1 - x) * way > 0; x += speed * way) {
    terrain.follow(x, 500, h, airborne);
    const ground = terrain.heightAt(x, 500);
    if (airborne) {
      vz -= GRAVITY;
      h = Math.max(ground, h + vz);
      airborne = h > ground;
    } else {
      const follow = ground - h;
      const fall = Math.min(vz, MAX_RISE) - GRAVITY;
      if (follow < fall - TAKE_OFF_GAP && follow < -TAKE_OFF_GAP) {
        airborne = true;
        offs.push(x);
        vz = fall;
        h += vz;
      } else {
        vz = Math.min(follow, MAX_RISE);
        h = ground;
      }
    }
    log.push([x, h, terrain.platform]);
  }
  return { offs, log, h };
}

describe("hub platforms: the props driven onto", () => {
  it("holds the same shapes as the tool (tools/hub/platforms.py)", async () => {
    const fs = await nodeFs();
    const source = fs.readFileSync("tools/hub/platforms.py", "utf8");
    const json = /PLATFORM_PROPS = json\.loads\("""([\S\s]*?)"""\)/.exec(
      source
    );
    expect(json).toBeTruthy();
    expect(JSON.parse(json?.[1] ?? "{}")).toEqual(
      JSON.parse(JSON.stringify(PLATFORM_PROPS))
    );
  });

  it("finds the strip a kart can step onto at its height, its lane or its rim", () => {
    const set = new PlatformSet([ROOF, RAMP, JUMP]);
    // (on the roof: its lane; on its rim; beyond it)
    expect(set.floor(1100, 500, 145)).toEqual({
      platform: 0,
      h: 145,
      rim: false,
    });
    expect(set.floor(1100, 526, 145)).toEqual({
      platform: 0,
      h: 145,
      rim: true,
    });
    expect(set.floor(1100, 530, 145)).toBeNull();
    // (on the road under it: none, the roof over it)
    expect(set.floor(1100, 500, 100)).toBeNull();
    expect(set.over(1100, 500, 100)).toBe(145);
    expect(set.over(1100, 500, 145)).toBe(Infinity);
    // (a step up of PLATFORM_STEP at most; from the air, the one under the kart)
    expect(set.floor(1100, 500, 145 - PLATFORM_STEP)?.h).toBe(145);
    expect(set.floor(1100, 500, 145 - PLATFORM_STEP - 1)).toBeNull();
    expect(set.floor(1100, 500, 400)?.h).toBe(145);
    // (the ramp's height along it; no height told: none)
    expect(set.floor(1250, 500, 130)?.h).toBeCloseTo(122.5);
    expect(set.floor(1250, 500, Number.NaN)).toBeNull();
    // (off its end b, along its axis)
    expect(set.leftByEnd(2, 2201, 500)).toBe(true);
    expect(set.leftByEnd(2, 2199, 500)).toBe(false);
    expect(set.leftByEnd(2, 1999, 500)).toBe(false);
    expect(set.strip(2)).toBe(JUMP);
  });

  it("reads a surface between its grid's points, nothing off it", () => {
    expect(surfaceAt(HULL, 3000, 450)).toBe(95);
    expect(surfaceAt(HULL, 3055, 505)).toBeCloseTo(122.5);
    expect(surfaceAt(HULL, 3100, 500)).toBeNaN();
    expect(surfaceAt(HULL, 2999, 500)).toBeNaN();
    // (its missing corner's cell)
    expect(surfaceAt(HULL, 3095, 545)).toBeNaN();
    const set = new PlatformSet([ROOF, HULL]);
    expect(set.floor(3055, 505, 120)).toEqual({
      platform: 1,
      h: expect.closeTo(122.5),
      rim: false,
    });
    expect(set.floor(3055, 505, 100)).toBeNull();
    expect(set.over(3055, 505, 100)).toBeCloseTo(122.5);
    expect(set.strip(1)).toBeUndefined();
    expect(set.leftByEnd(1, 3200, 500)).toBe(false);
  });

  it("is one more ground for the kart, chosen by its height", () => {
    const terrain = new TunnelTerrain(fakeIsland());
    // On the road under the roof: the island (its rock stops the kart)
    terrain.follow(1050, 500, 100, false);
    expect(terrain.platform).toBe(-1);
    expect(terrain.heightAt(1050, 500)).toBe(100);
    expect(terrain.ground(1050, 500)).toBe(0.7);
    expect(terrain.ground(1100, 500)).toBe(0);
    expect(terrain.gripAt(1050, 500)).toBe(0.5);
    expect(terrain.wadeAt(1050, 500)).toBe(0.3);
    // On the roof: its lane a road whatever is under it, its rims walls
    terrain.follow(1050, 500, 145, false);
    expect(terrain.platform).toBe(0);
    expect(terrain.heightAt(1050, 500)).toBe(145);
    expect(terrain.ground(1050, 500)).toBe(1);
    expect(terrain.ground(1100, 500)).toBe(1);
    expect(terrain.ground(1050, 526)).toBe(0);
    expect(terrain.gripAt(1050, 500)).toBe(1);
    expect(terrain.wadeAt(1050, 500)).toBe(0);
    // Off its open end or beyond its rims: the island's ground far below (it falls)
    expect(terrain.heightAt(990, 500)).toBe(100);
    expect(terrain.heightAt(1050, 540)).toBe(100);
    // Over the water under the jump's lip: not in it
    terrain.attend(170);
    expect(terrain.isWater(2170, 500)).toBe(false);
    terrain.attend(100);
    expect(terrain.isWater(2170, 500)).toBe(true);
  });

  it("stops a kart under a platform too low to pass, lets it under a high one", () => {
    const terrain = new TunnelTerrain(fakeIsland());
    terrain.attend(100);
    // (the ramp's foot: stepped onto; a little up it: a wall from the side; higher:
    // driven under)
    expect(terrain.heightAt(1295, 500)).toBeCloseTo(102.25);
    expect(terrain.ground(1295, 500)).toBe(1);
    const low = 1300 - ((PLATFORM_HEADROOM - 2) * 100) / 45;
    expect(terrain.heightAt(low, 500)).toBe(100);
    expect(terrain.ground(low, 500)).toBe(0);
    expect(terrain.ground(1220, 500)).toBe(0.7);
    expect(terrain.heightAt(1220, 500)).toBe(100);
  });

  it("drives a kart up a ramp, along the roof and off its end: it takes off", () => {
    const terrain = new TunnelTerrain(fakeIsland());
    const { offs, log, h } = drive(terrain, 1320, 960);
    for (const [x, height, platform] of log) {
      if (x < 1195 && x > 1005) {
        expect(height).toBe(145);
        expect(platform).toBe(0);
      }
    }
    expect(offs.at(-1)).toBeLessThan(1000);
    expect(offs.at(-1)).toBeGreaterThan(995);
    expect(h).toBeLessThan(145);
  });

  it("drives a kart from the sand onto a hull, up it and off its raised side", () => {
    const terrain = new TunnelTerrain(fakeIsland());
    // (from the west: the hull comes out of the ground at x 3010; its belly's solid
    // from x 3040 is under the kart)
    const { offs, log } = drive(terrain, 2950, 3200);
    const on = log.filter(([x]) => x > 3015 && x < 3095);
    expect(on.length).toBeGreaterThan(40);
    for (const [x, height, platform] of on) {
      expect(platform).toBe(3);
      expect(height).toBeCloseTo(95 + (x - 3000) / 2, 1);
      terrain.attend(height);
      expect(terrain.ground(x, 500)).toBe(1);
    }
    // (off its east edge, 45 over the ground: in the air)
    expect(offs.length).toBe(1);
    expect(offs[0]).toBeGreaterThan(3098);
    expect(offs[0]).toBeLessThan(3102);
    // From the east, on the ground: under its raised side, then stopped by its belly
    terrain.attend(100);
    expect(terrain.heightAt(3095, 500)).toBe(100);
    expect(terrain.ground(3095, 500)).toBe(0);
    expect(terrain.ground(3120, 500)).toBe(0.7);
    // (and from the side where it is a step too high: a wall, PLATFORM_HEADROOM)
    expect(terrain.heightAt(3030, 500)).toBe(100);
    expect(new PlatformSet([HULL]).over(3030, 500, 100)).toBeCloseTo(110);
    expect(terrain.ground(3030, 500)).toBe(0);
  });

  it("leaves out the solid of a prop buried under the relief there", () => {
    const island = fakeIsland([HULL]);
    const asked: boolean[] = [];
    island.ground = (_x: number, _y: number, solids = true) => {
      asked.push(solids);
      return solids ? 0 : 0.7;
    };
    const terrain = new TunnelTerrain(island);
    terrain.attend(100);
    // (the hull under the ground at x 3005 (97.5): the island without its solids;
    // away from it: with them)
    expect(terrain.ground(3005, 500)).toBe(0.7);
    expect(terrain.ground(2990, 500)).toBe(0);
    expect(asked).toEqual([false, true]);
    expect(new PlatformSet([HULL, ROOF]).buried(3005, 500, 100)).toBe(true);
    expect(new PlatformSet([HULL, ROOF]).buried(3050, 500, 100)).toBe(false);
    expect(new PlatformSet([HULL, ROOF]).buried(1100, 500, 200)).toBe(false);
  });

  it("draws the boosting strips' chevrons only", () => {
    const scene = new Scene();
    const drawn = new HubPlatforms(scene, [ROOF, RAMP, JUMP, HULL]);
    expect(scene.children.length).toBe(1);
    drawn.dispose();
    expect(scene.children.length).toBe(0);
    const none = new HubPlatforms(scene, [ROOF, HULL]);
    expect(scene.children.length).toBe(0);
    none.dispose();
  });
});

describe("hub platforms: their models", () => {
  /** A model's vertices (of the variant's part `bit`, or all) */
  function vertices(type: string, bit?: number): [number, number, number][] {
    const geometry = propModel(type);
    const position = geometry?.getAttribute("position");
    const part = geometry?.getAttribute("hubPart");
    const out: [number, number, number][] = [];
    for (let i = 0; i < (position?.count ?? 0); i++) {
      if (bit === undefined || part?.getX(i) === bit) {
        out.push([position.getX(i), position.getY(i), position.getZ(i)]);
      }
    }
    return out;
  }

  it("drives on the alien ship's hull as it is drawn, no gangway on it", () => {
    const { lens } = PLATFORM_PROPS["alienship"][0][0] as PlatformLens;
    expect(platformStrips("alienship")).toEqual([]);
    // (its sunk front under the sand, its raised back, its cupola's top; off its rim)
    expect(lensTop(lens, 0, 70)).toBeLessThan(0);
    expect(lensTop(lens, 0, -70)).toBeGreaterThan(25);
    expect(lensTop(lens, 0, 9)).toBeGreaterThan(32);
    expect(lensTop(lens, 0, 90)).toBeNaN();
    expect(lensTop(lens, 85, 0)).toBeNaN();
    // (the hull, the cupola, the vanes, the torn plate: nothing drawn more than a
    // low step over the surface the kart feels, nothing of a gangway beyond it)
    let highest = 0;
    for (const [x, y, z] of vertices("alienship")) {
      const top = lensTop(lens, x, y);
      // (where the hull is out of the sand: its heaps lie over its sunk front)
      if (top > 0 && z > 0) {
        expect(z - top, `${x}, ${y}, ${z}`).toBeLessThan(4.2);
      }
      highest = Math.max(highest, z);
    }
    expect(highest).toBeLessThan(38);
    // (its solid: under it only, not its sunk front where the kart drives onto it)
    for (const [, cy, , hy] of ALIEN_SHIP_HULL) {
      expect(cy + hy).toBeLessThanOrEqual(32);
    }
  });

  it("builds the jump of its own: its plate from the ground to its lip", () => {
    const [up, kick] = platformStrips("launchramp");
    expect(up.b).toEqual(kick.a);
    expect(kick.launch).toBeGreaterThan(MAX_RISE);
    expect(up.boost?.[0]).toBeGreaterThan(1);
    expect(up.a[2]).toBeLessThan(0);
    const all = vertices("launchramp");
    for (const [x, y, z] of [up.a, kick.b]) {
      expect(
        all.some(
          (v) =>
            Math.abs(v[0] - (x + up.half)) < 0.01 &&
            Math.abs(v[1] - y) < 0.01 &&
            Math.abs(v[2] - z) < 0.01
        )
      ).toBe(true);
    }
    // (nothing through its lane; no solid: the kart drives under its high end)
    for (const strip of [up, kick]) {
      const [ax, ay, az] = strip.a;
      const [, by, bz] = strip.b;
      for (const [x, y, z] of all) {
        const t = (y - ay) / (by - ay);
        if (t > 0.02 && t < 0.98 && Math.abs(x - ax) < strip.half - 0.1) {
          expect(z).toBeLessThanOrEqual(az + (bz - az) * t + 0.05);
        }
      }
    }
    expect(SOLID_PROPS["launchramp"]).toBeUndefined();
  });

  it("drives on the half tunnel's rock as it is drawn: no ledge, no ramp", () => {
    const { ridge } = PLATFORM_PROPS["cliffgallery"][1][0] as PlatformRidge;
    expect(PLATFORM_PROPS["cliffgallery"][9]).toEqual(
      PLATFORM_PROPS["cliffgallery"][1]
    );
    expect(platformStrips("cliffgallery", 1)).toEqual([]);
    // (its profile's points are the vault's own, a segment long)
    const vault = vertices("cliffgallery", 1);
    for (const [x, z] of ridge.top) {
      expect(
        vault.some(
          (v) =>
            Math.abs(v[0] - x) < 0.01 &&
            Math.abs(v[2] - z) < 0.01 &&
            Math.abs(Math.abs(v[1]) - ridge.half) < 0.01
        ),
        `${x}, ${z}`
      ).toBe(true);
    }
  });
});
