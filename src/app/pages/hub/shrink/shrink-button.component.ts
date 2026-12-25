import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { ControlsKey } from "../../../engine/enums/controls";
import { HubService } from "../../../engine/hub/hub.service";
import { ControlsService } from "../../../engine/services/controls.service";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";
import { PadButtonComponent } from "../../../shared/pad-key/pad-key.component";

/**
 * Rapetisser (hub/progression/shrink.ts), une fois gagné : le bouton tactile, ou la
 * touche à presser. Son anneau : le temps petit qui reste, puis l'attente.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-shrink-button",
  imports: [TranslatePipe, PadButtonComponent],
  template: `
    @if (hub.shrinkHud(); as hud) {
      @if (touch()) {
        <button
          class="ring"
          type="button"
          data-sfx="none"
          [class.small]="hud.small"
          [class.ready]="ready()"
          [class.waiting]="hud.waiting"
          [style.--gauge]="hud.gauge"
          [attr.aria-label]="label() | t"
          (touchstart)="press($event, true)"
          (touchend)="press($event, false)"
          (touchcancel)="press($event, false)">
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true">
            <path [attr.d]="arrows()" />
          </svg>
        </button>
      } @else {
        <div
          class="ring"
          [class.small]="hud.small"
          [class.ready]="ready()"
          [class.waiting]="hud.waiting"
          [style.--gauge]="hud.gauge">
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true">
            <path [attr.d]="arrows()" />
          </svg>
        </div>
        <span class="key">
          @if (pad.active()) {
            <app-pad-button glyph="X" />
          } @else {
            <kbd>E</kbd>
          }
          {{ label() | t }}
        </span>
      }
    }
  `,
  styleUrl: "./shrink-button.component.scss",
})
export class ShrinkButtonComponent {
  readonly hub = inject(HubService);
  readonly pad = inject(GamepadService);
  private readonly controls = inject(ControlsService);
  readonly touch = input(false);

  readonly ready = computed(() => {
    const hud = this.hub.shrinkHud();
    return !!hud && !hud.small && hud.gauge >= 1;
  });
  readonly label = computed(() =>
    this.hub.shrinkHud()?.small ? "island.touch.grow" : "island.touch.shrink"
  );
  /** Deux flèches : vers le milieu (rapetisser), vers les coins (regrandir) */
  readonly arrows = computed(() =>
    this.hub.shrinkHud()?.small
      ? "M14 10l6-6M15 4h5v5M10 14l-6 6M4 15v5h5"
      : "M20 4l-6 6M14 5v5h5M4 20l6-6M5 14h5v5"
  );

  press(event: Event, pressed: boolean) {
    event.preventDefault();
    this.controls.touchButton(ControlsKey.shrink, pressed);
  }
}
