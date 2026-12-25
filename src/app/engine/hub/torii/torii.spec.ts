import {
  type BufferGeometry,
  InstancedMesh,
  Mesh,
  Object3D,
  Scene,
} from "three";
import type { Driver } from "../../models/driver";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import type { RacerService } from "../../services/racer.service";
import { wayTo } from "../aloft/testing/sky-pilot";
import { HUB_LIGHT } from "../hub-light";
import { HubProps } from "../hub-props";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { CLIMB_WALLS } from "../progression/climb-places";
import { wallSpot } from "../progression/climber";
import { KartClimb } from "../progression/kart-climb";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { Bells, CHIME } from "./bells";
import { KEEPERS, STROLLERS, strollerAt, toriiNpcs } from "./torii-folk";
import {
  ALLEY,
  ALLEY_LONG,
  ALTAR,
  BELLS,
  BELL_TORIIS,
  BRIDGES,
  COURT_WAY,
  FLOATING,
  FORD,
  FORD_WAY,
  GAP,
  GREAT,
  HUTS,
  ISLET_DECK,
  PAGODA,
  ROUNDS,
  SACRED_ROCK,
  SPUR,
  STACKS,
  STONES,
  STONE_LAMPS,
  TORIIS,
  WAY,
  WAY_HALF,
  along,
  awayFrom,
  foot,
  inToriis,
  toriiBlocks,
  toriisDecks,
} from "./torii-layout";
import {
  STRETCHES,
  greatModel,
  pagodaModel,
  shoreModel,
  stretchModel,
} from "./torii-models";
import { ToriiView } from "./torii-view";

describe("les cloches de l'allée", () => {
  const visit = (bells: Bells, k: number) => {
    const { x, y, z } = BELLS[k];
    const news = bells.tick(1 / 60, { x, y, h: z });
    const told = news && { ...news };
    bells.tick(1 / 60, { x: 0, y: 0, h: 0 });
    return told;
  };

  it("les sept, dans n'importe quel ordre : le carillon, puis elles s'éteignent", () => {
    const bells = new Bells(BELLS);
    const order = [5, 0, 3, 6, 1, 4, 2];
    order.forEach((k, n) => {
      expect(visit(bells, k)).toEqual({
        bell: k,
        count: n + 1,
        all: n === 6,
      });
    });
    expect(bells.chime).toBeGreaterThan(CHIME - 1);
    for (let k = 0; k < (CHIME + 0.1) * 60; k++) {
      bells.tick(1 / 60, { x: 0, y: 0, h: 0 });
    }
    expect(bells.count).toBe(0);
    expect(visit(bells, 2)?.count).toBe(1);
  });

  it("une fois par passage ; ni de très haut, ni deux fois la même au compte", () => {
    const bells = new Bells(BELLS);
    const { x, y, z } = BELLS[0];
    expect(bells.tick(1 / 60, { x, y, h: z + 90 })).toBeNull();
    expect(bells.tick(1 / 60, { x, y, h: z })?.count).toBe(1);
    expect(bells.tick(1 / 60, { x: x + 2, y, h: z })).toBeNull();
    bells.tick(1 / 60, { x: x + 200, y, h: z });
    expect(bells.tick(1 / 60, { x, y, h: z })?.count).toBe(1);
    expect(Math.abs(bells.swing(0))).toBeLessThan(0.8);
    expect(BELLS.length).toBe(7);
  });
});

describe("l'Allée des Mille Toriis", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  /** (l'île régénérée : tools/hub/torii_coast.py ; sinon rien à rouler encore) */
  let laid = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([
      { x: 7300, y: 2000, r: 1100 },
      { x: 8700, y: 1500, r: 1100 },
      { x: 9900, y: 1700, r: 900 },
    ]));
    laid = Math.abs(island.heightAt(6812, 1864) - 48) < 1.5;
    new HubProps(island, new Object3D() as Scene, 2600);
  }, 120_000);

  beforeEach(() => {
    ({ service, drivers } = driving(read));
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    service.terrain = terrain;
  });

  /** Il suit ces points au volant ; ce qu'il a touché, ses sauts, s'il a fini à l'eau */
  const drive = (
    points: readonly (readonly number[])[],
    h: number,
    near = 18
  ) => {
    let hits = 0;
    service.obstacle = (one, x, y) => {
      const hit = kart.into(one, x, y) || toriiBlocks(one, x, y);
      hits += hit ? 1 : 0;
      return hit;
    };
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
    let deep = 0;
    let lowest = Infinity;
    const flights: number[] = [];
    let left = { x: 0, y: 0 };
    let ticks = 0;
    for (; ticks < 6000 && next < spots.length; ticks++) {
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      const to = spots[next];
      const after = spots[next + 1];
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
        Math.abs(off) > 40 && racer.speed > 1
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
      lowest = Math.min(lowest, racer.h);
      deep +=
        !racer.airborne && racer.h < 1 && island.isWater(racer.x, racer.y)
          ? 1
          : 0;
    }
    return {
      racer,
      done: next === spots.length,
      hits,
      deep,
      lowest,
      flights,
      ticks,
    };
  };
  const where = ({ racer }: { racer: Racer }) =>
    `${racer.x.toFixed(0)}, ${racer.y.toFixed(0)}, ${racer.h.toFixed(1)}`;

  it("les mêmes nombres que le générateur, la place libre", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      readFileSync(path: string, encoding: string): string;
    };
    const tool = fs.readFileSync("tools/hub/torii_coast.py", "utf8");
    const list = (name: string) =>
      JSON.parse(
        new RegExp(String.raw`^${name} = ([\s\S]*?)\n(?=#|\w|\n)`, "m")
          .exec(tool)![1]
          .replaceAll("(", "[")
          .replaceAll(")", "]")
      ) as unknown;
    expect(list("WAY")).toEqual(WAY);
    expect(list("WAY_HALF")).toBe(WAY_HALF);
    expect(list("SPUR")).toEqual(SPUR);
    expect(list("FORD")).toEqual(FORD);
    expect(list("ROUNDS")).toEqual(ROUNDS);
    for (const [x, y, r] of [
      [6900, 1950, 170],
      [7450, 1930, 200],
      [7900, 1720, 200],
      [8350, 1400, 200],
      [8850, 1250, 230],
      [9400, 1420, 160],
      [9900, 1720, 160],
    ]) {
      expect(
        clashes(island, read, { x, y, r, own: ["mille-toriis"] }).filter(
          (one) => one !== "paroi"
        ),
        `${x}, ${y}`
      ).toEqual([]);
    }
    expect(CLIMB_WALLS).toContain(SACRED_ROCK);
    expect(toriiNpcs().length).toBe(KEEPERS.length);
    for (const { lines, linesEn } of KEEPERS) {
      expect(lines.length).toBe(linesEn.length);
    }
  });

  it("des dizaines de portiques, serrés ou espacés, aucun pilier sur une voie", () => {
    expect(TORIIS.length).toBeGreaterThan(130);
    const gates = [...TORIIS, ...BELL_TORIIS, GREAT];
    const off: string[] = [];
    for (const one of gates) {
      for (const s of [-1, 1]) {
        const { x, y } = foot(one, s);
        // (toute la voie, et 5 px de plus de chaque côté)
        if (
          awayFrom(ALLEY, x, y) < WAY_HALF + 5 ||
          awayFrom(FORD_WAY, x, y) < 25 ||
          awayFrom(COURT_WAY, x, y) < 16
        ) {
          off.push(`pilier ${x.toFixed(0)}, ${y.toFixed(0)}`);
        }
        for (const deck of toriisDecks()) {
          if (awayFrom(deck.line, x, y) < deck.half + deck.rim + 2) {
            off.push(`pilier sur ${deck.id}`);
          }
        }
      }
    }
    for (const { x, y } of [...STONE_LAMPS, ...HUTS, ...KEEPERS]) {
      if (awayFrom(ALLEY, x, y) < WAY_HALF + 4) {
        off.push(`sur l'allée : ${x.toFixed(0)}, ${y.toFixed(0)}`);
      }
    }
    for (const one of STROLLERS) {
      for (let t = 0; t < 200; t += 3) {
        const { x, y } = strollerAt(one, t);
        if (toriiBlocks({ x: 0, y: 0, h: along(one.from).z + 3 }, x, y)) {
          off.push(`promeneur dans un pilier : ${x.toFixed(0)}`);
        }
      }
    }
    expect([...new Set(off)]).toEqual([]);
    expect(inToriis(8765, 1215, 0)).toBe(true);
    expect(inToriis(8765, 2400, 60)).toBe(false);
  });

  it("le sol porte ses pièces : pieds des piliers, pagode, maisons, autel, lanternes à l'eau", () => {
    if (!laid) {
      return;
    }
    const off: string[] = [];
    const level = (what: string, x: number, y: number, z: number, by = 4) => {
      const h = island.heightAt(x, y);
      if (Math.abs(h - z) > by) {
        off.push(
          `${what} (${x.toFixed(0)}, ${y.toFixed(0)}) ${h.toFixed(1)} pour ${z.toFixed(1)}`
        );
      }
    };
    for (const one of [...TORIIS, ...BELL_TORIIS]) {
      for (const s of [-1, 1]) {
        const { x, y } = foot(one, s);
        level("pilier", x, y, one.z);
      }
    }
    for (const { x, y, z } of STONE_LAMPS) {
      level("lanterne", x, y, z, 3);
    }
    for (const { x, y, z } of [PAGODA, ...HUTS, ...KEEPERS]) {
      level("posé", x, y, z, 3);
    }
    for (const u of [-16, 0, 16]) {
      const at = wallSpot(SACRED_ROCK, u, -14);
      level("paroi", at.x, at.y, SACRED_ROCK.base, 1.5);
    }
    expect(ALTAR.z).toBe(SACRED_ROCK.base + SACRED_ROCK.height);
    for (const [x, y] of FLOATING) {
      if (island.waterDepth(x, y) === 0) {
        off.push(`lanterne échouée ${x.toFixed(0)}, ${y.toFixed(0)}`);
      }
    }
    expect(off).toEqual([]);
    expect(FLOATING.length).toBeGreaterThan(35);
    const solid = new Set(["sakura", "pine", "rock", "boulder", "bamboo"]);
    for (const [x, y] of [
      [7090, 2320],
      [7400, 1950],
      [8200, 1600],
      [9000, 1400],
      [9800, 1650],
    ]) {
      expect(
        propsAround(island, x, y, 420).filter(
          (one) =>
            solid.has(one.type) &&
            awayFrom(ALLEY, one.x, one.y) < 30 &&
            Math.hypot(one.x - WAY[0][0], one.y - WAY[0][1]) > 70 &&
            Math.hypot(one.x - 10_196, one.y - 2041) > 70
        )
      ).toEqual([]);
    }
  });

  it("toute l'allée à fond, 200cc, dans les deux sens : aucun pilier touché", () => {
    if (!laid) {
      return;
    }
    const way = ALLEY.filter((_, k) => k % 2 === 0);
    for (const [name, points] of Object.entries({
      "vers l'est": way,
      "vers l'ouest": [...way].reverse(),
    })) {
      const run = drive(points, points[0][2]);
      expect(run.done, `${name} : ${where(run)}`).toBe(true);
      expect(run.hits, name).toBe(0);
      expect(run.deep, name).toBe(0);
      // (à bonne allure : plus d'un px et demi par pas)
      expect(ALLEY_LONG / run.ticks, name).toBeGreaterThan(1);
    }
  });

  it("le gué se roule jusqu'au torii géant et revient à la plage", () => {
    if (!laid) {
      return;
    }
    const loop = [[8590, 1437], ...FORD_WAY.filter((_, k) => k % 2 === 0)];
    for (const points of [loop, [...loop, [9100, 1382]].reverse()]) {
      const run = drive(points, 14);
      expect(run.done, where(run)).toBe(true);
      expect(run.hits).toBe(0);
      expect(run.deep).toBe(0);
    }
  });

  it("les sauts de la baie passent lancé, dans les deux sens", () => {
    if (!laid) {
      return;
    }
    const stones = STACKS.flatMap((deck) => deck.line);
    for (const [name, points] of Object.entries({
      "vers l'est": [[7088, 1899], [7112, 1896], ...stones, [7960, 1740]],
      "vers l'ouest": [
        [8010, 1690],
        [7965, 1735],
        [7925, 1775],
        ...[...stones].reverse(),
        [7060, 1897],
      ],
    })) {
      const run = drive(points, 52);
      expect(run.done, `${name} : ${where(run)}`).toBe(true);
      expect(run.lowest, name).toBeGreaterThan(36);
      expect(
        run.flights.filter((far) => far > GAP).length,
        `${name} : ${run.flights.map(Math.round)}`
      ).toBeGreaterThanOrEqual(STONES + 1);
    }
  });

  it("l'îlot du Gong : par un pont, au gong, par l'autre", () => {
    if (!laid) {
      return;
    }
    // (à fond, l'îlot est trop petit pour y faire demi-tour : on s'y arrête, on repart)
    const ends = [
      [8480, 1470],
      [8190, 1580],
    ];
    for (const [k, { line }] of BRIDGES.entries()) {
      for (const [points, h] of [
        [[ends[k], ...line, [8340, 1276]], 24],
        [[[8340, 1268], ...[...line].reverse(), ends[k]], 18],
      ] as const) {
        const run = drive(points, h, 16);
        expect(run.done, where(run)).toBe(true);
        expect(run.lowest).toBeGreaterThan(14);
      }
    }
    const gong = BELLS[4];
    expect(awayFrom(ISLET_DECK.line, gong.x, gong.y)).toBeLessThan(
      ISLET_DECK.half
    );
  });

  it("dessinée : de près et de loin, dans son budget, tout prêt au départ", () => {
    const count = (one: BufferGeometry) =>
      one.getAttribute("position").count / 3;
    const near = STRETCHES.map((one) => count(stretchModel(one)));
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
    expect(sum(near)).toBeLessThan(26_000);
    expect(Math.max(...near)).toBeLessThan(7000);
    expect(
      sum(STRETCHES.map((one) => count(stretchModel(one, true))))
    ).toBeLessThan(8000);
    expect(count(greatModel()) + count(pagodaModel())).toBeLessThan(3000);
    expect(count(shoreModel(true)) + count(shoreModel(false))).toBeLessThan(
      11_000
    );
    expect(
      count(greatModel(true)) +
        count(pagodaModel(true)) +
        count(shoreModel(true, true)) +
        count(shoreModel(false, true))
    ).toBeLessThan(3500);
    const [scene, far] = [new Scene(), new Scene()];
    const view = new ToriiView(scene, far, 2200, new Bells(BELLS));
    expect(scene.children.every((one) => one.visible)).toBe(true);
    expect(far.children.every((one) => one.visible)).toBe(true);
    const night = HUB_LIGHT.uNight.value;
    const halos = scene.getObjectByName("toriis-halos") as InstancedMesh;
    const away = far.getObjectByName("toriis-feux-loin") as InstancedMesh;
    HUB_LIGHT.uNight.value = 0;
    view.render(0.016, 8400, 1700);
    expect(halos.visible).toBe(false);
    HUB_LIGHT.uNight.value = 1;
    view.render(0.016, 8400, 1700);
    expect(halos.visible).toBe(true);
    expect(away.visible).toBe(false);
    // (de très loin, la nuit : la pagode et le torii géant luisent encore)
    view.render(0.016, 8400, 9000);
    expect(away.visible).toBe(true);
    expect(
      scene.children.filter((one) => one.visible && one instanceof Mesh)
    ).toEqual([]);
    HUB_LIGHT.uNight.value = night;
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
