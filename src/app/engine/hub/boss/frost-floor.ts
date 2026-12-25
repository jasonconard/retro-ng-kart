import type { Point } from "../../models/point";

/**
 * Le verglas du Colosse de givre (colosse.ts) : des plaques rondes qui prennent sur le
 * sol de l'arène, annoncées (un givre qui gagne), puis fondent. Jamais tout le sol : au
 * plus FROST_SHARE de sa surface, et toujours un passage sec d'au moins FROST_GAP px entre
 * deux grandes plaques. Pur (frost-floor.spec.ts) ; dessiné par colosse-view.ts.
 */

/** Autant de plaques à la fois, au plus (le dessin en a autant de prêtes) */
export const FROST_MAX = 26;
/** La part du sol qu'elles prennent, au plus */
export const FROST_SHARE = 0.36;
/** Le passage sec entre deux plaques (px) */
export const FROST_GAP = 26;

export interface Frost extends Point {
  r: number;
  /** Annoncée, prise, fondue (ms) */
  from: number;
  at: number;
  until: number;
}

export class FrostFloor {
  readonly list: Frost[] = [];

  constructor(private readonly arena: Point & { radius: number }) {}

  /** La part du sol prise ou annoncée (0..1) */
  get share(): number {
    let sum = 0;
    for (const { r } of this.list) {
      sum += r * r;
    }
    return sum / this.arena.radius ** 2;
  }

  /** Une plaque de `r` px tient là : loin des autres, dans l'arène, la part gardée */
  fits(x: number, y: number, r: number, gap = FROST_GAP): boolean {
    return (
      this.list.length < FROST_MAX &&
      this.share + (r / this.arena.radius) ** 2 <= FROST_SHARE &&
      Math.hypot(x - this.arena.x, y - this.arena.y) + r <=
        this.arena.radius - 8 &&
      this.list.every(
        (one) => Math.hypot(one.x - x, one.y - y) >= one.r + r + gap
      )
    );
  }

  /** Une plaque de plus, si elle tient */
  add(
    at: Point,
    r: number,
    now: number,
    warn: number,
    stay: number,
    gap?: number
  ): boolean {
    if (!this.fits(at.x, at.y, r, gap)) {
      return false;
    }
    const taken = now + warn;
    this.list.push({
      x: at.x,
      y: at.y,
      r,
      from: now,
      at: taken,
      until: taken + stay,
    });
    return true;
  }

  /** Sur la glace prise */
  icy(x: number, y: number, now: number): boolean {
    for (const one of this.list) {
      if (
        now >= one.at &&
        now < one.until &&
        (x - one.x) ** 2 + (y - one.y) ** 2 < one.r ** 2
      ) {
        return true;
      }
    }
    return false;
  }

  tick(now: number) {
    for (let k = this.list.length - 1; k >= 0; k--) {
      if (now >= this.list[k].until) {
        this.list.splice(k, 1);
      }
    }
  }

  /** Toutes fondent d'ici `time` ms */
  melt(now: number, time: number) {
    for (const one of this.list) {
      one.until = Math.min(one.until, Math.max(one.at, now) + time);
    }
  }

  shift(waited: number) {
    for (const one of this.list) {
      one.from += waited;
      one.at += waited;
      one.until += waited;
    }
  }
}
