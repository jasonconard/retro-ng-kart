import type { Racer } from "../../models/racer";
import { LEVEL, STARS, STAR_R } from "./orrery-layout";

/**
 * LA GRANDE CASSEROLE : sept étoiles au sol. Rouler sur la première (le bout du manche) lance
 * la ronde ; les suivantes s'allument l'une après l'autre, dans l'ordre, celle qui attend se
 * voit de loin. Les sept avant que la première s'éteigne : une prime, une fois. Rouler sur une
 * autre ne fait rien (ni piège, ni remise à zéro). Pur (ni dessin, ni son).
 */

/** La prime (climb.service.ts la garde, comme les autres trésors) */
export const STAR_PRIZE = {
  id: "planetaire-etoiles",
  name: "L'étoile de poche de Céleste",
  nameEn: "Céleste's pocket star",
  coins: 150,
} as const;

/** Le temps pour les sept (pas de 1/60 s) ; ce qu'elles restent allumées une fois faites */
export const STAR_TIME = 45 * 60;
export const STAR_REST = 20 * 60;

type Kart = Pick<Racer, "x" | "y" | "h">;
export type StarEvent = "etoile" | "gagne" | "perdu" | null;

export class StarRound {
  /** Les étoiles allumées, de la première à celle-là */
  count = 0;
  private left = 0;

  /** Un pas */
  tick(kart: Kart): StarEvent {
    if (this.left > 0 && --this.left === 0) {
      const { whole } = this;
      this.count = 0;
      return whole ? null : "perdu";
    }
    if (this.whole) {
      return null;
    }
    const [x, y] = STARS[this.count];
    if (
      kart.h > LEVEL + 12 ||
      Math.hypot(kart.x - x, kart.y - y) > STAR_R + 7
    ) {
      return null;
    }
    this.count++;
    if (this.whole) {
      this.left = STAR_REST;
      return "gagne";
    }
    if (this.count === 1) {
      this.left = STAR_TIME;
    }
    return "etoile";
  }

  get whole(): boolean {
    return this.count === STARS.length;
  }

  /** Celle qui attend (-1 : toutes allumées) */
  get next(): number {
    return this.whole ? -1 : this.count;
  }

  get seconds(): number {
    return Math.ceil(this.left / 60);
  }
}
