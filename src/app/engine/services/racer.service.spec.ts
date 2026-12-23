import { SWELL_DIR, seaWaveDrop } from "../hub/hub-water";
import { FLOAT_SUNK } from "../hub/progression/amphibious";
import { TestBed } from "@angular/core/testing";
import {
  DROWN_SHARE,
  JUMP_SUNK_MAX,
  RacerService,
  SLOPE_FREE,
  SLOPE_PULL,
  WALL_SLOPE,
} from "./racer.service";
import { CircuitService } from "./circuit.service";
import { Circuit } from "../models/circuit";
import {
  DRIFT_BLUE_TIME,
  DRIFT_RED_TIME,
  DriftFire,
  FALL_DROP_HEIGHT,
  MoveAction,
  FALL_SINK_TIME,
  Racer,
  RacerStatus,
} from "../models/racer";
import { Driver } from "../models/driver";
import { AudioService } from "./audio.service";

function racer(traction: number): Racer {
  return new Racer({
    driver: { stats: { traction } } as Driver,
    rotation: 0,
  });
}

describe("RacerService", () => {
  let service: RacerService;
  let circuitService: CircuitService;

  beforeEach(() => {
    // (no Web Audio in the tests)
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: {} }],
    });
    service = TestBed.inject(RacerService);
    circuitService = TestBed.inject(CircuitService);
  });

  describe("grip", () => {
    it("is full on a dry ground", () => {
      circuitService.currentCircuit = {} as Circuit;
      expect(service.getGrip(racer(1))).toBe(1);
    });

    it("is lower in the rain, better with more traction", () => {
      circuitService.currentCircuit = {
        weather: { type: "rain", density: 1, grip: 0.35 },
      } as Circuit;
      const low = service.getGrip(racer(1));
      const high = service.getGrip(racer(6));
      expect(low).toBeLessThan(high);
      expect(high).toBeLessThan(1);
    });

    it("is lower on the circuit's slippery grounds (gripMap: ice)", () => {
      circuitService.currentCircuit = {
        width: 2,
        height: 1,
        gripMap: true,
        gripGrounds: new Uint8Array([255, 64]),
      } as Circuit;
      const kart = racer(1);
      kart.x = 0;
      kart.y = 0;
      expect(service.getGrip(kart)).toBe(1);
      kart.x = 1;
      expect(service.getGrip(kart)).toBeLessThan(0.3);
    });

    it("is lower on the island's ice (the terrain's own grip), times the weather's", () => {
      service.terrain = {
        ground: () => 1,
        isWater: () => false,
        heightAt: () => 0,
        grip: 1,
        gripAt: (x: number) => (x > 0 ? 0.28 : 1),
      };
      const kart = racer(1);
      expect(service.getGrip(kart)).toBe(1);
      kart.x = 1;
      expect(service.getGrip(kart)).toBeLessThan(0.3);
      service.terrain = null;
    });
  });

  describe("water", () => {
    const pond = (depth: number) => {
      service.terrain = {
        ground: () => 1,
        isWater: () => depth > 1.5,
        heightAt: () => 0,
        waterDepth: () => depth,
      };
      const kart = racer(3);
      kart.x = 5;
      kart.y = 5;
      return kart;
    };
    const ticks = (kart: ReturnType<typeof racer>, n: number) => {
      let drowned = false;
      for (let i = 0; i < n && !drowned; i++) {
        drowned = service.sink(kart);
      }
      return drowned;
    };

    it("wades the shallows, drowns once the deep water closes over it", () => {
      const shallow = pond(1);
      expect(ticks(shallow, 600)).toBe(false);
      expect(shallow.sunk).toBeCloseTo(1);
      const deep = pond(2);
      expect(ticks(deep, 10)).toBe(false);
      expect(ticks(deep, 600)).toBe(true);
      expect(deep.sunk).toBeGreaterThanOrEqual(DROWN_SHARE);
      service.terrain = null;
    });

    it("floats on the deep water with the amphibious ability, never drowns", () => {
      const kart = pond(2);
      kart.floats = true;
      expect(ticks(kart, 900)).toBe(false);
      expect(kart.sunk).toBeCloseTo(FLOAT_SUNK);
      expect(service.afloat(kart)).toBe(true);
      expect(service.getGrip(kart)).toBeLessThan(1);
      kart.floats = false;
      expect(service.afloat(kart)).toBe(false);
      expect(ticks(kart, 900)).toBe(true);
      service.terrain = null;
    });

    it("sinks slower going fast, comes up out of it", () => {
      const slow = pond(2);
      const fast = pond(2);
      fast.accelerationLevel = 200;
      ticks(slow, 30);
      ticks(fast, 30);
      expect(fast.sunk).toBeLessThan(slow.sunk / 2);
      // (back in the shallows: up to their depth)
      service.terrain.waterDepth = () => 0.3;
      ticks(slow, 60);
      expect(slow.sunk).toBeCloseTo(0.3);
      service.terrain = null;
    });
  });

  describe("hopping in the water", () => {
    const deepWater = () => {
      service.terrain = {
        ground: () => 1,
        isWater: () => true,
        heightAt: () => 0,
        waterDepth: () => 2,
      };
      const kart = racer(3);
      kart.x = 5;
      kart.y = 5;
      kart.canJump = true;
      return kart;
    };

    afterEach(() => {
      service.terrain = null;
    });

    it("hops out of the water barely in it, not once sunk past the threshold", () => {
      const kart = deepWater();
      kart.sunk = 0.3;
      service.jump(kart);
      expect(kart.jumpStart).toBeGreaterThanOrEqual(0);
      const deep = deepWater();
      deep.sunk = JUMP_SUNK_MAX + 0.05;
      service.jump(deep);
      expect(deep.jumpStart).toBe(-1);
      expect(deep.status).not.toBe(RacerStatus.jumping);
      // (past the shallows' deepest level: its wheels off the bed)
      expect(JUMP_SUNK_MAX).toBeGreaterThanOrEqual(1);
      expect(JUMP_SUNK_MAX).toBeLessThan(DROWN_SHARE);
    });

    it("doesn't come up out of the water hopping: no hopping on forever", () => {
      const kart = deepWater();
      kart.sunk = 0.8;
      kart.jumpStart = performance.now();
      for (let i = 0; i < 60; i++) {
        service.sink(kart);
      }
      expect(kart.sunk).toBeCloseTo(0.8);
      // (hopping again as soon as it lands: drowned in the end all the same, no hop
      // left once past the threshold)
      kart.jumpStart = -1;
      let drowned = false;
      let lastHop = 0;
      for (let i = 0; i < 2000 && !drowned; i++) {
        drowned = service.sink(kart);
        service.jump(kart);
        if (kart.jumpStart >= 0) {
          lastHop = kart.sunk;
          for (let k = 0; k < 40; k++) {
            service.sink(kart);
          }
          kart.jumpStart = -1;
          kart.status = RacerStatus.normal;
          kart.canJump = true;
        }
      }
      expect(drowned).toBe(true);
      expect(lastHop).toBeLessThanOrEqual(JUMP_SUNK_MAX);
    });
  });

  describe("riding the waves", () => {
    /** A minute at its speed afloat across the sea's swell at a wind's strength: its flights' lengths */
    const cross = (wind: number, heading: number): number[] => {
      service.terrain = {
        ground: () => 1,
        heightAt: () => 0,
        gripAt: () => 1,
        isWater: () => true,
        waterDepth: () => 2,
      };
      let time = 0;
      service.ride = (x, y) =>
        -seaWaveDrop(x, y, 400, time, SWELL_DIR[0], SWELL_DIR[1], wind);
      const kart = racer(3);
      kart.floats = true;
      kart.x = 0;
      kart.y = 0;
      kart.h = Number.NaN;
      const flights: number[] = [];
      for (let k = 0; k < 3600; k++) {
        time += 1 / 60;
        kart.x += Math.cos(heading) * 1.2;
        kart.y += Math.sin(heading) * 1.2;
        // (its first second aside: set down still on the side of a wave)
        if (service.updateHeight(kart) === "landing" && k > 60) {
          flights.push(kart.airTicks);
        }
      }
      return flights;
    };
    /** Straight into the swell (map: its y the world's, turned over) */
    const FACING = Math.atan2(SWELL_DIR[1], -SWELL_DIR[0]);

    afterEach(() => {
      service.terrain = null;
      service.ride = null;
    });

    it("stays on a calm sea", () => {
      expect(cross(0.2, FACING)).toEqual([]);
    });

    it("is thrown up by a storm's crests, facing them", () => {
      const flights = cross(1.6, FACING);
      expect(flights.length).toBeGreaterThan(5);
      expect(Math.max(...flights)).toBeGreaterThan(20);
      expect(Math.max(...flights)).toBeLessThan(150);
    });
  });

  describe("standing on a prop", () => {
    it("lands on a low wall's top, falls off its edge", () => {
      const wall = (x: number) => x >= 10 && x <= 12;
      service.terrain = {
        ground: (x: number) => (wall(x) ? 0 : 1),
        isWater: () => false,
        heightAt: () => 0,
        solidTop: (x: number) => (wall(x) ? 5 : -Infinity),
      };
      const kart = racer(3);
      kart.x = 11;
      kart.y = 0;
      kart.h = 7;
      kart.airborne = true;
      kart.vz = -3;
      expect(service.updateHeight(kart)).toBe("landing");
      expect(kart.h).toBe(5);
      // (driving along it: on it)
      expect(service.updateHeight(kart)).toBeNull();
      expect(kart.h).toBe(5);
      // (off its edge: down)
      kart.x = 14;
      service.updateHeight(kart);
      expect(kart.h).toBeLessThan(5);
      service.terrain = null;
    });
  });

  describe("jumping over a prop", () => {
    it("clears a prop lower than the kart in the air, not on the ground", () => {
      // (a low wall at x 10..12, 5 px high, on flat ground; the island's terrain)
      const wall = (x: number) => x >= 10 && x <= 12;
      service.terrain = {
        ground: (x: number) => (wall(x) ? 0 : 1),
        isWater: () => false,
        heightAt: () => 0,
        passOver: (x: number, _y: number, h: number) =>
          wall(x) && (h === Infinity || h > 5),
      };
      const kart = racer(3);
      kart.x = 8;
      kart.y = 0;
      kart.h = 0;
      expect(service.blocked(kart, 10, 0)).toBe(true);
      kart.airborne = true;
      kart.h = 3;
      expect(service.blocked(kart, 10, 0)).toBe(true);
      kart.h = 8;
      expect(service.blocked(kart, 10, 0)).toBe(false);
      // (landed in it: drives out of it)
      kart.airborne = false;
      kart.h = 0;
      kart.x = 11;
      expect(service.blocked(kart, 13, 0)).toBe(false);
      service.terrain.groundUnderProps = () => 1;
      kart.accelerationLevel = 50;
      service.move(kart, MoveAction.go_forward);
      expect(kart.ground).toBe(1);
      service.terrain = null;
    });
  });

  describe("cliffs", () => {
    it("drives off a cliff but never up it, on any circuit", () => {
      circuitService.currentCircuit = {} as Circuit;
      // A mesa 20 high for y < 0, its cliff 2 px wide (84°)
      vi.spyOn(circuitService, "heightAt").mockImplementation(
        (_x: number, y: number) => Math.min(20, Math.max(0, -y * 10))
      );
      const kart = racer(3);
      kart.x = 10;
      kart.y = 3;
      kart.h = 0;
      // Up the cliff: stopped, even slowly; along the foot: free
      expect(service.isCliff(kart, 10, -1)).toBe(true);
      expect(service.isCliff(kart, 10, 0.5)).toBe(false);
      kart.y = 0.2;
      expect(service.isCliff(kart, 10, -0.1)).toBe(true);
      expect(service.isCliff(kart, 14, 0.2)).toBe(false);
      // From the top: off the edge
      kart.y = -3;
      kart.h = 20;
      expect(service.isCliff(kart, 10, 1)).toBe(false);
      // In the air, into the cliff's face
      kart.y = 1;
      kart.h = 5;
      kart.airborne = true;
      expect(service.isCliff(kart, 10, -1)).toBe(true);
    });

    it("lets a kart up a slope under WALL_SLOPE, however steep", () => {
      circuitService.currentCircuit = {} as Circuit;
      const slope = { grade: Math.tan((65 * Math.PI) / 180) };
      vi.spyOn(circuitService, "heightAt").mockImplementation(
        (_x: number, y: number) => -slope.grade * y
      );
      const kart = racer(3);
      kart.x = 10;
      kart.y = 3;
      expect(service.isCliff(kart, 10, 1)).toBe(false);
      slope.grade = Math.tan(((WALL_SLOPE + 3) * Math.PI) / 180);
      expect(service.isCliff(kart, 10, 1)).toBe(true);
      // (down it, along it: free)
      expect(service.isCliff(kart, 10, 5)).toBe(false);
      expect(service.isCliff(kart, 12, 3)).toBe(false);
      // (at a slant up it, nearly along it: still a wall; along its foot: free)
      const slant = (deg: number) => {
        const r = (deg * Math.PI) / 180;
        return service.isCliff(kart, 10 + 2 * Math.sin(r), 3 - 2 * Math.cos(r));
      };
      expect(slant(60)).toBe(true);
      expect(slant(75)).toBe(true);
      expect(slant(90)).toBe(false);
      // In the air, onto a gentle slope: it lands on it
      slope.grade = 0.5;
      kart.airborne = true;
      kart.h = 0;
      expect(service.isCliff(kart, 10, 1)).toBe(false);
    });
  });

  describe("slanting up a slope", () => {
    // (the ground rising `grade` px per px toward +y; the kart facing +x: across it)
    const across = (grade: number) => {
      vi.spyOn(circuitService, "heightAt").mockImplementation(
        (_x: number, y: number) => y * grade
      );
      vi.spyOn(circuitService, "getGroundValue").mockReturnValue(1);
      circuitService.currentCircuit = {} as Circuit;
      const kart = racer(3);
      kart.x = 50;
      kart.y = 50;
      kart.rotation = 90;
      service.slopeSlide(kart);
      return kart;
    };

    it("slides a kart across a steep slope down it, not on a gentle one", () => {
      expect(across(0.2).y).toBe(50);
      const steep = across(1);
      expect(steep.y).toBeLessThan(50);
      expect(steep.x).toBeCloseTo(50);
      expect(50 - across(1.5).y).toBeGreaterThan(50 - steep.y);
    });

    it("slows a kart going up at a slant as much as straight up", () => {
      vi.spyOn(circuitService, "heightAt").mockImplementation(
        (_x: number, y: number) => y * 1
      );
      const kart = racer(3);
      kart.x = 50;
      kart.y = 50;
      kart.speed = 2;
      kart.angle = 0;
      const straight = service.getSlopeFactor(kart);
      kart.angle = (80 * Math.PI) / 180;
      expect(service.getSlopeFactor(kart)).toBeCloseTo(straight);
    });
  });

  describe("climbing", () => {
    // (heading +y: rotation 0; the ground rising `grade` px per px toward +y)
    const climb = (grade: number, level: number) => {
      vi.spyOn(circuitService, "heightAt").mockImplementation(
        (_x: number, y: number) => y * grade
      );
      const kart = racer(3);
      kart.x = 50;
      kart.y = 50;
      kart.rotation = 0;
      return service.slopePull(kart, level);
    };

    it("pulls a kart back the more, the steeper the slope", () => {
      expect(climb(0, 100)).toBe(100);
      // (a gentle slope: only its top speed lower, getSlopeFactor)
      expect(climb(0.2, 100)).toBe(100);
      const steep = 100 - climb(0.7, 100);
      const steeper = 100 - climb(1.2, 100);
      expect(steep).toBeGreaterThan(0);
      expect(steeper).toBeGreaterThan(steep * 2);
      expect(steeper).toBeCloseTo(SLOPE_PULL * (1.2 - SLOPE_FREE));
      // (downhill: no pull, the slope factor speeds it up)
      expect(climb(-1, 100)).toBe(100);
    });

    it("holds a kart stopped on a gentle slope, rolls it down a steep one", () => {
      expect(climb(0.3, 0)).toBe(0);
      expect(climb(0.8, 0)).toBeLessThan(0);
      // (reversing up a slope: pulled back down it too)
      expect(climb(-0.8, -10)).toBeGreaterThan(-10);
    });

    it("hopping up a slope gains no more than driving up it (a hop is only drawn)", () => {
      vi.spyOn(circuitService, "heightAt").mockImplementation(
        (_x: number, y: number) => y * 1.2
      );
      vi.spyOn(circuitService, "getGroundValue").mockReturnValue(1);
      circuitService.currentCircuit = {} as Circuit;
      const kart = racer(3);
      kart.x = 50;
      kart.y = 50;
      kart.rotation = 0;
      kart.speed = 2;
      kart.angle = 0;
      const pull = service.slopePull(kart, 100);
      const factor = service.getSlopeFactor(kart);
      kart.jumpStart = performance.now();
      expect(service.slopePull(kart, 100)).toBe(pull);
      expect(pull).toBeLessThan(100);
      expect(service.getSlopeFactor(kart)).toBe(factor);
      expect(factor).toBeLessThan(1);
      // (across it: slid down it, hopping or not)
      kart.rotation = 90;
      service.slopeSlide(kart);
      expect(kart.y).toBeLessThan(50);
    });
  });

  describe("slopes", () => {
    it("slows down uphill, speeds up downhill, nothing on flat ground", () => {
      const kart = racer(3);
      kart.x = 50;
      kart.y = 50;
      kart.speed = 2;
      // Heading +y (rotation 0): (sin 0, cos 0)
      kart.angle = 0;

      const heights = { slope: 0 };
      vi.spyOn(circuitService, "heightAt").mockImplementation(
        (_x: number, y: number) => y * heights.slope
      );

      expect(service.getSlopeFactor(kart)).toBe(1);
      heights.slope = 0.25;
      expect(service.getSlopeFactor(kart)).toBeLessThan(0.9);
      heights.slope = 1;
      expect(service.getSlopeFactor(kart)).toBeLessThan(0.5);
      heights.slope = -0.25;
      expect(service.getSlopeFactor(kart)).toBeGreaterThan(1);

      // Backing up the same slope: downhill
      kart.speed = -1;
      heights.slope = 0.25;
      expect(service.getSlopeFactor(kart)).toBeGreaterThan(1);
    });
  });

  describe("fall view", () => {
    it("sinks, hides, then drops the fished out kart back", () => {
      const kart = racer(3);
      expect(service.getFallView(kart, 0, 2000)).toEqual({
        z: 0,
        visible: true,
      });

      kart.fallStart = 1000;
      const sinking = service.getFallView(
        kart,
        1000 + FALL_SINK_TIME / 2,
        2000
      );
      expect(sinking.z).toBeLessThan(0);
      expect(sinking.visible).toBe(true);

      expect(service.getFallView(kart, 1000 + 1000, 2000).visible).toBe(false);

      kart.respawned = true;
      const dropping = service.getFallView(kart, 1000 + 1500, 2000);
      expect(dropping.visible).toBe(true);
      expect(dropping.z).toBeGreaterThan(0);
      expect(dropping.z).toBeLessThanOrEqual(FALL_DROP_HEIGHT);
    });
  });

  describe("drift", () => {
    it("charges the mini-turbo by drifting long", () => {
      const kart = new Racer({
        driver: { stats: { traction: 3, handling: 3 } } as Driver,
        rotation: 0,
        status: RacerStatus.drifting,
        driftingTime: 1000,
      });
      expect(service.getDriftingFire(kart, 1000 + DRIFT_BLUE_TIME / 2)).toBe(
        DriftFire.none
      );
      expect(service.getDriftingFire(kart, 1001 + DRIFT_BLUE_TIME)).toBe(
        DriftFire.blue
      );
      expect(service.getDriftingFire(kart, 1001 + DRIFT_RED_TIME)).toBe(
        DriftFire.red
      );
    });
  });

  describe("height", () => {
    /** A kart going +x at `speed` px per tick over a ground profile */
    function fly(profile: (x: number) => number, speed: number, ticks: number) {
      vi.spyOn(circuitService, "heightAt").mockImplementation((x: number) =>
        profile(x)
      );
      const kart = racer(3);
      kart.x = 0;
      kart.y = 0;
      const events: string[] = [];
      let maxAir = 0;
      for (let i = 0; i < ticks; i++) {
        kart.x += speed;
        const event = service.updateHeight(kart);
        if (event) {
          events.push(`${event}@${Math.round(kart.x)}`);
        }
        maxAir = Math.max(maxAir, kart.h - profile(kart.x));
      }
      return { kart, events, maxAir };
    }

    it("sticks to a flat ground and to gentle slopes", () => {
      expect(fly(() => 0, 1.4, 60).events).toEqual([]);
      expect(fly((x) => -x * 0.02, 1.4, 60).events).toEqual([]);
      // A slope that just ends: no take-off
      expect(fly((x) => Math.min(x, 20) * 0.2, 1.4, 60).events).toEqual([]);
    });

    it("takes off at the top of a ramp, higher when faster", () => {
      // Up 5 over 22, then down 5 over 5
      const ramp = (x: number) =>
        x < 22 ? (x / 22) * 5 : Math.max(0, 5 - (x - 22));
      const slow = fly(ramp, 0.7, 120);
      const fast = fly(ramp, 1.4, 120);
      expect(fast.events[0]).toMatch(/^takeOff@2[2-4]$/);
      expect(fast.events[1]).toMatch(/^landing/);
      expect(fast.maxAir).toBeGreaterThan(slow.maxAir);
    });

    it("lands on a long slope going down and follows it (no hopping)", () => {
      // Flat, then down a 30% slope: one jump off its top, then on the ground
      const slope = (x: number) => (x < 20 ? 0 : -(x - 20) * 0.3);
      const { events, kart } = fly(slope, 2, 150);
      expect(events.filter((e) => e.startsWith("takeOff"))).toHaveLength(1);
      expect(kart.airborne).toBe(false);
    });

    it("flies on over a drop (a bank) before landing lower", () => {
      const bank = (x: number) => (x < 20 ? 0 : -4);
      const { events, kart } = fly(bank, 1.4, 60);
      expect(events[0]).toMatch(/^takeOff@2[01]$/);
      const landing = Number(events[1].split("@")[1]);
      // Carried on some way past the edge
      expect(landing).toBeGreaterThan(30);
      expect(kart.airborne).toBe(false);
      expect(kart.h).toBe(-4);
    });
  });
});
