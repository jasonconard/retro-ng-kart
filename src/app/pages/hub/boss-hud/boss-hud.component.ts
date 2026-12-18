import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { HubRaceHud } from "../../../engine/hub/race/hub-race";
import { StartGaugeComponent } from "../../../shared/start-gauge/start-gauge.component";

const NOTICES: Record<NonNullable<HubRaceHud["notice"]>, string> = {
  missed: "Retour dans l'arène",
  offroad: "Coincé : retour dans l'arène",
  dome: "Hors du dôme : retour dans l'arène",
  water: "À l'eau : retour dans l'arène",
};

/**
 * A boss fight's HUD (engine/hub/boss/hub-boss.ts), minimal and provisional: the
 * boss's health bar and phase top centre, the player's health points under it, the
 * countdown, then the outcome (victory with its reward, or defeat) with « Réessayer »
 * and « Quitter ». Isolated on purpose: the Pencil mock-up's HUD replaces it whole
 * (its inputs: the race's HUD, the coins won; its outputs: retry, quit).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-boss-hud",
  templateUrl: "./boss-hud.component.html",
  styleUrls: ["./boss-hud.component.scss"],
  imports: [StartGaugeComponent],
})
export class BossHudComponent {
  readonly hud = input.required<HubRaceHud>();
  /** The coins won by this victory (0: beaten before), null: not told yet */
  readonly coins = input<number | null>(null);
  readonly retry = output<void>();
  readonly quit = output<void>();

  readonly boss = computed(() => this.hud().boss!);
  /** The boss's health left (%) */
  readonly bossShare = computed(() => {
    const boss = this.boss();
    return boss.maxHp > 0 ? (100 * boss.hp) / boss.maxHp : 0;
  });
  /** The player's points, one pip each (lost ones dimmed) */
  readonly pips = computed(() => {
    const boss = this.boss();
    return Array.from(
      { length: boss.playerMaxHp },
      (_, i) => i < boss.playerHp
    );
  });
  readonly notice = computed(() => {
    const notice = this.hud().notice;
    return notice ? NOTICES[notice] : null;
  });
}
