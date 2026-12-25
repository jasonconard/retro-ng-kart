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
import { MUSHROOM_GLADE } from "./mushroom-glade";
import { KING_HP, KING_NOTCHES, RoiChampignon } from "./roi-champignon";
import { sequence } from "./roi-champignon-sim";

const STEP = 1000 / 60;
const FLOOR = 70;

describe("le combat du Roi champignon (hub-boss.ts), le vrai kart", () => {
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

  function start(difficulty = Difficulty.cc100) {
    service.terrain = {
      ground: () => 1,
      isWater: () => false,
      heightAt: () => FLOOR,
      ledges: true,
    };
    const rules: Rules = {
      mode: GameMode.arena,
      laps: null,
      items: true,
      difficulty,
      opponents: 0,
      countdown: true,
    };
    const course = bossCourse(MUSHROOM_GLADE);
    const player = gridRacer(
      course.checkpoints,
      difficulty,
      driver,
      course.grid[0],
      course.start.direction,
      {}
    );
    service.resetHeight(player);
    const info = bossInfo("roi-champignon")!;
    const lent: boolean[] = [];
    const strikes: number[] = [];
    const fight: HubBossFight = new HubBossFight(
      MUSHROOM_GLADE,
      info,
      rules,
      player,
      {
        applyActions: (racer, actions) => {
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
        heightAt: () => FLOOR,
        ground: () => 1,
        isWater: () => false,
        isRoad: () => false,
        strike: (racer, at, heavy) => {
          strikes.push(at);
          fight.playerHit(at, heavy);
          return true;
        },
        lendShrink: (on) => lent.push(on),
      },
      now,
      info.playerHp!,
      sequence(4)
    );
    service.obstacle = (racer, x, y) => fight.blocks(racer, x, y);
    const run = (ms: number) => {
      for (const end = now + ms; now < end;) {
        now += STEP;
        fight.tick(now);
      }
    };
    /** Le volant vers ce point, le gaz ouvert */
    const drive = (goal: { x: number; y: number }) => {
      const want =
        (Math.atan2(goal.x - player.x, goal.y - player.y) * 180) / Math.PI;
      const turn = ((((want - player.rotation) % 360) + 540) % 360) - 180;
      input = {
        // (il lève le pied pour tourner, comme un joueur)
        [MoveAction.go_forward]: Math.abs(turn) < 40 || player.speed < 0.7,
        [MoveAction.turn_left]: turn > 4,
        [MoveAction.turn_right]: turn < -4,
      };
    };
    return {
      fight,
      foe: fight.foe as RoiChampignon,
      player,
      run,
      drive,
      lent,
      strikes,
    };
  }

  const toPhase = (game: ReturnType<typeof start>, phase: number) => {
    const { foe, fight, run } = game;
    run(COUNTDOWN_DURATION + 50);
    if (phase > 0) {
      foe.hp = Math.round(KING_NOTCHES[phase - 1] * KING_HP);
    }
    input = {};
    const want = phase === 3 ? "flee" : "ronde";
    for (let k = 0; k < 60 * 40 && foe.state !== want; k++) {
      run(STEP);
      fight.playerHp = fight.playerMaxHp;
    }
    expect(foe.state).toBe(want);
    run(1000);
  };

  for (const difficulty of [
    Difficulty.cc50,
    Difficulty.cc100,
    Difficulty.cc150,
    Difficulty.cc200,
  ]) {
    for (const phase of [0, 1, 2]) {
      it(`un chapeau pris vers le vrai roi : la couronne, puis reposé au large (phase ${phase + 1}, ${difficulty})`, () => {
        const game = start(difficulty);
        const { fight, foe, player, run } = game;
        toPhase(game, phase);
        // (posé devant un chapeau, tourné vers le roi, lancé)
        const king = foe.real;
        let at = foe.caps.cap(0);
        for (let k = 0; k < foe.caps.count; k++) {
          const cap = foe.caps.cap(k);
          if (
            Math.hypot(cap.x - king.x, cap.y - king.y) <
            Math.hypot(at.x - king.x, at.y - king.y)
          ) {
            at = cap;
          }
        }
        const way = Math.atan2(king.x - at.x, king.y - at.y);
        player.x = at.x;
        player.y = at.y;
        player.rotation = player.heading = (way * 180) / Math.PI;
        player.angle = way;
        input = { [MoveAction.go_forward]: true };
        const { hp } = foe;
        let highest = 0;
        for (let k = 0; k < 300 && foe.hp === hp; k++) {
          run(STEP);
          fight.playerHp = fight.playerMaxHp;
          highest = Math.max(highest, player.h - FLOOR);
        }
        expect(foe.hp).toBe(hp - 1);
        expect(fight.hits).toBe(1);
        expect(highest).toBeGreaterThan(foe.crownHeight(now));
        // (il en repart, retombe, à côté)
        for (let k = 0; k < 400 && player.airborne; k++) {
          run(STEP);
        }
        expect(player.airborne).toBe(false);
        expect(player.h).toBeCloseTo(FLOOR, 1);
        expect(
          Math.hypot(player.x - king.x, player.y - king.y)
        ).toBeGreaterThan(16);
        run(200);
        expect(foe.caps.flight).toBeNull();
      });
    }

    it(`minuscule : rapetissé, il le rattrape et gagne, puis tout est rendu (${difficulty})`, () => {
      const game = start(difficulty);
      const { fight, foe, player, run, drive, lent } = game;
      const z = player.z;
      toPhase(game, 3);
      expect(lent).toEqual([true]);
      let still = 0;
      for (let k = 0; k < 60 * 150 && !fight.outcome; k++) {
        const { x, y } = player;
        drive(foe.real);
        run(STEP);
        fight.playerHp = fight.playerMaxHp;
        still =
          Math.hypot(player.x - x, player.y - y) < 0.05 &&
          input[MoveAction.go_forward]
            ? still + 1
            : 0;
        // (jamais planté contre une tige)
        expect(still).toBeLessThan(90);
      }
      expect(fight.outcome).toBe("won");
      run(STEP * 2);
      expect(lent).toEqual([true, false]);
      expect(player.slick).toBe(1);
      expect(player.z).toBe(z);
    });
  }

  it("quitté en pleine phase 4 : la taille est rendue", () => {
    const game = start();
    toPhase(game, 3);
    game.fight.release();
    expect(game.lent).toEqual([true, false]);
    expect(game.player.slick).toBe(1);
  });

  it("perdu : plus aucun coup, la taille rendue", () => {
    const game = start();
    const { fight, run, lent, strikes, foe } = game;
    toPhase(game, 3);
    fight.playerHp = 1;
    fight.playerHit(now, false);
    expect(fight.outcome).toBe("lost");
    strikes.length = 0;
    const { hp } = foe;
    run(8000);
    expect(lent).toEqual([true, false]);
    expect(strikes).toHaveLength(0);
    expect(foe.hp).toBe(hp);
    expect(fight.over).toBe(true);
  });

  it("après la défaite, le roi finit seul ce qu'il faisait, sans rien renvoyer au kart", () => {
    const game = start();
    const { fight, player, run } = game;
    toPhase(game, 0);
    fight.playerHp = 1;
    fight.playerHit(now, false);
    input = {};
    run(300);
    const { x, y } = player;
    run(6000);
    expect(Math.hypot(player.x - x, player.y - y)).toBeLessThan(120);
  });
});
