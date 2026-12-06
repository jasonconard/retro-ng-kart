import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { IconComponent } from "./icon.component";

export interface KeyHint {
  key: string;
  label: string;
}

/**
 * Frame of the menu screens: top bar (back, mode, steps), the content, and the
 * bottom bar (keyboard hints on desktop, main button).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-menu-screen",
  imports: [IconComponent],
  template: `
    <div class="screen">
      <header class="screen-top">
        <button
          class="round-btn"
          type="button"
          title="Retour (Échap)"
          data-sfx="back"
          (click)="back.emit()">
          <app-icon name="arrow-left" />
        </button>
        <div class="screen-mode">
          <span class="eyebrow">{{ eyebrow() }}</span>
          <span class="screen-mode-name">{{ title() }}</span>
        </div>
        @if (steps().length) {
          <ol
            class="steps"
            [attr.aria-label]="'Étape ' + (current() + 1)">
            @for (step of stepItems(); track $index) {
              <li
                class="step"
                [class]="step.state">
                <span class="step-num">{{ $index + 1 }}</span>
                <span class="step-label">{{ step.label }}</span>
              </li>
            }
          </ol>
        }
      </header>

      <div class="screen-body">
        <ng-content />
      </div>

      <footer class="screen-foot">
        <div class="keys">
          @for (hint of keys(); track hint.key) {
            <span class="key-hint">
              <kbd>{{ hint.key }}</kbd> {{ hint.label }}
            </span>
          }
        </div>
        <div class="foot-actions">
          <ng-content select="[foot-secondary]" />
          @if (primaryLabel()) {
            <button
              class="btn-primary"
              type="button"
              [disabled]="primaryDisabled()"
              data-sfx="confirm"
              (click)="primary.emit()">
              {{ primaryLabel() }}
              <app-icon [name]="primaryIcon()" />
            </button>
          }
        </div>
      </footer>
    </div>
  `,
})
export class MenuScreenComponent {
  /** Small text above the title (mode, choices made) */
  readonly eyebrow = input("");
  readonly title = input.required<string>();
  readonly steps = input<string[]>([]);
  /** Index of the current step */
  readonly current = input(0);
  /** Labels of the steps already done (e.g. the driver's name) */
  readonly done = input<string[]>([]);
  readonly keys = input<KeyHint[]>([]);
  readonly primaryLabel = input("");
  readonly primaryIcon = input("arrow-right");
  readonly primaryDisabled = input(false);

  readonly back = output<void>();
  readonly primary = output<void>();

  readonly stepItems = computed(() =>
    this.steps().map((label, i) => ({
      label: i < this.current() ? (this.done()[i] ?? label) : label,
      state: this.stepState(i),
    }))
  );

  private stepState(index: number): string {
    if (index < this.current()) {
      return "done";
    }
    return index === this.current() ? "current" : "next";
  }
}
