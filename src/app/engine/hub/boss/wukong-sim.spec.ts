import { BossPrey } from "./boss-foe";
import {
  BOLT_RADIUS,
  BOULDER_RADIUS,
  BURN_RADIUS,
  SPIKE_RADIUS,
  WUKONG_MISSILE_DAMAGE,
  WUKONG_ROCK_DAMAGE,
  Wukong,
  WukongBody,
} from "./wukong";

/**
 * A whole fight against Wukong with a scripted « average » player (the fight's
 * length, the hearts it costs), on his model alone: the kart drives round the arena
 * (its line moving in or out when a warning lies ahead, `DODGE` of the time), picks
 * an object every ITEM_EVERY (the boxes' rings: missiles, triple missiles, rocks)
 * and fires it at one of him in his window, near enough (a clone or the true one:
 * it cannot tell), hitting `AIM` of the time.
 */

const STEP = 1000 / 60;
const ARENA = { x: 1000, y: 1000, radius: 230 };
/** The kart's speed (px a tick), its line's radii (shares of the arena's) */
const SPEED = 2.2;
const LINES = [0.42, 0.7];
/** A warning seen ahead is dodged this often; a missile in his window hits this often */
const DODGE = 0.7;
const AIM = 0.7;
/** An object picked this often (ms); fired from this near (px) */
const ITEM_EVERY = 6500;
const FIRE_REACH = 170;
/** A missile's flight (ms), the time safe after a hit (ms: world/powers.ts's) */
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
  /** The fight's length (s), each phase's (s) */
  seconds: number;
  phases: number[];
  /** The hearts it cost: by the blows, by the embers */
  hits: number;
  burns: number;
  /** The blows by phase, and what dealt them */
  byPhase: number[];
  by: Record<string, number>;
}

/** One fight, `seed` for his moves and the player's luck */
export function simulate(seed: number, limit = 900_000): Outcome {
  const random = sequence(seed);
  const luck = sequence(seed * 7 + 3);
  let now = 0;
  const wukong = new Wukong(ARENA, 0, random);
  let angle = Math.PI;
  let line = LINES[1];
  let target = line;
  let held: { kind: "missile" | "rock"; uses: number } | null = null;
  let nextItem = ITEM_EVERY / 2;
  let nextShot = 0;
  let safeUntil = 0;
  const flying: { body: WukongBody; at: number; damage: number }[] = [];
  const dodged = new WeakSet<object>();
  const phases: number[] = [];
  let phase = 0;
  let phaseAt = 0;
  let hits = 0;
  let burns = 0;
  const byPhase = [0, 0, 0, 0];
  const by: Record<string, number> = {};
  let x = ARENA.x + Math.cos(angle) * ARENA.radius * line;
  let y = ARENA.y + Math.sin(angle) * ARENA.radius * line;
  while (now < limit && wukong.hp > 0) {
    now += STEP;
    // The kart: round the arena, its line moved to dodge what lies ahead
    const warnings = [
      ...wukong.bolts
        .filter((b) => !b.fallen)
        .map((b) => ({ o: b as object, x: b.x, y: b.y, r: BOLT_RADIUS })),
      ...wukong.boulders
        .filter((b) => !b.fallen)
        .map((b) => ({ o: b as object, x: b.x, y: b.y, r: BOULDER_RADIUS })),
      ...wukong.spikes.map((s) => ({
        o: s as object,
        x: s.x,
        y: s.y,
        r: SPIKE_RADIUS,
      })),
      ...wukong.burns.map((b) => ({
        o: b as object,
        x: b.x,
        y: b.y,
        r: BURN_RADIUS,
      })),
    ];
    const ahead = (r: number, k: number) => {
      const a = angle + (SPEED * k) / (ARENA.radius * r);
      return {
        x: ARENA.x + Math.cos(a) * ARENA.radius * r,
        y: ARENA.y + Math.sin(a) * ARENA.radius * r,
      };
    };
    for (const warning of warnings) {
      if (dodged.has(warning.o)) {
        continue;
      }
      for (let k = 0; k < 50; k += 5) {
        const p = ahead(target, k);
        if (Math.hypot(p.x - warning.x, p.y - warning.y) < warning.r + 3) {
          dodged.add(warning.o);
          if (luck() < DODGE) {
            target = target === LINES[0] ? LINES[1] : LINES[0];
          }
          break;
        }
      }
    }
    line += Math.max(-0.006, Math.min(0.006, target - line));
    angle += SPEED / (ARENA.radius * line);
    const nx = ARENA.x + Math.cos(angle) * ARENA.radius * line;
    const ny = ARENA.y + Math.sin(angle) * ARENA.radius * line;
    const prey: BossPrey = {
      x: nx,
      y: ny,
      vx: nx - x,
      vy: ny - y,
      airborne: false,
      heading: Math.atan2(nx - x, ny - y),
      // (its turn a tick, round the arena: the karts' angles turn the other way)
      turn: -SPEED / (ARENA.radius * line),
    };
    x = nx;
    y = ny;
    const events = wukong.tick(now, prey);
    if ((events.rock || events.heavy) && now >= safeUntil) {
      hits++;
      byPhase[wukong.phase]++;
      const what =
        [
          ["bolt", events.bolts.length],
          ["spikes", events.spikes.length],
          ["boulder", events.boulders.length],
        ].find(([, count]) => (count as number) > 0)?.[0] ?? "staff";
      by[what] = (by[what] ?? 0) + 1;
      safeUntil = now + SAFE;
    }
    if (events.burn) {
      burns++;
      byPhase[wukong.phase]++;
    }
    if (events.phase) {
      phases.push((now - phaseAt) / 1000);
      phaseAt = now;
      phase++;
    }
    // Its objects: one now and then; fired at one of him in his window, near
    if (!held && now >= nextItem) {
      // (the boxes' weights: missile 50, triple missile 30, rock 20)
      const pick = luck();
      held = { kind: pick < 0.8 ? "missile" : "rock", uses: 1 };
      if (pick >= 0.5 && pick < 0.8) {
        held.uses = 3;
      }
    }
    if (held && now >= nextShot) {
      const weak = wukong.bodies.filter(
        (body) =>
          body.weak() &&
          Math.hypot(body.x - x, body.y - y) <
            (held!.kind === "rock" ? 30 : FIRE_REACH)
      );
      if (weak.length > 0) {
        const body = weak[Math.floor(luck() * weak.length)];
        if (luck() < AIM) {
          flying.push({
            body,
            at: now + FLIGHT,
            damage:
              held.kind === "rock" ? WUKONG_ROCK_DAMAGE : WUKONG_MISSILE_DAMAGE,
          });
        }
        nextShot = now + 350;
        held.uses--;
        if (held.uses <= 0) {
          held = null;
          nextItem = now + ITEM_EVERY;
        }
      }
    }
    for (let i = flying.length - 1; i >= 0; i--) {
      if (now >= flying[i].at) {
        wukong.hitBody(flying[i].body, flying[i].damage, now);
        flying.splice(i, 1);
      }
    }
  }
  phases.push((now - phaseAt) / 1000);
  void phase;
  return { seconds: now / 1000, phases, hits, burns, byPhase, by };
}

describe("Wukong's whole fight, a scripted average player", () => {
  it("lasts about 3 minutes (2, 4, 4, 2 points: the player's choice), demanding but fair", () => {
    const outcomes = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => simulate(seed));
    const seconds = outcomes.map((o) => o.seconds).sort((a, b) => a - b);
    const median = (seconds[3] + seconds[4]) / 2;
    // (the measure, for the tuning: `ng test --include` this file)
    console.info(
      "Wukong sim:",
      outcomes.map(
        (o) =>
          `${o.seconds.toFixed(0)} s [${o.phases.map((p) => p.toFixed(0)).join(", ")}] ` +
          `${o.hits} coups + ${o.burns} brûlures ${JSON.stringify(o.by)}`
      )
    );
    expect(median).toBeGreaterThanOrEqual(120);
    expect(median).toBeLessThanOrEqual(270);
    // (every fight ends)
    expect(seconds.at(-1)).toBeLessThan(900);
    // (phases 3-4 harder, not a wall: their blows a minute at most 2.5 times phases 1-2's;
    // phases 1-2 are short since the 2, 4, 4, 2 points)
    const rate = (from: number, to: number) => {
      let blows = 0;
      let time = 0;
      for (const o of outcomes) {
        for (let p = from; p <= to; p++) {
          blows += o.byPhase[p];
          time += o.phases[p] ?? 0;
        }
      }
      return blows / time;
    };
    expect(rate(2, 3)).toBeLessThanOrEqual(rate(0, 1) * 2.5);
  });
});
