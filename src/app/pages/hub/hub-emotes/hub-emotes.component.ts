import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  signal,
} from "@angular/core";
import { EMOTES, EMOTE_COOLDOWN } from "../../../engine/multi/emotes";
import { MultiService } from "../../../engine/multi/multi.service";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/** The wheel's radius (CSS px: its emotes' centres), its margin to the screen's edges */
const RADIUS = 84;
const EDGE = 16;
/** The wheel over the touch button: this far above its top (CSS px) */
const ABOVE = 18;

/** The arrows: the next emote, the previous one */
const STEPS: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/** Where the wheel's centre is (CSS px, the viewport's) */
interface At {
  x: number;
  y: number;
}

/**
 * The quick emotes' wheel (MP08), an online party on the island: six emotes around
 * a close button. Opened by T (1 to 6 send at once, the wheel open or not), the pad's
 * right stick pressed (the cross picks, A sends, B closes), or the touch button
 * near FREIN: a tap opens it (a tap on an emote sends it), or held, slide onto an
 * emote and let go. One emote at most every EMOTE_COOLDOWN.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-emotes",
  templateUrl: "./hub-emotes.component.html",
  styleUrl: "./hub-emotes.component.scss",
  imports: [TranslatePipe],
})
export class HubEmotesComponent {
  private readonly multi = inject(MultiService);
  private readonly pad = inject(GamepadService);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  /** (afterNextRender outside the constructor needs one) */
  private readonly injector = inject(Injector);
  /** The keys shown (a keyboard: 1 to 6) */
  readonly keys = input(false);

  readonly emotes = EMOTES.map((emote, k) => {
    const angle = ((k * 60 - 90) * Math.PI) / 180;
    return {
      ...emote,
      key: k + 1,
      x: Math.round(Math.cos(angle) * RADIUS),
      y: Math.round(Math.sin(angle) * RADIUS),
    };
  });
  readonly open = signal(false);
  readonly at = signal<At>({ x: 0, y: 0 });
  /** The emote under the finger (sliding from the touch button) */
  readonly hot = signal<string | null>(null);
  /** An emote just sent: the next one waits */
  readonly cooling = signal(false);
  private coolTimer = 0;
  /** The touch button held: since when, the wheel already open then, moved off */
  private pressed: { wasOpen: boolean; moved: boolean } | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.coolTimer);
      this.pad.setOverlay("emotes", false);
    });
  }

  /** Opened (T, the pad), closed if open: by default right of the kart */
  toggle(focus = true) {
    if (this.open()) {
      this.close();
      return;
    }
    this.show(this.freeSpot(), focus);
  }

  close() {
    this.open.set(false);
    this.hot.set(null);
    this.pressed = null;
    this.pad.setOverlay("emotes", false);
  }

  /** An emote to everybody (if not too soon), the wheel closed */
  send(id: string) {
    if (this.multi.sendEmote(id)) {
      this.cooling.set(true);
      clearTimeout(this.coolTimer);
      this.coolTimer = window.setTimeout(
        () => this.cooling.set(false),
        EMOTE_COOLDOWN
      );
    }
    this.close();
  }

  /**
   * The keys while the island drives (the page's): T opens or closes, 1 to 6 send,
   * Escape closes; open, the arrows move between the emotes. True when taken.
   */
  onKey(event: KeyboardEvent): boolean {
    if (event.repeat) {
      return false;
    }
    const digit =
      /^Digit([1-9])$/.exec(event.code) ?? /^Numpad([1-9])$/.exec(event.code);
    const emote = digit ? this.emotes[Number(digit[1]) - 1] : undefined;
    if (emote) {
      event.preventDefault();
      this.send(emote.id);
      return true;
    }
    if (event.code === "KeyT") {
      event.preventDefault();
      this.toggle(true);
      return true;
    }
    if (!this.open()) {
      return false;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      this.close();
      return true;
    }
    const step = STEPS[event.key] ?? 0;
    if (step) {
      event.preventDefault();
      this.moveFocus(step);
      return true;
    }
    // (Enter: the focused emote's button clicks itself)
    return event.key === "Enter";
  }

  // ---- The touch button (in the page's touch controls) ----

  /** Pressed: the wheel over it (unless already open) */
  press(event: PointerEvent) {
    event.preventDefault();
    const button = event.currentTarget as HTMLElement;
    button.setPointerCapture?.(event.pointerId);
    const wasOpen = this.open();
    this.pressed = { wasOpen, moved: false };
    if (!wasOpen) {
      const rect = button.getBoundingClientRect();
      this.show(
        this.clamp({
          x: rect.left + rect.width / 2,
          y: rect.top - ABOVE - RADIUS - 28,
        }),
        false
      );
    }
  }

  /** Held and moved: the emote under the finger lit */
  drag(event: PointerEvent) {
    if (!this.pressed) {
      return;
    }
    const under = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-emote]");
    const id = under?.dataset["emote"] ?? null;
    this.hot.set(id);
    if (id) {
      this.pressed.moved = true;
    }
  }

  /** Let go: on an emote, sent; a tap on the open wheel's button closes it */
  release() {
    const pressed = this.pressed;
    if (!pressed) {
      return;
    }
    this.pressed = null;
    const hot = this.hot();
    this.hot.set(null);
    if (hot) {
      this.send(hot);
    } else if (pressed.wasOpen && !pressed.moved) {
      this.close();
    }
  }

  // ----

  private show(at: At, focus: boolean) {
    this.at.set(at);
    this.open.set(true);
    if (focus) {
      // (the pad's cross and A act on the focused emote)
      this.pad.setOverlay("emotes", true);
      afterNextRender(
        () =>
          this.host.nativeElement
            .querySelector<HTMLElement>("[data-emote]")
            ?.focus({ preventScroll: true }),
        { injector: this.injector }
      );
    }
  }

  /** Right of the kart, low: the road ahead stays in view */
  private freeSpot(): At {
    return this.clamp({
      x: window.innerWidth * 0.76,
      y: window.innerHeight * 0.56,
    });
  }

  private clamp(at: At): At {
    const room = RADIUS + 40;
    return {
      x: Math.min(
        Math.max(at.x, room + EDGE),
        Math.max(room + EDGE, window.innerWidth - room - EDGE)
      ),
      y: Math.min(
        Math.max(at.y, room + EDGE),
        Math.max(room + EDGE, window.innerHeight - room - EDGE)
      ),
    };
  }

  private moveFocus(step: number) {
    const buttons = [
      ...this.host.nativeElement.querySelectorAll<HTMLElement>("[data-emote]"),
    ];
    if (buttons.length === 0) {
      return;
    }
    const index = buttons.indexOf(document.activeElement as HTMLElement);
    const next =
      index < 0 ? 0 : (index + step + buttons.length) % buttons.length;
    buttons[next].focus({ preventScroll: true });
  }
}
