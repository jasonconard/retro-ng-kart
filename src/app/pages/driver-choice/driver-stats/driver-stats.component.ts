import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { Driver } from "../../../engine/models/driver";
import { STATS_MAX } from "../../../engine/kart.constants";

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-driver-stats",
  templateUrl: "./driver-stats.component.html",
  styleUrls: ["./driver-stats.component.scss"],
})
export class DriverStatsComponent {
  readonly driver = input.required<Driver>();

  readonly valueCells = Array.from({ length: STATS_MAX - 1 }, (_, i) => i + 1);

  readonly statsList = computed(() => {
    const stats = this.driver().stats;
    return [
      { label: "Speed", value: stats.speed },
      { label: "Acceleration", value: stats.acceleration },
      { label: "Weight", value: stats.weight },
      { label: "Handling", value: stats.handling },
      { label: "Traction", value: stats.traction },
      { label: "Luck", value: stats.luck },
    ];
  });

  readonly backgroundImage = computed(
    () => `url("${this.driver().mainBackground}")`
  );
}
