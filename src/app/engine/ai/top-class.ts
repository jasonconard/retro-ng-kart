import { Difficulty } from "../models/rules";
import { PowerAim } from "../models/power";
import { Racer } from "../models/racer";

/**
 * The AIs' measured help in the top class (200cc), where the player's lines beat
 * them by far: a rubber band (an AI behind the player drives a little over its top
 * speed, more the further back it is; nothing ahead of the player) and a keener use
 * of their objects (less wait, shots aimed at their target). No better objects.
 * Every other class: nothing.
 */

/** Over its top speed, an AI just behind the player, and one far behind it */
export const STRETCH_MIN = 0.025;
export const STRETCH_MAX = 0.05;
/** The gap (checkpoints) at which the band pulls its most */
export const STRETCH_FULL = 3;

/** The AIs' wait before using an object just drawn (ms): at least, and at random */
export const SHARP_WAIT = 300;
export const SHARP_WAIT_RANDOM = 600;
/** Their wait between two uses (ms) */
export const SHARP_REUSE = 400;
/** A shot taken at a kart ahead this far off their way at most (cos) */
export const SHARP_CONE = 0.85;

/** The top class: the AIs get the band and the keener objects */
export function topClass(racer: Racer): boolean {
  return !!racer.ai && racer.difficulty === Difficulty.cc200;
}

/**
 * The share over its top speed an AI drives at (1: none), from its gap to the player
 * (checkpoints, its progress less the player's): only behind it, in the top class
 */
export function stretchFor(gap: number, difficulty: number): number {
  if (difficulty !== Difficulty.cc200 || !(gap < 0)) {
    return 1;
  }
  const far = Math.min(1, -gap / STRETCH_FULL);
  return 1 + STRETCH_MIN + (STRETCH_MAX - STRETCH_MIN) * far;
}

/** Each AI's band from its gap to the player (`progress`: each kart's) */
export function stretchAis(
  racers: readonly Racer[],
  player: Racer,
  progress: (racer: Racer) => number
) {
  const mine = progress(player);
  for (const racer of racers) {
    if (racer.ai) {
      racer.ai.stretch = stretchFor(progress(racer) - mine, racer.difficulty);
    }
  }
}

/** The aim (relative to the kart: models/power.ts PowerAim) straight at `target` */
export function aimAt(
  racer: Racer,
  target: { x: number; y: number },
  reach = 1
): PowerAim {
  const dx = target.x - racer.x;
  const dy = target.y - racer.y;
  const length = Math.hypot(dx, dy) || 1;
  const sin = Math.sin(racer.angle);
  const cos = Math.cos(racer.angle);
  // (world/power-aim.ts aimWay undone: its right is (-cos, sin))
  return {
    x: (-dx * cos + dy * sin) / length,
    y: (dx * sin + dy * cos) / length,
    reach,
  };
}
