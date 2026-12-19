import { BossPrey } from "./boss-foe";
import {
  BOLT_GAP,
  BOLT_RADIUS,
  BOLT_WARN,
  BUBBLES,
  CLOUD_Z,
  FIRST_MOVE,
  PERCH_TIME,
  RECOVER_TIME,
  STAFF_ARC,
  STAFF_READY,
  STAFF_REACH,
  WUKONG_HP,
  WUKONG_NOTCHES,
  WUKONG_PHASES,
  Wukong,
  WukongEvents,
  boltTargets,
  fallbackPerches,
  inStaffArc,
  wukongPhase,
} from "./wukong";
import { AIM_CONE, AIM_NEAR } from "./sand-serpent";

const STEP = 1000 / 60;
const ARENA = { x: 1000, y: 1000, radius: 230 };

/** A random that always gives the same */
const fixed = (value: number) => () => value;

/** A random that goes round its values (a seeded sequence) */
function sequence(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

describe("Wukong", () => {
  let now: number;
  let prey: BossPrey;

  beforeEach(() => {
    now = 0;
    prey = { x: 1000, y: 900, vx: 0, vy: 0, airborne: false, heading: 0 };
  });

  /** Steps until `until` (or the limit), every step's events gathered */
  function run(
    wukong: Wukong,
    ms: number,
    until?: (events: WukongEvents) => boolean
  ): WukongEvents[] {
    const all: WukongEvents[] = [];
    for (let t = 0; t < ms; t += STEP) {
      now += STEP;
      const events = wukong.tick(now, prey);
      all.push(events);
      if (until?.(events)) {
        break;
      }
    }
    return all;
  }

  it("has four phases, notched at 75, 50 and 25 % of his health", () => {
    expect(WUKONG_PHASES).toHaveLength(4);
    expect(WUKONG_NOTCHES).toEqual([0.75, 0.5, 0.25]);
    expect(WUKONG_PHASES.map((phase) => phase.from)).toEqual([
      1, 0.75, 0.5, 0.25,
    ]);
    expect(wukongPhase(WUKONG_HP)).toBe(0);
    expect(wukongPhase(WUKONG_HP * 0.75 + 1)).toBe(0);
    expect(wukongPhase(WUKONG_HP * 0.75)).toBe(1);
    expect(wukongPhase(WUKONG_HP * 0.5)).toBe(2);
    expect(wukongPhase(WUKONG_HP * 0.25)).toBe(3);
    expect(wukongPhase(1)).toBe(3);
    // (phases 1-2 on his cloud, phases 3-4 levitating)
    expect(WUKONG_PHASES.map((phase) => phase.form)).toEqual([
      "cloud",
      "cloud",
      "levitate",
      "levitate",
    ]);
  });

  describe("bolts", () => {
    it("falls one ahead of the kart, in the camera's view; the others apart, inside", () => {
      for (const heading of [0, 1.2, -2.5]) {
        const kart: BossPrey = {
          x: 1000,
          y: 1000,
          vx: Math.sin(heading) * 2.5,
          vy: Math.cos(heading) * 2.5,
          airborne: false,
          heading,
        };
        for (const count of [2, 3]) {
          const targets = boltTargets(kart, count, ARENA, sequence(7));
          expect(targets).toHaveLength(count);
          const first = targets[0];
          const dx = first.x - kart.x;
          const dy = first.y - kart.y;
          const along = dx * Math.sin(heading) + dy * Math.cos(heading);
          const across = dx * Math.cos(heading) - dy * Math.sin(heading);
          expect(along).toBeGreaterThanOrEqual(AIM_NEAR - 1e-6);
          expect(Math.abs(Math.atan2(across, along))).toBeLessThanOrEqual(
            AIM_CONE + 1e-6
          );
          for (const [i, a] of targets.entries()) {
            expect(Math.hypot(a.x - ARENA.x, a.y - ARENA.y)).toBeLessThan(
              ARENA.radius
            );
            for (const b of targets.slice(i + 1)) {
              expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
                BOLT_GAP - 1e-6
              );
            }
          }
        }
      }
    });

    it("casts his phase's bolts: 2 in phase 1, 3 in phase 2, their warning BOLT_WARN", () => {
      for (const [phase, hp] of [
        [0, WUKONG_HP],
        [1, WUKONG_HP * 0.75],
      ]) {
        now = 0;
        const wukong = new Wukong(ARENA, 0, sequence(3));
        wukong.hp = hp;
        run(wukong, 500);
        const events = run(wukong, 10_000, (e) => e.cast);
        expect(events.at(-1)?.cast).toBe(true);
        expect(wukong.state).toBe("cast");
        expect(wukong.bolts).toHaveLength(WUKONG_PHASES[phase].bolts);
        const castAt = now;
        const fell = run(wukong, 3000, (e) => e.bolts.length > 0);
        expect(now - castAt).toBeGreaterThanOrEqual(BOLT_WARN - STEP);
        expect(now - castAt).toBeLessThanOrEqual(BOLT_WARN + STEP);
        expect(fell.at(-1)?.bolts).toHaveLength(WUKONG_PHASES[phase].bolts);
      }
    });

    it("hits a kart standing in one as it falls, not one beside it", () => {
      for (const inside of [true, false]) {
        now = 0;
        const wukong = new Wukong(ARENA, 0, sequence(5));
        run(wukong, 10_000, (e) => e.cast);
        const bolt = wukong.bolts[0];
        prey = {
          ...prey,
          x: bolt.x + (inside ? BOLT_RADIUS * 0.5 : BOLT_RADIUS * 1.3),
          y: bolt.y,
        };
        // (none of the others under it)
        wukong.bolts.splice(1);
        const events = run(wukong, 2000, (e) => e.bolts.length > 0);
        expect(events.at(-1)?.rock).toBe(inside);
      }
    });

    it("keeps his cadence: phase 1 casts and perches, never his staff; phase 2 raises it", () => {
      const count = (hp: number) => {
        now = 0;
        const wukong = new Wukong(ARENA, 0, sequence(11));
        wukong.hp = hp;
        const events = run(wukong, 40_000);
        return {
          casts: events.filter((e) => e.cast).length,
          perches: events.filter((e) => e.perched).length,
          staffs: events.filter((e) => e.ready).length,
        };
      };
      const first = count(WUKONG_HP);
      expect(first.staffs).toBe(0);
      expect(first.casts).toBeGreaterThanOrEqual(4);
      expect(first.perches).toBeGreaterThanOrEqual(2);
      // (two casts for a perch)
      expect(first.casts).toBeGreaterThanOrEqual(first.perches * 2 - 1);
      const second = count(WUKONG_HP * 0.75);
      expect(second.staffs).toBeGreaterThanOrEqual(3);
      expect(second.casts).toBeGreaterThanOrEqual(3);
      expect(second.perches).toBeGreaterThanOrEqual(1);
      // (more blows: his staff's on top of the bolts)
      expect(second.casts + second.staffs).toBeGreaterThan(first.casts);
    });
  });

  describe("staff", () => {
    it("reaches STAFF_REACH in an arc of STAFF_ARC in front of him only", () => {
      const at = { x: 0, y: 0 };
      // (facing +y)
      expect(inStaffArc(at, 0, { x: 0, y: STAFF_REACH - 1 })).toBe(true);
      expect(inStaffArc(at, 0, { x: 0, y: STAFF_REACH + 1 })).toBe(false);
      const edge = STAFF_ARC / 2;
      const r = STAFF_REACH * 0.8;
      expect(
        inStaffArc(at, 0, {
          x: Math.sin(edge - 0.05) * r,
          y: Math.cos(edge - 0.05) * r,
        })
      ).toBe(true);
      expect(
        inStaffArc(at, 0, {
          x: Math.sin(edge + 0.05) * r,
          y: Math.cos(edge + 0.05) * r,
        })
      ).toBe(false);
      // (behind him, beside him: safe)
      expect(inStaffArc(at, 0, { x: 0, y: -10 })).toBe(false);
      expect(inStaffArc(at, 0, { x: 15, y: 0 })).toBe(false);
      // (turned: its arc with him)
      expect(inStaffArc(at, Math.PI / 2, { x: 15, y: 0 })).toBe(true);
      expect(inStaffArc(at, Math.PI / 2, { x: 0, y: 15 })).toBe(false);
    });

    it("raises his staff STAFF_READY before sweeping it: no blow meanwhile; a kart in front hit and thrown back", () => {
      now = 0;
      const wukong = new Wukong(ARENA, 0, sequence(2));
      wukong.hp = WUKONG_HP * 0.75;
      const before = run(wukong, 30_000, (e) => e.ready);
      expect(before.at(-1)?.ready).toBe(true);
      expect(before.some((e) => e.rock)).toBe(false);
      // (no bolts left on the way: only the staff here)
      wukong.bolts.splice(0);
      expect(wukong.state).toBe("ready");
      expect(wukong.z).toBeLessThan(CLOUD_Z / 2);
      expect(wukong.bubble(now)).toBe(BUBBLES.staff);
      const readyAt = now;
      const during = run(wukong, 3000, (e) => e.swing);
      expect(during.slice(0, -1).some((e) => e.rock)).toBe(false);
      expect(now - readyAt).toBeGreaterThanOrEqual(STAFF_READY - STEP);
      expect(now - readyAt).toBeLessThanOrEqual(STAFF_READY + STEP);
      // (the kart standing in front of him: hit, thrown away from him)
      const blow = run(wukong, 1000, (e) => e.rock);
      const hit = blow.at(-1)!;
      expect(hit.rock).toBe(true);
      expect(hit.knock).not.toBeNull();
      const away =
        hit.knock!.x * (prey.x - wukong.x) + hit.knock!.y * (prey.y - wukong.y);
      expect(away).toBeGreaterThan(0);
      // (then out of breath: he can be hurt)
      run(wukong, 1000, () => wukong.state === "recover");
      expect(wukong.state).toBe("recover");
      expect(wukong.weak()).toBe(true);
      const recoverAt = now;
      run(wukong, 3000, () => !wukong.weak());
      expect(now - recoverAt).toBeGreaterThanOrEqual(RECOVER_TIME - STEP);
    });

    it("misses a kart that got behind him", () => {
      now = 0;
      const wukong = new Wukong(ARENA, 0, sequence(2));
      wukong.hp = WUKONG_HP * 0.75;
      run(wukong, 30_000, (e) => e.ready);
      wukong.bolts.splice(0);
      run(wukong, 3000, (e) => e.swing);
      // (behind him at once, as the sweep begins)
      prey = {
        ...prey,
        x: wukong.x - Math.sin(wukong.facing) * 10,
        y: wukong.y - Math.cos(wukong.facing) * 10,
      };
      const blow = run(wukong, 1000, () => wukong.state === "recover");
      expect(blow.some((e) => e.rock)).toBe(false);
    });
  });

  describe("weakness", () => {
    it("parries the objects out of his windows; perched, he is hurt", () => {
      const wukong = new Wukong(ARENA, 0, fixed(0.4));
      run(wukong, FIRST_MOVE + 100);
      expect(wukong.weak()).toBe(false);
      expect(wukong.hit(1, now)).toBe(false);
      expect(wukong.hp).toBe(WUKONG_HP);
      expect(wukong.parriedAt).toBe(now);
      expect(wukong.bubble(now)).toBe(BUBBLES.parry);
      run(wukong, 40_000, (e) => e.perched);
      expect(wukong.state).toBe("perched");
      expect(wukong.weak()).toBe(true);
      const perchedAt = now;
      expect(wukong.hit(1, now)).toBe(true);
      expect(wukong.hp).toBe(WUKONG_HP - 1);
      // (one blast counted once)
      expect(wukong.hit(1, now + 10)).toBe(false);
      run(wukong, PERCH_TIME + 200, () => !wukong.weak());
      expect(now - perchedAt).toBeGreaterThanOrEqual(PERCH_TIME - STEP);
      expect(wukong.hit(1, now + 1000)).toBe(false);
    });

    it("never goes past a notch at once: a phase begins, he flies up out of reach", () => {
      const wukong = new Wukong(ARENA, 0, fixed(0.4));
      wukong.hp = WUKONG_HP * 0.75 + 1;
      run(wukong, 40_000, (e) => e.perched);
      expect(wukong.hit(5, now)).toBe(true);
      expect(wukong.hp).toBe(WUKONG_HP * 0.75);
      expect(wukong.phase).toBe(1);
      const events = run(wukong, 100);
      expect(events.some((e) => e.phase)).toBe(true);
      expect(wukong.state).toBe("phase");
      expect(wukong.weak()).toBe(false);
    });

    it("dies at 0 in his last phase", () => {
      const wukong = new Wukong(ARENA, 0, fixed(0.4));
      wukong.hp = 1;
      run(wukong, 100);
      run(wukong, 60_000, () => wukong.weak());
      expect(wukong.hit(2, now)).toBe(true);
      const events = run(wukong, 100);
      expect(events.some((e) => e.died)).toBe(true);
      expect(wukong.state).toBe("dead");
      expect(wukong.target()).toBeNull();
    });

    it("is touched in 3D: his body where he stands, not under his cloud", () => {
      const wukong = new Wukong(ARENA, 0, fixed(0.4));
      run(wukong, 100);
      const target = wukong.target()!;
      expect(target.z).toBeGreaterThan(CLOUD_Z);
      expect(wukong.struck(target.x, target.y, target.z, 1)).toBe(true);
      expect(wukong.struck(target.x, target.y, 2, 1)).toBe(false);
      // (a blast on the ground does not reach him on his cloud)
      expect(wukong.reached(wukong.x, wukong.y, 20)).toBe(false);
    });
  });

  it("makes perches round an arena that has none", () => {
    const perches = fallbackPerches(ARENA);
    expect(perches.length).toBeGreaterThanOrEqual(4);
    for (const perch of perches) {
      const dist = Math.hypot(perch.x - ARENA.x, perch.y - ARENA.y);
      expect(dist).toBeLessThan(ARENA.radius);
      expect(perch.h).toBeGreaterThan(CLOUD_Z);
    }
    const own = [{ x: 1, y: 2, h: 40 }];
    expect(new Wukong({ ...ARENA, perches: own }, 0).perches).toEqual(own);
  });
});
