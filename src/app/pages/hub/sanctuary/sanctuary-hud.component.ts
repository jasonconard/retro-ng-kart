import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { HubService } from "../../../engine/hub/hub.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/** Le sanctuaire contre la montre : le chrono, les sceaux allumés */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-sanctuary-hud",
  imports: [TranslatePipe],
  template: `
    @if (hub.sanctuary.round(); as round) {
      <div class="round">
        <span class="name">{{ "hud.seals.round" | t }}</span>
        <b class="time">{{ round.time.toFixed(1) }}</b>
        <span class="count">{{ round.seals }}/4</span>
      </div>
    }
  `,
  styleUrl: "../deep/deep-hud.component.scss",
})
export class SanctuaryHudComponent {
  readonly hub = inject(HubService);
}
