import { Point } from "../models/point";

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

  /** An arena: its map seen from above, cut round, darker */
  static arenaBackground(
    map: CanvasImageSource,
    arena: { x: number; y: number; radius: number },
    touch: boolean
  ): { image: HTMLCanvasElement; bounds: MinimapBounds } {
    const size = touch ? SIZE_TOUCH : SIZE;
    const margin = arena.radius * 1.08;
    const bounds = {
      x: arena.x - margin,
      y: arena.y - margin,
      width: margin * 2,
      height: margin * 2,
    };
    const ratio = Math.min(window.devicePixelRatio, 2);
    const image = document.createElement("canvas");
    image.width = size * ratio;
    image.height = size * ratio;
    const ctx = image.getContext("2d");
    if (ctx) {
      ctx.scale(ratio, ratio);
      const inner = size - 2 * PADDING;
      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, inner / 2 + 4, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(
        map,
        bounds.x,
        bounds.y,
        bounds.width,
        bounds.height,
        PADDING,
        PADDING,
        inner,
        inner
      );
      ctx.fillStyle = "rgba(10, 10, 18, 0.25)";
      ctx.fillRect(0, 0, size, size);
      ctx.restore();
    }
    return { image, bounds };
  }

  static readonly ACCENT = ACCENT;
}
