import { Point } from "../../models/point";
import {
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTarget,
} from "./boss-foe";

/**
 * The Sand Serpent's moves (the first boss: its desert arena, hub-boss.ts), pure: no
 * drawing (serpent-view.ts draws what it tells), tested in sand-serpent.spec.ts.
 *
 * Most of the time it swims under the sand, out of reach. Then a warning zone shows
 * on the ground where it is about to come out (where the kart will be by then, a
 * little further on: always ahead of it, in the chase camera's view; `aim`); at the
 * last moment it leaps out of it in an arc over the ground and dives back in further
 * on, where a second zone warns of it before. Out of the sand it can be hit (the
 * objects: missiles, rocks; `hit`), each hit takes health points; buried it cannot.
 * Coming out, it throws rocks all round that hit the kart they fall on (a normal hit);
 * a kart under it as it comes out or dives back, or touching its body in the air,
 * takes a heavy hit.
 *
 * Its phases follow its health: the lower, the shorter the warning and the more rocks
 * (SERPENT_PHASES), and the less time under the sand.
 *
 * Distances in map px, times in ms, heights in px over the ground.
 */

/** Its health points */
export const SERPENT_HP = 10;
/** What an object takes: a missile, a rock's blast */
export const MISSILE_DAMAGE = 1;
export const ROCK_DAMAGE = 2;
/** Hit, it cannot be hit again so soon (ms: one blast counted once) */
export const SERPENT_SAFE = 450;

export interface SerpentPhase {
  /** From this share of its health down (the first phase: 1) */
  from: number;
  /** The warning zone's time on the ground before it comes out (ms) */
  warn: number;
  /** The rocks thrown as it comes out */
  rocks: number;
  /** Its time under the sand between two series of leaps (ms) */
  buried: number;
  /** Its leaps in a row (a short pause between them) */
  leaps: number;
  /**
   * Where it comes out: this far (px) beyond where the kart will be as it comes out
   * (driving on as it goes). Under HOLE_RADIUS: a kart going on unchanged is still
   * caught, near the zone's back edge; the lower, the deeper
   */
  ahead: number;
}

/** Its three phases by health left: over 2/3, over 1/3, the last third */
export const SERPENT_PHASES: readonly SerpentPhase[] = [
  { from: 1, warn: 1200, rocks: 6, buried: 2600, leaps: 1, ahead: 14 },
  { from: 2 / 3, warn: 800, rocks: 10, buried: 2000, leaps: 2, ahead: 10 },
  { from: 1 / 3, warn: 450, rocks: 16, buried: 1400, leaps: 3, ahead: 6 },
];

/** The pause under the sand between two leaps in a row (ms) */
export const CHAIN_PAUSE = 350;

/**
 * The ground's warnings (serpent-view.ts): where it comes out (« exit », red, its
 * rings closing in, chevrons up) and where it dives back (« dive », violet, its rings
 * widening, chevrons down); the last phase's short ones: one white ring, a « ! »
 */
export type WarningKind = "exit" | "dive";
export const WARNING_COLORS: Readonly<Record<WarningKind, string>> = {
  exit: "#ff4f5e",
  dive: "#a06bff",
};

/** The warnings' look in a phase: the full ones, or the last phase's short ones */
export function warningVariant(phase: number): "full" | "short" {
  return phase >= SERPENT_PHASES.length - 1 ? "short" : "full";
}

/** Its phase (0, 1, 2) for its health left */
export function serpentPhase(hp: number, max = SERPENT_HP): number {
  const share = max > 0 ? hp / max : 0;
  let phase = 0;
  for (const [i, entry] of SERPENT_PHASES.entries()) {
    if (share <= entry.from + 1e-9) {
      phase = i;
    }
  }
  return phase;
}

/** The leap: from where it comes out to where it dives (px), its top (px) */
export const LEAP_LENGTH = 130;
export const LEAP_HEIGHT = 42;
/** Its body: segments, their spacing along its way (px) */
export const SEGMENTS = 14;
export const SEGMENT_SPACING = 6.5;
export const BODY_LENGTH = (SEGMENTS - 1) * SEGMENT_SPACING;
/** Its head's speed along its way out of the sand (px a ms) */
export const LEAP_SPEED = 0.085;
/** The warning zones' radius; a kart within it as it comes out or dives: heavy hit */
export const HOLE_RADIUS = 18;
/** Its body's thickness: a kart this close to a segment low enough: heavy hit */
export const BODY_RADIUS = 7;
/** Its head's size (px, serpent-view.ts's model) */
export const HEAD_SIZE = 9;

/** A plate of its body's size (px: its radius), tapering to the tail (0: the head's) */
export function partSize(index: number): number {
  return BODY_RADIUS * (1 - (0.5 * index) / SEGMENTS);
}

/**
 * Its body's volume at a part, as serpent-view.ts draws it: a ball's middle over the
 * ground (px) and its radius (the head: its skull)
 */
export function partBall(
  part: SerpentPart,
  index: number
): { z: number; radius: number } {
  if (index === 0) {
    return { z: part.z + HEAD_SIZE * 0.6, radius: HEAD_SIZE * 0.85 };
  }
  const size = partSize(index);
  return { z: part.z + size * 0.6, radius: size };
}
/** A kart's height: the body under it touches it */
export const KART_REACH = 10;
/**
 * Where it comes out (`aim`): where the kart will be as it comes out (its speed and
 * its turn kept for the warning's time, the turn at most AIM_TURN_MAX), its phase's
 * `ahead` further on, this far aside at most (px). Always in the chase camera's view:
 * at least AIM_NEAR ahead of the kart along its heading, at most AIM_CONE off it (the
 * field of view seen from the kart; hub-camera.ts, 100° high, a phone held across or
 * upright). A kart standing (slower than AIM_SLOW px a tick): AIM_REST ahead of it
 */
export const AIM_SPREAD = 6;
export const AIM_TURN_MAX = Math.PI / 2;
export const AIM_NEAR = 36;
export const AIM_CONE = (45 * Math.PI) / 180;
export const AIM_REST = 46;
export const AIM_SLOW = 0.3;
/** Its holes kept this far inside the arena's edge (px) */
export const EDGE_KEEP = 40;
/** Its first leap after the start (ms) */
export const FIRST_DIVE = 1200;

/** The rocks: their reach (px, between), their flight (ms), their top (px) */
export const ROCK_REACH: readonly [number, number] = [60, 170];
export const ROCK_FLIGHT = 1100;
export const ROCK_TOP = 30;
/** A rock hits a kart this close while this low (px) */
export const ROCK_HIT = 8;
export const ROCK_HIT_HEIGHT = 7;

export type SerpentState = "buried" | "warn" | "leap" | "dead";

export interface SerpentRock {
  x0: number;
  y0: number;
  /** Its way (unit) and its reach (px) */
  dx: number;
  dy: number;
  reach: number;
  at: number;
  /** Already hit something (gone) */
  done: boolean;
}

/** A segment of its body (its head first): where, its height over the ground */
export interface SerpentPart {
  x: number;
  y: number;
  z: number;
  /** Out of the sand */
  out: boolean;
}

/** What happened in a step (the fight's, the view's, the sounds') */
export interface SerpentEvents extends BossEvents {
  /** Its warning began (it rumbles under the sand) */
  warned: boolean;
  /** It came out (its rocks thrown) / dived back */
  emerged: boolean;
  dived: boolean;
  /** The kart takes a heavy hit (under it, its body) / a rock's hit */
  heavy: boolean;
  rock: boolean;
  /** Killed this step */
  died: boolean;
}

/** The kart as the serpent sees it (every boss's: boss-foe.ts) */
export type SerpentPrey = BossPrey;

export class SandSerpent implements BossFoe {
  hp = SERPENT_HP;
  state: SerpentState = "buried";
  /** Where it comes out, where it dives (its warning zones) */
  exit: Point;
  dive: Point;
  /** When its state began; the next leap's warning */
  since: number;
  private nextWarn: number;
  private safeUntil = -1;
  private diveDone = false;
  /** The leaps done in this series (the phase's `leaps` in a row) */
  private chain = 0;
  readonly rocks: SerpentRock[] = [];
  /** Its body now (head first) */
  readonly parts: SerpentPart[] = Array.from({ length: SEGMENTS }, () => ({
    x: 0,
    y: 0,
    z: -20,
    out: false,
  }));

  constructor(
    /** Its arena's middle and floor's radius */
    readonly arena: Point & { radius: number },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.exit = { x: arena.x, y: arena.y };
    this.dive = { x: arena.x, y: arena.y };
    this.since = start;
    this.nextWarn = start + FIRST_DIVE;
  }

  get phase(): number {
    return serpentPhase(this.hp);
  }

  get maxHp(): number {
    return SERPENT_HP;
  }

  get phases(): number {
    return SERPENT_PHASES.length;
  }

  get notches(): readonly number[] {
    return SERPENT_PHASES.slice(1).map((phase) => phase.from);
  }

  /** Out of the sand: it can be hurt (the « Touchable » sight) */
  weak(): boolean {
    return this.out;
  }

  /** No help bubble: its warnings on the ground say it all */
  anchor(): null {
    return null;
  }

  bubble(): null {
    return null;
  }

  /** Hit by an object: a missile, a rock's blast (`hit`) */
  struckBy(kind: "missile" | "rock", now: number): boolean {
    return this.hit(kind === "missile" ? MISSILE_DAMAGE : ROCK_DAMAGE, now);
  }

  /** The radar: its head out, the warning where it comes out (else dives back) */
  radarMarks(now: number): BossRadarMarks {
    let warning: Point | null = null;
    if (this.exitWarning(now) !== null) {
      warning = this.exit;
    } else if (this.diveWarning(now) !== null) {
      warning = this.dive;
    }
    return { body: this.target(), warning };
  }

  get phaseInfo(): SerpentPhase {
    return SERPENT_PHASES[this.phase];
  }

  /** The leap's time: its head from the exit to the dive, its tail after it */
  get leapTime(): number {
    return (LEAP_LENGTH + BODY_LENGTH) / LEAP_SPEED;
  }

  /** When its head dives back (ms after the leap's start) */
  get diveAfter(): number {
    return LEAP_LENGTH / LEAP_SPEED;
  }

  /** Any part of it out of the sand: it can be hit */
  get out(): boolean {
    return this.state === "leap" && this.parts.some((part) => part.out);
  }

  /** The warning zone where it comes out: shown (0..1: how close it is), else null */
  exitWarning(now: number): number | null {
    if (this.state !== "warn") {
      return null;
    }
    return Math.min(1, (now - this.since) / this.phaseInfo.warn);
  }

  /**
   * The zone where it dives back: shown with the exit's (the arc between them), until
   * its head goes in (0..1: how close it is)
   */
  diveWarning(now: number): number | null {
    const total = this.phaseInfo.warn + this.diveAfter;
    if (this.state === "warn") {
      return Math.min(1, (now - this.since) / total);
    }
    if (this.state !== "leap" || this.diveDone) {
      return null;
    }
    return Math.min(1, (this.phaseInfo.warn + now - this.since) / total);
  }

  /**
   * Where an object aimed at it goes, null: under the sand. Its head while out (else
   * its highest part out): where, its middle's height over the ground (px), its size
   */
  target(): BossTarget | null {
    if (!this.out) {
      return null;
    }
    let best = -1;
    for (const [i, part] of this.parts.entries()) {
      if (!part.out) {
        continue;
      }
      if (i === 0) {
        best = 0;
        break;
      }
      if (best < 0 || part.z > this.parts[best].z) {
        best = i;
      }
    }
    if (best < 0) {
      return null;
    }
    const part = this.parts[best];
    const ball = partBall(part, best);
    return { x: part.x, y: part.y, z: ball.z, radius: ball.radius };
  }

  /**
   * Something at (x, y), `z` over the ground (px), of `radius`, touches its body out
   * of the sand (its plates and its head as drawn, in 3D)
   */
  struck(x: number, y: number, z: number, radius: number): boolean {
    if (!this.out) {
      return false;
    }
    for (const [i, part] of this.parts.entries()) {
      if (!part.out) {
        continue;
      }
      const ball = partBall(part, i);
      const reach = ball.radius + radius;
      const dx = part.x - x;
      const dy = part.y - y;
      const dz = ball.z - z;
      if (dx * dx + dy * dy + dz * dz < reach * reach) {
        return true;
      }
    }
    return false;
  }

  /** A blast at (x, y) of `radius` reaches a part of it out of the sand */
  reached(x: number, y: number, radius: number): boolean {
    return (
      this.out &&
      this.parts.some(
        (part) =>
          part.out && Math.hypot(part.x - x, part.y - y) < radius + BODY_RADIUS
      )
    );
  }

  /** Hit by an object: its health taken, only out of the sand. True: hit */
  hit(damage: number, now: number): boolean {
    if (!this.out || now < this.safeUntil || this.hp <= 0) {
      return false;
    }
    this.hp = Math.max(0, this.hp - damage);
    this.safeUntil = now + SERPENT_SAFE;
    return true;
  }

  /** The pause over: its clocks moved on */
  shift(waited: number) {
    this.since += waited;
    this.nextWarn += waited;
    if (this.safeUntil > 0) {
      this.safeUntil += waited;
    }
    for (const rock of this.rocks) {
      rock.at += waited;
    }
  }

  /** A step: its moves, its rocks, what they do to the kart (`prey`) */
  tick(now: number, prey: SerpentPrey): SerpentEvents {
    const events: SerpentEvents = {
      warned: false,
      emerged: false,
      dived: false,
      heavy: false,
      rock: false,
      died: false,
    };
    this.updateRocks(now, prey, events);
    if (this.state === "dead") {
      this.sink(now);
      return events;
    }
    if (this.hp <= 0) {
      this.state = "dead";
      this.since = now;
      events.died = true;
      return events;
    }
    switch (this.state) {
      case "buried": {
        if (now >= this.nextWarn) {
          this.aim(prey);
          this.state = "warn";
          this.since = now;
          events.warned = true;
        }
        break;
      }
      case "warn": {
        if (now - this.since >= this.phaseInfo.warn) {
          this.state = "leap";
          this.since = now;
          this.diveDone = false;
          events.emerged = true;
          this.throwRocks(now);
          if (this.under(prey, this.exit)) {
            events.heavy = true;
          }
        }
        break;
      }
      case "leap": {
        const t = now - this.since;
        if (!this.diveDone && t >= this.diveAfter) {
          this.diveDone = true;
          events.dived = true;
          if (this.under(prey, this.dive)) {
            events.heavy = true;
          }
        }
        if (t >= this.leapTime) {
          this.state = "buried";
          this.since = now;
          this.chain++;
          if (this.chain >= this.phaseInfo.leaps) {
            this.chain = 0;
            this.nextWarn = now + this.phaseInfo.buried;
          } else {
            this.nextWarn = now + CHAIN_PAUSE;
          }
        }
        break;
      }
    }
    this.pose(now);
    if (this.state === "leap" && !prey.airborne && this.touches(prey)) {
      events.heavy = true;
    }
    return events;
  }

  /** Its body along its way (the leap's arc; under the sand otherwise) */
  private pose(now: number) {
    this.partsAt(now, this.parts);
  }

  /**
   * Its body at `now` into `out` (head first: the view's, between two steps); dead,
   * as it lies
   */
  partsAt(now: number, out: SerpentPart[]): SerpentPart[] {
    if (this.state === "dead") {
      for (const [i, part] of this.parts.entries()) {
        Object.assign(out[i], part);
      }
      return out;
    }
    const leaping = this.state === "leap";
    const head = leaping ? (now - this.since) * LEAP_SPEED : -1;
    const dx = this.dive.x - this.exit.x;
    const dy = this.dive.y - this.exit.y;
    const length = Math.hypot(dx, dy) || 1;
    for (const [i, part] of out.entries()) {
      const s = head - i * SEGMENT_SPACING;
      const u = s / length;
      part.x = this.exit.x + dx * u;
      part.y = this.exit.y + dy * u;
      part.out = leaping && u > 0 && u < 1;
      part.z = part.out ? 4 * LEAP_HEIGHT * u * (1 - u) : -20;
    }
    return out;
  }

  /** Dead: its body falls back onto the sand (it lies there) */
  private sink(now: number) {
    const t = Math.min(1, (now - this.since) / 900);
    for (const part of this.parts) {
      if (part.out) {
        part.z = Math.max(0, part.z * (1 - t));
      }
    }
  }

  private under(prey: SerpentPrey, hole: Point): boolean {
    return (
      !prey.airborne &&
      Math.hypot(prey.x - hole.x, prey.y - hole.y) < HOLE_RADIUS
    );
  }

  private touches(prey: SerpentPrey): boolean {
    return this.parts.some(
      (part) =>
        part.out &&
        part.z < KART_REACH &&
        Math.hypot(part.x - prey.x, part.y - prey.y) < BODY_RADIUS + 3
    );
  }

  /**
   * Where it comes out: `exitAim` (ahead of the kart, in the camera's view); where it
   * dives: LEAP_LENGTH further on a way kept inside the arena
   */
  private aim(prey: SerpentPrey) {
    const { x, y, radius } = this.arena;
    const exit = exitAim(prey, this.phaseInfo, this.arena, this.random);
    // (its way: across the kart's, the one whose dive stays furthest inside)
    let best: Point | null = null;
    let bestDist = Infinity;
    const first = this.random() * Math.PI * 2;
    for (let k = 0; k < 8; k++) {
      const a = first + (k * Math.PI) / 4;
      const dive = {
        x: exit.x + Math.cos(a) * LEAP_LENGTH,
        y: exit.y + Math.sin(a) * LEAP_LENGTH,
      };
      const dist = Math.hypot(dive.x - x, dive.y - y);
      if (dist <= radius - EDGE_KEEP) {
        best = dive;
        break;
      }
      if (dist < bestDist) {
        bestDist = dist;
        best = dive;
      }
    }
    this.exit = exit;
    this.dive = best ?? { x, y };
  }

  /** Coming out: its phase's rocks all round, each its own way and reach */
  private throwRocks(now: number) {
    const count = this.phaseInfo.rocks;
    const turn = this.random() * Math.PI * 2;
    for (let k = 0; k < count; k++) {
      const a = turn + (k / count) * Math.PI * 2 + (this.random() - 0.5) * 0.3;
      this.rocks.push({
        x0: this.exit.x,
        y0: this.exit.y,
        dx: Math.cos(a),
        dy: Math.sin(a),
        reach: ROCK_REACH[0] + this.random() * (ROCK_REACH[1] - ROCK_REACH[0]),
        at: now,
        done: false,
      });
    }
  }

  /** A rock now: where it is, its height over the ground */
  rockAt(rock: SerpentRock, now: number): { x: number; y: number; z: number } {
    const t = Math.min(1, Math.max(0, (now - rock.at) / ROCK_FLIGHT));
    return {
      x: rock.x0 + rock.dx * rock.reach * t,
      y: rock.y0 + rock.dy * rock.reach * t,
      z: 3 + 4 * ROCK_TOP * t * (1 - t),
    };
  }

  /** The rocks fly; one low on the kart hits it; landed, gone */
  private updateRocks(now: number, prey: SerpentPrey, events: SerpentEvents) {
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const rock = this.rocks[i];
      const at = this.rockAt(rock, now);
      // (past its first moments: not the kart under the hole, taken by the leap)
      const flying = now - rock.at > ROCK_FLIGHT * 0.25;
      if (
        !rock.done &&
        flying &&
        !prey.airborne &&
        at.z < ROCK_HIT_HEIGHT &&
        Math.hypot(at.x - prey.x, at.y - prey.y) < ROCK_HIT
      ) {
        rock.done = true;
        events.rock = true;
      }
      if (rock.done || now - rock.at >= ROCK_FLIGHT) {
        this.rocks.splice(i, 1);
      }
    }
  }
}

/** A point kept inside the arena (`keep` from its edge, EDGE_KEEP by default) */
export function keepInside(
  point: Point,
  arena: Point & { radius: number },
  keep = EDGE_KEEP
): Point {
  const dx = point.x - arena.x;
  const dy = point.y - arena.y;
  const dist = Math.hypot(dx, dy);
  const max = arena.radius - keep;
  return dist <= max
    ? point
    : { x: arena.x + (dx / dist) * max, y: arena.y + (dy / dist) * max };
}

/**
 * Where the serpent comes out for a kart (`prey`), its warning shown for `phase.warn`:
 * where the kart will be by then (its speed and turn kept: a curve in a bend), its
 * phase's `ahead` further on, a little aside; then kept in the chase camera's view
 * (at least AIM_NEAR ahead along its heading, at most AIM_CONE off it) and inside
 * the arena. A kart standing: AIM_REST straight ahead. The way out stays open: brake
 * (it comes out ahead), turn aside or speed through it.
 */
export function exitAim(
  prey: SerpentPrey,
  phase: Pick<SerpentPhase, "warn" | "ahead">,
  arena: Point & { radius: number },
  random: () => number = Math.random
): Point {
  const speed = Math.hypot(prey.vx, prey.vy);
  const heading =
    prey.heading ?? (speed > 0 ? Math.atan2(prey.vx, prey.vy) : 0);
  const fx = Math.sin(heading);
  const fy = Math.cos(heading);
  let px: number;
  let py: number;
  if (speed < AIM_SLOW) {
    px = prey.x + fx * AIM_REST;
    py = prey.y + fy * AIM_REST;
  } else {
    // (its way along its move, turning as it turns: a step a tick)
    const ticks = Math.round(phase.warn / (1000 / 60));
    const turn = Math.max(
      -AIM_TURN_MAX / ticks,
      Math.min(AIM_TURN_MAX / ticks, prey.turn ?? 0)
    );
    let a = Math.atan2(prey.vx, prey.vy);
    px = prey.x;
    py = prey.y;
    for (let k = 0; k < ticks; k++) {
      a += turn;
      px += Math.sin(a) * speed;
      py += Math.cos(a) * speed;
    }
    px += Math.sin(a) * phase.ahead;
    py += Math.cos(a) * phase.ahead;
  }
  // (a little aside, across its heading)
  const side = (random() * 2 - 1) * AIM_SPREAD;
  px += fy * side;
  py -= fx * side;
  return inView(
    keepInside(inView({ x: px, y: py }, prey.x, prey.y, fx, fy), arena),
    prey.x,
    prey.y,
    fx,
    fy
  );
}

/**
 * A point brought into the chase camera's view of a kart at (x, y) heading (fx, fy):
 * at least AIM_NEAR ahead along its heading, at most AIM_CONE off it
 */
function inView(point: Point, x: number, y: number, fx: number, fy: number) {
  const dx = point.x - x;
  const dy = point.y - y;
  // (along its heading, across it: to its right)
  let along = dx * fx + dy * fy;
  let across = dx * fy - dy * fx;
  along = Math.max(AIM_NEAR, along);
  const wide = along * Math.tan(AIM_CONE);
  across = Math.max(-wide, Math.min(wide, across));
  return {
    x: x + fx * along + fy * across,
    y: y + fy * along - fx * across,
  };
}
