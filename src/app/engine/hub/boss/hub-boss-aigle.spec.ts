import { TestBed } from "@angular/core/testing";
import { Actions } from "../../ai/ai-driver";
import { node } from "../../ai/testing/circuit-files";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { DriverService } from "../../services/driver.service";
import { RacerService } from "../../services/racer.service";
import { wallPoint, wallSpot, wallTop } from "../progression/climber";
import { KartClimb } from "../progression/kart-climb";
import { COUNTDOWN_DURATION } from "../race/hub-race";
import { aerieCrags, aerieOf } from "./aerie";
import { Aigle, LANES, laneAt } from "./aigle";
import { SIM_ARENA, sequence } from "./aigle-sim";
import { BossArena, bossInfo } from "./boss-catalog";
import { BOSS_END_DELAY, HubBossFight, bossCourse } from "./hub-boss";

const STEP = 1000 / 60;
const FLOOR = SIM_ARENA.floor;

describe("le combat de l'Aigle des cimes (hub-boss.ts), le vrai kart sur la vraie paroi", () => {
  let driver: Driver;
  let now: number;
  let input: Actions;
  let climb: KartClimb;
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
    const arena: BossArena = {
      ...SIM_ARENA,
      id: "aigle",
      name: "Aire des vents",
      zone: "montagne",
    };
    const aerie = aerieOf(arena);
    arena.aerie = aerie;
    climb = new KartClimb([]);
    climb.setArena([aerie.wall], aerieCrags(aerie));
    const height = (x: number, y: number) => {
      const top = climb.crags.at(x, y);
      return Number.isNaN(top) ? FLOOR : top;
    };
    service.terrain = {
      ground: () => 1,
      isWater: () => false,
      heightAt: height,
      ledges: true,
    };
    const drivers = TestBed.inject(DriverService);
    const rules: Rules = {
      mode: GameMode.arena,
      laps: null,
      items: true,
      difficulty,
      opponents: 0,
      countdown: true,
    };
    const course = bossCourse(arena);
    const player = gridRacer(
      course.checkpoints,
      difficulty,
      driver,
      course.grid[0],
      course.start.direction,
      {}
    );
    service.resetHeight(player);
    const info = bossInfo("aigle")!;
    const strikes: number[] = [];
    const fight: HubBossFight = new HubBossFight(
      arena,
      info,
      rules,
      player,
      {
        applyActions: (racer, actions) => {
          const foe = fight.foe as Aigle;
          if (
            climb.drive(
              racer,
              actions,
              {
                may: foe.lendsClaws,
                hit: racer.spinUntil > now,
                max: drivers.getCarMaxSpeed(racer),
                ground: height,
              },
              () => undefined
            )
          ) {
            return;
          }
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
        heightAt: height,
        ground: () => 1,
        isWater: () => false,
        isRoad: () => false,
        strike: (racer, at, heavy) => {
          strikes.push(at);
          racer.spinUntil = at + 1100;
          fight.playerHit(at, heavy);
          return true;
        },
      },
      now,
      info.playerHp!,
      sequence(4)
    );
    service.obstacle = (racer, x, y) => fight.blocks(racer, x, y);
    return { fight, foe: fight.foe as Aigle, player, aerie, strikes };
  }

  const run = (fight: HubBossFight, ms: number) => {
    for (const end = now + ms; now < end;) {
      now += STEP;
      fight.tick(now);
    }
  };

  /** Au pied de la paroi, l'aigle retranché dans son nid */
  function toNest(difficulty = Difficulty.cc100) {
    const game = start(difficulty);
    const { fight, foe, player, aerie } = game;
    run(fight, COUNTDOWN_DURATION + 50);
    foe.hp = 2;
    const at = wallSpot(aerie.wall, 0, -50);
    for (let k = 0; k < 900 && foe.state !== "nest"; k++) {
      player.x = at.x;
      player.y = at.y;
      player.speed = player.accelerationLevel = 0;
      player.rotation = player.heading = aerie.wall.way;
      player.angle = (aerie.wall.way * Math.PI) / 180;
      run(fight, STEP);
      fight.playerHp = fight.playerMaxHp;
    }
    expect(foe.state).toBe("nest");
    return game;
  }

  /** Sur la paroi : le couloir d'à côté devant une pierre, contre le vent */
  function climbing(
    foe: Aigle,
    { u, dir }: { u: number; dir: number }
  ): Actions {
    let want = LANES.reduce((a, b) =>
      Math.abs(u - laneAt(a)) <= Math.abs(u - laneAt(b)) ? a : b
    ) as number;
    if (foe.stones.some((stone) => stone.lane === want)) {
      want = want === 0 ? (u >= 0 ? 1 : -1) : 0;
    }
    const lean = Math.max(-55, Math.min(55, (laneAt(want) * 0.9 - u) * 5));
    return {
      [MoveAction.go_forward]: true,
      [MoveAction.turn_left]: lean - dir > 4,
      [MoveAction.turn_right]: lean - dir < -4,
    };
  }

  for (const difficulty of [
    Difficulty.cc50,
    Difficulty.cc100,
    Difficulty.cc150,
    Difficulty.cc200,
  ]) {
    it(`monte, percute, est soufflé dehors, remonte et gagne (${difficulty})`, () => {
      const { fight, foe, player, aerie } = toNest(difficulty);
      const top = wallTop(aerie.wall);
      let highest = 0;
      let away = 0;
      let before = player.h;
      for (let k = 0; k < 60 * 150 && !fight.outcome; k++) {
        // (droit dedans ; tourné vers la paroi, puis vers l'aigle)
        const { d, u } = wallPoint(aerie.wall, player.x, player.y);
        let goal = wallSpot(aerie.wall, 0, 20);
        if (player.h > top - 5) {
          goal = aerie.nest;
        } else if (d > -30 && Math.abs(u) > 20) {
          // (retombé à côté ou derrière : il contourne le rocher)
          const side = (u < 0 ? -1 : 1) * 85;
          goal = wallSpot(aerie.wall, side, Math.abs(u) > 70 ? -60 : d);
        }
        const want =
          (Math.atan2(goal.x - player.x, goal.y - player.y) * 180) / Math.PI;
        const turn = ((((want - player.rotation) % 360) + 540) % 360) - 180;
        const wait = ["stalk", "dive", "line", "skim", "hurl"].includes(
          foe.state
        );
        input = climb.climber.climb
          ? climbing(foe, climb.climber.climb)
          : {
              [MoveAction.go_forward]: !wait && Math.abs(turn) < 100,
              [MoveAction.turn_left]: turn > 4,
              [MoveAction.turn_right]: turn < -4,
            };
        run(fight, STEP);
        fight.playerHp = fight.playerMaxHp;
        highest = Math.max(highest, player.h);
        // (une fois soufflé dehors, il retombe jusqu'au sol, même le gaz gardé)
        if (foe.thrown && player.h < FLOOR + 5) {
          away++;
        }
        // (jamais remonté d'un coup sur un rocher frôlé)
        expect(player.h - before).toBeLessThan(6);
        before = player.h;
        expect(Number.isFinite(player.x + player.y + player.h)).toBe(true);
      }
      expect(highest).toBeGreaterThanOrEqual(top - 1);
      expect(away).toBeGreaterThan(0);
      expect(fight.outcome).toBe("won");
      // (en haut, vaincu : le kart lâché ne se fige ni ne tombe sous le sol)
      input = {};
      run(fight, BOSS_END_DELAY + 3000);
      expect(fight.over).toBe(true);
      expect(player.h).toBeGreaterThanOrEqual(FLOOR - 0.1);
    });
  }

  it("battu accroché à la paroi : il glisse au sol, plus rien ne le touche", () => {
    const { fight, foe, player, strikes } = toNest();
    input = { [MoveAction.go_forward]: true };
    for (let k = 0; k < 600 && player.h < FLOOR + 50; k++) {
      run(fight, STEP);
    }
    expect(climb.on).toBe(true);
    fight.playerHp = 1;
    fight.playerHit(now, false);
    expect(fight.outcome).toBe("lost");
    const { hp } = foe;
    strikes.length = 0;
    run(fight, 12_000);
    expect(climb.on).toBe(false);
    expect(player.h).toBeCloseTo(FLOOR, 0);
    expect(strikes).toHaveLength(0);
    expect(foe.hp).toBe(hp);
  });

  it("le dernier coup donné, un coup reçu au même instant ne fait pas perdre", () => {
    const { fight, foe } = toNest();
    fight.playerHp = 1;
    foe.hp = 0;
    fight.playerHit(now, false);
    run(fight, STEP);
    expect(fight.outcome).toBe("won");
    expect(fight.playerHp).toBe(1);
  });

  it("gagné : su tout de suite, avant l'écran de victoire (quitter ne perd rien)", () => {
    const { fight, foe } = toNest();
    expect(fight.hud(now).boss!.won).toBe(false);
    foe.hp = 0;
    run(fight, 2 * STEP);
    const { boss } = fight.hud(now);
    expect(boss!.won).toBe(true);
    expect(boss!.outcome).toBeNull();
    const { time } = boss!;
    run(fight, BOSS_END_DELAY + 100);
    expect(fight.hud(now).boss!.outcome).toBe("won");
    expect(fight.hud(now).boss!.time).toBe(time);
  });

  it("la face d'un rocher frôlée, au sol ou en tombant : longée, jamais dessus d'un coup", () => {
    const { fight, player, aerie } = start();
    run(fight, COUNTDOWN_DURATION + 50);
    const { wall } = aerie;
    const speed = TestBed.inject(DriverService).getCarMaxSpeed(player);
    for (const up of [0, 120]) {
      for (let k = 0; k < 160; k++) {
        // (à 1 px d'un flanc ou du dos de l'aiguille, presque parallèle, puis tournant)
        const face = k % 3;
        const at =
          face === 2
            ? wallSpot(wall, -40 + (k % 40), wall.depth + 1)
            : wallSpot(
                wall,
                (face ? 1 : -1) * (wall.rock / 2 + 1),
                15 + (k % 40)
              );
        const along = wall.way + (face === 2 ? 90 : 0) + (k % 2 ? 180 : 0);
        const slant = ((k % 9) - 4) * 2;
        player.x = player.prevX = at.x;
        player.y = player.prevY = at.y;
        player.rotation = player.heading = (along + slant + 720) % 360;
        player.angle = (player.rotation * Math.PI) / 180;
        player.accelerationLevel = speed;
        service.resetHeight(player);
        player.h = player.prevH = FLOOR + up;
        player.airborne = up > 0;
        for (let i = 0; i < 60; i++) {
          input = { [MoveAction.go_forward]: true };
          const { h } = player;
          run(fight, STEP);
          fight.playerHp = fight.playerMaxHp;
          expect(player.h - h).toBeLessThan(6);
        }
      }
    }
  });
});
