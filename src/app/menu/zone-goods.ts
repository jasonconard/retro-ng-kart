import type { CarnetRegionId } from "../engine/hub/carnet/carnet-catalog";
import type { ShopZone } from "../engine/hub/village/zone-merchants";
import type { Cosmetic } from "../engine/hub/challenges/challenge-catalog";
import { GaragePart, KART_GADGETS } from "./catalog";
import { PAINTS, Paint } from "./paints";

/**
 * Les SPÉCIALITÉS des zones : deux ou trois choses par zone, vendues seulement par son
 * marchand (engine/hub/village/zone-merchants.ts). Une peinture (`zone` dans paints.ts),
 * une couleur d'effets (ci-dessous) et, dans six zones, un petit accessoire connu dans
 * une autre teinte (`zone` et `tint` dans catalog.ts : les écarts de l'original, rien de
 * plus). Achetées, elles se retrouvent partout avec les autres, au garage et en rayon.
 */

/** Une couleur de plus pour les flammes, les néons et les traînées */
export interface ZoneColor extends Cosmetic {
  zone: CarnetRegionId;
}

function tone(
  zone: CarnetRegionId,
  name: string,
  nameEn: string,
  color: string,
  price: number
): ZoneColor {
  return { id: `effets-${zone}`, zone, name, nameEn, color, price };
}

export const ZONE_COLORS: readonly ZoneColor[] = [
  tone("ville", "Ultraviolet", "Ultraviolet", "#5a2bff", 500),
  tone("campagne", "Blé mûr", "Ripe wheat", "#d9a441", 200),
  tone("sakura", "Pétale", "Petal", "#ffb7d5", 300),
  tone("bambou", "Jade", "Jade", "#12a878", 350),
  tone("nord", "Sapin", "Pine", "#2b7a3f", 250),
  tone("toundra", "Aurore", "Aurora", "#5cffd0", 400),
  tone("montagne", "Glacier", "Glacier", "#a8d8ff", 400),
  tone("volcan", "Braise", "Ember", "#ff3300", 500),
  tone("basalte", "Améthyste", "Amethyst", "#b03cff", 350),
  tone("gres", "Grès rouge", "Red sandstone", "#b5532e", 300),
  tone("desert", "Oasis", "Oasis", "#0fb5c8", 400),
  tone("sud", "Feu follet", "Will-o'-the-wisp", "#d4ffa8", 450),
  tone("cote", "Corail", "Coral", "#ff8a73", 350),
];

export interface ZoneGoods {
  paints: readonly Paint[];
  colors: readonly ZoneColor[];
  gadgets: readonly GaragePart[];
}

/** Ce que vend le marchand d'une zone, et lui seul */
export function zoneGoods(zone: ShopZone): ZoneGoods {
  const here = (one: { zone?: ShopZone }) => one.zone === zone;
  return {
    paints: PAINTS.filter(here),
    colors: ZONE_COLORS.filter(here),
    gadgets: KART_GADGETS.filter(here),
  };
}
