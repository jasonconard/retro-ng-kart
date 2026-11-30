import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { ControlsService } from "../services/controls.service";

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "kart-stick",
  templateUrl: "./stick.component.html",
  styleUrls: ["./stick.component.scss"],
})
export class StickComponent {
  public readonly stick = inject(ControlsService).stickState;

  readonly contentStyle = computed(() => {
    const stick = this.stick();
    return stick
      ? {
          width: stick.radius * 2 + "px",
          height: stick.radius * 2 + "px",
          left: stick.begin.x - stick.radius + "px",
          top: stick.begin.y - stick.radius - 10 + "px",
        }
      : null;
  });

  readonly currentStyle = computed(() => {
    const stick = this.stick();
    return stick?.current
      ? {
          left: stick.current.x - stick.begin.x + stick.radius + "px",
          top: stick.current.y - stick.begin.y + stick.radius + "px",
        }
      : null;
  });
}
