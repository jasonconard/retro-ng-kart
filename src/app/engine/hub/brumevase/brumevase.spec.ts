import {
  type BufferGeometry,
  InstancedMesh,
  Mesh,
  Object3D,
  Scene,
} from "three";
import { TestBed } from "@angular/core/testing";
import type { Driver } from "../../models/driver";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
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
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import {
  BRUMEVASE,
  BRUMEVASE_PLACE,
  FROG_ROCK,
  GAP,
  GATES,
  HERON_CHEST,
  HERON_ISLET,
  HOUSES,
  LAGOON_LEVEL,
  POSTS,
  TOWER,
  awayFrom,
  brumevaseChestAt,
  brumevaseDecks,
  brumevaseLanterns,
  houseCorners,
  inBrumevase,
} from "./brumevase-layout";
import { FISHERS, FISHWIFE, brumevaseNpcs } from "./brumevase-folk";
import {
  farVillageModel,
  housesModel,
  quayModel,
  towerModel,
} from "./brumevase-models";
import { BrumevaseView } from "./brumevase-view";

const deckOf = (id: string) =>
  brumevaseDecks().find((deck) => deck.id === `brumevase-${id}`)!;
const steps = (id: string, back = false) => {
  const { line } = deckOf(id);
  const out = line.filter((_, k) => k % 3 === 0 || k === line.length - 1);
  return back ? out.reverse() : out;
};

describe("les Pilotis de Brumevase", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  /** (l'île régénérée : tools/hub/brumevase.py ; sinon rien à rouler encore) */
  let dug = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...BRUMEVASE, r: 1700 }]));
    dug =
      island.isWater(8250, 18_650) &&
      Math.abs(island.heightAt(8250, 18_650) - LAGOON_LEVEL) < 0.5;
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

  /** Il suit ces points au volant ; renvoie où il s'arrête, ses sauts, s'il s'est mouillé */
  const drive = (
    points: readonly (readonly number[])[],
    h: number,
    near = 34
  ) => {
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
    let wet = 0;
    const flights: number[] = [];
    let left = { x: 0, y: 0 };
    let ticks = 0;
    for (; ticks < 4000 && next < spots.length; ticks++) {
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      const to = spots[next];
      const after = spots[next + 1];
      // (un point passé au large : le suivant)
      if (
        Math.hypot(to.x - racer.x, to.y - racer.y) < near ||
        (after &&
          Math.hypot(after.x - racer.x, after.y - racer.y) <
            Math.hypot(after.x - to.x, after.y - to.y))
      ) {
        next++;
        continue;
      }
      const off = ((wayTo(racer, to) - racer.rotation + 540) % 360) - 180;
      terrain.attend(racer.h);
      service.move(
        racer,
        Math.abs(off) > 28 && racer.speed > 1
          ? MoveAction.no_move
          : MoveAction.go_forward
      );
      service.rotate(
        racer,
        Math.abs(off) < 4
          ? RotateDirection.front
          : off > 0
            ? RotateDirection.left
            : RotateDirection.right
      );
      terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
      const event = service.updateHeight(racer);
      if (event === "takeOff") {
        left = { x: racer.x, y: racer.y };
      } else if (event === "landing") {
        flights.push(Math.hypot(racer.x - left.x, racer.y - left.y));
      }
      wet += !racer.airborne && racer.h < LAGOON_LEVEL + 1 ? 1 : 0;
    }
    return { racer, done: next === spots.length, wet, flights, ticks };
  };
  const where = ({ racer }: { racer: Racer }) =>
    `${racer.x.toFixed(0)}, ${racer.y.toFixed(0)}, ${racer.h.toFixed(1)}`;

  it("la place est libre : ni circuit, ni arène, ni défi, ni autre lieu", () => {
    for (const [x, y, r] of [
      [8400, 18_660, 420],
      [8806, 18_300, 110],
    ]) {
      expect(
        clashes(island, read, { x, y, r, own: ["brumevase"] }).filter(
          (one) => one !== "paroi"
        ),
        `${x}, ${y}`
      ).toEqual([]);
    }
    expect(CLIMB_WALLS).toContain(FROG_ROCK);
    expect(brumevaseNpcs().map((npc) => npc.id)).toEqual([FISHWIFE.id]);
    expect(FISHWIFE.lines.length).toBe(FISHWIFE.linesEn.length);
  });

  it("aucune maison, aucun poteau, personne sur une passerelle ; aucune maison dans une autre", () => {
    const off: string[] = [];
    for (const deck of brumevaseDecks()) {
      const clear = deck.half + deck.rim;
      for (const house of HOUSES) {
        const corners = houseCorners(house);
        for (let k = 0; k < 4; k++) {
          for (const t of [0, 0.25, 0.5, 0.75]) {
            const [p, q] = [corners[k], corners[(k + 1) % 4]];
            const away = awayFrom(
              deck.line,
              p[0] + (q[0] - p[0]) * t,
              p[1] + (q[1] - p[1]) * t
            );
            if (away < clear) {
              off.push(`${house.id} sur ${deck.id} (${away.toFixed(0)} px)`);
            }
          }
        }
      }
      if (awayFrom(deck.line, TOWER.x, TOWER.y) < clear + TOWER.r) {
        off.push(`la vigie sur ${deck.id}`);
      }
      for (const { x, y } of [...POSTS, ...FISHERS, FISHWIFE]) {
        if (awayFrom(deck.line, x, y) < clear) {
          off.push(`${x.toFixed(0)}, ${y.toFixed(0)} sur ${deck.id}`);
        }
      }
    }
    for (const [k, a] of HOUSES.entries()) {
      for (const b of HOUSES.slice(k + 1)) {
        const apart = Math.hypot(a.x - b.x, a.y - b.y);
        const reach = (one: typeof a) => Math.min(one.wide, one.deep) / 2 + 5;
        if (apart < reach(a) + reach(b)) {
          off.push(`${a.id} dans ${b.id}`);
        }
      }
    }
    expect([...new Set(off)]).toEqual([]);
    expect(POSTS.length).toBeGreaterThan(14);
    expect(inBrumevase(BRUMEVASE_PLACE.x, BRUMEVASE_PLACE.y, 34)).toBe(true);
    expect(inBrumevase(9400, 18_600, 34)).toBe(false);
    expect(inBrumevase(BRUMEVASE_PLACE.x, BRUMEVASE_PLACE.y, 900)).toBe(false);
  });

  it("la lagune porte ses pièces : les trois portes au ras du sol, le rocher, l'îlot au sec", () => {
    if (!dug) {
      return;
    }
    const off: string[] = [];
    const level = (
      name: string,
      x: number,
      y: number,
      z: number,
      by: number
    ) => {
      const h = island.heightAt(x, y);
      if (Math.abs(h - z) > by) {
        off.push(`${name} (${x.toFixed(0)}, ${y.toFixed(0)}) ${h} pour ${z}`);
      }
    };
    for (const { x, y, z } of GATES) {
      expect(island.isWater(x, y), `${x}, ${y}`).toBe(false);
      level("porte", x, y, z, 5);
    }
    for (const [id, end] of [
      ["nord", 0],
      ["ouest", -1],
      ["est", -1],
    ] as const) {
      const [x, y, z] = deckOf(id).line.at(end)!;
      level(id, x, y, z, 1.5);
    }
    for (const u of [-20, 0, 20]) {
      for (const d of [-12, -34]) {
        const at = wallSpot(FROG_ROCK, u, d);
        level("rocher", at.x, at.y, FROG_ROCK.base, 1.5);
      }
    }
    level("îlot", HERON_ISLET.x, HERON_ISLET.y, HERON_ISLET.top, 1);
    level("coffre", HERON_CHEST.x, HERON_CHEST.y, HERON_CHEST.z, 1.5);
    expect(off).toEqual([]);
    // (sur la lagune, gué compris, sauf une ou deux au bord)
    expect(
      HOUSES.filter(
        (house) => island.heightAt(house.x, house.y) > LAGOON_LEVEL + 1
      ).length
    ).toBeLessThan(3);
    // (rien ne pousse sur les passerelles)
    const solid = new Set(["swamptree", "deadtree", "log", "rock", "fishhut"]);
    for (const deck of brumevaseDecks()) {
      const near = propsAround(island, BRUMEVASE.x, BRUMEVASE.y, 700).filter(
        (one) => awayFrom(deck.line, one.x, one.y) < 34 && solid.has(one.type)
      );
      expect(near, deck.id).toEqual([]);
    }
  });

  it("la grand-rue se roule à sec, de chaque porte à l'autre, dans les deux sens (200cc)", () => {
    if (!dug) {
      return;
    }
    const ways = {
      "nord → est": [
        ...steps("nord").slice(0, -1),
        [8362, 18_616],
        [8400, 18_634],
        ...steps("est").slice(1),
      ],
      "nord → ouest": [
        ...steps("nord").slice(0, -1),
        [8322, 18_612],
        [8296, 18_632],
        ...steps("ouest").slice(1),
      ],
      "ouest → est": [...steps("ouest", true), [8350, 18_640], ...steps("est")],
      "est → nord": [
        ...steps("est", true),
        [8360, 18_640],
        ...steps("nord", true),
      ],
    };
    for (const [name, way] of Object.entries(ways)) {
      const run = drive(way, 18);
      expect(run.done, `${name} : ${where(run)}`).toBe(true);
      expect(run.wet, name).toBe(0);
    }
  });

  it("ses sentiers se roulent jusqu'aux portes (200cc)", () => {
    if (!dug) {
      return;
    }
    for (const [name, end, far] of [
      ["nord", [8640, 17_200], deckOf("nord").line[0]],
      ["ouest", [7410, 18_738], deckOf("ouest").line.at(-1)!],
    ] as const) {
      const road = island.info.roads.find((points) =>
        [points[0], points.at(-1)!].some(
          ([x, y]) => Math.hypot(x - far[0], y - far[1]) < 12
        )
      )!;
      expect(road, name).toBeDefined();
      const way =
        Math.hypot(road[0][0] - far[0], road[0][1] - far[1]) < 12
          ? [...road].reverse()
          : road;
      expect(Math.hypot(way[0][0] - end[0], way[0][1] - end[1])).toBeLessThan(
        60
      );
      const run = drive(way, island.heightAt(way[0][0], way[0][1]));
      expect(run.done, `${name} : ${where(run)}`).toBe(true);
    }
  });

  it("le raccourci : ses deux sauts passent lancé, dans les deux sens", () => {
    if (!dug) {
      return;
    }
    const there = [
      [8350, 18_640],
      ...steps("sud"),
      ...steps("saut"),
      ...steps("retour"),
    ];
    const back = [
      [8900, 18_571],
      [8830, 18_565],
      ...steps("retour", true).slice(1),
      ...steps("saut", true),
      ...steps("sud", true),
    ];
    for (const [name, way] of Object.entries({ there, back })) {
      const run = drive(way, 34);
      expect(run.done, `${name} : ${where(run)}`).toBe(true);
      expect(run.wet, name).toBe(0);
      expect(
        run.flights.filter((far) => far > GAP).length,
        `${name} : ${run.flights.map(Math.round)}`
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it("tombé sous les sauts, on ressort à pied sec par la rive du sud-est", () => {
    if (!dug) {
      return;
    }
    for (const [x, y] of [
      [8536, 18_775],
      [8680, 18_698],
    ]) {
      const out = drive(
        [
          [x, y],
          [x + 40, y + 60],
          [8650, 18_850],
          [8760, 18_880],
        ],
        LAGOON_LEVEL
      );
      expect(
        island.isWater(out.racer.x, out.racer.y),
        `${x}, ${y} → ${where(out)}`
      ).toBe(false);
      expect(out.racer.h).toBeGreaterThan(LAGOON_LEVEL + 1);
    }
  });

  it("l'îlot du Héron : de l'eau profonde tout autour, son coffre une fois dessus", () => {
    const { x, y, z } = HERON_CHEST;
    expect(brumevaseChestAt(x + 9, y, z + 1)?.coins).toBe(150);
    expect(brumevaseChestAt(x + 40, y, z)).toBeNull();
    expect(brumevaseChestAt(x, y, z + 80)).toBeNull();
    if (!dug) {
      return;
    }
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      for (const r of [54, 70, 84]) {
        const [px, py] = [
          HERON_ISLET.x + Math.cos(a) * r,
          HERON_ISLET.y + Math.sin(a) * r,
        ];
        expect(island.waterDepth(px, py), `${k}, ${r}`).toBeGreaterThan(1);
      }
    }
  });

  it("aux griffes, 200cc : en haut du rocher, le garde-manger du Grand Croâ", () => {
    if (!dug) {
      return;
    }
    const start = wallSpot(FROG_ROCK, 0, -30);
    const racer: Racer = gridRacer(
      [],
      ROAM_CLASS,
      drivers[0],
      start,
      FROG_ROCK.way,
      {}
    );
    terrain.place(start.x, start.y, undefined);
    terrain.attend(FROG_ROCK.base);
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
    expect(racer.h).toBeGreaterThan(wallTop(FROG_ROCK) - 6);
  });

  it("dessiné : de près et de loin, dans son budget, tout prêt au départ", () => {
    const count = (one: BufferGeometry) =>
      one.getAttribute("position").count / 3;
    expect(count(housesModel(() => true))).toBeLessThan(11_000);
    expect(count(quayModel())).toBeLessThan(9500);
    expect(count(towerModel())).toBeLessThan(1600);
    expect(count(farVillageModel()) + count(towerModel(true))).toBeLessThan(
      1500
    );
    const [scene, far] = [new Scene(), new Scene()];
    const view = new BrumevaseView(scene, far, 2200, () => false);
    // (tout est visible au départ : préparé avec le reste)
    expect(scene.children.every((one) => one.visible)).toBe(true);
    const before = scene.children.length;
    const halos = scene.getObjectByName("brumevase-halos") as InstancedMesh;
    expect(halos.count).toBeGreaterThan(brumevaseLanterns().length);
    const night = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 0;
    view.render(0.016, BRUMEVASE.x, BRUMEVASE.y);
    expect(halos.visible).toBe(false);
    HUB_LIGHT.uNight.value = 1;
    view.render(0.016, BRUMEVASE.x, BRUMEVASE.y);
    expect(halos.visible).toBe(true);
    HUB_LIGHT.uNight.value = night;
    expect(far.children.every((one) => !one.visible)).toBe(true);
    view.render(0.016, BRUMEVASE.x + 9000, BRUMEVASE.y);
    expect(far.children.every((one) => one.visible)).toBe(true);
    expect(far.children.length).toBe(4);
    expect(
      scene.children.filter((one) => one.visible && one instanceof Mesh)
    ).toEqual([]);
    expect(scene.children.length).toBe(before);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
