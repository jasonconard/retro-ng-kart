import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  viewChild,
} from "@angular/core";

/** A drop: where it is (px), its depth (0 far .. 1 near) */
export interface Drop {
  x: number;
  y: number;
  depth: number;
}

/** Drops per screen pixel (a 1280×720 screen: about 330 drops) */
const DENSITY = 1 / 2800;
/** Fall speed (px per second) and length (px), far → near */
const SPEED = [700, 1500];
const LENGTH = [8, 26];
const ALPHA = [0.08, 0.3];
/** The wind: px sideways per px down */
const WIND = 0.18;

const lerp = ([a, b]: number[], t: number) => a + (b - a) * t;

/** A drop anywhere on the screen (or above it), at a random depth */
export function randomDrop(width: number, height: number, top = false): Drop {
  return {
    x: Math.random() * (width + height * WIND) - height * WIND,
    y: top ? -Math.random() * height * 0.2 : Math.random() * height,
    depth: Math.random() ** 1.6,
  };
}

/** The drops fallen by `dt` seconds; the ones out of the screen start again above */
export function fall(
  drops: Drop[],
  dt: number,
  width: number,
  height: number
): void {
  for (const [i, drop] of drops.entries()) {
    const dy = lerp(SPEED, drop.depth) * dt;
    drop.y += dy;
    drop.x += dy * WIND;
    if (drop.y - lerp(LENGTH, drop.depth) > height || drop.x > width + 40) {
      drops[i] = randomDrop(width, height, true);
    }
  }
}

/**
 * Rain over a picture: drops all different (place, depth: size, speed and brightness),
 * none repeating. Still drops for the people who reduce the motion.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-rain",
  template: `<canvas
    #canvas
    aria-hidden="true"></canvas>`,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }

    canvas {
      width: 100%;
      height: 100%;
    }
  `,
})
export class RainComponent {
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const canvas = this.canvas().nativeElement;
      const context = canvas.getContext("2d");
      if (!context) {
        return;
      }
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      let drops: Drop[] = [];
      let width = 0;
      let height = 0;

      const resize = () => {
        const ratio = Math.min(window.devicePixelRatio, 2);
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        const count = Math.round(width * height * DENSITY);
        drops = Array.from({ length: count }, () => randomDrop(width, height));
      };

      const draw = () => {
        context.clearRect(0, 0, width, height);
        context.lineCap = "round";
        for (const drop of drops) {
          const length = lerp(LENGTH, drop.depth);
          context.strokeStyle = `rgba(205, 210, 255, ${lerp(ALPHA, drop.depth)})`;
          context.lineWidth = 0.6 + drop.depth * 1.1;
          context.beginPath();
          context.moveTo(drop.x, drop.y);
          context.lineTo(drop.x - length * WIND, drop.y - length);
          context.stroke();
        }
      };

      let last = performance.now();
      let frame = 0;
      const loop = (now: number) => {
        // (a hidden tab: no jump of the drops when it comes back)
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        fall(drops, dt, width, height);
        draw();
        frame = requestAnimationFrame(loop);
      };

      const observer = new ResizeObserver(() => {
        resize();
        draw();
      });
      observer.observe(canvas);
      resize();
      if (still) {
        draw();
      } else {
        frame = requestAnimationFrame(loop);
      }

      destroyRef.onDestroy(() => {
        cancelAnimationFrame(frame);
        observer.disconnect();
      });
    });
  }
}
