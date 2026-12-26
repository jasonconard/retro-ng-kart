import { Injectable, computed, signal } from "@angular/core";

const STORAGE_KEY = "retro-ng-kart.cups.v1";

/** The best result in a cup at an engine class */
export interface CupRecord {
  /** Final place (1: the cup won) */
  place: number;
  points: number;
  driverId: string;
  /** Date (ms since 1970) */
  at: number;
}

/** The cups' best results, kept in the browser, by "<cup>:<engine class>". */
@Injectable({ providedIn: "root" })
export class CupProgressService {
  private readonly records = signal<Record<string, CupRecord>>(
    CupProgressService.load()
  );

  /** Cups won (first place), every engine class */
  readonly wins = computed(
    () =>
      Object.values(this.records()).filter((record) => record.place === 1)
        .length
  );

  /** The best place in each cup, whatever the engine class */
  private readonly places = computed(() => {
    const places: Record<string, number> = {};
    for (const [key, { place }] of Object.entries(this.records())) {
      const cup = key.split(":")[0];
      places[cup] = Math.min(places[cup] ?? place, place);
    }
    return places;
  });

  /** The best place in this cup, any engine class (0: never finished) */
  bestPlace(cupId: string): number {
    return this.places()[cupId] ?? 0;
  }

  /** Every record (a save) */
  snapshot(): Record<string, CupRecord> {
    return this.records();
  }

  /** Replaces the records (a save loaded) */
  import(saved: unknown) {
    this.records.set(
      saved && typeof saved === "object"
        ? (saved as Record<string, CupRecord>)
        : {}
    );
    this.save();
  }

  reset() {
    this.records.set({});
    this.save();
  }

  best(cupId: string, ccId: string): CupRecord | null {
    return this.records()[`${cupId}:${ccId}`] ?? null;
  }

  /** Forgets every result at this engine class (hubDebug.coupes) */
  forget(ccId: string) {
    this.records.update((records) =>
      Object.fromEntries(
        Object.entries(records).filter(([key]) => !key.endsWith(`:${ccId}`))
      )
    );
    this.save();
  }

  /** Keeps the result if better (a better place, or as good with more points) */
  record(cupId: string, ccId: string, result: CupRecord): boolean {
    const key = `${cupId}:${ccId}`;
    const old = this.records()[key];
    const better =
      !old ||
      result.place < old.place ||
      (result.place === old.place && result.points > old.points);
    if (better) {
      this.records.update((records) => ({ ...records, [key]: result }));
      this.save();
    }
    return better;
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records()));
    } catch {
      // (private browsing: kept for the session)
    }
  }

  private static load(): Record<string, CupRecord> {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") ?? {};
    } catch {
      return {};
    }
  }
}
