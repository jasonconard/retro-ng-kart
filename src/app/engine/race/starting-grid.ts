import { CAMERA_HEIGHT } from "../kart.constants";
import { Checkpoint } from "../models/checkpoint";
import { Driver } from "../models/driver";
import { Point } from "../models/point";
import { AiState, Racer, RacerStatus, RotateDirection } from "../models/racer";
import { Difficulty } from "../models/rules";

/**
 * A race's start, for the races on their maps (RaceService) and the races on the island
 * (hub/race/hub-race.ts): the grid's places, the opponents drawn, their AI, the karts.
 */

/** Starting grid: two columns, the second one a bit behind (map pixels) */
export const GRID_ROW_SPACING = 20;
export const GRID_COLUMN_OFFSET = 10;
export const GRID_HALF_WIDTH = 22;
/** Tints of the karts whose driver is already used (more opponents than drivers) */
export const DUPLICATE_TINTS = [0xff_b0_b0, 0xb0_c8_ff, 0xc0_ff_b0, 0xff_e8_a0];

/** A shuffled copy (Fisher-Yates) */
export function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * The other drivers in a random order, then again (shuffled) if there are not
 * enough of them
 */
export function pickOpponents(
  all: Driver[],
  player: Driver,
  count: number
): Driver[] {
  const others = all.filter((driver) => driver.id !== player.id);
  const pool = [...shuffle(others), ...shuffle(all)];
  return Array.from({ length: count }, (_, i) => pool[i % pool.length]);
}

/** The AIs at the front are the best ones, they spread on the road */
export function createAi(
  index: number,
  count: number,
  skill?: number
): AiState {
  return {
    lineIndex: 0,
    offset: ((index % 3) - 1) * 10,
    skill: skill ?? 1 - (0.12 * index) / Math.max(1, count - 1),
    stuckTicks: 0,
    recoverTicks: 0,
  };
}

/**
 * Starting positions behind the start position (the front of the grid), in two
 * columns. The finish line is the circuit's last checkpoint, just ahead (a
 * challenge's zone has its own start).
 */
export function gridPlaces(
  start: Point & { direction: number },
  count: number
): Point[] {
  const angle = (start.direction * Math.PI) / 180;
  // The karts head to (sin(rotation), cos(rotation))
  const forward = { x: Math.sin(angle), y: Math.cos(angle) };
  const side = { x: -forward.y, y: forward.x };

  if (count === 1) {
    return [start];
  }
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / 2);
    const column = i % 2;
    const back = row * GRID_ROW_SPACING + column * GRID_COLUMN_OFFSET;
    const lateral = column === 0 ? -GRID_HALF_WIDTH : GRID_HALF_WIDTH;
    return {
      x: start.x - forward.x * back + side.x * lateral,
      y: start.y - forward.y * back + side.y * lateral,
    };
  });
}

/** The name and the tint of each opponent: a driver used again is numbered, tinted */
export function opponentLooks(
  player: Driver,
  drivers: Driver[]
): { name: string; tint: number | null }[] {
  const used = new Map<string, number>([[player.id, 1]]);
  return drivers.map((driver) => {
    const uses = (used.get(driver.id) ?? 0) + 1;
    used.set(driver.id, uses);
    return {
      name: uses > 1 ? `${driver.name} ${uses}` : driver.name,
      tint:
        uses > 1 ? DUPLICATE_TINTS[(uses - 2) % DUPLICATE_TINTS.length] : null,
    };
  });
}

/** A kart on the grid, before the start (its last checkpoint: the finish line) */
export function gridRacer(
  checkpoints: Checkpoint[],
  difficulty: Difficulty,
  driver: Driver,
  position: Point,
  direction: number,
  options: Partial<Racer>
): Racer {
  return new Racer({
    ...options,
    driver,
    rotation: direction,
    x: position.x,
    y: position.y,
    z: CAMERA_HEIGHT,

    angle: 0,
    driftDirection: RotateDirection.front,

    accelerationLevel: 0,
    speed: 0,
    ground: 1,
    groundBeforeJump: 1,
    zBeforeJump: 0,

    status: RacerStatus.normal,
    driftingTime: -1,

    canJump: true,
    rotateDirection: RotateDirection.front,

    bonus: 1,
    bonusTimeout: null,

    design: null,

    points: 0,

    // The karts start before the finish line (the last checkpoint): crossing it
    // starts the first lap
    nbCheckpoint: -1,
    checkpoint: checkpoints.at(-1),

    turn: 0,
    totalTime: 0,

    receivedItems: [],
    totalItems: [],

    difficulty,
  });
}
