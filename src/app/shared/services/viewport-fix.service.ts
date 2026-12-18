import { DOCUMENT, DestroyRef, Injectable, inject } from "@angular/core";

/** When the screen has settled after a turn, the delays (ms) the sizes are read again */
export const SETTLE_DELAYS = [80, 250, 600, 1200];

/**
 * iOS (Safari and the game on the home screen) keeps stale sizes after the
 * screen turns: after landscape → portrait → landscape, the page stays
 * scrolled by the old safe area and the first resize event comes before the
 * final size, leaving a band at the bottom. On every turn, the page is put
 * back at the top and the resize event sent again once things have settled,
 * so every screen (island, races, menus) reads the real size.
 */
@Injectable({ providedIn: "root" })
export class ViewportFixService {
  private readonly window = inject(DOCUMENT).defaultView;
  private timers: ReturnType<typeof setTimeout>[] = [];
  /** The last size seen (the resize events sent here change nothing: no loop) */
  private last = "";

  constructor() {
    const win = this.window;
    if (!win) {
      return;
    }
    const stop = new AbortController();
    const signal = stop.signal;
    inject(DestroyRef).onDestroy(() => {
      stop.abort();
      this.timers.forEach((t) => clearTimeout(t));
    });
    win.addEventListener("orientationchange", () => this.settle(), { signal });
    win.screen?.orientation?.addEventListener?.("change", () => this.settle(), {
      signal,
    });
    win.visualViewport?.addEventListener(
      "resize",
      () => {
        const size = `${win.innerWidth}x${win.innerHeight}`;
        if (size !== this.last) {
          this.last = size;
          this.settle();
        }
      },
      { signal }
    );
  }

  /** The page back at the top, then the sizes read again as the screen settles */
  settle() {
    const win = this.window;
    if (!win) {
      return;
    }
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = SETTLE_DELAYS.map((delay) =>
      setTimeout(() => {
        win.scrollTo(0, 0);
        win.document.documentElement.scrollTop = 0;
        win.document.body.scrollTop = 0;
        this.last = `${win.innerWidth}x${win.innerHeight}`;
        win.dispatchEvent(new Event("resize"));
      }, delay)
    );
  }
}
