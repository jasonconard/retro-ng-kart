import { DestroyRef, Injectable, inject } from "@angular/core";
import { NavigationEnd, Router } from "@angular/router";
import { filter } from "rxjs";
import { AudioService } from "../../engine/services/audio.service";
import { MenuMusicService } from "./menu-music.service";

export type MenuSfx = "move" | "confirm" | "back";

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
 * The menus' sound effects (synthesized, retro blips): a blip when the cursor moves,
 * a rising chime when a choice is confirmed, a falling one when going back. Heard on
 * the menu screens only (as the menu music), from the keyboard and the clicks.
 * A clickable element can choose its sound with `data-sfx` (move, confirm, back,
 * none); otherwise a link confirms (it opens a screen), a button moves.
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
    if (!element || element.matches(":disabled, [aria-disabled=true]")) {
      return null;
    }
    const chosen = element.getAttribute("data-sfx");
    if (chosen) {
      return chosen === "none" ? null : (chosen as MenuSfx);
    }
    return element.matches("a[href]") ? "confirm" : "move";
  }

  /** A menu opened (true) or closed over a game screen */
  setOverlay(open: boolean) {
    this.overlay = open;
  }

  play(sfx: MenuSfx) {
    this.audio.synth((ctx, out) => SOUNDS[sfx](ctx, out));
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

/** One note: a square wave from `from` to `to` Hz, `start` s from now, `length` s */
function note(
  ctx: BaseAudioContext,
  out: AudioNode,
  {
    from,
    to = from,
    start = 0,
    length,
    volume = 0.12,
    type = "square",
  }: {
    from: number;
    to?: number;
    start?: number;
    length: number;
    volume?: number;
    type?: OscillatorType;
  }
) {
  const t = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) {
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
  }
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

const SOUNDS: Record<MenuSfx, (ctx: BaseAudioContext, out: AudioNode) => void> =
  {
    // A short, light tick
    move: (ctx, out) =>
      note(ctx, out, { from: 1250, to: 1500, length: 0.05, volume: 0.07 }),
    // Two rising notes, then a bright one (a fifth, an octave)
    confirm: (ctx, out) => {
      note(ctx, out, { from: 660, length: 0.07 });
      note(ctx, out, { from: 990, start: 0.06, length: 0.07 });
      note(ctx, out, {
        from: 1320,
        start: 0.12,
        length: 0.16,
        type: "triangle",
        volume: 0.16,
      });
    },
    // Two falling notes
    back: (ctx, out) => {
      note(ctx, out, { from: 700, to: 620, length: 0.07, volume: 0.1 });
      note(ctx, out, {
        from: 470,
        to: 400,
        start: 0.07,
        length: 0.12,
        volume: 0.1,
      });
    },
  };
