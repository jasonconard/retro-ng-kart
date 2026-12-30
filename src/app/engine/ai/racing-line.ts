import { Checkpoint } from "../models/checkpoint";
import { Point } from "../models/point";

/** The path the AI karts follow: a loop through every checkpoint, away from the walls. */
export interface RacingLine {
  points: Point[];
  /** Distance to the nearest wall at each point (map pixels) */
  clearance: number[];
  /**
   * Distance to the road's edge at each point (the nearest wall or slow ground: a
   * lawn; map pixels), 0 off the road. Without it: the walls' (`clearance`)
   */
  roadClearance?: number[];
  /**
   * For each checkpoint, the index of the line's point on it: from checkpoint i - 1's
   * point (included) to checkpoint i's (excluded), the way to checkpoint i
   */
  checkpointIndexes?: number[];
  /**
   * The checkpoints driven through (RacerService.manageCheckpoints): their lines go on
   * past their ends over the drivable ground (see sealCheckpoints)
   */
  sealedCheckpoints?: Checkpoint[];
  /**
   * Where the line goes through a seam (the island's Gorge rouage: the top of its
   * anti-gravity wall, hub-climb.ts): a kart driving past it is moved on the map,
   * drawn where it was, so the line's points from the seam's on are that far from
   * where the points before it lead. None: a line in one piece (every race's map)
   */
  seams?: LineSeam[];
  /**
   * The height of the line's ground at each point (px), on a track with levels one
   * over the other (the same island's race: its lacets over the gorge's floor, its
   * wall's sheet under its plateau): a kart is looked for among the points of its
   * own level (ai-driver.ts findLineIndex). None: a line on one level
   */
  heights?: number[];
  /**
   * A miniature track (hub/tiny/tiny-course.ts): the same line in its own scale, a px of
   * the map being 1 / `unit` px there: the AIs drive it as a track of the usual size
   */
  grown?: { unit: number; line: RacingLine };
}

/** A seam of a racing line */
export interface LineSeam {
  /** The first point past it */
  index: number;
  /** A kart's move across it (map px): from the points before it to those after */
  dx: number;
  dy: number;
}

/**
 * The line's point `index` as a kart at its point `from` has it: the point itself,
 * or, a seam lying between them (the shorter way round the loop), where the line
 * would go on without the seam (ahead of it: before the kart is moved; behind it:
 * after). A line without seams: its own point, nothing computed.
 */
export function seenFrom(line: RacingLine, index: number, from: number): Point {
  const point = line.points[index];
  const seams = line.seams;
  if (!seams?.length || index === from) {
    return point;
  }
  const count = line.points.length;
  const ahead = (index - from + count) % count;
  let x = point.x;
  let y = point.y;
  for (const seam of seams) {
    if (ahead <= count / 2) {
      // (ahead: a seam in ]from, index] is still to cross)
      if ((seam.index - from - 1 + count) % count < ahead) {
        x -= seam.dx;
        y -= seam.dy;
      }
    } else if ((seam.index - index - 1 + count) % count < count - ahead) {
      // (behind: a seam in ]index, from] was crossed since)
      x += seam.dx;
      y += seam.dy;
    }
  }
  return x === point.x && y === point.y ? point : { x, y };
}

/** Ground under this value is a wall (same threshold as the karts' physics). */
const WALL = 0.05;
/**
 * More walls for the paths: a cell (its top left pixel, its size) to go round (e.g. a
 * cliff, driven off but not up)
 */
export type CellBlocked = (x: number, y: number, size: number) => boolean;
/** Size of a path-finding cell (map pixels) */
const CELL = 5;
export const NAV_CELL = CELL;
/** A goal on a wall: an open place looked for this many cells around */
const OPEN_RINGS = 12;
/** The more, the farther from the walls the line goes */
const WALL_AVOIDANCE = 4;
/**
 * The slow grounds (a lawn, sand: under 1) cost their slowness to this power: the
 * line keeps to the road rather than cutting across them (a kart off the road too
 * long is carried back)
 */
const SLOW_GROUND_COST = 3;
const SMOOTH_RADIUS = 4;
const SMOOTH_PASSES = 3;
const INT32_MAX = 2_147_483_647;
/**
 * A checkpoint's line goes on past its ends over the drivable ground, up to this far
 * (map px), in steps of SEAL_STEP: a kart cutting round an end (a hairpin's tip, a
 * lawn) still drives through it. It goes over thin walls (a fence with gaps: up to
 * SEAL_WALL px), stops at a thicker one, or this near another stretch of the racing
 * line (more than SEAL_OWN_POINTS points from the checkpoint's): no shortcut from
 * another part of the lap through it. Over the slow ground (a lawn: under
 * SEAL_ROAD) it goes on SEAL_OFFROAD px at most in a row: a kart grazing a hairpin's
 * lawn passes it, one cutting right across the hairpin's infield (Volcano Jungle's,
 * Valhalla's) does not.
 */
const SEAL_REACH = 160;
const SEAL_ROAD = 0.9;
const SEAL_OFFROAD = 48;
const SEAL_STEP = 2;
const SEAL_WALL = 8;
const SEAL_CLEARANCE = 50;
const SEAL_OWN_POINTS = 40;

/**
 * Computes the racing line of a circuit from its grounds (mapGrounds[x][y], 0 = wall,
 * 1 = road) and its checkpoints in lap order: A* from each checkpoint to the next one
 * (slower grounds and walls' surroundings cost more), then smoothed.
 */
export function computeRacingLine(
  mapGrounds: number[][],
  checkpoints: Checkpoint[],
  blocked?: CellBlocked
): RacingLine {
  const grid = new Grid(mapGrounds, blocked);
  const gates = checkpoints.map((checkpoint) => grid.gate(checkpoint));

  const cells: number[] = [];
  // (the line starts on the last checkpoint: the finish line)
  const checkpointIndexes: number[] = [];
  for (let i = 0; i < gates.length; i++) {
    const from = gates[(i + gates.length - 1) % gates.length];
    const segment = grid.findPath(from, gates[i]);
    // (the last cell is the next segment's first one)
    cells.push(...segment.slice(0, -1));
    checkpointIndexes.push(cells.length);
  }
  if (checkpointIndexes.length > 0) {
    checkpointIndexes[checkpointIndexes.length - 1] = 0;
  }

  const raw = cells.map((cell) => grid.center(cell));
  const smoothed = smoothLoop(raw);
  // Smoothing cuts the corners: keep the raw point where it would go in a wall
  const points = smoothed.map((point, i) =>
    grid.isWall(point.x, point.y) ? raw[i] : point
  );

  return {
    points,
    clearance: points.map((point) => grid.clearanceAt(point.x, point.y)),
    roadClearance: points.map((point) =>
      grid.roadClearanceAt(point.x, point.y)
    ),
    checkpointIndexes,
    sealedCheckpoints: checkpoints.map((checkpoint, i) =>
      sealCheckpoint(mapGrounds, checkpoint, points, checkpointIndexes[i])
    ),
  };
}

/**
 * The checkpoint's line drawn on past both its ends over the drivable ground (and thin
 * walls), up to SEAL_REACH px, not near another stretch of the line (`own`: the index
 * of the line's point on the checkpoint)
 */
export function sealCheckpoint(
  mapGrounds: number[][],
  checkpoint: Checkpoint,
  points: Point[],
  own: number
): Checkpoint {
  const count = points.length;
  const nearOther = (x: number, y: number) =>
    points.some((point, i) => {
      const apart = Math.abs(i - own);
      return (
        Math.min(apart, count - apart) > SEAL_OWN_POINTS &&
        (point.x - x) ** 2 + (point.y - y) ** 2 < SEAL_CLEARANCE ** 2
      );
    });
  const groundAt = (x: number, y: number) =>
    mapGrounds[Math.round(x)]?.[Math.round(y)] ?? 0;
  const extend = (end: Point, from: Point): Point => {
    const length = Math.hypot(end.x - from.x, end.y - from.y) || 1;
    const ux = (end.x - from.x) / length;
    const uy = (end.y - from.y) / length;
    let reach = 0;
    let offroad = 0;
    for (let t = SEAL_STEP; t <= SEAL_REACH; t += SEAL_STEP) {
      const x = end.x + ux * t;
      const y = end.y + uy * t;
      const ground = groundAt(x, y);
      offroad = ground > WALL && ground < SEAL_ROAD ? offroad + SEAL_STEP : 0;
      if (
        nearOther(x, y) ||
        t - reach > SEAL_WALL + SEAL_STEP ||
        offroad > SEAL_OFFROAD
      ) {
        break;
      }
      if (ground > WALL) {
        reach = t;
      }
    }
    return { x: end.x + ux * reach, y: end.y + uy * reach };
  };
  return {
    a: extend(checkpoint.a, checkpoint.b),
    b: extend(checkpoint.b, checkpoint.a),
  };
}

/**
 * Paths across the map (an arena's AIs: to a box, after a kart), round the walls (and
 * the cliffs, as walls), away from them
 */
export class NavGrid {
  private readonly grid: Grid;

  constructor(mapGrounds: number[][], blocked?: CellBlocked, grid?: Grid) {
    this.grid = grid ?? new Grid(mapGrounds, blocked);
  }

  /**
   * From a grid already made (an arena on the island: arenas.json, written by
   * tools/hub/arena_battles.py): `cols` x `rows` cells of NAV_CELL px, each one's
   * ground (0: a wall) given by `ground(column, row)`; its paths in the grid's own
   * frame (its corner at 0, 0)
   */
  static fromCells(
    cols: number,
    rows: number,
    ground: (column: number, row: number) => number
  ): NavGrid {
    return new NavGrid([], undefined, new Grid(cols, rows, ground));
  }

  /**
   * The points of the way (every few pixels), `to` last: on a wall or a cliff, the
   * nearest open place instead (no way leads there: it would be straight at it)
   */
  path(from: Point, to: Point): Point[] {
    const goal = this.open(to);
    const cells = this.grid.findPath(
      this.grid.cellAt(from.x, from.y),
      this.grid.cellAt(goal.x, goal.y)
    );
    return [...cells.slice(1, -1).map((cell) => this.grid.center(cell)), goal];
  }

  /** A wall or a cliff there */
  blockedAt(x: number, y: number): boolean {
    return this.grid.isWall(x, y);
  }

  /** The nearest open place, `point` itself when it is, or with none around */
  private open(point: Point): Point {
    if (!this.blockedAt(point.x, point.y)) {
      return point;
    }
    for (let ring = 1; ring <= OPEN_RINGS; ring++) {
      let best: Point | null = null;
      let bestDist = Infinity;
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) {
            continue;
          }
          const x = point.x + dx * CELL;
          const y = point.y + dy * CELL;
          const dist = dx * dx + dy * dy;
          if (dist < bestDist && !this.blockedAt(x, y)) {
            best = { x, y };
            bestDist = dist;
          }
        }
      }
      if (best) {
        return best;
      }
    }
    return point;
  }
}

function smoothLoop(points: Point[]): Point[] {
  let result = points;
  const count = points.length;
  const width = 2 * SMOOTH_RADIUS + 1;
  for (let pass = 0; pass < SMOOTH_PASSES; pass++) {
    const source = result;
    result = source.map((_, i) => {
      let x = 0;
      let y = 0;
      for (let j = -SMOOTH_RADIUS; j <= SMOOTH_RADIUS; j++) {
        const point = source[(i + j + count) % count];
        x += point.x;
        y += point.y;
      }
      return { x: x / width, y: y / width };
    });
  }
  return result;
}

/** The map cut in cells of CELL pixels; a cell is identified by x * height + y. */
class Grid {
  readonly width: number;
  readonly height: number;
  /** Ground value of each cell */
  private readonly ground: Float32Array;
  /** Distance to the nearest wall cell, in cells */
  private readonly clearance: Int32Array;
  /** Distance to the nearest cell off the road (a wall, a slow ground), in cells */
  private readonly roadClearance: Int32Array;

  constructor(mapGrounds: number[][], blocked?: CellBlocked);
  constructor(
    cols: number,
    rows: number,
    ground: (column: number, row: number) => number
  );
  constructor(
    source: number[][] | number,
    second?: CellBlocked | number,
    third?: (column: number, row: number) => number
  ) {
    const cells = typeof source === "number";
    this.width = cells ? source : Math.floor(source.length / CELL);
    this.height = cells
      ? (second as number)
      : Math.floor((source[0]?.length ?? 0) / CELL);
    const blocked = cells ? undefined : (second as CellBlocked | undefined);
    const mapGrounds = cells ? [] : source;
    const size = this.width * this.height;
    this.ground = new Float32Array(size);
    this.clearance = new Int32Array(size).fill(INT32_MAX);
    this.roadClearance = new Int32Array(size).fill(INT32_MAX);

    const queue: number[] = [];
    const offRoad: number[] = [];
    for (let x = 0; x < this.width; x++) {
      for (let y = 0; y < this.height; y++) {
        const cell = x * this.height + y;
        let ground = 0;
        if (cells) {
          ground = third(x, y);
        } else if (!blocked?.(x * CELL, y * CELL, CELL)) {
          ground =
            mapGrounds[x * CELL + (CELL >> 1)][y * CELL + (CELL >> 1)] ?? 0;
        }
        this.ground[cell] = ground;
        if (ground <= WALL) {
          this.clearance[cell] = 0;
          queue.push(cell);
        }
        if (ground < SEAL_ROAD) {
          this.roadClearance[cell] = 0;
          offRoad.push(cell);
        }
      }
    }
    this.spread(queue, this.clearance);
    this.spread(offRoad, this.roadClearance);
  }

  /** Distances (in cells) from the cells of `queue`: breadth-first */
  private spread(queue: number[], distances: Int32Array) {
    for (let head = 0; head < queue.length; head++) {
      const cell = queue[head];
      for (const next of this.neighbours4(cell)) {
        if (distances[next] > distances[cell] + 1) {
          distances[next] = distances[cell] + 1;
          queue.push(next);
        }
      }
    }
  }

  cellAt(x: number, y: number): number {
    const cx = Math.min(this.width - 1, Math.max(0, Math.floor(x / CELL)));
    const cy = Math.min(this.height - 1, Math.max(0, Math.floor(y / CELL)));
    return cx * this.height + cy;
  }

  center(cell: number): Point {
    return {
      x: (Math.floor(cell / this.height) + 0.5) * CELL,
      y: ((cell % this.height) + 0.5) * CELL,
    };
  }

  isWall(x: number, y: number): boolean {
    return this.ground[this.cellAt(x, y)] <= WALL;
  }

  clearanceAt(x: number, y: number): number {
    return this.clearance[this.cellAt(x, y)] * CELL;
  }

  roadClearanceAt(x: number, y: number): number {
    return this.roadClearance[this.cellAt(x, y)] * CELL;
  }

  /** The drivable cell of a checkpoint line the farthest from the walls. */
  gate(checkpoint: Checkpoint): number {
    let best = -1;
    let bestClearance = -1;
    for (let t = 0; t <= 50; t++) {
      const x = checkpoint.a.x + ((checkpoint.b.x - checkpoint.a.x) * t) / 50;
      const y = checkpoint.a.y + ((checkpoint.b.y - checkpoint.a.y) * t) / 50;
      const cell = this.cellAt(x, y);
      if (this.ground[cell] > WALL && this.clearance[cell] > bestClearance) {
        best = cell;
        bestClearance = this.clearance[cell];
      }
    }
    return best >= 0 ? best : this.cellAt(checkpoint.a.x, checkpoint.a.y);
  }

  /** A* between two cells (8 neighbours). Returns [from, ..., to]. */
  findPath(from: number, to: number): number[] {
    const size = this.width * this.height;
    const cost = new Float64Array(size).fill(Infinity);
    const previous = new Int32Array(size).fill(-1);
    const heap = new MinHeap();
    const toX = Math.floor(to / this.height);
    const toY = to % this.height;

    cost[from] = 0;
    heap.push(from, 0);
    while (heap.size > 0) {
      const cell = heap.pop();
      if (cell === to) {
        break;
      }
      const x = Math.floor(cell / this.height);
      const y = cell % this.height;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const nx = x + dx;
          const ny = y + dy;
          if (
            (dx === 0 && dy === 0) ||
            nx < 0 ||
            ny < 0 ||
            nx >= this.width ||
            ny >= this.height
          ) {
            continue;
          }
          const next = nx * this.height + ny;
          const ground = this.ground[next];
          if (ground <= WALL) {
            continue;
          }
          const step =
            Math.hypot(dx, dy) *
            (1 / ground) ** SLOW_GROUND_COST *
            (1 + WALL_AVOIDANCE / this.clearance[next]);
          const nextCost = cost[cell] + step;
          if (nextCost < cost[next]) {
            cost[next] = nextCost;
            previous[next] = cell;
            heap.push(next, nextCost + Math.hypot(toX - nx, toY - ny));
          }
        }
      }
    }

    if (from !== to && previous[to] < 0) {
      // Unreachable (circuit data error): straight line
      return [from, to];
    }
    const path = [to];
    while (path.at(-1) !== from) {
      const cell = previous[path.at(-1)];
      if (cell < 0) {
        // (cannot happen with positive costs)
        return [from, to];
      }
      path.push(cell);
    }
    return path.reverse();
  }

  private *neighbours4(cell: number): Generator<number> {
    const x = Math.floor(cell / this.height);
    const y = cell % this.height;
    if (x > 0) yield cell - this.height;
    if (x < this.width - 1) yield cell + this.height;
    if (y > 0) yield cell - 1;
    if (y < this.height - 1) yield cell + 1;
  }
}

/** Binary min-heap of cells by priority. */
class MinHeap {
  private cells: number[] = [];
  private priorities: number[] = [];

  get size() {
    return this.cells.length;
  }

  push(cell: number, priority: number) {
    this.cells.push(cell);
    this.priorities.push(priority);
    let i = this.cells.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.priorities[parent] <= this.priorities[i]) {
        break;
      }
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number {
    const top = this.cells[0];
    const lastCell = this.cells.pop();
    const lastPriority = this.priorities.pop();
    if (this.cells.length > 0) {
      this.cells[0] = lastCell;
      this.priorities[0] = lastPriority;
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        const right = left + 1;
        let smallest = i;
        if (
          left < this.cells.length &&
          this.priorities[left] < this.priorities[smallest]
        ) {
          smallest = left;
        }
        if (
          right < this.cells.length &&
          this.priorities[right] < this.priorities[smallest]
        ) {
          smallest = right;
        }
        if (smallest === i) {
          break;
        }
        this.swap(i, smallest);
        i = smallest;
      }
    }
    return top;
  }

  private swap(a: number, b: number) {
    [this.cells[a], this.cells[b]] = [this.cells[b], this.cells[a]];
    [this.priorities[a], this.priorities[b]] = [
      this.priorities[b],
      this.priorities[a],
    ];
  }
}
