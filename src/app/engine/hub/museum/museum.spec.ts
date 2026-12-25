import { TestBed } from "@angular/core/testing";
import { Quaternion, Scene } from "three";
import { MoveAction, RotateDirection } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { wayTo } from "../aloft/testing/sky-pilot";
import { TunnelTerrain } from "../hub-tunnels";
import { Interiors, Plan } from "../interiors/interior-plan";
import type { Island } from "../island";
import { KartClimb } from "../progression/kart-climb";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import {
  MUSEUM,
  PLINTHS,
  inMuseum,
  keepMuseumCamera,
  museumBlocks,
  museumSolid,
  onMuseum,
  plinthNear,
} from "./museum-layout";
import { farModel, hallModel, shellModel } from "./museum-models";
import { MuseumView } from "./museum-view";

const tris = (g: ReturnType<typeof farModel>) =>
  (g.index?.count ?? g.getAttribute("position").count) / 3;

describe("le Musée des Trésors, sur la vraie île", () => {
  let island: Island;
  let read: (name: string) => unknown;

  beforeAll(async () => {
    ({ island, read } = await readIsland([
      { x: MUSEUM.x, y: MUSEUM.y, r: 900 },
    ]));
  }, 60_000);

  it("la place : libre, sèche, hors de la route, presque plate", () => {
    const { x, y } = MUSEUM;
    expect(clashes(island, read, { x, y, r: 125, own: [MUSEUM.id] })).toEqual(
      []
    );
    for (let a = 0; a < 6.28; a += 0.2) {
      for (let r = 0; r < 125; r += 8) {
        const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
        expect(island.isWater(px, py) || island.isRoad(px, py)).toBe(false);
        const under = MUSEUM.floor - island.heightAt(px, py);
        expect(under, `${a} ${r}`).toBeLessThan(6);
        if (r < MUSEUM.terrace) {
          expect(under, `${a} ${r}`).toBeGreaterThan(0);
        }
      }
    }
    expect(propsAround(island, x, y, 40).length).toBeLessThan(40);
  });

  /** Le vrai kart suit ces points ; où il finit */
  const drive = (
    points: readonly (readonly [number, number])[],
    cc: Difficulty
  ) => {
    TestBed.resetTestingModule();
    const { service, drivers } = driving(read);
    const terrain = new TunnelTerrain(island);
    terrain.crags = new KartClimb().crags;
    service.terrain = terrain;
    service.obstacle = (one, x, y) => museumBlocks(one, x, y);
    const [first, ...rest] = points.map(([u, v]) => onMuseum(u, v));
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
    for (let k = 0; k < 60 * 40 && next < rest.length; k++) {
      const goal = rest[next];
      if (Math.hypot(goal.x - kart.x, goal.y - kart.y) < 16) {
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
      inside += inMuseum(kart.x, kart.y, kart.h) ? 1 : 0;
    }
    service.terrain = null;
    service.obstacle = null;
    return { done: next === rest.length, inside };
  };

  it("on entre, on fait le tour des socles et on ressort, en roulant", () => {
    const tour = (side: number): [number, number][] => [
      [-190, 0],
      [-98, 0],
      [-46, side * 14],
      [-32, side * 36],
      [0, side * 48],
      [32, side * 36],
      [46, side * 14],
      [98, 0],
      [190, 0],
    ];
    for (const cc of [Difficulty.cc50, Difficulty.cc200]) {
      for (const side of [-1, 1]) {
        const { done, inside } = drive(tour(side), cc);
        expect(done, `${cc} ${side}`).toBe(true);
        expect(inside).toBeGreaterThan(60);
      }
    }
  });

  it("le mur arrête, et on ne reste jamais coincé dedans", () => {
    const wall = onMuseum(0, -95);
    const out = { ...onMuseum(0, -110), h: MUSEUM.floor };
    expect(museumBlocks(out as never, wall.x, wall.y)).toBe(true);
    expect(
      museumBlocks({ ...wall, h: MUSEUM.floor } as never, wall.x, wall.y - 2)
    ).toBe(false);
  });

  it("chaque socle se lit d'un endroit où l'on roule", () => {
    PLINTHS.forEach(({ a }, k) => {
      const { x, y } = onMuseum(Math.cos(a) * 58, Math.sin(a) * 58);
      expect(museumSolid(x, y)).toBe(false);
      expect(plinthNear(x, y)).toBe(k);
    });
  });

  it("la caméra ne sort pas par le mur, ni par la voûte", () => {
    const kart = { ...onMuseum(0, 50), h: MUSEUM.floor };
    const eye = { x: MUSEUM.x, y: -(MUSEUM.y + 130), z: MUSEUM.floor + 60 };
    keepMuseumCamera(kart, eye);
    expect(Math.hypot(eye.x - MUSEUM.x, -eye.y - MUSEUM.y)).toBeLessThan(
      MUSEUM.inner
    );
    expect(eye.z).toBeLessThan(MUSEUM.floor + MUSEUM.dome);
    const far = { x: MUSEUM.x + 900, y: -MUSEUM.y, z: 140 };
    keepMuseumCamera({ x: MUSEUM.x + 940, y: MUSEUM.y, h: 80 }, far);
    expect(far).toEqual({ x: MUSEUM.x + 900, y: -MUSEUM.y, z: 140 });
  });

  it("le plan de la minimap : le sol, les socles, les deux portes", () => {
    const plan = new Interiors({
      tunnels: [],
      halls: [],
      ground: { isRoad: () => false, solidAt: () => false },
      volumes: [],
    }).at(MUSEUM.x + 40, MUSEUM.y, MUSEUM.floor)!;
    expect(plan.marks).toHaveLength(2);
    expect(plan.at(MUSEUM.x + 40, MUSEUM.y)).toBe(Plan.floor);
    const { x, y } = onMuseum(PLINTHS[3].u, PLINTHS[3].v);
    expect(plan.at(x, y)).toBe(Plan.thing);
  });

  it("la vue : ses triangles, la salle de près seulement, les socles qui se remplissent", () => {
    expect(tris(shellModel())).toBeLessThan(3200);
    expect(tris(hallModel())).toBeLessThan(3000);
    expect(tris(farModel())).toBeLessThan(400);
    const [scene, far] = [new Scene(), new Scene()];
    const found = new Set<string>();
    const view = new MuseumView(
      scene,
      far,
      900,
      (id) => found.has(id),
      () => found.size === 13
    );
    const shown = () => {
      view.render(0.016, MUSEUM.x, MUSEUM.y, new Quaternion());
      let count = 0;
      scene.traverseVisible(() => count++);
      return count;
    };
    const empty = shown();
    found.add("gres");
    expect(shown()).toBe(empty + 1);
    view.render(0.016, MUSEUM.x + 700, MUSEUM.y, new Quaternion());
    let away = 0;
    scene.traverseVisible(() => away++);
    expect(away).toBeLessThan(empty - 13);
    view.dispose();
  });
});
