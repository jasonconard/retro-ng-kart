/**
 * A shot bouncing off what it meets (the shooting star, world/powers.ts), as a
 * Pong ball: its way mirrored about the surface's normal, r = d − 2(d·n)n.
 */

/** The rings sampled round the impact (px) and the samples on each */
const RINGS = [3, 6, 9];
const SAMPLES = 24;

/**
 * The surface's normal at (x, y), out of the solid side: the solid cells round it
 * (`blocked`) on rings of samples, their offsets summed (a gradient of the solid
 * ground; a straight wall: exactly across it). Null: nothing solid round it, or
 * solid all round (no side to tell). `rings` and `samples`: a coarser read (the
 * karts scraping a wall, every tick).
 */
export function surfaceNormal(
  x: number,
  y: number,
  blocked: (x: number, y: number) => boolean,
  rings: readonly number[] = RINGS,
  samples = SAMPLES
): { x: number; y: number } | null {
  let sx = 0;
  let sy = 0;
  for (const ring of rings) {
    for (let i = 0; i < samples; i++) {
      const a = (i / samples) * Math.PI * 2;
      const ox = Math.cos(a);
      const oy = Math.sin(a);
      if (blocked(x + ox * ring, y + oy * ring)) {
        sx += ox;
        sy += oy;
      }
    }
  }
  const length = Math.hypot(sx, sy);
  // (under a sample's worth: no side stands out)
  if (length < 0.5) {
    return null;
  }
  return { x: -sx / length, y: -sy / length };
}

/**
 * The way (vx, vy) after a bounce at (x, y), the point it was going into: mirrored
 * about the surface's normal there (its speed kept); straight back when the normal
 * can't be told or the mirrored way still goes in (a corner met head on).
 */
export function bounceOff(
  x: number,
  y: number,
  vx: number,
  vy: number,
  blocked: (x: number, y: number) => boolean
): { vx: number; vy: number } {
  const normal = surfaceNormal(x, y, blocked);
  const dot = normal ? vx * normal.x + vy * normal.y : 0;
  // (going away from it already: no surface met that way)
  if (!normal || dot >= 0) {
    return { vx: -vx, vy: -vy };
  }
  return { vx: vx - 2 * dot * normal.x, vy: vy - 2 * dot * normal.y };
}
