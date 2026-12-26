import { TestBed } from "@angular/core/testing";
import { type Mesh, Object3D, Quaternion, Scene } from "three";
import { MoveAction, RotateDirection } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { DriverService } from "../../services/driver.service";
import { SkyPilot, wayTo } from "../aloft/testing/sky-pilot";
import { CARNET_REGIONS } from "../carnet/carnet-catalog";
import { grottoBlocks, inGrotto } from "../grotto/grotto-layout";
import { HubProps } from "../hub-props";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { FROST_TABLES } from "../progression/frost-runs";
import { KartClimb } from "../progression/kart-climb";
import { Nooks } from "../progression/nooks";
import { KartObsidian } from "../progression/kart-obsidian";
import { SpectralLantern } from "../progression/spectral";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import {
  HIDEOUT_STARTS,
  HubTreasures,
  treasureNpcs,
  treasureSpot,
} from "./hub-treasures";
import { PETAL_WAY, PILLARS, TREASURE_WALLS } from "./hideouts";
import { SKETCHES } from "./sketches";
import { TreasureHunt } from "./treasure-hunt";
import { treasureModel } from "./treasure-models";
import { TREASURES, treasureOf } from "./treasures";
import { TreasuresView } from "./treasures-view";

const tris = (g: ReturnType<typeof treasureModel>) =>
  (g.index?.count ?? g.getAttribute("position").count) / 3;

describe("les trésors légendaires", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let bench: ReturnType<typeof driving>;
  let terrain: TunnelTerrain;
  let climb: KartClimb;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([
      ...TREASURES.map(({ x, y }) => ({ x, y, r: 900 })),
      ...TREASURES.map(({ clue: { x, y } }) => ({ x, y, r: 300 })),
    ]));
    // (la vraie hauteur des arbres : on plane au-dessus)
    new HubProps(island, new Object3D() as Scene, 2600);
  }, 60_000);

  beforeEach(() => {
    bench = driving(read);
    terrain = new TunnelTerrain(island);
    climb = new KartClimb();
    terrain.crags = climb.crags;
    bench.service.terrain = terrain;
    bench.service.obstacle = (one, x, y) => climb.into(one, x, y);
  });
  afterEach(() => {
    bench.service.terrain = null;
    bench.service.obstacle = null;
    bench.service.ride = null;
  });

  it("un par zone du carnet, chacun son nom, son indice, son point d'essai", () => {
    expect(TREASURES.map((one) => one.id).sort()).toEqual(
      CARNET_REGIONS.map((one) => one.id).sort()
    );
    expect(new Set(TREASURES.map((one) => one.name)).size).toBe(13);
    expect(new Set(TREASURES.map((one) => one.nameEn)).size).toBe(13);
    expect(Object.keys(HIDEOUT_STARTS).sort()).toEqual(
      TREASURES.map((one) => one.id).sort()
    );
    // (huit capacités, aucune plus de deux fois)
    const needs = TREASURES.map((one) => one.needs);
    expect(new Set(needs).size).toBe(8);
    for (const need of needs) {
      expect(needs.filter((one) => one === need).length).toBeLessThan(3);
    }
    expect(treasureNpcs()).toHaveLength(3);
    for (const { id, clue } of TREASURES) {
      expect(!!SKETCHES[id], id).toBe(
        clue.kind === "affiche" || clue.kind === "carte"
      );
    }
  });

  it("les indices : posés au sol, hors de l'eau, d'une route et d'un décor", () => {
    const wrong: string[] = [];
    for (const { id, clue } of TREASURES) {
      const { x, y, z } = clue;
      const h = island.heightAt(x, y);
      if (Math.abs(h - z) > 2.5) {
        wrong.push(`${id} : à ${z}, le sol à ${h.toFixed(1)}`);
      }
      if (island.isWater(x, y) || island.isRoad(x, y)) {
        wrong.push(`${id} : dans l'eau ou sur la route`);
      }
      const at = treasureSpot(id, "indice")!;
      if (island.isWater(at.x, at.y)) {
        wrong.push(`${id} : on le lit dans l'eau`);
      }
      const props = propsAround(island, x, y, 9);
      if (props.length > 0) {
        wrong.push(`${id} : ${props.map((one) => one.type).join(", ")}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("les cachettes : jamais dans un circuit, une arène, un défi ni sous un toit", () => {
    const wrong: string[] = [];
    for (const { id, x, y, needs } of TREASURES) {
      // (les terriers, la grotte, la lave : dans leur lieu ; la paroi et la table : à elles)
      for (const what of clashes(island, read, { x, y, r: 40, own: [] })) {
        if (
          (needs === "rapetisser" && /cachette|carnet/.test(what)) ||
          (needs === "grimpeur" && what === "paroi") ||
          (needs === "plongee" && /grotte|paroi/.test(what))
        ) {
          continue;
        }
        wrong.push(`${id} : ${what}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("les pitons, les pierres, la table : bien plus hauts que ce qui les entoure", () => {
    for (const one of [
      ...PILLARS.map(({ x, y, r, top }) => ({ x, y, r, top })),
      ...FROST_TABLES.slice(1),
    ]) {
      for (let a = 0; a < 6.28; a += 0.2) {
        for (let r = one.r + 4; r < one.r + 60; r += 8) {
          const h = island.heightAt(
            one.x + Math.cos(a) * r,
            one.y + Math.sin(a) * r
          );
          expect(one.top - h, `${one.x} ${a} ${r}`).toBeGreaterThan(30);
        }
      }
    }
    for (const { x, y, base } of TREASURE_WALLS) {
      const a = Math.PI;
      expect(
        Math.abs(
          island.heightAt(x + Math.sin(a) * 24, y + Math.cos(a) * 24) - base
        )
      ).toBeLessThan(6);
    }
  });

  it("chacun posé sur son sol, le kart à portée de main", () => {
    for (const { id, x, y, z, needs } of TREASURES) {
      switch (needs) {
        case "rapetisser": {
          const nooks = new Nooks();
          expect(nooks.near(x, y), id).toBeTruthy();

          break;
        }
        case "plongee": {
          expect(inGrotto(x, y, z)).toBe(true);
          expect(grottoBlocks({ x, y: y + 400, h: z }, x, y)).toBe(false);

          break;
        }
        case "amphibie": {
          expect(island.isWater(x, y), id).toBe(true);

          break;
        }
        case "obsidienne": {
          expect(Math.abs(island.groundHeight(x, y) - z), id).toBeLessThan(3);

          break;
        }
        default: {
          terrain.attend(z);
          expect(Math.abs(terrain.heightAt(x, y) - z), id).toBeLessThan(2);
        }
      }
    }
  });

  describe("planer", () => {
    const FROM: Record<string, { x: number; y: number; way: number }> = {
      gres: { x: 24_120, y: 20_020, way: 0 },
      montagne: { x: 17_790, y: 5650, way: 0 },
    };
    const fly = (id: string, may: boolean, cc: Difficulty, error = 0) => {
      const { x, y, r, top } = PILLARS.find((one) => one.id === id)!;
      const pilot = new SkyPilot(
        bench.service,
        TestBed.inject(DriverService),
        terrain,
        bench.drivers[0],
        []
      );
      pilot.may = may;
      pilot.difficulty = cc;
      pilot.error = error;
      const from = FROM[id];
      pilot.put(from.x, from.y, island.heightAt(from.x, from.y), from.way);
      // (à fond jusqu'au bord ; en l'air, la voile ; il pique au-dessus)
      for (let k = 0; k < 60 * 20; k++) {
        const { racer } = pilot;
        const away = Math.hypot(racer.x - x, racer.y - y);
        const over = racer.h - top;
        if (!racer.airborne && k > 20 && away < r && Math.abs(over) < 6) {
          return true;
        }
        if (!racer.airborne && racer.h < top - 20) {
          return false;
        }
        pilot.step({
          way: wayTo(racer, { x, y }),
          gas: !racer.airborne || racer.glideVz === null,
          held: racer.airborne && !(away < r - 10 && over < 25),
          // (il pique dès qu'il se voit arriver trop haut)
          dive: over > 12 + Math.max(0, away - r) * 0.35,
        });
      }
      return false;
    };
    for (const id of Object.keys(FROM)) {
      it(`${id} : posé sur le piton avec la voile, même maladroit ; jamais en sautant`, () => {
        const got: string[] = [];
        const want: string[] = [];
        for (const cc of [
          Difficulty.cc50,
          Difficulty.cc100,
          Difficulty.cc200,
        ]) {
          for (const error of [-6, 0, 6]) {
            got.push(`${cc} ${error} ${fly(id, true, cc, error)}`);
            want.push(`${cc} ${error} true`);
          }
          got.push(`${cc} sans ${fly(id, false, cc)}`);
          want.push(`${cc} sans false`);
        }
        expect(got).toEqual(want);
      });
    }
  });

  it("l'escalier de pétales : il mène au rocher à la lanterne, pas sans", () => {
    const run = (may: boolean) => {
      const { service, drivers } = bench;
      const { line } = PETAL_WAY;
      const [sx, sy] = [6400, 7412];
      const way = wayTo({ x: sx, y: sy }, { x: line[0][0], y: line[0][1] });
      const kart = gridRacer(
        [],
        Difficulty.cc200,
        drivers[0],
        { x: sx, y: sy },
        way,
        {}
      );
      terrain.attend(terrain.heightAt(sx, sy));
      service.resetHeight(kart);
      const lantern = new SpectralLantern();
      const hunt = new TreasureHunt(() => false);
      const { x, y } = treasureOf("sakura")!;
      let next = 0;
      for (let k = 0; k < 60 * 25; k++) {
        lantern.tick(kart, 1, may);
        terrain.ghosts = lantern.lit ? lantern : null;
        if (hunt.tick(kart, lantern.lit)?.kind === "found") {
          return true;
        }
        const goal = next < line.length ? line[next] : [x, y];
        if (
          next < line.length &&
          Math.hypot(goal[0] - kart.x, goal[1] - kart.y) < 26
        ) {
          next++;
        }
        const off =
          ((wayTo(kart, { x: goal[0], y: goal[1] }) - kart.rotation + 540) %
            360) -
          180;
        service.move(
          kart,
          kart.speed < 1.2 ? MoveAction.go_forward : MoveAction.no_move
        );
        service.rotate(
          kart,
          off > 4
            ? RotateDirection.left
            : off < -4
              ? RotateDirection.right
              : RotateDirection.front
        );
        service.updateHeight(kart);
        terrain.follow(kart.x, kart.y, kart.h, kart.airborne);
      }
      return false;
    };
    expect(run(true)).toBe(true);
    expect(run(false)).toBe(false);
  });

  it("le bras de lave sans bornes : au cœur avec les roues, jamais sans", () => {
    const run = (may: boolean, from: { x: number; y: number }) => {
      const { service, drivers } = bench;
      const goal = treasureOf("volcan")!;
      const kart = gridRacer(
        [],
        Difficulty.cc200,
        drivers[0],
        from,
        wayTo(from, goal),
        {}
      );
      terrain.attend(terrain.heightAt(from.x, from.y));
      service.resetHeight(kart);
      const wheels = new KartObsidian();
      const hunt = new TreasureHunt(() => false);
      for (let k = 0; k < 60 * 20; k++) {
        wheels.tick(kart, terrain, may);
        if (hunt.tick(kart, false)?.kind === "found") {
          return true;
        }
        if (!kart.airborne && terrain.isWater(kart.x, kart.y)) {
          return false;
        }
        const off = ((wayTo(kart, goal) - kart.rotation + 540) % 360) - 180;
        service.move(
          kart,
          kart.speed < 1.6 ? MoveAction.go_forward : MoveAction.no_move
        );
        service.rotate(
          kart,
          off > 4
            ? RotateDirection.left
            : off < -4
              ? RotateDirection.right
              : RotateDirection.front
        );
        service.updateHeight(kart);
        terrain.follow(kart.x, kart.y, kart.h, kart.airborne);
      }
      return false;
    };
    // (la terre ferme la plus proche, de chaque côté)
    const { x, y } = treasureOf("volcan")!;
    const banks: { x: number; y: number }[] = [];
    for (let a = 0; a < 16; a++) {
      const [c, s] = [Math.cos((a * Math.PI) / 8), Math.sin((a * Math.PI) / 8)];
      for (let r = 24; r < 260; r += 8) {
        const [px, py] = [x + c * r, y + s * r];
        if (!island.isWater(px, py)) {
          banks.push({ x: px + c * 30, y: py + s * 30 });
          break;
        }
      }
    }
    expect(banks.length).toBeGreaterThan(4);
    expect(banks.some((one) => run(true, one))).toBe(true);
    expect(banks.filter((one) => run(false, one))).toEqual([]);
  });

  it("les lampions : dans le temps en flottant, même en 50cc ; sur l'eau", () => {
    for (const id of ["campagne", "cote"] as const) {
      const one = treasureOf(id)!;
      const lights = one.lights!;
      for (const [x, y] of lights.at) {
        expect(island.isWater(x, y), id).toBe(true);
      }
      const { service, drivers } = bench;
      const [ax, ay] = lights.at[0];
      const start = { x: ax + (ax - one.x) * 0.5, y: ay + (ay - one.y) * 0.5 };
      const kart = gridRacer(
        [],
        Difficulty.cc50,
        drivers[0],
        start,
        wayTo(start, one),
        {}
      );
      kart.floats = true;
      terrain.attend(one.z);
      service.resetHeight(kart);
      const hunt = new TreasureHunt(() => false);
      const told: string[] = [];
      let goal = 0;
      for (let k = 0; k < 60 * 60 && told.at(-1) !== "found"; k++) {
        const event = hunt.tick(kart, false);
        if (event) {
          told.push(event.kind);
          goal += event.kind === "light" || event.kind === "open" ? 1 : 0;
        }
        const [gx, gy] = goal < 3 ? lights.at[goal] : [one.x, one.y];
        const off =
          ((wayTo(kart, { x: gx, y: gy }) - kart.rotation + 540) % 360) - 180;
        service.move(
          kart,
          Math.abs(off) < 50 || kart.speed < 0.8
            ? MoveAction.go_forward
            : MoveAction.no_move
        );
        service.rotate(
          kart,
          off > 4
            ? RotateDirection.left
            : off < -4
              ? RotateDirection.right
              : RotateDirection.front
        );
        service.updateHeight(kart);
      }
      expect(
        told.filter((kind) => kind !== "near"),
        id
      ).toEqual(["light", "light", "open", "found"]);
    }
  });

  it("les lucioles : une vraie clairière, plate, sans arbre ni eau sur les quatre", () => {
    const { x, y, z, lights } = treasureOf("sud")!;
    for (const [lx, ly] of [...lights!.at, [x, y]]) {
      expect(island.isWater(lx, ly)).toBe(false);
      expect(Math.abs(island.heightAt(lx, ly) - z)).toBeLessThan(6);
    }
  });

  it("la vue : le compte des triangles, les lampions, l'objet pris qui s'en va", () => {
    for (const { id } of TREASURES) {
      expect(tris(treasureModel(id)), id).toBeLessThan(1000);
    }
    const [scene, far] = [new Scene(), new Scene()];
    const found = new Set<string>();
    const has = (id: string) => found.has(id);
    const hunt = new TreasureHunt(has);
    const view = new TreasuresView(scene, far, 900, hunt);
    const { x, y } = treasureOf("cote")!;
    const show = (lit = false) =>
      view.render(0.016, x, y, new Quaternion(), lit);
    show();
    const spot = scene.getObjectByName("tresor-cote")!;
    expect(spot.visible).toBe(true);
    expect(spot.children[1].visible).toBe(true);
    expect(scene.getObjectByName("tresor-gres")!.visible).toBe(false);
    found.add("cote");
    show();
    expect(spot.children[1].visible).toBe(false);
    // (loin de tout : seuls les pitons de loin)
    view.render(0.016, 0, 0, new Quaternion(), true);
    expect(
      scene.children.filter((one) => one.visible && (one as Mesh).isMesh)
    ).toEqual([]);
    expect(far.children.every((one) => one.visible)).toBe(true);
    // (le bocal : la nuit, à la lanterne)
    const jar = treasureOf("sud")!;
    view.render(0.016, jar.x, jar.y, new Quaternion(), false);
    expect(scene.getObjectByName("tresor-sud")!.visible).toBe(false);
    view.render(0.016, jar.x, jar.y, new Quaternion(), true);
    expect(scene.getObjectByName("tresor-sud")!.visible).toBe(true);
    view.dispose();
    expect(scene.children).toEqual([]);
    expect(far.children).toEqual([]);
  });

  it("les points d'essai du musée existent", () => {
    expect(Object.keys(HubTreasures.spots())).toEqual([
      "entree",
      "salle",
      "sortie",
      "coupes",
    ]);
  });
});
