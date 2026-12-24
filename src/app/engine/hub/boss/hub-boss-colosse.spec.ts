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
import { Colosse, COLOSSE_HP, COLOSSE_ID, COLOSSE_NOTCHES } from "./colosse";
import { sequence } from "./colosse-sim";

const STEP = 1000 / 60;
const FLOOR = 70;
const ARENA = {
  id: COLOSSE_ID,
  name: "Le Colosse de givre",
  zone: "toundra",
  x: 13_190,
  y: 4800,
  radius: 300,
  direction: 180,
};

describe("le combat du Colosse de givre (hub-boss.ts), le vrai kart", () => {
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

  function start(difficulty = Difficulty.cc200) {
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
    const course = bossCourse(ARENA);
    const player = gridRacer(
      course.checkpoints,
      difficulty,
      driver,
      course.grid[0],
      course.start.direction,
      {}
    );
    service.resetHeight(player);
    const info = bossInfo(COLOSSE_ID)!;
    const lent: boolean[] = [];
    const strikes: number[] = [];
    const fight: HubBossFight = new HubBossFight(
      ARENA,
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
        lendStuds: (on) => lent.push(on),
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
      foe: fight.foe as Colosse,
      player,
      run,
      drive,
      lent,
      strikes,
    };
  }

  type Game = ReturnType<typeof start>;
  const spare = ({ fight }: Game) => {
    fight.playerHp = fight.playerMaxHp;
  };
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.hypot(a.x - b.x, a.y - b.y);

  /** Posé derrière un rocher quand il vise : il s'y brise */
  const bringDown = (game: Game) => {
    const { foe, player, run } = game;
    input = {};
    for (let k = 0; k < 60 * 120 && !foe.bare; k++) {
      if (foe.state === "aim" && !foe.run) {
        const rock = foe.rocks
          .filter((one) => one.back === 0)
          .sort((a, b) => apart(a, foe) - apart(b, foe))[0];
        const d = apart(rock, foe) || 1;
        player.x = rock.x + ((rock.x - foe.x) / d) * 50;
        player.y = rock.y + ((rock.y - foe.y) / d) * 50;
      }
      run(STEP);
      spare(game);
    }
    expect(foe.bare).toBe(true);
  };

  /** Vers son cœur, à côté du rocher qui barre la route */
  const round = (foe: Colosse, kart: { x: number; y: number }) => {
    const { heart } = foe;
    const long = apart(kart, heart) || 1;
    const [ux, uy] = [(heart.x - kart.x) / long, (heart.y - kart.y) / long];
    for (const rock of foe.rocks) {
      const [rx, ry] = [rock.x - kart.x, rock.y - kart.y];
      const along = rx * ux + ry * uy;
      const side = rx * uy - ry * ux;
      if (rock.back === 0 && along > 0 && along < long && Math.abs(side) < 28) {
        const out = side >= 0 ? -34 : 34;
        return { x: rock.x + uy * out, y: rock.y - ux * out };
      }
    }
    return heart;
  };

  for (const difficulty of [Difficulty.cc100, Difficulty.cc200]) {
    it(`écroulé, le vrai kart fonce dans son cœur (${difficulty})`, () => {
      const game = start(difficulty);
      const { foe, fight, run, drive } = game;
      run(COUNTDOWN_DURATION + 50);
      bringDown(game);
      const { hp } = foe;
      for (let k = 0; k < 60 * 8 && foe.state === "fallen"; k++) {
        drive(foe.heart);
        run(STEP);
        spare(game);
      }
      expect(foe.hp).toBeLessThan(hp);
      expect(fight.hits).toBe(hp - foe.hp);
      expect(game.lent).toEqual([]);
    });

    it(`la fin : ferré, il rattrape son cœur et gagne, les crampons repris (${difficulty})`, () => {
      const game = start(difficulty);
      const { foe, fight, run, drive, lent, player } = game;
      run(COUNTDOWN_DURATION + 50);
      foe.hp = Math.round(COLOSSE_NOTCHES[2] * COLOSSE_HP);
      for (let fall = 0; fall < 12 && !fight.outcome; fall++) {
        bringDown(game);
        expect(lent).toEqual([true]);
        for (let k = 0; k < 60 * 14 && foe.bare && !fight.outcome; k++) {
          // (un joueur contourne les rochers)
          drive(round(foe, player));
          run(STEP);
          spare(game);
          expect(player.slick).toBe(1);
        }
      }
      expect(fight.outcome).toBe("won");
      run(STEP * 2);
      expect(lent).toEqual([true, false]);
    });
  }

  it("sur ses plaques le kart glisse ; quitté, plus rien ne lui reste", () => {
    const game = start();
    const { foe, fight, player, run } = game;
    run(COUNTDOWN_DURATION + 50);
    foe.hp = Math.round(COLOSSE_NOTCHES[0] * COLOSSE_HP);
    let slid = false;
    for (let k = 0; k < 60 * 40 && !slid; k++) {
      const [one] = foe.frost.list;
      if (one) {
        player.x = one.x;
        player.y = one.y;
      }
      run(STEP);
      spare(game);
      slid = player.slick < 0.5;
    }
    expect(slid).toBe(true);
    fight.release();
    expect(player.slick).toBe(1);
  });

  it("ses rochers arrêtent le vrai kart", () => {
    const { foe, player, run, drive } = start();
    run(COUNTDOWN_DURATION + 50);
    const [rock] = foe.rocks;
    player.x = rock.x;
    player.y = rock.y + 60;
    for (let k = 0; k < 90; k++) {
      drive(rock);
      run(STEP);
      expect(apart(player, rock)).toBeGreaterThan(12);
    }
  });
});
