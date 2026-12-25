import type { Racer } from "../../models/racer";
import { FUNNEL, GOLF_LEVEL, HOLES, meshZ } from "./golf-layout";

/**
 * UNE PARTIE AU GOLF DES GÉANTS : rouler sur la coupe d'un trou l'inscrit au tableau ;
 * les six, dans l'ordre qu'on veut, donnent la carte complète et sa prime, une fois. Au
 * fond de l'Évier, la coupe recrache le kart en l'air. Pur (ni dessin, ni son).
 */

/** La prime (climb.service.ts la garde, comme les autres trésors) */
export const GOLF_PRIZE = {
  id: "golf-geants",
  name: "La carte de score du géant",
  nameEn: "The giant's scorecard",
  coins: 150,
} as const;

/** À cette distance d'une coupe, la balle y tombe (px) ; son drapeau se lève d'aussi loin */
export const CUP_REACH = 14;
export const FLAG_REACH = 90;
/** Un kart plus haut que ça au-dessus d'elle passe sans la toucher */
const OVER = 5;
/** L'élan de l'Évier (px par pas) */
const SPIT = 2.1;
/** Sa vitesse en sortant : au moins cette part de sa pointe */
export const SPIT_PACE = 0.7;

type Kart = Pick<Racer, "x" | "y" | "h" | "airborne">;

/** Le trou dont le kart touche la coupe (-1 : aucun) */
export function cupAt({ x, y, h, airborne }: Kart): number {
  if (airborne || Math.abs(x - 7760) > 700 || Math.abs(y - 9680) > 640) {
    return -1;
  }
  for (const [k, HOLE] of HOLES.entries()) {
    const [cx, cy] = HOLE.cup;
    if (
      Math.abs(x - cx) < CUP_REACH &&
      Math.hypot(x - cx, y - cy) < CUP_REACH &&
      Math.abs(h - meshZ(x, y)) < OVER
    ) {
      return k;
    }
  }
  return -1;
}

/** L'élan vers le haut que lui donne la coupe de l'Évier (0 : aucun) */
export const spitOf = ({ x, y, h, airborne }: Kart): number =>
  !airborne &&
  h < GOLF_LEVEL - FUNNEL.depth / 2 &&
  Math.hypot(x - FUNNEL.x, y - FUNNEL.y) < FUNNEL.cup
    ? SPIT
    : 0;

export class GolfRound {
  readonly done = HOLES.map(() => false);
  /** Les trous faits */
  count = 0;

  /** Un pas : le trou qui vient de s'inscrire (-1 : rien de neuf) */
  tick(kart: Kart): number {
    const k = cupAt(kart);
    if (k < 0 || this.done[k]) {
      return -1;
    }
    this.done[k] = true;
    this.count++;
    return k;
  }

  get complete(): boolean {
    return this.count === HOLES.length;
  }
}
