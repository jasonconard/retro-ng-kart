import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  viewChild,
} from "@angular/core";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { CarnetPictoComponent } from "./carnet-picto.component";

/** The toast's way out (ms, before its end: faded, lifted; see toast-out) */
export const TOAST_OUT = 450;

/**
 * « Nouvelle découverte ! » (C04): top centre, in place of the place's banner, far from
 * the thumbs; 6.5 s, no button, never the focus. Slides down, a bar runs out, fades
 * away. Its rear-view mirror at its left, a live view of the animal or the place (the
 * hub draws it into the glass's box, transparent here: hub-mirror.ts, hub-place-view.ts).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-carnet-toast",
  imports: [CarnetPictoComponent],
  template: `
    @if (carnet.toast(); as toast) {
      @for (t of [toast]; track t) {
        <div
          class="toast"
          role="status"
          aria-live="polite"
          [class.with-mirror]="(t.at || t.place) && carnet.mirror()"
          [style.animation-delay]="'0s, ' + (t.time - out) + 'ms'">
          @if ((t.at || t.place) && carnet.mirror()) {
            <span class="mirror">
              <i
                #glass
                class="glass"></i>
              @if (t.picto) {
                <span class="badge"
                  ><app-carnet-picto [picto]="t.picto"
                /></span>
              }
            </span>
          }
          <span class="card">
            @if (t.thumb && !(t.place && carnet.mirror())) {
              <!-- (decoded apart: not in the frame it shows in) -->
              <img
                class="pic"
                [src]="t.thumb"
                decoding="async"
                alt="" />
            } @else if (t.picto && !(t.at && carnet.mirror())) {
              <span class="pic picto"
                ><app-carnet-picto [picto]="t.picto"
              /></span>
            }
            <span class="text">
              <span class="eyebrow">{{
                t.regionDone ? "Découverte · région complète !" : t.eyebrow
              }}</span>
              <b>{{ t.name }}</b>
            </span>
            <span class="count">{{ t.count }}</span>
            <i
              class="timer"
              [style.animation-duration.ms]="t.time"></i>
          </span>
        </div>
      }
    }
  `,
  styles: `
    :host {
      position: absolute;
      z-index: 26;
      top: calc(var(--safe-top) + 68px);
      left: 50%;
      width: min(380px, calc(100% - 2 * 120px));
      transform: translateX(-50%);
      pointer-events: none;
    }
    :host:has(.with-mirror) {
      width: min(460px, calc(100% - 2 * 120px));
    }
    .toast {
      display: flex;
      align-items: stretch;
      gap: 10px;
      color: #f5f2fa;
      font-family: "Space Grotesk", system-ui, sans-serif;
      animation:
        toast-in 0.25s ease-out,
        toast-out 0.45s ease-in forwards;
    }
    @keyframes toast-in {
      from {
        opacity: 0;
        transform: translateY(-24px);
      }
    }
    @keyframes toast-out {
      to {
        opacity: 0;
        transform: translateY(-16px);
      }
    }
    .card {
      position: relative;
      display: flex;
      flex: 1;
      align-items: center;
      gap: 12px;
      min-width: 0;
      padding: 7px 14px 9px 7px;
      overflow: hidden;
      border: 2px solid #ffc83d;
      border-radius: 14px;
      background: rgba(20, 20, 31, 0.94);
      box-shadow: 0 8px 22px rgba(10, 10, 18, 0.5);
    }
    .with-mirror .card {
      align-self: center;
      padding-left: 14px;
    }
    /* The rear-view mirror: a dark rim, a neon line, the glass (the canvas under it) */
    .mirror {
      position: relative;
      flex: none;
      width: 160px;
      height: 100px;
      padding: 3px;
      border: 2px solid #3df0ff;
      border-radius: 14px;
      box-shadow:
        0 0 0 3px rgba(20, 20, 31, 0.94),
        0 0 14px rgba(61, 240, 255, 0.55),
        0 8px 22px rgba(10, 10, 18, 0.45);
    }
    .glass {
      position: absolute;
      inset: 3px;
      border-radius: 10px;
      /* (a glint across the glass) */
      background: linear-gradient(
        118deg,
        transparent 30%,
        rgba(255, 255, 255, 0.12) 37%,
        transparent 44%
      );
      box-shadow: inset 0 0 0 1px rgba(10, 10, 18, 0.6);
    }
    .badge {
      position: absolute;
      left: -8px;
      bottom: -8px;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 30px;
      height: 30px;
      border: 2px solid #ffc83d;
      border-radius: 50%;
      background: #1d2a4a;
      font-size: 18px;
    }
    .pic {
      flex: none;
      width: 64px;
      height: 38px;
      border-radius: 7px;
      object-fit: cover;
    }
    .picto {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 38px;
      border-radius: 50%;
      background: #1d2a4a;
      font-size: 26px;
    }
    .text {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .eyebrow {
      color: #ffc83d;
      font-family: "Press Start 2P", monospace;
      font-size: 7px;
      text-transform: uppercase;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    b {
      overflow: hidden;
      font-family: "Unbounded", "Space Grotesk", sans-serif;
      font-size: 16px;
      font-weight: 800;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .count {
      color: #8c89a3;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }
    .timer {
      position: absolute;
      left: 0;
      bottom: 0;
      width: 100%;
      height: 3px;
      background: #ffc83d;
      transform-origin: left;
      animation: run-out linear forwards;
    }
    @keyframes run-out {
      to {
        transform: scaleX(0);
      }
    }
    @media (max-height: 520px) {
      :host {
        top: calc(var(--safe-top) + 52px);
      }
      b {
        font-size: 14px;
      }
      .mirror {
        width: 128px;
        height: 80px;
      }
    }
  `,
})
export class CarnetToastComponent {
  readonly carnet = inject(CarnetService);
  readonly out = TOAST_OUT;
  private readonly glass = viewChild<ElementRef<HTMLElement>>("glass");

  constructor() {
    // (the hub draws the mirror into the glass's box)
    effect((onCleanup) => {
      const glass = this.glass()?.nativeElement ?? null;
      this.carnet.mirrorSlot = glass;
      onCleanup(() => {
        if (this.carnet.mirrorSlot === glass) {
          this.carnet.mirrorSlot = null;
        }
      });
    });
  }
}
