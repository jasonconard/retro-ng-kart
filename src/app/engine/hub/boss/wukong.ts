import { Point } from "../../models/point";
import type { BossPerch } from "./boss-catalog";
import {
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTarget,
  phaseOfShare,
} from "./boss-foe";
import { exitAim, keepInside } from "./sand-serpent";

/**
 * Wukong's moves (the second boss: the bamboo glade, hub-boss.ts), pure: no drawing
 * (wukong-view.ts draws what it tells), tested in wukong.spec.ts. The Pencil mock-ups
 * « 12 · Boss Wukong » (its indicators' board, its rules).
 *
 * He flies on his cloud over the arena, out of reach (`roam`), and between two flights
 * does his phase's moves in turn (WUKONG_PHASES `pattern`):
 *
 * - « cast » (phase 1 on): 2 or 3 yellow circles on the ground, one ahead of the kart
 *   where it will be (as the serpent's exit: exitAim, always in the chase camera's
 *   view), their ring closing in for BOLT_WARN, then the bolt falls (a normal hit on a
 *   kart in it);
 * - « staff » (phase 2 on): he swoops down to the kart's height near it, raises his
 *   staff (`ready`, STAFF_READY: no mark on the ground, his posture and a golden glint
 *   are the warning; a help bubble the first time) keeping close and turning to it,
 *   then sweeps it (`swing`): a STAFF_ARC arc in front of him, STAFF_REACH long, a
 *   normal hit and a knock back; then, out of breath, he can be hurt (`recover`);
 * - « perch »: he lands on a high bamboo of the arena (its `perches`) and stays
 *   PERCH_TIME: he can be hurt.
 *
 * He is hurt by the objects only in those weakness windows (perched, after his staff's
 * blow); out of them he parries with his staff (the missile bursts on it: « Paré ! »).
 * His health falls by quarters: a hit never takes him past the next notch (75, 50,
 * 25 %); crossing one, he flies up a moment (`phase`) and his next phase begins.
 *
 * Phases 3 and 4 (to come: burning zones, rock spikes, levitating fierce, three clones,
 * exploding boulders) have their notches, their form and their place here; meanwhile
 * they play phase 2's moves, faster.
 *
 * Distances in map px, times in ms, heights in px over the ground (his feet's).
 */

/** His health points (a quarter a phase) */
export const WUKONG_HP = 20;
/** What an object takes: a missile, a rock's blast */
export const WUKONG_MISSILE_DAMAGE = 1;
export const WUKONG_ROCK_DAMAGE = 2;
/** Hit, he cannot be hit again so soon (ms: one blast counted once) */
export const WUKONG_SAFE = 450;
/** The phases' notches (shares of his health): the mock-up's 75 / 50 / 25 % */
export const WUKONG_NOTCHES: readonly number[] = [0.75, 0.5, 0.25];

/**
 * A move between two flights. Phases 3-4 (to come) will add "burn" (zones burning
 * 10 s), "spikes" (rock spikes out of the ground), "boulders" (exploding rocks
 * falling) and the clones
 */
export type WukongMove = "cast" | "staff" | "perch";

/** How he goes about: on his cloud (phases 1-2), levitating, fierce (phases 3-4) */
export type WukongForm = "cloud" | "levitate";

export interface WukongPhase {
  /** From this share of his health down (the first phase: 1) */
  from: number;
  form: WukongForm;
  /** His flight on the cloud between two moves (ms) */
  roam: number;
  /** The bolts of a cast */
  bolts: number;
  /** His moves in turn, over and over */
  pattern: readonly WukongMove[];
}

export const WUKONG_PHASES: readonly WukongPhase[] = [
  {
    from: 1,
    form: "cloud",
    roam: 1800,
    bolts: 2,
    pattern: ["cast", "cast", "perch"],
  },
  {
    from: 0.75,
    form: "cloud",
    roam: 1400,
    bolts: 3,
    pattern: ["cast", "staff", "cast", "perch", "staff"],
  },
  // (phases 3-4, to come: their own moves; phase 2's meanwhile, faster)
  {
    from: 0.5,
    form: "levitate",
    roam: 1200,
    bolts: 3,
    pattern: ["cast", "staff", "cast", "perch", "staff"],
  },
  {
    from: 0.25,
    form: "levitate",
    roam: 1000,
    bolts: 3,
    pattern: ["cast", "staff", "cast", "perch", "staff"],
  },
];

/** His phase (0..3) for his health left */
export function wukongPhase(hp: number, max = WUKONG_HP): number {
  return phaseOfShare(max > 0 ? hp / max : 0, WUKONG_NOTCHES);
}

// ---- His body ----

/** His height (px: ~5 m, a kart ~4 px), his body's thickness (px) */
export const WUKONG_HEIGHT = 14;
export const WUKONG_RADIUS = 4.5;
/** His feet's height on the cloud, standing low near the kart (px over the ground) */
export const CLOUD_Z = 26;
export const GROUND_Z = 2;
/** His cloud's size under him (px: its radius) */
export const CLOUD_RADIUS = 6;

// ---- His flights ----

/** His speeds (px a ms): roaming, to a perch, swooping down to the kart */
export const ROAM_SPEED = 0.1;
export const FLY_SPEED = 0.2;
export const SWOOP_SPEED = 0.3;
/** His climb and descent (px a ms) */
export const Z_SPEED = 0.06;
/** His turn (rad a ms) */
export const TURN_SPEED = 0.006;
/** Where he roams: this far ahead of the kart (px, between), this far off its heading */
export const ROAM_REACH: readonly [number, number] = [70, 130];
export const ROAM_CONE = 0.9;
/** His flights kept this far inside the arena's edge (px) */
export const ROAM_KEEP = 30;
/** His first move after the start (ms) */
export const FIRST_MOVE = 1500;
/** A flight cut short past this (ms): he is there */
export const FLIGHT_MAX = 2600;

// ---- His moves ----

/** The bolts: their warning (ms), their radius (px), the light's time (ms) */
export const BOLT_WARN = 1200;
export const BOLT_RADIUS = 14;
export const BOLT_SHOW = 350;
/** The one ahead of the kart: this far beyond where it will be (px, under the radius) */
export const BOLT_AHEAD = 8;
/** The others: this far from the kart (px), this far off its heading, apart (px) */
export const BOLT_SPREAD: readonly [number, number] = [45, 110];
export const BOLT_CONE = (70 * Math.PI) / 180;
export const BOLT_GAP = BOLT_RADIUS * 2.2;
/** He holds his cast this long after the bolts fell (ms) */
export const CAST_AFTER = 350;

/** His staff: raised (ms: the posture's warning), its sweep (ms), its blow in it */
export const STAFF_READY = 800;
export const STAFF_SWING = 550;
export const STAFF_HIT = 220;
/** The sweep: its arc in front of him (rad), its reach from his middle (px) */
export const STAFF_ARC = (120 * Math.PI) / 180;
export const STAFF_REACH = 28;
/** Raised, he keeps this close to the kart (px), at this speed at most (px a ms) */
export const STAFF_STAND = 16;
export const READY_SPEED = 0.15;
/** Raised, his turn to the kart (rad a ms): slower, getting round him is a way out */
export const READY_TURN = 0.0025;
/** Swooping down: to this far ahead of the kart (px), at most this long (ms) */
export const SWOOP_AHEAD = 40;
export const SWOOP_MAX = 1200;
/** The knock back of his blow (px) */
export const STAFF_KNOCK = 22;
/** After his blow, out of breath: he can be hurt (ms) */
export const RECOVER_TIME = 1500;

/** On a perch: he can be hurt (ms) */
export const PERCH_TIME = 3000;
/** A notch crossed: he flies up, out of reach (ms) */
export const PHASE_PAUSE = 1500;
/** Hurt: his « hit » reaction (ms) */
export const HURT_TIME = 450;

/** His help bubbles (the mock-up's) */
export const BUBBLES = {
  staff: "Bâton levé : il va frapper en arc !",
  perch: "Il se pose : TOUCHABLE !",
  parry: "Paré ! Vise-le quand il est TOUCHABLE",
  parried: "Paré !",
} as const;

export type WukongState =
  | "roam"
  | "cast"
  | "perch-fly"
  | "perched"
  | "descend"
  | "ready"
  | "swing"
  | "recover"
  | "phase"
  | "dead";

/** A bolt: where it falls, when; fallen (its light shown BOLT_SHOW) */
export interface WukongBolt {
  x: number;
  y: number;
  at: number;
  fallen: boolean;
}

/** What happened in a step (the fight's, the view's, the sounds' hooks) */
export interface WukongEvents extends BossEvents {
  /** A cast began (its bolts' warnings shown) */
  cast: boolean;
  /** Bolts fell (where) */
  bolts: Point[];
  /** His staff raised (the posture), swept */
  ready: boolean;
  swing: boolean;
  /** He landed on a perch */
  perched: boolean;
  /** A notch crossed: his next phase */
  phase: boolean;
}

/** Perches made round an arena that has none (the debug's, the tests'): 6 high bamboos */
export function fallbackPerches(
  arena: Point & { radius: number }
): BossPerch[] {
  return Array.from({ length: 6 }, (_, i) => {
    const a = 0.3 + (i / 6) * Math.PI * 2;
    return {
      x: Math.round(arena.x + Math.cos(a) * arena.radius * 0.8),
      y: Math.round(arena.y + Math.sin(a) * arena.radius * 0.8),
      h: 34 + (i % 2) * 8,
    };
  });
}

/** An angle (rad) brought into -π..π */
function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** The kart's heading (rad: it heads to (sin, cos)) */
function headingOf(prey: BossPrey): number {
  const speed = Math.hypot(prey.vx, prey.vy);
  return prey.heading ?? (speed > 0 ? Math.atan2(prey.vx, prey.vy) : 0);
}

/**
 * Where a cast's `count` bolts fall: the first ahead of the kart where it will be as
 * it falls (exitAim: in the chase camera's view), the others round the kart in front
 * of it (BOLT_SPREAD away, at most BOLT_CONE off its heading), BOLT_GAP apart at
 * least, all inside the arena
 */
export function boltTargets(
  prey: BossPrey,
  count: number,
  arena: Point & { radius: number },
  random: () => number = Math.random
): Point[] {
  const first = exitAim(
    prey,
    { warn: BOLT_WARN, ahead: BOLT_AHEAD },
    arena,
    random
  );
  const targets: Point[] = [first];
  const heading = headingOf(prey);
  for (let tries = 0; targets.length < count && tries < 40; tries++) {
    const a = heading + (random() * 2 - 1) * BOLT_CONE;
    const dist = BOLT_SPREAD[0] + random() * (BOLT_SPREAD[1] - BOLT_SPREAD[0]);
    const at = keepInside(
      { x: prey.x + Math.sin(a) * dist, y: prey.y + Math.cos(a) * dist },
      arena,
      ROAM_KEEP
    );
    if (
      targets.every(
        (other) => Math.hypot(other.x - at.x, other.y - at.y) >= BOLT_GAP
      )
    ) {
      targets.push(at);
    }
  }
  return targets;
}

/**
 * His staff's sweep reaches the kart at `kart`: he at `at` facing `facing` (rad: to
 * (sin, cos)), within STAFF_REACH and STAFF_ARC / 2 of his facing either side
 */
export function inStaffArc(at: Point, facing: number, kart: Point): boolean {
  const dx = kart.x - at.x;
  const dy = kart.y - at.y;
  const dist = Math.hypot(dx, dy);
  if (dist > STAFF_REACH) {
    return false;
  }
  if (dist < 1e-6) {
    return true;
  }
  return Math.abs(wrap(Math.atan2(dx, dy) - facing)) <= STAFF_ARC / 2 + 1e-9;
}

export class Wukong implements BossFoe {
  hp = WUKONG_HP;
  state: WukongState = "roam";
  /** Where he is, his feet's height over the ground, his facing (rad: to (sin, cos)) */
  x: number;
  y: number;
  z = CLOUD_Z;
  facing = 0;
  /** When his state began, when it ends (0: when he gets there) */
  since: number;
  private until: number;
  readonly perches: readonly BossPerch[];
  /** The perch he flies to or stands on */
  perch: BossPerch | null = null;
  readonly bolts: WukongBolt[] = [];
  /** When he was hurt last (his « hit »), parried last */
  hurtAt = -Infinity;
  parriedAt = -Infinity;
  /** His roaming's goal (null: a new one) */
  private goal: Point | null = null;
  /** The phase his moves were last chosen for (a notch crossed: changed) */
  private phaseShown = 0;
  /** His next move in his phase's pattern */
  private move = 0;
  private safeUntil = -1;
  private lastTick: number;
  private bubbleText: string | null = null;
  private bubbleUntil = -1;
  /** The help bubbles already shown (each once) */
  private readonly told = new Set<string>();
  private parries = 0;
  /** His swing's blow dealt */
  private swung = false;

  constructor(
    /** His arena's middle, floor's radius, its perches (none: fallbackPerches) */
    readonly arena: Point & { radius: number; perches?: BossPerch[] },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.perches =
      arena.perches && arena.perches.length > 0
        ? arena.perches
        : fallbackPerches(arena);
    this.x = arena.x;
    this.y = arena.y;
    this.since = start;
    this.until = start + FIRST_MOVE;
    this.lastTick = start;
  }

  get maxHp(): number {
    return WUKONG_HP;
  }

  get phase(): number {
    return wukongPhase(this.hp);
  }

  get phases(): number {
    return WUKONG_PHASES.length;
  }

  get notches(): readonly number[] {
    return WUKONG_NOTCHES;
  }

  get phaseInfo(): WukongPhase {
    return WUKONG_PHASES[this.phase];
  }

  /** On his cloud (not perched, not levitating, alive) */
  get onCloud(): boolean {
    return (
      this.phaseInfo.form === "cloud" &&
      this.state !== "perched" &&
      this.state !== "dead"
    );
  }

  /** He can be hurt now: perched, or out of breath after his blow */
  weak(): boolean {
    return (
      this.hp > 0 && (this.state === "perched" || this.state === "recover")
    );
  }

  /** The weakness window's share left (1..0), null: none */
  weakLeft(now: number): number | null {
    if (!this.weak()) {
      return null;
    }
    const total = this.state === "perched" ? PERCH_TIME : RECOVER_TIME;
    return Math.max(0, Math.min(1, (this.until - now) / total));
  }

  /** His raised staff's warning (0..1 to the sweep), null: not raised */
  readyWarning(now: number): number | null {
    return this.state === "ready"
      ? Math.min(1, (now - this.since) / STAFF_READY)
      : null;
  }

  /** His body's two balls (legs, chest and head): middle height (px), radius */
  private balls(): { z: number; radius: number }[] {
    const balls = [
      { z: this.z + WUKONG_HEIGHT * 0.3, radius: WUKONG_RADIUS },
      { z: this.z + WUKONG_HEIGHT * 0.7, radius: WUKONG_RADIUS },
    ];
    if (this.onCloud) {
      balls.push({ z: this.z - 1, radius: CLOUD_RADIUS });
    }
    return balls;
  }

  /** Where a missile goes: his chest, always (out of his windows, he parries it) */
  target(): BossTarget | null {
    if (this.state === "dead") {
      return null;
    }
    return {
      x: this.x,
      y: this.y,
      z: this.z + WUKONG_HEIGHT * 0.5,
      radius: WUKONG_RADIUS + 1,
    };
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    if (this.state === "dead") {
      return false;
    }
    const flat = Math.hypot(this.x - x, this.y - y);
    return this.balls().some((ball) => {
      const reach = ball.radius + radius;
      const dz = ball.z - z;
      return flat * flat + dz * dz < reach * reach;
    });
  }

  /** A blast on the ground reaches him low only (standing near the kart, a low perch) */
  reached(x: number, y: number, radius: number): boolean {
    return (
      this.state !== "dead" &&
      this.z < WUKONG_HEIGHT &&
      Math.hypot(this.x - x, this.y - y) < radius + WUKONG_RADIUS
    );
  }

  struckBy(kind: "missile" | "rock", now: number): boolean {
    return this.hit(
      kind === "missile" ? WUKONG_MISSILE_DAMAGE : WUKONG_ROCK_DAMAGE,
      now
    );
  }

  /**
   * Hit by an object: his health taken in his weakness windows only (never past his
   * phase's notch), else parried (« Paré ! »). True: hurt
   */
  hit(damage: number, now: number): boolean {
    if (this.hp <= 0 || now < this.safeUntil) {
      return false;
    }
    if (!this.weak()) {
      this.parriedAt = now;
      this.parries++;
      this.say(
        this.parries === 1 ? BUBBLES.parry : BUBBLES.parried,
        now,
        this.parries === 1 ? 2200 : 900
      );
      return false;
    }
    const phase = this.phase;
    const floor =
      phase < WUKONG_NOTCHES.length
        ? Math.round(WUKONG_NOTCHES[phase] * WUKONG_HP)
        : 0;
    this.hp = Math.max(floor, this.hp - damage);
    this.safeUntil = now + WUKONG_SAFE;
    this.hurtAt = now;
    return true;
  }

  anchor(): (Point & { z: number }) | null {
    return this.state === "dead"
      ? null
      : { x: this.x, y: this.y, z: this.z + WUKONG_HEIGHT + 3 };
  }

  bubble(now: number): string | null {
    return now < this.bubbleUntil ? this.bubbleText : null;
  }

  radarMarks(now: number): BossRadarMarks {
    let warning: Point | null = null;
    for (const bolt of this.bolts) {
      if (!bolt.fallen) {
        warning = bolt;
        break;
      }
    }
    if (!warning && this.readyWarning(now) !== null) {
      warning = { x: this.x, y: this.y };
    }
    return {
      body: this.state === "dead" ? null : { x: this.x, y: this.y },
      warning,
    };
  }

  shift(waited: number) {
    this.since += waited;
    this.until += waited;
    this.lastTick += waited;
    for (const bolt of this.bolts) {
      bolt.at += waited;
    }
    for (const key of ["safeUntil", "bubbleUntil"] as const) {
      if (this[key] > 0) {
        this[key] += waited;
      }
    }
    this.hurtAt += waited;
    this.parriedAt += waited;
  }

  /** A bolt's warning (0..1 to its fall), null: fallen */
  boltWarning(bolt: WukongBolt, now: number): number | null {
    if (bolt.fallen) {
      return null;
    }
    return Math.max(0, Math.min(1, 1 - (bolt.at - now) / BOLT_WARN));
  }

  tick(now: number, prey: BossPrey): WukongEvents {
    const events: WukongEvents = {
      heavy: false,
      rock: false,
      died: false,
      knock: null,
      cast: false,
      bolts: [],
      ready: false,
      swing: false,
      perched: false,
      phase: false,
    };
    const dt = Math.max(0, Math.min(50, now - this.lastTick));
    this.lastTick = now;
    this.updateBolts(now, prey, events);
    if (this.state === "dead") {
      this.z = Math.max(0, this.z - Z_SPEED * 2 * dt);
      return events;
    }
    if (this.hp <= 0) {
      this.enter("dead", now, 0);
      events.died = true;
      return events;
    }
    // (a notch crossed: up, out of reach, his next phase's moves from the first)
    if (this.phase !== this.phaseShown) {
      this.phaseShown = this.phase;
      this.move = 0;
      this.perch = null;
      this.enter("phase", now, PHASE_PAUSE);
      events.phase = true;
    }
    switch (this.state) {
      case "roam":
      case "phase": {
        if (
          !this.goal ||
          Math.hypot(this.goal.x - this.x, this.goal.y - this.y) < 4
        ) {
          this.goal = this.roamGoal(prey);
        }
        this.fly(dt, this.goal, CLOUD_Z, ROAM_SPEED);
        this.face(prey, dt);
        if (now >= this.until) {
          this.nextMove(now, prey, events);
        }
        break;
      }
      case "cast": {
        this.face(prey, dt);
        if (now >= this.until) {
          this.roam(now);
        }
        break;
      }
      case "perch-fly": {
        const perch = this.perch!;
        this.fly(dt, perch, perch.h, FLY_SPEED);
        if (
          (Math.hypot(perch.x - this.x, perch.y - this.y) < 0.5 &&
            Math.abs(perch.h - this.z) < 0.5) ||
          now - this.since > FLIGHT_MAX
        ) {
          this.x = perch.x;
          this.y = perch.y;
          this.z = perch.h;
          this.enter("perched", now, PERCH_TIME);
          events.perched = true;
          this.tell("perch", BUBBLES.perch, now, 1600);
        }
        break;
      }
      case "perched": {
        this.face(prey, dt);
        if (now >= this.until) {
          this.roam(now);
        }
        break;
      }
      case "descend": {
        const heading = headingOf(prey);
        const goal = keepInside(
          {
            x: prey.x + Math.sin(heading) * SWOOP_AHEAD,
            y: prey.y + Math.cos(heading) * SWOOP_AHEAD,
          },
          this.arena,
          ROAM_KEEP
        );
        this.fly(dt, goal, GROUND_Z, SWOOP_SPEED, 3);
        this.face(prey, dt);
        const near =
          Math.hypot(goal.x - this.x, goal.y - this.y) < 6 &&
          this.z - GROUND_Z < 1;
        if (near || now - this.since >= SWOOP_MAX) {
          this.enter("ready", now, STAFF_READY);
          events.ready = true;
          this.tell("staff", BUBBLES.staff, now, STAFF_READY + STAFF_SWING);
        }
        break;
      }
      case "ready": {
        // (raised, keeping close, turning to it)
        const dx = this.x - prey.x;
        const dy = this.y - prey.y;
        const dist = Math.hypot(dx, dy) || 1;
        this.fly(
          dt,
          {
            x: prey.x + (dx / dist) * STAFF_STAND,
            y: prey.y + (dy / dist) * STAFF_STAND,
          },
          GROUND_Z,
          READY_SPEED,
          3
        );
        this.face(prey, dt, READY_TURN);
        if (now >= this.until) {
          this.enter("swing", now, STAFF_SWING);
          this.swung = false;
          events.swing = true;
        }
        break;
      }
      case "swing": {
        if (!this.swung && now - this.since >= STAFF_HIT) {
          this.swung = true;
          if (!prey.airborne && inStaffArc(this, this.facing, prey)) {
            events.rock = true;
            const dx = prey.x - this.x;
            const dy = prey.y - this.y;
            const dist = Math.hypot(dx, dy) || 1;
            events.knock = {
              x: (dx / dist) * STAFF_KNOCK,
              y: (dy / dist) * STAFF_KNOCK,
            };
          }
        }
        if (now >= this.until) {
          this.enter("recover", now, RECOVER_TIME);
        }
        break;
      }
      case "recover": {
        if (now >= this.until) {
          this.roam(now);
        }
        break;
      }
    }
    return events;
  }

  private enter(state: WukongState, now: number, time: number) {
    this.state = state;
    this.goal = null;
    this.since = now;
    this.until = now + time;
  }

  private roam(now: number) {
    this.enter("roam", now, this.phaseInfo.roam);
  }

  /** His phase's next move */
  private nextMove(now: number, prey: BossPrey, events: WukongEvents) {
    const pattern = this.phaseInfo.pattern;
    const move = pattern[this.move % pattern.length];
    this.move = (this.move + 1) % pattern.length;
    switch (move) {
      case "cast": {
        for (const at of boltTargets(
          prey,
          this.phaseInfo.bolts,
          this.arena,
          this.random
        )) {
          this.bolts.push({ ...at, at: now + BOLT_WARN, fallen: false });
        }
        this.enter("cast", now, BOLT_WARN + CAST_AFTER);
        events.cast = true;
        break;
      }
      case "staff": {
        this.enter("descend", now, SWOOP_MAX);
        break;
      }
      case "perch": {
        this.perch = this.choosePerch(prey);
        this.enter("perch-fly", now, FLIGHT_MAX);
        break;
      }
    }
  }

  /** The perch in front of the kart, not too near nor too far (not the last one) */
  private choosePerch(prey: BossPrey): BossPerch {
    const heading = headingOf(prey);
    let best = this.perches[0];
    let bestScore = Infinity;
    for (const perch of this.perches) {
      const dx = perch.x - prey.x;
      const dy = perch.y - prey.y;
      const off = Math.abs(wrap(Math.atan2(dx, dy) - heading));
      const score =
        off * 60 +
        Math.abs(Math.hypot(dx, dy) - 140) * 0.3 +
        (perch === this.perch ? 200 : 0) +
        this.random() * 10;
      if (score < bestScore) {
        bestScore = score;
        best = perch;
      }
    }
    return best;
  }

  /** Where he roams: in front of the kart, in its camera's view, inside the arena */
  private roamGoal(prey: BossPrey): Point {
    const a = headingOf(prey) + (this.random() * 2 - 1) * ROAM_CONE;
    const dist =
      ROAM_REACH[0] + this.random() * (ROAM_REACH[1] - ROAM_REACH[0]);
    return keepInside(
      { x: prey.x + Math.sin(a) * dist, y: prey.y + Math.cos(a) * dist },
      this.arena,
      ROAM_KEEP
    );
  }

  /** A step of his flight to `goal`, `z` (`climb`: his height's speed times this) */
  private fly(dt: number, goal: Point, z: number, speed: number, climb = 1) {
    const dx = goal.x - this.x;
    const dy = goal.y - this.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;
    if (dist <= step) {
      this.x = goal.x;
      this.y = goal.y;
    } else {
      this.x += (dx / dist) * step;
      this.y += (dy / dist) * step;
    }
    const rise = Z_SPEED * climb * dt;
    this.z += Math.max(-rise, Math.min(rise, z - this.z));
  }

  /** He turns to the kart, not at once */
  private face(prey: BossPrey, dt: number, speed = TURN_SPEED) {
    const want = Math.atan2(prey.x - this.x, prey.y - this.y);
    const turn = wrap(want - this.facing);
    const max = speed * dt;
    this.facing = wrap(this.facing + Math.max(-max, Math.min(max, turn)));
  }

  /** A help bubble, once (`key`) */
  private tell(key: string, text: string, now: number, time: number) {
    if (this.told.has(key)) {
      return;
    }
    this.told.add(key);
    this.say(text, now, time);
  }

  private say(text: string, now: number, time: number) {
    this.bubbleText = text;
    this.bubbleUntil = now + time;
  }

  /** The bolts fall at their time (a kart in one: a normal hit); their light, gone */
  private updateBolts(now: number, prey: BossPrey, events: WukongEvents) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i];
      if (!bolt.fallen && now >= bolt.at) {
        bolt.fallen = true;
        events.bolts.push({ x: bolt.x, y: bolt.y });
        if (
          !prey.airborne &&
          Math.hypot(prey.x - bolt.x, prey.y - bolt.y) < BOLT_RADIUS
        ) {
          events.rock = true;
        }
      }
      if (bolt.fallen && now - bolt.at >= BOLT_SHOW) {
        this.bolts.splice(i, 1);
      }
    }
  }
}
