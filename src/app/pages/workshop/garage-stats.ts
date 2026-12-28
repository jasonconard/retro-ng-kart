/** A stat that changed: down or up, and its change's number (to play its tint again) */
export interface StatTrend {
  down: boolean;
  stamp: number;
}

/** The stats that went up or down from `before` to `now` (the others: as they were) */
export function statTrends(
  before: Record<string, number> | undefined,
  now: Record<string, number>,
  last: Record<string, StatTrend | undefined> = {}
): Record<string, StatTrend | undefined> {
  const result: Record<string, StatTrend | undefined> = {};
  for (const key of Object.keys(now)) {
    const was = before?.[key];
    result[key] =
      was === undefined || was === now[key]
        ? last[key]
        : { down: now[key] < was, stamp: (last[key]?.stamp ?? 0) + 1 };
  }
  return result;
}

/** A stat's notch: kept (gold), gained (green), lost (red) or empty */
export function cellOf(i: number, base: number, value: number): string {
  if (i < Math.min(base, value)) {
    return "on";
  }
  if (i < value) {
    return "gain";
  }
  return i < base ? "loss" : "off";
}
