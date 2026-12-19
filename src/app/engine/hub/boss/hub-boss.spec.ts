import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { Actions } from "../../ai/ai-driver";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { POWERS } from "../../models/power";
import { gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { TerrainProvider } from "../../terrain/terrain-provider";
import { PowerHost, Powers } from "../../world/powers";
import { COUNTDOWN_DURATION } from "../race/hub-race";
import { insidePolygon } from "../race/hub-race-data";
import {
  BOSSES,
  BossArena,
  HEAVY_DAMAGE,
  HIT_DAMAGE,
  drawBossPower,
} from "./boss-catalog";
import {
  BOSS_END_DELAY,
  HubBossFight,
  bossBoxes,
  bossCourse,
  bossStart,
} from "./hub-boss";
import { MISSILE_DAMAGE, SERPENT_HP } from "./sand-serpent";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const STEP = 1000 / 60;
const ARENA: BossArena = {
  id: "sand-serpent",
  name: "Serpent des sables",
  zone: "desert",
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

describe("boss arena course", () => {
  it("makes a dome round the arena, the kart's start and the boxes inside", () => {
    const course = bossCourse(ARENA);
    const start = bossStart(ARENA);
    expect(course.grid).toEqual([{ x: start.x, y: start.y }]);
    expect(course.checkpoints).toEqual([]);
    expect(insidePolygon(course.dome, start.x, start.y)).toBe(true);
    for (const box of bossBoxes(ARENA)) {
      expect(insidePolygon(course.dome, box.x, box.y)).toBe(true);
    }
    expect(insidePolygon(course.dome, ARENA.x + 300, ARENA.y)).toBe(false);
  });
});

describe("HubBossFight", () => {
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
      BOSSES[0],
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
      7,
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
        foe: {
          target: () => fight.serpent.target(),
          reached: (x, y, r) => fight.serpent.reached(x, y, r),
          struck: (x, y, z, r) => fight.serpent.struck(x, y, z, r),
          hit: (kind, _by, at) => fight.bossHit(kind, at),
        },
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

  it("holds the kart during the countdown; its HUD: both healths", () => {
    const { fight } = start(false);
    const hud = fight.hud(now);
    expect(hud.countdown).toBe(3);
    expect(hud.boss).toEqual(
      expect.objectContaining({
        hp: SERPENT_HP,
        maxHp: SERPENT_HP,
        playerHp: 7,
        playerMaxHp: 7,
        phase: 0,
        outcome: null,
      })
    );
    const { x, y } = fight.player;
    input = { [MoveAction.go_forward]: true };
    run(fight, Math.floor((COUNTDOWN_DURATION - 100) / STEP));
    expect([fight.player.x, fight.player.y]).toEqual([x, y]);
    run(fight, 30);
    expect(fight.player.speed).toBeGreaterThan(0);
  });

  it("takes the player's health (normal and heavy hits); at 0: lost", () => {
    const { fight } = start(false);
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    fight.playerHit(now, false);
    expect(fight.playerHp).toBe(7 - HIT_DAMAGE);
    fight.playerHit(now, true);
    expect(fight.playerHp).toBe(7 - HIT_DAMAGE - HEAVY_DAMAGE);
    for (let i = 0; i < 5; i++) {
      fight.playerHit(now, false);
    }
    expect(fight.playerHp).toBe(0);
    expect(fight.outcome).toBe("lost");
    // (its outcome shown after the delay)
    expect(fight.hud(now).boss?.outcome).toBeNull();
    run(fight, BOSS_END_DELAY / STEP + 2);
    expect(fight.over).toBe(true);
    expect(fight.hud(now).boss?.outcome).toBe("lost");
  });

  it("a defeat takes nothing: the kart keeps its object", () => {
    const { fight } = start(false);
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    fight.player.power = "missile";
    fight.player.powerUses = 2;
    for (let i = 0; i < 7; i++) {
      fight.playerHit(now, false);
    }
    expect(fight.outcome).toBe("lost");
    expect(fight.player.power).toBe("missile");
    expect(fight.player.powerUses).toBe(2);
  });

  it("counts the objects that touched it, its time stops at its end", () => {
    const { fight } = start(false);
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    run(fight, 600, () => fight.serpent.out);
    run(fight, 10);
    expect(fight.bossHit("missile", now)).toBe(true);
    expect(fight.hits).toBe(1);
    fight.serpent.hp = 1;
    run(fight, 60);
    run(fight, 600, () => fight.serpent.out);
    run(fight, 10);
    expect(fight.bossHit("missile", now)).toBe(true);
    run(fight, 2);
    const time = fight.hud(now).boss!.time;
    run(fight, BOSS_END_DELAY / STEP + 2);
    expect(fight.hud(now).boss).toEqual(
      expect.objectContaining({ outcome: "won", hits: 2, time })
    );
  });

  it("its radar: the kart, the serpent out, its warning, within the dome", () => {
    const { fight } = start(false);
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    const radar = fight.radar(now);
    expect(Math.hypot(radar.player.x, radar.player.y)).toBeLessThan(1);
    run(fight, 600, () => fight.serpent.state === "warn");
    expect(fight.radar(now).warning).not.toBeNull();
    run(fight, 600, () => fight.serpent.out);
    run(fight, 5);
    expect(fight.radar(now).serpent).not.toBeNull();
  });

  it("the boss at 0: won", () => {
    const { fight } = start(false);
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    // (under the sand: no hit)
    expect(fight.bossHit("missile", now)).toBe(false);
    run(fight, 600, () => fight.serpent.out);
    run(fight, 10);
    fight.serpent.hp = 1;
    expect(fight.bossHit("missile", now)).toBe(true);
    run(fight, 2);
    expect(fight.outcome).toBe("won");
    run(fight, BOSS_END_DELAY / STEP + 2);
    expect(fight.hud(now).boss?.outcome).toBe("won");
    // (over: no more hits on the player)
    fight.playerHit(now, true);
    expect(fight.playerHp).toBe(7);
  });

  it("a missile fired as the serpent is out homes in on it", () => {
    const { fight, powers } = start();
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    const player = fight.player;
    run(fight, 600, () => fight.serpent.out);
    expect(fight.serpent.out).toBe(true);
    // (the kart safe from its blows meanwhile: only the missile counts here)
    player.safeUntil = now + 60_000;
    player.spinUntil = -1;
    player.power = "missile";
    player.powerUses = POWERS.missile.uses;
    player.powerRollUntil = -1;
    powers.use(player, now);
    expect(powers.homing()).toHaveLength(1);
    const before = fight.serpent.hp;
    run(fight, 200, () => fight.serpent.hp < before);
    expect(fight.serpent.hp).toBe(before - MISSILE_DAMAGE);
  });

  it("comes out ahead of the kart driving at it: going on is caught, braking gets out of it", () => {
    for (const hp of [SERPENT_HP, 2]) {
      for (const brake of [false, true]) {
        now = 10_000;
        input = {};
        // (its blows through the objects' rules, as on the island)
        const { fight } = start();
        fight.serpent.hp = hp;
        // (the kart heading for the middle, up to speed)
        input = { [MoveAction.go_forward]: true };
        run(fight, COUNTDOWN_DURATION / STEP + 5);
        const serpent = fight.serpent;
        run(fight, 900, () => serpent.state === "warn");
        const player = fight.player;
        const a = player.angle;
        const along =
          (serpent.exit.x - player.x) * Math.sin(a) +
          (serpent.exit.y - player.y) * Math.cos(a);
        expect(along).toBeGreaterThanOrEqual(36 - 1e-6);
        if (brake) {
          input = { [MoveAction.go_backward]: true };
        }
        const before = fight.playerHp;
        run(fight, 200, () => serpent.state === "leap");
        const caught = fight.playerHp < before;
        expect(caught, `phase ${serpent.phase} brake ${brake}`).toBe(!brake);
      }
    }
  });

  it("a missile meets the serpent where it is, in the air: it climbs to it, bursts on its body", () => {
    const { fight, powers } = start();
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    const player = fight.player;
    run(fight, 600, () => fight.serpent.state === "warn");
    // (the kart aside its way, facing the middle of its leap, out of its blows)
    const serpent = fight.serpent;
    const mx = (serpent.exit.x + serpent.dive.x) / 2;
    const my = (serpent.exit.y + serpent.dive.y) / 2;
    player.x = player.prevX = mx + 70;
    player.y = player.prevY = my;
    player.angle = -Math.PI / 2;
    player.safeUntil = now + 60_000;
    run(fight, 600, () => serpent.out);
    run(fight, 12);
    player.spinUntil = -1;
    player.power = "missile";
    player.powerUses = 1;
    player.powerRollUntil = -1;
    powers.use(player, now);
    const before = serpent.hp;
    let height = 0;
    let hitAt: { x: number; y: number; z: number } | null = null;
    for (let i = 0; i < 200 && serpent.hp === before; i++) {
      const missile = powers.homing()[0] as {
        x: number;
        y: number;
        z?: number;
      };
      if (missile) {
        hitAt = { x: missile.x, y: missile.y, z: missile.z ?? 0 };
        height = Math.max(height, missile.z ?? 0);
      }
      now += STEP;
      fight.tick(now);
    }
    expect(serpent.hp).toBe(before - MISSILE_DAMAGE);
    expect(fight.hits).toBe(1);
    // (it flew up to its body: no burst on the sand under it)
    expect(height).toBeGreaterThan(15);
    expect(hitAt!.z).toBeGreaterThan(15);
  });

  it("a missile fired while it is under the sand does not touch it", () => {
    const { fight, powers } = start();
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    const player = fight.player;
    player.safeUntil = now + 60_000;
    expect(fight.serpent.out).toBe(false);
    player.power = "missile";
    player.powerUses = 1;
    player.powerRollUntil = -1;
    powers.use(player, now);
    // (straight on, out of the dome before it comes out)
    run(fight, 40);
    expect(fight.serpent.hp).toBe(SERPENT_HP);
  });
});
