import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import type { SkyHud } from "../../../engine/hub/progression/kart-sky";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/**
 * Le super saut qui se charge, et, au décollage, comment on vole
 * (hub/progression/kart-sky.ts)
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-sky-gauge",
  imports: [TranslatePipe],
  template: `
    @if (hud().flying) {
      <p
        class="gauge fly"
        role="status">
        {{ "hud.sky.fly" | t }}
      </p>
    } @else {
      <div
        class="gauge"
        role="meter"
        aria-valuemin="0"
        aria-valuemax="100"
        [attr.aria-label]="'hud.sky.charge' | t"
        [attr.aria-valuenow]="percent()"
        [class.ready]="percent() === 100">
        <span class="label">{{
          (percent() === 100 ? "hud.sky.ready" : "hud.sky.charge") | t
        }}</span>
        <span class="bar"><i [style.transform]="fill()"></i></span>
      </div>
    }
  `,
  styleUrl: "./sky-gauge.component.scss",
})
export class SkyGaugeComponent {
  readonly hud = input.required<SkyHud>();

  readonly percent = computed(() => Math.round(this.hud().charge * 100));
  readonly fill = computed(() => `scaleX(${this.hud().charge})`);
}
