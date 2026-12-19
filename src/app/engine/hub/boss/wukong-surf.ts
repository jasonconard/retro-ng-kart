/**
 * Wukong riding his cloud as a surf / skate board (drawing only, wukong-view.ts):
 * from where one of him is drawn, frame after frame, his speed (smoothed), the way
 * he really goes (turned to softly), and his lean into the turns. Moving fast
 * enough he plays `surf_cloud` (side-on to his way, so turned to it, not to the
 * kart), slowing down he goes back to `idle_cloud` (a gap between the two speeds,
 * so it never flickers).
 *
 * Distances in map px, speeds in px a ms, times in s, angles in rad (to (sin, cos),
 * as his facing).
 */

/** Above this speed he surfs, under this one he stands again (px a ms) */
export const SURF_ON = 0.045;
export const SURF_OFF = 0.025;
/** A jump faster than this is a teleport (smoke): not a move (px a ms) */
export const SURF_JUMP = 1.5;
/** His speed's smoothing (s: the time constant) */
export const SURF_SMOOTH = 0.15;
/** His way turned to his true one at most this fast (rad a s) */
export const SURF_TURN = 4;
/** His lean: this much a rad a s of turn, at most SURF_LEAN_MAX, smoothed SURF_LEAN_SMOOTH */
export const SURF_LEAN = 0.12;
export const SURF_LEAN_MAX = 0.3;
export const SURF_LEAN_SMOOTH = 0.2;

export interface SurfMotion {
  /** Where he was last drawn (null: not yet, or hidden since) */
  x: number | null;
  y: number | null;
  /** His speed (px a ms, smoothed) */
  speed: number;
  /** The way he goes (rad), his lean (rad: + to his left, into a left turn) */
  way: number;
  lean: number;
  /** Surfing now (`surf_cloud`) */
  surfing: boolean;
}

export function surfMotion(way = 0): SurfMotion {
  return { x: null, y: null, speed: 0, way, lean: 0, surfing: false };
}

/** An angle brought to -PI..PI */
function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Surfing for this speed, `was` surfing (the gap between SURF_OFF and SURF_ON) */
export function surfs(speed: number, was: boolean): boolean {
  return was ? speed > SURF_OFF : speed >= SURF_ON;
}

/**
 * A frame: he is drawn at (x, y), `dt` s after the last one. His speed, way, lean
 * and surfing updated in place
 */
export function stepSurf(m: SurfMotion, x: number, y: number, dt: number) {
  if (m.x === null || m.y === null || dt <= 0) {
    m.x = x;
    m.y = y;
    return m;
  }
  const dx = x - m.x;
  const dy = y - m.y;
  m.x = x;
  m.y = y;
  const step = Math.hypot(dx, dy);
  const speed = step / (dt * 1000);
  if (speed > SURF_JUMP) {
    // (a teleport: he starts again from there)
    m.speed = 0;
    m.lean = 0;
    m.surfing = false;
    return m;
  }
  m.speed += (speed - m.speed) * (1 - Math.exp(-dt / SURF_SMOOTH));
  let turn = 0;
  if (step > 1e-6) {
    const want = Math.atan2(dx, dy);
    const max = SURF_TURN * dt;
    turn = Math.max(-max, Math.min(max, wrap(want - m.way)));
    m.way = wrap(m.way + turn);
  }
  m.surfing = surfs(m.speed, m.surfing);
  const lean = m.surfing
    ? Math.max(-SURF_LEAN_MAX, Math.min(SURF_LEAN_MAX, (turn / dt) * SURF_LEAN))
    : 0;
  m.lean += (lean - m.lean) * (1 - Math.exp(-dt / SURF_LEAN_SMOOTH));
  return m;
}

/** His drawn yaw turned to `target` at most `rate` rad a s (the shortest way) */
export function turnTo(
  yaw: number,
  target: number,
  rate: number,
  dt: number
): number {
  const max = rate * dt;
  return wrap(yaw + Math.max(-max, Math.min(max, wrap(target - yaw))));
}
