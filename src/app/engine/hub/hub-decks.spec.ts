import { Mesh, Scene } from "three";
import { describe, expect, it } from "vitest";
import { GRAVITY, MAX_RISE, TAKE_OFF_GAP } from "../models/racer";
import {
  HubDecks,
  SWAY,
  deckMesh,
  helixPasses,
  lanternPoints,
  swayOf,
} from "./hub-decks";
import { DECK_LOOK } from "./hub-deck-look";
import {
  DECK_PIER,
  DECK_SPAN,
  IslandDeck,
  IslandStrip,
  PLATFORM_HEADROOM,
  PLATFORM_STEP,
  PlatformSet,
  postReach,
} from "./hub-platforms";
import {
  CAMERA_EDGE_DROP,
  CAMERA_PITCH_MAX,
  CAMERA_SLOPE_PROBE,
  cameraSlopePitch,
} from "./hub-camera";
import { TunnelTerrain } from "./hub-tunnels";
import { Island, IslandRegion } from "./island";

/**
 * A long section's share at a share `u` of the way: level at both ends, its slope
 * eased in and out over a fifth of the way (as the tool's profiles: no break of slope)
 */
function eased(u: number): number {
  const e = 0.2;
  const k = 1 / (1 - e);
  if (u < e) {
    return (k * u * u) / (2 * e);
  }
  return u > 1 - e ? 1 - (k * (1 - u) * (1 - u)) / (2 * e) : k * (u - e / 2);
}

/**
 * A deck along an arc round (cx, cy): from the angle a0 to a1 (degrees, 0: east, 90:
 * south on the map), a point every 16 px or less, its height from z0 to z1
 */
function arc(
  id: string,
  [cx, cy, radius]: [number, number, number],
  [a0, a1]: [number, number],
  [z0, z1]: [number, number],
  more: Partial<IslandDeck> = {}
): IslandDeck {
  const length = (Math.abs(a1 - a0) * Math.PI * radius) / 180;
  const n = Math.ceil(length / 16);
  const line: [number, number, number][] = [];
  for (let k = 0; k <= n; k++) {
    const a = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180;
    line.push([
      cx + radius * Math.cos(a),
      cy + radius * Math.sin(a),
      z0 + (z1 - z0) * eased(k / n),
    ]);
  }
  return {
    id,
    style: "trestle",
    half: 52,
    rim: 8,
    line,
    rails: [[0, n, 3]],
    piers: [],
    ...more,
  };
}

/**
 * A hairpin: half a circle of radius 120 round (5000, 5000), from its north point
 * (heading east) round by the east to its south point (heading west), going down
 * from 200 to 150 (17 % at most); the ground: a plateau at 200 west of x 5000 north of the
 * centre (its head's abutment), a terrace at 150 west of x 5000 south of it (its
 * foot's), a gorge's floor at 100 elsewhere
 */
const HAIRPIN = arc("hairpin", [5000, 5000, 120], [-90, 90], [200, 150], {
  // (a trestle bent across it at its east point: from x 5070 to 5170)
  piers: [[5120, 5000, 175, 5170, 5000, 100, 5070, 5000, 100]],
});
/** The same, its inner side (the right of its way) without a rail over its second half */
const OPEN = {
  ...HAIRPIN,
  id: "open",
  rails: [
    [0, 12, 3],
    [12, 24, 1],
  ],
} as IslandDeck;
/**
 * A straight deck crossing over the hairpin's east point, 60 px over it: along x from
 * 5000 to 5300 at y 5000, level at 235; and one under it at 60 px, level at 115
 */
function straight(id: string, z: number, y = 5000): IslandDeck {
  const line: [number, number, number][] = [];
  for (let x = 5000; x <= 5304; x += 16) {
    line.push([x, y, z]);
  }
  return {
    id,
    style: "stone",
    half: 30,
    rim: 6,
    line,
    rails: [[0, line.length - 1, 3]],
    piers: [[5152, y, z, 5152, y - 24, 100, 5152, y + 24, 100]],
  };
}
const OVER = straight("over", 235);
const UNDER = straight("under", 115);
/** A deck passing over itself: a turn and a quarter round (7000, 7000), down 90 px */
const SPIRAL = arc("spiral", [7000, 7000, 140], [0, 450], [300, 210]);
const spiralAt = (angle: number) => 300 - 90 * eased(angle / 450);

function ground(x: number, y: number): number {
  if (x < 5000 && x > 4700 && y < 5000 && y > 4700) {
    return 200;
  }
  return x < 5000 && x > 4700 && y >= 5000 && y < 5300 ? 150 : 100;
}

function fakeIsland(
  decks: IslandDeck[],
  platforms: IslandStrip[] = []
): Island {
  return {
    ledges: false,
    grip: 1,
    info: { platforms, decks, propTypes: [], roadGround: 1 },
    heightAt: ground,
    groundHeight: ground,
    ground: () => 0.7,
    // (a river under the hairpin's east side)
    isWater: (x: number) => x > 5100 && x < 5140,
    gripAt: () => 0.5,
    wadeAt: () => 0.3,
  } as unknown as Island;
}

/** The hairpin's point at an angle (degrees, -90: its head, 90: its foot), `off` px out */
function onHairpin(angle: number, off = 0): [number, number, number] {
  const a = (angle * Math.PI) / 180;
  return [
    5000 + (120 + off) * Math.cos(a),
    5000 + (120 + off) * Math.sin(a),
    200 - 50 * eased((angle + 90) / 180),
  ];
}

/** A kart driven along a path (x, y at each step): the engine's rule (racer.service) */
function drive(terrain: TunnelTerrain, path: [number, number][], from: number) {
  let h = from;
  let vz = 0;
  let airborne = false;
  const offs: [number, number][] = [];
  const log: {
    x: number;
    y: number;
    h: number;
    ground: number;
    airborne: boolean;
  }[] = [];
  let step = 0;
  for (const [x, y] of path) {
    terrain.follow(x, y, h, airborne);
    const floor = terrain.heightAt(x, y);
    if (airborne) {
      vz -= GRAVITY;
      h = Math.max(floor, h + vz);
      airborne = h > floor;
    } else {
      const follow = floor - h;
      const fall = Math.min(vz, MAX_RISE) - GRAVITY;
      step = Math.max(step, Math.abs(follow));
      if (follow < fall - TAKE_OFF_GAP && follow < -TAKE_OFF_GAP) {
        airborne = true;
        offs.push([x, y]);
        vz = fall;
        h += vz;
      } else {
        vz = Math.min(follow, MAX_RISE);
        h = floor;
      }
    }
    log.push({ x, y, h, ground: terrain.ground(x, y), airborne });
  }
  return { offs, log, h, step, airborne };
}

describe("hub decks: a roadway along a curved line", () => {
  it("is a ground along its curve, across its whole width, without a hole", () => {
    const set = new PlatformSet([], [HAIRPIN]);
    // (more spans than one: their joints are in the scan)
    expect(HAIRPIN.line.length - 1).toBeGreaterThan(2 * DECK_SPAN);
    for (let angle = -89.9; angle < 90; angle += 0.37) {
      for (const off of [-51.5, -30, 0, 30, 51.5]) {
        const [x, y, z] = onHairpin(angle, off);
        const floor = set.floor(x, y, z);
        expect(floor, `at ${angle}°, ${off} px`).not.toBeNull();
        expect(floor.rim).toBe(false);
        // (the line is a polygon in the arc: a fraction of a px off it)
        expect(Math.abs(floor.h - z)).toBeLessThan(0.1);
      }
      // (its rails: walls; beyond them: nothing)
      for (const off of [-56, 56]) {
        const [x, y, z] = onHairpin(angle, off);
        expect(set.floor(x, y, z)?.rim, `rail at ${angle}°`).toBe(true);
      }
      const [x, y, z] = onHairpin(angle, 64);
      expect(set.floor(x, y, z)).toBeNull();
    }
    // Its ends cut square, a few px beyond its last point (no gap at an abutment):
    // nothing before its head nor beyond its foot
    expect(set.floor(4990, 4880, 200)).toBeNull();
    expect(set.floor(4990, 5120, 150)).toBeNull();
    expect(set.floor(4996, 4880, 200).h).toBe(200);
    expect(set.floor(5001, 4880, 200)).not.toBeNull();
  });

  it("banks: its outer side raised by its cross slope", () => {
    const banked = { ...HAIRPIN, bank: HAIRPIN.line.map(() => 0.05) };
    const set = new PlatformSet([], [banked]);
    const [x, y, z] = onHairpin(0, 40);
    const [xi, yi] = onHairpin(0, -40);
    // (it turns right: its left, the outer side, is the raised one)
    expect(set.floor(x, y, z).h).toBeCloseTo(z + 2, 0);
    expect(set.floor(xi, yi, z).h).toBeCloseTo(z - 2, 0);
  });

  it("meets the ground at its two abutments: driven on and off without a step", () => {
    const terrain = new TunnelTerrain(fakeIsland([HAIRPIN]));
    for (const speed of [1.2, 2.4, 4.2]) {
      const path: [number, number][] = [];
      for (let x = 4900; x < 5000; x += speed) {
        path.push([x, 4880]);
      }
      const turn = ((speed / 120) * 180) / Math.PI;
      for (let angle = -90; angle < 90; angle += turn) {
        const [x, y] = onHairpin(angle);
        path.push([x, y]);
      }
      for (let x = 5000; x > 4900; x -= speed) {
        path.push([x, 5120]);
      }
      const { offs, log, step, h } = drive(terrain, path, 200);
      // (never in the air, never a wall, no step over the slope's own a tick)
      expect(offs, `at ${speed} px a tick`).toEqual([]);
      expect(log.every((at) => at.ground > 0.5)).toBe(true);
      expect(step).toBeLessThan(0.17 * speed + 0.1);
      expect(h).toBe(150);
      // (on the deck: a road whatever is under it, the river too)
      const over = log.find((at) => at.x > 5100 && Math.abs(at.y - 5000) < 3);
      expect(over.ground).toBe(1);
      terrain.attend(over.h);
      expect(terrain.isWater(over.x, over.y)).toBe(false);
      expect(terrain.gripAt(over.x, over.y)).toBe(1);
      // ...and back up it
      const back = drive(terrain, [...path].reverse(), 150);
      expect(back.offs).toEqual([]);
      expect(back.h).toBe(200);
    }
  });

  it("stops a kart at its rails, lets it fall off an open side onto the ground", () => {
    const terrain = new TunnelTerrain(fakeIsland([OPEN]));
    // Railed (its first half): the rail is a wall, either side
    const [x0, y0, z0] = onHairpin(-45, -56);
    terrain.attend(z0);
    expect(terrain.ground(x0, y0)).toBe(0);
    const [x1, y1] = onHairpin(-45, 56);
    expect(terrain.ground(x1, y1)).toBe(0);
    // Open (the inner side of its second half): driven off it toward the centre
    const [sx, sy, sz] = onHairpin(45);
    const path: [number, number][] = [];
    for (let d = 0; d < 110; d += 1.5) {
      path.push([sx - d * Math.SQRT1_2, sy - d * Math.SQRT1_2]);
    }
    const { offs, log, h, airborne } = drive(terrain, path, sz);
    expect(offs.length).toBe(1);
    // (it leaves the deck at its edge, 52 px from its axis: no invisible wall)
    expect(Math.hypot(offs[0][0] - sx, offs[0][1] - sy)).toBeGreaterThan(51);
    expect(Math.hypot(offs[0][0] - sx, offs[0][1] - sy)).toBeLessThan(55);
    expect(log.every((at) => at.ground > 0.5)).toBe(true);
    // (still falling: the floor is 60 px under it; it lands on it)
    expect(airborne).toBe(true);
    const last = path.at(-1);
    const down = drive(
      terrain,
      Array.from({ length: 200 }, () => last),
      h
    );
    expect(down.h).toBe(100);
    // Its outer side there kept its rail
    const [x2, y2, z2] = onHairpin(45, 56);
    terrain.attend(z2);
    expect(terrain.ground(x2, y2)).toBe(0);
  });

  it("lets a kart pass under it on the ground, but for its piers", () => {
    const terrain = new TunnelTerrain(fakeIsland([HAIRPIN]));
    terrain.attend(100);
    // Under its east side, 75 px over the gorge's floor: the island as it is
    for (let x = 5020; x < 5250; x += 3) {
      for (const y of [4960, 5040]) {
        expect(terrain.heightAt(x, y)).toBe(100);
        expect(terrain.ground(x, y)).toBe(0.7);
      }
    }
    expect(terrain.isWater(5120, 4960)).toBe(true);
    expect(terrain.wadeAt(5120, 4960)).toBe(0.3);
    // Its bent: its two legs stop the kart, nothing between them nor round them
    expect(terrain.ground(5072, 5003)).toBe(0);
    expect(terrain.ground(5168, 4997)).toBe(0);
    expect(terrain.ground(5120, 5000)).toBe(0.7);
    expect(terrain.ground(5090, 5000)).toBe(0.7);
    expect(terrain.ground(5150, 5001)).toBe(0.7);
    expect(terrain.ground(5120, 5008)).toBe(0.7);
    expect(terrain.ground(5180, 5000)).toBe(0.7);
    // ...and nothing for the kart on the deck over it
    terrain.attend(175);
    expect(terrain.ground(5120, 5000)).toBe(1);
    // Under its low end (its foot's abutment, a terrace at 150): the last px too low
    // to pass are a wall from the side, as under any platform
    const set = new PlatformSet([], [HAIRPIN]);
    const [x, y, z] = onHairpin(60, 0);
    expect(z - 100).toBeGreaterThan(PLATFORM_HEADROOM);
    expect(set.over(x, y, 100)).toBeCloseTo(z, 0);
    expect(set.floor(x, y, 100)).toBeNull();
  });

  it("lies over another deck: each kart on its own, by its height", () => {
    const decks = [HAIRPIN, OVER, UNDER];
    const terrain = new TunnelTerrain(fakeIsland(decks));
    const [x, y] = [5120, 5000];
    // Three floors and the ground at the same place
    terrain.attend(235);
    expect(terrain.heightAt(x, y)).toBe(235);
    expect(terrain.ground(x, y)).toBe(1);
    terrain.attend(175);
    expect(terrain.heightAt(x, y)).toBeCloseTo(175, 0);
    expect(terrain.ground(x, y)).toBe(1);
    terrain.attend(115);
    expect(terrain.heightAt(x, y)).toBe(115);
    terrain.attend(100);
    expect(terrain.heightAt(x, y)).toBe(100);
    // A kart driven along each keeps it through the crossing
    for (const [deck, level] of [
      [OVER, 235],
      [UNDER, 115],
    ] as const) {
      const path: [number, number][] = [];
      for (let px = 5010; px < 5290; px += 2) {
        path.push([px, 5000]);
      }
      const { offs, log } = drive(terrain, path, level);
      expect(offs).toEqual([]);
      expect(log.every((at) => at.h === level && at.ground === 1)).toBe(true);
      expect(deck.line[0][2]).toBe(level);
    }
    const round: [number, number][] = [];
    for (let angle = -89; angle < 89; angle += 0.8) {
      const [px, py] = onHairpin(angle);
      round.push([px, py]);
    }
    const on = drive(terrain, round, onHairpin(-89)[2]);
    expect(on.offs).toEqual([]);
    expect(on.log.every((at) => at.ground === 1)).toBe(true);
    // A kart falling from above lands on the deck under it, not on the ground
    const [fx, fy, fz] = onHairpin(30);
    const fall = drive(
      terrain,
      Array.from({ length: 400 }, () => [fx, fy] as [number, number]),
      230
    );
    expect(fall.offs.length).toBe(1);
    expect(fall.h).toBeCloseTo(fz, 0);
    // (the upper deck's pier: a wall for a kart on the ground under it)
    terrain.attend(100);
    expect(terrain.ground(5152, 5010)).toBe(0);
  });

  it("passes over itself: a spiral's two turns are two floors", () => {
    const set = new PlatformSet([], [SPIRAL]);
    // (its start, at 0°, and its point a turn later at the same place, 72 px lower)
    const [x, y] = [7140, 7003];
    const turn = spiralAt(361.2);
    expect(spiralAt(1.2) - turn).toBeGreaterThan(60);
    const upper = set.floor(x, y, 300);
    expect(upper.h).toBeCloseTo(spiralAt(1.2), 0);
    const lower = set.floor(x, y, turn + 4);
    expect(lower.h).toBeCloseTo(turn, 0);
    expect(set.over(x, y, turn)).toBeCloseTo(spiralAt(1.2), 0);
    // Driven all the way down: one continuous floor
    let h = 300;
    for (let angle = 0.5; angle < 449.5; angle += 0.4) {
      const a = (angle * Math.PI) / 180;
      const floor = set.floor(
        7000 + 140 * Math.cos(a),
        7000 + 140 * Math.sin(a),
        h
      );
      expect(floor).not.toBeNull();
      expect(Math.abs(floor.h - h)).toBeLessThan(0.5);
      h = floor.h;
    }
    expect(h).toBeCloseTo(210, 0);
  });

  it("joins another deck end to end, and a strip, without a gap", () => {
    // (the hairpin's foot goes on as a straight deck toward the west, down to 140)
    const next: IslandDeck = {
      id: "next",
      style: "trestle",
      half: 52,
      rim: 8,
      line: [
        [5000, 5120, 150],
        [4984, 5120, 148],
        [4968, 5120, 146],
        [4952, 5120, 144],
        [4936, 5120, 142],
        [4920, 5120, 140],
      ],
      rails: [[0, 5, 3]],
      piers: [],
    };
    const set = new PlatformSet([], [HAIRPIN, next]);
    let h = 152;
    for (let x = 5012; x > 4922; x -= 0.25) {
      for (const y of [5070, 5120, 5170]) {
        const floor = set.floor(x, y, h);
        expect(floor, `at ${x}, ${y}`).not.toBeNull();
        expect(Math.abs(floor.h - h)).toBeLessThan(2.1);
      }
      h = set.floor(x, 5120, h).h;
    }
    expect(h).toBeCloseTo(140, 0);
  });

  it("is asked as the tunnels and the platforms are: a race's karts and objects", () => {
    // (a strip of the props' beside it: its index kept, the decks come after)
    const ramp: IslandStrip = {
      a: [6000, 5000, 100],
      b: [6100, 5000, 140],
      half: 20,
      boost: [1.5, 1000],
    };
    const terrain = new TunnelTerrain(fakeIsland([HAIRPIN, OVER], [ramp]));
    const [x, y] = [5120, 5000];
    // An object on its own level (Powers' `levels`: TunnelTerrain.at), the level
    // attended (a kart's) left as it was
    terrain.attend(100);
    expect(terrain.at(235, () => terrain.heightAt(x, y))).toBe(235);
    expect(terrain.at(176, () => terrain.heightAt(x, y))).toBeCloseTo(175, 0);
    expect(terrain.at(176, () => terrain.ground(x, y))).toBe(1);
    expect(terrain.at(176, () => terrain.isWater(x, y))).toBe(false);
    expect(terrain.heightAt(x, y)).toBe(100);
    expect(terrain.isWater(x, y)).toBe(true);
    // A kart followed on the deck: on a platform that is no strip (no boost, no jump)
    terrain.follow(x, y, 175, false);
    expect(terrain.platform).toBeGreaterThan(0);
    expect(terrain.platforms.strip(terrain.platform)).toBeUndefined();
    expect(terrain.platforms.leftByEnd(terrain.platform, x, y)).toBe(false);
    expect(terrain.perchedAt(x, y)).toBe(true);
    terrain.follow(6050, 5000, 120, false);
    expect(terrain.platform).toBe(0);
    expect(terrain.platforms.strip(0)).toBe(ramp);
    // A step up onto it at most PLATFORM_STEP
    terrain.attend(175 - PLATFORM_STEP - 1);
    expect(terrain.heightAt(x, y)).toBe(100);
  });

  it("changes nothing for an island without decks", () => {
    const strip: IslandStrip = { a: [0, 0, 10], b: [100, 0, 10], half: 10 };
    const set = new PlatformSet([strip]);
    expect(set.decks).toEqual([]);
    expect(set.floor(50, 0, 10).h).toBe(10);
    expect(set.pier(50, 0, 0)).toBe(false);
    const island = fakeIsland([]);
    delete (island.info as { decks?: IslandDeck[] }).decks;
    expect(new TunnelTerrain(island).platforms).toBeNull();
  });
});

describe("hub decks: their drawing", () => {
  const trestle: IslandDeck = {
    ...HAIRPIN,
    piers: [
      [5084.9, 4915.1, 187.5, 5122, 4878, 100, 5048, 4952, 108],
      [5120, 5000, 175, 5170, 5000, 100, 5070, 5000, 100],
    ],
  };

  function box(position: number[]) {
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (const [k, element] of position.entries()) {
      low[k % 3] = Math.min(low[k % 3], element);
      high[k % 3] = Math.max(high[k % 3], element);
    }
    return { low, high };
  }

  it("meshes a wooden deck along its curve, its rails, its bents down to the ground", () => {
    const { position, color } = deckMesh(trestle);
    expect(position.length).toBe(color.length);
    expect(position.every((v) => Number.isFinite(v))).toBe(true);
    const { low, high } = box(position);
    // (the world's y is the map's, turned over; its legs reach under each foot's
    // ground, its low rails stand over its head)
    expect(low[2]).toBeLessThan(100);
    expect(low[2]).toBeGreaterThan(94);
    expect(high[2]).toBeGreaterThan(205);
    expect(high[2]).toBeLessThan(211);
    expect(low[0]).toBeGreaterThan(4990);
    expect(high[0]).toBeLessThan(5190);
    expect(-high[1]).toBeGreaterThan(4810);
    expect(-low[1]).toBeLessThan(5190);
    // Its cost: under 60 triangles a segment, a bent included
    const triangles = position.length / 9;
    expect(triangles).toBeLessThan(60 * (trestle.line.length - 1));
    // Without rails nor bents: its planks, its underside, its two faces only
    const bare = deckMesh({ ...trestle, rails: [], piers: [] });
    expect(bare.position.length / 9).toBe(10 * (trestle.line.length - 1) + 4);
    // An open stretch has no rail drawn
    const open = deckMesh({ ...trestle, rails: [[0, 12, 3]] });
    expect(open.position.length).toBeLessThan(position.length);
  });

  it("meshes an iron deck as a trestle, its bents and rails darker", () => {
    const wood = deckMesh(trestle);
    const iron = deckMesh({ ...trestle, style: "iron" });
    expect(iron.position).toEqual(wood.position);
    expect(iron.color).not.toEqual(wood.color);
    const sum = (color: number[]) => color.reduce((a, v) => a + v, 0);
    expect(sum(iron.color)).toBeLessThan(sum(wood.color) * 0.9);
  });

  it("gives a wooden or an iron roadway its look: planks, plates, their edge", () => {
    /** Les aspects des sommets d'un tablier (hub-deck-look.ts), sans doublon */
    const looks = (deck: IslandDeck) => {
      const { look, position } = deckMesh(deck);
      expect(look.length / 4).toBe(position.length / 3);
      return [...new Set(look.filter((_, k) => k % 4 === 3))].sort();
    };
    expect(looks(trestle)).toEqual([0, DECK_LOOK.planks]);
    const iron: IslandDeck = { ...trestle, style: "iron" };
    expect(looks(iron)).toEqual([0, DECK_LOOK.factory]);
    expect(looks({ ...iron, id: "gorge-viaduc" })).toEqual([
      0,
      DECK_LOOK.brass,
    ]);
    expect(looks({ ...iron, id: "lw-pont" })).toEqual([
      0,
      DECK_LOOK.lavaPlates,
    ]);
    // (le long et en travers : d'un bout à l'autre, d'un bord à l'autre)
    const { look } = deckMesh(trestle);
    const across = look.filter((_, k) => k % 4 === 1);
    expect(Math.max(...across)).toBe(trestle.half + trestle.rim);
    expect(Math.min(...across)).toBe(-trestle.half - trestle.rim);
    expect(looks({ ...trestle, style: "stone" })).toEqual([0]);
  });

  it("meshes a stone deck: slabs, parapets, arches between its piers", () => {
    const deck: IslandDeck = { ...trestle, style: "stone" };
    const { position } = deckMesh(deck);
    expect(position.every((v) => Number.isFinite(v))).toBe(true);
    const { low, high } = box(position);
    expect(low[2]).toBeLessThan(100);
    expect(high[2]).toBeGreaterThan(205);
    // (an arch between its piers at -45° and 0°: its underside, read on the deck's
    // outer face, lower near the piers than at its crown)
    const under = (angle: number) => {
      const [x, y] = onHairpin(angle, 60);
      let lowest = Infinity;
      for (let k = 0; k < position.length; k += 3) {
        if (Math.hypot(position[k] - x, -position[k + 1] - y) < 3) {
          lowest = Math.min(lowest, position[k + 2]);
        }
      }
      return onHairpin(angle)[2] - lowest;
    };
    expect(under(-22.5)).toBeLessThan(10);
    expect(under(-37.5)).toBeGreaterThan(under(-22.5) + 8);
    // (its dress counted: the string courses, the keystones, the lanterns)
    expect(position.length / 9).toBeLessThan(42 * (deck.line.length - 1));
  });

  it("draws nothing across a stone deck's roadway at its ends: no wall driven through", () => {
    // (the deck along x from 5000 to 5304 at y 5000, level at 235, 30 px half wide,
    // its parapets 6 px beyond: 9 px high. Its ends' faces went up to the parapets'
    // top all across: a grey wall seen from the track, driven through)
    const { position } = deckMesh(OVER);
    let parapets = 0;
    for (let k = 0; k < position.length; k += 3) {
      const [x, y, z] = [position[k], -position[k + 1], position[k + 2]];
      if (Math.abs(y - 5000) < 29.5 && (x < 5008 || x > 5296)) {
        expect(z).toBeLessThanOrEqual(235.01);
      }
      parapets += Math.abs(y - 5000) > 29.9 && z > 243.9 && x < 5001 ? 1 : 0;
    }
    // (the parapets' own ends are drawn)
    expect(parapets).toBeGreaterThan(0);
  });

  it("draws a stone deck's side down to the ground where no kart passes under it", () => {
    // (the ground under its edges: at the roadway's height at both ends, an
    // abutment; 8 px under it over the next 32 px, no room for a kart: a wall; then
    // 135 px under it, the void: an arch over the kart)
    const level = (x: number) => {
      if (x < 5010 || x > 5294) {
        return 235;
      }
      return x < 5050 || x > 5254 ? 227 : 100;
    };
    const deck: IslandDeck = {
      ...OVER,
      ground: OVER.line.map(([x]) => [level(x), level(x)]),
    };
    const { position } = deckMesh(deck);
    /** The lowest point drawn on the deck's side at x (its outer face, y 4964) */
    const under = (x: number) => {
      let lowest = Infinity;
      for (let k = 0; k < position.length; k += 3) {
        if (
          Math.abs(position[k] - x) < 0.5 &&
          Math.abs(-position[k + 1] - 4964) < 0.5
        ) {
          lowest = Math.min(lowest, position[k + 2]);
        }
      }
      return lowest;
    };
    // (no room: its side comes down into the ground)
    expect(under(5016)).toBeLessThan(227);
    expect(under(5032)).toBeLessThan(227);
    expect(under(5016)).toBeGreaterThan(220);
    // (over the void: an arch, well over a kart on the ground under it)
    expect(under(5080)).toBeGreaterThan(100 + 60);
    expect(under(5224)).toBeGreaterThan(100 + 60);
    // (without the ground: as before, the arch alone)
    const bare = deckMesh(OVER).position;
    expect(bare.length).toBe(position.length);
  });

  it("dresses a stone deck: lanterns on its parapets, glowing, at decks.py's points", () => {
    expect(lanternPoints(16)).toEqual([1, 6, 10, 15]);
    expect(lanternPoints(26)).toEqual([1, 7, 13, 19, 25]);
    expect(lanternPoints(3)).toEqual([]);
    const { position, color } = deckMesh(OVER);
    const segments = OVER.line.length - 1;
    const lit = new Set<number>();
    for (let k = 0; k < position.length; k += 3) {
      if (color[k] > 1.5) {
        // (a glowing vertex: over a parapet, at a lantern's point)
        expect(position[k + 2]).toBeGreaterThan(235 + 9);
        expect(Math.abs(Math.abs(-position[k + 1] - 5000) - 33)).toBeLessThan(
          2
        );
        lit.add(Math.round((position[k] - 5000) / 16));
      }
    }
    expect([...lit].sort((a, b) => a - b)).toEqual(lanternPoints(segments));
    // (a wooden deck: none)
    expect(deckMesh(trestle).color.some((v) => v > 1.5)).toBe(false);
  });

  it("draws each deck in one call, its twin in the far pass from afar only", () => {
    const scene = new Scene();
    const far = new Scene();
    const decks = new HubDecks(scene, far, [trestle, OVER], () => 3);
    expect(scene.children.length).toBe(2);
    expect(far.children.length).toBe(2);
    const mesh = scene.children[0] as Mesh;
    expect(mesh.geometry.getAttribute("hubBiome").getX(0)).toBe(3);
    expect(mesh.geometry).toBe((far.children[0] as Mesh).geometry);
    expect(decks.triangles).toBeGreaterThan(500);
    decks.update(5100, -5000, 2000);
    expect(scene.children.every((child) => child.visible)).toBe(true);
    expect(far.children.some((child) => child.visible)).toBe(false);
    decks.update(9000, -5000, 2000);
    expect(scene.children.some((child) => child.visible)).toBe(false);
    expect(far.children.every((child) => child.visible)).toBe(true);
    decks.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});

describe("hub decks: their piers stop the kart where they are drawn", () => {
  /** A level deck along x at y 1000, 90 px over a ground at 100, a pier at x 1100 */
  const deck = (style: IslandDeck["style"]): IslandDeck => ({
    id: style,
    style,
    half: 52,
    rim: 8,
    line: Array.from({ length: 14 }, (_, k) => [1000 + 16 * k, 1000, 190]),
    rails: [[0, 13, 3]],
    // (a bent's legs lean out: its feet 53 px from the axis; a stone pier's: 44)
    piers:
      style === "stone"
        ? [[1100, 1000, 190, 1100, 956, 100, 1100, 1044, 100]]
        : [[1100, 1000, 190, 1100, 947, 100, 1100, 1053, 100]],
  });

  /** The points (every px) round the pier where a kart on the ground is stopped */
  function stopped(set: PlatformSet): [number, number][] {
    const out: [number, number][] = [];
    for (let x = 1040; x <= 1160; x++) {
      for (let y = 920; y <= 1080; y++) {
        if (set.pier(x, y, 100)) {
          out.push([x, y]);
        }
      }
    }
    return out;
  }

  /** The drawn pier at a kart's height (0 to 8 px over the ground): its vertices' x, y */
  function drawn(of: IslandDeck): [number, number][] {
    const { position } = deckMesh(of);
    const out: [number, number][] = [];
    for (let k = 0; k < position.length; k += 9) {
      // (a triangle with a vertex at the kart's height: its part down there, cut
      // at 8 px over the ground along its edges)
      const tri = [0, 3, 6].map((o) => position.slice(k + o, k + o + 3));
      for (const a of tri) {
        for (const b of tri) {
          if (a[2] <= 108 && a !== b) {
            const t = b[2] <= 108 ? 1 : (108 - a[2]) / (b[2] - a[2]);
            out.push([a[0] + (b[0] - a[0]) * t, -(a[1] + (b[1] - a[1]) * t)]);
          }
        }
      }
    }
    return out;
  }

  const near = (points: [number, number][], x: number, y: number) =>
    Math.min(...points.map(([px, py]) => Math.hypot(px - x, py - y)));

  for (const style of ["trestle", "iron"] as const) {
    it(`a ${style} bent: its two legs, the way between them free`, () => {
      const set = new PlatformSet([], [deck(style)]);
      const wall = stopped(set);
      const seen = drawn(deck(style));
      expect(wall.length).toBeGreaterThan(100);
      expect(seen.length).toBeGreaterThan(8);
      // The obstacle is within 3 px of what is drawn at the kart's height (a leg's
      // side and a wheel), and all that is drawn there stops the kart
      for (const [x, y] of wall) {
        expect(near(seen, x, y), `stopped at ${x}, ${y}`).toBeLessThan(6.5);
      }
      for (const [x, y] of seen) {
        expect(set.pier(x, y, 100), `drawn at ${x}, ${y}`).toBe(true);
      }
      // Between the legs (88 px of them), under the braces, and all round: free
      for (let y = 956; y <= 1044; y++) {
        expect(set.pier(1100, y, 100)).toBe(false);
      }
      expect(Math.max(...wall.map(([, y]) => Math.abs(y - 1000)))).toBeLessThan(
        60
      );
      expect(
        Math.min(...wall.map(([, y]) => Math.abs(y - 1000)))
      ).toBeGreaterThan(46);
      expect(Math.max(...wall.map(([x]) => Math.abs(x - 1100)))).toBeLessThan(
        7
      );
      // (its lowest girt and braces: over the kart, DECK_PIER.clear)
      const { position } = deckMesh(deck(style));
      for (let k = 0; k < position.length; k += 3) {
        if (
          Math.abs(-position[k + 1] - 1000) < 40 &&
          Math.abs(position[k] - 1100) < 30
        ) {
          expect(position[k + 2]).toBeGreaterThan(100 + DECK_PIER.clear - 3);
        }
      }
    });
  }

  it("a stone pier: its shaft, as wide and as thick as it is drawn", () => {
    const set = new PlatformSet([], [deck("stone")]);
    const wall = stopped(set);
    const seen = drawn(deck("stone"));
    const box = (points: [number, number][]) => [
      Math.min(...points.map((p) => p[0])),
      Math.max(...points.map((p) => p[0])),
      Math.min(...points.map((p) => p[1])),
      Math.max(...points.map((p) => p[1])),
    ];
    const [w, d] = [box(wall), box(seen)];
    for (let k = 0; k < 4; k++) {
      expect(Math.abs(w[k] - d[k]), `side ${k}`).toBeLessThanOrEqual(1);
    }
    expect(d[1] - d[0]).toBeCloseTo(DECK_PIER.shaft, 0);
    // (all of it full: a wall from foot to foot)
    expect(wall.length).toBeGreaterThan((w[1] - w[0]) * (w[3] - w[2]));
    // A kart on the deck over it is not stopped
    expect(set.pier(1100, 1000, 190)).toBe(false);
  });
});

describe("hub decks: the way read ahead of the kart (the camera's)", () => {
  it("climbs a deck's slope step by step: its ground ahead, not the island's", () => {
    const terrain = new TunnelTerrain(fakeIsland([HAIRPIN]));
    // Going up the hairpin from its foot (17 % at most), 46 px ahead of the kart
    for (let angle = 85; angle > -60; angle -= 5) {
      const [x, y, z] = onHairpin(angle);
      const [tx, ty, tz] = onHairpin(angle - (46 / 120) * (180 / Math.PI));
      terrain.attend(z);
      if (tz - z > PLATFORM_STEP) {
        // (asked in one go at the kart's height: the gorge's floor under the deck)
        expect(terrain.heightAt(tx, ty)).toBe(100);
      }
      expect(terrain.heightToward(x, y, z, tx, ty)).toBeCloseTo(tz, 0);
      // ...and going down it; the height attended left as it was
      expect(terrain.heightToward(tx, ty, tz, x, y)).toBeCloseTo(z, 0);
      expect(terrain.heightAt(x, y)).toBeCloseTo(z, 0);
    }
    // Off the deck's open end, on the ground under it, on the island: as it was
    terrain.attend(100);
    expect(terrain.heightToward(5120, 4960, 100, 5160, 4960)).toBe(100);
    expect(terrain.heightToward(4900, 4880, 200, 4950, 4880)).toBe(200);
    // (a brink: the ground it falls to)
    expect(terrain.heightToward(4990, 4700, 200, 5030, 4700)).toBe(100);
  });

  it("stops at a brink when asked: a jump's lip read as the road's end, not the void", () => {
    // A deck climbing 15 % to its end in the air, 135 px over the gorge's floor
    const line: [number, number, number][] = [];
    for (let x = 6000; x <= 6200; x += 16) {
      line.push([x, 6000, 200 + 0.15 * (x - 6000)]);
    }
    const lip: IslandDeck = {
      id: "lip",
      style: "iron",
      half: 40,
      rim: 6,
      line,
      rails: [[0, line.length - 1, 3]],
      piers: [],
      lip: "end",
    };
    const terrain = new TunnelTerrain(fakeIsland([lip]));
    const end = line.at(-1);
    for (const x of [6100, 6140, 6170, 6190]) {
      const z = 200 + 0.15 * (x - 6000);
      terrain.attend(z);
      const ahead = terrain.heightToward(
        x,
        6000,
        z,
        x + CAMERA_SLOPE_PROBE,
        6000,
        CAMERA_EDGE_DROP
      );
      // (up the deck to its lip at most, never the floor beyond it)
      expect(ahead).toBeGreaterThanOrEqual(z);
      expect(ahead).toBeLessThanOrEqual(end[2] + 0.5);
      if (x + CAMERA_SLOPE_PROBE <= end[0]) {
        // (the lip still ahead: its slope, as before)
        expect(ahead).toBeCloseTo(z + 0.15 * CAMERA_SLOPE_PROBE, 0);
      } else {
        // (past it, without the brink's stop: the floor, 100)
        expect(
          terrain.heightToward(x, 6000, z, x + CAMERA_SLOPE_PROBE, 6000)
        ).toBe(100);
      }
      // The camera: raised a little as up the slope, never lowered at the void
      const pitch = cameraSlopePitch(z, ahead, false);
      expect(pitch).toBeGreaterThanOrEqual(0);
      expect(pitch).toBeLessThanOrEqual(CAMERA_PITCH_MAX);
    }
    // The hairpin's 17 % slope down: read as before, the brink's stop never met
    const [x, y, z] = onHairpin(-60);
    const [tx, ty, tz] = onHairpin(-60 + (46 / 120) * (180 / Math.PI));
    const hairpin = new TunnelTerrain(fakeIsland([HAIRPIN]));
    hairpin.attend(z);
    expect(hairpin.heightToward(x, y, z, tx, ty, CAMERA_EDGE_DROP)).toBeCloseTo(
      tz,
      0
    );
  });
});

describe("hub decks: the island under them", () => {
  /** An island of 5 x 5 points at 40 px (one region), with these decks */
  function island(decks: IslandDeck[]): Island {
    const info = {
      cell: 16,
      cols: 5,
      rows: 5,
      region: 4,
      regionCols: 1,
      regionRows: 1,
      heightUnit: 1,
      roadGround: 1,
      propTypes: [],
      sites: [],
      biomes: [{ id: "meadow", ground: 0.92 }],
      decks,
    };
    const make = Island as unknown as new (
      info: unknown,
      base: string
    ) => Island;
    const result = new make(info, "");
    (result as unknown as { regions: Map<number, IslandRegion> }).regions.set(
      0,
      new IslandRegion(new Int16Array(25).fill(40), new Uint16Array(25))
    );
    return result;
  }

  /** A deck along x at y 32, from the ground at x 8 up to 40 px over it at x 56 */
  const ramp: IslandDeck = {
    id: "ramp",
    style: "trestle",
    half: 8,
    rim: 2,
    line: [
      [8, 32, 40],
      [24, 32, 53],
      [40, 32, 67],
      [56, 32, 80],
    ],
    rails: [],
    piers: [],
  };

  it("grows no grass through a deck lying low over the ground", () => {
    const land = island([ramp]);
    // (its abutment, a few px over the ground: a floor, as a flat prop's)
    expect(land.floorAt(12, 32)).toBe(true);
    expect(land.floorAt(20, 36)).toBe(true);
    // (higher: the grass grows under it; beside it; on an island without decks)
    expect(land.floorAt(44, 32)).toBe(false);
    expect(land.floorAt(12, 48)).toBe(false);
    expect(island([]).floorAt(12, 32)).toBe(false);
  });
});

describe("hub decks: a steep narrow plank from a deck's open side down to another's", () => {
  // (Gorge rouage's shortcut: two lanes along x, 250 px apart, 90 px one over the
  // other, each open towards the other; a plank 40 px wide between their edges, no
  // rail, as wide as it is drawn)
  const lane = (id: string, y: number, z: number, rail: number): IslandDeck => {
    const line: [number, number, number][] = [];
    for (let x = 5000; x <= 5304; x += 16) {
      line.push([x, y, z]);
    }
    return {
      id,
      style: "trestle",
      half: 52,
      rim: 8,
      line,
      rails: [[0, line.length - 1, rail]],
      piers: [],
    };
  };
  // (heading +x: the left of its way is the north, the smaller y)
  const UP = lane("up", 6000, 200, 1);
  const DOWN = lane("down", 6250, 110, 2);
  const heights = [200, 198, 188, 174, 158, 142, 126, 114, 111, 110];
  const PLANK: IslandDeck = {
    id: "plank",
    style: "trestle",
    half: 20,
    rim: 0,
    line: heights.map((z, k) => [5152, 6051 + (148 * k) / 9, z]),
    rails: [],
    piers: [],
  };
  const terrain = () => new TunnelTerrain(fakeIsland([UP, DOWN, PLANK]));

  it("is driven down from the upper deck onto the lower one, never a wall", () => {
    const path: [number, number][] = [];
    for (let y = 6030; y <= 6230; y += 1.5) {
      path.push([5152, y]);
    }
    const { log, h } = drive(terrain(), path, 200);
    expect(log.every((at) => at.ground > 0.5)).toBe(true);
    const last = path.at(-1) as [number, number];
    const settled = drive(
      terrain(),
      Array.from({ length: 300 }, () => last),
      h
    );
    expect(settled.h).toBe(110);
    // (it flew part of the way: the plank falls away faster than a free fall, and
    // never came down under the lower deck)
    expect(Math.min(...log.map((at) => at.h))).toBeGreaterThanOrEqual(110);
  });

  it("is driven up from the lower deck onto the upper one, never a wall", () => {
    const path: [number, number][] = [];
    for (let y = 6230; y >= 6030; y -= 1.2) {
      path.push([5152, y]);
    }
    const { log, h, offs } = drive(terrain(), path, 110);
    expect(log.every((at) => at.ground > 0.5)).toBe(true);
    expect(offs.length).toBe(0);
    expect(h).toBe(200);
  });

  it("lets a kart fall from its side at its edge, 20 px from its axis", () => {
    const set = terrain();
    const y = 6051 + (148 * 4.5) / 9;
    set.attend(150);
    expect(set.perchedAt(5152 + 19, y)).toBe(true);
    expect(set.perchedAt(5152 + 21, y)).toBe(false);
    expect(set.perchedAt(5152 - 21, y)).toBe(false);
    // (off it: the island's ground far under, no wall in the air)
    expect(set.ground(5152 + 21, y)).toBe(0.7);
    expect(set.heightAt(5152 + 21, y)).toBe(100);
  });

  it("is drawn as wide as it is driven: no plank beyond its edge", () => {
    const { position } = deckMesh(PLANK);
    let low = Infinity;
    let high = -Infinity;
    for (let k = 0; k < position.length; k += 3) {
      low = Math.min(low, position[k]);
      high = Math.max(high, position[k]);
    }
    expect(low).toBeCloseTo(5132, 3);
    expect(high).toBeCloseTo(5172, 3);
  });
});

describe("hub decks: a rope bridge hung from its cables (suspended)", () => {
  // (along x from 3000 to 3288 at y 3000, between two plateaus at 200 over a ravine
  // whose floor is at 150; its droop 6 px at mid-span, decks.py's (4u(1-u))²; its
  // portals' posts 31 px either side of its axis at its two ends, 34 px high)
  const n = 18;
  const droop = (u: number) => 200 - 6 * (4 * u * (1 - u)) ** 2;
  const BRIDGE: IslandDeck = {
    id: "rope",
    style: "suspended",
    half: 20,
    rim: 6,
    line: Array.from({ length: n + 1 }, (_, k) => [
      3000 + 16 * k,
      3000,
      droop(k / n),
    ]),
    rails: [[0, n, 3]],
    piers: [
      [3000, 3000, 234, 3000, 2969, 200, 3000, 3031, 200],
      [3288, 3000, 234, 3288, 3031, 200, 3288, 2969, 200],
    ],
  };
  const island = (): Island =>
    ({
      ledges: false,
      grip: 1,
      info: { platforms: [], decks: [BRIDGE], propTypes: [], roadGround: 1 },
      heightAt: (x: number) => (x < 3000 || x > 3288 ? 200 : 150),
      groundHeight: (x: number) => (x < 3000 || x > 3288 ? 200 : 150),
      ground: () => 0.7,
      isWater: () => false,
      gripAt: () => 0.5,
      wadeAt: () => 0,
    }) as unknown as Island;

  it("is driven across both ways at its droop, never a wall nor in the air", () => {
    const terrain = new TunnelTerrain(island());
    for (const speed of [1.5, 3, 4.5]) {
      const path: [number, number][] = [];
      for (let x = 2950; x <= 3340; x += speed) {
        path.push([x, 3000 + Math.sin(x / 40) * 8]);
      }
      for (const way of [path, [...path].reverse()]) {
        const { offs, log, h } = drive(terrain, way, 200);
        expect(offs, `at ${speed} px a tick`).toEqual([]);
        expect(log.every((at) => at.ground > 0.5)).toBe(true);
        expect(h).toBe(200);
        // (its droop driven: 6 px down at mid-span)
        const mid = log.find((at) => Math.abs(at.x - 3144) < speed);
        expect(mid.h).toBeCloseTo(194, 0);
      }
    }
  });

  it("keeps the kart on it: its rope rails are walls, its portals' posts too", () => {
    const set = new PlatformSet([], [BRIDGE]);
    expect(set.floor(3144, 3000 + 19, 194)?.rim).toBe(false);
    expect(set.floor(3144, 3000 + 23, 194)?.rim).toBe(true);
    expect(set.floor(3144, 3000 - 23, 194)?.rim).toBe(true);
    // (its posts stop a kart on the ground beside its ends, the way between free)
    for (const [x, y] of [
      [3000, 2969],
      [3000, 3031],
      [3288, 2969],
      [3288, 3031],
    ]) {
      expect(set.pier(x, y, 200), `post at ${x}, ${y}`).toBe(true);
    }
    for (let y = 2980; y <= 3020; y++) {
      expect(set.pier(2995, y, 200)).toBe(false);
    }
  });

  it("is drawn: planks on the way, its cables and portals high over the kart", () => {
    const { position, color } = deckMesh(BRIDGE);
    expect(position.length).toBe(color.length);
    expect(position.every((v) => Number.isFinite(v))).toBe(true);
    let top = -Infinity;
    let low = Infinity;
    for (let k = 0; k < position.length; k += 3) {
      const [x, y, z] = [position[k], -position[k + 1], position[k + 2]];
      top = Math.max(top, z);
      if (x <= 3000 || x >= 3288) {
        low = Math.min(low, z);
      }
      // Over its roadway (within its half width): planks a hair off the way as
      // driven, or the portals' lintels far over the kart; nothing in between
      if (Math.abs(y - 3000) < 19 && x > 3000 && x < 3288) {
        const deck = droop((x - 3000) / 288);
        const ok = Math.abs(z - deck) < 4.5 || z > deck + 24;
        expect(ok, `at ${x}, ${y}: ${z}`).toBe(true);
      }
    }
    expect(top).toBeGreaterThan(234);
    expect(top).toBeLessThan(240);
    // (its posts sunk in the ground at its ends)
    expect(low).toBeLessThan(200);
    expect(low).toBeGreaterThan(195);
    // (its cables come down to 16 px over the planks at mid-span)
    let cable = Infinity;
    for (let k = 0; k < position.length; k += 3) {
      if (
        Math.abs(position[k] - 3144) < 2 &&
        Math.abs(-position[k + 1] - 3000) > 22 &&
        position[k + 2] > 207.5
      ) {
        cable = Math.min(cable, position[k + 2]);
      }
    }
    expect(cable).toBeGreaterThan(208);
    expect(cable).toBeLessThan(212);
    // Its cost: about 120 triangles a segment (its ropes are beams), its portals
    // included: one draw call
    expect(position.length / 9).toBeLessThan(125 * n);
  });

  it("sways, seen only, while it is near: still at its portals, most at mid-span", () => {
    const { position } = deckMesh(BRIDGE);
    const sway = swayOf(BRIDGE, position);
    let most = 0;
    for (let v = 0; v < sway.share.length; v++) {
      const x = position[v * 3];
      if (x <= 3000 || x >= 3288) {
        expect(sway.share[v]).toBe(0);
      }
      most = Math.max(most, sway.share[v]);
    }
    expect(most).toBeGreaterThan(0.99);
    const scene = new Scene();
    const decks = new HubDecks(scene, new Scene(), [BRIDGE, OVER], () => 0);
    const [rope, stone] = scene.children as Mesh[];
    const restRope = Float32Array.from(
      rope.geometry.getAttribute("position").array
    );
    const restStone = Float32Array.from(
      stone.geometry.getAttribute("position").array
    );
    decks.update(3144, -3000, 4000, SWAY.period / 4 - sway.phase);
    const moved = rope.geometry.getAttribute("position").array;
    let shift = 0;
    for (let k = 0; k < moved.length; k += 3) {
      shift = Math.max(
        shift,
        Math.hypot(moved[k] - restRope[k], moved[k + 1] - restRope[k + 1])
      );
      // (across its way only: along y, never along x)
      expect(Math.abs(moved[k] - restRope[k])).toBeLessThan(1e-3);
    }
    expect(shift).toBeGreaterThan(0.5);
    expect(shift).toBeLessThanOrEqual(SWAY.amplitude + 1e-3);
    expect(stone.geometry.getAttribute("position").array).toEqual(restStone);
    // (and its ground still: the kart's floor is the deck's own)
    expect(new PlatformSet([], [BRIDGE]).floor(3144, 3000, 194).h).toBeCloseTo(
      194,
      3
    );
    decks.dispose();
  });
});

describe("hub decks: a spiral ramp of steel (helix)", () => {
  // (as decks.py's test helix: 2.5 turns round (2000, 2000), its centre line's
  // radius 150, 88 px a turn from the ground at 100, banked 5 % toward its centre;
  // twelve pairs of columns 83 and 217 px from its centre, half a step off its ends;
  // its mast 24 px a side)
  const [CX, CY, R, PER_TURN, TURNS] = [2000, 2000, 150, 88, 2.5];
  const floorAt = (angle: number) => 100 + (PER_TURN * angle) / (2 * Math.PI);

  function helixDeck(): IslandDeck {
    const length = 2 * Math.PI * R * TURNS;
    const n = Math.ceil(length / 16);
    const line: [number, number, number][] = [];
    const bank: number[] = [];
    for (let k = 0; k <= n; k++) {
      const a = (2 * Math.PI * TURNS * k) / n;
      const s = (length * k) / n;
      line.push([CX + R * Math.cos(a), CY + R * Math.sin(a), floorAt(a)]);
      bank.push(0.05 * Math.min(1, s / 160, (length - s) / 160));
    }
    const piers: number[][] = [];
    for (let m = 0; m < 12; m++) {
      const a = ((m + 0.5) * Math.PI) / 6;
      let top = a;
      while (top + 2 * Math.PI <= 2 * Math.PI * TURNS) {
        top += 2 * Math.PI;
      }
      const [c, s] = [Math.cos(a), Math.sin(a)];
      piers.push([
        CX + R * c,
        CY + R * s,
        floorAt(top),
        CX + 217 * c,
        CY + 217 * s,
        100,
        CX + 83 * c,
        CY + 83 * s,
        100,
      ]);
    }
    return {
      id: "helix",
      style: "helix",
      half: 52,
      rim: 8,
      line,
      bank,
      rails: [[0, n, 3]],
      piers,
      mast: [CX, CY, line[n][2] + 30, 100, 24],
    };
  }
  const HELIX = helixDeck();

  /**
   * A kart driven round the helix from the angle a0 to a1 (radians), `off` px out
   * of its centre line, from the floor there: each step's angle, its height
   */
  function round(a0: number, a1: number, off = 0, step = 1.4) {
    const terrain = new TunnelTerrain(fakeIsland([HELIX]));
    const set = new PlatformSet([], [HELIX]);
    const r = R + off;
    const path: [number, number][] = [];
    const angles: number[] = [];
    for (let a = a0; a <= a1; a += step / r) {
      path.push([CX + r * Math.cos(a), CY + r * Math.sin(a)]);
      angles.push(a);
    }
    const from = set.floor(path[0][0], path[0][1], floorAt(a0) + 4).h;
    return { ...drive(terrain, path, from), angles };
  }

  it("is driven up its three floors without a break, banked toward its centre", () => {
    const up = round(0.005, 2 * Math.PI * TURNS - 0.005);
    expect(up.offs).toEqual([]);
    expect(up.log.every((at) => at.ground === 1)).toBe(true);
    expect(up.h).toBeCloseTo(100 + PER_TURN * TURNS, 0);
    // (its outer side raised: the bank toward its centre)
    const set = new PlatformSet([], [HELIX]);
    const a = 2 * Math.PI + 1;
    const at = (r: number) =>
      set.floor(CX + r * Math.cos(a), CY + r * Math.sin(a), floorAt(a) + 4);
    expect(at(195).h - at(105).h).toBeCloseTo(0.05 * 90, 1);
    // Its walls: rims on both sides
    expect(at(R + 56).rim).toBe(true);
    expect(at(R - 56).rim).toBe(true);
  });

  it("keeps a kart on its top floor over the floors under it, never falling", () => {
    for (const off of [-40, 0, 40]) {
      const a0 = 2 * Math.PI * 1.6;
      const top = round(a0, 2 * Math.PI * 2.45, off, 2.2);
      expect(top.offs, `${off} px out`).toEqual([]);
      for (const [k, at] of top.log.entries()) {
        const bank = 0.05 * off;
        expect(Math.abs(at.h - floorAt(top.angles[k]) - bank)).toBeLessThan(
          2.3
        );
        expect(at.ground).toBe(1);
      }
    }
  });

  it("keeps a kart that came up from below on its lower floor, under the others", () => {
    const low = round(0.005, 2 * Math.PI * 1.2);
    expect(low.offs).toEqual([]);
    for (const [k, at] of low.log.entries()) {
      expect(Math.abs(at.h - floorAt(low.angles[k]))).toBeLessThan(0.6);
    }
    // At one place, three floors: each kart on its own by its height
    const set = new PlatformSet([], [HELIX]);
    const a = 0.5;
    const [x, y] = [CX + R * Math.cos(a), CY + R * Math.sin(a)];
    for (const turn of [0, 1, 2]) {
      const z = floorAt(a + 2 * Math.PI * turn);
      expect(set.floor(x, y, z + 1).h).toBeCloseTo(z, 0);
    }
  });

  it("stands on columns beside its roadway and a mast: they stop a kart, never on it", () => {
    const set = new PlatformSet([], [HELIX]);
    const reach = postReach(DECK_PIER.column);
    for (const pier of HELIX.piers) {
      for (const k of [3, 6]) {
        const [fx, fy] = [pier[k], pier[k + 1]];
        const r = Math.hypot(fx - CX, fy - CY);
        const [ux, uy] = [(fx - CX) / r, (fy - CY) / r];
        expect(set.pier(fx, fy, 100), `column at ${fx}, ${fy}`).toBe(true);
        const by = (d: number) => set.pier(fx + ux * d, fy + uy * d, 100);
        expect(by(reach - 0.5)).toBe(true);
        expect(by(-(reach - 0.5))).toBe(true);
        expect(by(reach + 0.5)).toBe(false);
        expect(by(-(reach + 0.5))).toBe(false);
        // (beyond the rims of every floor: its lane and its walls clear of it)
        expect(Math.abs(r - R) - reach).toBeGreaterThan(
          HELIX.half + HELIX.rim - 1e-6
        );
      }
    }
    expect(set.pier(CX, CY, 100)).toBe(true);
    expect(set.pier(CX + postReach(24) - 0.5, CY, 100)).toBe(true);
    expect(set.pier(CX + postReach(24) + 0.5, CY, 100)).toBe(false);
    // A kart on a floor at a column's angle: on its lane, never stopped
    const a = (0.5 * Math.PI) / 6 + 2 * Math.PI;
    for (const off of [-52, 0, 52]) {
      const [x, y] = [
        CX + (R + off) * Math.cos(a),
        CY + (R + off) * Math.sin(a),
      ];
      expect(set.pier(x, y, floorAt(a))).toBe(false);
    }
  });

  it("is drawn: nothing between its floors over its lane, columns, brackets, mast", () => {
    const { position, color } = deckMesh(HELIX);
    expect(position.length).toBe(color.length);
    expect(position.every((v) => Number.isFinite(v))).toBe(true);
    // Over its lane, only its plates and their underside: nothing hangs under a
    // floor into the kart's way on the floor under it
    for (let k = 0; k < position.length; k += 3) {
      const [x, y, z] = [position[k], -position[k + 1], position[k + 2]];
      const r = Math.hypot(x - CX, y - CY);
      if (Math.abs(r - R) > HELIX.half - 1) {
        continue;
      }
      let a = Math.atan2(y - CY, x - CX);
      a = a < 0 ? a + 2 * Math.PI : a;
      const near = Math.min(
        ...[0, 1, 2].map((turn) =>
          Math.abs(z - floorAt(a + 2 * Math.PI * turn) - 0.05 * (r - R))
        )
      );
      expect(near, `at ${x}, ${y}, ${z}`).toBeLessThan(6);
    }
    // Its columns from under the ground to over its top floor, its beacon glowing
    const zs = position.filter((_, k) => k % 3 === 2);
    expect(Math.min(...zs)).toBeLessThan(100);
    expect(Math.max(...zs)).toBeGreaterThan(100 + PER_TURN * TURNS + 30);
    expect(color.some((v) => v > 1.5)).toBe(true);
    // Its passes at a column's angle: one a turn
    expect(helixPasses(HELIX, (0.5 * Math.PI) / 6).length).toBe(3);
    expect(helixPasses(HELIX, Math.PI + 0.3).length).toBe(2);
    // Its cost: under 1 700 triangles a floor (a turn), columns and mast included
    const triangles = position.length / 9;
    expect(triangles).toBeLessThan(1700 * TURNS);
    expect(triangles).toBeGreaterThan(900 * TURNS);
  });

  it("lights only a thin neon strip along its walls' inner edge, as many faces", () => {
    // (Lava Works' spiral: its walls 20 px wide, as wide as its landing's rails)
    const wide = { ...HELIX, rim: 20 };
    const { position, color } = deckMesh(wide);
    expect(position.length).toBe(deckMesh(HELIX).position.length);
    let neon = 0;
    for (let v = 0; v < color.length; v += 3) {
      // (the neon: glowing orange; the beacon glows red, its green lower)
      if (color[v] < 1.5 || color[v + 1] < 0.5) {
        continue;
      }
      neon++;
      const r = Math.hypot(position[v] - CX, -position[v + 1] - CY);
      const off = Math.abs(r - R);
      expect(off, `at ${r}`).toBeGreaterThan(wide.half + 0.5);
      expect(off, `at ${r}`).toBeLessThan(wide.half + 4);
    }
    expect(neon).toBeGreaterThan(0);
  });
});

describe("hub decks: a lip, a deck's end in the air", () => {
  // (along x at y 3500: 10 % up from 100 to its lip at x 3600, 160 px; a reception
  // 40 px beyond, at 150, going down to the ground at 100)
  const LIP: IslandDeck = {
    id: "lip",
    style: "iron",
    half: 52,
    rim: 8,
    line: Array.from({ length: 38 }, (_, k) => [
      3000 + (600 * k) / 37,
      3500,
      100 + (60 * k) / 37,
    ]),
    rails: [[0, 37, 3]],
    piers: [],
    lip: "end",
    land: "catch",
  };
  const CATCH: IslandDeck = {
    id: "catch",
    style: "iron",
    half: 52,
    rim: 8,
    line: Array.from({ length: 33 }, (_, k) => [
      3640 + 16 * k,
      3500,
      150 - (50 * k) / 32,
    ]),
    rails: [[0, 32, 3]],
    piers: [],
    catch: "start",
  };
  const GRADE = 60 / 600;
  /** What the flight lands on along y 3500: the reception (its apron) or the ground */
  const landing = (x: number) =>
    x >= 3634 && x <= 4152 ? 150 - (50 * Math.max(0, x - 3640)) / 512 : 100;

  function run(speed: number, decks: IslandDeck[], to = 4100) {
    const terrain = new TunnelTerrain(fakeIsland(decks));
    const path: [number, number][] = [];
    for (let x = 3001; x < to; x += speed) {
      path.push([x, 3500]);
    }
    return drive(terrain, path, 100);
  }

  it("lets the kart take off at its very end with the speed its grade gives it", () => {
    for (const speed of [1.4, 1.6, 3]) {
      const { offs, log } = run(speed, [LIP, CATCH]);
      expect(offs.length, `at ${speed}`).toBe(1);
      // (off at its end, not before: no level apron beyond a lip)
      expect(offs[0][0]).toBeGreaterThan(3600);
      expect(offs[0][0]).toBeLessThan(3600 + speed + 0.01);
      // Its vertical speed on leaving: its grade's (platforms.py simulate's launch)
      const off = log.findIndex((at) => at.airborne);
      const launch = log[off - 1].h - log[off - 2].h;
      expect(launch).toBeCloseTo(GRADE * speed, 2);
      // Its flight (platforms.py simulate: the same rule) lands on the reception
      let [x, z, vz] = [log[off - 1].x, log[off - 1].h, launch];
      do {
        x += speed;
        vz -= GRAVITY;
        z += vz;
      } while (z > landing(x));
      const down = log.findIndex((at, k) => k > off && !at.airborne);
      expect(log[down].x).toBeCloseTo(x, 1);
      // (on the reception: its height there, the ground 100 under it)
      expect(log[down].x).toBeGreaterThan(3634);
      expect(log[down].h).toBeCloseTo(landing(x), 0);
    }
  });

  it("keeps its grade to its end: rises off it, where a deck's level apron does not", () => {
    const flat = { ...LIP, lip: undefined, land: undefined };
    const peak = (decks: IslandDeck[]) =>
      Math.max(...run(3, decks).log.map((at) => at.h));
    expect(peak([LIP])).toBeGreaterThan(160 + 1.5);
    expect(peak([flat])).toBeLessThan(160 + 0.01);
    // (and the lip is no apron: off the deck at once beyond its last point)
    const set = new PlatformSet([], [LIP]);
    expect(set.floor(3599.5, 3500, 165)).not.toBeNull();
    expect(set.floor(3600.5, 3500, 165)).toBeNull();
    expect(new PlatformSet([], [flat]).floor(3605, 3500, 165)?.h).toBe(160);
  });

  it("drops a slow kart short of the reception, onto what lies under the lip", () => {
    const { offs, log } = run(0.6, [LIP, CATCH], 3700);
    expect(offs.length).toBe(1);
    const down = log.find((at) => at.x > 3600 && !at.airborne);
    expect(down.x).toBeLessThan(3660);
    expect(down.h).toBe(100);
  });

  it("draws yellow and black bands across its roadway at the lip and the reception", () => {
    const bare = { ...LIP, lip: undefined, land: undefined };
    expect(deckMesh(LIP).position.length).toBe(
      deckMesh(bare).position.length + 6 * 2 * 9
    );
    expect(deckMesh(CATCH).position.length).toBe(
      deckMesh({ ...CATCH, catch: undefined }).position.length + 6 * 2 * 9
    );
  });
});
