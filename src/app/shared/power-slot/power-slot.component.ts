import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import {
  POWERS,
  POWER_IDS,
  PowerId,
  ROLL_TIME,
  powerIcon,
} from "../../engine/models/power";
import { KeyCapComponent } from "../pad-key/pad-key.component";
import { TranslatePipe } from "../i18n/i18n.service";

/** Icons the roulette shows before the one drawn */
export const REEL_STEPS = 16;

/**
 * The roulette's icons: `steps` objects picked at random (never twice in a row), then
 * the one drawn (`drawn`: unknown yet, a guest waiting for the host: a random one, set
 * when it comes)
 */
export function reelStrip(
  drawn: PowerId | null,
  steps = REEL_STEPS,
  random = Math.random
): PowerId[] {
  const strip: PowerId[] = [];
  for (let i = 0; i < steps; i++) {
    let id: PowerId;
    do {
      id = POWER_IDS[Math.floor(random() * POWER_IDS.length)];
    } while (POWER_IDS.length > 1 && id === strip[i - 1]);
    strip.push(id);
  }
  return [...strip, drawn ?? strip[steps - 1]];
}

/**
 * The object held (the item boxes'), the races' HUD on their maps and on the island: a
 * box taken, the roulette (the objects scroll past, slowing down, onto the one drawn,
 * `rollTime`), then its icon pops in with a flash, its uses left and its name with
 * the key that uses it. The draw is the engine's, made at once: the roulette only
 * shows it. The box itself: the screen that shows it places it (its host).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-power-slot",
  templateUrl: "./power-slot.component.html",
  styleUrls: ["./power-slot.component.scss"],
  imports: [KeyCapComponent, TranslatePipe],
  host: { "[class.full]": "!!info()" },
})
export class PowerSlotComponent {
  /** The object held, null: none */
  readonly power = input<PowerId | null>(null);
  readonly uses = input(0);
  /** Its name here, when a fight calls it otherwise (the Azure Dragon's rockets) */
  readonly label = input<string | null>(null);
  /** Still drawn: the roulette turns */
  readonly rolling = input(false);
  /** The roulette's length (ms): the engine's */
  readonly rollTime = input(ROLL_TIME);
  /** Hat Trick's talent: the objects kept in its hand so far (one more: told a moment) */
  readonly kept = input(0);
  /** The key's hint by the name (not on a touch screen: its own button) */
  readonly keyHint = input(true);

  readonly info = computed(() => {
    const id = this.power();
    return id ? POWERS[id] : null;
  });

  /** Its icon: as many objects as it has left */
  readonly icon = computed(() => {
    const id = this.power();
    return id ? powerIcon(id, this.uses()) : "";
  });
  /** More uses than its icon shows (a boss's rockets): told in figures */
  readonly many = computed(() => this.uses() > (this.info()?.uses ?? 1));

  /** The roulette's random objects, drawn anew each time it turns */
  private readonly passing = computed(() =>
    this.rolling() ? reelStrip(null).slice(0, REEL_STEPS) : []
  );

  /** The roulette's icons, the object drawn last (where it stops) */
  readonly reel = computed(() => {
    const passing = this.passing();
    if (passing.length === 0) {
      return [];
    }
    const drawn = this.power() ?? passing.at(-1);
    return [...passing, drawn].map((id) => POWERS[id].icon);
  });
}
