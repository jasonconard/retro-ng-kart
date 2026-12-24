import type { Point } from "../../models/point";
import { JUMP_DURATION } from "../../models/racer";
import {
  Carpe,
  CarpeEvents,
  CarpeState,
  CREST_GAP,
  LANE_HALF,
  SKY_CLIMB,
} from "./carpe";
import {
  CARPE_ARENA,
  inDeep,
  MEADOW,
  POOL,
  POOL_DEEP,
  SKY_CURRENT,
  SKY_FALL,
  SKY_FOOT,
  SKY_WIDTH,
  underFall,
} from "./carpe-falls";

/**
 * Un combat entier contre la Carpe céleste avec un joueur scripté, pour les essais
 * seulement (carpe-sim.spec.ts) : un petit kart qui tourne, accélère, cogne, tombe à l'eau
 * et grimpe pour de vrai. Il réagit `reaction` ms après une annonce, et une partie des fois
 * seulement (`dodge`). Sans aucun objet. Le même pilote conduit le vrai kart
 * (hub-boss-carpe.spec.ts).
 */
const STEP = 1000 / 60;
const TURN = 0.055;
const ACCEL = 0.035;
const SAFE = 1100;
const SPIN = 900;
/** Repêché : si longtemps hors du jeu (ms) */
const CARRY = 2200;

export interface SimPilot {
  /** px par pas (en 200cc, un kart moyen : 2,2) */
  speed: number;
  reaction: number;
  dodge: number;
  /** Il longe la Carpe quand elle boit ; sinon il tourne en rond */
  aims: boolean;
  still?: boolean;
}

export interface SimOutcome {
  won: boolean;
  seconds: number;
  hearts: number;
  lostAt: number;
  byPhase: number[];
  times: number[];
  states: Set<CarpeState>;
  causes: Record<string, number>;
  events: Record<string, number>;
  drowned: number;
  /** De la cascade à la Source (s) */
  climb: number;
}

export function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export interface SimKart extends Point {
  /** Son cap (rad, vers (sin, cos)), sa vitesse (px par pas), sa hauteur (px) */
  way: number;
  speed: number;
  z: number;
}

export interface Steer {
  want: number;
  pace: number;
  jump: boolean;
  /** Dans une bulle : il appuie */
  press: boolean;
  /** Sur la cascade : vers où en largeur (x), null : tout droit */
  across: number | null;
}

export class CarpePilot {
  private readonly judged = new Map<unknown, { at: number; good: boolean }>();
  private around = 1;
  private cued = false;
  private hopAt = Infinity;
  private pressAt = 0;

  constructor(
    private readonly foe: Carpe,
    private readonly player: SimPilot,
    private readonly luck: () => number
  ) {}

  private minds(one: unknown, now: number): boolean {
    let seen = this.judged.get(one);
    if (!seen) {
      seen = {
        at: now + this.player.reaction,
        good: this.luck() < this.player.dodge,
      };
      this.judged.set(one, seen);
    }
    return seen.good && now >= seen.at;
  }

  /** `kart` : depuis le milieu de l'arène */
  steer(now: number, kart: SimKart, cue: boolean, climbing: boolean): Steer {
    const { foe, player } = this;
    if (cue && !this.cued) {
      this.hopAt =
        this.luck() < player.dodge ? now + player.reaction * 0.7 : Infinity;
    }
    this.cued = cue;
    const jump = now >= this.hopAt;
    if (jump) {
      this.hopAt = Infinity;
    }
    let press = false;
    if (foe.trap && now >= this.pressAt) {
      press = now - foe.time(now) + foe.trap.at + player.reaction < now;
      this.pressAt = now + 190;
    }
    if (climbing) {
      return {
        want: Math.PI,
        pace: player.speed,
        jump,
        press,
        across: this.onFall(now, kart),
      };
    }
    let goal: Point | null = null;
    let pace = player.speed;
    if (player.aims && foe.scales.length > 0) {
      goal = this.alongHer(kart);
      const near = goal ? apart(kart, goal) : 0;
      pace = near < 60 ? Math.min(pace, 1.5) : pace;
    } else if (player.aims && foe.wall && !foe.atSource) {
      goal = { x: 0, y: SKY_FOOT - 10 };
      if (Math.abs(kart.x) > 45 || kart.y < SKY_FOOT + 20) {
        goal = { x: 0, y: SKY_FOOT + 75 };
      }
    } else if (foe.atSource) {
      goal = { x: 0, y: SKY_FOOT - 45 };
      pace = 0.5;
    }
    if (!goal) {
      const a =
        Math.atan2(kart.y - MEADOW.y, kart.x - MEADOW.x) + 0.6 * this.around;
      goal = {
        x: MEADOW.x + Math.cos(a) * 125,
        y: MEADOW.y + Math.sin(a) * 105,
      };
      if (this.luck() < 0.002) {
        this.around = -this.around;
      }
      pace = player.aims ? player.speed * 0.8 : player.speed;
    }
    // Un cercle au sol : il en sort, ou n'y entre pas
    for (const one of [foe.mark, foe.foam, foe.slap]) {
      if (!one || foe.atSource || !this.minds(one, now)) {
        continue;
      }
      const away = apart(kart, one);
      if (away < 66) {
        // (devant lui s'il en sort bientôt ainsi, sinon au plus court)
        const out = Math.atan2(kart.x - one.x, kart.y - one.y);
        const turn = wrap(out - kart.way);
        const way = kart.way + Math.max(-0.8, Math.min(0.8, turn));
        goal = {
          x: kart.x + Math.sin(way) * 60,
          y: kart.y + Math.cos(way) * 60,
        };
        pace = player.speed;
      } else if (away < 105) {
        const off = wrap(this.toward(kart, one) - this.toward(kart, goal));
        if (Math.abs(off) < 0.7) {
          pace = Math.min(pace, 0.6);
        }
      }
    }
    // Les bulles : il les contourne
    let want = this.toward(kart, goal);
    for (const one of foe.bubbles) {
      const d = apart(kart, one);
      if (one.fall || d > 75 || !this.minds(one, now)) {
        continue;
      }
      const off = wrap(this.toward(kart, one) - want);
      if (Math.abs(off) < 0.8) {
        want = wrap(want + (off >= 0 ? -1 : 1) * (0.8 - Math.abs(off)));
        pace = player.speed;
      }
    }
    // Le bassin : il ne coupe pas par le milieu
    if (!foe.atSource) {
      const d = apart(kart, POOL);
      const wide = POOL_DEEP + 24;
      const off = wrap(this.toward(kart, POOL) - want);
      const width = Math.asin(Math.min(1, wide / Math.max(d, 1)));
      if (d < wide + 60 && Math.abs(off) < width) {
        want = wrap(want + off - (off >= 0 ? 1 : -1) * width);
      }
    }
    return { want, pace, jump, press, across: null };
  }

  /** Vers une écaille, par le bout du corps qui met les autres devant lui */
  private alongHer(kart: SimKart): Point {
    let best: Point = kart;
    let least = Infinity;
    for (const one of this.foe.scales) {
      const cost =
        apart(kart, one) +
        38 * Math.abs(wrap(this.toward(kart, one) - kart.way));
      if (cost < least) {
        least = cost;
        best = one;
      }
    }
    if (this.foe.atSource) {
      return best;
    }
    // (tout près mais de travers : il prend du champ vers la prairie)
    const off = Math.abs(wrap(this.toward(kart, best) - kart.way));
    if (off > 1.2 && apart(kart, best) < 60) {
      return {
        x: kart.x + Math.sin(kart.way) * 40,
        y: kart.y + Math.cos(kart.way) * 40 + 30,
      };
    }
    return best;
  }

  private onFall(now: number, kart: SimKart): number | null {
    const { foe } = this;
    const { crest, lane } = foe;
    if (lane && this.minds(lane, now)) {
      const side = lane.x > 0 ? -1 : 1;
      const out = lane.x + side * (LANE_HALF + 20);
      return Math.abs(kart.x - lane.x) < LANE_HALF + 12 ? out : null;
    }
    if (crest && this.minds(crest, now)) {
      return Math.abs(kart.x - crest.gap) > CREST_GAP - 14 ? crest.gap : null;
    }
    for (const one of foe.bubbles) {
      if (
        one.z > kart.z - 10 &&
        one.z - kart.z < 90 &&
        Math.abs(one.x - kart.x) < 28 &&
        this.minds(one, now)
      ) {
        return one.x > 0 ? one.x - 45 : one.x + 45;
      }
    }
    const scale = foe.scales[0];
    if (scale && this.player.aims) {
      return Math.abs(scale.x - kart.x) > 8 ? scale.x : null;
    }
    return null;
  }

  private toward(from: Point, to: Point): number {
    return Math.atan2(to.x - from.x, to.y - from.y);
  }
}

export function simulateCarpe(
  seed: number,
  player: SimPilot,
  limit = 600_000,
  playerHp = 7,
  from = 0
): SimOutcome {
  const arena = CARPE_ARENA;
  const floor = arena.floor!;
  const foe = new Carpe(arena, 0, sequence(seed));
  if (from > 0) {
    foe.hp = Math.round(foe.notches[from - 1] * foe.maxHp);
    foe.restart(0);
  }
  const luck = sequence(seed * 7 + 3);
  const pilot = new CarpePilot(foe, player, luck);
  const kart: SimKart = { x: 0, y: 225, way: Math.PI, speed: 0, z: 0 };
  const out: SimOutcome = {
    won: false,
    seconds: 0,
    hearts: 0,
    lostAt: Infinity,
    byPhase: [0, 0, 0, 0],
    times: [0, 0, 0, 0],
    states: new Set(),
    causes: {},
    events: {},
    drowned: 0,
    climb: 0,
  };
  let now = 0;
  let last: Point = { ...kart };
  let spun = 0;
  let safe = 0;
  let hop = -Infinity;
  let cue = false;
  let climbing = false;
  let lifted = 0;
  let began = 0;
  let air = false;
  let push: Point | null = null;
  const knock = { x: 0, y: 0 };
  while (now < limit && foe.hp > 0) {
    now += STEP;
    out.states.add(foe.state);
    out.times[foe.phaseShown] += STEP / 1000;
    const act = pilot.steer(now, kart, cue, climbing);
    if (act.jump && !player.still) {
      hop = now;
    }
    const dazed = now < spun || !!player.still || foe.holds;
    if (foe.wall && !began) {
      began = now;
    }
    if (now < lifted) {
      // (l'aimant le repose dans la prairie)
      kart.x = MEADOW.x;
      kart.y = MEADOW.y + 60;
      kart.speed = 0;
    } else if (climbing) {
      const cur = SKY_CURRENT * Math.min(1, Math.max(0.15, kart.z / 40));
      if (dazed) {
        kart.z -= now < spun ? cur * 1.7 : cur;
      } else {
        const off = act.across === null ? 0 : act.across - kart.x;
        const lean = Math.max(-1, Math.min(1, off / 14)) * 1.05;
        const v = SKY_CLIMB * (off ? 0.85 : 1);
        kart.x += Math.sin(lean) * v;
        kart.z += Math.cos(lean) * v - cur;
      }
      const side = SKY_WIDTH / 2;
      kart.x = Math.max(-side, Math.min(side, kart.x));
      if (kart.z <= 0) {
        climbing = false;
        kart.z = 0;
        kart.y = SKY_FOOT + 9;
        kart.speed = 0;
      } else if (kart.z >= SKY_FALL) {
        climbing = false;
        kart.z = SKY_FALL;
        kart.y = SKY_FOOT - 8;
        kart.way = Math.PI;
        kart.speed = 1.2;
        out.climb ||= (now - began) / 1000;
      }
    } else {
      if (dazed) {
        kart.speed *= foe.holds ? 0.6 : 0.95;
      } else {
        const turn = wrap(act.want - kart.way);
        kart.way = wrap(kart.way + Math.max(-TURN, Math.min(TURN, turn)));
        const top = Math.min(act.pace, Math.abs(turn) > 1 ? 1.1 : player.speed);
        kart.speed += Math.max(-ACCEL * 3, Math.min(ACCEL, top - kart.speed));
      }
      let nx =
        kart.x + Math.sin(kart.way) * kart.speed + knock.x + (push?.x ?? 0);
      let ny =
        kart.y + Math.cos(kart.way) * kart.speed + knock.y + (push?.y ?? 0);
      knock.x *= 0.8;
      knock.y *= 0.8;
      const r = Math.hypot(nx, ny);
      if (r > 304) {
        nx *= 304 / r;
        ny *= 304 / r;
        kart.speed *= 0.9;
      }
      const column = !!foe.wall && kart.z < 1 && underFall(nx, ny);
      if (
        column &&
        ny < SKY_FOOT &&
        kart.y >= SKY_FOOT &&
        Math.abs(nx) < SKY_WIDTH / 2 &&
        !dazed
      ) {
        climbing = true;
        kart.z = 0.1;
        kart.y = SKY_FOOT + 5;
      } else if (
        column ||
        foe.solid(arena.x + nx, arena.y + ny, {
          x: arena.x + kart.x,
          y: arena.y + kart.y,
        })
      ) {
        kart.speed *= 0.6;
      } else {
        kart.x = nx;
        kart.y = ny;
        if (kart.z > 1 && !underFall(nx, ny)) {
          // (hors de la Source : il retombe au pied)
          kart.z = 0;
          kart.y = SKY_FOOT + 14;
          lifted = now + 900;
        }
      }
      if (!foe.wall && inDeep(kart.x, kart.y)) {
        lifted = now + CARRY;
        out.drowned++;
      }
    }
    air = now < lifted;
    const { state } = foe;
    const phase = foe.phaseShown;
    const { step } = foe;
    const events = foe.tick(now, {
      x: arena.x + kart.x,
      y: arena.y + kart.y,
      vx: kart.x - last.x,
      vy: kart.y - last.y,
      airborne: air,
      hopping: now - hop < JUMP_DURATION,
      heading: kart.way,
      h: floor + kart.z,
      pressed: act.press && !player.still,
    });
    push = events.push ?? null;
    cue = !!events.jump;
    count(out.events, events);
    last = { x: kart.x, y: kart.y };
    if (events.rock && now >= safe) {
      const key = `${state}${state === "sky" ? ` ${step}` : ""} ${phase + 1}`;
      out.causes[key] = (out.causes[key] ?? 0) + 1;
      out.hearts++;
      out.byPhase[phase]++;
      if (out.hearts >= playerHp && out.lostAt === Infinity) {
        out.lostAt = now / 1000;
      }
      spun = now + SPIN;
      safe = now + SPIN + SAFE;
      if (events.knock) {
        knock.x = events.knock.x * 0.2;
        knock.y = events.knock.y * 0.2;
      }
    }
  }
  out.won = foe.hp <= 0;
  out.seconds = now / 1000;
  return out;
}

function count(into: Record<string, number>, events: CarpeEvents) {
  for (const [key, value] of Object.entries(events)) {
    if (value) {
      into[key] = (into[key] ?? 0) + 1;
    }
  }
}
