import { RacingLine } from "../../ai/racing-line";
import { Checkpoint } from "../../models/checkpoint";
import { Point } from "../../models/point";
import type { WaveCourse } from "../waves/wave-course";
import { CircuitVolcano } from "../../world/volcano";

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
  /**
   * Each checkpoint's height (px), on a track with levels one over the other (Gorge
   * rouage: its lacets over the gorge's floor, its wall's sheet under its plateau):
   * a kart drives through the lines of its own level only (models/checkpoint.ts).
   * None: every line for every kart
   */
  levels?: number[];
  /** Each item box's height (px), on such a track: taken by the karts of its level */
  boxLevels?: number[];
  /**
   * "checkpoint": a kart fallen off the track (put back from a ground well under or
   * over the line's: hub-race.ts FALL_DROP) is carried back to the last checkpoint
   * it validated, not to the line's nearest point (Gorge rouage: a fall from its
   * lacets or its shortcut's planks costs more than the shortcut gains; Lava Works:
   * its jump missed, its decks' edges). A kart down off the road far under the
   * line's ground is carried back at once (hub-race.ts FALL_GAP). None: the nearest
   * point, always
   */
  falls?: "checkpoint";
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
  /**
   * Where its line goes through a seam (Gorge rouage's wall's top, hub-climb.ts):
   * [the first point past it, the kart's move there: dx, dy]
   */
  seams?: number[][];
  /**
   * Its stretches on an anti-gravity sheet lying unfolded under driven ground (the
   * same wall): the line's points `from`..`to` are on it, `h` its ground's height
   * (a kart put back there is put on it, not on the ground over it), `seen` where
   * they are drawn (x, y, x, y...: the mini-map's)
   */
  sheets?: { from: number; to: number; h: number; seen: number[] }[];
  /**
   * The height of the line's ground at each of its points (a deck's roadway, a
   * tunnel's floor, a wall's sheet): a kart put back on the line is put on the
   * ground at that height there, not on another one under or over it. None: the
   * ground the kart faces along (the island's, a crossing's tunnel)
   */
  heights?: number[];
  /**
   * Its line's stretch on another lane, kept dry when the rising lava covers the one
   * the line takes (Lava Works' twisted ribbons: the right lane up its ridge,
   * hub-lava-rise.ts): the line's points `from`..`to` there (x, y, x, y...), their
   * heights. None: a line on one lane
   */
  dryLine?: { from: number; to: number; line: number[]; heights: number[] };
  /**
   * Its other ways (the archipelago's forks): from the line's point `from` to its
   * point `to`, as many points, x, y, x, y..., their heights. No checkpoint there: a
   * kart takes one way or the other, its place in the race the same
   */
  ways?: { from: number; to: number; line: number[]; heights: number[] }[];
  /**
   * Its volcano's eruptions (world/volcano.ts: Jungle Volcanique's): its crater's
   * middle, its lava lake's radius, its rim's height over the lake (`rise`: the lake
   * the island's own lava), their rhythm (ms), the bombs of one, where they may fall
   * (x, y, x, y...). None: a circuit without
   */
  volcano?: {
    x: number;
    y: number;
    craterRadius: number;
    rise: number;
    every: [number, number];
    bombs: number;
    targets: number[];
  };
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
  /** Its item boxes' places (none: a race without objects); `level`: their height */
  boxes: (Point & { level?: number })[];
  /** A kart fallen off the track is carried back to the last checkpoint it validated */
  fallsToCheckpoint?: boolean;
  /** Its race's music (null: none), its volume */
  music: string | null;
  musicVolume: number;
  dome: Point[];
  box: [number, number, number, number];
  /** The line's stretches passing over another one ([from, to], its points' indexes) */
  over: [number, number][];
  /** The line's stretches on a sheet under driven ground, their ground's height */
  sheets?: { from: number; to: number; h: number }[];
  /**
   * The line as it is seen (its sheets' points where they are drawn): the
   * mini-map's; none: the line itself
   */
  mapLine?: Point[];
  /** The height of the line's ground at each point (none: not known) */
  heights?: number[];
  /** Its volcano's eruptions (none: a circuit without) */
  volcano?: HubRaceVolcano;
  /**
   * The AIs' line when the rising lava covers the low lane or is about to: the
   * racing line itself but its points `from`..`to`, on the dry lane (the same
   * indexes: an AI switches lines without losing its place). None: one line
   */
  dryLine?: OtherWay;
  ways?: OtherWay[];
  /** Une course sur la mer : ses bouées, sa coque (waves/wave-course.ts) */
  waves?: WaveCourse;
  /** Jamais ensemble en ligne : chacun la court seul (la Cité engloutie, au fond) */
  solo?: boolean;
}

/**
 * A race's volcano (world/volcano.ts's CircuitVolcano, its heights left to the
 * island's: its lake at the island's ground in its crater, its rim `rise` over it)
 */
export type HubRaceVolcano = Omit<
  CircuitVolcano,
  "lavaHeight" | "rimHeight"
> & { rise: number };

/**
 * The height of the ground a kart put on the line's point `index` stands on, where
 * the line is on a sheet under driven ground; undefined elsewhere (the ground there)
 */
export function sheetLevel(
  course: Pick<HubRaceCourse, "sheets">,
  index: number
): number | undefined {
  return course.sheets?.find((s) => index >= s.from && index <= s.to)?.h;
}

/**
 * The height of the ground a kart put on the line's point `index` stands on: the
 * line's own there if the course tells it (`heights`), a sheet's; undefined: the
 * ground the kart faces along
 */
/** Another line of a course between two points of its own (their indexes) */
export interface OtherWay {
  from: number;
  to: number;
  /** The whole lap's line by that way, its points' indexes the racing line's */
  line: RacingLine;
}

export function lineLevel(
  course: Pick<HubRaceCourse, "sheets" | "heights">,
  index: number
): number | undefined {
  return course.heights?.[index] ?? sheetLevel(course, index);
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
  // (a track with levels: each line's height, its gate's too)
  const levels =
    entry?.levels?.length === entry?.checkpoints?.length &&
    entry.levels.every(Number.isFinite)
      ? entry.levels
      : null;
  const levelled = (line: number[], k: number): Checkpoint =>
    levels ? { ...gate(line), h: levels[k] } : gate(line);
  const checkpoints = (entry?.checkpoints ?? []).map(levelled);
  const gates = (entry?.gates ?? []).map(levelled);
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
  const whole = (i: number) =>
    Number.isInteger(i) && i >= 0 && i < points.length;
  const seams = (entry.seams ?? [])
    .filter((seam) => seam?.length === 3 && whole(seam[0]) && finite(seam))
    .map(([index, dx, dy]) => ({ index, dx, dy }));
  const sheets = (entry.sheets ?? []).filter(
    (sheet) =>
      whole(sheet?.from) &&
      whole(sheet.to) &&
      sheet.to >= sheet.from &&
      Number.isFinite(sheet.h) &&
      sheet.seen?.length === 2 * (sheet.to - sheet.from + 1) &&
      finite(sheet.seen)
  );
  const heights =
    entry.heights?.length === points.length && finite(entry.heights)
      ? [...entry.heights]
      : null;
  const volcano = decodeVolcano(entry.volcano);
  const mapLine = points.map((point) => ({ ...point }));
  for (const sheet of sheets) {
    pairs(sheet.seen).forEach((seen, k) => {
      mapLine[sheet.from + k] = seen;
    });
  }
  const racingLine: RacingLine = {
    points,
    clearance: [...entry.clearance],
    checkpointIndexes: [...indexes],
    sealedCheckpoints: gates,
    ...(seams.length > 0 ? { seams } : {}),
    ...(heights ? { heights } : {}),
  };
  const other = (way: HubRaceEntry["dryLine"]): OtherWay[] => {
    const usable =
      way &&
      whole(way.from) &&
      whole(way.to) &&
      way.to > way.from &&
      way.line?.length === 2 * (way.to - way.from + 1) &&
      way.heights?.length === way.to - way.from + 1 &&
      finite(way.line) &&
      finite(way.heights);
    if (!usable) {
      return [];
    }
    const { from, to, line } = way;
    const on = (i: number) => i >= from && i <= to;
    return [
      {
        from,
        to,
        line: {
          ...racingLine,
          points: points.map((point, i) =>
            on(i)
              ? { x: line[2 * (i - from)], y: line[2 * (i - from) + 1] }
              : point
          ),
          ...(heights
            ? {
                heights: heights.map((h, i) =>
                  on(i) ? way.heights[i - from] : h
                ),
              }
            : {}),
        },
      },
    ];
  };
  const [dryLine] = other(entry.dryLine);
  const ways = (entry.ways ?? []).flatMap((way) => other(way));
  return {
    id: entry.id,
    name: entry.name ?? entry.id,
    start: { ...entry.start },
    grid: entry.grid.map(([x, y]) => ({ x, y })),
    checkpoints,
    racingLine,
    sheets: sheets.map(({ from, to, h }) => ({ from, to, h })),
    mapLine,
    ...(heights ? { heights } : {}),
    ...(volcano ? { volcano } : {}),
    ...(dryLine ? { dryLine } : {}),
    ...(ways.length > 0 ? { ways } : {}),
    boxes: (entry.boxes ?? [])
      .map(([x, y], k) => {
        const level = entry.boxLevels?.[k];
        return Number.isFinite(level) ? { x, y, level } : { x, y };
      })
      .filter((box) => finite([box.x, box.y])),
    ...(entry.falls === "checkpoint" ? { fallsToCheckpoint: true } : {}),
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

/** A race's volcano read from its entry; null: none, or one that does not hold */
function decodeVolcano(entry: HubRaceEntry["volcano"]): HubRaceVolcano | null {
  if (!entry) {
    return null;
  }
  const { x, y, craterRadius, rise, every, bombs, targets } = entry;
  const numbers = [x, y, craterRadius, rise, bombs, ...(every ?? [])];
  if (
    !numbers.every(Number.isFinite) ||
    every?.length !== 2 ||
    !Array.isArray(targets) ||
    targets.length < 2 ||
    !targets.every(Number.isFinite)
  ) {
    return null;
  }
  return {
    x,
    y,
    craterRadius,
    rise,
    every: [every[0], every[1]],
    bombs,
    targets: pairs(targets).map(({ x: tx, y: ty }) => [tx, ty]),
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
