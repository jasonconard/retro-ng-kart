import { describe, expect, it } from "vitest";
import {
  IslandTunnel,
  TUNNEL_EXIT,
  TunnelTerrain,
  mouthPull,
  propGround,
  tunnelFloorAt,
} from "./hub-tunnels";
import { propModel } from "./hub-props";
import {
  SLOPED_PROPS,
  propSlope,
  propVariant,
  type Island,
  type IslandProp,
} from "./island";

/** A tunnel along x from 1000 to 1800 at y 500, its floor at 100; a mountain of 400 */
const TUNNEL: IslandTunnel = {
  a: [1000, 500, 100],
  b: [1800, 500, 100],
  half: 30,
  width: 48,
};

function fakeIsland(): Island {
  const mountain = (x: number) => (x > 1000 && x < 1800 ? 400 : 100);
  return {
    ledges: false,
    grip: 0.8,
    info: {
      tunnels: [TUNNEL],
      propTypes: ["pine", "tunnel", "tunnelsection"],
      roadGround: 1,
    },
    heightAt: (x: number) => mountain(x),
    groundHeight: (x: number) => mountain(x),
    ground: () => 0.7,
    isWater: (x: number) => x > 1300 && x < 1400,
    gripAt: (x: number) => (x > 1300 && x < 1400 ? 0.3 : 1),
    wadeAt: (x: number) => (x > 1300 && x < 1400 ? 0.5 : 0),
  } as unknown as Island;
}

describe("hub tunnels: the kart under the mountain", () => {
  it("keeps the island for a kart outside, on the mountain above too", () => {
    const terrain = new TunnelTerrain(fakeIsland());
    terrain.follow(1400, 500, 400, false);
    expect(terrain.inside).toBe(-1);
    expect(terrain.heightAt(1400, 500)).toBe(400);
    expect(terrain.ground(1400, 500)).toBe(0.7);
    expect(terrain.grip).toBe(0.8);
    expect(terrain.gripAt(1350, 500)).toBe(0.3);
    expect(terrain.wadeAt(1350, 500)).toBe(0.5);
  });

  it("enters by a portal on its lane at the floor's height, not jumping over it", () => {
    const terrain = new TunnelTerrain(fakeIsland());
    terrain.follow(950, 500, 160, false);
    expect(terrain.inside).toBe(-1);
    terrain.follow(950, 500, 100, true);
    expect(terrain.inside).toBe(-1);
    terrain.follow(950, 560, 100, false);
    expect(terrain.inside).toBe(-1);
    terrain.follow(950, 510, 100, false);
    expect(terrain.inside).toBe(0);
  });

  it("drives on the floor between the walls, nothing of the mountain counting", () => {
    const terrain = new TunnelTerrain(fakeIsland());
    terrain.follow(1850, 500, 100, false);
    expect(terrain.inside).toBe(0);
    expect(terrain.heightAt(1350, 500)).toBe(100);
    expect(terrain.isWater(1350, 500)).toBe(false);
    // (no ice of the island above in the tube)
    expect(terrain.gripAt(1350, 500)).toBe(1);
    expect(terrain.wadeAt(1350, 500)).toBe(0);
    expect(terrain.ground(1350, 520)).toBe(1);
    expect(terrain.ground(1350, 540)).toBe(0);
    // (the camera beside the kart, still under the vault)
    expect(terrain.heightAt(1350, 545)).toBe(100);
  });

  it("leaves by either portal", () => {
    const terrain = new TunnelTerrain(fakeIsland());
    terrain.follow(950, 500, 100, false);
    terrain.follow(1400, 500, 100, false);
    expect(terrain.inside).toBe(0);
    terrain.follow(1800 + TUNNEL_EXIT + 1, 500, 100, false);
    expect(terrain.inside).toBe(-1);
    expect(terrain.heightAt(1400, 500)).toBe(400);
  });

  it("puts the kart back in the tunnel it was in (a race's return, a fall)", () => {
    const terrain = new TunnelTerrain(fakeIsland());
    terrain.follow(950, 500, 100, false);
    terrain.follow(1400, 500, 100, false);
    expect(terrain.tunnel).toBe(0);
    const back = new TunnelTerrain(fakeIsland());
    back.place(1400, 500, terrain.tunnel);
    expect(back.inside).toBe(0);
    expect(back.heightAt(1400, 500)).toBe(100);
    // (on the mountain: not in it; out of its band: the island)
    back.place(1400, 500);
    expect(back.tunnel).toBeUndefined();
    expect(back.heightAt(1400, 500)).toBe(400);
    back.place(1400, 700, 0);
    expect(back.inside).toBe(-1);
    back.place(1400, 500, 3);
    expect(back.inside).toBe(-1);
  });

  it("drives any kart on an open tunnel's floor, entered or not (a race's AIs)", () => {
    const island = fakeIsland();
    island.info.tunnels = [{ ...TUNNEL, open: true }];
    const terrain = new TunnelTerrain(island);
    expect(terrain.inside).toBe(-1);
    expect(terrain.heightAt(1400, 500)).toBe(100);
    expect(terrain.isWater(1350, 500)).toBe(false);
    expect(terrain.ground(1350, 520)).toBe(1);
    expect(terrain.ground(1350, 540)).toBe(0);
    expect(terrain.sheltered(1400, 500)).toBe(true);
    // (out of its portal: the island's own ground, no lane narrower than its bridge;
    // beside its band: the island)
    expect(terrain.ground(980, 540)).toBe(0.7);
    expect(terrain.sheltered(980, 500)).toBe(false);
    expect(terrain.heightAt(1400, 600)).toBe(400);
    expect(terrain.sheltered(1400, 600)).toBe(false);
    // (the others still entered by a portal)
    const closed = new TunnelTerrain(fakeIsland());
    expect(closed.sheltered(1400, 500)).toBe(false);
    closed.follow(950, 500, 100, false);
    expect(closed.sheltered(1400, 500)).toBe(true);
  });

  it("climbs a tunnel on a grade, its floor read on along it out of its portals", () => {
    // (Gorge rouage's back way: 100 at portal a, 212 at b, 14 %)
    const island = fakeIsland();
    const climb: IslandTunnel = { ...TUNNEL, b: [1800, 500, 212] };
    island.info.tunnels = [climb];
    const terrain = new TunnelTerrain(island);
    // (on its approach below portal a, on the grade: entered there)
    terrain.follow(950, 500, 93, false);
    expect(terrain.inside).toBe(0);
    expect(terrain.heightAt(980, 500)).toBeCloseTo(97.2, 5);
    expect(terrain.heightAt(1400, 500)).toBeCloseTo(156, 5);
    expect(terrain.heightAt(1800, 500)).toBeCloseTo(212, 5);
    expect(terrain.heightAt(1830, 500)).toBeCloseTo(216.2, 5);
    expect(tunnelFloorAt([climb], 1400, 520)).toBeCloseTo(156, 5);
    // (its props on the floor under them)
    const section: IslandProp = {
      type: 2,
      x: 1600,
      y: 500,
      scale: 1,
      rotation: 0,
    };
    expect(propGround(island, section)).toBeCloseTo(184, 5);
    // (entered at the top too, out of portal b on the grade)
    const down = new TunnelTerrain(island);
    down.follow(1880, 500, 223.2, false);
    expect(down.inside).toBe(0);
    // (a kart on the mountain over portal b: not in it)
    const over = new TunnelTerrain(island);
    over.follow(1880, 500, 400, false);
    expect(over.inside).toBe(-1);
  });

  describe("two open tunnels crossing, one over the other", () => {
    /** The high one along x, the low one along y under it: they cross at (1400, 500) */
    const HIGH: IslandTunnel = { ...TUNNEL, open: true };
    const LOW: IslandTunnel = {
      a: [1400, 100, 12],
      b: [1400, 900, 12],
      half: 30,
      width: 48,
      open: true,
    };
    const crossing = () => {
      const island = fakeIsland();
      island.info.tunnels = [HIGH, LOW];
      return new TunnelTerrain(island);
    };

    it("drives a kart on the floor nearest its height: the tunnel it came in by", () => {
      const terrain = crossing();
      // (a kart come by the high tunnel: its floor, its walls; the low one nothing)
      terrain.attend(100);
      expect(terrain.heightAt(1400, 500)).toBe(100);
      expect(terrain.ground(1400, 520)).toBe(1);
      expect(terrain.ground(1400, 540)).toBe(0);
      expect(terrain.ground(1440, 500)).toBe(1);
      // (a kart come by the low one, under it: the low floor, the low tube's walls)
      terrain.attend(12);
      expect(terrain.heightAt(1400, 500)).toBe(12);
      expect(terrain.ground(1400, 540)).toBe(1);
      expect(terrain.ground(1440, 500)).toBe(0);
      expect(terrain.sheltered(1400, 500)).toBe(true);
      expect(terrain.isWater(1400, 500)).toBe(false);
      // (a little off its floor, a hop: still its own, the other one 88 px away)
      terrain.attend(30);
      expect(terrain.heightAt(1400, 500)).toBe(12);
      terrain.attend(80);
      expect(terrain.heightAt(1400, 500)).toBe(100);
    });

    it("keeps each kart on its floor all the way through the crossing", () => {
      const terrain = crossing();
      // (the low tunnel driven south from its portal, its height told each step as
      // the hub does: never lifted to the high floor)
      let h = 12;
      for (let y = 80; y <= 920; y += 4) {
        terrain.follow(1400, y, h, false);
        h = terrain.heightAt(1400, y);
        if (y >= 100 && y <= 900) {
          expect(h).toBe(12);
        }
      }
      // (...and the high one driven east: never dropped to the low floor)
      h = 100;
      for (let x = 980; x <= 1820; x += 4) {
        terrain.follow(x, 500, h, false);
        h = terrain.heightAt(x, 500);
        expect(h).toBe(100);
      }
    });

    it("reads the ground at another height (an object's), the kart's left attended", () => {
      const terrain = crossing();
      terrain.attend(100);
      expect(terrain.at(12, () => terrain.heightAt(1400, 500))).toBe(12);
      expect(terrain.at(12, () => terrain.ground(1400, 540))).toBe(1);
      expect(terrain.heightAt(1400, 500)).toBe(100);
    });

    it("away from the crossing a band has one floor, whatever the height", () => {
      const terrain = crossing();
      terrain.attend(12);
      expect(terrain.heightAt(1200, 500)).toBe(100);
      terrain.attend(100);
      expect(terrain.heightAt(1400, 300)).toBe(12);
      // (no height told: the first tunnel's)
      terrain.attend(Number.NaN);
      expect(terrain.heightAt(1400, 500)).toBe(100);
    });

    it("puts a kart down on the tunnel it faces along (a respawn on the line)", () => {
      const terrain = crossing();
      // (heading east, (sin, cos) of 90: along the high tunnel)
      terrain.attendAlong(1400, 500, 90);
      expect(terrain.heightAt(1400, 500)).toBe(100);
      terrain.attendAlong(1400, 500, 270);
      expect(terrain.heightAt(1400, 500)).toBe(100);
      // (heading south or north: along the low one)
      terrain.attendAlong(1400, 500, 0);
      expect(terrain.heightAt(1400, 500)).toBe(12);
      terrain.attendAlong(1410, 510, 172);
      expect(terrain.heightAt(1410, 510)).toBe(12);
      // (out of every band: the island's ground there)
      terrain.attendAlong(1400, 500, 0);
      terrain.attendAlong(900, 700, 0);
      expect(terrain.heightAt(1400, 500)).toBe(100);
    });

    it("knows its bands and their mouths: no place to come back to after a fall", () => {
      const terrain = crossing();
      expect(terrain.openNear(1400, 500, 60)).toBe(true);
      expect(terrain.openNear(1200, 520, 60)).toBe(true);
      // (out of a portal: within the reach only; beside the band: not)
      expect(terrain.openNear(960, 500, 60)).toBe(true);
      expect(terrain.openNear(930, 500, 60)).toBe(false);
      expect(terrain.openNear(1200, 560, 60)).toBe(false);
      // (a tunnel entered by a portal, a mountain's: the ground at both its ends)
      const closed = new TunnelTerrain(fakeIsland());
      expect(closed.openNear(1400, 500, 60)).toBe(false);
    });

    it("stands each tube's props on its own floor at the crossing", () => {
      const tunnels = [HIGH, LOW];
      // (on the high tube's axis, in the low one's band, and the other way round)
      expect(tunnelFloorAt(tunnels, 1424, 500)).toBe(100);
      expect(tunnelFloorAt(tunnels, 1400, 476)).toBe(12);
      expect(tunnelFloorAt([LOW, HIGH], 1424, 500)).toBe(100);
      expect(tunnelFloorAt(tunnels, 1200, 500)).toBe(100);
      expect(tunnelFloorAt(tunnels, 1400, 200)).toBe(12);
    });
  });

  it("stands the tunnel's props on its floor, the others on the ground", () => {
    const island = fakeIsland();
    const prop = (type: number, x: number): IslandProp => ({
      type,
      x,
      y: 500,
      scale: 1,
      rotation: 0,
    });
    expect(propGround(island, prop(2, 1400))).toBe(100);
    expect(propGround(island, prop(1, 1000))).toBe(100);
    expect(propGround(island, prop(0, 1400))).toBe(400);
    expect(tunnelFloorAt([TUNNEL], 1400, 700)).toBeNaN();
  });
});

describe("hub tunnels: the models", () => {
  it("builds the portal and the tube's section", () => {
    for (const type of ["tunnel", "tunnelsection"]) {
      const geometry = propModel(type);
      expect(geometry?.getAttribute("position").count, type).toBeGreaterThan(0);
    }
  });

  it("leans a climbing tunnel's portals and sections with its grade", () => {
    // (gorge_back.py slope_hue: the variant under 32, the grade over it, no lift)
    const hue = (8 | 16) + 32 * (64 + 14 + 128 * 32);
    for (const type of ["tunnel", "tunnelsection"]) {
      expect(propVariant(hue, SLOPED_PROPS[type] ?? 0), type).toBe(24);
      expect(propSlope(hue, SLOPED_PROPS[type] ?? 0), type).toEqual([0.14, 0]);
      // (the level tunnels' hue: no lean)
      expect(propSlope(24, SLOPED_PROPS[type] ?? 0), type).toEqual([0, 0]);
    }
  });

  it("leaves the tube's lane clear: nothing over its floor below the vault", () => {
    const position = propModel("tunnelsection")?.getAttribute("position");
    expect(position).toBeTruthy();
    for (let i = 0; i < (position?.count ?? 0); i++) {
      const x = position?.getX(i) ?? 0;
      const z = position?.getZ(i) ?? 0;
      // (the lane: within 20 of the axis, the kart's camera ~8 high)
      if (Math.abs(x) < 20) {
        expect(z <= 0.1 || z >= 25, `${x}, ${z}`).toBe(true);
      }
    }
  });
});

/**
 * A mine (tools/hub/gorge_mine.py): a trunk east from its mouth at x 1000 (floor 100,
 * the bank there), a branch north from x 1200 (the trunk's lane half 26), a room at
 * its end; the rock over it at 220 (a tier driven over), the bank at 100 west of 1000
 */
const GALLERIES: IslandTunnel[] = [
  {
    a: [1000, 500, 100],
    b: [1400, 500, 100],
    half: 26,
    width: 40,
    open: true,
    roof: 40,
    shut: [false, true],
  },
  {
    a: [1200, 500, 100],
    b: [1200, 400, 100],
    half: 26,
    width: 40,
    open: true,
    roof: 40,
    shut: [true, true],
  },
  {
    a: [1200, 405, 100],
    b: [1200, 340, 100],
    half: 40,
    width: 72,
    open: true,
    roof: 40,
    shut: [true, true],
  },
];

function mineIsland(): Island {
  const rock = (x: number) => (x > 1000 ? 220 : 100);
  return {
    ledges: false,
    grip: 0.8,
    info: {
      tunnels: GALLERIES,
      propTypes: ["pine", "gorgemine"],
      roadGround: 1,
    },
    heightAt: (x: number) => rock(x),
    groundHeight: (x: number) => rock(x),
    ground: () => 0.7,
    isWater: () => false,
    gripAt: () => 1,
    wadeAt: () => 0,
  } as unknown as Island;
}

describe("hub tunnels: a mine's galleries under driven rock", () => {
  it("drives a kart at their floor in them, one on the rock over them on the rock", () => {
    const terrain = new TunnelTerrain(mineIsland());
    terrain.attend(100);
    expect(terrain.heightAt(1100, 500)).toBe(100);
    expect(terrain.ground(1100, 500)).toBe(1);
    expect(terrain.sheltered(1100, 500)).toBe(true);
    // (on the tier over the trunk, the branch, the room)
    terrain.attend(220);
    for (const [x, y] of [
      [1100, 500],
      [1200, 450],
      [1200, 370],
    ]) {
      expect(terrain.heightAt(x, y), `${x}, ${y}`).toBe(220);
      expect(terrain.ground(x, y), `${x}, ${y}`).toBe(0.7);
    }
    // (a kart on the rock never enters them)
    terrain.follow(1100, 500, 220, false);
    expect(terrain.inside).toBe(-1);
  });

  it("walls a gallery's sides but where a branch or a room opens off it", () => {
    const terrain = new TunnelTerrain(mineIsland());
    terrain.attend(100);
    // (the trunk's north wall, its gap on the branch's lane)
    expect(terrain.ground(1100, 470)).toBe(0);
    expect(terrain.ground(1200, 470)).toBe(1);
    expect(terrain.ground(1200, 440)).toBe(1);
    expect(terrain.ground(1240, 470)).toBe(0);
    // (the branch's walls, the room wider than it)
    expect(terrain.ground(1235, 440)).toBe(0);
    expect(terrain.ground(1235, 380)).toBe(1);
    expect(terrain.heightAt(1235, 440)).toBe(100);
    // (the shut ends: the trunk's far end, the room's back)
    expect(terrain.ground(1400, 500)).toBe(1);
    expect(terrain.ground(1405, 500)).toBe(0);
    expect(terrain.ground(1200, 335)).toBe(0);
    // (the camera behind a kart at a shut end: still the floor)
    expect(terrain.heightAt(1410, 500)).toBe(100);
  });

  it("opens its mouth onto the island's bank", () => {
    const terrain = new TunnelTerrain(mineIsland());
    terrain.attend(100);
    expect(terrain.ground(990, 500)).toBe(0.7);
    expect(terrain.heightAt(990, 500)).toBe(100);
    expect(terrain.ground(1005, 530)).toBe(0);
  });

  it("is no passage through a rock in the water, no respawn's floor", () => {
    const terrain = new TunnelTerrain(mineIsland());
    expect(terrain.openNear(1100, 500, 60)).toBe(false);
    expect(terrain.passageAxis(1100, 500, 240, 40)).toBeNull();
    terrain.attendAlong(1100, 500, 90);
    expect(terrain.heightAt(1100, 500)).toBe(220);
  });

  it("stands its pieces on their floor", () => {
    const prop: IslandProp = {
      type: 1,
      x: 1200,
      y: 370,
      scale: 1,
      rotation: 0,
    };
    expect(propGround(mineIsland(), prop)).toBe(100);
  });
});

describe("hub tunnels: a locked gallery (the prelude's door)", () => {
  it("walls its lane while its lock is on, drives it once open", () => {
    const locked: IslandTunnel[] = [{ ...GALLERIES[0], lock: "prelude" }];
    const island = mineIsland();
    island.info.tunnels = locked;
    const terrain = new TunnelTerrain(island);
    terrain.attend(100);
    expect(terrain.ground(1100, 500)).toBe(1);
    terrain.locks = new Set(["prelude"]);
    // (its lane a wall; out of its mouth, the bank still driven)
    expect(terrain.ground(1100, 500)).toBe(0);
    expect(terrain.ground(980, 500)).toBe(0.7);
    terrain.locks = new Set();
    expect(terrain.ground(1100, 500)).toBe(1);
  });
});

/**
 * The prelude's tunnel: galleries end to end along y (a level one, then one going
 * down), under a cliff whose face rises 12 px before the first portal (y 1000)
 */
const CHAINED: IslandTunnel[] = [
  {
    a: [500, 1000, 16],
    b: [500, 936, 16],
    half: 30,
    width: 48,
    open: true,
    roof: 40,
    shut: [false, true],
  },
  {
    a: [500, 936, 16],
    b: [500, 292, -56],
    half: 30,
    width: 48,
    open: true,
    roof: 40,
    shut: [true, true],
  },
];

function cliffIsland(): Island {
  const cliff = (y: number) =>
    y >= 1012 ? 16 : y <= 996 ? 240 : 16 + ((1012 - y) / 16) * 224;
  return {
    ledges: false,
    grip: 0.8,
    info: { tunnels: CHAINED, propTypes: ["pine"], roadGround: 1 },
    heightAt: (_x: number, y: number) => cliff(y),
    groundHeight: (_x: number, y: number) => cliff(y),
    ground: () => 0.7,
    isWater: () => false,
    gripAt: () => 1,
    wadeAt: () => 0,
  } as unknown as Island;
}

describe("hub tunnels: the prelude's tunnel through a cliff", () => {
  it("shelters the tube of the next gallery on the apron of the first, on its floor", () => {
    const terrain = new TunnelTerrain(cliffIsland());
    terrain.attend(16);
    // (in the second one, 10 px in: the first one's apron over it, same floor)
    expect(terrain.sheltered(500, 926)).toBe(true);
    expect(terrain.sheltered(500, 990)).toBe(true);
    // (out of the first portal: the cuvette, open to the sky)
    expect(terrain.sheltered(500, 1010)).toBe(false);
  });

  it("follows the next gallery's floor past a shut end: no step where the slope changes", () => {
    const terrain = new TunnelTerrain(cliffIsland());
    // (the kart still at the first one's level, 16 px into the second, going down)
    terrain.attend(16);
    const down = 16 - (72 * 16) / 644;
    expect(terrain.heightAt(500, 920)).toBeCloseTo(down, 1);
    // (the floor along the axis: no jump from one point to the next)
    let last = terrain.heightAt(500, 1000);
    for (let y = 999; y > 300; y--) {
      terrain.attend(last);
      const h = terrain.heightAt(500, y);
      expect(Math.abs(h - last)).toBeLessThan(0.2);
      last = h;
    }
  });

  it("pulls the chase camera out of the cliff's face into the tube, no further", () => {
    const island = cliffIsland();
    const terrain = new TunnelTerrain(island);
    terrain.attend(16);
    const inTube = (x: number, y: number) => terrain.sheltered(x, y);
    const groundAt = (x: number, y: number) => island.heightAt(x, y);
    // (the kart 2 px in, the camera 10 px behind it at 24 px: in the face)
    const pull = mouthPull(inTube, groundAt, 500, 998, 500, 1008, 24, 1);
    expect(pull).toBeGreaterThan(7);
    expect(pull).toBeLessThanOrEqual(8);
    // (the kart still on the portal, under the face: a step past it, into the tube)
    const past = mouthPull(inTube, groundAt, 500, 1000.5, 500, 1010.5, 24, 1);
    expect(past).toBeGreaterThan(10);
    expect(past).toBeLessThan(12);
    // (the camera in clear air, or already in the tube: nothing)
    expect(mouthPull(inTube, groundAt, 500, 1010, 500, 1020, 24, 1)).toBe(0);
    expect(mouthPull(inTube, groundAt, 500, 950, 500, 960, 24, 1)).toBe(0);
  });
});
