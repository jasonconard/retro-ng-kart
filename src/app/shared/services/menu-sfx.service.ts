import { DestroyRef, Injectable, inject } from "@angular/core";
import { NavigationEnd, Router } from "@angular/router";
import { filter } from "rxjs";
import { AudioService } from "../../engine/services/audio.service";
import { MenuMusicService } from "./menu-music.service";

export type MenuSfx = "move" | "confirm" | "back" | "error" | "open";

/** The keys that move the cursor (or change a choice) in the menus */
const MOVE_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Tab",
  "c",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
]);

/**
 * The menus' sound effects (recorded files, MENU_SOUNDS): a pop when the cursor
 * moves, two rising notes when a choice is confirmed, two falling ones when going
 * back, a soft bonk on a locked choice, a whoosh when a panel opens. Heard on the
 * menu screens only (as the menu music), from the keyboard and the clicks.
 * A clickable element can choose its sound with `data-sfx` (move, confirm, back,
 * error, open, none); otherwise a locked one (aria-disabled) bonks, one that opens
 * a panel (aria-expanded false, aria-haspopup) whooshes, a link confirms (it opens
 * a screen), a button moves.
 */
@Injectable({ providedIn: "root" })
export class MenuSfxService {
  private audio = inject(AudioService);
  private inMenu = false;
  /** A menu drawn over a game (the island's pause): heard there too */
  private overlay = false;

  constructor() {
    const router = inject(Router);
    const sub = router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.inMenu = MenuMusicService.isMenu(e.urlAfterRedirects);
      });
    const onKey = (event: KeyboardEvent) => this.onKeydown(event);
    const onClick = (event: MouseEvent) => this.onClick(event);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("click", onClick, true);
    inject(DestroyRef).onDestroy(() => {
      sub.unsubscribe();
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("click", onClick, true);
    });
  }

  /** The sound of a key, if it has one */
  static keySound(event: KeyboardEvent): MenuSfx | null {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return null;
    }
    const target = event.target as HTMLElement | null;
    if (target?.matches?.("input, textarea, select")) {
      return null;
    }
    if (event.key === "Enter") {
      return "confirm";
    }
    if (event.key === "Escape") {
      return "back";
    }
    return MOVE_KEYS.has(
      event.key.length === 1 ? event.key.toLowerCase() : event.key
    )
      ? "move"
      : null;
  }

  /** The sound of a click on this element, if it has one */
  static clickSound(target: Element | null): MenuSfx | null {
    const element = target?.closest?.(
      "[data-sfx], a[href], button, [role=button]"
    );
    if (!element || element.matches(":disabled")) {
      return null;
    }
    const chosen = element.getAttribute("data-sfx");
    if (chosen) {
      return chosen === "none" ? null : (chosen as MenuSfx);
    }
    if (element.matches("[aria-disabled=true]")) {
      return "error";
    }
    if (
      element.matches(
        "[aria-expanded=false], [aria-haspopup]:not([aria-haspopup=false])"
      )
    ) {
      return "open";
    }
    return element.matches("a[href]") ? "confirm" : "move";
  }

  /** A menu opened (true) or closed over a game screen */
  setOverlay(open: boolean) {
    this.overlay = open;
  }

  play(sfx: MenuSfx) {
    const sound = MENU_SOUNDS[sfx];
    this.audio.playFile(sound.url, sound.volume);
  }

  private onKeydown(event: KeyboardEvent) {
    if (!this.inMenu && !this.overlay) {
      return;
    }
    const sfx = MenuSfxService.keySound(event);
    if (sfx) {
      this.play(sfx);
    }
  }

  private onClick(event: MouseEvent) {
    // (a click made by the keyboard, Enter on a link: its key already sounded)
    if ((!this.inMenu && !this.overlay) || event.detail === 0) {
      return;
    }
    const sfx = MenuSfxService.clickSound(event.target as Element | null);
    if (sfx) {
      this.play(sfx);
    }
  }
}

/** Each sound's file (recorded with ElevenLabs, tools/sfx) and its volume */
export const MENU_SOUNDS: Record<MenuSfx, { url: string; volume: number }> = {
  // A soft bubbly pop
  move: { url: "assets/sfx/menu/move.mp3", volume: 0.45 },
  // Two quick rising notes
  confirm: { url: "assets/sfx/menu/confirm.mp3", volume: 0.55 },
  // Two soft falling notes
  back: { url: "assets/sfx/menu/back.mp3", volume: 0.5 },
  // A friendly low double bonk (a locked choice)
  error: { url: "assets/sfx/menu/error.mp3", volume: 0.5 },
  // A panel sliding open
  open: { url: "assets/sfx/menu/open.mp3", volume: 0.5 },
};
