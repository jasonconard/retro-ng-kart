import type { Racer } from "../../models/racer";
import {
  BLOWER,
  GARDEN,
  LEVEL,
  WINDS,
  blowerAt,
  gardenAt,
} from "./relay-layout";

/**
 * LA ROSE DES VENTS du relais : rouler sur une soufflerie, même au pas, et son vent soulève
 * le kart, le tourne vers son jardin et l'y pose. Les quatre jardins, dans l'ordre qu'on veut,
 * donnent la prime, une fois. Pur (ni dessin, ni son). Temps en pas de 1/60 s.
 */

/** La prime (climb.service.ts la garde, comme les autres trésors) */
export const WINDS_PRIZE = {
  id: "relais-vents",
  name: "Le coq d'or de la girouette",
  nameEn: "The weathervane's golden rooster",
  coins: 150,
} as const;

/** L'élan du souffle (px par pas), et ce qu'il dure sur un sol plat (GRAVITY de racer.ts) */
export const WIND_RISE = 1.72;
const FALL = 0.022;
export const WIND_TIME = Math.round((2 * WIND_RISE) / FALL);
const OVER = 4;
/** Il tourne le kart d'autant par pas, au plus (degrés) */
const SWING = 2.4;
/** Le sens où chaque souffle emmène (degrés, cap d'un kart) */
const HEADINGS = WINDS.map((one) => {
  const [[ax, ay], [bx, by]] = [blowerAt(one), gardenAt(one)];
  return (Math.atan2(bx - ax, by - ay) * 180) / Math.PI;
});
const BLOWERS = WINDS.map(blowerAt);
const GARDENS = WINDS.map(gardenAt);

type Kart = Pick<
  Racer,
  | "x"
  | "y"
  | "h"
  | "airborne"
  | "airTicks"
  | "vz"
  | "glideVz"
  | "accelerationLevel"
  | "rotation"
>;

/** Ce que le vent fait du kart à ce pas : de combien il le pousse (px), le tourne (degrés) */
export interface Push {
  dx: number;
  dy: number;
  turn: number;
}
export type WindEvent = "blown" | "landed" | "all" | null;

export class Winds {
  readonly done = WINDS.map(() => false);
  /** Celui qui le porte (-1 : aucun) */
  riding = -1;
  /** Ce que ce pas a fait */
  event: WindEvent = null;
  private readonly push: Push = { dx: 0, dy: 0, turn: 0 };
  private ticks = 0;

  get count(): number {
    return this.done.filter(Boolean).length;
  }

  /** Un pas de balade ; rend la poussée du vent (null : rien) */
  tick(kart: Kart): Readonly<Push> | null {
    this.event = null;
    if (this.riding < 0) {
      this.catch(kart);
      return null;
    }
    if (!kart.airborne) {
      this.land(kart);
      return null;
    }
    if (kart.glideVz !== null) {
      // (sa voile ouverte : il va où il veut)
      this.riding = -1;
      return null;
    }
    const { push, riding } = this;
    const left = Math.max(1, WIND_TIME - 1 - this.ticks++);
    push.dx = (GARDENS[riding][0] - kart.x) / left;
    push.dy = (GARDENS[riding][1] - kart.y) / left;
    const off = ((HEADINGS[riding] - kart.rotation + 540) % 360) - 180;
    push.turn = Math.max(-SWING, Math.min(SWING, off * 0.06));
    // (le vent mène, pas le moteur)
    kart.accelerationLevel = 0;
    return push;
  }

  private catch(kart: Kart) {
    if (kart.airborne || Math.abs(kart.h - LEVEL) > OVER) {
      return;
    }
    const k = BLOWERS.findIndex(
      ([x, y]) => Math.hypot(kart.x - x, kart.y - y) < BLOWER.r
    );
    if (k < 0) {
      return;
    }
    this.riding = k;
    this.ticks = 0;
    this.event = "blown";
    kart.airborne = true;
    kart.airTicks = 0;
    kart.vz = WIND_RISE;
    kart.accelerationLevel = 0;
  }

  private land(kart: Kart) {
    const k = this.riding;
    this.riding = -1;
    const [x, y] = GARDENS[k];
    if (this.done[k] || Math.hypot(kart.x - x, kart.y - y) > GARDEN.r) {
      return;
    }
    this.done[k] = true;
    this.event = this.done.every(Boolean) ? "all" : "landed";
  }

  reset() {
    this.done.fill(false);
    this.riding = -1;
    this.event = null;
  }
}
