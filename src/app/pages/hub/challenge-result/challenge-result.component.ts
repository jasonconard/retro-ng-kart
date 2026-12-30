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
  START_RADIUS,
} from "../../../engine/hub/challenges/challenge.service";
import {
  MEDAL_COINS,
  formatValue,
  timed,
} from "../../../engine/hub/challenges/challenge-catalog";
import { endingOf } from "../../../engine/hub/challenges/challenge-hosts";
import { courseIdOf, isRematch } from "../../../engine/hub/challenges/rematch";
import { FULL } from "../../../engine/hub/prelude/fair-catalog";
import { FairService } from "../../../engine/hub/prelude/fair.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { KeyCapComponent } from "../../../shared/pad-key/pad-key.component";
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
/** Les touches attendent un peu (ms) que le résultat soit vu */
const SETTLE = 450;

/** A theme's failure (its rules' detail key) → the result's title */
const FAIL_TITLES: Record<string, TextKey> = {
  "th.duel.tooLate": "th.fail.duel",
  "th.takeoff.gone": "th.fail.takeoff",
  "th.airboat.gone": "th.fail.airboat",
  "th.chase.escaped": "th.fail.chase",
  "th.escape.caught": "th.fail.escape",
  "th.delivery.broken": "th.fail.delivery",
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-challenge-result",
  templateUrl: "./challenge-result.component.html",
  styleUrls: ["./challenge-result.component.scss"],
  imports: [IconComponent, KeyCapComponent, TranslatePipe],
  host: { role: "dialog", "aria-modal": "true" },
})
export class ChallengeResultComponent {
  private readonly challenges = inject(ChallengeService);
  private readonly i18n = inject(I18nService);
  private readonly fair = inject(FairService);

  /** Une attraction : son tampon tout juste gagné (« Tampon 4/10 ») */
  readonly stamp = computed(() => {
    const fresh = this.fair.fresh();
    return fresh?.id === this.result().challenge.id
      ? this.i18n.t("fair.stamp", { n: fresh.n, total: FULL })
      : null;
  });
  /** Le geste compris, ou une médaille */
  readonly good = computed(
    () => this.result().medal > 0 || !!this.result().learned
  );

  readonly result = input.required<ChallengeResult>();

  /** Le mot de la fin de l'habitant du défi (challenge-hosts.ts) */
  readonly word = computed(() => {
    const { challenge, medal } = this.result();
    // (un champion : battu à partir de l'argent ; sa revanche : l'or)
    const rematch = isRematch(challenge);
    const won = medal >= (rematch ? 3 : challenge.kind === "duel" ? 2 : 1);
    const giver = challenge.theme?.entry.giver;
    const ending = endingOf(courseIdOf(challenge), won, giver);
    if (!ending) {
      return null;
    }
    const k = this.i18n.language() === "en" ? 1 : 0;
    const crowned =
      rematch && won ? (k ? giver?.crownedEn : giver?.crowned) : undefined;
    return { name: ending.name[k], text: crowned ?? ending.text[k] };
  });

  readonly name = computed(() =>
    this.i18n.language() === "en"
      ? this.result().challenge.nameEn
      : this.result().challenge.name
  );

  readonly title = computed<TextKey>(() => {
    const result = this.result();
    if (result.value === null) {
      // (a theme's own failure: caught, got away, broken, too late)
      const detail = result.detail;
      const fail = detail && "lines" in detail ? detail.fail : undefined;
      return (fail && FAIL_TITLES[fail]) || "ch.timeUp";
    }
    return `ch.medalWon.${result.medal}` as TextKey;
  });

  readonly label = computed<TextKey>(() => {
    if (this.result().challenge.fair?.unit === "points") {
      return "ch.points";
    }
    switch (this.result().challenge.kind) {
      case "drift":
      case "jump":
      case "rings":
      case "precision":
      case "collect":
      case "exam":
      case "shards":
      case "landing":
      case "lanterns":
        return "ch.points";
      case "duel":
      case "takeoff":
      case "airboat":
        return "th.gapLabel";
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
      gap = timed(challenge)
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
    // (a theme: its lines, already in the player's language)
    if ("lines" in detail) {
      return detail.lines.filter(Boolean).join(" · ") || null;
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

  /** Fini loin de son départ : on peut y être ramené */
  readonly canGoBack = computed(() => {
    const { start, finish } = this.result().challenge;
    return (
      !!start &&
      !!finish &&
      Math.hypot(start.x - finish.x, start.y - finish.y) > START_RADIUS
    );
  });

  back() {
    void this.challenges.back();
  }

  close() {
    this.challenges.cancel();
  }

  /** Affiché à l'instant : une touche pressée en pleine conduite ne choisit rien */
  private readonly shownAt = performance.now();

  onKey(event: KeyboardEvent) {
    if (performance.now() - this.shownAt < SETTLE) {
      event.preventDefault();
      return;
    }
    // (le Y de la manette envoie C)
    const back = /^[cr]$/i.test(event.key);
    if (back && this.canGoBack() && !event.repeat) {
      this.back();
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.retry();
    } else if (event.key === "Escape") {
      this.close();
    }
  }
}
