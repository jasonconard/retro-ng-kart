/**
 * The player's hearts in a boss fight: an arc over the kart, centred on it, following
 * it on the screen (the Pencil mock-up « 12 · Boss Wukong », section « 7 · Cœurs en
 * arc au-dessus du kart »). Its layout here (pure), the boss HUD draws it, the hub
 * places it each frame (hub.service.ts placeBossHearts).
 */

/** A heart's size (CSS px, at scale 1) */
export const HEART_WIDTH = 18;
export const HEART_HEIGHT = 17;
/** The arc's radius (px) and the angle between two hearts (deg: 5 hearts, 80°) */
export const HEART_RADIUS = 64;
export const HEART_STEP = 20;
/** Each heart's tilt per step from the middle (deg: along the arc) */
export const HEART_TILT = 8;
/** The gap between the arc's lowest hearts and the point over the kart (px) */
export const HEART_GAP = 2;
/** The screen's margin the arc keeps (px) */
export const HEART_MARGIN = 8;

/** A heart in the arc: its centre (px, from the point over the kart), its tilt (deg) */
export interface ArcHeart {
  x: number;
  y: number;
  rotate: number;
}

const RAD = Math.PI / 180;

/** The angle of the outer hearts from the middle (deg) */
function halfAngle(count: number): number {
  return (Math.max(1, count) - 1) * HEART_STEP * 0.5;
}

/**
 * The arc's hearts, left to right: on a circle whose top is the middle (the highest),
 * HEART_STEP apart (more hearts: a wider arc), their lowest HEART_GAP over the anchor
 * (the point over the kart's pilot), each tilted along the arc (CSS: left ones
 * anticlockwise, right ones clockwise)
 */
export function heartArc(count: number): ArcHeart[] {
  const n = Math.max(0, Math.floor(count));
  const half = halfAngle(n);
  const lift =
    HEART_RADIUS * (1 - Math.cos(half * RAD)) + HEART_HEIGHT / 2 + HEART_GAP;
  return Array.from({ length: n }, (_, i) => {
    const angle = -half + i * HEART_STEP;
    return {
      x: round(HEART_RADIUS * Math.sin(angle * RAD)),
      y: round(HEART_RADIUS * (1 - Math.cos(angle * RAD)) - lift),
      rotate: round((angle / HEART_STEP) * HEART_TILT),
    };
  });
}

/** The arc's extent from its anchor (px, at scale 1): half its width, its height */
export function heartArcSize(count: number): { half: number; height: number } {
  const hearts = heartArc(count);
  if (hearts.length === 0) {
    return { half: 0, height: 0 };
  }
  // (a tilted heart: about its diagonal's half)
  const reach = Math.hypot(HEART_WIDTH, HEART_HEIGHT) / 2;
  return {
    half: Math.max(...hearts.map((h) => Math.abs(h.x))) + reach,
    height: -Math.min(...hearts.map((h) => h.y)) + reach,
  };
}

/** The arc's scale by the screen's height (CSS px): a phone's 1, larger on a tablet, a desktop */
export function heartScale(height: number): number {
  return Math.min(1.4, Math.max(1, height / 760));
}

/**
 * The arc's anchor kept on the screen (CSS px): within its margins sideways, under
 * the screen's top, over the bottom HUD (`floor`: the boss's gauge's top)
 */
export function clampHeartArc(
  x: number,
  y: number,
  count: number,
  scale: number,
  screen: { left: number; top: number; width: number; height: number },
  floor: number
): { x: number; y: number } {
  const size = heartArcSize(count);
  const half = size.half * scale + HEART_MARGIN;
  const minX = screen.left + half;
  const maxX = screen.left + screen.width - half;
  const minY = screen.top + size.height * scale + HEART_MARGIN;
  const maxY = Math.min(floor, screen.top + screen.height) - HEART_MARGIN;
  return {
    x: minX > maxX ? screen.left + screen.width / 2 : clamp(x, minX, maxX),
    y: minY > maxY ? minY : clamp(y, minY, maxY),
  };
}

/** A heart's state: full, empty, just lost (bursting), the last one left (beating) */
export type HeartState = "full" | "empty" | "burst" | "beat";

/**
 * The hearts' states, left to right: `hp` full (the last one left beating), those
 * just lost (`lostFrom`: the health before the hit, while their burst shows) bursting,
 * the rest empty
 */
export function heartStates(
  hp: number,
  max: number,
  lostFrom = hp
): HeartState[] {
  return Array.from({ length: Math.max(0, max) }, (_, i) => {
    if (i < hp) {
      return hp === 1 ? "beat" : "full";
    }
    return i < lostFrom ? "burst" : "empty";
  });
}

/** The arc shown: in the fight only (not on its card, its victory, its defeat) */
export function heartsShown(intro: boolean, outcome: unknown): boolean {
  return !intro && !outcome;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number): number {
  return Math.round(value * 100) / 100 || 0;
}
