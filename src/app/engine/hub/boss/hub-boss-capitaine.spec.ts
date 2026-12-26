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
import { PlatformSet } from "../hub-platforms";
import { bossInfo } from "./boss-catalog";
import { Capitaine, CAPITAINE_HP } from "./capitaine";
import { CapitainePilot, sequence } from "./capitaine-sim";
import {
  aboard,
  CAPITAINE_ARENA,
  DECK_Z,
  onShip,
  shipBlocks,
  shipDeck,
  shipPoint,
} from "./ghost-ship";
import { bossCourse, HubBossFight } from "./hub-boss";

const STEP = 1000 / 60;
const FLOOR = CAPITAINE_ARENA.floor!;
const PLAYER = {
  speed: 2.4,
  reaction: 380,
  dodge: 0.85,
  aims: true,
  items: Infinity,
};

describe("le combat du Capitaine fantôme (hub-boss.ts), le vrai kart, en 200cc", () => {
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
    const decks = new PlatformSet([], [shipDeck()]);
    let level = FLOOR;
    const heightAt = (x: number, y: number) =>
      Math.max(FLOOR, decks.floor(x, y, level)?.h ?? FLOOR);
    // (le bastingage : un mur, comme dans hub-tunnels.ts)
    const ground = (x: number, y: number) =>
      decks.floor(x, y, service.terrain ? level : FLOOR)?.rim ? 0 : 1;
    service.terrain = {
      ground,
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
    const course = bossCourse(CAPITAINE_ARENA);
    const player = gridRacer(
      course.checkpoints,
      Difficulty.cc200,
      driver,
      course.grid[0],
      course.start.direction,
      {}
    );
    service.resetHeight(player);
    const info = bossInfo("capitaine")!;
    let hearts = 0;
    let hit = 0;
    let cue = false;
    const fight: HubBossFight = new HubBossFight(
      CAPITAINE_ARENA,
      info,
      rules,
      player,
      {
        applyActions: (racer, actions) => {
          racer.braking = !!actions[MoveAction.brake_turn];
          service.move(
            racer,
            actions[MoveAction.go_backward]
              ? MoveAction.go_backward
              : actions[MoveAction.go_forward]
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
        ground,
        isWater: () => false,
        isRoad: () => false,
        bossEvents: (events) => {
          cue = !!events.jump;
        },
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
    service.obstacle = (racer, x, y) =>
      fight.blocks(racer, x, y) ||
      shipBlocks(CAPITAINE_ARENA, racer, x, y, racer.h - FLOOR);
    const foe = fight.foe as Capitaine;
    const pilot = new CapitainePilot(foe, PLAYER, sequence(seed * 7 + 3));
    /** Le nez contre la coque depuis (pas) ; il recule encore tant de pas */
    let pressed = 0;
    let backing = 0;
    const step = (drives: boolean) => {
      now += STEP;
      level = player.h;
      input = {};
      if (drives) {
        const way = (player.rotation * Math.PI) / 180;
        const { want, pace, jump } = pilot.steer(
          now,
          {
            x: player.x,
            y: player.y,
            z: player.h - FLOOR,
            way,
            speed: player.speed,
          },
          cue
        );
        if (jump) {
          player.jumpStart = now;
        }
        const off = ((((want - way) * 180) / Math.PI + 540 + 720) % 360) - 180;
        input = {
          [MoveAction.go_forward]:
            player.speed < pace && (Math.abs(off) < 50 || player.speed < 1.1),
          // (serré : le frein, comme un joueur)
          [MoveAction.brake_turn]: Math.abs(off) > 35 && player.speed > 0.8,
          [MoveAction.turn_left]: off > 4,
          [MoveAction.turn_right]: off < -4,
        };
        // (le nez dans la coque : il recule un peu, comme un joueur)
        pressed =
          input[MoveAction.go_forward] && Math.abs(player.speed) < 0.2
            ? pressed + 1
            : 0;
        if (pressed > 45) {
          pressed = 0;
          backing = 50;
        }
        if (backing > 0) {
          backing--;
          input = { ...input, [MoveAction.go_backward]: true };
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
      get hearts() {
        return hearts;
      },
    };
  }

  it("entier : un pilote correct le finit, de la bordée au duel sur le pont", () => {
    const times: number[] = [];
    const lost: number[] = [];
    for (const seed of [4, 11, 23, 37, 52, 61]) {
      const game = start(seed);
      const { fight, foe, player, step } = game;
      const seen = new Set<string>();
      const from = now;
      let high = 0;
      while (!fight.outcome && now - from < 480_000) {
        step(true);
        seen.add(foe.state);
        high = Math.max(high, player.h - FLOOR);
        // (il va au bout quoi qu'il perde : on compte ses cœurs à part)
        if (fight.playerHp < 3) {
          fight.playerHp = fight.playerMaxHp;
        }
      }
      expect(
        `${seed} ${fight.outcome} ${foe.phaseShown} ${foe.state} ${foe.hp}`
      ).toContain(`${seed} won`);
      expect([...seen]).toEqual(
        expect.arrayContaining(["dazed", "whirl", "planted", "lodged"])
      );
      expect(high).toBeGreaterThan(DECK_Z - 2);
      times.push((now - from) / 1000);
      lost.push(game.hearts);
    }
    times.sort((a, b) => a - b);
    const told = `cœurs perdus ${lost}, ${times.map((time) => Math.round(time))} s`;
    expect(times[3], told).toBeGreaterThan(100);
    expect(times[3], told).toBeLessThan(330);
    // (avec ses six cœurs, il gagne le plus souvent)
    expect(
      lost.filter((one) => one < bossInfo("capitaine")!.playerHp!).length,
      told
    ).toBeGreaterThanOrEqual(3);
  }, 90_000);

  it("planté là où il commence : perdu, le Capitaine intact", () => {
    const { fight, foe, step } = start();
    for (let k = 0; k < 60 * 120 && !fight.outcome; k++) {
      step(false);
    }
    expect(fight.outcome).toBe("lost");
    expect(foe.hp).toBe(CAPITAINE_HP);
  });

  it("en balade : la rampe porte le kart jusqu'au pont, la coque l'arrête", () => {
    const { player } = start();
    service.obstacle = (racer, x, y) =>
      shipBlocks(CAPITAINE_ARENA, racer, x, y, racer.h - FLOOR);
    const decks = new PlatformSet([], [shipDeck()]);
    service.terrain = {
      ground: () => 1,
      isWater: () => false,
      heightAt: (x, y) =>
        Math.max(FLOOR, decks.floor(x, y, player.h)?.h ?? FLOOR),
      ledges: true,
    };
    const drive = (
      from: { x: number; y: number },
      to: { x: number; y: number }
    ) => {
      player.x = from.x;
      player.y = from.y;
      player.h = player.prevH = FLOOR;
      player.airborne = false;
      player.speed = 0;
      player.rotation =
        (Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI;
      for (let k = 0; k < 60 * 7; k++) {
        service.move(player, MoveAction.go_forward);
        service.updateHeight(player);
      }
      return onShip(CAPITAINE_ARENA, player.x, player.y);
    };
    const at = (s: number, t: number) => shipPoint(CAPITAINE_ARENA, s, t);
    const up = drive(at(-60, 5), at(300, 5));
    expect(up.s).toBeGreaterThan(330);
    expect(player.h - FLOOR).toBeCloseTo(DECK_Z, 0);
    expect(aboard(CAPITAINE_ARENA, player.x, player.y, DECK_Z)).not.toBeNull();
    // (de la plage, droit dans les canons)
    const side = drive(at(240, 180), at(240, 0));
    expect(side.t).toBeGreaterThan(64);
    expect(player.h).toBeCloseTo(FLOOR, 0);
  });
});
