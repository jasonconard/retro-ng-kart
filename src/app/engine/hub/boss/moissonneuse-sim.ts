import type { Point } from "../../models/point";
import type { BossPrey } from "./boss-foe";
import {
  CHARGE_HALF,
  FieldRock,
  LOB_RADIUS,
  Moissonneuse,
  MoissonneuseState,
  ROCK_RADIUS,
  ROLL_HALF,
  stopsHer,
} from "./moissonneuse";

/**
 * Un combat entier contre la Moissonneuse avec un joueur scripté, pour les essais
 * seulement (moissonneuse-sim.spec.ts) : un kart de 200cc qui prend sa vitesse, tourne,
 * cogne les rocs. Il réagit `reaction` ms après une annonce, et tant de fois sur 1
 * seulement (`dodge`) ; il pense à se cacher derrière un roc tant de fois sur 1 (`bait`).
 */
const STEP = 1000 / 60;
/** Il tourne (rad par pas), prend sa vitesse (px par pas) */
const TURN = 0.05;
const ACCEL = 0.028;
const SAFE = 1100;
const SPIN = 900;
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
  /** Quand son dernier cœur est tombé (s), Infinity : jamais */
  lostAt: number;
  byPhase: number[];
  times: number[];
  states: Set<MoissonneuseState>;
  causes: Record<string, number>;
  charges: number;
  crashes: number;
  hits: number;
  /** Le plus longtemps dans un même état (ms) */
  longest: number;
  /** Le moins de rocs qui l'arrêtent, au moment où elle vise */
  fewest: number;
}

export const SIM_ARENA = { x: 2000, y: 2000, radius: 300, direction: 0 };
export const SIM_HEARTS = 6;

export function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Derrière ce roc, vu d'elle */
const behind = (foe: Moissonneuse, rock: FieldRock, far = 48): Point => {
  const d = apart(foe, rock) || 1;
  return {
    x: rock.x + ((rock.x - foe.x) / d) * far,
    y: rock.y + ((rock.y - foe.y) / d) * far,
  };
};

export function simulateMoissonneuse(
  seed: number,
  player: SimPilot,
  limit = 900_000,
  hearts = SIM_HEARTS
): SimFight {
  const arena = SIM_ARENA;
  const foe = new Moissonneuse(arena, 0, sequence(seed));
  const luck = sequence(seed * 7 + 3);
  const kart = {
    x: arena.x,
    y: arena.y - arena.radius * 0.75,
    way: 0,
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
    longest: 0,
    fewest: Infinity,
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
  let knock = { x: 0, y: 0 };
  let cover: FieldRock | null = null;
  let baits = true;
  let around = 1;
  while (now < limit && foe.hp > 0) {
    now += STEP;
    out.states.add(foe.state);
    out.times[foe.phaseShown] += STEP / 1000;
    out.longest = Math.max(out.longest, now - foe.since);
    if (now >= nextItem) {
      nextItem = now + player.items;
      if (luck() < 0.5) {
        shield = now + SHIELD_TIME;
      }
    }
    // Où il va
    let goal: Point | null = null;
    let slow = false;
    if (foe.state === "stalled") {
      // (pendant qu'il est refermé : il prend du champ, puis revient ; par l'arrière)
      const at = foe.spot(-96, 0);
      const engine = foe.engine();
      const inLine =
        apart(kart, at) < 34 || apart(kart, engine) < apart(at, engine) * 0.8;
      goal = foe.open(now) && inLine ? engine : at;
    } else if (["aim", "charge", "back"].includes(foe.state)) {
      if (!cover || !stopsHer(cover, foe.strong)) {
        let least = Infinity;
        for (const rock of foe.rocks) {
          const cost = apart(kart, behind(foe, rock));
          const hidden = apart(behind(foe, rock), arena) < arena.radius - 8;
          if (stopsHer(rock, foe.strong) && hidden && cost < least) {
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
    if (!goal) {
      // (il tourne au large, d'un côté ou de l'autre)
      const a = Math.atan2(kart.y - arena.y, kart.x - arena.x) + 0.45 * around;
      goal = {
        x: arena.x + Math.cos(a) * arena.radius * 0.78,
        y: arena.y + Math.sin(a) * arena.radius * 0.78,
      };
      if (luck() < 0.002) {
        around = -around;
      }
    }
    let want = Math.atan2(goal.x - kart.x, goal.y - kart.y);
    // Ce qui s'annonce devant : il s'en écarte
    const zones: {
      o: object;
      x: number;
      y: number;
      r: number;
      own: boolean;
    }[] = [];
    for (const lob of foe.lobs) {
      zones.push({ o: lob, ...lob.to, r: LOB_RADIUS, own: false });
    }
    for (const fire of foe.fires) {
      zones.push({ o: fire, x: fire.x, y: fire.y, r: fire.r, own: false });
    }
    for (const rock of foe.rocks) {
      if (rock.back === 0) {
        const { x, y } = rock;
        zones.push({ o: rock, x, y, r: ROCK_RADIUS + 3, own: true });
      }
    }
    if (foe.state !== "charge") {
      const nose = foe.spot(34, 0);
      const tail = foe.spot(-14, 0);
      zones.push(
        { o: foe, x: nose.x, y: nose.y, r: 38, own: true },
        { o: foe, x: tail.x, y: tail.y, r: 30, own: true }
      );
    }
    for (const zone of zones) {
      const dx = zone.x - kart.x;
      const dy = zone.y - kart.y;
      const d = Math.hypot(dx, dy);
      if (d > zone.r + 75 || (!zone.own && !minds(zone.o, now))) {
        continue;
      }
      if (zone.o === foe && foe.open(now) && apart(kart, foe.engine()) < 60) {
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
    // Un couloir (une botte roulée, sa charge) : il en sort par le côté
    const lanes: (Point & {
      o: object;
      way: number;
      long: number;
      half: number;
    })[] = foe.rolls.map((one) => ({ o: one, ...one, half: ROLL_HALF }));
    if (foe.run) {
      // (jusqu'au roc qui l'arrête : derrière, on est à l'abri)
      const { run } = foe;
      lanes.push({ o: run, ...run, long: run.long + 45, half: CHARGE_HALF });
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
    const nx = kart.x + Math.sin(kart.way) * kart.speed + knock.x;
    const ny = kart.y + Math.cos(kart.way) * kart.speed + knock.y;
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
    if (events.charged) {
      out.fewest = Math.min(
        out.fewest,
        foe.rocks.filter((one) => stopsHer(one, foe.strong)).length
      );
    }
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
