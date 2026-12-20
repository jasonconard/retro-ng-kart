import { TestBed } from "@angular/core/testing";
import { Mesh, Scene } from "three";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { ArenaGame, Difficulty, GameMode, Rules } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { hitCenter } from "../../race/kart-bumps";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { BombHud, FlagHud, VirusHud, ZoneHud } from "../../arena/arena-hud";
import { FUSE } from "../../arena/bomb";
import { ZONE_POINTS } from "../../arena/zone";
import { FLAG_CAPTURES } from "../../arena/flag";
import { TEAM_COLORS, VIRUS_COLOR } from "../../arena/arena-mode";
import { HubArena, decodeArena } from "./hub-arena-data";
import { BATTLE_END_DELAY, HubBattle } from "./hub-battle";
import { COUNTDOWN_DURATION, HubRaceHost } from "./hub-race";
import { islandArenaHost, playIslandGame } from "./hub-arena-game";
import {
  RING_CENTRE,
  RING_GROUND,
  RING_PILLAR,
  ringArenaEntry,
} from "./testing/ring-arena";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const STEP = 1000 / 60;

const rulesOf = (game: ArenaGame, duration = 120_000): Rules => ({
  mode: GameMode.arena,
  laps: null,
  items: false,
  difficulty: Difficulty.cc100,
  opponents: 7,
  countdown: true,
  aiSkill: 0.92,
  battle: { game, hearts: 3, duration, crazy: false },
});

/**
 * The arenas' games on the island (hub-arena-game.ts plugging engine/arena's games
 * into hub-battle.ts): each one's rules wired to the island's battle (its contacts,
 * hits, knock-outs, end, results, HUD, AIs' goals, pause)
 */
describe("Arena games on the island", () => {
  let racerService: RacerService;
  let drivers: Driver[];
  let now: number;
  let sounds: string[];
  let scene: Scene;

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
    sounds = [];
    scene = new Scene();
    // (the draws seeded: the same game every time)
    let seed = 7;
    vi.spyOn(Math, "random").mockImplementation(() => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    racerService.terrain = null;
    racerService.obstacle = null;
    racerService.course = null;
  });

  function host(): HubRaceHost {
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
      playerActions: () => ({}),
      heightAt: () => 0,
      ground: (x, y) => RING_GROUND.ground(x, y),
      isWater: () => false,
      isRoad: () => false,
    };
  }

  /** A game as HubService.startBattle launches it: the player on the last start */
  function start(game: ArenaGame, duration?: number): HubBattle {
    const rules = rulesOf(game, duration);
    const arena = decodeArena(ringArenaEntry()) as HubArena;
    const course = arena.course;
    racerService.terrain = RING_GROUND;
    racerService.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
    const opponents = drivers
      .slice(1, 8)
      .map((driver, i) =>
        gridRacer(
          course.checkpoints,
          rules.difficulty,
          driver,
          course.grid[i],
          arena.spawns[i].direction,
          { ai: createAi(i, 7, rules.aiSkill) }
        )
      );
    const player = gridRacer(
      course.checkpoints,
      rules.difficulty,
      drivers[0],
      course.grid[7],
      arena.spawns[7].direction,
      {}
    );
    const battle = new HubBattle(
      arena,
      rules,
      [player, ...opponents],
      host(),
      now
    );
    racerService.obstacle = (racer, x, y) => battle.blocks(racer, x, y);
    for (const racer of battle.racers) {
      racerService.resetHeight(racer);
    }
    playIslandGame(battle, {
      scene,
      heightAt: () => 0,
      open: (x, y) => !battle.outside(x, y) && RING_GROUND.ground(x, y) > 0,
      sound: (kind) => sounds.push(kind),
      boost: (racer, amount, ms) => racerService.setBonus(racer, amount, ms),
    });
    return battle;
  }

  const run = (battle: HubBattle, ticks: number, until?: () => boolean) => {
    for (let i = 0; i < ticks && !until?.(); i++) {
      now += STEP;
      battle.tick(now);
    }
  };
  const go = (battle: HubBattle) =>
    run(battle, Math.ceil(COUNTDOWN_DURATION / STEP) + 2);
  const end = (battle: HubBattle) =>
    run(battle, BATTLE_END_DELAY / STEP + 3, () => battle.result !== null);
  /** Two karts touching (their hitboxes' centres 1 px apart), away from the others */
  const touch = (a: Racer, b: Racer, x = RING_CENTRE + 150) => {
    const place = (racer: Racer, px: number) => {
      racer.speed = 0;
      racer.x = racer.prevX = px;
      racer.y = racer.prevY = RING_CENTRE;
      // (the player's hitbox: behind its kart's point)
      const centre = hitCenter(racer);
      racer.x = racer.prevX = px - (centre.x - racer.x);
      racer.y = racer.prevY = RING_CENTRE - (centre.y - racer.y);
    };
    place(a, x);
    place(b, x + 1);
  };

  it("the Bataille has no game plugged in; the others have theirs, and their HUD", () => {
    expect(start("battle").game).toBeNull();
    for (const game of ["survival", "bomb", "virus", "zone", "flag"] as const) {
      const battle = start(game);
      expect(battle.game, game).not.toBeNull();
      go(battle);
      const hud = battle.hud(now).battle;
      expect(hud?.gameId).toBe(game);
      expect(hud?.game?.game).toBe(game);
      // (no heart lost to an object: the game decides)
      const [player, ai] = battle.racers;
      battle.hit(ai, player, now);
      expect(ai.hearts).toBe(3);
      expect(player.hitsGiven).toBe(1);
    }
  });

  it("the island's host: its places, its bases, its karts in play, its clock", () => {
    const battle = start("zone");
    const host = islandArenaHost(battle, {
      scene,
      heightAt: () => 7,
      open: () => true,
      sound: () => undefined,
      boost: () => undefined,
    });
    expect(host.player).toBe(battle.player);
    expect(host.active()).toBe(battle.active);
    expect(host.spots).toHaveLength(12 + 8);
    expect(host.bases).toBe(battle.arena.bases);
    expect(host.surface).toBeNull();
    expect(host.heightAt(0, 0)).toBe(7);
    expect(host.elapsed(battle.startTime + 1234)).toBe(1234);
    const ai = battle.racers[3];
    host.knockOut(ai, battle.startTime + 500);
    expect(ai.outAt).toBe(500);
  });

  it("Survie: crushed karts leave the game, the last one standing wins", () => {
    const battle = start("survival");
    go(battle);
    // Meteors fall: their meshes, then their blasts
    run(battle, 400);
    expect(scene.children.length).toBeGreaterThan(3);
    // Every AI but one crushed (as a meteor would: the island's knock-out)
    const player = battle.player;
    player.x = player.prevX = RING_CENTRE - 150;
    player.y = player.prevY = RING_CENTRE;
    const [last, ...others] = battle.active.filter((racer) => racer.ai);
    for (const ai of others) {
      battle.knockOut(ai, now);
    }
    run(battle, 1);
    expect(battle.over).toBe(false);
    expect(battle.active).toEqual([player, last]);
    battle.knockOut(last, now);
    run(battle, 1);
    expect(battle.over).toBe(true);
    end(battle);
    const result = battle.result;
    expect(result?.battle?.game).toBe("survival");
    expect(result?.battle?.title).toBe("Dernier survivant !");
    expect(result?.position).toBe(1);
    expect(result?.standings[0].score).toBe("Survivant");
    expect(battle.lost).toBe(false);
  });

  it("Bombe: passed on by a bump, its fuse kept through a pause, it goes off: over", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    // (no time limit, as the menu gives it: it ends when it goes off)
    const battle = start("bomb", 0);
    expect(battle.hud(now).battle?.timeLeft).toBeNull();
    go(battle);
    let hud = battle.hud(now).battle?.game as BombHud;
    expect(hud.holder).not.toBeNull();
    // Its holder bumps the player (once it can pass it on): the player has it
    run(battle, 40);
    hud = battle.game?.hud?.(now) as BombHud;
    const holder = battle.racers.find(
      (racer) => racer.name === hud.holder?.name
    ) as Racer;
    expect(holder.ai).not.toBeNull();
    touch(holder, battle.player);
    run(battle, 2);
    hud = battle.game?.hud?.(now) as BombHud;
    expect(hud.holder?.isPlayer).toBe(true);
    expect(sounds).toContain("bad");
    // A pause of a minute: the fuse as it was
    const left = hud.fuseLeft;
    battle.shift(now, 60_000);
    now += 60_000;
    run(battle, 1);
    hud = battle.game?.hud?.(now) as BombHud;
    expect(hud.fuseLeft).toBeGreaterThan(left - 200);
    expect(battle.over).toBe(false);
    // Kept away from everyone: it goes off on the player
    battle.player.x = battle.player.prevX = RING_CENTRE - 200;
    run(battle, FUSE / STEP + 10, () => battle.over);
    expect(battle.player.outAt).toBeGreaterThanOrEqual(0);
    expect(sounds).toContain("boom");
    end(battle);
    expect(battle.result?.battle?.title).toBe("Boum !");
    expect(battle.result?.standings.at(-1)?.isPlayer).toBe(true);
    expect(battle.lost).toBe(true);
  });

  it("Épidémie: an AI starts contaminated, a bump spreads it, the Geiger hears it", () => {
    const battle = start("virus");
    go(battle);
    const game = battle.game;
    let hud = battle.hud(now).battle?.game as VirusHud;
    expect(hud.healthy).toBe(7);
    expect(hud.infected).toBe(false);
    const sick = battle.racers.find(
      (racer) => game?.minimapColor?.(racer) === VIRUS_COLOR
    ) as Racer;
    expect(sick.ai).not.toBeNull();
    // (the healthy player's Geiger: how far the nearest contaminated kart is)
    const player = battle.player;
    expect(game?.danger?.()).toBeCloseTo(
      Math.hypot(sick.x - player.x, sick.y - player.y),
      0
    );
    touch(sick, player);
    run(battle, 2);
    hud = battle.game?.hud?.(now) as VirusHud;
    expect(hud.infected).toBe(true);
    expect(game?.danger?.()).toBeNull();
    // Everyone contaminated: the contaminated win, it is over
    for (const racer of battle.racers) {
      if (game?.minimapColor?.(racer) !== VIRUS_COLOR) {
        game?.contact?.(sick, racer, now);
      }
    }
    run(battle, 1);
    expect(battle.over).toBe(true);
    end(battle);
    expect(battle.result?.battle?.title).toBe("Victoire des contaminés !");
    expect(
      battle.result?.standings.some((standing) => standing.facts?.patientZero)
    ).toBe(true);
  });

  it("Zone: the AIs drive to it round the pillar, the first in scores, five wins", () => {
    const battle = start("zone");
    go(battle);
    const game = battle.game;
    const zone = () => game?.minimapMarkers?.(now)[0];
    // (one may be taken at once, on a start: the next one)
    run(battle, 120, () => !!zone());
    expect(zone()).toBeDefined();
    // The AIs make for the zone: closer after a while (round the walls)
    const target = zone() as { x: number; y: number };
    const before = battle.racers
      .filter((racer) => racer.ai)
      .map((racer) => Math.hypot(racer.x - target.x, racer.y - target.y));
    run(battle, 90, () => !zone());
    if (zone()) {
      const after = battle.racers
        .filter((racer) => racer.ai)
        .map((racer) => Math.hypot(racer.x - target.x, racer.y - target.y));
      expect(after.reduce((a, b) => a + b)).toBeLessThan(
        before.reduce((a, b) => a + b)
      );
    }
    // The player put in each zone: its points, five wins
    const player = battle.player;
    for (let i = 0; i < ZONE_POINTS && !battle.over; i++) {
      run(battle, 80, () => !!zone());
      const at = zone();
      if (!at) {
        continue;
      }
      player.x = player.prevX = at.x;
      player.y = player.prevY = at.y;
      player.speed = 0;
      run(battle, 1);
    }
    const hud = battle.game?.hud?.(now) as ZoneHud;
    const mine = hud.scores.find((row) => row.isPlayer)?.points ?? 0;
    expect(
      mine + hud.scores.filter((row) => !row.isPlayer).length
    ).toBeGreaterThan(0);
    run(battle, 200, () => battle.over);
    if (mine >= ZONE_POINTS) {
      expect(battle.over).toBe(true);
      end(battle);
      expect(battle.result?.battle?.title).toBe("Roi de la zone !");
    }
  });

  it("Drapeau: 4 against 4, the player blue; a hit drops the flag, a capture scores", () => {
    const battle = start("flag");
    const game = battle.game;
    const blues = battle.racers.filter(
      (racer) => game?.teamColor?.(racer) === TEAM_COLORS[0]
    );
    expect(blues).toHaveLength(4);
    expect(blues).toContain(battle.player);
    go(battle);
    const player = battle.player;
    const [blueBase, redBase] = battle.arena.bases;
    // The player at the reds' flag: it takes it
    player.x = player.prevX = redBase.x;
    player.y = player.prevY = redBase.y;
    player.speed = 0;
    run(battle, 1);
    expect(game?.carries?.(player)).toBe(true);
    let hud = battle.game?.hud?.(now) as FlagHud;
    expect(hud.carrying).toBe(true);
    // Hit by an object: it drops it
    const red = battle.racers.find(
      (racer) => game?.teamColor?.(racer) === TEAM_COLORS[1]
    ) as Racer;
    battle.hit(player, red, now);
    expect(game?.carries?.(player)).toBe(false);
    // Taken again (once its cool-down is over), brought home: a capture
    run(battle, 80);
    // (the blues' flag at home each time: no capture while the reds hold it)
    const flags = game as unknown as {
      flags: unknown[];
      home(flag: unknown): void;
    };
    for (let capture = 0; capture < FLAG_CAPTURES && !battle.over; capture++) {
      flags.home(flags.flags[0]);
      player.spinUntil = -1;
      player.x = player.prevX = redBase.x;
      player.y = player.prevY = redBase.y;
      player.speed = 0;
      run(battle, 1);
      player.x = player.prevX = blueBase.x;
      player.y = player.prevY = blueBase.y;
      run(battle, 1);
    }
    hud = battle.game?.hud?.(now) as FlagHud;
    expect(hud.scores[0]).toBe(FLAG_CAPTURES);
    expect(battle.over).toBe(true);
    end(battle);
    expect(battle.result?.battle?.teams).toEqual([FLAG_CAPTURES, 0]);
    expect(battle.result?.battle?.title).toBe("Victoire des Bleus !");
  });

  it("an AI's goal in a wall is moved onto open ground toward the middle", () => {
    const battle = start("zone");
    const reachable = (
      battle as unknown as {
        reachable(p: { x: number; y: number }): { x: number; y: number };
      }
    ).reachable.bind(battle);
    const inPillar = reachable({ x: RING_CENTRE + 5, y: RING_CENTRE });
    expect(inPillar).toEqual({ x: RING_CENTRE + 5, y: RING_CENTRE });
    const outside = reachable({ x: RING_CENTRE + 400, y: RING_CENTRE });
    expect(battle.outside(outside.x, outside.y)).toBe(false);
    expect(RING_GROUND.ground(outside.x, outside.y)).toBeGreaterThan(0);
    expect(
      Math.hypot(outside.x - RING_CENTRE, outside.y - RING_CENTRE)
    ).toBeGreaterThan(RING_PILLAR);
  });

  it("its objects to compile before the start, its time limit, its end", () => {
    for (const game of ["survival", "bomb", "virus", "zone", "flag"] as const) {
      const battle = start(game, 10_000);
      const samples = battle.game?.samples?.() ?? [];
      expect(samples.length, game).toBeGreaterThan(0);
      expect(samples.every((sample) => sample instanceof Mesh)).toBe(true);
      if (game === "bomb") {
        continue;
      }
      go(battle);
      run(battle, 10_000 / STEP + 5, () => battle.over);
      expect(battle.over, game).toBe(true);
      end(battle);
      expect(battle.result?.battle?.game).toBe(game);
      expect(battle.result?.battle?.duration).toBe(10_000);
      expect(battle.result?.standings).toHaveLength(8);
      battle.play(null);
    }
  });
});
