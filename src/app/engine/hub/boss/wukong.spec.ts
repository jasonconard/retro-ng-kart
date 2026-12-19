import { BossPrey } from "./boss-foe";
import {
  BOLT_GAP,
  BOLT_RADIUS,
  BOLT_WARN,
  BOULDER_RADIUS,
  BOULDER_WARN,
  BUBBLES,
  BURN_COUNT,
  BURN_FIRST,
  BURN_RADIUS,
  BURN_TIME,
  BURN_WARN,
  CLONE_GONE,
  DANGER_CAP,
  GROUND_TIME,
  PASSAGE_GAP,
  SPIKE_BLOCK,
  SPIKE_RADIUS,
  SPIKE_STAND,
  SPIKE_WARN,
  CLOUD_Z,
  FIRST_MOVE,
  PERCH_TIME,
  RECOVER_TIME,
  STAFF_ARC,
  STAFF_READY,
  STAFF_REACH,
  WUKONG_HP,
  WUKONG_MISSILE_DAMAGE,
  WUKONG_NOTCHES,
  WUKONG_PHASES,
  Wukong,
  WukongBody,
  WukongEvents,
  boltTargets,
  burnTargets,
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

  it("has four phases, notched at 90, 60 and 30 % (phase 1: two hits) of his health", () => {
    expect(WUKONG_PHASES).toHaveLength(4);
    expect(WUKONG_NOTCHES).toEqual([0.9, 0.6, 0.3]);
    expect(WUKONG_PHASES.map((phase) => phase.from)).toEqual([
      1, 0.9, 0.6, 0.3,
    ]);
    expect(wukongPhase(WUKONG_HP)).toBe(0);
    expect(wukongPhase(WUKONG_HP * 0.9 + 1)).toBe(0);
    expect(wukongPhase(WUKONG_HP * 0.9)).toBe(1);
    expect(wukongPhase(WUKONG_HP * 0.6)).toBe(2);
    expect(wukongPhase(WUKONG_HP * 0.3)).toBe(3);
    expect(wukongPhase(1)).toBe(3);
    // (phase 1 is two missiles long)
    expect(wukongPhase(WUKONG_HP - WUKONG_MISSILE_DAMAGE)).toBe(0);
    expect(wukongPhase(WUKONG_HP - 2 * WUKONG_MISSILE_DAMAGE)).toBe(1);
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
        [1, WUKONG_HP * 0.9],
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
      // (a cast, a perch, over and over: often on the bamboos)
      expect(first.perches).toBeGreaterThanOrEqual(4);
      expect(Math.abs(first.casts - first.perches)).toBeLessThanOrEqual(1);
      const second = count(WUKONG_HP * 0.9);
      expect(second.staffs).toBeGreaterThanOrEqual(3);
      expect(second.casts).toBeGreaterThanOrEqual(3);
      expect(second.perches).toBeGreaterThanOrEqual(3);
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
      wukong.hp = WUKONG_HP * 0.9;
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
      wukong.hp = WUKONG_HP * 0.9;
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
      wukong.hp = WUKONG_HP * 0.9 + 1;
      run(wukong, 40_000, (e) => e.perched);
      expect(wukong.hit(5, now)).toBe(true);
      expect(wukong.hp).toBe(WUKONG_HP * 0.9);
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
      // (phase 4: the true one in his window, among his clones)
      run(wukong, 60_000, () => wukong.real.weak());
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

  describe("phase 3: fierce, levitating", () => {
    const PHASE_3 = WUKONG_HP * 0.6;

    it("lays embers on the kart's way: BURN_WARN smouldering, then BURN_TIME burning", () => {
      const wukong = new Wukong(ARENA, 0, sequence(4));
      wukong.hp = PHASE_3;
      prey = { ...prey, vx: 0, vy: 2.2 };
      run(wukong, 20_000, (e) => e.cast && wukong.real.spell === "burn");
      expect(wukong.real.spell).toBe("burn");
      expect(wukong.burns.length).toBeGreaterThan(0);
      expect(wukong.burns.length).toBeLessThanOrEqual(BURN_COUNT);
      expect(wukong.bubble(now)).toBe(BUBBLES.burn);
      const burn = wukong.burns[0];
      expect(burn.at - now).toBeCloseTo(BURN_WARN, 0);
      expect(burn.until - burn.at).toBe(BURN_TIME);
      // (ahead of the kart, in its way: never on it)
      expect(burn.y - prey.y).toBeGreaterThan(BURN_RADIUS);
    });

    it("burns a kart in them a heart a second (the first BURN_FIRST in), none outside or in the air", () => {
      for (const where of ["in", "out", "air"] as const) {
        now = 0;
        const wukong = new Wukong(ARENA, 0, sequence(4));
        wukong.hp = PHASE_3;
        wukong.burns.push({ x: 1000, y: 1000, at: 0, until: BURN_TIME });
        prey = {
          x: where === "out" ? 1000 + BURN_RADIUS + 2 : 1000,
          y: 1000,
          vx: 0,
          vy: 0,
          airborne: where === "air",
          heading: 0,
        };
        const events = run(wukong, 3000);
        const burns = events
          .map((e, i) => (e.burn ? (i + 1) * STEP : -1))
          .filter((t) => t >= 0);
        if (where !== "in") {
          expect(burns).toHaveLength(0);
          continue;
        }
        expect(burns).toHaveLength(3);
        expect(burns[0]).toBeGreaterThanOrEqual(BURN_FIRST - STEP);
        expect(burns[0]).toBeLessThanOrEqual(BURN_FIRST + 2 * STEP);
        expect(burns[1] - burns[0]).toBeCloseTo(1000, -2);
        // (no spin: a burn is no blow)
        expect(events.some((e) => e.rock)).toBe(false);
      }
    });

    it("never shuts the kart in: the embers and spikes keep PASSAGE_GAP apart and from the edge", () => {
      for (const [seed, hp] of [
        [1, PHASE_3],
        [2, PHASE_3],
        [3, WUKONG_HP * 0.3],
        [4, WUKONG_HP * 0.3],
      ]) {
        now = 0;
        const wukong = new Wukong(ARENA, 0, sequence(seed));
        wukong.hp = hp;
        let angle = 0;
        let lasting = 0;
        for (let t = 0; t < 90_000; t += STEP) {
          // (the kart round the arena)
          angle += 2.2 / 130;
          const x = ARENA.x + Math.cos(angle) * 130;
          const y = ARENA.y + Math.sin(angle) * 130;
          prey = {
            x,
            y,
            vx: x - prey.x,
            vy: y - prey.y,
            airborne: false,
            heading: Math.atan2(x - prey.x, y - prey.y),
          };
          now += STEP;
          const before = wukong.burns.length + wukong.spikes.length;
          wukong.tick(now, prey);
          const discs = wukong.lasting();
          lasting = Math.max(lasting, discs.length);
          // (no more warnings and zones than DANGER_CAP)
          expect(wukong.dangers()).toBeLessThanOrEqual(DANGER_CAP);
          for (const [i, a] of discs.entries()) {
            expect(
              Math.hypot(a.x - ARENA.x, a.y - ARENA.y) + a.r + PASSAGE_GAP
            ).toBeLessThanOrEqual(ARENA.radius + 1e-6);
            for (const b of discs.slice(i + 1)) {
              expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
                a.r + b.r + PASSAGE_GAP - 1e-6
              );
            }
          }
          // (a new one never on the kart)
          if (wukong.burns.length + wukong.spikes.length > before) {
            for (const disc of discs.slice(-1)) {
              expect(Math.hypot(disc.x - x, disc.y - y)).toBeGreaterThan(
                disc.r
              );
            }
          }
        }
        expect(lasting).toBeGreaterThanOrEqual(2);
      }
    });

    it("places embers aside when the way ahead is taken, never on one already there", () => {
      const kart: BossPrey = {
        x: 1000,
        y: 900,
        vx: 0,
        vy: 2.5,
        airborne: false,
        heading: 0,
      };
      const ahead = { x: 1000, y: 900 + 2.5 * 54 + 6, r: BURN_RADIUS };
      const targets = burnTargets(kart, 2, [ahead], ARENA, sequence(9));
      for (const at of targets) {
        expect(
          Math.hypot(at.x - ahead.x, at.y - ahead.y)
        ).toBeGreaterThanOrEqual(BURN_RADIUS * 2 + PASSAGE_GAP - 1e-6);
      }
    });

    it("raises rock spikes: a cracked circle SPIKE_WARN ahead, then a wall SPIKE_STAND long", () => {
      const wukong = new Wukong(ARENA, 0, sequence(6));
      wukong.hp = PHASE_3;
      prey = { ...prey, vx: 0, vy: 2.2 };
      run(wukong, 20_000, (e) => e.cast && wukong.real.spell === "spikes");
      expect(wukong.spikes).toHaveLength(1);
      const spikes = wukong.spikes[0];
      const castAt = now;
      expect(spikes.at - castAt).toBeCloseTo(SPIKE_WARN, 0);
      // (ahead of the kart, in its camera's view)
      expect(spikes.y - prey.y).toBeGreaterThan(SPIKE_RADIUS);
      // (no wall while it warns)
      expect(wukong.solid(spikes.x, spikes.y)).toBe(false);
      prey = { ...prey, vx: 0, vy: 0 };
      run(wukong, 2000, (e) => e.spikes.length > 0);
      expect(now - castAt).toBeGreaterThanOrEqual(SPIKE_WARN - STEP);
      expect(spikes.risen).toBe(true);
      // (a wall from outside, not for a kart caught in it: it drives out)
      expect(wukong.solid(spikes.x + SPIKE_BLOCK - 1, spikes.y, prey)).toBe(
        true
      );
      expect(
        wukong.solid(spikes.x, spikes.y, { x: spikes.x + 2, y: spikes.y })
      ).toBe(false);
      run(wukong, SPIKE_STAND + 100, () => wukong.spikes.length === 0);
      expect(wukong.spikes).toHaveLength(0);
      expect(now - spikes.at).toBeGreaterThanOrEqual(SPIKE_STAND - STEP);
      expect(wukong.solid(spikes.x, spikes.y)).toBe(false);
    });

    it("hits and throws out a kart standing on the spikes as they burst out", () => {
      const wukong = new Wukong(ARENA, 0, sequence(6));
      wukong.hp = PHASE_3;
      run(wukong, 100);
      wukong.spikes.push({
        x: 1003,
        y: 900,
        at: now + 50,
        until: now + 50 + SPIKE_STAND,
        risen: false,
      });
      const events = run(wukong, 200, (e) => e.spikes.length > 0);
      const hit = events.at(-1)!;
      expect(hit.rock).toBe(true);
      // (away from their middle: to -x)
      expect(hit.knock!.x).toBeLessThan(0);
    });

    it("lands on the ground after a salvo: GROUND_TIME TOUCHABLE, hurt there", () => {
      const wukong = new Wukong(ARENA, 0, sequence(8));
      wukong.hp = PHASE_3;
      run(wukong, 60_000, (e) => e.landed);
      expect(wukong.state).toBe("grounded");
      expect(wukong.weak()).toBe(true);
      expect(wukong.bubble(now)).toBe(BUBBLES.land);
      expect(wukong.weakTargets()).toHaveLength(1);
      const landedAt = now;
      expect(wukong.hit(1, now)).toBe(true);
      expect(wukong.hp).toBe(PHASE_3 - 1);
      run(wukong, GROUND_TIME + 500, () => !wukong.weak());
      expect(now - landedAt).toBeGreaterThanOrEqual(GROUND_TIME - STEP);
    });
  });

  describe("phase 4: three Wukong", () => {
    const PHASE_4 = WUKONG_HP * 0.3;

    /** Phase 4 begun, its pause over */
    const fourth = (seed: number) => {
      const wukong = new Wukong(ARENA, 0, sequence(seed));
      wukong.hp = PHASE_4;
      const events = run(wukong, 100);
      expect(events.some((e) => e.split)).toBe(true);
      return wukong;
    };

    /** A body put on the ground in its window, in front of the kart */
    const ground = (body: WukongBody, x: number) => {
      body.state = "grounded";
      body.since = now;
      body.until = now + GROUND_TIME;
      body.x = x;
      body.y = 960;
      body.z = 2;
    };

    it("splits in three, one of them the true one, the same to the eye", () => {
      const wukong = fourth(3);
      expect(wukong.bodies).toHaveLength(3);
      expect(wukong.bodies.filter((body) => body.real)).toHaveLength(1);
      expect(wukong.radarMarks(now).others).toHaveLength(2);
      // (the true one's place among them drawn: not always the first; seeds whose
      // first draw is no tiny number)
      const places = new Set(
        [1e8, 3e8, 5e8, 7e8, 9e8, 12e8].map((seed) =>
          fourth(seed).bodies.findIndex((body) => body.real)
        )
      );
      expect(places.size).toBeGreaterThan(1);
    });

    it("a clone touched in his window vanishes CLONE_GONE, the boss keeps his health; the true one loses it", () => {
      const wukong = fourth(5);
      const clone = wukong.bodies.find((body) => !body.real)!;
      const real = wukong.real;
      ground(clone, 970);
      ground(real, 1030);
      // (both in their windows: two sights, none told apart)
      expect(wukong.weakTargets()).toHaveLength(2);
      const chest = { x: clone.x, y: clone.y, z: clone.z + 7 };
      expect(wukong.struck(chest.x, chest.y, chest.z, 1)).toBe(true);
      expect(wukong.hit(1, now)).toBe(false);
      expect(wukong.hp).toBe(PHASE_4);
      expect(clone.state).toBe("gone");
      expect(wukong.present()).toHaveLength(2);
      expect(wukong.tag(now)?.text).toBe("CLONE · disparaît 10 s");
      expect(wukong.puffs.some((puff) => puff.violet)).toBe(true);
      expect(run(wukong, 1).some((e) => e.vanish)).toBe(true);
      // (gone: nothing reaches him)
      expect(wukong.struck(chest.x, chest.y, chest.z, 1)).toBe(false);
      // (the true one in his window: hurt)
      expect(wukong.struck(real.x, real.y, real.z + 7, 1)).toBe(true);
      expect(wukong.hit(1, now)).toBe(true);
      expect(wukong.hp).toBe(PHASE_4 - 1);
      // (back CLONE_GONE later, in smoke)
      run(wukong, CLONE_GONE - 200);
      expect(clone.state).toBe("gone");
      run(wukong, 400);
      expect(clone.present).toBe(true);
    });

    it("parries out of the windows, the clones as the true one", () => {
      const wukong = fourth(5);
      const clone = wukong.bodies.find((body) => !body.real)!;
      clone.state = "roam";
      expect(wukong.hitBody(clone, 1, now)).toBe(false);
      expect(clone.present).toBe(true);
      expect(clone.parriedAt).toBe(now);
    });

    it("homes a missile on the one it heads to", () => {
      const wukong = fourth(5);
      for (const [i, body] of wukong.bodies.entries()) {
        body.x = 900 + i * 100;
        body.y = 1100;
      }
      for (const body of wukong.bodies) {
        const target = wukong.target({
          x: 1000,
          y: 900,
          vx: body.x - 1000,
          vy: body.y - 900,
        })!;
        expect(target.x).toBe(body.x);
      }
    });

    it("attacks all at once, never two staffs at once, never past DANGER_CAP; vanishes and swaps", () => {
      const wukong = fourth(7);
      let together = 0;
      let teleports = 0;
      let swaps = 0;
      const moves = new Set<string>();
      let angle = 0;
      for (let t = 0; t < 120_000; t += STEP) {
        angle += 2.2 / 130;
        const x = ARENA.x + Math.cos(angle) * 130;
        const y = ARENA.y + Math.sin(angle) * 130;
        prey = {
          x,
          y,
          vx: x - prey.x,
          vy: y - prey.y,
          airborne: false,
          heading: Math.atan2(x - prey.x, y - prey.y),
        };
        now += STEP;
        const events = wukong.tick(now, prey);
        teleports += events.teleport ? 1 : 0;
        swaps += events.swap ? 1 : 0;
        const busy = wukong.bodies.filter(
          (body) => body.state === "cast" || body.striking
        );
        if (busy.length >= 2) {
          together++;
        }
        for (const body of busy) {
          moves.add(body.state === "cast" ? body.spell : "staff");
        }
        expect(
          wukong.bodies.filter((body) => body.striking).length
        ).toBeLessThanOrEqual(1);
        expect(wukong.dangers()).toBeLessThanOrEqual(DANGER_CAP);
      }
      expect(together).toBeGreaterThan(0);
      expect(teleports).toBeGreaterThan(0);
      expect(swaps).toBeGreaterThan(0);
      expect([...moves].sort()).toEqual(
        ["bolts", "boulders", "burn", "spikes", "staff"].sort()
      );
    });

    it("drops exploding boulders: BOULDER_WARN of shadow, then a blow in BOULDER_RADIUS", () => {
      const wukong = fourth(5);
      wukong.boulders.push({
        x: 1000,
        y: 900,
        at: now + BOULDER_WARN,
        fallen: false,
      });
      prey = { ...prey, x: 1000 + BOULDER_RADIUS - 2, y: 900 };
      const events = run(
        wukong,
        BOULDER_WARN + 100,
        (e) => e.boulders.length > 0
      );
      expect(events.at(-1)?.rock).toBe(true);
      expect(events.slice(0, -1).some((e) => e.boulders.length > 0)).toBe(
        false
      );
    });

    it("swaps places: two of them exchange where they are", () => {
      const wukong = fourth(5);
      run(wukong, 60_000, (e) => e.swap);
      // (two puffs at once, where each of them now is)
      const last = wukong.puffs.filter((puff) => puff.at === now);
      expect(last.length).toBeGreaterThanOrEqual(2);
    });
  });
});
