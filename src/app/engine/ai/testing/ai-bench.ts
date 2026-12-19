import { Scene } from "three";
import { Circuit } from "../../models/circuit";
import { Driver } from "../../models/driver";
import {
  FALL_SINK_TIME,
  MoveAction,
  Racer,
  RacerStatus,
  RotateDirection,
} from "../../models/racer";
import { Difficulty, Rules } from "../../models/rules";
import { HubRace } from "../../hub/race/hub-race";
import { HubRaceCourse } from "../../hub/race/hub-race-data";
import { TerrainProvider } from "../../terrain/terrain-provider";
import { bumpKarts } from "../../race/kart-bumps";
import { createAi, gridPlaces, gridRacer } from "../../race/starting-grid";
import { CircuitService } from "../../services/circuit.service";
import {
  MAX_SPEED_BASE,
  MAX_SPEED_PER_STAT,
} from "../../services/driver.service";
import { RacerService } from "../../services/racer.service";
import { spinKart } from "../../traps/trap";
import { Traps } from "../../traps/traps";
import { beltPush } from "../../world/belts";
import { CARRY_RELEASE } from "../../world/magnets";
import { Actions, getAiActions, nearestLineIndex } from "../ai-driver";
import { computeRacingLine } from "../racing-line";
import { stretchAis } from "../top-class";
import { MissedCheckpoints } from "../../race/missed-checkpoint";
import {
  RespawnPoint,
  Stall,
  lineProgress,
  respawnPoint,
  stalled,
} from "../respawn";

/**
 * The AIs' bench: a race of AI karts alone, without a screen, at the game's fixed
 * step, measured kart by kart (lap times, walls hit, trips off the road, falls,
 * carries back, speed). The game's loop (GameService.updatePhysics) as far as the
 * driving goes: the AIs' keys, the physics, the bumps between karts, the slipstream,
 * the belts, the water, the magnet; the circuit's traps when asked (`traps`: its
 * blades, flames, trapdoors... on the race's clock, the AIs careful before them, as
 * GameService.trapAi). Not the objects nor the moving obstacles. See ai-bench.spec.ts
 * (and the README) to run it.
 */

export const BENCH_STEP = 1000 / 60;
const WALL = 0.05;
/** GameService's */
const OFFROAD_TICKS = 210;
const OFFROAD_GROUND = 0.9;
const STUCK_TICKS = 300;
const STUCK_RADIUS = 12;
const FALL_RESPAWN_PAUSE = 150;
const DEFAULT_RESPAWN_DELAY = 2000;
const DRAFT_NEAR = 10;
const DRAFT_FAR = 70;
const DRAFT_WIDE = 9;
const DRAFT_MIN_SPEED = 0.6;
const DRAFT_TICKS = 70;
const DRAFT_BOOST = 1.3;
const DRAFT_BOOST_TIME = 1000;
/** A lap takes this long at most (s): the race is stopped after laps x this */
const MAX_LAP_SECONDS = 150;

export interface BenchOptions {
  difficulty: Difficulty;
  laps: number;
  /**
   * Moves the clock on (ms): the drifts and the boosts run on performance.now and
   * setTimeout, faked by the caller (vi.useFakeTimers, vi.advanceTimersByTime)
   */
  advance: (ms: number) => void;
  /** Skill of all the AIs (Rules.aiSkill), default: from 1 down to 0.88 by the grid */
  aiSkill?: number;
  /** The circuit's traps live (spinning out the karts, their trapdoors open) */
  traps?: boolean;
  /**
   * The top class's rubber band (ai/top-class.ts): this kart (its index) stands for
   * the player, untouched; the others pulled on behind it. None: no band
   */
  stretch?: number;
  /** Called for each kart at each tick with its keys (to follow one closely) */
  trace?: (racer: Racer, actions: Actions, time: number) => void;
}

/** Something that went wrong for a kart: where (map px, the line's point), when (s) */
export interface BenchEvent {
  kind: "wall" | "fall" | "carry";
  /**
   * A carry: off the road too long, past a checkpoint missed, wedged, stalled, in
   * the water, fallen off the track (a race of the island's, hub-race.ts FALL_GAP)
   */
  why?: "offroad" | "missed" | "wedged" | "stalled" | "water" | "fall";
  x: number;
  y: number;
  index: number;
  time: number;
  speed: number;
}

/** What a kart did in a race of the bench */
export interface KartReport {
  name: string;
  skill: number;
  /** Lap times (ms), from the finish line to the finish line */
  laps: number[];
  finished: boolean;
  /** Its race's time (ms, the grid to the last line), null: not finished */
  time: number | null;
  wallHits: number;
  /** Trips off the road (onto the slow ground), ticks spent there */
  offroads: number;
  offroadTicks: number;
  /** Falls (the water, the void, a trapdoor), carries back by the magnet */
  falls: number;
  /** Touched by the traps (spun out, fallen through a trapdoor) */
  trapHits: number;
  carries: number;
  /** Mean speed while driving (map px per tick), share of its top speed */
  meanSpeed: number;
  speedShare: number;
  miniTurbos: number;
  /** Drifts begun (not all held to a mini-turbo) */
  drifts: number;
  /**
   * Ticks on the brakes, on both pedals, off the pedals, drifting, backing up (from
   * a wall)
   */
  brakeTicks: number;
  bothTicks: number;
  liftTicks: number;
  driftTicks: number;
  recoverTicks: number;
  ticks: number;
  events: BenchEvent[];
}

/** An AI's keys applied to its kart: GameService.applyActions (the AIs do no trick) */
export function applyAiActions(
  racerService: RacerService,
  racer: Racer,
  actions: Actions
) {
  if (actions[MoveAction.go_backward]) {
    racerService.move(racer, MoveAction.go_backward);
  }
  if (actions[MoveAction.go_forward]) {
    racerService.move(racer, MoveAction.go_forward);
  }
  racer.braking = !!actions[MoveAction.brake_turn];
  if (racer.braking) {
    racerService.move(racer, MoveAction.brake_turn);
  }
  if (actions[MoveAction.no_move]) {
    racerService.move(racer, MoveAction.no_move);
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
  const jumpPressed = !!actions[MoveAction.jump] && !racer.jumpHeld;
  racer.jumpHeld = !!actions[MoveAction.jump];
  if (actions[MoveAction.jump]) {
    if (jumpPressed && !racer.airborne) {
      racerService.jump(racer);
    }
  } else {
    racerService.driftTurbo(racer);
  }
}

function emptyReport(racer: Racer): KartReport {
  return {
    name: racer.name,
    skill: racer.ai.skill,
    laps: [],
    finished: false,
    time: null,
    wallHits: 0,
    offroads: 0,
    offroadTicks: 0,
    falls: 0,
    trapHits: 0,
    carries: 0,
    meanSpeed: 0,
    speedShare: 0,
    miniTurbos: 0,
    drifts: 0,
    brakeTicks: 0,
    bothTicks: 0,
    liftTicks: 0,
    driftTicks: 0,
    recoverTicks: 0,
    ticks: 0,
    events: [],
  };
}

const topSpeed = (racer: Racer) =>
  ((MAX_SPEED_BASE + MAX_SPEED_PER_STAT * racer.driver.stats.speed) *
    (racer.ai?.pace ?? 1) *
    (racer.ai?.stretch ?? 1)) /
  racer.difficulty;

/** One more tick of a kart's keys in its report */
function countKeys(report: KartReport, racer: Racer, actions: Actions) {
  report.ticks++;
  if (actions[MoveAction.go_backward]) {
    if (racer.speed <= 0) {
      report.recoverTicks++;
    } else {
      report.brakeTicks++;
    }
  } else if (actions[MoveAction.brake_turn]) {
    report.bothTicks++;
  } else if (actions[MoveAction.no_move]) {
    report.liftTicks++;
  }
}

/** The race over: a kart's counts in its report */
function closeReport(report: KartReport, racer: Racer, speedSum: number) {
  report.wallHits = racer.wallHits;
  report.miniTurbos = racer.miniTurbos;
  report.meanSpeed = speedSum / Math.max(1, report.ticks);
  report.speedShare = report.meanSpeed / topSpeed(racer);
  // (its timers: none left running after the race)
  if (racer.bonusTimeout !== null && racer.bonusTimeout >= 0) {
    clearTimeout(racer.bonusTimeout);
  }
}

/** A kart hit spins out: it lifts off, no steering (GameService's) */
const SPIN_ACTIONS: Actions = {
  [MoveAction.no_move]: true,
  [MoveAction.no_turn]: true,
};

/** The island's flat ground, a road this wide (map px) each side of the line */
const ISLAND_ROAD = 40;

/**
 * A race laid on the island (hub/race: HubRace, the same AIs) on flat ground, its
 * road ISLAND_ROAD px each side of the racing line: the AI karts and the player's,
 * left on the grid. The island's real ground (its grass, trees, slopes) is not there.
 */
export function islandRace(
  course: HubRaceCourse,
  drivers: Driver[],
  options: BenchOptions & { rules: Rules },
  racerService: RacerService
): KartReport[] {
  const points = course.racingLine.points;
  const terrain: TerrainProvider = {
    ground: () => 1,
    isWater: () => false,
    heightAt: () => 0,
  };
  racerService.terrain = terrain;
  racerService.course = {
    checkpoints: course.checkpoints,
    racingLine: course.racingLine,
  };
  const direction = course.start.direction;
  const opponents = drivers.map((driver, i) =>
    gridRacer(
      course.checkpoints,
      options.difficulty,
      driver,
      course.grid[i],
      direction,
      { ai: createAi(i, drivers.length, options.aiSkill) }
    )
  );
  const player = gridRacer(
    course.checkpoints,
    options.difficulty,
    drivers[0],
    course.grid[opponents.length] ?? course.start,
    direction,
    {}
  );
  const reports = new Map<Racer, KartReport>(
    opponents.map((racer) => [racer, emptyReport(racer)])
  );
  const speedSum = new Map<Racer, number>();
  const sliding = new Set<Racer>();
  const origin = performance.now();
  const seconds = () => Math.round((performance.now() - origin) / 100) / 10;
  const race = new HubRace(
    course,
    options.rules,
    [player, ...opponents],
    {
      applyActions: (racer, actions) => {
        const report = reports.get(racer);
        if (report) {
          options.trace?.(racer, actions, performance.now() - origin);
          countKeys(report, racer, actions);
        }
        const hits = racer.wallHits;
        applyAiActions(racerService, racer, actions);
        if (!report) {
          return;
        }
        if (racer.wallHits > hits) {
          report.events.push({
            kind: "wall",
            x: Math.round(racer.x),
            y: Math.round(racer.y),
            index: racer.ai.lineIndex,
            time: seconds(),
            speed: racer.speed,
          });
        }
        if (racer.status === RacerStatus.drifting) {
          report.driftTicks++;
          if (!sliding.has(racer)) {
            report.drifts++;
            sliding.add(racer);
          }
        } else {
          sliding.delete(racer);
        }
        speedSum.set(racer, (speedSum.get(racer) ?? 0) + Math.abs(racer.speed));
      },
      updateHeight: (racer) => racerService.updateHeight(racer),
      resetHeight: (racer) => racerService.resetHeight(racer),
      cancelDrift: (racer) => racerService.cancelDrift(racer),
      push: (racer, dx, dy) => racerService.push(racer, dx, dy),
      playerActions: () => ({}),
      heightAt: terrain.heightAt,
      ground: terrain.ground,
      isWater: terrain.isWater,
      isRoad: (x, y) =>
        points.some((p) => Math.hypot(p.x - x, p.y - y) < ISLAND_ROAD),
      carried: (racer, _now, why) => {
        const report = reports.get(racer);
        if (report) {
          report.carries++;
          report.events.push({
            kind: "carry",
            why: why === "dome" ? "wedged" : why,
            x: Math.round(racer.x),
            y: Math.round(racer.y),
            index: racer.ai.lineIndex,
            time: seconds(),
            speed: racer.speed,
          });
        }
      },
    },
    origin
  );
  racerService.obstacle = (racer, x, y) => race.blocks(racer, x, y);
  for (const racer of race.racers) {
    racerService.resetHeight(racer);
  }

  const count = course.checkpoints.length;
  const lapStart = new Map<Racer, number>();
  const lapsSeen = new Map<Racer, number>();
  const maxTicks = options.laps * MAX_LAP_SECONDS * 60;
  for (let tick = 0; tick < maxTicks; tick++) {
    options.advance(BENCH_STEP);
    const now = performance.now();
    race.tick(now);
    for (const racer of opponents) {
      const lap =
        racer.nbCheckpoint < 0 ? -1 : Math.floor(racer.nbCheckpoint / count);
      if (lap <= (lapsSeen.get(racer) ?? -1)) {
        continue;
      }
      const report = reports.get(racer);
      lapsSeen.set(racer, lap);
      if (lapStart.has(racer) && lap <= options.laps) {
        report.laps.push(now - lapStart.get(racer));
      }
      lapStart.set(racer, now);
      if (lap >= options.laps && !report.finished) {
        report.finished = true;
        report.time = now - origin;
      }
    }
    if (opponents.every((racer) => reports.get(racer).finished)) {
      break;
    }
  }
  for (const racer of opponents) {
    closeReport(reports.get(racer), racer, speedSum.get(racer) ?? 0);
  }
  racerService.terrain = null;
  racerService.obstacle = null;
  racerService.course = null;
  return [...reports.values()];
}

/** A race of AI karts on `circuit`, to the end (or the time allowed) */
export function benchRace(
  circuit: Circuit,
  drivers: Driver[],
  options: BenchOptions,
  racerService: RacerService,
  circuitService: CircuitService
): KartReport[] {
  circuitService.currentCircuit = circuit;
  circuit.racingLine ??= computeRacingLine(
    circuit.mapGrounds,
    circuit.checkpoints
  );
  const line = circuit.racingLine;
  const checkpoints = circuit.checkpoints;
  const count = checkpoints.length;
  const start = { ...circuit.startPosition, direction: circuit.direction };
  // (the player's place, the last one, left empty: as RaceService)
  const grid = gridPlaces(start, drivers.length + 1);
  const racers = drivers.map((driver, i) => {
    const racer = gridRacer(
      checkpoints,
      options.difficulty,
      driver,
      grid[i],
      circuit.direction,
      { ai: createAi(i, drivers.length, options.aiSkill) }
    );
    racer.ai.lineIndex = nearestLineIndex(racer, line);
    racerService.resetHeight(racer);
    return racer;
  });
  const reports = new Map<Racer, KartReport>(
    racers.map((racer) => [racer, emptyReport(racer)])
  );
  const respawnDelay = circuit.water?.respawnDelay ?? DEFAULT_RESPAWN_DELAY;
  const lapStart = new Map<Racer, number>();
  const lapsSeen = new Map<Racer, number>();
  const offroad = new Map<Racer, number>();
  const carried = new Map<Racer, number>();
  const wedged = new Map<Racer, { x: number; y: number; ticks: number }>();
  const stalls = new Map<Racer, Stall>();
  // GameService.missedRule: the races' rule, a checkpoint missed
  const rule = new MissedCheckpoints(line, checkpoints);
  const targets = new Map<Racer, RespawnPoint>();
  const finished = new Set<Racer>();
  const speedSum = new Map<Racer, number>();
  const sliding = new Set<Racer>();
  const origin = performance.now();
  const note = (
    racer: Racer,
    kind: BenchEvent["kind"],
    speed = racer.speed,
    why?: BenchEvent["why"]
  ) =>
    reports.get(racer).events.push({
      kind,
      why,
      x: Math.round(racer.x),
      y: Math.round(racer.y),
      index: racer.ai.lineIndex,
      time: Math.round((performance.now() - origin) / 100) / 10,
      speed: Math.round(speed * 100) / 100,
    });

  // GameService.respawn
  const respawn = (racer: Racer) => {
    racer.respawned = true;
    stalls.delete(racer);
    const point =
      targets.get(racer) ??
      respawnPoint(
        line,
        { x: racer.lastDryX, y: racer.lastDryY },
        checkpoints.indexOf(racer.checkpoint)
      );
    targets.delete(racer);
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

  const carry = (racer: Racer, now: number, why: BenchEvent["why"]) => {
    offroad.set(racer, 0);
    wedged.delete(racer);
    reports.get(racer).carries++;
    note(racer, "carry", racer.speed, why);
    racer.lastDryX = racer.x;
    racer.lastDryY = racer.y;
    racer.speed = 0;
    racer.accelerationLevel = 0;
    racerService.cancelDrift(racer);
    carried.set(racer, now);
  };

  // GameService.checkWater, checkOffroad
  const checkGround = (racer: Racer, now: number, nextBefore: number) => {
    const report = reports.get(racer);
    if (racer.airborne) {
      return;
    }
    const ground = racerService.getGround(racer.x, racer.y);
    if (racer.jumpStart < 0) {
      if (circuitService.isWater(racer.x, racer.y)) {
        report.falls++;
        note(racer, "fall");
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
    }
    const off = ground > WALL && ground < OFFROAD_GROUND;
    const before = offroad.get(racer) ?? 0;
    const ticks = off ? before + 1 : 0;
    offroad.set(racer, ticks);
    if (off) {
      report.offroadTicks++;
      if (before === 0) {
        report.offroads++;
      }
    }
    if (rule.missed(racer, nextBefore)) {
      targets.set(racer, rule.respawn(racer));
      carry(racer, now, "missed");
      return;
    }
    if (ticks >= OFFROAD_TICKS) {
      carry(racer, now, "offroad");
      return;
    }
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
    if ((spot?.ticks ?? 0) >= STUCK_TICKS) {
      carry(racer, now, "wedged");
    } else if (stalled(stalls.get(racer), progress)) {
      carry(racer, now, "stalled");
    }
  };

  const out = (racer: Racer) =>
    finished.has(racer) || carried.has(racer) || racer.fallStart >= 0;

  // GameService.updateSlipstream
  const slipstream = () => {
    const active = racers.filter((racer) => !out(racer));
    for (const racer of active) {
      const fast = racer.speed > topSpeed(racer) * DRAFT_MIN_SPEED;
      const fx = Math.sin(racer.angle);
      const fy = Math.cos(racer.angle);
      const behind =
        fast &&
        active.some((other) => {
          if (other === racer) {
            return false;
          }
          const dx = other.x - racer.x;
          const dy = other.y - racer.y;
          const ahead = dx * fx + dy * fy;
          const side = Math.abs(dx * fy - dy * fx);
          return ahead > DRAFT_NEAR && ahead < DRAFT_FAR && side < DRAFT_WIDE;
        });
      racer.draftTicks = behind
        ? racer.draftTicks + 1
        : Math.max(0, racer.draftTicks - 2);
      if (racer.draftTicks >= DRAFT_TICKS) {
        racer.draftTicks = 0;
        racerService.setBonus(racer, DRAFT_BOOST, DRAFT_BOOST_TIME);
      }
    }
  };

  // GameService's traps: on the race's clock, spinning out (HIT_SPIN), a trapdoor's
  // fall put back past it
  const startFall = (racer: Racer, now: number) => {
    if (racer.fallStart >= 0) {
      return;
    }
    reports.get(racer).falls++;
    note(racer, "fall");
    racer.fallStart = now;
    racer.respawned = false;
    racer.accelerationLevel = 0;
    racer.speed = 0;
    racerService.cancelDrift(racer);
  };
  const traps =
    options.traps && circuit.traps?.length
      ? new Traps(new Scene(), circuit.traps, {
          heightAt: (x, y) => circuitService.heightAt(x, y),
          isWall: (x, y) =>
            racerService.getGround(x, y) <= WALL &&
            !circuitService.isWater(x, y),
          hit: (racer, now) => {
            const hit = spinKart(racer, now);
            reports.get(racer).trapHits += hit ? 1 : 0;
            return hit;
          },
          hopHeight: (racer, now) => racerService.getJumpHeight(racer, now),
          active: (racer) => !carried.has(racer),
          fall: (racer, now) => {
            reports.get(racer).trapHits++;
            startFall(racer, now);
          },
          sound: () => undefined,
        })
      : null;
  racerService.obstacle = traps
    ? (racer, x, y) => traps.blocks(racer, x, y)
    : null;

  // GameService.getProgress: checkpoints crossed, how close the next one is
  const middle = (c: (typeof checkpoints)[number]) => ({
    x: (c.a.x + c.b.x) / 2,
    y: (c.a.y + c.b.y) / 2,
  });
  const progressOf = (racer: Racer) => {
    const previous =
      checkpoints[(((racer.nbCheckpoint - 1) % count) + count) % count];
    const to = middle(racer.checkpoint);
    const from = middle(previous);
    const segment = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const left = Math.hypot(to.x - racer.x, to.y - racer.y);
    return racer.nbCheckpoint + Math.min(1, Math.max(0, 1 - left / segment));
  };

  const maxTicks = options.laps * MAX_LAP_SECONDS * 60;
  for (let tick = 0; tick < maxTicks && finished.size < racers.length; tick++) {
    options.advance(BENCH_STEP);
    const now = performance.now();
    // (as GameService's standings, every few ticks)
    if (options.stretch !== undefined && tick % 10 === 0) {
      const player = racers[options.stretch];
      stretchAis(
        racers.filter((racer) => racer !== player),
        player,
        progressOf
      );
    }
    for (const racer of racers) {
      if (finished.has(racer)) {
        continue;
      }
      const report = reports.get(racer);
      const carriedSince = carried.get(racer);
      if (carriedSince !== undefined) {
        if (now - carriedSince >= CARRY_RELEASE) {
          carried.delete(racer);
          respawn(racer);
        }
        continue;
      }
      if (racer.fallStart >= 0) {
        const t = now - racer.fallStart;
        if (!racer.respawned && t >= FALL_SINK_TIME + FALL_RESPAWN_PAUSE) {
          respawn(racer);
        }
        if (t >= respawnDelay) {
          racer.fallStart = -1;
          racer.respawned = false;
        }
        continue;
      }
      const before = rule.next(racer);
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      const keys = getAiActions(racer, line, topSpeed(racer));
      const actions =
        racer.spinUntil > now
          ? SPIN_ACTIONS
          : (traps?.aiActions(racer, keys) ?? keys);
      countKeys(report, racer, actions);
      options.trace?.(racer, actions, now - origin);
      const wasDrifting = sliding.has(racer);
      const hits = racer.wallHits;
      const speed = racer.speed;
      applyAiActions(racerService, racer, actions);
      if (racer.wallHits > hits) {
        note(racer, "wall", speed);
      }
      if (racer.status === RacerStatus.drifting) {
        report.driftTicks++;
        if (!wasDrifting) {
          report.drifts++;
          sliding.add(racer);
        }
      } else {
        sliding.delete(racer);
      }
      speedSum.set(racer, (speedSum.get(racer) ?? 0) + Math.abs(racer.speed));
      racerService.updateHeight(racer);
      for (const belt of racer.airborne ? [] : (circuit.conveyors ?? [])) {
        const push = beltPush(belt, racer);
        if (push) {
          racerService.push(racer, push[0], push[1]);
        }
      }
      checkGround(racer, now, before);
    }
    bumpKarts(racers, out, (racer, dx, dy) => racerService.push(racer, dx, dy));
    traps?.tick(now, now - origin, racers, racers[0]);
    slipstream();
    // A lap from the finish line to the finish line (the grid is behind it); a kart
    // may be pushed over it by another one
    for (const racer of racers) {
      const lap =
        racer.nbCheckpoint < 0 ? -1 : Math.floor(racer.nbCheckpoint / count);
      const before = lapsSeen.get(racer) ?? -1;
      if (finished.has(racer) || lap <= before) {
        continue;
      }
      const report = reports.get(racer);
      lapsSeen.set(racer, lap);
      if (lapStart.has(racer)) {
        report.laps.push(now - lapStart.get(racer));
      }
      lapStart.set(racer, now);
      if (lap >= options.laps) {
        finished.add(racer);
        report.finished = true;
        report.time = now - origin;
      }
    }
  }

  for (const racer of racers) {
    closeReport(reports.get(racer), racer, speedSum.get(racer) ?? 0);
  }
  traps?.dispose();
  racerService.obstacle = null;
  return [...reports.values()];
}

/** A race's (or several races') karts as one line of the bench's table */
export interface BenchRow {
  karts: number;
  /** Mean lap time (s) of the laps done, the best one */
  lap: number;
  bestLap: number;
  /** Laps done out of the laps to do */
  lapsDone: number;
  lapsDue: number;
  /** Per kart and per lap due */
  wallHits: number;
  offroads: number;
  offroadTicks: number;
  falls: number;
  carries: number;
  speedShare: number;
  miniTurbos: number;
  drifts: number;
  brakeShare: number;
  bothShare: number;
  liftShare: number;
  driftShare: number;
}

export function benchRow(reports: KartReport[], laps: number): BenchRow {
  const sum = (pick: (report: KartReport) => number) =>
    reports.reduce((total, report) => total + pick(report), 0);
  const times = reports.flatMap((report) => report.laps);
  const due = reports.length * laps;
  const ticks = Math.max(
    1,
    sum((r) => r.ticks)
  );
  return {
    karts: reports.length,
    lap: times.reduce((a, b) => a + b, 0) / Math.max(1, times.length) / 1000,
    bestLap: times.length > 0 ? Math.min(...times) / 1000 : Number.NaN,
    lapsDone: times.length,
    lapsDue: due,
    wallHits: sum((r) => r.wallHits) / due,
    offroads: sum((r) => r.offroads) / due,
    offroadTicks: sum((r) => r.offroadTicks) / due,
    falls: sum((r) => r.falls) / due,
    carries: sum((r) => r.carries) / due,
    speedShare: sum((r) => r.speedShare) / reports.length,
    miniTurbos: sum((r) => r.miniTurbos) / due,
    drifts: sum((r) => r.drifts) / due,
    brakeShare: sum((r) => r.brakeTicks) / ticks,
    bothShare: sum((r) => r.bothTicks) / ticks,
    liftShare: sum((r) => r.liftTicks) / ticks,
    driftShare: sum((r) => r.driftTicks) / ticks,
  };
}
