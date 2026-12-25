import type { Racer } from "../../models/racer";
import { nearest } from "../canopy/canopy-layout";
import { DAM, FLUME, LIP, TARGET } from "./dam-layout";

/**
 * LA GRANDE GLISSADE : prendre la gouttière sur la crête, ne pas en sortir, sauter à son bout
 * par-dessus le ruisseau et se poser dans la cible de sciure, le tout avant la fin du temps.
 * Et la gouttière, qui entraîne le kart vers le bas. Pur (ni dessin, ni son).
 */

/** La prime (climb.service.ts la garde, comme les autres trésors) */
export const SLIDE_PRIZE = {
  id: "barrage-glissade",
  name: "Le rondin d'or de la Grande Glissade",
  nameEn: "The Great Slide's golden log",
  coins: 150,
} as const;

/** Le temps donné, de la crête à la cible (pas de 1/60 s) */
export const RUN_TIME = 7 * 60;
/** Elle entraîne jusqu'à tant de fois la vitesse de pointe, d'autant par pas */
export const FLUME_PACE = 1.25;
export const FLUME_PULL = 0.035;

type Kart = Pick<Racer, "x" | "y" | "h" | "prevX" | "prevY" | "airborne">;

/** Où il en est sur la gouttière (0..1), -1 : pas dessus */
export function alongFlume({ x, y, h }: Pick<Kart, "x" | "y" | "h">): number {
  if (Math.abs(x - DAM.x - 240) > 190 || Math.abs(y - DAM.y - 250) > 270) {
    return -1;
  }
  const { line, half } = FLUME;
  const { away, z, k } = nearest(line, x, y);
  return away < half + 3 && Math.abs(z - h) < 14 ? k / (line.length - 2) : -1;
}

/** Le kart descend-il la gouttière, roues posées ? */
export function flumes(racer: Kart): boolean {
  const at = racer.airborne ? -1 : alongFlume(racer);
  if (at < 0.08) {
    return false;
  }
  const { line } = FLUME;
  const k = Math.round(at * (line.length - 2));
  const [a, b] = [line[k], line[k + 1]];
  return (
    (racer.x - racer.prevX) * (b[0] - a[0]) +
      (racer.y - racer.prevY) * (b[1] - a[1]) >
    0.2
  );
}

export type SlideEvent = "part" | "gagne" | "tard" | "rate" | null;
/** Ce que l'écran en dit (i18n, areas/fr-hud.ts) */
export const SLIDE_TOLD = {
  part: "hud.dam.start",
  gagne: "hud.dam.won",
  tard: "hud.dam.late",
  rate: "hud.dam.missed",
} as const;

/** Où commence la gouttière proprement dite, une fois quittée la crête */
const START = 0.07;
const STARTED = 0.13;

export class SlideRun {
  /** Les pas depuis le départ ; -1 : pas de descente en cours */
  time = -1;
  /** Le dernier temps, le meilleur (pas) ; 0 : aucun */
  last = 0;
  best = 0;
  /** Réussie il y a tant de pas (la vue allume la cible) */
  shine = 0;
  private flying = false;

  get seconds(): string {
    return (this.last / 60).toFixed(1).replace(".", ",");
  }

  tick(kart: Kart): SlideEvent {
    this.shine = Math.max(0, this.shine - 1);
    const at = alongFlume(kart);
    if (this.time < 0) {
      if (at >= START && at < STARTED && flumesDown(kart)) {
        this.time = 0;
        this.flying = false;
        return "part";
      }
      return null;
    }
    this.time++;
    if (kart.airborne && Math.hypot(kart.x - LIP[0], kart.y - LIP[1]) < 60) {
      this.flying = true;
    }
    if (at >= 0 && !this.flying) {
      if (at < START * 0.5) {
        // (revenu sur la crête : il n'est pas parti)
        this.time = -1;
      }
      return null;
    }
    if (kart.airborne) {
      return null;
    }
    // Posé : dans la cible ou à côté
    this.last = this.time;
    this.time = -1;
    if (
      !this.flying ||
      Math.hypot(kart.x - TARGET.x, kart.y - TARGET.y) > TARGET.r
    ) {
      return "rate";
    }
    if (this.last > RUN_TIME) {
      return "tard";
    }
    this.best = this.best ? Math.min(this.best, this.last) : this.last;
    this.shine = 6 * 60;
    return "gagne";
  }
}

/** Il s'éloigne de la crête (vers le sud, au départ de la gouttière) */
const flumesDown = ({ y, prevY }: Kart) => y - prevY > 0.02;
