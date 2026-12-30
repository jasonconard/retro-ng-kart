import type { LoopRide } from "../rides/loop-ride";
import { heardAt } from "../animal-sounds";
import type { GameSoundId } from "./game-sounds";

/**
 * Ce qui roule, vole ou navigue et s'entend en continu : l'avion et le bateau où l'on est
 * monté, l'hydroglisseur de la course, la valise qui se sauve. Demandé avec les autres
 * boucles des lieux (place-sounds.ts). Pur.
 */
export interface RideNoises {
  airport: {
    tour: { aboard: boolean; plane: { spin: number } };
    suitcase: {
      open: boolean;
      left: number;
      speed: number;
      at: { x: number; y: number };
    };
  };
  bayou: {
    tour: Pick<LoopRide, "aboard" | "pace" | "plan">;
    /** L'hydroglisseur en course ; null : à quai */
    rival(): { x: number; y: number } | null;
  };
}

/** L'hydroglisseur, la valise : leur portée (px) */
const BOAT_REACH = 520;
const CASE_REACH = 300;
/** Au quai, moteur au ralenti ; la valise en promenade ne s'entend pas (px/s) */
const IDLE = 0.35;
const CASE_STROLL = 40;

export function rideLoops(
  { airport, bayou }: RideNoises,
  x: number,
  y: number,
  loud: (id: GameSoundId, share: number) => void
) {
  if (airport.tour.aboard) {
    loud("air-helice", airport.tour.plane.spin);
  }
  const { open, left, speed, at } = airport.suitcase;
  if (open && left > 0 && speed > CASE_STROLL) {
    loud("air-valise", heardAt(Math.hypot(at.x - x, at.y - y), CASE_REACH));
  }
  const { tour } = bayou;
  if (tour.aboard) {
    const pace = Math.min(1, tour.pace / tour.plan.pace);
    loud("bayou-helice", IDLE + (1 - IDLE) * pace);
  }
  const rival = bayou.rival();
  if (rival) {
    const away = Math.hypot(rival.x - x, rival.y - y);
    loud("bayou-helice", heardAt(away, BOAT_REACH));
  }
}
