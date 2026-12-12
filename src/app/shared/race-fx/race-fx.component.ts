import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { ReplayAnimationDirective } from "../directives/replay-animation.directive";

/**
 * What a race lays over the whole view (on its map and on the island), catching no
 * click: poisoned, a green fog and a blur; the slipstream, wind streaks on the edges,
 * thicker as it charges, then a burst at its boost. It fills the box of the screen
 * that shows it (its nearest positioned parent).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-race-fx",
  templateUrl: "./race-fx.component.html",
  styleUrls: ["./race-fx.component.scss"],
  imports: [ReplayAnimationDirective],
})
export class RaceFxComponent {
  readonly poisoned = input(false);
  /** The slipstream's gauge (0..1) */
  readonly slipstream = input(0);
  /** The time of its last boost (0: none): the burst plays again at each one */
  readonly slipstreamBoost = input(0);
}
