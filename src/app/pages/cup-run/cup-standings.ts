import { Standing } from "../../engine/models/raceResult";

/** A driver's points in the cup so far */
export interface CupEntry {
  name: string;
  driverId: string;
  isPlayer: boolean;
  points: number;
  /** Points won at the last race */
  last: number;
}

/**
 * The cup's standings after a race: each driver's points by its position (the
 * table of points, nothing past it), sorted (ties: the better place at this race).
 */
export function addRace(
  entries: CupEntry[],
  standings: Standing[],
  points: number[]
): CupEntry[] {
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  const order = new Map<string, number>();
  for (const standing of standings) {
    const won = points[standing.position - 1] ?? 0;
    const old = byName.get(standing.name);
    byName.set(standing.name, {
      name: standing.name,
      driverId: standing.driverId,
      isPlayer: standing.isPlayer,
      points: (old?.points ?? 0) + won,
      last: won,
    });
    order.set(standing.name, standing.position);
  }
  return [...byName.values()].sort(
    (a, b) =>
      b.points - a.points ||
      (order.get(a.name) ?? Infinity) - (order.get(b.name) ?? Infinity)
  );
}
