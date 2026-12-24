import { GaragePart } from "./catalog";

/**
 * Les véhicules à gagner : à la boutique du garage (`price`, en pièces) ou sur un boss
 * (`boss`). Les règles seulement, pures ; la sauvegarde : vehicle-store.service.ts ;
 * l'achat : vehicle-shop.service.ts.
 *
 * LES PRIX. Ce que rapporte une heure de jeu ordinaire, d'après les récompenses :
 * - une course de l'île : 80 / 40 / 20 / 10 pièces (race-rewards.ts), ~5 min avec le
 *   trajet, un podium une fois sur deux : ~45 pièces, soit ~540 à l'heure ;
 * - un défi : 20 / 40 / 80 pièces au total (MEDAL_COINS), ~3 min avec le trajet et un
 *   second essai, l'argent en moyenne : ~40 pièces, soit ~800 à l'heure (95 défis : de
 *   1 900 pièces tout en bronze à 7 600 tout en or) ;
 * - en plus, une seule fois : les boss (250 à 500), les îlots (50 à 200), les animaux
 *   rares (100 chacun).
 * En mélangeant : ~800 à 1 000 pièces à l'heure. La Kaminari (2 000) se gagne donc en
 * deux à trois heures, la monoplace (3 000) en trois à quatre ; les deux ensemble
 * (5 000) sans avoir à tout finir (plus de 11 000 pièces hors des courses).
 */

/** Où en est un véhicule : à soi, à acheter, trop cher encore, sur un boss */
export type OfferState = "owned" | "buy" | "short" | "boss";

export interface Offer {
  part: GaragePart;
  state: OfferState;
  /** Les pièces qui manquent (« short » ; 0 sinon) */
  missing: number;
}

/** L'offre d'un véhicule avec ces pièces (`locked` : pas encore à soi) */
export function offerOf(
  part: GaragePart,
  locked: boolean,
  coins: number
): Offer {
  if (!locked) {
    return { part, state: "owned", missing: 0 };
  }
  if (part.price === undefined) {
    return { part, state: "boss", missing: 0 };
  }
  const missing = Math.max(0, part.price - coins);
  return { part, state: missing > 0 ? "short" : "buy", missing };
}

/** Les véhicules de la boutique : ceux en vente d'abord, puis ceux des boss */
export function shopParts(parts: readonly GaragePart[]): GaragePart[] {
  return [
    ...parts
      .filter((part) => part.price !== undefined)
      .sort((a, b) => a.price! - b.price!),
    ...parts.filter((part) => part.price === undefined && part.boss),
  ];
}
