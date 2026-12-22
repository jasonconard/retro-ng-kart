import {
  arcSteps,
  Bouncer,
  BounceKart,
  Bounces,
  flightPose,
  padUnder,
  startFlight,
  teleportVeil,
} from "./bouncers";

/** A pad at (0, 0) throwing north to a cap at (0, -150), which puts down at (0, -300) */
const CHAIN: Bouncer[] = [
  {
    x: 0,
    y: 0,
    z: 70,
    r: 40,
    ground: true,
    to: [0, -150, 120],
    peak: 30,
    time: 900,
    next: 1,
    steer: 18,
  },
  {
    x: 0,
    y: -150,
    z: 120,
    r: 40,
    ground: false,
    to: [0, -300, 100],
    peak: 20,
    time: 600,
    next: -1,
    steer: 18,
  },
];

const kart = (o: Partial<BounceKart> = {}): BounceKart => ({
  x: 0,
  y: 10,
  h: 70,
  heading: 180,
  speed: 3,
  airborne: false,
  ...o,
});

describe("bouncers (guided bounces)", () => {
  it("a kart driving onto the pad its arc's way is thrown, not one going away", () => {
    expect(padUnder(CHAIN, kart())).toBe(0);
    expect(padUnder(CHAIN, kart({ heading: 0 }))).toBe(-1);
    expect(padUnder(CHAIN, kart({ x: 60 }))).toBe(-1);
    expect(padUnder(CHAIN, kart({ speed: 0 }))).toBe(-1);
    expect(padUnder(CHAIN, kart({ airborne: true }))).toBe(-1);
    // (a cap is never driven onto: reached in the air only)
    expect(padUnder(CHAIN, kart({ y: -150, h: 120 }))).toBe(-1);
  });

  it("the arc: from the pad to the cap, over the higher end at its middle", () => {
    const flight = startFlight(CHAIN, 0, kart({ y: 0 }));
    const steps = arcSteps(CHAIN[0]);
    const middle = flightPose(CHAIN[0], flight, steps / 2);
    expect(middle.y).toBeCloseTo(-75, 6);
    expect(middle.z).toBeGreaterThan(120);
    const end = flightPose(CHAIN[0], flight, steps);
    expect(end.x).toBeCloseTo(0, 6);
    expect(end.y).toBeCloseTo(-150, 6);
    expect(end.z).toBeCloseTo(120, 6);
    expect(end.heading).toBeCloseTo(180, 6);
  });

  it("every kart flies the whole chain in the same steps, lands on its end, speed kept", () => {
    const bounces = new Bounces(CHAIN);
    const a = kart();
    const b = kart({ x: 12, heading: 200 });
    const landed: BounceKart[] = [];
    let steps = 0;
    while (steps < 200) {
      bounces.tick(
        [a, b],
        () => 0,
        (k) => landed.push(k)
      );
      steps++;
      if (landed.length === 2) {
        break;
      }
    }
    expect(landed).toEqual([a, b]);
    // (thrown on the first step, flown on the next ones)
    expect(steps).toBe(1 + arcSteps(CHAIN[0]) + arcSteps(CHAIN[1]));
    for (const k of [a, b]) {
      expect(k.x).toBeCloseTo(0, 6);
      expect(k.y).toBeCloseTo(-300, 6);
      expect(k.h).toBeCloseTo(100, 6);
      expect(k.speed).toBe(3);
      expect(bounces.flying(k)).toBe(false);
    }
  });

  it("the player shifts the arc a little, no more than its steer", () => {
    const bounces = new Bounces(CHAIN);
    const a = kart();
    let down = false;
    for (let i = 0; i < 200 && !down; i++) {
      bounces.tick(
        [a],
        () => 1,
        () => (down = true)
      );
    }
    // (steering right going north, the heading growing from 180: toward -x, as a
    // right turn takes the kart; the last arc's shift at most)
    expect(a.x).toBeLessThan(0);
    expect(a.x).toBeGreaterThanOrEqual(-CHAIN[1].steer - 1e-6);
  });

  it("a kart put elsewhere is out of the air", () => {
    const bounces = new Bounces(CHAIN);
    const a = kart();
    bounces.tick(
      [a],
      () => 0,
      () => undefined
    );
    expect(bounces.flying(a)).toBe(true);
    bounces.cancel(a);
    expect(bounces.flying(a)).toBe(false);
  });

  it("a tractor beam takes a kart whatever its way and speed, stopped, up a straight line", () => {
    const beam: Bouncer[] = [
      {
        x: 0,
        y: 0,
        z: 10,
        r: 40,
        ground: true,
        to: [0, -100, 1500],
        peak: 0,
        time: 3800,
        next: -1,
        steer: 0,
        beam: true,
      },
    ];
    expect(padUnder(beam, kart({ h: 10, heading: 0, speed: 0 }))).toBe(0);
    expect(padUnder(beam, kart({ h: 10, heading: 90, speed: 3 }))).toBe(0);
    // (none in a race)
    expect(padUnder(beam, kart({ h: 10 }), false)).toBe(-1);
    const bounces = new Bounces(beam);
    const a = {
      ...kart({ h: 10, heading: 90, speed: 3 }),
      accelerationLevel: 5,
    };
    let down = false;
    let highest = 0;
    for (let i = 0; i < 400 && !down; i++) {
      bounces.tick(
        [a],
        () => 1,
        () => (down = true)
      );
      if (bounces.flying(a)) {
        expect(bounces.beaming(a)).toBe(true);
        expect(a.speed).toBe(0);
        expect(a.accelerationLevel).toBe(0);
        // (never above its end: no arc)
        expect(a.h).toBeLessThanOrEqual(1500 + 1e-6);
        expect(a.h).toBeGreaterThanOrEqual(highest - 1e-6);
        highest = a.h;
      }
    }
    expect(down).toBe(true);
    expect(a.x).toBeCloseTo(0, 6);
    expect(a.y).toBeCloseTo(-100, 6);
    expect(a.h).toBeCloseTo(1500, 6);
    expect(a.heading).toBe(90);
  });

  it("un téléporteur : le kart tenu dans sa lumière, puis posé à son bout, tourné", () => {
    const pad: Bouncer = {
      x: 0,
      y: 0,
      z: 50,
      r: 30,
      ground: true,
      to: [5000, 9000, 2600],
      peak: 0,
      time: 1200,
      next: -1,
      steer: 0,
      teleport: true,
      face: 90,
    };
    const flight = startFlight([pad], 0, kart({ y: 0, h: 50 }));
    const steps = arcSteps(pad);
    // (à mi-chemin : sur place, un peu soulevé, le voile qui monte)
    const middle = flightPose(pad, flight, steps / 2);
    expect(middle.x).toBe(0);
    expect(middle.y).toBe(0);
    expect(middle.z).toBeGreaterThan(50);
    expect(middle.z).toBeLessThan(60);
    flight.step = steps / 2;
    expect(teleportVeil(pad, flight)).toBeCloseTo(0.25, 6);
    // (au dernier pas : à l'arrivée, tourné vers son cap)
    const end = flightPose(pad, flight, steps);
    expect([end.x, end.y, end.z]).toEqual([5000, 9000, 2600]);
    expect(end.heading).toBe(90);
    flight.step = steps;
    expect(teleportVeil(pad, flight)).toBe(1);
  });
});
