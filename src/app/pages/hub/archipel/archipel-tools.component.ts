import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from "@angular/core";
import { IconComponent } from "../../../menu/ui/icon.component";
import { TextKey, TranslatePipe } from "../../../shared/i18n/i18n.service";

export interface ToolTile<T extends string> {
  id: T;
  icon: string;
  label: TextKey;
}

/** Les quatre outils d'un onglet de la construction, à gauche de l'île */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-archipel-tools",
  template: `
    <nav
      class="tools"
      [class.small]="small()"
      [attr.aria-label]="'arch.tools' | t">
      @for (tool of tools(); track tool.id) {
        <button
          type="button"
          data-sfx="move"
          [class.on]="current() === tool.id"
          [attr.aria-pressed]="current() === tool.id"
          (click)="picked.emit(tool.id)">
          <app-icon [name]="tool.icon" />
          <span>{{ tool.label | t }}</span>
        </button>
      }
    </nav>
  `,
  styleUrl: "./archipel-tools.component.scss",
  imports: [IconComponent, TranslatePipe],
})
export class ArchipelToolsComponent<T extends string> {
  readonly tools = input.required<readonly ToolTile<T>[]>();
  readonly current = input.required<T>();
  /** Aussi sur un téléphone : en une rangée d'icônes */
  readonly small = input(false);
  readonly picked = output<T>();
}
