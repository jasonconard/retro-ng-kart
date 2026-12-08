import { TestBed } from "@angular/core/testing";
import { RacerService } from "../services/racer.service";
import { CircuitService } from "../services/circuit.service";
import { AudioService } from "../services/audio.service";
import { MAX_SPEED_BASE, MAX_SPEED_PER_STAT } from "../services/driver.service";
import { Circuit } from "../models/circuit";
import {
  FALL_SINK_TIME,
  MoveAction,
  Racer,
  RotateDirection,
} from "../models/racer";
import { Driver } from "../models/driver";
import { DriverJson } from "../models/gameData";
import { Difficulty } from "../models/rules";
import { RacingLine, computeRacingLine, sealCheckpoint } from "./racing-line";
import { getAiActions, nearestLineIndex } from "./ai-driver";
import {
  Stall,
  lineProgress,
  missedCheckpoint,
  respawnPoint,
  stalled,
} from "./respawn";
import { computeWaterMap } from "../world/water";
import { Terrain } from "../world/terrain";
import { beltPush } from "../world/belts";
import { CARRY_RELEASE } from "../world/magnets";

/**
 * Whole races without a screen: AI karts over a few laps of every race circuit,
 * knocked now and then (bumps, traps: some fall, some are carried back), none may lose
 * a lap. The game's loop (GameService.updatePhysics) as far as the laps go: the AIs'
 * driving, the physics, the belts, the water, the magnet, the respawn. Not the traps
 * nor the moving obstacles (the random knocks stand in for them), nor the other karts.
 */

interface NodeFs {
  readFileSync(path: string, encoding?: string): Uint8Array & string;
}
interface NodeZlib {
  inflateSync(data: Uint8Array): Uint8Array;
}

/** The node modules (the tests run in node): the assets read from the disk */
async function node(): Promise<{ fs: NodeFs; zlib: NodeZlib }> {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;
  const zlib = (await import(
    /* @vite-ignore */ "node:zlib" as string
  )) as NodeZlib;
  return { fs, zlib };
}

const PNG_CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };

/** A PNG's pixels (8 bits, not interlaced: the maps), RGBA as a canvas gives them */
function readPng(data: Uint8Array, zlib: NodeZlib) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let width = 0;
  let height = 0;
  let channels = 0;
  const parts: Uint8Array[] = [];
  for (let at = 8; at < data.length;) {
    const length = view.getUint32(at);
    const type = String.fromCodePoint(...data.subarray(at + 4, at + 8));
    const body = data.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      channels = PNG_CHANNELS[body[9]] ?? 0;
      if (body[8] !== 8 || !channels || body[12]) {
        throw new Error("PNG not read");
      }
    } else if (type === "IDAT") {
      parts.push(body);
    }
    at += 12 + length;
  }
  const packed = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  parts.reduce((at, part) => (packed.set(part, at), at + part.length), 0);
  const raw = zlib.inflateSync(packed);
  const stride = width * channels;
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = y * (stride + 1) + 1;
    const row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[row + x - channels] : 0;
      const b = y > 0 ? out[row - stride + x] : 0;
      const c = x >= channels && y > 0 ? out[row - stride + x - channels] : 0;
      out[row + x] = (raw[line + x] + unfilter(filter, a, b, c)) & 255;
    }
  }
  const pixels = new Uint8ClampedArray(width * height * 4);
  const grey = channels < 3;
  for (let i = 0; i < width * height; i++) {
    const p = i * channels;
    pixels[i * 4] = out[p];
    pixels[i * 4 + 1] = out[grey ? p : p + 1];
    pixels[i * 4 + 2] = out[grey ? p : p + 2];
    pixels[i * 4 + 3] = channels === 4 ? out[p + 3] : 255;
  }
  return { width, height, pixels };
}

function unfilter(filter: number, a: number, b: number, c: number): number {
  switch (filter) {
    case 1:
      return a;
    case 2:
      return b;
    case 3:
      return (a + b) >> 1;
    case 4: {
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      if (pa <= pb && pa <= pc) {
        return a;
      }
      return pb <= pc ? b : c;
    }
    default:
      return 0;
  }
}

/** The circuit as CircuitService loads it: grounds, grip, water, relief */
async function loadCircuit(id: string): Promise<Circuit> {
  const { fs, zlib } = await node();
  const circuit = JSON.parse(
    fs.readFileSync(`src/assets/json/maps/${id}.json`, "utf8")
  ) as Circuit;
  const image = (path: string) => readPng(fs.readFileSync(`src/${path}`), zlib);
  const grounds = image(circuit.normales);
  circuit.width = grounds.width;
  circuit.height = grounds.height;
  circuit.mapGrounds = Array.from({ length: grounds.width }, (_, x) =>
    Array.from(
      { length: grounds.height },
      (_, y) => grounds.pixels[(y * grounds.width + x) * 4] / 255
    )
  );
  if (circuit.gripMap) {
    circuit.gripGrounds = new Uint8Array(grounds.width * grounds.height).map(
      (_, i) => grounds.pixels[i * 4 + 1]
    );
  }
  if (circuit.water) {
    const map = image(circuit.map);
    circuit.waterMap = computeWaterMap(
      map.pixels,
      map.width,
      map.height,
      circuit.water.colors,
      circuit.water.tolerance,
      circuit.mapGrounds
    );
  }
  if (circuit.heightmap) {
    const heights = image(circuit.heightmap);
    circuit.terrain = Terrain.fromHeightmap(
      heights.pixels,
      heights.width,
      heights.height,
      circuit.heightScale ?? 1,
      circuit.terrainCell,
      circuit.heightPrecise
    );
  }
  // (no item boxes: they only change the points)
  circuit.items = [];
  return circuit;
}

const STEP = 1000 / 60;
const WALL = 0.05;
/** GameService's: off the road or wedged this long, carried back; the fall */
const OFFROAD_TICKS = 210;
const OFFROAD_GROUND = 0.9;
const STUCK_TICKS = 300;
const STUCK_RADIUS = 12;
const FALL_RESPAWN_PAUSE = 150;
/** Knocked (a bump, a trap) now and then: turned aside */
const KNOCK_EVERY = 30;
const KNOCK_CHANCE = 0.04;
/** By the water (this near), sent into it now and then, driving on this long */
const SHOVE_REACH = 60;
const SHOVE_CHANCE = 0.5;
const SHOVE_TICKS = 40;
/** Fallen again this soon (ms), not knocked since: it falls in a loop */
const FALL_LOOP_TIME = 8000;
/**
 * The time (ms) a knock costs, on top of the time down for a fall or a carry: back up
 * to speed. Taken out of the lap's time: a lap of bad luck (a fall after another on the
 * narrow roads over the void) is not a lap lost.
 */
const RECOVERY_TIME = 1200;

/** Index of the stretch of the line (the way to checkpoint i) a point is on */
function stretchOf(line: RacingLine, index: number): number {
  const ends = line.checkpointIndexes;
  const count = line.points.length;
  return ends.findIndex((end, i) => {
    const start = ends[(i + ends.length - 1) % ends.length];
    return (index - start + count) % count < (end - start + count) % count;
  });
}

interface RaceReport {
  /** Each racer's lap times (ms), the time lost to knocks, falls and carries out */
  laps: Map<Racer, number[]>;
  /** What went wrong (a lap not finished, a respawn past a checkpoint...) */
  problems: string[];
  falls: number;
  carries: number;
}

/** A race of AIs (seeded knocks), to the end or `maxTicks` */
function race(
  circuit: Circuit,
  drivers: Driver[],
  laps: number,
  seed: number,
  racerService: RacerService,
  circuitService: CircuitService
): RaceReport {
  circuit.racingLine ??= computeRacingLine(
    circuit.mapGrounds,
    circuit.checkpoints
  );
  const line = circuit.racingLine;
  const checkpoints = circuit.checkpoints;
  const count = checkpoints.length;
  const angle = (circuit.direction * Math.PI) / 180;
  const forward = { x: Math.sin(angle), y: Math.cos(angle) };
  const racers = drivers.map((driver, i) => {
    // (the grid: two columns behind the start)
    const back = Math.floor(i / 2) * 20 + (i % 2) * 10;
    const side = i % 2 === 0 ? -22 : 22;
    const racer = new Racer({
      driver,
      name: driver.name,
      rotation: circuit.direction,
      x: circuit.startPosition.x - forward.x * back - forward.y * side,
      y: circuit.startPosition.y - forward.y * back + forward.x * side,
      accelerationLevel: 0,
      speed: 0,
      ground: 1,
      groundBeforeJump: 1,
      bonus: 1,
      driftDirection: RotateDirection.front,
      rotateDirection: RotateDirection.front,
      nbCheckpoint: -1,
      checkpoint: checkpoints.at(-1),
      turn: 0,
      receivedItems: [],
      totalItems: [],
      difficulty: Difficulty.cc100,
      ai: {
        lineIndex: 0,
        offset: ((i % 3) - 1) * 10,
        skill: 1 - (0.12 * i) / Math.max(1, drivers.length - 1),
        stuckTicks: 0,
        recoverTicks: 0,
      },
    });
    racer.ai.lineIndex = nearestLineIndex(racer, line);
    return racer;
  });

  const report: RaceReport = {
    laps: new Map(racers.map((racer) => [racer, []])),
    problems: [],
    falls: 0,
    carries: 0,
  };
  const lapStart = new Map<Racer, number>();
  /** The time lost this lap (knocked, fallen, carried) */
  const lost = new Map<Racer, number>();
  const lose = (racer: Racer, time: number) =>
    lost.set(racer, (lost.get(racer) ?? 0) + time);
  const offroad = new Map<Racer, number>();
  const carried = new Map<Racer, number>();
  const wedged = new Map<Racer, { x: number; y: number; ticks: number }>();
  const stalls = new Map<Racer, Stall>();
  const lastFall = new Map<Racer, number>();
  let state = seed;
  const random = () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };

  const shoved = new Map<Racer, number>();
  /** When each kart was last knocked */
  const knocked = new Map<Racer, number>();
  /** The way (rotation) to water close by, if any */
  const waterNear = (racer: Racer): number | null => {
    for (let r = 10; r <= SHOVE_REACH; r += 10) {
      for (let k = 0; k < 16; k++) {
        const rotation = k * 22.5;
        const angle = (rotation * Math.PI) / 180;
        if (
          circuitService.isWater(
            racer.x + Math.sin(angle) * r,
            racer.y + Math.cos(angle) * r
          )
        ) {
          return rotation;
        }
      }
    }
    return null;
  };

  // GameService.respawn
  const respawn = (racer: Racer, now: number) => {
    racer.respawned = true;
    stalls.delete(racer);
    const next = checkpoints.indexOf(racer.checkpoint);
    const point = respawnPoint(
      line,
      { x: racer.lastDryX, y: racer.lastDryY },
      next
    );
    if (stretchOf(line, point.index) !== next) {
      report.problems.push(
        `${circuit.id} ${racer.name} put back at ${point.x},${point.y} ` +
          `past its checkpoint ${next} (${(now / 1000).toFixed(1)} s)`
      );
    }
    racer.x = point.x;
    racer.y = point.y;
    racer.lastDryX = point.x;
    racer.lastDryY = point.y;
    racer.rotation = point.rotation;
    racer.heading = point.rotation;
    racer.accelerationLevel = 0;
    racer.speed = 0;
    racer.ai.lineIndex = point.index;
    racer.ai.stuckTicks = 0;
    racer.ai.recoverTicks = 0;
    racerService.resetHeight(racer);
  };

  const drive = (racer: Racer, now: number, tick: number) => {
    const topSpeed =
      (MAX_SPEED_BASE + MAX_SPEED_PER_STAT * racer.driver.stats.speed) /
      racer.difficulty;
    let actions = getAiActions(racer, line, topSpeed);
    if (tick % KNOCK_EVERY === 0 && random() < KNOCK_CHANCE) {
      const water = waterNear(racer);
      // Knocked aside, or (by the water, now and then) right into it
      const intoWater = water !== null && random() < SHOVE_CHANCE;
      racer.rotation = intoWater
        ? water
        : (racer.rotation +
            (random() < 0.5 ? -1 : 1) * (25 + random() * 45) +
            360) %
          360;
      racer.heading = racer.rotation;
      shoved.set(racer, intoWater ? SHOVE_TICKS : 0);
      knocked.set(racer, now);
      lose(racer, RECOVERY_TIME);
    }
    const shove = shoved.get(racer) ?? 0;
    if (shove > 0) {
      // (off its line: it goes on the way it was sent)
      shoved.set(racer, shove - 1);
      actions = {
        [MoveAction.go_forward]: true,
        [MoveAction.no_turn]: true,
      };
    }
    // GameService.applyActions (the AIs don't jump)
    for (const action of [
      MoveAction.go_backward,
      MoveAction.go_forward,
      MoveAction.no_move,
    ]) {
      if (actions[action]) {
        racerService.move(racer, action);
      }
    }
    if (actions[MoveAction.no_move]) {
      racerService.cancelDrift(racer);
    }
    if (actions[MoveAction.turn_left]) {
      racerService.rotate(racer, RotateDirection.left);
    }
    if (actions[MoveAction.turn_right]) {
      racerService.rotate(racer, RotateDirection.right);
    }
    if (actions[MoveAction.no_turn]) {
      racerService.rotate(racer, RotateDirection.front);
    }
    racerService.driftTurbo(racer);
    racerService.updateHeight(racer);
    // GameService.updateFloor: the belts
    for (const belt of racer.airborne ? [] : (circuit.conveyors ?? [])) {
      const push = beltPush(belt, racer);
      if (push) {
        racerService.push(racer, push[0], push[1]);
      }
    }
  };

  const carry = (racer: Racer, now: number) => {
    offroad.set(racer, 0);
    wedged.delete(racer);
    report.carries++;
    lose(racer, CARRY_RELEASE + RECOVERY_TIME);
    racer.lastDryX = racer.x;
    racer.lastDryY = racer.y;
    racer.speed = 0;
    racer.accelerationLevel = 0;
    carried.set(racer, now);
  };

  // GameService.checkWater, checkOffroad
  const checkGround = (racer: Racer, now: number) => {
    if (racer.airborne) {
      return;
    }
    const ground = racerService.getGround(racer.x, racer.y);
    if (circuitService.isWater(racer.x, racer.y)) {
      // (fallen again on its own, soon after being put back: a loop)
      const last = lastFall.get(racer) ?? -Infinity;
      if (now - last < FALL_LOOP_TIME && (knocked.get(racer) ?? 0) < last) {
        report.problems.push(
          `${circuit.id} ${racer.name} fell again at ${racer.x.toFixed(0)},` +
            `${racer.y.toFixed(0)} (${(now / 1000).toFixed(1)} s)`
        );
      }
      lastFall.set(racer, now);
      report.falls++;
      lose(racer, (circuit.water?.respawnDelay ?? 2000) + RECOVERY_TIME);
      racer.fallStart = now;
      racer.respawned = false;
      racer.accelerationLevel = 0;
      racer.speed = 0;
      racerService.cancelDrift(racer);
      return;
    }
    if (ground > WALL) {
      racer.lastDryX = racer.x;
      racer.lastDryY = racer.y;
    }
    const ticks =
      ground > WALL && ground < OFFROAD_GROUND
        ? (offroad.get(racer) ?? 0) + 1
        : 0;
    offroad.set(racer, ticks);
    if (ticks >= OFFROAD_TICKS) {
      carry(racer, now);
      return;
    }
    // Wedged, past its next checkpoint (missed), lost: carried back too
    const spot = wedged.get(racer);
    if (
      !spot ||
      Math.hypot(racer.x - spot.x, racer.y - spot.y) > STUCK_RADIUS
    ) {
      wedged.set(racer, { x: racer.x, y: racer.y, ticks: 0 });
    } else {
      spot.ticks++;
    }
    const next = checkpoints.indexOf(racer.checkpoint);
    if (!stalls.has(racer)) {
      stalls.set(racer, { best: -Infinity, ticks: 0 });
    }
    const progress = lineProgress(
      line,
      racer.ai.lineIndex,
      racer.nbCheckpoint,
      next
    );
    if (
      missedCheckpoint(line, racer.ai.lineIndex, next) ||
      (spot?.ticks ?? 0) >= STUCK_TICKS ||
      stalled(stalls.get(racer), progress)
    ) {
      carry(racer, now);
    }
  };

  const finished = new Set<Racer>();
  const maxTicks = laps * 120 * 60;
  for (let tick = 0; tick < maxTicks && finished.size < racers.length; tick++) {
    const now = tick * STEP;
    for (const racer of racers) {
      if (finished.has(racer)) {
        continue;
      }
      const carriedSince = carried.get(racer);
      if (carriedSince !== undefined) {
        if (now - carriedSince >= CARRY_RELEASE) {
          carried.delete(racer);
          respawn(racer, now);
        }
        continue;
      }
      if (racer.fallStart >= 0) {
        const t = now - racer.fallStart;
        if (!racer.respawned && t >= FALL_SINK_TIME + FALL_RESPAWN_PAUSE) {
          respawn(racer, now);
        }
        if (t >= (circuit.water?.respawnDelay ?? 2000)) {
          racer.fallStart = -1;
          racer.respawned = false;
        }
        continue;
      }
      const passed = racer.nbCheckpoint;
      drive(racer, now, tick);
      checkGround(racer, now);
      // A lap from the finish line to the finish line (the grid is behind it)
      if (racer.nbCheckpoint > passed && racer.nbCheckpoint % count === 0) {
        if (lapStart.has(racer)) {
          report.laps
            .get(racer)
            .push(now - lapStart.get(racer) - (lost.get(racer) ?? 0));
        }
        lapStart.set(racer, now);
        lost.set(racer, 0);
      }
      if (racer.turn >= laps) {
        finished.add(racer);
      }
    }
  }
  for (const racer of racers) {
    if (!finished.has(racer)) {
      report.problems.push(
        `${circuit.id} ${racer.name} still on lap ${racer.turn} at the end`
      );
    }
  }
  return report;
}

/**
 * The race circuits, the races (seeds) run on each: a few, and the one that showed a
 * rare fault before it was mended (Neon Harbour 61: an AI turning out of the lot along
 * its checkpoint, carried back again and again; Dédale Ninja 14: an AI rocking in a
 * side pocket past the parapet, never wedged)
 */
const RACES: [string, number[]][] = [
  ["city", [1, 2, 3, 4, 5, 6]],
  ["harbour", [1, 2, 3, 4, 5, 61]],
  ["alien-ship", [1, 2, 3, 4, 5, 6]],
  ["frost-peak", [1, 2, 3, 4, 5, 6]],
  ["lava-works", [1, 2, 3, 4, 5, 6]],
  ["tina", [1, 2, 3, 4, 5, 6]],
  ["urban-tour", [1, 2, 3, 4, 5, 6]],
  ["illusions", [1, 2, 3, 4, 5, 6]],
  ["gala", [1, 2, 3, 4, 5, 6]],
  ["soup-forest", [1, 2, 3, 4, 5, 6]],
  ["ninja-maze", [1, 2, 3, 4, 5, 14]],
  ["volcano-jungle", [1, 2, 3, 4, 5, 6]],
  ["valhalla", [1, 2, 3, 4, 5, 6]],
  ["robot-factory", [1, 2, 3, 4, 5, 6]],
  ["toxic-lab", [1, 2, 3, 4, 5, 6]],
  ["orbital-station", [1, 2, 3, 4, 5, 6]],
];

describe("AI races (every race circuit)", () => {
  let racerService: RacerService;
  let circuitService: CircuitService;
  let drivers: Driver[];

  beforeEach(async () => {
    // (no Web Audio in the tests)
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { playSound: () => undefined, stopSound: () => undefined },
        },
      ],
    });
    racerService = TestBed.inject(RacerService);
    circuitService = TestBed.inject(CircuitService);
    const { fs } = await node();
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { drivers: DriverJson[] };
    drivers = data.drivers.map((driver) => Driver.fromJson(driver));
  });

  it("races on every circuit of the game (the arenas aside)", async () => {
    const { fs } = await node();
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { circuits: { id: string }[] };
    const races = data.circuits
      .map((circuit) => circuit.id)
      .filter(
        (id) =>
          !(
            JSON.parse(
              fs.readFileSync(`src/assets/json/maps/${id}.json`, "utf8")
            ) as { arena?: unknown }
          ).arena
      );
    expect(RACES.map(([id]) => id).sort()).toEqual(races.sort());
  });

  for (const [id, seeds] of RACES) {
    it(`${id}: knocked about, the AIs never lose a lap`, async () => {
      const circuit = await loadCircuit(id);
      circuitService.currentCircuit = circuit;
      const problems: string[] = [];
      let falls = 0;
      let carries = 0;
      for (const seed of seeds) {
        // (Luna Star among them)
        const report = race(
          circuit,
          drivers.slice(4),
          3,
          seed,
          racerService,
          circuitService
        );
        problems.push(...report.problems);
        falls += report.falls;
        carries += report.carries;
        for (const [racer, laps] of report.laps) {
          // (a lap lost: one more lap round, twice as long)
          const fastest = Math.min(...laps);
          for (const lap of laps) {
            if (lap > fastest * 1.6) {
              problems.push(
                `${id} ${racer.name}: a lap of ${(lap / 1000).toFixed(1)} s ` +
                  `(fastest ${(fastest / 1000).toFixed(1)} s)`
              );
            }
          }
        }
      }
      expect(problems).toEqual([]);
      // (they were put back on the road: fished out of the water, carried)
      if (circuit.water) {
        expect(falls + carries).toBeGreaterThan(0);
      }
    }, 30_000);
  }
});

/**
 * The quickest lap's search: its cells (map px), a straight and a diagonal step at
 * full speed; the slow ground (a lawn, under it) where the checkpoints' lines are not
 * drawn on far (racing-line.ts sealCheckpoint)
 */
const LAP_CELL = 4;
const LAP_STRAIGHT = 10;
const LAP_DIAGONAL = 14;
const LAP_ROAD = 0.9;
const LAP_UNREACHED = 2_147_483_647;

/** Do segments p1-p2 and p3-p4 cross (RacerService.isThroughCheckpoint's test)? */
function crosses(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  p4: { x: number; y: number }
): boolean {
  const divider = (p4.y - p3.y) * (p2.x - p1.x) - (p4.x - p3.x) * (p2.y - p1.y);
  if (!divider) {
    return false;
  }
  const ua =
    ((p4.x - p3.x) * (p1.y - p3.y) - (p4.y - p3.y) * (p1.x - p3.x)) / divider;
  const ub =
    ((p2.x - p1.x) * (p1.y - p3.y) - (p2.y - p1.y) * (p1.x - p3.x)) / divider;
  return ua > 0 && ua < 1 && ub > 0 && ub < 1;
}

/**
 * The quickest lap (in LAP_STRAIGHT per LAP_CELL px at full speed) through the
 * checkpoints' lines (`gates`) in their order, from the finish line (the last) back
 * to it, over the drivable ground (no wall, no water, no wall pixel between two
 * cells), whatever the way, slowed by the ground (DriverService: speed x ground): a
 * kart's best cut. A layered search (layer k: k checkpoints passed), its costs small
 * integers (a bucket queue)
 */
function shortestLap(
  circuit: Circuit,
  gates: { a: { x: number; y: number }; b: { x: number; y: number } }[]
): number {
  const columns = Math.floor(circuit.width / LAP_CELL);
  const rows = Math.floor(circuit.height / LAP_CELL);
  const cells = columns * rows;
  // (off the pixels' grid: a centre never right on a checkpoint's line)
  const centre = (cell: number) => ({
    x: (cell % columns) * LAP_CELL + LAP_CELL / 2 + 0.37,
    y: Math.floor(cell / columns) * LAP_CELL + LAP_CELL / 2 + 0.29,
  });
  const drivable = (x: number, y: number) => {
    const px = Math.round(x);
    const py = Math.round(y);
    return (
      (circuit.mapGrounds[px]?.[py] ?? 0) > WALL &&
      circuit.waterMap?.[py * circuit.width + px] !== 1
    );
  };
  // (the steps: 8 ways, each open if every pixel on it is drivable)
  const steps = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
  ];
  const open = new Uint8Array(cells);
  for (let cell = 0; cell < cells; cell++) {
    const from = centre(cell);
    const column = cell % columns;
    const row = Math.floor(cell / columns);
    steps.forEach(([dx, dy], k) => {
      if (
        column + dx < 0 ||
        column + dx >= columns ||
        row + dy < 0 ||
        row + dy >= rows
      ) {
        return;
      }
      for (let t = 0; t <= LAP_CELL; t++) {
        if (!drivable(from.x + dx * t, from.y + dy * t)) {
          return;
        }
      }
      open[cell] |= 1 << k;
    });
  }
  // (the kart's speed there: the ground's factor, DriverService)
  const speedAt = (p: { x: number; y: number }) =>
    Math.min(1, circuit.mapGrounds[Math.round(p.x)]?.[Math.round(p.y)] ?? 1);
  const layers = gates.length;
  const cost = new Int32Array(cells * (layers + 1)).fill(LAP_UNREACHED);
  const buckets: number[][] = [];
  const push = (state: number, value: number) => {
    if (value < cost[state]) {
      cost[state] = value;
      (buckets[value] ??= []).push(state);
    }
  };
  // (from the finish line: the cells along it)
  const finish = gates[layers - 1];
  const length = Math.hypot(finish.b.x - finish.a.x, finish.b.y - finish.a.y);
  for (let t = 0; t <= length; t += 1) {
    const x = finish.a.x + ((finish.b.x - finish.a.x) * t) / length;
    const y = finish.a.y + ((finish.b.y - finish.a.y) * t) / length;
    const column = Math.floor(x / LAP_CELL);
    const row = Math.floor(y / LAP_CELL);
    if (column >= 0 && column < columns && row >= 0 && row < rows) {
      const cell = row * columns + column;
      if (open[cell]) {
        push(cell, 0);
      }
    }
  }
  for (let value = 0; value < buckets.length; value++) {
    for (const state of buckets[value] ?? []) {
      if (cost[state] !== value) {
        continue;
      }
      const layer = Math.floor(state / cells);
      if (layer === layers) {
        return value;
      }
      const cell = state % cells;
      const from = centre(cell);
      const gate = gates[layer];
      steps.forEach(([dx, dy], k) => {
        if (!(open[cell] & (1 << k))) {
          return;
        }
        const next = cell + dy * columns + dx;
        const through = crosses(from, centre(next), gate.a, gate.b) ? 1 : 0;
        push(
          (layer + through) * cells + next,
          value +
            Math.round(
              (dx && dy ? LAP_DIAGONAL : LAP_STRAIGHT) / speedAt(centre(next))
            )
        );
      });
    }
    buckets[value] = [];
  }
  return Infinity;
}

/**
 * The checkpoints' lines drawn on past their ends (RacerService.manageCheckpoints)
 * open no shortcut: the quickest lap through them is hardly quicker (a hairpin's
 * lawn grazed) than through them drawn on over the road only (the slow ground a wall)
 */
describe("the checkpoints drawn on past their ends (every race circuit)", () => {
  for (const [id] of RACES) {
    it(`${id}: open no shortcut`, async () => {
      const circuit = await loadCircuit(id);
      const line = computeRacingLine(circuit.mapGrounds, circuit.checkpoints);
      const roadOnly = circuit.mapGrounds.map((column) =>
        column.map((ground) => (ground < LAP_ROAD ? 0 : ground))
      );
      const road = circuit.checkpoints.map((checkpoint, i) =>
        sealCheckpoint(
          roadOnly,
          checkpoint,
          line.points,
          line.checkpointIndexes?.[i] ?? 0
        )
      );
      const own = shortestLap(circuit, road);
      const sealed = shortestLap(circuit, line.sealedCheckpoints ?? []);
      // (the best cut through them not 2 % quicker than along the road)
      expect(own).toBeLessThan(Infinity);
      expect(sealed).toBeGreaterThanOrEqual(own * 0.98);
    }, 60_000);
  }
});
