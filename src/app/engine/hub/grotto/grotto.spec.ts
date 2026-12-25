import { type BufferGeometry, Mesh, Scene } from "three";
import { TestBed } from "@angular/core/testing";
import type { Driver } from "../../models/driver";
import { MoveAction, type Racer, RotateDirection } from "../../models/racer";
import { Difficulty, ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { DriverService } from "../../services/driver.service";
import type { RacerService } from "../../services/racer.service";
import { wayTo } from "../aloft/testing/sky-pilot";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { DeepGround } from "../deep/deep-ground";
import {
  DEEP_CHESTS,
  DEEP_ORIGIN,
  GATE_RADIUS,
  GATE_SEA_RADIUS,
  SEA_GATES,
  deepZoneAt,
} from "../deep/deep-layout";
import { addSolids, deepBuilt } from "../deep/deep-places";
import { TunnelTerrain } from "../hub-tunnels";
import { type Island, nearestShore } from "../island";
import { CLIMB_WALLS } from "../progression/climb-places";
import { chestSpot } from "../progression/climb-view";
import { type ClimbEvent, wallSpot, wallTop } from "../progression/climber";
import {
  type DiveKeys,
  deepTop,
  diveMotion,
  diveStep,
  noDiveKeys,
} from "../progression/dive";
import { KartClimb } from "../progression/kart-climb";
import { clashes, driving, readIsland } from "../tiny/island-bench";
import { ELBOW, GLOW_HALL, HALL, WELL } from "./grotto-deep";
import {
  BALCONY,
  BREACH,
  CLIFF_X,
  CRYSTALS,
  FALLS,
  GROTTO,
  GROTTO_DOOR,
  GROTTO_POOL,
  GROTTO_WALLS,
  NEWTS,
  ROCK,
  SHAFT,
  caveFloor,
  grottoBlocks,
  grottoTop,
  inGrotto,
  keepGrottoCamera,
  newtFear,
  underVault,
  vaultAt,
} from "./grotto-layout";
import { caveModel, newtModel, rockModel } from "./grotto-models";
import { GrottoView } from "./grotto-view";

const on = (x: number, y: number) => ({ x: GROTTO.x + x, y: GROTTO.y + y });
const [WALL] = GROTTO_WALLS;
type Way = readonly (readonly [u: number, v: number, h: number])[];

describe("la Grotte engloutie, son boyau au grand fond", () => {
  const ground = new DeepGround();
  for (const one of deepBuilt(ground)) {
    addSolids(ground, one);
  }
  const water = {
    surface: 0,
    floorAt: (x: number, y: number) => ground.floorAt(x, y),
    solid: (x: number, y: number, h: number) => ground.solid(x, y, h),
    current: ground.current.bind(ground),
  };

  /** Il nage de point en point, 200cc ; `plunge` : il sait piquer. Où il finit */
  const swim = (
    from: { u: number; v: number; way: number },
    way: Way,
    plunge: boolean
  ) => {
    const a = (from.way * Math.PI) / 180;
    const body = {
      x: from.u + Math.sin(a) * 58,
      y: from.v + Math.cos(a) * 58,
      h: 0,
      prevH: 0,
      rotation: from.way,
      heading: from.way,
      angle: a,
      speed: 0,
    };
    body.h = body.prevH = ground.floorAt(body.x, body.y) + 34;
    const motion = diveMotion();
    const keys: DiveKeys = noDiveKeys();
    let next = 0;
    let ticks = 0;
    for (; ticks < 5400 && next < way.length; ticks++) {
      const [u, v, h] = way[next];
      const away = Math.hypot(u - body.x, v - body.y);
      if (away < 22 && Math.abs(h - body.h) < 26) {
        next++;
        continue;
      }
      const off =
        ((wayTo(body, { x: u, y: v }) - body.rotation + 540) % 360) - 180;
      keys.right = away > 14 && off < -5;
      keys.left = away > 14 && off > 5;
      keys.forward = away > 14 && Math.abs(off) < 40;
      keys.up = h > body.h + 5;
      keys.down = plunge && h < body.h - 10;
      diveStep(body, motion, keys, water, deepTop(Difficulty.cc200));
    }
    return { body, next, ticks };
  };

  const down: Way = [
    [2880, 318, -100],
    [WELL.u, WELL.v, -100],
    [WELL.u, WELL.v, -312],
    [ELBOW[1][0], ELBOW[1][1], -308],
    [ELBOW[2][0], ELBOW[2][1], -300],
    [ELBOW[3][0], ELBOW[3][1], -285],
    [3290, 326, -270],
    [GROTTO_POOL.u, GROTTO_POOL.v, -262],
  ];

  it("deux remous de plus en mer, leurs colonnes au fond, dans leur zone", () => {
    expect(SEA_GATES.slice(-2)).toEqual([GROTTO_DOOR, GROTTO_POOL]);
    for (const gate of [GROTTO_DOOR, GROTTO_POOL]) {
      expect(deepZoneAt(gate.u, gate.v).id).toBe("boyau");
      expect(ground.floorAt(gate.u, gate.v)).toBeCloseTo(gate.floor, 0);
    }
    // (à part : à la surface même, on ne nage pas de là au reste du fond)
    const cell = 20;
    const seen = new Set<number>();
    const queue: [number, number][] = [
      [Math.round(GROTTO_DOOR.u / cell), Math.round(GROTTO_DOOR.v / cell)],
    ];
    let west = Infinity;
    let south = 0;
    while (queue.length > 0) {
      const [i, j] = queue.pop()!;
      const key = j * 1000 + i;
      if (seen.has(key) || ground.floorAt(i * cell, j * cell) > -2) {
        continue;
      }
      seen.add(key);
      west = Math.min(west, i * cell);
      south = Math.max(south, j * cell);
      queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    expect(seen.size).toBeGreaterThan(100);
    expect([west > 2500, south < 700], `${west}, ${south}`).toEqual([
      true,
      true,
    ]);
  });

  it("en piquant, 200cc : le puits, le coude, la salle aux lueurs, le bassin", () => {
    const run = swim(GROTTO_DOOR, down, true);
    expect(run.next, `${run.body.x}, ${run.body.y}, ${run.body.h}`).toBe(
      down.length
    );
    expect(run.ticks / 60).toBeLessThan(45);
    expect(
      Math.hypot(run.body.x - GROTTO_POOL.u, run.body.y - GROTTO_POOL.v)
    ).toBeLessThan(GATE_RADIUS);
  });

  it("sans piquer, l'eau du puits le remonte ; et l'on revient par là", () => {
    const run = swim(GROTTO_DOOR, down, false);
    expect(run.next).toBe(2);
    expect(run.body.h).toBeGreaterThan(HALL.floor - 40);
    const back: Way = [
      [3290, 326, -262],
      [ELBOW[3][0], ELBOW[3][1], -285],
      [ELBOW[2][0], ELBOW[2][1], -298],
      [ELBOW[1][0], ELBOW[1][1], -306],
      [WELL.u, WELL.v, -300],
      [WELL.u, WELL.v, -100],
      [2850, 312, -100],
      [GROTTO_DOOR.u, GROTTO_DOOR.v, -100],
    ];
    const home = swim(GROTTO_POOL, back, false);
    expect(home.next, `${home.body.x}, ${home.body.y}, ${home.body.h}`).toBe(
      back.length
    );
  });

  it("son coffre est au creux du coude, sous la voûte", () => {
    const chest = DEEP_CHESTS.find(({ id }) => id === "boyau-coude")!;
    const floor = ground.floorAt(chest.u, chest.v);
    expect(floor).toBeLessThan(-280);
    expect(ground.roofAt(chest.u, chest.v, floor + 6)).toBeLessThan(-230);
    expect(GLOW_HALL.floor).toBeGreaterThan(WELL.floor);
    expect(DEEP_ORIGIN.x).toBeGreaterThan(30_000);
  });
});

describe("la Grotte engloutie, le rocher et sa caverne", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...GROTTO, r: 900 }]));
  }, 120_000);

  beforeEach(() => {
    ({ service, drivers } = driving(read));
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    terrain.nooks = { at: grottoTop };
    service.terrain = terrain;
    service.obstacle = (one, x, y) =>
      kart.into(one, x, y) || grottoBlocks(one, x, y);
  });

  const put = (at: { x: number; y: number }, h: number, way: number) => {
    const racer = gridRacer([], ROAM_CLASS, drivers[0], at, way, {});
    racer.floats = true;
    terrain.place(at.x, at.y, undefined);
    terrain.attend(h);
    service.resetHeight(racer);
    return racer;
  };

  /** Un pas : les griffes d'abord (`may`), sinon la conduite de toujours */
  const step = (
    racer: Racer,
    to: { x: number; y: number },
    may: boolean,
    events: ClimbEvent[] = []
  ) => {
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    terrain.attend(racer.h);
    const max = TestBed.inject(DriverService).getCarMaxSpeed(racer);
    const climbing = kart.drive(
      racer,
      { [MoveAction.go_forward]: true },
      { may, hit: false, max, ground: (x, y) => terrain.heightAt(x, y) },
      (event) => events.push(event)
    );
    if (climbing) {
      return;
    }
    const off = ((wayTo(racer, to) - racer.rotation + 540) % 360) - 180;
    service.move(
      racer,
      Math.abs(off) > 50 && Math.abs(racer.speed) > 0.6
        ? MoveAction.no_move
        : MoveAction.go_forward
    );
    service.rotate(
      racer,
      Math.abs(off) < 5
        ? RotateDirection.front
        : off > 0
          ? RotateDirection.left
          : RotateDirection.right
    );
    terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
    service.updateHeight(racer);
  };

  const drive = (
    racer: Racer,
    points: readonly { x: number; y: number }[],
    may = false,
    near = 16
  ) => {
    let next = 0;
    for (let k = 0; k < 4000 && next < points.length; k++) {
      if (
        Math.hypot(points[next].x - racer.x, points[next].y - racer.y) < near
      ) {
        next++;
        continue;
      }
      step(racer, points[next], may);
    }
    return next === points.length;
  };

  it("en pleine mer, loin de tout ; ses remous à flot, hors du rocher", () => {
    for (let a = 0; a < 360; a += 10) {
      const c = Math.cos((a * Math.PI) / 180) * (ROCK.a + 20);
      const s = Math.sin((a * Math.PI) / 180) * (ROCK.b + 20);
      const at = on(c, s);
      expect(island.isSea(at.x, at.y), `${at.x}, ${at.y}`).toBe(true);
    }
    expect(
      clashes(island, read, { ...GROTTO, r: 330, own: ["grotte-engloutie"] })
        // (sa paroi à lui)
        .filter((one) => one !== "paroi")
    ).toEqual([]);
    const { x, y } = GROTTO_DOOR.sea;
    for (let a = 0; a < 7; a++) {
      const at = [x + Math.cos(a) * 60, y + Math.sin(a) * 60] as const;
      expect(grottoTop(...at, 0)).toBeNaN();
      expect(island.isSea(...at)).toBe(true);
    }
  });

  it("dedans : le bassin est la mer, la plage tout autour, la voûte au-dessus", () => {
    const { x, y } = GROTTO_POOL.sea;
    for (let a = 0; a < 6.3; a += 0.4) {
      const at = [
        x + Math.cos(a) * GATE_SEA_RADIUS,
        y + Math.sin(a) * GATE_SEA_RADIUS,
      ] as const;
      expect(grottoTop(...at, 0)).toBeNaN();
      expect(inGrotto(...at, 0)).toBe(true);
    }
    const shaft = on(SHAFT.x, SHAFT.y);
    expect(grottoTop(shaft.x, shaft.y, 400)).toBeLessThan(10);
    expect(underVault(shaft.x, shaft.y, 9)).toBe(false);
    const roof = on(90, 0);
    expect(grottoTop(roof.x, roof.y, 400)).toBeGreaterThan(150);
    expect(inGrotto(roof.x, roof.y, 210)).toBe(false);
    // (sur le dôme, au-dessus de la paroi, le sol reste le dôme)
    terrain.attend(200);
    const above = wallSpot(WALL, 0, 20);
    expect(terrain.heightAt(above.x, above.y)).toBeGreaterThan(170);
    for (const [cx, cy] of CRYSTALS) {
      const floor = caveFloor(cx, cy);
      expect(floor, `${cx}, ${cy}`).toBeGreaterThan(0);
      expect(vaultAt(cx, cy)).toBeGreaterThan(floor + 30);
    }
  });

  it("plongée et griffes, 200cc : du bassin à la plage, la paroi, la cascade, la mer", () => {
    for (const driver of drivers.slice(0, 4)) {
      const racer = put(GROTTO_POOL.sea, 0, GROTTO_POOL.out);
      racer.driver = driver;
      const foot = wallSpot(WALL, 0, -30);
      expect(drive(racer, [on(-40, -8), foot]), driver.name).toBe(true);
      const events: ClimbEvent[] = [];
      for (let k = 0; k < 900 && !events.includes("top"); k++) {
        step(racer, wallSpot(WALL, 0, 30), true, events);
      }
      expect(events, driver.name).toContain("top");
      expect(racer.h).toBeCloseTo(wallTop(WALL), 0);
      // Le coffre, la brèche, le saut
      expect(
        drive(
          racer,
          [chestSpot(WALL), on(BREACH.x, 80), on(BREACH.x, 150)],
          false,
          24
        ),
        `${driver.name} ${racer.x}, ${racer.y}, ${racer.h}`
      ).toBe(true);
      expect(racer.h).toBeCloseTo(BALCONY, 0);
      for (let k = 0; k < 400 && racer.h > 3; k++) {
        step(racer, on(BREACH.x, 400), true);
      }
      expect(racer.h).toBeLessThan(4);
      expect(racer.y).toBeGreaterThan(FALLS.y);
      expect(terrain.isSea(racer.x, racer.y), `${racer.x}, ${racer.y}`).toBe(
        true
      );
    }
  });

  it("sans les griffes : la paroi refuse, on retourne au bassin et à ses remous", () => {
    const racer = put(GROTTO_POOL.sea, 0, 270);
    expect(drive(racer, [on(-40, -8)])).toBe(true);
    for (let k = 0; k < 400; k++) {
      step(racer, on(CLIFF_X - 60, -14), false);
    }
    expect(racer.h).toBeLessThan(12);
    expect(racer.x).toBeGreaterThan(GROTTO.x + CLIFF_X - 2);
    expect(drive(racer, [on(-30, -8), GROTTO_POOL.sea])).toBe(true);
  });

  it("sans rien, d'où que l'on soit au sol, l'eau est à portée ; coulé, l'aimant rend la côte", () => {
    for (const [x, y] of [
      [-70, -60],
      [-70, 60],
      [20, -100],
      [165, 0],
      [110, 90],
      [40, 100],
      // (du balcon, tombé d'un planeur : par la falaise)
      [-140, 0],
    ]) {
      const at = on(x, y);
      const racer = put(at, x < CLIFF_X ? BALCONY : 9, 90);
      expect(
        drive(
          racer,
          [...(x < CLIFF_X ? [on(-60, -8), on(-30, -8)] : []), GROTTO_POOL.sea],
          false,
          GATE_SEA_RADIUS
        ),
        `${x}, ${y} : ${racer.x}, ${racer.y}`
      ).toBe(true);
    }
    // (sans la plongée, il coule là : la côte la plus proche, hors du rocher)
    for (const { x, y } of [GROTTO_POOL.sea, FALLS]) {
      const shore = nearestShore(
        x,
        y,
        (px, py) =>
          island.inside(px, py) &&
          !island.isWet(px, py) &&
          island.ground(px, py) > 0,
        (px, py) => island.heightAt(px, py)
      )!;
      expect(shore).not.toBeNull();
      expect(grottoTop(shore.x, shore.y, 0)).toBeNaN();
      expect(Math.hypot(shore.x - x, shore.y - y)).toBeLessThan(900);
    }
  });

  it("de dehors, le rocher est un mur ; la caméra ne quitte pas la caverne", () => {
    const racer = put(on(0, 260), 0, 180);
    for (let k = 0; k < 500; k++) {
      step(racer, on(0, 0), true);
    }
    expect(racer.h).toBeLessThan(5);
    expect(racer.y).toBeGreaterThan(GROTTO.y + 150);
    for (const [x, y, h] of [
      [-84, 40, 9],
      [150, 0, 9],
      [-150, 0, BALCONY],
      [BREACH.x, 130, BALCONY],
      [68, 8, 0],
    ]) {
      for (let a = 0; a < 6.3; a += 0.35) {
        const at = on(x, y);
        const eye = {
          x: at.x + Math.cos(a) * 60,
          y: -(at.y + Math.sin(a) * 60),
          z: h + 190,
        };
        keepGrottoCamera({ ...at, h }, eye);
        // (dans la brèche, elle peut reculer au-dessus de la mer)
        if (x !== BREACH.x) {
          expect(inGrotto(eye.x, -eye.y, h), `${x}, ${y}, ${a}`).toBe(true);
        }
        expect(eye.z).toBeLessThan(166);
        expect(grottoTop(eye.x, -eye.y, h) > eye.z).toBe(false);
      }
    }
  });

  it("les tritons filent à l'eau, puis reviennent", () => {
    for (const { x, y, to } of NEWTS) {
      expect(caveFloor(x, y)).toBeGreaterThan(0);
      expect(caveFloor(...to)).toBeNaN();
    }
    let fear = 0;
    for (let k = 0; k < 60; k++) {
      fear = newtFear(fear, 40, 1 / 60);
    }
    expect(fear).toBe(1);
    expect(newtFear(1, 90, 1)).toBe(1);
    expect(newtFear(1, 200, 10)).toBe(0);
  });

  it("dans le carnet : trouvée du dedans, pas de la mer ni du dôme", () => {
    const place = CARNET_PLACES.find(({ id }) => id === "grotte-engloutie")!;
    const [point] = place.points!;
    for (let a = 0; a < 6.3; a += 0.3) {
      const x = point.x + Math.cos(a) * place.radius;
      const y = point.y + Math.sin(a) * place.radius;
      expect(grottoTop(x, y, 400)).not.toBeNaN();
    }
    expect(point.max).toBeLessThan(170);
    expect(CLIMB_WALLS).toContain(WALL);
  });

  it("dessinée : de près et de loin, dans son budget, tout prêt au départ", () => {
    const count = (one: BufferGeometry) =>
      one.getAttribute("position").count / 3;
    expect(count(rockModel())).toBeLessThan(1500);
    expect(count(caveModel())).toBeLessThan(3600);
    expect(count(rockModel(true))).toBeLessThan(240);
    expect(count(newtModel())).toBeLessThan(200);
    const [scene, far] = [new Scene(), new Scene()];
    const view = new GrottoView(scene, far, 2200);
    let meshes = 0;
    scene.traverse((one) => (meshes += one instanceof Mesh ? 1 : 0));
    expect(meshes).toBeLessThan(10);
    view.render(0.016, GROTTO.x, GROTTO.y, GROTTO.x, GROTTO.y);
    expect(scene.children[0].visible).toBe(true);
    expect(far.children[0].visible).toBe(false);
    view.render(0.016, GROTTO.x + 5000, GROTTO.y, 0, 0);
    expect(scene.children[0].visible).toBe(false);
    expect(far.children[0].visible).toBe(true);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
