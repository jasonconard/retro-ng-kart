import { BossPrey } from "../boss/boss-foe";
import {
  BOULDER_WARN,
  GUARDIAN_HP,
  Guardian,
  SHOCK_REACH,
  SHOCK_TIME,
  SLAM_WINDUP,
  SPRING_DAMAGE,
} from "./guardian";

const ARENA = { x: 1000, y: 1000, radius: 250 };

function prey(x: number, y: number, airborne = false): BossPrey {
  return { x, y, vx: 0, vy: 0, airborne };
}

/** The guardian run tick by tick (60 a second) for `ms`, the kart at `at` */
function run(
  foe: Guardian,
  from: number,
  ms: number,
  at: (now: number) => BossPrey
) {
  const events = [];
  for (let t = from; t <= from + ms; t += 1000 / 60) {
    events.push({ t, ...foe.tick(t, at(t)) });
  }
  return events;
}

describe("guardian: the Basin Guardian", () => {
  it("wakes, stalks, then winds up and charges through to the wall", () => {
    const foe = new Guardian(ARENA, 0, () => 0.5);
    run(foe, 0, 1500, () => prey(1000, 1150));
    expect(foe.state).toBe("wake");
    const events = run(foe, 1500, 2500, () => prey(1000, 1150));
    expect(events.some((e) => e.windup)).toBe(true);
    expect(["windup", "charge", "stagger"]).toContain(foe.state);
    // (the charge's end: the arena's edge past the kart)
    expect(foe.goal.y).toBeGreaterThan(1150);
  });

  it("hits a kart on its way, misses one that drifted aside", () => {
    const hitter = new Guardian(ARENA, 0, () => 0.5);
    const hit = run(hitter, 0, 6000, () => prey(1000, 1150));
    // (one heart only, no somersault: a plain blow, the kart thrown aside)
    const blow = hit.find((e) => e.rock);
    expect(blow).toBeDefined();
    expect(hit.some((e) => e.heavy)).toBe(false);
    expect(Math.hypot(blow!.knock!.x, blow!.knock!.y)).toBeGreaterThan(5);
    // (the kart moves aside as soon as the windup starts)
    const dodger = new Guardian(ARENA, 0, () => 0.5);
    let aside = false;
    let charged = false;
    const missed = run(dodger, 0, 5200, (t) => {
      if (dodger.state === "charge") {
        aside = true;
        charged = true;
      }
      return aside ? prey(1140, 1150 + (t % 2)) : prey(1000, 1150);
    }).filter((e) => e.t < 4000);
    expect(charged).toBe(true);
    expect(missed.some((e) => e.heavy || e.rock)).toBe(false);
  });

  it("crashes into the wall, staggers to the middle, stunned: then it can be hurt", () => {
    const foe = new Guardian(ARENA, 0, () => 0.5);
    let weakAt = -1;
    for (let t = 0; t < 12_000 && weakAt < 0; t += 1000 / 60) {
      foe.tick(t, prey(1200, 1000, true));
      if (foe.weak()) {
        weakAt = t;
      }
    }
    expect(weakAt).toBeGreaterThan(0);
    // (not weak: a missile does nothing; weak: one heart)
    const fresh = new Guardian(ARENA, 0);
    expect(fresh.struckBy("missile", 10)).toBe(false);
    const before = foe.hp;
    expect(foe.struckBy("missile", weakAt)).toBe(true);
    expect(foe.hp).toBe(before - 1);
    // (staggering back: in the middle at last, still weak)
    run(foe, weakAt, 2500, () => prey(1200, 1000, true));
    expect(Math.hypot(foe.x - ARENA.x, foe.y - ARENA.y)).toBeLessThan(2);
    expect(foe.state).toBe("stunned");
  });

  it("takes a jump that lands on it, stunned, harder than an object", () => {
    const foe = new Guardian(ARENA, 0);
    foe.state = "stunned";
    foe.since = 0;
    foe.x = ARENA.x;
    foe.y = ARENA.y;
    // (a jump over it: counted once, then the kart lands)
    const first = foe.tick(10, prey(1010, 1000, true));
    const again = foe.tick(20, prey(1005, 1000, true));
    expect(first.stomped).toBe(true);
    expect(again.stomped).toBe(false);
    expect(foe.hp).toBe(GUARDIAN_HP - SPRING_DAMAGE);
    foe.tick(30, prey(1200, 1000, false));
    expect(foe.tick(40, prey(1010, 1000, true)).stomped).toBe(true);
  });

  it("slams: its shockwave hits a kart on the ground, not one in the air", () => {
    const make = () => {
      const foe = new Guardian(ARENA, 0);
      foe.state = "slam";
      foe.since = 0;
      foe.shock = { x: ARENA.x, y: ARENA.y };
      return foe;
    };
    const at = ARENA.x + SHOCK_REACH * 0.5;
    const ground = make();
    const hits = run(ground, 0, SLAM_WINDUP + SHOCK_TIME, () =>
      prey(at, ARENA.y)
    );
    expect(hits.filter((e) => e.rock).length).toBe(1);
    expect(hits.some((e) => e.slammed)).toBe(true);
    // (a plain hop as the cue shows: over it)
    const hop = make();
    let cued = -1;
    let struck = false;
    for (let t = 0; t < SLAM_WINDUP + SHOCK_TIME; t += 1000 / 60) {
      const hopping = cued >= 0 && t - cued > 250 && t - cued < 420;
      const e = hop.tick(t, { ...prey(at, ARENA.y), hopping });
      cued = cued < 0 && e.jump ? t : cued;
      struck ||= e.rock;
    }
    expect(cued).toBeGreaterThan(SLAM_WINDUP);
    expect(struck).toBe(false);
    const air = make();
    const none = run(air, 0, SLAM_WINDUP + SHOCK_TIME, () =>
      prey(at, ARENA.y, true)
    );
    expect(none.some((e) => e.rock)).toBe(false);
  });

  it("warns long before its slam, its shockwave slow enough to jump", () => {
    // (a clear sign: over a second and a half of fists up; the wave under 2 px a tick:
    // a small ramp's jump, ~38 ticks in the air, clears its band)
    expect(SLAM_WINDUP).toBeGreaterThanOrEqual(1500);
    const perTick = SHOCK_REACH / SHOCK_TIME / 0.06;
    expect(perTick).toBeLessThan(2);
    const foe = new Guardian(ARENA, 0);
    foe.state = "slam";
    foe.since = 0;
    expect(foe.shockRadius(SLAM_WINDUP - 10)).toBe(0);
    expect(foe.windupShare(SLAM_WINDUP / 2)).toBeCloseTo(0.5);
    expect(foe.bubble(100)).toContain("sauter");
  });

  it("throws rocks from its second phase, their shadows first", () => {
    const foe = new Guardian(ARENA, 0, () => 0.3);
    foe.hp = Math.floor(GUARDIAN_HP * (2 / 3));
    expect(foe.phase).toBe(1);
    let thrownAt = -1;
    for (let t = 0; t < 20_000 && thrownAt < 0; t += 1000 / 60) {
      // (out of its way: in the air, it never touches the kart)
      if (foe.tick(t, prey(1100, 1100, true)).thrown) {
        thrownAt = t;
      }
    }
    expect(thrownAt).toBeGreaterThan(0);
    expect(foe.boulders.length).toBe(2);
    expect(foe.boulders[0].at - thrownAt).toBeGreaterThanOrEqual(BOULDER_WARN);
  });

  it("dies at no health, its clocks moved by a pause", () => {
    const foe = new Guardian(ARENA, 0);
    foe.state = "stunned";
    foe.since = 0;
    foe.hp = 1;
    expect(foe.struckBy("rock", 5)).toBe(true);
    expect(foe.tick(10, prey(0, 0)).died).toBe(true);
    const paused = new Guardian(ARENA, 0);
    paused.shift(5000);
    expect(paused.since).toBe(5000);
  });
});
