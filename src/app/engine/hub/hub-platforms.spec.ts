import { Scene } from "three";
import { describe, expect, it } from "vitest";
import { GRAVITY, MAX_RISE, TAKE_OFF_GAP } from "../models/racer";
import {
  HubPlatforms,
  IslandPlatform,
  PLATFORM_HEADROOM,
  PLATFORM_PROPS,
  PLATFORM_STEP,
  PlatformSet,
  platformFaces,
} from "./hub-platforms";
import { propModel } from "./hub-props";
import { TunnelTerrain } from "./hub-tunnels";
import type { Island } from "./island";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

/** A roof along x from 1000 to 1200 at y 500, 45 over a road at 100, rimmed */
const ROOF: IslandPlatform = {
  a: [1000, 500, 145],
  b: [1200, 500, 145],
  half: 24,
  rims: [4, 4],
};
/** A ramp from the roof's end down to the ground, drawn here */
const RAMP: IslandPlatform = {
  a: [1200, 500, 145],
  b: [1300, 500, 100],
  half: 20,
  draw: 1,
  skirt: [5, 3],
};
/** A gangway rising from the ground at x 2000 to a lip 80 up at x 2200: a jump */
const JUMP: IslandPlatform = {
  a: [2000, 500, 96],
  b: [2200, 500, 180],
  half: 20,
  rims: [4, 4],
  boost: [1.5, 3000],
  launch: 1,
};

function fakeIsland(platforms: IslandPlatform[] = [ROOF, RAMP, JUMP]): Island {
  return {
    ledges: false,
    grip: 1,
    info: { platforms, propTypes: [], roadGround: 1 },
    heightAt: () => 100,
    // (a rock under the roof at x 1100, a pond under the jump's lip)
    ground: (x: number) => (x > 1090 && x < 1110 ? 0 : 0.7),
    isWater: (x: number) => x > 2150 && x < 2190,
    gripAt: () => 0.5,
    wadeAt: () => 0.3,
  } as unknown as Island;
}

describe("hub platforms: the props driven onto", () => {
  it("holds the same strips as the tool (tools/hub/platforms.py)", async () => {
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

  it("finds the platform a kart can step onto at its height, its lane or its rim", () => {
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
    // (the engine's rule, racer.service.ts updateHeight, on the ground asked at the
    // kart's height)
    let h = 100;
    let vz = 0;
    let airborne = false;
    let tookOff = -1;
    for (let x = 1320; x > 960; x -= 1.4) {
      terrain.follow(x, 500, h, airborne);
      const ground = terrain.heightAt(x, 500);
      if (airborne) {
        vz -= GRAVITY;
        h = Math.max(ground, h + vz);
        airborne = h > ground;
        continue;
      }
      const follow = ground - h;
      const fall = Math.min(vz, MAX_RISE) - GRAVITY;
      if (follow < fall - TAKE_OFF_GAP && follow < -TAKE_OFF_GAP) {
        airborne = true;
        tookOff = x;
        vz = fall;
        h += vz;
        continue;
      }
      vz = Math.min(follow, MAX_RISE);
      h = ground;
      if (x < 1195 && x > 1005) {
        expect(h).toBe(145);
        expect(terrain.platform).toBe(0);
      }
    }
    expect(tookOff).toBeLessThan(1000);
    expect(tookOff).toBeGreaterThan(995);
    expect(h).toBeLessThan(145);
  });

  it("draws the ramps no model draws, and the boosting ones' chevrons", () => {
    expect(platformFaces(ROOF).position.length).toBe(0);
    const faces = platformFaces(RAMP);
    // (its planks (100 px: 13), two beams, two sides, two ends, its underside)
    expect(faces.position.length).toBe((13 + 7) * 6 * 3);
    expect(faces.color.length).toBe(faces.position.length);
    const zs = faces.position.filter((_, n) => n % 3 === 2);
    expect(Math.max(...zs)).toBeCloseTo(145.3);
    expect(Math.min(...zs)).toBeCloseTo(97);
    const scene = new Scene();
    const drawn = new HubPlatforms(scene, [ROOF, RAMP, JUMP]);
    expect(scene.children.length).toBe(2);
    drawn.dispose();
    expect(scene.children.length).toBe(0);
    const none = new HubPlatforms(scene, [ROOF]);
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

  it("lays the alien ship's gangway from the sand to its lip, clear of the hull", () => {
    const [up, kick] = PLATFORM_PROPS["alienship"][0];
    expect(up.b).toEqual(kick.a);
    expect(kick.launch).toBeGreaterThan(MAX_RISE);
    expect(up.a[2]).toBeLessThan(0);
    const all = vertices("alienship");
    // (its plate's corners drawn at the strips' ends)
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
    // (nothing of the ship through its lane: over its plate, only its rails' studs
    // on its rims)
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
  });

  it("cuts the half tunnel's ledge on its vault: flat, clear, between its rims", () => {
    for (const bit of [1, 4, 16]) {
      const [strip] = PLATFORM_PROPS["cliffgallery"][1];
      const [x0, x1] = [strip.a[0] - strip.half, strip.a[0] + strip.half];
      const z = strip.a[2];
      const all = vertices("cliffgallery", bit);
      if (bit === 1) {
        // (its paving's two edges, its parapet over its downhill rim)
        expect(all.some((v) => v[0] === x0 && v[2] === z)).toBe(true);
        expect(all.some((v) => v[0] === x1 && v[2] === z)).toBe(true);
        expect(all.some((v) => v[0] >= x1 && v[2] > z + 3)).toBe(true);
      }
      for (const [x, , height] of all) {
        if (x > x0 + 0.1 && x < x1 - 0.1) {
          // (its boardwalk's planks and beams, half a unit at most)
          expect(height).toBeLessThanOrEqual(z + 0.51);
        }
      }
    }
    expect(PLATFORM_PROPS["cliffgallery"][9]).toEqual(
      PLATFORM_PROPS["cliffgallery"][1]
    );
  });
});
