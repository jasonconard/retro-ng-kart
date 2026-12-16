import { AIM_FORWARD, POWERS, PowerAim, PowerId } from "../models/power";

/**
 * The aim of the objects (models/power.ts PowerAim): from the player's inputs (a
 * touch slid on the object's button, the pad's right stick, the keys held), to the
 * object's limits, to a way on the map.
 */

/** A slide on the object's button shorter than this (px): a tap, thrown ahead */
export const AIM_SLIDE_MIN = 14;
/** A slide this long (px) or more: the longest throw */
export const AIM_SLIDE_FULL = 110;
/** The keys: held this long (ms), the longest throw */
export const AIM_CHARGE = 900;
/** A lob at the shortest reach: this share of its longest throw (clear of its blast) */
export const LOB_MIN_SHARE = 0.4;

/** A unit vector (x, y), or null when too short to point anywhere */
function unit(x: number, y: number): { x: number; y: number } | null {
  const length = Math.hypot(x, y);
  return length > 1e-6 && Number.isFinite(length)
    ? { x: x / length, y: y / length }
    : null;
}

const clamp01 = (value: number) =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;

/**
 * A touch slid on the object's button, from where it started (dx, dy: screen px, y
 * down): its way (up: ahead), its length the reach; a tap (barely slid): ahead, the
 * longest throw (as before the aim)
 */
export function slideAim(dx: number, dy: number): PowerAim {
  const length = Math.hypot(dx, dy);
  const way = length >= AIM_SLIDE_MIN ? unit(dx, -dy) : null;
  if (!way) {
    return AIM_FORWARD;
  }
  return { ...way, reach: clamp01(length / AIM_SLIDE_FULL) };
}

/**
 * The pad's right stick (dead zone taken out, -1..1, y down): its way (up: ahead), its
 * tilt the reach; null at rest (the keys aim then)
 */
export function stickAim(rx: number, ry: number): PowerAim | null {
  const way = unit(rx, -ry);
  return way ? { ...way, reach: clamp01(Math.hypot(rx, ry)) } : null;
}

/**
 * The keys: behind (Down held) or ahead, the reach growing with the time held (ms)
 * up to the longest throw
 */
export function keyAim(back: boolean, held: number): PowerAim {
  return { x: 0, y: back ? -1 : 1, reach: clamp01(held / AIM_CHARGE) };
}

/**
 * The aim an object takes: a unit way (none: ahead), its reach 0..1; an object that
 * never goes behind (PowerInfo.back) aimed behind goes to that side (straight
 * behind: ahead)
 */
export function aimFor(power: PowerId, aim: PowerAim): PowerAim {
  let way = unit(aim.x, aim.y) ?? AIM_FORWARD;
  if (!POWERS[power].back && way.y < 0) {
    way = Math.abs(way.x) > 1e-3 ? { x: Math.sign(way.x), y: 0 } : AIM_FORWARD;
  }
  return { x: way.x, y: way.y, reach: clamp01(aim.reach) };
}

/**
 * The aim's way on the map, for a kart heading `angle` (rad: its way is (sin, cos));
 * turning left raises the angle, so its right is (-cos, sin)
 */
export function aimWay(angle: number, aim: PowerAim): { x: number; y: number } {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  return { x: sin * aim.y - cos * aim.x, y: cos * aim.y + sin * aim.x };
}

/** A lob's speed share for its reach (the shortest: LOB_MIN_SHARE of the longest) */
export function lobShare(reach: number): number {
  return LOB_MIN_SHARE + (1 - LOB_MIN_SHARE) * clamp01(reach);
}
