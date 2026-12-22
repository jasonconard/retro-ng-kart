import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router } from "@angular/router";
import { filter, map } from "rxjs";
import { AppUpdateService } from "../services/app-update.service";
import { TranslatePipe } from "../i18n/i18n.service";

/** The screens where the offer waits (a race, a fight, the island: never mid-drive) */
const BUSY = /^\/(|course|sandbox|hub|coupes\/[^/]+|defis(?:\/[^/]+){2})$/;

/**
 * Offers the new version of the game, once downloaded (AppUpdateService), on a menu
 * screen only (it waits during a race). "Plus tard": still ready, offered again on
 * the title screen and in the settings, and used at the next launch anyway.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-update-prompt",
  imports: [TranslatePipe],
  templateUrl: "./update-prompt.component.html",
  styleUrls: ["./update-prompt.component.scss"],
})
export class UpdatePromptComponent {
  protected readonly update = inject(AppUpdateService);
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => (event as NavigationEnd).urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );
  /** The offer on the screen */
  protected readonly shown = computed(
    () =>
      this.update.state() === "ready" &&
      !this.update.putOff() &&
      !BUSY.test(this.url().split("?")[0])
  );

  protected later() {
    this.update.later();
  }

  protected restart() {
    void this.update.restart();
  }
}
