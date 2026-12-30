import { TestBed } from "@angular/core/testing";
import { type BufferGeometry, Mesh, Scene } from "three";
import type { Actions } from "../../ai/ai-driver";
import { MoveAction, type Racer } from "../../models/racer";
import { ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { DriverService } from "../../services/driver.service";
import type { RacerService } from "../../services/racer.service";
import { medalOf } from "../challenges/challenge-catalog";
import type { ThemeRules, ThemeStep } from "../challenges/theme-rules";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { CragGround, cragAt } from "../progression/climber";
import { driving, propsAround, readIsland } from "../tiny/island-bench";
import { BALLOON_CHALLENGES } from "./balloon-catalog";
import { CAMP_FOLK, MAYOR_NPC } from "./balloon-folk";
import { BALLOON_PLAN } from "./balloon-ride";
import {
  type HopRules,
  type LanternRules,
  balloonRules,
} from "./balloon-rules";
import { Balloons } from "./balloons";
import {
  CROWN,
  HOPS,
  LEVEL,
  MID,
  PADS,
  RAMPS,
  STAGES,
  TENTS,
  balloonCrags,
} from "./balloons-layout";
import { BalloonsView } from "./balloons-view";
import { HotAir } from "./hot-air";
import { PERCH, SHOW, SOURCES, SWELL, Sulker } from "./sulker";

const tris = (g: BufferGeometry) =>
  (g.index?.count ?? g.getAttribute("position").count) / 3;
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe("le Camp des Montgolfières", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let service: RacerService;
  let terrain: TunnelTerrain;
  let kart: Racer;
  let air: HotAir;
  let play: (() => void) | null = null;
  let top = 0;

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...MID, r: 800 }]));
  });
  beforeEach(() => {
    const bench = driving(read);
    ({ service } = bench);
    terrain = new TunnelTerrain(island);
    service.terrain = terrain;
    const crags = new CragGround();
    crags.set("camp", balloonCrags());
    terrain.crags = crags;
    kart = gridRacer([], ROAM_CLASS, bench.drivers[0], { x: 0, y: 0 }, 0, {});
    air = new HotAir();
    top = TestBed.inject(DriverService).getCarMaxSpeed(kart);
    play = null;
  });

  const put = (x: number, y: number, way: number) => {
    kart.x = kart.prevX = x;
    kart.y = kart.prevY = y;
    kart.rotation = kart.heading = way;
    kart.angle = (way * Math.PI) / 180;
    kart.speed = kart.accelerationLevel = 0;
    kart.airborne = false;
    terrain.attend(LEVEL);
    terrain.place(x, y);
    service.resetHeight(kart);
  };
  /** Un pas, comme HubService */
  const step = (gas: boolean, steer: number) => {
    terrain.attend(kart.h);
    air.before(kart, true, steer, top);
    service.move(kart, gas ? MoveAction.go_forward : MoveAction.no_move);
    service.steer(kart, {
      [MoveAction.turn_left]: steer < 0,
      [MoveAction.turn_right]: steer > 0,
      [MoveAction.no_turn]: steer === 0,
    } as Actions);
    terrain.follow(kart.x, kart.y, kart.h, kart.airborne);
    terrain.attend(kart.h);
    air.lift(kart);
    service.updateHeight(kart);
    play?.();
  };
  const off = (to: { x: number; y: number }) => {
    const aim = (Math.atan2(to.x - kart.x, to.y - kart.y) * 180) / Math.PI;
    return ((((aim - kart.rotation + 180) % 360) + 360) % 360) - 180;
  };
  /** Un joueur moyen : il se tourne vers la cible, lève le pied pour s'y poser */
  const toward = (to: { x: number; y: number }, stop = false) => {
    const left = off(to);
    const steer = Math.abs(left) < 5 ? 0 : left > 0 ? -1 : 1;
    const far = gap(kart, to);
    const slow = stop && far < 16;
    step((Math.abs(left) < 80 && !slow) || !kart.airborne, steer);
  };
  const run = (rules: ThemeRules, drive: () => void, seconds: number) => {
    let time = 0;
    let done: ThemeStep["done"];
    play = () => {
      time += 1 / 60;
      done ??= rules.step(kart, time, 1 / 60).done;
    };
    while (!done && time < seconds) {
      drive();
    }
    return done;
  };

  it("la prairie est plate, sans eau, et rien ne bouche les défis", () => {
    for (let a = 0; a < 360; a += 10) {
      for (const r of [40, 120, 200, 262, 320, 360]) {
        const x = MID.x + r * Math.cos((a * Math.PI) / 180);
        const y = MID.y + r * Math.sin((a * Math.PI) / 180);
        expect(Math.abs(island.heightAt(x, y) - LEVEL)).toBeLessThan(1);
        expect(island.isWater(x, y)).toBe(false);
      }
    }
    const free = [
      ...PADS,
      ...HOPS,
      ...RAMPS.map(({ foot: [x, y] }) => ({ x, y })),
      ...CAMP_FOLK,
      ...BALLOON_CHALLENGES.map(({ start }) => start),
    ];
    for (const spot of free) {
      for (const { x, y, r } of TENTS) {
        expect(gap(spot, { x, y })).toBeGreaterThan(r + 8);
      }
    }
    expect(propsAround(island, MID.x, MID.y, 400)).toHaveLength(0);
    // (les gens sont hors de ce qui arrête le kart, sauf le maire sur son estrade)
    for (const one of CAMP_FOLK.filter(({ id }) => id !== MAYOR_NPC.id)) {
      for (const crag of balloonCrags()) {
        expect(cragAt(crag, one.x, one.y)).toBeNaN();
      }
    }
  });

  it("chaque ballon est à portée du précédent, et le sommet du dernier", () => {
    const way = [...HOPS, CROWN];
    for (let k = 0; k + 1 < way.length; k++) {
      expect(way[k + 1].top - way[k].top).toBeLessThan(30);
      const wide = gap(way[k], way[k + 1]);
      expect(wide).toBeLessThan(170);
    }
    expect(PADS).toHaveLength(STAGES.length);
  });

  it("Saute-ballons se finit, l'or se gagne avec le kart de départ, une chute coûte du temps", () => {
    const [challenge] = BALLOON_CHALLENGES;
    const rules = balloonRules(challenge) as HopRules;
    const { start, rotation } = challenge;
    put(start.x, start.y, rotation);
    const done = run(rules, () => toward(rules.state.aim!, kart.airborne), 120);
    console.log("saute-ballons", done?.value, rules.falls);
    console.log("allure", top, rules.state.count, air.hops);
    expect(done).toBeDefined();
    expect(medalOf(challenge, done!.value)).toBe(3);

    // (tombé à mi-hauteur : le coussin d'à côté le ramène à son dernier passage)
    const again = balloonRules(challenge) as HopRules;
    put(start.x, start.y, rotation);
    let dropped = false;
    const late = run(
      again,
      () => {
        if (!dropped && again.state.count![0] === 2 && kart.vz < 0) {
          dropped = true;
          kart.x = 2 * HOPS[5].x - MID.x;
          kart.y = 2 * HOPS[5].y - MID.y;
        }
        toward(again.state.aim!, kart.airborne);
      },
      160
    );
    console.log("avec une chute", late?.value, again.falls);
    expect(again.falls).toBeGreaterThan(0);
    expect(late!.value).toBeGreaterThan(done!.value);
  });

  it("le lâcher de lampions : on les cueille en vol, l'or se gagne, rouler ne rapporte rien", () => {
    const [, challenge] = BALLOON_CHALLENGES;
    const rules = balloonRules(challenge) as LanternRules;
    const { start, rotation } = challenge;
    put(start.x, start.y, rotation);
    let k = 1;
    const done = run(
      rules,
      () => {
        const { foot, lip, ux, uy } = RAMPS[k % 4];
        if (kart.airborne) {
          // (le lampion le plus proche devant lui)
          const next = rules.lanterns
            .filter(
              (one) =>
                Math.abs(off(one)) < 60 && Math.abs(one.h - kart.h - 6) < 24
            )
            .sort((a, b) => gap(kart, a) - gap(kart, b))[0];
          toward(next ?? { x: kart.x + ux * 50, y: kart.y + uy * 50 });
          return;
        }
        const along = (kart.x - foot[0]) * ux + (kart.y - foot[1]) * uy;
        if (along > 76) {
          k++;
        }
        toward(
          along < -14
            ? { x: foot[0] - ux * 12, y: foot[1] - uy * 12 }
            : { x: lip[0] + ux * 20, y: lip[1] + uy * 20 }
        );
      },
      90
    );
    console.log("lampions", done?.value, rules.best, k);
    expect(medalOf(challenge, done!.value)).toBe(3);
    const idle = balloonRules(challenge);
    put(MID.x + 200, MID.y, 0);
    expect(run(idle, () => step(false, 0), 90)!.value).toBe(0);
  });

  it("posé au sol ou loin du camp, le kart retrouve son poids", () => {
    put(PADS[0].x, PADS[0].y, 90);
    step(false, 0);
    expect(air.flying).toBe(true);
    for (let n = 0; n < 900 && (kart.airborne || n < 5); n++) {
      step(true, 0);
    }
    step(false, 0);
    expect(air.flying).toBe(false);
    expect(kart.rotors).toBeFalsy();
  });

  it("Boudu : trois sources dans l'ordre, puis il emporte le maire et reste là-haut", () => {
    const sulker = new Sulker();
    sulker.sync(true, false, false);
    expect(sulker.grab(SOURCES[1].x, SOURCES[1].y, LEVEL)).toBe(-1);
    for (const [k, { x, y }] of SOURCES.entries()) {
      expect(sulker.nearest()).toMatchObject({ x, y });
      expect(sulker.grab(x + 12, y, LEVEL)).toBe(k);
    }
    expect(sulker.left).toBe(0);
    expect(sulker.hanging).toBe(false);
    sulker.give();
    let last = { ...sulker.at };
    let jump = 0;
    let high = 0;
    for (let t = 0; t < SHOW + 5; t += 1 / 30) {
      sulker.sync(false, false, true);
      sulker.move(1 / 30, 0, 0, 0, 0);
      jump = Math.max(jump, gap(last, sulker.at));
      high = Math.max(high, sulker.at.h);
      last = { ...sulker.at };
      if (t > SWELL) {
        expect(sulker.hanging).toBe(true);
      }
    }
    expect(jump).toBeLessThan(5);
    expect(high).toBeGreaterThan(LEVEL + PERCH - 1);
    expect(sulker.at.h).toBeGreaterThan(LEVEL + PERCH - 8);
  });

  it("la promenade revient au quai sans à-coup, et l'on saute quand on veut", () => {
    const { tour } = new Balloons();
    const { x, y } = BALLOON_PLAN.board;
    put(x, y, 90);
    expect(tour.near(x, y, LEVEL)).toBe(true);
    tour.board(kart);
    let time = 0;
    let turn = 0;
    let low = Infinity;
    for (; tour.aboard && time < 400; time += 1 / 60) {
      const was = tour.pose.turn;
      tour.roll(1 / 60);
      tour.tick(kart, 0, false, 1 / 60);
      const by = tour.pose.turn - was;
      turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(by), Math.cos(by))));
      if (tour.hud().share > 0.1 && tour.hud().share < 0.9) {
        low = Math.min(low, kart.h);
      }
    }
    console.log("promenade", time, turn, low);
    expect(time).toBeGreaterThan(70);
    expect(time).toBeLessThan(150);
    expect(turn).toBeLessThan(0.06);
    expect(gap(kart, { x, y })).toBeLessThan(1);
    tour.board(kart);
    let left: string | null = null;
    for (let n = 0; n < 1800 && !left; n++) {
      tour.roll(1 / 60);
      left = tour.tick(kart, 0, tour.open && n % 2 === 0, 1 / 60);
    }
    expect(left).toBe("jump");
    expect(tour.sailing).toBe(true);
    expect(kart.h).toBeGreaterThan(LEVEL + 40);
  });

  it("le dessin tient son budget et se démonte", () => {
    const scene = new Scene();
    const { tour } = new Balloons();
    const view = new BalloonsView(
      scene,
      new Scene(),
      4000,
      air,
      new Sulker(),
      tour
    );
    let sum = 0;
    const kinds = new Set<BufferGeometry>();
    scene.traverse((one) => {
      if (one instanceof Mesh) {
        sum += tris(one.geometry as BufferGeometry);
        kinds.add(one.geometry as BufferGeometry);
      }
    });
    console.log("triangles", sum, kinds.size);
    expect(sum).toBeLessThan(90_000);
    view.dispose();
    let left = 0;
    scene.traverse((one) => (left += one instanceof Mesh ? 1 : 0));
    expect(left).toBe(0);
  });
});
