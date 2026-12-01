import { DriverService } from "./driver.service";
import { MoveAction, Racer } from "../models/racer";
import { Driver } from "../models/driver";
import { DriverStats } from "../models/driverStats";

function kart(speed: number, acceleration: number, level = 0): Racer {
  return new Racer({
    driver: {
      stats: new DriverStats({ speed, acceleration }),
    } as Driver,
    ground: 1,
    accelerationLevel: level,
  });
}

/** Ticks of a pedal until the level stops changing (or the limit) */
function drive(service: DriverService, racer: Racer, action: MoveAction) {
  let ticks = 0;
  while (ticks < 600) {
    const next = service.getCarCurrentAccelerationLevel(action, racer);
    if (Math.abs(next - racer.accelerationLevel) < 1e-6) {
      break;
    }
    racer.accelerationLevel = next;
    ticks++;
  }
  return ticks;
}

describe("DriverService", () => {
  const service = new DriverService();

  it("keeps the top speeds close (a few %)", () => {
    const slow = service.getCarMaxSpeed(kart(1, 3));
    const fast = service.getCarMaxSpeed(kart(6, 3));
    expect(fast / slow).toBeGreaterThan(1.05);
    expect(fast / slow).toBeLessThan(1.1);
  });

  it("reaches the top speed sooner with more acceleration", () => {
    const low = drive(service, kart(4, 1), MoveAction.go_forward);
    const high = drive(service, kart(4, 6), MoveAction.go_forward);
    expect(high).toBeLessThan(low);
    // About 1 to 3 seconds at 60 ticks per second
    expect(high).toBeGreaterThan(50);
    expect(low).toBeLessThan(200);
  });

  it("brakes in about half a second, not at once", () => {
    const racer = kart(4, 4);
    racer.accelerationLevel = service.getCarMaxSpeed(racer);
    let ticks = 0;
    while (racer.accelerationLevel > 0) {
      racer.accelerationLevel = service.getCarCurrentAccelerationLevel(
        MoveAction.go_backward,
        racer
      );
      ticks++;
    }
    expect(ticks).toBeGreaterThan(25);
    expect(ticks).toBeLessThan(60);
  });

  it("holds the speed with both pedals instead of stopping", () => {
    const racer = kart(4, 4);
    const max = service.getCarMaxSpeed(racer);
    racer.accelerationLevel = max;
    drive(service, racer, MoveAction.brake_turn);
    expect(racer.accelerationLevel).toBeGreaterThan(max * 0.6);
    expect(racer.accelerationLevel).toBeLessThan(max * 0.8);
  });
});
