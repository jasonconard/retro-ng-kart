import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import type { ObsidianHud } from "../../../engine/hub/progression/obsidian";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/**
 * La jauge des roues d'obsidienne (hub/progression/obsidian.ts) : ce qui reste sur la
 * lave, l'alerte quand elles vont lâcher, puis le temps qu'elles refroidissent.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-lava-gauge",
  imports: [TranslatePipe],
  template: `
    <div
      class="gauge"
      role="meter"
      aria-valuemin="0"
      aria-valuemax="100"
      [attr.aria-label]="'hud.lava.eyebrow' | t"
      [attr.aria-valuenow]="percent()"
      [class.soon]="hud().soon"
      [class.rest]="!hud().on">
      <span class="label">{{ label() | t }}</span>
      <span class="bar"><i [style.transform]="fill()"></i></span>
    </div>
  `,
  styleUrl: "./lava-gauge.component.scss",
})
export class LavaGaugeComponent {
  readonly hud = input.required<ObsidianHud>();

  readonly percent = computed(() => Math.round(this.hud().gauge * 100));
  readonly fill = computed(() => `scaleX(${this.hud().gauge})`);
  readonly label = computed(() => {
    const hud = this.hud();
    if (!hud.on) {
      return "hud.lava.rest";
    }
    return hud.soon ? "hud.lava.soon" : "hud.lava.gauge";
  });
}
