import { NAV_CELL, NavGrid } from "../../ai/racing-line";
import { Point } from "../../models/point";
import { HubRaceCourse } from "./hub-race-data";

/**
 * The arena battles played on the island itself (arenas.json, tools/hub/
 * arena_battles.py): a laid arena whose Bataille is played where it lies, under a
 * dome, instead of on its map apart. Everything the battle needs comes from the file,
 * in the island's frame (map px): its floor, its starts, its item boxes' places, its
 * bases, a ring of respawn points, its dome's outline, its AIs' path-finding grid,
 * its music. Nothing is computed here but the grid's decoding.
 *
 * An arena's games are all played on the island, where it lies (the hub's page asks
 * HubService.arenaCourse); an arena missing from the file can't be played.
 */

export const ARENAS_FORMAT = 1;

/** An arena's battle as written in arenas.json */
export interface HubArenaEntry {
  id: string;
  name: string;
  /** Its floor's middle, the radius where the karts drive */
  arena: { x: number; y: number; radius: number };
  /** Its starts: [x, y, direction] (heading (sin, cos), degrees) */
  spawns: [number, number, number][];
  /** Its item boxes' places: [x, y] */
  itemSpots: [number, number][];
  /** Its two bases far apart: [x, y] */
  bases: [number, number][];
  /** The respawn ring round its floor's middle: x, y, x, y... */
  line: number[];
  /** The ring's points' distance to a wall (px, one for all) */
  clearance: number;
  /** Its dome's outline, a closed polygon: x, y, x, y... */
  dome: number[];
  /** The dome's bounding box: x0, y0, x1, y1 */
  box: [number, number, number, number];
  /**
   * The AIs' path-finding grid: its corner, its size in cells of `cell` px, each
   * cell's ground as a digit 0..9 (ground x 9: 0 a wall), column by column
   */
  nav: {
    x0: number;
    y0: number;
    cols: number;
    rows: number;
    cell: number;
    ground: string;
  };
  /** Des flaques de boue, où l'on ralentit : [x, y, rayon] */
  mud?: [number, number, number][];
  music?: string | null;
  musicVolume?: number;
  /** Its floor's grip (0..1) when slippery (its map's weather: the rink's ice) */
  grip?: number;
}

export interface HubArenasFile {
  format: number;
  arenas: HubArenaEntry[];
}

/** A start of the arena: its place, the karts' direction there */
export type HubArenaSpawn = Point & { direction: number };

/** An arena's battle on the island, ready to play */
export interface HubArena {
  id: string;
  name: string;
  arena: { x: number; y: number; radius: number };
  spawns: HubArenaSpawn[];
  itemSpots: Point[];
  bases: [Point, Point];
  /**
   * The battle as a race of the island (hub-race.ts): its starting grid the starts,
   * its racing line the respawn ring (no checkpoint: no laps), its dome
   */
  course: HubRaceCourse;
  /** Its floor's grip within its dome while its battle is played (1: the island's) */
  grip: number;
  /** Ses flaques de boue : [x, y, rayon] */
  mud: readonly (readonly [number, number, number])[];
  /** The AIs' path-finding grid's corner (its paths in its own frame from there) */
  navOrigin: Point;
  /** Builds the AIs' path-finding grid (once per battle) */
  nav(): NavGrid;
}

const pairs = (flat: number[]): Point[] => {
  const points: Point[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    points.push({ x: flat[i], y: flat[i + 1] });
  }
  return points;
};

const finite = (values: number[]) => values.every(Number.isFinite);

/**
 * An arena read from its entry; null when it does not hold together (an older or a
 * broken file: the arena keeps its map apart)
 */
export function decodeArena(entry: HubArenaEntry): HubArena | null {
  const line = pairs(entry?.line ?? []);
  const dome = pairs(entry?.dome ?? []);
  const nav = entry?.nav;
  const spawns = (entry?.spawns ?? []).filter(
    (spawn) => spawn?.length === 3 && finite(spawn)
  );
  if (
    !entry?.id ||
    !entry.arena ||
    !finite([entry.arena.x, entry.arena.y, entry.arena.radius]) ||
    spawns.length < 2 ||
    line.length < 20 ||
    !finite(entry.line) ||
    dome.length < 4 ||
    !finite(entry.dome) ||
    entry.box?.length !== 4 ||
    !nav ||
    nav.cell !== NAV_CELL ||
    !(nav.cols > 0 && nav.rows > 0) ||
    typeof nav.ground !== "string" ||
    nav.ground.length !== nav.cols * nav.rows
  ) {
    return null;
  }
  const grid = spawns.map(([x, y]) => ({ x, y }));
  const clearance = Number.isFinite(entry.clearance) ? entry.clearance : 40;
  const middle = { x: entry.arena.x, y: entry.arena.y };
  const bases = (entry.bases ?? [])
    .filter((base) => base?.length === 2 && finite(base))
    .map(([x, y]) => ({ x, y }));
  const r = entry.arena.radius * 0.8;
  return {
    id: entry.id,
    name: entry.name ?? entry.id,
    arena: { ...entry.arena },
    spawns: spawns.map(([x, y, direction]) => ({ x, y, direction })),
    itemSpots: (entry.itemSpots ?? [])
      .filter((spot) => spot?.length === 2 && finite(spot))
      .map(([x, y]) => ({ x, y })),
    bases:
      bases.length === 2
        ? [bases[0], bases[1]]
        : [
            { x: middle.x - r, y: middle.y },
            { x: middle.x + r, y: middle.y },
          ],
    course: {
      id: entry.id,
      name: entry.name ?? entry.id,
      start: { x: grid[0].x, y: grid[0].y, direction: spawns[0][2] },
      grid,
      checkpoints: [],
      racingLine: {
        points: line,
        clearance: line.map(() => clearance),
      },
      boxes: [],
      music: entry.music || null,
      musicVolume: Number.isFinite(entry.musicVolume) ? entry.musicVolume : 0.5,
      dome,
      box: [...entry.box],
      over: [],
      // (the mini-map draws the dome's outline: the arena's floor within it)
      mapLine: dome,
    },
    grip:
      Number.isFinite(entry.grip) && (entry.grip as number) > 0
        ? Math.min(1, entry.grip as number)
        : 1,
    mud: (entry.mud ?? []).filter((one) => one?.length === 3 && finite(one)),
    navOrigin: { x: nav.x0, y: nav.y0 },
    nav: () =>
      NavGrid.fromCells(
        nav.cols,
        nav.rows,
        (column, row) =>
          (nav.ground.charCodeAt(column * nav.rows + row) - 48) / 9
      ),
  };
}

/** The island's arenas.json (none: an island without, or an older one) */
export async function loadArenas(url: string): Promise<HubArena[]> {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return [];
    }
    const file = (await response.json()) as HubArenasFile;
    if (file.format !== ARENAS_FORMAT) {
      return [];
    }
    return (file.arenas ?? [])
      .map(decodeArena)
      .filter((arena): arena is HubArena => arena !== null);
  } catch {
    return [];
  }
}
