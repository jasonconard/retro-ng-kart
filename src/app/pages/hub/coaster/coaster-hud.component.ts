import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { HubService } from "../../../engine/hub/hub.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/** Le Grand Tour en cours : les anneaux pris, le geste à faire */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-coaster-hud",
  imports: [TranslatePipe],
  template: `
    @if (hub.coasterHud(); as ride) {
      <div class="round">
        <span class="name">{{ "fair.tour.name" | t }}</span>
        <b class="time">{{ ride.rings }}/{{ ride.total }}</b>
        @if (ride.share < 0.16) {
          <span class="count">{{ "fair.tour.lean" | t }}</span>
        }
      </div>
    }
  `,
  styleUrl: "../deep/deep-hud.component.scss",
})
export class CoasterHudComponent {
  readonly hub = inject(HubService);
}
