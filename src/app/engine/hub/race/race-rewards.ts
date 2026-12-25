/**
 * What a race of the island gives (the scores' rewards, design « 10 · Scores »): coins
 * by the place reached (its tier), and the circuit's records (the race's time, its
 * best lap), kept on this device.
 */

/** The coins' tiers: from this place up, so many coins */
export const RACE_TIERS: readonly { place: number; coins: number }[] = [
  { place: 1, coins: 80 },
  { place: 3, coins: 40 },
  { place: 5, coins: 20 },
  { place: Infinity, coins: 10 },
];

/** The coins won at a place */
export function raceCoins(position: number): number {
  return RACE_TIERS.find((tier) => position <= tier.place)?.coins ?? 0;
}

/** The next tier up from a place (null: a win, none higher) */
export function nextTier(
  position: number
): { place: number; coins: number } | null {
  const i = RACE_TIERS.findIndex((tier) => position <= tier.place);
  return i > 0 ? RACE_TIERS[i - 1] : null;
}

/** A circuit's records (ms) */
export interface RaceRecord {
  race?: number;
  lap?: number;
}

/** A race's records, before and now */
export interface RaceRecords {
  /** The race's time before this one (undefined: none) */
  racePrevious?: number;
  lapPrevious?: number;
  /** This race beat it (or set the first one) */
  newRace: boolean;
  newLap: boolean;
  /** The records now */
  race: number;
  lap: number | null;
}

/** This race against the records (none: the first time) */
export function compareRecords(
  before: RaceRecord | undefined,
  raceTime: number,
  bestLap: number | null
): RaceRecords {
  const newRace = before?.race === undefined || raceTime < before.race;
  const newLap =
    bestLap !== null && (before?.lap === undefined || bestLap < before.lap);
  return {
    racePrevious: before?.race,
    lapPrevious: before?.lap,
    newRace,
    newLap,
    race: newRace ? raceTime : before!.race!,
    lap: newLap ? bestLap : (before?.lap ?? null),
  };
}

const KEY = "retro-ng-kart.race-records.v1";

/** The records saved on this device, circuit by circuit */
export function loadRecords(): Record<string, RaceRecord> {
  try {
    const raw = localStorage.getItem(KEY);
    const data = raw ? (JSON.parse(raw) as unknown) : null;
    return data && typeof data === "object"
      ? (data as Record<string, RaceRecord>)
      : {};
  } catch {
    return {};
  }
}

/** A race done: its circuit's records compared and saved */
export function recordRace(
  id: string,
  raceTime: number,
  bestLap: number | null
): RaceRecords {
  const all = loadRecords();
  const records = compareRecords(all[id], raceTime, bestLap);
  if (records.newRace || records.newLap) {
    all[id] = {
      race: records.race,
      ...(records.lap === null ? {} : { lap: records.lap }),
    };
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch {
      // (private browsing, full: the records not kept)
    }
  }
  return records;
}

/** A circuit's records forgotten (une piste construite, refaite autrement) */
export function forgetRecord(id: string) {
  const all = loadRecords();
  if (all[id]) {
    delete all[id];
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch {
      // (private browsing: nothing kept)
    }
  }
}
