import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import type { Quest } from "../../../engine/hub/quests/quest-table";
import { QuestService } from "../../../engine/hub/quests/quest.service";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import { PadButtonComponent } from "../../../shared/pad-key/pad-key.component";
import { distanceText } from "../../../shared/speedometer/speedometer";

/**
 * Une petite quête à l'écran (engine/hub/quests/) : la carte de l'habitant qui la
 * propose, ses deux boutons ; puis la pastille qui dit où aller. La même allure que la
 * carte d'un duel (challenge-hud, dont elle reprend les styles).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-quest-hud",
  templateUrl: "./quest-hud.component.html",
  styleUrls: [
    "../challenge-hud/challenge-hud.component.scss",
    "./quest-hud.component.scss",
  ],
  imports: [TranslatePipe, PadButtonComponent],
  host: {
    "[class.touch]": "touch()",
    // (un défi suivi a déjà sa pastille : celle-ci dessous)
    "[class.under]": "!!challenges.trackedAim()",
  },
})
export class QuestHudComponent {
  readonly quests = inject(QuestService);
  readonly challenges = inject(ChallengeService);
  private readonly i18n = inject(I18nService);

  readonly touch = input(false);
  readonly pad = input(false);
  /** Rien à proposer maintenant (une entrée de course, une boîte ouverte) */
  readonly quiet = input(false);

  readonly distance = distanceText;

  readonly card = computed(() => {
    const offer = this.quests.offer();
    if (!offer || this.quiet() || this.challenges.nearby()) {
      return null;
    }
    const current = this.quests.active();
    return {
      name: this.say(offer.quest.name),
      reward: offer.quest.reward,
      first: offer.mode === "drop" ? null : (`quest.${offer.mode}` as TextKey),
      second: (offer.mode === "drop"
        ? "quest.drop"
        : "ch.other.later") as TextKey,
      // (une autre en cours : son nom, elle s'arrêterait)
      instead:
        offer.mode === "switch" && current ? this.say(current.name) : null,
    };
  });

  readonly pill = computed(() => {
    const quest = this.quests.active();
    const aim = this.quests.aim();
    if (!quest || !aim) {
      return null;
    }
    const remark = this.quests.remark();
    return {
      name: this.say(quest.name),
      line: remark ?? this.where(quest, aim),
      remark: !!remark,
      bearing: aim.bearing,
    };
  });

  /** Où aller : tout près, chez qui, à quelle distance */
  private where(quest: Quest, aim: { distance: number; search: boolean }) {
    if (aim.search) {
      return this.i18n.t("quest.search");
    }
    const d = distanceText(aim.distance);
    const to = quest.kind === "carry" ? quest.to! : quest.giver;
    return this.quests.got()
      ? this.i18n.t("quest.back", { name: this.quests.npcName(to), d })
      : d;
  }

  private say(said: readonly [string, string]): string {
    return said[this.i18n.language() === "en" ? 1 : 0];
  }
}
