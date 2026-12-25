import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { TINY_LAMPS } from "../../../engine/hub/tiny/hub-tiny";
import { HubService } from "../../../engine/hub/hub.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/** La Tournée des loupiotes en cours : le chrono, les lampions allumés */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-tiny-hud",
  imports: [TranslatePipe],
  template: `
    @if (hub.tiny.round(); as round) {
      <div class="round">
        <span class="name">{{ "hud.tiny.round" | t }}</span>
        <b class="time">{{ round.time.toFixed(1) }}</b>
        <span class="count">{{ round.lit }}/{{ total }}</span>
      </div>
    }
  `,
  styleUrl: "../deep/deep-hud.component.scss",
})
export class TinyHudComponent {
  readonly hub = inject(HubService);
  readonly total = TINY_LAMPS;
}
