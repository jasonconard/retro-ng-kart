import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from "@angular/core";
import { RaceResult } from "../../../engine/models/raceResult";
import { LapTimePipe } from "../../../shared/pipes/lap-time.pipe";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";

/** End of a race: the player's position and the standings. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-race-result",
  templateUrl: "./race-result.component.html",
  styleUrls: ["./race-result.component.scss"],
  imports: [LapTimePipe, TranslatePipe],
  host: {
    "(document:keydown.enter)": "enter()",
  },
})
export class RaceResultComponent {
  private readonly i18n = inject(I18nService);
  readonly result = input.required<RaceResult>();
  /**
   * A race run on the island (hub-race.ts): « Retour à l'île » instead of the menu, no
   * change of driver (the island's pause menu has it)
   */
  readonly island = input(false);
  /** « Rejouer » offered (not after a race of the island run together) */
  readonly retryable = input(true);

  readonly retry = output<void>();
  readonly changeDriver = output<void>();
  readonly menu = output<void>();

  /** Enter: « Rejouer », or back when it is not offered */
  enter() {
    if (this.retryable()) {
      this.retry.emit();
    } else {
      this.menu.emit();
    }
  }

  readonly bestLap = computed(() => {
    const times = this.result().lapTimes;
    return times.length > 0 ? Math.min(...times) : null;
  });

  readonly battle = computed(() => this.result().battle ?? null);

  readonly title = computed(() => {
    const position = this.result().position;
    const battle = this.battle();
    if (battle?.title) {
      return battle.title;
    }
    const t = (key: TextKey) => this.i18n.t(key);
    if (battle) {
      if (position === 1) {
        return battle.timeUp
          ? t("hud.result.heartsWin")
          : t("hud.result.lastStanding");
      }
      return battle.knockedOut ? t("hud.result.ko") : t("hud.result.timeUp");
    }
    if (position === 1) {
      return t("hud.result.win");
    }
    return position <= 3 ? t("hud.result.podium") : t("hud.result.over");
  });
}
