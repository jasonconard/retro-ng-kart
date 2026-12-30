import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { trackPhoto } from "../../../engine/hub/cup/custom-cup";
import { portraitUrl } from "../../../engine/kart3d/kart3d-looks";
import { MultiService } from "../../../engine/multi/multi.service";
import { DIFFICULTIES } from "../../../menu/catalog";
import { IconComponent } from "../../../menu/ui/icon.component";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";

/**
 * L'hôte prépare une coupe (design/roam-riders.pen, « 19 · Coupe en ligne ») : ses amis
 * y sont invités d'où ils sont. Refusée, elle se rejoint plus tard par l'onglet En ligne.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-cup-call",
  templateUrl: "./cup-call.component.html",
  styleUrl: "./cup-call.component.scss",
  imports: [IconComponent, TranslatePipe],
})
export class CupCallComponent {
  private readonly multi = inject(MultiService);
  private readonly i18n = inject(I18nService);

  readonly cup = this.multi.cup.view;
  readonly hostName = computed(() => this.multi.hostName());
  readonly portrait = computed(() =>
    portraitUrl(this.multi.players().find((one) => one.host)?.look.driver ?? "")
  );
  readonly photos = computed(() => (this.cup()?.races ?? []).map(trackPhoto));
  /** « 5 courses · 150cc · Lou est déjà là » */
  readonly line = computed(() => {
    const cup = this.cup();
    if (!cup) {
      return "";
    }
    const n = cup.races.length;
    const cc =
      DIFFICULTIES.find(({ id }) => id === cup.settings.cc)?.label ?? "";
    const there = this.multi
      .players()
      .filter((one) => !one.host && !one.me && cup.members.includes(one.id))
      .map((one) => one.name);
    return [
      this.i18n.t(
        n === 0
          ? "cup.own.short0"
          : n === 1
            ? "cup.own.shortOne"
            : "cup.own.short",
        { n, cc }
      ),
      there.length > 1
        ? this.i18n.t("online.cup.thereMany", { names: there.join(", ") })
        : there.length === 1
          ? this.i18n.t("online.cup.there", { name: there[0] })
          : "",
    ]
      .filter(Boolean)
      .join(" · ");
  });

  yes() {
    this.multi.cup.join();
  }

  no() {
    this.multi.cup.refuse();
  }
}
