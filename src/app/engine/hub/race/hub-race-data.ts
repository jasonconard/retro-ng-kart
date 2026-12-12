import { RacingLine } from "../../ai/racing-line";
import { Checkpoint } from "../../models/checkpoint";
import { Point } from "../../models/point";

/**
 * The races run on the island itself (races.json, tools/hub/circuit_races.py): a laid
 * circuit raced where it lies, under a dome, instead of on its map apart. Everything
 * its race needs comes from the file, in the island's frame (map px): its start and
 * starting grid, its checkpoints and the lines driven through (`gates`), its racing
 * line (the AI karts', the respawns'), its item boxes' places, its music, its dome's
 * outline. Nothing is computed here.
 *
 * A circuit is raced on the island when it is in the file: the others keep their map
 * apart (the hub's page asks HubService.raceCourse).
 */

export const RACES_FORMAT = 1;

/** A circuit's race as written in races.json */
export interface HubRaceEntry {
  id: string;
  name: string;
  /** Its start (the grid's front) and the karts' direction there (heading (sin, cos)) */
  start: { x: number; y: number; direction: number };
  /** Its starting grid's places, the pole first: [x, y] */
  grid: [number, number][];
  /** Its checkpoints in lap order, the last one the finish line: [ax, ay, bx, by] */
  checkpoints: number[][];
  /** The lines driven through: the checkpoints' drawn on past their ends */
  gates: number[][];
  /** Its racing line from the finish line, in the lap's direction: x, y, x, y... */
  line: number[];
  /** Each point of the line: its distance to the road's edge (px) */
  clearance: number[];
  /** For each checkpoint, the index of the line's point on it */
  checkpointIndexes: number[];
  /** Its item boxes, where its race on its map has them: [x, y] (none: an older file) */
  boxes?: [number, number][];
  /** Its race's music (its map's), its volume */
  music?: string | null;
  musicVolume?: number;
  /** Its dome's outline, a closed polygon: x, y, x, y... */
  dome: number[];
  /** The dome's bounding box: x0, y0, x1, y1 */
  box: [number, number, number, number];
  /**
   * Where its line crosses itself on two levels: the stretches passing over another
   * one, each [from, to] (the line's points' indexes); none: a line that never does
   */
  over?: [number, number][];
}

export interface HubRacesFile {
  format: number;
  circuits: HubRaceEntry[];
}

/** A circuit's race on the island, ready to run */
export interface HubRaceCourse {
  id: string;
  name: string;
  start: { x: number; y: number; direction: number };
  grid: Point[];
  checkpoints: Checkpoint[];
  /** The AI karts' line; its `sealedCheckpoints` are the lines driven through */
  racingLine: RacingLine;
  /** Its item boxes' places (none: a race without objects) */
  boxes: Point[];
  /** Its race's music (null: none), its volume */
  music: string | null;
  musicVolume: number;
  dome: Point[];
  box: [number, number, number, number];
  /** The line's stretches passing over another one ([from, to], its points' indexes) */
  over: [number, number][];
}

const pairs = (flat: number[]): Point[] => {
  const points: Point[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    points.push({ x: flat[i], y: flat[i + 1] });
  }
  return points;
};

const gate = ([ax, ay, bx, by]: number[]): Checkpoint => ({
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
});

/**
 * A race read from its entry; null when it does not hold together (an older or a
 * broken file: the circuit keeps its map apart)
 */
export function decodeRace(entry: HubRaceEntry): HubRaceCourse | null {
  const points = pairs(entry?.line ?? []);
  const checkpoints = (entry?.checkpoints ?? []).map(gate);
  const gates = (entry?.gates ?? []).map(gate);
  const dome = pairs(entry?.dome ?? []);
  const indexes = entry?.checkpointIndexes ?? [];
  const finite = (values: number[]) => values.every(Number.isFinite);
  if (
    !entry?.id ||
    !entry.start ||
    !finite([entry.start.x, entry.start.y, entry.start.direction]) ||
    points.length < 20 ||
    entry.clearance?.length !== points.length ||
    checkpoints.length < 3 ||
    gates.length !== checkpoints.length ||
    indexes.length !== checkpoints.length ||
    indexes.some((i) => !Number.isInteger(i) || i < 0 || i >= points.length) ||
    dome.length < 4 ||
    !(entry.grid?.length > 0) ||
    !finite(entry.line) ||
    !finite(entry.dome) ||
    !finite(entry.clearance) ||
    entry.box?.length !== 4
  ) {
    return null;
  }
  return {
    id: entry.id,
    name: entry.name ?? entry.id,
    start: { ...entry.start },
    grid: entry.grid.map(([x, y]) => ({ x, y })),
    checkpoints,
    racingLine: {
      points,
      clearance: [...entry.clearance],
      checkpointIndexes: [...indexes],
      sealedCheckpoints: gates,
    },
    boxes: (entry.boxes ?? [])
      .filter((box) => finite([box[0], box[1]]))
      .map(([x, y]) => ({ x, y })),
    music: entry.music || null,
    musicVolume: Number.isFinite(entry.musicVolume) ? entry.musicVolume : 0.5,
    dome,
    box: [...entry.box],
    over: (entry.over ?? [])
      .filter(
        (range) =>
          range?.length === 2 &&
          range.every((i) => Number.isInteger(i) && i >= 0 && i < points.length)
      )
      .map(([from, to]) => [from, to]),
  };
}

/** The island's races.json (none: an island without, or an older one) */
export async function loadRaces(url: string): Promise<HubRaceCourse[]> {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return [];
    }
    const file = (await response.json()) as HubRacesFile;
    if (file.format !== RACES_FORMAT) {
      return [];
    }
    return (file.circuits ?? [])
      .map(decodeRace)
      .filter((race): race is HubRaceCourse => race !== null);
  } catch {
    return [];
  }
}

/** Is (x, y) inside the closed polygon (even-odd) */
export function insidePolygon(
  polygon: readonly Point[],
  x: number,
  y: number
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (
      a.y > y !== b.y > y &&
      x < a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y)
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/** Does the step from (fromX, fromY) to (toX, toY) cross the segment a-b */
export function crosses(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  a: Point,
  b: Point
): boolean {
  const d = (b.y - a.y) * (toX - fromX) - (b.x - a.x) * (toY - fromY);
  if (!d) {
    return false;
  }
  const ua = ((b.x - a.x) * (fromY - a.y) - (b.y - a.y) * (fromX - a.x)) / d;
  const ub =
    ((toX - fromX) * (fromY - a.y) - (toY - fromY) * (fromX - a.x)) / d;
  return ua > 0 && ua < 1 && ub > 0 && ub < 1;
}
