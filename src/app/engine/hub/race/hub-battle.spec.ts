import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { Actions } from "../../ai/ai-driver";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { TerrainProvider } from "../../terrain/terrain-provider";
import { PowerHost, Powers } from "../../world/powers";
import {
  ARENAS_FORMAT,
  HubArena,
  HubArenaEntry,
  HubArenasFile,
  decodeArena,
} from "./hub-arena-data";
import { BATTLE_END_DELAY, HubBattle } from "./hub-battle";
import { COUNTDOWN_DURATION, HubRaceHost } from "./hub-race";
import { insidePolygon } from "./hub-race-data";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
  existsSync(path: string): boolean;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const STEP = 1000 / 60;
const ARENAS_FILE = "src/assets/hub/island1/arenas.json";
const ISLAND_FILE = "src/assets/hub/island1/island.json";

/**
 * A round arena on flat ground, as arenas.json gives one: its floor of radius 280 round
 * (500, 500), 8 starts on a circle facing its middle, item boxes in a ring, a pillar
 * (a wall) in its middle, its dome at the radius 318
 */
const CENTRE = 500;
const FLOOR = 280;
const DOME = 318;
const PILLAR = 30;
function arenaEntry(): HubArenaEntry {
  const at = (angle: number, radius: number): [number, number] => [
    CENTRE + Math.cos(angle) * radius,
    CENTRE + Math.sin(angle) * radius,
  ];
  const ring = Array.from({ length: 230 }, (_, i) =>
    at((i / 230) * 2 * Math.PI, FLOOR * 0.65)
  );
  const cols = Math.floor((2 * DOME) / 5) + 1;
  let ground = "";
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < cols; r++) {
      const d = Math.hypot(
        CENTRE - DOME + c * 5 + 2.5 - CENTRE,
        CENTRE - DOME + r * 5 + 2.5 - CENTRE
      );
      ground += d < DOME && d > PILLAR ? "9" : "0";
    }
  }
  return {
    id: "ring-arena",
    name: "Arène ronde",
    arena: { x: CENTRE, y: CENTRE, radius: FLOOR },
    spawns: Array.from({ length: 8 }, (_, i) => {
      const angle = (i / 8) * 2 * Math.PI;
      const [x, y] = at(angle, 240);
      // (heading (sin, cos) to the middle)
      const direction =
        ((Math.atan2(CENTRE - x, CENTRE - y) * 180) / Math.PI + 360) % 360;
      return [x, y, direction];
    }),
    itemSpots: Array.from({ length: 12 }, (_, i) =>
      at((i / 12) * 2 * Math.PI + 0.2, i % 2 ? 120 : 200)
    ),
    bases: [at(Math.PI, 220), at(0, 220)],
    line: ring.flat(),
    clearance: 40,
    dome: Array.from({ length: 32 }, (_, i) =>
      at((i / 32) * 2 * Math.PI, DOME)
    ).flat(),
    box: [CENTRE - DOME, CENTRE - DOME, CENTRE + DOME, CENTRE + DOME],
    nav: {
      x0: CENTRE - DOME,
      y0: CENTRE - DOME,
      cols,
      rows: cols,
      cell: 5,
      ground,
    },
    music: "assets/m4a/arena.m4a",
    musicVolume: 0.4,
  };
}

/** The arena's ground: flat, its pillar a wall, its floor's edge a wall */
const ARENA_GROUND: TerrainProvider = {
  ground: (x, y) => {
    const d = Math.hypot(x - CENTRE, y - CENTRE);
    return d > PILLAR && d < DOME + 20 ? 1 : 0;
  },
  isWater: () => false,
  heightAt: () => 0,
};

const RULES: Rules = {
  mode: GameMode.arena,
  laps: null,
  items: true,
  difficulty: Difficulty.cc100,
  opponents: 7,
  countdown: true,
  aiSkill: 0.92,
  battle: { game: "battle", hearts: 3, duration: 180_000, crazy: false },
};

describe("hub-arena-data", () => {
  it("decodes an arena: its starts, its spots, its course for the race's parts", () => {
    const arena = decodeArena(arenaEntry());
    expect(arena).not.toBeNull();
    expect(arena.spawns).toHaveLength(8);
    expect(arena.itemSpots).toHaveLength(12);
    expect(arena.course.grid).toHaveLength(8);
    expect(arena.course.checkpoints).toEqual([]);
    expect(arena.course.racingLine.points).toHaveLength(230);
    expect(arena.course.mapLine).toEqual(arena.course.dome);
    expect(arena.course.music).toBe("assets/m4a/arena.m4a");
    // Its AIs' grid: a way round the pillar, in the island's frame once moved
    const nav = arena.nav();
    const { x, y } = arena.navOrigin;
    const path = nav
      .path({ x: 300 - x, y: 500 - y }, { x: 700 - x, y: 500 - y })
      .map((p) => ({ x: p.x + x, y: p.y + y }));
    expect(path.at(-1)).toEqual({ x: 700, y: 500 });
    expect(
      path.every((p) => Math.hypot(p.x - CENTRE, p.y - CENTRE) > PILLAR)
    ).toBe(true);
  });

  it("refuses a broken entry (the arena keeps its map apart)", () => {
    const entry = arenaEntry();
    expect(decodeArena({ ...entry, line: [1, 2] })).toBeNull();
    expect(
      decodeArena({ ...entry, nav: { ...entry.nav, ground: "99" } })
    ).toBeNull();
    expect(decodeArena({ ...entry, spawns: [] })).toBeNull();
    expect(decodeArena(null as unknown as HubArenaEntry)).toBeNull();
  });

  it("reads the island's arenas.json: the five arenas' battles where they lie", async () => {
    const fs = await nodeFs();
    if (!fs.existsSync(ARENAS_FILE)) {
      // (an island exported before the arenas' battles: their maps apart)
      return;
    }
    const file = JSON.parse(
      fs.readFileSync(ARENAS_FILE, "utf8")
    ) as HubArenasFile;
    expect(file.format).toBe(ARENAS_FORMAT);
    const arenas = file.arenas.map(decodeArena);
    expect(arenas.every((arena) => arena !== null)).toBe(true);
    const sites = (
      JSON.parse(fs.readFileSync(ISLAND_FILE, "utf8")) as {
        sites: { id: string; x: number; y: number }[];
      }
    ).sites;
    expect(arenas.map((arena) => arena.id).sort()).toEqual([
      "crater-arena",
      "dojo-arena",
      "ice-arena",
      "rooftop-arena",
      "stadium-arena",
    ]);
    // (the rink's ice slippery on the island too, as its map's weather: 0.4)
    expect(arenas.map((arena) => [arena.id, arena.grip]).sort()).toEqual([
      ["crater-arena", 1],
      ["dojo-arena", 1],
      ["ice-arena", 0.4],
      ["rooftop-arena", 1],
      ["stadium-arena", 1],
    ]);
    for (const arena of arenas) {
      expect(arena.spawns).toHaveLength(8);
      expect(arena.itemSpots.length).toBeGreaterThan(8);
      // (its first start where the island's site is: its pad)
      const site = sites.find((entry) => entry.id === arena.id);
      // (the stadium's: at its gate, just outside its dome)
      if (arena.id === "stadium-arena") {
        expect(insidePolygon(arena.course.dome, site.x, site.y)).toBe(false);
        expect(Math.hypot(site.x - 5900, site.y - 10_150)).toBeLessThan(400);
      } else {
        expect(arena.spawns[0]).toEqual(
          expect.objectContaining({ x: site.x, y: site.y })
        );
      }
      for (const point of [...arena.spawns, ...arena.itemSpots]) {
        expect(insidePolygon(arena.course.dome, point.x, point.y)).toBe(true);
      }
      // (a way across its floor between two opposite starts)
      const { x, y } = arena.navOrigin;
      const [a, , , , b] = arena.spawns;
      const path = arena
        .nav()
        .path({ x: a.x - x, y: a.y - y }, { x: b.x - x, y: b.y - y });
      expect(path.length, arena.id).toBeGreaterThan(5);
    }
  });
});

describe("HubBattle", () => {
  let racerService: RacerService;
  let drivers: Driver[];
  let now: number;
  let input: Actions;
  let lost: Racer[];
  let out: Racer[];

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
    lost = [];
    out = [];
  });

  afterEach(() => {
    racerService.terrain = null;
    racerService.obstacle = null;
    racerService.course = null;
  });

  /** The hub's side (HubService.battleHost): the races' physics on the arena */
  function host(terrain: TerrainProvider): HubRaceHost {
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
        } else if (actions[MoveAction.turn_right]) {
          racerService.rotate(racer, RotateDirection.right);
        } else if (actions[MoveAction.no_turn]) {
          racerService.rotate(racer, RotateDirection.front);
        }
      },
      updateHeight: (racer) => racerService.updateHeight(racer),
      resetHeight: (racer) => racerService.resetHeight(racer),
      cancelDrift: (racer) => racerService.cancelDrift(racer),
      push: (racer, dx, dy) => racerService.push(racer, dx, dy),
      setBonus: (racer, amount, duration) =>
        racerService.setBonus(racer, amount, duration),
      playerActions: () => input,
      heightAt: (x, y) => terrain.heightAt(x, y),
      ground: (x, y) => terrain.ground(x, y),
      isWater: (x, y) => terrain.isWater(x, y),
      isRoad: () => false,
    };
  }

  /** A battle as HubService.startBattle launches it: the player on the last start */
  function start(rules = RULES, items = true): HubBattle {
    const arena = decodeArena(arenaEntry()) as HubArena;
    const course = arena.course;
    racerService.terrain = ARENA_GROUND;
    racerService.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
    const opponents = drivers
      .slice(1, 1 + rules.opponents)
      .map((driver, i) =>
        gridRacer(
          course.checkpoints,
          rules.difficulty,
          driver,
          course.grid[i],
          arena.spawns[i].direction,
          { ai: createAi(i, rules.opponents, rules.aiSkill) }
        )
      );
    const player = gridRacer(
      course.checkpoints,
      rules.difficulty,
      drivers[0],
      course.grid[opponents.length],
      arena.spawns[opponents.length].direction,
      {}
    );
    const battle = new HubBattle(
      arena,
      rules,
      [player, ...opponents],
      {
        ...host(ARENA_GROUND),
        heartLost: (racer) => lost.push(racer),
        knockedOut: (racer) => out.push(racer),
      },
      now
    );
    racerService.obstacle = (racer, x, y) => battle.blocks(racer, x, y);
    for (const racer of battle.racers) {
      racerService.resetHeight(racer);
    }
    if (items) {
      const powerHost: PowerHost = {
        heightAt: () => 0,
        isWall: (x, y) =>
          battle.outside(x, y) || ARENA_GROUND.ground(x, y) <= 0.05,
        barrier: (x, y) => battle.outside(x, y),
        setBonus: (racer, amount, duration) =>
          racerService.setBonus(racer, amount, duration),
        push: (racer, dx, dy) => battle.push(racer, dx, dy),
        rankOf: (racer) => battle.rankOf(racer),
        swap: (a, b) => battle.swap(a, b),
        onHit: (racer, at, by) => battle.hit(racer, by, at),
        sound: () => undefined,
      };
      const powers = new Powers(new Scene(), battle.active, powerHost, null, {
        spots: arena.itemSpots,
        relief: true,
      });
      battle.items = powers;
      battle.boxes = (at) => powers.availableBoxes(at);
    }
    return battle;
  }

  const run = (battle: HubBattle, ticks: number, until?: () => boolean) => {
    for (let i = 0; i < ticks && !until?.(); i++) {
      now += STEP;
      battle.tick(now);
    }
  };

  it("gives every kart its hearts, keeps them on their starts until the countdown", () => {
    const battle = start();
    expect(battle.racers.every((racer) => racer.hearts === 3)).toBe(true);
    const before = battle.racers.map((racer) => [racer.x, racer.y]);
    const hud = battle.hud(now);
    expect(hud.countdown).toBe(3);
    expect(hud.battle?.hearts).toBe(3);
    expect(hud.battle?.left).toBe(8);
    expect(hud.battle?.timeLeft).toBe(180);
    run(battle, Math.floor((COUNTDOWN_DURATION - 100) / STEP));
    expect(battle.racers.map((racer) => [racer.x, racer.y])).toEqual(before);
    run(battle, 60);
    expect(battle.racers.some((racer) => racer.ai && racer.speed > 0)).toBe(
      true
    );
  });

  it("a hit takes a heart, the last one knocks out; the player out ends it (K.O.)", () => {
    const battle = start(RULES, false);
    run(battle, COUNTDOWN_DURATION / STEP + 10);
    const [player, ai] = battle.racers;
    battle.hit(ai, player, now);
    expect(ai.hearts).toBe(2);
    expect(lost).toEqual([ai]);
    expect(player.hitsGiven).toBe(1);
    battle.hit(ai, player, now);
    battle.hit(ai, player, now);
    expect(ai.outAt).toBeGreaterThanOrEqual(0);
    expect(out).toEqual([ai]);
    run(battle, 1);
    expect(battle.active).not.toContain(ai);
    expect(battle.hud(now).battle?.left).toBe(7);
    // (more objects on a kart out: nothing)
    battle.hit(ai, player, now);
    expect(lost.length).toBe(3);
    for (let i = 0; i < 3; i++) {
      battle.hit(player, null, now);
    }
    run(battle, 1);
    expect(battle.over).toBe(true);
    expect(battle.result).toBeNull();
    run(battle, BATTLE_END_DELAY / STEP + 2);
    const result = battle.result;
    expect(result?.battle).toEqual(
      expect.objectContaining({
        knockedOut: true,
        timeUp: false,
        game: "battle",
      })
    );
    // (the scores' screen: the KOs given, the player's hits given)
    expect(result?.battle?.stat).toBe(player.hitsGiven);
    expect(
      result?.standings.find((standing) => standing.isPlayer)?.facts?.kos
    ).toBe(1);
    expect(result?.standings).toHaveLength(8);
    // (the knocked out last: the player after the AI out before it)
    expect(result?.standings.at(-1)?.name).toBe(ai.name);
    expect(result?.standings.at(-2)?.isPlayer).toBe(true);
    expect(result?.position).toBe(7);
  });

  it("a battle played headless: the AIs take boxes, fight, and it ends with results", () => {
    const rules: Rules = {
      ...RULES,
      battle: { game: "battle", hearts: 2, duration: 60_000, crazy: false },
    };
    const battle = start(rules);
    let boxesTaken = false;
    run(battle, (COUNTDOWN_DURATION + 70_000) / STEP, () => {
      boxesTaken ||= battle.racers.some((racer) => racer.ai && racer.power);
      // (the player stays where it is, nobody stays out of the dome)
      for (const racer of battle.active) {
        expect(battle.outside(racer.x, racer.y)).toBe(false);
      }
      return battle.result !== null;
    });
    expect(boxesTaken).toBe(true);
    expect(lost.length).toBeGreaterThan(0);
    const result = battle.result;
    expect(result).not.toBeNull();
    expect(result?.standings).toHaveLength(8);
    expect(result?.standings.every((s) => s.hearts !== undefined)).toBe(true);
    expect(result?.battle).toBeDefined();
    // (ranked by hearts left, the knocked out after)
    const hearts = result?.standings.map((s) => s.hearts ?? 0) ?? [];
    const inPlay = hearts.filter((h) => h > 0);
    expect(inPlay).toEqual([...inPlay].sort((a, b) => b - a));
  });

  it("a pause: its end waits too", () => {
    const battle = start(RULES, false);
    run(battle, COUNTDOWN_DURATION / STEP + 10);
    for (let i = 0; i < 3; i++) {
      battle.hit(battle.player, null, now);
    }
    run(battle, 1);
    battle.shift(now, 5000);
    run(battle, BATTLE_END_DELAY / STEP + 2);
    expect(battle.result).toBeNull();
    now += 5000;
    run(battle, 1);
    expect(battle.result).not.toBeNull();
  });
});
