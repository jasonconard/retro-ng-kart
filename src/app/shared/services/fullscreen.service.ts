import { Injectable, signal } from "@angular/core";

type FullscreenDocument = Document & {
  webkitCancelFullScreen?: () => Promise<void>;
  webkitFullscreenElement?: Element | null;
};
type FullscreenElement = HTMLElement & {
  webkitRequestFullScreen?: () => Promise<void>;
};

/** The whole page in full screen (the corner button, the settings) */
@Injectable({ providedIn: "root" })
export class FullscreenService {
  readonly enabled = signal(false);

  constructor() {
    // (left with Escape, or by the browser: the button follows)
    document.addEventListener("fullscreenchange", () => this.sync());
    document.addEventListener("webkitfullscreenchange", () => this.sync());
  }

  toggle() {
    this.set(!this.enabled());
  }

  set(on: boolean) {
    const doc = document as FullscreenDocument;
    if (!on) {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        (doc.exitFullscreen || doc.webkitCancelFullScreen)?.call(doc);
      }
      this.enabled.set(false);
      return;
    }
    const el = document.documentElement as FullscreenElement;
    const request = el.requestFullscreen || el.webkitRequestFullScreen;
    // (refused without a user gesture, or not supported: stays off)
    Promise.resolve(request?.call(el))
      .then(() => this.sync())
      .catch(() => this.sync());
    this.enabled.set(true);
  }

  private sync() {
    const doc = document as FullscreenDocument;
    this.enabled.set(!!(doc.fullscreenElement || doc.webkitFullscreenElement));
  }
}
