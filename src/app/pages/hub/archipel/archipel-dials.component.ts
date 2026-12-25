import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from "@angular/core";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";
import { Dial } from "./land-catalog";

/**
 * Les curseurs d'un panneau (une forme, un pinceau). `moved` à chaque mouvement,
 * `released` une fois lâchés : le doigt levé, la touche relevée.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-archipel-dials",
  template: `
    @for (dial of dials(); track dial.id) {
      <label>
        <span>{{ dial.label | t }}</span>
        <b>{{
          dial.word ? (dial.word | t: { n: dial.n }) : metres(dial.value)
        }}</b>
        <input
          #range
          type="range"
          [min]="dial.min"
          [max]="dial.max"
          [value]="dial.value"
          [style.--at]="(dial.value - dial.min) / (dial.max - dial.min)"
          [attr.aria-valuetext]="
            dial.word ? (dial.word | t: { n: dial.n }) : metres(dial.value)
          "
          (pointerdown)="hold(range, dial.id)"
          (keydown)="hold(range, dial.id)"
          (input)="moved.emit({ dial, value: range.valueAsNumber })"
          (change)="changed(range, dial.id)"
          (keyup)="drop()"
          (blur)="drop()" />
      </label>
    }
  `,
  styleUrl: "./archipel-dials.component.scss",
  host: {
    "(document:pointerup)": "drop()",
    "(document:pointercancel)": "drop()",
  },
  imports: [TranslatePipe],
})
export class ArchipelDialsComponent<T extends string> {
  readonly dials = input.required<readonly Dial<T>[]>();
  readonly moved = output<{ dial: Dial<T>; value: number }>();
  readonly released = output<void>();

  /** Le curseur tenu, par un doigt ou une touche */
  private held: { range: HTMLInputElement; id: T } | null = null;

  readonly metres = (value: number) => `${Math.round(value)} m`;

  hold(range: HTMLInputElement, id: T) {
    this.held = { range, id };
  }

  /** Changé sans être tenu (un lecteur d'écran) : lâché aussitôt */
  changed(range: HTMLInputElement, id: T) {
    if (!this.held) {
      this.hold(range, id);
      this.drop();
    }
  }

  drop() {
    const { held } = this;
    if (!held) {
      return;
    }
    this.held = null;
    this.released.emit();
    // (un réglage refusé : le bouton revient où il était)
    const dial = this.dials().find(({ id }) => id === held.id);
    if (dial) {
      held.range.value = `${dial.value}`;
    }
  }
}
