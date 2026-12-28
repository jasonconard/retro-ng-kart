import { Racer } from "./racer";
import { figureTurn } from "../race/figure";

/**
 * A heavy hit (the explosive rock's): in place of a spin-out, the kart is thrown up
 * and turns a full somersault forward, out of control longer. What the races share
 * to draw it (the sprites turned in their plane, the island's 3D kart round its
 * axle) and to lift it.
 */

/** A heavy hit: out of control this long (ms; a plain hit: world/powers.ts SPIN_HIT) */
export const HEAVY_SPIN = 1800;
/** The somersault itself: this long (ms), this high at its top (px) */
export const FLIP_TIME = 1000;
export const FLIP_HEIGHT = 9;

/** In its somersault's hit (heavy, still out of control) */
export function flipping(racer: Racer, now: number): boolean {
  return racer.flipAt >= 0 && now >= racer.flipAt && now < racer.spinUntil;
}

/**
 * The somersault now: how high the kart is thrown (px), how far round it has
 * turned (rad, 0..2π; nose down first); none: 0, 0
 */
export function flipPose(
  racer: Racer,
  now: number
): { lift: number; angle: number } {
  if (!flipping(racer, now)) {
    return { lift: 0, angle: 0 };
  }
  const t = Math.min(1, (now - racer.flipAt) / FLIP_TIME);
  // (eased: slow at the take-off and the landing)
  const turn = t * t * (3 - 2 * t);
  return { lift: FLIP_HEIGHT * 4 * t * (1 - t), angle: turn * Math.PI * 2 };
}

/**
 * The turn a hit kart shows (deg): a plain hit spins it round and round, a heavy
 * one somersaults instead (no spin)
 */
export function spinTurn(racer: Racer, now: number): number {
  if (racer.spinUntil > now && !flipping(racer, now)) {
    return (now / 2.2) % 360;
  }
  // (une figure : race/figure.ts)
  return racer.figure > 0 && !racer.figureRoll ? figureTurn(racer) : 0;
}
