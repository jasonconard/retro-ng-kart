import { TestBed } from "@angular/core/testing";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction } from "../../models/racer";
import { Difficulty, GameMode } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { applyAiActions } from "../../ai/testing/ai-bench";
import { PlatformSet } from "../hub-platforms";
import { TunnelTerrain } from "../hub-tunnels";
import { Island } from "../island";
import { HubRace, HubRaceHost, HubRaceNotice } from "../race/hub-race";
import { lineLevel } from "../race/hub-race-data";
import { Piece } from "./pieces";
import { PLOTS, plotBase, plotRegion } from "./plot";
import { at, eight, lay, ring, round } from "./testing/tracks";
import { loopOf } from "./track";
import { trackDecks } from "./track-decks";
import { trackRace } from "./track-race";

/**
 * Sept adversaires sur des pistes construites, posées sur leur vraie île (sa région
 * fabriquée, le sol à étages du jeu) : tous rentrent, presque jamais ramenés.
 */

interface NodeFs {
  readFileSync(path: string, encoding?: string): string | Uint8Array;
  existsSync(path: string): boolean;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const STEP = 1000 / 60;
const LAPS = 3;
const [PLOT] = PLOTS;

/** Une piste retorse : des virages serrés, une chicane, une montée, un pont */
const twisty = () =>
  lay(at(-448, -320), [
    ["straight"],
    ["chicane", { side: -1 }],
    ["tight"],
    ["climb"],
    ["bridge"],
    ["climb", { rise: -1 }],
    ["tight"],
    ["chicane", { side: -1 }],
    ["straight"],
    ["tight"],
    ["straight"],
    ["straight"],
    ["straight"],
    ["straight"],
    ["tight"],
  ]);

describe("les adversaires sur une piste construite", () => {
  let island: Island;
  let drivers: Driver[];

  beforeAll(async () => {
    const fs = await nodeFs();
    vi.stubGlobal("fetch", async (url: string) => ({
      ok: fs.existsSync(url),
      json: async () => JSON.parse(fs.readFileSync(url, "utf8") as string),
      arrayBuffer: async () => {
        const file = fs.readFileSync(url) as Uint8Array;
        return file.buffer.slice(
          file.byteOffset,
          file.byteOffset + file.byteLength
        );
      },
    }));
    island = await Island.load("src/assets/hub/island1/");
    island.setLocalRegion(PLOT.rx, PLOT.ry, () =>
      plotRegion(island.info, PLOT)
    );
    const base = plotBase(island.info, PLOT);
    await island.ensureAround(base.x, base.y, 1200);
    drivers = (
      JSON.parse(
        fs.readFileSync("src/assets/json/gamedata.json", "utf8") as string
      ) as { drivers: DriverJson[] }
    ).drivers.map((driver) => Driver.fromJson(driver));
    vi.unstubAllGlobals();
  }, 60_000);

  afterEach(() => {
    vi.useRealTimers();
  });

  it("pose l'île dans la mer, plate sous la piste", () => {
    const base = plotBase(island.info, PLOT);
    expect(island.heightAt(base.x, base.y)).toBeCloseTo(base.h, 3);
    expect(island.heightAt(base.x + 700, base.y)).toBeCloseTo(base.h, 3);
    expect(island.isWater(base.x, base.y)).toBe(false);
    expect(island.isWater(base.x + 1000, base.y)).toBe(true);
    expect(island.ground(base.x, base.y)).toBeGreaterThan(0.5);
  });

  for (const [name, pieces] of [
    ["l'ovale", ring()],
    ["le huit", eight()],
    ["le rond", round()],
    ["la retorse", twisty()],
  ] as [string, Piece[]][]) {
    for (const cc of [Difficulty.cc100, Difficulty.cc200]) {
      it(`${name}, ${Difficulty[cc]} : tous rentrent`, () => {
        const result = bench(pieces, cc);
        expect(
          result.home,
          result.carried.map(([who, why]) => `${who}: ${why}`).join(", ")
        ).toBe(7);
        expect(result.carried.length).toBeLessThanOrEqual(2);
      }, 60_000);
    }
  }

  function bench(pieces: Piece[], difficulty: Difficulty) {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "performance"],
    });
    vi.advanceTimersByTime(1000);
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
    const base = plotBase(island.info, PLOT);
    const course = trackRace("archipel-1", "Test", loopOf(pieces), base);
    const terrain = new TunnelTerrain(island);
    terrain.built = new PlatformSet([], trackDecks(pieces, base, "wood"));
    racerService.terrain = terrain;
    racerService.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
    const racers = drivers
      .slice(0, 8)
      .map((driver, i) =>
        gridRacer(
          course.checkpoints,
          difficulty,
          driver,
          course.grid[(i + 7) % 8],
          course.start.direction,
          i === 0 ? {} : { ai: createAi(i - 1, 7) }
        )
      );
    const [player, ...opponents] = racers;
    for (const racer of racers) {
      terrain.attend(lineLevel(course, 0));
      racerService.resetHeight(racer);
      expect(racer.h).toBeCloseTo(lineLevel(course, 0), 0);
    }
    const carried: [string, HubRaceNotice][] = [];
    const host = {
      applyActions: (racer, actions) => {
        terrain.attend(racer.h);
        applyAiActions(racerService, racer, actions);
      },
      updateHeight: (racer) => {
        terrain.attend(racer.h);
        racerService.updateHeight(racer);
      },
      resetHeight: (racer, level) => {
        terrain.attend(level ?? racer.h);
        racerService.resetHeight(racer);
      },
      cancelDrift: (racer) => racerService.cancelDrift(racer),
      push: (racer, dx, dy) => {
        terrain.attend(racer.h);
        racerService.push(racer, dx, dy);
      },
      setBonus: (racer, amount, duration) =>
        racerService.setBonus(racer, amount, duration),
      playerActions: () => ({ [MoveAction.no_move]: true }),
      heightAt: (x, y) => terrain.heightAt(x, y),
      ground: (x, y) => terrain.ground(x, y),
      isWater: (x, y) =>
        terrain.isWater(x, y) && terrain.waterDepth(x, y) === 0,
      sink: (racer) => racerService.sink(racer),
      isRoad: (x, y) => terrain.perchedAt(x, y),
      carried: (racer, _now, why) => carried.push([racer.driver.id, why]),
    } as HubRaceHost;
    let now = 10_000;
    const race = new HubRace(
      course,
      {
        mode: GameMode.race,
        laps: LAPS,
        difficulty,
        opponents: 7,
        countdown: false,
      },
      racers,
      host,
      now
    );
    racerService.obstacle = (racer, x, y) => race.blocks(racer, x, y);
    // (le joueur, arrêté sur la grille, ne compte pas)
    let ticks = 0;
    while (ticks < 14_000 && opponents.some((r) => r.finishTime === null)) {
      now += STEP;
      vi.advanceTimersByTime(STEP);
      race.tick(now);
      terrain.attend(player.h);
      ticks++;
    }
    racerService.obstacle = null;
    return {
      ticks,
      home: opponents.filter((r) => r.finishTime !== null).length,
      carried,
    };
  }
});
