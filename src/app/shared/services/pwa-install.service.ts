import { Injectable, computed, signal } from "@angular/core";
import { isNativeApp } from "../native";

/** The browser's offer to install the app (Chrome, Edge, Android) */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type InstallWindow = Window & {
  __installPrompt?: InstallPromptEvent | null;
};

/**
 * Installing the game (PWA): the browser's own offer when it makes one (kept by
 * index.html: it may come before the app starts), else instructions (iPhone, iPad:
 * Share > Add to Home Screen). Nothing once installed.
 */
@Injectable({ providedIn: "root" })
export class PwaInstallService {
  private readonly prompt = signal<InstallPromptEvent | null>(
    (window as InstallWindow).__installPrompt ?? null
  );
  /** Running as the installed app (or just installed) */
  readonly installed = signal(PwaInstallService.standalone());
  /** iPhone / iPad: no offer, installed from Safari's Share menu */
  readonly ios =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  /** The install button is shown */
  readonly available = computed(
    () => !this.installed() && (this.prompt() !== null || this.ios)
  );
  /** The browser can install it at once (else: the instructions) */
  readonly canPrompt = computed(() => this.prompt() !== null);

  constructor() {
    window.addEventListener("installpromptready", () =>
      this.prompt.set((window as InstallWindow).__installPrompt ?? null)
    );
    window.addEventListener("appinstalled", () => {
      this.installed.set(true);
      this.forget();
    });
  }

  /** The browser's install dialog; true: installed */
  async install(): Promise<boolean> {
    const event = this.prompt();
    if (!event) {
      return false;
    }
    await event.prompt();
    const { outcome } = await event.userChoice;
    // (an offer can be shown once)
    this.forget();
    if (outcome === "accepted") {
      this.installed.set(true);
    }
    return outcome === "accepted";
  }

  private forget() {
    (window as InstallWindow).__installPrompt = null;
    this.prompt.set(null);
  }

  private static standalone(): boolean {
    return (
      isNativeApp() ||
      window.matchMedia?.("(display-mode: standalone)").matches ||
      window.matchMedia?.("(display-mode: fullscreen)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  }
}
