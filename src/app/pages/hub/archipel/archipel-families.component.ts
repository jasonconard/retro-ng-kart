import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from "@angular/core";
import { IconComponent } from "../../../menu/ui/icon.component";
import { TextKey, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { after } from "./build-panel";

export interface FamilyChip<T extends string> {
  id: T;
  label: TextKey;
  /** Combien elle en a, si son texte le dit */
  n?: number;
}

/**
 * Les familles d'un tiroir de la construction ; sur un téléphone couché, un seul bouton
 * passe de l'une à l'autre
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-archipel-families",
  template: `
    <div class="families">
      <span
        class="pad-key"
        aria-hidden="true"
        >LT</span
      >
      @for (one of families(); track one.id) {
        <button
          type="button"
          data-sfx="move"
          [class.on]="current() === one.id"
          [attr.aria-pressed]="current() === one.id"
          (click)="picked.emit(one.id)">
          {{ one.label | t: { n: one.n } }}
        </button>
      }
      <span
        class="pad-key"
        aria-hidden="true"
        >RT</span
      >
    </div>
    <button
      class="next-family"
      type="button"
      data-sfx="move"
      [attr.aria-label]="'arch.family.next' | t"
      (click)="next()">
      <app-icon name="layout-grid" />
    </button>
  `,
  styleUrl: "./archipel-families.component.scss",
  imports: [IconComponent, TranslatePipe],
})
export class ArchipelFamiliesComponent<T extends string> {
  readonly families = input.required<readonly FamilyChip<T>[]>();
  readonly current = input.required<T>();
  readonly picked = output<T>();

  next() {
    const ids = this.families().map(({ id }) => id);
    this.picked.emit(after(ids, this.current(), 1));
  }
}
