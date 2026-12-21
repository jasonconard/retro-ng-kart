import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import {
  ChallengeResult,
  ChallengeService,
} from "../../../engine/hub/challenges/challenge.service";
import {
  MEDAL_COINS,
  formatValue,
} from "../../../engine/hub/challenges/challenge-catalog";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";

/**
 * A challenge's result (design « Résultat défi »): the medal, the value, the record,
 * the coins, what the next medal asks; « Retenter » (Enter) or « Continuer la
 * balade » (Escape), the keys from the hub's page.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-challenge-result",
  templateUrl: "./challenge-result.component.html",
  styleUrls: ["./challenge-result.component.scss"],
  imports: [IconComponent, TranslatePipe],
  host: { role: "dialog", "aria-modal": "true" },
})
export class ChallengeResultComponent {
  private readonly challenges = inject(ChallengeService);
  private readonly i18n = inject(I18nService);

  readonly result = input.required<ChallengeResult>();

  readonly name = computed(() =>
    this.i18n.language() === "en"
      ? this.result().challenge.nameEn
      : this.result().challenge.name
  );

  readonly title = computed<TextKey>(() => {
    const result = this.result();
    if (result.value === null) {
      return "ch.timeUp";
    }
    return `ch.medalWon.${result.medal}` as TextKey;
  });

  readonly label = computed<TextKey>(() => {
    switch (this.result().challenge.kind) {
      case "drift":
      case "jump":
        return "ch.points";
      default:
        return "ch.time";
    }
  });

  readonly value = computed(() => {
    const result = this.result();
    return result.value === null
      ? "—"
      : formatValue(result.challenge, result.value, this.i18n.language());
  });

  readonly record = computed(() => {
    const result = this.result();
    const best = this.challenges.best()[result.challenge.id];
    return best === undefined
      ? "—"
      : formatValue(result.challenge, best, this.i18n.language());
  });

  /** « Or en 0:45.0 : encore 3,2 s · +80 pièces » */
  readonly next = computed(() => {
    const result = this.result();
    const next = result.next;
    if (!next) {
      return this.i18n.t("ch.allGold");
    }
    const challenge = result.challenge;
    const language = this.i18n.language();
    const won = next.medal - 1;
    let gap = "—";
    if (result.value !== null) {
      const left = Math.abs(next.goal - result.value);
      gap =
        challenge.kind === "trial"
          ? `${left.toFixed(1)} s`
          : formatValue(challenge, left, language);
    }
    return this.i18n.t("ch.next", {
      medal: this.i18n.t(`ch.medal.${next.medal}` as TextKey),
      goal: formatValue(challenge, next.goal, language),
      gap,
      coins: MEDAL_COINS[next.medal] - MEDAL_COINS[won],
    });
  });

  /** « 8/10 portes en dérapage · chaîne ×3 », « Essais : 120 · 0 · 75 » */
  readonly detail = computed(() => {
    const detail = this.result().detail;
    if (!detail) {
      return null;
    }
    if ("scores" in detail) {
      return this.i18n.t("ch.detailTries", { list: detail.scores.join(" · ") });
    }
    return [
      this.i18n.t("ch.detailDrift", { n: detail.drifted, total: detail.gates }),
      detail.chain > 1 ? this.i18n.t("ch.chain", { n: detail.chain }) : "",
      detail.done ? this.i18n.t("ch.detailDone") : "",
    ]
      .filter(Boolean)
      .join(" · ");
  });

  retry() {
    void this.challenges.retry();
  }

  close() {
    this.challenges.cancel();
  }

  onKey(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      this.retry();
    } else if (event.key === "Escape") {
      this.close();
    }
  }
}
