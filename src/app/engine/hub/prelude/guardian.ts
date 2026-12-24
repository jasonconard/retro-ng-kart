import { GroundWave } from "../boss/ground-wave";
import { Point } from "../../models/point";
import type { PowerId } from "../../models/power";
import {
  BossEvents,
  BossFoe,
  BossPrey,
  BossRadarMarks,
  BossTarget,
  phaseOfShare,
} from "../boss/boss-foe";

/**
 * Le Gardien de la cuvette (le boss du prélude, docs : JEU.md « Prélude ») : un golem
 * de grès qui garde la porte du tunnel. Ses coups s'apprennent dans l'ordre des
 * leçons :
 *
 * - la CHARGE : il se ramasse (une bande d'alerte au sol, du golem au mur derrière le
 *   kart), puis fonce tout droit ; un drift de côté l'esquive (touché : un cœur, le
 *   kart rejeté de côté). Au mur, il s'y fracasse
 *   et TITUBE jusqu'au milieu, sonné : c'est là qu'il craint les objets, et qu'un saut
 *   (les deux grands tremplins de l'arène, prelude-ramps.ts GUARDIAN_RAMPS) qui lui retombe
 *   dessus frappe ses cristaux (SPRING_DAMAGE) ;
 * - la FRAPPE : il lève les poings longtemps (un anneau rouge clignote au sol, à la
 *   portée de l'onde), les abat, une onde de choc s'élargit lentement ; on la saute
 *   (« SAUTE ! », ground-wave.ts ; ou les petits tremplins tout autour de l'arène :
 *   prelude-ramps.ts) ou on s'en tient loin ;
 * - les ROCHERS (phase 2 et 3) : il en lance sur le kart, leurs ombres d'abord.
 *
 * Pur (guardian.spec.ts) ; dessiné par guardian-view.ts. Distances en px de la carte,
 * temps en ms.
 */

export type GuardianState =
  | "wake"
  | "stalk"
  | "windup"
  | "charge"
  | "stagger"
  | "stunned"
  | "slam"
  | "throw";

export interface GuardianEvents extends BossEvents {
  /** Il se ramasse pour charger */
  windup: boolean;
  /** Fracassé au mur */
  crashed: boolean;
  /** Ses poings au sol : l'onde part */
  slammed: boolean;
  /** Ses rochers lancés, tombés */
  thrown: boolean;
  landed: boolean;
  /** Touché sur ses cristaux par un saut */
  stomped: boolean;
  /** Une phase commence */
  phaseUp: boolean;
}

/** Un rocher lancé : où il tombe, quand */
export interface GuardianBoulder {
  x: number;
  y: number;
  at: number;
  thrownAt: number;
}

/** Sa vie, ses phases (les crans : la 2e à 2/3, la 3e à 1/3) */
export const GUARDIAN_HP = 8;
export const GUARDIAN_NOTCHES = [2 / 3, 1 / 3] as const;
/** Son corps : rayon, hauteur (px) */
export const BODY_RADIUS = 26;
export const BODY_HEIGHT = 52;
/** Le réveil (ms) */
const WAKE_TIME = 1600;
/** Il marche vers le kart (px/s), si longtemps entre deux coups (ms, par phase) */
const STALK_SPEED = 46;
const STALK_TIME = [1700, 1300, 1000] as const;
/** Il se ramasse (ms, par phase), fonce (px/s) jusqu'à cette part du rayon */
const WINDUP_TIME = [1100, 950, 820] as const;
const CHARGE_SPEED = 430;
const CHARGE_REACH = 0.9;
/** Fracassé : il titube jusqu'au milieu (px/s), puis reste sonné (ms) */
const STAGGER_SPEED = 150;
const STUN_TIME = 4000;
/**
 * La frappe : il lève les poings (ms : son anneau d'alerte au sol, à la portée de
 * l'onde, le dit tout ce temps), l'onde s'élargit jusqu'à (px) en (ms) : ~100 px/s : un
 * kart lancé en 200cc (~158 px/s) la distance, un kart qui traîne la prend ; un saut ou
 * un tremplin la passe
 */
export const SLAM_WINDUP = 1600;
export const SHOCK_REACH = 175;
export const SHOCK_TIME = 1750;
/** L'onde dessinée : son épaisseur de part et d'autre de son front (px) */
export const SHOCK_BAND = 16;
/** Les rochers : leur nombre (par phase), leur ombre avant qu'ils tombent (ms), leur rayon */
const BOULDERS = [0, 2, 3] as const;
export const BOULDER_WARN = 1300;
export const BOULDER_RADIUS = 28;
/** Les rochers épars autour du kart (px) */
const BOULDER_SPREAD = 70;
/** Un saut qui lui retombe dessus (px du milieu), ce qu'il lui prend */
export const STOMP_REACH = 48;
export const SPRING_DAMAGE = 2;
/** Le corps touche le kart (px) ; ensuite, rien pendant (ms) */
const CONTACT = BODY_RADIUS + 10;
const CONTACT_COOLDOWN = 1200;
/** La bulle d'un objet qui rebondit sur lui (ms) */
const BOUNCE_TIME = 1400;
/** Le recul d'un coup de corps (px), de la charge */
const KNOCK = 9;
const CHARGE_KNOCK = 10;

export class Guardian implements BossFoe {
  hp = GUARDIAN_HP;
  readonly maxHp = GUARDIAN_HP;
  readonly phases = 3;
  readonly notches = GUARDIAN_NOTCHES;
  x: number;
  y: number;
  /** Où il regarde (rad : vers (sin, cos)) */
  facing = Math.PI;
  state: GuardianState = "wake";
  /** Depuis quand (ms) */
  since: number;
  /** La charge : son cap (unitaire), où elle s'arrête */
  dir: Point = { x: 0, y: -1 };
  goal: Point;
  /** La frappe : où l'onde part */
  shock: Point;
  readonly boulders: GuardianBoulder[] = [];
  /** Les coups dans l'ordre (la charge d'abord : elle le sonne) */
  private moves = 0;
  private last: number;
  private hitAt = -Infinity;
  /** L'onde et le kart (ground-wave.ts) ; ce saut sur lui déjà compté */
  private front: GroundWave;
  private stompDone = false;
  private slamDone = false;
  private justDied = false;
  /** An object that bounced off its rock (not weak): its bubble says so a moment */
  bounced: { kind: "missile" | "rock"; at: number } | null = null;
  private phaseWas = 0;

  constructor(
    readonly arena: { x: number; y: number; radius: number },
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.x = arena.x;
    this.y = arena.y;
    this.since = start;
    this.last = start;
    this.goal = { x: arena.x, y: arena.y };
    this.shock = { x: arena.x, y: arena.y };
    this.front = new GroundWave(
      arena.x,
      arena.y,
      SHOCK_REACH / SHOCK_TIME,
      SHOCK_REACH
    );
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  /** Sa phase ne bouge pas un coup en cours ; il s'en relève plus vite */
  tick(now: number, prey: BossPrey): GuardianEvents {
    const events: GuardianEvents = {
      heavy: false,
      rock: false,
      died: false,
      windup: false,
      crashed: false,
      slammed: false,
      thrown: false,
      landed: false,
      stomped: false,
      phaseUp: false,
    };
    const dt = Math.max(0, Math.min(100, now - this.last)) / 1000;
    this.last = now;
    if (this.hp <= 0) {
      // (beaten by an object since the last step: told once)
      events.died = this.justDied;
      this.justDied = false;
      this.boulders.length = 0;
      return events;
    }
    const phase = this.phase;
    if (phase > this.phaseWas) {
      this.phaseWas = phase;
      events.phaseUp = true;
    }
    const age = now - this.since;
    const dx = prey.x - this.x;
    const dy = prey.y - this.y;
    const dist = Math.hypot(dx, dy);
    switch (this.state) {
      case "wake":
        if (age >= WAKE_TIME) {
          this.to("stalk", now);
        }
        break;
      case "stalk":
        this.face(dx, dy);
        this.step(dx, dy, dist, STALK_SPEED * dt, BODY_RADIUS + 18);
        if (age >= STALK_TIME[phase]) {
          this.attack(now, prey, events);
        }
        break;
      case "windup":
        // (il vise encore pendant qu'il se ramasse, puis plus)
        if (age < WINDUP_TIME[phase] * 0.6) {
          this.aimCharge(prey);
        }
        if (age >= WINDUP_TIME[phase]) {
          this.to("charge", now);
        }
        break;
      case "charge": {
        const step = CHARGE_SPEED * dt;
        const left = Math.hypot(this.goal.x - this.x, this.goal.y - this.y);
        if (left <= step) {
          this.x = this.goal.x;
          this.y = this.goal.y;
          events.crashed = true;
          this.to("stagger", now);
        } else {
          this.x += this.dir.x * step;
          this.y += this.dir.y * step;
        }
        // (un cœur, pas deux : le prélude apprend, il ne punit pas ; le kart repoussé
        // de côté, hors de sa course)
        if (
          !prey.airborne &&
          dist < CONTACT &&
          now - this.hitAt > CONTACT_COOLDOWN
        ) {
          this.hitAt = now;
          events.rock = true;
          const side = dx * this.dir.y - dy * this.dir.x >= 0 ? 1 : -1;
          events.knock = {
            x: (this.dir.x + this.dir.y * side) * CHARGE_KNOCK,
            y: (this.dir.y - this.dir.x * side) * CHARGE_KNOCK,
          };
        }
        break;
      }
      case "stagger": {
        const cx = this.arena.x - this.x;
        const cy = this.arena.y - this.y;
        const far = Math.hypot(cx, cy);
        const step = STAGGER_SPEED * dt;
        if (far <= step) {
          this.x = this.arena.x;
          this.y = this.arena.y;
          this.to("stunned", now);
        } else {
          this.x += (cx / far) * step;
          this.y += (cy / far) * step;
          // (il titube : de travers, la tête basse)
          this.facing += Math.sin(now / 90) * 0.04;
        }
        break;
      }
      case "stunned":
        if (age >= STUN_TIME) {
          this.to("stalk", now);
        }
        break;
      case "slam": {
        if (age >= SLAM_WINDUP && !this.slamDone) {
          this.slamDone = true;
          events.slammed = true;
        }
        const { hit, cue } = this.front.step(
          now,
          dt * 1000,
          this.shockRadius(now),
          prey
        );
        events.jump = cue;
        const sd = Math.hypot(prey.x - this.shock.x, prey.y - this.shock.y);
        if (hit) {
          events.rock = true;
          events.knock =
            sd > 0
              ? {
                  x: ((prey.x - this.shock.x) / sd) * KNOCK,
                  y: ((prey.y - this.shock.y) / sd) * KNOCK,
                }
              : null;
        }
        if (age >= SLAM_WINDUP + SHOCK_TIME) {
          this.to("stalk", now);
        }
        break;
      }
      case "throw":
        if (age >= 600) {
          this.to("stalk", now);
        }
        break;
    }
    // Les rochers qui tombent
    for (let k = this.boulders.length - 1; k >= 0; k--) {
      const boulder = this.boulders[k];
      if (now >= boulder.at) {
        this.boulders.splice(k, 1);
        events.landed = true;
        if (
          !prey.airborne &&
          Math.hypot(prey.x - boulder.x, prey.y - boulder.y) < BOULDER_RADIUS
        ) {
          events.rock = true;
        }
      }
    }
    // Son corps (pas sonné) : un coup, un recul
    if (
      !events.heavy &&
      !events.rock &&
      !prey.airborne &&
      this.state !== "stunned" &&
      this.state !== "stagger" &&
      dist < CONTACT &&
      now - this.hitAt > CONTACT_COOLDOWN
    ) {
      this.hitAt = now;
      events.rock = true;
      events.knock =
        dist > 0 ? { x: (dx / dist) * KNOCK, y: (dy / dist) * KNOCK } : null;
    }
    // Un saut qui lui retombe dessus, sonné : ses cristaux
    if (prey.airborne) {
      if (!this.stompDone && this.weak() && dist < STOMP_REACH) {
        this.stompDone = true;
        this.hp = Math.max(0, this.hp - SPRING_DAMAGE);
        events.stomped = true;
      }
    } else {
      this.stompDone = false;
    }
    if (this.hp <= 0) {
      events.died = true;
      this.boulders.length = 0;
    }
    return events;
  }

  /** Le coup suivant : la charge, la frappe, les rochers (dès la phase 2) */
  private attack(now: number, prey: BossPrey, events: GuardianEvents) {
    const phase = this.phase;
    const order: GuardianState[] =
      phase === 0 ? ["windup", "slam"] : ["windup", "throw", "slam"];
    const next = order[this.moves % order.length];
    this.moves++;
    if (next === "windup") {
      this.aimCharge(prey);
      events.windup = true;
      this.to("windup", now);
    } else if (next === "slam") {
      this.shock = { x: this.x, y: this.y };
      this.front = new GroundWave(
        this.x,
        this.y,
        SHOCK_REACH / SHOCK_TIME,
        SHOCK_REACH
      );
      this.slamDone = false;
      this.to("slam", now);
    } else {
      const count = BOULDERS[phase];
      for (let k = 0; k < count; k++) {
        const a = this.random() * Math.PI * 2;
        const r = k === 0 ? 0 : BOULDER_SPREAD * (0.5 + this.random() * 0.5);
        const spot = this.inside(
          prey.x + Math.cos(a) * r,
          prey.y + Math.sin(a) * r
        );
        this.boulders.push({
          x: spot.x,
          y: spot.y,
          at: now + BOULDER_WARN + k * 160,
          thrownAt: now,
        });
      }
      events.thrown = true;
      this.to("throw", now);
    }
  }

  /** La charge visée : du golem par le kart jusqu'au bord de l'arène */
  private aimCharge(prey: BossPrey) {
    let dx = prey.x - this.x;
    let dy = prey.y - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) {
      dx = Math.sin(this.facing);
      dy = Math.cos(this.facing);
    } else {
      dx /= d;
      dy /= d;
    }
    this.dir = { x: dx, y: dy };
    this.face(dx, dy);
    // (le bord : la sortie du cercle de CHARGE_REACH du rayon, sur cette droite)
    const reach = this.arena.radius * CHARGE_REACH;
    const ox = this.x - this.arena.x;
    const oy = this.y - this.arena.y;
    const b = ox * dx + oy * dy;
    const c = ox * ox + oy * oy - reach * reach;
    const t = -b + Math.sqrt(Math.max(0, b * b - c));
    this.goal = { x: this.x + dx * t, y: this.y + dy * t };
  }

  /** Un point gardé dans l'arène (sa part CHARGE_REACH) */
  private inside(x: number, y: number): Point {
    const reach = this.arena.radius * CHARGE_REACH;
    const dx = x - this.arena.x;
    const dy = y - this.arena.y;
    const d = Math.hypot(dx, dy);
    return d <= reach
      ? { x, y }
      : {
          x: this.arena.x + (dx / d) * reach,
          y: this.arena.y + (dy / d) * reach,
        };
  }

  private step(
    dx: number,
    dy: number,
    dist: number,
    step: number,
    keep: number
  ) {
    if (dist > keep) {
      const move = Math.min(step, dist - keep);
      const at = this.inside(
        this.x + (dx / dist) * move,
        this.y + (dy / dist) * move
      );
      this.x = at.x;
      this.y = at.y;
    }
  }

  private face(dx: number, dy: number) {
    if (Math.abs(dx) + Math.abs(dy) > 1e-6) {
      this.facing = Math.atan2(dx, dy);
    }
  }

  private to(state: GuardianState, now: number) {
    this.state = state;
    this.since = now;
  }

  /** L'onde de la frappe : son rayon maintenant (0 : aucune) */
  shockRadius(now: number): number {
    if (this.state !== "slam") {
      return 0;
    }
    const t = now - this.since - SLAM_WINDUP;
    return t < 0 || t > SHOCK_TIME ? 0 : (t / SHOCK_TIME) * SHOCK_REACH;
  }

  /** Il se ramasse, lève les poings : la part (0..1) de l'élan, 0 sinon */
  windupShare(now: number): number {
    const age = now - this.since;
    if (this.state === "windup") {
      return Math.min(1, age / WINDUP_TIME[this.phase]);
    }
    if (this.state === "slam" && age < SLAM_WINDUP) {
      return age / SLAM_WINDUP;
    }
    return 0;
  }

  shift(waited: number) {
    this.since += waited;
    this.last += waited;
    this.front.shift(waited);
    this.hitAt += waited;
    for (const boulder of this.boulders) {
      boulder.at += waited;
      boulder.thrownAt += waited;
    }
  }

  /** Hit by an object: only weak (it staggers, stunned); else it bounces off its rock */
  struckBy(kind: "missile" | "rock", now: number): boolean {
    if (this.hp <= 0) {
      return false;
    }
    if (!this.weak()) {
      this.bounced = { kind, at: now };
      return false;
    }
    this.hp = Math.max(0, this.hp - 1);
    this.justDied = this.hp === 0;
    return true;
  }

  target(): BossTarget | null {
    return this.hp > 0
      ? { x: this.x, y: this.y, z: BODY_HEIGHT * 0.5, radius: BODY_RADIUS }
      : null;
  }

  reached(x: number, y: number, radius: number): boolean {
    return Math.hypot(x - this.x, y - this.y) < radius + BODY_RADIUS;
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    return (
      z < BODY_HEIGHT + radius &&
      Math.hypot(x - this.x, y - this.y) < radius + BODY_RADIUS
    );
  }

  weak(): boolean {
    return this.state === "stagger" || this.state === "stunned";
  }

  anchor(): Point & { z: number } {
    return { x: this.x, y: this.y, z: BODY_HEIGHT + 14 };
  }

  bubble(now: number): string | null {
    if (this.bounced && now - this.bounced.at < BOUNCE_TIME && !this.weak()) {
      return "Ça rebondit sur sa roche : attends qu'il titube !";
    }
    switch (this.state) {
      case "wake":
        return "Le Gardien se réveille…";
      case "windup":
        return "Il va charger : dérape de côté !";
      case "stagger":
      case "stunned":
        return "Sonné ! Objets, ou saute-lui dessus depuis un tremplin !";
      case "slam":
        return now - this.since < SLAM_WINDUP
          ? "Il va frapper le sol : prépare-toi à sauter, ou file loin du cercle !"
          : now - this.since < SLAM_WINDUP + SHOCK_TIME * 0.6
            ? "Onde de choc : saute par-dessus !"
            : null;
      case "throw":
        return "Des rochers : quitte les ombres !";
      default:
        return null;
    }
  }

  radarMarks(): BossRadarMarks {
    const warning =
      this.state === "windup"
        ? this.goal
        : this.state === "slam"
          ? this.shock
          : (this.boulders[0] ?? null);
    return {
      body: { x: this.x, y: this.y },
      warning: warning ? { x: warning.x, y: warning.y } : null,
    };
  }

  /** Ses boîtes : des missiles surtout, des rochers explosifs */
  powers(): readonly { power: PowerId; weight: number }[] | null {
    return null;
  }
}
