import { openPilots } from "../../race/pilot-locks";
import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { Point } from "../../models/point";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { ArenaGame, Difficulty, GameMode, Rules } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { PowerHost, Powers } from "../../world/powers";
import { BombHud, DestructionHud } from "../../arena/arena-hud";
import { PaintMode } from "../../arena/paint";
import { SurvivalMode } from "../../arena/survival";
import { VIRUS_BOX_RESPAWN } from "../../arena/virus";
import { TunnelTerrain } from "../hub-tunnels";
import { Island } from "../island";
import { HubArena, loadArenas } from "./hub-arena-data";
import { BATTLE_END_DELAY, HubBattle } from "./hub-battle";
import { islandGamePowers, playIslandGame } from "./hub-arena-game";
import { COUNTDOWN_DURATION, HubRaceHost, LEVELS_APART } from "./hub-race";

/**
 * The arenas' games (Survie, Bombe, Épidémie, Zone, Drapeau, Peinture) benched on the island
 * without a screen, each in each of the four arenas as exported (the island's relief
 * and props' solids: TunnelTerrain; arenas.json's floor, dome, places, bases and
 * path-finding grid), as the hub plays them (hub-arena-game.ts plugging engine/arena's
 * games into hub-battle.ts). Eight karts, all driven by the AIs (the player's too),
 * the menu's rules (100cc, AIs at 0.92, 7 rivals, 3 minutes, normal objects where the
 * game has some, the bomb with no time limit); the draws seeded.
 *
 * Measured: the game's end (its own or the time's), its winner and scores, the AIs
 * stuck (hardly moved for STUCK_TIME, not carried), the karts out of the dome, the
 * karts carried back by the magnet; and each game's own: the meteors' victims, the
 * bomb's passes, the contaminated, the zones taken, the captures, the floor painted
 * (the Peinture: its coverage, each team's share, the time each kart spent slowed on
 * the rivals' paint).
 *
 *   ARENA_GAMES_BENCH=<file> appends every run's figures to that file (a line each);
 *   ARENA_GAMES_ONLY=bomb,flag the games run; ARENA_GAMES_SEEDS=7,21,42 the seeds run (default: 7, one run of each game in
 *   each arena)
 *   ARENA_GAMES_PLAIN=1 the pilots without their talents (race/talents.ts), to compare;
 *   ARENA_GAMES_NIGHT=1 at night (Luna Star's)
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
const OUT = env["ARENA_GAMES_BENCH"] ?? "";
const PLAIN = env["ARENA_GAMES_PLAIN"] === "1";
const NIGHT = env["ARENA_GAMES_NIGHT"] === "1";
const SEEDS = (env["ARENA_GAMES_SEEDS"] ?? "7")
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
const GAMES = (
  env["ARENA_GAMES_ONLY"] ?? "survival,bomb,virus,zone,flag,paint,destruction"
).split(",") as ArenaGame[];
const WALL = 0.05;
const STEP = 1000 / 60;
const DURATION = 180_000;
/** The Peinture's default time limit (the menu's) */
const PAINT_DURATION = 120_000;
/** Destruction : trois manches jusqu'au bout, la zone fermée (ms) */
const DESTRUCTION_MOST = 3 * 200_000;
/** The bomb has no time limit: benched this long at most */
const BOMB_MOST = 120_000;
const AROUND = 300;
const STUCK_RADIUS = 24;
const STUCK_TIME = 10_000;
const CARRIED_MOST = 10;
const CARRIED_MOST_PAINT_ICE = 20;

/** The menu's rules of a game (MenuStateService.arenaRules, its defaults) */
function rulesOf(game: ArenaGame): Rules {
  const items =
    game === "zone" || game === "flag" || game === "paint" || game === "virus";
  return {
    mode: GameMode.arena,
    laps: null,
    items,
    difficulty: game === "destruction" ? Difficulty.cc200 : Difficulty.cc100,
    opponents: 7,
    countdown: true,
    aiSkill: 0.92,
    battle: {
      game,
      hearts: 3,
      duration:
        game === "bomb" || game === "destruction"
          ? 0
          : game === "paint"
            ? PAINT_DURATION
            : DURATION,
      crazy: false,
    },
  };
}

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

/** What a game of the bench gave */
interface GameFigures {
  /** s, from the start to its end shown */
  length: number;
  over: boolean;
  /** Its end: its own (a bomb gone off, everyone contaminated, 5 points...) or time */
  timeUp: boolean;
  title: string;
  /** The first of its scores, its score */
  winner: string;
  /** Everyone, the first first */
  order: string[];
  /** The game's own figure (see GAME_FIGURE) */
  figure: number;
  escaped: number;
  carried: number;
  stuck: string[];
  /** The Peinture: the floor painted (%), the blues' and the reds' shares (%) */
  coverage?: number;
  shares?: [number, number];
  /** ...the karts' time on the rivals' paint, on their own (% of their time) */
  slowed?: number;
  faster?: number;
  /** The Épidémie: the healthy karts' mean time before contaminated (s; patient
   * zero aside, the healthy to the end counted to the end), the healthy at the end */
  healthyLife?: number;
  healthyEnd?: number;
  /** ...the karts contaminated by a potion's puddle */
  byPotion?: number;
  /** The Survie: the karts' mean time before crushed (s; the survivors counted to
   * the end), the survivors at the end; the meteors aimed at a kart landed (those
   * whose kart was still in play), within its blast, within twice it (%) */
  life?: number;
  survivors?: number;
  shots?: number;
  shotsHit?: number;
  shotsNear?: number;
  /** Destruction : points/manches/tête-à-queue/épaves de chacun, chaque manche (s) */
  scores?: string[];
  roundsAt?: number[];
}

/** Each game's own figure, its name in the report */
const GAME_FIGURE: Record<string, string> = {
  survival: "karts écrasés",
  bomb: "passes de la bombe",
  virus: "contaminés",
  zone: "zones prises",
  flag: "prises",
  paint: "sol peint (%)",
  destruction: "épaves",
};

describe.each(ARENAS)("Jeux d'arène sur l'île, %s", (ARENA) => {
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
    // (as in a game: the pilots still to win left out)
    drivers = openPilots(data.drivers)
      .map((driver) => Driver.fromJson(driver))
      .map((driver) =>
        PLAIN
          ? new Driver({ ...driver, id: `${driver.id}-plain` } as Driver)
          : driver
      );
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

  it.each(GAMES)(
    "%s: it ends with a winner, no AI stuck, nobody out of the dome",
    (game) => {
      if (!island || !arena || !terrain) {
        return;
      }
      island.zoneGrip =
        arena.grip < 1 ? { box: arena.course.box, grip: arena.grip } : null;
      let moved = 0;
      // (a game of flags without one taken comes one time in ten on the rooftop, with
      // the pilots' talents or not, 2026-12-26: two others tried before it counts)
      const seeds =
        game === "flag" ? [...SEEDS, SEEDS[0] + 1009, SEEDS[0] + 2003] : SEEDS;
      for (const [k, seed] of seeds.entries()) {
        if (k >= SEEDS.length && moved > 0) {
          break;
        }
        const figures = bench(arena, island, terrain, game, seed);
        if (OUT) {
          fs.appendFileSync(
            OUT,
            `${ARENA} ${game} seed ${seed}: ${JSON.stringify({
              ...figures,
              [GAME_FIGURE[game]]: figures.figure,
            })}\n`
          );
        }
        expect(figures.over, `${game} seed ${seed}`).toBe(true);
        expect(figures.escaped).toBe(0);
        expect(figures.stuck, figures.stuck.join(", ")).toEqual([]);
        // (the Peinture on the rink's ice: its AIs roam all of its floor, up to its
        // fences, sliding: carried back more often, the game's net, never stuck)
        const carriedMost =
          game === "paint" && arena.grip < 1
            ? CARRIED_MOST_PAINT_ICE
            : CARRIED_MOST;
        expect(figures.carried).toBeLessThanOrEqual(carriedMost);
        // (each game played: its own figure moved; the Bombe's first holder may
        // keep it to the end of its 10 s fuse, a game of its own; the flags, above: the
        // seeds' sum)
        if (game !== "bomb" && game !== "flag") {
          expect(figures.figure, GAME_FIGURE[game]).toBeGreaterThan(0);
        }
        if (game === "paint") {
          // (2 min: much of the floor painted, not all of it)
          expect(figures.coverage, "sol peint").toBeGreaterThan(30);
          expect(figures.coverage, "sol peint").toBeLessThan(95);
        }
        moved += figures.figure;
      }
      expect(moved, GAME_FIGURE[game]).toBeGreaterThan(0);
      island.zoneGrip = null;
    },
    480_000
  );

  function bench(
    arena: HubArena,
    island: Island,
    terrain: TunnelTerrain,
    game: ArenaGame,
    seed: number
  ): GameFigures {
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
    const rules = rulesOf(game);
    const course = arena.course;
    racerService.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
    const count = rules.opponents + 1;
    const racers = Array.from({ length: count }, (_, k) => {
      const i = k === 0 ? count - 1 : k - 1;
      return gridRacer(
        course.checkpoints,
        rules.difficulty,
        // (the drivers turned with the seed: no team, no place, always the same pilots)
        drivers[(k + seed) % drivers.length],
        course.grid[i],
        arena.spawns[i].direction,
        { ai: createAi(i, count, rules.aiSkill) }
      );
    });
    let carried = 0;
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
      playerActions: () => ({}),
      starlit: () => NIGHT,
      heightAt: (x, y) => terrain.heightAt(x, y),
      ground: (x, y) => terrain.ground(x, y),
      isWater: (x, y) =>
        terrain.isWater(x, y) && terrain.waterDepth(x, y) === 0,
      sink: (racer) => racerService.sink(racer),
      isRoad: (x, y) => island.isRoad(x, y) || terrain.perchedAt(x, y),
      carried: () => carried++,
    };
    const start = performance.now();
    const run = new HubBattle(arena, rules, racers, host, start);
    if (game === "survival") {
      // (the Survie watched to its end: the player's kart, an AI here, crushed
      // doesn't end it; one kart left or the time up do)
      run.humans = new Set([{ outAt: -1 } as Racer]);
    }
    racerService.obstacle = (racer, x, y) => run.blocks(racer, x, y);
    for (const racer of racers) {
      racerService.resetHeight(racer);
    }
    const level = racers[0].h;
    const playing = playIslandGame(run, {
      scene: new Scene(),
      heightAt: (x, y) => terrain.at(level, () => terrain.heightAt(x, y)),
      open: (x, y) => !run.outside(x, y) && terrain.ground(x, y) > WALL,
      sound: () => undefined,
      boost: (racer, amount, duration) =>
        racerService.setBonus(racer, amount, duration),
    });
    let powers: Powers | null = null;
    if (rules.items) {
      const powerHost: PowerHost = {
        heightAt: (x, y) => terrain.heightAt(x, y),
        isWall: (x, y) =>
          run.outside(x, y) ||
          (terrain.ground(x, y) <= WALL && !terrain.isWater(x, y)),
        barrier: (x, y) => run.outside(x, y),
        setBonus: (racer, amount, duration) =>
          racerService.setBonus(racer, amount, duration),
        push: (racer, dx, dy) => run.push(racer, dx, dy),
        rankOf: (racer) => run.rankOf(racer),
        swap: (a, b) => run.swap(a, b),
        onHit: (racer, at, by) => run.hit(racer, by, at),
        sound: () => undefined,
        // (the game's objects: the Épidémie's boosts and potion)
        ...islandGamePowers(run),
      };
      powers = new Powers(new Scene(), run.active, powerHost, null, {
        spots: arena.itemSpots,
        battle: true,
        relief: true,
        levels: LEVELS_APART,
        ...(game === "virus" ? { respawn: VIRUS_BOX_RESPAWN } : {}),
      });
      run.items = powers;
      const items = powers;
      run.boxes = (at) => items.availableBoxes(at);
    }

    const last = new Map<Racer, Point & { at: number; hits: number }>();
    const hitsOf = new Map<Racer, number>();
    const stuck = new Set<string>();
    const limit =
      game === "bomb"
        ? BOMB_MOST
        : game === "paint"
          ? PAINT_DURATION
          : game === "destruction"
            ? DESTRUCTION_MOST
            : DURATION;
    const ticks = (COUNTDOWN_DURATION + limit + BATTLE_END_DELAY) / STEP + 60;
    let overAt = 0;
    let escaped = 0;
    let passes = 0;
    let holder: string | null = null;
    // (the Peinture: the karts' steps on the rivals' paint, on their own, in all)
    let slowed = 0;
    let faster = 0;
    let steps = 0;
    // (Destruction : la durée de chaque manche, s)
    const roundsAt: number[] = [];
    let roundFrom = 0;
    let phase = "";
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
      if (game === "destruction") {
        const hud = playing?.hud?.(now) as DestructionHud;
        if (hud.phase !== phase) {
          if (hud.phase === "fight") {
            roundFrom = now;
          } else if (hud.phase === "end") {
            roundsAt.push(Math.round((now - roundFrom) / 1000));
          }
          phase = hud.phase;
        }
      }
      if (game === "bomb" && t % 6 === 0) {
        const hud = playing?.hud?.(now) as BombHud | undefined;
        const name = hud?.holder?.name ?? null;
        if (name && holder && name !== holder) {
          passes++;
        }
        holder = name ?? holder;
      }
      escaped += run.active.filter((racer) =>
        run.outside(racer.x, racer.y)
      ).length;
      for (const racer of run.active) {
        steps++;
        if ((racer.paint ?? 1) < 0.9) {
          slowed++;
        } else if ((racer.paint ?? 1) > 1.08) {
          faster++;
        }
        const hits = (hitsOf.get(racer) ?? 0) + (racer.spinUntil > now ? 1 : 0);
        hitsOf.set(racer, hits);
        const seen = last.get(racer);
        if (
          !seen ||
          run.carrying(racer) ||
          racer.fallStart >= 0 ||
          // (une épave, un kart qui attend la manche)
          playing?.holds?.(racer)
        ) {
          last.set(racer, { x: racer.x, y: racer.y, at: now, hits });
          continue;
        }
        if (Math.hypot(racer.x - seen.x, racer.y - seen.y) > STUCK_RADIUS) {
          last.set(racer, { x: racer.x, y: racer.y, at: now, hits });
        } else if (now - seen.at > STUCK_TIME && hits === seen.hits) {
          stuck.add(
            `${racer.driver.id} at (${Math.round(racer.x)}, ${Math.round(racer.y)})`
          );
          last.set(racer, { x: racer.x, y: racer.y, at: now, hits });
        }
      }
    }
    const result = run.result;
    const standings = result?.standings ?? [];
    let figure = 0;
    switch (game) {
      case "survival": {
        figure = racers.filter((racer) => racer.outAt >= 0).length;
        break;
      }
      case "bomb": {
        figure = passes;
        break;
      }
      case "virus": {
        figure = standings.filter(
          (standing) => standing.facts?.infectedAt !== undefined
        ).length;
        break;
      }
      case "zone": {
        figure = standings.reduce(
          (sum, standing) => sum + Number.parseInt(standing.score ?? "0", 10),
          0
        );
        break;
      }
      case "flag": {
        const teams = result?.battle?.teams ?? [0, 0];
        figure = teams[0] + teams[1];
        break;
      }
      case "destruction": {
        figure = standings.reduce(
          (sum, standing) => sum + (standing.facts?.wrecks ?? 0),
          0
        );
        break;
      }
      case "paint": {
        figure = Math.round((playing as PaintMode).coverage() * 100);
        break;
      }
    }
    const shares = result?.battle?.teams;
    const length = (overAt || performance.now()) - run.startTime;
    const healthy = standings.filter(
      (standing) => !standing.facts?.patientZero
    );
    const lives = healthy.map(
      (standing) => standing.facts?.infectedAt ?? length
    );
    const shots = game === "survival" ? (playing as SurvivalMode).shots : null;
    run.play(null);
    powers?.dispose?.();
    racerService.terrain = null;
    racerService.obstacle = null;
    racerService.course = null;
    vi.useRealTimers();
    vi.restoreAllMocks();
    return {
      length: Math.round(length / 100) / 10,
      over: result !== null,
      timeUp: !!result && length >= limit - 100,
      title: result?.battle?.title ?? "",
      winner: standings[0]
        ? `${standings[0].name} (${standings[0].score ?? ""})`
        : "",
      order: standings.map((standing) => standing.name),
      figure,
      escaped,
      carried,
      stuck: [...stuck],
      ...(game === "destruction"
        ? {
            scores: standings.map(
              ({ facts }) =>
                `${facts?.points}/${facts?.rounds}m/${facts?.spins}t/${facts?.wrecks}e`
            ),
            roundsAt,
          }
        : {}),
      ...(game === "paint"
        ? {
            coverage: figure,
            shares: shares as [number, number],
            slowed: Math.round((slowed / Math.max(1, steps)) * 100),
            faster: Math.round((faster / Math.max(1, steps)) * 100),
          }
        : {}),
      ...(game === "virus"
        ? {
            healthyLife:
              Math.round(
                lives.reduce((sum, life) => sum + life, 0) /
                  Math.max(1, lives.length) /
                  100
              ) / 10,
            healthyEnd: healthy.filter(
              (standing) => standing.facts?.infectedAt === undefined
            ).length,
            byPotion: standings.filter((standing) => standing.facts?.byPotion)
              .length,
          }
        : {}),
      ...(shots
        ? {
            life:
              Math.round(
                racers.reduce(
                  (sum, racer) =>
                    sum + (racer.outAt >= 0 ? racer.outAt : length),
                  0
                ) /
                  racers.length /
                  100
              ) / 10,
            survivors: racers.filter((racer) => racer.outAt < 0).length,
            shots: shots.fired,
            shotsHit: Math.round((shots.hit / Math.max(1, shots.fired)) * 100),
            shotsNear: Math.round(
              (shots.near / Math.max(1, shots.fired)) * 100
            ),
          }
        : {}),
    };
  }
});
