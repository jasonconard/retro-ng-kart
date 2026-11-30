import { TestBed } from "@angular/core/testing";
import { RacerService } from "./racer.service";
import { CircuitService } from "./circuit.service";
import { Circuit } from "../models/circuit";
import { FALL_DROP_HEIGHT, FALL_SINK_TIME, Racer } from "../models/racer";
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
});
