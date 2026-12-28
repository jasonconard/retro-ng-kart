import { TestBed } from "@angular/core/testing";
import { Object3D, type Scene } from "three";
import type { Driver } from "../../models/driver";
import { Difficulty } from "../../models/rules";
import { DriverService } from "../../services/driver.service";
import { wayTo } from "../aloft/testing/sky-pilot";
import { HubProps } from "../hub-props";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { FLIGHT_CEILING } from "../progression/flight";
import { SUPER_JUMP_HEIGHT } from "../progression/super-jump";
import { CHALLENGES } from "../challenges/challenge-catalog";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import {
  LIFT_FOOT_AT,
  SKY_GARDEN_DRAFTS,
  SKY_ISLES,
  SKY_STEPS,
  STEP_RADIUS,
  type SkyIsleId,
  isleKeel,
  isleShare,
  skyGardenSurfaces,
  skyIsle,
  skyIsleAt,
} from "./sky-isles";
import { SKY_SOLIDS, skyGardenLids, skyGardenWall } from "./sky-places";
import { SkyJumper } from "./testing/sky-jumper";

const CLASSES = [
  Difficulty.cc50,
  Difficulty.cc100,
  Difficulty.cc150,
  Difficulty.cc200,
];
/** Ce qui doit rester sous les roues en passant le bord (px) */
const MARGIN = 7;

describe("d'île en île dans les Jardins suspendus, sur la vraie île", () => {
  let island: Island;
  let terrain: TunnelTerrain;
  let drivers: Driver[];
  let read: (name: string) => unknown;
  let bench: ReturnType<typeof driving>;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ x: 14_200, y: 12_100, r: 1900 }]));
    new HubProps(island, new Object3D() as Scene, 2600);
    island.info.platforms = [
      ...(island.info.platforms ?? []),
      ...skyGardenSurfaces(),
      ...skyGardenLids(),
    ];
  }, 60_000);

  beforeEach(() => {
    bench = driving(read);
    drivers = bench.drivers;
    terrain = new TunnelTerrain(island);
    terrain.perches = skyGardenWall;
    bench.service.terrain = terrain;
  });
  afterEach(() => {
    bench.service.terrain = null;
  });

  const jumper = (driver = drivers[0], drafts = SKY_GARDEN_DRAFTS) =>
    new SkyJumper(
      bench.service,
      TestBed.inject(DriverService),
      terrain,
      driver,
      drafts
    );

  /** Le bord d'une île vers une autre : `back` px avant lui */
  const edge = (from: SkyIsleId, to: SkyIsleId, back: number) => {
    const [a, b] = [skyIsle(from), skyIsle(to)];
    const way = Math.atan2(b.y - a.y, b.x - a.x);
    let r = a.radius * 1.3;
    while (isleShare(a, Math.cos(way) * r, Math.sin(way) * r) > 1) {
      r--;
    }
    r -= back;
    return { x: a.x + Math.cos(way) * r, y: a.y + Math.sin(way) * r };
  };

  /** Lancé depuis l'arrêt, `back` px avant le bord ; ce qui reste au bord d'en face */
  const cross = (
    one: SkyJumper,
    from: SkyIsleId,
    to: SkyIsleId,
    jump: boolean
  ): number => {
    const [a, b] = [skyIsle(from), skyIsle(to)];
    const at = edge(from, to, jump ? 105 : 40);
    one.put(at.x, at.y, a.top + 10, wayTo(at, b));
    if (jump) {
      one.charge(b, 1.6, () => {
        const { x, y } = one.racer;
        return (1 - isleShare(a, x - a.x, y - a.y)) * a.radius;
      });
    }
    for (let k = 0; k < 1500; k++) {
      const { racer } = one;
      if (isleShare(b, racer.x - b.x, racer.y - b.y) <= 0.97) {
        return racer.h - b.top;
      }
      one.step({ gas: true, way: wayTo(racer, b), held: racer.airborne });
    }
    return -Infinity;
  };

  it("le grand courant mène au Seuil, dans toutes les cylindrées", () => {
    const [draft] = SKY_GARDEN_DRAFTS;
    const seuil = skyIsle("seuil");
    const wrong: string[] = [];
    for (const difficulty of CLASSES) {
      for (const driver of [drivers[0], drivers[5]]) {
        const one = jumper(driver);
        one.difficulty = difficulty;
        one.put(draft.x + 40, draft.y - 30, draft.base + 20, 200);
        if (!one.climb(draft, draft.top - 14)) {
          wrong.push(`${difficulty} : pas monté`);
        } else if (!one.landOn(seuil)) {
          wrong.push(
            `${difficulty} ${driver.id} : ${Math.trunc(one.racer.x)}, ${Math.trunc(one.racer.y)}, ${Math.trunc(one.racer.h)}`
          );
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("le pied du courant : de l'herbe plate et dégagée, hors de tout défi", () => {
    const { x, y, ground } = LIFT_FOOT_AT;
    for (let a = 0; a < 6.2; a += 0.5) {
      const h = island.groundHeight(x + Math.cos(a) * 60, y + Math.sin(a) * 60);
      expect(Math.abs(h - ground)).toBeLessThan(6);
    }
    expect(Math.abs(island.groundHeight(x, y) - ground)).toBeLessThan(1.5);
    expect(island.isRoad(x, y) || island.isWater(x, y)).toBe(false);
    const props = propsAround(island, x, y, 30);
    expect(props).toEqual([]);
    expect(clashes(island, read, { x, y, r: 60, own: [] })).toEqual([]);
    for (const { id, start, route } of CHALLENGES) {
      for (const [a, b] of [
        ...(start ? [[start.x, start.y]] : []),
        ...(route?.points ?? []),
      ]) {
        expect(Math.hypot(a - x, b - y), id).toBeGreaterThan(110);
      }
    }
  });

  it("chaque passage se fait, avec de la marge : planeur, puis super saut", () => {
    const wrong: string[] = [];
    const ways: [SkyIsleId, SkyIsleId, boolean][] = [
      ["seuil", "jardins", false],
      ["jardins", "verger", true],
      ["jardins", "theatre", true],
      ["verger", "source", true],
      // (et l'on en revient)
      ["verger", "jardins", true],
      ["theatre", "jardins", true],
      ["source", "verger", true],
    ];
    for (const [from, to, jump] of ways) {
      for (const difficulty of CLASSES) {
        for (const driver of [drivers[0], drivers[5]]) {
          const one = jumper(driver, []);
          one.difficulty = difficulty;
          const spare = cross(one, from, to, jump);
          if (spare < MARGIN) {
            wrong.push(`${from} > ${to} ${difficulty} : ${spare.toFixed(1)}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("des Grands Jardins, un second courant ramène au Seuil", () => {
    const draft = SKY_GARDEN_DRAFTS[1];
    const jardins = skyIsle("jardins");
    for (const difficulty of CLASSES) {
      const one = jumper();
      one.difficulty = difficulty;
      const way = Math.atan2(draft.y - jardins.y, draft.x - jardins.x);
      const r = 296;
      one.put(
        jardins.x + Math.cos(way) * r,
        jardins.y + Math.sin(way) * r,
        jardins.top + 30,
        wayTo(jardins, draft)
      );
      expect(one.racer.h).toBeGreaterThan(jardins.top - 1);
      expect(one.climb(draft, draft.top - 14), `${difficulty}`).toBe(true);
      expect(one.landOn(skyIsle("seuil")), `${difficulty}`).toBe(true);
    }
  });

  it("l'escalier se monte au super saut seul, marche après marche", () => {
    const source = skyIsle("source");
    const wrong: string[] = [];
    for (const difficulty of CLASSES) {
      for (const driver of [drivers[0], drivers[5]]) {
        const one = jumper(driver, []);
        one.difficulty = difficulty;
        one.may = false;
        one.put(source.x - 66, source.y + 8, source.top + 5, 270);
        for (const [k, step] of SKY_STEPS.entries()) {
          const from = SKY_STEPS[k - 1];
          if (from) {
            one.aim(step, { ...from, r: STEP_RADIUS });
          }
          one.charge(step, 0.7, () => {
            const { x, y } = one.racer;
            return from
              ? STEP_RADIUS - Math.hypot(x - from.x, y - from.y)
              : (1 - isleShare(source, x - source.x, y - source.y)) *
                  source.radius;
          });
          let landed = false;
          for (let n = 0; n < 400 && !landed; n++) {
            const { racer } = one;
            const away = Math.hypot(racer.x - step.x, racer.y - step.y);
            const ahead = Math.hypot(
              racer.x - racer.prevX,
              racer.y - racer.prevY
            );
            // (il lâche les gaz assez tôt pour s'arrêter dessus)
            one.step({ gas: away - ahead * 14 > 4, way: wayTo(racer, step) });
            landed = !racer.airborne;
          }
          one.halt();
          const { racer } = one;
          if (Math.abs(racer.h - step.top) > 1) {
            wrong.push(
              `${difficulty} ${driver.id} marche ${k} : ${Math.trunc(racer.h)}`
            );
            break;
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("les deux plus hautes îles demandent le vol, et restent sous son plafond", () => {
    const high = SKY_ISLES.filter((one) => one.flight);
    expect(high.map((one) => one.id)).toEqual(["belvedere", "couronne"]);
    const least = Math.min(...high.map((one) => one.top));
    const reached = Math.max(
      ...SKY_ISLES.filter((one) => !one.flight).map((one) => one.top),
      ...SKY_STEPS.map((one) => one.top)
    );
    expect(least - reached).toBeGreaterThan(SUPER_JUMP_HEIGHT + 4);
    for (const draft of SKY_GARDEN_DRAFTS) {
      expect(least - draft.top).toBeGreaterThan(20);
    }
    for (const isle of SKY_ISLES) {
      for (const one of SKY_SOLIDS[isle.id]) {
        expect(isle.top + one.tall).toBeLessThan(FLIGHT_CEILING - 45);
      }
    }
  });

  it("tombé de partout, on se retrouve au sol, libre de repartir", () => {
    const wrong: string[] = [];
    for (const isle of SKY_ISLES) {
      for (const way of [0, 60, 120, 180, 240, 300]) {
        const one = jumper(drivers[0], []);
        one.may = false;
        const { u, v } = isle.spot;
        one.put(isle.x + u, isle.y + v, isle.top + 20, way);
        if (Math.abs(one.racer.h - isle.top) > 14) {
          wrong.push(`${isle.id} : posé à ${Math.trunc(one.racer.h)}`);
        }
        let aside = 0;
        for (let k = 0; k < 2500 && one.racer.h > 200; k++) {
          if (one.racer.againstWall) {
            aside = 50;
          }
          one.step({ gas: true, way: way + (aside-- > 0 ? 80 : 0) });
        }
        for (let k = 0; k < 600 && one.racer.airborne; k++) {
          one.step({});
        }
        const { racer } = one;
        if (racer.airborne || racer.h > 200) {
          wrong.push(`${isle.id} ${way} : ${Math.trunc(racer.h)}`);
        } else {
          // (de l'eau, la noyade : l'aimant le ramène ; sinon il roule)
          const from = { x: racer.x, y: racer.y };
          let far = 0;
          for (const turn of [0, 90, 180, 270]) {
            for (let k = 0; k < 90; k++) {
              one.step({ gas: true, way: turn });
              far = Math.max(
                far,
                Math.hypot(racer.x - from.x, racer.y - from.y)
              );
            }
          }
          if (far < 40 && !island.isWater(from.x, from.y)) {
            wrong.push(
              `${isle.id} ${way} : coincé en ${Math.trunc(from.x)}, ${Math.trunc(from.y)}`
            );
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("aucune île ne touche l'autre, ni le relief ; les marches ont leur place", () => {
    for (const isle of SKY_ISLES) {
      for (let a = 0; a < 6.28; a += 0.1) {
        for (const share of [0.2, 0.6, 0.98]) {
          const r = isle.radius * share;
          const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
          const keel = isleKeel(isle, u, v);
          if (!Number.isNaN(keel)) {
            const ground = island.groundHeight(isle.x + u, isle.y + v);
            expect(isle.top - keel - ground, isle.id).toBeGreaterThan(70);
          }
        }
      }
      for (const step of SKY_STEPS) {
        const share = isleShare(isle, step.x - isle.x, step.y - isle.y);
        expect((share - 1) * isle.radius).toBeGreaterThan(STEP_RADIUS + 5);
      }
      const { x, y, top, spot } = isle;
      expect(skyIsleAt(x + spot.u, y + spot.v, top + 2)?.id).toBe(isle.id);
      expect(skyGardenWall(x + spot.u, y + spot.v, top + 1)).toBe(false);
    }
  });
});
