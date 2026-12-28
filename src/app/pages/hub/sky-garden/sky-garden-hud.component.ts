import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { HubService } from "../../../engine/hub/hub.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/** Un défi des Jardins suspendus en cours : le chrono, les portes ou les figures */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-sky-garden-hud",
  imports: [TranslatePipe],
  template: `
    @if (hub.skyGarden.round(); as round) {
      <div class="round">
        <span class="name">{{ names[round.id] | t }}</span>
        <b class="time">{{ round.time.toFixed(1) }}</b>
        <span class="count">
          {{ round.total ? round.done + "/" + round.total : round.done }}
        </span>
      </div>
    }
  `,
  styleUrl: "../deep/deep-hud.component.scss",
})
export class SkyGardenHudComponent {
  readonly hub = inject(HubService);
  readonly names = {
    vol: "hud.garden.trial.vol",
    figures: "hud.garden.trial.figures",
    sauts: "hud.garden.trial.sauts",
  } as const;
}
