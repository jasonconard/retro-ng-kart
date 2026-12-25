import type { Racer } from "../../models/racer";
import { PARCELS } from "./cargo-layout";

/**
 * LES COLIS DU PÉLICAN : six caisses d'oreillers tombées autour de l'épave. Rouler dessous (ou
 * sauter dedans, pour celle du bout de l'aile) les ouvre ; les six, dans l'ordre qu'on veut,
 * donnent la prime, une fois. Le temps de la partie. Pur (ni dessin, ni son).
 */

/** La prime (climb.service.ts la garde, comme les autres trésors) */
export const CARGO_PRIZE = {
  id: "cargo-colis",
  name: "L'oreiller d'or de la commandante",
  nameEn: "The Captain's golden pillow",
  coins: 150,
} as const;

/** À cette distance d'un colis (px, à plat), et d'autant plus haut ou plus bas */
export const PARCEL_REACH = 15;
const TALL = 13;

type Kart = Pick<Racer, "x" | "y" | "h">;

/** Le colis que touche le kart (-1 : aucun) */
export function parcelAt({ x, y, h }: Kart): number {
  for (const [k, one] of PARCELS.entries()) {
    if (
      Math.abs(x - one.x) < PARCEL_REACH &&
      Math.hypot(x - one.x, y - one.y) < PARCEL_REACH &&
      Math.abs(h - one.ground - one.up) < TALL
    ) {
      return k;
    }
  }
  return -1;
}

export class CargoRound {
  readonly done = PARCELS.map(() => false);
  /** Les colis retrouvés */
  count = 0;

  /** Un pas : le colis qui vient de s'ouvrir (-1 : rien de neuf) */
  tick(kart: Kart): number {
    const k = parcelAt(kart);
    if (k < 0 || this.done[k]) {
      return -1;
    }
    this.done[k] = true;
    this.count++;
    return k;
  }

  get complete(): boolean {
    return this.count === PARCELS.length;
  }
}
