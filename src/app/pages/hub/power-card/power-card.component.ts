import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnDestroy,
  output,
} from "@angular/core";
import {
  ABILITIES,
  type AbilityId,
} from "../../../engine/hub/progression/abilities";
import type { HudKey } from "../../../shared/i18n/areas/hud-text";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { KeyCapComponent } from "../../../shared/pad-key/pad-key.component";

/** La carte se ferme seule au bout de ce temps (ms) ; pas passée avant `HOLD` */
export const POWER_CARD_TIME = 5000;
const HOLD = 450;

/** La touche de chaque pouvoir (clavier : app-key-cap en fait le bouton de manette) */
export const POWER_KEYS: Partial<Record<AbilityId, "Espace" | "E">> = {
  planeur: "Espace",
  "super-saut": "Espace",
  vol: "Espace",
  rapetisser: "E",
};

/**
 * Un pouvoir gagné : le kart qui s'en sert (dessiné), son nom, ce qu'il permet, sa
 * touche. Le jeu attend (hub-page) ; Entrée, A, Échap ou un toucher la passe
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-power-card",
  imports: [TranslatePipe, KeyCapComponent],
  templateUrl: "./power-card.component.html",
  styleUrl: "./power-card.component.scss",
  host: { "(click)": "skip()" },
})
export class PowerCardComponent implements OnDestroy {
  private readonly i18n = inject(I18nService);
  readonly power = input.required<AbilityId>();
  readonly touch = input(false);
  readonly closed = output<void>();

  readonly name = computed(() => {
    const ability = ABILITIES.find(({ id }) => id === this.power());
    return this.i18n.language() === "en" ? ability?.nameEn : ability?.name;
  });
  readonly text = computed(() => `hud.power.${this.power()}` as HudKey);
  readonly how = computed(() => `hud.power.${this.power()}.how` as HudKey);
  readonly key = computed(() => POWER_KEYS[this.power()] ?? null);
  readonly time = POWER_CARD_TIME;

  private readonly since = performance.now();
  private readonly timer = setTimeout(
    () => this.closed.emit(),
    POWER_CARD_TIME
  );

  /** (un appui qui traînait de la fin du combat ne la passe pas) */
  skip() {
    if (performance.now() - this.since >= HOLD) {
      this.closed.emit();
    }
  }

  onKey(event: KeyboardEvent) {
    if (["Enter", "Escape", " "].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) {
        this.skip();
      }
    }
  }

  ngOnDestroy() {
    clearTimeout(this.timer);
  }
}
