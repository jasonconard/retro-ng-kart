import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from "@angular/core";
import { HubService } from "../../../engine/hub/hub.service";
import type { RideId } from "../../../engine/hub/rides/ride";
import type { TextKey } from "../../../shared/i18n/fr";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";
import {
  KeyCapComponent,
  PadButtonComponent,
} from "../../../shared/pad-key/pad-key.component";

/** Le nom de chaque promenade guidée */
export const RIDE_TEXTS: Readonly<
  Record<RideId, { eyebrow: TextKey; name: TextKey }>
> = {
  air: { eyebrow: "air.tour.eyebrow", name: "air.tour.name" },
  balloon: { eyebrow: "ride.balloon.eyebrow", name: "ride.balloon.name" },
  boat: { eyebrow: "ride.boat.eyebrow", name: "ride.boat.name" },
};

/** Une promenade guidée : où en est le vol, et quand on peut sauter */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-tour-hud",
  imports: [KeyCapComponent, PadButtonComponent, TranslatePipe],
  template: `
    @if (hub.tourHud(); as ride) {
      <div class="round">
        <span class="name">{{ texts[ride.ride].name | t }}</span>
        @if (ride.open) {
          @if (pad()) {
            <app-pad-button glyph="R" />
          } @else if (!touch()) {
            <app-key-cap key="Espace" />
          }
          <span class="count">{{ "air.tour.jump" | t }}</span>
        } @else {
          <span class="count">{{ "air.tour.look" | t }}</span>
        }
        <i class="way"><i [style.width.%]="ride.share * 100"></i></i>
      </div>
    }
  `,
  styleUrls: ["../deep/deep-hud.component.scss", "./tour-hud.component.scss"],
})
export class TourHudComponent {
  readonly hub = inject(HubService);
  readonly texts = RIDE_TEXTS;
  readonly touch = input(false);
  readonly pad = input(false);
}
