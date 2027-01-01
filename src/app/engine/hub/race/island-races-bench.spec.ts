import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { DriverService } from "../../services/driver.service";
import { RacerService } from "../../services/racer.service";
import { spinKart } from "../../traps/trap";
import type { Powers } from "../../world/powers";
import { Volcano } from "../../world/volcano";
import { HubBoostPads, PAD_BOOST } from "../hub-boost";
import {
  HubCircuitFeatures,
  HubFeatures,
  HubFeaturesHost,
  loadFeatures,
} from "../hub-features";
import { FAIR_RACE, fairCourse, fairRoad } from "../prelude/fair-race";
import { hopStrips } from "../gala/gala-hops";
import { TunnelTerrain } from "../hub-tunnels";
import { Island } from "../island";
import { HubRace, HubRaceHost, HubRaceNotice } from "./hub-race";
import { RACE_TREATS, treatPads, treatStrips } from "./race-treats";
import { HubRaceCourse, lineLevel, loadRaces } from "./hub-race-data";

/**
 * The circuits raced on the island, driven on the island as exported (its regions,
 * its props' solids, its circuits' walls, banks and anti-gravity walls: the hub's
 * terrain, TunnelTerrain, HubFeatures; their traps left out, a bench of the line and
 * the ground, but Dédale Ninja's: its blades, flames, shurikens and trapdoors on the
 * race's clock, its AIs careful before them, as in the game; a volcano's bombs, Jungle
 * Volcanique's, falling as in the game, their luck drawn from a seed; the AIs' hops
 * into their drifts and their mini-turbos as in the game, on the race's clock: without
 * them, an AI holding its hop key for a drift that never came took a hairpin late, wide
 * into its bank): seven opponents, two laps, every one home, the magnet bringing back
 * a few at most. Read from src/assets/hub/island1 (skipped when its race is not there).
 */

interface NodeFs {
  readFileSync(path: string, encoding?: string): string | Uint8Array;
  existsSync(path: string): boolean;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const BASE = "src/assets/hub/island1/";
/** Ground under this value is a wall (the races' WALL) */
const WALL = 0.05;
const STEP = 1000 / 60;
const RULES: Rules = {
  mode: GameMode.race,
  laps: 2,
  difficulty: Difficulty.cc150,
  opponents: 7,
  countdown: false,
};
/** The ground loaded round the dome's box this much further (px) */
const AROUND = 300;

/** Grand Prix Riviera: on its deck, 150 px before its only jump (its end: y = 10 910) */
const RIVIERA_JUMP = { x: 2652, y: 10_760 };

/** The difficulties benched */
const DIFFICULTIES: readonly (readonly [string, Difficulty])[] = [
  ["150cc", Difficulty.cc150],
  ["200cc", Difficulty.cc200],
];
/** Carried back by the magnet this many times at most, over a race */
const CARRIED_MOST = 2;
/** The circuits benched with their traps (the others' left out) */
const TRAPPED: ReadonlySet<string> = new Set([
  "ninja-maze",
  "robot-factory",
  // (les serveurs de la Soirée de Gala : traversent la salle du banquet)
  "gala",
  // (le Vaisseau alien : ses plaques électriques, dans leur groupe à elles)
  "alien-ship",
]);
/**
 * Touched by its traps (spun out, fallen through a trapdoor) this many times at most,
 * over a race, every kart together (today: Dédale Ninja's, 6 at 150cc and 10 at 200cc)
 */
const TRAP_HITS_MOST = 18;
/**
 * Carried back this many times at most with its traps: an AI waiting before its three
 * blades too long, wedged there, carried back as in the races (today: none at 150cc;
 * 2 at 200cc, Captain Bolt drifting off its line north of it at (6530, 5170), wedged
 * there, once a lap: its line to mend; 2 at 150cc when the AIs reckoned on a speed of
 * 1.4 whatever theirs, crawling down its blades' corridor from a stop; 3 at 200cc since
 * the slipstream raises the top speed, up to 8 %: one more kart wide of the line)
 */
const TRAPPED_CARRIED_MOST = 3;
/**
 * The circuits benched: its id, its two laps' most ticks at 150cc and 200cc (today,
 * the AIs drifting: 7 058 and 4 509 ticks for Circuit Tina, 6 526 and 4 712 for Frost
 * Peak (no wall hit; 6 767 and 5 213 without the drifts, 11 hits, before its line
 * hugged its three hairpins in the east and its bend at the forest's edge), 6 205
 * and 5 449 for Dédale Ninja (its traps live, its AIs waiting before them, then going
 * flat out; 5 300 ticks at 200cc for six of them, the seventh carried back twice;
 * 5 913 and 4 527 without the drifts, 8 398 and 5 663 before), 6 985 and 4 402 for
 * Jungle Volcanique (under its bombs), 6 019 and 4 156 for Neon Harbour; none
 * carried back (but Dédale Ninja's): Frost Peak's line hugs the inside of its
 * hairpins, Neon Harbour's the bend out of its car park, circuit_races.py `hug`;
 * 12 176 and 8 408 for Lava Works in the volcano's crater (tools/hub/lava_race.py,
 * its lap ~8 400 px: up its furnace tower's wall and across its seam, over its jump,
 * down its spiral; lava-bench.spec.ts its own bench))
 */
const BENCHED: readonly [string, number, number][] = [
  ["tina", 8500, 5800],
  ["frost-peak", 7400, 5400],
  ["ninja-maze", 7000, 6000],
  ["volcano-jungle", 8200, 5400],
  ["harbour", 7200, 5000],
  ["lava-works", 14_000, 9500],
  // (the robot factory's hall: its lap ~3 700 px, its arms and its welding sparks
  // live, tools/hub/robot_factory.py)
  ["robot-factory", 9000, 6500],
  // (la Soirée de Gala : son palais et son jardin, son tour ~3 900 px ;
  // tools/hub/gala_palace.py)
  ["gala", 9000, 6500],
  // (la Forêt des Champignons : son tour ~3 350 px, ses rebonds guidés et le courant
  // de son toboggan ; aujourd'hui 4 111 et 2 754 pas, personne ramené ;
  // tools/hub/mushroom_forest.py)
  ["mushroom-forest", 6500, 4500],
  // (le Labo Toxique : son souterrain, sa spirale, ses passerelles sur le poison, sa
  // paroi anti-gravité, son tour ~3 600 px ; tools/hub/toxic_lab.py)
  ["toxic-lab", 9000, 6500],
  // (la Mine de cristaux : son tour ~4 000 px sur ses tabliers, sa spirale et son
  // saut ; aujourd'hui 5 804 et 4 171 pas, personne ramené, 6 614 à 100cc ;
  // tools/hub/crystal_mine.py)
  ["crystal-mine", 7000, 5000],
  // (le Vaisseau alien : son tour ~4 550 px dans le vaisseau mère en l'air, son hangar
  // et son tablier bordé de murets ; tools/hub/alien_mothership.py ; aujourd'hui 6 893
  // et 5 000 pas, personne ramené)
  ["alien-ship", 7800, 5800],
  // (la Station orbitale : son tour ~4 850 px sur ses tabliers en l'air, sa spirale,
  // son looping et sa route tordue (des rubans : la physique reste à plat, le dessin
  // s'enroule) ; tools/hub/orbital_station.py ; aujourd'hui 8 184 et 5 547 pas,
  // personne ramené)
  ["orbital-station", 9500, 6800],
  // (Retro City : ses avenues autour du parc, sa déviation, son tour ~3 400 px ;
  // tools/hub/retro_city.py)
  ["city", 9000, 6500],
  // (la Forêt Potage, Engrenages, Valhalla : leurs mini-tremplins, leur planche ;
  // race-treats.ts)
  ["soup-forest", 9000, 6500],
  ["gear-city", 14_000, 10_000],
  ["valhalla", 9000, 6500],
  // (la Visite Urbaine : ses boulevards, sa galerie, son restaurant, son tour
  // ~3 300 px ; tools/hub/visite_urbaine.py)
  ["urban-tour", 9000, 6500],
  // (le Grand Prix Riviera : son quai, son épingle du palace, son grand saut au-dessus
  // du port, son tour ~4 750 px ; tools/hub/riviera.py)
  ["riviera", 9500, 6800],
  // (la Course des Voisins de la kermesse : quatre adversaires, son tour ~1 900 px)
  [FAIR_RACE, 6500, 4500],
];
/** Le saut du Grand Prix Riviera : franchi à toutes les cylindrées, les lentes aussi */
const SLOW: readonly (readonly [string, Difficulty, number])[] = [
  ["50cc", Difficulty.cc50, 13_500],
  ["100cc", Difficulty.cc100, 11_500],
];

/** Sept adversaires, ou ce que sa grille en prend (celle des Voisins : quatre) */
const rivals = (course: HubRaceCourse) => Math.min(7, course.grid.length - 1);

/** A volcano's luck, the same at every run: a seeded draw in [0, 1) */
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
          bytes.byteOffset + bytes.byteLength
        );
      },
    };
  };
}

describe("The races on the island: seven opponents round two laps", () => {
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
    // (the island's files read from the disk, as the game fetches them)
    vi.stubGlobal("fetch", diskFetch(fs));
    island = await Island.load(BASE);
    courses = [...(await loadRaces(`${BASE}races.json`)), fairCourse()];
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
  });

  for (const [id, ...most] of BENCHED) {
    for (const [k, [name, difficulty]] of DIFFICULTIES.entries()) {
      it(`${id} at ${name}: every one home, hardly ever carried back`, async () => {
        // (the island's files not exported yet with its race: check_island.py's)
        const course = present ? courses.find((c) => c.id === id) : undefined;
        if (!course) {
          return;
        }
        const result = await bench(course, difficulty, most[k]);
        expect(result.home).toBe(rivals(course));
        expect(
          result.carried.length,
          result.carried.map(([r, why]) => `${r.driver.id}: ${why}`).join(", ")
        ).toBeLessThanOrEqual(
          TRAPPED.has(id) ? TRAPPED_CARRIED_MOST : CARRIED_MOST
        );
        expect(result.ticks).toBeLessThan(most[k]);
        if (course.volcano) {
          // (its bombs fell on some: how many is their seed's luck)
          expect(result.spins).toBeGreaterThan(0);
        }
        if (id === "alien-ship" || id === "orbital-station") {
          // (leurs planches de vitesse : prises par des adversaires aussi)
          expect(result.padsTaken).toBeGreaterThan(0);
        }
        if (TRAPPED.has(id)) {
          // (its traps live: a few touches, never a race of them)
          expect(result.trapHits).toBeLessThanOrEqual(TRAP_HITS_MOST);
        }
        // (60 s : 24 s pour Lava Works sous charge, la suite et eslint en même temps)
      }, 240_000);
    }
  }

  for (const [name, difficulty, most] of SLOW) {
    it(`riviera at ${name}: every one over the harbour`, async () => {
      const course = present
        ? courses.find((c) => c.id === "riviera")
        : undefined;
      if (!course) {
        return;
      }
      const result = await bench(course, difficulty, most);
      expect(result.home).toBe(7);
      expect(
        result.carried.map(([r, why]) => `${r.driver.id}: ${why}`)
      ).toEqual([]);
    }, 240_000);
  }

  for (const object of ["comet", "elek"] as const) {
    it(`riviera: ${object} taken just before the jump, never held back in the air`, async () => {
      const course = present
        ? courses.find((c) => c.id === "riviera")
        : undefined;
      if (!course) {
        return;
      }
      for (const [, difficulty] of DIFFICULTIES) {
        const result = await bench(course, difficulty, 9500, object);
        expect(result.home).toBe(7);
        expect(result.carried).toHaveLength(0);
        // (every one of them flew on its object, twice)
        expect(result.flown.length).toBeGreaterThan(7 * 2 * 10);
        // (the median and the slowest twentieth: two karts may bump in the air)
        const flown = result.flown.sort((a, b) => a - b);
        expect(flown[Math.floor(flown.length / 2)]).toBeGreaterThan(0.95);
        expect(flown[Math.floor(flown.length / 20)]).toBeGreaterThan(0.85);
      }
    }, 240_000);
  }

  /** Les plaisirs d'une course, sur l'île d'aujourd'hui : ni enterrés, ni en l'air */
  function onTheGround(id: string, terrain: TunnelTerrain) {
    const treats = RACE_TREATS[id];
    for (const { a, b } of treats?.hops ?? []) {
      // (juste avant son pied : la route qui y mène)
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      terrain.attend(a[2] + 1);
      const road = terrain.heightAt(
        a[0] - ((b[0] - a[0]) / long) * 3,
        a[1] - ((b[1] - a[1]) / long) * 3
      );
      expect(Math.abs(road - a[2]), `${id}: tremplin`).toBeLessThan(2.5);
    }
    for (const [x, y, , back, front] of treats?.pads ?? []) {
      terrain.attend((back + front) / 2 + 1);
      expect(
        Math.abs(terrain.heightAt(x, y) - (back + front) / 2),
        `${id}: planche`
      ).toBeLessThan(2.5);
    }
    for (const [x, y, h] of treats?.coins ?? []) {
      terrain.attend(h);
      const over = h - terrain.heightAt(x, y);
      expect(over, `${id}: pièce ${x} ${y}`).toBeGreaterThan(1);
      expect(over, `${id}: pièce ${x} ${y}`).toBeLessThan(24);
    }
  }

  /** The race run: its ticks, the opponents home, the karts carried back */
  async function bench(
    course: HubRaceCourse,
    difficulty: Difficulty,
    most: number,
    /** The opponents given this object before Grand Prix Riviera's jump, each lap */
    object?: "comet" | "elek"
  ) {
    const [x0, y0, x1, y1] = course.box;
    // (regions read as the game does: fetch from the disk)
    vi.stubGlobal("fetch", diskFetch(fs));
    await island.ensureAround(
      (x0 + x1) / 2,
      (y0 + y1) / 2,
      Math.hypot(x1 - x0, y1 - y0) / 2 + AROUND
    );
    vi.unstubAllGlobals();
    // (the hops, the drifts and the boosts run on the clock: the race's, not the
    // computer's)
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
    const driverService = TestBed.inject(DriverService);
    // (les mini-tremplins du palais, ajoutés par le jeu : HubService)
    if (course.id === "gala") {
      island.info.platforms = [
        ...(island.info.platforms ?? []),
        ...hopStrips(),
      ];
    }
    // (les mini-tremplins des courses, ajoutés par le jeu aussi)
    if (course.id in RACE_TREATS) {
      island.info.platforms = [
        ...(island.info.platforms ?? []),
        ...treatStrips(),
      ];
    }
    const terrain = new TunnelTerrain(island);
    racerService.terrain = terrain;
    onTheGround(course.id, terrain);
    const scene = new Scene();
    // (the traps left out, but the TRAPPED circuits': their spins and trapdoors as
    // in the game, HubService.featuresHost)
    const trapped = TRAPPED.has(course.id);
    let race: HubRace | null = null;
    let trapHits = 0;
    let padsTaken = 0;
    const pads = new HubBoostPads(
      scene,
      (course.id === "alien-ship" && island.info.mothership?.boosts) ||
        (course.id === "orbital-station" && island.info.station?.boosts) ||
        treatPads(),
      true
    );
    const hubFeatures = new HubFeatures(
      scene,
      features.map((f) =>
        trapped && [course.id, `${course.id}-dangers`].includes(f.id)
          ? f
          : { ...f, traps: [] }
      ),
      {
        heightAt: (x: number, y: number) => terrain.heightAt(x, y),
        isWall: (x: number, y: number) =>
          terrain.ground(x, y) <= WALL && !terrain.isWater(x, y),
        hit: (racer: Racer, at: number) => {
          const hit = spinKart(racer, at);
          trapHits += hit ? 1 : 0;
          return hit;
        },
        hopHeight: (racer: Racer, at: number) =>
          racerService.getJumpHeight(racer, at),
        active: (racer: Racer) => !(race?.carrying(racer) ?? false),
        fall: (racer: Racer, at: number) => {
          trapHits++;
          race?.startFall(racer, at);
        },
        solidFloor: true,
        sound: () => undefined,
        ready: () => true,
        // (as the game: the checkpoints a belt carries the kart through count)
        push: (racer: Racer, dx: number, dy: number) =>
          racerService.push(racer, dx, dy),
        // (the guided bounces: down on the line, HubService.featuresHost)
        landed: (racer: Racer) => race?.landed(racer),
      } as unknown as HubFeaturesHost,
      2000
    );
    const opponents = drivers
      .slice(1, 1 + rivals(course))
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
      course.grid[rivals(course)],
      course.start.direction,
      {}
    );
    const racers = [player, ...opponents];
    racerService.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
    let now = 10_000;
    hubFeatures.tick(now, player, racers);
    terrain.overlay = hubFeatures.antiGravity()?.overlay ?? null;
    // (at the start's height: a start in the air, the Vaisseau alien's hangar)
    const startLevel = lineLevel(course, 0);
    for (const racer of racers) {
      if (startLevel !== undefined) {
        terrain.attend(startLevel);
      }
      racerService.resetHeight(racer);
    }
    const carried: [Racer, HubRaceNotice][] = [];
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
        // (the hop into a drift, its mini-turbo let go: HubService.applyActions)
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
        // (le Vaisseau alien : ses planches de vitesse, HubService.padBoost)
        if (pads.tick(racer)) {
          racer.accelerationLevel = Math.max(
            racer.accelerationLevel,
            driverService.getCarMaxSpeed(racer)
          );
          racerService.setBonus(racer, PAD_BOOST.boost, PAD_BOOST.time);
          if (racer.ai) {
            padsTaken++;
          }
        }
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
      heightAt: (x, y) => terrain.heightAt(x, y),
      ground: (x, y) => terrain.ground(x, y),
      isWater: (x, y) =>
        (terrain.isWater(x, y) && terrain.waterDepth(x, y) === 0) ||
        hubFeatures.pitAt(x, y),
      sink: (racer) => racerService.sink(racer),
      isRoad: (x, y) =>
        island.isRoad(x, y) ||
        fairRoad(x, y) ||
        terrain.sheltered(x, y) ||
        terrain.overlaid(x, y) ||
        terrain.perchedAt(x, y),
      settle: (racer) => {
        terrain.attend(racer.h);
        hubFeatures
          .antiGravity()
          ?.settle(racer, (x, y) => !racerService.blocked(racer, x, y));
      },
      drawn: (racer) =>
        hubFeatures.antiGravity()?.drawnPlace(racer.x, racer.y, racer.h) ??
        null,
      // (across an anti-gravity wall's top, Lava Works' tower's: out of its sheet
      // onto the top, moved on the map, up only: HubService.raceSeam)
      seam: (racer) => {
        const walls = hubFeatures.antiGravity();
        if (!walls || racer.airborne) {
          return false;
        }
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
        racer.lastDryX = racer.x;
        racer.lastDryY = racer.y;
        if (jump.h !== undefined) {
          terrain.attend(jump.h);
        }
        racerService.resetHeight(racer);
        return true;
      },
      carried: (racer, _now, why) => carried.push([racer, why]),
      flying: (racer) => hubFeatures.flying(racer),
      // (its AIs careful before its traps, as in the game)
      aiActions: (racer, actions) => hubFeatures.aiActions(racer, actions),
    };
    const run = new HubRace(
      course,
      { ...RULES, difficulty },
      racers,
      host,
      now
    );
    race = run;
    racerService.obstacle = (racer, x, y) =>
      hubFeatures.blocks(racer, x, y) || run.blocks(racer, x, y);
    // (its volcano erupting, its bombs spinning out the karts they land next to;
    // its crater's lava the island's: HubService.raceVolcano)
    let volcano: Volcano | null = null;
    let spins = 0;
    if (course.volcano) {
      vi.spyOn(Math, "random").mockImplementation(seeded(11));
      const { rise, ...config } = course.volcano;
      const lavaHeight = terrain.heightAt(config.x, config.y);
      volcano = new Volcano(
        scene,
        { ...config, lavaHeight, rimHeight: lavaHeight + rise },
        {
          heightAt: (x, y) => terrain.heightAt(x, y),
          hit: (racer, at) => {
            spins++;
            spinKart(racer, at);
          },
        },
        { lake: false, relief: true }
      );
    }
    // (the objects themselves left out: what the race reads of them only)
    const flown: number[] = [];
    if (object) {
      run.items = {
        update: () => undefined,
        updateAi: () => undefined,
        contact: () => undefined,
      } as unknown as Powers;
    }
    const ride = () => {
      for (const racer of object ? opponents : []) {
        const railed = Math.max(racer.cometUntil, racer.elekUntil) > now;
        const { x, y } = racer;
        if (
          !railed &&
          Math.hypot(x - RIVIERA_JUMP.x, y - RIVIERA_JUMP.y) < 60
        ) {
          const comet = object === "comet";
          racer[comet ? "cometUntil" : "elekUntil"] =
            now + (comet ? 2000 : 5000);
          racerService.setBonus(racer, comet ? 2 : 1.5, comet ? 2000 : 5000);
        } else if (railed && racer.airborne) {
          flown.push(
            Math.hypot(x - racer.prevX, y - racer.prevY) / racer.speed
          );
        }
      }
    };
    let ticks = 0;
    while (ticks < most && opponents.some((r) => r.finishTime === null)) {
      now += STEP;
      vi.advanceTimersByTime(STEP);
      run.tick(now);
      ride();
      terrain.attend(player.h);
      hubFeatures.tick(now, player, racers, now - run.startTime);
      volcano?.tick(now, racers, player);
      ticks++;
    }
    volcano?.dispose();
    vi.restoreAllMocks();
    vi.useRealTimers();
    racerService.terrain = null;
    racerService.obstacle = null;
    racerService.course = null;
    hubFeatures.dispose();
    const home = opponents.filter((r) => r.finishTime !== null).length;
    return { ticks, home, carried, spins, trapHits, padsTaken, flown };
  }
});
