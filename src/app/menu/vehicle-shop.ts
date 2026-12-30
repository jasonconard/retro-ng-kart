import { GaragePart } from "./catalog";

/**
 * Les véhicules à gagner : à la boutique du garage (`price`, en pièces), sur un boss
 * (`boss`) ou par un exploit sur l'île (`feat` : un podium, une médaille, les coupes). Les règles seulement, pures ; la sauvegarde : vehicle-store.service.ts ;
 * l'achat : vehicle-shop.service.ts.
 *
 * LES PRIX. Ce que rapporte une heure de jeu ordinaire, d'après les récompenses :
 * - une course de l'île : 80 / 40 / 20 / 10 pièces (race-rewards.ts), ~5 min avec le
 *   trajet, un podium une fois sur deux : ~45 pièces, soit ~540 à l'heure ;
 * - un défi : 20 / 40 / 80 pièces au total (MEDAL_COINS), ~3 min avec le trajet et un
 *   second essai, l'argent en moyenne : ~40 pièces, soit ~800 à l'heure (91 défis : de
 *   1 820 pièces tout en bronze à 7 280 tout en or) ;
 * - une petite quête d'habitant : 40 à 80 pièces (30 quêtes : 1 390 en tout) ;
 * - en plus, une seule fois : les boss (150 à 600, 7 170 en tout), les îlots (50 à 200),
 *   les animaux rares (100 chacun).
 * En mélangeant : ~800 à 1 000 pièces à l'heure.
 *
 * Les VÉHICULES, les gros achats : la Kaminari (2 000) se gagne en deux à trois heures, la
 * Tsubame (2 500) en trois, la monoplace (3 000) en trois à quatre (7 500 ensemble).
 *
 * TOUT LE RESTE va de 150 à 1 500 pièces : dix minutes à deux heures. Aucun ne rend le
 * kart meilleur, seulement différent, donc rien ne presse :
 * - les peintures vendues partout, 150 à 800 (dix, 4 100 ensemble) ;
 * - les pièces, 300 à 600 (six, 2 600) ; les couleurs d'effets, 300 à 1 500 (quatre, 3 100) ;
 * - les tenues, 800 à 1 500 (quatorze, 16 100) : une heure ou deux, pour un pilote aimé ;
 * - les spécialités des zones, 200 à 700 (trente-trois, 13 350), dont une à 400 au plus
 *   chez chaque marchand : le détour vaut le coup dès la première visite.
 * Au total 46 750 pièces, une cinquantaine d'heures : personne n'a à tout acheter. Ce qui
 * ne se gagne qu'une fois (défis en or, boss, quêtes : 16 400) en paie un bon tiers. Trois
 * peintures coûtent moins de 300 pièces, et de prix en prix il n'y a jamais plus de 200
 * pièces à trouver : il y a toujours quelque chose à portée. Vérifié par
 * shop-prices.spec.ts : un prix change, les sommes d'ici aussi.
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

/** Les véhicules que gagne l'or à toutes ces coupes (`bestPlace` : 1, gagnée) */
export function wonByCups(
  parts: readonly GaragePart[],
  cups: readonly string[],
  bestPlace: (cup: string) => number
): GaragePart[] {
  return cups.every((cup) => bestPlace(cup) === 1)
    ? parts.filter(({ feat }) => feat?.cups)
    : [];
}
