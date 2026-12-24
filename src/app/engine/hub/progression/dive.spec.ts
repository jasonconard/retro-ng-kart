import { MoveAction } from "../../models/racer";
import {
  DIVE_PLUNGE,
  DIVE_ROOF,
  DIVE_SINK,
  DIVE_TOP,
  DiveBody,
  DiveKeys,
  DiveMotion,
  DiveWater,
  diveKeys,
  diveMotion,
  divePitch,
  diveRoll,
  diveStep,
  noDiveKeys,
  stopDive,
} from "./dive";

const FLAT: DiveWater = { surface: 0, floorAt: () => -200 };

function body(h = -200): DiveBody {
  return {
    x: 0,
    y: 0,
    h,
    prevH: h,
    rotation: 90,
    heading: 90,
    angle: Math.PI / 2,
    speed: 0,
  };
}

function run(
  kart: DiveBody,
  motion: DiveMotion,
  keys: Partial<DiveKeys>,
  water: DiveWater,
  ticks: number
): string[] {
  const held = { ...noDiveKeys(), ...keys };
  const events: string[] = [];
  for (let k = 0; k < ticks; k++) {
    const event = diveStep(kart, motion, held, water);
    if (event) {
      events.push(event);
    }
  }
  return events;
}

describe("la plongée (dive.ts)", () => {
  it("lit les touches du jeu", () => {
    const keys = diveKeys({
      [MoveAction.go_forward]: true,
      [MoveAction.jump]: true,
      [MoveAction.turn_left]: true,
    });
    expect(keys).toEqual({
      ...noDiveKeys(),
      forward: true,
      up: true,
      left: true,
    });
  });

  it("pique bien plus vite qu'il ne coule, et se pose sans choc", () => {
    const down = (keys: Partial<DiveKeys>) => {
      const kart = body(-10);
      const motion = diveMotion();
      let ticks = 0;
      let last = 0;
      while (!motion.onFloor && ticks < 3000) {
        last = motion.vh;
        run(kart, motion, keys, FLAT, 1);
        ticks++;
      }
      return { ticks, last };
    };
    const slow = down({});
    const fast = down({ down: true });
    expect(fast.ticks).toBeLessThan(slow.ticks / 3);
    // (190 px en moins de cinq secondes, le fond touché en douceur)
    expect(fast.ticks).toBeLessThan(300);
    expect(-fast.last).toBeLessThan(DIVE_PLUNGE * 0.45);
  });

  it("se redresse quand on lâche, garde sa hauteur avec les deux touches", () => {
    const kart = body(-20);
    const motion = diveMotion();
    run(kart, motion, { forward: true, down: true }, FLAT, 90);
    expect(motion.vh).toBeLessThan(-DIVE_PLUNGE * 0.9);
    expect(divePitch(motion)).toBeLessThan(-0.4);
    const from = kart.h;
    run(kart, motion, { forward: true }, FLAT, 60);
    expect(motion.vh).toBeGreaterThan(-DIVE_SINK * 1.4);
    expect(from - kart.h).toBeLessThan(35);
    run(kart, motion, { up: true, down: true }, FLAT, 90);
    const held = kart.h;
    run(kart, motion, { up: true, down: true }, FLAT, 120);
    expect(Math.abs(kart.h - held)).toBeLessThan(1);
  });

  it("tourne à mesure qu'on pousse le stick", () => {
    const turned = (keys: Partial<DiveKeys>) => {
      const motion = diveMotion();
      run(body(), motion, keys, FLAT, 60);
      return motion.turn;
    };
    expect(turned({ steer: -0.5 })).toBeCloseTo(turned({ left: true }) / 2, 5);
    expect(turned({ steer: 1 })).toBeCloseTo(turned({ right: true }), 5);
  });

  it("avance vers son nez, avec l'élan de l'eau", () => {
    const kart = body();
    const motion = diveMotion();
    run(kart, motion, { forward: true }, FLAT, 30);
    expect(kart.speed).toBeLessThan(DIVE_TOP * 0.6);
    run(kart, motion, { forward: true }, FLAT, 300);
    expect(kart.speed).toBeCloseTo(DIVE_TOP, 1);
    expect(kart.x).toBeGreaterThan(250);
    expect(Math.abs(kart.y)).toBeLessThan(1);
    // (relâché : il glisse encore, puis s'arrête)
    run(kart, motion, {}, FLAT, 60);
    expect(kart.speed).toBeGreaterThan(0.4);
    run(kart, motion, {}, FLAT, 600);
    expect(kart.speed).toBeLessThan(0.01);
  });

  it("freine, recule, tourne à droite en diminuant sa rotation", () => {
    const kart = body();
    const motion = diveMotion();
    run(kart, motion, { back: true }, FLAT, 300);
    expect(kart.speed).toBeLessThan(-0.4);
    const before = kart.rotation;
    run(kart, motion, { right: true }, FLAT, 30);
    expect(kart.rotation).toBeLessThan(before);
  });

  it("monte saut gardé, redescend plus doucement", () => {
    const kart = body();
    const motion = diveMotion();
    run(kart, motion, { up: true }, FLAT, 120);
    const top = kart.h;
    expect(top).toBeGreaterThan(-150);
    expect(divePitch(motion)).toBeGreaterThan(0);
    run(kart, motion, {}, FLAT, 120);
    expect(kart.h).toBeGreaterThan(-200);
    expect(motion.vh).toBeGreaterThanOrEqual(-DIVE_SINK);
    const events = run(kart, motion, {}, FLAT, 900);
    expect(kart.h).toBe(-200);
    expect(events).toEqual(["floor"]);
  });

  it("reste sous la surface", () => {
    const kart = body(-60);
    const motion = diveMotion();
    const events = run(kart, motion, { up: true }, FLAT, 1200);
    expect(kart.h).toBeLessThanOrEqual(-DIVE_ROOF);
    expect(kart.h).toBeGreaterThan(-DIVE_ROOF - 2);
    expect(events).toEqual(["surface"]);
  });

  it("suit un fond qui monte, bute sur une falaise, passe par-dessus", () => {
    const slope: DiveWater = {
      surface: 0,
      floorAt: (x) => Math.min(-100, -200 + Math.max(0, x) * 0.8),
    };
    const kart = body();
    run(kart, diveMotion(), { forward: true }, slope, 400);
    expect(kart.h).toBe(-100);

    const cliff: DiveWater = {
      surface: 0,
      floorAt: (x) => (x < 50 ? -200 : -120),
    };
    const low = body();
    const events = run(low, diveMotion(), { forward: true }, cliff, 300);
    expect(low.x).toBeLessThan(50);
    expect(events).toContain("bump");
    const over = body();
    run(over, diveMotion(), { forward: true, up: true }, cliff, 600);
    expect(over.x).toBeGreaterThan(50);
  });

  it("glisse le long d'un mur, et sort d'un mur où il se trouve", () => {
    const wall: DiveWater = { ...FLAT, solid: (x) => x > 40 };
    const kart = { ...body(), rotation: 45 };
    run(kart, diveMotion(), { forward: true }, wall, 300);
    expect(kart.x).toBeLessThanOrEqual(40);
    expect(kart.y).toBeGreaterThan(80);
    const stuck = { ...body(), x: 60, rotation: 270 };
    run(stuck, diveMotion(), { forward: true }, wall, 200);
    expect(stuck.x).toBeLessThan(40);
  });

  it("est poussé par le courant, qui s'établit en douceur", () => {
    const stream: DiveWater = {
      ...FLAT,
      current: (_x, _y, _h, out) => {
        out.y = 0.5;
        out.h = 0.4;
      },
    };
    const kart = body();
    const motion = diveMotion();
    run(kart, motion, {}, stream, 1);
    expect(kart.y).toBeLessThan(0.05);
    run(kart, motion, {}, stream, 200);
    expect(kart.y).toBeGreaterThan(80);
    expect(kart.h).toBeGreaterThan(-195);
    stopDive(motion);
    expect(motion.flow).toEqual({ x: 0, y: 0, h: 0 });
  });

  it("reste toujours entre le fond et la surface, hors des murs", () => {
    const water: DiveWater = {
      surface: 0,
      floorAt: (x, y) => -180 + 40 * Math.sin(x / 60) * Math.cos(y / 50),
      solid: (x, y) => Math.hypot(x, y) > 400,
      current: (x, _y, _h, out) => {
        out.x = Math.sin(x / 90);
      },
    };
    const kart = body(-150);
    const motion = diveMotion();
    let seed = 7;
    const dice = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    let keys = noDiveKeys();
    for (let k = 0; k < 20_000; k++) {
      if (k % 40 === 0) {
        keys = {
          forward: dice() < 0.8,
          back: dice() < 0.1,
          brakeTurn: dice() < 0.1,
          left: dice() < 0.4,
          right: dice() < 0.4,
          up: dice() < 0.5,
          down: dice() < 0.3,
        };
      }
      diveStep(kart, motion, keys, water);
      expect(kart.h).toBeGreaterThanOrEqual(
        water.floorAt(kart.x, kart.y) - 1e-9
      );
      expect(kart.h).toBeLessThanOrEqual(-DIVE_ROOF);
      expect(Math.hypot(kart.x, kart.y)).toBeLessThanOrEqual(400);
    }
  });

  it("se penche vers l'intérieur du virage (à gauche : son côté gauche baisse)", () => {
    const motion = diveMotion();
    motion.onFloor = false;
    motion.turn = 1;
    expect(diveRoll(motion)).toBeLessThan(0);
    motion.turn = -1;
    expect(diveRoll(motion)).toBeGreaterThan(0);
  });
});
