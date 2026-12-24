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
import { COUNTDOWN_DURATION } from "../race/hub-race";
import { bossInfo } from "./boss-catalog";
import { bossCourse, HubBossFight } from "./hub-boss";
import { DjNeon, NEON_HP } from "./dj-neon";
import { NeonPilot, SimPilot } from "./dj-neon-sim";
import { NEON_ARENA } from "./neon-stage";

const STEP = 1000 / 60;
const FLOOR = NEON_ARENA.floor!;
const PLAYER: SimPilot = { speed: 2.6, reaction: 350, dodge: 0.85, aims: true };

function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

describe("le combat de DJ Néon (hub-boss.ts), le vrai kart, en 200cc", () => {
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

  function start(seed = 4) {
    const { x, y } = NEON_ARENA;
    const heightAt = () => FLOOR;
    service.terrain = {
      ground: () => 1,
      isWater: () => false,
      heightAt,
      ledges: true,
    };
    const rules: Rules = {
      mode: GameMode.arena,
      laps: null,
      items: true,
      difficulty: Difficulty.cc200,
      opponents: 0,
      countdown: true,
    };
    const course = bossCourse(NEON_ARENA);
    const player = gridRacer(
      course.checkpoints,
      Difficulty.cc200,
      driver,
      course.grid[0],
      course.start.direction,
      {}
    );
    service.resetHeight(player);
    const info = bossInfo("dj-neon")!;
    let hearts = 0;
    let hit = 0;
    const fight: HubBossFight = new HubBossFight(
      NEON_ARENA,
      info,
      rules,
      player,
      {
        applyActions: (racer, actions) => {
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
        updateHeight: (racer) => void service.updateHeight(racer),
        resetHeight: (racer) => service.resetHeight(racer),
        cancelDrift: (racer) => service.cancelDrift(racer),
        push: (racer, dx, dy) => service.push(racer, dx, dy),
        playerActions: () => input,
        heightAt,
        ground: () => 1,
        isWater: () => false,
        isRoad: () => false,
        strike: (racer, at, heavy) => {
          // (comme les objets : un temps sauf après un coup)
          if (at < hit) {
            return false;
          }
          hit = at + 2000;
          racer.speed = 0;
          racer.accelerationLevel = 0;
          fight.playerHit(at, heavy);
          return true;
        },
      },
      now,
      info.playerHp!,
      sequence(seed)
    );
    service.obstacle = (racer, px, py) => fight.blocks(racer, px, py);
    const foe = fight.foe as DjNeon;
    const pilot = new NeonPilot(foe, PLAYER, sequence(seed * 7 + 3));
    const step = (drives: boolean) => {
      now += STEP;
      input = {};
      if (drives) {
        const way = (player.rotation * Math.PI) / 180;
        const { want, pace, jump } = pilot.steer(
          now,
          {
            x: player.x - x,
            y: player.y - y,
            way,
            speed: player.speed,
          },
          !!fight.hud(now)?.boss?.jump
        );
        if (jump) {
          player.jumpStart = now;
        }
        const off = ((((want - way) * 180) / Math.PI + 540 + 720) % 360) - 180;
        input = {
          [MoveAction.go_forward]:
            player.speed < pace && (Math.abs(off) < 50 || player.speed < 1.1),
          [MoveAction.go_backward]: player.speed > pace + 0.35,
          // (serré : le frein, comme un joueur)
          [MoveAction.brake_turn]: Math.abs(off) > 35 && player.speed > 0.8,
          [MoveAction.turn_left]: off > 4,
          [MoveAction.turn_right]: off < -4,
        };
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
      get hearts() {
        return hearts;
      },
    };
  }

  it("entier : un pilote correct le finit, de la première dalle au bouquet final", () => {
    const times: number[] = [];
    const lost: number[] = [];
    const info = bossInfo("dj-neon")!;
    for (const seed of [4, 11, 23, 37, 52, 61]) {
      const game = start(seed);
      const { fight, step } = game;
      const from = now;
      while (!fight.outcome && now - from < 480_000) {
        step(true);
        // (il va au bout quoi qu'il perde : on compte ses cœurs à part)
        if (fight.playerHp < 3) {
          fight.playerHp = fight.playerMaxHp;
        }
      }
      expect(`${seed} ${fight.outcome}`).toBe(`${seed} won`);
      times.push((now - from) / 1000);
      lost.push(game.hearts);
    }
    times.sort((a, b) => a - b);
    expect(times[3]).toBeGreaterThan(170);
    expect(times[3]).toBeLessThan(310);
    expect(
      lost.filter((hearts) => hearts < info.playerHp!).length,
      `cœurs perdus ${lost}, ${times.map(Math.round)} s`
    ).toBeGreaterThanOrEqual(4);
  }, 60_000);

  it("planté là où il commence : perdu, DJ Néon intact", () => {
    const { fight, foe, step } = start();
    for (let k = 0; k < 60 * 120 && !fight.outcome; k++) {
      step(false);
    }
    expect(fight.outcome).toBe("lost");
    expect(foe.hp).toBe(NEON_HP);
  });

  it("jamais planté dans la platine ni dans une enceinte", () => {
    const { player, step, fight } = start(8);
    let still = 0;
    for (let k = 0; k < 60 * 100 && !fight.outcome; k++) {
      const { x, y } = player;
      step(true);
      fight.playerHp = fight.playerMaxHp;
      still =
        now > 10_000 + COUNTDOWN_DURATION + 500 &&
        input[MoveAction.go_forward] &&
        Math.hypot(player.x - x, player.y - y) < 0.05
          ? still + 1
          : 0;
      expect(still).toBeLessThan(150);
    }
  });
});
