import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from "@angular/core";
import { BossService } from "../../../engine/hub/boss/boss.service";
import { BossId, bossInfo } from "../../../engine/hub/boss/boss-catalog";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { formatTime } from "../../scores/scores-model";
import { IconComponent } from "../../../menu/ui/icon.component";
import type { HudKey } from "../../../shared/i18n/areas/hud-text";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";
import { KeyCapComponent } from "../../../shared/pad-key/pad-key.component";

/**
 * Près d'un boss qui attend dans son arène : son nom, sa provocation, le meilleur temps
 * du joueur, « Combattre » (Entrée, A, un toucher). Rien ne part tout seul
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-boss-invite",
  imports: [IconComponent, TranslatePipe, KeyCapComponent],
  template: `
    @if (info(); as boss) {
      <section
        class="invite"
        role="status">
        <span class="badge"><app-icon name="skull" /></span>
        <span class="texts">
          <span class="eyebrow">{{ "hud.boss.invite" | t }}</span>
          <b class="name">{{ boss.name }}</b>
          <span class="taunt">« {{ taunt() | t }} »</span>
          <span class="best">
            @if (best(); as time) {
              {{ "hud.boss.invite.best" | t: { time } }}
            } @else {
              {{ "hud.boss.invite.never" | t }}
            }
          </span>
        </span>
        <button
          type="button"
          class="go"
          data-sfx="confirm"
          (click)="fight.emit()">
          {{ "hud.boss.invite.fight" | t }}
          @if (!touch() || pad()) {
            <app-key-cap key="Entrée" />
          }
        </button>
      </section>
    }
  `,
  styleUrl: "./boss-invite.component.scss",
})
export class BossInviteComponent {
  private readonly bosses = inject(BossService);
  readonly pad = inject(GamepadService).active;
  /** Le boss tout près (HubService.bossEntered) */
  readonly boss = input.required<string>();
  readonly touch = input(false);
  readonly fight = output<void>();

  readonly info = computed(() => bossInfo(this.boss()));
  readonly taunt = computed(() => `hud.boss.taunt.${this.boss()}` as HudKey);
  readonly best = computed(() => {
    const time = this.bosses.best()[this.boss() as BossId];
    return time === undefined ? null : formatTime(time);
  });
}
