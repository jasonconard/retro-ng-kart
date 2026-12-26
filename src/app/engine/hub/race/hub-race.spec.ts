import { TestBed } from "@angular/core/testing";
import { Actions } from "../../ai/ai-driver";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import {
  DRIFT_TURBOS,
  MoveAction,
  Racer,
  RotateDirection,
} from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { bumpKarts } from "../../race/kart-bumps";
import { createAi, gridPlaces, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { TerrainProvider } from "../../terrain/terrain-provider";
import { CARRY_RELEASE } from "../../world/magnets";
import { PowerHost, Powers } from "../../world/powers";
import { DRAFT_BOOST, DRAFT_TICKS } from "../../race/slipstream";
import { SHADE_PACE, SPLASH_BOOST, STAR_PACE } from "../../race/talents";
import { Scene } from "three";
import { HubFeatures, HubFeaturesHost } from "../hub-features";
import {
  COUNTDOWN_DURATION,
  HubRace,
  HubRaceHost,
  HubRaceNotice,
  LEVELS_APART,
  OFFROAD_TICKS,
  wrongGate,
} from "./hub-race";
import { HubOnlineRace, OnlineParty } from "./hub-online-race";
import { KartBuffer } from "../../multi/kart-buffer";
import {
  KartLook,
  RaceProgress,
  ResumeMessage,
  decode,
  encode,
  packKart,
} from "../../multi/multi-protocol";
import { RemotePlayer } from "../../multi/multi-session";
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
    // (a row of boxes across the line, a third of the lap on)
    boxes: [-12, -4, 4, 12].map((offset) => at(2.1, RADIUS + offset)),
    music: "assets/m4a/ring.m4a",
    musicVolume: 0.4,
    dome: Array.from({ length: 24 }, (_, i) =>
      at((i / 24) * 2 * Math.PI, DOME)
    ),
    box: [CENTRE - DOME, CENTRE - DOME, CENTRE + DOME, CENTRE + DOME],
    over: [],
  };
}

/**
 * A figure of eight on flat ground, as Valhalla's lap on the island: from its finish
 * line at (250, 500) east through the crossing at (500, 500) (the high pass), three
 * quarters of a circle round by the north-east, south through the crossing again (the
 * low pass, under the first), three quarters of a circle round by the south-west back
 * to the finish line; a point every 5 px or so, 6 checkpoints, none at the crossing
 */
const EIGHT_HIGH = 50;
const EIGHT_LOW = 386;
function eightCourse(): HubRaceCourse {
  const points: { x: number; y: number }[] = [];
  const arc = (cx: number, cy: number, from: number, to: number) => {
    for (let k = 0; k < 236; k++) {
      const angle = ((from + ((to - from) * k) / 236) * Math.PI) / 180;
      points.push({
        x: cx + 250 * Math.cos(angle),
        y: cy + 250 * Math.sin(angle),
      });
    }
  };
  for (let k = 0; k < 100; k++) {
    points.push({ x: 250 + k * 5, y: 500 });
  }
  arc(750, 250, 90, -180);
  for (let k = 0; k < 100; k++) {
    points.push({ x: 500, y: 250 + k * 5 });
  }
  arc(250, 750, 0, 270);
  const count = points.length;
  const indexes = [90, 218, 346, 426, 554, 0];
  // (each gate across the line, half a step before its point)
  const gates = indexes.map((index) => {
    const from = points[(index - 1 + count) % count];
    const to = points[index];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const nx = (-(to.y - from.y) / length) * HALF;
    const ny = ((to.x - from.x) / length) * HALF;
    const mx = (from.x + to.x) / 2;
    const my = (from.y + to.y) / 2;
    return { a: { x: mx - nx, y: my - ny }, b: { x: mx + nx, y: my + ny } };
  });
  const start = { x: 236, y: 500, direction: 90 };
  return {
    id: "eight",
    name: "Eight",
    start,
    grid: gridPlaces(start, 8),
    checkpoints: gates,
    racingLine: {
      points,
      clearance: points.map(() => HALF),
      checkpointIndexes: indexes,
      sealedCheckpoints: gates,
    },
    boxes: [],
    music: null,
    musicVolume: 0.4,
    dome: Array.from({ length: 24 }, (_, i) => ({
      x: CENTRE + Math.cos((i / 24) * 2 * Math.PI) * 800,
      y: CENTRE + Math.sin((i / 24) * 2 * Math.PI) * 800,
    })),
    box: [CENTRE - 800, CENTRE - 800, CENTRE + 800, CENTRE + 800],
    over: [[EIGHT_HIGH - 10, EIGHT_HIGH + 10]],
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
  let bonuses: [Racer, number][];
  let night: boolean;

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
    bonuses = [];
    night = false;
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
      setBonus: (racer, amount, duration) => {
        bonuses.push([racer, amount]);
        racerService.setBonus(racer, amount, duration);
      },
      playerActions: () => input,
      starlit: () => night,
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
    // (the AIs all start plainly: the tests' karts as before the start gauge)
    race.startRandom = () => 0.99;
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

  it("gives the player its start from its gauge at GO, the AIs theirs", () => {
    // (held all along: the cursor runs into the red, the engine stalls)
    input = { [MoveAction.go_forward]: true };
    const stalled = start(ringCourse());
    let throttle = true;
    (stalled as unknown as { host: HubRaceHost }).host.startThrottle = () =>
      throttle;
    run(stalled, Math.floor((COUNTDOWN_DURATION - 100) / STEP));
    expect(stalled.hud(now).start?.level).toBe(1);
    run(stalled, 10);
    expect(stalled.gauge.result).toBe("stall");
    expect(stalled.player.spinUntil).toBeGreaterThan(now);
    expect(stalled.hud(now).start).toEqual({ level: 1, result: null });

    // (let go in the green: the turbo, a level 2 drift's boost; an AI's turbo)
    bonuses.length = 0;
    const turbo = start(ringCourse());
    turbo.startRandom = () => 0;
    (turbo as unknown as { host: HubRaceHost }).host.startThrottle = () =>
      throttle;
    // (held in the green until GO)
    while (turbo.gauge.result === null) {
      throttle = turbo.gauge.level < 0.72;
      run(turbo, 1);
    }
    expect(turbo.gauge.result).toBe("turbo");
    expect(bonuses.filter(([racer]) => racer === turbo.player)).toEqual([
      [turbo.player, DRIFT_TURBOS[2].boost],
    ]);
    expect(bonuses.length).toBe(turbo.racers.length);
    input = {};
  });

  it("a race together: waits for the start, ranks the karts driven elsewhere by their progress", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 2 });
    const [, remote, ai] = race.racers;
    race.remotes.set(remote, { progress: -1, finish: null });
    race.waitStart();
    const before = [remote.x, remote.y];
    run(race, 400);
    expect(race.hud(now).waiting).toBe(true);
    expect(race.hud(now).countdown).toBeNull();
    expect(ai.speed).toBe(0);
    race.go(now + COUNTDOWN_DURATION);
    expect(race.hud(now).countdown).toBe(3);
    run(race, COUNTDOWN_DURATION / STEP + 60);
    // (the AI drives, the remote kart is where the network puts it)
    expect(ai.speed).toBeGreaterThan(0);
    expect([remote.x, remote.y]).toEqual(before);
    race.remotes.set(remote, { progress: 30, finish: 50_000 });
    run(race, 12);
    expect(race.hud(now).standings[0]).toEqual({
      name: remote.name,
      isPlayer: false,
    });
    expect(remote.finishTime).toBe(50_000);
    // A guest lost: the AI drives its kart from its progress; back: its own again
    race.remotes.set(remote, { progress: 9.5, finish: null });
    race.takeOver(remote, createAi(1, 2));
    expect(race.remotes.has(remote)).toBe(false);
    expect(remote.nbCheckpoint).toBe(9);
    expect(remote.turn).toBe(1);
    expect(remote.checkpoint).toBe(race.course.checkpoints[1]);
    run(race, 30);
    expect(remote.speed).toBeGreaterThan(0);
    race.giveBack(remote);
    expect(race.remotes.get(remote)?.progress).toBeGreaterThanOrEqual(9);
    expect(remote.ai).toBeNull();
    // Gone back to the island: out of the race
    race.drop(remote);
    expect(race.racers).not.toContain(remote);
    expect(race.hud(now).count).toBe(2);
  });

  it("a race together: a guest lost, back, takes its kart where the host's AI left it; the host lets it go there", () => {
    const LOOK: KartLook = {
      driver: "loki",
      vehicle: "kart",
      gadget: "none",
      tyres: "standard",
    };
    const rules = { ...RULES, laps: 3, opponents: 2 };
    // The host's race (its kart, the guest's driven elsewhere, its AI) and the
    // guest's (its kart, the host's driven elsewhere, the AI), on the same grid
    const hostRace = start(ringCourse(), rules);
    const [hostKart, guestKart, ai] = hostRace.racers;
    guestKart.ai = null;
    hostRace.remotes.set(guestKart, { progress: 0, finish: null });
    const guestRace = start(ringCourse(), rules);
    const guestOwn = guestRace.player;
    for (const racer of [guestRace.racers[1], guestRace.racers[2]]) {
      racer.ai = null;
      guestRace.remotes.set(racer, { progress: 0, finish: null });
    }
    // (the guest's kart on the guest's side: where the host's grid has it)
    Object.assign(guestOwn, {
      x: guestKart.x,
      y: guestKart.y,
      rotation: guestKart.rotation,
      heading: guestKart.heading,
      angle: guestKart.angle,
    });
    const setup = {
      course: "ring",
      settings: { cc: 130, laps: 3, items: false, ai: true },
      grid: [
        { id: "h", name: "Hôte", look: LOOK, ai: false },
        { id: "p1", name: "Invité", look: LOOK, ai: false },
        { id: "a1", name: "IA", look: LOOK, ai: true },
      ],
    };
    const buffer = new KartBuffer();
    const progress = new Map<string, RaceProgress>();
    const guest: RemotePlayer = {
      id: "p1",
      name: "Invité",
      look: LOOK,
      host: false,
      presence: "race",
      color: 1,
      ping: 40,
      me: false,
    };
    let players: RemotePlayer[] = [guest];
    const party: OnlineParty = {
      buffer: (id) => (id === "p1" ? buffer : undefined),
      progressOf: (id) => progress.get(id) ?? null,
      players: () => players,
    };
    const online = new HubOnlineRace(setup, "h", true, party);
    online.ids.set(hostKart, "h");
    online.ids.set(guestKart, "p1");
    online.ids.set(ai, "a1");
    const guestOnline = new HubOnlineRace(setup, "p1", false, party);
    const resumes: ResumeMessage[] = [];
    /** A step of the host's race (the guest's kart from its states, followed) */
    const hostStep = () => {
      input = {};
      hostRace.tick(now);
      online.follow(hostRace, now);
      online.watch(hostRace, (_racer, resume) => {
        // (as MultiService.sendResume: its progress the host's from then on)
        progress.set(resume.id, resume.r);
        resumes.push(decode(encode(resume)) as ResumeMessage);
      });
    };
    /** A step of both races: the guest drives, its state to the host */
    const both = (ticks: number) => {
      for (let i = 0; i < ticks; i++) {
        now += STEP;
        steer(guestRace);
        guestRace.tick(now);
        const own = guestRace.player;
        buffer.push(
          packKart(now, own.x, own.y, own.h, own.rotation, own.speed, 0, 0),
          now
        );
        progress.set("p1", [guestRace.progressOf(own), -1]);
        hostStep();
      }
    };
    hostRace.go(now);
    guestRace.go(now);
    both(60 * 4);
    expect(guestOwn.nbCheckpoint).toBeGreaterThan(0);
    // The guest lost: its kart frozen on its side, the host's AI drives it
    const frozen = {
      x: guestOwn.x,
      y: guestOwn.y,
      crossed: guestOwn.nbCheckpoint,
    };
    players = [];
    for (let i = 0; i < 15; i++) {
      now += STEP;
      hostStep();
    }
    expect(hostRace.remotes.has(guestKart)).toBe(false);
    expect(guestKart.ai).not.toBeNull();
    expect(buffer.empty).toBe(true);
    // (a lap gained at least, and a little more)
    for (let i = 0; i < 60 * 60 && guestKart.turn < 1; i++) {
      now += STEP;
      hostStep();
    }
    for (let i = 0; i < 60 * 3; i++) {
      now += STEP;
      hostStep();
    }
    expect(guestKart.nbCheckpoint).toBeGreaterThan(frozen.crossed + 2);
    // Back: the host lets the kart go where its AI left it, and says where
    players = [guest];
    for (let i = 0; i < 15 && resumes.length === 0; i++) {
      now += STEP;
      hostStep();
    }
    expect(resumes.length).toBe(1);
    expect(hostRace.remotes.has(guestKart)).toBe(true);
    expect(guestKart.ai).toBeNull();
    const left = {
      x: guestKart.x,
      y: guestKart.y,
      rotation: guestKart.rotation,
      speed: guestKart.speed,
      crossed: guestKart.nbCheckpoint,
      turn: guestKart.turn,
      checkpoint: guestKart.checkpoint,
    };
    expect(left.turn).toBeGreaterThanOrEqual(1);
    // (no more of the AI in the host's states for the others)
    expect(
      online.aiKarts(hostRace, () => [0, 0, 0, 0, 0, 0, 0, 0]).map((k) => k.id)
    ).toEqual(["a1"]);
    // The guest takes its kart there: its place, its way, its speed, its race
    guestOnline.resume(guestRace, resumes[0], now);
    expect(guestOwn.x).toBe(left.x);
    expect(guestOwn.y).toBe(left.y);
    expect(guestOwn.rotation).toBe(left.rotation);
    expect(guestOwn.speed).toBe(left.speed);
    expect(guestOwn.nbCheckpoint).toBe(left.crossed);
    expect(guestOwn.turn).toBe(left.turn);
    expect(guestOwn.checkpoint).toBe(left.checkpoint);
    expect(guestOwn.x).not.toBe(frozen.x);
    expect(guestRace.progressOf(guestOwn)).toBeCloseTo(
      hostRace.progressOf(guestKart),
      6
    );
    // (the laps the AI drove counted on the guest's HUD)
    expect(guestRace.hud(now).lap).toBe(Math.min(left.turn + 1, 3));
    expect(guestRace.hud(now).lapTimes.length).toBe(left.turn);
    // The host draws it there until the guest's states come: no jump
    for (let i = 0; i < 10; i++) {
      now += STEP;
      hostStep();
    }
    expect([guestKart.x, guestKart.y]).toEqual([left.x, left.y]);
    // Then on from there, the guest driving it again
    both(30);
    expect(hostRace.remotes.has(guestKart)).toBe(true);
    expect(Math.hypot(guestKart.x - left.x, guestKart.y - left.y)).toBeLessThan(
      Math.hypot(guestOwn.x - left.x, guestOwn.y - left.y) + 1
    );
    expect(guestOwn.nbCheckpoint).toBeGreaterThanOrEqual(left.crossed);
    expect(guestRace.result).toBeNull();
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

  it("validates a checkpoint a belt carries the kart through (HubService.featuresHost: RacerService.push)", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 0, laps: 1 });
    run(race, COUNTDOWN_DURATION / STEP + 2);
    const player = race.player;
    const gates = race.course.checkpoints;
    const gate = player.checkpoint;
    const crossed = player.nbCheckpoint;
    // (the gate's middle, the way across it: clockwise on the ring)
    const mx = (gate.a.x + gate.b.x) / 2;
    const my = (gate.a.y + gate.b.y) / 2;
    const len = Math.hypot(gate.b.x - gate.a.x, gate.b.y - gate.a.y);
    const tx = -(gate.b.y - gate.a.y) / len;
    const ty = (gate.b.x - gate.a.x) / len;
    // (a belt over the gate, the kart standing 10 px before it)
    const belt = {
      x: mx - 60,
      y: my - 60,
      width: 120,
      height: 120,
      dx: tx,
      dy: ty,
      boost: 0.32,
      arrows: false,
    };
    player.x = player.prevX = mx - tx * 10;
    player.y = player.prevY = my - ty * 10;
    player.speed = 0;
    const features = new HubFeatures(
      new Scene(),
      [
        {
          id: "belt",
          name: "Belt",
          box: [mx - 60, my - 60, mx + 60, my + 60],
          traps: [],
          conveyors: [belt],
        },
      ],
      {
        heightAt: () => 0,
        isWall: () => false,
        hit: () => false,
        hopHeight: () => 0,
        active: () => true,
        sound: () => undefined,
        ready: () => true,
        push: (racer, dx, dy) => racerService.push(racer, dx, dy),
      } as HubFeaturesHost,
      600
    );
    for (let k = 0; k < 90; k++) {
      features.tick(now, player, [player]);
      now += STEP;
    }
    // (carried over the line: validated, its next one the following)
    expect(player.x * tx + player.y * ty).toBeGreaterThan(mx * tx + my * ty);
    expect(player.nbCheckpoint).toBe(crossed + 1);
    expect(player.checkpoint).toBe(gates[(crossed + 1) % gates.length]);
  });

  it("the race over: the poison's veil and the slipstream's wind end with it", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 0, laps: 1 });
    run(race, COUNTDOWN_DURATION / STEP + 2);
    const points = race.course.racingLine.points;
    const player = race.player;
    let index = race.course.racingLine.checkpointIndexes[6] + 8;
    place(race, index);
    for (let k = 0; k <= points.length + 30 && !race.result; k++) {
      // (poisoned, shielded, an object in hand and a slipstream all the way)
      player.poisonUntil = now + 3000;
      player.shieldUntil = now + 3000;
      player.power = "carrot";
      player.powerUses = 1;
      player.draftTicks = 30;
      race.draftBoostAt = now;
      if (k === 5) {
        expect(race.hud(now).poisoned).toBe(true);
      }
      const next = points[(index + 1) % points.length];
      racerService.manageCheckpoints(player, next.x, next.y);
      index++;
      place(race, index);
      now += STEP;
      race.tick(now);
    }
    expect(race.result).not.toBeNull();
    const hud = race.hud(now);
    expect(hud.finished).toBe(true);
    expect(hud.poisoned).toBe(false);
    expect(hud.power).toBeNull();
    expect(player.poisonUntil).toBeLessThan(0);
    expect(player.shieldUntil).toBeLessThan(0);
    expect(race.draft).toBe(0);
    expect(race.draftBoostAt).toBe(0);
    // (a cloud still there on the road after the line: no veil behind the results)
    player.poisonUntil = now + 3000;
    player.draftTicks = 40;
    run(race, 3);
    expect(race.hud(now).poisoned).toBe(false);
    expect(race.draft).toBe(0);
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

  it("carried from where it is DRAWN: off a wall's face, not from under the plateau", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 0 });
    run(race, COUNTDOWN_DURATION / STEP + 2);
    const player = race.player;
    player.x = player.prevX = CENTRE + 20;
    player.y = player.prevY = CENTRE - 60;
    // (the hub: up Gorge rouage's wall the kart is drawn 150 px east of its place
    // in the wall's sheet, 120 px higher)
    const seen = { x: CENTRE + 170, y: CENTRE - 60, z: 120 };
    (race as unknown as { host: HubRaceHost }).host.drawn = (racer) =>
      racer === player ? seen : null;
    run(race, OFFROAD_TICKS + 5, () => carried.length > 0);
    expect(carried).toEqual([[player, "offroad"]]);
    run(race, 1);
    // (held by the magnet where it was seen, then carried from there)
    expect(player.x).toBeCloseTo(seen.x, 6);
    expect(player.y).toBeCloseTo(seen.y, 6);
    expect(player.h).toBeCloseTo(seen.z, 6);
    run(race, CARRY_RELEASE / STEP + 2);
    expect(onRing(player.x, player.y)).toBe(true);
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

  it("Tooney's talent: a spring once back on the road, out of the water (none for the others)", () => {
    const pond = (x: number, y: number) =>
      Math.hypot(x - CENTRE, y - CENTRE) < 60;
    const terrain: TerrainProvider = { ...FLAT, isWater: pond };
    for (const id of ["tooney", "loki"]) {
      const race = start(ringCourse(), { ...RULES, opponents: 0 }, terrain);
      const player = race.player;
      player.driver = drivers.find((driver) => driver.id === id) as Driver;
      run(race, COUNTDOWN_DURATION / STEP + 2);
      bonuses = [];
      player.lastDryX = CENTRE + 150;
      player.lastDryY = CENTRE - 30;
      player.x = player.prevX = CENTRE + 10;
      player.y = player.prevY = CENTRE;
      run(race, 2);
      // (tombé : rien encore)
      expect(player.fallStart).toBeGreaterThan(0);
      expect(bonuses).toEqual([]);
      run(race, 60 * 3);
      expect(player.fallStart).toBe(-1);
      expect(bonuses).toEqual(
        id === "tooney" ? [[player, SPLASH_BOOST.boost]] : []
      );
    }
  });

  it("the talents' pace: a kart by Dark Bald slowed, Luna Star faster in the dark, for all", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 2 });
    const [player, near, luna] = race.racers;
    const as = (id: string) => drivers.find((one) => one.id === id) as Driver;
    player.driver = as("dark-bald");
    near.driver = as("loki");
    luna.driver = as("luna-star");
    night = true;
    run(race, COUNTDOWN_DURATION / STEP + 2);
    // (the two others held by the player, away from it)
    for (let i = 0; i < 200; i++) {
      near.x = player.x + 30;
      near.y = player.y;
      luna.x = player.x - 200;
      luna.y = player.y;
      run(race, 1);
    }
    expect(player.aura).toBe(1);
    expect(near.aura).toBeCloseTo(SHADE_PACE, 2);
    expect(luna.aura).toBeCloseTo(STAR_PACE, 2);
  });

  it("a pause: its clocks wait", () => {
    const race = start(ringCourse());
    const startTime = race.startTime;
    race.shift(now, 5000);
    expect(race.startTime).toBe(startTime + 5000);
    now += 5000;
    expect(race.hud(now).countdown).toBe(3);
  });

  /** The race's objects, as HubService gives them (its powerHost) */
  function withItems(race: HubRace): Powers {
    const powerHost: PowerHost = {
      heightAt: () => 0,
      isWall: (x, y) => race.outside(x, y),
      barrier: (x, y) => race.outside(x, y),
      setBonus: (racer, amount, duration) =>
        racerService.setBonus(racer, amount, duration),
      push: (racer, dx, dy) => race.push(racer, dx, dy),
      rankOf: (racer) => race.rankOf(racer),
      swap: (a, b) => race.swap(a, b),
      sound: () => undefined,
    };
    const powers = new Powers(new Scene(), race.racers, powerHost, null, {
      spots: race.course.boxes,
      relief: true,
    });
    race.items = powers;
    return powers;
  }

  it("the item boxes: the AIs take them on their line and use their objects", () => {
    const race = start(ringCourse());
    const powers = withItems(race);
    expect(race.hud(now).items).toBe(true);
    expect(powers.availableBoxes(now)).toHaveLength(4);
    const ais = race.racers.filter((racer) => racer.ai);
    const held = new Set<Racer>();
    const used = new Set<Racer>();
    run(race, 60 * 90, () => {
      for (const racer of ais) {
        if (racer.power !== null) {
          held.add(racer);
        } else if (held.has(racer)) {
          used.add(racer);
        }
      }
      return used.size > 0;
    });
    expect(held.size).toBeGreaterThan(0);
    expect(used.size).toBeGreaterThan(0);
    // (nobody was thrown out of the dome by an object)
    expect(race.racers.every((racer) => !race.outside(racer.x, racer.y))).toBe(
      true
    );
  });

  it("the player's object: taken at a box, shown on the HUD, used by its key once a press (aimed: let go)", () => {
    const course = ringCourse();
    const race = start(course, { ...RULES, opponents: 0 });
    const player = race.player;
    // (a box on its place of the grid: taken as the race starts)
    course.boxes = [{ x: player.x, y: player.y }];
    withItems(race);
    run(race, Math.ceil(COUNTDOWN_DURATION / STEP) - 2);
    expect(player.power).toBeNull();
    run(race, 4);
    expect(player.power).not.toBeNull();
    expect(race.hud(now).power).toBe(player.power);
    expect(race.hud(now).powerRolling).toBe(true);
    // (still drawn: the key does nothing)
    input = { [MoveAction.object]: true };
    run(race, 2);
    expect(player.power).not.toBeNull();
    input = {};
    run(race, 90);
    expect(race.hud(now).powerRolling).toBe(false);
    player.power = "shuriken";
    player.powerUses = 3;
    // (an aimed object: aimed while held, thrown as let go)
    input = { [MoveAction.object]: true };
    run(race, 5);
    expect(player.powerUses).toBe(3);
    input = {};
    run(race, 1);
    expect(player.powerUses).toBe(2);
    expect(race.hud(now).powerUses).toBe(2);
    input = { [MoveAction.object]: true };
    run(race, 1);
    input = {};
    run(race, 1);
    expect(player.powerUses).toBe(1);
    // (a boost: the carrot)
    input = {};
    run(race, 1);
    player.power = "carrot";
    player.powerUses = 1;
    input = { [MoveAction.object]: true };
    run(race, 1);
    expect(player.power).toBeNull();
    expect(player.bonus).toBeGreaterThan(1);
  });

  it("an object hits: the kart spins without control, a poisoned AI zigzags", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 1 });
    const powers = withItems(race);
    run(race, Math.ceil(COUNTDOWN_DURATION / STEP) + 30);
    const [player, ai] = race.racers;
    expect(powers.hit(player, now, 800)).toBe(true);
    input = { [MoveAction.go_forward]: true, [MoveAction.turn_left]: true };
    const rotation = player.rotation;
    run(race, 20);
    expect(player.rotation).toBeCloseTo(rotation, 5);
    expect(race.hud(now).poisoned).toBe(false);
    player.poisonUntil = now + 500;
    expect(race.hud(now).poisoned).toBe(true);
    // (the AI: it turns one way then the other, not along its line)
    ai.poisonUntil = now + 2000;
    const turns = new Set<number>();
    let last = ai.rotation;
    for (let i = 0; i < 60; i++) {
      run(race, 1);
      turns.add(Math.sign(((ai.rotation - last + 540) % 360) - 180));
      last = ai.rotation;
    }
    expect(turns.has(1) && turns.has(-1)).toBe(true);
  });

  it("the magic hat's swap: the two karts' places and progress, each on its line", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 1 });
    withItems(race);
    run(race, Math.ceil(COUNTDOWN_DURATION / STEP) + 60 * 6);
    const [player, ai] = race.racers;
    const before = {
      player: [player.x, player.y, player.nbCheckpoint],
      ai: [ai.x, ai.y, ai.nbCheckpoint],
    };
    expect(ai.nbCheckpoint).toBeGreaterThan(player.nbCheckpoint);
    race.swap(player, ai);
    expect([player.x, player.y, player.nbCheckpoint]).toEqual(before.ai);
    expect([ai.x, ai.y, ai.nbCheckpoint]).toEqual(before.player);
    const points = race.course.racingLine.points;
    const near = points[ai.ai.lineIndex];
    expect(Math.hypot(near.x - ai.x, near.y - ai.y)).toBeLessThan(60);
    // (the player, now ahead, is not taken for having missed a checkpoint)
    input = {};
    run(race, 30);
    expect(race.carrying(player)).toBe(false);
  });

  describe("a lap crossing itself on two levels (a figure of eight)", () => {
    const onEight = (course: HubRaceCourse) => (x: number, y: number) =>
      course.racingLine.points.some((p) => Math.hypot(p.x - x, p.y - y) < HALF);

    it("finds a kart's point of the line on its own stretch at the crossing", () => {
      const course = eightCourse();
      const race = start(
        course,
        { ...RULES, opponents: 1 },
        FLAT,
        onEight(course)
      );
      const [player, ai] = race.racers;
      const points = course.racingLine.points;
      expect(points[EIGHT_HIGH]).toEqual({ x: 500, y: 500 });
      expect(points[EIGHT_LOW]).toEqual({ x: 500, y: 500 });
      // (the player at the crossing on the low pass, its next checkpoint the one
      // after it; swapped with the AI: the AI's point of the line is the low pass's)
      const put = (checkpoint: number, heading: number) => {
        player.x = player.prevX = 500;
        player.y = player.prevY = 500;
        player.rotation = player.heading = heading;
        player.checkpoint = course.checkpoints[checkpoint];
        player.nbCheckpoint = checkpoint - 1;
        race.swap(player, ai);
        expect([ai.x, ai.y]).toEqual([500, 500]);
        return ai.ai.lineIndex;
      };
      expect(put(3, 0)).toBe(EIGHT_LOW);
      // (...and on the high pass, its next checkpoint the first one: the high one's)
      expect(put(0, 90)).toBe(EIGHT_HIGH);
    });

    it("two karts one over the other at the crossing don't bump", () => {
      const course = eightCourse();
      const race = start(
        course,
        { ...RULES, opponents: 1 },
        FLAT,
        onEight(course)
      );
      const [player, ai] = race.racers;
      const pushed: Racer[] = [];
      const bump = () =>
        bumpKarts(
          race.racers,
          () => false,
          (racer) => pushed.push(racer),
          undefined,
          (a, b) => Math.abs(a.h - b.h) > LEVELS_APART
        );
      for (const racer of race.racers) {
        racer.x = racer.prevX = 500;
        racer.y = racer.prevY = 500;
        racer.hitHalfLength = 8;
        racer.hitHalfWidth = 6;
      }
      ai.x = 503;
      // (the player in the high tunnel, the AI in the low one 88 px under it)
      player.h = 64;
      ai.h = -24;
      bump();
      expect(pushed).toEqual([]);
      // (on the same level: they do)
      ai.h = 64;
      bump();
      expect(pushed.length).toBe(2);
    });

    it("is raced through its crossing: no kart sent back, none takes the other pass", () => {
      const course = eightCourse();
      const race = start(
        course,
        { ...RULES, opponents: 5, laps: 2 },
        FLAT,
        onEight(course)
      );
      const ais = race.racers.filter((racer) => racer.ai);
      const count = course.racingLine.points.length;
      let jumps = 0;
      const last = new Map(ais.map((racer) => [racer, racer.ai.lineIndex]));
      run(race, 60 * 400, () => {
        for (const racer of ais) {
          // (its point of the line moves on a little at a time: never from one
          // pass of the crossing to the other, 336 points away)
          const moved =
            ((racer.ai.lineIndex - last.get(racer) + count * 1.5) % count) -
            count / 2;
          if (Math.abs(moved) > 60) {
            jumps++;
          }
          last.set(racer, racer.ai.lineIndex);
        }
        return ais.every((racer) => racer.finishTime !== null);
      });
      for (const racer of ais) {
        expect(racer.turn).toBeGreaterThanOrEqual(2);
      }
      expect(jumps).toBe(0);
      expect(carried).toEqual([]);
    });
  });

  it("the dome stops what is thrown: a shuriken is gone there, the hat turns back", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 0 });
    const powers = withItems(race);
    run(race, Math.ceil(COUNTDOWN_DURATION / STEP) + 2);
    const player = race.player;
    // (off the road's outer edge, heading out: the dome 40 px ahead)
    player.x = player.prevX = CENTRE + DOME - 40;
    player.y = player.prevY = CENTRE;
    player.rotation = player.heading = 90;
    player.angle = Math.PI / 2;
    const things = () =>
      (
        powers as unknown as {
          things: { kind: string; x: number; y: number }[];
        }
      ).things;
    player.power = "shuriken";
    player.powerUses = 1;
    powers.use(player, now);
    expect(things().map((thing) => thing.kind)).toEqual(["shuriken"]);
    let furthest = 0;
    for (let i = 0; i < 40 && things().length > 0; i++) {
      furthest = Math.max(furthest, things()[0].x);
      now += STEP;
      powers.update(now);
    }
    expect(things()).toHaveLength(0);
    expect(furthest).toBeLessThan(CENTRE + DOME);
    player.power = "magicHat";
    player.powerUses = 1;
    powers.use(player, now);
    for (let i = 0; i < 120 && things().length > 0; i++) {
      expect(race.outside(things()[0].x, things()[0].y)).toBe(false);
      now += STEP;
      powers.update(now);
    }
    expect(things()).toHaveLength(0);
  });

  it("the slipstream: right behind a kart going fast, the gauge fills, then a boost", () => {
    const race = start(ringCourse(), { ...RULES, opponents: 1 });
    run(race, Math.ceil(COUNTDOWN_DURATION / STEP) + 60 * 4);
    const [player, ai] = race.racers;
    expect(race.draft).toBe(0);
    let gauge = 0;
    for (let i = 0; i < DRAFT_TICKS + 20 && race.draftBoostAt === 0; i++) {
      // (kept 25 px behind the AI, at its speed)
      const angle = (ai.rotation * Math.PI) / 180;
      player.x = ai.x - Math.sin(angle) * 25;
      player.y = ai.y - Math.cos(angle) * 25;
      player.rotation = player.heading = ai.rotation;
      player.accelerationLevel = ai.accelerationLevel;
      player.checkpoint = ai.checkpoint;
      player.nbCheckpoint = ai.nbCheckpoint;
      input = { [MoveAction.go_forward]: true };
      run(race, 1);
      gauge = Math.max(gauge, race.draft);
    }
    expect(gauge).toBeGreaterThan(0.8);
    expect(race.draftBoostAt).toBe(now);
    expect(
      bonuses.some(
        ([racer, amount]) => racer === player && amount === DRAFT_BOOST
      )
    ).toBe(true);
    expect(player.draftTicks).toBe(0);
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
      // (a race on levels, its line through a seam, Gorge rouage's: raced on its
      // own bench, with its wall and its heights: gorge-bench.spec.ts; a race whose
      // falls cost, its line on levels (the robot factory's deck over its floor):
      // on flat ground every kart fallen, raced on the island's heights,
      // island-races-bench.spec.ts)
      if (course.racingLine.seams?.length || course.fallsToCheckpoint) {
        continue;
      }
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
  }, 30_000);
});
