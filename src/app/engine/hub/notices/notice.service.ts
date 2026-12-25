import { Injectable, computed, signal } from "@angular/core";
import type { CarnetToast } from "../carnet/carnet.service";

/** A notice's time on screen (ms): a success's and a discovery's alike */
export const NOTICE_TIME = 4000;
/** Notices shown at once (the next ones wait, the first of them in a grey card) */
export const NOTICES_SHOWN = 2;
/** A phone, a tablet: a card at a time, a small one, this long (ms) */
export const COMPACT_TIME = 2000;

/** A count in a zone (« Lieux 7/12 ») */
export interface ZoneCount {
  found: number;
  total: number;
}

/** A zone's progress, told in a discovery's card: its places and its animals apart */
export interface ZoneProgress {
  /** The zone's name (« Collines sakura ») */
  name: string;
  places: ZoneCount;
  animals: ZoneCount;
  /** The count the discovery just raised (its new notch lit white) */
  fresh: "places" | "animals" | null;
  /** Everything found there: the golden card */
  complete: boolean;
}

/** A card of the notifications' pile (left, under the place's name or the map) */
export interface Notice {
  id: number;
  kind: "success" | "place" | "species" | "boss" | "hint";
  /** Its own color, whatever its kind: a rare animal's azure card */
  tone?: "rare";
  /** « Succès débloqué », « Lieu découvert »... */
  eyebrow: string;
  name: string;
  /** Its waiting card's line (« Animal : Renard roux ») */
  waiting: string;
  /** A boss's line under its name (« Serpent des sables · repère sur la carte ») */
  line?: string;
  /** A success's coins (« +50 ») */
  gain?: number;
  /** A discovery's zone */
  zone?: ZoneProgress;
  /** A discovery's own details (the pointer by the kart aims at it) */
  toast?: CarnetToast;
  /** Its time on screen (ms) */
  time: number;
  /** Shown since (performance.now()), its time left kept while paused */
  left: number;
}

/** A boss first (the top of the pile), a success, then a discovery (a hint read too) */
const RANKS: Record<Notice["kind"], number> = {
  boss: -1,
  success: 0,
  place: 1,
  species: 1,
  hint: 1,
};
const rank = (notice: Notice) => RANKS[notice.kind];

/**
 * The notifications' pile: the successes and the discoveries, two cards at most (the
 * success before the discovery, the newest above), the next one waiting in a grey
 * card; each 4 s on screen, its time left drawn under it. Paused under the pause menu
 * and a challenge's result (they come first), then on again.
 */
@Injectable({ providedIn: "root" })
export class NoticeService {
  private readonly shownList = signal<Notice[]>([]);
  private readonly queue = signal<Notice[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly started = new Map<number, number>();
  private nextId = 1;
  readonly paused = signal(false);
  /**
   * A touch screen: one small card at a time (its name, no counts, no waiting card),
   * COMPACT_TIME each: the rest is read in the Progression menu
   */
  readonly compact = signal(false);
  /** Told each card shown (the hub plays its sound) */
  onShown: ((notice: Notice) => void) | null = null;

  /** The cards shown: the successes first, then the newest above */
  readonly shown = computed(() =>
    [...this.shownList()].sort((a, b) => rank(a) - rank(b) || b.id - a.id)
  );
  /** The first one waiting (its grey card), and how many wait */
  readonly waiting = computed(() => this.queue()[0] ?? null);
  readonly waitingCount = computed(() => this.queue().length);
  /** The newest discovery shown (the pointer by the kart aims at it) */
  readonly discovery = computed(
    () => this.shown().find((notice) => notice.toast)?.toast ?? null
  );

  /** A notice told: shown if there is room, else waiting (a success before the rest) */
  push(notice: Omit<Notice, "id" | "time" | "left"> & { time?: number }) {
    const wanted = notice.time ?? NOTICE_TIME;
    const time = this.compact() ? Math.min(COMPACT_TIME, wanted) : wanted;
    const full: Notice = { ...notice, id: this.nextId++, time, left: time };
    const queue = [...this.queue(), full].sort(
      (a, b) => rank(a) - rank(b) || a.id - b.id
    );
    this.queue.set(queue);
    this.fill();
  }

  /** Everything gone (the island left) */
  clear() {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this.started.clear();
    this.shownList.set([]);
    this.queue.set([]);
  }

  /** Paused (the pause menu, a challenge's result): the time left kept */
  setPaused(paused: boolean) {
    if (paused === this.paused()) {
      return;
    }
    this.paused.set(paused);
    if (paused) {
      const now = performance.now();
      this.shownList.update((list) =>
        list.map((notice) => ({
          ...notice,
          left: Math.max(
            0,
            notice.left - (now - (this.started.get(notice.id) ?? now))
          ),
        }))
      );
      for (const timer of this.timers.values()) {
        clearTimeout(timer);
      }
      this.timers.clear();
    } else {
      for (const notice of this.shownList()) {
        this.start(notice);
      }
      this.fill();
    }
  }

  private fill() {
    if (this.paused()) {
      return;
    }
    const room = this.compact() ? 1 : NOTICES_SHOWN;
    while (this.shownList().length < room && this.queue().length > 0) {
      const [next, ...rest] = this.queue();
      this.queue.set(rest);
      this.shownList.update((list) => [...list, next]);
      this.start(next);
      // (a card back from the pause, its time already started: heard once)
      if (next.left === next.time) {
        this.onShown?.(next);
      }
    }
  }

  private start(notice: Notice) {
    this.started.set(notice.id, performance.now());
    this.timers.set(
      notice.id,
      setTimeout(() => this.done(notice.id), notice.left)
    );
  }

  private done(id: number) {
    this.timers.delete(id);
    this.started.delete(id);
    this.shownList.update((list) => list.filter((notice) => notice.id !== id));
    this.fill();
  }
}
