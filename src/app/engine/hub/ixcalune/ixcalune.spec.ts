import {
  type BufferGeometry,
  type InstancedMesh,
  Object3D,
  Scene,
} from "three";
import { TestBed } from "@angular/core/testing";
import type { Driver } from "../../models/driver";
import { MoveAction, type Racer, RotateDirection } from "../../models/racer";
import { ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { DriverService } from "../../services/driver.service";
import type { RacerService } from "../../services/racer.service";
import { wayTo } from "../aloft/testing/sky-pilot";
import { HUB_LIGHT } from "../hub-light";
import { HubProps } from "../hub-props";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { CLIMB_WALLS } from "../progression/climb-places";
import { type ClimbEvent, wallSpot, wallTop } from "../progression/climber";
import { KartClimb } from "../progression/kart-climb";
import { NOOKS } from "../progression/nooks";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { DIGGERS, PROFESSOR, ixcaluneNpcs } from "./ixcalune-folk";
import {
  ARCHES,
  AVENUE,
  BRAZIERS,
  COLUMNS,
  COLUMN_R,
  DISC,
  DISC_CHEST,
  EAST,
  HEAD,
  HEADS,
  HOWLER,
  IXCALUNE,
  IXCALUNE_PLACE,
  LANE,
  LEAP,
  LOOP,
  RAILS,
  RAMPS,
  STAR_TOWER,
  STELAE,
  STELE,
  SUMMIT,
  TIERS,
  WELL,
  archFeet,
  inIxcalune,
  ixcaluneChestAt,
  ixcaluneGlows,
  leapStrip,
} from "./ixcalune-layout";
import {
  discModel,
  farDiscModel,
  farRuinsModel,
  ledgesModel,
  pyramidModel,
  ruinsModel,
} from "./ixcalune-models";
import { IxcaluneView } from "./ixcalune-view";

const { x: X, y: Y, z: G } = IXCALUNE;
const HOWLER_ID = "trou-hurleur";
const map = ([u, v]: readonly number[]) => [X + u, Y + v] as const;

/** La montée : le milieu de chaque rampe, chaque palier, puis le tremplin */
const CLIMB = [
  AVENUE.at(-3)!,
  ...RAMPS.flatMap(({ a, b, corner }) => [
    map(a),
    map([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]),
    map(b),
    map(corner),
  ]),
  map([LEAP.u, -40]),
  map([LEAP.u, LEAP.to - 4]),
];

const off = (line: readonly (readonly number[])[], x: number, y: number) => {
  let best = Infinity;
  for (let k = 1; k < line.length; k++) {
    const [ax, ay] = line[k - 1];
    const [dx, dy] = [line[k][0] - ax, line[k][1] - ay];
    const t = Math.min(
      1,
      Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))
    );
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
};

describe("Ixcalune, la cité perdue", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  /** (l'île régénérée : tools/hub/ixcalune.py ; sinon rien à rouler encore) */
  let built = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ x: 20_300, y: 10_500, r: 2600 }]));
    built =
      Math.abs(island.heightAt(X, Y) - G) < 0.6 &&
      Math.abs(island.heightAt(WELL.x, WELL.y) - G) > 12;
    island.info.platforms = [...(island.info.platforms ?? []), leapStrip()];
    new HubProps(island, new Object3D() as Scene, 2600);
  }, 120_000);

  beforeEach(() => {
    const bench = driving(read);
    ({ service, drivers } = bench);
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    service.terrain = terrain;
    service.obstacle = (one, x, y) => kart.into(one, x, y);
  });

  /** Il suit ces points au volant */
  const drive = (points: readonly (readonly number[])[], h: number) => {
    const spots = points.map(([x, y]) => ({ x, y }));
    const racer = gridRacer(
      [],
      ROAM_CLASS,
      drivers[0],
      spots[0],
      wayTo(spots[0], spots[1]),
      {}
    );
    racer.accelerationLevel = 0;
    terrain.place(racer.x, racer.y, undefined);
    terrain.attend(h);
    service.resetHeight(racer);
    let next = 1;
    let ticks = 0;
    let top = 0;
    const path: number[][] = [];
    for (; ticks < 6000 && next < spots.length; ticks++) {
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      const to = spots[next];
      if (Math.hypot(to.x - racer.x, to.y - racer.y) < 22) {
        next++;
        continue;
      }
      const turn = ((wayTo(racer, to) - racer.rotation + 540) % 360) - 180;
      terrain.attend(racer.h);
      service.move(
        racer,
        Math.abs(turn) > 20 && racer.speed > 1
          ? MoveAction.no_move
          : MoveAction.go_forward
      );
      service.rotate(
        racer,
        Math.abs(turn) < 4
          ? RotateDirection.front
          : turn > 0
            ? RotateDirection.left
            : RotateDirection.right
      );
      terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
      service.updateHeight(racer);
      top = Math.max(top, racer.h);
      path.push([racer.x, racer.y, racer.h, racer.speed]);
    }
    return { racer, done: next === spots.length, ticks, top, path };
  };
  const where = ({ racer }: { racer: Racer }) =>
    `${racer.x.toFixed(0)}, ${racer.y.toFixed(0)}, ${racer.h.toFixed(1)}`;

  it("la place est libre : ni circuit, ni arène, ni défi, ni autre lieu", () => {
    for (const [x, y, r] of [
      [X, Y, 520],
      [DISC.x, DISC.y, 160],
      [WELL.x, WELL.y, 130],
      [STAR_TOWER.x, STAR_TOWER.y, 110],
      [20_560, 10_630, 110],
    ]) {
      expect(
        clashes(island, read, { x, y, r, own: ["ixcalune"] }).filter(
          (one) => !["paroi", HOWLER_ID].includes(one)
        ),
        `${x}, ${y}`
      ).toEqual([]);
    }
    expect(CLIMB_WALLS).toContain(STAR_TOWER);
    expect(ixcaluneNpcs().map((npc) => npc.id)).toEqual([PROFESSOR.id]);
    expect(PROFESSOR.lines.length).toBe(PROFESSOR.linesEn.length);
    expect(inIxcalune(IXCALUNE_PLACE.x, IXCALUNE_PLACE.y, G)).toBe(true);
    expect(inIxcalune(20_876, 9027, G)).toBe(false);
  });

  it("rien de posé sur les chemins, et tout au ras de son sol", () => {
    const wrong: string[] = [];
    const solid: [string, number, number, number, number?][] = [
      ...COLUMNS.map(
        ({
          x,
          y,
          z,
          tall,
          fallen,
        }): [string, number, number, number, number] => [
          "colonne",
          x,
          y,
          fallen === undefined ? COLUMN_R + 2 : tall / 2 + 2,
          z,
        ]
      ),
      ...STELAE.map(([x, y]): [string, number, number, number] => [
        "stèle",
        x,
        y,
        STELE.half + 2,
      ]),
      ...HEADS.map(({ x, y, size }): [string, number, number, number] => [
        "tête",
        x,
        y,
        HEAD.half * size + 1,
      ]),
      ...DIGGERS.map(({ x, y }): [string, number, number, number] => [
        "quelqu'un",
        x,
        y,
        3,
      ]),
      ...ARCHES.flatMap((arch) =>
        archFeet(arch).map(([x, y]): [string, number, number, number] => [
          "pile",
          x,
          y,
          9,
        ])
      ),
    ];
    for (const [what, x, y, r, z = G] of solid) {
      for (const [name, line, half] of [
        ["allée", AVENUE, 20],
        ["boucle", LOOP, 13],
        ["est", EAST, 13],
      ] as const) {
        if (off(line, x, y) < half + r) {
          wrong.push(`${what} ${x}, ${y} sur ${name}`);
        }
      }
      const h = built ? island.heightAt(x, y) : z;
      if (Math.abs(h - z) > 2.6) {
        wrong.push(`${what} ${x}, ${y} : sol ${h.toFixed(1)} pour ${z}`);
      }
    }
    if (built) {
      for (const { type, x, y } of propsAround(island, X, Y, 900)) {
        // (les oiseaux tournent au-dessus)
        if (type !== "birds" && !Number.isNaN(kart.crags.at(x, y))) {
          wrong.push(`${type} dans la pierre ${x}, ${y}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("les chemins se roulent : de la route du nord à la place, autour, puis à la rivière", () => {
    if (!built) {
      return;
    }
    for (const [name, way] of Object.entries({ AVENUE, LOOP, EAST })) {
      const run = drive(way, island.heightAt(way[0][0], way[0][1]));
      expect(run.done, `${name} : ${where(run)}`).toBe(true);
    }
  });

  it("la pyramide se monte en kart, à 200cc, jusqu'au tremplin", () => {
    if (!built) {
      return;
    }
    const run = drive(CLIMB, G);
    expect(run.done, where(run)).toBe(true);
    expect(run.top).toBeGreaterThan(G + SUMMIT + 15);
  });

  it("les murets retiennent le kart de travers ; dedans, on en sort", () => {
    const { a, b } = RAILS[1];
    const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const h = (a[2] + b[2]) / 2;
    const at = (d: number) => ({ x, y: y + d, h }) as Racer;
    expect(kart.into(at(12), x, y)).toBe(true);
    expect(kart.into(at(0), x, y + 4)).toBe(false);
    expect(kart.into({ ...at(12), h: h + 20 } as Racer, x, y)).toBe(false);
    expect(TIERS[0][0] + 2 * LANE).toBeLessThan(384);
  });

  it("le grand saut, plein gaz : sur le Disque du Soleil, à portée du coffre", () => {
    if (!built) {
      return;
    }
    const landing: number[] = [];
    for (const from of [-150, -120, -90]) {
      const racer = gridRacer(
        [],
        ROAM_CLASS,
        drivers[0],
        { x: X + LEAP.u, y: Y + (from < -137 ? -137 : from) },
        0,
        {}
      );
      racer.accelerationLevel = 0;
      terrain.place(racer.x, racer.y, undefined);
      terrain.attend(G + SUMMIT);
      service.resetHeight(racer);
      let flown = false;
      let landed = false;
      for (let k = 0; k < 1500 && !landed; k++) {
        racer.prevX = racer.x;
        racer.prevY = racer.y;
        const before = terrain.platform;
        terrain.attend(racer.h);
        service.move(racer, MoveAction.go_forward);
        service.rotate(racer, RotateDirection.front);
        terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
        const event = service.updateHeight(racer);
        // (HubService.onPlatform : la plaque, puis l'élan du bout)
        const on = terrain.platforms!.strip(terrain.platform);
        if (on?.boost && terrain.platform !== before && !racer.airborne) {
          service.setBonus(racer, on.boost[0], on.boost[1]);
        }
        const left = terrain.platforms!.strip(before);
        if (
          left?.launch &&
          racer.airborne &&
          racer.airTicks === 0 &&
          terrain.platforms!.leftByEnd(before, racer.x, racer.y)
        ) {
          racer.vz = left.launch;
          flown = true;
        }
        landed = flown && event === "landing";
      }
      expect(flown, `${from} : ${racer.y - Y}`).toBe(true);
      landing.push(Math.round(racer.y));
      expect(
        racer.h,
        `${from} : tombé en ${where({ racer })}, ${racer.speed}`
      ).toBeCloseTo(DISC.z, 0);
    }
    expect(Math.max(...landing), `${landing}`).toBeLessThan(DISC.y + 40);
    expect(
      ixcaluneChestAt(DISC_CHEST.x, DISC_CHEST.y - 12, DISC.z)?.coins
    ).toBe(200);
    expect(ixcaluneChestAt(DISC_CHEST.x, DISC_CHEST.y, DISC.z + 40)).toBeNull();
  });

  it("aux griffes : en haut de la Tour des Astres", () => {
    if (!built) {
      return;
    }
    const start = wallSpot(STAR_TOWER, 0, -30);
    const racer = gridRacer(
      [],
      ROAM_CLASS,
      drivers[0],
      start,
      STAR_TOWER.way,
      {}
    );
    terrain.place(start.x, start.y, undefined);
    terrain.attend(STAR_TOWER.base);
    service.resetHeight(racer);
    const events: ClimbEvent[] = [];
    const max = TestBed.inject(DriverService).getCarMaxSpeed(racer);
    for (let k = 0; k < 1500 && !events.includes("top"); k++) {
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      const on = kart.drive(
        racer,
        { [MoveAction.go_forward]: true },
        {
          may: true,
          hit: false,
          max,
          ground: (x, y) => terrain.heightAt(x, y),
        },
        (event) => events.push(event)
      );
      if (!on) {
        service.move(racer, MoveAction.go_forward);
        service.rotate(racer, RotateDirection.front);
        terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
        terrain.attend(racer.h);
        service.updateHeight(racer);
      }
    }
    expect(events).toContain("top");
    expect(racer.h).toBeGreaterThan(wallTop(STAR_TOWER) - 6);
  });

  it("la bouche du Dieu Hurleur : le passage tient entre ses dents, le sol est plat", () => {
    const nook = NOOKS.find((one) => one.id === HOWLER_ID)!;
    expect(nook.x).toBe(HOWLER.x);
    // (aucun rocher sur sa galerie : on roulerait dessus)
    for (let d = 1; d < 13; d++) {
      expect(kart.crags.at(HOWLER.x - d, HOWLER.y), `${d}`).toBeNaN();
    }
    if (built) {
      for (const [x, y] of [
        [HOWLER.x + 12, HOWLER.y],
        [HOWLER.x - 12, HOWLER.y],
        [HOWLER.x, HOWLER.y + 8],
      ]) {
        expect(island.heightAt(x, y), `${x}, ${y}`).toBeCloseTo(HOWLER.base, 0);
      }
    }
  });

  it("dessinée : de près et de loin, dans son budget, tout prêt au départ", () => {
    const count = (one: BufferGeometry) =>
      one.getAttribute("position").count / 3;
    const near = {
      pyramide: count(pyramidModel()),
      murets: count(ledgesModel()),
      ruines: count(ruinsModel()),
      disque: count(discModel()),
    };
    expect(near.pyramide, JSON.stringify(near)).toBeLessThan(18_000);
    expect(near.murets, JSON.stringify(near)).toBeLessThan(3000);
    expect(near.ruines, JSON.stringify(near)).toBeLessThan(12_000);
    expect(near.disque, JSON.stringify(near)).toBeLessThan(1500);
    expect(
      count(pyramidModel(true)) + count(farRuinsModel()) + count(farDiscModel())
    ).toBeLessThan(1500);
    const [scene, far] = [new Scene(), new Scene()];
    const view = new IxcaluneView(scene, far, 2200, () => false);
    expect([...scene.children, ...far.children].every((o) => o.visible)).toBe(
      true
    );
    const before = scene.children.length;
    const halos = scene.getObjectByName("ixcalune-halos") as InstancedMesh;
    const fires = far.getObjectByName("ixcalune-feux") as InstancedMesh;
    expect(halos.count).toBe(ixcaluneGlows().length);
    expect(halos.count).toBeGreaterThan(BRAZIERS.length);
    const night = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 0;
    view.render(0.016, X, Y);
    expect(halos.visible || fires.visible).toBe(false);
    HUB_LIGHT.uNight.value = 1;
    view.render(0.016, X, Y);
    expect([halos.visible, fires.visible]).toEqual([true, false]);
    // (de loin : les feux du sommet percent encore)
    view.render(0.016, X + 4000, Y);
    expect([halos.visible, fires.visible]).toEqual([false, true]);
    HUB_LIGHT.uNight.value = night;
    expect(scene.children.length).toBe(before);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
