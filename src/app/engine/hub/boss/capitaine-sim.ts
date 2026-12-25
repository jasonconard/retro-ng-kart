import type { Point } from "../../models/point";
import type { BossPrey } from "./boss-foe";
import {
  BLAST_RADIUS,
  Capitaine,
  CapitaineState,
  CHAIN,
  FLING_HALF,
  IMPACT_RADIUS,
  LANE,
  LEAP_RADIUS,
  SLASH_REACH,
} from "./capitaine";
import {
  aboard,
  CAPITAINE_ARENA,
  DECK_END,
  DECK_HALF,
  deckZ,
  fromFrame,
  HULL_HALF,
  onShip,
  PORTS,
  shipPoint,
  shipBlocks,
} from "./ghost-ship";

/**
 * Un combat entier contre le Capitaine fantôme avec un joueur scripté, pour les essais
 * seulement (capitaine-sim.spec.ts) : un kart de 200cc qui prend sa vitesse, tourne,
 * monte la rampe, cogne la coque. Il réagit `reaction` ms après une annonce, et tant de
 * fois sur 1 seulement (`dodge`). `aims` faux : il tourne en rond sur la plage, sans
 * viser le navire ni monter à bord.
 */
const STEP = 1000 / 60;
/** Son braquage par pas (rad), freins serrés, comme le vrai kart : moins à pleine vitesse */
const turnAt = (speed: number) => 0.035 - 0.0065 * Math.abs(speed);
const ACCEL = 0.028;
const SAFE = 1100;
const SPIN = 900;
const HOP = 171;
const SHIELD_TIME = 10_000;

export interface SimPilot {
  /** Sa vitesse de pointe (px par pas), son temps de réaction (ms) */
  speed: number;
  reaction: number;
  dodge: number;
  aims: boolean;
  /** Un objet tous les tant de ms (jamais un missile) ; Infinity : aucun */
  items: number;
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
  states: Set<CapitaineState>;
  causes: Record<string, number>;
  sent: number;
  hulled: number;
  hits: number;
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
const toward = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.y - a.y);

/** Où est le kart du joueur scripté : z au-dessus du sable, son cap (rad), sa vitesse */
export interface SimKart extends Point {
  z: number;
  way: number;
  speed: number;
}

/** Le joueur scripté : vers où il braque, à quelle allure, s'il saute */
export class CapitainePilot {
  private readonly judged = new Map<unknown, { at: number; good: boolean }>();
  private readonly keel: number;
  private readonly arena: Capitaine["arena"];
  private kart: SimKart = { x: 0, y: 0, z: 0, way: 0, speed: 0 };
  private around = 1;
  private cues = 0;
  private cued = false;
  private hop = -Infinity;

  constructor(
    private readonly foe: Capitaine,
    private readonly player: SimPilot,
    private readonly luck: () => number
  ) {
    this.arena = foe.arena;
    this.keel = toward(
      shipPoint(this.arena, 0, 0),
      shipPoint(this.arena, 1, 0)
    );
  }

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

  private deck() {
    const { x, y, z } = this.kart;
    return aboard(this.arena, x, y, z);
  }

  /** Le chemin jusqu'à un point du pont : le pied de la rampe d'abord */
  private climb(goal: { s: number; t: number }): Point {
    const { kart, arena, keel } = this;
    if (this.deck()) {
      return shipPoint(arena, goal.s, goal.t);
    }
    const { s, t } = onShip(arena, kart.x, kart.y);
    const facing = Math.cos(wrap(kart.way - keel));
    if (
      (s < 0 && Math.abs(t) < 34 - s * 0.35 && facing > 0.3) ||
      (s < 60 && Math.abs(t) < 50 && facing > 0.6)
    ) {
      return shipPoint(arena, 70, Math.max(-26, Math.min(26, t * 0.3)));
    }
    // (de trop près : il s'éloigne d'abord, pour se présenter en face)
    return s > -60
      ? shipPoint(arena, -120, t >= 0 ? 95 : -95)
      : shipPoint(arena, -60, 0);
  }

  /** Derrière un baril, face au sabord le plus proche, puis dedans */
  private push(at: Point): Point {
    const { kart, arena } = this;
    const { s } = onShip(arena, at.x, at.y);
    const port = PORTS.reduce((a, b) =>
      Math.abs(b - s) < Math.abs(a - s) ? b : a
    );
    const way = toward(at, shipPoint(arena, port, HULL_HALF));
    if (Math.abs(wrap(toward(kart, at) - way)) < 0.7) {
      return at;
    }
    return { x: at.x - Math.sin(way) * 80, y: at.y - Math.cos(way) * 80 };
  }

  steer(
    now: number,
    kart: SimKart,
    cue: boolean
  ): { want: number; pace: number; jump: boolean } {
    this.kart = kart;
    const { foe, arena, keel } = this;
    let jump = false;
    if (cue && !this.cued) {
      this.cues++;
    }
    this.cued = cue;
    const deck = this.deck();
    let goal: Point | null = null;
    let pace = this.player.speed;
    if (this.player.aims) {
      if (foe.helpless || foe.state === "tumble") {
        const high = foe.z > 20;
        const open = foe.open(now) || apart(kart, foe) > 62;
        if (high) {
          goal = open || !deck ? this.climb(foe.deck) : null;
        } else {
          goal = open ? foe : null;
        }
        if (deck && deck.s > 60) {
          pace = open ? this.player.speed * 0.8 : 0.4;
        }
      } else if (foe.phaseShown === 3) {
        const mine = foe.deck;
        const roll = foe.barrels.find((one) => one.state === "roll");
        if (!deck || deck.s < 150) {
          goal = this.climb({ s: 230, t: 0 });
        } else if (foe.state === "sabre" && this.minds(foe.until, now)) {
          // (il se glisse dans le couloir libre, en avançant un peu)
          const s = deck.s + (mine.s > deck.s ? 34 : -34);
          goal = shipPoint(arena, s, foe.sabre.free * LANE);
          pace = 1.1;
        } else if (
          (foe.state === "dash" || foe.state === "charge") &&
          this.minds(foe.run.to + foe.hp * 1000, now)
        ) {
          const t = foe.run.t > 0 ? -36 : 36;
          const s = deck.s + (mine.s > deck.s ? 34 : -34);
          goal = shipPoint(arena, s, t);
          pace = 1.3;
        } else if (roll) {
          goal = apart(kart, roll) < 12 ? foe : roll;
          pace = 1;
        } else {
          // (au milieu, tourné vers lui)
          goal = foe;
          pace = apart(kart, foe) > 130 ? 0.9 : 0.15;
        }
      } else if (foe.phaseShown === 2) {
        if (foe.state === "whirl") {
          const d = apart(kart, foe);
          if (d < CHAIN + 26) {
            goal = {
              x: kart.x + (kart.x - foe.x),
              y: kart.y + (kart.y - foe.y),
            };
          }
        }
      } else {
        // (un baril, un boutefeu : le plus facile à prendre)
        let least = Infinity;
        const list: Point[] = [
          ...foe.barrels.filter(
            (one) =>
              one.state === "sit" ||
              (one.state === "fly" && one.until - now < 500)
          ),
          ...foe.crew.filter((one) => one.bearer && one.state === "walk"),
        ];
        for (const one of list) {
          const to = this.push(one);
          const cost =
            apart(kart, to) + 90 * Math.abs(wrap(toward(kart, to) - kart.way));
          if (cost < least) {
            least = cost;
            goal = to;
          }
        }
      }
    }
    // (la grille fermée : il ne reste pas le nez dedans)
    const here = onShip(arena, kart.x, kart.y);
    if (foe.shut && here.s > 0 && here.s < 30 && Math.abs(here.t) < HULL_HALF) {
      goal = shipPoint(arena, -60, 90);
    }
    // (passé derrière le navire : il en refait le tour par la proue)
    if (!deck && here.s > -30 && here.t < -50) {
      goal = shipPoint(arena, -70, here.s > 10 ? -110 : -20);
    }
    if (!goal) {
      const from = onShip(arena, kart.x, kart.y);
      const mid = fromFrame(arena, 40, -115);
      if (deck) {
        goal = shipPoint(arena, from.s > 240 ? 150 : DECK_END, 0);
        pace = 0.6;
      } else {
        const a =
          Math.atan2(kart.y - mid.y, kart.x - mid.x) + 0.6 * this.around;
        goal = {
          x: mid.x + Math.cos(a) * 118,
          y: mid.y + Math.sin(a) * 118,
        };
        if (this.luck() < 0.002) {
          this.around = -this.around;
        }
      }
    }
    let want = toward(kart, goal);
    // Ce qui s'annonce devant : il s'en écarte
    const zones: { o: unknown; x: number; y: number; r: number }[] = [];
    if (!deck) {
      for (const shot of foe.shots) {
        zones.push({ o: shot, ...shot.to, r: IMPACT_RADIUS });
      }
      for (const one of foe.crew) {
        if (one.state === "slash") {
          zones.push({ o: one, x: one.x, y: one.y, r: SLASH_REACH });
        } else if (one.state === "flare") {
          zones.push({ o: one.until, x: one.x, y: one.y, r: BLAST_RADIUS });
        }
      }
      for (const one of foe.barrels) {
        if (one.state === "sit" && one.fuse - now < 1400) {
          zones.push({ o: one, x: one.x, y: one.y, r: BLAST_RADIUS });
        }
      }
      const landing = foe.landing();
      if (landing) {
        zones.push({ o: landing, x: landing.x, y: landing.y, r: LEAP_RADIUS });
      }
    }
    for (const zone of zones) {
      const dx = zone.x - kart.x;
      const dy = zone.y - kart.y;
      const d = Math.hypot(dx, dy);
      if (d > zone.r + 75 || !this.minds(zone.o, now)) {
        continue;
      }
      const off = wrap(Math.atan2(dx, dy) - want);
      const width = Math.asin(Math.min(1, (zone.r + 7) / Math.max(d, 1)));
      if (d < zone.r + 5) {
        want = Math.atan2(-dx, -dy);
        // (déjà lancé dedans : tout droit s'il en sort plus vite)
        if (Math.abs(wrap(want - kart.way)) > 1.6 && kart.speed > 1) {
          want = kart.way;
        }
      } else if (Math.abs(off) < width) {
        want = wrap(want + off - (off >= 0 ? 1 : -1) * width);
      }
    }
    if (foe.state === "fling" || foe.state === "flung") {
      const { way, long } = foe.iron;
      const rx = kart.x - foe.x;
      const ry = kart.y - foe.y;
      const along = rx * Math.sin(way) + ry * Math.cos(way);
      const side = rx * Math.cos(way) - ry * Math.sin(way);
      if (
        !deck &&
        along > -10 &&
        along < long + 30 &&
        Math.abs(side) < FLING_HALF + 14 &&
        this.minds(foe.hurtAt + foe.phase, now)
      ) {
        const s = side >= 0 ? 1 : -1;
        want = Math.atan2(Math.cos(way) * s, -Math.sin(way) * s);
      }
    }
    // (contre la coque : il longe)
    if (!deck) {
      const { s, t } = onShip(arena, kart.x, kart.y);
      const ahead = onShip(
        arena,
        kart.x + Math.sin(want) * 26,
        kart.y + Math.cos(want) * 26
      );
      if (s > 6 && t > HULL_HALF && ahead.t < HULL_HALF + 8) {
        const by = Math.cos(wrap(want - keel)) >= 0 ? 0.12 : Math.PI - 0.12;
        want = wrap(keel + by);
      }
    }
    if (cue && this.minds(`jump ${this.cues}`, now) && now > this.hop + 400) {
      this.hop = now;
      jump = true;
    }
    // (serré : il ralentit)
    if (Math.abs(wrap(want - kart.way)) > 0.6) {
      pace = Math.min(pace, 1.3);
    }
    return { want, pace, jump };
  }
}

export function simulateCapitaine(
  seed: number,
  player: SimPilot,
  limit = 900_000,
  hearts = 8
): SimFight {
  const arena = CAPITAINE_ARENA;
  const floor = arena.floor!;
  const foe = new Capitaine(arena, 0, sequence(seed));
  const luck = sequence(seed * 7 + 3);
  const pilot = new CapitainePilot(foe, player, luck);
  const first = fromFrame(arena, 0, -arena.radius * 0.75);
  const kart = {
    ...first,
    z: 0,
    way: (arena.direction * Math.PI) / 180,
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
    sent: 0,
    hulled: 0,
    hits: 0,
  };
  let now = 0;
  let last: Point = { x: kart.x, y: kart.y };
  let spun = 0;
  let safe = 0;
  let hop = -Infinity;
  let cue = false;
  let nextItem = player.items;
  let shield = 0;
  let knock = { x: 0, y: 0 };
  let backing = 0;
  const deckNow = () => aboard(arena, kart.x, kart.y, kart.z);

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
    const { want, pace, jump } = pilot.steer(now, kart, cue);
    if (jump) {
      hop = now;
    }
    const wayBefore = kart.way;
    if (now >= spun && !player.still) {
      const turn = wrap(want - kart.way);
      kart.way = wrap(
        kart.way +
          Math.max(-turnAt(kart.speed), Math.min(turnAt(kart.speed), turn))
      );
      const go =
        now < backing
          ? -0.6
          : Math.abs(turn) > 1
            ? Math.min(pace, player.speed * 0.6)
            : pace;
      kart.speed += Math.max(-ACCEL * 2.4, Math.min(ACCEL, go - kart.speed));
    } else {
      kart.speed *= 0.95;
    }
    const move = (dx: number, dy: number): boolean => {
      const nx = kart.x + dx;
      const ny = kart.y + dy;
      const at = onShip(arena, nx, ny);
      const on = deckNow();
      if (
        foe.solid(nx, ny, kart) ||
        shipBlocks(arena, kart, nx, ny, kart.z) ||
        (on && on.s > 28 && Math.abs(at.t) > DECK_HALF)
      ) {
        return false;
      }
      kart.x = nx;
      kart.y = ny;
      const top =
        at.s > 0 && at.s < DECK_END + 4 && Math.abs(at.t) < DECK_HALF + 4
          ? deckZ(at.s)
          : 0;
      kart.z = top <= kart.z + 6 ? top : 0;
      const from = apart(kart, arena);
      if (from > arena.radius) {
        const k = arena.radius / from;
        kart.x = arena.x + (kart.x - arena.x) * k;
        kart.y = arena.y + (kart.y - arena.y) * k;
      }
      return true;
    };
    const go = move(
      Math.sin(kart.way) * kart.speed + knock.x,
      Math.cos(kart.way) * kart.speed + knock.y
    );
    if (!go) {
      if (kart.speed > 0.2) {
        backing = now + 420;
      }
      // (jamais collé : il repart toujours dans l'autre sens)
      kart.speed =
        (kart.speed >= 0 ? -1 : 1) * Math.max(0.3, Math.abs(kart.speed) * 0.3);
    }
    knock = { x: knock.x * 0.8, y: knock.y * 0.8 };
    const prey: BossPrey = {
      x: kart.x,
      y: kart.y,
      vx: kart.x - last.x,
      vy: kart.y - last.y,
      airborne: false,
      hopping: now - hop < HOP,
      heading: kart.way,
      turn: wrap(kart.way - wayBefore),
      h: floor + kart.z,
    };
    const { phaseShown: phase, state } = foe;
    const events = foe.tick(now, prey);
    cue = !!events.jump;
    if (events.push) {
      move(events.push.x, events.push.y);
    }
    last = { x: kart.x, y: kart.y };
    out.sent += events.sent ? 1 : 0;
    out.hulled += events.hulled ? 1 : 0;
    out.hits += events.scored ? 1 : 0;
    if ((events.heavy || events.rock) && now >= safe) {
      if (now < shield) {
        shield = 0;
        safe = now + SAFE / 2;
        continue;
      }
      const lost = events.heavy ? 2 : 1;
      const cause = `${phase + 1} ${state}${events.blasted ? " baril" : ""}${events.slashed ? " sabre" : ""}${events.splashed ? " boulet" : ""}`;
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
