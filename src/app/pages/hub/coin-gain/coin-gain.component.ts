import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from "@angular/core";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import {
  COIN_END,
  coinFrame,
  coinText,
} from "../../../engine/hub/notices/coin-gain";
import { IconComponent } from "../../../menu/ui/icon.component";

/**
 * The coins a success gave (design « 4 · Pièces gagnées »): the coin, the total going
 * up in a few seconds, « +gain »; under the place's name (a computer) or the mini-map (a
 * phone), its own line (the notifications' pile below it never moves).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-coin-gain",
  imports: [IconComponent],
  template: `
    @if (frame(); as f) {
      <div
        class="coins"
        [class]="'coins ' + f.phase"
        role="status">
        <span class="coin"><app-icon name="coins" /></span>
        <b class="total">{{ text(f.total) }}</b>
        <span class="gain">+{{ gain()?.plus }}</span>
      </div>
    }
  `,
  styleUrls: ["./coin-gain.component.scss"],
})
export class CoinGainComponent {
  private readonly challenges = inject(ChallengeService);
  readonly gain = this.challenges.coinGain;
  /** performance.now(), each frame while the line shows */
  private readonly now = signal(performance.now());
  private raf = 0;

  readonly frame = computed(() => {
    const gain = this.gain();
    if (!gain) {
      return null;
    }
    const frame = coinFrame(this.now() - gain.at, gain.from, gain.gain);
    return frame.phase === "done" ? null : frame;
  });

  readonly text = coinText;

  constructor() {
    effect(() => {
      if (this.gain() && !this.raf) {
        this.tick();
      }
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.raf));
  }

  private tick = () => {
    this.now.set(performance.now());
    const gain = this.gain();
    if (gain && this.now() - gain.at < COIN_END) {
      this.raf = requestAnimationFrame(this.tick);
    } else {
      this.raf = 0;
    }
  };
}
