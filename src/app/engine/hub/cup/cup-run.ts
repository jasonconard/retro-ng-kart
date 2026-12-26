import { CUP_POINTS } from "../../../menu/catalog";
import type { Standing } from "../../models/raceResult";
import type { CupDraft } from "./custom-cup";

/**
 * Une COUPE courue sur l'île, en données pures : ses circuits l'un après l'autre, les
 * mêmes adversaires, les points de chacun. Gardée d'une course à la suivante, et d'une
 * partie à l'autre (cup.service.ts) : quittée en route, elle reprend à sa course.
 */

/** Les pièces de la coupe finie, en plus de celles des courses */
export const CUP_COINS: readonly { place: number; coins: number }[] = [
  { place: 1, coins: 300 },
  { place: 2, coins: 180 },
  { place: 3, coins: 100 },
  { place: Infinity, coins: 40 },
];

/** Le joueur, quel que soit son pilote (il peut en changer avant de reprendre) */
export const ME = "me";

export interface CupEntry {
  /** ME, ou l'id du pilote */
  id: string;
  driverId: string;
  name: string;
  points: number;
  /** Ses places, course par course */
  places: number[];
}

export interface CupRun {
  cup: string;
  /** La cylindrée (menu/catalog.ts, DIFFICULTIES) */
  cc: string;
  races: string[];
  /** Les courses finies */
  done: number;
  /** Vide avant la première arrivée */
  entries: CupEntry[];
  /** Une coupe composée (custom-cup.ts), telle qu'elle est partie */
  custom?: CupDraft;
}

/** Une ligne du classement de la coupe */
export interface CupRow extends CupEntry {
  position: number;
  /** Les points de la dernière course */
  gained: number;
  /** Les places gagnées (+) ou perdues (−) depuis la course d'avant (0 : la première) */
  moved: number;
}

export function newCup(cup: string, cc: string, races: readonly string[]) {
  return { cup, cc, races: [...races], done: 0, entries: [] } as CupRun;
}

export function cupOver(run: CupRun): boolean {
  return run.done >= run.races.length;
}

export function cupPoints(place: number): number {
  return CUP_POINTS[place - 1] ?? 0;
}

/** La coupe après une course (l'originale n'est pas touchée) */
export function scoreRace(
  run: CupRun,
  standings: readonly Pick<
    Standing,
    "position" | "driverId" | "name" | "isPlayer"
  >[]
): CupRun {
  if (cupOver(run)) {
    return run;
  }
  const entries = standings.map(({ position, driverId, name, isPlayer }) => {
    const id = isPlayer ? ME : driverId;
    const before = run.entries.find((entry) => entry.id === id);
    return {
      id,
      driverId,
      name,
      points: (before?.points ?? 0) + cupPoints(position),
      places: [...(before?.places ?? []), position],
    };
  });
  return { ...run, done: run.done + 1, entries };
}

/** À égalité de points : la meilleure place à la dernière course */
function ranked(entries: readonly CupEntry[]): CupEntry[] {
  return [...entries].sort(
    (a, b) =>
      b.points - a.points || (a.places.at(-1) ?? 99) - (b.places.at(-1) ?? 99)
  );
}

export function cupRows(run: CupRun): CupRow[] {
  const before =
    run.done > 1
      ? ranked(
          run.entries.map((entry) => ({
            ...entry,
            points: entry.points - cupPoints(entry.places.at(-1) ?? 0),
            places: entry.places.slice(0, -1),
          }))
        ).map(({ id }) => id)
      : null;
  return ranked(run.entries).map((entry, i) => ({
    ...entry,
    position: i + 1,
    gained: cupPoints(entry.places.at(-1) ?? 0),
    moved: before ? before.indexOf(entry.id) - i : 0,
  }));
}

/** Les adversaires à retrouver (null : pas encore tirés) */
export function cupRivals(run: CupRun): string[] | null {
  const rivals = run.entries.filter(({ id }) => id !== ME);
  return rivals.length > 0 ? rivals.map(({ driverId }) => driverId) : null;
}

export function cupCoins(place: number): number {
  return CUP_COINS.find((tier) => place <= tier.place)?.coins ?? 0;
}

/** Une coupe relue d'une sauvegarde : null si elle est abîmée ou déjà finie */
export function cleanCup(data: unknown): CupRun | null {
  const run = data as Partial<CupRun> | null;
  if (
    !run ||
    typeof run !== "object" ||
    typeof run.cup !== "string" ||
    typeof run.cc !== "string" ||
    !Array.isArray(run.races) ||
    !run.races.every((race) => typeof race === "string") ||
    !Number.isInteger(run.done) ||
    run.done! < 0 ||
    run.done! >= run.races.length ||
    !Array.isArray(run.entries) ||
    !run.entries.every(
      (entry) =>
        !!entry &&
        typeof entry.id === "string" &&
        typeof entry.driverId === "string" &&
        typeof entry.name === "string" &&
        Number.isFinite(entry.points) &&
        Array.isArray(entry.places)
    )
  ) {
    return null;
  }
  return run as CupRun;
}
