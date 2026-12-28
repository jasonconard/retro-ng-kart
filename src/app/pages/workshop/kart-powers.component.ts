import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { ABILITIES, AbilityId } from "../../engine/hub/progression/abilities";
import { AbilityService } from "../../engine/hub/progression/ability.service";
import { IconComponent } from "../../menu/ui/icon.component";
import { I18nService, TranslatePipe } from "../../shared/i18n/i18n.service";

const ICONS: Record<AbilityId, string> = {
  amphibie: "sailboat",
  plongee: "waves",
  planeur: "plane",
  grimpeur: "mountain",
  rapetisser: "shrink",
  crampons: "snow",
  obsidienne: "gem",
  lanterne: "lightbulb",
  "super-saut": "rocket",
  vol: "fan",
};

/**
 * Les capacités du kart, à droite du garage : celles gagnées avec leur nom, puis une même
 * silhouette muette pour chacune des autres (ni nom ni icône : rien n'est dévoilé).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-kart-powers",
  imports: [IconComponent, TranslatePipe],
  template: `
    <h3>{{ "garage3.powers" | t }}</h3>
    @for (power of won(); track power.id) {
      <div class="power">
        <span class="hex"><app-icon [name]="power.icon" /></span>
        <b>{{ power.name }}</b>
      </div>
    }
    @if (hidden().length > 0) {
      <div class="unknown">
        @for (k of hidden(); track k) {
          <span
            class="hex off"
            role="img"
            [attr.aria-label]="'garage3.powers.unknown' | t"
            ><i></i
          ></span>
        }
      </div>
    }
  `,
  styleUrl: "./kart-powers.component.scss",
  host: { "[class.many]": "won().length > 4" },
})
export class KartPowersComponent {
  private readonly owned = inject(AbilityService).owned;
  private readonly i18n = inject(I18nService);

  readonly won = computed(() => {
    const english = this.i18n.language() === "en";
    return ABILITIES.filter(({ id }) => this.owned().includes(id)).map(
      (ability) => ({
        id: ability.id,
        icon: ICONS[ability.id],
        name: english ? ability.nameEn : ability.name,
      })
    );
  });
  readonly hidden = computed(() =>
    Array.from({ length: ABILITIES.length - this.won().length }, (_, k) => k)
  );
}
