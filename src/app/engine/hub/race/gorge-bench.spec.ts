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
import { wrongGate } from "../../race/missed-checkpoint";
import { createAi, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { TerrainProvider } from "../../terrain/terrain-provider";
import { CARRY_RELEASE } from "../../world/magnets";
import { HubAntiGravity } from "../hub-antigravity";
import { gorgeWall, WALL, WALL_SEAM } from "../testing/gorge-wall";
import {
  FALL_DROP,
  FALL_GAP,
  HubRace,
  HubRaceHost,
  HubRaceNotice,
  OFFROAD_TICKS,
} from "./hub-race";
import {
  HubRaceCourse,
  HubRaceEntry,
  decodeRace,
  lineLevel,
  sheetLevel,
} from "./hub-race-data";

/**
 * Gorge rouage's race, « Cité rouage », as tools/hub/gorge_race.py makes it
 * (tools/hub/gorge_bench.py writes the entry of races.json beside these tests, which
 * run without the island's files): its true racing line through the wall's sheet
 * and across its top's seam, its checkpoints by level, its shortcut's planks, its
 * falls. The opponents drive it on a ground made for it (the plateau and the low
 * terrace as two flat levels, the lacets a ramp; the decks, their rails, the tunnel
 * and the island's own relief are tried in the game); the levels' rules are tried
 * with a kart moved by a script, its height given.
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
/** The shortcut's planks (tools/hub/decks.py `gorge-raccourci`): x, from y, to y, heights */
const PLANKS = {
  x: 20_392,
  from: 17_526.6,
  to: 17_673.9,
  top: 210.2,
  foot: 126,
};
/** The ground under them (the tributary's terrace) */
const TERRACE = 110;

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

/** The checkpoint of the lacets' west hairpin: one line across it and the planks */
function hairpin(course: HubRaceCourse): number {
  return course.checkpoints.findIndex(
    (c) => Math.abs(c.a.y - c.b.y) < 1 && Math.abs(c.a.x - c.b.x) > 250
  );
}

describe("Gorge rouage's race: its line through the wall, its levels", () => {
  let course: HubRaceCourse;
  let entry: HubRaceEntry;

  beforeAll(async () => {
    const fs = await nodeFs();
    entry = JSON.parse(fs.readFileSync(BENCH, "utf8")) as HubRaceEntry;
    course = decodeRace(entry)!;
  });

  it("holds together as a race's course, its seam and its sheet read", () => {
    expect(course).not.toBeNull();
    expect(course.id).toBe("gear-city");
    expect(course.name).toBe("Cité rouage");
    expect(course.music).toMatch(/\.m4a$/);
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
    // tunnel or on the wall is put on that ground; the AI karts and the missed
    // checkpoints' rule look for a kart among the points of its level)
    expect(course.heights).toHaveLength(line.points.length);
    expect(line.heights).toEqual(course.heights);
    expect(lineLevel(course, sheet.from + 5)).toBe(LOW);
    expect(lineLevel(course, seam.index + 5)).toBeCloseTo(HIGH, 0);
    expect(Math.min(...course.heights!)).toBeGreaterThan(49);
    expect(Math.max(...course.heights!)).toBeLessThan(273);
    expect(lineLevel({ sheets: course.sheets }, sheet.from)).toBe(LOW);
    expect(lineLevel({}, 3)).toBeUndefined();
    // (no checkpoint on the wall's sheet: a kart is never put back there; one just
    // before its foot, one just past its top)
    const indexes = line.checkpointIndexes!;
    expect(indexes.some((i) => i >= sheet.from - 3 && i <= sheet.to)).toBe(
      false
    );
    expect(indexes.some((i) => i < sheet.from && i > sheet.from - 12)).toBe(
      true
    );
    expect(indexes.some((i) => i >= seam.index && i < seam.index + 6)).toBe(
      true
    );
    expect(course.fallsToCheckpoint).toBe(true);
  });

  it("is a racing line, not the track's axis: shorter, inside the track", () => {
    const line = course.racingLine;
    const count = line.points.length;
    let length = 0;
    for (let i = 0; i < count; i++) {
      const next = seenFrom(line, (i + 1) % count, i);
      length += Math.hypot(
        next.x - line.points[i].x,
        next.y - line.points[i].y
      );
    }
    // (the axis: 6 530 px; the bends cut on their inside)
    expect(length).toBeLessThan(6400);
    expect(length).toBeGreaterThan(6100);
    // (never nearer than 20 px to the track's edge: the clearance, less its margin;
    // 14 px by the lacets' two openings, where it keeps to the railed side)
    expect(Math.min(...line.clearance)).toBeGreaterThanOrEqual(14);
    const open = line.clearance.filter((c) => c === 14).length;
    expect(open).toBeGreaterThan(20);
    expect(open).toBeLessThan(90);
    // (the start line, 16 px ahead of the grid's front, crossed heading west: the
    // line's first point just past it)
    const lead = course.start.x - line.points[0].x;
    expect(lead).toBeGreaterThan(16);
    expect(lead).toBeLessThan(16 + 6);

    expect(line.points[3].x).toBeLessThan(line.points[0].x);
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
    }
    expect(longest).toBeLessThan(6.3);
    expect(Math.abs(raw - (WALL_SEAM - 6))).toBeLessThan(1.5);
    // (seen from behind the seam and from past it: the same step either way)
    const before = seenFrom(line, seam.index - 1, seam.index);
    expect(
      Math.hypot(
        points[seam.index].x - before.x,
        points[seam.index].y - before.y
      )
    ).toBeLessThan(6.3);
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

  it("crosses the seam straight: no bend there for the speed plan, a heading for a respawn", () => {
    const line = course.racingLine;
    const [seam] = line.seams!;
    const shape = lineShape(line);
    for (let i = seam.index - 4; i <= seam.index + 2; i++) {
      // (no sharper than the track's own bend just past the wall's top, 100 px)
      expect(Math.abs(shape.bends[i])).toBeLessThan(0.012);
      expect(shape.steps[i]).toBeLessThan(6.3);
    }
    // (put back just under the wall's top: heading up the lane, west; not east,
    // back at the points the seam moved)
    const at = line.points[seam.index - 2];
    const point = respawnPoint(line, at, null);
    expect(point.index).toBe(seam.index - 2);
    // (a few degrees north already: past the top the line cuts the bend's inside)
    expect(Math.abs(point.rotation - 270)).toBeLessThan(15);
    // (within 3 px of the lane's axis there)
    expect(Math.abs(at.y - WALL.exit)).toBeLessThan(4);
  });

  it("has a height on every checkpoint and every item box", () => {
    const line = course.racingLine;
    const indexes = line.checkpointIndexes!;
    expect(course.checkpoints).toHaveLength(entry.levels!.length);
    course.checkpoints.forEach((checkpoint, k) => {
      expect(checkpoint.h).toBe(entry.levels![k]);
      // (the gate driven through: the same line, longer or the same, at its height)
      expect(line.sealedCheckpoints![k].h).toBe(checkpoint.h);
      // (its line's own level there)
      expect(
        Math.abs(checkpoint.h! - course.heights![indexes[k]])
      ).toBeLessThan(30);
    });
    // (the two levels, and the lacets between them)
    const levels = course.checkpoints.map((c) => c.h!);
    expect(levels.filter((h) => Math.abs(h - LOW) < 2).length).toBeGreaterThan(
      3
    );
    expect(levels.filter((h) => Math.abs(h - HIGH) < 3).length).toBeGreaterThan(
      4
    );
    expect(levels.some((h) => h > LOW + 40 && h < HIGH - 40)).toBe(true);
    // (4 rows of 4 boxes: none on the wall, each on its row's level)
    expect(course.boxes).toHaveLength(16);
    const sheet = course.sheets![0];
    for (const box of course.boxes) {
      expect(box.level).toBeDefined();
      let nearest = 0;
      let best = Infinity;
      line.points.forEach((p, i) => {
        const d = Math.hypot(p.x - box.x, p.y - box.y);
        if (d < best && Math.abs(course.heights![i] - box.level!) < 4) {
          best = d;
          nearest = i;
        }
      });
      expect(best).toBeLessThan(20);
      expect(nearest < sheet.from - 20 || nearest > sheet.to + 4).toBe(true);
    }
  });

  it("the hairpin's checkpoint is one line across the hairpin and the planks, at their height", () => {
    const k = hairpin(course);
    expect(k).toBeGreaterThan(0);
    const gate = course.checkpoints[k];
    const west = Math.min(gate.a.x, gate.b.x);
    const east = Math.max(gate.a.x, gate.b.x);
    // (the planks, 40 px wide, within it; no further east: a kart off the lacet's
    // opening beside them flies over no line)
    expect(west).toBeLessThan(20_160);
    expect(east).toBeGreaterThan(PLANKS.x + 20);
    expect(east).toBeLessThan(PLANKS.x + 30);
    expect(gate.a.y).toBeGreaterThan(PLANKS.from + 20);
    expect(gate.a.y).toBeLessThan(PLANKS.to - 60);
    // (the planks' height where it crosses them, the hairpin's roadway's: both
    // within the checkpoints' 40 px; the terrace under the planks far under)
    const share = (gate.a.y - PLANKS.from) / (PLANKS.to - PLANKS.from);
    const planks = PLANKS.top + (PLANKS.foot - PLANKS.top) * share;
    const road = course.heights![course.racingLine.checkpointIndexes![k]];
    expect(Math.abs(planks - gate.h!)).toBeLessThan(30);
    expect(Math.abs(road - gate.h!)).toBeLessThan(30);
    expect(gate.h! - TERRACE).toBeGreaterThan(55);
  });

  it("looks for a kart among the line's points of its own level", () => {
    const line = course.racingLine;
    const [seam] = line.seams!;
    const sheet = course.sheets![0];
    const racer = new Racer({ rotation: 270 });
    // (on the wall's sheet near its top, 38 px north of the lane's axis: the
    // plateau's stretch, past the seam, lies right over it on the map)
    const on = sheet.to - 14;
    racer.x = line.points[on].x;
    racer.y = line.points[on].y - 38;
    racer.h = LOW;
    const found = findLineIndex(racer, line, on);
    expect(found).toBeLessThan(seam.index);
    expect(Math.abs(found - on)).toBeLessThan(8);
    // (the same place on the plateau, the kart there: the plateau's points)
    racer.h = HIGH;
    const over = findLineIndex(racer, line, seam.index + 2);
    expect(over).toBeGreaterThanOrEqual(seam.index);
    // (lost on the plateau far from the line: found again on the plateau, never on
    // the sheet under it)
    racer.x = line.points[on].x - 20;
    racer.y = line.points[on].y + 150;
    const lost = findLineIndex(racer, line, seam.index + 2);
    expect(lost < sheet.from || lost > sheet.to).toBe(true);
    // (fallen under the lacets: no point of its level, its index kept)
    const k = hairpin(course);
    const lacet = line.checkpointIndexes![k] - 30;
    racer.x = line.points[lacet].x;
    racer.y = line.points[lacet].y + 80;
    racer.h = TERRACE;
    expect(Math.abs(course.heights![lacet] - TERRACE)).toBeGreaterThan(60);
    const under = findLineIndex(racer, line, lacet);
    expect(
      Math.abs(course.heights![under] - TERRACE) <= 40 || under === lacet
    ).toBe(true);
  });
});

describe("Gorge rouage's race: seven opponents round the lap", () => {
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
  function start(difficulty = RULES.difficulty): HubRace {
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
          difficulty,
          driver,
          course.grid[i],
          course.start.direction,
          { ai: createAi(i, 7) }
        )
      );
    const player = gridRacer(
      course.checkpoints,
      difficulty,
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
    const race = new HubRace(
      course,
      { ...RULES, difficulty },
      racers,
      host(),
      now
    );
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
    // (put on the stone bridge in two files, their next checkpoint the bridge's)
    const next = indexes.findIndex((index) => line.points[index].x < 19_600);
    expect(next).toBe(0);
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
      // (each across the seam once, on the plateau, on its way north on the cornice:
      // the bridge's, the foot's and the top's checkpoints validated, each at its
      // own level)
      expect(jumps.get(racer)).toBe(1);
      expect(racer.h).toBeCloseTo(HIGH, 0);
      expect(racer.ai.lineIndex).toBeGreaterThan(seam.index + 20);
      expect(racer.nbCheckpoint).toBeGreaterThanOrEqual(next + 3);
    }
  });

  for (const [name, difficulty, most] of [
    ["50cc", Difficulty.cc50, 9000],
    ["100cc", Difficulty.cc100, 7500],
    ["150cc", Difficulty.cc150, 6500],
    ["200cc", Difficulty.cc200, 4500],
  ] as const) {
    it(`drive the whole lap at ${name}: every one home, none carried back, none stuck`, () => {
      const race = start(difficulty);
      let ticks = 0;
      const opponents = race.racers.slice(1);
      while (ticks < 11_000 && opponents.some((r) => r.finishTime === null)) {
        now += STEP;
        race.tick(now);
        ticks++;
      }
      expect(carried).toEqual([]);
      for (const racer of opponents) {
        // (the first ones home are up the wall again before the last one is)
        expect(racer.finishTime).not.toBeNull();
        expect(jumps.get(racer)).toBeGreaterThanOrEqual(1);
        expect(jumps.get(racer)).toBeLessThanOrEqual(racer.turn + 1);
        expect(racer.turn).toBeGreaterThanOrEqual(1);
      }
      expect(ticks).toBeLessThan(most);
    });
  }

  it("carries a kart lost on the wall back to the checkpoint at its foot, off the sheet", () => {
    const race = start();
    const sheet = course.sheets![0];
    const indexes = course.racingLine.checkpointIndexes!;
    const racer = race.racers[1];
    const middle = (sheet.from + sheet.to) >> 1;
    const point = course.racingLine.points[middle];
    // (lost on the wall: fallen, put back; the magnet carries on the map, under
    // the plateau there: never to a point of the sheet)
    racer.x = racer.prevX = racer.lastDryX = point.x + 30;
    racer.y = racer.prevY = racer.lastDryY = point.y;
    const next = indexes.findIndex((index) => index > middle);
    racer.checkpoint = course.checkpoints[next];
    racer.nbCheckpoint = next;
    racer.ai.lineIndex = middle;
    ground.level = LOW;
    racerService.resetHeight(racer);
    expect(onSheet(racer)).toBe(true);
    race.startFall(racer, now);
    for (let tick = 0; tick < 60; tick++) {
      now += STEP;
      race.tick(now);
    }
    const foot = indexes[next - 1];
    expect(foot).toBeLessThan(sheet.from);
    expect(racer.ai.lineIndex).toBeGreaterThanOrEqual(foot);
    expect(racer.ai.lineIndex).toBeLessThan(sheet.from + 6);
    expect(Math.abs(racer.h - LOW)).toBeLessThan(1);
    expect(racer.x).toBeGreaterThan(WALL.edge);
  });
});

describe("Gorge rouage's race: the levels' rules, a kart moved by a script", () => {
  let racerService: RacerService;
  let drivers: Driver[];
  let course: HubRaceCourse;
  let now: number;
  let carried: HubRaceNotice[];
  /** The kart's steps to come: x, y, its ground's height, on the road or not */
  let script: [number, number, number, boolean][];
  let road: boolean;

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
    now = 10_000;
    carried = [];
    script = [];
    road = true;
    racerService.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
  });

  afterEach(() => {
    racerService.course = null;
  });

  /** The hub's side, for one kart moved by `script` (a step a tick) */
  function host(): HubRaceHost {
    return {
      applyActions: (racer) => {
        const step = script.shift();
        if (!step) {
          return;
        }
        const [x, y, h, on] = step;
        // (as RacerService.moveComputing: the checkpoints first, then the move)
        racerService.manageCheckpoints(racer, x, y);
        racer.x = x;
        racer.y = y;
        racer.prevH = racer.h;
        racer.h = h;
        road = on;
      },
      updateHeight: () => undefined,
      resetHeight: (racer, level) => {
        // (put back on the line: the script is over)
        script = [];
        road = true;
        racer.h = racer.prevH = level ?? Number.NaN;
      },
      cancelDrift: () => undefined,
      push: () => undefined,
      playerActions: () => ({}),
      heightAt: () => 0,
      ground: () => 1,
      isWater: () => false,
      isRoad: () => road,
      carried: (_racer, _now, why) => carried.push(why),
    };
  }

  /** A straight run from the kart's last step to (x, y, h), `speed` px a tick */
  function run(
    from: [number, number, number],
    to: [number, number, number],
    on = true,
    speed = 3
  ): [number, number, number] {
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / speed)
    );
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      script.push([
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
        on,
      ]);
    }
    return to;
  }

  /** The line's points `from`..`to` driven, each at its height */
  function along(from: number, to: number) {
    const points = course.racingLine.points;
    for (let i = from; i <= to; i++) {
      script.push([points[i].x, points[i].y, course.heights![i], true]);
      // (6 px apart: a step between two)
      if (i < to) {
        script.push([
          (points[i].x + points[i + 1].x) / 2,
          (points[i].y + points[i + 1].y) / 2,
          (course.heights![i] + course.heights![i + 1]) / 2,
          true,
        ]);
      }
    }
  }

  /** The race of one kart, on the line's point `index`, its next checkpoint `next` */
  function start(index: number, next: number): { race: HubRace; racer: Racer } {
    const point = course.racingLine.points[index];
    const racer = gridRacer(
      course.checkpoints,
      RULES.difficulty,
      drivers[0],
      point,
      270,
      {}
    );
    racer.h = racer.prevH = course.heights![index];
    racer.checkpoint = course.checkpoints[next];
    racer.nbCheckpoint = next;
    racer.fallStart = -1;
    const race = new HubRace(
      course,
      { ...RULES, opponents: 0 },
      [racer],
      host(),
      now
    );
    return { race, racer };
  }

  function ticks(race: HubRace, count: number) {
    for (let k = 0; k < count; k++) {
      now += STEP;
      race.tick(now);
    }
  }

  /** The line's point of the upper lacet by the planks' head (the opening) */
  function opening(): number {
    const k = hairpin(course);
    const indexes = course.racingLine.checkpointIndexes!;
    let best = indexes[k - 1];
    let dist = Infinity;
    for (let i = indexes[k - 1]; i < indexes[k]; i++) {
      const p = course.racingLine.points[i];
      const d = Math.hypot(p.x - (PLANKS.x + 40), p.y - (PLANKS.from - 60));
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
    return best;
  }

  it("a line is driven through by a kart of its level only", () => {
    const k = hairpin(course);
    const lower = course.checkpoints[k + 1];
    const mid = {
      x: (lower.a.x + lower.b.x) / 2,
      y: (lower.a.y + lower.b.y) / 2,
    };
    const racer = new Racer({ rotation: 90 });
    racer.x = mid.x - 6;
    racer.y = mid.y;
    racer.checkpoint = lower;
    racer.nbCheckpoint = k + 1;
    // (on the gorge's floor, under the lower lacet: nothing validated)
    racer.h = LOW;
    racerService.manageCheckpoints(racer, mid.x + 6, mid.y);
    expect(racer.checkpoint).toBe(lower);
    expect(racer.nbCheckpoint).toBe(k + 1);
    // (nor a line of another checkpoint driven through: nothing missed down there)
    expect(
      wrongGate(
        course.checkpoints,
        k + 3,
        mid.x - 6,
        mid.y,
        mid.x + 6,
        mid.y,
        LOW
      )
    ).toBe(-1);
    // (on the lacet: validated; as a wrong line, told)
    expect(
      wrongGate(
        course.checkpoints,
        k + 3,
        mid.x - 6,
        mid.y,
        mid.x + 6,
        mid.y,
        lower.h
      )
    ).toBe(k + 1);
    racer.h = lower.h!;
    racerService.manageCheckpoints(racer, mid.x + 6, mid.y);
    expect(racer.checkpoint).toBe(course.checkpoints[k + 2]);
    // (a map without heights, a kart's NaN: every line, as before)
    racer.h = Number.NaN;
    racer.checkpoint = lower;
    racer.nbCheckpoint = k + 1;
    racerService.manageCheckpoints(racer, mid.x + 6, mid.y);
    expect(racer.checkpoint).toBe(course.checkpoints[k + 2]);
  });

  it("the shortcut is a valid way: down the planks, the hairpin's checkpoint, then the lower lacet's", () => {
    const k = hairpin(course);
    const line = course.racingLine;
    const indexes = line.checkpointIndexes!;
    const from = opening();
    const { race, racer } = start(from, k);
    const p0 = line.points[from];
    let at: [number, number, number] = [p0.x, p0.y, course.heights![from]];
    at = run(at, [PLANKS.x, PLANKS.from, PLANKS.top]);
    at = run(at, [PLANKS.x, PLANKS.to, PLANKS.foot]);
    // (onto the lower lacet, then along the line through its checkpoint)
    let landing = indexes[k];
    let dist = Infinity;
    for (let i = indexes[k]; i < indexes[k + 1]; i++) {
      const d = Math.hypot(
        line.points[i].x - (PLANKS.x + 30),
        line.points[i].y - (PLANKS.to + 50)
      );
      if (d < dist) {
        dist = d;
        landing = i;
      }
    }
    const land = line.points[landing];
    run(at, [land.x, land.y, course.heights![landing]]);
    along(landing, indexes[k + 1] + 14);
    const steps = script.length;
    ticks(race, steps + 5);
    expect(carried).toEqual([]);
    expect(racer.checkpoint).toBe(course.checkpoints[k + 2]);
    expect(racer.nbCheckpoint).toBe(k + 2);
    // (and it is one: the hairpin's way round is more than twice as long)
    expect((landing - from) * 6).toBeGreaterThan(
      2 * (PLANKS.to - PLANKS.from + 130)
    );
  });

  it("a fall from the upper lacet's opening: nothing validated from under, carried back to the checkpoint before", () => {
    const k = hairpin(course);
    const line = course.racingLine;
    const indexes = line.checkpointIndexes!;
    const from = opening();
    const { race, racer } = start(from, k);
    const p0 = line.points[from];
    let at: [number, number, number] = [p0.x, p0.y, course.heights![from]];
    // (off the opening beside the planks, down onto the terrace; then under the
    // planks across the hairpin's checkpoint's line, and on south)
    const gate = course.checkpoints[k];
    at = run(at, [PLANKS.x + 50, PLANKS.from - 4, PLANKS.top]);
    at = run(at, [PLANKS.x + 50, PLANKS.from + 16, TERRACE], false);
    at = run(at, [PLANKS.x, gate.a.y - 8, TERRACE], false);
    run(at, [PLANKS.x, gate.a.y + 40, TERRACE], false);
    const falling = script.length;
    ticks(race, falling);
    expect(racer.checkpoint).toBe(gate);
    // (down off the road, FALL_GAP px under the lacet: fallen, the magnet at once,
    // not after OFFROAD_TICKS; back at the last checkpoint validated, the lacets'
    // first bend, not on the line's nearest point over it)
    expect(TERRACE).toBeLessThan(course.heights![from] - FALL_GAP);
    expect(carried).toEqual(["fall"]);
    ticks(race, Math.ceil(CARRY_RELEASE / STEP) + 2);
    const back = indexes[k - 1] + 2;
    expect(racer.x).toBeCloseTo(line.points[back].x, 3);
    expect(racer.y).toBeCloseTo(line.points[back].y, 3);
    expect(racer.h).toBe(course.heights![back]);
    expect(racer.checkpoint).toBe(gate);
    // (the way lost: from that checkpoint to the opening again)
    expect((from - back) * 6).toBeGreaterThan(150);
  });

  it("a fall from the planks, their checkpoint validated: back on the hairpin, not on the lower lacet", () => {
    const k = hairpin(course);
    const line = course.racingLine;
    const indexes = line.checkpointIndexes!;
    const from = opening();
    const { race, racer } = start(from, k);
    const gate = course.checkpoints[k];
    const p0 = line.points[from];
    let at: [number, number, number] = [p0.x, p0.y, course.heights![from]];
    at = run(at, [PLANKS.x, PLANKS.from, PLANKS.top]);
    const share = (gate.a.y + 30 - PLANKS.from) / (PLANKS.to - PLANKS.from);
    at = run(at, [
      PLANKS.x,
      gate.a.y + 30,
      PLANKS.top + (PLANKS.foot - PLANKS.top) * share,
    ]);
    // (off their side, into the water under them)
    run(at, [PLANKS.x + 40, gate.a.y + 50, TERRACE], false);
    ticks(race, script.length);
    expect(racer.checkpoint).toBe(course.checkpoints[k + 1]);
    race.startFall(racer, now);
    ticks(race, 60);
    // (the lower lacet's point right beside it is the line's nearest, 16 px over
    // the water: fallen, so back to the hairpin's checkpoint)
    expect(Math.abs(TERRACE - PLANKS.foot)).toBeGreaterThan(FALL_DROP);
    const back = indexes[k] + 2;
    expect(racer.x).toBeCloseTo(line.points[back].x, 3);
    expect(racer.y).toBeCloseTo(line.points[back].y, 3);
    expect(racer.h).toBe(course.heights![back]);
    expect(racer.x).toBeLessThan(PLANKS.x - 150);
  });

  it("off the road on the line's own level (the plateau's grass): put back on the nearest point, as elsewhere", () => {
    const line = course.racingLine;
    const indexes = line.checkpointIndexes!;
    const [seam] = line.seams!;
    // (the cornice: from its first checkpoint past the wall's top, 40 points on)
    const top = indexes.findIndex((index) => index >= seam.index);
    const from = indexes[top + 1] + 4;
    const { race, racer } = start(from, top + 2);
    const p0 = line.points[from];
    const end = line.points[from + 40];
    run([p0.x, p0.y, course.heights![from]], [end.x - 70, end.y, HIGH], false);
    ticks(race, script.length + OFFROAD_TICKS);
    expect(carried).toEqual(["offroad"]);
    ticks(race, Math.ceil(CARRY_RELEASE / STEP) + 2);
    const nearest = findLineIndex(racer, line, from + 40);
    expect(Math.abs(nearest - (from + 40))).toBeLessThan(6);
    expect(
      Math.hypot(
        racer.x - line.points[nearest].x,
        racer.y - line.points[nearest].y
      )
    ).toBeLessThan(1);
  });
});
