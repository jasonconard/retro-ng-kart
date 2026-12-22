import { PerspectiveCamera, Vector3 } from "three";
import { CAMERA_FOCUS, CAMERA_HEIGHT } from "../../kart.constants";
import { CHASE_BACK } from "../hub-camera";
import { HUB_VIEW_FOV } from "../hub-camera";
import {
  AIM_NEAR,
  AIM_REST,
  AIM_SPREAD,
  FIRST_DIVE,
  HOLE_RADIUS,
  MISSILE_DAMAGE,
  ROCK_DAMAGE,
  ROCK_FLIGHT,
  SERPENT_HP,
  SERPENT_PHASES,
  SERPENT_SAFE,
  CHAIN_PAUSE,
  SandSerpent,
  SerpentEvents,
  SerpentPrey,
  WARNING_COLORS,
  exitAim,
  serpentPhase,
  warningVariant,
} from "./sand-serpent";

const STEP = 1000 / 60;
const ARENA = { x: 1000, y: 1000, radius: 230 };

/** A random that always gives the same (the serpent's aim, its rocks) */
const fixed = (value: number) => () => value;

describe("SandSerpent", () => {
  let now: number;
  let prey: SerpentPrey;

  beforeEach(() => {
    now = 0;
    // (a kart standing far from where it aims: aside)
    prey = { x: 1000, y: 1000, vx: 0, vy: 0, airborne: false };
  });

  /** Steps until `until` (or the limit), every step's events gathered */
  function run(
    serpent: SandSerpent,
    ms: number,
    until?: (events: SerpentEvents) => boolean
  ): SerpentEvents[] {
    const all: SerpentEvents[] = [];
    for (let t = 0; t < ms; t += STEP) {
      now += STEP;
      const events = serpent.tick(now, prey);
      all.push(events);
      if (until?.(events)) {
        break;
      }
    }
    return all;
  }

  it("has three phases: the lower its health, the shorter the warning, the more rocks", () => {
    expect(SERPENT_PHASES).toHaveLength(3);
    const [a, b, c] = SERPENT_PHASES;
    expect(a.warn).toBeGreaterThan(b.warn);
    expect(b.warn).toBeGreaterThan(c.warn);
    expect(a.rocks).toBeLessThan(b.rocks);
    expect(b.rocks).toBeLessThan(c.rocks);
    expect(serpentPhase(SERPENT_HP)).toBe(0);
    expect(serpentPhase(Math.ceil((SERPENT_HP * 2) / 3) - 1)).toBe(1);
    expect(serpentPhase(Math.floor(SERPENT_HP / 3))).toBe(2);
    expect(serpentPhase(1)).toBe(2);
  });

  it("warns 1.2 / 0.8 / 0.45 s, throws 6 / 10 / 16 rocks, leaps 1 / 2 / 3 times", () => {
    expect(SERPENT_PHASES.map((phase) => phase.warn)).toEqual([1200, 800, 450]);
    expect(SERPENT_PHASES.map((phase) => phase.rocks)).toEqual([6, 10, 16]);
    expect(SERPENT_PHASES.map((phase) => phase.leaps)).toEqual([1, 2, 3]);
  });

  it("warns in red where it comes out, in violet where it dives; short in phase 3", () => {
    expect(WARNING_COLORS).toEqual({ exit: "#ff4f5e", dive: "#a06bff" });
    expect([0, 1, 2].map(warningVariant)).toEqual(["full", "full", "short"]);
  });

  it("shows where it dives with where it comes out, until its head goes in", () => {
    const serpent = new SandSerpent(ARENA, 0, fixed(0.4));
    run(serpent, 5000, () => serpent.state === "warn");
    expect(serpent.exitWarning(now)).not.toBeNull();
    expect(serpent.diveWarning(now)).not.toBeNull();
    run(serpent, 5000, (events) => events.emerged);
    expect(serpent.exitWarning(now)).toBeNull();
    expect(serpent.diveWarning(now)).not.toBeNull();
    run(serpent, 5000, (events) => events.dived);
    expect(serpent.diveWarning(now)).toBeNull();
  });

  it("can be hit all through its leap, out of the sand", () => {
    const serpent = new SandSerpent(ARENA, 0, fixed(0.4));
    run(serpent, 5000, (events) => events.emerged);
    let out = 0;
    let steps = 0;
    while (serpent.state === "leap") {
      run(serpent, STEP);
      steps++;
      if (serpent.out && serpent.target()) {
        out++;
      }
    }
    // (every step of its leap but the very last, as its tail goes in)
    expect(out).toBeGreaterThanOrEqual(steps - 2);
  });

  it("leaps three times in a row in its last phase, a short pause between", () => {
    const serpent = new SandSerpent(ARENA, 0, fixed(0.4));
    serpent.hp = 2;
    const emerged: number[] = [];
    for (let t = 0; t < 20_000 && emerged.length < 4; t += STEP) {
      now += STEP;
      if (serpent.tick(now, prey).emerged) {
        emerged.push(now);
      }
    }
    const gaps = emerged.slice(1).map((at, i) => at - emerged[i]);
    const leap = serpent.leapTime + CHAIN_PAUSE + SERPENT_PHASES[2].warn;
    expect(gaps[0]).toBeLessThan(leap + 3 * STEP);
    expect(gaps[1]).toBeLessThan(leap + 3 * STEP);
    // (then a longer time under the sand)
    expect(gaps[2]).toBeGreaterThan(leap + SERPENT_PHASES[2].buried / 2);
  });

  it("rumbles under the sand as its warning shows", () => {
    const serpent = new SandSerpent(ARENA, 0, fixed(0.4));
    const events = run(serpent, 5000, () => serpent.state === "warn");
    expect(events.at(-1)?.warned).toBe(true);
  });

  it("stays under the sand, warns where it comes out, leaps out, dives back", () => {
    const serpent = new SandSerpent(ARENA, now, fixed(0.3));
    expect(serpent.state).toBe("buried");
    expect(serpent.out).toBe(false);
    run(serpent, FIRST_DIVE + 2 * STEP);
    expect(serpent.state).toBe("warn");
    expect(serpent.exitWarning(now)).not.toBeNull();
    // (the warning: its phase's time, then out)
    const warned = now;
    const events = run(serpent, 5000, (e) => e.emerged);
    expect(now - warned).toBeGreaterThanOrEqual(SERPENT_PHASES[0].warn - STEP);
    expect(now - warned).toBeLessThan(SERPENT_PHASES[0].warn + 2 * STEP);
    expect(events.at(-1).emerged).toBe(true);
    expect(serpent.state).toBe("leap");
    // (its rocks thrown all round)
    expect(serpent.rocks).toHaveLength(SERPENT_PHASES[0].rocks);
    run(serpent, 200);
    expect(serpent.out).toBe(true);
    expect(serpent.parts.some((part) => part.z > 10)).toBe(true);
    // (the dive's zone shown before it dives)
    run(serpent, 5000, () => serpent.diveWarning(now) !== null);
    expect(serpent.diveWarning(now)).not.toBeNull();
    const dived = run(serpent, 5000, (e) => e.dived);
    expect(dived.at(-1).dived).toBe(true);
    run(serpent, 5000, () => serpent.state === "buried");
    expect(serpent.state).toBe("buried");
    expect(serpent.out).toBe(false);
  });

  it("is hit only out of the sand, once per blast", () => {
    const serpent = new SandSerpent(ARENA, now, fixed(0.3));
    expect(serpent.hit(MISSILE_DAMAGE, now)).toBe(false);
    expect(serpent.target()).toBeNull();
    run(serpent, 10_000, (e) => e.emerged);
    run(serpent, 300);
    expect(serpent.target()).not.toBeNull();
    expect(serpent.hit(MISSILE_DAMAGE, now)).toBe(true);
    expect(serpent.hp).toBe(SERPENT_HP - MISSILE_DAMAGE);
    // (the same moment: safe)
    expect(serpent.hit(ROCK_DAMAGE, now + 10)).toBe(false);
    expect(serpent.hit(ROCK_DAMAGE, now + SERPENT_SAFE + 1)).toBe(true);
    expect(serpent.hp).toBe(SERPENT_HP - MISSILE_DAMAGE - ROCK_DAMAGE);
    // (a blast reaches it where its body is out)
    const part = serpent.parts.find((p) => p.out);
    expect(serpent.reached(part.x + 20, part.y, 24)).toBe(true);
    expect(serpent.reached(part.x + 400, part.y, 24)).toBe(false);
    // (back under the sand: out of reach)
    run(serpent, 10_000, () => serpent.state === "buried");
    expect(serpent.hit(MISSILE_DAMAGE, now + 2000)).toBe(false);
    expect(serpent.reached(part.x, part.y, 24)).toBe(false);
  });

  it("warns shorter and throws more rocks as its health goes down", () => {
    const warnings: number[] = [];
    const rocks: number[] = [];
    for (const hp of [SERPENT_HP, 6, 2]) {
      now = 0;
      const serpent = new SandSerpent(ARENA, now, fixed(0.3));
      serpent.hp = hp;
      run(serpent, 10_000, () => serpent.state === "warn");
      const from = now;
      run(serpent, 10_000, (e) => e.emerged);
      warnings.push(now - from);
      rocks.push(serpent.rocks.length);
    }
    expect(warnings[0]).toBeGreaterThan(warnings[1]);
    expect(warnings[1]).toBeGreaterThan(warnings[2]);
    expect(rocks).toEqual(SERPENT_PHASES.map((phase) => phase.rocks));
  });

  it("hits hard the kart under it as it comes out, its rocks hit the kart they fall on", () => {
    const serpent = new SandSerpent(ARENA, now, fixed(0.3));
    run(serpent, 10_000, () => serpent.state === "warn");
    // (the kart stays in the hole's zone: a heavy hit as it comes out)
    prey = { ...prey, x: serpent.exit.x + HOLE_RADIUS / 2, y: serpent.exit.y };
    const out = run(serpent, 10_000, (e) => e.emerged);
    expect(out.at(-1).heavy).toBe(true);
    // (a kart where a rock lands: hit by it)
    const rock = serpent.rocks[0];
    const landing = serpent.rockAt(rock, rock.at + ROCK_FLIGHT);
    prey = { ...prey, x: landing.x, y: landing.y };
    const events = run(serpent, ROCK_FLIGHT + 100, (e) => e.rock);
    expect(events.some((e) => e.rock)).toBe(true);
    // (a kart in the air: nothing)
    const other = new SandSerpent(ARENA, 0, fixed(0.3));
    now = 0;
    run(other, 10_000, () => other.state === "warn");
    prey = { ...prey, x: other.exit.x, y: other.exit.y, airborne: true };
    expect(run(other, 10_000, (e) => e.emerged).at(-1).heavy).toBe(false);
  });

  it("comes out ahead of the kart, inside its arena", () => {
    prey = {
      x: 1100,
      y: 1000,
      vx: 2,
      vy: 0,
      airborne: false,
      heading: Math.PI / 2,
    };
    const serpent = new SandSerpent(ARENA, now, fixed(0));
    run(serpent, 10_000, () => serpent.state === "warn");
    expect(serpent.exit.x).toBeGreaterThan(prey.x);
    for (const point of [serpent.exit, serpent.dive]) {
      expect(
        Math.hypot(point.x - ARENA.x, point.y - ARENA.y)
      ).toBeLessThanOrEqual(ARENA.radius);
    }
  });

  it("dies at 0: down on the sand, no more leaps", () => {
    const serpent = new SandSerpent(ARENA, now, fixed(0.3));
    run(serpent, 10_000, (e) => e.emerged);
    run(serpent, 200);
    serpent.hp = 1;
    expect(serpent.hit(MISSILE_DAMAGE, now)).toBe(true);
    const events = run(serpent, 100);
    expect(events.some((e) => e.died)).toBe(true);
    expect(serpent.state).toBe("dead");
    expect(run(serpent, 5000).some((e) => e.emerged)).toBe(false);
    expect(serpent.target()).toBeNull();
  });

  it("a kart standing: it comes out a little ahead of it, never under it", () => {
    for (const r of [0, 0.5, 0.99]) {
      const heading = 0.7;
      const exit = exitAim(
        { x: 1000, y: 1000, vx: 0, vy: 0, airborne: false, heading },
        SERPENT_PHASES[0],
        ARENA,
        fixed(r)
      );
      const along =
        (exit.x - 1000) * Math.sin(heading) +
        (exit.y - 1000) * Math.cos(heading);
      expect(along).toBeCloseTo(AIM_REST, 5);
      expect(Math.hypot(exit.x - 1000, exit.y - 1000)).toBeLessThanOrEqual(
        Math.hypot(AIM_REST, AIM_SPREAD) + 1e-9
      );
      // (out of its zone: standing still, nothing happens)
      expect(Math.hypot(exit.x - 1000, exit.y - 1000)).toBeGreaterThan(
        HOLE_RADIUS * 2
      );
    }
  });

  it("aims where the kart will be as it comes out, a little further on: braking or turning gets out of it", () => {
    for (const [i, phase] of SERPENT_PHASES.entries()) {
      for (const speed of [0.6, 1.5, 2.5, 4]) {
        // (heading +x: (sin, cos) of π/2)
        const exit = exitAim(
          {
            x: 900,
            y: 1000,
            vx: speed,
            vy: 0,
            airborne: false,
            heading: Math.PI / 2,
          },
          phase,
          { ...ARENA, radius: 5000 },
          fixed(0.5)
        );
        const ticks = Math.round(phase.warn / STEP);
        const there = 900 + speed * ticks;
        expect(exit.x - 900).toBeGreaterThanOrEqual(AIM_NEAR);
        expect(Math.abs(exit.y - 1000)).toBeLessThan(1e-6);
        if (exit.x - 900 > AIM_NEAR) {
          // (going on unchanged: still caught, near the zone's back edge)
          expect(exit.x - there).toBeCloseTo(phase.ahead, 5);
          expect(exit.x - there).toBeLessThan(HOLE_RADIUS);
        }
        // (the later the phase, the deeper in its zone)
        if (i > 0) {
          expect(phase.ahead).toBeLessThan(SERPENT_PHASES[i - 1].ahead);
        }
      }
    }
  });

  /**
   * The hub's chase camera behind a kart at (x, y) heading `a` on flat ground (as
   * hub.service.ts places it: CHASE_BACK behind, CAMERA_HEIGHT up, its aim
   * CAMERA_FOCUS ahead on the ground), the share of the exit zone's disc on screen
   */
  function onScreen(
    camera: PerspectiveCamera,
    x: number,
    y: number,
    a: number,
    zone: { x: number; y: number }
  ): number {
    const fx = Math.sin(a);
    const fy = Math.cos(a);
    // (world: x, -y, z up)
    camera.position.set(
      x + CHASE_BACK * fx,
      -(y + CHASE_BACK * fy),
      CAMERA_HEIGHT
    );
    camera.up.set(0, 0, 1);
    camera.lookAt(x + CAMERA_FOCUS * fx, -(y + CAMERA_FOCUS * fy), 0);
    camera.updateMatrixWorld();
    const point = new Vector3();
    let seen = 0;
    let all = 0;
    for (const share of [0.15, 0.4, 0.65, 0.9]) {
      for (let k = 0; k < 24; k++) {
        const t = (k / 24) * Math.PI * 2;
        const px = zone.x + Math.cos(t) * HOLE_RADIUS * share;
        const py = zone.y + Math.sin(t) * HOLE_RADIUS * share;
        all++;
        // (in front of the camera, in its frame)
        const ahead =
          (px - camera.position.x) * fx + (-py - camera.position.y) * -fy;
        point.set(px, -py, 0).project(camera);
        if (ahead > 0 && Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1) {
          seen++;
        }
      }
    }
    return seen / all;
  }

  it("its exit zone stays on screen with the chase camera all through its warning (speeds, bends, phases)", () => {
    // (a phone held across (844×390), a wide screen, a tablet)
    const screens = [844 / 390, 16 / 9, 4 / 3];
    const worst: number[] = [];
    for (const aspect of screens) {
      const camera = new PerspectiveCamera(HUB_VIEW_FOV.chase, aspect, 1, 4000);
      for (const hp of [SERPENT_HP, 6, 2]) {
        for (const speed of [0, 0.8, 1.6, 2.6, 3.6]) {
          // (degrees a tick: straight on, a bend each way, a tight one)
          for (const turnDeg of [0, 1.2, -1.2, 2.5]) {
            // (a bend held through the warning up to a quarter turn: further, a
            // U-turn, it has got away from it anyway)
            const warn = SERPENT_PHASES[serpentPhase(hp)].warn;
            if (Math.abs(turnDeg) * (warn / STEP) > 95) {
              continue;
            }
            now = 0;
            const turn = (turnDeg * Math.PI) / 180;
            let a = 0.4;
            prey = {
              x: 1000,
              y: 1000,
              vx: Math.sin(a) * speed,
              vy: Math.cos(a) * speed,
              airborne: false,
              heading: a,
              turn: speed > 0 ? turn : 0,
            };
            const serpent = new SandSerpent(
              { ...ARENA, radius: 5000 },
              -FIRST_DIVE + STEP,
              fixed(0.5)
            );
            serpent.hp = hp;
            let low = 1;
            let first = -1;
            // (the kart driving on, turning as it turned, through the warning)
            for (let t = 0; t < 3000; t += STEP) {
              now += STEP;
              serpent.tick(now, prey);
              if (serpent.state === "warn") {
                const share = onScreen(camera, prey.x, prey.y, a, serpent.exit);
                if (first < 0) {
                  first = share;
                }
                low = Math.min(low, share);
              } else {
                if (first >= 0) {
                  break;
                }
              }
              if (speed > 0) {
                a += turn;
                prey = {
                  ...prey,
                  x: prey.x + Math.sin(a) * speed,
                  y: prey.y + Math.cos(a) * speed,
                  vx: Math.sin(a) * speed,
                  vy: Math.cos(a) * speed,
                  heading: a,
                };
              }
            }
            // (whole as it shows, most of it to the last moment)
            expect(
              first,
              `${aspect} ${hp} ${speed} ${turnDeg}`
            ).toBeGreaterThanOrEqual(0.95);
            worst.push(low);
            expect(
              low,
              `${aspect} ${hp} ${speed} ${turnDeg}`
            ).toBeGreaterThanOrEqual(0.75);
          }
        }
      }
    }
    expect(Math.min(...worst)).toBeGreaterThan(0.7);
  });

  it("its body is hit in 3D where it is: in the air, not on the ground under it", () => {
    const serpent = new SandSerpent(ARENA, now, fixed(0.3));
    expect(serpent.struck(serpent.exit.x, serpent.exit.y, 3, 6)).toBe(false);
    run(serpent, 10_000, (e) => e.emerged);
    // (its head out, high on its arc)
    run(serpent, 600);
    const target = serpent.target()!;
    const head = serpent.parts[0];
    expect(head.out).toBe(true);
    expect([target.x, target.y]).toEqual([head.x, head.y]);
    expect(target.z).toBeGreaterThan(20);
    expect(serpent.struck(target.x, target.y, target.z, 6)).toBe(true);
    // (under it on the ground: nothing; beside it: nothing)
    expect(serpent.struck(target.x, target.y, 3, 6)).toBe(false);
    expect(serpent.struck(target.x + 40, target.y, target.z, 6)).toBe(false);
    // (back under the sand: nothing)
    run(serpent, 10_000, () => serpent.state === "buried");
    expect(serpent.target()).toBeNull();
    expect(serpent.struck(target.x, target.y, target.z, 6)).toBe(false);
  });
});
