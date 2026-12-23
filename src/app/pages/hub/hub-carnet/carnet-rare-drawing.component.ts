import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { stickerUrl } from "../../../engine/kart3d/stickers";

/**
 * Un animal rare sur sa carte du carnet, sans photo : son autocollant ; le renard blanc,
 * son dessin
 * (the white fox's drawing on its notebook card once seen (design/roam-riders.pen,
 * « 3 · Carnet · animaux rares », « Renard blanc (dessin) »: its facets, white and
 * pale azure, outlined in azure; 100 × 70))
 */
const FACETS: readonly (readonly [d: string, fill: string])[] = [
  // (its brush, its tip; its body, hind and fore legs; neck, head, muzzle, ears, eye)
  ["M70 38l26-24-4 20-12 12z", "#e6f8ff"],
  ["M90 12l9-6-3 16z", "#ffffff"],
  ["M30 34l42-2 8 14-10 8-36-2z", "#f4fcff"],
  ["M64 50l6 4-2 14-5 0z", "#d5eef8"],
  ["M36 50l6 2-2 16-5 0z", "#d5eef8"],
  ["M22 30l14 0 4 16-12 2z", "#ffffff"],
  ["M8 26l14-8 12 8-6 10-16-2z", "#ffffff"],
  ["M0 30l10-4 2 8z", "#e6f8ff"],
  ["M16 20l3-14 6 15z", "#ffffff"],
  ["M23 22l6-13 3 16z", "#e6f8ff"],
  ["M15 27l3-1-1 3z", "#1b3a55"],
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-carnet-rare-drawing",
  template: `
    @if (species() === "renard-blanc") {
      <svg
        viewBox="-1 -1 102 72"
        aria-hidden="true">
        @for (facet of facets; track $index) {
          <path
            [attr.d]="facet[0]"
            [attr.fill]="facet[1]" />
        }
      </svg>
    } @else {
      <img
        [src]="url(species())"
        alt=""
        draggable="false" />
    }
  `,
  styles: `
    :host {
      display: block;
      width: 110px;
      height: 77px;
      filter: drop-shadow(0 0 10px rgba(127, 227, 255, 0.55));
    }
    svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    img {
      display: block;
      height: 100%;
      margin: 0 auto;
      image-rendering: pixelated;
    }
    path {
      stroke: #7fe3ff;
      stroke-width: 0.8;
      stroke-linejoin: round;
    }
  `,
})
export class CarnetRareDrawingComponent {
  readonly species = input.required<string>();
  readonly facets = FACETS;
  readonly url = stickerUrl;
}
