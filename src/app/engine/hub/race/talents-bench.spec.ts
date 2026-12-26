import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { PowerHost, Powers } from "../../world/powers";
import { HubFeatures, HubFeaturesHost, loadFeatures } from "../hub-features";
import type { HubCircuitFeatures } from "../hub-features";
import { TunnelTerrain } from "../hub-tunnels";
import { Island } from "../island";
import { HubRace, HubRaceHost } from "./hub-race";
import { LEVELS_APART } from "./hub-race";
import { HubRaceCourse, lineLevel, loadRaces } from "./hub-race-data";

/**
 * Ce que les TALENTS des pilotes (race/talents.ts) changent à une course : les mêmes
 * courses de l'île (objets, chocs, départ, dérapages, comme en jeu), sept adversaires de
 * l'ordinateur, courues deux fois : avec les talents, puis sans (les mêmes pilotes, mêmes
 * caractéristiques, un identifiant que les règles ne connaissent pas). Sur un bloc de
 * quatorze courses, chacun des quatorze pilotes tient une fois chacune des sept places
 * de la grille : aucun n'est avantagé par sa place ni par l'adresse qui va avec.
 *
 * Par défaut, une course de chaque suffit : tout le monde rentre, personne ne s'arrête.
 * Pour mesurer :
 *
 *   TALENTS_BENCH=<fichier>   une ligne JSON par course
 *   TALENTS_COURSES=tina,city les circuits ; TALENTS_BLOCKS=0,1,2 les blocs de 14 courses
 *   TALENTS_NIGHT=1           la nuit (Luna Star)
 *   TALENTS_ARM=avec          sans rejouer les courses sans talents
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
const OUT = env["TALENTS_BENCH"] ?? "";
const COURSES = (env["TALENTS_COURSES"] ?? "tina").split(",");
const BLOCKS = (env["TALENTS_BLOCKS"] ?? "0").split(",").map(Number);
const NIGHT = env["TALENTS_NIGHT"] === "1";
const ARMS = env["TALENTS_ARM"] === "avec" ? [true] : [true, false];

const BASE = "src/assets/hub/island1/";
const WALL = 0.05;
const STEP = 1000 / 60;
const AROUND = 300;
const FIELD = 7;
/** Une course ne dure jamais autant (pas) */
const MOST = 14_000;
const RULES: Rules = {
  mode: GameMode.race,
  laps: 2,
  difficulty: Difficulty.cc150,
  opponents: FIELD,
  countdown: true,
  items: true,
} as Rules;

/** Un hasard bien mélangé : deux graines voisines ne se ressemblent pas (mulberry32) */
function lucky(seed: number): () => number {
  let state = Math.imul(seed + 1, 0x9e_37_79_b1) >>> 0;
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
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

/** Le même pilote sans son talent */
const plain = (driver: Driver) =>
  new Driver({ ...driver, id: `${driver.id}-plain` } as Driver);

describe("Les talents des pilotes sur les courses de l'île", () => {
  let fs: NodeFs;
  let present = false;
  let island: Island;
  let courses: HubRaceCourse[];
  let features: HubCircuitFeatures[];
  let drivers: Driver[];

  beforeAll(async () => {
    fs = await nodeFs();
    present = fs.existsSync(`${BASE}races.json`);
    if (!present) {
      return;
    }
    vi.stubGlobal("fetch", diskFetch(fs));
    island = await Island.load(BASE);
    courses = await loadRaces(`${BASE}races.json`);
    features = await loadFeatures(`${BASE}features.json`);
    vi.unstubAllGlobals();
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8") as string
    ) as { drivers: DriverJson[] };
    drivers = data.drivers.map((driver) => Driver.fromJson(driver));
  }, 240_000);

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  for (const id of COURSES) {
    for (const block of BLOCKS) {
      it(`${id}, bloc ${block} : tout le monde rentre, avec et sans talents`, async () => {
        const course = present ? courses.find((c) => c.id === id) : undefined;
        if (!course) {
          return;
        }
        const shuffled = lucky(5000 + block);
        const order = drivers
          .map((driver) => ({ driver, at: shuffled() }))
          .sort((a, b) => a.at - b.at)
          .map(({ driver }) => driver);
        const races = OUT ? order.length : 1;
        for (let r = 0; r < races; r++) {
          const field = Array.from(
            { length: FIELD },
            (_, i) => order[(r + i * (1 + 2 * (block % 3))) % order.length]
          );
          for (const talents of ARMS) {
            const result = await run(
              course,
              talents ? field : field.map((driver) => plain(driver)),
              block * 100 + r
            );
            expect(result.home).toBe(FIELD);
            if (OUT) {
              fs.appendFileSync(
                OUT,
                JSON.stringify({
                  course: id,
                  block,
                  r,
                  talents,
                  night: NIGHT,
                  field: field.map((driver) => driver.id),
                  times: result.times,
                  kept: result.kept,
                }) + "\n"
              );
            }
          }
        }
      }, 3_600_000);
    }
  }

  /** Une course : le temps de chacun (ms), dans l'ordre de la grille */
  async function run(course: HubRaceCourse, field: Driver[], seed: number) {
    const [x0, y0, x1, y1] = course.box;
    vi.stubGlobal("fetch", diskFetch(fs));
    await island.ensureAround(
      (x0 + x1) / 2,
      (y0 + y1) / 2,
      Math.hypot(x1 - x0, y1 - y0) / 2 + AROUND
    );
    vi.unstubAllGlobals();
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "performance"],
    });
    vi.advanceTimersByTime(10_000);
    vi.spyOn(Math, "random").mockImplementation(lucky(seed));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            playSound: () => undefined,
            stopSound: () => undefined,
            setVolumes: () => undefined,
          },
        },
      ],
    });
    const racerService = TestBed.inject(RacerService);
    const terrain = new TunnelTerrain(island);
    racerService.terrain = terrain;
    const scene = new Scene();
    let race: HubRace | null = null;
    const hubFeatures = new HubFeatures(
      scene,
      features.map((f) => ({ ...f, traps: [] })),
      {
        heightAt: (x: number, y: number) => terrain.heightAt(x, y),
        isWall: (x: number, y: number) =>
          terrain.ground(x, y) <= WALL && !terrain.isWater(x, y),
        hit: () => false,
        hopHeight: (racer: Racer, at: number) =>
          racerService.getJumpHeight(racer, at),
        active: (racer: Racer) => !(race?.carrying(racer) ?? false),
        fall: (racer: Racer, at: number) => race?.startFall(racer, at),
        solidFloor: true,
        sound: () => undefined,
        ready: () => true,
        push: (racer: Racer, dx: number, dy: number) =>
          racerService.push(racer, dx, dy),
        landed: (racer: Racer) => race?.landed(racer),
      } as unknown as HubFeaturesHost,
      2000
    );
    const opponents = field.map((driver, i) =>
      gridRacer(
        course.checkpoints,
        RULES.difficulty,
        driver,
        course.grid[i],
        course.start.direction,
        { ai: createAi(i, FIELD) }
      )
    );
    // (le joueur : posé sur la grille, sans un geste, dernier du début à la fin)
    const player = gridRacer(
      course.checkpoints,
      RULES.difficulty,
      plain(drivers[0]),
      course.grid[FIELD],
      course.start.direction,
      {}
    );
    const racers = [player, ...opponents];
    racerService.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
    let now = performance.now();
    hubFeatures.tick(now, player, racers);
    terrain.overlay = hubFeatures.antiGravity()?.overlay ?? null;
    const startLevel = lineLevel(course, 0);
    for (const racer of racers) {
      if (startLevel !== undefined) {
        terrain.attend(startLevel);
      }
      racerService.resetHeight(racer);
    }
    const host: HubRaceHost = {
      applyActions: (racer, actions) => {
        terrain.attend(racer.h);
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
        const jumpPressed = !!actions[MoveAction.jump] && !racer.jumpHeld;
        racer.jumpHeld = !!actions[MoveAction.jump];
        if (actions[MoveAction.jump]) {
          if (jumpPressed && !racer.airborne) {
            racerService.jump(racer);
          }
        } else {
          racerService.driftTurbo(racer);
        }
      },
      updateHeight: (racer) => {
        terrain.attend(racer.h);
        racerService.updateHeight(racer);
      },
      resetHeight: (racer, level) => {
        if (level === undefined) {
          terrain.attendAlong(racer.x, racer.y, racer.rotation);
        } else {
          terrain.attend(level);
        }
        racerService.resetHeight(racer);
      },
      cancelDrift: (racer) => racerService.cancelDrift(racer),
      push: (racer, dx, dy) => {
        terrain.attend(racer.h);
        racerService.push(racer, dx, dy);
      },
      setBonus: (racer, amount, duration) =>
        racerService.setBonus(racer, amount, duration),
      playerActions: () => ({}),
      starlit: () => NIGHT,
      heightAt: (x, y) => terrain.heightAt(x, y),
      ground: (x, y) => terrain.ground(x, y),
      isWater: (x, y) =>
        (terrain.isWater(x, y) && terrain.waterDepth(x, y) === 0) ||
        hubFeatures.pitAt(x, y),
      sink: (racer) => racerService.sink(racer),
      isRoad: (x, y) =>
        island.isRoad(x, y) ||
        terrain.sheltered(x, y) ||
        terrain.overlaid(x, y) ||
        terrain.perchedAt(x, y),
      settle: (racer) => {
        terrain.attend(racer.h);
        hubFeatures
          .antiGravity()
          ?.settle(racer, (x, y) => !racerService.blocked(racer, x, y));
      },
      flying: (racer) => hubFeatures.flying(racer),
    };
    const hubRace = new HubRace(course, RULES, racers, host, now);
    race = hubRace;
    racerService.obstacle = (racer, x, y) =>
      hubFeatures.blocks(racer, x, y) || hubRace.blocks(racer, x, y);
    let kept = 0;
    const at = <T>(level: number | undefined, read: () => T) =>
      level === undefined ? read() : terrain.at(level, read);
    const powerHost: PowerHost = {
      heightAt: (x, y, level) => at(level, () => terrain.heightAt(x, y)),
      isWall: (x, y, level) =>
        at(
          level,
          () =>
            hubRace.outside(x, y) ||
            (terrain.ground(x, y) <= WALL && !terrain.isWater(x, y))
        ),
      barrier: (x, y) => hubRace.outside(x, y),
      obstacle: (racer, x, y) => racerService.obstacle?.(racer, x, y) ?? false,
      setBonus: (racer, amount, duration) =>
        racerService.setBonus(racer, amount, duration),
      push: (racer, dx, dy) => hubRace.push(racer, dx, dy),
      rankOf: (racer) => hubRace.rankOf(racer),
      swap: (a, b) => hubRace.swap(a, b),
      sound: () => undefined,
      kept: () => kept++,
    };
    hubRace.items = new Powers(scene, racers, powerHost, null, {
      spots: course.boxes,
      line: course.racingLine,
      relief: true,
      levels: LEVELS_APART,
    });
    let ticks = 0;
    while (ticks < MOST && opponents.some((r) => r.finishTime === null)) {
      vi.advanceTimersByTime(STEP);
      now = performance.now();
      hubRace.tick(now);
      terrain.attend(player.h);
      hubFeatures.tick(now, player, racers, now - hubRace.startTime);
      ticks++;
    }
    vi.restoreAllMocks();
    vi.useRealTimers();
    racerService.terrain = null;
    racerService.obstacle = null;
    racerService.course = null;
    hubFeatures.dispose();
    return {
      kept,
      home: opponents.filter((r) => r.finishTime !== null).length,
      times: opponents.map((r) => Math.round(r.finishTime ?? -1)),
    };
  }
});
