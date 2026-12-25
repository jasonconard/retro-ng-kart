import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { SKETCHES } from "../../../engine/hub/treasures/sketches";
import { TreasureService } from "../../../engine/hub/treasures/treasure.service";
import { clueOf, treasureOf } from "../../../engine/hub/treasures/treasures";
import { IconComponent } from "../../../menu/ui/icon.component";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";

/**
 * La carte d'un trésor légendaire, ouverte toute seule : près d'un indice (ce qu'il dit, son
 * dessin), ou devant un socle du musée (l'indice gravé, ou l'objet et d'où il vient). La
 * même allure et la même place que celle des stèles d'indice (stele-card).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-treasure-card",
  imports: [IconComponent, TranslatePipe],
  template: `
    @if (shown(); as card) {
      <div
        class="card"
        role="status"
        aria-live="polite"
        animate.enter="stele-in"
        animate.leave="stele-out">
        <div class="head">
          <span class="dot"
            ><app-icon [name]="card.found ? 'gem' : 'scroll-text'"
          /></span>
          <span class="kicker">{{ card.kicker | t }}</span>
        </div>
        @if (card.title) {
          <b class="title">{{ card.title }}</b>
        }
        @if (!card.found) {
          <div class="says">
            @if (card.sketch; as strokes) {
              <svg
                class="sketch"
                viewBox="0 0 120 64"
                aria-hidden="true">
                @for (one of strokes; track $index) {
                  <path
                    [attr.d]="one.d"
                    [attr.stroke]="one.color"
                    [attr.fill]="one.fill ? one.color : 'none'" />
                }
              </svg>
            }
            <p class="poem">{{ card.text }}</p>
          </div>
        }
        <div class="foot">
          <app-icon [name]="card.found ? 'check' : 'landmark'" />
          {{ card.foot | t }}
        </div>
      </div>
    }
  `,
  styleUrls: [
    "../stele-card/stele-card.component.scss",
    "./treasure-card.component.scss",
  ],
})
export class TreasureCardComponent {
  private readonly treasures = inject(TreasureService);
  private readonly i18n = inject(I18nService);

  readonly shown = computed(() => {
    const card = this.treasures.card();
    const one = card && treasureOf(card.treasure);
    if (!card || !one) {
      return null;
    }
    const english = this.i18n.language() === "en";
    const found = this.treasures.has(one.id);
    const name = english ? one.nameEn : one.name;
    return {
      found: card.museum && found,
      kicker: card.museum
        ? found
          ? ("island.treasure.found" as const)
          : ("island.treasure.plinth" as const)
        : ("island.treasure.clue" as const),
      title: card.museum
        ? found
          ? name
          : "???"
        : english
          ? one.clue.fromEn
          : one.clue.from,
      text: clueOf(one, english),
      sketch: card.museum ? null : (SKETCHES[one.id] ?? null),
      foot: card.museum
        ? found
          ? ("island.treasure.kept" as const)
          : ("island.treasure.empty" as const)
        : found
          ? ("prog.treasure.found" as const)
          : ("island.treasure.goal" as const),
    };
  });
}
