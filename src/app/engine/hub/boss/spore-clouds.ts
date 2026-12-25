import type { Point } from "../../models/point";
import type { BossPrey } from "./boss-foe";

/**
 * Les nuages de spores du Roi champignon : un cercle s'annonce au sol, puis le nuage
 * gonfle et reste un moment. On le traverse sans mal si on n'y traîne pas : le coup ne
 * tombe qu'après `GRACE` ms dedans d'affilée. On passe toujours entre deux nuages, et on
 * les survole. Pur (roi-champignon.spec.ts).
 */

/** L'annonce ; il reste ; il se dissipe (ms) */
export const SPORE_WARN = 1150;
export const SPORE_STAY = 3000;
export const SPORE_RADIUS = 25;
/** Dedans d'affilée si longtemps (ms) : un coup */
export const SPORE_GRACE = 330;
/** Plus haut que ça (px), le kart passe au-dessus */
export const SPORE_TOP = 15;
/** L'écart gardé entre deux nuages (px, de bord à bord) */
export const SPORE_GAP = 18;
export const SPORES_MAX = 10;

export interface SporeCloud extends Point {
  r: number;
  /** Il s'annonce depuis `from`, il est là de `at` à `until` */
  from: number;
  at: number;
  until: number;
}

export class SporeClouds {
  readonly list: SporeCloud[] = [];
  private within = 0;

  add(
    spot: Point,
    now: number,
    r = SPORE_RADIUS,
    warn = SPORE_WARN,
    stay = SPORE_STAY
  ) {
    this.list.push({
      x: spot.x,
      y: spot.y,
      r,
      from: now,
      at: now + warn,
      until: now + warn + stay,
    });
    if (this.list.length > SPORES_MAX) {
      this.list.shift();
    }
  }

  /** (x, y) est à moins de `past` px d'un nuage, annoncé ou non */
  covers(x: number, y: number, past = 0): boolean {
    return this.list.some(
      (one) => Math.hypot(x - one.x, y - one.y) < one.r + past
    );
  }

  clear() {
    this.list.length = 0;
    this.within = 0;
  }

  shift(waited: number) {
    for (const one of this.list) {
      one.from += waited;
      one.at += waited;
      one.until += waited;
    }
  }

  /** Un pas : vrai, le kart y a trop traîné ; `top` : passé cette hauteur, au-dessus */
  tick(now: number, dt: number, prey: BossPrey, top = SPORE_TOP): boolean {
    for (let k = this.list.length - 1; k >= 0; k--) {
      if (now >= this.list[k].until) {
        this.list.splice(k, 1);
      }
    }
    const over = prey.airborne && (prey.z ?? Infinity) > top;
    const inside =
      !over &&
      this.list.some(
        (one) =>
          now >= one.at && Math.hypot(prey.x - one.x, prey.y - one.y) < one.r
      );
    this.within = inside ? this.within + dt : 0;
    if (this.within < SPORE_GRACE) {
      return false;
    }
    this.within = 0;
    return true;
  }
}
