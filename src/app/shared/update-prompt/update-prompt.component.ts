import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from "@angular/core";
import { takeUntilDestroyed, toSignal } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router } from "@angular/router";
import { SwUpdate } from "@angular/service-worker";
import { filter, map } from "rxjs";
import { version } from "../../../../package.json";

/** How often a new version is looked for while playing (ms) */
const CHECK_EVERY = 30 * 60 * 1000;
/** The screens where the offer waits (a race, a fight, the island: never mid-drive) */
const BUSY =
  /^\/(course|sandbox|hub|arene\/combat|coupes\/[^/]+|defis(?:\/[^/]+){2})$/;

/**
 * Offers the new version of the game (installed app or browser). The service worker
 * downloads a new release in the background, but it would only be used once the app
 * is fully closed (an iPhone's home screen app hardly ever is). It is looked for at
 * launch, when the app comes back on the screen and every 30 min; once downloaded, a
 * restart is offered, on a menu screen only (it waits during a race). "Plus tard":
 * used at the next launch.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-update-prompt",
  templateUrl: "./update-prompt.component.html",
  styleUrls: ["./update-prompt.component.scss"],
})
export class UpdatePromptComponent {
  private readonly swUpdate = inject(SwUpdate);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  /** The version running */
  protected readonly current = version;
  /** A new version is downloaded: its number ("" when unknown) */
  protected readonly ready = signal<string | null>(null);
  /** Put off ("Plus tard") */
  private readonly putOff = signal(false);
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
      this.ready() !== null &&
      !this.putOff() &&
      !BUSY.test(this.url().split("?")[0])
  );

  constructor() {
    if (this.swUpdate.isEnabled) {
      this.watch();
    }
  }

  protected later() {
    this.putOff.set(true);
  }

  /** Switches to the downloaded version (the page is loaded again from it) */
  protected async restart() {
    try {
      await this.swUpdate.activateUpdate();
    } finally {
      document.location.reload();
    }
  }

  private watch() {
    this.swUpdate.versionUpdates
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        if (event.type === "VERSION_READY") {
          const next = event.latestVersion.appData as
            { version?: string } | undefined;
          this.ready.set(next?.version ?? "");
        }
      });
    // Broken cache (files of the running version gone): only a reload can fix it
    this.swUpdate.unrecoverable
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => document.location.reload());
    const look = () => this.swUpdate.checkForUpdate().catch(() => undefined);
    const onVisible = () => document.visibilityState === "visible" && look();
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(look, CHECK_EVERY);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    });
    void look();
  }
}
