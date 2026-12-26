import { Point } from "../models/point";
import { Racer } from "../models/racer";
import { bumpTaken, shockTaken } from "./talents";

/**
 * The karts bumping each other, for the races on their maps (GameService) and the
 * races on the island (hub/race/hub-race.ts): the same hits on both.
 */

/** The player's sprite is drawn this far behind its position (map pixels) */
export const PLAYER_SPRITE_BACK = 2;
/**
 * The 3D karts of the island over their sprites' size: at the island's scale (3.5 px
 * a metre, an adult ~6 px), an adult stands ~1.8 kart, not 2.5 to 3. Their model
 * (hub-kart3d.ts) and their bumps (bumpKarts' `size`) both follow it.
 */
export const ISLAND_KART_SIZE = 1.45;
/** Bumps: mass per point of the weight stat, bounciness, push strength, its fading */
const MASS_BASE = 1;
const MASS_PER_WEIGHT = 0.3;
const BUMP_RESTITUTION = 0.3;
const BUMP_PUSH = 2;
const KNOCK_FADE = 0.8;
/** Speed lost by a kart bumped, per unit of impulse over its mass (at most MAX) */
const BUMP_SLOWDOWN = 0.18;
const BUMP_SLOWDOWN_MAX = 0.35;

/** Middle of the kart as drawn (the player's sprite is a bit behind) */
export function hitCenter(racer: Racer): Point {
  if (racer.ai) {
    return racer;
  }
  const back = PLAYER_SPRITE_BACK * (racer.size ?? 1);
  return {
    x: racer.x - Math.sin(racer.angle) * back,
    y: racer.y - Math.cos(racer.angle) * back,
  };
}

/**
 * Radius of the kart's hitbox in the direction (dx, dy): its half length straight
 * ahead or behind, its half width sideways, an ellipse between (measured on the
 * sprite's drawn pixels, see world/hitbox.ts)
 */
export function hitRadius(
  racer: Racer,
  dx: number,
  dy: number,
  dist: number
): number {
  const along =
    (dx * Math.sin(racer.angle) + dy * Math.cos(racer.angle)) / dist;
  const side = (dx * Math.cos(racer.angle) - dy * Math.sin(racer.angle)) / dist;
  return 1 / Math.hypot(along / racer.hitHalfLength, side / racer.hitHalfWidth);
}

export function kartMass(racer: Racer): number {
  return MASS_BASE + MASS_PER_WEIGHT * racer.driver.stats.weight;
}

/**
 * The karts bump each other: pushed apart and knocked away by their weight (the
 * light one flies, the heavy one barely moves), slowed by the hit. `skip`: a kart out
 * of it (carried, falling); `push` moves a kart (never into a wall); `contact`: two
 * karts touching (the objects, the arena games); `apart`: two karts that can't touch
 * (the island's races: one over the other, on two levels of a track); `hit`: two
 * karts coming into each other, with the impulse (the player's honk); `size`: the
 * karts drawn this much bigger than their sprites (the island's: ISLAND_KART_SIZE),
 * each at its own size (`racer.size`: shrunk, progression/shrink.ts). Loki takes less of
 * it, Rex pushes a lighter kart harder (talents.ts).
 */
export function bumpKarts(
  racers: readonly Racer[],
  skip: (racer: Racer) => boolean,
  push: (racer: Racer, dx: number, dy: number) => void,
  contact?: (a: Racer, b: Racer) => void,
  apart?: (a: Racer, b: Racer) => boolean,
  hit?: (a: Racer, b: Racer, impulse: number) => void,
  size = 1
) {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      if (
        skip(a) ||
        skip(b) ||
        apart?.(a, b) ||
        a.fallStart >= 0 ||
        b.fallStart >= 0 ||
        a.jumpStart >= 0 ||
        b.jumpStart >= 0
      ) {
        continue;
      }
      // (where the karts are drawn)
      const ca = hitCenter(a);
      const cb = hitCenter(b);
      const dx = cb.x - ca.x;
      const dy = cb.y - ca.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0) {
        continue;
      }
      // The two hitboxes (ellipses) touch: the sum of their radii that way
      const reach =
        size *
        (hitRadius(a, dx, dy, dist) * (a.size ?? 1) +
          hitRadius(b, dx, dy, dist) * (b.size ?? 1));
      if (dist >= reach) {
        continue;
      }
      const nx = dx / dist;
      const ny = dy / dist;
      const ma = kartMass(a);
      const mb = kartMass(b);
      // Apart, the light one moved more
      const overlap = reach - dist;
      push(
        a,
        (-nx * overlap * mb) / (ma + mb),
        (-ny * overlap * mb) / (ma + mb)
      );
      push(b, (nx * overlap * ma) / (ma + mb), (ny * overlap * ma) / (ma + mb));

      contact?.(a, b);

      // Coming closer: an impulse along the line between them
      const closing =
        (Math.sin(a.angle) * a.speed - Math.sin(b.angle) * b.speed) * nx +
        (Math.cos(a.angle) * a.speed - Math.cos(b.angle) * b.speed) * ny;
      if (closing <= 0) {
        continue;
      }
      const impulse = ((1 + BUMP_RESTITUTION) * closing * ma * mb) / (ma + mb);
      hit?.(a, b, impulse);
      const pushA = (impulse * BUMP_PUSH * bumpTaken(a, ma, b, mb)) / ma;
      const pushB = (impulse * BUMP_PUSH * bumpTaken(b, mb, a, ma)) / mb;
      a.knockX -= nx * pushA;
      a.knockY -= ny * pushA;
      b.knockX += nx * pushB;
      b.knockY += ny * pushB;
      for (const [racer, mass] of [
        [a, ma],
        [b, mb],
      ] as [Racer, number][]) {
        const slowdown = Math.min(
          BUMP_SLOWDOWN_MAX,
          (BUMP_SLOWDOWN * impulse) / mass
        );
        racer.accelerationLevel *= 1 - slowdown * shockTaken(racer);
      }
    }
  }
  // The knocks fade
  for (const racer of racers) {
    if (Math.abs(racer.knockX) + Math.abs(racer.knockY) < 0.01) {
      racer.knockX = 0;
      racer.knockY = 0;
      continue;
    }
    push(racer, racer.knockX, racer.knockY);
    racer.knockX *= KNOCK_FADE;
    racer.knockY *= KNOCK_FADE;
  }
}
