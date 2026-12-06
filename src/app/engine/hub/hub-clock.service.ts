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
  /** The hours gone by since the first visit (the days count: the weathers follow it) */
  private running = HubClockService.load();
  /** The hour shown and lit (the forced one if any) */
  readonly hour = signal(HubClockService.wrap(this.running));
  /** The forced hour, or null */
  readonly forced = signal<number | null>(null);
  private savedAt = 0;

  /** The hours gone by since the first visit (never forced) */
  total(): number {
    return this.running;
  }

  /** The time goes on (real ms) */
  advance(delta: number) {
    this.running += (delta / DAY_LENGTH) * 24;
    this.hour.set(this.forced() ?? HubClockService.wrap(this.running));
    const now = performance.now();
    if (now - this.savedAt > SAVE_EVERY) {
      this.save();
    }
  }

  /** Moves the clock by some hours (the hub's keys: a test of the light) */
  shift(hours: number) {
    this.running = Math.max(0, this.running + hours);
    this.hour.set(this.forced() ?? HubClockService.wrap(this.running));
    this.save();
  }

  /** Forces an hour (null: back to the clock's own) */
  force(hour: number | null) {
    this.forced.set(hour);
    this.hour.set(hour ?? HubClockService.wrap(this.running));
  }

  save() {
    this.savedAt = performance.now();
    try {
      localStorage.setItem(STORAGE_KEY, String(this.running));
    } catch {
      // (private browsing: the hour isn't kept)
    }
  }

  private static wrap(hours: number): number {
    return ((hours % 24) + 24) % 24;
  }

  private static load(): number {
    try {
      const value = Number.parseFloat(localStorage.getItem(STORAGE_KEY) ?? "");
      return Number.isFinite(value) && value >= 0 ? value : FIRST_HOUR;
    } catch {
      return FIRST_HOUR;
    }
  }
}
