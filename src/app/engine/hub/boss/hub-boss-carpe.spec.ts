import { TestBed } from "@angular/core/testing";
import { Actions } from "../../ai/ai-driver";
import { node } from "../../ai/testing/circuit-files";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { KartClimb } from "../progression/kart-climb";
import { bossInfo } from "./boss-catalog";
import { Carpe, CARPE_HP } from "./carpe";
import { CARPE_ARENA, inDeep, SKY_FALL } from "./carpe-falls";
import { CarpePilot, sequence, SimPilot } from "./carpe-sim";
import { bossCourse, HubBossFight } from "./hub-boss";

const STEP = 1000 / 60;
const FLOOR = CARPE_ARENA.floor!;
const PLAYER: SimPilot = { speed: 2.4, reaction: 400, dodge: 0.85, aims: true };

describe("le combat de la Carpe céleste (hub-boss.ts), le vrai kart, en 200cc", () => {
  let driver: Driver;
  let now: number;
  let input: Actions;
  let service: RacerService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { playSound: () => undefined, stopSound: () => undefined },
        },
      ],
    });
    const { fs } = await node();
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { drivers: DriverJson[] };
    driver = Driver.fromJson(data.drivers[0]);
    now = 10_000;
    input = {};
    service = TestBed.inject(RacerService);
  });

  afterEach(() => {
    service.terrain = null;
    service.obstacle = null;
  });

  function start(seed = 4, from = 0) {
    const { x, y } = CARPE_ARENA;
    const climb = new KartClimb([], []);
    const heightAt = (px: number, py: number) =>
      climb.crags.at(px, py) > player.h + 8
        ? FLOOR
        : climb.groundOver(px, py, FLOOR);
    // (au-dessus du bassin, la Source le porte)
    const isWater = (px: number, py: number) =>
      inDeep(px - x, py - y) && !(heightAt(px, py) > FLOOR);
    const rules: Rules = {
      mode: GameMode.arena,
      laps: null,
      items: true,
      difficulty: Difficulty.cc200,
      opponents: 0,
      countdown: true,
    };
    const course = bossCourse(CARPE_ARENA);
    const player = gridRacer(
      course.checkpoints,
      Difficulty.cc200,
      driver,
      course.grid[0],
      course.start.direction,
      {}
    );
    player.h = FLOOR;
    service.terrain = { ground: () => 1, isWater, heightAt, ledges: true };
    service.resetHeight(player);
    const info = bossInfo("carpe-celeste")!;
    let hearts = 0;
    let hit = 0;
    let climbed = 0;
    let held = 0;
    const fight: HubBossFight = new HubBossFight(
      CARPE_ARENA,
      info,
      rules,
      player,
      {
        applyActions: (racer, actions) => {
          const on = climb.drive(
            racer,
            actions,
            {
              may: foe.lendsClaws,
              hit: racer.spinUntil > now,
              max: 2.6,
              ground: heightAt,
            },
            () => undefined
          );
          if (on) {
            climbed++;
            return;
          }
          racer.braking = !!actions[MoveAction.brake_turn];
          service.move(
            racer,
            actions[MoveAction.go_forward]
              ? MoveAction.go_forward
              : actions[MoveAction.go_backward]
                ? MoveAction.go_backward
                : MoveAction.no_move
          );
          service.rotate(
            racer,
            actions[MoveAction.turn_left]
              ? RotateDirection.left
              : actions[MoveAction.turn_right]
                ? RotateDirection.right
                : RotateDirection.front
          );
        },
        updateHeight: (racer) => {
          if (!climb.on) {
            service.updateHeight(racer);
          }
        },
        resetHeight: (racer) => service.resetHeight(racer),
        cancelDrift: (racer) => service.cancelDrift(racer),
        push: (racer, dx, dy) => {
          if (!climb.push(dx, dy)) {
            service.push(racer, dx, dy);
          }
        },
        playerActions: () => input,
        heightAt,
        ground: () => 1,
        isWater,
        isRoad: () => false,
        strike: (racer, at, heavy) => {
          if (at < hit) {
            return false;
          }
          hit = at + 2000;
          racer.speed = 0;
          racer.accelerationLevel = 0;
          racer.spinUntil = at + 900;
          fight.playerHit(at, heavy);
          return true;
        },
      },
      now,
      info.playerHp!,
      sequence(seed)
    );
    service.obstacle = (racer, px, py) =>
      fight.blocks(racer, px, py) || climb.into(racer, px, py);
    const foe = fight.foe as Carpe;
    if (from > 0) {
      foe.hp = Math.round(foe.notches[from - 1] * foe.maxHp);
      foe.restart();
    }
    const pilot = new CarpePilot(foe, PLAYER, sequence(seed * 7 + 3));
    const step = (drives: boolean) => {
      now += STEP;
      input = {};
      climb.setFight(foe.wall);
      if (drives) {
        const way = (player.rotation * Math.PI) / 180;
        const kart = {
          x: player.x - x,
          y: player.y - y,
          way,
          speed: player.speed,
          z: player.h - FLOOR,
        };
        const { want, pace, jump, press, across } = pilot.steer(
          now,
          kart,
          !!fight.hud(now)?.boss?.jump,
          climb.on
        );
        if (jump) {
          player.jumpStart = now;
        }
        const off = ((((want - way) * 180) / Math.PI + 540 + 720) % 360) - 180;
        // (sur le mur, il se penche vers sa place, puis se redresse)
        const aside = across === null ? 0 : (across - kart.x) / 25;
        const lean = 180 - 50 * Math.max(-1, Math.min(1, aside));
        const tilt = ((lean - player.rotation + 540 + 720) % 360) - 180;
        input = climb.on
          ? {
              [MoveAction.go_forward]: true,
              [MoveAction.turn_left]: tilt > 4,
              [MoveAction.turn_right]: tilt < -4,
            }
          : {
              [MoveAction.go_forward]:
                player.speed < pace &&
                (Math.abs(off) < 50 || player.speed < 1.1),
              [MoveAction.go_backward]: player.speed > pace + 0.35,
              [MoveAction.brake_turn]: Math.abs(off) > 35 && player.speed > 0.8,
              [MoveAction.turn_left]: off > 4,
              [MoveAction.turn_right]: off < -4,
            };
        if (foe.holds) {
          held++;
          input = { [MoveAction.jump]: press };
        }
      }
      const { playerHp } = fight;
      fight.tick(now);
      hearts += Math.max(0, playerHp - fight.playerHp);
    };
    return {
      fight,
      foe,
      player,
      step,
      climb,
      stats: () => ({ hearts, climbed, held }),
    };
  }

  it("entier : un pilote correct le finit, du premier plongeon à la Source", () => {
    const info = bossInfo("carpe-celeste")!;
    const times: number[] = [];
    const lost: number[] = [];
    let held = 0;
    for (const seed of [4, 11, 23, 37, 52, 61]) {
      const game = start(seed);
      const { fight, foe, step } = game;
      const from = now;
      while (!fight.outcome && now - from < 480_000) {
        step(true);
        // (il va au bout quoi qu'il perde : on compte ses cœurs à part)
        if (fight.playerHp < 3) {
          fight.playerHp = fight.playerMaxHp;
        }
      }
      expect(
        `${seed} ${fight.outcome} ${foe.state} ${foe.step} ${foe.hp}`
      ).toMatch(`${seed} won`);
      expect(game.stats().climbed).toBeGreaterThan(500);
      held += game.stats().held;
      times.push((now - from) / 1000);
      lost.push(game.stats().hearts);
    }
    const told = `cœurs perdus ${lost}, ${times.map(Math.round)} s`;
    times.sort((a, b) => a - b);
    expect(times[3], told).toBeGreaterThan(120);
    expect(times[3], told).toBeLessThan(300);
    expect(
      lost.filter((hearts) => hearts < info.playerHp!).length,
      told
    ).toBeGreaterThanOrEqual(4);
    // (les bulles prison l'ont pris au moins une fois, il en est sorti)
    expect(held).toBeGreaterThan(0);
  }, 60_000);

  it("planté là où il commence : perdu, la Carpe intacte", () => {
    const { fight, foe, step } = start();
    for (let k = 0; k < 60 * 180 && !fight.outcome; k++) {
      step(false);
    }
    expect(fight.outcome).toBe("lost");
    expect(foe.hp).toBe(CARPE_HP);
  });

  it("la cascade : il s'y accroche, monte jusqu'à la Source, y roule au sec", () => {
    const { fight, foe, player, step, climb } = start(8, 3);
    let top = 0;
    for (let k = 0; k < 60 * 120 && !foe.atSource; k++) {
      step(true);
      fight.playerHp = fight.playerMaxHp;
      top = Math.max(top, player.h - FLOOR);
    }
    expect(foe.atSource).toBe(true);
    expect(top).toBeGreaterThan(SKY_FALL - 10);
    for (let k = 0; k < 60 * 6 && !fight.outcome; k++) {
      step(true);
      fight.playerHp = fight.playerMaxHp;
      expect(player.h - FLOOR).toBeGreaterThan(SKY_FALL - 20);
    }
    // (quitté là-haut : plus de mur, plus de Source sous l'arène)
    climb.setFight(null);
    expect(climb.on).toBe(false);
    expect(climb.crags.at(CARPE_ARENA.x, CARPE_ARENA.y - 160)).toBeNaN();
  });
});
