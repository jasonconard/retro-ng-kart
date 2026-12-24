import { JUMP_DURATION } from "../../models/racer";
import type { BossPrey } from "./boss-foe";
import {
  BARREL_RADIUS,
  JET_HALF,
  Kraken,
  KrakenState,
  SLAM_HALF,
  SPIKE_RADIUS,
} from "./kraken";
import { around } from "./kraken-cove";

/**
 * Un combat entier contre le Kraken avec un joueur « moyen » scripté, sur son modèle
 * seul (comme bourbeux-sim.spec.ts) : il tourne dans l'arène, change de ligne ou fait
 * demi-tour devant une annonce (`DODGE` des fois), saute à « SAUTE ! » 0,2 à 0,5 s
 * après, garde un objet pour l'œil ouvert (`AIM` des tirs touchent), tente de temps en
 * temps le saut depuis un tentacule ; sous la mer il va respirer quand la jauge baisse.
 */
const STEP = 1000 / 60;
const ARENA = { x: 1000, y: 1000, radius: 300 };
const SPEED = 2.2;
const DEEP_SPEED = 1.15;
const DODGE = 0.7;
const AIM = 0.65;
const ITEM_EVERY = 6500;
const FLIGHT = 450;
const SAFE = 1100;
/** Le saut depuis une rampe : tenté, réussi ; le temps d'y aller (ms) */
const STOMPS = 0.3;
const STOMP_AFTER = 2600;

function sequence(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

interface Outcome {
  seconds: number;
  hearts: number;
  byPhase: number[];
  times: number[];
  states: Set<KrakenState>;
}

function simulate(seed: number, limit = 900_000): Outcome {
  const foe = new Kraken(ARENA, 0, sequence(seed));
  const luck = sequence(seed * 7 + 3);
  const byPhase = [0, 0, 0, 0, 0];
  const times = [0, 0, 0, 0, 0];
  const states = new Set<KrakenState>();
  const judged = new Map<object, boolean>();
  let now = 0;
  let angle = Math.PI;
  let away = 215;
  let target = away;
  let way = 1;
  let last = around(ARENA, angle, away);
  let hopAt = -Infinity;
  let cued = false;
  let pushed = 0;
  let nextItem = ITEM_EVERY / 2;
  let held = 0;
  let nextShot = 0;
  let safeUntil = 0;
  let stompAt = Infinity;
  let before: KrakenState = "wait";
  const shots: { at: number; rock: boolean }[] = [];
  while (now < limit && foe.hp > 0) {
    now += STEP;
    states.add(foe.state);
    times[foe.phase] += STEP / 1000;
    const deep = foe.deep !== null;
    const speed = deep ? DEEP_SPEED : SPEED;
    // Ce qui l'attend sur sa route
    const danger = (px: number, py: number): object | null => {
      const a = Math.atan2(px - ARENA.x, py - ARENA.y);
      const d = Math.hypot(px - ARENA.x, py - ARENA.y);
      const near = (line: number, half: number) =>
        Math.cos(a - line) > 0 && Math.abs(Math.sin(a - line)) * d < half + 8;
      return (
        foe.arms.find((one) => !one.landed && near(one.angle, SLAM_HALF)) ??
        foe.jets.find((one) => near(one.angle, JET_HALF)) ??
        foe.throws.find(
          (one) =>
            Math.hypot(px - one.x, py - one.y) < Math.max(one.r, BARREL_RADIUS)
        ) ??
        foe.spikes.find(
          (one) =>
            !one.done && Math.hypot(px - one.x, py - one.y) < SPIKE_RADIUS + 6
        ) ??
        (foe.state === "aim" || foe.state === "dash"
          ? near(Math.atan2(foe.dashTo.x - 1000, foe.dashTo.y - 1000), 30)
            ? foe.dashTo
            : null
          : null)
      );
    };
    for (const k of [0, 12, 25, 40]) {
      const at = around(ARENA, angle + (way * speed * k) / away, away);
      const one = danger(at.x, at.y);
      if (one && !judged.has(one)) {
        judged.set(one, luck() < DODGE);
        if (judged.get(one)) {
          way = k === 0 ? way : -way;
        }
        break;
      }
    }
    if (deep && foe.air < 0.35) {
      // (vers la cheminée la plus proche)
      const spot = foe.sea.vents
        .map((vent) => Math.atan2(vent.x - ARENA.x, vent.y - ARENA.y))
        .map((a) => Math.atan2(Math.sin(a - angle), Math.cos(a - angle)))
        .reduce((a, b) => (Math.abs(a) < Math.abs(b) ? a : b));
      way = spot < 0 ? -1 : 1;
      target = 186;
    } else if (foe.state === "whirl") {
      target = 235;
    } else {
      target = 200;
    }
    away += Math.max(-0.8, Math.min(0.8, target - away)) - pushed;
    away = Math.max(60, Math.min(288, away));
    pushed *= 0.6;
    angle += (way * speed) / away;
    // Le saut depuis un tentacule couché
    if (foe.state !== before) {
      before = foe.state;
      stompAt =
        foe.state === "eye" && foe.sea.ramps.length > 0 && luck() < STOMPS
          ? now + STOMP_AFTER
          : Infinity;
    }
    const over = now >= stompAt && now < stompAt + 500;
    const at = over
      ? { x: ARENA.x, y: ARENA.y + 20 }
      : around(ARENA, angle, away);
    const prey: BossPrey = {
      ...at,
      vx: over ? 0 : at.x - last.x,
      vy: over ? 0 : at.y - last.y,
      airborne: over,
      z: 0,
      hopping: !deep && now >= hopAt && now < hopAt + JUMP_DURATION,
    };
    last = at;
    const phase = foe.phase;
    const events = foe.tick(now, prey);
    if (events.jump && !cued && luck() < DODGE) {
      hopAt = now + 220 + luck() * 200;
    }
    cued = events.jump === true;
    if (events.push) {
      const inward =
        events.push.x * -Math.sin(angle) + events.push.y * -Math.cos(angle);
      pushed += inward * 0.4;
    }
    if (events.burn) {
      byPhase[phase]++;
    }
    if ((events.rock || events.heavy) && now >= safeUntil) {
      byPhase[phase] += events.heavy ? 2 : 1;
      safeUntil = now + SAFE;
    }
    if (held === 0 && now >= nextItem) {
      held = luck() < 0.25 ? 3 : 1;
    }
    if (held > 0 && now >= nextShot && foe.weak(now)) {
      nextShot = now + 1100;
      held--;
      if (held === 0) {
        nextItem = now + ITEM_EVERY;
      }
      if (luck() < AIM) {
        shots.push({ at: now + FLIGHT, rock: luck() < 0.35 });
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
    times,
    states,
  };
}

describe("un combat contre le Kraken (un joueur moyen)", () => {
  const fights = Array.from({ length: 40 }, (_, k) => simulate(k + 1));
  const middle = (values: number[]) =>
    [...values].sort((a, b) => a - b)[values.length / 2];
  it("se finit, ni expédié ni interminable", () => {
    const seconds = middle(fights.map((one) => one.seconds));
    expect(seconds).toBeGreaterThan(110);
    expect(seconds).toBeLessThan(320);
    expect(Math.max(...fights.map((one) => one.seconds))).toBeLessThan(600);
  });

  it("coûte des cœurs sans être injuste, et un joueur moyen le gagne", () => {
    const hearts = middle(fights.map((one) => one.hearts));
    expect(hearts).toBeGreaterThanOrEqual(2);
    expect(hearts).toBeLessThanOrEqual(5);
    for (let phase = 0; phase < 5; phase++) {
      expect(
        middle(fights.map((one) => one.byPhase[phase]))
      ).toBeLessThanOrEqual(2);
    }
    // (les cinq cœurs du kart le plus léger)
    const won = fights.filter((one) => one.hearts < 5).length;
    expect(won / fights.length).toBeGreaterThan(0.6);
  });

  it("montre tous ses coups", () => {
    const seen = new Set(fights.flatMap((one) => [...one.states]));
    for (const state of [
      "slam",
      "eye",
      "ink",
      "throw",
      "surge",
      "whirl",
      "plunge",
      "spikes",
      "cloud",
      "aim",
      "dash",
      "stunned",
      "back",
    ]) {
      expect(seen.has(state as KrakenState)).toBe(true);
    }
  });
});
