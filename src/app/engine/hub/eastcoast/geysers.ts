import type { Racer } from "../../models/racer";
import { heardAt } from "../animal-sounds";
import { GEYSERS } from "./black-layout";

/**
 * Les geysers de la Côte noire : chacun bouillonne (on le voit venir), jaillit, se rendort. Le
 * kart posé sur sa bouche quand il jaillit est lancé en l'air, droit devant lui, toujours à la
 * même allure : du premier, tourné vers l'Orgue, on retombe dessus. Pur : ni dessin, ni son.
 * Temps en pas de 1/60 s.
 */

/** Un tour complet ; il bouillonne, puis il jaillit (à la fin du tour) */
export const GEYSER_EVERY = 330;
export const GEYSER_WARN = 90;
export const GEYSER_BURST = 80;
/** À cette distance de sa bouche, il emporte le kart (px) */
export const GEYSER_REACH = 15;
/** Son élan et l'allure du kart en l'air (px par pas), les mêmes pour tous les karts */
export const GEYSER_RISE = 1.62;
export const GEYSER_PACE = 1.17;
const OVER = 4;
/** On l'entend d'aussi loin (px) */
export const GEYSER_HEARD = 300;

export class Geysers {
  /** La part de volume de ce que `begins` vient de rendre */
  share = 0;
  private ticks = 0;

  tick() {
    this.ticks++;
  }

  private at(k: number): number {
    return (this.ticks + k * 117) % GEYSER_EVERY;
  }

  /** Ce qu'il montre : 0 endormi, 0..1 il bouillonne de plus en plus */
  warning(k: number): number {
    const t = this.at(k) - (GEYSER_EVERY - GEYSER_BURST - GEYSER_WARN);
    return t < 0 || t >= GEYSER_WARN ? 0 : t / GEYSER_WARN;
  }

  /** Sa colonne d'eau : 0 rien, 1 toute sa hauteur */
  burst(k: number): number {
    const t = this.at(k) - (GEYSER_EVERY - GEYSER_BURST);
    return t < 0 ? 0 : Math.min(1, t / 10, (GEYSER_BURST - t) / 26);
  }

  /**
   * Ce qu'un geyser proche de (x, y) commence à faire à ce pas (null : rien) : il
   * bouillonne, il jaillit ; sa part de volume : `share`
   */
  begins(x: number, y: number): "bout" | "jet" | null {
    for (const [k, one] of GEYSERS.entries()) {
      const at = this.at(k);
      const jet = at === GEYSER_EVERY - GEYSER_BURST;
      if (!jet && at !== GEYSER_EVERY - GEYSER_BURST - GEYSER_WARN) {
        continue;
      }
      this.share = heardAt(Math.hypot(x - one.x, y - one.y), GEYSER_HEARD);
      if (this.share > 0.02) {
        return jet ? "jet" : "bout";
      }
    }
    return null;
  }

  /** Celui qui emporte le kart à ce pas (-1 : aucun) */
  under({
    x,
    y,
    h,
    airborne,
  }: Pick<Racer, "x" | "y" | "h" | "airborne">): number {
    if (airborne) {
      return -1;
    }
    for (const [k, one] of GEYSERS.entries()) {
      if (
        Math.abs(x - one.x) < GEYSER_REACH &&
        Math.hypot(x - one.x, y - one.y) < GEYSER_REACH &&
        Math.abs(h - one.level) < OVER &&
        this.burst(k) > 0.5
      ) {
        return k;
      }
    }
    return -1;
  }
}
