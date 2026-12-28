import { TestBed } from "@angular/core/testing";
import { Quaternion, Scene } from "three";
import { CUPS } from "../../../menu/catalog";
import { VehicleStoreService } from "../../../menu/vehicle-store.service";
import { CupProgressService } from "../../../menu/cup-progress.service";
import { paintOfCup } from "../../../menu/paints";
import { StyleRewardsService } from "../../../menu/style-rewards.service";
import { MoveAction, RotateDirection } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import { AudioService } from "../../services/audio.service";
import { gridRacer } from "../../race/starting-grid";
import { wayTo } from "../aloft/testing/sky-pilot";
import { CupService } from "../cup/cup.service";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { KartClimb } from "../progression/kart-climb";
import { clashes, driving, readIsland } from "../tiny/island-bench";
import {
  CUP_PLINTHS,
  HONOUR,
  WING,
  inWing,
  keepWingCamera,
  onWing,
  wingBlocks,
  wingSolid,
  wingStand,
} from "./cup-wing";
import {
  MEDALS,
  TROPHIES,
  championModel,
  cupTrophyModel,
  wingFarModel,
  wingHallModel,
  wingShellModel,
} from "./cup-wing-models";
import { CupWingView } from "./cup-wing-view";
import { MUSEUM, museumBlocks, museumSolid } from "./museum-layout";

const tris = (g: ReturnType<typeof wingFarModel>) =>
  (g.index?.count ?? g.getAttribute("position").count) / 3;

describe("l'aile des coupes, sur la vraie île", () => {
  let island: Island;
  let read: (name: string) => unknown;

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ x: WING.x, y: WING.y, r: 900 }]));
  }, 60_000);

  it("la place : libre, sèche, hors de la route, sous son sol", () => {
    const { x, y } = WING;
    expect(clashes(island, read, { x, y, r: 84, own: [MUSEUM.id] })).toEqual(
      []
    );
    for (let a = 0; a < 6.28; a += 0.2) {
      for (let r = 0; r <= WING.terrace; r += 6) {
        const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
        expect(island.isWater(px, py) || island.isRoad(px, py)).toBe(false);
        const under = WING.floor - island.heightAt(px, py);
        expect(under, `${a} ${r}`).toBeGreaterThan(0);
        expect(under, `${a} ${r}`).toBeLessThan(8);
      }
    }
  });

  it("on la traverse en sortant du musée, par le nord et par le sud", () => {
    for (const cc of [Difficulty.cc50, Difficulty.cc200]) {
      for (const side of [-1, 1]) {
        TestBed.resetTestingModule();
        const { service, drivers } = driving(read);
        const terrain = new TunnelTerrain(island);
        terrain.crags = new KartClimb().crags;
        service.terrain = terrain;
        service.obstacle = (one, x, y) =>
          museumBlocks(one, x, y) || wingBlocks(one, x, y);
        const [first, ...rest] = [
          [-120, 0],
          [-62, 0],
          [-28, side * 20],
          [0, side * 31],
          [28, side * 20],
          [62, 0],
          [130, 0],
        ].map(([u, v]) => onWing(u, v));
        const kart = gridRacer(
          [],
          cc,
          drivers[0],
          first,
          wayTo(first, rest[0]),
          {}
        );
        terrain.attend(terrain.heightAt(first.x, first.y));
        service.resetHeight(kart);
        let next = 0;
        let inside = 0;
        for (let k = 0; k < 60 * 30 && next < rest.length; k++) {
          const goal = rest[next];
          if (Math.hypot(goal.x - kart.x, goal.y - kart.y) < 14) {
            next++;
          }
          const off = ((wayTo(kart, goal) - kart.rotation + 540) % 360) - 180;
          service.move(
            kart,
            (Math.abs(off) < 30 && kart.speed < 1.4) || kart.speed < 0.7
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
          terrain.follow(kart.x, kart.y, kart.h, kart.airborne);
          inside += inWing(kart.x, kart.y, kart.h) ? 1 : 0;
        }
        service.terrain = null;
        service.obstacle = null;
        expect(next, `${cc} ${side}`).toBe(rest.length);
        expect(inside).toBeGreaterThan(40);
      }
    }
  });

  it("ses murs ne touchent pas le musée, le passage reste ouvert", () => {
    for (let u = -80; u <= 80; u += 2) {
      for (let v = -80; v <= 80; v += 2) {
        const { x, y } = onWing(u, v);
        expect(wingSolid(x, y, 0) && museumSolid(x, y, 0)).toBe(false);
      }
    }
    for (let u = -110; u < -20; u += 2) {
      const { x, y } = onWing(u, 0);
      expect(wingSolid(x, y) || museumSolid(x, y), `${u}`).toBe(false);
    }
  });

  it("un socle par coupe du catalogue, chacun lu d'où l'on roule", () => {
    expect(CUP_PLINTHS.map((one) => one.cup).sort()).toEqual(
      CUPS.map((cup) => cup.id).sort()
    );
    for (const { cup, a } of CUP_PLINTHS) {
      const { x, y } = onWing(Math.cos(a) * 38, Math.sin(a) * 38);
      expect(wingSolid(x, y)).toBe(false);
      expect(wingStand(x, y)).toBe(cup);
    }
    const { x, y } = onWing(-21, 0);
    expect(wingStand(x, y)).toBe("honneur");
  });

  it("la caméra ne passe pas le mur", () => {
    const kart = { ...onWing(0, 40), h: WING.floor };
    const eye = { x: WING.x, y: -(WING.y + 100), z: WING.floor + 14 };
    keepWingCamera(kart, eye);
    expect(-eye.y - WING.y).toBeLessThan(WING.inner);
  });

  it("la vue : ses triangles, le trophée du bon métal", () => {
    expect(tris(wingShellModel())).toBeLessThan(1400);
    expect(tris(wingHallModel())).toBeLessThan(2400);
    expect(tris(wingFarModel())).toBeLessThan(200);
    for (const cup of TROPHIES) {
      for (const medal of MEDALS) {
        expect(tris(cupTrophyModel(cup, medal)), cup).toBeLessThan(600);
      }
    }
    // (chaque coupe a le sien, dans les limites de son socle)
    expect([...TROPHIES].sort()).toEqual(CUPS.map(({ id }) => id).sort());
    const yacht = cupTrophyModel("prestige", "gold");
    yacht.computeBoundingBox();
    const { min, max } = yacht.boundingBox!;
    expect(min.z).toBeGreaterThanOrEqual(0);
    expect(max.z).toBeLessThan(20);
    expect(Math.max(-min.x, max.x, -min.y, max.y)).toBeLessThan(8.5);
    const [scene, far] = [new Scene(), new Scene()];
    const places: Record<string, number> = {};
    const view = new CupWingView(scene, far, 900, (cup) => places[cup] ?? 0);
    const shown = () => {
      view.render(0.016, WING.x, WING.y, new Quaternion());
      let count = 0;
      scene.traverseVisible(() => count++);
      return count;
    };
    const empty = shown();
    places["wild"] = 5;
    expect(shown()).toBe(empty);
    places["wild"] = 2;
    expect(shown()).toBe(empty + 1);
    places["wild"] = 1;
    expect(shown()).toBe(empty + 1);
    // (les cinq en or : la fusée se pose, dans les limites de sa place)
    for (const { cup } of CUP_PLINTHS) {
      places[cup] = 1;
    }
    expect(shown()).toBe(empty + CUP_PLINTHS.length + 1);
    const rocket = championModel();
    rocket.computeBoundingBox();
    expect(tris(rocket)).toBeLessThan(600);
    expect(rocket.boundingBox!.min.z).toBeGreaterThanOrEqual(0);
    expect(rocket.boundingBox!.max.x).toBeLessThan(HONOUR.r - 3);
    view.dispose();
    expect(scene.children).toEqual([]);
    expect(far.children).toEqual([]);
  });
});

describe("l'or d'une coupe", () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        { provide: AudioService, useValue: { setVolumes: () => undefined } },
      ],
    });
  });

  it("la peinture à la première place seulement, dans n'importe quelle cylindrée", () => {
    const progress = TestBed.inject(CupProgressService);
    const cups = TestBed.inject(CupService);
    const style = TestBed.inject(StyleRewardsService);
    const result = { points: 40, driverId: "moi", at: 1 };
    progress.record("wild", "cc150", { ...result, place: 2 });
    expect(cups.grant("wild")).toBeNull();
    expect(progress.bestPlace("wild")).toBe(2);
    progress.record("wild", "cc50", { ...result, place: 1 });
    expect(progress.bestPlace("wild")).toBe(1);
    expect(cups.grant("wild")).toBe(paintOfCup("wild")!.id);
    expect(cups.grant("wild")).toBeNull();
    expect(style.won()).toEqual(["coupe-sauvage"]);
  });

  it("hubDebug.coupes : tout gagné, puis comme avant, les vrais résultats gardés", () => {
    const progress = TestBed.inject(CupProgressService);
    const style = TestBed.inject(StyleRewardsService);
    progress.record("neon", "cc50", {
      place: 1,
      points: 60,
      driverId: "moi",
      at: 1,
    });
    const before = progress.snapshot();
    const cups = TestBed.inject(CupService);
    style.award("pois");
    cups.debug();
    expect(CUPS.every(({ id }) => progress.bestPlace(id) === 1)).toBe(true);
    // (les cinq peintures des coupes, et la sienne)
    expect(style.won()).toHaveLength(6);
    expect(style.won()).toContain("coupe-prestige");
    cups.debug(3);
    expect(progress.bestPlace("wild")).toBe(3);
    expect(progress.bestPlace("neon")).toBe(1);
    const store = TestBed.inject(VehicleStoreService);
    store.grant("fusee");
    store.grant("kaminari");
    cups.debug("rien");
    expect(store.snapshot()).toEqual(["kaminari"]);
    expect(progress.snapshot()).toEqual(before);
    expect(style.won()).toEqual(["coupe-neon", "pois"]);
  });

  it("une coupe gagnée avant ces récompenses donne sa peinture au chargement", () => {
    TestBed.inject(CupProgressService).record("neon", "cc100", {
      place: 1,
      points: 60,
      driverId: "moi",
      at: 1,
    });
    TestBed.inject(CupService);
    expect(TestBed.inject(StyleRewardsService).has("coupe-neon")).toBe(true);
  });
});
