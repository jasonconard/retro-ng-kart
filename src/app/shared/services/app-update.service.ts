import { DestroyRef, Injectable, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { SwUpdate } from "@angular/service-worker";
import { version } from "../../../../package.json";

/** How often a new version is looked for while playing (ms) */
const CHECK_EVERY = 30 * 60 * 1000;

/**
 * Where the game's update stands: nothing new, a new version being downloaded, ready
 * (a restart switches to it), or its download failed.
 */
export type UpdateState = "idle" | "downloading" | "ready" | "failed";

/** A version's number, from the service worker's appData ("" when unknown) */
function versionOf(appData: object | undefined): string {
  return (appData as { version?: string } | undefined)?.version ?? "";
}

/**
 * The game's updates (installed app or browser), shared by the update offer, the
 * title screen and the settings. The service worker downloads a new release in the
 * background, but it would only be used once the app is fully closed (an iPhone's
 * home screen app hardly ever is): it is looked for at launch, when the app comes
 * back on the screen and every 30 min, and a restart switches to it. Without the
 * service worker (development, tests): always "idle".
 */
@Injectable({ providedIn: "root" })
export class AppUpdateService {
  private readonly swUpdate = inject(SwUpdate, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  /** Updates looked for (the service worker on) */
  readonly enabled = !!this.swUpdate?.isEnabled;
  /** The version running */
  readonly current = version;
  readonly state = signal<UpdateState>("idle");
  /** The new version's number ("" when unknown, null: none) */
  readonly next = signal<string | null>(null);
  /** A check asked from the settings, under way */
  readonly checking = signal(false);
  /** The offer put off ("Plus tard"): the version stays ready */
  readonly putOff = signal(false);

  constructor() {
    if (this.enabled) {
      this.watch();
    }
  }

  /** Looks for a new version now: true when one was found */
  async checkNow(): Promise<boolean> {
    if (!this.swUpdate || !this.enabled) {
      return false;
    }
    this.checking.set(true);
    try {
      return await this.swUpdate.checkForUpdate();
    } catch {
      return false;
    } finally {
      this.checking.set(false);
    }
  }

  /** The offer put off: kept ready, offered again from the menus */
  later() {
    this.putOff.set(true);
  }

  /** Switches to the downloaded version (the page is loaded again from it) */
  async restart() {
    try {
      await this.swUpdate?.activateUpdate();
    } finally {
      document.location.reload();
    }
  }

  private watch() {
    const swUpdate = this.swUpdate as SwUpdate;
    swUpdate.versionUpdates
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        switch (event.type) {
          case "VERSION_DETECTED":
            this.next.set(versionOf(event.version.appData));
            this.state.set("downloading");
            break;
          case "VERSION_READY":
            this.next.set(versionOf(event.latestVersion.appData));
            this.state.set("ready");
            break;
          case "VERSION_INSTALLATION_FAILED":
            // (a version already downloaded stays ready)
            if (this.state() !== "ready") {
              this.state.set("failed");
            }
            break;
          case "NO_NEW_VERSION_DETECTED":
            if (this.state() === "failed") {
              this.state.set("idle");
            }
            break;
        }
      });
    // Broken cache (files of the running version gone): only a reload can fix it
    swUpdate.unrecoverable
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => document.location.reload());
    const look = () => swUpdate.checkForUpdate().catch(() => undefined);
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
