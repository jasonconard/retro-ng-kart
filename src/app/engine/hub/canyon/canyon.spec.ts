import { Object3D, Scene } from "three";
import type { Driver } from "../../models/driver";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty, ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { DriverService } from "../../services/driver.service";
import type { RacerService } from "../../services/racer.service";
import { SkyPilot, wayTo } from "../aloft/testing/sky-pilot";
import { TestBed } from "@angular/core/testing";
import { HubProps } from "../hub-props";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { climbNpcs } from "../progression/climb-folk";
import { CLIMB_WALLS } from "../progression/climb-places";
import { chestSpot } from "../progression/climb-view";
import { type ClimbEvent, wallSpot, wallTop } from "../progression/climber";
import { KartClimb } from "../progression/kart-climb";
import { wallRock } from "../progression/climb-models";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import {
  CANYON_ARCHES,
  CANYON_DRAFTS,
  CANYON_FLOOR,
  CANYON_MOUTH,
  CANYON_PLACE,
  CANYON_RIM,
  CANYON_WALLS,
  CANYON_WAY,
  LEDGE,
  NEEDLE,
  NEEDLE_CHEST,
  TABLE_WAY,
  archTop,
  archUnder,
  canyonChestAt,
  canyonDecks,
  canyonSurfaces,
  inCanyon,
} from "./canyon-layout";
import { CANYON_FOLK, canyonNpcs } from "./canyon-folk";
import { archModel, needleModel, refugeModel } from "./canyon-models";
import { CanyonView } from "./canyon-view";

/** Le refuge, comme une île où se poser */
const REFUGE = { id: "refuge", x: 21_752, y: 11_915, radius: 58, top: LEDGE.z };
const NEEDLE_TOP = {
  id: "aiguille",
  x: NEEDLE.x,
  y: NEEDLE.y,
  radius: NEEDLE.r,
  top: NEEDLE.top,
};
/** La Table des Vents, du côté du cirque */
const TABLE = {
  id: "table",
  x: 22_640,
  y: 12_330,
  radius: 105,
  // (il ondule un peu)
  top: CANYON_RIM - 6,
};
const spotOf = ([x, y]: readonly [number, number]) => ({ x, y });

describe("le Grand Canyon des Vents", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  /** (l'île régénérée : tools/hub/wind_canyon.py ; sinon rien à rouler encore) */
  let dug = false;

  vi.setConfig({ testTimeout: 90_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...CANYON_PLACE, r: 1900 }]));
    dug = island.heightAt(22_700, 11_800) > 240;
    new HubProps(island, new Object3D() as Scene, 2600);
    island.info.platforms = [
      ...(island.info.platforms ?? []),
      ...canyonSurfaces(),
    ];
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

  const pilot = (driver = drivers[0]) => {
    const one = new SkyPilot(
      service,
      TestBed.inject(DriverService),
      terrain,
      driver,
      CANYON_DRAFTS
    );
    one.difficulty = Difficulty.cc200;
    return one;
  };

  /** Il monte ce courant, puis plane jusqu'au suivant et y reprend de la hauteur */
  const hop = (one: SkyPilot, from: number): boolean => {
    const [draft, next] = [CANYON_DRAFTS[from], CANYON_DRAFTS[from + 1]];
    if (!one.climb(draft, draft.top - 14)) {
      return false;
    }
    for (let k = 0; k < 2400; k++) {
      const { racer } = one;
      if (
        Math.hypot(racer.x - next.x, racer.y - next.y) < next.radius &&
        racer.airborne
      ) {
        return true;
      }
      one.step({
        way: wayTo(racer, next),
        held: true,
        gas: one.glider.hovering && one.faces(next),
      });
      if (!racer.airborne && k > 20) {
        return false;
      }
    }
    return false;
  };

  it("ses courants sous le bord, le dernier bien au-dessus ; ses nombres", () => {
    for (const draft of CANYON_DRAFTS.slice(0, -1)) {
      expect(draft.top, draft.id).toBeLessThan(CANYON_RIM - 20);
      for (const deck of canyonDecks()) {
        for (const [x, y] of deck.line) {
          expect(Math.hypot(x - draft.x, y - draft.y)).toBeGreaterThan(
            draft.radius + deck.half
          );
        }
      }
    }
    expect(CANYON_DRAFTS.at(-1)!.top).toBeGreaterThan(NEEDLE.top + 60);
    for (const arch of CANYON_ARCHES) {
      expect(archTop(arch, 0)).toBeCloseTo(CANYON_RIM + 0.4);
      // (on passe dessous sous la voile)
      expect(archUnder(arch, 0.5)).toBeGreaterThan(255);
    }
    expect(inCanyon(CANYON_PLACE.x, CANYON_PLACE.y, 60)).toBe(true);
    expect(inCanyon(CANYON_PLACE.x, CANYON_PLACE.y, 275)).toBe(false);
    expect(inCanyon(24_000, 11_700, 60)).toBe(false);
    expect(CLIMB_WALLS).toEqual(expect.arrayContaining([...CANYON_WALLS]));
    expect([...climbNpcs(), ...canyonNpcs()].map((npc) => npc.id)).toContain(
      CANYON_FOLK.id
    );
  });

  it("la place est libre : ni circuit, ni arène, ni défi, ni autre lieu", () => {
    for (const [x, y] of CANYON_WAY) {
      expect(
        clashes(island, read, { x, y, r: 230, own: ["canyon-vents"] }).filter(
          (one) => one !== "paroi"
        ),
        `${x}, ${y}`
      ).toEqual([]);
    }
  });

  it("le relief porte ses pièces : paliers, pieds des parois, bouts des ponts", () => {
    if (!dug) {
      return;
    }
    const off: string[] = [];
    const level = (name: string, x: number, y: number, z: number, by = 4) => {
      const h = island.heightAt(x, y);
      if (Math.abs(h - z) > by) {
        off.push(`${name} (${Math.round(x)}, ${Math.round(y)}) ${h} pour ${z}`);
      }
    };
    for (const wall of CANYON_WALLS) {
      for (const u of [-20, 0, 20]) {
        for (const d of [-14, -40]) {
          const at = wallSpot(wall, u, d);
          level(wall.id, at.x, at.y, wall.base, 5);
        }
        const top = wallSpot(wall, u, wall.depth + 8);
        level(`${wall.id} haut`, top.x, top.y, wallTop(wall), 5);
      }
    }
    for (const deck of canyonDecks()) {
      for (const [x, y, z] of [deck.line[0], deck.line.at(-1)!]) {
        level(deck.id, x, y, z);
      }
    }
    for (const { id, from, to } of CANYON_ARCHES) {
      level(id, ...from, CANYON_RIM);
      level(id, ...to, CANYON_RIM);
    }
    for (const draft of CANYON_DRAFTS) {
      level(draft.id, draft.x, draft.y, draft.base, 6);
    }
    level("aiguille", NEEDLE.x, NEEDLE.y, CANYON_FLOOR, 8);
    expect(off).toEqual([]);
    // (rien ne pousse au pied des courants, des parois, ni sur le refuge)
    const solid = new Set(["rock", "boulder", "deadtree", "hoodoo", "cactus"]);
    for (const { x, y } of [...CANYON_DRAFTS, ...CANYON_WALLS, CANYON_FOLK]) {
      expect(
        propsAround(island, x, y, 50).filter((one) => solid.has(one.type))
      ).toEqual([]);
    }
  });

  it("en planeur, 200cc : de courant en courant, jusqu'au cirque et à la table", () => {
    if (!dug) {
      return;
    }
    const report: string[] = [];
    for (const error of [-7, 0, 7]) {
      for (let from = 0; from + 1 < CANYON_DRAFTS.length; from++) {
        const one = pilot();
        one.error = error;
        const { x, y, base } = CANYON_DRAFTS[from];
        one.put(x, y, base + 4, 0);
        if (!hop(one, from)) {
          const { racer } = one;
          report.push(
            `${CANYON_DRAFTS[from].id} ${error} : ${racer.x.toFixed(0)}, ${racer.y.toFixed(0)}, ${racer.h.toFixed(0)}`
          );
        }
      }
      // Du troisième au refuge ; du Grand Souffle à la table
      for (const [from, to] of [
        [2, REFUGE],
        [4, TABLE],
      ] as const) {
        const one = pilot();
        one.error = error;
        const draft = CANYON_DRAFTS[from];
        one.put(draft.x, draft.y, draft.base + 4, 0);
        if (
          !one.climb(draft, Math.min(draft.top - 14, to.top + 70)) ||
          !one.landOn(to)
        ) {
          const { racer } = one;
          report.push(
            `${to.id} ${error} : ${racer.x.toFixed(0)}, ${racer.y.toFixed(0)}, ${racer.h.toFixed(0)}`
          );
        }
      }
    }
    expect(report).toEqual([]);
  });

  it("la route haute : du Grand Souffle à l'aiguille, son coffre ; ratée, on retombe au fond", () => {
    if (!dug) {
      return;
    }
    const one = pilot();
    const draft = CANYON_DRAFTS[4];
    one.put(draft.x, draft.y, draft.base + 4, 0);
    expect(one.climb(draft, draft.top - 14)).toBe(true);
    expect(one.landOn(NEEDLE_TOP)).toBe(true);
    const { x, y } = NEEDLE_CHEST;
    expect(canyonChestAt(x + 8, y, NEEDLE.top + 0.5)?.coins).toBe(200);
    expect(canyonChestAt(x, y, CANYON_FLOOR)).toBeNull();
    // (il en repart en tombant : au fond, d'où l'on sort en roulant)
    for (let k = 0; k < 900 && one.racer.h > 90; k++) {
      one.step({ way: 300, gas: true });
    }
    expect(one.racer.h).toBeLessThan(90);
  });

  /** Il suit ces points au volant, sans aucune capacité ; renvoie où il s'arrête */
  const drive = (points: readonly { x: number; y: number }[], h: number) => {
    const racer = gridRacer(
      [],
      ROAM_CLASS,
      drivers[0],
      points[0],
      wayTo(points[0], points[1]),
      {}
    );
    terrain.place(racer.x, racer.y, undefined);
    terrain.attend(h);
    service.resetHeight(racer);
    let next = 1;
    let most = 0;
    for (let k = 0; k < 9000 && next < points.length; k++) {
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      const to = points[next];
      if (Math.hypot(to.x - racer.x, to.y - racer.y) < 34) {
        next++;
        continue;
      }
      const off = ((wayTo(racer, to) - racer.rotation + 540) % 360) - 180;
      terrain.attend(racer.h);
      service.move(
        racer,
        Math.abs(off) > 60 && racer.speed > 1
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
      most = Math.max(most, k);
    }
    return { racer, done: next === points.length, ticks: most };
  };

  it("sans aucune capacité : on entre en roulant, on ressort en roulant (200cc)", () => {
    if (!dug) {
      return;
    }
    const way = CANYON_WAY.map(spotOf);
    const inward = drive(way, 58);
    expect(inward.done, `${inward.racer.x}, ${inward.racer.y}`).toBe(true);
    const back = drive([...way].reverse(), 58);
    expect(back.done, `${back.racer.x}, ${back.racer.y}`).toBe(true);
    expect(
      Math.hypot(back.racer.x - CANYON_MOUTH.x, back.racer.y - CANYON_MOUTH.y)
    ).toBeLessThan(40);
    // (de n'importe où au fond, aussi : tombé d'une paroi, d'un pont, de l'aiguille)
    for (const [x, y] of [
      [22_640, 12_760],
      [22_760, 12_560],
      [21_880, 12_060],
      [22_180, 11_620],
    ]) {
      const next = way.reduce((a, b) =>
        Math.hypot(a.x - x, a.y - y) < Math.hypot(b.x - x, b.y - y) ? a : b
      );
      const rest = way.slice(0, way.indexOf(next) + 1).reverse();
      const out = drive([{ x, y }, ...rest], 60);
      expect(out.done, `${x}, ${y} → ${out.racer.x}, ${out.racer.y}`).toBe(
        true
      );
    }
  });

  it("le sentier monte à la Table des Vents ; ses ponts et ses arches se roulent", () => {
    if (!dug) {
      return;
    }
    const up = drive(TABLE_WAY.map(spotOf), 65);
    expect(up.done, `${up.racer.x}, ${up.racer.y}`).toBe(true);
    expect(up.racer.h).toBeGreaterThan(CANYON_RIM - 8);
    const spans = [
      ...canyonDecks().map(({ id, line }) => ({
        id,
        points: line.filter((_, k) => k % 4 === 0 || k === line.length - 1),
      })),
      ...CANYON_ARCHES.map(({ id, from, to }) => ({
        id,
        points: [0, 0.25, 0.5, 0.75, 1].map((t) => [
          from[0] + (to[0] - from[0]) * t,
          from[1] + (to[1] - from[1]) * t,
        ]),
      })),
    ];
    for (const { id, points } of spans) {
      const over = drive(
        points.map(([x, y]) => ({ x, y })),
        CANYON_RIM + 1
      );
      expect(over.done, id).toBe(true);
      expect(over.racer.h, id).toBeGreaterThan(CANYON_RIM - 6);
    }
  });

  it("aux griffes, 200cc : du fond au refuge, du refuge au bord, du cirque à la table", () => {
    if (!dug) {
      return;
    }
    for (const wall of CANYON_WALLS) {
      const start = wallSpot(wall, 0, -38);
      const racer: Racer = gridRacer(
        [],
        ROAM_CLASS,
        drivers[0],
        start,
        wall.way,
        {}
      );
      terrain.place(start.x, start.y, undefined);
      terrain.attend(wall.base);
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
      expect(events, wall.id).toContain("top");
      expect(racer.h, wall.id).toBeGreaterThan(wallTop(wall) - 6);
    }
    const chest = chestSpot(CANYON_WALLS[1]);
    expect(island.heightAt(chest.x, chest.y)).toBeCloseTo(CANYON_RIM, -1);
  });

  it("les rochers des parois ne se dessinent pas au même endroit que le sol", () => {
    if (!dug) {
      return;
    }
    for (const wall of CANYON_WALLS) {
      const at = wallRock(wall, 1).getAttribute("position");
      let [same, all, chest] = [0, 0, Infinity];
      for (let k = 0; k < at.count; k += 3) {
        const [a, b, c] = [k, k + 1, k + 2].map((i) => [
          at.getX(i),
          at.getY(i),
          at.getZ(i),
        ]);
        const flat =
          (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (Math.min(a[2], b[2], c[2]) < wall.height - 3 || !flat) {
          continue;
        }
        for (let i = 1; i < 9; i++) {
          for (let j = 1; i + j < 10; j++) {
            const [p, q] = [i / 10, j / 10];
            const [x, y, z] = [0, 1, 2].map(
              (n) => a[n] + (b[n] - a[n]) * p + (c[n] - a[n]) * q
            );
            const spot = wallSpot(wall, x, y);
            const off = wall.base + z - island.heightAt(spot.x, spot.y);
            all += Math.abs(flat);
            same += Math.abs(off) < 0.4 ? Math.abs(flat) : 0;
            const { x: tx, y: ty } = chestSpot(wall);
            if (Math.hypot(spot.x - tx, spot.y - ty) < 14) {
              chest = Math.min(chest, Math.abs(off));
            }
          }
        }
      }
      expect(same / all, wall.id).toBeLessThan(0.1);
      if (wall.treasure) {
        expect(chest, wall.id).toBeGreaterThan(1);
      }
      // (la bande se grimpe sur toute la face)
      expect(wall.width, wall.id).toBeGreaterThanOrEqual(wall.rock - 8);
    }
  });

  it("dessiné : de près et de loin, dans son budget, tout prêt au départ", () => {
    const count = (one: { getAttribute(name: string): { count: number } }) =>
      one.getAttribute("position").count / 3;
    expect(count(refugeModel())).toBeLessThan(1100);
    expect(count(refugeModel(true))).toBeLessThan(260);
    expect(count(needleModel(CANYON_FLOOR))).toBeLessThan(900);
    for (const arch of CANYON_ARCHES) {
      expect(count(archModel(arch))).toBeLessThan(900);
      expect(count(archModel(arch, true))).toBeLessThan(140);
    }
    const [scene, far] = [new Scene(), new Scene()];
    const view = new CanyonView(scene, far, 2200, () => false);
    const before = scene.children.length;
    let near = 0;
    scene.traverse((one) => {
      const { geometry } = one as unknown as {
        geometry?: Parameters<typeof count>[0];
      };
      near += geometry ? count(geometry) : 0;
    });
    expect(near).toBeLessThan(9000);
    view.render(0.016, CANYON_PLACE.x, CANYON_PLACE.y);
    expect(far.children.every((one) => !one.visible)).toBe(true);
    view.render(0.016, CANYON_PLACE.x + 9000, CANYON_PLACE.y);
    expect(far.children.every((one) => one.visible)).toBe(true);
    expect(scene.children.length).toBe(before);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
