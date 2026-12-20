import { Mesh, Scene } from "three";
import { Racer } from "../models/racer";
import { ArenaHost } from "./arena-mode";
import { SurvivalMode } from "./survival";

/** A flat arena round (0, 0), radius 200, every kart in play, the zone at its smallest */
function host(racers: Racer[]): ArenaHost & { out: Racer[] } {
  const out: Racer[] = [];
  return {
    out,
    scene: new Scene(),
    racers,
    player: racers[0],
    active: () => racers.filter((racer) => racer.outAt < 0),
    heightAt: () => 0,
    open: () => true,
    arena: { x: 0, y: 0, radius: 200 },
    spots: [],
    bases: [
      { x: -150, y: 0 },
      { x: 150, y: 0 },
    ],
    knockOut: (racer, now) => {
      racer.outAt = now;
      out.push(racer);
    },
    spin: () => true,
    sound: () => {},
    // (80 % of the minute: the zone 70 px round the middle)
    elapsed: (now) => now + 48_000,
    boost: () => {},
  };
}

/** A kart on the ground; `high`: out of the meteors' reach (a rival kept in play) */
function kart(x: number, y: number, high = false): Racer {
  const racer = new Racer({
    x,
    y,
    rotation: 0,
    ai: null,
  });
  racer.h = high ? 100 : 0;
  return racer;
}

/** The meteors' marks on the ground (the scene's y: the map's -y) */
function marks(scene: Scene): { x: number; y: number }[] {
  return scene.children
    .filter(
      (c): c is Mesh =>
        c instanceof Mesh &&
        (c.geometry as { type?: string }).type === "RingGeometry"
    )
    .map((mark) => ({ x: mark.position.x, y: -mark.position.y }));
}

describe("SurvivalMode out of the safe zone", () => {
  afterEach(() => vi.restoreAllMocks());

  /**
   * A kart going round in a circle out of the zone (its middle at (0, -140), radius
   * 40, 1.6 px a step): crushed within seconds, its volleys on its circle ahead of it
   */
  it("crushes a kart going round in circles, its shots on its circle", () => {
    const racer = kart(40, -140);
    const h = host([racer, kart(0, 0, true)]);
    const survival = new SurvivalMode(h, 60_000);
    const center = { x: 0, y: -140 };
    const radius = 40;
    const speed = 1.6;
    // (counter-clockwise, its heading the circle's tangent: x sin, y cos)
    let a = 0;
    const turn = speed / radius;
    // (the draws: in the middle of their range; no meteor of the arena's own: far
    // in the future)
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const step = 1000 / 60;
    let now = 0;
    while (racer.outAt < 0 && now < 20_000) {
      a += turn;
      racer.x = center.x + Math.cos(a) * radius;
      racer.y = center.y + Math.sin(a) * radius;
      racer.angle = Math.atan2(-Math.sin(a), Math.cos(a));
      racer.speed = speed;
      survival.tick(now);
      now += step;
    }
    expect(racer.outAt).toBeGreaterThan(0);
    expect(racer.outAt).toBeLessThan(8000);
    // (its shots on its circle, by it: most of them within twice their blast)
    const { fired, near } = survival.shots;
    expect(fired).toBeGreaterThan(2);
    expect(near / fired).toBeGreaterThan(0.5);
  });

  it("fires faster and faster: more meteors after 5 s out than in the first 2 s", () => {
    const racer = kart(0, -150);
    const h = host([racer, kart(0, 0, true)]);
    const survival = new SurvivalMode(h, 60_000);
    // (the arena's own meteors aside: only the kart's, standing still out of reach)
    racer.h = 100;
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const launched = (from: number, to: number) => {
      let count = 0;
      for (let now = from; now < to; now += 1000 / 60) {
        const before = marks(h.scene).length;
        survival.tick(now);
        count += Math.max(0, marks(h.scene).length - before);
      }
      return count;
    };
    // (the arena's: one every ~0.3 s at 80 % of the time)
    const first = launched(0, 2000);
    launched(2000, 5000);
    const late = launched(5000, 7000);
    expect(late).toBeGreaterThan(first + 6);
  });

  it("tells the guests its faster meteors' fall, followed there", () => {
    const racer = kart(0, -150);
    racer.h = 100;
    const h = host([racer, kart(0, 0, true)]);
    const survival = new SurvivalMode(h, 60_000);
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    for (let now = 0; now < 2000; now += 1000 / 60) {
      survival.tick(now);
    }
    const told = survival.snapshot(null, 2000) as { m: number[][] };
    const outside = told.m.filter((entry) => entry.length === 5);
    expect(outside.length).toBeGreaterThan(0);
    expect(outside[0][4]).toBeLessThan(1700);
    // A guest: the same meteors, the same falls
    const guestHost = {
      ...host([kart(0, -150), kart(0, 0, true)]),
      follower: true,
    };
    const guest = new SurvivalMode(guestHost, 60_000);
    guest.follow(told, null, 2000);
    const falls = (guest as unknown as { meteors: { fall: number }[] }).meteors
      .map((meteor) => meteor.fall)
      .sort();
    expect(falls).toEqual(told.m.map((entry) => entry[4] ?? 1700).sort());
  });

  it("spares the last kart standing while the game ends", () => {
    const racer = kart(0, -150);
    const h = host([racer, kart(0, 0, true)]);
    h.racers[1].outAt = 0;
    const survival = new SurvivalMode(h, 60_000);
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    for (let now = 0; now < 15_000; now += 1000 / 60) {
      survival.tick(now);
    }
    expect(h.out).toEqual([]);
  });
});
