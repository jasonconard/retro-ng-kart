import { Point } from "../models/point";

/** A kart on the mini-map: where, its driver's head, its ring's color */
export interface MinimapKart {
  x: number;
  y: number;
  head: HTMLImageElement | null;
  /** "#rrggbb": the ring round the head (the player's, the others') */
  color: string;
  player: boolean;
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
 * The mini-map, a corner of the screen: the track's outline, the karts as their
 * drivers' heads.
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
    touch: boolean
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

  draw(karts: MinimapKart[]) {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    const s = this.size;
    ctx.clearRect(0, 0, s, s);
    // The frame: a rounded square
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(1, 1, s - 2, s - 2, 18);
    ctx.fillStyle = "rgba(10, 10, 18, 0.62)";
    ctx.fill();
    ctx.clip();
    ctx.drawImage(this.background, 0, 0, s, s);
    ctx.restore();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.stroke();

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
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(kart.head, x - r, y - r, r * 2, r * 2);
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

  static readonly ACCENT = ACCENT;
}
