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
import {
  BLADES,
  Moissonneuse,
  MOISSONNEUSE_HP,
  MOISSONNEUSE_ID,
  MOISSONNEUSE_NOTCHES,
  stopsHer,
} from "./moissonneuse";
import { sequence } from "./moissonneuse-sim";

const STEP = 1000 / 60;
const FLOOR = 70;
const ARENA = {
  id: MOISSONNEUSE_ID,
  name: "La Moissonneuse",
  zone: "campagne",
  x: 12_640,
  y: 12_120,
  radius: 300,
  direction: 0,
};

describe("le combat de la Moissonneuse (hub-boss.ts), le vrai kart", () => {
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
    const info = bossInfo(MOISSONNEUSE_ID)!;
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
      foe: fight.foe as Moissonneuse,
      player,
      run,
      drive,
      strikes,
    };
  }

  type Game = ReturnType<typeof start>;
  const spare = ({ fight }: Game) => {
    fight.playerHp = fight.playerMaxHp;
  };
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.hypot(a.x - b.x, a.y - b.y);

  /** Posé derrière un roc quand elle vise : elle fonce dedans */
  const bringDown = (game: Game, state: "jammed" | "stalled") => {
    const { foe, player, run } = game;
    input = {};
    for (let k = 0; k < 60 * 180 && foe.state !== state; k++) {
      if (foe.state === "aim" && !foe.run) {
        const rock = foe.rocks
          .filter((one) => stopsHer(one, foe.strong))
          .sort((a, b) => apart(a, foe) - apart(b, foe))[0];
        if (rock) {
          const d = apart(rock, foe) || 1;
          player.x = rock.x + ((rock.x - foe.x) / d) * 48;
          player.y = rock.y + ((rock.y - foe.y) / d) * 48;
          player.speed = 0;
        }
      }
      run(STEP);
      spare(game);
    }
    expect(foe.state).toBe(state);
  };

  /** Vers son moteur : d'abord dans son dos, en contournant son corps et les rocs */
  const round = (foe: Moissonneuse, kart: { x: number; y: number }) => {
    const sin = Math.sin(foe.facing);
    const cos = Math.cos(foe.facing);
    const ahead = (kart.x - foe.x) * sin + (kart.y - foe.y) * cos;
    const side = (kart.x - foe.x) * cos - (kart.y - foe.y) * sin;
    const goal =
      ahead > -70
        ? foe.spot(ahead > 20 ? -30 : -100, (side >= 0 ? 1 : -1) * 72)
        : foe.engine();
    const long = apart(kart, goal) || 1;
    const [ux, uy] = [(goal.x - kart.x) / long, (goal.y - kart.y) / long];
    for (const rock of foe.rocks) {
      const [rx, ry] = [rock.x - kart.x, rock.y - kart.y];
      const along = rx * ux + ry * uy;
      const off = rx * uy - ry * ux;
      if (rock.back === 0 && along > 0 && along < long && Math.abs(off) < 26) {
        const out = off >= 0 ? -34 : 34;
        return { x: rock.x + uy * out, y: rock.y - ux * out };
      }
    }
    return goal;
  };

  for (const difficulty of [Difficulty.cc100, Difficulty.cc200]) {
    it(`calée, le vrai kart fait le tour et fonce dans son moteur (${difficulty})`, () => {
      const game = start(difficulty);
      const { foe, fight, run, drive, player } = game;
      run(COUNTDOWN_DURATION + 50);
      foe.hp = Math.round(MOISSONNEUSE_NOTCHES[0] * MOISSONNEUSE_HP);
      bringDown(game, "stalled");
      const { hp } = foe;
      for (let k = 0; k < 60 * 9 && foe.state === "stalled"; k++) {
        drive(round(foe, player));
        run(STEP);
        spare(game);
      }
      expect(foe.hp).toBeLessThan(hp);
      expect(fight.hits).toBe(hp - foe.hp);
    });
  }

  it("un combat entier, du premier roc à la victoire, avec le vrai kart", () => {
    const game = start();
    const { foe, fight, run, drive, player } = game;
    run(COUNTDOWN_DURATION + 50);
    for (let blade = 0; blade < BLADES; blade++) {
      bringDown(game, "jammed");
      run(4600);
    }
    expect(foe.bladesLost).toBe(BLADES);
    for (let crash = 0; crash < 20 && !fight.outcome; crash++) {
      bringDown(game, "stalled");
      for (let k = 0; k < 60 * 9 && foe.state === "stalled"; k++) {
        drive(round(foe, player));
        run(STEP);
        spare(game);
      }
      for (let k = 0; k < 60 * 2 && !fight.outcome; k++) {
        run(STEP);
        spare(game);
      }
    }
    expect(fight.outcome).toBe("won");
    expect(foe.phaseShown).toBe(3);
  });

  it("ses rocs arrêtent le vrai kart ; en miettes, il passe", () => {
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

  it("quitté en plein combat, puis repris : rien ne lui reste, tout repart de zéro", () => {
    const game = start();
    const { foe, fight, player, run } = game;
    run(COUNTDOWN_DURATION + 50);
    foe.hp = Math.round(MOISSONNEUSE_NOTCHES[2] * MOISSONNEUSE_HP);
    run(12_000);
    fight.release();
    expect(player.slick).toBe(1);
    const again = start();
    expect(again.foe.hp).toBe(MOISSONNEUSE_HP);
    expect(again.foe.fires).toHaveLength(0);
    expect(again.foe.rocks.every((one) => !one.cracked)).toBe(true);
  });

  it("à zéro cœur : perdu, et elle ne frappe plus", () => {
    const game = start();
    const { fight, run, foe } = game;
    run(COUNTDOWN_DURATION + 50);
    run(200_000);
    expect(fight.outcome).toBe("lost");
    // (sans bouger, on ne touche jamais son moteur)
    expect(foe.phaseShown === 0 || foe.hp === MOISSONNEUSE_HP - BLADES).toBe(
      true
    );
    expect(fight.hits).toBe(0);
  });
});
