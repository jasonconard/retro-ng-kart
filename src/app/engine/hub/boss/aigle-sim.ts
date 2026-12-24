import { Racer } from "../../models/racer";
import {
  Climber,
  CragGround,
  ClimbInput,
  wallPoint,
  wallSpot,
} from "../progression/climber";
import { aerieCrags, aerieOf, LEE_LONG, sheltered } from "./aerie";
import {
  Aigle,
  AigleState,
  DIVE_RADIUS,
  laneAt,
  LANES,
  SKIM_HALF,
} from "./aigle";
import type { BossPrey } from "./boss-foe";

/**
 * Un combat entier contre l'Aigle des cimes avec un joueur scripté, pour les essais
 * seulement (aigle-sim.spec.ts) : un petit kart qui tourne, bute contre les rochers et
 * grimpe pour de vrai (climber.ts). Il réagit aux annonces `reaction` ms plus tard, et une
 * partie des fois seulement (`dodge`) ; il ramasse un objet de temps en temps.
 */
const STEP = 1000 / 60;
const TURN = 3.2;
const FLIGHT = 450;
const SAFE = 1100;
const TIRED = 1100;

export interface SimPlayer {
  /** Sa vitesse (px par pas), son temps de réaction (ms) */
  speed: number;
  reaction: number;
  /** Il évite une annonce, il touche, tant de fois sur 1 */
  dodge: number;
  aim: number;
  /** Un objet tous les tant de ms */
  items: number;
}

export interface SimOutcome {
  won: boolean;
  seconds: number;
  hearts: number;
  byPhase: number[];
  /** Ses coups reçus, par attaque et phase (« dive 2 ») */
  causes: Record<string, number>;
  times: number[];
  states: Set<AigleState>;
  climbs: number;
  falls: number;
  /** Le plus long moment d'affilée sur la paroi (ms) */
  stuck: number;
}

export function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

export const SIM_ARENA = {
  x: 2000,
  y: 2000,
  radius: 240,
  direction: 270,
  floor: 300,
};

export function simulateAigle(
  seed: number,
  player: SimPlayer,
  limit = 900_000
): SimOutcome {
  const arena = SIM_ARENA;
  const aerie = aerieOf(arena);
  const foe = new Aigle({ ...arena, aerie }, 0, sequence(seed));
  const luck = sequence(seed * 7 + 3);
  const crags = new CragGround();
  crags.set("aire", [{ kind: "wall", wall: aerie.wall }, ...aerieCrags(aerie)]);
  const climber = new Climber([aerie.wall]);
  const ground = (x: number, y: number) => {
    const top = crags.at(x, y);
    return Number.isNaN(top) ? arena.floor : top;
  };
  const kart = {
    x: arena.x + 180,
    y: arena.y,
    h: arena.floor,
    prevH: arena.floor,
    rotation: 270,
    heading: 270,
    angle: 0,
    speed: 0,
    vz: 0,
    airborne: false,
    airTicks: 0,
    fallStart: -1,
    jumpStart: -1,
    againstWall: false,
  };
  const racer = kart as unknown as Racer;
  const out: SimOutcome = {
    won: false,
    seconds: 0,
    hearts: 0,
    byPhase: [0, 0, 0, 0],
    causes: {},
    times: [0, 0, 0, 0],
    states: new Set(),
    climbs: 0,
    falls: 0,
    stuck: 0,
  };
  const judged = new Map<string, { at: number; good: boolean }>();
  /** Une annonce vue : il s'en occupe, après son temps de réaction */
  const sees = (key: string, now: number) => {
    let one = judged.get(key);
    if (!one) {
      one = { at: now + player.reaction, good: luck() < player.dodge };
      judged.set(key, one);
    }
    return one.good && now >= one.at;
  };
  let now = 0;
  let held = 0;
  let nextItem = player.items / 2;
  let nextShot = 0;
  let safeUntil = 0;
  let spinUntil = 0;
  let still = 0;
  let aloft = 0;
  let wander = 0;
  /** Le nez contre un rocher : il recule et tourne, comme un joueur (pas) */
  let backing = 0;
  const knock = { x: 0, y: 0 };
  const shots: number[] = [];

  const move = (dx: number, dy: number) => {
    // (un mur : la carte d'un pas, axe par axe ; jamais plus haut que là où il est)
    const free = (x: number, y: number) => ground(x, y) <= kart.h + 4;
    if (free(kart.x + dx, kart.y + dy)) {
      kart.x += dx;
      kart.y += dy;
    } else if (free(kart.x + dx, kart.y)) {
      kart.x += dx;
    } else if (free(kart.x, kart.y + dy)) {
      kart.y += dy;
    }
    const ox = kart.x - arena.x;
    const oy = kart.y - arena.y;
    const far = Math.hypot(ox, oy);
    if (far > arena.radius) {
      kart.x = arena.x + (ox / far) * arena.radius;
      kart.y = arena.y + (oy / far) * arena.radius;
    }
  };

  /** Où il va maintenant, null : il attend sur place */
  const goal = (): { x: number; y: number } | null => {
    const key = foe.state + Math.round(foe.since);
    if (
      (foe.state === "flap" || foe.state === "blow") &&
      sees("gust" + (foe.state === "blow" ? "b" : key), now)
    ) {
      const { wind } = foe;
      if (sheltered(aerie, kart.x, kart.y, wind.x, wind.y)) {
        return null;
      }
      const lees = [...aerie.rocks, ...aerie.perches].map((rock) => ({
        x: rock.x + wind.x * (rock.r + LEE_LONG * 0.45),
        y: rock.y + wind.y * (rock.r + LEE_LONG * 0.45),
      }));
      lees.sort(
        (a, b) =>
          Math.hypot(a.x - kart.x, a.y - kart.y) -
          Math.hypot(b.x - kart.x, b.y - kart.y)
      );
      return lees[0];
    }
    if (
      foe.state === "dive" &&
      sees(key, now) &&
      Math.hypot(kart.x - foe.shadow.x, kart.y - foe.shadow.y) <
        DIVE_RADIUS + 30
    ) {
      // (il tourne, du côté où l'ombre n'est pas)
      const a = (kart.rotation * Math.PI) / 180;
      const side =
        (foe.shadow.x - kart.x) * Math.cos(a) -
        (foe.shadow.y - kart.y) * Math.sin(a);
      const way = side > 0 ? -1 : 1;
      return {
        x: kart.x + Math.cos(a) * way * 60,
        y: kart.y - Math.sin(a) * way * 60,
      };
    }
    if (
      (foe.state === "line" || foe.state === "skim") &&
      sees("l" + key, now)
    ) {
      const { lane } = foe;
      const px = kart.x - lane.x;
      const py = kart.y - lane.y;
      const side = px * lane.dy - py * lane.dx;
      if (Math.abs(side) < SKIM_HALF + 12) {
        const way = side >= 0 ? 1 : -1;
        return {
          x: kart.x + lane.dy * way * 60,
          y: kart.y - lane.dx * way * 60,
        };
      }
      return null;
    }
    if (foe.lendsClaws && (foe.state === "nest" || foe.state === "brace")) {
      const { d } = wallPoint(aerie.wall, kart.x, kart.y);
      if (kart.h > aerie.wall.base + 100 && d > 0) {
        return aerie.nest;
      }
      return Math.abs(wallPoint(aerie.wall, kart.x, kart.y).u) < 20
        ? wallSpot(aerie.wall, 0, 30)
        : wallSpot(aerie.wall, 0, -45);
    }
    // (il tourne dans l'arène, entre les rochers et le milieu)
    const a = wander;
    const at = {
      x: arena.x + Math.cos(a) * arena.radius * 0.27,
      y: arena.y + Math.sin(a) * arena.radius * 0.27,
    };
    if (Math.hypot(at.x - kart.x, at.y - kart.y) < 25) {
      wander += 0.7;
    }
    return at;
  };

  const drive = (spinning: boolean): ClimbInput => {
    const input: ClimbInput = {
      forward: false,
      back: false,
      left: false,
      right: false,
      jump: false,
      may: foe.lendsClaws,
      hit: spinning,
    };
    if (spinning) {
      return input;
    }
    const { climb } = climber;
    if (climb) {
      // Sur la paroi : son couloir, celui d'à côté devant une pierre
      let want = LANES.reduce((a, b) =>
        Math.abs(climb.u - laneAt(a)) <= Math.abs(climb.u - laneAt(b)) ? a : b
      ) as number;
      for (const stone of foe.stones) {
        if (stone.lane === want && sees("s" + Math.round(stone.at), now)) {
          want = stone.lane === 0 ? (climb.u >= 0 ? 1 : -1) : 0;
        }
      }
      const off = laneAt(want) * 0.95 - climb.u;
      const dir = Math.max(-55, Math.min(55, off * 5));
      input.forward = true;
      input.left = dir - climb.dir > 4;
      input.right = dir - climb.dir < -4;
      return input;
    }
    if (backing > 0) {
      backing--;
      input.back = true;
      input.left = true;
      return input;
    }
    const at = goal();
    if (at) {
      const want = (Math.atan2(at.x - kart.x, at.y - kart.y) * 180) / Math.PI;
      const turn = ((((want - kart.rotation) % 360) + 540) % 360) - 180;
      input.forward = true;
      input.left = turn > 3;
      input.right = turn < -3;
    }
    return input;
  };

  while (now < limit && foe.hp > 0) {
    now += STEP;
    out.states.add(foe.state);
    const { phase } = foe;
    out.times[phase] += STEP / 1000;
    const before = { x: kart.x, y: kart.y, h: kart.h };
    const spinning = now < spinUntil;
    const input = drive(spinning);
    const event = climber.tick(racer, input, ground);
    if (event === "grip") {
      out.climbs++;
    }
    if (event === "fall") {
      out.falls++;
    }
    if (!climber.on) {
      if (event && event !== "refused") {
        kart.speed = climber.pace * player.speed;
      }
      let want = input.forward ? player.speed : 0;
      if (input.back) {
        want = -player.speed * 0.6;
      }
      kart.speed += (want - kart.speed) * 0.05;
      const turn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      kart.rotation += turn * TURN;
      const a = (kart.rotation * Math.PI) / 180;
      move(Math.sin(a) * kart.speed, Math.cos(a) * kart.speed);
      const floor = ground(kart.x, kart.y);
      if (kart.h > floor + 1) {
        kart.airborne = true;
        kart.vz -= 0.06;
        kart.h = Math.max(floor, kart.h + kart.vz);
      } else {
        kart.airborne = false;
        kart.vz = 0;
        kart.h = floor;
      }
    }
    if (Math.abs(knock.x) + Math.abs(knock.y) > 0.01 && !climber.on) {
      move(knock.x, knock.y);
      knock.x *= 0.8;
      knock.y *= 0.8;
    }
    const prey: BossPrey = {
      x: kart.x,
      y: kart.y,
      vx: kart.x - before.x,
      vy: kart.y - before.y,
      airborne: kart.airborne,
      h: kart.h,
    };
    const events = foe.tick(now, prey);
    if (events.push) {
      if (climber.climb) {
        const { u } = wallPoint(
          aerie.wall,
          aerie.wall.x + events.push.x,
          aerie.wall.y + events.push.y
        );
        climber.climb.push += u;
      } else {
        move(events.push.x, events.push.y);
      }
    }
    if ((events.rock || events.heavy) && now >= safeUntil) {
      out.hearts += events.heavy ? 2 : 1;
      out.byPhase[phase] += events.heavy ? 2 : 1;
      const cause = `${foe.state} ${phase}`;
      out.causes[cause] = (out.causes[cause] ?? 0) + 1;
      safeUntil = now + SAFE + TIRED;
      spinUntil = now + TIRED;
      if (events.knock) {
        knock.x = events.knock.x * 0.2;
        knock.y = events.knock.y * 0.2;
      }
    }
    // Ses objets : gardés pour quand l'aigle se pose
    if (held === 0 && now >= nextItem) {
      held = 1;
    }
    if (
      held > 0 &&
      now >= nextShot &&
      foe.state === "perched" &&
      now - foe.since > player.reaction &&
      !spinning
    ) {
      held--;
      nextItem = now + player.items;
      nextShot = now + 900;
      if (luck() < player.aim) {
        shots.push(now + FLIGHT);
      }
    }
    while (shots.length > 0 && shots[0] <= now) {
      shots.shift();
      foe.struckBy("missile", now);
    }
    const moved =
      Math.hypot(kart.x - before.x, kart.y - before.y) +
      Math.abs(kart.h - before.h);
    aloft = climber.on ? aloft + STEP : 0;
    out.stuck = Math.max(out.stuck, aloft);
    still = moved < 0.25 && input.forward && !climber.on ? still + STEP : 0;
    if (still > 260) {
      backing = 28;
      aloft = climber.on ? aloft + STEP : 0;
      out.stuck = Math.max(out.stuck, aloft);
      still = 0;
      wander += 0.5;
    }
  }
  out.won = foe.hp <= 0;
  out.seconds = now / 1000;
  return out;
}
