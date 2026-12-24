import { TestBed } from "@angular/core/testing";
import { Actions } from "../../ai/ai-driver";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction } from "../../models/racer";
import { Difficulty, GameMode, Rules } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { node } from "../../ai/testing/circuit-files";
import { COUNTDOWN_DURATION } from "../race/hub-race";
import { AzureDragon, SKY_RISE } from "./azure-dragon";
import { BossArena, HIT_DAMAGE, bossInfo } from "./boss-catalog";
import { hazard } from "./dragon-patterns";
import { HubBossFight, bossCourse } from "./hub-boss";

const STEP = 1000 / 60;
const GROUND = 222;
const ARENA: BossArena = {
  id: "dragon-azur",
  name: "Terrasse du Dragon",
  zone: "gres",
  x: 1000,
  y: 1000,
  radius: 120,
  direction: 90,
};
const RULES: Rules = {
  mode: GameMode.arena,
  laps: null,
  items: true,
  difficulty: Difficulty.cc100,
  opponents: 0,
  countdown: true,
};

describe("le combat sur rails du Dragon azur (hub-boss.ts)", () => {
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
    const { fs } = await node();
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { drivers: DriverJson[] };
    driver = Driver.fromJson(data.drivers[0]);
    now = 10_000;
    input = {};
  });

  function start(): { fight: HubBossFight; foe: AzureDragon } {
    const service = TestBed.inject(RacerService);
    const course = bossCourse(ARENA);
    const player = gridRacer(
      course.checkpoints,
      RULES.difficulty,
      driver,
      course.grid[0],
      course.start.direction,
      {}
    );
    const info = bossInfo("dragon-azur")!;
    const fight: HubBossFight = new HubBossFight(
      ARENA,
      info,
      RULES,
      player,
      {
        applyActions: () => undefined,
        updateHeight: (racer) => service.updateHeight(racer),
        resetHeight: (racer) => service.resetHeight(racer),
        cancelDrift: (racer) => service.cancelDrift(racer),
        push: (racer, dx, dy) => service.push(racer, dx, dy),
        playerActions: () => input,
        heightAt: () => GROUND,
        groundAt: () => GROUND,
        ground: () => 1,
        isWater: () => false,
        isRoad: () => false,
        strike: (_racer, at, heavy) => {
          fight.playerHit(at, heavy);
          return true;
        },
      },
      now,
      info.playerHp!,
      () => 0.3
    );
    return { fight, foe: fight.foe as AzureDragon };
  }

  const run = (fight: HubBossFight, ms: number) => {
    for (const end = now + ms; now < end;) {
      now += STEP;
      fight.tick(now);
    }
  };

  it("le kart sur le rail du milieu dès le décompte, puis un rail par appui", () => {
    const { fight, foe } = start();
    run(fight, 200);
    const { player } = fight;
    expect(player.h).toBeCloseTo(GROUND + SKY_RISE, 1);
    expect([player.x, player.y]).toEqual([1000, 1000]);
    run(fight, COUNTDOWN_DURATION);
    input = { [MoveAction.turn_right]: true };
    run(fight, 400);
    expect(foe.rider.rail).toBe(2);
    // (vers l'est, la droite est au sud : le bas de la carte)
    expect(player.y).toBeGreaterThan(1005);
  });

  it("dessiné entre deux ticks : sa hauteur d'avant est sur les rails aussi", () => {
    const { fight } = start();
    for (let k = 0; k < 3; k++) {
      fight.tick(now);
      expect(fight.player.prevH).toBeCloseTo(GROUND + SKY_RISE, 0);
      expect(fight.player.h).toBeCloseTo(GROUND + SKY_RISE, 0);
      now += STEP;
    }
  });

  it("une chute : un cœur, puis de nouveau sur un rail, le combat continue", () => {
    const { fight, foe } = start();
    run(fight, COUNTDOWN_DURATION + 100);
    foe.hazards = [hazard("hole", [foe.rider.rail], foe.clock + 200)];
    const { hp } = foe;
    run(fight, 600);
    expect(fight.playerHp).toBe(5 - HIT_DAMAGE);
    expect(fight.player.h!).toBeLessThan(GROUND + SKY_RISE - 5);
    foe.hazards = [];
    run(fight, 1200);
    expect(fight.player.h).toBeCloseTo(GROUND + SKY_RISE, 0);
    expect(fight.outcome).toBeNull();
    expect(foe.hp).toBe(hp);
  });

  it("chaque phase rend un cœur ; le pilote automatique gagne", () => {
    const { fight, foe } = start();
    fight.selfDriven = true;
    run(fight, COUNTDOWN_DURATION + 100);
    fight.playerHp = 3;
    const first = foe.notches[0] * foe.maxHp;
    while (foe.hp > first && now < 200_000) {
      run(fight, 100);
    }
    expect(fight.playerHp).toBe(4);
    while (!fight.outcome && now < 500_000) {
      run(fight, 500);
    }
    expect(fight.outcome).toBe("won");
    expect(foe.hp).toBe(0);
  });
});
