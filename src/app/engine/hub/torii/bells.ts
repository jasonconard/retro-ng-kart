import type { Bell } from "./torii-layout";

/**
 * Les sept cloches de l'allée : le kart passe dessous (ou contre le gong), elle sonne et
 * reste allumée. Les sept, dans n'importe quel ordre : le carillon ; puis elles s'éteignent
 * et l'on peut recommencer. Pur, rien d'alloué par pas.
 */

/** Le carillon dure (s), puis les cloches s'éteignent */
export const CHIME = 9;
/** Elle ne resonne que si le kart s'est éloigné d'autant de plus (px) */
const AGAIN = 14;
/** Un kart qui passe plus haut que ça au-dessus de son sol ne la touche pas (px) */
const OVER = 8;
/** Son balancement : son ampleur (rad), son amorti, son allure (rad par s) */
const SWING = 0.7;
const CALM = 0.55;
const SWAY = 5.2;

export type Rung = { bell: number; count: number; all: boolean };

export class Bells {
  readonly lit: boolean[];
  /** Depuis combien de temps chacune a sonné (s ; Infinity : jamais) */
  readonly since: number[];
  /** Ce qu'il reste du carillon (s) */
  chime = 0;
  private readonly near: boolean[];
  private readonly news: Rung = { bell: -1, count: 0, all: false };

  constructor(readonly bells: readonly Bell[]) {
    this.lit = bells.map(() => false);
    this.near = bells.map(() => false);
    this.since = bells.map(() => Infinity);
  }

  get count(): number {
    let count = 0;
    for (const lit of this.lit) {
      count += lit ? 1 : 0;
    }
    return count;
  }

  reset() {
    this.lit.fill(false);
    this.near.fill(false);
    this.since.fill(Infinity);
    this.chime = 0;
  }

  /** Un pas de `dt` s ; ce qui vient de sonner (null : rien) */
  tick(dt: number, kart: { x: number; y: number; h: number }): Rung | null {
    if (this.chime > 0) {
      this.chime = Math.max(0, this.chime - dt);
      if (this.chime === 0) {
        this.lit.fill(false);
      }
    }
    let rung: Rung | null = null;
    for (let k = 0; k < this.bells.length; k++) {
      this.since[k] += dt;
      const { x, y, z, up, reach } = this.bells[k];
      const away = Math.hypot(kart.x - x, kart.y - y);
      const over = kart.h - z;
      if (away < reach && over > -OVER && over < up + OVER) {
        if (!this.near[k]) {
          this.near[k] = true;
          this.since[k] = 0;
          const fresh = !this.lit[k] && this.chime === 0;
          if (fresh) {
            this.lit[k] = true;
          }
          rung = this.news;
          rung.bell = k;
          rung.count = this.count;
          rung.all = fresh && rung.count === this.bells.length;
          if (rung.all) {
            this.chime = CHIME;
          }
        }
      } else if (away > reach + AGAIN) {
        this.near[k] = false;
      }
    }
    return rung;
  }

  /** Son balancement (rad) ; au carillon, elles se balancent toutes */
  swing(k: number): number {
    const t = this.since[k];
    const own = t < 12 ? SWING * Math.exp(-t * CALM) * Math.sin(t * SWAY) : 0;
    return this.chime > 0
      ? own + 0.4 * Math.sin((CHIME - this.chime) * SWAY + k)
      : own;
  }
}
