import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import {
  ABILITIES,
  ABILITY_ICONS,
  type AbilityId,
} from "../../../engine/hub/progression/abilities";
import { IconComponent } from "../../../menu/ui/icon.component";
import type { HudKey } from "../../../shared/i18n/areas/hud-text";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { KeyCapComponent } from "../../../shared/pad-key/pad-key.component";
import { POWER_KEYS } from "../power-card/power-card.component";

/** Celles dont une course se charge elle-même : aucune touche */
const OWN_GESTURES: Partial<Record<AbilityId, HudKey>> = {
  amphibie: "hud.loan.float",
  rapetisser: "hud.loan.small",
};

/**
 * Une capacité prêtée pour une course en ligne, à qui ne l'a pas : son nom, sa touche.
 * Petite, sans rien arrêter ; la page la montre jusqu'au feu vert
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-loan-card",
  imports: [IconComponent, KeyCapComponent, TranslatePipe],
  template: `
    <app-icon [name]="icon()" />
    <div>
      <span class="eyebrow">{{ "hud.loan.eyebrow" | t }}</span>
      <b class="name">{{ name() }}</b>
      <p class="how">
        @if (key(); as cap) {
          @if (touch()) {
            <span class="cap">{{ "hud.power.jump" | t }}</span>
          } @else {
            <app-key-cap [key]="cap" />
          }
        }
        {{ how() | t }}
      </p>
    </div>
  `,
  styleUrl: "./loan-card.component.scss",
  host: { role: "status" },
})
export class LoanCardComponent {
  private readonly i18n = inject(I18nService);
  readonly power = input.required<AbilityId>();
  readonly touch = input(false);

  readonly icon = computed(() => ABILITY_ICONS[this.power()]);
  readonly name = computed(() => {
    const ability = ABILITIES.find(({ id }) => id === this.power());
    return this.i18n.language() === "en" ? ability?.nameEn : ability?.name;
  });
  readonly key = computed(() =>
    OWN_GESTURES[this.power()] ? null : (POWER_KEYS[this.power()] ?? null)
  );
  readonly how = computed<HudKey>(
    () =>
      OWN_GESTURES[this.power()] ?? (`hud.power.${this.power()}.how` as HudKey)
  );
}
