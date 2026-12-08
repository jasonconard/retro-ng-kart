import { Point } from "../models/point";
import { AntiGravityFold } from "./antigravity";

/** A kart on the mini-map: where, its driver's head, its ring's color */
export interface MinimapKart {
  x: number;
  y: number;
  head: HTMLImageElement | null;
  /** "#rrggbb": the ring round the head (the player's, a team's...) */
  color: string;
  player: boolean;
}

/** Something to find on the mini-map (an arena's game) */
export interface MinimapMarker {
  x: number;
  y: number;
  kind: "zone" | "flag" | "base" | "bomb" | "circle";
  color: string;
  /** A circle's radius (map pixels) */
  radius?: number;
}

export interface MinimapBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The mini-map's canvas (CSS pixels), the heads' size */
const SIZE = 190;
const SIZE_TOUCH = 124;
const HEAD = 22;
const HEAD_TOUCH = 16;
const PADDING = 16;
const ACCENT = "#ff4fa0";
/** An arena's map, darker under the heads */
const DARKEN = "rgba(10, 10, 18, 0.25)";
/** A fold unfolded: its wall, its road (a race track's colour), read every cell (px) */
const FOLD_WALL = "#15142a";
const FOLD_ROAD = "rgba(245, 242, 250, 0.85)";
const FOLD_CELL = 2;

/**
 * The mini-map, a corner of the screen: the track's outline (a race) or the whole
 * arena seen from above, the karts as their drivers' heads, the arena games' goals.
 */
export class Minimap {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly size: number;
  private readonly head: number;
  private readonly scale: number;
  private readonly offset: Point;

  constructor(
    container: HTMLElement,
    private readonly background: HTMLCanvasElement,
    private readonly bounds: MinimapBounds,
    touch: boolean,
    private readonly round: boolean
  ) {
    this.size = touch ? SIZE_TOUCH : SIZE;
    this.head = touch ? HEAD_TOUCH : HEAD;
    const ratio = Math.min(window.devicePixelRatio, 2);
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.size * ratio;
    this.canvas.height = this.size * ratio;
    Object.assign(this.canvas.style, {
      position: "absolute",
      zIndex: "14",
      pointerEvents: "none",
      // (a computer: bottom left, over the menu button; a touch screen: placed and
      // sized by the race's HUD, top corner on the stick's side, away from the thumbs)
      ...(touch
        ? {}
        : {
            width: `${this.size}px`,
            height: `${this.size}px`,
            // (the notch, the home bar: the safe areas)
            left: "max(16px, var(--safe-left))",
            bottom: "max(64px, calc(var(--safe-bottom) + 48px))",
          }),
    });
    this.canvas.className = touch ? "hud-minimap touch" : "hud-minimap";
    this.canvas.setAttribute("aria-hidden", "true");
    container.append(this.canvas);
    this.ctx = this.canvas.getContext("2d");
    this.ctx?.scale(ratio, ratio);

    const inner = this.size - 2 * PADDING;
    this.scale = inner / Math.max(bounds.width, bounds.height);
    this.offset = {
      x: PADDING + (inner - bounds.width * this.scale) / 2,
      y: PADDING + (inner - bounds.height * this.scale) / 2,
    };
  }

  /** Map pixels to the mini-map's */
  private at(p: Point): Point {
    return {
      x: this.offset.x + (p.x - this.bounds.x) * this.scale,
      y: this.offset.y + (p.y - this.bounds.y) * this.scale,
    };
  }

  draw(karts: MinimapKart[], markers: MinimapMarker[], now: number) {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    const s = this.size;
    ctx.clearRect(0, 0, s, s);
    // The frame: a dark disc (an arena) or a rounded square (a race)
    ctx.save();
    ctx.beginPath();
    if (this.round) {
      ctx.arc(s / 2, s / 2, s / 2 - 1, 0, Math.PI * 2);
    } else {
      ctx.roundRect(1, 1, s - 2, s - 2, 18);
    }
    ctx.fillStyle = "rgba(10, 10, 18, 0.62)";
    ctx.fill();
    ctx.clip();
    ctx.drawImage(this.background, 0, 0, s, s);
    ctx.restore();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.stroke();

    for (const marker of markers) {
      this.drawMarker(ctx, marker, now);
    }
    // The player above the others
    const sorted = [...karts].sort(
      (a, b) => Number(a.player) - Number(b.player)
    );
    for (const kart of sorted) {
      this.drawKart(ctx, kart);
    }
  }

  private drawKart(ctx: CanvasRenderingContext2D, kart: MinimapKart) {
    const { x, y } = this.at(kart);
    const r = (kart.player ? this.head * 1.15 : this.head) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r + 2, 0, Math.PI * 2);
    ctx.fillStyle = kart.color;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#1d1d2b";
    ctx.fill();
    if (kart.head?.complete && kart.head.naturalWidth > 0) {
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(kart.head, x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  private drawMarker(
    ctx: CanvasRenderingContext2D,
    marker: MinimapMarker,
    now: number
  ) {
    const { x, y } = this.at(marker);
    ctx.save();
    switch (marker.kind) {
      case "circle": {
        ctx.beginPath();
        ctx.arc(x, y, (marker.radius ?? 0) * this.scale, 0, Math.PI * 2);
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = marker.color;
        ctx.stroke();
        break;
      }
      case "zone": {
        const pulse = 1 + 0.25 * Math.sin(now / 160);
        ctx.beginPath();
        ctx.arc(x, y, 7 * pulse, 0, Math.PI * 2);
        ctx.fillStyle = marker.color + "66";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = marker.color;
        ctx.stroke();
        break;
      }
      case "base": {
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = marker.color + "44";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = marker.color;
        ctx.stroke();
        break;
      }
      case "flag": {
        // A pole and its pennant
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#f5f2fa";
        ctx.beginPath();
        ctx.moveTo(x - 3, y + 6);
        ctx.lineTo(x - 3, y - 7);
        ctx.stroke();
        ctx.fillStyle = marker.color;
        ctx.beginPath();
        ctx.moveTo(x - 3, y - 7);
        ctx.lineTo(x + 6, y - 4);
        ctx.lineTo(x - 3, y - 1);
        ctx.fill();
        break;
      }
      case "bomb": {
        ctx.beginPath();
        ctx.arc(x, y - 13, 4, 0, Math.PI * 2);
        ctx.fillStyle = "#26222c";
        ctx.fill();
        ctx.fillStyle = Math.floor(now / 120) % 2 ? "#ffe36a" : marker.color;
        ctx.fillRect(x + 1, y - 19, 3, 3);
        break;
      }
    }
    ctx.restore();
  }

  dispose() {
    this.canvas.remove();
  }

  // ---- Backgrounds ----

  /** A race: the track's outline (its racing line, thick), the finish line */
  static raceBackground(
    line: Point[],
    finish: { a: Point; b: Point } | null,
    touch: boolean
  ): { image: HTMLCanvasElement; bounds: MinimapBounds } {
    const size = touch ? SIZE_TOUCH : SIZE;
    const xs = line.map((p) => p.x);
    const ys = line.map((p) => p.y);
    const bounds = {
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(...xs) - Math.min(...xs) || 1,
      height: Math.max(...ys) - Math.min(...ys) || 1,
    };
    const ratio = Math.min(window.devicePixelRatio, 2);
    const image = document.createElement("canvas");
    image.width = size * ratio;
    image.height = size * ratio;
    const ctx = image.getContext("2d");
    if (ctx) {
      ctx.scale(ratio, ratio);
      const inner = size - 2 * PADDING;
      const scale = inner / Math.max(bounds.width, bounds.height);
      const ox = PADDING + (inner - bounds.width * scale) / 2;
      const oy = PADDING + (inner - bounds.height * scale) / 2;
      const at = (p: Point) => [
        ox + (p.x - bounds.x) * scale,
        oy + (p.y - bounds.y) * scale,
      ];
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      const path = () => {
        ctx.beginPath();
        line.forEach((p, i) => {
          const [x, y] = at(p);
          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        });
        ctx.closePath();
      };
      path();
      ctx.lineWidth = touch ? 9 : 12;
      ctx.strokeStyle = "rgba(10, 10, 18, 0.9)";
      ctx.stroke();
      path();
      ctx.lineWidth = touch ? 5 : 7;
      ctx.strokeStyle = "rgba(245, 242, 250, 0.85)";
      ctx.stroke();
      if (finish) {
        // The finish line: a small checkered bar across the track
        const [ax, ay] = at(finish.a);
        const [bx, by] = at(finish.b);
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2;
        const length = Math.hypot(bx - ax, by - ay) || 1;
        const ux = (bx - ax) / length;
        const uy = (by - ay) / length;
        for (let k = -2; k < 2; k++) {
          ctx.fillStyle = k % 2 === 0 ? "#f5f2fa" : "#0a0a12";
          ctx.beginPath();
          ctx.arc(mx + ux * (k + 0.5) * 3, my + uy * (k + 0.5) * 3, 1.8, 0, 7);
          ctx.fill();
        }
      }
    }
    return { image, bounds };
  }

  /**
   * An arena: its map seen from above, cut round, darker. Its folds (a façade down a
   * tower's side, `kind: "fold"`) unfolded beside it, outlined in their neon: the
   * map's part there is the city far below, never shown. With `open` (where a kart
   * drives): the wall plain, its road drawn as a race's track is; else their image.
   */
  static arenaBackground(
    map: CanvasImageSource,
    arena: { x: number; y: number; radius: number },
    touch: boolean,
    folds: readonly AntiGravityFold[] = [],
    open?: (x: number, y: number) => boolean
  ): { image: HTMLCanvasElement; bounds: MinimapBounds } {
    const size = touch ? SIZE_TOUCH : SIZE;
    const margin = arena.radius * 1.08;
    const bounds = arenaBounds(arena, folds);
    const ratio = Math.min(window.devicePixelRatio, 2);
    const image = document.createElement("canvas");
    image.width = size * ratio;
    image.height = size * ratio;
    const ctx = image.getContext("2d");
    if (ctx) {
      // (drawn in map px: the frame of Minimap.at)
      const inner = size - 2 * PADDING;
      const scale = inner / Math.max(bounds.width, bounds.height);
      const ox = PADDING + (inner - bounds.width * scale) / 2;
      const oy = PADDING + (inner - bounds.height * scale) / 2;
      const inMap = () =>
        ctx.setTransform(
          ratio * scale,
          0,
          0,
          ratio * scale,
          ratio * (ox - bounds.x * scale),
          ratio * (oy - bounds.y * scale)
        );
      inMap();
      ctx.save();
      ctx.beginPath();
      ctx.arc(arena.x, arena.y, margin + 4 / scale, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(map, 0, 0);
      ctx.fillStyle = DARKEN;
      ctx.fillRect(bounds.x, bounds.y, bounds.width, bounds.height);
      ctx.restore();
      for (const fold of folds) {
        if (open) {
          inMap();
          Minimap.paintFoldTrack(ctx, fold, open, scale);
          continue;
        }
        if (!fold.texture) {
          continue;
        }
        const look = new Image();
        look.addEventListener("load", () => {
          inMap();
          Minimap.paintFold(ctx, fold, look, scale);
        });
        look.src = fold.texture;
      }
    }
    return { image, bounds };
  }

  /**
   * A fold unfolded (in map px) as a track: its wall plain and dark, its road light
   * (where a kart drives, read every FOLD_CELL px), its outline in its neon, thicker
   * along the roof's edge (where the road goes over, down the wall)
   */
  private static paintFoldTrack(
    ctx: CanvasRenderingContext2D,
    fold: AntiGravityFold,
    open: (x: number, y: number) => boolean,
    scale: number
  ) {
    const [fx, fy] = fold.from;
    const dx = fold.to[0] - fx;
    const dy = fold.to[1] - fy;
    const length = Math.hypot(dx, dy);
    if (!length) {
      return;
    }
    const ex = dx / length;
    const ey = dy / length;
    ctx.save();
    // (its frame: x along the edge from `from`, y outward: the edge's right)
    ctx.translate(fx, fy);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = FOLD_WALL;
    ctx.fillRect(0, 0, length, fold.depth);
    ctx.beginPath();
    for (let v = 0; v < fold.depth; v += FOLD_CELL) {
      for (let u = 0; u < length; u += FOLD_CELL) {
        const cu = u + FOLD_CELL / 2;
        const cv = v + FOLD_CELL / 2;
        if (open(fx + ex * cu - ey * cv, fy + ey * cu + ex * cv)) {
          // (a hair larger: no seams between the cells)
          ctx.rect(u, v, FOLD_CELL + 0.2, FOLD_CELL + 0.2);
        }
      }
    }
    ctx.fillStyle = FOLD_ROAD;
    ctx.fill();
    ctx.strokeStyle = fold.neon ?? ACCENT;
    ctx.lineWidth = 1.5 / scale;
    ctx.strokeRect(0, 0, length, fold.depth);
    ctx.lineWidth = 3 / scale;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length, 0);
    ctx.stroke();
    ctx.restore();
  }

  /** A fold unfolded (in map px): its image along its edge, darker, its neon round */
  private static paintFold(
    ctx: CanvasRenderingContext2D,
    fold: AntiGravityFold,
    look: CanvasImageSource,
    scale: number
  ) {
    const dx = fold.to[0] - fold.from[0];
    const dy = fold.to[1] - fold.from[1];
    const length = Math.hypot(dx, dy);
    if (!length) {
      return;
    }
    ctx.save();
    // (its frame: x along the edge from `from`, y outward: the edge's right)
    ctx.translate(fold.from[0], fold.from[1]);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.drawImage(look, 0, 0, length, fold.depth);
    ctx.fillStyle = DARKEN;
    ctx.fillRect(0, 0, length, fold.depth);
    ctx.strokeStyle = fold.neon ?? ACCENT;
    ctx.lineWidth = 1.5 / scale;
    ctx.strokeRect(0, 0, length, fold.depth);
    ctx.restore();
  }

  static readonly ACCENT = ACCENT;
}

/**
 * An arena mini-map's frame (map px): the arena's round (a margin on), its folds
 * unfolded beside it
 */
export function arenaBounds(
  arena: { x: number; y: number; radius: number },
  folds: readonly AntiGravityFold[] = []
): MinimapBounds {
  const margin = arena.radius * 1.08;
  let x0 = arena.x - margin;
  let y0 = arena.y - margin;
  let x1 = arena.x + margin;
  let y1 = arena.y + margin;
  for (const fold of folds) {
    const dx = fold.to[0] - fold.from[0];
    const dy = fold.to[1] - fold.from[1];
    const length = Math.hypot(dx, dy) || 1;
    // (outward: the edge's right, map y down)
    const nx = (-dy / length) * fold.depth;
    const ny = (dx / length) * fold.depth;
    for (const [px, py] of [fold.from, fold.to]) {
      x0 = Math.min(x0, px, px + nx);
      y0 = Math.min(y0, py, py + ny);
      x1 = Math.max(x1, px, px + nx);
      y1 = Math.max(y1, py, py + ny);
    }
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
