import type { StatDeltas } from "./catalog";
import type { LookChange } from "./menu-state.service";

/**
 * Ce que montre le garage : une vignette par article, à soi ou pas encore, et ce qu'il
 * change sur le kart. Pur : les listes, l'achat et le choix sont dans
 * garage-stock.service.ts.
 */

/** Les listes du garage : une par catégorie, ou par second choix (Peinture, Effets) */
export type GarageList =
  | "pilot"
  | "outfit"
  | "vehicle"
  | "paint"
  | "sticker"
  | "tyres"
  | "gadget"
  | "flame"
  | "neon"
  | "trail";

/** Le genre d'un article ; « color » : une couleur chez un marchand, pour tous les effets */
export type GarageKind = GarageList | "color";

/** Le bandeau, dans l'ordre */
export type GarageCategory =
  "pilot" | "outfit" | "vehicle" | "paint" | "tyres" | "gadget" | "effects";

export const GARAGE_CATEGORIES: readonly {
  id: GarageCategory;
  icon: string;
  /** Ses listes : plusieurs, un second choix au-dessus des vignettes */
  lists: readonly GarageList[];
}[] = [
  { id: "pilot", icon: "user-round", lists: ["pilot"] },
  { id: "outfit", icon: "shirt", lists: ["outfit"] },
  { id: "vehicle", icon: "car", lists: ["vehicle"] },
  { id: "paint", icon: "paint-roller", lists: ["paint", "sticker"] },
  { id: "tyres", icon: "circle-dot", lists: ["tyres"] },
  { id: "gadget", icon: "wind", lists: ["gadget"] },
  { id: "effects", icon: "sparkles", lists: ["flame", "neon", "trail"] },
];

export function categoryOf(kind: GarageKind): GarageCategory {
  return (
    GARAGE_CATEGORIES.find(({ lists }) => lists.includes(kind as GarageList))
      ?.id ?? "effects"
  );
}

/** À soi ; en vente (à portée, ou des pièces manquent) ; à gagner */
export type GarageItemState = "owned" | "buy" | "short" | "locked";

export interface GarageItem {
  id: string;
  kind: GarageKind;
  /** (vide pour un article secret) */
  name: string;
  description: string;
  image: string | null;
  icon: string;
  /** Une couleur d'effets : sa pastille */
  color: string | null;
  deltas: StatDeltas;
  state: GarageItemState;
  price: number;
  /** Les pièces qui manquent (« short » ; 0 sinon) */
  missing: number;
  /** Sur le kart en ce moment */
  worn: boolean;
  /** Une surprise : ni son nom ni son allure, un simple indice */
  secret: boolean;
  /** Où l'avoir, ou son indice (vide : à soi) */
  how: string;
  /** Ce qu'il change au kart montré */
  change: LookChange;
  /** Il se monte devant (un pare-choc) : la caméra passe de ce côté */
  front?: boolean;
}

/** Un article en vente : à soi, à portée, ou des pièces manquent */
export function priced(
  price: number,
  owned: boolean,
  coins: number
): Pick<GarageItem, "state" | "missing" | "price"> {
  const missing = owned ? 0 : Math.max(0, price - coins);
  return {
    price,
    missing,
    state: owned ? "owned" : missing > 0 ? "short" : "buy",
  };
}

/** Ce qu'on a, puis ce qui se trouve quelque part, puis les surprises */
export function sorted(items: readonly GarageItem[]): GarageItem[] {
  const rank = ({ state, secret }: GarageItem) =>
    state === "owned" ? 0 : secret ? 2 : 1;
  return [...items].sort((a, b) => rank(a) - rank(b));
}
