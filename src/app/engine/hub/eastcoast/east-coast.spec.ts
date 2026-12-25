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
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import blackGround from "./black-ground.json";
import { FISHERS, KEEPER, blackNpcs } from "./black-folk";
import {
  ARCHES,
  BLACK,
  BLACK_PLACE,
  EMBER_CHEST,
  GEYSERS,
  LIGHTHOUSE,
  ORGAN,
  POOLS,
  TRAIL,
  VEINS,
  archFeet,
  blackBlocks,
  blackChestAt,
  inBlack,
} from "./black-layout";
import { rocksModel, shoreModel } from "./black-models";
import cargoGround from "./cargo-ground.json";
import { CAPTAIN, CREW, cargoNpcs } from "./cargo-folk";
import {
  CAMP,
  CARGO,
  CARGO_LEVEL,
  CARGO_PLACE,
  FLOOR_Z,
  HOLD_LINE,
  PARCELS,
  WING,
  cargoBlocks,
  inCargo,
  onMap,
  onPlane,
} from "./cargo-layout";
import {
  campModel,
  farPlaneModel,
  hullModel,
  scatterModel,
  wingsModel,
} from "./cargo-models";
import { CargoRound } from "./cargo-round";
import { EastCoast } from "./east-coast";
import { GEYSER_EVERY } from "./geysers";

type Way = readonly (readonly number[])[];
const uv = (list: Way): Way => list.map(([u, v]) => onMap(u, v));

describe("la côte est", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let kart: KartClimb;
  /** (l'île régénérée : tools/hub/east_coast.py ; sinon rien à rouler encore) */
  let laid = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([
      { ...CARGO, r: 1100 },
      { x: 25_900, y: 8800, r: 900 },
      { x: 27_100, y: 8800, r: 1000 },
      { ...BLACK, r: 2100 },
      { x: 24_800, y: 2800, r: 900 },
    ]));
    laid = island.info.biomes.some((one) => one.id === "blacksand");
    new HubProps(island, new Object3D() as Scene, 2600);
  }, 120_000);

  let coast: EastCoast;
  beforeEach(() => {
    const bench = driving(read);
    ({ service, drivers } = bench);
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    service.terrain = terrain;
    service.obstacle = (one, x, y) =>
      kart.into(one, x, y) || cargoBlocks(one, x, y) || blackBlocks(one, x, y);
    coast = new EastCoast();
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
    terrain.place(racer.x, racer.y, undefined);
    terrain.attend(island.heightAt(racer.x, racer.y));
    service.resetHeight(racer);
    return racer;
  };

  /** Il suit ces points au volant ; `pace` : sa part de gaz (1 : à fond) */
  const drive = (
    points: Way,
    {
      limit = 6000,
      pace = 1,
      near = 24,
    }: { limit?: number; pace?: number; near?: number } = {}
  ) => {
    const spots = points.map(([x, y]) => ({ x, y }));
    const racer = place(points[0], points[1]);
    const round = new CargoRound();
    const flights: { long: number; top: number }[] = [];
    const found: string[] = [];
    let left = { x: 0, y: 0, top: 0 };
    let next = 1;
    let wet = 0;
    let slow = 0;
    let stuck = "";
    let top = 0;
    let ticks = 0;
    for (; ticks < limit && next < spots.length; ticks++) {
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
      }
      const goal = spots[Math.min(next, spots.length - 1)];
      const off = ((wayTo(racer, goal) - racer.rotation + 540) % 360) - 180;
      terrain.attend(racer.h);
      if (pace < 1) {
        // (au pas : le moteur ne pousse que sous cette allure)
        racer.accelerationLevel = Math.min(
          racer.accelerationLevel,
          2.6 * pace * racer.difficulty
        );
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
      const event = service.updateHeight(racer);
      if (event === "takeOff") {
        left = { x: racer.x, y: racer.y, top: racer.h };
      } else if (event === "landing") {
        flights.push({
          long: Math.hypot(racer.x - left.x, racer.y - left.y),
          top: left.top,
        });
      }
      left.top = Math.max(left.top, racer.h);
      top = Math.max(top, racer.h);
      const k = round.tick(racer);
      if (k >= 0) {
        found.push(PARCELS[k].id);
      }
      wet += !racer.airborne && island.isWater(racer.x, racer.y) ? 1 : 0;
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
      flights,
      found,
      wet,
      slow,
      stuck,
      top,
      ticks,
    };
  };
  const where = (run: { racer: Racer; stuck: string }) =>
    `${run.racer.x.toFixed(0)}, ${run.racer.y.toFixed(0)}, ${run.racer.h.toFixed(1)} (${run.stuck})`;

  const HOLD_WAY = uv([
    [170, -18],
    ...HOLD_LINE.filter((_, k) => k % 3 === 0),
    [-380, -62],
  ]);

  it("les places sont libres : ni circuit, ni arène, ni défi, ni autre lieu", () => {
    const own = ["avion-cargo", "cote-noire", "terriers"];
    for (const [x, y, r] of [
      [CARGO.x, CARGO.y, 360],
      [26_300, 10_380, 260],
      [26_300, 4650, 330],
      [26_600, 5210, 200],
      [26_100, 4250, 200],
    ]) {
      expect(
        clashes(island, read, { x, y, r, own }).filter(
          (one) => one !== "terrier-cargo"
        ),
        `${x}, ${y}`
      ).toEqual([]);
    }
    expect([...cargoNpcs(), ...blackNpcs()].map((npc) => npc.id)).toEqual([
      CAPTAIN.id,
      KEEPER.id,
    ]);
    expect(CAPTAIN.lines.length).toBe(CAPTAIN.linesEn.length);
    expect(KEEPER.lines.length).toBe(KEEPER.linesEn.length);
    expect(inCargo(CARGO_PLACE.x, CARGO_PLACE.y, 52)).toBe(true);
    expect(inBlack(BLACK_PLACE.x, BLACK_PLACE.y, 12)).toBe(true);
    expect(inBlack(26_300, 6900, 12)).toBe(false);
  });

  it("on traverse la soute dans les deux sens, à fond comme au pas", () => {
    if (!laid) {
      return;
    }
    for (const way of [HOLD_WAY, [...HOLD_WAY].reverse()]) {
      for (const pace of [1, 0.25, 0.08]) {
        const run = drive(way, { pace, limit: 14_000 });
        expect(run.done, `${pace} : ${where(run)}`).toBe(true);
        expect(run.slow, `${pace} : ${run.stuck}`).toBe(0);
        expect(run.top, `${pace}`).toBeGreaterThan(FLOOR_Z - 0.5);
        expect(run.top, `${pace}`).toBeLessThan(FLOOR_Z + 6);
      }
    }
  });

  it("l'aile couchée lance le kart sur le colis ; au pas, il en tombe sans rester pris", () => {
    if (!laid) {
      return;
    }
    const way = uv([
      [-560, WING.v],
      [WING.from, WING.v],
      [WING.to, WING.v],
      [WING.to + 260, WING.v],
    ]);
    const run = drive(way);
    expect(run.done, where(run)).toBe(true);
    const jump = run.flights.find((one) => one.long > 60);
    expect(jump, JSON.stringify(run.flights)).toBeDefined();
    expect(run.found).toContain("saut");
    for (const pace of [0.3, 0.1, 0.05]) {
      const slow = drive(way, { pace, limit: 20_000 });
      expect(slow.done, `${pace} : ${where(slow)}`).toBe(true);
      expect(slow.slow, `${pace} : ${slow.stuck}`).toBe(0);
    }
    // (et par le côté, sa terre arrête ; sous sa lèvre aussi)
    const under = drive(
      uv([
        [WING.to + 90, WING.v],
        [WING.to - 90, WING.v],
      ]),
      { limit: 500 }
    );
    expect(under.done).toBe(false);
  });

  it("chaque colis se ramasse en roulant ; les six, une fois", () => {
    const round = new CargoRound();
    for (const { x, y, ground, up } of PARCELS) {
      expect(round.tick({ x, y, h: ground + up })).toBeGreaterThanOrEqual(0);
      expect(round.tick({ x, y, h: ground + up })).toBe(-1);
    }
    expect(round.complete).toBe(true);
    if (!laid) {
      return;
    }
    const off: string[] = [];
    for (const { id, x, y, ground, look } of PARCELS.slice(1)) {
      const flat = island.heightAt(x, y);
      if (look === "arbre" && Math.abs(flat - ground) > 1) {
        off.push(`${id} : sol ${flat.toFixed(1)}, prévu ${ground}`);
      }
      // (par un côté au moins, tout droit, sur 70 px)
      const reached = [0, 60, 120, 180, 240, 300].some((deg) => {
        const a = (deg * Math.PI) / 180;
        const [dx, dy] = [Math.cos(a) * 70, Math.sin(a) * 70];
        const free = !propsAround(island, x + dx / 2, y + dy / 2, 14).some(
          ({ type }) => /tree|palm|rock|boulder|log/.test(type)
        );
        const run = drive(
          [
            [x + dx, y + dy],
            [x, y],
          ],
          { limit: 500, near: 8 }
        );
        return free && run.found.includes(id);
      });
      if (!reached) {
        off.push(`${id} hors d'atteinte`);
      }
    }
    expect(off).toEqual([]);
  });

  it("les chemins mènent au réseau, à sec, sans rien en travers", () => {
    if (!laid) {
      return;
    }
    const roads = [
      ["nord", cargoGround.north],
      ["est", cargoGround.east],
      ["noir", TRAIL],
    ] as const;
    for (const [name, line] of roads) {
      const way = line as unknown as Way;
      for (const points of [way, [...way].reverse()]) {
        const run = drive(points, { limit: 9000, near: 40 });
        expect(run.done, `${name} : ${where(run)}`).toBe(true);
        expect(run.wet, name).toBe(0);
        expect(run.slow, `${name} : ${run.stuck}`).toBe(0);
      }
    }
  });

  it("on passe sous les arches ; leurs pieds, les veines, les bassins sont sur le sol", () => {
    if (!laid) {
      return;
    }
    const off: string[] = [];
    const flat = (name: string, x: number, y: number, z: number, m: number) => {
      const apart = island.heightAt(x, y) - z;
      if (Math.abs(apart) > m) {
        off.push(
          `${name} ${x.toFixed(0)}, ${y.toFixed(0)} : ${apart.toFixed(1)}`
        );
      }
    };
    for (const arch of ARCHES) {
      for (const [x, y] of archFeet(arch)) {
        flat("pied", x, y, arch.level, 7);
      }
    }
    for (const vein of VEINS) {
      for (const [x, y, z] of vein) {
        flat("veine", x, y, z, 1.2);
      }
    }
    for (const { x, y, level } of GEYSERS) {
      flat("geyser", x, y, level, 0.6);
    }
    for (const { x, y, z } of FISHERS) {
      flat("pêcheur", x, y, z, 0.8);
    }
    for (const { x, y } of CREW) {
      flat("équipage", x, y, CARGO_LEVEL, 0.5);
    }
    for (const { x, y } of POOLS) {
      if (island.waterDepth(x, y) <= 0) {
        off.push(`bassin à sec ${x}, ${y}`);
      }
    }
    flat("phare", LIGHTHOUSE.x, LIGHTHOUSE.y, LIGHTHOUSE.level, 1);
    expect(off).toEqual([]);
  });

  it("le geyser du sentier pose le kart sur l'Orgue, au coffre", () => {
    if (!laid) {
      return;
    }
    // (à chaque geyser, à toute heure : lancé, puis posé sans rester pris)
    const fly = (k: number, to: readonly number[]) => {
      const one = GEYSERS[k];
      const racer = place([one.x, one.y], to);
      let up = 0;
      let peak = 0;
      const step = (gas: boolean) => {
        racer.prevX = racer.x;
        racer.prevY = racer.y;
        terrain.attend(racer.h);
        service.move(racer, gas ? MoveAction.go_forward : MoveAction.no_move);
        service.rotate(racer, RotateDirection.front);
        terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
        return service.updateHeight(racer);
      };
      for (let t = 0; t < GEYSER_EVERY * 2; t++) {
        const landed = step(racer.airborne) === "landing";
        up += racer.airborne ? 1 : 0;
        peak = Math.max(peak, racer.h);
        if (landed && up > 20) {
          break;
        }
        if (!racer.airborne && coast.geysersThrow(racer)) {
          up = 1;
        }
      }
      return { racer, up, peak };
    };
    const { racer, up, peak } = fly(0, [ORGAN.x, ORGAN.y]);
    expect(up).toBeGreaterThan(20);
    expect(peak).toBeGreaterThan(ORGAN.top + 8);
    expect(
      Math.hypot(racer.x - ORGAN.x, racer.y - ORGAN.y),
      `${racer.x.toFixed(0)}, ${racer.y.toFixed(0)}, ${racer.h.toFixed(1)}`
    ).toBeLessThan(ORGAN.r - 6);
    expect(racer.h).toBeCloseTo(ORGAN.top, 0);
    for (const k of [1, 2]) {
      const other = fly(k, [GEYSERS[k].x, GEYSERS[k].y - 50]);
      expect(other.up, `geyser ${k}`).toBeGreaterThan(20);
    }
    expect(blackChestAt(EMBER_CHEST.x, EMBER_CHEST.y, ORGAN.top)).toBe(
      EMBER_CHEST
    );
    expect(blackChestAt(EMBER_CHEST.x, EMBER_CHEST.y, ORGAN.foot)).toBeNull();
  });

  it("les modèles : du près, du loin, dans leur budget ; les halos la nuit", () => {
    const tris = (g: BufferGeometry) =>
      (g.index?.count ?? g.getAttribute("position").count) / 3;
    const plane = tris(hullModel()) + tris(wingsModel());
    const small = tris(campModel()) + tris(scatterModel());
    const [rocks, shore] = [tris(rocksModel()), tris(shoreModel())];
    const far = [tris(farPlaneModel()), tris(rocksModel(true))];
    const said = JSON.stringify({ plane, small, rocks, shore, far });
    expect(plane, said).toBeLessThan(9000);
    expect(small, said).toBeLessThan(8500);
    expect(rocks, said).toBeLessThan(9000);
    expect(shore, said).toBeLessThan(5000);
    expect(Math.max(...far), said).toBeLessThan(1500);
    const [scene, farScene] = [new Scene(), new Scene()];
    coast.build(scene, farScene, 2600, () => false);
    const shown = (name: string) =>
      (scene.getObjectByName(name) ?? farScene.getObjectByName(name))!.visible;
    const face = new Object3D().quaternion;
    const before = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 0;
    coast.render(0.1, CARGO.x + 200, CARGO.y, face);
    expect(shown("cargo")).toBe(true);
    expect(shown("cargo-loin")).toBe(false);
    expect(shown("cargo-halos")).toBe(false);
    expect(shown("cote-noire")).toBe(false);
    expect(shown("cote-noire-loin")).toBe(true);
    HUB_LIGHT.uNight.value = 1;
    coast.render(0.1, BLACK.x, BLACK.y + 200, face);
    expect(shown("cote-noire-halos")).toBe(true);
    expect(shown("cargo-reperes")).toBe(true);
    let bad = 0;
    scene.traverse((one) => {
      const at = (one as Mesh).geometry?.getAttribute("position");
      for (let k = 0; at && k < at.array.length; k++) {
        bad += Number.isFinite(at.array[k]) ? 0 : 1;
      }
    });
    expect(bad).toBe(0);
    HUB_LIGHT.uNight.value = before;
    coast.dispose();
    expect(scene.children.length + farScene.children.length).toBe(0);
  });

  it("rien de l'avion dans la soute, au bas des rampes, ni sur le sentier noir", () => {
    const [fu, fv] = CAMP.fire;
    for (const [u, v] of [[fu, fv], ...CREW.map(({ x, y }) => onPlane(x, y))]) {
      for (const [a, c] of HOLD_LINE) {
        expect(Math.hypot(u - a, v - c), `${u}, ${v}`).toBeGreaterThan(26);
      }
    }
    if (!laid) {
      return;
    }
    const off: string[] = [];
    for (const [x, y] of [
      ...HOLD_WAY,
      ...uv([
        [-60, WING.v],
        [0, WING.v],
        [60, WING.v],
      ]),
    ]) {
      for (const prop of propsAround(island, x, y, 26)) {
        off.push(`${prop.type} ${prop.x}, ${prop.y}`);
      }
    }
    expect([...new Set(off)]).toEqual([]);
    expect(blackGround.huts.length).toBe(3);
  });
});
