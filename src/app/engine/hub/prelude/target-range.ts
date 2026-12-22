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
 * Le stand de tir du prélude (la 3e leçon, les objets) : une arène des combats
 * (hub-boss.ts) sans boss, deux exercices l'un après l'autre :
 *
 * 1. TIRER : TARGETS cibles plantées au fond de l'arène ; les boîtes ne donnent que
 *    des missiles, chacun file vers la cible debout la plus proche et la couche ;
 * 2. SE PROTÉGER : un canon au fond tire des boulets sur le kart (leur ombre au sol
 *    d'abord) ; les boîtes ne donnent que des boucliers ; un boulet arrêté par le
 *    bouclier compte (PARRIES), un boulet évité ne compte pas, un boulet reçu prend
 *    un cœur.
 *
 * Fini : le permis missile débutant (prelude.service.ts). Pur (target-range.spec.ts) ;
 * dessiné par range-view.ts.
 */

export interface RangeEvents extends BossEvents {
  /** Une cible couchée */
  toppled: boolean;
  /** Un boulet tiré, tombé */
  fired: boolean;
  landed: boolean;
  /** Un boulet arrêté par le bouclier */
  parried: boolean;
}

/** Une cible : où, couchée depuis (ms ; -1 : debout) */
export interface RangeTarget {
  x: number;
  y: number;
  downAt: number;
}

/** Un boulet : où il tombe, quand il a été tiré, quand il tombe */
export interface RangeBall {
  x: number;
  y: number;
  firedAt: number;
  at: number;
}

export const TARGETS = 3;
export const PARRIES = 2;
/** Les cibles : leur rayon, leur hauteur (px) ; à cette part du rayon, en arc */
export const TARGET_RADIUS = 14;
export const TARGET_HEIGHT = 26;
const TARGET_SHARE = 0.62;
const TARGET_ARC = 0.9;
/** Le canon : à cette part du rayon, au fond ; son tir (ms) ; le boulet en l'air (ms) */
const CANNON_SHARE = 0.85;
const FIRE_EVERY = 3400;
export const BALL_FLIGHT = 1500;
export const BALL_RADIUS = 30;
/** Le second exercice commence après (ms) : le temps de lire la bulle */
const SECOND_DELAY = 1800;

export class TargetRange implements BossFoe {
  hp = TARGETS + PARRIES;
  readonly maxHp = TARGETS + PARRIES;
  readonly phases = 2;
  readonly notches = [PARRIES / (TARGETS + PARRIES)] as const;
  readonly targets: RangeTarget[];
  readonly cannon: Point;
  readonly balls: RangeBall[] = [];
  /** Le canon tournera vers le kart (rad : vers (sin, cos)) */
  aim = 0;
  private secondAt = -1;
  private nextFire = 0;
  /** Le boulet qui vient de tomber sur le kart (sa parade possible) */
  private pending: RangeBall | null = null;

  constructor(
    readonly arena: { x: number; y: number; radius: number; direction: number },
    start: number
  ) {
    // (le fond : à l'opposé du départ, qui est en arrière du milieu sur son cap)
    const a = (arena.direction * Math.PI) / 180;
    const fx = Math.sin(a);
    const fy = Math.cos(a);
    this.targets = Array.from({ length: TARGETS }, (_, k) => {
      const t = (k / (TARGETS - 1) - 0.5) * TARGET_ARC;
      const dx = fx * Math.cos(t) - fy * Math.sin(t);
      const dy = fy * Math.cos(t) + fx * Math.sin(t);
      return {
        x: arena.x + dx * arena.radius * TARGET_SHARE,
        y: arena.y + dy * arena.radius * TARGET_SHARE,
        downAt: -1,
      };
    });
    this.cannon = {
      x: arena.x + fx * arena.radius * CANNON_SHARE,
      y: arena.y + fy * arena.radius * CANNON_SHARE,
    };
    this.aim = Math.atan2(-fx, -fy);
    this.nextFire = start;
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  /** Les cibles encore debout */
  get standing(): RangeTarget[] {
    return this.targets.filter((target) => target.downAt < 0);
  }

  tick(now: number, prey: BossPrey): RangeEvents {
    const events: RangeEvents = {
      heavy: false,
      rock: false,
      died: false,
      toppled: false,
      fired: false,
      landed: false,
      parried: false,
    };
    this.pending = null;
    if (this.hp <= 0) {
      return events;
    }
    if (this.phase === 0) {
      return events;
    }
    if (this.secondAt < 0) {
      this.secondAt = now;
      this.nextFire = now + SECOND_DELAY;
    }
    this.aim = Math.atan2(prey.x - this.cannon.x, prey.y - this.cannon.y);
    if (now >= this.nextFire && this.balls.length === 0) {
      this.nextFire = now + FIRE_EVERY;
      // (là où le kart sera, à peu près : sa vitesse sur le vol, à moitié)
      const lead = (BALL_FLIGHT / 1000) * 60 * 0.5;
      this.balls.push({
        x: prey.x + prey.vx * lead,
        y: prey.y + prey.vy * lead,
        firedAt: now,
        at: now + BALL_FLIGHT,
      });
      events.fired = true;
    }
    for (let k = this.balls.length - 1; k >= 0; k--) {
      const ball = this.balls[k];
      if (now >= ball.at) {
        this.balls.splice(k, 1);
        events.landed = true;
        if (
          !prey.airborne &&
          Math.hypot(prey.x - ball.x, prey.y - ball.y) < BALL_RADIUS
        ) {
          events.rock = true;
          this.pending = ball;
        }
      }
    }
    return events;
  }

  /**
   * Le boulet tombé sur le kart n'a pas fait mal (hub-boss.ts : le bouclier l'a
   * arrêté) : une parade
   */
  parried(): boolean {
    if (!this.pending || this.phase !== 1 || this.hp <= 0) {
      return false;
    }
    this.pending = null;
    this.hp = Math.max(0, this.hp - 1);
    return true;
  }

  shift(waited: number) {
    this.nextFire += waited;
    if (this.secondAt >= 0) {
      this.secondAt += waited;
    }
    for (const ball of this.balls) {
      ball.at += waited;
      ball.firedAt += waited;
    }
    for (const target of this.targets) {
      if (target.downAt >= 0) {
        target.downAt += waited;
      }
    }
  }

  /** Un missile (ou un rocher) touche : la cible debout visée couchée */
  struckBy(_kind: "missile" | "rock", now: number): boolean {
    if (this.phase !== 0 || this.hp <= 0) {
      return false;
    }
    const target = this.standing[0];
    if (!target) {
      return false;
    }
    target.downAt = now;
    this.hp = Math.max(0, this.hp - 1);
    return true;
  }

  target(from?: { x: number; y: number }): BossTarget | null {
    if (this.phase !== 0) {
      return null;
    }
    const standing = this.standing;
    if (standing.length === 0) {
      return null;
    }
    // (la plus proche du missile ; celle que struckBy couche : la première debout)
    const first = standing[0];
    void from;
    return {
      x: first.x,
      y: first.y,
      z: TARGET_HEIGHT * 0.6,
      radius: TARGET_RADIUS,
    };
  }

  weakTargets(): BossTarget[] {
    return this.phase === 0
      ? this.standing.map((t) => ({
          x: t.x,
          y: t.y,
          z: TARGET_HEIGHT * 0.6,
          radius: TARGET_RADIUS,
        }))
      : [];
  }

  reached(x: number, y: number, radius: number): boolean {
    const first = this.standing[0];
    return (
      this.phase === 0 &&
      !!first &&
      Math.hypot(x - first.x, y - first.y) < radius + TARGET_RADIUS
    );
  }

  struck(x: number, y: number, z: number, radius: number): boolean {
    return z < TARGET_HEIGHT + radius && this.reached(x, y, radius);
  }

  weak(): boolean {
    return this.phase === 0 && this.standing.length > 0;
  }

  anchor(): Point & { z: number } {
    const first = this.standing[0];
    return this.phase === 0 && first
      ? { x: first.x, y: first.y, z: TARGET_HEIGHT + 16 }
      : { x: this.cannon.x, y: this.cannon.y, z: 40 };
  }

  bubble(now: number): string | null {
    if (this.phase === 0) {
      return "Casse une boîte, lance tes missiles sur les cibles !";
    }
    return this.secondAt >= 0 && now - this.secondAt < SECOND_DELAY + 400
      ? "Bravo ! Maintenant, le canon : garde ton bouclier sous les boulets !"
      : "Un boulet arrive : bouclier levé, reste dans l'ombre !";
  }

  radarMarks(): BossRadarMarks {
    const first = this.standing[0];
    const ball = this.balls[0];
    return {
      body:
        this.phase === 0 && first ? { x: first.x, y: first.y } : this.cannon,
      warning: ball ? { x: ball.x, y: ball.y } : null,
    };
  }

  /** Ses boîtes : des missiles pour tirer, des boucliers pour se protéger */
  powers(): readonly { power: PowerId; weight: number }[] {
    return this.phase === 0
      ? [{ power: "missile", weight: 1 }]
      : [{ power: "shield", weight: 1 }];
  }
}
