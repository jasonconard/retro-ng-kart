import { Scene } from "three";
import { Driver } from "../models/driver";
import { Racer } from "../models/racer";
import {
  launchSnowball,
  rollSnowball,
  snowballHits,
  snowballLaunch,
  snowballsLaunched,
  SnowballTrap,
  SNOWBALL_MAX_RADIUS,
  SNOWBALL_RADIUS,
} from "./trap";
import { TrapHost, Traps } from "./traps";

/** A slope going down along +x: 0.2 per map pixel */
const slope = (x: number) => -0.2 * x;
const open = () => false;

function trap(more: Partial<SnowballTrap> = {}): SnowballTrap {
  return { type: "snowball", x: 0, y: 0, dx: 1, dy: 0, period: 1000, ...more };
}

function kart(x: number, y: number): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3 } } as Driver,
    rotation: 0,
  });
  racer.x = x;
  racer.y = y;
  racer.fallStart = -1;
  racer.outAt = -1;
  return racer;
}

describe("snowball trap", () => {
  it("launches one a period, give or take its jitter, the same each race", () => {
    const t = trap({ period: 4000, jitter: 600, phase: 500 });
    for (let k = 0; k < 20; k++) {
      const at = snowballLaunch(t, k);
      expect(Math.abs(at - (500 + 4000 * k))).toBeLessThanOrEqual(600);
      expect(snowballLaunch(t, k)).toBe(at);
    }
    // (each one once, tick after tick)
    let count = 0;
    for (let now = 0; now < 40_000; now += 1000 / 60) {
      count += snowballsLaunched(t, now, now + 1000 / 60).length;
    }
    expect(count).toBe(10);
  });

  it("rolls down the slope faster and faster, growing up to its biggest", () => {
    const t = trap();
    const ball = launchSnowball(t, slope);
    expect(ball.radius).toBe(SNOWBALL_RADIUS);
    const speeds: number[] = [];
    for (let i = 0; i < 120; i++) {
      expect(rollSnowball(ball, t, slope, open)).toBeNull();
      speeds.push(Math.hypot(ball.vx, ball.vy));
    }
    expect(speeds[100]).toBeGreaterThan(speeds[10]);
    expect(ball.x).toBeGreaterThan(50);
    expect(ball.radius).toBeGreaterThan(SNOWBALL_RADIUS);
    expect(ball.spin).toBeGreaterThan(0);
    for (let i = 0; i < 2000 && ball.rolled < 600; i++) {
      rollSnowball(ball, t, slope, open);
    }
    expect(ball.radius).toBe(SNOWBALL_MAX_RADIUS);
  });

  it("goes down the slope when given no way, follows the relief", () => {
    const t = trap({ dx: 0, dy: 0 });
    const ball = launchSnowball(t, slope);
    expect(ball.vx).toBeGreaterThan(0);
    expect(Math.abs(ball.vy)).toBeLessThan(1e-9);
    // (sent across a slope going down along +y: it turns down it)
    const across = (_x: number, y: number) => -0.3 * y;
    const side = launchSnowball(trap(), across);
    for (let i = 0; i < 60; i++) {
      rollSnowball(side, trap(), across, open);
    }
    expect(side.vy).toBeGreaterThan(side.vx);
  });

  it("bursts against a wall, where the slope flattens out, too far", () => {
    const wall = (x: number) => x > 40;
    const a = launchSnowball(trap(), slope);
    let end = null;
    for (let i = 0; i < 500 && !end; i++) {
      end = rollSnowball(a, trap(), slope, wall);
    }
    expect(end).toBe("wall");
    expect(a.x).toBeLessThan(41);

    const flat = () => 0;
    const b = launchSnowball(trap(), flat);
    end = null;
    for (let i = 0; i < 2000 && !end; i++) {
      end = rollSnowball(b, trap(), flat, open);
    }
    expect(end).toBe("flat");

    const c = launchSnowball(trap({ reach: 100 }), slope);
    end = null;
    for (let i = 0; i < 2000 && !end; i++) {
      end = rollSnowball(c, trap({ reach: 100 }), slope, open);
    }
    expect(end).toBe("reach");
  });

  it("hits a kart in its way, not one jumping over it", () => {
    const ball = launchSnowball(trap(), slope);
    expect(snowballHits(ball, 4, 0, 0)).toBe(true);
    expect(snowballHits(ball, 4, 0, 20)).toBe(false);
    expect(snowballHits(ball, 30, 0, 0)).toBe(false);
  });

  it("spins out the karts it runs into (the game's hit) and bursts", () => {
    const hits: Racer[] = [];
    const host: TrapHost = {
      heightAt: slope,
      isWall: open,
      hit: (racer) => {
        hits.push(racer);
        return true;
      },
      hopHeight: () => 0,
      active: () => true,
      sound: () => undefined,
    };
    const traps = new Traps(new Scene(), [trap({ phase: 10 })], host);
    const victim = kart(60, 0);
    const aside = kart(60, 40);
    const racers = [victim, aside];
    for (let i = 0; i < 300 && hits.length === 0; i++) {
      const t = 20 + i * (1000 / 60);
      traps.tick(t, t, racers, victim);
      traps.render(t, t, racers);
    }
    expect(hits).toEqual([victim]);
    traps.dispose();
  });
});
