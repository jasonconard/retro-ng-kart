import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { POWERS } from "../../engine/models/power";
import { THREAT_CLOSE, Threat } from "../../engine/world/threats";

const SIDES = { [-1]: "left", 0: "behind", 1: "right" } as const;

/**
 * What is about to hit the player out of its sight (world/threats.ts): the object's
 * picture in a bubble at the bottom of the screen, on the side it comes from, blinking
 * fast once it is close. Catches no click.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-threats",
  templateUrl: "./threats.component.html",
  styleUrls: ["./threats.component.scss"],
})
export class ThreatsComponent {
  readonly threats = input.required<readonly Threat[]>();
  protected readonly shown = computed(() =>
    this.threats().map(({ power, side, eta }, index, all) => ({
      key: `${power}${side}`,
      icon: POWERS[power].icon,
      side: SIDES[side],
      close: eta < THREAT_CLOSE,
      // (two from the same side: one over the other)
      over: all.slice(0, index).some((other) => other.side === side),
    }))
  );
}
