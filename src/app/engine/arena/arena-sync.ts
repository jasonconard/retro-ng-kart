import { Racer } from "../models/racer";
import { ArenaSyncLink } from "./arena-mode";

/**
 * The arenas' games told across the network (online: the host's state, the guests
 * following it): what each game's `snapshot` and `follow` share. Times go as ms of
 * the game (each side's start the same moment: the host's `go`), the karts by their
 * ids on the grid; what comes is checked, a broken value read as nothing.
 */

/** A number to a tenth (a place on the map) */
export const tenth = (value: number) => Math.round(value * 10) / 10;

/** A time of this side's clock as sent: ms of the game; none (never): null */
export function sentTime(time: number, start: number): number | null {
  return Number.isFinite(time) ? Math.round(time - start) : null;
}

/** A time as received, on this side's clock; null (never): -Infinity */
export function readTime(value: unknown, start: number): number {
  return isNumber(value) ? start + value : -Infinity;
}

export function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** A number received, else `fallback` */
export function numberOr(value: unknown, fallback: number): number {
  return isNumber(value) ? value : fallback;
}

/** A kart as sent: its id, or null */
export function sentKart(
  link: ArenaSyncLink,
  racer: Racer | null | undefined
): string | null {
  return racer ? (link.id(racer) ?? null) : null;
}

/** A kart as received (its id): null when none, or not known here */
export function readKart(link: ArenaSyncLink, value: unknown): Racer | null {
  return typeof value === "string" ? (link.racer(value) ?? null) : null;
}

/** A count of each kart (its id, its number) as sent */
export function sentCounts(
  link: ArenaSyncLink,
  counts: ReadonlyMap<Racer, number>,
  round = (value: number) => Math.round(value)
): [string, number][] {
  const out: [string, number][] = [];
  for (const [racer, value] of counts) {
    const id = link.id(racer);
    if (id) {
      out.push([id, round(value)]);
    }
  }
  return out;
}

/** A count of each kart as received (the karts not known here left out); null: broken */
export function readCounts(
  link: ArenaSyncLink,
  value: unknown
): Map<Racer, number> | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const counts = new Map<Racer, number>();
  for (const entry of value as unknown[]) {
    if (!Array.isArray(entry) || entry.length !== 2 || !isNumber(entry[1])) {
      return null;
    }
    const racer = readKart(link, entry[0]);
    if (racer) {
      counts.set(racer, entry[1]);
    }
  }
  return counts;
}

/** A state received as an object (else null) */
export function stateOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
