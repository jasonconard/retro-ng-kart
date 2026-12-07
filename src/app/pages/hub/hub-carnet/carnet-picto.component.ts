import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { CarnetPicto } from "../../../engine/hub/carnet/carnet-catalog";

/** The pictos' line drawings (48 × 48, strokes; `fill` the filled bits) */
const PICTOS: Record<CarnetPicto, { lines: string; fill?: string }> = {
  cow: {
    lines:
      "M15 18h20a5 5 0 0 1 5 5v7a3 3 0 0 1-3 3H17a5 5 0 0 1-5-5v-6M5 16h10v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM6 16l-2-5M14 16l2-5M18 33v7M23 33v7M31 33v7M36 33v7M40 22c4 1 4 6 3 10M5 23h10",
    fill: "M22 19h7a3 3 0 0 1-3 5h-3zM31 26a3 3 0 1 1 0.1 0z",
  },
  sheep: {
    lines:
      "M15 20a5 5 0 0 1 8-3a5 5 0 0 1 8 0a5 5 0 0 1 7 4a5 5 0 0 1-1 9a5 5 0 0 1-7 3a5 5 0 0 1-8 0a5 5 0 0 1-7-4a5 5 0 0 1 0-9zM10 20a5 6 0 1 0 0.1 0zM5 21l-2-1M15 21l2-1M19 34v6M25 35v5M31 35v5M36 32v7",
    fill: "M8 25a1.2 1.2 0 1 0 0.1 0z",
  },
  pig: {
    lines:
      "M14 22c2-6 8-9 14-9c8 0 13 5 13 12s-5 11-13 11c-6 0-12-3-14-8M9 21h5v8H9a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2zM19 15l2-6l4 5M20 35v5M35 34v6M41 22c3-1 4-4 2-6c-2 0-2 3 0 3",
    fill: "M10 24h1v2h-1zM18 20a1.3 1.3 0 1 0 0.1 0z",
  },
  gull: {
    lines:
      "M3 19c6-5 13-5 18 2c2-1 4-1 6 0c5-7 12-7 18-2M19 22c1 4 3 6 5 6s4-2 5-6M24 28v3M21 31h6",
  },
  crow: {
    lines:
      "M12 26c0-7 5-12 12-12c5 0 8 3 8 7l6 2l-6 2c-1 6-6 10-12 10l-8 6c0-4 1-7 2-9c-1-2-2-4-2-6zM22 33v7M27 32v8M19 40h12",
    fill: "M30 19a1.2 1.2 0 1 0 0.1 0z",
  },
  sparrow: {
    lines:
      "M13 27c0-7 5-12 11-12s10 4 10 9l5 1l-5 2c-1 6-6 9-12 9h-4l-8 4l3-6c0-2 0-5 0-7zM16 25c4 0 8 2 10 6M22 33v6M27 33v6",
    fill: "M29 20a1.2 1.2 0 1 0 0.1 0z",
  },
  butterfly: {
    lines:
      "M24 17c-3-7-15-10-16-2c-1 6 7 10 16 10c9 0 17-4 16-10c-1-8-13-5-16 2zM24 25c-6 0-12 4-10 9c2 4 8 2 10-4c2 6 8 8 10 4c2-5-4-9-10-9zM24 14v22M24 14c-1-4-4-6-6-7M24 14c1-4 4-6 6-7",
  },
  fish: {
    lines:
      "M5 24c6-8 18-10 28-3l9-6v18l-9-6c-10 7-22 5-28-3zM22 17c2 3 2 11 0 14",
    fill: "M12 21a1.6 1.6 0 1 0 0.1 0z",
  },
  crab: {
    lines:
      "M14 27a10 7 0 1 0 20 0a10 7 0 1 0-20 0zM21 20v-5M27 20v-5M15 24l-6-5M9 19l-3-5M9 19l5-2M33 24l6-5M39 19l3-5M39 19l-5-2M16 31l-6 3M18 33l-5 6M32 31l6 3M30 33l5 6",
    fill: "M20 14a1.5 1.5 0 1 0 0.1 0zM28 14a1.5 1.5 0 1 0 0.1 0z",
  },
  wisp: {
    lines:
      "M24 16c5 0 9 4 9 9s-4 9-9 9s-9-4-9-9s4-9 9-9zM16 31c-4 4-9 5-12 3M15 26c-3 1-6 1-8-1M38 12l2 2M40 22h3M35 36l2 2",
    fill: "M24 21a4 4 0 1 0 0.1 0z",
  },
};

/** An animal's picto (the notebook's Faune tab): white lines, a few filled bits */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-carnet-picto",
  template: `
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true">
      <path
        class="lines"
        [attr.d]="shape().lines" />
      @if (shape().fill; as fill) {
        <path
          class="fill"
          [attr.d]="fill" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      width: 1em;
      height: 1em;
    }
    svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .lines {
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .fill {
      fill: currentColor;
    }
  `,
})
export class CarnetPictoComponent {
  readonly picto = input.required<CarnetPicto>();
  readonly shape = computed(() => PICTOS[this.picto()]);
}
