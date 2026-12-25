import { type BufferGeometry, Mesh, Object3D, Scene } from "three";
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
import { NOOKS } from "../progression/nooks";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { Frogs } from "./frogs";
import { USHER, frogsNpcs } from "./frogs-folk";
import {
  BRIDGE,
  CASE,
  DRUMS,
  FROGS_PLACE,
  FROGS_WAYS,
  GROUND,
  KIOSK,
  LEVEL,
  MAESTRO,
  PIT,
  PLAYERS,
  TRAILS,
  XYLOPHONE,
  barUnder,
  frogsBlocks,
  frogsClear,
  frogsSolid,
  inFrogs,
  onMap,
} from "./frogs-layout";
import {
  batonModel,
  drumModel,
  farModels,
  flowerModel,
  frogsModels,
  playerModel,
  toneModel,
} from "./frogs-models";
import { DrumRound } from "./frogs-round";

type Way = readonly (readonly number[])[];

describe("Le Grand Orchestre des Grenouilles", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  /** (l'île régénérée : tools/hub/frog_orchestra.py ; sinon rien à rouler encore) */
  let laid = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([
      { ...PIT, r: 1100 },
      { x: 13_050, y: 15_900, r: 700 },
    ]));
    laid =
      Math.abs(island.heightAt(PIT.x + 300, PIT.y + 60) - LEVEL) < 0.5 &&
      island.waterDepth(PIT.x, PIT.y + 90) > 0;
    new HubProps(island, new Object3D() as Scene, 2600);
  }, 120_000);

  beforeEach(() => {
    ({ service, drivers } = driving(read));
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    service.terrain = terrain;
    service.obstacle = (one, x, y) =>
      kart.into(one, x, y) || frogsBlocks(one, x, y);
  });

  const place = (at: readonly number[], to: readonly number[]) => {
    const [from, goal] = [at, to].map(([x, y]) => ({ x, y }));
    const racer: Racer = gridRacer(
      [],
      ROAM_CLASS,
      drivers[0],
      from,
      wayTo(from, goal),
      {}
    );
    racer.accelerationLevel = 0;
    const h = at[2] ?? island.heightAt(racer.x, racer.y);
    terrain.place(racer.x, racer.y, at[2]);
    terrain.attend(h);
    service.resetHeight(racer);
    return racer;
  };

  /** Il suit ces points au volant ; `pace` : sa part de gaz (1 : à fond) */
  const drive = (
    points: Way,
    {
      limit = 9000,
      pace = 1,
      near = 26,
    }: { limit?: number; pace?: number; near?: number } = {}
  ) => {
    // (un point tous les 6 px : il vise toujours un peu plus loin sur sa route)
    const spots = points.slice(1).flatMap(([x, y], k) => {
      const [ax, ay] = points[k];
      const cuts = Math.max(1, Math.round(Math.hypot(x - ax, y - ay) / 6));
      return Array.from({ length: cuts }, (_, i) => ({
        x: ax + ((x - ax) * (i + 1)) / cuts,
        y: ay + ((y - ay) * (i + 1)) / cuts,
      }));
    });
    const racer = place(points[0], points[1]);
    const frogs = new Frogs();
    const top = 2.6 * racer.difficulty;
    const events: string[] = [];
    let next = 0;
    let slow = 0;
    let lost = "";
    let stuck = "";
    let high = 0;
    let flights = 0;
    let fell = 0;
    let fast = 0;
    let wet = 0;
    let ticks = 0;
    for (; ticks < limit && next < spots.length; ticks++) {
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      for (let k = next; k < Math.min(spots.length, next + 6); k++) {
        if (Math.hypot(spots[k].x - racer.x, spots[k].y - racer.y) < near) {
          next = k + 1;
        }
      }
      const goal = spots[Math.min(next + 1, spots.length - 1)];
      const off = ((wayTo(racer, goal) - racer.rotation + 540) % 360) - 180;
      terrain.attend(racer.h);
      if (pace < 1) {
        racer.accelerationLevel = Math.min(racer.accelerationLevel, top * pace);
      }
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
      const before = racer.h;
      const event = service.updateHeight(racer);
      flights += event === "takeOff" ? 1 : 0;
      fell = Math.max(fell, before - racer.h);
      const told = frogs.tick(racer, top * 0.6);
      racer.x += told.dx;
      racer.y += told.dy;
      if (told.event) {
        events.push(told.event);
      }
      if (!lost && racer.airborne && before - racer.h > 1.5) {
        lost = `${(racer.x - PIT.x).toFixed(0)}, ${(racer.y - PIT.y).toFixed(0)}, ${racer.h.toFixed(0)}`;
      }
      high = Math.max(high, racer.h);
      fast = Math.max(fast, racer.accelerationLevel / top);
      wet +=
        !racer.airborne && terrain.waterDepth(racer.x, racer.y) > 0 ? 1 : 0;
      if (
        ticks > 60 &&
        Math.hypot(racer.x - racer.prevX, racer.y - racer.prevY) < 0.02
      ) {
        slow++;
        stuck ||= `${racer.x.toFixed(0)}, ${racer.y.toFixed(0)}, ${racer.h.toFixed(1)}`;
      }
    }
    return {
      racer,
      done: next === spots.length,
      frogs,
      events,
      flights,
      fell,
      fast,
      slow,
      stuck: `${stuck} ; tombé ${lost}`,
      high,
      wet,
      ticks,
    };
  };
  const where = (run: { racer: Racer; stuck: string; ticks: number }) =>
    `${(run.racer.x - PIT.x).toFixed(0)}, ${(run.racer.y - PIT.y).toFixed(0)}, ${run.racer.h.toFixed(1)} (${run.stuck}) en ${run.ticks}`;

  const every = (line: Way, n = 2): Way =>
    line.filter((_, k) => k % n === 0 || k === line.length - 1);
  const back = (way: Way): Way => [...way].reverse();
  const at = (x: number, y: number) => onMap(x, y);
  const drums = (): Way => DRUMS.map(({ x, y }) => [x, y]);
  /** Le xylophone, les cinq tambours, la rive */
  const concert = (): Way => [
    ...every(XYLOPHONE.line, 3),
    ...drums(),
    at(250, 90),
    at(300, 138),
  ];

  it("la place est libre : ni circuit, ni arène, ni défi, ni autre lieu", () => {
    for (const [dx, dy, r] of [
      [0, 0, 330],
      [-330, -40, 150],
      [330, 0, 120],
      [120, 720, 60],
      [300, 1240, 60],
    ]) {
      expect(
        clashes(island, read, {
          x: PIT.x + dx,
          y: PIT.y + dy,
          r,
          own: ["orchestre-grenouilles", "terriers"],
        }).filter((one) => one !== "terrier-orchestre"),
        `${dx}, ${dy}`
      ).toEqual([]);
    }
    expect(frogsNpcs().map((npc) => npc.id)).toEqual([USHER.id]);
    expect(USHER.lines.length).toBe(USHER.linesEn.length);
    expect(inFrogs(FROGS_PLACE.x, FROGS_PLACE.y, LEVEL)).toBe(true);
    expect(inFrogs(PIT.x, PIT.y - 900, LEVEL)).toBe(false);
  });

  it("le xylophone et la passerelle, dans les deux sens, à fond comme au pas", () => {
    if (!laid) {
      return;
    }
    const [bx, by] = at(-40, 172);
    for (const [name, way] of [
      ["xylophone", every(XYLOPHONE.line, 2)],
      ["passerelle", [[bx, by], ...every(BRIDGE.line, 2), at(-37, 372)]],
    ] as const) {
      for (const go of [way, back(way)]) {
        for (const pace of [1, 0.5, 0.2, 0.08]) {
          const run = drive(go, { pace, limit: 60_000 });
          expect(run.done, `${name} ${pace} : ${where(run)}`).toBe(true);
          expect(run.slow, `${name} ${pace} : ${run.stuck}`).toBeLessThan(3);
          expect(run.wet, `${name} ${pace}`).toBe(0);
          expect(run.high).toBeLessThan(LEVEL + 16);
        }
      }
    }
  });

  it("les cinq tambours d'un trait, dans les deux sens, à toutes les allures", () => {
    if (!laid) {
      return;
    }
    const other: Way = [
      at(300, 138),
      at(250, 90),
      ...back(drums()),
      at(-250, 100),
      at(-290, 140),
    ];
    for (const way of [concert(), other]) {
      for (const pace of [1, 0.7, 0.4, 0.2, 0.08]) {
        const run = drive(way, { pace, limit: 60_000 });
        const said = `${pace} : ${run.events.join(" ")} ; ${where(run)}`;
        expect(run.events.slice(0, 5), said).toEqual([
          "touche",
          "touche",
          "touche",
          "touche",
          "gagne",
        ]);
        expect(run.done, said).toBe(true);
        const { x, y, h } = run.racer;
        expect(frogsSolid(x, y, h), said).toBe(false);
      }
    }
  });

  it("à fond, la sortie des tambours retombe sur la vase, loin du grand lac", () => {
    if (!laid) {
      return;
    }
    const run = drive([...concert(), at(345, 180), at(430, 262)]);
    expect(run.done, where(run)).toBe(true);
    for (let t = 0; t <= 1; t += 0.05) {
      const [x, y] = at(250 + 190 * t, 90 + 182 * t);
      expect(island.waterDepth(x, y), `${t}`).toBe(0);
    }
  });

  it("la fosse et la mare se traversent en pataugeant, jamais profondes", () => {
    if (!laid) {
      return;
    }
    for (const { x, y, along, across } of GROUND.pools) {
      for (let a = 0; a < 6.3; a += 0.2) {
        for (const r of [0, 0.3, 0.6, 0.9]) {
          const [px, py] = at(
            x + Math.cos(a) * along * r,
            y + Math.sin(a) * across * r
          );
          expect(island.waterDepth(px, py), `${px}, ${py}`).toBeLessThan(1.01);
        }
      }
    }
    for (const pace of [1, 0.12]) {
      const run = drive(
        [at(-190, 92), at(-60, 106), at(90, 104), at(210, 70)],
        {
          pace,
          limit: 60_000,
        }
      );
      expect(run.done, where(run)).toBe(true);
      expect(run.slow, run.stuck).toBeLessThan(3);
      expect(run.wet).toBeGreaterThan(10);
    }
  });

  it("les bords du xylophone et de la passerelle se montent et se descendent", () => {
    if (!laid) {
      return;
    }
    for (const [from, to] of [
      [at(-330, 20), at(-500, 0)],
      [at(-500, 0), at(-330, 20)],
      [at(-120, 236), at(40, 250)],
      [at(40, 250), at(-120, 236)],
    ]) {
      for (const pace of [1, 0.12]) {
        const run = drive([from, to], { pace, limit: 30_000 });
        expect(run.done, `${from} ${pace} : ${where(run)}`).toBe(true);
        expect(run.slow, run.stuck).toBeLessThan(3);
      }
    }
  });

  it("les sentiers : secs, sans accroc, à fond comme au pas", () => {
    if (!laid) {
      return;
    }
    for (const [n, trail] of TRAILS.entries()) {
      for (const way of [trail, back(trail)]) {
        for (const pace of [1, 0.12]) {
          const run = drive(way, { near: 40, pace, limit: 60_000 });
          expect(run.done, `${n} : ${where(run)}`).toBe(true);
          expect(run.slow, `${n} : ${run.stuck}`).toBe(0);
          expect(run.wet, `${n}`).toBe(0);
        }
      }
    }
  });

  it("tout est posé sur son sol, l'élan, les tambours et la sortie sont dégagés", () => {
    if (!laid) {
      return;
    }
    for (const [x, y, z] of [
      ...PLAYERS.map((one) => [one.x, one.y, one.z]),
      [KIOSK.x, KIOSK.y, LEVEL],
      [USHER.x, USHER.y, LEVEL],
      ...[0, 30, 60].map((v) => [CASE.x, CASE.y + v, LEVEL]),
      ...[...GROUND.willows, ...GROUND.lamps, ...GROUND.benches].map(
        ([dx, dy]) => [...at(dx, dy), LEVEL]
      ),
    ]) {
      expect(Math.abs(island.heightAt(x, y) - z), `${x}, ${y}`).toBeLessThan(
        1.7
      );
    }
    for (const { line } of FROGS_WAYS) {
      for (const [x, y, z] of line) {
        expect(island.heightAt(x, y), `${x}, ${y}`).toBeLessThan(z + 0.05);
        expect(frogsSolid(x, y, z + 0.3), `${x}, ${y}`).toBe(false);
      }
    }
    const off: string[] = [];
    const hard = /tree|rock|boulder|log|deadwood|bush|roadlight|oak|birch/;
    const run = [
      at(-250, 100),
      ...drums(),
      at(250, 90),
      at(345, 180),
      at(440, 272),
    ];
    for (let k = 0; k + 1 < run.length; k++) {
      for (let t = 0; t < 1; t += 0.1) {
        const [x, y] = [0, 1].map(
          (n) => run[k][n] + (run[k + 1][n] - run[k][n]) * t
        );
        expect(frogsSolid(x, y, LEVEL), `${x}, ${y}`).toBe(false);
        for (const prop of propsAround(island, x, y, 40)) {
          if (hard.test(prop.type)) {
            off.push(`${prop.type} ${prop.x}, ${prop.y}`);
          }
        }
      }
    }
    expect([...new Set(off)]).toEqual([]);
    expect(NOOKS.find((one) => one.id === "terrier-orchestre")!.base).toBe(
      LEVEL
    );
  });

  it("le chef et les musiciens arrêtent ; la caméra n'y entre pas", () => {
    expect(frogsSolid(MAESTRO.x, MAESTRO.y, LEVEL)).toBe(true);
    expect(frogsSolid(PIT.x, PIT.y - 160, LEVEL)).toBe(false);
    expect(
      frogsClear({ x: PIT.x, y: PIT.y - 60, h: LEVEL }, PIT.x, PIT.y + 40)
    ).toBeLessThan(0.5);
    // (la bouche du terrier reste ouverte)
    for (const v of [-10, 0, 6, 14]) {
      expect(frogsSolid(CASE.x, CASE.y + v, LEVEL), `${v}`).toBe(false);
    }
    expect(frogsSolid(CASE.x, CASE.y + 30, LEVEL)).toBe(true);
    expect(barUnder({ x: PIT.x, y: PIT.y, h: LEVEL })).toBe(-1);
    const [x, y, h] = XYLOPHONE.line[20];
    expect(Math.abs(barUnder({ x, y, h }) - 20)).toBeLessThan(2);
  });

  it("la règle : toucher le sol entre deux tambours remet à zéro", () => {
    const round = new DrumRound();
    const on = (k: number) => ({
      ...DRUMS[k],
      h: 18,
      airborne: false,
      rotation: 0,
    });
    const flown = { ...on(0), airborne: true };
    const [mx, my] = at(-130, -30);
    const mud = { x: mx, y: my, h: 18, airborne: false, rotation: 0 };
    expect(round.tick(on(0)).event).toBe("touche");
    round.tick(flown);
    expect(round.tick(on(1)).event).toBe("touche");
    expect(round.count).toBe(2);
    const said = [1, 2, 3, 4, 5].map(() => round.tick(mud).event);
    expect(said.filter(Boolean)).toEqual(["rate"]);
    expect(round.count).toBe(0);
    for (const k of [2, 3, 2, 1, 0]) {
      expect(round.tick(on(k)).event).toBe("touche");
      round.tick(flown);
    }
    expect(round.tick(on(4)).event).toBe("gagne");
    expect(round.shine).toBeGreaterThan(0);
    expect(round.tick(on(3)).event).toBe("touche");
    // (vers le tambour d'après : guidé ; en lui tournant le dos : non)
    expect(new DrumRound().tick({ ...on(0), rotation: 135 }).aimed).toBe(true);
    expect(new DrumRound().tick({ ...on(0), rotation: 270 }).aimed).toBe(false);
  });

  it("les modèles : de près, de loin, dans leur budget ; la nuit", () => {
    const tris = (g: BufferGeometry) =>
      (g.index?.count ?? g.getAttribute("position").count) / 3;
    const near = Object.fromEntries(
      Object.entries(frogsModels).map(([name, make]) => [name, tris(make())])
    );
    const players = PLAYERS.map((one) => tris(playerModel(one.what)));
    const moving = [
      tris(batonModel()),
      tris(toneModel()),
      tris(drumModel()) * 5,
      tris(flowerModel()) * 5,
    ];
    const far = farModels().map(tris);
    const said = JSON.stringify({ near, players, moving, far });
    const sum = (list: number[]) => list.reduce((a, c) => a + c, 0);
    expect(
      sum(Object.values(near)) + sum(players) + sum(moving),
      said
    ).toBeLessThan(26_000);
    expect(sum(far), said).toBeLessThan(3200);
    const [scene, farScene] = [new Scene(), new Scene()];
    const frogs = new Frogs();
    frogs.build(scene, farScene, 2600);
    const shown = (name: string) =>
      (scene.getObjectByName(name) ?? farScene.getObjectByName(name))!.visible;
    const face = new Object3D().quaternion;
    const before = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 0;
    frogs.render(0.1, PIT.x + 200, PIT.y, face);
    expect(shown("grenouilles")).toBe(true);
    expect(shown("grenouilles-loin")).toBe(false);
    expect(shown("grenouilles-halos")).toBe(false);
    HUB_LIGHT.uNight.value = 1;
    frogs.render(0.1, PIT.x, PIT.y, face);
    expect(shown("grenouilles-halos")).toBe(true);
    frogs.render(0.1, PIT.x + 4000, PIT.y, face);
    expect(shown("grenouilles-reperes")).toBe(true);
    expect(shown("grenouilles-loin")).toBe(true);
    let bad = 0;
    scene.traverse((one) => {
      const pos = (one as Mesh).geometry?.getAttribute("position");
      for (let k = 0; pos && k < pos.array.length; k++) {
        bad += Number.isFinite(pos.array[k]) ? 0 : 1;
      }
    });
    expect(bad).toBe(0);
    HUB_LIGHT.uNight.value = before;
    frogs.dispose();
    expect(scene.children.length + farScene.children.length).toBe(0);
  });
});
