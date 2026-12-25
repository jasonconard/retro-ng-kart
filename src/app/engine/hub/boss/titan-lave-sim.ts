import type { Point } from "../../models/point";
import { GRAVITY } from "../../models/racer";
import type { BossPrey } from "./boss-foe";
import {
  FOOT,
  GEYSERS,
  LEDGE_LONG,
  LEDGE_MIDDLE,
  LEDGE_OUT,
  MOUNDS,
  craterZ,
  inLake,
  ledgeSpot,
  onLedge,
} from "./titan-crater";
import {
  EMBER_RADIUS,
  FIST,
  SLAM_RADIUS,
  TITAN_AT,
  TitanEvents,
  TitanLave,
  TitanState,
} from "./titan-lave";

/**
 * Un combat entier contre le Titan de lave avec un joueur scripté, pour les essais
 * seulement (titan-lave-sim.spec.ts) : un petit kart qui tourne, vole et tombe pour de
 * vrai sur le relief du cratère. Il réagit `reaction` ms après une annonce, et une partie
 * des fois seulement (`dodge`) ; il attire le poing sur un geyser tant de fois sur 1
 * (`lure`). Sans aucun objet.
 */
const STEP = 1000 / 60;
const TURN = 0.05;
const ACCEL = 0.03;
const SAFE = 1100;
const SPIN = 900;

export interface TitanPlayer {
  speed: number;
  reaction: number;
  dodge: number;
  lure: number;
  /** Il ne touche à rien */
  idle?: boolean;
}

export interface TitanOutcome {
  won: boolean;
  seconds: number;
  hearts: number;
  byPhase: number[];
  times: number[];
  states: Set<TitanState>;
  causes: Record<string, number>;
  /** Quand (s) le joueur aurait perdu ses `playerHp` premiers cœurs */
  lostAt: number;
  events: Record<string, number>;
}

export const TITAN_SIM_ARENA = { x: 5000, y: 5000, radius: 330 };

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

export function simulateTitan(
  seed: number,
  player: TitanPlayer,
  limit = 600_000,
  playerHp = 5,
  from = 0
): TitanOutcome {
  const arena = TITAN_SIM_ARENA;
  const foe = new TitanLave(arena, 0, sequence(seed));
  if (from > 0) {
    foe.hp = Math.round(foe.notches[from - 1] * foe.maxHp);
    foe.restart(0);
  }
  const luck = sequence(seed * 7 + 3);
  const kart = {
    x: 0,
    y: 247,
    h: 0,
    way: Math.PI,
    speed: 0,
    vz: 0,
    airborne: false,
  };
  const out: TitanOutcome = {
    won: false,
    seconds: 0,
    hearts: 0,
    byPhase: [0, 0, 0, 0],
    times: [0, 0, 0, 0],
    states: new Set(),
    causes: {},
    lostAt: Infinity,
    events: {},
  };
  const pilot = new TitanPilot(foe, player, luck);
  let now = 0;
  let last: Point = { x: kart.x, y: kart.y };
  let spun = 0;
  let safe = 0;
  let fell = 0;
  const hurt = (lost: number, cause: string) => {
    out.causes[cause] = (out.causes[cause] ?? 0) + lost;
    out.hearts += lost;
    out.byPhase[foe.phaseShown] += lost;
    if (out.hearts >= playerHp && out.lostAt === Infinity) {
      out.lostAt = now / 1000;
    }
  };
  while (now < limit && foe.hp > 0) {
    now += STEP;
    out.states.add(foe.state);
    out.times[foe.phaseShown] += STEP / 1000;
    let { want, pace } = pilot.steer(now, kart);
    if (player.idle) {
      pace = 0;
      want = kart.way;
    }
    const dazed = now < spun || now < fell;
    const before = kart.way;
    const turn = wrap(want - kart.way);
    if (!dazed && !player.idle) {
      kart.way = wrap(kart.way + Math.max(-TURN, Math.min(TURN, turn)));
      if (!kart.airborne) {
        const top = Math.min(
          pace,
          Math.abs(turn) > 1 ? player.speed * 0.5 : player.speed
        );
        kart.speed += Math.max(-ACCEL * 3, Math.min(ACCEL, top - kart.speed));
      }
    } else if (!kart.airborne) {
      kart.speed *= 0.95;
    }
    const nx = kart.x + Math.sin(kart.way) * kart.speed;
    const ny = kart.y + Math.cos(kart.way) * kart.speed;
    if (blocked(foe, kart, nx, ny)) {
      kart.speed *= 0.6;
    } else {
      kart.x = nx;
      kart.y = ny;
    }
    const ground = craterZ(kart.x, kart.y);
    if (kart.airborne) {
      kart.vz -= GRAVITY;
      kart.h += kart.vz;
      if (kart.h <= ground) {
        kart.h = ground;
        kart.airborne = false;
      }
    } else {
      kart.h = ground;
    }
    if (inLake(kart.x, kart.y) && !kart.airborne && now >= fell) {
      fell = now + 1500;
    }
    const prey: BossPrey = {
      x: arena.x + kart.x,
      y: arena.y + kart.y,
      vx: kart.x - last.x,
      vy: kart.y - last.y,
      airborne: kart.airborne,
      z: kart.h - ground,
      heading: kart.way,
      turn: wrap(kart.way - before),
    };
    const { state } = foe;
    const phase = foe.phaseShown;
    const events = foe.tick(now, prey);
    count(out.events, events);
    if (events.launch) {
      kart.airborne = true;
      kart.vz = events.launch;
    }
    if (events.turn) {
      kart.way = wrap(kart.way + events.turn);
    }
    if (events.push) {
      kart.x += events.push.x;
      kart.y += events.push.y;
    }
    if (inLake(kart.x, kart.y) && now >= fell - STEP && fell > now) {
      kart.x = kart.y = 0;
      kart.speed = 0;
    }
    last = { x: kart.x, y: kart.y };
    if (events.burn) {
      hurt(1, `burn ${state} ${phase}`);
    }
    if ((events.heavy || events.rock) && now >= safe) {
      hurt(
        events.heavy ? 2 : 1,
        `${events.heavy ? "heavy" : "rock"} ${state} ${phase}`
      );
      spun = now + SPIN;
      safe = now + SPIN + SAFE;
    }
  }
  out.won = foe.hp <= 0;
  out.seconds = now / 1000;
  return out;
}

/**
 * Ce que fait le joueur scripté : où il va (rad, le sens des karts), s'il lève le pied.
 * Le même conduit le petit kart de cet essai et le vrai (hub-boss-titan.spec.ts)
 */
export class TitanPilot {
  private readonly judged = new Map<object, { at: number; good: boolean }>();
  private fistKey: object = {};
  private lastRaise = -1;
  private lure: { key: object; good: boolean } | null = null;

  constructor(
    private readonly foe: TitanLave,
    private readonly player: TitanPlayer,
    private readonly luck: () => number
  ) {}

  /** Une annonce vue : il s'en occupe, après son temps de réaction */
  private minds(one: object, now: number, odds = this.player.dodge): boolean {
    let seen = this.judged.get(one);
    if (!seen) {
      seen = { at: now + this.player.reaction, good: this.luck() < odds };
      this.judged.set(one, seen);
    }
    return seen.good && now >= seen.at;
  }

  /** Il vise bien ce poing-là (tiré une fois) */
  private lures(): boolean {
    if (this.lure?.key !== this.fistKey) {
      this.lure = {
        key: this.fistKey,
        good: this.luck() < this.player.lure,
      };
    }
    return this.lure.good;
  }

  /** `kart` : depuis le milieu de l'arène, sa vitesse en px par pas */
  steer(
    now: number,
    kart: Point & { way: number; speed: number }
  ): { want: number; pace: number } {
    const { foe } = this;
    const here = onLedge(kart.x, kart.y);
    let goal: Point | null = null;
    let pace = Infinity;
    const active = foe.fists.find(
      (one) =>
        one.state === "raised" || one.state === "locked" || one.state === "slam"
    );
    const brittle = foe.fists.find((one) => one.state === "brittle");
    if (active?.state === "raised" && active.since !== this.lastRaise) {
      this.lastRaise = active.since;
      this.fistKey = {};
    }
    if (
      foe.state === "break" ||
      foe.state === "chase" ||
      foe.state === "leap"
    ) {
      if (here === null && Math.hypot(kart.x, kart.y) < FOOT + 14) {
        // (à l'entrée de la corniche)
        const door = ledgeSpot(150, 0);
        goal = foe.open ? door : { x: door.x * 0.72, y: door.y * 0.72 };
        pace = !foe.open && apart(kart, goal) < 60 ? 0.35 : pace;
      } else {
        const s = here ?? 0;
        let side = 0;
        for (const one of foe.smashes) {
          if (
            !one.done &&
            one.s > s - 10 &&
            one.s < s + 260 &&
            this.minds(one, now)
          ) {
            side = -one.side * 21;
          }
        }
        goal =
          s > LEDGE_LONG - 60
            ? { x: foe.at.x, y: foe.at.y + 25 }
            : ledgeSpot(Math.min(LEDGE_LONG, s + 62), side);
      }
    } else if (foe.state === "tide" && this.minds(foe.fists, now, 1)) {
      let best = MOUNDS[0];
      for (const mound of MOUNDS) {
        if (apart(mound, kart) < apart(best, kart)) {
          best = mound;
        }
      }
      // (il en manque une de temps en temps : il part trop tard)
      goal = best;
      pace =
        apart(best, kart) < 50 ? 0.35 : apart(best, kart) < 120 ? 1.1 : pace;
    } else if (brittle) {
      goal = brittle;
    } else {
      // Il tourne autour d'un geyser prêt ; le cercle figé, il file
      let least = Infinity;
      let spot: Point | null = null;
      for (const [k, geyser] of GEYSERS.entries()) {
        const d = apart(geyser, kart);
        if (foe.geyserReady(k, now + 900) && d < least) {
          least = d;
          spot = geyser;
        }
      }
      if (active && active.state !== "raised") {
        if (this.minds(this.fistKey, now)) {
          const dx = kart.x - active.x;
          const dy = kart.y - active.y;
          const d = Math.hypot(dx, dy);
          if (d < SLAM_RADIUS + 34) {
            // (tout droit s'il s'en éloigne déjà, entre deux branches)
            const way =
              d < 6 || Math.sin(kart.way) * dx + Math.cos(kart.way) * dy > 0
                ? kart.way
                : Math.atan2(dx, dy);
            const branch = foe.crackWay(active, 0);
            const each = (Math.PI * 2) / 5;
            const k = Math.floor(wrap(way - branch) / each);
            const lane = branch + (k + 0.5) * each;
            goal = {
              x: kart.x + Math.sin(lane) * 80,
              y: kart.y + Math.cos(lane) * 80,
            };
          }
        }
      } else if (spot && active && this.minds(active, now, 1)) {
        // (levé : il vise le geyser, sauf les fois où il se trompe)
        goal = this.lures() ? spot : null;
        // (il lève le pied en arrivant dessus : il doit y être quand le cercle se fige)
        if (goal && least < 70) {
          pace = 1.1;
        }
      }
      if (!goal && spot && !active) {
        const a = Math.atan2(kart.x - spot.x, kart.y - spot.y) + 0.8;
        goal = { x: spot.x + Math.sin(a) * 62, y: spot.y + Math.cos(a) * 62 };
        pace = least < 110 ? 1.3 : pace;
      }
    }
    if (!goal) {
      const a = Math.atan2(kart.x, kart.y) + 0.45;
      goal = { x: Math.sin(a) * 170, y: Math.cos(a) * 150 + 40 };
    }
    let want = Math.atan2(goal.x - kart.x, goal.y - kart.y);
    if (foe.phaseShown < 3) {
      // Les cercles et les flaques, le lac : il s'en écarte
      const zones: (Point & { r: number; o: object })[] = foe.embers.map(
        (one) => ({ x: one.x, y: one.y, r: EMBER_RADIUS, o: one })
      );
      zones.push({ x: TITAN_AT.x, y: TITAN_AT.y, r: 134, o: foe });
      for (const fist of foe.fists) {
        if (fist.state === "stuck") {
          zones.push({ x: fist.x, y: fist.y, r: FIST + 4, o: fist });
        }
      }
      for (const zone of zones) {
        const d = apart(zone, kart);
        if (
          d > zone.r + 62 * Math.max(0.6, kart.speed) ||
          (zone.o !== foe && !this.minds(zone.o, now))
        ) {
          continue;
        }
        const off = wrap(Math.atan2(zone.x - kart.x, zone.y - kart.y) - want);
        const width = Math.asin(Math.min(1, (zone.r + 6) / Math.max(d, 1)));
        if (d < zone.r + 6) {
          want = Math.atan2(kart.x - zone.x, kart.y - zone.y);
        } else if (Math.abs(off) < width) {
          want = wrap(want + off - (off >= 0 ? 1 : -1) * width);
        }
      }
    }
    return { want, pace };
  }
}

function blocked(
  foe: TitanLave,
  kart: Point & { h: number; airborne: boolean },
  x: number,
  y: number
): boolean {
  const { arena } = foe;
  if (
    foe.solid(arena.x + x, arena.y + y, {
      x: arena.x + kart.x,
      y: arena.y + kart.y,
    })
  ) {
    return true;
  }
  const r = Math.hypot(x, y);
  return (
    r > LEDGE_OUT + 8 ||
    (r > LEDGE_MIDDLE - 60 && craterZ(x, y) > kart.h + (kart.airborne ? 1 : 7))
  );
}

function count(into: Record<string, number>, events: TitanEvents) {
  for (const [key, value] of Object.entries(events)) {
    if (value) {
      into[key] = (into[key] ?? 0) + 1;
    }
  }
}
