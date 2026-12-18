import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  viewChild,
} from "@angular/core";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";

/** The pointer's way out (ms, before its discovery's end: faded) */
const TOAST_OUT = 450;

/**
 * An animal's or a place's discovery: a small triangle by the kart pointing where it
 * is, as long as its toast shows (the hub puts it on its ring round the kart and turns
 * it each frame: hub.service.ts aimPointer). Never the focus, nothing to press.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-carnet-pointer",
  template: `
    @if (carnet.toast(); as toast) {
      @if (toast.at || toast.place) {
        @for (t of [toast]; track t) {
          <i
            #pointer
            class="pointer"
            aria-hidden="true">
            <svg
              viewBox="0 0 20 20"
              [style.animation-delay]="'0s, ' + (t.time - out) + 'ms, 0s'">
              <path d="M10 2.5 17.5 16.5 10 13.4 2.5 16.5Z" />
            </svg>
          </i>
        }
      }
    }
  `,
  styles: `
    :host {
      position: fixed;
      z-index: 6;
      top: 0;
      left: 0;
      width: 0;
      height: 0;
      pointer-events: none;
    }
    /* (placed by the hub: hidden until its first frame) */
    .pointer {
      position: absolute;
      top: -11px;
      left: -11px;
      width: 22px;
      height: 22px;
      visibility: hidden;
      will-change: transform;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
      filter: drop-shadow(0 0 5px rgba(61, 240, 255, 0.7));
      transform-origin: 50% 60%;
      animation:
        pointer-in 0.25s ease-out,
        pointer-out 0.45s ease-in forwards,
        pointer-beat 1.1s ease-in-out infinite;
    }
    path {
      fill: #ffc83d;
      stroke: rgba(20, 20, 31, 0.94);
      stroke-width: 2;
      stroke-linejoin: round;
      paint-order: stroke;
    }
    @keyframes pointer-in {
      from {
        opacity: 0;
      }
    }
    @keyframes pointer-out {
      to {
        opacity: 0;
      }
    }
    @keyframes pointer-beat {
      50% {
        transform: translateY(-3px) scale(1.12);
      }
    }
    @media (max-height: 520px) {
      .pointer {
        top: -9px;
        left: -9px;
        width: 18px;
        height: 18px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      svg {
        animation:
          pointer-in 0.25s ease-out,
          pointer-out 0.45s ease-in forwards;
      }
    }
  `,
})
export class CarnetPointerComponent {
  readonly carnet = inject(CarnetService);
  readonly out = TOAST_OUT;
  private readonly pointer = viewChild<ElementRef<HTMLElement>>("pointer");

  constructor() {
    // (the hub moves the triangle itself)
    effect((onCleanup) => {
      const pointer = this.pointer()?.nativeElement ?? null;
      this.carnet.pointerSlot = pointer;
      onCleanup(() => {
        if (this.carnet.pointerSlot === pointer) {
          this.carnet.pointerSlot = null;
        }
      });
    });
  }
}
