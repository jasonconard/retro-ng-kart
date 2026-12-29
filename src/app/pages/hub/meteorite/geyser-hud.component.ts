import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ROCKS } from "../../../engine/hub/meteorite/meteorite-layout";
import { HubService } from "../../../engine/hub/hub.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/** Sur le cœur de la météorite : le geste qui lance le geyser d'étoiles ; avant : le rocher atteint */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-geyser-hud",
  imports: [TranslatePipe],
  template: `
    @if (hub.geyserTip(); as tip) {
      <div class="round">
        <span class="count">
          @if (tip === "wait") {
            {{ "hud.geyser.wait" | t }}
          } @else if (tip === "release") {
            {{ "hud.geyser.release" | t }}
          } @else if (tip === total) {
            {{ "hud.geyser.middle" | t }}
          } @else {
            {{ "hud.geyser.climb" | t: { n: tip, total } }}
          }
        </span>
      </div>
    }
  `,
  styleUrl: "../deep/deep-hud.component.scss",
})
export class GeyserHudComponent {
  readonly hub = inject(HubService);
  readonly total = ROCKS.length;
}
