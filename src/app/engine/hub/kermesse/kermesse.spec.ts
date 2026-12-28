import { type BufferGeometry, Mesh, Object3D, Scene } from "three";
import { HUB_LIGHT } from "../hub-light";
import type { Island } from "../island";
import { cragAt } from "../progression/climber";
import {
  PRELUDE_COURSES,
  PRELUDE_PLACES,
} from "../prelude/prelude-courses.data";
import { CROSSES, FAIR_CHALLENGES, START_LANE } from "../prelude/fair-catalog";
import { STROKES } from "./kermesse-parts";
import { STAND_ARENAS } from "../prelude/fair-stands";
import { propsAround, readIsland } from "../tiny/island-bench";
import { KERMESSE_CROWD, kermesseNpcs } from "./kermesse-folk";
import { WAYS } from "./kermesse-ground.data";
import {
  BAYS,
  COLISEUM,
  FLOOR,
  FOLK,
  GARAGE,
  HUTS,
  KERMESSE,
  KERMESSE_SPOTS,
  POND,
  POSTS,
  SIGNS,
  STALLS,
  STALL_SCALE,
  STAND_DEEP,
  STEP,
  TYRE,
  WHEEL,
  kermesseCrags,
  kermesseSolid,
  offWays,
} from "./kermesse-layout";
import { Kermesse } from "./kermesse";
import { drawTurn } from "./kermesse-view";

const tris = (g: BufferGeometry) =>
  (g.index?.count ?? g.getAttribute("position").count) / 3;

describe("la kermesse du prélude", () => {
  let island: Island;
  beforeAll(async () => {
    ({ island } = await readIsland([{ ...KERMESSE, r: 1700 }]));
  });

  const crags = kermesseCrags();
  const solid = (x: number, y: number) =>
    kermesseSolid(x, y, FLOOR) ||
    crags.some((crag) => cragAt(crag, x, y) > FLOOR + 4);

  it("les voies restent libres : rien sur les allées ni sur les pistes", () => {
    const hits: string[] = [];
    for (const [n, { half, line }] of WAYS.entries()) {
      for (let k = 1; k < line.length; k++) {
        const [[ax, ay], [bx, by]] = [line[k - 1], line[k]];
        const long = Math.hypot(bx - ax, by - ay) || 1;
        for (const off of [-0.8, -0.4, 0, 0.4, 0.8]) {
          const x = bx - ((by - ay) / long) * off * half;
          const y = by + ((bx - ax) / long) * off * half;
          if (solid(x, y)) {
            hits.push(`${n}:${Math.round(x)},${Math.round(y)}`);
          }
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it("les leçons, le stand de tir et l'arène restent libres", () => {
    const { drift, jump } = PRELUDE_COURSES;
    const free = [
      drift!.start,
      ...drift!.gates,
      jump!.start,
      { x: jump!.ramp.a[0], y: jump!.ramp.a[1] },
      { x: jump!.ramp.b[0], y: jump!.ramp.b[1] },
      ...jump!.targets,
      PRELUDE_PLACES.spawn,
      ...Object.values(KERMESSE_SPOTS),
    ];
    for (const { x, y } of free) {
      expect(solid(x, y), `${x},${y}`).toBe(false);
    }
    for (const arena of [...STAND_ARENAS, PRELUDE_PLACES.guardian]) {
      for (const one of POSTS) {
        expect(
          Math.hypot(one.x - arena.x, one.y - arena.y) - one.r,
          `${one.x},${one.y}`
        ).toBeGreaterThan(arena.radius);
      }
    }
  });

  it("les dix pancartes, près de leur départ, sans gêner personne", () => {
    expect(SIGNS.length).toBe(10);
    for (const { id, x, y, text } of SIGNS) {
      const { start } = FAIR_CHALLENGES.find((one) => one.id === id)!;
      const d = Math.hypot(x - start!.x, y - start!.y);
      expect(d, id).toBeGreaterThan(30);
      expect(d, id).toBeLessThan(96);
      expect(offWays(x, y), id).toBeGreaterThan(5);
      // (chaque lettre a son tracé)
      expect([...text].filter((c) => !STROKES[c])).toEqual([]);
      expect(island.heightAt(x, y), id).toBeCloseTo(FLOOR, 0);
    }
    for (const { start } of FAIR_CHALLENGES) {
      expect(solid(start!.x, start!.y)).toBe(false);
    }
    for (const [x, y] of CROSSES) {
      expect(solid(x, y)).toBe(false);
      expect(island.heightAt(x, y)).toBeCloseTo(FLOOR, 0);
    }
    // (la piste des Feux : large comme deux karts, plate)
    for (let k = -10; k <= START_LANE.length; k += 5) {
      for (const off of [-14, 0, 14]) {
        const [x, y] = [START_LANE.x + k, START_LANE.y + off];
        expect(solid(x, y), `${x}, ${y}`).toBe(false);
        expect(island.heightAt(x, y)).toBeCloseTo(FLOOR, 0);
      }
    }
  });

  it("les arènes des stands : plates et vides, un kart y entre", () => {
    for (const { id, x, y, radius } of STAND_ARENAS) {
      for (let r = 0; r <= radius; r += 25) {
        for (let k = 0; k < 16; k++) {
          const a = (k / 8) * Math.PI;
          const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
          expect(solid(px, py), `${id} ${px} ${py}`).toBe(false);
          expect(
            Math.abs(island.heightAt(px, py) - FLOOR),
            `${id} ${px} ${py}`
          ).toBeLessThan(2);
        }
      }
      expect(propsAround(island, x, y, radius)).toEqual([]);
      for (let r = radius; r < radius + 40; r += 5) {
        expect(solid(x, y + r), `${id} entrée ${x} ${y + r}`).toBe(false);
      }
    }
  });

  it("tout est posé sur le fond plat, hors de l'eau", () => {
    const bad: string[] = [];
    for (const { x, y } of [
      ...POSTS,
      ...STALLS,
      GARAGE,
      ...kermesseNpcs(),
      ...KERMESSE_CROWD.filter((one) => one.z === FLOOR),
    ]) {
      const h = island.heightAt(x, y);
      if (Math.abs(h - FLOOR) > 2.5) {
        bad.push(`${Math.round(x)},${Math.round(y)} : ${h}`);
      }
    }
    expect(bad).toEqual([]);
    expect(island.heightAt(POND.x, POND.y)).toBe(POND.level);
  });

  it("les cabanes tiennent à la paroi, leur terrasse dans le vide", () => {
    const bad: string[] = [];
    for (const [k, { x, y, z, way }] of HUTS.entries()) {
      const at = (u: number) =>
        island.heightAt(x + Math.cos(way) * u, y + Math.sin(way) * u);
      if (at(-34) < z || at(20) > z) {
        bad.push(`${k} : ${Math.round(at(-34))} ${z} ${Math.round(at(20))}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("aucun décor de l'île dans un bâtiment", () => {
    const bad = propsAround(island, KERMESSE.x, KERMESSE.y, 1500).filter(
      ({ x, y }) => solid(x, y)
    );
    expect(bad).toEqual([]);
  });

  it("on passe sous la Roue des Pneus, et ses nacelles passent au-dessus", () => {
    expect(solid(WHEEL.x, WHEEL.y)).toBe(false);
    expect(WHEEL.hub - WHEEL.r - 30 - FLOOR).toBeGreaterThan(8);
    expect(offWays(WHEEL.x, WHEEL.y)).toBeLessThan(0);
  });

  it("à l'échelle des habitants : un comptoir à leur taille, une toile au-dessus du kart", () => {
    // (le comptoir est dessiné à 8, la toile à 25 : kermesse-models.ts stallsModel)
    expect(8 * STALL_SCALE).toBeLessThan(FOLK * 0.7);
    expect(25 * STALL_SCALE).toBeGreaterThan(FOLK * 1.4);
    expect(25 * STALL_SCALE).toBeLessThan(FOLK * 2.2);
    expect(STEP.tall).toBeLessThan(FOLK * 0.6);
    expect(2 * STAND_DEEP).toBeCloseTo(STEP.deep * STEP.count);
    expect(TYRE.tall).toBeLessThan(FOLK * 0.6);
  });

  it("le colisée : sur le fond, autour de l'arène, ses deux entrées ouvertes", () => {
    const { x, y, inner, outer } = COLISEUM;
    const { guardian } = PRELUDE_PLACES;
    expect(inner).toBeGreaterThan(guardian.radius);
    const bad: string[] = [];
    for (const { from, to } of BAYS) {
      for (const r of [inner, outer]) {
        const a = (from + to) / 2;
        const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
        const h = island.heightAt(px, py);
        if (Math.abs(h - FLOOR) > 2.5) {
          bad.push(`${Math.round(px)},${Math.round(py)} : ${h}`);
        }
        expect(solid(x + Math.cos(a) * 278, y + Math.sin(a) * 278)).toBe(true);
      }
    }
    expect(bad).toEqual([]);
    // (à l'ouest et au sud, large comme trois karts)
    for (let r = 200; r < outer + 30; r += 4) {
      for (const off of [-24, 0, 24]) {
        expect(solid(x - r, y + off), `ouest ${r} ${off}`).toBe(false);
        expect(solid(x + off, y + r), `sud ${r} ${off}`).toBe(false);
      }
    }
  });

  it("les modèles : de près, de loin, dans leur budget ; tout s'en va avec eux", () => {
    const [scene, farScene] = [new Scene(), new Scene()];
    const fair = new Kermesse();
    fair.build(scene, farScene, 2600);
    const count = (name: string) => {
      let sum = 0;
      (scene.getObjectByName(name) ?? farScene.getObjectByName(name))!.traverse(
        (one) => {
          sum += one instanceof Mesh ? tris(one.geometry) : 0;
        }
      );
      return sum;
    };
    const said = JSON.stringify(
      ["kermesse", "kermesse-detail", "kermesse-loin"].map((one) => [
        one,
        count(one),
      ])
    );
    expect(count("kermesse"), said).toBeLessThan(54_000);
    expect(count("kermesse-detail"), said).toBeLessThan(48_000);
    // (le colisée et les montagnes russes compris)
    expect(count("kermesse-loin"), said).toBeLessThan(8500);
    const shown = (name: string) =>
      (scene.getObjectByName(name) ?? farScene.getObjectByName(name))!.visible;
    const face = new Object3D().quaternion;
    const before = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 1;
    fair.render(0.1, KERMESSE.x, KERMESSE.y, face);
    expect(shown("kermesse")).toBe(true);
    expect(shown("kermesse-halos")).toBe(true);
    fair.render(0.1, KERMESSE.x, KERMESSE.y - 5000, face);
    expect(shown("kermesse")).toBe(false);
    expect(shown("kermesse-loin")).toBe(true);
    HUB_LIGHT.uNight.value = before;
    let bad = 0;
    scene.traverse((one) => {
      const at = (one as Mesh).geometry?.getAttribute("position");
      for (let k = 0; at && k < at.array.length; k++) {
        bad += Number.isFinite(at.array[k]) ? 0 : 1;
      }
    });
    expect(bad).toBe(0);
    fair.dispose();
    expect(scene.children.length + farScene.children.length).toBe(0);
    // (la roue de la loterie ne saute pas d'un tirage au suivant)
    for (let t = 0; t < 40; t += 1 / 60) {
      expect(Math.abs(drawTurn(t + 1 / 60) - drawTurn(t))).toBeLessThan(0.2);
    }
  });
});
