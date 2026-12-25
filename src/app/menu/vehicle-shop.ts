import { GaragePart } from "./catalog";

/**
 * Les véhicules à gagner : à la boutique du garage (`price`, en pièces), sur un boss
 * (`boss`) ou par un exploit sur l'île (`feat` : un podium, une médaille). Les règles seulement, pures ; la sauvegarde : vehicle-store.service.ts ;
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
 * deux à trois heures, la Tsubame (2 500) en trois, la monoplace (3 000) en trois à
 * quatre ; les trois ensemble (7 500) sans avoir à tout finir (plus de 11 000 pièces
 * hors des courses).
 */

/** Où en est un véhicule : à soi, à acheter, trop cher encore, sur un boss, un exploit */
export type OfferState = "owned" | "buy" | "short" | "boss" | "feat";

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
    return { part, state: part.feat ? "feat" : "boss", missing: 0 };
  }
  const missing = Math.max(0, part.price - coins);
  return { part, state: missing > 0 ? "short" : "buy", missing };
}

/** Les véhicules de la boutique : ceux en vente, ceux des boss, ceux des exploits */
export function shopParts(parts: readonly GaragePart[]): GaragePart[] {
  return [
    ...parts
      .filter((part) => part.price !== undefined)
      .sort((a, b) => a.price! - b.price!),
    ...parts.filter((part) => part.price === undefined && part.boss),
    ...parts.filter((part) => part.price === undefined && part.feat),
  ];
}

/** Le véhicule que gagne cette place dans cette course de l'île (aucun : vide) */
export function wonByRace(
  parts: readonly GaragePart[],
  course: string,
  position: number
): GaragePart[] {
  return parts.filter(({ feat }) => {
    const race = feat?.race;
    return race?.id === course && position >= 1 && position <= race.place;
  });
}

/** Les véhicules que gagnent ces médailles (0 à 3 par défi) */
export function wonByMedals(
  parts: readonly GaragePart[],
  medals: Readonly<Record<string, number>>
): GaragePart[] {
  return parts.filter(({ feat }) => {
    const challenge = feat?.challenge;
    return !!challenge && (medals[challenge.id] ?? 0) >= challenge.medal;
  });
}
