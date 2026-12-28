import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { ControlsKey } from "../../../engine/enums/controls";
import { HubService } from "../../../engine/hub/hub.service";
import { STAND_ARENAS } from "../../../engine/hub/prelude/fair-stands";
import { ControlsService } from "../../../engine/services/controls.service";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";
import { PadButtonComponent } from "../../../shared/pad-key/pad-key.component";

/**
 * Cibler le boss (hub/boss/boss-lock.ts), pendant un combat : le bouton tactile, ou la
 * touche à presser (celle de « Regarder derrière »). Cyan : ciblé.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-boss-lock-button",
  imports: [TranslatePipe, PadButtonComponent],
  template: `
    @if (touch()) {
      <button
        class="ring"
        type="button"
        data-sfx="none"
        [class.on]="hub.lockHud()"
        [attr.aria-pressed]="!!hub.lockHud()"
        [attr.aria-label]="lockLabel() | t"
        (touchstart)="press($event, true)"
        (touchend)="press($event, false)"
        (touchcancel)="press($event, false)">
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true">
          <circle
            cx="12"
            cy="12"
            r="6.5" />
          <path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5" />
        </svg>
      </button>
    } @else {
      <span
        class="key"
        [class.on]="hub.lockHud()">
        @if (pad.active()) {
          <app-pad-button glyph="Y" />
        } @else {
          <kbd>R</kbd>
        }
        {{ (hub.lockHud() ? "island.touch.unlock" : lockLabel()) | t }}
      </span>
    }
  `,
  styleUrl: "./boss-lock-button.component.scss",
})
export class BossLockButtonComponent {
  readonly hub = inject(HubService);
  readonly pad = inject(GamepadService);
  private readonly controls = inject(ControlsService);
  readonly touch = input(false);
  /** Un stand de la kermesse n'est pas un boss : « Cibler », tout court */
  readonly lockLabel = computed(() => {
    const id = this.hub.raceHud()?.boss?.id;
    return STAND_ARENAS.some((arena) => arena.id === id)
      ? "island.touch.lockStand"
      : "island.touch.lock";
  });

  press(event: Event, pressed: boolean) {
    event.preventDefault();
    this.controls.touchButton(ControlsKey.look_back, pressed);
  }
}
