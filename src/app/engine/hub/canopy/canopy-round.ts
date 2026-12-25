import type { Racer } from "../../models/racer";
import { BELLS, CANOPY, SLIDE, nearest } from "./canopy-layout";

/**
 * LE GRAND CARILLON de Hautebranche : sept cloches pendues au-dessus des passerelles. Passer
 * dessous en fait sonner une, qui s'allume ; les sept avant que la première se taise, dans
 * l'ordre qu'on veut, donnent la prime, une fois. Et le toboggan, qui entraîne le kart vers le
 * bas. Pur (ni dessin, ni son).
 */

/** La prime (climb.service.ts la garde, comme les autres trésors) */
export const CHIME_PRIZE = {
  id: "perche-carillon",
  name: "La cloche d'or du Grand Hibou",
  nameEn: "The Great Owl's golden bell",
  coins: 150,
} as const;

/** Le temps qu'elles sonnent (pas de 1/60 s) */
export const CHIME_TIME = 90 * 60;
const TALL = 14;

type Kart = Pick<Racer, "x" | "y" | "h">;

/** La cloche au-dessus du kart (-1 : aucune) */
export function bellAt({ x, y, h }: Kart): number {
  for (const [k, one] of BELLS.entries()) {
    if (
      Math.abs(h - one.z) < TALL &&
      Math.hypot(x - one.x, y - one.y) < one.half + 6
    ) {
      return k;
    }
  }
  return -1;
}

export type ChimeEvent = "sonne" | "gagne" | "perdu" | null;

export class CanopyRound {
  readonly done = BELLS.map(() => false);
  count = 0;
  /** Les pas qui restent avant qu'elles se taisent (0 : rien ne sonne) */
  left = 0;
  /** La dernière qui a sonné (la vue la balance) */
  last = -1;

  /** Un pas */
  tick(kart: Kart): ChimeEvent {
    if (this.left > 0 && --this.left === 0) {
      this.done.fill(false);
      this.count = 0;
      return "perdu";
    }
    const k = bellAt(kart);
    if (k < 0 || this.done[k]) {
      return null;
    }
    if (this.complete) {
      return null;
    }
    this.done[k] = true;
    this.last = k;
    this.count++;
    if (this.count === 1) {
      this.left = CHIME_TIME;
    }
    if (this.complete) {
      // (elles restent allumées : c'est gagné)
      this.left = 0;
      return "gagne";
    }
    return "sonne";
  }

  get complete(): boolean {
    return this.count === BELLS.length;
  }

  get seconds(): number {
    return Math.ceil(this.left / 60);
  }
}

/** Le toboggan entraîne jusqu'à tant de fois la vitesse de pointe, d'autant par pas */
export const SLIDE_PACE = 1.22;
export const SLIDE_PULL = 0.035;

/** Le kart descend-il le toboggan ? (remonté, ou à l'arrêt, il est laissé tranquille) */
export function slides(
  racer: Pick<Racer, "x" | "y" | "h" | "prevX" | "prevY" | "airborne">
): boolean {
  if (racer.airborne || Math.abs(racer.x - CANOPY.x - 490) > 200) {
    return false;
  }
  const { line, half } = SLIDE;
  const { away, z, k } = nearest(line, racer.x, racer.y);
  if (away > half || Math.abs(z - racer.h) > 5 || k < 3) {
    return false;
  }
  const [a, b] = [line[k], line[k + 1]];
  const down =
    (racer.x - racer.prevX) * (b[0] - a[0]) +
    (racer.y - racer.prevY) * (b[1] - a[1]);
  return down > 0.2;
}
