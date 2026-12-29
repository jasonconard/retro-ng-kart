import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { GamepadService } from "../../engine/services/gamepad.service";
import { I18nService } from "../i18n/i18n.service";

/** The keys named in French, their English name (« Échap » → « Esc ») */
const EN_KEYS: Record<string, string> = {
  Échap: "Esc",
  Entrée: "Enter",
  Espace: "Space",
  Maj: "Shift",
};

/** A pad's button, drawn: the face buttons, the shoulders, Start, Select, the cross */
export type PadGlyph =
  | "A"
  | "B"
  | "X"
  | "Y"
  | "LB"
  | "RB"
  | "LT"
  | "RT"
  | "LB RB"
  | "Start"
  | "Select"
  | "cross"
  | "L"
  | "R";

/**
 * The pad's button that does what a keyboard key does in the menus (its hint), null:
 * the key has no button (the hint hidden while playing with a pad).
 */
export function padGlyph(key: string): PadGlyph | null {
  switch (key) {
    case "↵":
    case "Entrée":
    case "Enter":
      return "A";
    case "Échap":
    case "Esc":
      return "B";
    case "Tab":
      return "LB RB";
    case "C":
      return "Y";
    case "E":
    case "F":
      return "X";
    case "R":
      return "Y";
    case "Espace":
      return "RB";
  }
  return /[←↑→↓]/.test(key) ? "cross" : null;
}

/** A pad's button: a round face button (its colour), a shoulder, Start, the cross */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-pad-button",
  template: `
    @switch (glyph()) {
      @case ("cross") {
        <svg
          class="pad-cross"
          viewBox="0 0 24 24"
          aria-hidden="true">
          <path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" />
        </svg>
      }
      @case ("LB RB") {
        <span class="pad-btn pad-shoulder">LB</span
        ><span class="pad-btn pad-shoulder">RB</span>
      }
      @case ("Start") {
        <span
          class="pad-btn pad-menu"
          title="Start / Menu">
          <svg
            viewBox="0 0 12 12"
            aria-hidden="true">
            <path d="M2 3h8M2 6h8M2 9h8" />
          </svg>
        </span>
      }
      @case ("Select") {
        <span
          class="pad-btn pad-menu"
          title="Select / Vue">
          <svg
            viewBox="0 0 12 12"
            aria-hidden="true">
            <rect
              x="1.5"
              y="1.5"
              width="6"
              height="6" />
            <rect
              x="4.5"
              y="4.5"
              width="6"
              height="6" />
          </svg>
        </span>
      }
      @default {
        <span
          class="pad-btn"
          [class]="'pad-' + glyph()"
          >{{ glyph() }}</span
        >
      }
    }
  `,
  host: {
    class: "pad-glyph",
    "[attr.aria-label]": "label()",
    role: "img",
  },
})
export class PadButtonComponent {
  private readonly i18n = inject(I18nService);
  readonly glyph = input.required<PadGlyph>();
  readonly label = computed(() => {
    const glyph = this.glyph();
    return glyph === "cross"
      ? this.i18n.t("pad.cross")
      : this.i18n.t("pad.button", { glyph });
  });
}

/**
 * A key's hint: the keyboard's key, or the pad's button while a pad is played with
 * (nothing if the pad has none).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-key-cap",
  imports: [PadButtonComponent],
  template: `
    @if (pad(); as glyph) {
      <app-pad-button [glyph]="glyph" />
    } @else {
      <kbd>{{ shown() }}</kbd>
    }
  `,
  host: { style: "display: contents" },
})
export class KeyCapComponent {
  private gamepad = inject(GamepadService);
  private readonly i18n = inject(I18nService);
  readonly key = input.required<string>();
  /** The key's name in the game's language */
  readonly shown = computed(() =>
    this.i18n.language() === "en"
      ? (EN_KEYS[this.key()] ?? this.key())
      : this.key()
  );
  readonly pad = computed(() =>
    this.gamepad.active() ? padGlyph(this.key()) : null
  );
}
