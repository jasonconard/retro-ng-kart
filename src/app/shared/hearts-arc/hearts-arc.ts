import { Camera, Vector3 } from "three";

/**
 * The player's hearts in an arc over the kart, centred on it, following it on the
 * screen (the Pencil mock-up « 12 · Boss Wukong », section « 7 · Cœurs en arc
 * au-dessus du kart »): in a boss fight and in a Bataille (on the island and on the
 * arena's own map). Its layout here (pure), the shared component draws it
 * (hearts-arc.component.ts), the game places it each frame (HeartsArcPlacer: the hub's
 * placeHeartsArc, the game's placeHeartsArc).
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

/** The arcs' extents already measured, by their count (none measured per frame) */
const SIZES = new Map<number, Readonly<{ half: number; height: number }>>();

/** The arc's extent from its anchor (px, at scale 1): half its width, its height */
export function heartArcSize(
  count: number
): Readonly<{ half: number; height: number }> {
  const known = SIZES.get(count);
  if (known) {
    return known;
  }
  const hearts = heartArc(count);
  // (a tilted heart: about its diagonal's half)
  const reach = Math.hypot(HEART_WIDTH, HEART_HEIGHT) / 2;
  const size =
    hearts.length === 0
      ? { half: 0, height: 0 }
      : {
          half: Math.max(...hearts.map((h) => Math.abs(h.x))) + reach,
          height: -Math.min(...hearts.map((h) => h.y)) + reach,
        };
  SIZES.set(count, size);
  return size;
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
  floor: number,
  out: { x: number; y: number } = { x: 0, y: 0 }
): { x: number; y: number } {
  const size = heartArcSize(count);
  const half = size.half * scale + HEART_MARGIN;
  const minX = screen.left + half;
  const maxX = screen.left + screen.width - half;
  const minY = screen.top + size.height * scale + HEART_MARGIN;
  const maxY = Math.min(floor, screen.top + screen.height) - HEART_MARGIN;
  out.x = minX > maxX ? screen.left + screen.width / 2 : clamp(x, minX, maxX);
  out.y = minY > maxY ? minY : clamp(y, minY, maxY);
  return out;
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

/** A lost heart's burst's time on screen (ms) */
export const HEART_BURST_TIME = 700;

/** Over a sprite kart's object: its top (share of its width), then over its head (px) */
export const HEARTS_SPRITE_TOP = 0.25;
export const HEARTS_OVER_HEAD = 1;

/**
 * A Bataille's arc shown: in play; the player knocked out (`knockedOutFor`: ms since,
 * -1 in play), its last heart's burst a moment; not after its end, nor under the scores
 */
export function battleHeartsShown(
  over: boolean,
  knockedOutFor: number,
  scores: boolean
): boolean {
  if (scores) {
    return false;
  }
  if (knockedOutFor >= 0) {
    return knockedOutFor < HEART_BURST_TIME;
  }
  return !over;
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

/** The arc's box on the screen (client px), for what must not cover it */
export interface ArcBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Moved less than this (px, scale): not written again */
const STILL = 0.1;
const STILL_SCALE = 0.001;

/**
 * Places the arc's element (the shared component's host) each frame over a point of
 * the 3D world (the pilot's head): projected, kept on the screen (clampHeartArc), its
 * transform written only when it moves, its visibility only when it changes. Its
 * element positioned fixed (the boss's HUD) or absolute in a layer (its offsetParent:
 * the arena's HUD). Nothing allocated per frame but the transform's string.
 */
export class HeartsArcPlacer {
  /** Where the arc is on the screen now (client px), `shown` false: hidden */
  readonly box: ArcBox = { left: 0, top: 0, right: 0, bottom: 0 };
  shown = false;
  private readonly at = new Vector3();
  private readonly spot = { x: 0, y: 0 };
  private slot: HTMLElement | null = null;
  private visible = false;
  private x = Number.NaN;
  private y = Number.NaN;
  private scale = Number.NaN;

  /** Hidden (out of play, behind the camera) */
  hide(slot: HTMLElement) {
    this.use(slot);
    this.shown = false;
    if (this.visible) {
      this.visible = false;
      slot.style.visibility = "hidden";
    }
  }

  /**
   * Over the point (`x`, `y`, `z`: the scene's coordinates); `screen` the canvas's
   * client rect, `floor` the top of the HUD under it (client px; null: the canvas's bottom)
   */
  place(
    slot: HTMLElement,
    camera: Camera,
    screen: DOMRect,
    x: number,
    y: number,
    z: number,
    count: number,
    floor: number | null
  ) {
    this.use(slot);
    const at = this.at.set(x, y, z).project(camera);
    if (at.z > 1 || at.z < -1) {
      this.hide(slot);
      return;
    }
    const scale = heartScale(screen.height);
    const place = clampHeartArc(
      screen.left + (at.x + 1) * 0.5 * screen.width,
      screen.top + (1 - at.y) * 0.5 * screen.height,
      count,
      scale,
      screen,
      floor || screen.bottom,
      this.spot
    );
    const size = heartArcSize(count);
    const box = this.box;
    box.left = place.x - size.half * scale;
    box.right = place.x + size.half * scale;
    box.top = place.y - size.height * scale;
    box.bottom = place.y;
    this.shown = true;
    // (absolute in a layer: from its corner; fixed: from the screen's)
    const parent = slot.offsetParent;
    const origin = parent ? parent.getBoundingClientRect() : null;
    const px = place.x - (origin?.left ?? 0);
    const py = place.y - (origin?.top ?? 0);
    // (the first time: NaN, never « still »)
    if (
      !(Math.abs(px - this.x) <= STILL) ||
      !(Math.abs(py - this.y) <= STILL) ||
      !(Math.abs(scale - this.scale) <= STILL_SCALE)
    ) {
      this.x = px;
      this.y = py;
      this.scale = scale;
      slot.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) scale(${scale.toFixed(3)})`;
    }
    if (!this.visible) {
      this.visible = true;
      slot.style.visibility = "visible";
    }
  }

  /** A new element (the HUD made again): nothing of the last one's kept */
  private use(slot: HTMLElement) {
    if (slot !== this.slot) {
      this.slot = slot;
      this.visible = false;
      this.x = Number.NaN;
      this.y = Number.NaN;
      this.scale = Number.NaN;
    }
  }
}
