import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { topSpeed } from "../../race/kart-items";
import { spinKart } from "../../traps/trap";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import {
  HubCircuitFeatures,
  HubFeatures,
  HubFeaturesHost,
  loadFeatures,
} from "../hub-features";
import { LavaPhase, LavaRise } from "../hub-lava-rise";
import { HubLanes } from "../hub-lanes";
import { HubRings, RING_BOOST, ringBonus } from "../hub-rings";
import { TunnelTerrain } from "../hub-tunnels";
import { Island } from "../island";
import { FALL_GAP, HubRace, HubRaceHost, HubRaceNotice } from "./hub-race";
import { HubRaceCourse, lineLevel, loadRaces } from "./hub-race-data";

/**
 * Lava Works' race in the volcano's crater (tools/hub/lava_race.py), driven on the
 * island as exported (its decks: the lacets, the high deck and its ramp's lip, the
 * landing, the spiral, the grates; the tunnel 3; the twisted ribbons; the furnace
 * tower's anti-gravity wall and its seam: the hub's terrain, TunnelTerrain,
 * HubFeatures), as island-races-bench.spec.ts drives the other races: the AI karts
 * round the whole lap at 200cc, none stuck, none fallen in the spiral, no knock on
 * its walls; the spiral driven flat out at 200cc by a player's hands; the rings' jump
 * cleared at full speed, at 200cc's top speed with and without its rings onto the
 * landing, no checkpoint missed; missed at a crawl, a fall carried back to the last
 * checkpoint at once; the rising lava over the twisted ribbons' low lane (its cycle
 * from the start: the AIs take the dry lane, none falls in over two laps; a kart left
 * on the low lane falls in, put back on the ribbons' entry); on the conveyor belts (the high deck's, the grates'), the AIs
 * in the fast lane. Read from src/assets/hub/island1 (skipped when its race is not
 * there: an island exported before it).
 */

interface NodeFs {
  readFileSync(path: string, encoding?: string): string | Uint8Array;
  existsSync(path: string): boolean;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const BASE = "src/assets/hub/island1/";
const ID = "lava-works";
/** Ground under this value is a wall (the races' WALL) */
const WALL = 0.05;
const STEP = 1000 / 60;
const RULES: Rules = {
  mode: GameMode.race,
  laps: 1,
  difficulty: Difficulty.cc200,
  opponents: 7,
  countdown: false,
};
/** The ground loaded round the dome's box this much further (px) */
const AROUND = 300;
/**
 * The spiral (tools/hub/lava_track.py SPIRAL, SPIRAL_R: 200, 150 at first, too tight
 * at 200cc): its middle, its radius, its reach (px)
 */
const SPIRAL = { x: 22_943.4, y: 4950.7, r: 200, reach: 200 + 52 + 24 };
/** Just under the crater's floor (volcano_crater.py FLOOR_H: 170), the spiral's foot */
const FLOOR_Z = 169;
/** The landing's level (lava_track.py LANDING_Z), the lip's (RAMP_TOP) */
const LANDING_Z = 395;
const RAMP_TOP = 485;
/**
 * The lap's most ticks at 200cc, one lap (today: the seven home from 3 502 to 4 276
 * ticks, 58 to 71 s, the lap ~8 400 px; none carried back, every one over the jump)
 */
const MOST_200 = 4800;
/**
 * The spiral driven flat out at 200cc along the line (a player's hands, no brake):
 * its walls knocked this many times at most
 */
const KNOCKS_FLAT_OUT = 2;
/** Carried back this many times at most over the lap, every kart together */
const CARRIED_MOST = 2;
/** Its dangers' group (tools/hub/lava_hazards.py: the ladles, the spouts, the bombs) */
const DANGERS = "lava-works-dangers";
/**
 * With its dangers, the AIs' mean lap this much longer at most than without (today:
 * 3 865 ticks against 3 828, the seven home from 3 610 to 4 293, one hit)
 */
const DANGERS_SLOWER = 1.2;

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

/** A kart's heading (degrees: (sin, cos) its way) from a point of the line to the next */
function heading(course: HubRaceCourse, index: number): number {
  const points = course.racingLine.points;
  const a = points[index];
  const b = points[index + 1];
  return (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI;
}

/** Steering: the point of the line aimed at this far ahead (points), the dead band (degrees) */
const AIM_AHEAD = 6;
const DEAD_BAND = 1.5;

/**
 * A player's hands, flat out (no brake, no drift) along the racing line: the wheel
 * turned toward its point AIM_AHEAD points ahead of the nearest one (followed along)
 */
function steering(course: HubRaceCourse, racer: Racer) {
  const points = course.racingLine.points;
  let at = -1;
  return () => {
    const from = at < 0 ? 0 : at;
    const to = at < 0 ? points.length : Math.min(points.length, at + 20);
    let best = Infinity;
    for (let i = from; i < to; i++) {
      const d = Math.hypot(points[i].x - racer.x, points[i].y - racer.y);
      if (d < best) {
        best = d;
        at = i;
      }
    }
    const aim = points[Math.min(points.length - 1, at + AIM_AHEAD)];
    const want = (Math.atan2(aim.x - racer.x, aim.y - racer.y) * 180) / Math.PI;
    const off = ((want - racer.rotation + 540) % 360) - 180;
    return {
      [MoveAction.go_forward]: true,
      [MoveAction.turn_left]: off > DEAD_BAND,
      [MoveAction.turn_right]: off < -DEAD_BAND,
      [MoveAction.no_turn]: Math.abs(off) <= DEAD_BAND,
    };
  };
}

describe("Lava Works' race in the crater: the AIs round the lap, the jump, the falls", () => {
  let fs: NodeFs;
  let present = false;
  let island: Island;
  let course: HubRaceCourse | undefined;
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
    course = (await loadRaces(`${BASE}races.json`)).find((c) => c.id === ID);
    features = await loadFeatures(`${BASE}features.json`);
    vi.unstubAllGlobals();
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8") as string
    ) as { drivers: DriverJson[] };
    drivers = data.drivers.map((driver) => Driver.fromJson(driver));
    // (l'île lue sur le disque : plus de 10 s quand la suite tourne avec le lint)
  }, 240_000);

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  interface Bench {
    run: HubRace;
    racers: Racer[];
    carried: [Racer, HubRaceNotice, number, number][];
    /** One tick of the race */
    tick(): void;
    /** The race's clock now */
    now(): number;
    dispose(): void;
  }

  /**
   * The race made on the island (the player first, `opponents` AIs on the grid);
   * `speedCap`: the player's speed held under it (px a tick), its keys forward;
   * `lava`: the rising lava (its phase forced: `forced`), the karts fallen in it
   * (`flooded`), `laps`
   */
  async function bench(
    race: HubRaceCourse,
    opponents: number,
    speedCap = Infinity,
    options: {
      lava?: LavaRise;
      forced?: LavaPhase;
      flooded?: Racer[];
      laps?: number;
      dangers?: boolean;
      /** The jump's rings (the island's decks'), a kart through one boosted (HubService.throughRings) */
      rings?: boolean;
      /** The player's driver (the first one's by default) */
      driver?: Driver;
      /** The player steered along the racing line, flat out (else straight on) */
      steer?: boolean;
    } = {}
  ): Promise<Bench & { hits: () => number }> {
    const dangers = options.dangers ?? false;
    const [x0, y0, x1, y1] = race.box;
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
    const terrain = new TunnelTerrain(island);
    racerService.terrain = terrain;
    let run: HubRace | null = null;
    let hits = 0;
    const hubFeatures = new HubFeatures(
      new Scene(),
      // (its traps: its dangers only, when asked)
      features.map((f) =>
        dangers && f.id === DANGERS ? f : { ...f, traps: [] }
      ),
      {
        heightAt: (x: number, y: number) => terrain.heightAt(x, y),
        isWall: (x: number, y: number) =>
          terrain.ground(x, y) <= WALL && !terrain.isWater(x, y),
        hit: (racer: Racer, at: number) => {
          const hit = spinKart(racer, at);
          hits += hit ? 1 : 0;
          return hit;
        },
        hopHeight: (racer: Racer, at: number) =>
          racerService.getJumpHeight(racer, at),
        active: (racer: Racer) => !(run?.carrying(racer) ?? false),
        fall: (racer: Racer, at: number) => run?.startFall(racer, at),
        solidFloor: true,
        sound: () => undefined,
        ready: () => true,
        push: (racer: Racer, dx: number, dy: number) => {
          if (racerService.getGround(racer.x + dx, racer.y + dy) > WALL) {
            racer.x += dx;
            racer.y += dy;
          }
        },
      } as unknown as HubFeaturesHost,
      2000
    );
    const ais = drivers
      .slice(1, 1 + opponents)
      .map((driver, i) =>
        gridRacer(
          race.checkpoints,
          RULES.difficulty,
          driver,
          race.grid[i],
          race.start.direction,
          { ai: createAi(i, 7) }
        )
      );
    const player = gridRacer(
      race.checkpoints,
      RULES.difficulty,
      options.driver ?? drivers[0],
      race.grid[7],
      race.start.direction,
      {}
    );
    const racers = [player, ...ais];
    racerService.course = {
      checkpoints: race.checkpoints,
      racingLine: race.racingLine,
    };
    let now = 10_000;
    hubFeatures.tick(now, player, racers);
    terrain.overlay = hubFeatures.antiGravity()?.overlay ?? null;
    for (const racer of racers) {
      racerService.resetHeight(racer);
    }
    const carried: [Racer, HubRaceNotice, number, number][] = [];
    const rings = options.rings
      ? new HubRings(
          new Scene(),
          (island.info.decks ?? []).flatMap((deck) => deck.rings ?? [])
        )
      : null;
    const steer = options.steer ? steering(race, player) : null;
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
        // (its speed, px a tick, held under the cap: its pedal eased off)
        if (racer === player && !racer.airborne && racer.speed > speedCap) {
          racer.accelerationLevel *= speedCap / racer.speed;
        }
      },
      updateHeight: (racer) => {
        terrain.attend(racer.h);
        racerService.updateHeight(racer);
        // (through a ring: HubService.throughRings)
        const count = rings?.tick(racer, now) ?? 0;
        if (count > 0) {
          const bonus = ringBonus(
            racer.bonus,
            count,
            Math.abs(racer.speed) / (racer.bonus || 1)
          );
          if (bonus > racer.bonus) {
            racerService.setBonus(racer, bonus, RING_BOOST.time);
          }
          racer.vz += RING_BOOST.lift;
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
      // (the player: straight on, or steered along the line, flat out)
      playerActions: () =>
        steer?.() ?? {
          [MoveAction.go_forward]: true,
          [MoveAction.no_turn]: true,
        },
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
      drawn: (racer) =>
        hubFeatures.antiGravity()?.drawnPlace(racer.x, racer.y, racer.h) ??
        null,
      // (across the tower's wall's top: out of its sheet onto the roof, moved on
      // the map, up only: HubService.raceSeam)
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
      carried: (racer, _now, why) =>
        carried.push([racer, why, racer.x, racer.y]),
      aiActions: (racer, actions) => hubFeatures.aiActions(racer, actions),
      ...(options.lava
        ? {
            flooded: (x: number, y: number, t: number) => {
              const lava = options.lava!;
              const under = lava.covers(
                x,
                y,
                terrain.heightAt(x, y),
                lava.at(t, options.forced ?? null)
              );
              const racer = racers.find((r) => r.x === x && r.y === y);
              if (under && racer) {
                options.flooded?.push(racer);
              }
              return under;
            },
            dryFor: (t: number) =>
              options.lava!.at(t, options.forced ?? null).dryFor,
          }
        : {}),
    };
    run = new HubRace(
      race,
      { ...RULES, opponents, laps: options.laps ?? RULES.laps },
      racers,
      host,
      now
    );
    const made = run;
    // (the decks' conveyor belts, on the race's clock: HubService.raceTick)
    const lanes = new HubLanes(null, island.info.decks ?? []);
    racerService.obstacle = (racer, x, y) =>
      hubFeatures.blocks(racer, x, y) || made.blocks(racer, x, y);
    return {
      run: made,
      racers,
      carried,
      tick: () => {
        now += STEP;
        vi.advanceTimersByTime(STEP);
        made.tick(now);
        lanes.tick(
          racers,
          Math.max(0, now - made.startTime) / 1000,
          race.racingLine
        );
        terrain.attend(player.h);
        hubFeatures.tick(now, player, racers, now - made.startTime);
      },
      now: () => now,
      hits: () => hits,
      dispose: () => {
        vi.useRealTimers();
        racerService.terrain = null;
        racerService.obstacle = null;
        racerService.course = null;
        hubFeatures.dispose();
        lanes.dispose();
        rings?.dispose();
      },
    };
  }

  /** The kart put on the line's point `index` (its heading, its height), its next checkpoint the one after */
  function place(b: Bench, racer: Racer, index: number, speed: number) {
    const points = course!.racingLine.points;
    const indexes = course!.racingLine.checkpointIndexes!;
    const next = indexes.findIndex((i) => i > index);
    racer.x = racer.prevX = racer.lastDryX = points[index].x;
    racer.y = racer.prevY = racer.lastDryY = points[index].y;
    racer.rotation = racer.prevRotation = heading(course!, index);
    racer.checkpoint = course!.checkpoints[next];
    racer.nbCheckpoint = next;
    racer.speed = speed;
    racer.h = racer.prevH = lineLevel(course!, index)!;
    return next;
  }

  it("is a race of the island: its levels, its falls, its seam, its spiral's checkpoints", () => {
    if (!course) {
      return;
    }
    expect(course.name).toBe("Lava Works");
    expect(course.fallsToCheckpoint).toBe(true);
    expect(course.racingLine.seams).toHaveLength(1);
    expect(course.sheets).toHaveLength(1);
    expect(course.heights).toHaveLength(course.racingLine.points.length);
    // (one checkpoint every less than half a turn down the spiral: nearestIndex
    // never mistakes a floor for another)
    const levels = course.checkpoints.map((c) => c.h ?? 0);
    const inSpiral = course.checkpoints.filter((c) => {
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      return Math.hypot(mx - SPIRAL.x, my - SPIRAL.y) < SPIRAL.reach;
    });
    expect(inSpiral.length).toBeGreaterThanOrEqual(5);
    expect(Math.max(...levels)).toBeGreaterThan(LANDING_Z);
    expect(Math.min(...levels)).toBeLessThan(160);
  });

  it("at 200cc: the seven AIs round the lap, none stuck, none fallen in the spiral", async () => {
    if (!course) {
      return;
    }
    const b = await bench(course, 7);
    const ais = b.racers.slice(1);
    const falls = new Map(ais.map((r) => [r, r.falls]));
    const spiralFalls: [string, number, number][] = [];
    // (their knocks on the spiral's walls)
    const knocks = new Map(ais.map((r) => [r, r.wallHits]));
    let spiralKnocks = 0;
    let ticks = 0;
    let landed = 0;
    const flying = new Set<Racer>();
    // (the AIs' ticks carried by a belt's fast lane, held back by its slow one)
    let fast = 0;
    let slow = 0;
    while (ticks < MOST_200 && ais.some((r) => r.finishTime === null)) {
      b.tick();
      ticks++;
      for (const racer of ais) {
        if ((racer.belt ?? 1) > 1) {
          fast++;
        } else if ((racer.belt ?? 1) < 1) {
          slow++;
        }
        if (racer.wallHits !== knocks.get(racer)) {
          knocks.set(racer, racer.wallHits);
          if (
            Math.hypot(racer.x - SPIRAL.x, racer.y - SPIRAL.y) < SPIRAL.reach
          ) {
            spiralKnocks++;
          }
        }
        if (racer.falls !== falls.get(racer)) {
          falls.set(racer, racer.falls);
          if (
            Math.hypot(racer.x - SPIRAL.x, racer.y - SPIRAL.y) < SPIRAL.reach
          ) {
            spiralFalls.push([racer.driver.id, racer.x, racer.y]);
          }
        }
        // (over the ravine, high: a flight off the lip; then on the landing)
        if (racer.airborne && racer.h > LANDING_Z + 20) {
          flying.add(racer);
        } else if (flying.has(racer) && !racer.airborne) {
          flying.delete(racer);
          landed += Math.abs(racer.h - LANDING_Z) < 6 ? 1 : 0;
        }
      }
    }
    b.dispose();
    const spiral = b.carried.filter(
      ([, , x, y]) => Math.hypot(x - SPIRAL.x, y - SPIRAL.y) < SPIRAL.reach
    );
    expect(ais.filter((r) => r.finishTime !== null)).toHaveLength(7);
    expect(ticks).toBeLessThan(MOST_200);
    expect(
      b.carried.length,
      b.carried
        .map(
          ([r, why, x, y]) =>
            `${r.driver.id} ${why} (${Math.round(x)}, ${Math.round(y)})`
        )
        .join(", ")
    ).toBeLessThanOrEqual(CARRIED_MOST);
    expect(spiral).toEqual([]);
    expect(spiralFalls).toEqual([]);
    // (down the spiral without a knock on its walls, the seven of them)
    expect(spiralKnocks).toBe(0);
    // (every one over the jump and onto the landing)
    expect(landed).toBeGreaterThanOrEqual(7);
    // (the belts driven, the fast lane picked: today 1 696 fast ticks for 48 slow,
    // the last one home at 4 260 ticks)
    expect(fast).toBeGreaterThan(7 * 60);
    expect(slow * 4).toBeLessThan(fast);
    // (2,5 s seul ; délai large : la suite entière en même temps que le lint)
  }, 480_000);

  /** The AIs' laps at 200cc (ticks each, null: not home), the hits taken */
  async function laps(dangers: boolean) {
    const b = await bench(course!, 7, Infinity, { dangers });
    const ais = b.racers.slice(1);
    const home = new Map<Racer, number>();
    let ticks = 0;
    while (ticks < MOST_200 * 1.5 && home.size < ais.length) {
      b.tick();
      ticks++;
      for (const racer of ais) {
        if (racer.finishTime !== null && !home.has(racer)) {
          home.set(racer, ticks);
        }
      }
    }
    b.dispose();
    return { home: ais.map((r) => home.get(r) ?? null), hits: b.hits() };
  }

  it("with its dangers (the ladles, the spouts, the bombs): the AIs round the lap, hardly slower", async () => {
    if (!course || !features.some((f) => f.id === DANGERS)) {
      return;
    }
    const mean = (home: (number | null)[]) =>
      home.reduce<number>((sum, t) => sum + (t ?? Infinity), 0) / home.length;
    const calm = await laps(false);
    const hot = await laps(true);
    // (every one home, its lap hardly longer: they wait before a pour, a spout, and
    // take a hit now and then)
    expect(hot.home.every((t) => t !== null)).toBe(true);
    expect(Math.max(...hot.home.map((t) => t ?? Infinity))).toBeLessThan(
      MOST_200
    );
    expect(mean(hot.home)).toBeLessThan(mean(calm.home) * DANGERS_SLOWER);
  }, 720_000);

  it("the rings' jump cleared at full speed: onto the landing, nothing carried back", async () => {
    if (!course) {
      return;
    }
    const b = await bench(course, 0);
    const player = b.racers[0];
    const indexes = course.racingLine.checkpointIndexes!;
    const points = course.racingLine.points;
    // (on the ramp, 150 px before its lip, flat out)
    const lip = points.findIndex(
      (_, i) => (course!.heights![i] ?? 0) >= RAMP_TOP - 1
    );
    const from = lip - 25;
    const next = place(b, player, from, topSpeed(player));
    let top = 0;
    let ticks = 0;
    let flew = false;
    while (ticks < 400 && (player.nbCheckpoint <= next || player.airborne)) {
      b.tick();
      ticks++;
      top = Math.max(top, player.h);
      flew ||= player.airborne;
    }
    b.dispose();
    expect(b.carried).toEqual([]);
    // (through the landing's checkpoint, on it, after a flight over the lip)
    expect(player.nbCheckpoint).toBe(next + 1);
    expect(indexes[next]).toBeGreaterThan(lip);
    expect(flew).toBe(true);
    expect(top).toBeGreaterThan(RAMP_TOP);
    expect(Math.abs(player.h - LANDING_Z)).toBeLessThan(2);
  }, 120_000);

  /**
   * The kart driven straight off the lip at `speed` px a tick (held there on the
   * ground), until it is carried back or falls; its ticks, its lowest ground
   */
  async function offTheLip(speed: number) {
    const b = await bench(course!, 0, speed);
    const player = b.racers[0];
    const points = course!.racingLine.points;
    const lip = points.findIndex(
      (_, i) => (course!.heights![i] ?? 0) >= RAMP_TOP - 1
    );
    const next = place(b, player, lip - 4, speed);
    const falls = player.falls;
    let ticks = 0;
    let down = -1;
    while (ticks < 400 && b.carried.length === 0 && player.falls === falls) {
      b.tick();
      ticks++;
      if (down < 0 && !player.airborne && player.h < LANDING_Z - FALL_GAP) {
        down = ticks;
      }
    }
    const fell = player.falls - falls;
    const why = b.carried.map(([, w]) => w);
    // (carried, or fallen and put back: until it is let go there)
    for (
      let k = 0;
      k < 300 && (b.run.carrying(player) || (fell > 0 && !player.respawned));
      k++
    ) {
      b.tick();
    }
    b.dispose();
    const back = course!.racingLine.checkpointIndexes![next - 1];
    let at = -1;
    let best = 2;
    points.forEach((p, i) => {
      const d = Math.hypot(p.x - player.x, p.y - player.y);
      if (d < best) {
        best = d;
        at = i;
      }
    });
    return { ticks, down, fell, why, back, at, h: player.h };
  }

  it("the jump missed at a crawl onto the bank: a fall, carried back to the last checkpoint at once", async () => {
    if (!course) {
      return;
    }
    // (1.2 px a tick: short of the landing, down on the ravine's far bank under it;
    // today 1.15 to 1.4 land there, 1.6 and more on the landing)
    const run = await offTheLip(1.2);
    expect(run.down).toBeGreaterThan(0);
    expect(run.why).toEqual(["fall"]);
    // (as soon as it is down, not after the 3.5 s off the road)
    expect(run.ticks - run.down).toBeLessThan(3);
    // (to the line just past the checkpoint before the lip, on the high deck)
    expect(run.at).toBeGreaterThanOrEqual(run.back);
    expect(run.at).toBeLessThan(run.back + 6);
    expect(run.h).toBeCloseTo(course.heights![run.at], 0);
  }, 120_000);

  it("the jump missed slower still: into the ravine's lava, put back at the last checkpoint", async () => {
    if (!course) {
      return;
    }
    const run = await offTheLip(1.0);
    expect(run.fell).toBe(1);
    expect(run.why).toEqual([]);
    expect(run.at).toBeGreaterThanOrEqual(run.back);
    expect(run.at).toBeLessThan(run.back + 6);
    expect(run.h).toBeCloseTo(course.heights![run.at], 0);
  }, 120_000);
  /** The rising lava (features.json's lava-works group) */
  function lavaRise(): LavaRise | null {
    const data = features.find((f) => f.lavaRise)?.lavaRise;
    return data ? new LavaRise(data) : null;
  }

  it("has a dry line along the twisted right lane, the low lane's stretch replaced", () => {
    const lava = lavaRise();
    if (!course || !lava) {
      return;
    }
    const dry = course.dryLine!;
    expect(dry).toBeDefined();
    expect(dry.to - dry.from).toBeGreaterThan(80);
    const main = course.racingLine.points;
    const side = dry.line.points;
    expect(side).toHaveLength(main.length);
    // (the same line before and after; apart along the lanes, the main one flooded)
    expect(side[dry.from - 1]).toBe(main[dry.from - 1]);
    const middle = Math.round((dry.from + dry.to) / 2);
    expect(
      Math.hypot(
        side[middle].x - main[middle].x,
        side[middle].y - main[middle].y
      )
    ).toBeGreaterThan(60);
    const ground = (p: { x: number; y: number }) => island.heightAt(p.x, p.y);
    const high = lava.at(0, "high");
    expect(
      lava.covers(main[middle].x, main[middle].y, ground(main[middle]), high)
    ).toBe(true);
    for (let i = dry.from; i <= dry.to; i += 4) {
      expect(lava.covers(side[i].x, side[i].y, ground(side[i]), high)).toBe(
        false
      );
    }
    // (no checkpoint along the lanes: either one is driven)
    const indexes = course.racingLine.checkpointIndexes!;
    expect(indexes.some((i) => i > dry.from && i < dry.to)).toBe(false);
  });

  it("the lava high: a kart on the low lane falls in, put back on the ribbons' entry", async () => {
    const lava = lavaRise();
    if (!course?.dryLine || !lava) {
      return;
    }
    const flooded: Racer[] = [];
    const b = await bench(course, 0, 0.5, { lava, forced: "high", flooded });
    const player = b.racers[0];
    const dry = course.dryLine;
    const middle = Math.round((dry.from + dry.to) / 2);
    const next = place(b, player, middle, 0);
    for (
      let k = 0;
      k < 300 && !(player.falls > 0 && player.fallStart < 0);
      k++
    ) {
      b.tick();
    }
    b.dispose();
    expect(flooded[0]).toBe(player);
    expect(player.falls).toBe(1);
    // (at the last checkpoint validated, before the lanes part: dry)
    const back = course.racingLine.checkpointIndexes![next - 1];
    const points = course.racingLine.points;
    const at = points.findIndex(
      (p) => Math.hypot(p.x - player.x, p.y - player.y) < 2
    );
    expect(at).toBeGreaterThanOrEqual(back);
    expect(at).toBeLessThan(dry.from);
    expect(
      lava.covers(
        player.x,
        player.y,
        island.heightAt(player.x, player.y),
        lava.at(0, "high")
      )
    ).toBe(false);
  }, 120_000);

  it("the lava rising and going down over two laps at 200cc: the AIs take the dry lane, none falls in", async () => {
    const lava = lavaRise();
    if (!course?.dryLine || !lava) {
      return;
    }
    const flooded: Racer[] = [];
    const b = await bench(course, 7, Infinity, { lava, flooded, laps: 2 });
    const ais = b.racers.slice(1);
    const dry = course.dryLine;
    const main = course.racingLine.points;
    const middle = Math.round((dry.from + dry.to) / 2);
    // (an AI by the dry lane's middle, well off the low one's)
    const onDry = new Set<string>();
    let ticks = 0;
    while (ticks < MOST_200 * 2 && ais.some((r) => r.finishTime === null)) {
      b.tick();
      ticks++;
      for (const racer of ais) {
        const p = dry.line.points[middle];
        if (
          Math.hypot(racer.x - p.x, racer.y - p.y) < 30 &&
          Math.hypot(racer.x - main[middle].x, racer.y - main[middle].y) > 50
        ) {
          onDry.add(`${racer.driver.id} ${racer.turn}`);
        }
      }
    }
    b.dispose();
    expect(ais.filter((r) => r.finishTime !== null)).toHaveLength(7);
    expect(
      flooded.filter((r) => r !== b.racers[0]).map((r) => r.driver.id)
    ).toEqual([]);
    // (the lava high for 8 s of every 33: some of the 14 passes on the dry lane;
    // today 7)
    expect(onDry.size).toBeGreaterThan(2);
  }, 720_000);
  /** The fastest driver of all (its speed stat the highest): 200cc's top speed */
  function fastest(): Driver {
    return drivers.reduce((a, b) => (b.stats.speed > a.stats.speed ? b : a));
  }

  /** Where a point (x, y) lies on a deck's line: px along it from its start, px off it */
  function onDeck(id: string, x: number, y: number) {
    const deck = (island.info.decks ?? []).find((d) => d.id === id)!;
    const [a, b] = [deck.line[0], deck.line.at(-1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ux = (b[0] - a[0]) / length;
    const uy = (b[1] - a[1]) / length;
    const along = (x - a[0]) * ux + (y - a[1]) * uy;
    const across = -(x - a[0]) * uy + (y - a[1]) * ux;
    return { along, across, length, half: deck.half };
  }

  for (const rings of [true, false]) {
    it(`the jump at 200cc's top speed ${rings ? "through its rings" : "without its rings"}: down on the landing, no checkpoint missed`, async () => {
      if (!course) {
        return;
      }
      // (steered along the line: dead on the jump's axis over the ramp)
      const b = await bench(course, 0, Infinity, {
        rings,
        driver: fastest(),
        steer: true,
      });
      const player = b.racers[0];
      const points = course.racingLine.points;
      const indexes = course.racingLine.checkpointIndexes!;
      const lip = points.findIndex(
        (_, i) => (course!.heights![i] ?? 0) >= RAMP_TOP - 1
      );
      // (240 px before the lip on the high deck, at its top speed)
      const next = place(b, player, lip - 40, topSpeed(player));
      player.accelerationLevel = topSpeed(player) * player.difficulty;
      let flew = false;
      let landed: { x: number; y: number; h: number } | null = null;
      let speed = 0;
      let flying = 0;
      let air = 0;
      let ticks = 0;
      const spiralFirst = indexes.findIndex((i) => i > lip);
      while (ticks < 600 && player.nbCheckpoint <= spiralFirst) {
        b.tick();
        ticks++;
        // (its speeds in the air, past its take-off's tick)
        if (player.airborne) {
          air++;
          speed = air === 2 ? player.speed : speed;
          flying = air >= 2 ? Math.max(flying, player.speed) : flying;
        }
        flew ||= player.airborne;
        if (flew && !player.airborne && !landed) {
          landed = { x: player.x, y: player.y, h: player.h };
        }
      }
      b.dispose();
      // (its top speed off the lip, 2.6 px a tick or more: 200cc's)
      expect(speed).toBeGreaterThan(2.5);
      // (through its rings: boosted up to their cap, RING_BOOST.top x 1.5)
      if (rings) {
        expect(flying).toBeCloseTo(RING_BOOST.top * 1.5, 1);
      } else {
        expect(flying).toBeCloseTo(speed, 1);
      }
      expect(b.carried.map(([, why]) => why)).toEqual([]);
      expect(landed).not.toBeNull();
      expect(Math.abs(landed!.h - LANDING_Z)).toBeLessThan(2);
      const on = onDeck("lw-reception", landed!.x, landed!.y);
      expect(on.along).toBeGreaterThan(0);
      expect(on.along).toBeLessThan(on.length);
      expect(Math.abs(on.across)).toBeLessThan(on.half);
      // (no checkpoint between the ramp's and the spiral's first, past every landing)
      expect(next).toBe(spiralFirst);
      expect(player.nbCheckpoint).toBe(spiralFirst + 1);
    }, 120_000);
  }

  it("the spiral driven flat out at 200cc by a player's hands: hardly a knock on its walls", async () => {
    if (!course) {
      return;
    }
    const b = await bench(course, 0, Infinity, {
      driver: fastest(),
      steer: true,
    });
    const player = b.racers[0];
    const points = course.racingLine.points;
    // (from the landing's end, at the spiral's top floor, down to its foot)
    const inside = (i: number) =>
      Math.hypot(points[i].x - SPIRAL.x, points[i].y - SPIRAL.y) <
      SPIRAL.r - 20;
    const near = points.map(
      (p) => Math.hypot(p.x - SPIRAL.x, p.y - SPIRAL.y) < SPIRAL.reach
    );
    const first = near.findIndex(
      (n, i) => n && !inside(i) && (course!.heights![i] ?? 0) > LANDING_Z - 2
    );
    // (out of it: through the ribbons' entry's checkpoint, the first past its foot)
    const indexes = course.racingLine.checkpointIndexes!;
    const out = indexes.findIndex(
      (i) => i > first && (course!.heights![i] ?? 0) < FLOOR_Z
    );
    place(b, player, first, topSpeed(player));
    player.accelerationLevel = topSpeed(player) * player.difficulty;
    const hits = player.wallHits;
    let ticks = 0;
    let slowest = Infinity;
    while (
      ticks < 2000 &&
      player.nbCheckpoint <= out &&
      b.carried.length === 0
    ) {
      b.tick();
      ticks++;
      slowest = ticks > 10 ? Math.min(slowest, player.speed) : slowest;
    }
    b.dispose();
    const knocks = player.wallHits - hits;
    expect(b.carried.map(([, why]) => why)).toEqual([]);
    expect(player.nbCheckpoint).toBe(out + 1);
    // (today: none, KNOCKS_FLAT_OUT at most; its speed never under half its top)
    expect(knocks).toBeLessThanOrEqual(KNOCKS_FLAT_OUT);
    expect(slowest).toBeGreaterThan(topSpeed(player) / 2);
  }, 120_000);
});
