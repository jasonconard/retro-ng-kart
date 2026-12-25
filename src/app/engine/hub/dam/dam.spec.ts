import { type BufferGeometry, Mesh, Object3D, Scene } from "three";
import type { Driver } from "../../models/driver";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import type { RacerService } from "../../services/racer.service";
import { wayTo } from "../aloft/testing/sky-pilot";
import { nearest } from "../canopy/canopy-layout";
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
import { Dam } from "./dam";
import { CHIEF, damNpcs } from "./dam-folk";
import {
  CREST,
  DAM,
  DAM_PLACE,
  FLUME,
  FOOT,
  GROUND,
  HIGH,
  HUT,
  LARDER,
  LIP,
  LOW,
  PLAN,
  TARGET,
  TOP,
  TRAILS,
  TRESTLE,
  damBlocks,
  damClear,
  damDecks,
  damSolid,
  inDam,
  onMap,
} from "./dam-layout";
import {
  damModels,
  farModels,
  headModel,
  sleeperModel,
  tailModel,
} from "./dam-models";
import { FLUME_PACE, RUN_TIME, SlideRun } from "./dam-run";
import { splashOf, tailLift } from "./dam-view";

type Way = readonly (readonly number[])[];

describe("Le Grand Barrage des castors", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  /** (l'île régénérée : tools/hub/beaver_dam.py ; sinon rien à rouler encore) */
  let laid = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([
      { ...DAM, r: 1100 },
      { x: 6300, y: 8100, r: 700 },
    ]));
    laid =
      Math.abs(island.heightAt(DAM.x - 490, DAM.y + 150) - LOW) < 0.5 &&
      island.waterDepth(DAM.x, DAM.y - 165) > 0;
    new HubProps(island, new Object3D() as Scene, 2600);
  }, 120_000);

  beforeEach(() => {
    ({ service, drivers } = driving(read));
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    service.terrain = terrain;
    service.obstacle = (one, x, y) =>
      kart.into(one, x, y) || damBlocks(one, x, y);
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
    const dam = new Dam();
    const top = 2.6 * racer.difficulty;
    const events: string[] = [];
    let next = 0;
    let slow = 0;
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
      const told = dam.tick(racer, top);
      if (told) {
        events.push(told);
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
      dam,
      events,
      flights,
      fell,
      fast,
      slow,
      stuck,
      high,
      wet,
      ticks,
    };
  };
  const where = (run: { racer: Racer; stuck: string; ticks: number }) =>
    `${(run.racer.x - DAM.x).toFixed(0)}, ${(run.racer.y - DAM.y).toFixed(0)}, ${run.racer.h.toFixed(1)} (${run.stuck}) en ${run.ticks}`;

  const every = (line: Way, n = 2): Way =>
    line.filter((_, k) => k % n === 0 || k === line.length - 1);
  const back = (way: Way): Way => [...way].reverse();
  const at = (x: number, y: number) => onMap(x, y);
  /** D'un bout de la crête à l'autre */
  const across = (): Way => [at(-530, 164), ...every(CREST.line), at(535, 166)];
  /** Par la rampe de l'ouest, la crête, la gouttière, le saut ; on finit loin dans la clairière */
  const slide = (): Way => [
    at(-530, 164),
    ...every(CREST.line.filter(([x]) => x < DAM.x + 118)),
    ...every(FLUME.line.slice(2)),
    [TARGET.x, TARGET.y],
    at(-300, 484),
  ];

  it("la place est libre : ni circuit, ni arène, ni défi, ni autre lieu", () => {
    for (const [dx, dy, r] of [
      [0, 0, 560],
      [0, 420, 330],
      [-700, 430, 120],
      [-1110, 660, 60],
    ]) {
      expect(
        clashes(island, read, {
          x: DAM.x + dx,
          y: DAM.y + dy,
          r,
          own: ["grand-barrage", "terriers"],
        }).filter((one) => one !== "terrier-barrage"),
        `${dx}, ${dy}`
      ).toEqual([]);
    }
    expect(damNpcs().map((npc) => npc.id)).toEqual([CHIEF.id]);
    expect(CHIEF.lines.length).toBe(CHIEF.linesEn.length);
    expect(inDam(DAM_PLACE.x, DAM_PLACE.y, LOW)).toBe(true);
    expect(inDam(DAM.x, DAM.y + 900, LOW)).toBe(false);
  });

  it("la crête d'un bout à l'autre, dans les deux sens, à fond comme au pas", () => {
    if (!laid) {
      return;
    }
    for (const way of [across(), back(across())]) {
      for (const pace of [1, 0.5, 0.2, 0.08]) {
        const run = drive(way, { pace, limit: 40_000 });
        expect(run.done, `${pace} : ${where(run)}`).toBe(true);
        expect(run.slow, `${pace} : ${run.stuck}`).toBe(0);
        expect(run.high, `${pace}`).toBeGreaterThan(TOP - 0.5);
        expect(run.high, `${pace}`).toBeLessThan(TOP + 9);
        expect(run.fell, `${pace}`).toBeLessThan(3);
        expect(run.events).toEqual([]);
      }
    }
  });

  it("la Grande Glissade : à fond on se pose dans la cible à temps ; au pas, rien ne coince", () => {
    if (!laid) {
      return;
    }
    const run = drive(slide(), { limit: 6000 });
    const said = `${where(run)} ${run.events} ${run.dam.run.last}`;
    expect(run.done, said).toBe(true);
    expect(run.events, said).toEqual(["part", "gagne"]);
    // (de la marge, mais il faut y aller)
    expect(run.dam.run.last, said).toBeLessThan(RUN_TIME * 0.85);
    expect(run.fast, "elle entraîne").toBeGreaterThan(1.02);
    expect(run.fast).toBeLessThan(FLUME_PACE + 0.2);
    expect(run.slow, run.stuck).toBe(0);
    for (const pace of [0.5, 0.2, 0.08]) {
      const slow = drive(slide(), { limit: 40_000, pace });
      expect(slow.done, `${pace} : ${where(slow)}`).toBe(true);
      expect(slow.slow, `${pace} : ${slow.stuck}`).toBe(0);
      expect(slow.events, `${pace}`).not.toContain("gagne");
    }
  });

  it("remonter la gouttière depuis son creux, à fond comme au pas", () => {
    if (!laid) {
      return;
    }
    const up = [
      ...every(back(FLUME.line.slice(2, -6))),
      at(120, 14),
      at(20, -8),
    ];
    for (const pace of [1, 0.2]) {
      const run = drive(up, { limit: 20_000, pace });
      expect(run.done, `${pace} : ${where(run)}`).toBe(true);
      // (le virage serré sur la crête : il frôle le garde-corps d'en face, pas plus)
      expect(run.slow, run.stuck).toBeLessThan(20);
    }
  });

  it("on file de travers contre les bords sans tomber ni rester pris", () => {
    if (!laid) {
      return;
    }
    for (const [line, k, wall, end] of [
      [CREST.line, 45, at(0, -90), 60],
      [CREST.line, 45, at(0, 90), 60],
      [FLUME.line, 20, at(420, 190), 45],
      [FLUME.line, 45, at(440, 420), 66],
    ] as const) {
      const run = drive([line[k], wall], { limit: 60 });
      const { x, y, h } = run.racer;
      expect(h, where(run)).toBeGreaterThan(nearest(line, x, y).z - 1);
      // (de là où le garde-corps l'a laissé, il reprend sa route)
      const on = nearest(line, x, y).k;
      const again = drive([[x, y, h], ...line.slice(on + 3, end + 8)], {
        limit: 2000,
      });
      expect(again.done, where(again)).toBe(true);
    }
  });

  it("la hutte se traverse, de l'eau à la berge et retour ; ses murs arrêtent", () => {
    if (!laid) {
      return;
    }
    const through = (n: number): readonly [number, number] => [
      HUT.x + HUT.ux * n,
      HUT.y + HUT.uy * n,
    ];
    const way = [150, 90, 40, 0, -40, -90, -135].map(through);
    for (const line of [way, back(way)]) {
      for (const pace of [1, 0.2, 0.08]) {
        const run = drive(line, { pace, limit: 20_000 });
        expect(run.done, `${pace} : ${where(run)}`).toBe(true);
        expect(run.slow, `${pace} : ${run.stuck}`).toBe(0);
      }
    }
    // (contre le dôme, puis contre le mur de la salle)
    const side = (n: number): readonly [number, number] => [
      HUT.x - HUT.uy * n,
      HUT.y + HUT.ux * n,
    ];
    const out = drive([side(-150), side(0)], { limit: 300 });
    expect(
      Math.hypot(out.racer.x - HUT.x, out.racer.y - HUT.y)
    ).toBeGreaterThan(HUT.r - 3);
    const inside = drive(
      [
        through(20),
        [
          HUT.x + HUT.ux * 20 + HUT.uy * 140,
          HUT.y + HUT.uy * 20 - HUT.ux * 140,
        ],
      ],
      { limit: 300 }
    );
    expect(
      Math.hypot(inside.racer.x - HUT.x, inside.racer.y - HUT.y)
    ).toBeLessThan(HUT.room);
    // La caméra n'en sort pas par le mur
    const kart2 = { x: HUT.x, y: HUT.y, h: HIGH };
    const [cx, cy] = side(90);
    expect(damClear(kart2, cx, cy)).toBeLessThan(0.7);
    const [dx, dy] = through(70);
    expect(damClear(kart2, dx, dy)).toBe(1);
  });

  it("les sentiers : du dojo au barrage, par le gué sous la gouttière, jusqu'à la hutte", () => {
    if (!laid) {
      return;
    }
    for (const [n, trail] of TRAILS.entries()) {
      for (const way of [trail, back(trail)]) {
        for (const pace of n === 0 ? [1] : [1, 0.15]) {
          const run = drive(way, { near: 40, pace, limit: 40_000 });
          expect(run.done, `${n} : ${where(run)}`).toBe(true);
          expect(run.slow, `${n} : ${run.stuck}`).toBe(0);
          expect(run.high, `${n}`).toBeLessThan(HIGH + 14);
          if (n === 1) {
            expect(run.wet, "le gué").toBeGreaterThan(0);
          } else {
            expect(run.wet, `${n}`).toBe(0);
          }
        }
      }
    }
  });

  it("l'eau : on y patauge partout, et on en sort de partout", () => {
    if (!laid) {
      return;
    }
    const pond = GROUND.pond;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + 0.2;
      const spot = (r: number): readonly [number, number] => [
        DAM.x + pond.x + Math.cos(a) * pond.along * r,
        DAM.y + pond.y + Math.sin(a) * pond.across * r,
      ];
      expect(island.wadeAt(...spot(0.5)), `${k}`).toBeGreaterThan(0);
      if (damSolid(...spot(1.3), HIGH) || damSolid(...spot(1.1), HIGH)) {
        continue;
      }
      const run = drive([spot(0.55), spot(1.3)], { pace: 0.3, limit: 3000 });
      expect(run.done, `${k} : ${where(run)}`).toBe(true);
    }
    for (const [x, y] of GROUND.brook.line) {
      // (de l'eau, jamais profonde)
      const [px, py] = at(x, y);
      expect(island.waterDepth(px, py), `${x}, ${y}`).toBeGreaterThan(0);
      expect(island.isWater(px, py), `${x}, ${y}`).toBe(false);
    }
  });

  it("le corps du barrage arrête, le tablier jamais ; les castors et l'arbre sont pleins", () => {
    for (const { line, half } of [CREST, FLUME]) {
      for (const [x, y, z] of line) {
        for (const d of [0, half - 4]) {
          expect(damSolid(x + d * 0.7, y + d * 0.7, z + 0.3), `${x} ${y}`).toBe(
            false
          );
        }
      }
    }
    for (const x of [-150, 0, 60, 200]) {
      const mid = CREST.line.reduce((a, b) =>
        Math.abs(b[0] - DAM.x - x) < Math.abs(a[0] - DAM.x - x) ? b : a
      );
      expect(damSolid(mid[0], mid[1] + 40, LOW)).toBe(true);
      expect(damSolid(mid[0], mid[1] - 34, HIGH)).toBe(true);
      expect(damSolid(mid[0], mid[1] + 70, LOW)).toBe(false);
    }
    // (l'atelier : le billot et son plan bleu, la bille sur son chevalet)
    for (const one of [PLAN, ...TRESTLE]) {
      expect(damSolid(one.x, one.y, LOW)).toBe(true);
      expect(damSolid(one.x, one.y, one.top + 1)).toBe(false);
      for (const trail of TRAILS) {
        expect(nearest(trail, one.x, one.y).away).toBeGreaterThan(26);
      }
    }
  });

  it("les garde-corps : partout où l'on tomberait, sauf au saut et à l'embranchement", () => {
    for (const { id, half, line, rails, lip } of damDecks()) {
      for (let k = 0; k + 1 < line.length; k++) {
        const low = (k < line.length / 2 ? LOW : FOOT) + 3;
        if (line[k][2] < low) {
          continue;
        }
        const run = rails.find(([a, b]) => k >= a && k < b);
        for (const [s, bit] of [
          [1, 1],
          [-1, 2],
        ]) {
          if (run && run[2] & bit) {
            continue;
          }
          const [ax, ay] = line[k];
          const [bx, by] = line[k + 1];
          const long = Math.hypot(bx - ax, by - ay) || 1;
          const x = (ax + bx) / 2 + ((by - ay) / long) * s * (half + 4);
          const y = (ay + by) / 2 - ((bx - ax) / long) * s * (half + 4);
          const held = damDecks().some(
            (other) =>
              other.id !== id &&
              nearest(other.line, x, y).away < other.half + 5 &&
              Math.abs(nearest(other.line, x, y).z - line[k][2]) < 9
          );
          expect(held, `${id} ${k} ${s}`).toBe(true);
        }
      }
      expect(lip).toBe(id === FLUME.id ? "end" : undefined);
    }
  });

  it("l'élan, le saut et la sortie sont dégagés ; rien ne pousse dans les tabliers", () => {
    if (!laid) {
      return;
    }
    const off: string[] = [];
    const hard = /oak|birch|pine|woodland|log|rock|beaverwood|sakura|mushroom/;
    for (const { line, half, id } of [CREST, FLUME]) {
      for (const [x, y] of line) {
        for (const prop of propsAround(island, x, y, half + 8)) {
          if (hard.test(prop.type)) {
            off.push(`${id} ${prop.type} ${prop.x}, ${prop.y}`);
          }
        }
      }
    }
    for (let x = 100; x > -470; x -= 20) {
      for (const prop of propsAround(island, ...at(x, 481), 56)) {
        if (hard.test(prop.type)) {
          off.push(`saut ${prop.type} ${prop.x}, ${prop.y}`);
        }
      }
    }
    expect([...new Set(off)]).toEqual([]);
    // (le terrain ne perce ni la crête ni la gouttière)
    for (const { line } of [CREST, FLUME]) {
      for (const [x, y, z] of line) {
        expect(island.heightAt(x, y), `${x}, ${y}`).toBeLessThan(z + 0.05);
      }
    }
    const nook = NOOKS.find((one) => one.id === "terrier-barrage")!;
    expect(island.heightAt(nook.x, nook.y)).toBeCloseTo(LARDER.base, 0);
  });

  it("la règle de la glissade : à côté, trop tard, ou gagnée", () => {
    const game = new SlideRun();
    const k0 = Math.round(FLUME.line.length * 0.1);
    const start = FLUME.line[k0];
    const kartAt = (
      [x, y, h]: readonly number[],
      airborne = false,
      dy = 1
    ) => ({ x, y, h, prevX: x, prevY: y - dy, airborne });
    const go = () => game.tick(kartAt(start));
    const air = [LIP[0] - 20, LIP[1], LIP[2]];
    const hit = [TARGET.x, TARGET.y, TARGET.z];
    expect(game.tick(kartAt(start, false, -1))).toBeNull();
    expect(go()).toBe("part");
    expect(game.tick(kartAt(air, true))).toBeNull();
    expect(game.tick(kartAt(hit))).toBe("gagne");
    expect(game.shine).toBeGreaterThan(0);
    expect(game.best).toBe(2);
    expect(go()).toBe("part");
    game.tick(kartAt(air, true));
    expect(game.tick(kartAt([TARGET.x + 70, TARGET.y, TARGET.z]))).toBe("rate");
    expect(go()).toBe("part");
    for (let n = 0; n < RUN_TIME; n++) {
      expect(game.tick(kartAt(FLUME.line[20]))).toBeNull();
    }
    game.tick(kartAt(air, true));
    expect(game.tick(kartAt(hit))).toBe("tard");
    // (sorti par le côté : raté ; revenu sur la crête : rien)
    expect(go()).toBe("part");
    expect(game.tick(kartAt([DAM.x - 100, DAM.y + 200, LOW]))).toBe("rate");
    expect(go()).toBe("part");
    expect(game.tick(kartAt(FLUME.line[0]))).toBeNull();
    expect(game.time).toBe(-1);
  });

  it("aucune pièce ne traverse une voie à hauteur de kart", () => {
    const off = new Set<string>();
    for (const [name, make] of Object.entries(damModels)) {
      const g = make();
      const pos = g.getAttribute("position");
      for (let t = 0; t < pos.count; t += 3) {
        const tri = [0, 1, 2].map((e) => [
          DAM.x + pos.getX(t + e),
          DAM.y - pos.getY(t + e),
          pos.getZ(t + e),
        ]);
        for (let e = 0; e < 3; e++) {
          const [p, q] = [tri[e], tri[(e + 1) % 3]];
          const long = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
          const cuts = Math.max(1, Math.ceil(long / 8));
          for (let c = 0; c <= cuts; c++) {
            const [x, y, z] = p.map((v, i) => v + ((q[i] - v) * c) / cuts);
            for (const { id, half, line } of [CREST, FLUME]) {
              const near = nearest(line, x, y);
              if (near.away < half - 2 && z > near.z + 1.5 && z < near.z + 17) {
                off.add(
                  `${name} ${id} ${(x - DAM.x).toFixed(0)}, ${(y - DAM.y).toFixed(0)}, +${(z - near.z).toFixed(0)}`
                );
              }
            }
          }
        }
      }
      g.dispose();
    }
    expect([...off].filter((_, k) => k % 9 === 0)).toEqual([]);
  });

  it("les modèles : de près, de loin, dans leur budget ; la nuit ; la queue et l'eau", () => {
    const tris = (g: BufferGeometry) =>
      (g.index?.count ?? g.getAttribute("position").count) / 3;
    const near = Object.fromEntries(
      Object.entries(damModels).map(([name, make]) => [name, tris(make())])
    );
    const moving = [headModel(), tailModel(), sleeperModel()].map(tris);
    const far = farModels().map(tris);
    const said = JSON.stringify({ near, moving, far });
    const sum = (list: number[]) => list.reduce((a, c) => a + c, 0);
    expect(sum(Object.values(near)) + sum(moving), said).toBeLessThan(34_000);
    expect(sum(far), said).toBeLessThan(1500);
    const [scene, farScene] = [new Scene(), new Scene()];
    const dam = new Dam();
    dam.build(scene, farScene, 2600);
    const shown = (name: string) =>
      (scene.getObjectByName(name) ?? farScene.getObjectByName(name))!.visible;
    const face = new Object3D().quaternion;
    const before = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 0;
    dam.render(0.1, DAM.x + 200, DAM.y, face);
    expect(shown("barrage")).toBe(true);
    expect(shown("barrage-loin")).toBe(false);
    expect(shown("barrage-halos")).toBe(false);
    HUB_LIGHT.uNight.value = 1;
    dam.render(0.1, DAM.x, DAM.y, face);
    expect(shown("barrage-halos")).toBe(true);
    dam.render(0.1, DAM.x + 4000, DAM.y, face);
    expect(shown("barrage-reperes")).toBe(true);
    expect(shown("barrage-loin")).toBe(true);
    let bad = 0;
    scene.traverse((one) => {
      const pos = (one as Mesh).geometry?.getAttribute("position");
      for (let k = 0; pos && k < pos.array.length; k++) {
        bad += Number.isFinite(pos.array[k]) ? 0 : 1;
      }
    });
    expect(bad).toBe(0);
    HUB_LIGHT.uNight.value = before;
    dam.dispose();
    expect(scene.children.length + farScene.children.length).toBe(0);
    // (levée doucement, claquée d'un coup, l'eau juste après)
    const lifts = Array.from({ length: 480 }, (_, k) => tailLift(k / 60));
    expect(Math.max(...lifts)).toBeGreaterThan(1);
    expect(lifts[0]).toBe(0);
    expect(splashOf(0.5)).toBe(0);
    expect(splashOf(1.3)).toBeGreaterThan(0.9);
  });
});
