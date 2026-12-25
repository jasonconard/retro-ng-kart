import { TestBed } from "@angular/core/testing";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { DriverService } from "../../services/driver.service";
import { RacerService } from "../../services/racer.service";
import { CLIMB_WALLS } from "./climb-places";
import { KartClimb } from "./kart-climb";
import {
  Climber,
  ClimbEvent,
  ClimbInput,
  ClimbWall,
  CragGround,
  wallAxes,
  wallPoint,
  wallSpot,
  wallTop,
} from "./climber";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const WALL: ClimbWall = {
  id: "essai",
  x: 1000,
  y: 1000,
  way: 35,
  base: 20,
  height: 90,
  width: 46,
  rock: 96,
  depth: 80,
  look: "roche",
};
const NOTHING: ClimbInput = {
  forward: false,
  back: false,
  left: false,
  right: false,
  jump: false,
  may: true,
};
const GAS = { ...NOTHING, forward: true };

describe("le grimpeur", () => {
  let service: RacerService;
  let drivers: DriverService;
  let driver: Driver;
  let crags: CragGround;
  let climber: Climber;
  let racer: Racer;
  let events: ClimbEvent[];

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { playSound: () => undefined, stopSound: () => undefined },
        },
      ],
    });
    service = TestBed.inject(RacerService);
    drivers = TestBed.inject(DriverService);
    const data = JSON.parse(
      (await nodeFs()).readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { drivers: DriverJson[] };
    driver = Driver.fromJson(data.drivers[0]);
    crags = new CragGround();
    crags.set("essai", [{ kind: "wall", wall: WALL }]);
    climber = new Climber([WALL]);
    events = [];
    service.terrain = {
      ground: () => 1,
      isWater: () => false,
      heightAt: ground,
    };
    racer = put(-60, 0, WALL.way);
  });

  afterEach(() => {
    service.terrain = null;
  });

  function ground(x: number, y: number): number {
    const top = crags.at(x, y);
    return Number.isNaN(top) ? 20 : top;
  }

  function put(d: number, u: number, rotation: number): Racer {
    const at = wallSpot(WALL, u, d);
    const one = gridRacer([], Difficulty.cc100, driver, at, rotation, {});
    one.x = one.prevX = at.x;
    one.y = one.prevY = at.y;
    service.resetHeight(one);
    return one;
  }

  /** Un pas du jeu, comme HubService : la paroi d'abord, sinon la conduite de toujours */
  function step(input: ClimbInput) {
    const event = climber.tick(racer, input, ground);
    if (event) {
      events.push(event);
    }
    if (climber.on) {
      return;
    }
    if (event && event !== "refused") {
      racer.accelerationLevel = drivers.getCarMaxSpeed(racer) * climber.pace;
      return;
    }
    if (input.forward) {
      service.move(racer, MoveAction.go_forward);
    } else if (input.back) {
      service.move(racer, MoveAction.go_backward);
    } else {
      service.move(racer, MoveAction.no_move);
    }
    if (input.left) {
      service.rotate(racer, RotateDirection.left);
    } else if (input.right) {
      service.rotate(racer, RotateDirection.right);
    } else {
      service.rotate(racer, RotateDirection.front);
    }
    service.updateHeight(racer);
  }

  const run = (input: ClimbInput, steps: number) => {
    for (let k = 0; k < steps; k++) {
      step(input);
    }
  };
  const until = (input: ClimbInput, event: ClimbEvent, most = 600) => {
    for (let k = 0; k < most && events.at(-1) !== event; k++) {
      step(input);
    }
    expect(events.at(-1)).toBe(event);
  };

  it("monte tout droit et bascule sur la corniche, le gaz seul", () => {
    until(GAS, "grip");
    until(GAS, "top");
    expect(events).toEqual(["grip", "top"]);
    run(GAS, 10);
    expect(racer.h).toBe(wallTop(WALL));
    expect(wallPoint(WALL, racer.x, racer.y).d).toBeGreaterThan(8);
    expect(racer.airborne).toBe(false);
  });

  it("sans les griffes, la paroi est un mur, dit une seule fois", () => {
    run({ ...GAS, may: false }, 240);
    expect(events).toEqual(["refused"]);
    expect(racer.h).toBeLessThan(25);
    expect(wallPoint(WALL, racer.x, racer.y).d).toBeLessThan(0);
  });

  it("à côté de la bande, c'est un mur même avec les griffes", () => {
    racer = put(-60, 36, WALL.way);
    run(GAS, 200);
    expect(events).toEqual([]);
    expect(racer.h).toBeLessThan(25);
  });

  it("tourne sur la paroi et redescend au sol dans son cap", () => {
    until(GAS, "grip");
    run(GAS, 40);
    run({ ...GAS, right: true }, 8);
    // (un demi-tour tient dans la bande)
    let k = 0;
    while (Math.abs(climber.climb?.dir ?? 180) < 177 && k++ < 200) {
      step({ ...GAS, left: true });
    }
    expect(climber.on).toBe(true);
    until(GAS, "foot");
    run(GAS, 60);
    expect(racer.airborne).toBe(false);
    expect(wallPoint(WALL, racer.x, racer.y).d).toBeLessThan(-30);
  });

  it("le gaz lâché, il glisse doucement jusqu'au sol", () => {
    until(GAS, "grip");
    run(GAS, 40);
    const high = climber.climb!.h;
    run(NOTHING, 30);
    expect(climber.climb!.h).toBeLessThan(high + 8);
    until(NOTHING, "foot");
    run(NOTHING, 20);
    expect(racer.h).toBe(20);
  });

  it("hors de la bande, ou d'un saut, il retombe au pied et repart", () => {
    until(GAS, "grip");
    run(GAS, 35);
    run({ ...GAS, right: true }, 22);
    until(GAS, "fall", 60);
    run(NOTHING, 120);
    expect(racer.airborne).toBe(false);
    expect(racer.h).toBe(20);
    racer = put(-60, 0, WALL.way);
    until(GAS, "grip");
    run(GAS, 40);
    step({ ...GAS, jump: true });
    expect(events.at(-1)).toBe("hop");
    run(NOTHING, 120);
    expect(racer.h).toBe(20);
    until(GAS, "top");
  });

  it("du dessus, on redescend par la paroi, ou on saute dans le vide", () => {
    racer = put(40, 0, WALL.way + 180);
    until(GAS, "grip");
    expect(Math.abs(climber.climb!.dir)).toBeGreaterThan(150);
    until(GAS, "foot");
    // (à côté de la bande : il tombe, sans s'accrocher)
    events = [];
    racer = put(40, 38, WALL.way + 180);
    run(GAS, 160);
    expect(events).toEqual([]);
    expect(racer.h).toBe(20);
  });

  it("touché, ou la capacité reprise, il lâche prise", () => {
    until(GAS, "grip");
    run(GAS, 30);
    step({ ...GAS, hit: true });
    expect(events.at(-1)).toBe("fall");
    run(NOTHING, 90);
    until(GAS, "grip");
    run(GAS, 20);
    step({ ...GAS, may: false });
    expect(events.at(-1)).toBe("fall");
  });

  it("ne laisse jamais un kart coincé, quoi qu'on fasse", () => {
    let s = 7;
    const luck = () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
    let grips = 0;
    for (let trial = 0; trial < 60; trial++) {
      climber.reset();
      racer = put(-50, (luck() - 0.5) * 30, WALL.way + (luck() - 0.5) * 60);
      events = [];
      for (let k = 0; k < 40; k++) {
        const input = {
          ...NOTHING,
          forward: luck() < 0.75,
          back: luck() < 0.1,
          left: luck() < 0.3,
          right: luck() < 0.3,
          jump: luck() < 0.03,
        };
        for (let i = 0; i < 12; i++) {
          step({ ...input, jump: input.jump && i === 0 });
          expect(Number.isFinite(racer.x + racer.y + racer.h)).toBe(true);
          expect(racer.h).toBeGreaterThanOrEqual(19.9);
        }
      }
      grips += events.filter((one) => one === "grip").length;
      // (tout lâché : au sol ou sur le dessus, en moins de 8 s)
      run(NOTHING, 480);
      expect(climber.on).toBe(false);
      expect(racer.airborne).toBe(false);
      // (et il peut toujours s'éloigner : en avant, ou en reculant)
      const from = { x: racer.x, y: racer.y };
      let best = 0;
      for (const way of ["back", "forward"] as const) {
        for (let i = 0; i < 90; i++) {
          step({ ...NOTHING, [way]: true });
          best = Math.max(best, Math.hypot(racer.x - from.x, racer.y - from.y));
        }
      }
      expect(best).toBeGreaterThan(15);
    }
    expect(grips).toBeGreaterThan(40);
  });

  it("accroché sous sa voile, en pleine figure : plus de voile, plus de figure", () => {
    racer = put(-8, 0, WALL.way);
    racer.h = racer.prevH = 60;
    racer.airborne = racer.trick = true;
    racer.glideVz = -0.2;
    racer.speed = 1;
    step(GAS);
    expect(events).toEqual(["grip"]);
    expect(racer.glideVz).toBeNull();
    expect(racer.trick).toBe(false);
  });

  it("l'île quittée accroché : la fois d'après, ni paroi tenue, ni repaire, ni griffes", () => {
    const kart = new KartClimb([]);
    kart.setArena([WALL], [{ kind: "round", x: 0, y: 0, r: 20, top: 50 }]);
    const actions = { [MoveAction.go_forward]: true };
    const more = { may: true, hit: false, max: 200, ground };
    racer = put(-8, 0, WALL.way);
    racer.speed = 1;
    kart.drive(racer, actions, more, () => undefined);
    kart.animate(racer, true, 500);
    expect(kart.on).toBe(true);
    kart.dispose();
    expect(kart.on).toBe(false);
    expect(kart.claws).toBe(0);
    expect(kart.climber.last).toBeNull();
    // (sa paroi serait dessinée deux fois : une avec l'île, une avec le repaire)
    expect(kart.climber.walls).toEqual([]);
    expect(kart.crags.at(0, 0)).toBeNaN();
  });

  it("garde la caméra hors du rocher", () => {
    const kart = wallSpot(WALL, 0, -10);
    const behind = wallSpot(WALL, 0, 30);
    const share = crags.clear(kart.x, kart.y, 20, behind.x, behind.y);
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.26);
    expect(crags.clear(kart.x, kart.y, 200, behind.x, behind.y)).toBe(1);
  });
});

describe("les parois de l'île", () => {
  it("sont bien décrites : uniques, larges, sur un rocher plus large encore", () => {
    const ids = CLIMB_WALLS.map((wall) => wall.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const wall of CLIMB_WALLS) {
      expect(wall.width).toBeGreaterThanOrEqual(36);
      // (adossée à un relief, sa bande prend presque toute sa face)
      expect(wall.rock).toBeGreaterThanOrEqual(
        wall.width + (wall.ledge === undefined ? 24 : 8)
      );
      expect(wall.depth).toBeGreaterThanOrEqual(50);
      expect(wall.height).toBeGreaterThanOrEqual(60);
      expect(wall.height).toBeLessThanOrEqual(220);
      const { fx, fy, lx, ly } = wallAxes(wall);
      expect(fx * lx + fy * ly).toBeCloseTo(0);
    }
  });
});
