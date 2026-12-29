import { Racer } from "../models/racer";

/**
 * Slipstream (the races', on their maps and on the island): right behind another kart
 * (map pixels: between NEAR and FAR ahead, less than WIDE sideways) going fast, for
 * DRAFT_TICKS: a boost
 */
export const DRAFT_NEAR = 10;
export const DRAFT_FAR = 70;
export const DRAFT_WIDE = 9;
export const DRAFT_MIN_SPEED = 0.6;
export const DRAFT_TICKS = 70;
export const DRAFT_BOOST = 1.3;
export const DRAFT_BOOST_TIME = 1000;
/** Dans l'aspiration, l'allure de pointe monte avec la jauge : d'autant, pleine */
export const DRAFT_PACE = 0.08;

/** Ce que l'aspiration ajoute à l'allure de pointe d'un kart (1 : rien) */
export function draftPace(racer: Racer): number {
  return 1 + DRAFT_PACE * Math.min(1, (racer.draftTicks ?? 0) / DRAFT_TICKS);
}

/**
 * Is `racer` right behind another kart of `racers` (in its slipstream). `apart`: two
 * karts that are not behind each other (the island's races: on two levels of a track)
 */
export function inSlipstream(
  racer: Racer,
  racers: readonly Racer[],
  apart?: (a: Racer, b: Racer) => boolean
): boolean {
  const fx = Math.sin(racer.angle);
  const fy = Math.cos(racer.angle);
  return racers.some((other) => {
    if (other === racer || other.fallStart >= 0 || apart?.(racer, other)) {
      return false;
    }
    const dx = other.x - racer.x;
    const dy = other.y - racer.y;
    const ahead = dx * fx + dy * fy;
    const side = Math.abs(dx * fy - dy * fx);
    return ahead > DRAFT_NEAR && ahead < DRAFT_FAR && side < DRAFT_WIDE;
  });
}

/**
 * A physics step of the slipstream: a kart going fast (over DRAFT_MIN_SPEED of its
 * `topSpeed`) right behind another one fills its gauge (`draftTicks`), its top speed rising with
 * it (draftPace); full, it gets a boost (`setBonus`) and `boosted` is told
 */
export function updateSlipstream(
  racers: readonly Racer[],
  topSpeed: (racer: Racer) => number,
  setBonus: (racer: Racer, amount: number, duration: number) => void,
  boosted?: (racer: Racer) => void,
  apart?: (a: Racer, b: Racer) => boolean
) {
  for (const racer of racers) {
    const behind =
      racer.speed > topSpeed(racer) * DRAFT_MIN_SPEED &&
      racer.fallStart < 0 &&
      inSlipstream(racer, racers, apart);
    racer.draftTicks = behind
      ? racer.draftTicks + 1
      : Math.max(0, racer.draftTicks - 2);
    if (racer.draftTicks >= DRAFT_TICKS) {
      racer.draftTicks = 0;
      setBonus(racer, DRAFT_BOOST, DRAFT_BOOST_TIME);
      boosted?.(racer);
    }
  }
}

/**
 * A kart's gauge for the HUD (0..1, in 1/20ths: a signal set with it notifies only
 * when it changes)
 */
export function slipstreamGauge(racer: Racer): number {
  return Math.round((racer.draftTicks / DRAFT_TICKS) * 20) / 20;
}
