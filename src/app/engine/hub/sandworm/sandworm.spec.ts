import { type BufferGeometry, InstancedMesh, Object3D, Scene } from "three";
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
import { KartClimb } from "../progression/kart-climb";
import { nookOf } from "../progression/nooks";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { NOMADS, ZOHRA, sandwormNpcs } from "./sandworm-folk";
import {
  ARCH,
  BEACONS,
  CAMELS,
  CAMP,
  CARAVAN,
  FIRE,
  HEAD,
  HUMPS,
  LINES,
  POLES,
  SAND,
  SPINE,
  SPINE_LONG,
  TENTS,
  WORM,
  WORM_PLACE,
  backZ,
  besideSpine,
  crestFlags,
  girth,
  groundZ,
  inBasin,
  inSandworm,
  meshZ,
  onSpine,
  sandwormBlocks,
  sandwormDecks,
  sandwormLights,
  thick,
} from "./sandworm-layout";
import { campModel, wormModel } from "./sandworm-models";
import {
  CARAVAN_PRIZE,
  CHAIN_TICKS,
  DuneRun,
  type RunEvent,
  onBrow,
} from "./sandworm-run";
import { SandwormView } from "./sandworm-view";

type Way = readonly (readonly number[])[];
/** Le long de l'échine, de `from` à `to`, `side` px à côté */
const along = (from: number, to: number, side = 0): number[][] => {
  const cuts = Math.ceil(Math.abs(to - from) / 40);
  return Array.from({ length: cuts + 1 }, (_, k) =>
    besideSpine(from + ((to - from) * k) / cuts, side)
  );
};
/** Devant la queue, `side` px à côté */
const ahead = (side: number): number[] => {
  const [[ax, ay], [bx, by]] = [besideSpine(0, side), besideSpine(20, side)];
  return [ax - (bx - ax) * 2.5, ay - (by - ay) * 2.5];
};
const BY_TAIL: Way = [
  [17_030, 13_490],
  ...along(0, SPINE_LONG),
  [17_300, 13_900],
];
const BY_HEAD: Way = [...BY_TAIL].reverse();
const LINE_Y = CARAVAN.crests[0][1];
/** Du pied de la première dune au tremplin du vaisseau écrasé */
const LINE: Way = [
  [16_780, LINE_Y],
  [16_960, LINE_Y],
  [17_960, LINE_Y],
];

describe("le Grand Dormeur", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  /** (l'île régénérée : tools/hub/sandworm.py ; sinon rien à rouler encore) */
  let laid = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...WORM, r: 1500 }]));
    laid =
      Math.abs(island.heightAt(17_650, 14_372) - groundZ(17_650, 14_372)) < 1;
    new HubProps(island, new Object3D() as Scene, 2600);
  }, 120_000);

  beforeEach(() => {
    const bench = driving(read);
    ({ service, drivers } = bench);
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    service.terrain = terrain;
    service.obstacle = (one, x, y) =>
      kart.into(one, x, y) || sandwormBlocks(one, x, y);
  });

  /** Il suit ces points au volant (`pace` : pas plus vite) ; où il s'arrête, ses sauts */
  const drive = (points: Way, pace = Infinity, limit = 4000) => {
    const spots = points.map(([x, y]) => ({ x, y }));
    const racer: Racer = gridRacer(
      [],
      ROAM_CLASS,
      drivers[0],
      spots[0],
      wayTo(spots[0], spots[1]),
      {}
    );
    racer.accelerationLevel = 0;
    terrain.place(racer.x, racer.y, undefined);
    terrain.attend(island.heightAt(racer.x, racer.y));
    service.resetHeight(racer);
    const run = new DuneRun();
    const events: RunEvent[] = [];
    let [next, slow, ticks, top, flights] = [1, 0, 0, 0, 0];
    for (; ticks < limit && next < spots.length; ticks++) {
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      const to = spots[next];
      const after = spots[next + 1];
      if (
        Math.hypot(to.x - racer.x, to.y - racer.y) < 26 ||
        (after &&
          Math.hypot(after.x - racer.x, after.y - racer.y) <
            Math.hypot(after.x - to.x, after.y - to.y))
      ) {
        next++;
      }
      const goal = spots[Math.min(next, spots.length - 1)];
      const off = ((wayTo(racer, goal) - racer.rotation + 540) % 360) - 180;
      terrain.attend(racer.h);
      service.move(
        racer,
        (Math.abs(off) > 28 && racer.speed > 1) || racer.speed > pace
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
      flights += service.updateHeight(racer) === "takeOff" ? 1 : 0;
      top = Math.max(top, racer.h - SAND);
      const event = run.tick(racer);
      if (event) {
        events.push(event);
      }
      slow +=
        ticks > 60 &&
        Math.hypot(racer.x - racer.prevX, racer.y - racer.prevY) < 0.02
          ? 1
          : 0;
    }
    return { racer, done: next === spots.length, slow, top, flights, events };
  };
  const where = ({ racer }: { racer: Racer }) =>
    `${racer.x.toFixed(0)}, ${racer.y.toFixed(0)}, ${racer.h.toFixed(1)}`;

  it("la place est libre : ni circuit, ni arène, ni autre lieu ; le défi du désert passe au nord", () => {
    for (const [x, y, r] of [
      [17_300, 13_600, 330],
      [17_800, 13_640, 330],
      [17_300, 14_100, 340],
      [17_800, 14_100, 340],
      [18_160, 13_500, 220],
    ]) {
      expect(
        clashes(island, read, {
          x,
          y,
          r,
          own: ["grand-dormeur", "terriers"],
        }).filter((one) => one !== "terrier-dormeur"),
        `${x}, ${y}`
      ).toEqual([]);
    }
    expect(sandwormNpcs().map((npc) => npc.id)).toEqual([ZOHRA.id]);
    expect(ZOHRA.lines.length).toBe(ZOHRA.linesEn.length);
    expect(inSandworm(WORM_PLACE.x, WORM_PLACE.y, SAND)).toBe(true);
    expect(inSandworm(16_696, 12_616, SAND)).toBe(false);
  });

  it("personne sous le ver ni sur la ligne ; le campement tient dans sa clairière", () => {
    const off: string[] = [];
    for (const [name, x, y] of [
      ...[ZOHRA, ...NOMADS].map((p) => ["nomade", p.x, p.y] as const),
      ...CAMELS.map((p) => ["dromadaire", p.x, p.y] as const),
      ...TENTS.map((p) => ["tente", p.x, p.y] as const),
      ...POLES.map(([x, y]) => ["perche", x, y] as const),
      ["feu", FIRE.x, FIRE.y] as const,
    ]) {
      const { s, off: away } = onSpine(x, y);
      if (away < girth(s) + 14) {
        off.push(`${name} ${x}, ${y} contre le ver`);
      }
      if (Math.abs(y - LINE_Y) < 80) {
        off.push(`${name} ${x}, ${y} sur la ligne`);
      }
      if (inBasin(x, y) > 0.98 || Math.abs(meshZ(x, y) - SAND) > 1.5) {
        off.push(`${name} ${x}, ${y} : ${meshZ(x, y)}`);
      }
      // (le même endroit, en venant d'ailleurs : rien ne l'écrase)
      if (name === "nomade" || name === "dromadaire") {
        for (const tent of TENTS) {
          if (Math.hypot(tent.x - x, tent.y - y) < 20 * tent.size) {
            off.push(`${name} ${x}, ${y} dans une tente`);
          }
        }
      }
    }
    // (chaque fanion hors de ce qui se saute, au moins 120 px entre les deux)
    for (const k of CARAVAN.crests.keys()) {
      const [a, b] = crestFlags(k);
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(120);
      const { s, off: away } = onSpine(a[0], a[1]);
      expect(away, `fanion ${k}`).toBeGreaterThan(girth(s) + 6);
    }
    expect(off).toEqual([]);
  });

  it("le sol de l'île est celui de la cuvette ; rien n'y gêne", () => {
    if (!laid) {
      return;
    }
    const trails = island.info.roads.filter((way) =>
      way.some(([x, y]) => Math.hypot(x - CAMP.x, y - CAMP.y) < 160)
    );
    // (deux pistes, l'ouest et l'est ; leur lit creusé un peu à part)
    expect(trails.length).toBe(2);
    const bed = (x: number, y: number) =>
      trails.some((way) => way.some(([a, b]) => Math.hypot(a - x, b - y) < 60));
    const off: string[] = [];
    for (let x = 16_900; x < 18_360; x += 37) {
      for (let y = 13_260; y < 14_480; y += 37) {
        const apart = island.heightAt(x, y) - meshZ(x, y);
        if (inBasin(x, y) < 0.97 && !bed(x, y) && Math.abs(apart) > 0.15) {
          off.push(`${x}, ${y} : ${apart.toFixed(2)}`);
        }
      }
    }
    expect(off).toEqual([]);
    const nook = nookOf("terrier-dormeur")!;
    expect(island.heightAt(nook.x, nook.y)).toBeCloseTo(nook.base, 0);
    const near = propsAround(island, WORM.x, WORM.y, 900).filter(
      ({ x, y, type }) => {
        const { s, off: away } = onSpine(x, y);
        return (
          type !== "birds" &&
          (away < girth(s) + 10 ||
            Math.hypot(x - CAMP.x, y - CAMP.y) < 120 ||
            LINES.some(({ crests, way }) =>
              crests.some(([cx, cy]) => {
                const [dx, dy] = [x - cx, y - cy];
                return (
                  Math.abs(dx * way[0] + dy * way[1]) < 120 &&
                  Math.abs(dy * way[0] - dx * way[1]) < 70
                );
              })
            ))
        );
      }
    );
    expect(near).toEqual([]);
  });

  it("son dos se roule d'un bout à l'autre, dans les deux sens (200cc)", () => {
    if (!laid) {
      return;
    }
    for (const [name, way] of [
      ["par la queue", BY_TAIL],
      ["par le museau", BY_HEAD],
    ] as const) {
      const run = drive(way);
      expect(run.done, `${name} : ${where(run)}`).toBe(true);
      expect(run.slow, name).toBe(0);
      // (il est bien passé là-haut)
      expect(run.top, name).toBeGreaterThan(ARCH.tall - 2);
    }
  });

  it("au pas aussi, au milieu comme au bord des écailles : aucun seuil ne le retient", () => {
    if (!laid) {
      return;
    }
    for (const [name, way] of [
      ["par la queue", BY_TAIL],
      ["par le museau", BY_HEAD],
      ["au bord gauche", [ahead(14), ...along(0, SPINE_LONG - 60, 14)]],
      ["au bord droit", [ahead(-14), ...along(0, SPINE_LONG - 60, -14)]],
    ] as const) {
      const run = drive(way, 0.2, 16_000);
      expect(run.done, `${name} : ${where(run)}`).toBe(true);
      expect(run.slow, name).toBe(0);
      expect(run.top, name).toBeGreaterThan(ARCH.tall - 2);
    }
  });

  it("on passe sous la grande arche ; son flanc arrête le kart, qui repart en arrière", () => {
    if (!laid) {
      return;
    }
    const mid = ARCH.from + ARCH.long / 2;
    expect(ARCH.tall - thick(mid)).toBeGreaterThan(50);
    for (const s of [mid, mid - 110, mid + 110]) {
      for (const [a, b] of [
        [-130, 130],
        [130, -130],
      ]) {
        const run = drive([
          besideSpine(s, a),
          besideSpine(s, 0),
          besideSpine(s, b),
        ]);
        expect(run.done, `${s} : ${where(run)}`).toBe(true);
        expect(run.slow).toBe(0);
        expect(run.top).toBeLessThan(25);
      }
    }
    // (là où il sort du sable, c'est un mur)
    const low = ARCH.from + 175;
    const side = drive(
      [besideSpine(low, 130), besideSpine(low, 0), besideSpine(low, -130)],
      Infinity,
      400
    );
    expect(side.done).toBe(false);
    const { racer } = side;
    const { off } = onSpine(racer.x, racer.y);
    expect(off).toBeGreaterThan(girth(low));
    for (let k = 0; k < 90; k++) {
      terrain.attend(racer.h);
      service.move(racer, MoveAction.go_backward);
      service.rotate(racer, RotateDirection.front);
      service.updateHeight(racer);
    }
    expect(onSpine(racer.x, racer.y).off).toBeGreaterThan(off + 5);
  });

  it("tombé de son dos, on repart ; jamais pris dans le ver", () => {
    if (!laid) {
      return;
    }
    for (const s of [150, 310, 900, 1065, 1250, 1640, 1850]) {
      for (const side of [1, -1]) {
        const run = drive([
          besideSpine(s - 40, 0),
          besideSpine(s, side * 40),
          besideSpine(s, side * 150),
        ]);
        expect(run.done, `${s} : ${where(run)}`).toBe(true);
      }
    }
  });

  it("la ligne des caravanes : cinq sauts d'affilée plein gaz ; au pas, on la franchit sans sauter", () => {
    if (!laid) {
      return;
    }
    const run = drive(LINE);
    expect(run.done, where(run)).toBe(true);
    expect(run.events).toEqual(["leap", "leap", "leap", "leap", "line"]);
    const walk = drive(LINE, 0.2, 9000);
    expect(walk.done, where(walk)).toBe(true);
    expect(walk.slow).toBe(0);
    expect(walk.events).toEqual([]);
    // (la ligne du vent, au bord est : deux sauts au moins)
    const [first] = LINES[1].crests;
    const wind = drive([
      [first[0], first[1] + 150],
      [first[0], 13_240],
    ]);
    expect(wind.done, where(wind)).toBe(true);
    expect(wind.flights).toBeGreaterThan(1);
  });

  it("au bout de la ligne, le tremplin du vaisseau écrasé est resté tel quel", () => {
    if (!laid) {
      return;
    }
    const ramp = propsAround(island, 18_152, 14_388, 30).filter(
      (one) => one.type === "launchramp"
    );
    expect(ramp.length).toBe(1);
    expect(island.heightAt(18_152, 14_388)).toBeCloseTo(89.1, 0);
    const run = drive([...LINE, [18_048, 14_373], [18_300, 14_409]]);
    expect(run.done, where(run)).toBe(true);
    expect(run.top).toBeGreaterThan(65);
  });

  it("ses deux pistes se roulent, du caravansérail et du vaisseau écrasé", () => {
    if (!laid) {
      return;
    }
    const trails = island.info.roads.filter((way) =>
      way.some(([x, y]) => Math.hypot(x - CAMP.x, y - CAMP.y) < 160)
    );
    for (const way of trails) {
      // (la part à portée de ce qui est lu)
      const near = way.filter(
        ([x, y]) => Math.hypot(x - WORM.x, y - WORM.y) < 1450
      );
      for (const one of [near, [...near].reverse()]) {
        const run = drive(one, 1.4, 6000);
        expect(run.done, where(run)).toBe(true);
        expect(run.slow).toBe(0);
      }
    }
    const ends = trails.flatMap((way) => [way[0], way.at(-1)!]);
    for (const [x, y] of [
      [16_397, 12_727],
      [19_020, 15_078],
    ]) {
      expect(
        ends.some((end) => Math.hypot(end[0] - x, end[1] - y) < 4),
        `${x}, ${y}`
      ).toBe(true);
    }
  });

  it("le compte des dunes : dans l'ordre, sans en manquer, sans traîner", () => {
    const over = (k: number, airborne = true) => ({
      x: CARAVAN.crests[k][0],
      y: LINE_Y,
      h: SAND + 40,
      airborne,
    });
    const away = { x: 17_000, y: 13_500, h: SAND, airborne: false };
    const run = new DuneRun();
    expect(run.tick(over(0, false))).toBeNull();
    expect(run.tick(over(1))).toBeNull();
    expect([0, 1, 2, 3, 4].map((k) => run.tick(over(k)))).toEqual([
      "leap",
      "leap",
      "leap",
      "leap",
      "line",
    ]);
    // (les lanternes restent un moment, puis s'éteignent sans bruit)
    for (let k = 0; k < CHAIN_TICKS; k++) {
      expect(run.tick(away)).toBeNull();
    }
    expect(run.count).toBe(0);
    // (une crête manquée, puis une trop lente)
    run.tick(over(0));
    expect(run.tick(over(2))).toBe("lost");
    run.tick(over(0));
    const said = Array.from({ length: CHAIN_TICKS }, () => run.tick(away));
    expect(said.filter(Boolean)).toEqual(["lost"]);
    expect(CARAVAN_PRIZE.coins).toBeGreaterThan(0);
    const [x, y] = besideSpine(HEAD.crown, 0);
    expect(onBrow({ x, y, h: SAND + HEAD.tall, airborne: false })).toBe(true);
    expect(onBrow({ x, y, h: SAND, airborne: false })).toBe(false);
  });

  it("le dos : trois tabliers sans bord, partis du sable, jamais trop raides", () => {
    expect(SPINE.length).toBeGreaterThan(200);
    expect(HUMPS.length).toBe(3);
    for (const { id, line, rails, half } of sandwormDecks()) {
      expect(rails, id).toEqual([]);
      expect(half, id).toBeGreaterThan(18);
      for (const end of [line[0], line.at(-1)!]) {
        expect(end[2] - SAND, id).toBeLessThan(1);
      }
      for (let k = 1; k < line.length; k++) {
        const [a, b] = [line[k - 1], line[k]];
        const grade =
          Math.abs(b[2] - a[2]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
        expect(grade, `${id} ${k}`).toBeLessThan(0.55);
      }
    }
    expect(backZ(ARCH.from + ARCH.long / 2)).toBeCloseTo(ARCH.tall, 5);
  });

  it("dessiné : de près et de loin, dans son budget, tout prêt au départ", () => {
    const count = (one: BufferGeometry) =>
      one.getAttribute("position").count / 3;
    const told = [wormModel(), campModel(), wormModel(true)].map(count);
    expect(told[0], told.join(", ")).toBeLessThan(12_500);
    expect(told[1], told.join(", ")).toBeLessThan(9500);
    expect(told[2], told.join(", ")).toBeLessThan(900);
    const [scene, far] = [new Scene(), new Scene()];
    const run = new DuneRun();
    const view = new SandwormView(scene, far, 2200, run);
    // (tout est visible au départ : préparé avec le reste)
    expect(scene.children.every((one) => one.visible)).toBe(true);
    const halos = scene.getObjectByName("dormeur-halos") as InstancedMesh;
    const lamps = CARAVAN.crests.length * 2;
    expect(halos.count).toBe(sandwormLights().length + lamps);
    const size = (mesh: InstancedMesh, k: number) =>
      Math.abs(mesh.instanceMatrix.array[k * 16]);
    const lit = () =>
      Array.from({ length: lamps }, (_, k) =>
        size(halos, halos.count - lamps + k)
      ).filter((one) => one > 1).length;
    const night = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 0;
    view.render(0.016, WORM.x, WORM.y, null, null);
    // (le jour : aucun halo, sauf aux fanions des dunes sautées)
    expect(size(halos, 0)).toBe(0);
    expect(lit()).toBe(0);
    run.count = 2;
    view.render(0.016, WORM.x, WORM.y, null, null);
    expect(lit()).toBe(4);
    HUB_LIGHT.uNight.value = 1;
    view.render(0.016, WORM.x, WORM.y, null, null);
    expect(size(halos, 0)).toBeGreaterThan(5);
    // (la nuit, de très loin : les repères seuls, jamais plus petits qu'à 1,4 % de la distance)
    view.render(0.016, WORM.x + 9000, WORM.y, null, null);
    const beacons = far.getObjectByName(
      "dormeur-reperes-loin"
    ) as InstancedMesh;
    expect(beacons.visible).toBe(true);
    expect(beacons.count).toBe(BEACONS.length);
    for (let k = 0; k < beacons.count; k++) {
      expect(size(beacons, k)).toBeGreaterThan(100);
    }
    expect(scene.children.filter((one) => one.visible)).toEqual([]);
    HUB_LIGHT.uNight.value = 0;
    view.render(0.016, WORM.x + 9000, WORM.y, null, null);
    expect(beacons.visible).toBe(false);
    expect(far.getObjectByName("dormeur-loin")!.visible).toBe(true);
    // (sur son front, ou la ligne faite, la paupière se lève ; puis il se rendort)
    const lid = () =>
      scene.getObjectByName("dormeur")!.children[1].children[1].rotation.y;
    const look = (
      steps: number,
      at: { x: number; y: number; h: number; airborne: boolean } | null
    ) => {
      for (let k = 0; k < steps; k++) {
        view.render(0.05, WORM.x, WORM.y, null, at);
      }
      return lid();
    };
    expect(look(60, null)).toBeGreaterThan(0);
    const [x, y] = besideSpine(HEAD.crown, 0);
    expect(
      look(40, { x, y, h: SAND + HEAD.tall, airborne: false })
    ).toBeLessThan(-1);
    expect(look(120, null)).toBeGreaterThan(0);
    view.wake();
    expect(look(40, null)).toBeLessThan(-1);
    HUB_LIGHT.uNight.value = night;
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
