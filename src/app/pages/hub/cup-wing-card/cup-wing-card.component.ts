import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { CUP_PLINTHS } from "../../../engine/hub/museum/cup-wing";
import { CupWingService } from "../../../engine/hub/museum/cup-wing.service";
import { paintOfCup, paintThumb } from "../../../menu/paints";
import { IconComponent } from "../../../menu/ui/icon.component";
import { I18nService, TextKey } from "../../../shared/i18n/i18n.service";

const MEDALS = ["gold", "silver", "bronze"];

/**
 * Devant un socle de l'aile des coupes : la coupe, son trophée, la peinture que donne
 * l'or ; au milieu, la place d'honneur. L'allure et la place des cartes du musée.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-cup-wing-card",
  imports: [IconComponent],
  template: `
    @if (shown(); as card) {
      <div
        class="card"
        role="status"
        aria-live="polite"
        animate.enter="stele-in"
        animate.leave="stele-out">
        <div class="head">
          <span class="dot"><app-icon name="trophy" /></span>
          <span class="kicker">{{ card.kicker }}</span>
        </div>
        <b class="title">{{ card.title }}</b>
        @if (card.text) {
          <p class="poem">{{ card.text }}</p>
        }
        <div class="foot">
          @if (card.thumb) {
            <img
              class="thumb"
              [src]="card.thumb"
              alt="" />
          } @else {
            <app-icon name="flag" />
          }
          {{ card.foot }}
        </div>
      </div>
    }
  `,
  styleUrls: [
    "../stele-card/stele-card.component.scss",
    "./cup-wing-card.component.scss",
  ],
})
export class CupWingCardComponent {
  private readonly wing = inject(CupWingService);
  private readonly i18n = inject(I18nService);

  readonly shown = computed(() => {
    const cup = this.wing.card();
    if (!cup) {
      return null;
    }
    const t = (key: TextKey, values?: Record<string, string | number>) =>
      this.i18n.t(key, values);
    if (cup === "honneur") {
      const total = CUP_PLINTHS.length;
      const n = CUP_PLINTHS.filter((one) => this.wing.place(one.cup) === 1);
      return {
        kicker: t("hud.place.cups"),
        title: t("island.wing.honour"),
        text: t(
          n.length === total ? "island.wing.rocket" : "island.wing.honourText"
        ),
        foot: t("island.wing.count", { n: n.length, total }),
        thumb: null,
      };
    }
    const place = this.wing.place(cup);
    const medal = MEDALS[place - 1] ?? "empty";
    const paint = paintOfCup(cup);
    const name =
      paint && (this.i18n.language() === "en" ? paint.nameEn : paint.name);
    return {
      kicker: t(`island.wing.${medal}` as TextKey),
      title: t(`cup.name.${cup}` as TextKey),
      text: medal === "empty" && paint ? t("island.wing.podium") : "",
      foot: name
        ? t(place === 1 ? "island.wing.kept" : "island.wing.paint", { name })
        : t("island.wing.soon"),
      thumb: paint && paintThumb(paint),
    };
  });
}
