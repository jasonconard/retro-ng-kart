import type { Racer } from "../../models/racer";
import { nearest } from "../canopy/canopy-layout";
import { BEACH, BLADE, HANDLE, LEVEL, LIP, TOP, TOWEL } from "./beach-layout";

/**
 * LE SAUT DE LA PELLE : descendre le manche depuis le chemin de ronde, sauter au bout de la
 * lame et se poser sur le soleil de la serviette. Pas de temps : la bonne allure. L'écran dit
 * si c'était trop court ou trop long. Pur (ni dessin, ni son).
 */

/** La prime (climb.service.ts la garde, comme les autres trésors) */
export const TOWEL_PRIZE = {
  id: "plage-serviette",
  name: "La crème solaire en or",
  nameEn: "The golden sun cream",
  coins: 150,
} as const;

type Kart = Pick<Racer, "x" | "y" | "h" | "airborne">;

export type LeapEvent =
  "part" | "gagne" | "serviette" | "court" | "loin" | "rate" | null;
/** Ce que l'écran en dit (i18n, areas/fr-hud.ts) */
export const LEAP_TOLD = {
  part: "hud.beach.start",
  gagne: "hud.beach.won",
  serviette: "hud.beach.towel",
  court: "hud.beach.short",
  loin: "hud.beach.long",
  rate: "hud.beach.missed",
} as const;

/** Sur la pelle, roues au-dessus d'elle ? */
export function onShovel({ x, y, h }: Pick<Kart, "x" | "y" | "h">): boolean {
  if (Math.abs(y - TOWEL.y) > 30 || x < BEACH.x + 30 || x > LIP[0] + 2) {
    return false;
  }
  return [HANDLE, BLADE].some(({ line, half }) => {
    const { away, z } = nearest(line, x, y);
    return away < half + 4 && Math.abs(z - h) < 14;
  });
}

/** Où il s'est posé */
export function landed(x: number, y: number): Exclude<LeapEvent, null> {
  const [dx, dy] = [x - TOWEL.x, y - TOWEL.y];
  if (Math.hypot(dx, dy) < TOWEL.sun) {
    return "gagne";
  }
  if (Math.abs(dx) < TOWEL.along && Math.abs(dy) < TOWEL.across) {
    return "serviette";
  }
  return Math.abs(dy) > TOWEL.across ? "rate" : dx < 0 ? "court" : "loin";
}

export class ShovelLeap {
  /** 0 : rien, 1 : il descend la pelle, 2 : en l'air */
  stage: 0 | 1 | 2 = 0;
  /** Réussi il y a tant de pas (la vue allume la serviette) */
  shine = 0;

  tick(kart: Kart): LeapEvent {
    this.shine = Math.max(0, this.shine - 1);
    const on = onShovel(kart);
    if (this.stage === 0) {
      if (on && kart.h > TOP - 12 && kart.h < TOP - 3) {
        this.stage = 1;
        return "part";
      }
      return null;
    }
    if (this.stage === 1) {
      if (kart.airborne && kart.x > LIP[0] - 8 && kart.h > LEVEL + 9) {
        this.stage = 2;
      } else if (!on) {
        // (sorti par le côté, ou remonté sur le chemin de ronde)
        this.stage = 0;
      }
      return null;
    }
    if (kart.airborne) {
      return null;
    }
    this.stage = 0;
    const told = landed(kart.x, kart.y);
    if (told === "gagne") {
      this.shine = 6 * 60;
    }
    return told;
  }
}
