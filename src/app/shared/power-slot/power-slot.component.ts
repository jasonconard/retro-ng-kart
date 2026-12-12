import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { POWERS, POWER_IDS, PowerId } from "../../engine/models/power";
import { KeyCapComponent } from "../pad-key/pad-key.component";

/**
 * The object held (the item boxes'), the races' HUD on their maps and on the island: a
 * slot machine while it is drawn, then its icon, its uses left and its name with the
 * key that uses it. The box itself: the screen that shows it places it (its host).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-power-slot",
  templateUrl: "./power-slot.component.html",
  styleUrls: ["./power-slot.component.scss"],
  imports: [KeyCapComponent],
  host: { "[class.full]": "!!info()" },
})
export class PowerSlotComponent {
  /** The object held, null: none */
  readonly power = input<PowerId | null>(null);
  readonly uses = input(0);
  /** Still drawn: the icons scroll */
  readonly rolling = input(false);
  /** The key's hint by the name (not on a touch screen: its own button) */
  readonly keyHint = input(true);

  readonly info = computed(() => {
    const id = this.power();
    return id ? POWERS[id] : null;
  });
  readonly icons = POWER_IDS.map((id) => POWERS[id].icon);
}
