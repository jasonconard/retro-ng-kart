import { Injectable, signal } from "@angular/core";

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

  best(cupId: string, ccId: string): CupRecord | null {
    return this.records()[`${cupId}:${ccId}`] ?? null;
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
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records()));
      } catch {
        // (private browsing: kept for the session)
      }
    }
    return better;
  }

  private static load(): Record<string, CupRecord> {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") ?? {};
    } catch {
      return {};
    }
  }
}
