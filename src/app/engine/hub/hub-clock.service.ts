import { Injectable, signal } from "@angular/core";

/** A day on the island lasts this long (real ms): 24 min, one hour a minute */
export const DAY_LENGTH = 24 * 60 * 1000;
const STORAGE_KEY = "retro-ng-kart.hub-clock";
/** The hour of a first visit */
const FIRST_HOUR = 9;
/** Saved at most this often while driving (ms) */
const SAVE_EVERY = 5000;

/**
 * The island's clock: the hour (0..24) goes on while the hub is played, a day in 24
 * minutes, and is kept in the browser between two visits. Something may force an hour
 * (a race at night, a story...): the clock stays there until released.
 */
@Injectable({ providedIn: "root" })
export class HubClockService {
  /** The hour shown and lit (the forced one if any) */
  readonly hour = signal(HubClockService.load());
  /** The forced hour, or null */
  readonly forced = signal<number | null>(null);
  private running = this.hour();
  private savedAt = 0;

  /** The time goes on (real ms) */
  advance(delta: number) {
    this.running = (this.running + (delta / DAY_LENGTH) * 24) % 24;
    this.hour.set(this.forced() ?? this.running);
    const now = performance.now();
    if (now - this.savedAt > SAVE_EVERY) {
      this.save();
    }
  }

  /** Moves the clock by some hours (the hub's keys: a test of the light) */
  shift(hours: number) {
    this.running = (((this.running + hours) % 24) + 24) % 24;
    this.hour.set(this.forced() ?? this.running);
    this.save();
  }

  /** Forces an hour (null: back to the clock's own) */
  force(hour: number | null) {
    this.forced.set(hour);
    this.hour.set(hour ?? this.running);
  }

  save() {
    this.savedAt = performance.now();
    try {
      localStorage.setItem(STORAGE_KEY, String(this.running));
    } catch {
      // (private browsing: the hour isn't kept)
    }
  }

  private static load(): number {
    try {
      const value = Number.parseFloat(localStorage.getItem(STORAGE_KEY) ?? "");
      return Number.isFinite(value) ? ((value % 24) + 24) % 24 : FIRST_HOUR;
    } catch {
      return FIRST_HOUR;
    }
  }
}
