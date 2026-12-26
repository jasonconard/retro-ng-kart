import type { Language } from "../shared/services/settings.service";
import { GaragePart, STATS, StatKey } from "./catalog";
import { PARTS_EN } from "./catalog-en";
import type { Outfit } from "./outfits";
import type { OfferState } from "./vehicle-shop";

/**
 * Les articles de la boutique, tous rayons confondus : ce qu'une ligne ou une vignette en
 * montre. Pur : les achats et les choix sont dans shop-aisles.service.ts.
 */

/** Les rayons, dans l'ordre des onglets */
/** (« zone » : les spécialités du marchand chez qui l'on est, d'abord) */
export type AisleId =
  "zone" | "vehicles" | "outfits" | "paints" | "parts" | "effects";

export type ItemKind =
  "vehicle" | "outfit" | "paint" | "tyres" | "gadget" | "color";

/**
 * En plus d'une offre de véhicule : une tenue dont le pilote reste à gagner, une peinture
 * qui se gagne sans se vendre
 */
export type ItemState = OfferState | "pilot" | "prize";

export interface StatChip {
  key: StatKey;
  delta: number;
}

export interface ShopItem {
  id: string;
  kind: ItemKind;
  name: string;
  /** Au-dessus de son nom (le pilote d'une tenue) */
  over: string;
  description: string;
  chips: readonly StatChip[];
  icon: string;
  /** Son image (une tenue : son portrait ; une peinture : son motif), sinon son icône */
  image: string | null;
  /** Une couleur d'effets : sa pastille */
  color: string | null;
  state: ItemState;
  price: number;
  /** Les pièces qui manquent (« short » ; 0 sinon) */
  missing: number;
  /** Pris, ou porté */
  taken: boolean;
  /** Ce qui le bloque : le nom du boss, ou l'exploit ; puis où aller */
  lock: string;
  way: string;
}

/** Un article en vente : à soi, à portée, ou des pièces manquent */
export function priced(
  price: number,
  owned: boolean,
  coins: number
): Pick<ShopItem, "state" | "missing" | "price"> {
  const missing = owned ? 0 : Math.max(0, price - coins);
  return {
    price,
    missing,
    state: owned ? "owned" : missing > 0 ? "short" : "buy",
  };
}

/** Le nom et le texte d'une pièce du garage dans la langue du jeu, ses écarts */
export function partText(
  part: GaragePart,
  language: Language
): Pick<ShopItem, "name" | "description" | "chips"> {
  const en = language === "en" ? PARTS_EN[part.id] : undefined;
  return {
    name: en?.name ?? part.name,
    description: en?.description ?? part.description,
    chips: STATS.filter(({ key }) => part.deltas[key]).map(({ key }) => ({
      key,
      delta: part.deltas[key]!,
    })),
  };
}

/** Le nom et le texte d'une tenue ou d'une peinture dans la langue du jeu */
export function styleText(
  outfit: Pick<Outfit, "name" | "nameEn" | "description" | "descriptionEn">,
  language: Language
): Pick<ShopItem, "name" | "description"> {
  return language === "en"
    ? { name: outfit.nameEn, description: outfit.descriptionEn }
    : { name: outfit.name, description: outfit.description };
}

/**
 * La première chose à montrer d'un rayon : ce qu'on a pris ou porté, sinon la première à
 * portée, sinon la première en vente
 */
export function firstShown(items: readonly ShopItem[]): string | undefined {
  return (
    items.find((item) => item.taken) ??
    items.find((item) => item.state === "buy") ??
    items.find((item) => item.state === "short") ??
    items[0]
  )?.id;
}
