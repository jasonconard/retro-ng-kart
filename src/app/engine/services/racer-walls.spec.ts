import { TestBed } from "@angular/core/testing";
import { RacerService } from "./racer.service";
import { Racer } from "../models/racer";
import { Driver } from "../models/driver";
import { AudioService } from "./audio.service";

/** A kart going `level` map px a tick, its nose at `rotation` degrees */
function kart(x: number, y: number, rotation: number, level: number): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3 } } as Driver,
    rotation,
    difficulty: 1,
  });
  racer.x = x;
  racer.y = y;
  racer.heading = rotation;
  racer.bonus = 1;
  racer.ground = 1;
  racer.groundBeforeJump = 0;
  racer.accelerationLevel = level;
  return racer;
}

describe("RacerService walls", () => {
  let service: RacerService;

  beforeEach(() => {
    // (no Web Audio in the tests)
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: {} }],
    });
    service = TestBed.inject(RacerService);
  });

  afterEach(() => {
    service.terrain = null;
  });

  /** The island's terrain, `solid` its walls, on flat ground */
  function walls(solid: (x: number, y: number) => boolean) {
    service.terrain = {
      ground: (x: number, y: number) => (solid(x, y) ? 0 : 1),
      isWater: () => false,
      heightAt: () => 0,
    };
  }

  // A straight wall for y < 0; along it: +x (rotation 90°), into it: over 90°
  const straight = (_x: number, y: number) => y < 0;

  it("slides along a wall grazed at 10°, losing under 10% of its speed", () => {
    walls(straight);
    const racer = kart(0, 1, 100, 2);
    for (let t = 0; t < 30; t++) {
      service.moveComputing(racer);
      expect(racer.y).toBeGreaterThanOrEqual(0);
    }
    expect(racer.accelerationLevel).toBeGreaterThan(2 * 0.9);
    expect(racer.x).toBeGreaterThan(50);
    expect(racer.againstWall).toBe(false);
    // (its nose turned along the wall)
    expect(Math.abs(racer.rotation - 90)).toBeLessThan(3);
  });

  it("loses more the steeper it meets the wall", () => {
    walls(straight);
    const shallow = kart(0, 0.5, 100, 2);
    const steep = kart(0, 0.5, 140, 2);
    service.moveComputing(shallow);
    service.moveComputing(steep);
    expect(steep.accelerationLevel).toBeLessThan(shallow.accelerationLevel);
    expect(steep.accelerationLevel).toBeGreaterThan(0);
  });

  it("bounces back off a wall hit head on, as before", () => {
    walls(straight);
    const racer = kart(0, 1, 180, 2);
    service.moveComputing(racer);
    expect(racer.againstWall).toBe(true);
    expect(racer.accelerationLevel).toBeLessThan(0);
    expect(racer.wallHits).toBe(1);
  });

  it("follows a curved wall (inside a ring) without stopping", () => {
    // (solid past 60 px from the middle)
    walls((x, y) => Math.hypot(x, y) > 60);
    // (going round, a bit outward)
    const racer = kart(0, -58, 80, 2);
    let turned = 0;
    let last = Math.atan2(racer.y, racer.x);
    for (let t = 0; t < 120; t++) {
      service.moveComputing(racer);
      expect(Math.hypot(racer.x, racer.y)).toBeLessThanOrEqual(60);
      const now = Math.atan2(racer.y, racer.x);
      turned += Math.abs(
        ((now - last + 3 * Math.PI) % (2 * Math.PI)) - Math.PI
      );
      last = now;
    }
    // (120 ticks at 2 px: 240 px, 4 radians round the ring at full speed; a tight
    // ring ground along without steering: some speed lost)
    expect(turned).toBeGreaterThan(2.5);
    expect(racer.accelerationLevel).toBeGreaterThan(1.1);
  });

  it("never goes through a thin wall, even at a turbo's speed (×2)", () => {
    // (a wall 1 px thick at y −1..0, a fence)
    walls((_x, y) => y >= -1 && y < 0);
    for (const rotation of [180, 150, 120, 100]) {
      const racer = kart(0, 3, rotation, 6);
      for (let t = 0; t < 20; t++) {
        service.moveComputing(racer);
        expect(racer.y).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("is not stuck in a corner: bounces off it, backs out of it", () => {
    // (walls at y < 0 and x > 20)
    walls((x, y) => y < 0 || x > 20);
    const racer = kart(0, 1, 100, 2);
    for (let t = 0; t < 30; t++) {
      service.moveComputing(racer);
      expect(racer.x).toBeLessThanOrEqual(20);
      expect(racer.y).toBeGreaterThanOrEqual(0);
    }
    // (backing out)
    const x = racer.x;
    racer.accelerationLevel = -2;
    for (let t = 0; t < 10; t++) {
      service.moveComputing(racer);
    }
    expect(racer.x).toBeLessThan(x - 5);
  });
});
