import {
  Bourbeux,
  BourbeuxState,
  DROP_RADIUS,
  GULP_CONE,
  GULP_REACH,
  LAND_RADIUS,
} from "./bourbeux";
import { BossPrey } from "./boss-foe";
import { JUMP_DURATION } from "../../models/racer";

/**
 * Un combat entier contre Bourbeux avec un joueur « moyen » scripté (la durée du
 * combat, les cœurs qu'il coûte), sur son modèle seul : le kart tourne dans l'arène,
 * change de ligne devant une annonce et saute à « SAUTE ! », 0,2 à 0,5 s après (`DODGE`
 * des fois), ramasse un
 * objet de temps en temps et le garde pour ses fenêtres (`AIM` des tirs touchent).
 */
const STEP = 1000 / 60;
const ARENA = { x: 1000, y: 1000, radius: 260 };
const SPEED = 2.2;
const LINES = [0.42, 0.75];
const DODGE = 0.7;
const AIM = 0.7;
const ITEM_EVERY = 6500;
const FIRE_REACH = 230;
/** Un rocher lancé en visant */
const ROCK_REACH = 130;
const FLIGHT = 450;
const SAFE = 1100;

function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

interface Outcome {
  seconds: number;
  /** Les cœurs perdus, et par phase */
  hearts: number;
  byPhase: number[];
  states: Set<BourbeuxState>;
}

function simulate(seed: number, limit = 900_000): Outcome {
  const foe = new Bourbeux(ARENA, 0, sequence(seed));
  const luck = sequence(seed * 7 + 3);
  const byPhase = [0, 0, 0, 0];
  const states = new Set<BourbeuxState>();
  const judged = new Map<object, boolean>();
  const judge = (one: object) => {
    if (!judged.has(one)) {
      judged.set(one, luck() < DODGE);
    }
    return judged.get(one) === true;
  };
  let now = 0;
  let angle = Math.PI;
  let line = LINES[1];
  let target = line;
  let x = ARENA.x + Math.cos(angle) * ARENA.radius * line;
  let y = ARENA.y + Math.sin(angle) * ARENA.radius * line;
  let pushX = 0;
  let pushY = 0;
  let hopAt = -Infinity;
  let cued = false;
  let held = 0;
  let rock = false;
  let nextItem = ITEM_EVERY / 2;
  let nextShot = 0;
  let safeUntil = 0;
  const shots: { at: number; rock: boolean }[] = [];
  while (now < limit && foe.hp > 0) {
    now += STEP;
    states.add(foe.state);
    // Les annonces devant lui : il change de ligne
    const zones = foe.drops.map((d) => ({
      o: d as object,
      x: d.x,
      y: d.y,
      r: DROP_RADIUS,
    }));
    if (foe.state === "crouch" || foe.state === "hop") {
      zones.push({ o: foe.to, x: foe.to.x, y: foe.to.y, r: LAND_RADIUS });
    }
    for (const zone of zones) {
      for (let k = 0; k < 50; k += 5) {
        const a = angle + (SPEED * k) / (ARENA.radius * target);
        const px = ARENA.x + Math.cos(a) * ARENA.radius * target;
        const py = ARENA.y + Math.sin(a) * ARENA.radius * target;
        if (
          !judged.has(zone.o) &&
          Math.hypot(px - zone.x, py - zone.y) < zone.r + 4
        ) {
          if (judge(zone.o)) {
            target = target === LINES[0] ? LINES[1] : LINES[0];
          }
          break;
        }
      }
    }
    line += Math.max(-0.006, Math.min(0.006, target - line));
    angle += SPEED / (ARENA.radius * line);
    // (repoussé ou aspiré : il revient sur sa ligne peu à peu)
    pushX *= 0.97;
    pushY *= 0.97;
    const nx = ARENA.x + Math.cos(angle) * ARENA.radius * line + pushX;
    const ny = ARENA.y + Math.sin(angle) * ARENA.radius * line + pushY;
    // (« SAUTE ! » : il réagit, plus ou moins vite, ou pas)
    const hopping = now >= hopAt && now < hopAt + JUMP_DURATION;
    const prey: BossPrey = {
      x: nx,
      y: ny,
      vx: nx - x,
      vy: ny - y,
      airborne: false,
      hopping,
    };
    x = nx;
    y = ny;
    const phase = foe.phase;
    const events = foe.tick(now, prey);
    if (events.jump && !cued && luck() < DODGE) {
      hopAt = now + 220 + luck() * 300;
    }
    cued = !!events.jump;
    if (events.push) {
      pushX += events.push.x;
      pushY += events.push.y;
    }
    if ((events.rock || events.heavy) && now >= safeUntil) {
      byPhase[phase] += events.heavy ? 2 : 1;
      safeUntil = now + SAFE;
    }
    // Ses objets
    if (held === 0 && now >= nextItem) {
      const pick = luck();
      rock = pick >= 0.65;
      held = pick >= 0.5 && pick < 0.65 ? 3 : 1;
    }
    const away = Math.hypot(foe.x - x, foe.y - y);
    const off = Math.abs(
      Math.atan2(
        Math.sin(Math.atan2(x - foe.x, y - foe.y) - foe.facing),
        Math.cos(Math.atan2(x - foe.x, y - foe.y) - foe.facing)
      )
    );
    const sucked =
      foe.state !== "gulp" || (off < GULP_CONE && away < GULP_REACH);
    if (
      held > 0 &&
      now >= nextShot &&
      foe.weak(now) &&
      away < (rock ? ROCK_REACH : FIRE_REACH) &&
      (!rock || sucked)
    ) {
      nextShot = now + 900;
      held--;
      if (held === 0) {
        nextItem = now + ITEM_EVERY;
      }
      if (luck() < AIM) {
        shots.push({ at: now + FLIGHT, rock });
      }
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      if (now >= shots[i].at) {
        foe.struckBy(shots[i].rock ? "rock" : "missile", now);
        shots.splice(i, 1);
      }
    }
  }
  return {
    seconds: now / 1000,
    hearts: byPhase.reduce((sum, one) => sum + one, 0),
    byPhase,
    states,
  };
}

describe("un combat contre Bourbeux (un joueur moyen)", () => {
  const fights = Array.from({ length: 40 }, (_, k) => simulate(k + 1));
  const middle = (values: number[]) =>
    values.sort((a, b) => a - b)[values.length / 2];

  it("se finit, ni expédié ni interminable", () => {
    const seconds = middle(fights.map((one) => one.seconds));
    expect(seconds).toBeGreaterThan(100);
    expect(seconds).toBeLessThan(300);
    expect(Math.max(...fights.map((one) => one.seconds))).toBeLessThan(600);
  });

  it("coûte des cœurs sans être injuste, surtout au début", () => {
    const hearts = middle(fights.map((one) => one.hearts));
    expect(hearts).toBeGreaterThanOrEqual(2);
    expect(hearts).toBeLessThanOrEqual(8);
    expect(middle(fights.map((one) => one.byPhase[0]))).toBeLessThanOrEqual(3);
  });

  it("montre tous ses coups", () => {
    const seen = new Set(fights.flatMap((one) => [...one.states]));
    for (const state of ["gulp", "fizz", "recover", "bubble", "crawl"]) {
      expect(seen.has(state as BourbeuxState)).toBe(true);
    }
  });
});
