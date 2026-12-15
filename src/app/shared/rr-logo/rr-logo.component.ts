import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/**
 * The Roam Riders logo: the compass emblem, "ROAM / RIDERS" and the slogan (always in
 * English). Sized by its font-size (the emblem and the words follow).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-rr-logo",
  template: `
    <svg
      class="emblem"
      viewBox="0 0 100 100"
      aria-hidden="true">
      <defs>
        <linearGradient
          id="rr-gold"
          x1="0"
          y1="0"
          x2="0"
          y2="1">
          <stop
            offset="0"
            stop-color="#ffe27a" />
          <stop
            offset="0.45"
            stop-color="#ffc83d" />
          <stop
            offset="1"
            stop-color="#ff9f1c" />
        </linearGradient>
      </defs>
      <circle
        cx="50"
        cy="50"
        r="47"
        fill="#1b1206" />
      <circle
        cx="50"
        cy="50"
        r="42"
        fill="url(#rr-gold)" />
      <circle
        cx="50"
        cy="50"
        r="33"
        fill="#0e1c2c" />
      <path
        d="M50 14 L57 43 L86 50 L57 57 L50 86 L43 57 L14 50 L43 43 Z"
        fill="url(#rr-gold)"
        stroke="#1b1206"
        stroke-width="2.5"
        stroke-linejoin="round" />
      <circle
        cx="50"
        cy="50"
        r="9"
        fill="#0e1c2c"
        stroke="#1b1206"
        stroke-width="2" />
      <circle
        cx="50"
        cy="50"
        r="5"
        fill="#35d6ff" />
    </svg>
    <span class="words">
      <span class="roam">ROAM</span>
      <span class="riders">RIDERS</span>
      @if (slogan()) {
        <span class="slogan">Race Your Own Way</span>
      }
    </span>
  `,
  styles: `
    @use "../../../styles/rr" as *;
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.35em;
      font-size: 64px;
      line-height: 0.9;
      filter: drop-shadow(0 0.06em 0.12em rgba(0, 0, 0, 0.55));
    }
    .emblem {
      width: 1.7em;
      height: 1.7em;
      flex: none;
    }
    .words {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
    }
    .roam,
    .riders {
      @include rr-display(1em);
      -webkit-text-stroke: 0.035em $rr-ink;
      paint-order: stroke fill;
    }
    .roam {
      color: #f2f8ff;
    }
    .riders {
      @include rr-gold-text;
      -webkit-text-stroke: 0;
      filter: drop-shadow(0 0.03em 0 $rr-ink);
    }
    .slogan {
      @include rr-display(0.24em);
      margin-top: 0.4em;
      letter-spacing: 0.32em;
      text-transform: uppercase;
      color: $rr-cyan;
      text-shadow: 0 0 0.4em rgba(53, 214, 255, 0.6);
    }
  `,
})
export class RrLogoComponent {
  /** The slogan under the name */
  readonly slogan = input(true);
}
