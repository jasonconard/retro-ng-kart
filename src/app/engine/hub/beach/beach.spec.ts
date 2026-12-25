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
import { Beach } from "./beach";
import { VENDOR, beachNpcs } from "./beach-folk";
import {
  BEACH,
  BEACH_PLACE,
  BEACH_WAYS,
  BLADE,
  GROUND,
  HANDLE,
  KEEP,
  LEVEL,
  LIP,
  RAMP,
  RING,
  SHELL,
  TOP,
  TOWEL,
  TOWERS,
  TRAILS,
  WALL,
  beachBlocks,
  beachClear,
  beachDecks,
  beachSolid,
  inBeach,
  onMap,
} from "./beach-layout";
import {
  CAMP_Z,
  ballModel,
  bannerModel,
  beachModels,
  farModels,
} from "./beach-models";
import { ShovelLeap, landed } from "./beach-run";

type Way = readonly (readonly number[])[];

describe("La Plage du Château de sable", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  /** (l'île régénérée : tools/hub/sand_castle.py ; sinon rien à rouler encore) */
  let laid = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([
      { ...BEACH, r: 1100 },
      { x: 16_700, y: 18_100, r: 600 },
      { x: 17_800, y: 18_400, r: 600 },
    ]));
    laid =
      Math.abs(island.heightAt(BEACH.x + 200, BEACH.y - 70) - LEVEL) < 0.5 &&
      island.waterDepth(BEACH.x + 110, BEACH.y + 232) > 0;
    new HubProps(island, new Object3D() as Scene, 2600);
  }, 120_000);

  beforeEach(() => {
    ({ service, drivers } = driving(read));
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    service.terrain = terrain;
    service.obstacle = (one, x, y) =>
      kart.into(one, x, y) || beachBlocks(one, x, y);
  });

  const place = (at: readonly number[], to: readonly number[]) => {
    const [from, goal] = [at, to].map(([x, y]) => ({ x, y }));
    const racer: Racer = gridRacer(
      [],
      ROAM_CLASS,
      drivers[0],
      from,
      wayTo(from, goal),
      {},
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
    }: { limit?: number; pace?: number; near?: number } = {},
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
    const beach = new Beach();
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
          : MoveAction.go_forward,
      );
      service.rotate(
        racer,
        Math.abs(off) < 4
          ? RotateDirection.front
          : off > 0
            ? RotateDirection.left
            : RotateDirection.right,
      );
      terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
      const before = racer.h;
      const event = service.updateHeight(racer);
      flights += event === "takeOff" ? 1 : 0;
      fell = Math.max(fell, before - racer.h);
      const told = beach.tick(racer);
      if (told) {
        events.push(told);
      }
      if (!lost && racer.airborne && before - racer.h > 1.5) {
        lost = `${(racer.x - BEACH.x).toFixed(0)}, ${(racer.y - BEACH.y).toFixed(0)}, ${racer.h.toFixed(0)}`;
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
      beach,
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
    `${(run.racer.x - BEACH.x).toFixed(0)}, ${(run.racer.y - BEACH.y).toFixed(0)}, ${run.racer.h.toFixed(1)} (${run.stuck}) en ${run.ticks}`;

  const every = (line: Way, n = 2): Way =>
    line.filter((_, k) => k % n === 0 || k === line.length - 1);
  const back = (way: Way): Way => [...way].reverse();
  const at = (x: number, y: number) => onMap(x, y);
  const spin = (from: number, to: number, r = 70): Way =>
    Array.from({ length: Math.round(Math.abs(to - from) / 8) + 1 }, (_, k) => {
      const a = ((from + Math.sign(to - from) * k * 8) * Math.PI) / 180;
      return [...at(Math.cos(a) * r, Math.sin(a) * r), TOP];
    });
  /** Du sentier par la rampe jusqu'au chemin de ronde */
  const climb = (): Way => [at(4, -150), ...every(RAMP.line.slice(1, -12), 3)];
  /** Et le tour jusqu'à la pelle, le saut, la course au-delà de la serviette */
  const leap = (): Way => [
    ...climb(),
    ...spin(160, 262),
    ...every(HANDLE.line.slice(4), 4),
    ...every(BLADE.line.slice(2)),
    [TOWEL.x, TOWEL.y],
    at(735, -70),
  ];

  it("la place est libre : ni circuit, ni arène, ni défi, ni autre lieu", () => {
    for (const [dx, dy, r] of [
      [0, 0, 260],
      [330, -20, 380],
      [-300, -60, 200],
      [-560, -760, 60],
      [800, -470, 60],
    ]) {
      expect(
        clashes(island, read, {
          x: BEACH.x + dx,
          y: BEACH.y + dy,
          r,
          own: ["chateau-de-sable", "terriers"],
        }).filter((one) => one !== "terrier-plage"),
        `${dx}, ${dy}`,
      ).toEqual([]);
    }
    expect(beachNpcs().map((npc) => npc.id)).toEqual([VENDOR.id]);
    expect(VENDOR.lines.length).toBe(VENDOR.linesEn.length);
    expect(inBeach(BEACH_PLACE.x, BEACH_PLACE.y, LEVEL)).toBe(true);
    expect(inBeach(BEACH.x, BEACH.y - 900, LEVEL)).toBe(false);
  });

  it("la rampe et le chemin de ronde, dans les deux sens, à fond comme au pas", () => {
    if (!laid) {
      return;
    }
    const up = [...climb(), ...spin(160, 540)];
    for (const [name, way] of [
      ["monte", up],
      ["descend", back(up)],
    ] as const) {
      for (const pace of [1, 0.5, 0.2, 0.08]) {
        const run = drive(way, { pace, limit: 60_000 });
        expect(run.done, `${name} ${pace} : ${where(run)}`).toBe(true);
        expect(run.slow, `${name} ${pace} : ${run.stuck}`).toBeLessThan(3);
        expect(run.high, `${pace}`).toBeGreaterThan(TOP - 0.5);
        expect(run.high, `${pace}`).toBeLessThan(TOP + 9);
        expect(run.fell, `${pace}`).toBeLessThan(3);
        expect(run.wet).toBe(0);
      }
    }
  });

  it("le Saut de la pelle : à la bonne allure, sur le soleil ; au pas, rien ne coince", () => {
    if (!laid) {
      return;
    }
    const told: Record<string, string[]> = {};
    for (const pace of [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.2, 0.08]) {
      const run = drive(leap(), { limit: 60_000, pace });
      const { x, y } = run.racer;
      expect(run.done, `${pace} : ${where(run)}`).toBe(true);
      expect(run.slow, `${pace} : ${run.stuck}`).toBeLessThan(3);
      expect(run.wet, `${pace}`).toBe(0);
      expect(beachSolid(x, y, run.racer.h)).toBe(false);
      told[pace] = run.events;
    }
    const said = JSON.stringify(told);
    for (const events of Object.values(told)) {
      expect(events[0], said).toBe("part");
    }
    expect(told[1].at(-1), said).toMatch(/gagne|serviette/);
    expect(
      Object.values(told).filter((one) => one.includes("gagne")).length,
      said,
    ).toBeGreaterThan(1);
    expect(told[0.2], said).not.toContain("gagne");
  });

  it("la pelle prise depuis le sable, et remontée jusqu'au château", () => {
    if (!laid) {
      return;
    }
    const run = drive(
      [
        at(262, 14),
        at(274, -30),
        at(294, -60),
        at(312, -70),
        ...every(BLADE.line.slice(4)),
        at(600, -70),
      ],
      { limit: 6000, pace: 0.5 },
    );
    expect(run.done, where(run)).toBe(true);
    expect(run.events).toEqual([]);
    for (const pace of [1, 0.2, 0.08]) {
      const up = drive(
        [
          at(286, -70),
          ...every(back(HANDLE.line.slice(0, -2)), 4),
          ...spin(262, 200),
        ],
        { limit: 40_000, pace },
      );
      expect(up.done, `${pace} : ${where(up)}`).toBe(true);
      expect(up.slow, `${pace} : ${up.stuck}`).toBeLessThan(3);
    }
  });

  it("de travers contre les murets, on ne tombe pas, on ne reste pas pris", () => {
    if (!laid) {
      return;
    }
    for (const [line, k, wall] of [
      [RAMP.line, 44, at(0, 260)],
      [RAMP.line, 44, at(0, 0)],
      [RING.line, 2, at(300, 0)],
      [RING.line, 2, at(0, 0)],
      [HANDLE.line, 40, at(120, 60)],
      [HANDLE.line, 40, at(120, -200)],
    ] as const) {
      const run = drive([line[k], wall], { limit: 60 });
      const { x, y, h } = run.racer;
      expect(h, where(run)).toBeGreaterThan(nearest(line, x, y).z - 1);
      const on = nearest(line, x, y).k;
      const again = drive([[x, y, h], ...line.slice(on + 3, on + 14)], {
        limit: 2000,
      });
      expect(again.done, where(again)).toBe(true);
    }
  });

  it("les sentiers et les sillons : secs, sans accroc, à fond comme au pas", () => {
    if (!laid) {
      return;
    }
    const comb = [at(-120, -60), at(-250, -70), at(-430, -66), at(-520, -80)];
    for (const [n, trail] of [...TRAILS, comb].entries()) {
      for (const way of [trail, back(trail)]) {
        for (const pace of [1, 0.12]) {
          const run = drive(way, { near: 40, pace, limit: 60_000 });
          expect(run.done, `${n} : ${where(run)}`).toBe(true);
          expect(run.slow, `${n} : ${run.stuck}`).toBe(0);
          expect(run.wet, `${n}`).toBe(0);
        }
      }
    }
    // (entre les dents du râteau)
    const mid = GROUND.rake.from + GROUND.rake.every * 1.5;
    const run = drive([at(mid, -60), at(mid, 60), at(mid, 110)], { pace: 0.6 });
    expect(run.done, where(run)).toBe(true);
    expect(run.slow, run.stuck).toBe(0);
  });

  it("les bords de mer descendent en douceur : pas de marche, pas de surprise", () => {
    if (!laid) {
      return;
    }
    let steep = 0;
    let spot = "";
    for (let x = -520; x < 770; x += 16) {
      for (let y = -300; y < 420; y += 16) {
        const [px, py] = at(x, y);
        if (island.isWater(px, py) || island.isWater(px, py + 16)) {
          continue;
        }
        const drop = Math.abs(
          island.heightAt(px, py) - island.heightAt(px, py + 16),
        );
        if (drop > steep) {
          steep = drop;
          spot = `${x}, ${y}`;
        }
      }
    }
    expect(steep, spot).toBeLessThan(5.6);
    // (la mer reste loin de la course de la pelle)
    for (let x = 200; x < 760; x += 20) {
      for (const y of [-160, -70, 20]) {
        expect(island.waterDepth(...at(x, y)), `${x}, ${y}`).toBe(0);
      }
    }
  });

  it("le château arrête, ses voies jamais ; la caméra n'y entre pas", () => {
    for (const { line, half } of BEACH_WAYS) {
      for (let k = 1; k + 1 < line.length; k++) {
        const [x, y, z] = line[k];
        for (const s of [0, half - 4, 4 - half]) {
          const dx = line[k + 1][0] - line[k - 1][0];
          const dy = line[k + 1][1] - line[k - 1][1];
          const long = Math.hypot(dx, dy);
          expect(
            beachSolid(x + (dy / long) * s, y - (dx / long) * s, z + 0.3),
            `${x - BEACH.x} ${y - BEACH.y} ${s}`,
          ).toBe(false);
        }
      }
    }
    expect(beachSolid(BEACH.x, BEACH.y, TOP + 20)).toBe(true);
    expect(beachSolid(BEACH.x + WALL - 6, BEACH.y, LEVEL)).toBe(true);
    expect(beachSolid(BEACH.x + 70, BEACH.y, TOP)).toBe(false);
    expect(
      beachClear(
        { x: BEACH.x + 70, y: BEACH.y, h: TOP },
        BEACH.x - 40,
        BEACH.y,
      ),
    ).toBeLessThan(0.5);
    for (const { x, y, r } of TOWERS) {
      for (const { line, half } of BEACH_WAYS) {
        const { away, z } = nearest(line, x, y);
        expect(away - half - r - 3, `${x - BEACH.x} ${z}`).toBeGreaterThan(-1);
      }
    }
  });

  it("les murets : partout où l'on tomberait, sauf au saut et aux embranchements", () => {
    for (const { id, half, line, rails, lip } of beachDecks()) {
      for (let k = 0; k + 1 < line.length; k++) {
        if (line[k][2] < LEVEL + 3) {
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
          const held = beachDecks().some(
            (other) =>
              other.id !== id &&
              nearest(other.line, x, y).away < other.half + 5 &&
              Math.abs(nearest(other.line, x, y).z - line[k][2]) < 6,
          );
          expect(held, `${id} ${k} ${s}`).toBe(true);
        }
      }
      expect(lip).toBe(id === BLADE.id ? "end" : undefined);
    }
  });

  it("l'élan, le saut et la sortie sont dégagés ; le sable ne perce aucune voie", () => {
    if (!laid) {
      return;
    }
    const off: string[] = [];
    const hard = /palm|rock|boulder|cactus|deadtree|bush|beachprop|roadlight/;
    for (const { line, half, id } of BEACH_WAYS) {
      for (const [x, y, z] of line) {
        expect(island.heightAt(x, y), `${id} ${x}, ${y}`).toBeLessThan(
          z + 0.05,
        );
        for (const prop of propsAround(island, x, y, half + 8)) {
          if (hard.test(prop.type)) {
            off.push(`${id} ${prop.type} ${prop.x}, ${prop.y}`);
          }
        }
      }
    }
    for (let x = 210; x < 750; x += 20) {
      for (const prop of propsAround(island, ...at(x, -70), 58)) {
        if (hard.test(prop.type)) {
          off.push(`saut ${prop.type} ${prop.x}, ${prop.y}`);
        }
      }
      expect(beachSolid(...at(Math.max(x, 382), -70), LEVEL), `${x}`).toBe(
        false,
      );
    }
    expect([...new Set(off)]).toEqual([]);
    const nook = NOOKS.find((one) => one.id === "terrier-plage")!;
    expect(nook.base).toBe(SHELL.base);
    for (const v of [0, 30, 60]) {
      expect(island.heightAt(nook.x, nook.y + v), `${v}`).toBeCloseTo(LEVEL, 0);
    }
    // (les vacanciers posés sur leur sable)
    for (const [n, [x, y]] of GROUND.camps.entries()) {
      const z = island.heightAt(...at(x, y));
      expect(Math.abs(z - CAMP_Z[n]), `${n} : ${z.toFixed(1)}`).toBeLessThan(
        0.7,
      );
      expect(island.waterDepth(...at(x, y)), `${n}`).toBe(0);
    }
  });

  it("la règle du saut : court, long, à côté, sur la serviette, sur le soleil", () => {
    const game = new ShovelLeap();
    const go = (x: number, y: number) => {
      const high = HANDLE.line[37];
      const top = [
        BEACH.x + 112,
        TOWEL.y,
        nearest(HANDLE.line, BEACH.x + 112, TOWEL.y).z,
      ];
      expect(high[2]).toBeGreaterThan(LEVEL);
      const first = game.tick({
        x: top[0],
        y: top[1],
        h: top[2],
        airborne: false,
      });
      expect(first).toBe("part");
      const [lx, ly, lh] = LIP;
      expect(game.tick({ x: lx - 1, y: ly, h: lh, airborne: true })).toBeNull();
      expect(
        game.tick({ x: lx + 30, y: ly, h: lh, airborne: true }),
      ).toBeNull();
      return game.tick({ x, y, h: LEVEL, airborne: false });
    };
    expect(go(TOWEL.x, TOWEL.y)).toBe("gagne");
    expect(game.shine).toBeGreaterThan(0);
    expect(go(TOWEL.x + 60, TOWEL.y)).toBe("serviette");
    expect(go(TOWEL.x - 110, TOWEL.y)).toBe("court");
    expect(go(TOWEL.x + 110, TOWEL.y)).toBe("loin");
    expect(go(TOWEL.x, TOWEL.y + 70)).toBe("rate");
    expect(landed(TOWEL.x + 31, TOWEL.y)).toBe("gagne");
    // (pris depuis le sable : rien)
    const [bx, by, bh] = BLADE.line[5];
    expect(game.tick({ x: bx, y: by, h: bh, airborne: false })).toBeNull();
    expect(game.stage).toBe(0);
  });

  it("aucune pièce ne traverse une voie à hauteur de kart", () => {
    const off = new Set<string>();
    for (const [name, make] of Object.entries(beachModels)) {
      const g = make();
      const pos = g.getAttribute("position");
      for (let t = 0; t < pos.count; t += 3) {
        const tri = [0, 1, 2].map((e) => [
          BEACH.x + pos.getX(t + e),
          BEACH.y - pos.getY(t + e),
          pos.getZ(t + e),
        ]);
        for (let e = 0; e < 3; e++) {
          const [p, q] = [tri[e], tri[(e + 1) % 3]];
          const long = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
          const cuts = Math.max(1, Math.ceil(long / 8));
          for (let c = 0; c <= cuts; c++) {
            const [x, y, z] = p.map((v, i) => v + ((q[i] - v) * c) / cuts);
            for (const { id, half, line } of BEACH_WAYS) {
              const near = nearest(line, x, y);
              if (near.away < half - 2 && z > near.z + 1.5 && z < near.z + 17) {
                off.add(
                  `${name} ${id} ${(x - BEACH.x).toFixed(0)}, ${(y - BEACH.y).toFixed(0)}, +${(z - near.z).toFixed(0)}`,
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

  it("les modèles : de près, de loin, dans leur budget ; la nuit", () => {
    const tris = (g: BufferGeometry) =>
      (g.index?.count ?? g.getAttribute("position").count) / 3;
    const near = Object.fromEntries(
      Object.entries(beachModels).map(([name, make]) => [name, tris(make())]),
    );
    const moving = [bannerModel(), ballModel()].map(tris);
    const far = farModels().map(tris);
    const said = JSON.stringify({ near, moving, far });
    const sum = (list: number[]) => list.reduce((a, c) => a + c, 0);
    expect(sum(Object.values(near)) + sum(moving), said).toBeLessThan(26_000);
    expect(sum(far), said).toBeLessThan(1500);
    const [scene, farScene] = [new Scene(), new Scene()];
    const beach = new Beach();
    beach.build(scene, farScene, 2600);
    const shown = (name: string) =>
      (scene.getObjectByName(name) ?? farScene.getObjectByName(name))!.visible;
    const face = new Object3D().quaternion;
    const before = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 0;
    beach.render(0.1, BEACH.x + 200, BEACH.y, face);
    expect(shown("plage")).toBe(true);
    expect(shown("plage-loin")).toBe(false);
    expect(shown("plage-halos")).toBe(false);
    HUB_LIGHT.uNight.value = 1;
    beach.render(0.1, BEACH.x, BEACH.y, face);
    expect(shown("plage-halos")).toBe(true);
    beach.render(0.1, BEACH.x + 4000, BEACH.y, face);
    expect(shown("plage-reperes")).toBe(true);
    expect(shown("plage-loin")).toBe(true);
    let bad = 0;
    scene.traverse((one) => {
      const pos = (one as Mesh).geometry?.getAttribute("position");
      for (let k = 0; pos && k < pos.array.length; k++) {
        bad += Number.isFinite(pos.array[k]) ? 0 : 1;
      }
    });
    expect(bad).toBe(0);
    HUB_LIGHT.uNight.value = before;
    beach.dispose();
    expect(scene.children.length + farScene.children.length).toBe(0);
    expect(KEEP.top).toBeGreaterThan(TOP);
  });
});
