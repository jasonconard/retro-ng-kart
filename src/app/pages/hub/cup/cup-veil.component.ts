import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/**
 * Entre deux courses d'une coupe : `solid`, l'écran plein pendant que le prochain
 * circuit se prépare ; sinon son titre seul, sur le plan de caméra (toucher : le passer).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-cup-veil",
  imports: [TranslatePipe],
  template: `
    <div class="card">
      <span class="eyebrow"
        >{{ cup() }} · {{ "cup.races" | t: { n: n(), total: total() } }}</span
      >
      <b>{{ name() }}</b>
    </div>
  `,
  styleUrl: "./cup-veil.component.scss",
  host: { role: "status", "[class.solid]": "solid()" },
})
export class CupVeilComponent {
  readonly cup = input("");
  readonly name = input("");
  readonly n = input(1);
  readonly total = input(4);
  readonly solid = input(false);
}
