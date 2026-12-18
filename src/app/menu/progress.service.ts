import { Injectable, computed, signal } from "@angular/core";
import { bossBeaten } from "../engine/hub/boss/boss-catalog";
import { BOSS_REQUIRED, ChallengeInfo, WORLDS, WorldInfo } from "./catalog";

const STORAGE_KEY = "retro-ng-kart.progress.v1";

/** When and with whom a record was set */
export interface RecordMark {
  /** Date (ms since 1970) */
  at: number;
  driverId: string;
}

export interface Progress {
  /** Stars won (0 to 3) by challenge id */
  stars: Record<string, number>;
  /** Best time (ms) by challenge id, laps finished */
  best: Record<string, number>;
  /** When and with whom the stars were won (the last time they went up) */
  starsMarks: Record<string, RecordMark>;
  /** When and with whom the best time was set */
  bestMarks: Record<string, RecordMark>;
}

function empty(): Progress {
  return { stars: {}, best: {}, starsMarks: {}, bestMarks: {} };
}

/** Stars per challenge: 3 */
export const STARS_PER_CHALLENGE = 3;

/** What a new result changed */
export interface RecordOutcome {
  newStars: number;
  newBest: boolean;
  /** The world's boss can be faced now */
  bossUnlocked: boolean;
  /** The next world is open now */
  worldUnlocked: WorldInfo | null;
}

/**
 * The challenge mode's progress, kept in the browser: stars, best times, and what they
 * unlock (the boss, the next world, garage parts).
 */
@Injectable({ providedIn: "root" })
export class ProgressService {
  private readonly progress = signal<Progress>(ProgressService.load());

  readonly totalStars = computed(() =>
    Object.values(this.progress().stars).reduce((sum, n) => sum + n, 0)
  );

  stars(challengeId: string): number {
    return this.progress().stars[challengeId] ?? 0;
  }

  best(challengeId: string): number | null {
    return this.progress().best[challengeId] ?? null;
  }

  /** When and with whom the stars were won (null: before it was kept) */
  starsMark(challengeId: string): RecordMark | null {
    return this.progress().starsMarks[challengeId] ?? null;
  }

  bestMark(challengeId: string): RecordMark | null {
    return this.progress().bestMarks[challengeId] ?? null;
  }

  /** Stars won in a world (its challenges and its boss) */
  worldStars(world: WorldInfo): number {
    return [...world.challenges, world.boss].reduce(
      (sum, challenge) => sum + this.stars(challenge.id),
      0
    );
  }

  /** Challenges of the world succeeded (1 star at least), boss left out */
  succeeded(world: WorldInfo): number {
    return world.challenges.filter((c) => this.stars(c.id) > 0).length;
  }

  isBossUnlocked(world: WorldInfo): boolean {
    return this.succeeded(world) >= BOSS_REQUIRED;
  }

  isBossBeaten(world: WorldInfo): boolean {
    return this.stars(world.boss.id) > 0;
  }

  /** The first world, then each one once the previous boss is beaten */
  isWorldOpen(world: WorldInfo): boolean {
    const previous = WORLDS[WORLDS.indexOf(world) - 1];
    return !previous || this.isBossBeaten(previous);
  }

  /**
   * Garage parts unlocked by the challenges:
   * "stars:<challenge>:<n>", "world:<world>" (every challenge succeeded),
   * "boss:<boss>" (an island's boss beaten: hub/boss/boss.service.ts), "never"
   */
  isUnlocked(key: string): boolean {
    const [kind, id, count] = key.split(":");
    if (kind === "stars") {
      return this.stars(id) >= Number(count);
    }
    if (kind === "boss") {
      return bossBeaten(id);
    }
    if (kind === "world") {
      const world = WORLDS.find((w) => w.id === id);
      return !!world && this.succeeded(world) === world.challenges.length;
    }
    return false;
  }

  /** Keeps a result (the best of the old and the new one) */
  record(
    world: WorldInfo,
    challenge: ChallengeInfo,
    stars: number,
    time: number | null,
    driverId: string,
    at = Date.now()
  ): RecordOutcome {
    const before = this.progress();
    const bossBefore = this.isBossUnlocked(world);
    const next = WORLDS[WORLDS.indexOf(world) + 1] ?? null;
    const nextBefore = next ? this.isWorldOpen(next) : true;

    const oldStars = before.stars[challenge.id] ?? 0;
    const oldBest = before.best[challenge.id];
    const newBest =
      time !== null && stars > 0 && (oldBest === undefined || time < oldBest);
    const mark: RecordMark = { at, driverId };
    const moreStars = stars > oldStars;
    this.progress.set({
      stars: { ...before.stars, [challenge.id]: Math.max(oldStars, stars) },
      best: newBest ? { ...before.best, [challenge.id]: time } : before.best,
      starsMarks: moreStars
        ? { ...before.starsMarks, [challenge.id]: mark }
        : before.starsMarks,
      bestMarks: newBest
        ? { ...before.bestMarks, [challenge.id]: mark }
        : before.bestMarks,
    });
    this.save();

    return {
      newStars: Math.max(0, stars - oldStars),
      newBest: newBest && oldBest !== undefined,
      bossUnlocked: !bossBefore && this.isBossUnlocked(world),
      worldUnlocked:
        next && !nextBefore && this.isWorldOpen(next) ? next : null,
    };
  }

  /** The whole progress (a save) */
  snapshot(): Progress {
    return this.progress();
  }

  /** Replaces the progress (a save loaded) */
  import(saved: unknown) {
    const value = saved as Partial<Progress> | null;
    this.progress.set(
      value && typeof value === "object" && value.stars && value.best
        ? { ...empty(), ...value }
        : empty()
    );
    this.save();
  }

  /** Every star, time and record forgotten */
  reset() {
    this.progress.set(empty());
    this.save();
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress()));
    } catch {
      // (private browsing: the progress lasts the session)
    }
  }

  private static load(): Progress {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
      if (saved?.stars && saved?.best) {
        // (the marks came later)
        return { ...empty(), ...saved } as Progress;
      }
    } catch {
      // (no storage, or unreadable: a new progress)
    }
    return empty();
  }
}
