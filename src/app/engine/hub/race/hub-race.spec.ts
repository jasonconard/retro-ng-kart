import { TestBed } from "@angular/core/testing";
import { Actions } from "../../ai/ai-driver";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { createAi, gridPlaces, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { TerrainProvider } from "../../terrain/terrain-provider";
import { CARRY_RELEASE } from "../../world/magnets";
import {
  COUNTDOWN_DURATION,
  HubRace,
  HubRaceHost,
  HubRaceNotice,
  OFFROAD_TICKS,
  wrongGate,
} from "./hub-race";
import {
  HubRaceCourse,
  HubRacesFile,
  crosses,
  decodeRace,
  insidePolygon,
} from "./hub-race-data";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
  existsSync(path: string): boolean;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const STEP = 1000 / 60;
const RACES_FILE = "src/assets/hub/island1/races.json";

/**
 * A ring circuit on flat ground, as races.json gives one: its road between the radii
 * 150 and 250 round (500, 500), driven clockwise on the map (its y down) from its
 * finish line at the east; 8 checkpoints, a racing line every 5 px on the radius 200,
 * a dome at the radius 330
 */
const CENTRE = 500;
const RADIUS = 200;
const HALF = 50;
const DOME = 330;
function ringCourse(): HubRaceCourse {
  const at = (angle: number, radius: number) => ({
    x: CENTRE + Math.cos(angle) * radius,
    y: CENTRE + Math.sin(angle) * radius,
  });
  const count = Math.round((2 * Math.PI * RADIUS) / 5);
  const points = Array.from({ length: count }, (_, i) =>
    at((i / count) * 2 * Math.PI, RADIUS)
  );
  // (checkpoint k at the angle (k + 1) / 8 of a turn: the last one at 0, the finish;
  // each half a step of the line before its point of the line)
  const gates = Array.from({ length: 8 }, (_, k) => {
    const angle = (((k + 1) % 8) / 8) * 2 * Math.PI - Math.PI / count;
    return { a: at(angle, RADIUS - HALF), b: at(angle, RADIUS + HALF) };
  });
  const indexes = gates.map((_, k) => Math.round((((k + 1) % 8) / 8) * count));
  const start = { ...at(-0.25, RADIUS), direction: 0 };
  return {
    id: "ring",
    name: "Ring",
    start,
    grid: gridPlaces(start, 8),
    checkpoints: gates,
    racingLine: {
      points,
      clearance: points.map(() => HALF),
      checkpointIndexes: indexes,
      sealedCheckpoints: gates,
    },
    dome: Array.from({ length: 24 }, (_, i) =>
      at((i / 24) * 2 * Math.PI, DOME)
    ),
    box: [CENTRE - DOME, CENTRE - DOME, CENTRE + DOME, CENTRE + DOME],
  };
}

const onRing = (x: number, y: number) =>
  Math.abs(Math.hypot(x - CENTRE, y - CENTRE) - RADIUS) <= HALF;

/** Flat ground, everything drivable (the island has no wall round a laid track) */
const FLAT: TerrainProvider = {
  ground: () => 1,
  isWater: () => false,
  heightAt: () => 0,
};

const RULES: Rules = {
  mode: GameMode.race,
  laps: 2,
  difficulty: Difficulty.cc100,
  opponents: 3,
  countdown: true,
};

describe("wrongGate", () => {
  const course = ringCourse();
  const gates = course.checkpoints;
  const through = (k: number): [number, number, number, number] => {
    const { a, b } = gates[k];
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    // (across the line, the lap's way: clockwise on the map)
    const tx = -(my - CENTRE) / RADIUS;
    const ty = (mx - CENTRE) / RADIUS;
    return [mx - tx * 2, my - ty * 2, mx + tx * 2, my + ty * 2];
  };

  it("lets the next checkpoint and the last one validated through", () => {
    expect(wrongGate(gates, 3, ...through(3))).toBe(-1);
    expect(wrongGate(gates, 3, ...through(2))).toBe(-1);
    // (before the start: the finish line next, the one before it behind the grid)
    expect(wrongGate(gates, 7, ...through(7))).toBe(-1);
    expect(wrongGate(gates, 7, ...through(6))).toBe(-1);
  });

  it("finds the line of another checkpoint driven through", () => {
    // (the track cut across: checkpoint 3 skipped)
    expect(wrongGate(gates, 3, ...through(4))).toBe(4);
    expect(wrongGate(gates, 3, ...through(6))).toBe(6);
    // (the wrong way: past the last one validated)
    expect(wrongGate(gates, 3, ...through(1))).toBe(1);
  });

  it("ignores a kart standing still or driving between the lines", () => {
    const [x, y] = through(4);
    expect(wrongGate(gates, 3, x, y, x, y)).toBe(-1);
    expect(wrongGate(gates, 3, 500, 500, 510, 505)).toBe(-1);
  });
});

describe("HubRace", () => {
  let racerService: RacerService;
  let drivers: Driver[];
  let now: number;
  let input: Actions;
  let carried: [Racer, HubRaceNotice][];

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
    now = 10_000;
    input = {};
    carried = [];
  });

  afterEach(() => {
    racerService.terrain = null;
    racerService.obstacle = null;
    racerService.course = null;
  });

  /** The hub's side of a race: the races' physics on a terrain (HubService.raceHost) */
  function host(terrain: TerrainProvider, road = onRing): HubRaceHost {
    return {
      applyActions: (racer, actions) => {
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
      updateHeight: (racer) => racerService.updateHeight(racer),
      resetHeight: (racer) => racerService.resetHeight(racer),
      cancelDrift: (racer) => racerService.cancelDrift(racer),
      push: (racer, dx, dy) => racerService.push(racer, dx, dy),
      playerActions: () => input,
      heightAt: (x, y) => terrain.heightAt(x, y),
      ground: (x, y) => terrain.ground(x, y),
      isWater: (x, y) => terrain.isWater(x, y),
      isRoad: road,
      carried: (racer, _now, why) => carried.push([racer, why]),
    };
  }

  /** A race on `course`: the player on the grid's last place, as HubService.startRace */
  function start(
    course: HubRaceCourse,
    rules = RULES,
    terrain = FLAT,
    road = onRing
  ): HubRace {
    racerService.terrain = terrain;
    racerService.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
    const opponents = drivers
      .slice(4, 4 + rules.opponents)
      .map((driver, i) =>
        gridRacer(
          course.checkpoints,
          rules.difficulty,
          driver,
          course.grid[i],
          course.start.direction,
          { ai: createAi(i, rules.opponents) }
        )
      );
    const player = gridRacer(
      course.checkpoints,
      rules.difficulty,
      drivers[0],
      course.grid[opponents.length],
      course.start.direction,
      {}
    );
    const race = new HubRace(
      course,
      rules,
      [player, ...opponents],
      host(terrain, road),
      now
    );
    racerService.obstacle = (racer, x, y) => race.blocks(racer, x, y);
    for (const racer of race.racers) {
      racerService.resetHeight(racer);
    }
    return race;
  }

  const run = (race: HubRace, ticks: number, until?: () => boolean) => {
    for (let i = 0; i < ticks && !until?.(); i++) {
      now += STEP;
      race.tick(now);
    }
  };

  /** The player's keys: flat out round the ring, turned to the line's point ahead */
  const steer = (race: HubRace) => {
    const points = race.course.racingLine.points;
    const player = race.player;
    let best = 0;
    let bestDist = Infinity;
    points.forEach((p, i) => {
      const dist = Math.hypot(p.x - player.x, p.y - player.y);
      if (dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    });
    const to = points[(best + 8) % points.length];
    const want = (Math.atan2(to.x - player.x, to.y - player.y) * 180) / Math.PI;
    const diff = ((((want - player.rotation) % 360) + 540) % 360) - 180;
    let turn = MoveAction.no_turn;
    if (diff > 2) {
      turn = MoveAction.turn_left;
    } else if (diff < -2) {
      turn = MoveAction.turn_right;
    }
    input = { [MoveAction.go_forward]: true, [turn]: true };
  };

  /** The player driven round the ring for `ticks` at most, until `until` */
  const drive = (race: HubRace, ticks: number, until: () => boolean) => {
    for (let i = 0; i < ticks && !until(); i++) {
      steer(race);
      now += STEP;
      race.tick(now);
    }
  };

  /** The player put on the racing line at `index`, heading along it */
  const place = (race: HubRace, index: number) => {
    const points = race.course.racingLine.points;
    const point = points[index % points.length];
    const ahead = points[(index + 4) % points.length];
    const player = race.player;
    player.x = player.prevX = point.x;
    player.y = player.prevY = point.y;
    player.rotation =
      ((Math.atan2(ahead.x - point.x, ahead.y - point.y) * 180) / Math.PI +
        360) %
      360;
    player.heading = player.rotation;
    player.speed = 0;
    player.accelerationLevel = 0;
  };

  it("keeps the karts on the grid until the countdown is over", () => {
    const race = start(ringCourse());
    const before = race.racers.map((racer) => [racer.x, racer.y]);
    expect(race.hud(now).countdown).toBe(3);
    run(race, Math.floor((COUNTDOWN_DURATION - 100) / STEP));
    expect(race.racers.map((racer) => [racer.x, racer.y])).toEqual(before);
    expect(race.hud(now).countdown).toBe(1);
    run(race, 30);
    expect(race.hud(now).countdown).toBe(0);
    expect(race.racers.some((racer) => racer.speed > 0)).toBe(true);
  });

  it("the AIs race their laps along the line, none carried back", () => {
    const race = start(ringCourse(), { ...RULES, laps: 2 });
    const ais = race.racers.filter((racer) => racer.ai);
    run(race, 60 * 240, () => ais.every((racer) => racer.finishTime !== null));
    for (const racer of ais) {
      expect(racer.turn).toBeGreaterThanOrEqual(2);
      expect(racer.finishTime).not.toBeNull();
    }
    expect(carried.filter(([racer]) => racer.ai)).toEqual([]);
    // (the player never left the grid: last)
    expect(race.hud(now).position).toBe(race.racers.length);
    expect(race.result).toBeNull();
  });

  it("counts the player's laps and ends its race", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 0, laps: 1 });
    run(race, COUNTDOWN_DURATION / STEP + 2);
    const points = race.course.racingLine.points;
    const count = points.length;
    const player = race.player;
    // (taken along the line by hand: a step of it every tick, through every line)
    let index = race.course.racingLine.checkpointIndexes[6] + 8;
    place(race, index);
    for (let k = 0; k <= count + 30 && !race.result; k++) {
      const next = points[(index + 1) % count];
      racerService.manageCheckpoints(player, next.x, next.y);
      index++;
      place(race, index);
      now += STEP;
      race.tick(now);
    }
    expect(carried).toEqual([]);
    expect(player.turn).toBe(1);
    expect(race.result).not.toBeNull();
    expect(race.result.position).toBe(1);
    expect(race.result.lapTimes.length).toBe(1);
    expect(race.hud(now).finished).toBe(true);
  });

  it("a checkpoint missed: carried back to the last one validated", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 0 });
    run(race, COUNTDOWN_DURATION / STEP + 2);
    const line = race.course.racingLine;
    const indexes = line.checkpointIndexes;
    const player = race.player;
    // Its checkpoints 7 (the finish), 0 and 1 validated: the next one is 2
    player.nbCheckpoint = 2;
    player.checkpoint = race.course.checkpoints[2];
    // ...then the track cut across: put down just before checkpoint 4's line
    place(race, indexes[4] - 3);
    input = { [MoveAction.go_forward]: true, [MoveAction.no_turn]: true };
    run(race, 240, () => carried.length > 0);
    expect(carried).toEqual([[player, "missed"]]);
    expect(race.carrying(player)).toBe(true);
    expect(race.hud(now).notice).toBe("missed");
    // (its lap not counted on: still the same checkpoint to drive through)
    expect(player.nbCheckpoint).toBe(2);
    run(race, CARRY_RELEASE / STEP + 2);
    expect(race.carrying(player)).toBe(false);
    // Put down just past checkpoint 1 (the last one validated), before checkpoint 2
    const validated = line.points[indexes[1]];
    expect(
      Math.hypot(player.x - validated.x, player.y - validated.y)
    ).toBeLessThan(40);
    expect(player.checkpoint).toBe(race.course.checkpoints[2]);
    // ...heading the lap's way: it drives through checkpoint 2 next
    carried = [];
    drive(race, 900, () => player.nbCheckpoint > 2);
    expect(player.nbCheckpoint).toBe(3);
    expect(carried).toEqual([]);
  });

  it("round a checkpoint's end and on along the road: missed too", () => {
    const course = ringCourse();
    // (short lines: the island's ground lets a kart round their ends)
    const narrow = course.checkpoints.map(({ a, b }) => ({
      a: { x: a.x + (b.x - a.x) * 0.3, y: a.y + (b.y - a.y) * 0.3 },
      b: { x: a.x + (b.x - a.x) * 0.4, y: a.y + (b.y - a.y) * 0.4 },
    }));
    course.racingLine.sealedCheckpoints = narrow;
    const race = start(course, { ...RULES, opponents: 0 });
    run(race, COUNTDOWN_DURATION / STEP + 2);
    const indexes = course.racingLine.checkpointIndexes;
    const player = race.player;
    player.nbCheckpoint = 2;
    player.checkpoint = course.checkpoints[2];
    // (on the line itself: past its short lines' ends, none driven through)
    place(race, indexes[1] + 6);
    drive(race, 60 * 30, () => carried.length > 0);
    expect(carried).toEqual([[player, "missed"]]);
    expect(player.nbCheckpoint).toBe(2);
  });

  it("off the road too long: carried back, as a kart off the track", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 0 });
    run(race, COUNTDOWN_DURATION / STEP + 2);
    const player = race.player;
    // (in the middle of the ring: off its road, no line driven through)
    player.x = player.prevX = CENTRE + 20;
    player.y = player.prevY = CENTRE - 60;
    run(race, OFFROAD_TICKS - 5);
    expect(carried).toEqual([]);
    run(race, 10);
    expect(carried).toEqual([[player, "offroad"]]);
    run(race, CARRY_RELEASE / STEP + 2);
    expect(onRing(player.x, player.y)).toBe(true);
    // (before its next checkpoint: the finish line still to drive through)
    expect(player.nbCheckpoint).toBe(-1);
  });

  it("the dome: nobody drives out, a kart outside is carried back", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 0 });
    const player = race.player;
    expect(race.blocks(player, CENTRE + DOME + 10, CENTRE)).toBe(true);
    expect(race.blocks(player, CENTRE + DOME - 20, CENTRE)).toBe(false);
    run(race, COUNTDOWN_DURATION / STEP + 2);
    // Driven straight at the wall, flat out: stopped by it
    player.x = player.prevX = CENTRE + DOME - 40;
    player.y = player.prevY = CENTRE;
    player.rotation = player.heading = 90;
    input = { [MoveAction.go_forward]: true, [MoveAction.no_turn]: true };
    let reached = 0;
    for (let i = 0; i < 150; i++) {
      run(race, 1);
      expect(race.outside(player.x, player.y)).toBe(false);
      reached = Math.max(reached, player.x);
    }
    // (right up to the wall, never through it)
    expect(reached).toBeGreaterThan(CENTRE + DOME - 6);
    expect(carried).toEqual([]);
    // Thrown out all the same (a blast): carried back in
    carried = [];
    player.x = player.prevX = CENTRE + DOME + 60;
    run(race, 2);
    expect(carried).toEqual([[player, "dome"]]);
    run(race, CARRY_RELEASE / STEP + 2);
    expect(race.outside(player.x, player.y)).toBe(false);
    expect(onRing(player.x, player.y)).toBe(true);
  });

  it("fallen in the water: put back on the line before its next checkpoint", () => {
    const pond = (x: number, y: number) =>
      Math.hypot(x - CENTRE, y - CENTRE) < 60;
    const terrain: TerrainProvider = { ...FLAT, isWater: pond };
    const race = start(ringCourse(), { ...RULES, opponents: 0 }, terrain);
    run(race, COUNTDOWN_DURATION / STEP + 2);
    const player = race.player;
    player.lastDryX = CENTRE + 150;
    player.lastDryY = CENTRE - 30;
    player.x = player.prevX = CENTRE + 10;
    player.y = player.prevY = CENTRE;
    run(race, 2);
    expect(player.fallStart).toBeGreaterThan(0);
    run(race, 60 * 3);
    expect(player.fallStart).toBe(-1);
    expect(onRing(player.x, player.y)).toBe(true);
    expect(carried).toEqual([]);
  });

  it("a pause: its clocks wait", () => {
    const race = start(ringCourse());
    const startTime = race.startTime;
    race.shift(now, 5000);
    expect(race.startTime).toBe(startTime + 5000);
    now += 5000;
    expect(race.hud(now).countdown).toBe(3);
  });

  it("races.json: the circuits raced on the island hold together", async () => {
    const fs = await nodeFs();
    // (the island's export writes it: tools/hub/circuit_races.py; not there on a
    // checkout without the island's race data, nothing to check then)
    if (!fs.existsSync(RACES_FILE)) {
      return;
    }
    const file = JSON.parse(
      fs.readFileSync(RACES_FILE, "utf8")
    ) as HubRacesFile;
    expect(file.circuits.length).toBeGreaterThan(0);
    for (const entry of file.circuits) {
      const course = decodeRace(entry);
      expect(course).not.toBeNull();
      const { points, checkpointIndexes, sealedCheckpoints } =
        course.racingLine;
      const count = points.length;
      // Every line driven through by the racing line, at its index, in lap order
      sealedCheckpoints.forEach((gate, k) => {
        const index = checkpointIndexes[k];
        const from = points[(index - 1 + count) % count];
        const to = points[index];
        expect(crosses(from.x, from.y, to.x, to.y, gate.a, gate.b)).toBe(true);
      });
      // The dome holds the line and the grid
      for (const point of [...points, ...course.grid, course.start]) {
        expect(insidePolygon(course.dome, point.x, point.y)).toBe(true);
      }
      // The grid as the races lay it (the pole first), before the finish line
      const grid = gridPlaces(course.start, course.grid.length);
      course.grid.forEach((place, i) => {
        expect(
          Math.hypot(place.x - grid[i].x, place.y - grid[i].y)
        ).toBeLessThan(0.2);
      });
      // 8 karts race 2 laps of it on flat ground: none misses a checkpoint
      const road = (x: number, y: number) =>
        points.some((p) => Math.hypot(p.x - x, p.y - y) < 40);
      const race = start(
        course,
        { ...RULES, opponents: 7, laps: 2 },
        FLAT,
        road
      );
      const ais = race.racers.filter((racer) => racer.ai);
      run(race, 60 * 400, () =>
        ais.every((racer) => racer.finishTime !== null)
      );
      for (const racer of ais) {
        expect(racer.turn).toBeGreaterThanOrEqual(2);
      }
      expect(carried.filter(([, why]) => why === "missed")).toEqual([]);
    }
  });
});
