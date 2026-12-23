import { Point } from "../../models/point";

/**
 * L'eau de l'arène de Bourbeux (sa phase 4, « le marais déborde »), pure : une nappe à
 * elle, sans toucher à l'eau de l'île. Elle monte (`level`, 0 à 1), se balance en longue
 * houle douce, et se creuse au milieu d'un tourbillon. Le terrain du kart la lit
 * (hub-tunnels.ts `flood`) : le kart prêté amphibie, les objets et les caisses
 * flottent dessus ; bourbeux-view.ts la dessine avec la même formule.
 *
 * Distances en px, temps en ms, hauteurs en px au-dessus du sol de l'arène.
 */

/** Sa hauteur une fois montée */
export const FLOOD_DEPTH = 6;
/** Sa houle : sa hauteur ; ses pentes restent trop douces pour lancer le kart */
export const FLOOD_SWELL = 0.7;
/** Le creux d'un tourbillon, sa largeur */
export const WHIRL_DIP = 4.5;
const WHIRL_WIDTH = 26;

/** Le tourbillon : jusqu'où il attire ; dans son œil, un coup */
export const WHIRL_REACH = 80;
export const WHIRL_EYE = 13;
/** Annoncé tout ce temps avant de tirer, puis ouvert */
export const WHIRL_WARN = 1500;
export const WHIRL_TIME = 5000;
/** Sa force au bord et près de l'œil (px par tick) : moins que le moteur (~1,2) */
export const WHIRL_PULL: readonly [number, number] = [0.2, 0.85];
/** Il fait aussi tourner autour de lui (part de sa force) */
export const WHIRL_SPIN = 0.45;

export interface Whirl extends Point {
  /** Annoncé depuis, ouvert à partir de, jusqu'à */
  from: number;
  opens: number;
  until: number;
}

export class SwampFlood {
  /** 0 : à sec, 1 : montée */
  level = 0;
  whirl: Whirl | null = null;
  /** L'heure de sa houle : son temps à elle, qui s'arrête avec la pause */
  time = 0;
  /** La part d'ouverture du tourbillon (0..1) */
  private open = 0;

  constructor(readonly arena: Point & { radius: number }) {}

  tick(now: number, dt: number) {
    this.time += dt;
    const whirl = this.whirl;
    if (whirl && now >= whirl.until) {
      this.whirl = null;
    }
    this.open = whirl
      ? Math.min(
          1,
          Math.max(0, (now - whirl.opens) / 400),
          Math.max(0, (whirl.until - now) / 400)
        )
      : 0;
  }

  /** De combien le tourbillon est ouvert (0..1) */
  get whirling(): number {
    return this.open;
  }

  /** Sa hauteur au-dessus du sol en (x, y) ; `ahead` : ms après son dernier pas */
  rise(x: number, y: number, ahead = 0): number {
    if (this.level <= 0) {
      return 0;
    }
    const t = (this.time + ahead) / 1000;
    const swell =
      Math.sin(x * 0.055 + t * 1.3) * 0.6 +
      Math.sin(y * 0.048 - x * 0.021 + t * 1.05) * 0.4;
    let high = FLOOD_DEPTH + FLOOD_SWELL * swell;
    if (this.whirl && this.open > 0) {
      const d = Math.hypot(x - this.whirl.x, y - this.whirl.y) / WHIRL_WIDTH;
      high -= WHIRL_DIP * this.open * Math.exp(-d * d);
    }
    return high * this.level;
  }

  /** Un tourbillon annoncé là */
  stir(at: Point, now: number) {
    this.whirl = {
      x: at.x,
      y: at.y,
      from: now,
      opens: now + WHIRL_WARN,
      until: now + WHIRL_WARN + WHIRL_TIME,
    };
  }

  /** Ce que le tourbillon fait à un kart sur l'eau : sa force (px), ou son œil */
  pull(prey: Point, dt: number): { push: Point | null; eye: boolean } {
    const whirl = this.whirl;
    if (!whirl || this.open < 1) {
      return { push: null, eye: false };
    }
    const dx = whirl.x - prey.x;
    const dy = whirl.y - prey.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d >= WHIRL_REACH) {
      return { push: null, eye: false };
    }
    if (d < WHIRL_EYE) {
      return { push: null, eye: true };
    }
    const near = 1 - d / WHIRL_REACH;
    const force =
      (WHIRL_PULL[0] + (WHIRL_PULL[1] - WHIRL_PULL[0]) * near) *
      ((dt * 60) / 1000);
    const ux = dx / d;
    const uy = dy / d;
    return {
      push: {
        x: (ux - uy * WHIRL_SPIN) * force,
        y: (uy + ux * WHIRL_SPIN) * force,
      },
      eye: false,
    };
  }

  shift(waited: number) {
    if (this.whirl) {
      this.whirl.from += waited;
      this.whirl.opens += waited;
      this.whirl.until += waited;
    }
  }
}
