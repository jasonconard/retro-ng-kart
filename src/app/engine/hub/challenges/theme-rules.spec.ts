import { describe, expect, it } from "vitest";
import type { TrialCourse } from "./challenge-courses";
import { HARD_TIMES, REFERENCE_TIMES } from "./challenge-times.data";
import { CHALLENGES, medalOf, timed } from "./challenge-catalog";
import {
  CHASE,
  COLLECT,
  ChaseRules,
  CollectRules,
  DELIVERY,
  DeliveryRules,
  DuelRules,
  ESCAPE,
  EscapeRules,
  ESCAPE_LOOK,
  KART_TOP,
  NightRules,
  PRECISION,
  PrecisionRules,
  RINGS,
  RingsRules,
  RoutePath,
  ThemeRules,
  ThemeSample,
  ThemeStep,
  padPoints,
  throughThemeRing,
} from "./theme-rules";
import { closedReason, isNight, themeRules } from "./theme-run";
import { THEME_TABLE } from "./theme-table";

/** Un tracé droit vers +y (cap 0), de `length` px, une porte tous les `every` px */
function straight(length: number, every = 0): TrialCourse {
  const path: [number, number][] = [];
  for (let s = 0; s <= length; s += 64) {
    path.push([0, s]);
  }
  if (path.at(-1)[1] !== length) {
    path.push([0, length]);
  }
  const gates = [];
  for (let s = every; every > 0 && s < length - 40; s += every) {
    gates.push({ x: 0, y: s, z: 0, rotation: 0, half: 40 });
  }
  return {
    from: "A",
    to: "B",
    start: { x: 0, y: 0, rotation: 0 },
    gates,
    finish: { x: 0, y: length, z: 0, rotation: 0, half: 40 },
    path,
    length,
  };
}

function sample(
  x: number,
  y: number,
  more: Partial<ThemeSample> = {}
): ThemeSample {
  return {
    x,
    y,
    h: 0,
    speed: 1.4,
    airborne: false,
    vz: 0,
    wallHits: 0,
    ...more,
  };
}

/** Le kart qui roule sur le tracé droit à `speed` px/s : la fin (ou rien après `max` s) */
function drive(
  rules: ThemeRules,
  speed: number,
  max = 120,
  more: (t: number) => Partial<ThemeSample> = () => ({})
): { step: ThemeStep; t: number } {
  const dt = 1 / 30;
  for (let t = dt; t <= max; t += dt) {
    const step = rules.step(sample(0, speed * t, more(t)), t, dt);
    if (step.done) {
      return { step, t };
    }
  }
  return { step: {}, t: max };
}

describe("theme rules", () => {
  it("measures a route and its rival's speeds (slower in the turns)", () => {
    const path = new RoutePath([
      [0, 0],
      [0, 200],
      [200, 200],
    ]);
    expect(path.length).toBeCloseTo(400, 0);
    expect(path.at(100)).toMatchObject({ x: 0, y: 100 });
    expect(path.progress(5, 150)).toBeCloseTo(150, 0);
    const speeds = path.speeds(80);
    expect(Math.min(...speeds)).toBeLessThan(80);
  });

  it("duel: faster than the champion wins (negative gap), too late gives up", () => {
    const route = straight(2400, 300);
    const fast = new DuelRules(route);
    const won = drive(fast, KART_TOP);
    expect(won.step.done?.value).toBeLessThan(0);
    expect(fast.state.rival).not.toBeNull();
    const slow = new DuelRules(route);
    const lost = drive(slow, 30, 200);
    expect(lost.step.done?.value).toBeNull();
  });

  it("chase: caught when close enough, escaped when too slow", () => {
    const route = straight(4000);
    const chase = new ChaseRules(route);
    expect(chase.thief.s).toBeCloseTo(CHASE.lead, 0);
    const caught = drive(chase, KART_TOP);
    expect(caught.step.done?.value).toBeGreaterThan(0);
    expect(drive(new ChaseRules(route), 70).step.done?.value).toBeNull();
    // (il part bien en vue, mais même un turbo sans fin ne le cueille pas au départ)
    const turbo = drive(new ChaseRules(route), KART_TOP * 1.6);
    expect(turbo.step.done?.value).toBeGreaterThan(3);
  });

  it("escape: reaching the shelter before the front, caught when it passes you", () => {
    const route = straight(4000);
    const escape = new EscapeRules(route);
    expect(escape.front).toBe(-ESCAPE.behind);
    const safe = drive(escape, KART_TOP);
    expect(safe.step.done?.value).toBeGreaterThan(0);
    expect(escape.state.front).not.toBeNull();
    expect(drive(new EscapeRules(route), 55).step.done?.value).toBeNull();
  });

  it("escape: its arrow follows the route ahead of the kart, the shelter at the end", () => {
    // (un tracé en L : vers +y puis vers +x ; l'abri au bout)
    const path: [number, number][] = [];
    for (let s = 0; s <= 1000; s += 50) path.push([0, s]);
    for (let s = 50; s <= 1000; s += 50) path.push([s, 1000]);
    const route = {
      ...straight(1000),
      path,
      length: 2000,
      finish: { x: 1000, y: 1000, z: 0, rotation: 90, half: 40 },
    };
    const escape = new EscapeRules(route);
    escape.step(sample(0, 100), 0.1, 1 / 60);
    // (200 px devant sur le tracé, pas l'abri en diagonale)
    expect(escape.state.aim).toEqual({ x: 0, y: 100 + ESCAPE_LOOK });
    // (roulé le long du tracé jusqu'à 50 px de l'abri : la flèche sur lui)
    let t = 0.1;
    for (const [x, y] of path.filter(([x, y]) => y > 100 && x < 960)) {
      t += 0.05;
      escape.step(sample(x, y), t, 1 / 60);
    }
    expect(escape.state.aim).toEqual({ x: 1000, y: 1000 });
  });

  it("delivery: each knock counts (once per cooldown), the cargo breaks at the limit", () => {
    const route = straight(800);
    const clean = drive(new DeliveryRules(route), KART_TOP);
    const ideal = clean.step.done!.value!;
    // (one wall hit at 2 s: the penalty added)
    const bumped = drive(new DeliveryRules(route), KART_TOP, 120, (t) => ({
      wallHits: t > 2 ? 1 : 0,
    }));
    expect(bumped.step.done!.value!).toBeCloseTo(ideal + DELIVERY.penalty, 0);
    // (a knock every second: broken at the third)
    const broken = new DeliveryRules(route);
    const end = drive(broken, 20, 120, (t) => ({ wallHits: Math.floor(t) }));
    expect(end.step.done?.value).toBeNull();
    expect(broken.hits).toBe(DELIVERY.breaks);
  });

  it("delivery: a hard landing is a knock", () => {
    const rules = new DeliveryRules(straight(800));
    rules.step(sample(0, 0, { airborne: true, vz: -2 }), 1);
    const step = rules.step(sample(0, 1), 1.1);
    expect(step.gain?.key).toBe("th.delivery.bump");
  });

  it("night: lanterns in order, the time limit", () => {
    const route = straight(1200, 300);
    expect(
      drive(new NightRules(route, 60), KART_TOP).step.done?.value
    ).toBeGreaterThan(0);
    expect(
      drive(new NightRules(route, 5), KART_TOP).step.done?.value
    ).toBeNull();
  });

  it("rings: through a ring in the air (its plane crossed inside its radius)", () => {
    const ring = { x: 0, y: 100, z: 30, r: 15, rotation: 0 };
    expect(throughThemeRing(ring, 0, 90, 30, 0, 110, 30)).toBe(true);
    expect(throughThemeRing(ring, 0, 90, 0, 0, 110, 0)).toBe(false);
    expect(throughThemeRing(ring, 30, 90, 30, 30, 110, 30)).toBe(false);
    const rules = new RingsRules([ring], 20);
    rules.step(sample(0, 90, { h: 30 - RINGS.kartMiddle }), 1);
    const step = rules.step(sample(0, 110, { h: 30 - RINGS.kartMiddle }), 2);
    expect(step.done?.value).toBe(RINGS.points + RINGS.perSecond * 18);
  });

  it("precision: stopping on the pad scores by ring, beside it nothing", () => {
    const pad = { x: 0, y: 0, z: 0, r: 24 };
    expect(padPoints(pad, 0, 0)).toBe(100);
    expect(padPoints(pad, 12, 0)).toBe(50);
    expect(padPoints(pad, 20, 0)).toBe(25);
    expect(padPoints(pad, 30, 0)).toBe(0);
    const rules = new PrecisionRules([pad, { ...pad, y: 300 }], 30);
    // (still at the start: no miss counted; it must move first)
    for (let t = 0; t < 1; t += 0.05) {
      expect(
        rules.step(sample(0, -200, { speed: 0 }), t, 0.05).gain
      ).toBeUndefined();
    }
    rules.step(sample(0, -100, { speed: 1 }), 1, 0.05);
    let step: ThemeStep = {};
    for (let t = 0; t < 1; t += 0.05) {
      step = rules.step(sample(1, 0, { speed: 0 }), t, 0.05) ?? step;
      if (step.gain) {
        break;
      }
    }
    expect(step.gain?.points).toBe(100);
    expect(rules.state.next).toBe(1);
    // (still again without moving: no second score)
    for (let t = 1; t < 2; t += 0.05) {
      expect(
        rules.step(sample(1, 0, { speed: 0 }), t, 0.05).gain
      ).toBeUndefined();
    }
    expect(PRECISION.hold).toBeLessThan(1);
  });

  it("collect: an item taken once when driven over, all taken ends it", () => {
    const items = [
      { x: 0, y: 100, z: 0 },
      { x: 0, y: 200, z: 0 },
    ];
    const rules = new CollectRules(items, 60);
    expect(rules.step(sample(0, 100), 1).gain?.points).toBe(COLLECT.points);
    expect(rules.step(sample(0, 100), 1.1).gain).toBeUndefined();
    const done = rules.step(sample(0, 200), 2);
    expect(done.done?.value).toBe(2 * COLLECT.points + COLLECT.perSecond * 58);
    expect(rules.state.taken).toEqual([0, 1]);
  });

  it("night challenges open at night only", () => {
    expect(isNight(22)).toBe(true);
    expect(isNight(3)).toBe(true);
    expect(isNight(12)).toBe(false);
    const night = CHALLENGES.find((c) => c.theme?.entry.mood === "night")!;
    expect(closedReason(night, 12)).toBe("th.night.closed");
    expect(closedReason(night, 23)).toBeNull();
    const fog = CHALLENGES.find((c) => c.theme?.entry.mood === "fog")!;
    expect(closedReason(fog, 12)).toBeNull();
  });
});

describe("theme challenges in the catalog", () => {
  const themes = CHALLENGES.filter((c) => c.theme);

  it("has every challenge of the zone table (one to three per zone)", () => {
    const wanted = Object.values(THEME_TABLE).flat().length;
    expect(themes.length).toBe(wanted);
    for (const [zone, entries] of Object.entries(THEME_TABLE)) {
      expect(entries.length, zone).toBeGreaterThanOrEqual(1);
      expect(entries.length, zone).toBeLessThanOrEqual(3);
    }
  });

  it("uses all eight families", () => {
    const families = new Set(themes.map((c) => c.kind));
    expect([...families].sort()).toEqual(
      [
        "chase",
        "collect",
        "delivery",
        "duel",
        "escape",
        "night",
        "precision",
        "rings",
      ].sort()
    );
  });

  it("orders its medals (bronze easier than gold) and builds its rules", () => {
    for (const challenge of themes) {
      const [bronze, silver, gold] = challenge.medals;
      if (challenge.lower) {
        expect(bronze, challenge.id).toBeGreaterThan(silver);
        expect(silver, challenge.id).toBeGreaterThan(gold);
      } else {
        expect(bronze, challenge.id).toBeLessThan(silver);
        expect(silver, challenge.id).toBeLessThan(gold);
      }
      expect(medalOf(challenge, gold), challenge.id).toBe(3);
      expect(medalOf(challenge, null), challenge.id).toBe(0);
      expect(themeRules(challenge), challenge.id).not.toBeNull();
      expect(challenge.start, challenge.id).toBeTruthy();
      expect(timed(challenge), challenge.id).toBe(
        ["duel", "chase", "escape", "delivery", "night"].includes(
          challenge.kind
        )
      );
    }
  });

  it("gives a duel's medals by the gap to the champion", () => {
    const duel = themes.find((c) => c.kind === "duel")!;
    expect(medalOf(duel, 2)).toBe(1);
    expect(medalOf(duel, 0)).toBe(2);
    expect(medalOf(duel, -1)).toBe(2);
    expect(medalOf(duel, -4)).toBe(3);
    expect(medalOf(duel, 7)).toBe(0);
  });

  it("un champion par zone : à côté du kart au départ, battable, jamais donné", () => {
    const duels = themes.filter((c) => c.kind === "duel");
    expect(duels.map((c) => c.region).sort()).toEqual(
      Object.keys(THEME_TABLE).sort()
    );
    for (const duel of duels) {
      const { course, entry } = duel.theme!;
      expect(entry.giver.pilot, duel.id).toBe(true);
      expect(entry.giver.beaten?.length, duel.id).toBeGreaterThan(0);
      const rules = themeRules(duel) as DuelRules;
      // (dès le décompte, avant le premier pas : sur la ligne, à côté du kart)
      const grid = rules.state.rival!;
      const gap = Math.hypot(grid.x - course.start.x, grid.y - course.start.y);
      expect(gap, duel.id).toBeGreaterThan(9);
      expect(gap, duel.id).toBeLessThan(20);
      // (il arrive au bout, sur l'arrivée, au temps annoncé)
      let t = 0;
      const still = sample(course.start.x, course.start.y);
      while (!rules.rival.done && t < 200) {
        t += 1 / 60;
        rules.step(still, t, 1 / 60);
      }
      expect(Math.abs(t - rules.rivalTime), duel.id).toBeLessThan(1.5);
      const end = rules.state.rival!;
      const { finish } = course.route!;
      expect(
        Math.hypot(end.x - finish.x, end.y - finish.y),
        duel.id
      ).toBeLessThan(finish.half + 30);
      // (qui dérape et prend les pièces : l'or, au kart par défaut ; une conduite propre
      // sans un dérapage : au moins au coude à coude ; un cinquième plus lent : perdu)
      const reference = REFERENCE_TIMES[duel.id];
      const hard = HARD_TIMES[duel.id] - rules.rivalTime;
      expect(medalOf(duel, hard), `${duel.id} ${hard}`).toBe(3);
      const clean = reference - rules.rivalTime;
      expect(medalOf(duel, clean), `${duel.id} ${clean}`).toBeGreaterThan(0);
      const slow = reference / 0.8 - rules.rivalTime;
      expect(medalOf(duel, slow), `${duel.id} ${slow}`).toBeLessThan(2);
    }
  });

  it("lets a perfect run of each family reach gold (the medals are reachable)", () => {
    for (const challenge of themes) {
      const course = challenge.theme!.course;
      const gold = challenge.medals[2];
      switch (challenge.kind) {
        case "rings":
          expect(
            course.rings!.length * RINGS.points +
              RINGS.perSecond * challenge.window
          ).toBeGreaterThanOrEqual(gold);
          break;
        case "precision":
          expect(
            course.pads!.length * 100,
            challenge.id
          ).toBeGreaterThanOrEqual(gold);
          break;
        case "collect":
          expect(
            course.items!.length * COLLECT.points +
              COLLECT.perSecond * challenge.window
          ).toBeGreaterThanOrEqual(gold);
          break;
        case "escape": {
          // (at full speed on its route, you beat the gold time)
          const route = course.route!;
          expect(route.length / KART_TOP, challenge.id).toBeLessThan(gold);
          break;
        }
        default:
          break;
      }
    }
  });
});
