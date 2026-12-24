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
import { PowerHost, Powers } from "../../world/powers";
import { COUNTDOWN_DURATION } from "../race/hub-race";
import { BossArena, bossInfo, drawBossPower } from "./boss-catalog";
import { HubBossFight, bossCourse } from "./hub-boss";
import { Kraken, KRAKEN_HP, PLUNGE_TIME } from "./kraken";
import { KRAKEN_ARENA } from "./kraken-cove";
import { SEABED } from "./kraken-sea";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const STEP = 1000 / 60;
const ARENA: BossArena = KRAKEN_ARENA;
const RULES: Rules = {
  mode: GameMode.arena,
  laps: null,
  items: true,
  difficulty: Difficulty.cc100,
  opponents: 0,
  countdown: true,
};

describe("HubBossFight contre le Kraken", () => {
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
    // (l'eau de l'arène, puis le fond : ce que kraken-stage.ts donne au relief)
    let foe: Kraken | null = null;
    const heightAt = (x: number, y: number) => foe?.sea.rise(x, y) ?? 0;
    racerService.terrain = { ground: () => 1, isWater: () => false, heightAt };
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
      bossInfo("kraken")!,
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
        heightAt,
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
    foe = fight.foe as Kraken;
    racerService.obstacle = (racer, x, y) => fight.blocks(racer, x, y);
    racerService.resetHeight(player);
    let powers: Powers | null = null;
    if (items) {
      const host: PowerHost = {
        heightAt,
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

  it("son affichage : cinq phases, six cœurs, rien de la mer au départ", () => {
    const { fight } = start(false);
    expect(fight.hud(now).boss).toEqual(
      expect.objectContaining({
        id: "kraken",
        hp: KRAKEN_HP,
        phases: 5,
        phase: 0,
        sea: { inked: false, plunging: false, air: null },
      })
    );
    expect(fight.deep).toBeNull();
  });

  it("la dernière phase : entraîné sous la mer, il plonge, monte au saut, tire", () => {
    const { fight, powers } = start();
    const foe = fight.foe as Kraken;
    const { player } = fight;
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    fight.playerHp = 99;
    // (chaque phase finie en route)
    for (let phase = 1; phase < 5; phase++) {
      foe.hp = Math.round(foe.notches[phase - 1] * KRAKEN_HP);
      run(fight, 60 * 40, () => foe.phase === phase);
      expect(foe.phase).toBe(phase);
    }
    run(fight, 200, () => foe.plunging);
    expect(fight.hud(now).boss!.sea!.plunging).toBe(true);
    run(fight, PLUNGE_TIME / STEP + 5);
    expect(fight.deep).not.toBeNull();
    expect(player.h).toBeLessThan(0);
    expect(player.airborne).toBe(false);
    expect(fight.hud(now).boss!.sea!.air).not.toBeNull();
    // (sans toucher à rien : il descend, jamais sous le sable)
    run(fight, 60 * 8);
    expect(player.h).toBeGreaterThanOrEqual(SEABED);
    const low = player.h;
    input = { [MoveAction.go_forward]: true, [MoveAction.jump]: true };
    run(fight, 60 * 2);
    expect(player.h).toBeGreaterThan(low + 5);
    expect(
      Math.hypot(player.x - ARENA.x, player.y - ARENA.y)
    ).toBeLessThanOrEqual(ARENA.radius);
    // (un missile, l'œil ouvert : touché)
    input = {};
    run(fight, 60 * 60, () => foe.state === "stunned" && foe.weak(now));
    expect(foe.weak(now)).toBe(true);
    const before = foe.hp;
    const angle = foe.facing;
    player.x = foe.x + Math.sin(angle) * 70;
    player.y = foe.y + Math.cos(angle) * 70;
    player.rotation = (angle * 180) / Math.PI + 180;
    player.spinUntil = -1;
    player.power = "missile";
    player.powerUses = 1;
    player.powerRollUntil = -1;
    powers!.use(player, now);
    for (let k = 0; k < 90 && foe.hp === before; k++) {
      now += STEP;
      fight.tick(now);
      powers!.update(now);
    }
    expect(foe.hp).toBeLessThan(before);
  });

  it("chaque phase s'atteint directement (hubDebug.kraken)", () => {
    for (let phase = 1; phase < 5; phase++) {
      const { fight } = start(false);
      const foe = fight.foe as Kraken;
      foe.hp = Math.round(foe.notches[phase - 1] * KRAKEN_HP);
      fight.playerHp = 99;
      run(fight, (COUNTDOWN_DURATION + 15_000 + PLUNGE_TIME) / STEP, () =>
        phase < 4 ? foe.phase === phase && foe.state !== "phase" : !!fight.deep
      );
      expect(foe.phase).toBe(phase);
      expect(fight.deep !== null).toBe(phase === 4);
      now += 1000;
    }
  });

  it("quitté dans l'encre, ou sous la mer : rien n'en reste sous les roues", () => {
    const { fight } = start(false);
    run(fight, COUNTDOWN_DURATION / STEP + 5);
    const tick = vi
      .spyOn(fight.foe, "tick")
      .mockReturnValue({ slip: true } as ReturnType<Kraken["tick"]>);
    run(fight, 1);
    expect(fight.player.slick).toBeLessThan(1);
    tick.mockRestore();
    fight.player.sunk = 0.4;
    fight.release();
    expect(fight.player.slick).toBe(1);
    expect(fight.player.sunk).toBe(0);
  });
});
