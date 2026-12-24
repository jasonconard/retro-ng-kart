import type { Point } from "../../models/point";
import { JUMP_DURATION } from "../../models/racer";
import {
  DjNeon,
  LASER_GAPS,
  NEON_REACH,
  NeonEvents,
  NeonState,
  VINYL_LANE,
  VINYL_TIME,
} from "./dj-neon";
import {
  BOOTH,
  NEON_ARENA,
  SPEAKERS,
  SPEAKER_RADIUS,
  TILE,
  TILES,
  tileAt,
} from "./neon-stage";

/**
 * Un combat entier contre DJ Néon avec un joueur scripté, pour les essais seulement
 * (dj-neon-sim.spec.ts) : un petit kart qui tourne, accélère et cogne pour de vrai. Il
 * réagit `reaction` ms après une annonce, et une partie des fois seulement (`dodge`).
 * Sans aucun objet. Le même pilote conduit le vrai kart (hub-boss-neon.spec.ts).
 */
const STEP = 1000 / 60;
const TURN = 0.055;
const ACCEL = 0.035;
const SAFE = 1100;
const SPIN = 900;

export interface SimPilot {
  /** px par pas (en 200cc, un kart moyen : 2,4) */
  speed: number;
  reaction: number;
  /** Il s'occupe d'une annonce tant de fois sur 1 */
  dodge: number;
  /** Il vise les dorées, les prises, l'image ; sinon il tourne en rond */
  aims: boolean;
  /** Il ne bouge pas */
  still?: boolean;
}

export interface SimOutcome {
  won: boolean;
  seconds: number;
  hearts: number;
  /** Quand (s) il aurait perdu ses `playerHp` premiers cœurs */
  lostAt: number;
  byPhase: number[];
  times: number[];
  states: Set<NeonState>;
  causes: Record<string, number>;
  events: Record<string, number>;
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
  /** Son cap (rad, vers (sin, cos)), sa vitesse (px par pas) */
  way: number;
  speed: number;
}

export class NeonPilot {
  private readonly judged = new Map<unknown, { at: number; good: boolean }>();
  private around = 1;
  private cued = false;
  private hopAt = Infinity;

  constructor(
    private readonly foe: DjNeon,
    private readonly player: SimPilot,
    private readonly luck: () => number
  ) {}

  /** Une annonce vue : il s'en occupe, après son temps de réaction */
  private minds(one: unknown, now: number, odds = this.player.dodge): boolean {
    let seen = this.judged.get(one);
    if (!seen) {
      seen = { at: now + this.player.reaction, good: this.luck() < odds };
      this.judged.set(one, seen);
    }
    return seen.good && now >= seen.at;
  }

  /** `kart` : depuis le milieu de l'arène */
  steer(
    now: number,
    kart: SimKart,
    cue: boolean
  ): { want: number; pace: number; jump: boolean } {
    const { foe, player } = this;
    const at = foe.beat.at(now);
    // (« SAUTE ! » : il appuie, un peu plus vite qu'à une annonce au sol)
    if (cue && !this.cued) {
      this.hopAt =
        this.luck() < player.dodge ? now + player.reaction * 0.7 : Infinity;
    }
    this.cued = cue;
    const jump = now >= this.hopAt;
    if (jump) {
      this.hopAt = Infinity;
    }
    let goal: Point | null = null;
    let pace = player.speed;
    const { floor } = foe;
    if (player.aims) {
      if (foe.state === "blur") {
        goal = foe;
      } else if (foe.state === "cut") {
        let least = Infinity;
        for (const { plug } of foe.speakers) {
          if (plug) {
            const cost =
              apart(kart, plug) +
              70 * Math.abs(wrap(this.toward(kart, plug) - kart.way));
            if (cost < least) {
              least = cost;
              goal = plug;
            }
          }
        }
      } else if (
        floor &&
        floor.gold.length > 0 &&
        floor.taken < 0 &&
        this.minds(floor, now, 0.9)
      ) {
        let least = Infinity;
        for (const k of floor.gold) {
          const cost =
            apart(kart, TILES[k]) +
            60 * Math.abs(wrap(this.toward(kart, TILES[k]) - kart.way));
          if (cost < least) {
            least = cost;
            goal = TILES[k];
          }
        }
        // (il règne son allure pour y être au temps fort)
        const left = foe.beat.when(floor.at) - now;
        const away = goal ? apart(kart, goal) : 0;
        if (left > 0) {
          pace = Math.min(
            player.speed,
            Math.max(0.2, (away - 4) / Math.max(1, left / STEP - 4))
          );
        }
      }
    }
    if (!goal) {
      const a = Math.atan2(kart.y, kart.x) + 0.6 * this.around;
      goal = { x: Math.cos(a) * 172, y: Math.sin(a) * 172 };
      if (this.luck() < 0.002) {
        this.around = -this.around;
      }
      // (devant la platine en attendant : il ne file pas à fond)
      pace = player.aims ? player.speed * 0.6 : player.speed;
    }
    // Les dalles rouges : il en sort, vers la sûre la plus commode
    const reds = floor && !floor.done ? floor.red : foe.burnt?.red;
    const key = floor && !floor.done ? floor.red : (foe.burnt?.red ?? null);
    if (reds && this.minds(key, now)) {
      const under = tileAt(goal.x, goal.y);
      const mine = tileAt(kart.x, kart.y);
      const left = floor && !floor.done ? foe.beat.when(floor.at) - now : 0;
      const late =
        left < 1100 || (foe.state !== "cut" && !(floor?.gold.length ?? 0));
      if (late && (reds[mine] || (under >= 0 && reds[under]))) {
        let least = Infinity;
        let safe: Point = goal;
        for (const [k, tile] of TILES.entries()) {
          if (!reds[k] || k === under) {
            const cost =
              reds[k] && k === under
                ? Infinity
                : apart(kart, tile) +
                  45 * Math.abs(wrap(this.toward(kart, tile) - kart.way)) +
                  0.35 * apart(goal, tile);
            if (cost < least) {
              least = cost;
              safe = tile;
            }
          }
        }
        goal = safe;
        pace =
          apart(kart, safe) < TILE * 0.35
            ? 0.25
            : Math.min(player.speed, Math.max(1, apart(kart, safe) / 26));
      }
      // (à l'abri, du rouge sur le chemin : il attend que ça claque)
      else if (late && left < 900 && this.crosses(kart, goal, reds)) {
        const ease = Math.max(0, left / STEP) * 0.9;
        const wait = apart(kart, goal) > ease * player.speed;
        pace = wait ? 0.15 : pace;
      }
    }
    // Les vinyles : il quitte leur ligne
    for (const vinyl of foe.vinyls) {
      if (
        at > vinyl.at + VINYL_TIME * 0.85 ||
        at < vinyl.at - 2.2 ||
        !this.minds(vinyl, now)
      ) {
        continue;
      }
      const mine = vinyl.axis === "x" ? kart.y : kart.x;
      const off = mine - vinyl.lane;
      const spot = foe.vinylAt(vinyl, now);
      const along = spot
        ? (vinyl.axis === "x" ? kart.x - spot.x : kart.y - spot.y) * vinyl.way
        : 300;
      if (along < -40 || along > 230) {
        continue;
      }
      if (Math.abs(off) < VINYL_LANE + 14) {
        const out = (off < 0 ? -1 : 1) * 60;
        goal =
          vinyl.axis === "x"
            ? { x: kart.x + Math.sin(kart.way) * 30, y: kart.y + out }
            : { x: kart.x + out, y: kart.y + Math.cos(kart.way) * 30 };
        pace = player.speed;
      } else if (
        Math.abs(off) < VINYL_LANE + 60 &&
        ((vinyl.axis === "x" ? goal.y : goal.x) - vinyl.lane) * off <= 0
      ) {
        pace = Math.min(pace, 0.4);
      }
    }
    // Les lasers : l'anneau vert le plus proche, s'il n'a rien de mieux à faire
    const { lasers } = foe;
    if (lasers && !floor?.gold.length && this.minds(lasers, now, 0.5)) {
      const [from, to] = LASER_GAPS[lasers.gap];
      const ring = (from + to) / 2;
      const a = Math.atan2(kart.y, kart.x) - 0.4 * lasers.way;
      goal = { x: Math.cos(a) * ring, y: Math.sin(a) * ring };
      pace = 1.2;
    }
    // La platine et les enceintes : il les contourne
    let want = this.toward(kart, goal);
    for (const { x, y, r } of [
      { x: 0, y: 0, r: BOOTH },
      ...SPEAKERS.map((one) => ({ ...one, r: SPEAKER_RADIUS })),
    ]) {
      const d = Math.hypot(x - kart.x, y - kart.y);
      if (d > r + 90 || d > apart(kart, goal) + r) {
        continue;
      }
      const off = wrap(Math.atan2(x - kart.x, y - kart.y) - want);
      const width = Math.asin(Math.min(1, (r + 11) / Math.max(d, 1)));
      if (Math.abs(off) < width) {
        want = wrap(want + off - (off >= 0 ? 1 : -1) * width);
      }
    }
    return { want, pace, jump };
  }

  /** Du rouge entre lui et là, tout près */
  private crosses(kart: Point, goal: Point, red: readonly boolean[]): boolean {
    const away = apart(kart, goal);
    for (let d = 15; d < Math.min(away, 130); d += 15) {
      const k = tileAt(
        kart.x + ((goal.x - kart.x) * d) / away,
        kart.y + ((goal.y - kart.y) * d) / away
      );
      if (k >= 0 && red[k]) {
        return true;
      }
    }
    return false;
  }

  private toward(from: Point, to: Point): number {
    return Math.atan2(to.x - from.x, to.y - from.y);
  }
}

export function simulateNeon(
  seed: number,
  player: SimPilot,
  limit = 600_000,
  playerHp = 7,
  from = 0
): SimOutcome {
  const arena = NEON_ARENA;
  const foe = new DjNeon(arena, 0, sequence(seed));
  if (from > 0) {
    foe.hp = Math.round(foe.notches[from - 1] * foe.maxHp);
    foe.restart(0);
  }
  const luck = sequence(seed * 7 + 3);
  const pilot = new NeonPilot(foe, player, luck);
  const kart: SimKart = { x: -217, y: 0, way: Math.PI / 2, speed: 0 };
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
  };
  let now = 0;
  let last: Point = { ...kart };
  let spun = 0;
  let safe = 0;
  let hop = -Infinity;
  let cue = false;
  const knock = { x: 0, y: 0 };
  while (now < limit && foe.hp > 0) {
    now += STEP;
    out.states.add(foe.state);
    out.times[foe.phaseShown] += STEP / 1000;
    const { want, pace, jump } = pilot.steer(now, kart, cue);
    if (jump && !player.still) {
      hop = now;
    }
    const dazed = now < spun || !!player.still;
    if (dazed) {
      kart.speed *= 0.95;
    } else {
      const turn = wrap(want - kart.way);
      kart.way = wrap(kart.way + Math.max(-TURN, Math.min(TURN, turn)));
      const top = Math.min(pace, Math.abs(turn) > 1 ? 1.1 : player.speed);
      kart.speed += Math.max(-ACCEL * 3, Math.min(ACCEL, top - kart.speed));
    }
    let nx = kart.x + Math.sin(kart.way) * kart.speed + knock.x;
    let ny = kart.y + Math.cos(kart.way) * kart.speed + knock.y;
    knock.x *= 0.8;
    knock.y *= 0.8;
    const r = Math.hypot(nx, ny);
    if (r > 304) {
      nx *= 304 / r;
      ny *= 304 / r;
      kart.speed *= 0.9;
    }
    if (
      foe.solid(arena.x + nx, arena.y + ny, {
        x: arena.x + kart.x,
        y: arena.y + kart.y,
      })
    ) {
      kart.speed *= 0.6;
    } else {
      kart.x = nx;
      kart.y = ny;
    }
    const { state } = foe;
    const phase = foe.phaseShown;
    const { lasers } = foe;
    const events = foe.tick(now, {
      x: arena.x + kart.x,
      y: arena.y + kart.y,
      vx: kart.x - last.x,
      vy: kart.y - last.y,
      airborne: false,
      hopping: now - hop < JUMP_DURATION,
      z: 0,
      heading: kart.way,
    });
    cue = !!events.jump;
    count(out.events, events);
    last = { x: kart.x, y: kart.y };
    if (events.rock && now >= safe) {
      const cause = events.knock
        ? "vinyle"
        : foe.burnt && !(lasers && foe.lasers?.lit)
          ? "dalle"
          : "laser";
      const key = `${cause} ${state} ${phase + 1}`;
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

function count(into: Record<string, number>, events: NeonEvents) {
  for (const [key, value] of Object.entries(events)) {
    if (value) {
      into[key] = (into[key] ?? 0) + 1;
    }
  }
}

/** (l'essai du vrai kart : à quelle distance il le touche) */
