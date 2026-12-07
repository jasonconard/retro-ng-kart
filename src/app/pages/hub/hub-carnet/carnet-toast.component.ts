import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import {
  CarnetService,
  TOAST_TIME,
} from "../../../engine/hub/carnet/carnet.service";
import { CarnetPictoComponent } from "./carnet-picto.component";

/**
 * « Nouvelle découverte ! » (C04): top centre, in place of the place's banner, far from
 * the thumbs; 3 s, no button, never the focus. Slides down, a bar runs out.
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
          aria-live="polite">
          @if (t.thumb) {
            <img
              class="pic"
              [src]="t.thumb"
              alt="" />
          } @else if (t.picto) {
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
            [style.animation-duration.ms]="time"></i>
        </div>
      }
    }
  `,
  styles: `
    :host {
      position: absolute;
      z-index: 26;
      top: calc(max(12px, env(safe-area-inset-top)) + 56px);
      left: 50%;
      width: min(380px, calc(100% - 2 * 120px));
      transform: translateX(-50%);
      pointer-events: none;
    }
    .toast {
      position: relative;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 7px 14px 9px 7px;
      overflow: hidden;
      border: 2px solid #ffc83d;
      border-radius: 14px;
      background: rgba(20, 20, 31, 0.94);
      box-shadow: 0 8px 22px rgba(10, 10, 18, 0.5);
      color: #f5f2fa;
      font-family: "Space Grotesk", system-ui, sans-serif;
      animation: toast-in 0.2s ease-out;
    }
    @keyframes toast-in {
      from {
        opacity: 0;
        transform: translateY(-24px);
      }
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
        top: calc(max(8px, env(safe-area-inset-top)) + 44px);
      }
      b {
        font-size: 14px;
      }
    }
  `,
})
export class CarnetToastComponent {
  readonly carnet = inject(CarnetService);
  readonly time = TOAST_TIME;
}
