import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { Actions } from "../../ai/ai-driver";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { TerrainProvider } from "../../terrain/terrain-provider";
import { PowerHost, Powers } from "../../world/powers";
import { COUNTDOWN_DURATION } from "../race/hub-race";
import { BossArena, bossInfo, drawBossPower } from "./boss-catalog";
import { HubBossFight, bossCourse } from "./hub-boss";
import {
  BOLT_WARN,
  BURN_TIME,
  GROUND_TIME,
  SPIKE_STAND,
  WUKONG_HP,
  WUKONG_MISSILE_DAMAGE,
  WukongBody,
} from "./wukong";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const STEP = 1000 / 60;
const ARENA: BossArena = {
  id: "wukong",
  name: "Clairière des bambous",
  zone: "sakura",
  x: 1000,
  y: 1000,
  radius: 230,
  direction: 90,
};
const FLAT: TerrainProvider = {
  ground: () => 1,
  isWater: () => false,
  heightAt: () => 0,
};
const RULES: Rules = {
  mode: GameMode.arena,
  laps: null,
  items: true,
  difficulty: Difficulty.cc100,
  opponents: 0,
  countdown: true,
};

describe("HubBossFight against Wukong", () => {
  let racerService: RacerService;
  let driver: Driver;
  let now: number;
  let input: Actions;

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
    driver = Driver.fromJson(data.drivers[0]);
    now = 10_000;
    input = {};
  });

  afterEach(() => {
    racerService.terrain = null;
    racerService.obstacle = null;
    racerService.course = null;
  });

  /** The fight as HubService.startBoss launches it (its objects through Powers) */
  function start(items = true): { fight: HubBossFight; powers: Powers | null } {
    const course = bossCourse(ARENA);
    racerService.terrain = FLAT;
    racerService.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
    const player = gridRacer(
      course.checkpoints,
      RULES.difficulty,
      driver,
      course.grid[0],
      course.start.direction,
      {}
    );
    const fight = new HubBossFight(
      ARENA,
      bossInfo("wukong")!,
      RULES,
      player,
      {
        applyActions: (racer, actions) => {
          if (actions[MoveAction.go_forward]) {
            racerService.move(racer, MoveAction.go_forward);
          } else if (actions[MoveAction.go_backward]) {
            racerService.move(racer, MoveAction.go_backward);
          } else {
            racerService.move(racer, MoveAction.no_move);
          }
          racerService.rotate(racer, RotateDirection.front);
        },
        updateHeight: (racer) => racerService.updateHeight(racer),
        resetHeight: (racer) => racerService.resetHeight(racer),
        cancelDrift: (racer) => racerService.cancelDrift(racer),
        push: (racer, dx, dy) => racerService.push(racer, dx, dy),
        playerActions: () => input,
        heightAt: () => 0,
        ground: () => 1,
        isWater: () => false,
        isRoad: () => false,
        strike: (racer, at, heavy) =>
          powers?.hit(racer, at, 1100, null, { heavy }) ?? false,
      },
      now,
      5,
      () => 0.3
    );
    racerService.obstacle = (racer, x, y) => fight.blocks(racer, x, y);
    racerService.resetHeight(player);
    let powers: Powers | null = null;
    if (items) {
      const host: PowerHost = {
        heightAt: () => 0,
        isWall: (x, y) => fight.outside(x, y),
        barrier: (x, y) => fight.outside(x, y),
        setBonus: () => undefined,
        push: (racer, dx, dy) => fight.push(racer, dx, dy),
        rankOf: () => fight.rankOf(),
        swap: () => undefined,
        onHit: (racer, at) => fight.playerHit(at, racer.flipAt === at),
        draw: () => drawBossPower(fight.boss),
        sound: () => undefined,
      };
      powers = new Powers(new Scene(), fight.racers, host, null, {
        spots: course.boxes,
        relief: true,
        battle: true,
        foe: fight.powersFoe(),
      });
      fight.items = powers;
    }
    return { fight, powers };
  }

  const run = (fight: HubBossFight, ticks: number, until?: () => boolean) => {
    for (let i = 0; i < ticks && !until?.(); i++) {
      now += STEP;
      fight.tick(now);
    }
  };

  /** The kart given a missile, fired now */
  const fire = (fight: HubBossFight, powers: Powers) => {
    const player = fight.player;
    player.spinUntil = -1;
    player.power = "missile";
    player.powerUses = 1;
    player.powerRollUntil = -1;
    powers.use(player, now);
  };

  it("its HUD: four phases notched at 75 / 50 / 25 %, 5 hearts", () => {
    const { fight } = start(false);
    expect(fight.wukong).not.toBeNull();
    expect(() => fight.serpent).toThrow();
    expect(fight.hud(now).boss).toEqual(
      expect.objectContaining({
        hp: WUKONG_HP,
        maxHp: WUKONG_HP,
        phase: 0,
        phases: 4,
        notches: [0.75, 0.5, 0.25],
        playerHp: 5,
        weak: false,
      })
    );
  });

  it("a missile at him on his cloud is parried; perched, it hurts him", () => {
    const { fight, powers } = start();
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    const wukong = fight.wukong!;
    const player = fight.player;
    player.safeUntil = Infinity;
    // (on his cloud, over the arena)
    run(fight, 60);
    expect(wukong.weak()).toBe(false);
    fire(fight, powers!);
    run(
      fight,
      200,
      () => wukong.parriedAt > 0 || powers!.homing().length === 0
    );
    expect(wukong.hp).toBe(WUKONG_HP);
    expect(fight.hits).toBe(0);
    // (perched: the missile climbs to him on his bamboo)
    run(fight, 6000, () => wukong.state === "perched");
    expect(wukong.state).toBe("perched");
    expect(fight.hud(now).boss?.weak).toBe(true);
    fire(fight, powers!);
    let height = 0;
    for (let i = 0; i < 200 && wukong.hp === WUKONG_HP; i++) {
      const missile = powers!.homing()[0] as { z?: number } | undefined;
      height = Math.max(height, missile?.z ?? 0);
      now += STEP;
      fight.tick(now);
    }
    expect(wukong.hp).toBe(WUKONG_HP - WUKONG_MISSILE_DAMAGE);
    expect(fight.hits).toBe(1);
    expect(height).toBeGreaterThan(25);
  });

  it("its bolt ahead of the kart driving on: going on is caught, braking gets out of it", () => {
    for (const brake of [false, true]) {
      now = 10_000;
      input = {};
      const { fight } = start();
      const wukong = fight.wukong!;
      input = { [MoveAction.go_forward]: true };
      run(fight, COUNTDOWN_DURATION / STEP + 5);
      // (a kart up to speed: only the bolt ahead of it counts here)
      run(fight, 900, () => wukong.state === "cast");
      expect(wukong.state).toBe("cast");
      wukong.bolts.splice(1);
      const player = fight.player;
      const bolt = wukong.bolts[0];
      const a = player.angle;
      const along =
        (bolt.x - player.x) * Math.sin(a) + (bolt.y - player.y) * Math.cos(a);
      expect(along).toBeGreaterThanOrEqual(36 - 1e-6);
      if (brake) {
        input = { [MoveAction.go_backward]: true };
      }
      const before = fight.playerHp;
      run(fight, BOLT_WARN / STEP + 10, () => bolt.fallen);
      expect(bolt.fallen).toBe(true);
      run(fight, 2);
      expect(fight.playerHp < before, `brake ${brake}`).toBe(!brake);
    }
  });

  it("its embers cost a heart a second without a spin; its rock spikes are a wall", () => {
    const { fight } = start(false);
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    const wukong = fight.wukong!;
    const player = fight.player;
    wukong.hp = WUKONG_HP * 0.5;
    wukong.burns.push({
      x: player.x,
      y: player.y,
      at: now,
      until: now + BURN_TIME,
    });
    const before = fight.playerHp;
    run(fight, 1400 / STEP);
    expect(fight.playerHp).toBe(before - 2);
    expect(player.spinUntil < now).toBe(true);
    // (standing spikes ahead: a wall from outside)
    wukong.burns.splice(0);
    wukong.spikes.push({
      x: player.x + 30,
      y: player.y,
      at: now - 10,
      until: now + SPIKE_STAND,
      risen: true,
    });
    run(fight, 1);
    expect(fight.blocks(player, player.x + 30, player.y)).toBe(true);
    expect(fight.blocks(player, player.x + 15, player.y)).toBe(false);
  });

  it("phase 4: a missile on a clone in his window makes him vanish, the boss keeps his health", () => {
    const { fight, powers } = start();
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    const wukong = fight.wukong!;
    const player = fight.player;
    player.safeUntil = Infinity;
    wukong.hp = WUKONG_HP * 0.25;
    run(fight, 5);
    expect(wukong.bodies).toHaveLength(3);
    const clone = wukong.bodies.find((body) => !body.real)!;
    // (the clone on the ground ahead of the kart, the others far aside)
    const a = player.angle;
    const put = (body: WukongBody, dist: number, side: number) => {
      body.state = "grounded";
      body.since = now;
      body.until = now + GROUND_TIME * 4;
      body.x = player.x + Math.sin(a) * dist + Math.cos(a) * side;
      body.y = player.y + Math.cos(a) * dist - Math.sin(a) * side;
      body.z = 2;
    };
    for (const body of wukong.bodies) {
      const aside = body.index === 0 ? -150 : 150;
      put(body, 60, body === clone ? 0 : aside);
    }
    fire(fight, powers!);
    run(fight, 200, () => !clone.present);
    expect(clone.present).toBe(false);
    expect(wukong.hp).toBe(WUKONG_HP * 0.25);
    expect(fight.hits).toBe(0);
    expect(fight.radar(now).others).toHaveLength(1);
  });
});
