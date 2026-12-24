import type { Point } from "../../models/point";
import { GRAVITY, JUMP_DURATION } from "../../models/racer";
import { SHRINK_PACE } from "../progression/shrink";
import type { BossPrey } from "./boss-foe";
import {
  King,
  KingState,
  LAND_RADIUS,
  RoiChampignon,
  STEP_RADIUS,
} from "./roi-champignon";

/**
 * Un combat entier contre le Roi champignon avec un joueur scripté, pour les essais
 * seulement (roi-champignon-sim.spec.ts) : un petit kart qui tourne, saute et vole pour
 * de vrai. Il réagit aux annonces `reaction` ms plus tard, et une partie des fois
 * seulement (`dodge`) ; il reconnaît l'ombre du vrai roi tant de fois sur 1 (`eye`).
 */
const STEP = 1000 / 60;
/** Il tourne (rad par pas), prend sa vitesse (px par pas) */
const TURN = 0.05;
const ACCEL = 0.03;
const SAFE = 1100;
const SPIN = 900;
/** Un bouclier sur deux objets, il tient (ms) */
const SHIELD_TIME = 10_000;

export interface SimPlayer {
  /** Sa vitesse (px par pas), son temps de réaction (ms) */
  speed: number;
  reaction: number;
  /** Il évite une annonce, il saute une onde, tant de fois sur 1 */
  dodge: number;
  eye: number;
  /** Un objet tous les tant de ms */
  items: number;
}

export interface SimOutcome {
  /** Fini : le roi à terre (les cœurs comptés sans fin) */
  won: boolean;
  seconds: number;
  hearts: number;
  byPhase: number[];
  times: number[];
  states: Set<KingState>;
  causes: Record<string, number>;
  /** Ses vols, ceux qui ont touché le vrai, éclaté un faux */
  flights: number;
  crowns: number;
  fakes: number;
}

export const SIM_ARENA = { x: 2000, y: 2000, radius: 230 };

export function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function simulateKing(
  seed: number,
  player: SimPlayer,
  limit = 900_000
): SimOutcome {
  const arena = SIM_ARENA;
  const foe = new RoiChampignon(arena, 0, sequence(seed));
  const luck = sequence(seed * 7 + 3);
  const kart = {
    x: arena.x - 160,
    y: arena.y,
    way: Math.PI / 2,
    speed: 0,
    z: 0,
    vz: 0,
    airborne: false,
  };
  const out: SimOutcome = {
    won: false,
    seconds: 0,
    hearts: 0,
    byPhase: [0, 0, 0, 0],
    times: [0, 0, 0, 0],
    states: new Set(),
    causes: {},
    flights: 0,
    crowns: 0,
    fakes: 0,
  };
  const judged = new Map<object, { at: number; good: boolean }>();
  /** Une annonce vue : il s'en occupe, après son temps de réaction */
  const minds = (one: object, now: number) => {
    let seen = judged.get(one);
    if (!seen) {
      seen = { at: now + player.reaction, good: luck() < player.dodge };
      judged.set(one, seen);
    }
    return seen.good && now >= seen.at;
  };
  let now = 0;
  let last: Point = { x: kart.x, y: kart.y };
  let hopAt = -Infinity;
  let cued = false;
  let spun = 0;
  let safe = 0;
  let nextItem = player.items;
  let shield = 0;
  let chosen: King | null = null;
  let lined = false;
  while (now < limit && foe.hp > 0) {
    now += STEP;
    out.states.add(foe.state);
    out.times[foe.phase] += STEP / 1000;
    if (now >= nextItem) {
      nextItem = now + player.items;
      if (luck() < 0.5) {
        shield = now + SHIELD_TIME;
      }
    }
    // Où il va
    let goal: Point | null = null;
    if (foe.state === "flee" || foe.state === "trip") {
      goal = foe.real;
    } else if (kart.airborne && foe.caps.flight?.attack) {
      // (en vol : il garde le cap sur la couronne)
      goal = foe.caps.flight.to;
    } else if (foe.caps.ready(now) && foe.state === "ronde") {
      const standing = foe.kings.filter((one) => one.pose === "stand");
      if (!chosen || !standing.includes(chosen)) {
        const real = standing.find((one) => one.real);
        const others = standing.filter((one) => !one.real);
        chosen =
          real && (luck() < player.eye || others.length === 0)
            ? real
            : (others[Math.floor(luck() * others.length)] ?? null);
        lined = false;
      }
      if (chosen) {
        // (un chapeau à prendre de dehors, tourné vers lui)
        let least = Infinity;
        for (let k = 0; k < foe.caps.count; k++) {
          const cap = foe.caps.cap(k);
          const d = apart(cap, chosen) || 1;
          const ux = (cap.x - chosen.x) / d;
          const uy = (cap.y - chosen.y) / d;
          const behind = { x: cap.x + ux * 42, y: cap.y + uy * 42 };
          const off = Math.abs(
            wrap(
              Math.atan2(cap.x - kart.x, cap.y - kart.y) - Math.atan2(-ux, -uy)
            )
          );
          const far = apart(kart, cap);
          const straight = off < 0.8 && far > 8;
          const cost =
            (straight ? far : 60 + apart(kart, behind)) + Math.max(0, d - 120);
          if (
            apart(behind, arena) < arena.radius - 6 &&
            d < 165 &&
            !foe.clouds.covers(cap.x, cap.y, 2) &&
            cost < least
          ) {
            least = cost;
            goal = straight ? cap : behind;
          }
        }
        lined = !!goal;
      }
    } else {
      chosen = null;
    }
    if (!goal) {
      // (il tourne autour de lui, au large)
      const a = Math.atan2(kart.y - arena.y, kart.x - arena.x) + 0.45;
      goal = {
        x: arena.x + Math.cos(a) * arena.radius * 0.72,
        y: arena.y + Math.sin(a) * arena.radius * 0.72,
      };
    }
    let want = Math.atan2(goal.x - kart.x, goal.y - kart.y);
    // Ce qui s'annonce devant : il s'en écarte
    const zones: { o: object; x: number; y: number; r: number }[] =
      foe.clouds.list.map((one) => ({ o: one, x: one.x, y: one.y, r: one.r }));
    for (const king of foe.kings) {
      if (king.pose === "crouch" || king.pose === "hop") {
        const r = foe.phase === 2 ? STEP_RADIUS : LAND_RADIUS;
        zones.push({ o: king.to, x: king.to.x, y: king.to.y, r });
      } else if (king.pose === "stand" && foe.phase < 3 && !lined) {
        zones.push({ o: king, x: king.x, y: king.y, r: 20 });
      }
    }
    for (const zone of zones) {
      const dx = zone.x - kart.x;
      const dy = zone.y - kart.y;
      const d = Math.hypot(dx, dy);
      if (d > zone.r + 60 * Math.max(0.6, kart.speed) || !minds(zone.o, now)) {
        continue;
      }
      const off = wrap(Math.atan2(dx, dy) - want);
      const width = Math.asin(Math.min(1, (zone.r + 6) / Math.max(d, 1)));
      if (d < zone.r + 6) {
        want = Math.atan2(-dx, -dy);
      } else if (Math.abs(off) < width) {
        want = wrap(want + off - (off >= 0 ? 1 : -1) * width);
      }
    }
    if (foe.phase === 3) {
      want = foe.forest.steer(kart, kart.way, want, 2.5);
    }
    const dazed = now < spun;
    const wayBefore = kart.way;
    const top = player.speed * (foe.lendsShrink ? SHRINK_PACE : 1);
    if (!dazed) {
      const turn = wrap(want - kart.way);
      kart.way = wrap(kart.way + Math.max(-TURN, Math.min(TURN, turn)));
      if (!kart.airborne) {
        // (il lève le pied dans un virage serré)
        const pace = Math.abs(turn) > 1.2 ? top * 0.6 : top;
        kart.speed += Math.max(-ACCEL * 2, Math.min(ACCEL, pace - kart.speed));
      }
    } else if (!kart.airborne) {
      kart.speed *= 0.95;
    }
    kart.x += Math.sin(kart.way) * kart.speed;
    kart.y += Math.cos(kart.way) * kart.speed;
    if (kart.airborne) {
      kart.vz -= GRAVITY;
      kart.z += kart.vz;
      if (kart.z <= 0) {
        kart.z = 0;
        kart.airborne = false;
      }
    }
    const from = apart(kart, arena);
    if (from > arena.radius - 4) {
      const k = (arena.radius - 4) / from;
      kart.x = arena.x + (kart.x - arena.x) * k;
      kart.y = arena.y + (kart.y - arena.y) * k;
    }
    const prey: BossPrey = {
      x: kart.x,
      y: kart.y,
      vx: kart.x - last.x,
      vy: kart.y - last.y,
      airborne: kart.airborne,
      z: kart.z,
      heading: kart.way,
      turn: wrap(kart.way - wayBefore),
      hopping: now >= hopAt && now < hopAt + JUMP_DURATION,
    };
    const { phase, state } = foe;
    const events = foe.tick(now, prey);
    if (events.launch) {
      kart.airborne = true;
      kart.vz = events.launch;
      out.flights += events.bounced ? 1 : 0;
    }
    if (events.turn) {
      kart.way = wrap(kart.way + events.turn);
    }
    if (events.push) {
      kart.x += events.push.x;
      kart.y += events.push.y;
    }
    // (comme le vrai kart : ce qu'on le pousse ne compte pas dans sa vitesse)
    last = { x: kart.x, y: kart.y };
    out.crowns += events.crowned ? 1 : 0;
    out.fakes += events.popped ? 1 : 0;
    if (events.popped) {
      chosen = null;
    }
    if (events.jump && !cued && luck() < player.dodge) {
      hopAt = now + player.reaction * (0.6 + luck() * 0.6);
    }
    cued = !!events.jump;
    if ((events.heavy || events.rock) && now >= safe) {
      if (now < shield) {
        shield = 0;
        safe = now + SAFE / 2;
        continue;
      }
      const lost = events.heavy ? 2 : 1;
      const cause = `${events.heavy ? "heavy" : "rock"} ${state} ${phase}`;
      out.causes[cause] = (out.causes[cause] ?? 0) + lost;
      out.hearts += lost;
      out.byPhase[phase] += lost;
      spun = now + SPIN;
      safe = now + SPIN + SAFE;
    }
  }
  out.won = foe.hp <= 0;
  out.seconds = now / 1000;
  return out;
}
