import { describe, expect, it } from "vitest";
import type { ThemeSample } from "../challenges/theme-rules";
import { EXAM_PACE, EXAM_WEAPONS, ExamRules } from "./exam-rules";
import { SCHOOL_SITE, examMedals, examSpec } from "./exam-specs";
import { NO_PERMITS, weaponBoost } from "./weapon-school";
import type { ExamLevel } from "./weapon-school";

/**
 * Le PILOTE AUTOMATIQUE des examens du missile et du rocher (majeur et maître) :
 * l'équilibrage (2026-12-22) éprouvé sans navigateur. Un kart simplifié roule à
 * l'allure de quelqu'un qui vise (EXAM_PACE : mi-régime en 200cc), tourne d'au plus TURN rad/s (en dérapage pour le maître du missile), vise
 * avec le stick droit (une direction, une portée) et tire :
 *
 * - « précis » : vise juste, tire dès que c'est bon (le meilleur pilotage) ;
 * - « approximatif » : tire aux touches (droit devant, la portée au temps tenu, à
 *   ~15 px près), mène mal une cible mobile (±25 %), braque moins, attend un peu avant
 *   de tirer, ne cherche pas à prendre deux cibles d'un rocher (un joueur moyen).
 *
 * Le précis doit avoir l'or, mais pas en quelques secondes ; l'approximatif au moins
 * le bronze (le permis), jamais l'or. Le missile majeur (retour joueur 2026-12-22 : l'or
 * en 12 s au clavier) : ses karts-cibles esquivent un missile tiré de loin, le précis
 * va donc les chercher de près (CLOSE) avant de tirer, et l'or veut les six en ~10 s.
 */

const C = SCHOOL_SITE;
const DT = 1 / 60;
const TURN = 2.0;
const DRIFT_TURN = 1.75;

type Skill = "précis" | "approximatif";

/** Un tirage au hasard qui se rejoue (mulberry32) */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d_2b_79_f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

interface Pilot {
  x: number;
  y: number;
  angle: number;
}

interface Outcome {
  medal: 0 | 1 | 2 | 3;
  points: number;
  hits: number;
  total: number;
  time: number;
}

/** Le cap pour aller vers un point (rad : le kart va vers (sin, cos)) */
const headingTo = (p: Pilot, x: number, y: number) =>
  Math.atan2(x - p.x, y - p.y);

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Un examen passé par le pilote : sa médaille, ses points, son temps */
function pilotExam(
  weapon: "missile" | "rock",
  level: ExamLevel,
  skill: Skill,
  seed = 1
): Outcome {
  const spec = examSpec(weapon, level);
  const rules = new ExamRules(
    spec,
    weaponBoost({ ...NO_PERMITS, [weapon]: level - 1 })
  );
  const rand = seeded(seed);
  const gauss = () => (rand() + rand() + rand() - 1.5) * 2;
  const precise = skill === "précis";
  const drift = spec.rule === "drift";
  // (l'approximatif braque moins franchement)
  const turn = (drift ? DRIFT_TURN : TURN) * (precise ? 1 : 0.8);
  const p: Pilot = {
    x: spec.start.x,
    y: spec.start.y,
    angle: (spec.start.rotation * Math.PI) / 180,
  };
  // (le kart sur les plots regarde vers le sud : angle 0, son sens (0, 1))
  p.angle = 0;
  const speed = EXAM_PACE;
  let t = 0;
  // (le tir en cours : 0 rien, 1 touche appuyée, 2 tenue avec la visée)
  let phase = 0;
  let aim = { x: 0, y: 1, reach: 1 };
  let cooldown = precise ? 0.25 : 0.7;
  let wait = 0;
  let points = 0;
  let done = false;
  const reach = EXAM_WEAPONS.rock.reach;
  const flight = EXAM_WEAPONS.rock.flight;
  const blast = rules.rockBlast + 5;
  // (le missile : les cibles déjà visées ; le rocher : où tombent ceux en vol)
  const claimed = new Map<object, number>();
  let fireLock: object | null = null;
  let throwAt: { x: number; y: number } | null = null;
  const landings: { x: number; y: number; at: number }[] = [];
  const dodge = spec.lock?.dodge;
  // (assez près pour qu'il n'ait pas le temps d'esquiver)
  const CLOSE = dodge ? rules.missileSpeed * dodge.react * 0.95 : 0;
  const isPost = (lock: object | null) =>
    (lock as { kind?: string } | null)?.kind === "post";
  const claimedNear = (q: { x: number; y: number }) =>
    landings.some((l) => Math.hypot(l.x - q.x, l.y - q.y) < blast);
  while (!done && t < spec.window + 1) {
    t += DT;
    const fwd = { x: Math.sin(p.angle), y: Math.cos(p.angle) };
    const right = { x: -Math.cos(p.angle), y: Math.sin(p.angle) };
    const targets = futureTargets(rules, t, t - DT);
    // (où aller : la cible la plus proche, revenir au milieu près du bord)
    let goal = { x: C.x, y: C.y };
    let fireAim: typeof aim | null = null;
    let fireLand: { x: number; y: number } | null = null;
    fireLock = null;
    for (const [lock, until] of claimed) {
      if ((lock as { down: boolean }).down || until < t) {
        claimed.delete(lock);
      }
    }
    while (landings.length > 0 && landings[0].at < t) {
      landings.shift();
    }
    if (targets.length > 0) {
      // (l'approximatif mène mal une cible mobile : ±25 % du vol du rocher)
      const lead =
        weapon === "rock"
          ? (flight + 2 * DT) * (precise ? 1 : 1 + gauss() * 0.25)
          : 0.3;
      const future = futureTargets(rules, t + lead, t - DT).filter(
        (q) => weapon === "missile" || !claimedNear(q)
      );
      if (weapon === "missile") {
        // (vise au stick la cible la plus proche pas encore visée : le missile
        // verrouille ; l'approximatif ne tire que droit devant)
        const byDistance = [...future].sort(
          (a, b) =>
            Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)
        );
        for (const q of byDistance) {
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          const ay = (dx * fwd.x + dy * fwd.y) / d;
          const ax = (dx * right.x + dy * right.y) / d;
          // (l'approximatif tire aux touches : droit devant)
          const a = precise ? Math.atan2(ax, ay) : 0;
          const way = { x: Math.sin(a), y: Math.cos(a) };
          const mapWay = {
            x: fwd.x * way.y + right.x * way.x,
            y: fwd.y * way.y + right.y * way.x,
          };
          const lock = way.y > 0 ? rules.lock(p.x, p.y, mapWay) : null;
          // (des karts-cibles qui esquivent : le précis va les chercher de près
          // avant de tirer, l'approximatif tire dès que ça verrouille)
          const near = !dodge || !precise || d < CLOSE || isPost(lock);
          if (lock && !claimed.has(lock) && near) {
            goal = q;
            fireAim = { x: way.x, y: way.y, reach: 1 };
            fireLock = lock;
            break;
          }
          if (lock && !claimed.has(lock)) {
            goal = q;
            break;
          }
          if (goal.x === C.x && goal.y === C.y && !claimedNear(q)) {
            goal = q;
          }
        }
      } else {
        // (le rocher : le point d'arrivée qui prend le plus de cibles, à portée)
        const lead = { x: fwd.x * speed * flight, y: fwd.y * speed * flight };
        const candidates = precise
          ? [
              ...future,
              ...future.flatMap((a, i) =>
                future
                  .slice(i + 1)
                  .map((b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }))
              ),
            ]
          : future;
        let best: { x: number; y: number; n: number; d: number } | null = null;
        let near: { x: number; y: number; n: number; d: number } | null = null;
        const count = (q: { x: number; y: number }) =>
          future.filter((o) => Math.hypot(o.x - q.x, o.y - q.y) < blast).length;
        const maxN = Math.max(0, ...candidates.map(count));
        for (const q of candidates) {
          const n = future.filter(
            (o) => Math.hypot(o.x - q.x, o.y - q.y) < blast
          ).length;
          const dx = q.x - p.x - lead.x;
          const dy = q.y - p.y - lead.y;
          const d = Math.hypot(dx, dy);
          const ahead = (dx * fwd.x + dy * fwd.y) / (d || 1);
          const value = { ...q, n, d };
          if (!near || n > near.n || (n === near.n && d < near.d)) {
            near = value;
          }
          // (le précis attend de pouvoir prendre une grappe entière ; aux touches :
          // seulement une cible droit devant, à ~18 px près)
          const side = Math.abs(dx * right.x + dy * right.y);
          if (
            n >= 1 &&
            d > 0.42 * reach &&
            d < reach &&
            ahead > 0.1 &&
            (precise ? n === maxN : side < 18) &&
            (!best || n > best.n || (n === best.n && d < best.d))
          ) {
            best = value;
          }
        }
        // (pas de tir possible : se placer à ~100 px de la meilleure grappe)
        goal = near ?? goal;
        if (best) {
          const dx = best.x - p.x - lead.x;
          const dy = best.y - p.y - lead.y;
          const d = Math.hypot(dx, dy);
          const ay = (dx * fwd.x + dy * fwd.y) / d;
          const ax = (dx * right.x + dy * right.y) / d;
          const r = Math.min(1, Math.max(0, (d / reach - 0.4) / 0.6));
          fireAim = { x: ax, y: Math.max(0, ay), reach: r };
          fireLand = { x: best.x, y: best.y };
        }
      }
    }
    // (tourner vers le but ; au bord du stand, revenir vers le milieu)
    const fromC = Math.hypot(p.x - C.x, p.y - C.y);
    let want = headingTo(p, goal.x, goal.y);
    if (weapon === "rock" && Math.hypot(goal.x - p.x, goal.y - p.y) < 100) {
      // (trop près pour lancer : s'en écarter, puis revenir)
      want = headingTo(p, goal.x, goal.y) + Math.PI;
    }
    if (fromC > C.radius - 40) {
      want = headingTo(p, C.x, C.y);
    }
    // (pendant le lancer, le volant droit : la visée tenue reste juste)
    const da = phase === 0 ? wrap(want - p.angle) : 0;
    p.angle += Math.max(-turn * DT, Math.min(turn * DT, da));
    p.x += Math.sin(p.angle) * speed * DT;
    p.y += Math.cos(p.angle) * speed * DT;
    // (le tir : appuyer, tenir avec la visée, lâcher)
    cooldown -= DT;
    let fire = false;
    let stick: typeof aim | null = null;
    if (phase === 1) {
      fire = true;
      if (throwAt) {
        // (la visée reprise pour l'image du lâcher : le kart un pas plus loin)
        const f = { x: Math.sin(p.angle), y: Math.cos(p.angle) };
        const r = { x: -Math.cos(p.angle), y: Math.sin(p.angle) };
        const dx = throwAt.x - (p.x + f.x * speed * DT) - f.x * speed * flight;
        const dy = throwAt.y - (p.y + f.y * speed * DT) - f.y * speed * flight;
        // (aux touches : droit devant, la portée au temps tenu)
        const d = precise ? Math.hypot(dx, dy) : dx * f.x + dy * f.y;
        aim = {
          x: precise ? (dx * r.x + dy * r.y) / d : 0,
          y: precise ? Math.max(0, (dx * f.x + dy * f.y) / d) : 1,
          reach: Math.min(1, Math.max(0, (d / reach - 0.4) / 0.6)),
        };
      }
      stick = aim;
      phase = 2;
    } else if (phase === 2) {
      fire = false;
      stick = aim;
      phase = 0;
      cooldown = precise ? 0.3 : 0.8;
    } else if (fireAim && cooldown <= 0) {
      wait += DT;
      if (wait >= (precise ? 0 : 0.35)) {
        aim = fireAim;
        stick = aim;
        if (fireLock) {
          claimed.set(
            fireLock,
            t + (spec.lock?.life ?? EXAM_WEAPONS.missile.life)
          );
        }
        if (fireLand) {
          landings.push({ ...fireLand, at: t + flight + 0.1 });
          throwAt = precise
            ? fireLand
            : { x: fireLand.x + gauss() * 15, y: fireLand.y + gauss() * 15 };
        } else {
          throwAt = null;
        }
        fire = true;
        phase = 1;
        wait = 0;
      }
    } else {
      wait = 0;
    }
    const s: ThemeSample = {
      x: p.x,
      y: p.y,
      h: 0,
      speed: speed / 60,
      airborne: false,
      vz: 0,
      wallHits: 0,
      angle: p.angle,
      drifting: drift,
      fire,
      aim: stick,
    };
    const step = rules.step(s, t, DT);
    if (step.done) {
      done = true;
      points = step.done.value;
    }
  }
  const [b, s, g] = examMedals(spec);
  const count = rules.state.count!;
  return {
    medal: points >= g ? 3 : points >= s ? 2 : points >= b ? 1 : 0,
    points,
    hits: count[0],
    total: count[1],
    time: Math.round(t * 10) / 10,
  };
}

/** Les cibles debout à un instant à venir (les mobiles sur leur cercle) */
function futureTargets(rules: ExamRules, at: number, now: number) {
  const view = rules.state.exam!;
  const posts = view.posts.filter((q) => !q.down).map(({ x, y }) => ({ x, y }));
  const movers = view.movers.flatMap((q, i) => {
    const ahead = rules.moverAhead(i, at - now);
    return q.down || !ahead ? [] : [ahead];
  });
  return [...posts, ...movers];
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

describe("l'école des armes : le pilote automatique (missile, rocher)", () => {
  for (const weapon of ["missile", "rock"] as const) {
    for (const level of [2, 3] as const) {
      const name = `${weapon} ${level === 2 ? "majeur" : "maître"}`;
      it(`${name} : l'or au pilote précis, le permis (bronze) au pilote approximatif`, () => {
        const best = pilotExam(weapon, level, "précis");
        const rough = SEEDS.map((seed) =>
          pilotExam(weapon, level, "approximatif", seed)
        );
        expect(best.medal).toBe(3);
        // (plus en 3 s comme avant l'équilibrage : il faut aller chercher les cibles)
        expect(best.time).toBeGreaterThan(4);
        const bronze = rough.filter((r) => r.medal >= 1).length;
        expect(bronze).toBeGreaterThanOrEqual(SEEDS.length / 2);
        expect(rough.every((r) => r.medal <= best.medal)).toBe(true);
      });
    }
  }

  it("le missile majeur : l'approximatif (au clavier, ~10 s) n'a pas l'or, le précis l'a (~8 s)", () => {
    const best = pilotExam("missile", 2, "précis");
    expect(best.medal).toBe(3);
    expect(best.time).toBeLessThan(10);
    for (const seed of SEEDS) {
      const rough = pilotExam("missile", 2, "approximatif", seed);
      expect(rough.medal).toBeGreaterThanOrEqual(1);
      expect(rough.medal).toBeLessThan(3);
    }
  });

  it("le rocher majeur : sans poser un rocher pile entre deux cibles, pas d'argent ni d'or", () => {
    for (const seed of SEEDS) {
      expect(pilotExam("rock", 2, "approximatif", seed).medal).toBe(1);
    }
  });

  it("le missile verrouille moins loin et moins large au majeur et au maître", () => {
    const [m1, m2, m3] = ([1, 2, 3] as const).map((l) =>
      examSpec("missile", l)
    );
    expect(m1.lock).toBeUndefined();
    expect(m2.lock!.range).toBeLessThan(EXAM_WEAPONS.missile.lock);
    expect(m3.lock!.range).toBeLessThan(m2.lock!.range);
    expect(m3.lock!.cone).toBeGreaterThan(m2.lock!.cone);
    expect(m3.lock!.turn).toBeLessThan(EXAM_WEAPONS.missile.turn);
  });
});
