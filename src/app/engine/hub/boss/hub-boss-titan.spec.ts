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
import { MOUNDS, TITAN_ARENA, craterZ, inLake } from "./titan-crater";
import { TITAN_HP, TITAN_NOTCHES, TitanLave } from "./titan-lave";
import { TitanPilot } from "./titan-lave-sim";

const STEP = 1000 / 60;
const FLOOR = TITAN_ARENA.floor!;
const PLAYER = { speed: 2.6, reaction: 320, dodge: 0.85, lure: 0.8 };

function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

describe("le combat du Titan de lave (hub-boss.ts), le vrai kart, en 200cc", () => {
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
    const { x, y } = TITAN_ARENA;
    const heightAt = (px: number, py: number) =>
      FLOOR + craterZ(px - x, py - y);
    const lava = (px: number, py: number) => inLake(px - x, py - y);
    service.terrain = {
      ground: (px, py) => (lava(px, py) ? 0 : 1),
      isWater: lava,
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
    const course = bossCourse(TITAN_ARENA);
    const player = gridRacer(
      course.checkpoints,
      Difficulty.cc200,
      driver,
      course.grid[0],
      course.start.direction,
      {}
    );
    service.resetHeight(player);
    const info = bossInfo("titan-lave")!;
    let hearts = 0;
    let hit = 0;
    const fight: HubBossFight = new HubBossFight(
      TITAN_ARENA,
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
        ground: (px, py) => (lava(px, py) ? 0 : 1),
        isWater: lava,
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
    const foe = fight.foe as TitanLave;
    const pilot = new TitanPilot(foe, PLAYER, sequence(seed * 7 + 3));
    const step = (drives: boolean) => {
      now += STEP;
      input = {};
      if (drives) {
        const way = (player.rotation * Math.PI) / 180;
        const { want, pace } = pilot.steer(now, {
          x: player.x - x,
          y: player.y - y,
          way,
          speed: player.speed,
        });
        const off = ((((want - way) * 180) / Math.PI + 540 + 720) % 360) - 180;
        input = {
          [MoveAction.go_forward]:
            player.speed < pace && (Math.abs(off) < 50 || player.speed < 1.1),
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

  it("entier : un pilote correct le finit, du premier poing au saut sur son front", () => {
    const times: number[] = [];
    let kept = 0;
    const lost: number[] = [];
    const info = bossInfo("titan-lave")!;
    for (const seed of [4, 11, 23, 37, 52, 61]) {
      const game = start(seed);
      const { fight, foe, step } = game;
      const seen = new Set<string>();
      const from = now;
      while (!fight.outcome && now - from < 420_000) {
        step(true);
        seen.add(foe.state);
        // (il va au bout quoi qu'il perde : on compte ses cœurs à part)
        if (fight.playerHp < 3) {
          fight.playerHp = fight.playerMaxHp;
        }
      }
      expect(`${seed} ${fight.outcome}`).toBe(`${seed} won`);
      expect([...seen]).toEqual(
        expect.arrayContaining(["fist", "tide", "break", "chase", "leap"])
      );
      times.push((now - from) / 1000);
      kept += game.hearts < info.playerHp! ? 1 : 0;
      lost.push(game.hearts);
    }
    times.sort((a, b) => a - b);
    expect(times[3]).toBeGreaterThan(100);
    expect(times[3]).toBeLessThan(330);
    // (avec ses sept cœurs, il gagne le plus souvent)
    expect(
      kept,
      `cœurs perdus ${lost}, ${times.map(Math.round)} s`
    ).toBeGreaterThanOrEqual(4);
  }, 60_000);

  it("planté là où il commence : perdu, le Titan intact", () => {
    const { fight, foe, step } = start();
    for (let k = 0; k < 60 * 120 && !fight.outcome; k++) {
      step(false);
    }
    expect(fight.outcome).toBe("lost");
    expect(foe.hp).toBe(TITAN_HP);
  });

  it("sur un tertre pendant la marée : au sec", () => {
    const game = start();
    const { fight, foe, player, step } = game;
    while (now < 10_000 + COUNTDOWN_DURATION + 100) {
      step(false);
    }
    foe.hp = Math.round(TITAN_NOTCHES[0] * TITAN_HP);
    foe.restart(now);
    player.x = TITAN_ARENA.x + MOUNDS[1].x;
    player.y = TITAN_ARENA.y + MOUNDS[1].y;
    service.resetHeight(player);
    for (let k = 0; k < 60 * 8; k++) {
      step(false);
      if (foe.state !== "tide" && k > 120) {
        break;
      }
    }
    expect(fight.playerHp).toBe(fight.playerMaxHp);
  });

  it("jamais planté dans un poing ni dans les éboulis", () => {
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
