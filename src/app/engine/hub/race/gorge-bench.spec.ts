import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { findLineIndex } from "../../ai/ai-driver";
import { seenFrom } from "../../ai/racing-line";
import { respawnPoint } from "../../ai/respawn";
import { lineShape } from "../../ai/speed-plan";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { TerrainProvider } from "../../terrain/terrain-provider";
import { HubAntiGravity } from "../hub-antigravity";
import { gorgeWall, WALL, WALL_SEAM } from "../testing/gorge-wall";
import { HubRace, HubRaceHost, HubRaceNotice } from "./hub-race";
import {
  HubRaceCourse,
  HubRaceEntry,
  decodeRace,
  lineLevel,
  sheetLevel,
} from "./hub-race-data";

/**
 * Gorge rouage's test bench (tools/hub/gorge_bench.py: the lap of « Cité rouage » as
 * laid, in a race's shape; no race is declared on the island yet): the opponents
 * drive the lap's line through the wall's sheet and across its top's seam, on a
 * ground made for it (the plateau and the low terrace as two flat levels, the
 * lacets a ramp; the decks, the tunnel and the island's own relief are tried in the
 * game).
 */

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const BENCH = "src/app/engine/hub/race/testing/gorge-bench.json";
const STEP = 1000 / 60;
const LOW = WALL.base;
const HIGH = WALL.base + WALL.rise;

/** The bench's island: the plateau west of the wall and north, the lacets' ramp */
function island(x: number, y: number): number {
  if (x < 19_272) {
    return HIGH;
  }
  if (x <= 19_700) {
    return y < 17_500 ? HIGH : LOW;
  }
  const share = Math.min(1, Math.max(0, (y - 17_150) / (18_094 - 17_150)));
  return HIGH + (LOW - HIGH) * share;
}

/** The ground as the hub's (TunnelTerrain): the wall's sheet for the karts at its height */
class BenchGround implements TerrainProvider {
  level = Number.NaN;

  constructor(private readonly walls: HubAntiGravity) {}

  ground(): number {
    return 1;
  }

  isWater(): boolean {
    return false;
  }

  heightAt(x: number, y: number): number {
    const over = this.walls.overlay?.(x, y, this.level) ?? Number.NaN;
    return Number.isNaN(over) ? island(x, y) : over;
  }
}

const RULES: Rules = {
  mode: GameMode.race,
  laps: 1,
  difficulty: Difficulty.cc150,
  opponents: 7,
  countdown: false,
};

describe("Gorge rouage's bench: the lap's line through the wall", () => {
  let course: HubRaceCourse;
  let entry: HubRaceEntry;

  beforeAll(async () => {
    const fs = await nodeFs();
    entry = JSON.parse(fs.readFileSync(BENCH, "utf8")) as HubRaceEntry;
    course = decodeRace(entry)!;
  });

  it("holds together as a race's course, its seam and its sheet read", () => {
    expect(course).not.toBeNull();
    const line = course.racingLine;
    expect(line.seams).toHaveLength(1);
    const [seam] = line.seams!;
    expect(seam.dx).toBeCloseTo(WALL_SEAM, 1);
    expect(seam.dy).toBeCloseTo(0, 6);
    expect(course.sheets).toHaveLength(1);
    const [sheet] = course.sheets!;
    expect(sheet.h).toBe(LOW);
    expect(sheet.to).toBe(seam.index - 1);
    expect(sheetLevel(course, sheet.from)).toBe(LOW);
    expect(sheetLevel(course, seam.index)).toBeUndefined();
    expect(sheetLevel(course, sheet.from - 1)).toBeUndefined();
    // (the height of the line's ground all along: a kart put back on a deck, in the
    // tunnel or on the wall is put on that ground)
    expect(course.heights).toHaveLength(line.points.length);
    expect(lineLevel(course, sheet.from + 5)).toBe(LOW);
    expect(lineLevel(course, seam.index + 5)).toBeCloseTo(HIGH, 0);
    expect(Math.min(...course.heights!)).toBeGreaterThan(49);
    expect(Math.max(...course.heights!)).toBeLessThan(273);
    expect(lineLevel({ sheets: course.sheets }, sheet.from)).toBe(LOW);
    expect(lineLevel({}, 3)).toBeUndefined();
    // (a checkpoint on the wall, one just past its top)
    const indexes = line.checkpointIndexes!;
    expect(indexes.some((i) => i > sheet.from + 10 && i < sheet.to - 10)).toBe(
      true
    );
    expect(indexes.some((i) => i >= seam.index && i < seam.index + 6)).toBe(
      true
    );
  });

  it("is unbroken where the physics drives it: the seam counted, 2 px at most", () => {
    const line = course.racingLine;
    const points = line.points;
    const count = points.length;
    const [seam] = line.seams!;
    let longest = 0;
    let raw = 0;
    for (let i = 0; i < count; i++) {
      const next = seenFrom(line, (i + 1) % count, i);
      const step = Math.hypot(next.x - points[i].x, next.y - points[i].y);
      longest = Math.max(longest, step);
      const to = points[(i + 1) % count];
      raw = Math.max(raw, Math.hypot(to.x - points[i].x, to.y - points[i].y));
      // (never a wider gap than the line's own step and 2 px)
      expect(step).toBeLessThan(6.2 + 2);
    }
    expect(longest).toBeLessThan(6.2);
    expect(raw).toBeCloseTo(WALL_SEAM - 6, 0);
    // (seen from behind the seam and from past it: the same step either way)
    const before = seenFrom(line, seam.index - 1, seam.index);
    expect(
      Math.hypot(
        points[seam.index].x - before.x,
        points[seam.index].y - before.y
      )
    ).toBeLessThan(6.2);
    // (far from the seam: the points themselves)
    expect(seenFrom(line, 10, 5)).toBe(points[10]);
    expect(seenFrom(line, seam.index + 300, seam.index + 290)).toBe(
      points[seam.index + 300]
    );
    // (the line where it is seen: on the wall's face, a thin band on the map)
    const sheet = course.sheets![0];
    for (let i = sheet.from; i <= sheet.to; i++) {
      expect(course.mapLine![i].x).toBeGreaterThan(19_264 - WALL.after - 1);
      expect(course.mapLine![i].x).toBeLessThan(WALL.edge + 0.1);
      expect(course.mapLine![i].y).toBeCloseTo(points[i].y, 6);
    }
    expect(course.mapLine![seam.index]).toEqual(points[seam.index]);
  });

  it("has no bend at the seam for the AI's speed plan, a heading for a respawn", () => {
    const line = course.racingLine;
    const [seam] = line.seams!;
    const shape = lineShape(line);
    for (let i = seam.index - 4; i <= seam.index + 2; i++) {
      // (no sharper than the track's own bend just past the wall's top, 100 px)
      expect(Math.abs(shape.bends[i])).toBeLessThan(0.012);
      expect(shape.steps[i]).toBeLessThan(6.2);
    }
    // (put back just under the wall's top: heading up the lane, west)
    const at = line.points[seam.index - 2];
    const point = respawnPoint(line, at, null);
    expect(point.index).toBe(seam.index - 2);
    // (west, a few degrees north already: the track's bend past the top; not east,
    // back at the points the seam moved)
    expect(Math.abs(point.rotation - 270)).toBeLessThan(8);
  });
});

describe("Gorge rouage's bench: seven opponents up the wall", () => {
  let racerService: RacerService;
  let drivers: Driver[];
  let course: HubRaceCourse;
  let walls: HubAntiGravity;
  let ground: BenchGround;
  let now: number;
  let carried: [Racer, HubRaceNotice][];
  let jumps: Map<Racer, number>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { playSound: () => undefined, stopSound: () => undefined },
        },
      ],
    });
    racerService = TestBed.inject(RacerService);
    const fs = await nodeFs();
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { drivers: DriverJson[] };
    drivers = data.drivers.map((driver) => Driver.fromJson(driver));
    course = decodeRace(
      JSON.parse(fs.readFileSync(BENCH, "utf8")) as HubRaceEntry
    )!;
    walls = new HubAntiGravity(new Scene(), [gorgeWall()], island, null);
    ground = new BenchGround(walls);
    now = 10_000;
    carried = [];
    jumps = new Map();
  });

  afterEach(() => {
    racerService.terrain = null;
    racerService.obstacle = null;
    racerService.course = null;
    walls.dispose();
  });

  /** The hub's side of the race (HubService.raceHost), on the bench's ground */
  function host(): HubRaceHost {
    const free = (racer: Racer) => (x: number, y: number) =>
      !racerService.blocked(racer, x, y);
    return {
      applyActions: (racer, actions) => {
        ground.level = racer.h;
        for (const action of [
          MoveAction.go_backward,
          MoveAction.go_forward,
          MoveAction.no_move,
        ]) {
          if (actions[action]) {
            racerService.move(racer, action);
          }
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
      },
      settle: (racer) => {
        ground.level = racer.h;
        walls.settle(racer, free(racer));
      },
      updateHeight: (racer) => {
        ground.level = racer.h;
        racerService.updateHeight(racer);
      },
      resetHeight: (racer, level) => {
        ground.level = level ?? island(racer.x, racer.y);
        racerService.resetHeight(racer);
      },
      seam: (racer) => {
        const jump = walls.seam(
          racer.x,
          racer.y,
          Math.sin(racer.angle) * racer.speed,
          Math.cos(racer.angle) * racer.speed,
          racer.h
        );
        if (!jump || (jump.h !== undefined && jump.h < racer.h)) {
          return false;
        }
        racer.x += jump.dx;
        racer.prevX += jump.dx;
        racer.y += jump.dy;
        racer.prevY += jump.dy;
        ground.level = jump.h ?? racer.h;
        racerService.resetHeight(racer);
        jumps.set(racer, (jumps.get(racer) ?? 0) + 1);
        return true;
      },
      cancelDrift: (racer) => racerService.cancelDrift(racer),
      push: (racer, dx, dy) => {
        ground.level = racer.h;
        racerService.push(racer, dx, dy);
      },
      setBonus: (racer, amount, duration) =>
        racerService.setBonus(racer, amount, duration),
      playerActions: () => ({}),
      heightAt: (x, y) => ground.heightAt(x, y),
      ground: () => 1,
      isWater: () => false,
      isRoad: () => true,
      carried: (racer, _now, why) => carried.push([racer, why]),
    };
  }

  /** The race: the player on the grid's last place (it stays there), 7 opponents */
  function start(): HubRace {
    racerService.terrain = ground;
    racerService.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
    const opponents = drivers
      .slice(1, 8)
      .map((driver, i) =>
        gridRacer(
          course.checkpoints,
          RULES.difficulty,
          driver,
          course.grid[i],
          course.start.direction,
          { ai: createAi(i, 7) }
        )
      );
    const player = gridRacer(
      course.checkpoints,
      RULES.difficulty,
      drivers[0],
      course.grid[7],
      course.start.direction,
      {}
    );
    const racers = [player, ...opponents];
    for (const racer of racers) {
      ground.level = island(racer.x, racer.y);
      racerService.resetHeight(racer);
    }
    const race = new HubRace(course, RULES, racers, host(), now);
    racerService.obstacle = (racer, x, y) =>
      walls.blocks(racer, x, y) || race.blocks(racer, x, y);
    return race;
  }

  /** Is the kart on the wall's sheet (under the plateau, at the terrace's height) */
  const onSheet = (racer: Racer) =>
    walls.overlay !== null &&
    !Number.isNaN(walls.overlay(racer.x, racer.y, racer.h));

  it("drive from the stone bridge up the wall onto the cornice: none stopped", () => {
    const race = start();
    const line = course.racingLine;
    const indexes = line.checkpointIndexes!;
    const [seam] = line.seams!;
    // (put on the stone bridge in two files, their next checkpoint the one ahead)
    const next = indexes.findIndex((index) => index * 6 > 760);
    race.racers.slice(1).forEach((racer, k) => {
      racer.x = racer.prevX = 19_640 + 22 * (k >> 1);
      racer.y = racer.prevY = 18_327 + (k % 2 ? 20 : -20);
      racer.checkpoint = course.checkpoints[next];
      racer.nbCheckpoint = next;
      racer.ai.lineIndex = findLineIndex(racer, line, 80);
      ground.level = LOW;
      racerService.resetHeight(racer);
    });
    const climbed = new Set<Racer>();
    let off = 0;
    let through = 0;
    for (let tick = 0; tick < 1500; tick++) {
      now += STEP;
      race.tick(now);
      for (const racer of race.racers.slice(1)) {
        if (onSheet(racer)) {
          climbed.add(racer);
          // (never through a border, never under the plateau off the lane)
          if (walls.offLane(racer.x, racer.y, racer.h)) {
            off++;
          }
        } else if (
          racer.x < 19_270 &&
          Math.abs(racer.h - LOW) < 20 &&
          !racer.airborne
        ) {
          through++;
        }
      }
    }
    expect(carried).toEqual([]);
    expect(off).toBe(0);
    expect(through).toBe(0);
    expect(climbed.size).toBe(7);
    for (const racer of race.racers.slice(1)) {
      // (each across the seam once, on the plateau, on its way north on the cornice)
      expect(jumps.get(racer)).toBe(1);
      expect(racer.h).toBeCloseTo(HIGH, 0);
      expect(racer.ai.lineIndex).toBeGreaterThan(seam.index + 20);
      expect(racer.nbCheckpoint).toBeGreaterThanOrEqual(next + 3);
    }
  });

  it("drive the whole lap: every one home, none carried back, none stuck", () => {
    const race = start();
    let ticks = 0;
    const opponents = race.racers.slice(1);
    while (ticks < 9000 && opponents.some((r) => r.finishTime === null)) {
      now += STEP;
      race.tick(now);
      ticks++;
    }
    expect(carried).toEqual([]);
    for (const racer of opponents) {
      expect(racer.finishTime).not.toBeNull();
      expect(jumps.get(racer)).toBe(1);
      expect(racer.turn).toBe(1);
    }
    // (150cc: about a minute and a half at most)
    expect(ticks).toBeLessThan(6500);
  });

  it("puts a kart back on the wall on its sheet, not on the plateau over it", () => {
    const race = start();
    const sheet = course.sheets![0];
    const racer = race.racers[1];
    const middle = (sheet.from + sheet.to) >> 1;
    const point = course.racingLine.points[middle];
    // (lost on the wall: wedged, carried back to the line's point there)
    racer.x = racer.prevX = racer.lastDryX = point.x + 30;
    racer.y = racer.prevY = racer.lastDryY = point.y;
    racer.checkpoint = course.checkpoints.find(
      (_c, k) => course.racingLine.checkpointIndexes![k] > middle
    )!;
    racer.nbCheckpoint = course.checkpoints.indexOf(racer.checkpoint);
    racer.ai.lineIndex = middle;
    ground.level = LOW;
    racerService.resetHeight(racer);
    race.startFall(racer, now);
    for (let tick = 0; tick < 200; tick++) {
      now += STEP;
      race.tick(now);
    }
    expect(racer.fallStart).toBe(-1);
    expect(Math.abs(racer.h - LOW)).toBeLessThan(1);
    expect(onSheet(racer)).toBe(true);
    expect(walls.offLane(racer.x, racer.y, racer.h)).toBe(false);
  });
});
