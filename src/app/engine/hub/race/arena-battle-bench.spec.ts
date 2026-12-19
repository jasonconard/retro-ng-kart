import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CellBlocked, NavGrid, computeRacingLine } from "../../ai/racing-line";
import { loadCircuit } from "../../ai/testing/circuit-files";
import { Circuit } from "../../models/circuit";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { Point } from "../../models/point";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { CircuitService } from "../../services/circuit.service";
import { RacerService } from "../../services/racer.service";
import { TerrainProvider } from "../../terrain/terrain-provider";
import { PowerHost, Powers, PowersOptions } from "../../world/powers";
import { TunnelTerrain } from "../hub-tunnels";
import { Island } from "../island";
import { HubArena, loadArenas } from "./hub-arena-data";
import { insidePolygon } from "./hub-race-data";
import { BATTLE_END_DELAY, HubBattle } from "./hub-battle";
import {
  COUNTDOWN_DURATION,
  HubRaceHost,
  HubRaceNotice,
  LEVELS_APART,
} from "./hub-race";

/**
 * The arenas' Batailles benched without a screen, each on the island as exported (its
 * relief, its props' solids: the hub's terrain, TunnelTerrain; arenas.json's arena,
 * dome and path-finding grid) and, to compare, on its map apart (<id>.json:
 * its grounds, its relief; the same AIs and objects as game.service.ts's battle, the
 * karts' physics the same RacerService). Eight karts, all driven by the AIs (the
 * player's too: the battle ends when it is out, as in the game), the menu's rules
 * (100cc, AIs at 0.92, 3 hearts, 3 minutes); the draws seeded.
 *
 * Measured: hearts lost a minute, objects used a minute, the first knock-out's time,
 * the karts carried back by the magnet, the AIs stuck (hardly moved for long), the
 * karts found out of the dome, the starts and boxes out of it. The battle ends when
 * the player's kart (an AI's here) is knocked out: some last half a minute. Today
 * (seeds 7, 21, 42), on the island: see ISLAND_FIGURES.
 *
 *   BATTLE_BENCH=1 prints every run's figures (BATTLE_BENCH_IDLE=1: the player's kart
 *   left on its start, BATTLE_DEBUG=1: the AIs stuck, the karts carried back).
 */
interface NodeFs {
  readFileSync(path: string, encoding?: string): string | Uint8Array;
  existsSync(path: string): boolean;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env ?? {};
const VERBOSE = !!env["BATTLE_BENCH"];
/** The player's kart left on its start (the AIs alone fight) */
const IDLE = !!env["BATTLE_BENCH_IDLE"];

const BASE = "src/assets/hub/island1/";
/** The arenas benched (arenas.json's: all four are played on the island) */
const ARENAS = ["crater-arena", "ice-arena", "dojo-arena", "rooftop-arena"];
const WALL = 0.05;
const STEP = 1000 / 60;
const DURATION = 180_000;
const RULES: Rules = {
  mode: GameMode.arena,
  laps: null,
  items: true,
  difficulty: Difficulty.cc100,
  opponents: 7,
  countdown: true,
  aiSkill: 0.92,
  battle: { game: "battle", hearts: 3, duration: DURATION, crazy: false },
};
/** The ground loaded round the dome's box this much further (px) */
const AROUND = 300;
/** The seeds run (each a battle) */
const SEEDS = [7, 21, 42];
/**
 * An AI moving less than this (px) over STUCK_TIME (ms), not hit, not carried: stuck
 * (longer than the magnet waits to carry back one wedged: hub-race.ts STUCK_TICKS)
 */
const STUCK_RADIUS = 24;
const STUCK_TIME = 10_000;
/** Path-finding on the map apart: game.service.ts's cliffs */
const AI_CLIFF_SLOPE = 1;
const AI_CLIFF_MARGIN = 3;

/**
 * The thresholds, on the island (every seed's battle, every arena: ISLAND_FIGURES)
 */
const HEARTS_A_MINUTE_LEAST = 6;
const OBJECTS_A_MINUTE_LEAST = 15;
const FIRST_KO_MOST = 100_000;
const CARRIED_MOST = 8;
/** On the map apart: it ends, it fights */
const MAP_HEARTS_A_MINUTE_LEAST = 4;

/** The battle on its map apart: its AIs as game.service.ts's (a kart close by first) */
class MapBattle extends HubBattle {
  protected override readonly boxFirst = false;
}

/** The services, the sounds left out */
function testBed() {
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
}

/** A seeded draw in [0, 1) */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

/** fetch, as the game's, on the files on the disk */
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
          bytes.byteOffset + bytes.byteLength,
        );
      },
    };
  };
}

/** What a battle of the bench gave */
interface BattleFigures {
  /** Its length (ms, from the start to its end shown) */
  length: number;
  heartsLost: number;
  heartsAMinute: number;
  objects: number;
  objectsAMinute: number;
  /** Ticks a kart was found out of the dome (never: it blocks them) */
  escaped: number;
  firstKo: number | null;
  knockedOut: number;
  carried: [string, HubRaceNotice][];
  stuck: string[];
  over: boolean;
}

/** The ground the battle is played on: the island's or the map's */
interface BattleGround extends TerrainProvider {
  /** Before a kart's step (the island's levels: the one it is on) */
  attend?(h: number): void;
  isRoad(x: number, y: number): boolean;
}

for (const ARENA of ARENAS)
  describe(`The Bataille of ${ARENA}: eight AIs, on the island and on its map`, () => {
    let fs: NodeFs;
    let drivers: Driver[];

    beforeAll(async () => {
      fs = await nodeFs();
      const data = JSON.parse(
        fs.readFileSync("src/assets/json/gamedata.json", "utf8") as string,
      ) as { drivers: DriverJson[] };
      drivers = data.drivers.map((driver) => Driver.fromJson(driver));
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    it("on the island: it fights, it ends in time, no AI stuck", async () => {
      if (!fs.existsSync(`${BASE}arenas.json`)) {
        return;
      }
      vi.stubGlobal("fetch", diskFetch(fs));
      const island = await Island.load(BASE);
      const arena = (await loadArenas(`${BASE}arenas.json`)).find(
        (a) => a.id === ARENA,
      );
      if (!arena) {
        vi.unstubAllGlobals();
        return;
      }
      const [x0, y0, x1, y1] = arena.course.box;
      await island.ensureAround(
        (x0 + x1) / 2,
        (y0 + y1) / 2,
        Math.hypot(x1 - x0, y1 - y0) / 2 + AROUND,
      );
      vi.unstubAllGlobals();
      const terrain = new TunnelTerrain(island);
      const ground: BattleGround = {
        ground: (x, y) => terrain.ground(x, y),
        heightAt: (x, y) => terrain.heightAt(x, y),
        isWater: (x, y) =>
          terrain.isWater(x, y) && terrain.waterDepth(x, y) === 0,
        isRoad: (x, y) => island.isRoad(x, y) || terrain.perchedAt(x, y),
        attend: (h) => terrain.attend(h),
      };
      // (its starts and its boxes all in its dome)
      for (const point of [...arena.spawns, ...arena.itemSpots]) {
        expect(
          arena.course.dome.length >= 3 &&
            insidePolygon(arena.course.dome, point.x, point.y),
          `(${point.x}, ${point.y}) out of the dome`,
        ).toBe(true);
      }
      const all = SEEDS.map((seed) =>
        bench(arena, ground, terrain, null, seed, {
          relief: true,
          levels: LEVELS_APART,
        }),
      );
      print(`${ARENA} island`, all);
      all.forEach(check);
    }, 60_000);

    it("on its map apart (the measure to compare with)", async () => {
      if (!fs.existsSync(`src/assets/json/maps/${ARENA}.json`)) {
        return;
      }
      const circuit = await loadCircuit(ARENA);
      testBed();
      const circuitService = TestBed.inject(CircuitService);
      circuitService.currentCircuit = circuit;
      const ground: BattleGround = {
        ground: (x, y) => circuitService.getGroundValue(x, y),
        heightAt: (x, y) => circuitService.heightAt(x, y),
        isWater: (x, y) => circuitService.isWater(x, y),
        isRoad: () => false,
      };
      const arena = mapArena(circuit, ground);
      const all = SEEDS.map((seed) =>
        bench(arena, ground, null, circuit, seed, {}),
      );
      print(`${ARENA} map`, all);
      for (const figures of all) {
        expect(figures.over).toBe(true);
        expect(figures.length).toBeLessThanOrEqual(DURATION + 100);
        expect(figures.heartsAMinute).toBeGreaterThanOrEqual(
          MAP_HEARTS_A_MINUTE_LEAST,
        );
      }
    }, 60_000);

    function print(where: string, all: BattleFigures[]) {
      if (!VERBOSE) {
        return;
      }
      all.forEach((figures, i) =>
        console.log(
          `${where} seed ${SEEDS[i]}: ${JSON.stringify({
            ...figures,
            length: Math.round(figures.length / 100) / 10,
            firstKo: figures.firstKo && Math.round(figures.firstKo / 100) / 10,
            heartsAMinute: Math.round(figures.heartsAMinute * 10) / 10,
            objectsAMinute: Math.round(figures.objectsAMinute * 10) / 10,
          })}`,
        ),
      );
    }

    function check(figures: BattleFigures) {
      expect(figures.over).toBe(true);
      expect(figures.length).toBeLessThanOrEqual(DURATION + 100);
      expect(figures.heartsAMinute).toBeGreaterThanOrEqual(
        HEARTS_A_MINUTE_LEAST,
      );
      expect(figures.objectsAMinute).toBeGreaterThanOrEqual(
        OBJECTS_A_MINUTE_LEAST,
      );
      expect(figures.escaped).toBe(0);
      expect(figures.firstKo).not.toBeNull();
      expect(figures.firstKo ?? Infinity).toBeLessThan(FIRST_KO_MOST);
      expect(figures.stuck, figures.stuck.join(", ")).toEqual([]);
      expect(
        figures.carried.length,
        figures.carried.map(([n, why]) => `${n}: ${why}`).join(", "),
      ).toBeLessThanOrEqual(CARRIED_MOST);
    }

    /**
     * The arena on its map apart as the island's are given (hub-arena-data.ts): its
     * starts, its boxes, its respawn ring the map's racing line, a dome round the whole
     * map (its own walls are its borders), game.service.ts's path-finding grid
     */
    function mapArena(circuit: Circuit, ground: BattleGround): HubArena {
      const cliffs: CellBlocked = (cx, cy, size) => {
        const samples = 4;
        const from = { x: cx - AI_CLIFF_MARGIN, y: cy - AI_CLIFF_MARGIN };
        const step = (size + 2 * AI_CLIFF_MARGIN) / samples;
        for (let i = 0; i <= samples; i++) {
          for (let j = 0; j <= samples; j++) {
            const x = from.x + i * step;
            const y = from.y + j * step;
            const h = ground.heightAt(x, y);
            if (
              (i < samples &&
                Math.abs(ground.heightAt(x + step, y) - h) >
                  step * AI_CLIFF_SLOPE) ||
              (j < samples &&
                Math.abs(ground.heightAt(x, y + step) - h) >
                  step * AI_CLIFF_SLOPE)
            ) {
              return true;
            }
          }
        }
        return false;
      };
      const line = computeRacingLine(
        circuit.mapGrounds,
        circuit.checkpoints,
        cliffs,
      );
      const spawns = circuit.spawns ?? [];
      const w = circuit.width;
      const h = circuit.height;
      const dome = [
        { x: -50, y: -50 },
        { x: w + 50, y: -50 },
        { x: w + 50, y: h + 50 },
        { x: -50, y: h + 50 },
      ];
      const middle = circuit.arena ?? { x: w / 2, y: h / 2, radius: w / 3 };
      return {
        id: circuit.id,
        name: circuit.name,
        arena: { ...middle },
        spawns,
        itemSpots: circuit.itemSpots ?? [],
        bases: [
          { x: middle.x - middle.radius * 0.8, y: middle.y },
          { x: middle.x + middle.radius * 0.8, y: middle.y },
        ],
        course: {
          id: circuit.id,
          name: circuit.name,
          start: {
            x: spawns[0].x,
            y: spawns[0].y,
            direction: spawns[0].direction,
          },
          grid: spawns.map(({ x, y }) => ({ x, y })),
          checkpoints: [],
          racingLine: line,
          boxes: [],
          music: null,
          musicVolume: 0.5,
          dome,
          box: [-50, -50, w + 50, h + 50],
          over: [],
          mapLine: dome,
        },
        navOrigin: { x: 0, y: 0 },
        nav: () => new NavGrid(circuit.mapGrounds, cliffs),
      };
    }

    /** A battle run to its end: what it gave */
    function bench(
      arena: HubArena,
      ground: BattleGround,
      terrain: TerrainProvider | null,
      map: Circuit | null,
      seed: number,
      options: PowersOptions,
    ): BattleFigures {
      vi.spyOn(Math, "random").mockImplementation(seeded(seed));
      vi.useFakeTimers({
        toFake: ["setTimeout", "clearTimeout", "performance"],
      });
      testBed();
      const racerService = TestBed.inject(RacerService);
      if (terrain) {
        racerService.terrain = terrain;
      } else if (map) {
        // (the map apart: CircuitService's own, as in the game)
        TestBed.inject(CircuitService).currentCircuit = map;
      }
      const course = arena.course;
      racerService.course = {
        checkpoints: course.checkpoints,
        racingLine: course.racingLine,
      };
      // (every kart an AI: the player's too, in the grid's last place, as in the game)
      const count = RULES.opponents + 1;
      const racers = Array.from({ length: count }, (_, k) => {
        // (the player first, on the last start)
        const i = k === 0 ? count - 1 : k - 1;
        return gridRacer(
          course.checkpoints,
          RULES.difficulty,
          drivers[k],
          course.grid[i],
          arena.spawns[i].direction,
          { ai: IDLE && k === 0 ? null : createAi(i, count, RULES.aiSkill) },
        );
      });
      let heartsLost = 0;
      let firstKo: number | null = null;
      let objects = 0;
      const carried: [string, HubRaceNotice][] = [];
      const host: HubRaceHost = {
        applyActions: (racer, actions) => {
          ground.attend?.(racer.h);
          for (const action of [
            MoveAction.go_backward,
            MoveAction.go_forward,
          ]) {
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
          ground.attend?.(racer.h);
          racerService.updateHeight(racer);
        },
        resetHeight: (racer) => racerService.resetHeight(racer),
        cancelDrift: (racer) => racerService.cancelDrift(racer),
        push: (racer, dx, dy) => {
          ground.attend?.(racer.h);
          racerService.push(racer, dx, dy);
        },
        setBonus: (racer, amount, duration) =>
          racerService.setBonus(racer, amount, duration),
        playerActions: () => ({}),
        heightAt: (x, y) => ground.heightAt(x, y),
        ground: (x, y) => ground.ground(x, y),
        isWater: (x, y) => ground.isWater(x, y),
        sink: (racer) => racerService.sink(racer),
        isRoad: (x, y) => ground.isRoad(x, y),
        carried: (racer, _now, why) => {
          carried.push([racer.driver.id, why]);
          if (env["BATTLE_DEBUG"]) {
            console.log(
              "CARRY",
              racer.driver.id,
              why,
              Math.round(racer.x),
              Math.round(racer.y),
              "h",
              racer.h.toFixed(1),
              "ground",
              ground.ground(racer.x, racer.y).toFixed(2),
              "speed",
              racer.speed.toFixed(2),
            );
          }
        },
      };
      const start = performance.now();
      const run = new (map ? MapBattle : HubBattle)(
        arena,
        RULES,
        racers,
        {
          ...host,
          heartLost: () => heartsLost++,
          knockedOut: (_racer, at) => {
            firstKo ??= at - run.startTime;
          },
        },
        start,
      );
      racerService.obstacle = (racer, x, y) => run.blocks(racer, x, y);
      for (const racer of racers) {
        racerService.resetHeight(racer);
      }
      const powerHost: PowerHost = {
        heightAt: (x, y) => ground.heightAt(x, y),
        isWall: (x, y) =>
          run.outside(x, y) ||
          (ground.ground(x, y) <= WALL && !ground.isWater(x, y)),
        barrier: (x, y) => run.outside(x, y),
        setBonus: (racer, amount, duration) =>
          racerService.setBonus(racer, amount, duration),
        push: (racer, dx, dy) => run.push(racer, dx, dy),
        rankOf: (racer) => run.rankOf(racer),
        swap: (a, b) => run.swap(a, b),
        onHit: (racer, at, by) => run.hit(racer, by, at),
        sound: () => undefined,
      };
      const powers = new Powers(new Scene(), run.active, powerHost, null, {
        spots: arena.itemSpots,
        battle: true,
        ...options,
      });
      const use = powers.use.bind(powers);
      powers.use = (racer, at, aim) => {
        if (powers.ready(racer, at)) {
          objects++;
        }
        use(racer, at, aim);
      };
      run.items = powers;
      run.boxes = (at) => powers.availableBoxes(at);

      // (each AI's place every STUCK_TIME: one hardly moved, not carried, stuck)
      const last = new Map<Racer, Point & { at: number; hits: number }>();
      const hitsOf = new Map<Racer, number>();
      const stuck = new Set<string>();
      const ticks =
        (COUNTDOWN_DURATION + DURATION + BATTLE_END_DELAY) / STEP + 60;
      let overAt = 0;
      let escaped = 0;
      for (let t = 0; t < ticks && !run.result; t++) {
        vi.advanceTimersByTime(STEP);
        const now = performance.now();
        run.tick(now);
        if (run.over && !overAt) {
          overAt = now;
        }
        if (now < run.startTime || run.over) {
          continue;
        }
        escaped += run.active.filter((racer) =>
          run.outside(racer.x, racer.y),
        ).length;
        for (const racer of run.active) {
          if (!racer.ai) {
            continue;
          }
          const hits =
            (hitsOf.get(racer) ?? 0) + (racer.spinUntil > now ? 1 : 0);
          hitsOf.set(racer, hits);
          const seen = last.get(racer);
          if (!seen || run.carrying(racer) || racer.fallStart >= 0) {
            last.set(racer, { x: racer.x, y: racer.y, at: now, hits });
            continue;
          }
          if (Math.hypot(racer.x - seen.x, racer.y - seen.y) > STUCK_RADIUS) {
            last.set(racer, { x: racer.x, y: racer.y, at: now, hits });
          } else if (now - seen.at > STUCK_TIME && hits === seen.hits) {
            stuck.add(
              `${racer.driver.id} at (${Math.round(racer.x)}, ${Math.round(racer.y)})`,
            );
            if (env["BATTLE_DEBUG"]) {
              const r = run as unknown as {
                goals: Map<Racer, unknown>;
                paths: Map<Racer, Point[]>;
              };
              const g = r.goals.get(racer) as
                | { kind: string; x?: number; y?: number; racer?: Racer }
                | undefined;
              console.log(
                "STUCK",
                racer.driver.id,
                Math.round(racer.x),
                Math.round(racer.y),
                "speed",
                racer.speed.toFixed(2),
                "rot",
                racer.rotation.toFixed(0),
                "h",
                racer.h.toFixed(1),
                "ground",
                ground.ground(racer.x, racer.y).toFixed(2),
                "goal",
                g?.kind,
                g?.racer?.driver.id ??
                  `${Math.round(g?.x ?? 0)},${Math.round(g?.y ?? 0)}`,
                g?.racer
                  ? `${Math.round(g.racer.x)},${Math.round(g.racer.y)}`
                  : "",
                "path",
                r.paths.get(racer)?.length,
                "recover",
                racer.ai?.recoverTicks,
                "power",
                racer.power,
                "t",
                Math.round((now - run.startTime) / 1000),
              );
            }
            last.set(racer, { x: racer.x, y: racer.y, at: now, hits });
          }
        }
      }
      const length = (overAt || performance.now()) - run.startTime;
      const knockedOut = racers.filter((racer) => racer.outAt >= 0).length;
      powers.dispose?.();
      racerService.terrain = null;
      racerService.obstacle = null;
      racerService.course = null;
      vi.useRealTimers();
      vi.restoreAllMocks();
      return {
        length,
        heartsLost,
        heartsAMinute: heartsLost / (Math.max(1, length) / 60_000),
        objects,
        objectsAMinute: objects / (Math.max(1, length) / 60_000),
        escaped,
        firstKo,
        knockedOut,
        carried,
        stuck: [...stuck],
        over: run.result !== null,
      };
    }
  });
