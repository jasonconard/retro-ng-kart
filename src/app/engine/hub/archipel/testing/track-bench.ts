/**
 * Le banc d'essai des pistes construites (track-bench*.spec.ts) : l'île construite sur
 * la vraie carte, le sol à étages du jeu, sept adversaires pour trois tours. Le joueur,
 * arrêté sur la grille, ne compte pas.
 */
import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { vi } from "vitest";
import { applyAiActions } from "../../../ai/testing/ai-bench";
import { Driver } from "../../../models/driver";
import { DriverJson } from "../../../models/gameData";
import { MoveAction, Racer } from "../../../models/racer";
import { Difficulty, GameMode } from "../../../models/rules";
import { createAi, gridRacer } from "../../../race/starting-grid";
import { AudioService } from "../../../services/audio.service";
import { DriverService } from "../../../services/driver.service";
import { spinKart } from "../../../traps/trap";
import { Traps } from "../../../traps/traps";
import { RacerService } from "../../../services/racer.service";
import { HubBoostPads, PAD_BOOST } from "../../hub-boost";
import { PlatformSet } from "../../hub-platforms";
import { TunnelTerrain } from "../../hub-tunnels";
import { Island } from "../../island";
import { HubRace, HubRaceHost, HubRaceNotice } from "../../race/hub-race";
import { lineLevel } from "../../race/hub-race-data";
import { Land } from "../land";
import { Piece } from "../pieces";
import { PLOTS, plotBase, plotCorner, plotRegion } from "../plot";
import { loopOf } from "../track";
import { trackDecks } from "../track-decks";
import { trackExtras } from "../track-extras";
import { trackRace } from "../track-race";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string | Uint8Array;
  existsSync(path: string): boolean;
}

const STEP = 1000 / 60;
const LAPS = 3;
export const [PLOT] = PLOTS;

export interface BenchIsland {
  island: Island;
  drivers: Driver[];
}

export interface BenchResult {
  ticks: number;
  /** Les adversaires arrivés */
  home: number;
  /** Ceux qu'on a ramenés sur la piste, et pourquoi */
  carried: [string, HubRaceNotice][];
  /** Les plaques de vitesse prises */
  boosts: number;
  /** Les passages par un raccourci, tous adversaires et tours compris */
  cuts: number;
  /** Les fois où un piège a touché un kart */
  hits: number;
  /** Le plus haut qu'un kart ait volé au-dessus de la piste (px) */
  flown: number;
}

/** L'île construite chargée, son terrain fabriqué depuis `land()` (null : la mer) */
export async function benchIsland(
  land: (() => Land) | null
): Promise<BenchIsland> {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;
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
  const island = await Island.load("src/assets/hub/island1/");
  if (land) {
    const { i, j } = plotCorner(island.info, PLOT);
    island.setPatch(PLOT.id, i, j, () => plotRegion(island.info, PLOT, land()));
  }
  for (const { x, y } of land ? [PLOT] : PLOTS) {
    await island.ensureAround(x, y, 1300);
  }
  const { drivers } = JSON.parse(
    fs.readFileSync("src/assets/json/gamedata.json", "utf8") as string
  ) as { drivers: DriverJson[] };
  vi.unstubAllGlobals();
  return { island, drivers: drivers.map((driver) => Driver.fromJson(driver)) };
}

/** Le jeu sans le son, au temps du banc ; le sol de la piste construite */
export function benchGame({ island }: BenchIsland, pieces: Piece[]) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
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
  const driverService = TestBed.inject(DriverService);
  const base = plotBase(PLOT);
  const terrain = new TunnelTerrain(island);
  terrain.built = new PlatformSet([], trackDecks(pieces, base, "wood"));
  racerService.terrain = terrain;
  const extras = trackExtras(pieces, base);
  const pads = new HubBoostPads(new Scene(), extras.pads, true);
  /** Sur une plaque, comme dans le jeu (hub.service.ts padBoost) ; vrai : prise */
  const boost = (racer: Racer): boolean => {
    if (!pads.tick(racer)) {
      return false;
    }
    racer.accelerationLevel = Math.max(
      racer.accelerationLevel,
      driverService.getCarMaxSpeed(racer)
    );
    racerService.setBonus(racer, PAD_BOOST.boost, PAD_BOOST.time);
    return true;
  };
  return { racerService, terrain, base, extras, boost };
}

export function bench(
  on: BenchIsland,
  pieces: Piece[],
  difficulty: Difficulty
): BenchResult {
  const { racerService, terrain, base, extras, boost } = benchGame(on, pieces);
  const course = trackRace("archipel-1", "Test", loopOf(pieces), base);
  racerService.course = {
    checkpoints: course.checkpoints,
    racingLine: course.racingLine,
  };
  const racers = on.drivers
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
    if (Math.abs(racer.h - lineLevel(course, 0)) > 0.5) {
      throw new Error("la grille n'est pas sur la piste");
    }
  }
  const carried: [string, HubRaceNotice][] = [];
  let [boosts, flown, hits] = [0, 0, 0];
  const traps = new Traps(new Scene(), extras.traps, {
    heightAt: (x, y) => terrain.heightAt(x, y),
    isWall: () => false,
    hit: (racer, at) => {
      const hit = spinKart(racer, at);
      hits += hit ? 1 : 0;
      return hit;
    },
    hopHeight: (racer, at) => racerService.getJumpHeight(racer, at),
    active: () => true,
    sound: () => undefined,
  });
  const host = {
    applyActions: (racer, actions) => {
      terrain.attend(racer.h);
      applyAiActions(racerService, racer, actions);
    },
    updateHeight: (racer) => {
      terrain.attend(racer.h);
      racerService.updateHeight(racer);
      boosts += boost(racer) ? 1 : 0;
      if (racer.airborne) {
        flown = Math.max(flown, racer.h - terrain.heightAt(racer.x, racer.y));
      }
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
    isWater: (x, y) => terrain.isWater(x, y) && terrain.waterDepth(x, y) === 0,
    sink: (racer) => racerService.sink(racer),
    isRoad: (x, y) => terrain.perchedAt(x, y),
    aiActions: (racer, actions) => traps.aiActions(racer, actions),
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
  racerService.obstacle = (racer, x, y) =>
    race.blocks(racer, x, y) || traps.blocks(racer, x, y);
  const [way] = course.ways ?? [];
  const middle = way?.line.points[(way.from + way.to) >> 1];
  const inCut = new Map<Racer, { near: boolean; times: number }>();
  let ticks = 0;
  while (ticks < 14_000 && opponents.some((r) => r.finishTime === null)) {
    now += STEP;
    vi.advanceTimersByTime(STEP);
    race.tick(now);
    traps.tick(now, now, opponents, player);
    for (const racer of middle ? opponents : []) {
      const near = Math.hypot(racer.x - middle.x, racer.y - middle.y) < 50;
      const known = inCut.get(racer) ?? { near: false, times: 0 };
      inCut.set(racer, {
        near,
        times: known.times + (near && !known.near ? 1 : 0),
      });
    }
    terrain.attend(player.h);
    ticks++;
  }
  racerService.obstacle = null;
  const cuts = [...inCut.values()].reduce((sum, { times }) => sum + times, 0);
  traps.dispose();
  return {
    ticks,
    home: opponents.filter((r) => r.finishTime !== null).length,
    carried,
    boosts,
    cuts,
    hits,
    flown,
  };
}

/** Ce qu'on lit quand un essai échoue : qui a été ramené, et pourquoi */
export const why = ({ carried }: BenchResult) =>
  carried.map(([who, notice]) => `${who}: ${notice}`).join(", ");
