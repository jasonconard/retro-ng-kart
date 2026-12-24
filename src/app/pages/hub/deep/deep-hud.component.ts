import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { HubService } from "../../../engine/hub/hub.service";
import { RING_COUNT } from "../../../engine/hub/deep/deep-race";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/** La Ronde des perles en cours : le chrono, les anneaux passés */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-deep-hud",
  imports: [TranslatePipe],
  template: `
    @if (hub.deepRound(); as round) {
      <div class="round">
        <span class="name">{{ "hud.deep.round" | t }}</span>
        <b class="time">{{ round.time.toFixed(1) }}</b>
        <span class="count">{{ round.passed }}/{{ total }}</span>
      </div>
    }
  `,
  styleUrl: "./deep-hud.component.scss",
})
export class DeepHudComponent {
  readonly hub = inject(HubService);
  readonly total = RING_COUNT;
}
