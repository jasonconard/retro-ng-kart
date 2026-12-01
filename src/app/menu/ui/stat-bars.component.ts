import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { DriverStats } from "../../engine/models/driverStats";
import { STATS, StatDeltas } from "../catalog";
import { STAT_LIMIT, applyDeltas } from "../menu-state.service";

/** The driver's stats as gauges, with the garage's bonuses and penalties. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-stat-bars",
  template: `
    @for (row of rows(); track row.label) {
      <div class="stat-row">
        <span class="stat-label">{{ row.label }}</span>
        <span class="stat-track">
          <span
            class="stat-base"
            [style.width.%]="row.base"></span>
          @if (row.delta) {
            <span
              class="stat-delta"
              [class.minus]="row.delta < 0"
              [style.left.%]="row.base"
              [style.width.%]="row.deltaWidth"></span>
          }
        </span>
        @if (showDeltas()) {
          <span
            class="stat-value"
            [class.plus]="row.delta > 0"
            [class.minus]="row.delta < 0">
            {{
              row.delta > 0
                ? "+" + row.delta
                : row.delta < 0
                  ? "−" + -row.delta
                  : "·"
            }}
          </span>
        }
      </div>
    }
  `,
})
export class StatBarsComponent {
  readonly stats = input.required<DriverStats>();
  readonly deltas = input<StatDeltas>({});
  /** Shows the +1 / −1 column */
  readonly showDeltas = input(false);

  readonly rows = computed(() => {
    const base = this.stats();
    const after = applyDeltas(base, this.deltas());
    const pct = (value: number) => (value / STAT_LIMIT) * 100;
    return STATS.map(({ key, label }) => {
      const delta = after[key] - base[key];
      // Penalty: the bar shrinks, the lost part shows in red
      return {
        label,
        delta,
        base: pct(Math.min(base[key], after[key])),
        deltaWidth: pct(Math.abs(delta)),
      };
    });
  });
}
