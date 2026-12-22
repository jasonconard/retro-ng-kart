import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { GamepadService } from "../../engine/services/gamepad.service";
import { PAD_MAP } from "../../pages/settings/settings-rows";
import { EN_KEY_ACTIONS } from "../../pages/settings/settings-rows-en";
import { I18nService, TranslatePipe } from "../i18n/i18n.service";
import { PadButtonComponent } from "./pad-key.component";

/**
 * The game pad's help: is one connected (its name), a small drawing of a pad and its
 * buttons, action by action (the Paramètres page, the island's pause menu).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-pad-help",
  imports: [PadButtonComponent, TranslatePipe],
  template: `
    <p
      class="pad-status"
      [class.on]="pad.connected()"
      role="status">
      <i aria-hidden="true"></i>
      @if (pad.padId(); as id) {
        <span
          >{{ "pad.connected" | t }} <b>{{ id }}</b>
          {{ "pad.connectedEnd" | t }}</span
        >
      } @else {
        <span>{{ "pad.none" | t }}</span>
      }
    </p>
    <div class="pad-map">
      @if (!compact()) {
        <!-- A pad seen from above: its shoulders, sticks, cross and buttons -->
        <svg
          class="pad-drawing"
          viewBox="0 0 200 120"
          aria-hidden="true">
          <path
            class="pad-body"
            d="M50 20h100c22 0 34 14 40 40l8 34c4 18-14 28-26 16l-22-22H50l-22 22c-12 12-30 2-26-16l8-34c6-26 18-40 40-40z" />
          <rect
            class="pad-shoulder-l"
            x="36"
            y="8"
            width="38"
            height="10"
            rx="5" />
          <rect
            class="pad-shoulder-r"
            x="126"
            y="8"
            width="38"
            height="10"
            rx="5" />
          <text
            x="55"
            y="16">
            LB · LT
          </text>
          <text
            x="145"
            y="16">
            RB · RT
          </text>
          <circle
            class="pad-stick"
            cx="58"
            cy="46"
            r="11" />
          <text
            x="58"
            y="49">
            L
          </text>
          <path
            class="pad-dpad"
            d="M73 66h8v8h8v8h-8v8h-8v-8h-8v-8h8z" />
          <circle
            class="pad-stick"
            cx="124"
            cy="80"
            r="11" />
          <text
            x="124"
            y="83">
            R
          </text>
          <circle
            class="pad-a"
            cx="146"
            cy="56"
            r="7" />
          <circle
            class="pad-b"
            cx="158"
            cy="44"
            r="7" />
          <circle
            class="pad-x"
            cx="134"
            cy="44"
            r="7" />
          <circle
            class="pad-y"
            cx="146"
            cy="32"
            r="7" />
          <text
            x="146"
            y="59">
            A
          </text>
          <text
            x="158"
            y="47">
            B
          </text>
          <text
            x="134"
            y="47">
            X
          </text>
          <text
            x="146"
            y="35">
            Y
          </text>
          <rect
            class="pad-small"
            x="84"
            y="36"
            width="12"
            height="7"
            rx="3" />
          <rect
            class="pad-small"
            x="104"
            y="36"
            width="12"
            height="7"
            rx="3" />
        </svg>
      }
      <ul class="pad-lines">
        @for (line of lines(); track line.action) {
          <li>
            <span class="pad-buttons">
              @for (glyph of line.buttons; track glyph) {
                <app-pad-button [glyph]="glyph" />
              }
            </span>
            <span>{{ line.action }}</span>
          </li>
        }
      </ul>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .pad-status {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0;
      font-size: 14px;
      opacity: 0.85;
      i {
        flex: none;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: #777;
      }
      &.on i {
        background: #3fa34d;
        box-shadow: 0 0 8px #3fa34d;
      }
    }
    .pad-map {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 16px;
    }
    .pad-drawing {
      flex: none;
      width: 200px;
      max-width: 100%;
      font-size: 7px;
      font-weight: 700;
      text-anchor: middle;
      text {
        fill: #fff;
      }
      .pad-body {
        fill: #2a2c34;
        stroke: rgba(255, 255, 255, 0.25);
      }
      .pad-shoulder-l,
      .pad-shoulder-r,
      .pad-small,
      .pad-dpad {
        fill: #444855;
      }
      .pad-stick {
        fill: #1b1c22;
        stroke: #555;
        stroke-width: 2;
      }
      .pad-a {
        fill: #3fa34d;
      }
      .pad-b {
        fill: #d6403a;
      }
      .pad-x {
        fill: #2f7ad6;
      }
      .pad-y {
        fill: #e0b21f;
      }
    }
    .pad-lines {
      display: grid;
      flex: 1;
      gap: 6px;
      min-width: 220px;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 14px;
      li {
        display: flex;
        align-items: center;
        gap: 10px;
      }
    }
    .pad-buttons {
      display: inline-flex;
      flex: none;
      gap: 4px;
      min-width: 96px;
    }
  `,
})
export class PadHelpComponent {
  readonly pad = inject(GamepadService);
  /** Without the drawing (the pause menu) */
  readonly compact = input(false);
  private readonly i18n = inject(I18nService);
  /** The buttons' actions, in the game's language */
  readonly lines = computed(() =>
    this.i18n.language() === "en"
      ? PAD_MAP.map((line) => ({
          ...line,
          action: EN_KEY_ACTIONS[line.action] ?? line.action,
        }))
      : PAD_MAP
  );
}
