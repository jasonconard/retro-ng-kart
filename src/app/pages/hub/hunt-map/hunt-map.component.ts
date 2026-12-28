import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  inject,
  output,
  viewChild,
} from "@angular/core";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import { CROSSES } from "../../../engine/hub/prelude/fair-catalog";
import { PRELUDE_PLACES } from "../../../engine/hub/prelude/prelude-catalog";
import { IconComponent } from "../../../menu/ui/icon.component";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";
import { HubMapComponent } from "../hub-map/hub-map.component";
import { HubMapService } from "../hub-map/hub-map.service";

/**
 * La carte de la Chasse au trésor (kermesse du prélude) : ouverte comme la grande carte
 * (M, Select, la petite carte), sur la cuvette, avec les croix rouges ; on y regarde, on
 * n'y voyage pas. Le jeu attend dessous.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hunt-map",
  imports: [HubMapComponent, IconComponent, TranslatePipe],
  template: `
    <header>
      <b>{{ "fair.map.title" | t }}</b>
      <span>{{ "fair.map.hint" | t }}</span>
      <button
        type="button"
        data-sfx="back"
        (click)="closed.emit()">
        <app-icon name="arrow-left" />
        {{ "fair.map.back" | t }}
      </button>
    </header>
    <div class="map">
      <app-hub-map
        [travels]="false"
        [crosses]="crosses"
        (closed)="closed.emit()" />
    </div>
  `,
  styleUrl: "./hunt-map.component.scss",
  host: { role: "dialog", "aria-modal": "true" },
})
export class HuntMapComponent implements OnDestroy {
  private readonly maps = inject(HubMapService);
  private readonly map = viewChild(HubMapComponent);
  readonly closed = output<void>();
  /** (le jeu est en pause : elles ne changent pas tant qu'elle est ouverte) */
  readonly crosses = CROSSES.map(([x, y], k) => ({
    x,
    y,
    found: inject(ChallengeService).themeTaken().includes(k),
  }));

  constructor() {
    const { guardian } = PRELUDE_PLACES;
    this.maps.focusOn(guardian.x - 780, guardian.y + 300, 5);
  }

  ngOnDestroy() {
    // (la grande carte, ensuite : l'île entière)
    this.maps.clearFocus();
  }

  onKey(event: KeyboardEvent) {
    this.map()?.onKey(event);
  }
}
