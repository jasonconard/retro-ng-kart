import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { DESCENT_COUNT } from "../../../engine/hub/aloft/aloft-race";
import { HubService } from "../../../engine/hub/hub.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/** La Descente du Dragon en cours : le chrono, les anneaux passés */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-aloft-hud",
  imports: [TranslatePipe],
  template: `
    @if (hub.aloft.round(); as round) {
      <div class="round">
        <span class="name">{{ "hud.sky.descent" | t }}</span>
        <b class="time">{{ round.time.toFixed(1) }}</b>
        <span class="count">{{ round.passed }}/{{ total }}</span>
      </div>
    }
  `,
  styleUrl: "../deep/deep-hud.component.scss",
})
export class AloftHudComponent {
  readonly hub = inject(HubService);
  readonly total = DESCENT_COUNT;
}
