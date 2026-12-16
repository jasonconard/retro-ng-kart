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

/** How often the download's progress is measured (ms) */
const MEASURE_EVERY = 250;

/**
 * How far a new version's download is (0-1): the app's files stored for it, and the
 * game's files kept by the running version (re-downloaded when they changed). Held
 * under 1 until the service worker says it is ready.
 */
export function downloadShare(
  appTotal: number,
  appDone: number,
  gameTotal: number,
  gameDone: number
): number {
  const total = appTotal + gameTotal;
  if (total <= 0) {
    return 0;
  }
  const done = Math.min(appDone, appTotal) + Math.min(gameDone, gameTotal);
  return Math.min(0.99, done / total);
}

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
  /** The new version's download, 0-1 (null: not measured, the bar waits) */
  readonly progress = signal<number | null>(null);
  private measuring = 0;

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

  /**
   * The download's progress, measured while it goes on: the service worker says
   * nothing between « found » and « ready », but it stores the new version's files in
   * caches named after it (…:<hash>:assets:app:cache, …:game:cache), the list of the
   * app's files in its manifest (ngsw.json). Best effort: unknown, the bar just waits.
   */
  private async measure(hash: string) {
    const run = ++this.measuring;
    try {
      if (!("caches" in globalThis)) {
        return;
      }
      const manifest = (await fetch(new URL("ngsw.json", document.baseURI), {
        cache: "no-store",
      }).then((response) => response.json())) as {
        assetGroups?: { name: string; urls: string[] }[];
      };
      const appTotal =
        manifest.assetGroups?.find((group) => group.name === "app")?.urls
          .length ?? 0;
      const count = async (name: string | undefined) =>
        name ? (await (await caches.open(name)).keys()).length : 0;
      // (this game's caches only: other sites may share the domain, as on GitHub
      // Pages, « ngsw:/<their path>/:… »)
      const scope = `ngsw:${new URL(document.baseURI).pathname}:`;
      const ours = async () =>
        (await caches.keys()).filter((n) => n.startsWith(scope));
      // (the game's files the running version keeps: the most of the other versions)
      const names = await ours();
      const gameTotal = Math.max(
        0,
        ...(await Promise.all(
          names
            .filter(
              (n) => n.endsWith(":assets:game:cache") && !n.includes(hash)
            )
            .map((n) => count(n))
        ))
      );
      while (run === this.measuring && this.state() === "downloading") {
        const now = await ours();
        const mine = (group: string) =>
          now.find((n) => n.endsWith(`:${hash}:assets:${group}:cache`));
        const share = downloadShare(
          appTotal,
          await count(mine("app")),
          gameTotal,
          await count(mine("game"))
        );
        if (run === this.measuring && this.state() === "downloading") {
          this.progress.set(Math.max(this.progress() ?? 0, share));
        }
        await new Promise((resolve) => setTimeout(resolve, MEASURE_EVERY));
      }
    } catch {
      // (not measured: the bar keeps waiting)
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
            this.progress.set(null);
            void this.measure(event.version.hash);
            break;
          case "VERSION_READY":
            this.next.set(versionOf(event.latestVersion.appData));
            this.state.set("ready");
            this.progress.set(1);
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
