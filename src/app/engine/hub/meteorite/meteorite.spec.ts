import { TestBed } from "@angular/core/testing";
import { type BufferGeometry, Mesh, type Object3D, Scene } from "three";
import { MoveAction, type Racer } from "../../models/racer";
import type { Actions } from "../../ai/ai-driver";
import { Difficulty } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { DriverService } from "../../services/driver.service";
import type { RacerService } from "../../services/racer.service";
import { cragAt } from "../progression/climber";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { driving, propsAround, readIsland } from "../tiny/island-bench";
import { LEAP, LowGravity } from "./low-gravity";
import { BINOCLE, WATCHERS } from "./meteorite-folk";
import {
  EDGE,
  GEODES,
  LEVEL,
  LIGHT,
  METEOR,
  MID,
  RIDGE,
  ROCKS,
  around,
  groundAt,
  inLight,
  meteoriteCrags,
} from "./meteorite-layout";
import { MeteoriteView } from "./meteorite-view";

const tris = (g: BufferGeometry) =>
  (g.index?.count ?? g.getAttribute("position").count) / 3;
const gapTo = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe("le Cratère de la météorite", () => {
  let island: Island;
  let service: RacerService;
  let terrain: TunnelTerrain;
  let kart: Racer;
  let light: LowGravity;
  const heard: string[] = [];
  let read: (name: string) => unknown;
  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...MID, r: 800 }]));
  });

  beforeEach(() => {
    const bench = driving(read);
    ({ service } = bench);
    terrain = new TunnelTerrain(island);
    service.terrain = terrain;
    kart = gridRacer(
      [],
      Difficulty.cc100,
      bench.drivers[0],
      { x: 0, y: 0 },
      0,
      {}
    );
    light = new LowGravity();
    heard.length = 0;
  });

  const put = (x: number, y: number, h: number, way: number) => {
    kart.x = kart.prevX = x;
    kart.y = kart.prevY = y;
    kart.rotation = kart.heading = way;
    kart.angle = (way * Math.PI) / 180;
    kart.speed = kart.accelerationLevel = 0;
    kart.airborne = false;
    terrain.attend(h);
    terrain.place(x, y);
    service.resetHeight(kart);
  };

  /** Un pas, comme HubService */
  const step = (keys: {
    gas?: boolean;
    back?: boolean;
    steer?: number;
    jump?: boolean;
  }) => {
    terrain.attend(kart.h);
    const steer = keys.steer ?? 0;
    const event = light.before(
      kart,
      true,
      !!keys.jump,
      steer,
      TestBed.inject(DriverService).getCarMaxSpeed(kart)
    );
    if (event) {
      heard.push(event);
    }
    service.move(
      kart,
      keys.back
        ? MoveAction.go_backward
        : keys.gas
          ? MoveAction.go_forward
          : MoveAction.no_move
    );
    service.steer(kart, {
      [MoveAction.turn_left]: steer < 0,
      [MoveAction.turn_right]: steer > 0,
      [MoveAction.no_turn]: steer === 0,
    } as Actions);
    terrain.follow(kart.x, kart.y, kart.h, kart.airborne);
    terrain.attend(kart.h);
    light.lift(kart);
    service.updateHeight(kart);
  };
  const off = (to: { x: number; y: number }) => {
    const aim = (Math.atan2(to.x - kart.x, to.y - kart.y) * 180) / Math.PI;
    return ((((aim - kart.rotation + 180) % 360) + 360) % 360) - 180;
  };

  /** Un joueur moyen : il se tourne vers le rocher, saute au bord, freine pour s'y poser */
  const hopTo = (from: { x: number; y: number; r: number }, k: number) => {
    const to = ROCKS[k];
    let jumped = false;
    for (let n = 0; n < 1500; n++) {
      const left = off(to);
      const steer = n % 5 === 0 || Math.abs(left) < 5 ? 0 : left > 0 ? -1 : 1;
      const away = gapTo(kart, to);
      if (!kart.airborne) {
        if (jumped) {
          return kart.h > to.top - 1 && away < to.r + 2;
        }
        const edge = gapTo(kart, from) > from.r - 16;
        const faces = Math.abs(left) < 14;
        const go = (edge && faces) || away < to.r + 60;
        jumped = go && faces;
        step({
          gas: Math.abs(kart.speed) < 0.5 || faces,
          back: edge && !faces && kart.speed > 0.2,
          steer,
          jump: jumped,
        });
        continue;
      }
      step({ gas: away > 26, back: away < 18 && kart.speed > 0.1, steer });
    }
    return false;
  };

  it("la terrasse est à plat, et le sol des modèles est celui de l'île", () => {
    for (let k = 0; k < 64; k++) {
      const [x, y] = around(280 * Math.sqrt(k / 64), k * 2.4);
      expect(island.heightAt(x, y), `${x}, ${y}`).toBeCloseTo(LEVEL, 0);
    }
    for (const { x, y } of [
      ...GEODES,
      ...RIDGE,
      ...EDGE,
      BINOCLE,
      ...WATCHERS,
    ]) {
      const gap = Math.abs(groundAt(x, y) - island.heightAt(x, y));
      expect(gap, `${Math.round(x)}, ${Math.round(y)}`).toBeLessThan(3.5);
    }
  });

  it("saute haut et longtemps, là seulement", () => {
    const [x, y] = around(260, 0.6);
    put(x, y, LEVEL, 0);
    step({ jump: true });
    let [most, ticks] = [0, 0];
    while (kart.airborne && ticks < 900) {
      step({ jump: true });
      most = Math.max(most, kart.h - LEVEL);
      ticks++;
    }
    expect(heard[0]).toBe("leap");
    expect(most).toBeGreaterThan(LEAP - 4);
    expect(most).toBeLessThan(LEAP + 4);
    expect(ticks / 60).toBeGreaterThan(2);
    expect(ticks / 60).toBeLessThan(4.5);
    // (loin de la météorite : rien)
    const [fx, fy] = around(LIGHT.r + 40, 5.2);
    put(fx, fy, groundAt(fx, fy), 0);
    step({ jump: true });
    expect(kart.airborne).toBe(false);
    expect(light.on).toBe(false);
  });

  it("un joueur moyen monte de rocher en rocher jusqu'au cœur", () => {
    const [sx, sy] = around(280, 4.15);
    put(sx, sy, LEVEL, 0);
    let from = { x: sx, y: sy, r: 500 };
    for (const k of ROCKS.keys()) {
      const told = () =>
        `rocher ${k + 1} : ${Math.round(kart.x)}, ${Math.round(kart.y)}, ${Math.round(kart.h)} (${Math.round(gapTo(kart, ROCKS[k]))} du milieu, dessus ${ROCKS[k].top})`;
      expect(hopTo(from, k), told()).toBe(true);
      from = ROCKS[k];
    }
  });

  it("roulé hors d'un rocher : un saut, puis un second, et c'est tout", () => {
    const rock = ROCKS[4];
    put(rock.x, rock.y, rock.top, 0);
    while (!kart.airborne) {
      step({ gas: true });
    }
    expect(kart.vz).toBeLessThan(0.05);
    const lifts: boolean[] = [];
    for (let k = 0; k < 3; k++) {
      step({ jump: true });
      lifts.push(kart.vz > 0.4);
      for (let n = 0; n < 60; n++) {
        step({});
      }
    }
    expect(lifts).toEqual([true, true, false]);
    expect(heard.slice(0, 2)).toEqual(["rescue", "rescue"]);
  });

  it("se retourne sur un rocher sans en sortir", () => {
    const rock = ROCKS[4];
    put(rock.x, rock.y, rock.top, 0);
    let turned = 0;
    for (let n = 0; n < 400 && turned < 180; n++) {
      const was = kart.rotation;
      step({ gas: kart.speed < 0.4, steer: 1 });
      turned += ((((was - kart.rotation + 180) % 360) + 360) % 360) - 180;
      expect(kart.airborne).toBe(false);
    }
    expect(turned).toBeGreaterThan(179);
    expect(gapTo(kart, rock)).toBeLessThan(rock.r - 8);
  });

  it("tomber du cœur : une chute lente, des rebonds qui s'arrêtent", () => {
    const top = ROCKS.at(-1)!;
    put(MID.x + 200, MID.y + 120, LEVEL, 90);
    kart.h = kart.prevH = top.top;
    kart.airborne = true;
    kart.vz = 0;
    let ticks = 0;
    let still = 0;
    while (still < 30 && ticks < 3000) {
      step({});
      still = kart.airborne ? 0 : still + 1;
      ticks++;
    }
    const bounces = heard.filter((one) => one === "bounce").length;
    expect(bounces).toBeGreaterThan(0);
    expect(bounces).toBeLessThan(4);
    expect(ticks / 60).toBeLessThan(12);
    expect(kart.h).toBeCloseTo(LEVEL, 0);
  });

  it("les rochers : tous dans la gravité faible, écartés, on passe dessous", () => {
    const crags = meteoriteCrags();
    for (const [k, rock] of ROCKS.entries()) {
      for (let a = 0; a < 6.2; a += 0.4) {
        const [x, y] = [
          rock.x + Math.cos(a) * rock.r,
          rock.y + Math.sin(a) * rock.r,
        ];
        expect(inLight(x, y, rock.top), `rocher ${k + 1}`).toBe(true);
        expect(crags.some((c) => cragAt(c, x, y) > rock.top - rock.deep)).toBe(
          false
        );
      }
      if (k > 0) {
        expect(rock.top - rock.deep - LEVEL).toBeGreaterThan(12);
      }
      const next = ROCKS[k + 1];
      if (next) {
        const gap = gapTo(rock, next) - rock.r - next.r;
        expect(gap, `du ${k + 1} au ${k + 2}`).toBeGreaterThan(25);
        expect(gap, `du ${k + 1} au ${k + 2}`).toBeLessThan(110);
      }
    }
    expect(ROCKS.at(-1)!.top - ROCKS.at(-1)!.deep).toBeGreaterThan(
      LEVEL + METEOR.high * 1.12 + 14
    );
  });

  it("rien de planté dans ce qui sert ; les défis de la Montagne restent libres", () => {
    for (const { x, y } of [MID, ...GEODES]) {
      expect(propsAround(island, x, y, 16)).toEqual([]);
    }
    const crags = meteoriteCrags();
    // (l'atterrissage du dernier tremplin des anneaux, 310 px, sur 40 px de chaque côté)
    for (let s = 0; s <= 374; s += 12) {
      for (const side of [-40, -20, 0, 20, 40]) {
        const [px, py] = [
          24_139 - 0.766 * s + 0.643 * side,
          2896 - 0.643 * s - 0.766 * side,
        ];
        const hit =
          crags.some((c) => cragAt(c, px, py) > 0) ||
          ROCKS.some(
            (one) =>
              gapTo(one, { x: px, y: py }) < one.r + 6 &&
              one.top - one.deep < LEVEL + 60
          );
        expect(hit, `atterrissage ${s} ${side}`).toBe(false);
      }
    }
    for (const [x, y, r] of [
      [23_032, 3056, 30],
      [23_214, 3018, 34],
      [23_274, 3094, 32],
      [23_336, 3048, 30],
      [23_607, 2442, 28],
      [23_767, 2442, 28],
      [24_141, 2613, 28],
      [24_016, 2793, 28],
    ]) {
      for (let a = 0; a < 6.2; a += 0.4) {
        const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
        expect(
          crags.some((c) => cragAt(c, px, py) > 0),
          `${x}, ${y}`
        ).toBe(false);
      }
    }
  });

  it("tient son budget de triangles", () => {
    const [scene, far] = [new Scene(), new Scene()];
    const view = new MeteoriteView(scene, far, 4000);
    const count = (root: Scene, name: string) => {
      let sum = 0;
      root.getObjectByName(name)!.traverse((one: Object3D) => {
        sum += one instanceof Mesh ? tris(one.geometry) : 0;
      });
      return sum;
    };
    const said = JSON.stringify([
      count(scene, "meteorite"),
      count(scene, "meteorite-detail"),
      count(far, "meteorite-loin"),
    ]);
    expect(count(scene, "meteorite"), said).toBeLessThan(20_000);
    expect(count(scene, "meteorite-detail"), said).toBeLessThan(16_000);
    expect(count(far, "meteorite-loin"), said).toBeLessThan(5000);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
