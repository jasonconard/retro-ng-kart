/*
 * The coins won (design « 4 · Pièces gagnées »): a line under the place's name (a
 * computer) or under the mini-map (a phone), the coin, the total going up, « +gain ».
 * Its steps: in (0-0.3 s, slid from the edge, the coin turning once), the count
 * (0.3-1.8 s, coin by coin), arrived (1.8-3 s, a golden bounce, the « + » fading),
 * out (3-3.4 s, faded, slid back to the edge).
 */

/** The steps' ends (ms) */
export const COIN_IN = 300;
export const COIN_COUNTED = 1800;
export const COIN_OUT = 3000;
export const COIN_END = 3400;

export type CoinPhase = "in" | "count" | "arrived" | "out" | "done";

/** A gain on screen: the total before it, the coins won (a second one added) */
export interface CoinGain {
  from: number;
  gain: number;
  /** The « + » shown (every gain of the line) */
  plus: number;
  /** When it began (performance.now()) */
  at: number;
}

export interface CoinFrame {
  phase: CoinPhase;
  /** The total shown now */
  total: number;
}

/** The line at `t` ms after its start */
export function coinFrame(t: number, from: number, gain: number): CoinFrame {
  if (t >= COIN_END) {
    return { phase: "done", total: from + gain };
  }
  if (t < COIN_IN) {
    return { phase: "in", total: from };
  }
  if (t < COIN_COUNTED) {
    const k = (t - COIN_IN) / (COIN_COUNTED - COIN_IN);
    // (fast, then slower at the end: ease out)
    const eased = 1 - (1 - k) * (1 - k);
    return { phase: "count", total: from + Math.round(gain * eased) };
  }
  return {
    phase: t < COIN_OUT ? "arrived" : "out",
    total: from + gain,
  };
}

/**
 * A new gain while one is shown: added to its « + », the count going on from the
 * total shown (the line kept, its count started again); else a new line
 */
export function addGain(
  current: CoinGain | null,
  total: number,
  gain: number,
  now: number
): CoinGain {
  if (current && now - current.at < COIN_OUT) {
    const shown = coinFrame(now - current.at, current.from, current.gain).total;
    return {
      from: shown,
      gain: current.from + current.gain + gain - shown,
      plus: current.plus + gain,
      at: now - COIN_IN,
    };
  }
  return { from: total - gain, gain, plus: gain, at: now };
}

/** « 1 268 » (the French way) */
export function coinText(total: number): string {
  return total.toLocaleString("fr-FR").replace(/\s/g, " ");
}
