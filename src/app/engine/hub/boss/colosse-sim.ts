import type { Point } from "../../models/point";
import type { BossPrey } from "./boss-foe";
import {
  BLOCK_RADIUS,
  CHARGE_HALF,
  Colosse,
  COLOSSE_RADIUS,
  ColosseRock,
  ColosseState,
  FROST_GRIP,
  POUND_RADIUS,
  ROCK_RADIUS,
  SLIDE_HALF,
} from "./colosse";

/**
 * Un combat entier contre le Colosse de givre avec un joueur scripté, pour les essais
 * seulement (colosse-sim.spec.ts) : un kart de 200cc qui prend sa vitesse, tourne, glisse
 * sur le verglas, cogne les rochers. Il réagit `reaction` ms après une annonce, et tant de
 * fois sur 1 seulement (`dodge`) ; il pense à se cacher derrière un rocher tant de fois
 * sur 1 (`bait`).
 */
const STEP = 1000 / 60;
/** Il tourne (rad par pas), prend sa vitesse (px par pas) */
const TURN = 0.05;
const ACCEL = 0.028;
const SAFE = 1100;
const SPIN = 900;
/** Dans le blizzard, il ne voit une annonce que de près (px) */
const SHIELD_TIME = 10_000;

export interface SimPilot {
  /** Sa vitesse de pointe (px par pas), son temps de réaction (ms) */
  speed: number;
  reaction: number;
  dodge: number;
  bait: number;
  /** Un objet tous les tant de ms (jamais un missile) ; Infinity : aucun */
  items: number;
  /** Il ne touche à rien : à l'arrêt, là où il est parti */
  still?: boolean;
}

export interface SimFight {
  won: boolean;
  seconds: number;
  hearts: number;
  /** Quand son cinquième cœur est tombé (s), Infinity : jamais */
  lostAt: number;
  byPhase: number[];
  times: number[];
  states: Set<ColosseState>;
  causes: Record<string, number>;
  charges: number;
  crashes: number;
  hits: number;
  fires: number;
}

export const SIM_ARENA = { x: 2000, y: 2000, radius: 300, direction: 180 };

export function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Derrière ce rocher, vu de lui */
const behind = (foe: Colosse, rock: ColosseRock, far = 46): Point => {
  const d = apart(foe, rock) || 1;
  return {
    x: rock.x + ((rock.x - foe.x) / d) * far,
    y: rock.y + ((rock.y - foe.y) / d) * far,
  };
};

export function simulateColosse(
  seed: number,
  player: SimPilot,
  limit = 900_000,
  hearts = 5
): SimFight {
  const arena = SIM_ARENA;
  const foe = new Colosse(arena, 0, sequence(seed));
  const luck = sequence(seed * 7 + 3);
  const kart = {
    x: arena.x,
    y: arena.y + arena.radius * 0.75,
    way: Math.PI,
    heading: Math.PI,
    speed: 0,
  };
  const out: SimFight = {
    won: false,
    seconds: 0,
    hearts: 0,
    lostAt: Infinity,
    byPhase: [0, 0, 0, 0],
    times: [0, 0, 0, 0],
    states: new Set(),
    causes: {},
    charges: 0,
    crashes: 0,
    hits: 0,
    fires: 0,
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
  let spun = 0;
  let safe = 0;
  let nextItem = player.items;
  let shield = 0;
  let icy = false;
  let knock = { x: 0, y: 0 };
  let cover: ColosseRock | null = null;
  let baits = true;
  let around = 1;
  while (now < limit && foe.hp > 0) {
    now += STEP;
    out.states.add(foe.state);
    out.times[foe.phaseShown] += STEP / 1000;
    if (now >= nextItem) {
      nextItem = now + player.items;
      if (luck() < 0.5) {
        shield = now + SHIELD_TIME;
      }
    }
    // Où il va
    let goal: Point | null = null;
    let slow = false;
    if (foe.bare && foe.hp > 0) {
      // (pendant qu'il est refermé : il prend du champ, puis revient)
      goal = foe.open(now) || apart(kart, foe.heart) > 70 ? foe.heart : null;
    } else if (foe.state === "aim" || foe.state === "charge") {
      if (!cover || cover.back > 0) {
        let least = Infinity;
        for (const rock of foe.rocks) {
          const cost = apart(kart, behind(foe, rock));
          const hidden = apart(behind(foe, rock), arena) < arena.radius - 8;
          if (rock.back === 0 && hidden && cost < least) {
            least = cost;
            cover = rock;
          }
        }
        baits = luck() < player.bait;
      }
      if (cover && baits) {
        goal = behind(foe, cover);
        slow = apart(kart, goal) < 26;
      }
    } else {
      cover = null;
    }
    if (!goal && foe.phaseShown === 2 && foe.storm > 0.5) {
      let least = Infinity;
      for (const fire of foe.fires) {
        const d = apart(kart, fire);
        if (!fire.lit && d < least) {
          least = d;
          goal = fire;
        }
      }
    }
    if (!goal) {
      // (il tourne au large, d'un côté ou de l'autre)
      const a = Math.atan2(kart.y - arena.y, kart.x - arena.x) + 0.45 * around;
      goal = {
        x: arena.x + Math.cos(a) * arena.radius * 0.76,
        y: arena.y + Math.sin(a) * arena.radius * 0.76,
      };
      if (luck() < 0.002) {
        around = -around;
      }
    }
    let want = Math.atan2(goal.x - kart.x, goal.y - kart.y);
    // Ce qui s'annonce devant : il s'en écarte
    const zones: { o: object; x: number; y: number; r: number }[] = [];
    for (const block of foe.blocks) {
      zones.push({ o: block, ...block.to, r: BLOCK_RADIUS });
    }
    if (foe.state === "pound") {
      zones.push({ o: foe.frost, ...foe.fists(), r: POUND_RADIUS });
    }
    for (const rock of foe.rocks) {
      if (rock.back === 0) {
        zones.push({ o: rock, x: rock.x, y: rock.y, r: ROCK_RADIUS + 3 });
      }
    }
    if (!foe.bare) {
      zones.push({ o: foe, x: foe.x, y: foe.y, r: COLOSSE_RADIUS + 6 });
    }
    const sight = foe.sight();
    for (const zone of zones) {
      const dx = zone.x - kart.x;
      const dy = zone.y - kart.y;
      const d = Math.hypot(dx, dy);
      if (d > Math.min(sight, zone.r + 75)) {
        continue;
      }
      if (!("back" in zone.o) && zone.o !== foe && !minds(zone.o, now)) {
        continue;
      }
      const off = wrap(Math.atan2(dx, dy) - want);
      const width = Math.asin(Math.min(1, (zone.r + 7) / Math.max(d, 1)));
      if (d < zone.r + 5) {
        want = Math.atan2(-dx, -dy);
        slow = false;
      } else if (Math.abs(off) < width) {
        want = wrap(want + off - (off >= 0 ? 1 : -1) * width);
      }
    }
    // Un couloir (un bloc glissé, sa charge) : il en sort par le côté
    const lanes: {
      o: object;
      x: number;
      y: number;
      way: number;
      long: number;
      half: number;
    }[] = foe.slides.map((one) => ({ o: one, ...one, half: SLIDE_HALF }));
    if (foe.run) {
      lanes.push({ o: foe.run, ...foe.run, half: CHARGE_HALF });
    }
    for (const lane of lanes) {
      const sin = Math.sin(lane.way);
      const cos = Math.cos(lane.way);
      const rx = kart.x - lane.x;
      const ry = kart.y - lane.y;
      const along = rx * sin + ry * cos;
      const side = rx * cos - ry * sin;
      if (
        along > -20 &&
        along < lane.long + 20 &&
        Math.abs(side) < lane.half + 10 &&
        minds(lane.o, now)
      ) {
        const s = side >= 0 ? 1 : -1;
        want = Math.atan2(cos * s + sin * 0.3, -sin * s + cos * 0.3);
        slow = false;
      }
    }
    const dazed = now < spun;
    const wayBefore = kart.way;
    if (!dazed && !player.still) {
      const turn = wrap(want - kart.way);
      kart.way = wrap(kart.way + Math.max(-TURN, Math.min(TURN, turn)));
      const pace = slow
        ? 0
        : Math.abs(turn) > 1
          ? player.speed * 0.6
          : player.speed;
      kart.speed += Math.max(-ACCEL * 2.4, Math.min(ACCEL, pace - kart.speed));
    } else {
      kart.speed *= 0.95;
    }
    // (sur le verglas, il continue sur sa lancée)
    const grip = icy ? FROST_GRIP : 1;
    kart.heading = wrap(kart.heading + wrap(kart.way - kart.heading) * grip);
    const nx = kart.x + Math.sin(kart.heading) * kart.speed + knock.x;
    const ny = kart.y + Math.cos(kart.heading) * kart.speed + knock.y;
    knock = { x: knock.x * 0.8, y: knock.y * 0.8 };
    if (foe.solid(nx, ny, kart)) {
      kart.speed *= -0.35;
    } else {
      kart.x = nx;
      kart.y = ny;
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
      airborne: false,
      heading: kart.way,
      turn: wrap(kart.way - wayBefore),
    };
    const { phaseShown: phase, state } = foe;
    const events = foe.tick(now, prey);
    icy = !!events.slip;
    if (
      events.push &&
      !foe.solid(kart.x + events.push.x, kart.y + events.push.y, kart)
    ) {
      kart.x += events.push.x;
      kart.y += events.push.y;
    }
    last = { x: kart.x, y: kart.y };
    out.charges += events.charged ? 1 : 0;
    out.crashes += events.crashed ? 1 : 0;
    out.hits += events.scored ? 1 : 0;
    out.fires += events.lit ? 1 : 0;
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
      if (out.hearts >= hearts && out.lostAt === Infinity) {
        out.lostAt = now / 1000;
      }
      if (events.knock) {
        knock = { x: events.knock.x * 0.2, y: events.knock.y * 0.2 };
      }
      spun = now + SPIN;
      safe = now + SPIN + SAFE;
    }
  }
  out.won = foe.hp <= 0;
  out.seconds = now / 1000;
  return out;
}
