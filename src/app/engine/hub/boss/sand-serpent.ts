import { Point } from "../../models/point";

/**
 * The Sand Serpent's moves (the first boss: its desert arena, hub-boss.ts), pure: no
 * drawing (serpent-view.ts draws what it tells), tested in sand-serpent.spec.ts.
 *
 * Most of the time it swims under the sand, out of reach. Then a warning zone shows
 * on the ground where it is about to come out (near the kart, its way ahead); at the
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
}

/** Its three phases by health left: over 2/3, over 1/3, the last third */
export const SERPENT_PHASES: readonly SerpentPhase[] = [
  { from: 1, warn: 1200, rocks: 6, buried: 2600, leaps: 1 },
  { from: 2 / 3, warn: 800, rocks: 10, buried: 2000, leaps: 2 },
  { from: 1 / 3, warn: 450, rocks: 16, buried: 1400, leaps: 3 },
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
/** A kart's height: the body under it touches it */
export const KART_REACH = 10;
/** Where it comes out: ahead of the kart this long (ms of its speed), this far around */
export const AIM_LEAD = 600;
export const AIM_SPREAD = 26;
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
export interface SerpentEvents {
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

/** The kart as the serpent sees it */
export interface SerpentPrey {
  x: number;
  y: number;
  /** Its move over the last tick (px) */
  vx: number;
  vy: number;
  /** In the air (a jump): nothing on the ground reaches it */
  airborne: boolean;
}

export class SandSerpent {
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

  /** Where an object aimed at it goes (its highest part out), null: under the sand */
  target(): (Point & { radius: number }) | null {
    if (!this.out) {
      return null;
    }
    let best: SerpentPart | null = null;
    for (const part of this.parts) {
      if (part.out && (!best || part.z > best.z)) {
        best = part;
      }
    }
    return best ? { x: best.x, y: best.y, radius: BODY_RADIUS + 6 } : null;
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
   * Where it comes out: ahead of the kart (its speed AIM_LEAD ms on), a little aside;
   * where it dives: LEAP_LENGTH further on a way kept inside the arena
   */
  private aim(prey: SerpentPrey) {
    const { x, y, radius } = this.arena;
    const ticks = AIM_LEAD / (1000 / 60);
    const angle = this.random() * Math.PI * 2;
    const spread = this.random() * AIM_SPREAD;
    const exit = this.keep({
      x: prey.x + prey.vx * ticks + Math.cos(angle) * spread,
      y: prey.y + prey.vy * ticks + Math.sin(angle) * spread,
    });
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

  /** A point kept inside the arena (EDGE_KEEP from its edge) */
  private keep(point: Point): Point {
    const { x, y, radius } = this.arena;
    const dx = point.x - x;
    const dy = point.y - y;
    const dist = Math.hypot(dx, dy);
    const max = radius - EDGE_KEEP;
    return dist <= max
      ? point
      : { x: x + (dx / dist) * max, y: y + (dy / dist) * max };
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
