import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from "@angular/core";
import { RECONNECT_WINDOW } from "../../../engine/multi/multi-config";
import { MultiService } from "../../../engine/multi/multi.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/** The countdown's refresh (ms) */
const EVERY = 250;

/**
 * The host lost (MP09), a guest's banner: its countdown while the host is tried
 * again (the same code), the party left at once if wished. Back, the banner goes;
 * not back in time, the party ends (the guest's clock and weather found again).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-host-lost",
  templateUrl: "./hub-host-lost.component.html",
  styleUrl: "./hub-host-lost.component.scss",
  imports: [TranslatePipe],
})
export class HubHostLostComponent {
  readonly multi = inject(MultiService);
  private readonly now = signal(performance.now());

  /** The seconds left */
  readonly left = computed(() => {
    const until = this.multi.reconnectUntil();
    return until === null
      ? 0
      : Math.max(0, Math.ceil((until - this.now()) / 1000));
  });
  /** The bar's share left (1: full) */
  readonly share = computed(() => {
    const until = this.multi.reconnectUntil();
    return until === null
      ? 0
      : Math.min(1, Math.max(0, (until - this.now()) / RECONNECT_WINDOW));
  });

  constructor() {
    const timer = window.setInterval(
      () => this.now.set(performance.now()),
      EVERY
    );
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
