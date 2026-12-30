import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Actions, normalizeAngle } from "../../ai/ai-driver";
import { createArenaMode } from "../../arena/arena-games";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { TunnelTerrain } from "../hub-tunnels";
import { Island } from "../island";
import { HubArena, loadArenas } from "./hub-arena-data";
import { HubBattle } from "./hub-battle";
import { islandArenaHost } from "./hub-arena-game";
import { COUNTDOWN_DURATION, HubRaceHost } from "./hub-race";

/**
 * The Survie out of its safe zone (the player asked: "out of the dome, you die in
 * ~5 s, even zigzagging"): the player's kart driven by the bench out of the zone, its
 * time there before crushed, in each of the four arenas, against the 7 AIs as the
 * menu plays them (100cc, AIs at 0.92, 3 minutes). The game seen at its end (its
 * clock moved on OFFSET: the safe zone at its smallest, the meteors at their
 * fastest), the kart outside from the start, driving:
 *
 *   - tour: round the zone, on a ring (the player's "tourner en rond hors du dôme")
 *   - cercle: on the ring, then full lock, on and on (a tight circle)
 *   - zigzag: round the ring, ±50° left and right, every 0.3 to 0.7 s
 *   - droit: straight lines, turning at the dome's edge onto the next one
 *
 * Measured: its time outside before crushed (s; CAP if never; the AIs not crushed
 * meanwhile, the game on). And whole games (no kart driven by the bench, the zone
 * shrinking as it does): their length, the AIs crushed out of the zone. ARENA_SURVIVAL_BENCH=<file> appends the figures to that file;
 * ARENA_SURVIVAL_SEEDS=1,2,3 the seeds run (default: 1 to 4).
 */
interface NodeFs {
  readFileSync(path: string, encoding?: string): string | Uint8Array;
  existsSync(path: string): boolean;
  appendFileSync(path: string, data: string): void;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env ?? {};
const OUT = env["ARENA_SURVIVAL_BENCH"] ?? "";
const SEEDS = (env["ARENA_SURVIVAL_SEEDS"] ?? "1,2,3,4")
  .split(",")
  .map(Number)
  .filter(Number.isFinite);

const BASE = "src/assets/hub/island1/";
const ARENAS = [
  "crater-arena",
  "ice-arena",
  "dojo-arena",
  "rooftop-arena",
  "stadium-arena",
];
const DRIVES = ["tour", "cercle", "zigzag", "droit"] as const;
type Drive = (typeof DRIVES)[number];
const WALL = 0.05;
const STEP = 1000 / 60;
const DURATION = 180_000;
/** The game's clock moved on: the safe zone at its smallest (80 % of the time) */
const OFFSET = DURATION * 0.8;
const MIN_RADIUS = 70;
/** Benched this long outside at most (s) */
const CAP = 30;
const AROUND = 300;
/** The ring the kart drives on (share of the arena's radius) */
const RING = 0.62;
/** The goal: ~5 s outside on average (each drive's), 8 s at most (each run) */
const MEAN_MOST = 6.5;
const MOST = 8;
/** A whole game: the AIs crushed out of the safe zone, at most */
const AI_OUTSIDE_MOST = 2;

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

function diskFetch(fs: NodeFs) {
  return async (url: string) => {
    const ok = fs.existsSync(url);
    return {
      ok,
      json: async () =>
        ok ? JSON.parse(fs.readFileSync(url, "utf8") as string) : [],
      arrayBuffer: async () => {
        const bytes = fs.readFileSync(url) as Uint8Array;
        return bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        );
      },
    };
  };
}

function rules(): Rules {
  return {
    mode: GameMode.arena,
    laps: null,
    items: false,
    difficulty: Difficulty.cc100,
    opponents: 7,
    countdown: true,
    aiSkill: 0.92,
    battle: { game: "survival", hearts: 3, duration: DURATION, crazy: false },
  };
}

/** Forward, turned toward a heading (degrees, the karts' own: x sin, y cos) */
function steer(racer: Racer, heading: number): Actions {
  const diff = normalizeAngle(heading - racer.rotation);
  return {
    [MoveAction.go_forward]: true,
    [MoveAction.turn_left]: diff > 3,
    [MoveAction.turn_right]: diff < -3,
    [MoveAction.no_turn]: Math.abs(diff) <= 3,
  };
}

const deg = (dx: number, dy: number) => (Math.atan2(dx, dy) * 180) / Math.PI;

/** The bench's driver: a drive, its own draws (the game's untouched) */
function driver(drive: Drive, seed: number) {
  const draw = seeded(seed * 7919 + 1);
  let side = 1;
  let switchAt = 0;
  let locked = false;
  let heading: number | null = null;
  let steps = 0;
  return (racer: Racer, x: number, y: number, radius: number): Actions => {
    steps++;
    const dx = racer.x - x;
    const dy = racer.y - y;
    const d = Math.hypot(dx, dy);
    const ring = radius * RING;
    // (round the ring: a point ahead on it, counter-clockwise)
    const a = Math.atan2(dy, dx) + 0.5;
    const orbit = deg(
      x + Math.cos(a) * ring - racer.x,
      y + Math.sin(a) * ring - racer.y
    );
    switch (drive) {
      case "tour": {
        return steer(racer, orbit);
      }
      case "cercle": {
        if (!locked && steps > 90 && Math.abs(d - ring) < 25) {
          locked = true;
        }
        if (!locked) {
          return steer(racer, orbit);
        }
        return {
          [MoveAction.go_forward]: true,
          [MoveAction.turn_left]: true,
        };
      }
      case "zigzag": {
        if (steps >= switchAt) {
          side = -side;
          switchAt = steps + 18 + Math.floor(draw() * 24);
        }
        return steer(racer, orbit + side * 50);
      }
      case "droit": {
        if (heading === null || d > radius * 0.82 || d < radius * 0.45) {
          // (the next line: round the zone, tilted inward at the edge, outward near it)
          const tilt = d > radius * 0.6 ? 0.6 : -0.6;
          const ux = dx / (d || 1);
          const uy = dy / (d || 1);
          const next = deg(
            -uy * Math.cos(tilt) - ux * Math.sin(tilt),
            ux * Math.cos(tilt) - uy * Math.sin(tilt)
          );
          if (
            heading === null ||
            Math.abs(normalizeAngle(next - heading)) > 25
          ) {
            heading = next;
          }
        }
        return steer(racer, heading);
      }
    }
  };
}

interface OutsideFigures {
  /** s outside before crushed (CAP: never); null: the game over first (the AIs all crushed) */
  outside: number | null;
  crushed: boolean;
  /** The AIs crushed out of the safe zone, in all */
  aiOutside: number;
  aiCrushed: number;
  /** The kart's distance to the zone's middle: its least, its most (map pixels) */
  span: [number, number];
  /** A whole game: its length (s), its karts in play at the end, over */
  length: number;
  survivors: number;
  over: boolean;
}

describe.each(ARENAS)("Survie hors de la zone, %s", (ARENA) => {
  let fs: NodeFs;
  let drivers: Driver[];
  let island: Island | null = null;
  let arena: HubArena | undefined;
  let terrain: TunnelTerrain | null = null;

  beforeAll(async () => {
    fs = await nodeFs();
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8") as string
    ) as { drivers: DriverJson[] };
    drivers = data.drivers.map((d) => Driver.fromJson(d));
    if (!fs.existsSync(`${BASE}arenas.json`)) {
      return;
    }
    vi.stubGlobal("fetch", diskFetch(fs));
    island = await Island.load(BASE);
    arena = (await loadArenas(`${BASE}arenas.json`)).find(
      (a) => a.id === ARENA
    );
    if (arena) {
      const [x0, y0, x1, y1] = arena.course.box;
      await island.ensureAround(
        (x0 + x1) / 2,
        (y0 + y1) / 2,
        Math.hypot(x1 - x0, y1 - y0) / 2 + AROUND
      );
      terrain = new TunnelTerrain(island);
    }
    vi.unstubAllGlobals();
  }, 240_000);

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each(DRIVES)(
    "%s : écrasé en ~5 s hors de la zone",
    (drive) => {
      if (!island || !arena || !terrain) {
        return;
      }
      island.zoneGrip =
        arena.grip < 1 ? { box: arena.course.box, grip: arena.grip } : null;
      const times: number[] = [];
      const spans: [number, number][] = [];
      for (const seed of SEEDS) {
        const figures = bench(arena, island, terrain, drive, seed);
        if (figures.outside !== null) {
          times.push(figures.outside);
        }
        spans.push(figures.span);
      }
      const mean = times.reduce((s, t) => s + t, 0) / times.length;
      if (OUT) {
        fs.appendFileSync(
          OUT,
          `${ARENA} ${drive}: ${JSON.stringify({
            mean: Math.round(mean * 10) / 10,
            most: Math.max(...times),
            times,
            spans,
          })}\n`
        );
      }
      expect(mean, `${drive}: ${times.join(", ")}`).toBeLessThanOrEqual(
        MEAN_MOST
      );
      expect(
        Math.max(...times),
        `${drive}: ${times.join(", ")}`
      ).toBeLessThanOrEqual(MOST);
      island.zoneGrip = null;
    },
    480_000
  );

  it("une partie entière : elle finit, les IA ne meurent pas hors de la zone", () => {
    if (!island || !arena || !terrain) {
      return;
    }
    island.zoneGrip =
      arena.grip < 1 ? { box: arena.course.box, grip: arena.grip } : null;
    for (const seed of SEEDS) {
      const figures = bench(arena, island, terrain, null, seed);
      if (OUT) {
        fs.appendFileSync(
          OUT,
          `${ARENA} partie seed ${seed}: ${JSON.stringify({
            length: figures.length,
            survivors: figures.survivors,
            aiCrushed: figures.aiCrushed,
            aiOutside: figures.aiOutside,
          })}\n`
        );
      }
      expect(figures.over, `seed ${seed}`).toBe(true);
      // (the AIs keep to the zone: hardly ever crushed out of it)
      expect(figures.aiOutside, `seed ${seed}`).toBeLessThanOrEqual(
        AI_OUTSIDE_MOST
      );
    }
    island.zoneGrip = null;
  }, 900_000);

  function bench(
    arena: HubArena,
    island: Island,
    terrain: TunnelTerrain,
    drive: Drive | null,
    seed: number
  ): OutsideFigures {
    vi.spyOn(Math, "random").mockImplementation(seeded(seed));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            playSound: () => undefined,
            stopSound: () => undefined,
            setSound: () => undefined,
            setVolumes: () => undefined,
          },
        },
      ],
    });
    const racerService = TestBed.inject(RacerService);
    racerService.terrain = terrain;
    const game = rules();
    const course = arena.course;
    racerService.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
    const count = game.opponents + 1;
    const racers = Array.from({ length: count }, (_, k) => {
      const i = k === 0 ? count - 1 : k - 1;
      return gridRacer(
        course.checkpoints,
        game.difficulty,
        drivers[(k + seed) % drivers.length],
        course.grid[i],
        arena.spawns[i].direction,
        // (the player's kart: the bench's; a whole game: an AI)
        { ai: k === 0 && drive ? null : createAi(i, count, game.aiSkill) }
      );
    });
    const player = racers[0];
    const { x: cx, y: cy, radius } = arena.arena;
    const drives = drive ? driver(drive, seed) : null;
    const attend = (h: number) => terrain.attend(h);
    const host: HubRaceHost = {
      applyActions: (racer, actions) => {
        attend(racer.h);
        for (const action of [MoveAction.go_backward, MoveAction.go_forward]) {
          if (actions[action]) {
            racerService.move(racer, action);
          }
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
        racerService.driftTurbo(racer);
      },
      updateHeight: (racer) => {
        attend(racer.h);
        racerService.updateHeight(racer);
      },
      resetHeight: (racer) => racerService.resetHeight(racer),
      cancelDrift: (racer) => racerService.cancelDrift(racer),
      push: (racer, dx, dy) => {
        attend(racer.h);
        racerService.push(racer, dx, dy);
      },
      setBonus: (racer, amount, duration) =>
        racerService.setBonus(racer, amount, duration),
      playerActions: () => drives?.(player, cx, cy, radius) ?? {},
      heightAt: (x, y) => terrain.heightAt(x, y),
      ground: (x, y) => terrain.ground(x, y),
      isWater: (x, y) =>
        terrain.isWater(x, y) && terrain.waterDepth(x, y) === 0,
      sink: (racer) => racerService.sink(racer),
      isRoad: (x, y) => island.isRoad(x, y) || terrain.perchedAt(x, y),
      carried: () => undefined,
    };
    const start = performance.now();
    const run = new HubBattle(arena, game, racers, host, start);
    if (!drive) {
      // (a whole game watched to its end: the player's kart, an AI, crushed doesn't end it)
      run.humans = new Set([{ outAt: -1 } as Racer]);
    }
    racerService.obstacle = (racer, x, y) => run.blocks(racer, x, y);
    for (const racer of racers) {
      racerService.resetHeight(racer);
    }
    const level = racers[0].h;
    const islandHost = islandArenaHost(run, {
      scene: new Scene(),
      heightAt: (x, y) => terrain.at(level, () => terrain.heightAt(x, y)),
      open: (x, y) => !run.outside(x, y) && terrain.ground(x, y) > WALL,
      sound: () => undefined,
      boost: (racer, amount, duration) =>
        racerService.setBonus(racer, amount, duration),
    });
    // (the game's clock moved on: its zone at its smallest from the start)
    const offset = drive ? OFFSET : 0;
    const elapsed = (now: number) => Math.max(0, now - run.startTime) + offset;
    const mode = createArenaMode(game.battle!, {
      ...islandHost,
      elapsed,
      // (the kart's time out of the zone: the AIs not crushed, the game on to its end)
      knockOut: (racer, now) => {
        if (!drive || racer === player) {
          run.knockOut(racer, now);
        }
      },
    });
    run.play(mode);
    let safe = radius;
    const outside = (racer: Racer) =>
      Math.hypot(racer.x - cx, racer.y - cy) > safe;
    const wasOut = new Set<Racer>();
    const counted = new Set<Racer>();
    let outSteps = 0;
    let aiOutside = 0;
    let aiCrushed = 0;
    let near = Infinity;
    let far = 0;
    const ticks = (COUNTDOWN_DURATION + DURATION) / STEP;
    for (
      let t = 0;
      t < ticks && !run.result && (!drive || player.outAt < 0);
      t++
    ) {
      vi.advanceTimersByTime(STEP);
      const now = performance.now();
      // (the safe zone's radius now: survival.ts's)
      safe =
        radius -
        (radius - MIN_RADIUS) * Math.min(1, elapsed(now) / (DURATION * 0.8));
      wasOut.clear();
      for (const racer of run.active) {
        if (outside(racer)) {
          wasOut.add(racer);
        }
      }
      run.tick(now);
      if (now < run.startTime) {
        continue;
      }
      for (const racer of racers) {
        if (
          (racer !== player || !drive) &&
          racer.outAt >= 0 &&
          !counted.has(racer)
        ) {
          counted.add(racer);
          aiCrushed++;
          aiOutside += wasOut.has(racer) ? 1 : 0;
        }
      }
      if (outside(player) || wasOut.has(player)) {
        outSteps++;
      }
      const d = Math.hypot(player.x - cx, player.y - cy);
      near = Math.min(near, d);
      far = Math.max(far, d);
      if (drive && outSteps * STEP >= CAP * 1000) {
        break;
      }
    }
    const crushed = player.outAt >= 0;
    const survivors = racers.filter((racer) => racer.outAt < 0).length;
    run.play(null);
    racerService.terrain = null;
    racerService.obstacle = null;
    racerService.course = null;
    vi.useRealTimers();
    vi.restoreAllMocks();
    return {
      outside: crushed
        ? Math.round((outSteps * STEP) / 100) / 10
        : outSteps * STEP >= CAP * 1000
          ? CAP
          : null,
      crushed,
      aiOutside,
      aiCrushed,
      span: [Math.round(near), Math.round(far)],
      length: Math.round(length * 10) / 10,
      survivors,
      over: run.result !== null,
    };
  }
});
