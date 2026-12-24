import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from "@angular/core";
import { HubService } from "../../../engine/hub/hub.service";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";
import { PadButtonComponent } from "../../../shared/pad-key/pad-key.component";

/**
 * Sous l'eau : où est le kart entre le fond et la surface, et les deux touches qui le
 * montent et le descendent. En course, la hauteur de la route devant lui, et une flèche
 * qui s'allume quand il faut monter ou descendre.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-dive-hud",
  imports: [TranslatePipe, PadButtonComponent],
  template: `
    @if (hub.diveHud(); as hud) {
      <div
        class="gauge"
        role="img"
        [attr.aria-label]="'hud.dive.depth' | t"
        [class.up]="hud.way === 1"
        [class.down]="hud.way === -1">
        <svg
          class="arrow"
          viewBox="0 0 24 14"
          aria-hidden="true">
          <path d="M4 11l8-8 8 8" />
        </svg>
        <span class="tube">
          @if (hud.aim !== null) {
            <i
              class="aim"
              [style.bottom.%]="hud.aim * 100"></i>
          }
          <i
            class="at"
            [style.bottom.%]="hud.at * 100"></i>
        </span>
        <svg
          class="arrow low"
          viewBox="0 0 24 14"
          aria-hidden="true">
          <path d="M4 3l8 8 8-8" />
        </svg>
      </div>
      @if (!touch()) {
        <div class="keys">
          <span class="key">
            @if (pad.active()) {
              <app-pad-button glyph="RB" />
            } @else {
              <kbd>{{ "key.space" | t }}</kbd>
            }
            {{ "hud.dive.up" | t }}
          </span>
          @if (hud.way !== 0) {
            <b role="status">{{
              (hud.way === 1 ? "hud.dive.higher" : "hud.dive.lower") | t
            }}</b>
          }
          <span class="key">
            @if (pad.active()) {
              <app-pad-button glyph="LB" />
            } @else {
              <kbd>C</kbd>
            }
            {{ "hud.dive.down" | t }}
          </span>
        </div>
      }
    }
  `,
  styleUrl: "./dive-hud.component.scss",
})
export class DiveHudComponent {
  readonly hub = inject(HubService);
  readonly pad = inject(GamepadService);
  /** Au toucher : la jauge seule, ses touches sont des boutons */
  readonly touch = input(false);
}
