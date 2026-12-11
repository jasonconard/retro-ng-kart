import { TestBed } from "@angular/core/testing";
import { RacerService } from "./racer.service";
import { CircuitService } from "./circuit.service";
import { Circuit } from "../models/circuit";
import {
  DRIFT_BLUE_TIME,
  DRIFT_RED_TIME,
  DriftFire,
  FALL_DROP_HEIGHT,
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

  describe("ledges", () => {
    it("drives off a cliff but never up it", () => {
      circuitService.currentCircuit = { ledges: true } as Circuit;
      // A mesa 20 high for y < 0, its cliff 2 px wide
      vi.spyOn(circuitService, "heightAt").mockImplementation(
        (_x: number, y: number) => Math.min(20, Math.max(0, -y * 10))
      );
      const kart = racer(3);
      kart.x = 10;
      kart.y = 3;
      kart.h = 0;
      // Up the cliff: stopped, even slowly; along the foot: free
      expect(service.isLedge(kart, 10, -1)).toBe(true);
      expect(service.isLedge(kart, 10, 0.5)).toBe(false);
      kart.y = 0.2;
      expect(service.isLedge(kart, 10, -0.1)).toBe(true);
      expect(service.isLedge(kart, 14, 0.2)).toBe(false);
      // From the top: off the edge
      kart.y = -3;
      kart.h = 20;
      expect(service.isLedge(kart, 10, 1)).toBe(false);
      // In the air, into the cliff's face
      kart.y = 1;
      kart.h = 5;
      kart.airborne = true;
      expect(service.isLedge(kart, 10, -1)).toBe(true);
    });

    it("stops a kart climbing a steep bank, not one going down it (banks)", () => {
      circuitService.currentCircuit = { banks: true } as Circuit;
      // (a bank rising 1.3 px per px toward -y)
      vi.spyOn(circuitService, "heightAt").mockImplementation(
        (_x: number, y: number) => -1.3 * y
      );
      const kart = racer(3);
      kart.x = 10;
      kart.y = 3;
      expect(service.isLedge(kart, 10, 1)).toBe(true);
      expect(service.isLedge(kart, 10, 5)).toBe(false);
      expect(service.isLedge(kart, 12, 3)).toBe(false);
    });

    it("is off on the other circuits", () => {
      circuitService.currentCircuit = {} as Circuit;
      vi.spyOn(circuitService, "heightAt").mockImplementation(
        (_x: number, y: number) => -y * 10
      );
      const kart = racer(3);
      kart.x = 10;
      kart.y = 3;
      expect(service.isLedge(kart, 10, -1)).toBe(false);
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
      expect(service.getSlopeFactor(kart)).toBeLessThan(1);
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
