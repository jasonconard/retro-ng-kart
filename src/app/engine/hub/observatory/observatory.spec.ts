import { type BufferGeometry, Mesh, type Object3D, Scene } from "three";
import type { Racer } from "../../models/racer";
import { cragAt } from "../progression/climber";
import type { Island } from "../island";
import { propsAround, readIsland } from "../tiny/island-bench";
import { Observatory } from "./observatory";
import { BINOCLE, WATCHERS } from "./observatory-folk";
import {
  EDGE,
  GEODES,
  LEVEL,
  MID,
  PILLARS,
  PLANETS,
  PLANET_UP,
  RAMPS,
  RIDGE,
  RINGS,
  RING_CUTS,
  RING_RAILS,
  SCOPES,
  around,
  groundAt,
  observatoryBlocks,
  observatoryCrags,
  ringUnder,
} from "./observatory-layout";
import { ObservatoryView } from "./observatory-view";

const tris = (g: BufferGeometry) =>
  (g.index?.count ?? g.getAttribute("position").count) / 3;

describe("l'Observatoire des étoiles", () => {
  let island: Island;
  beforeAll(async () => {
    ({ island } = await readIsland([{ ...MID, r: 800 }]));
  });

  it("sa terrasse est à plat, et le sol des modèles est celui de l'île", () => {
    for (let k = 0; k < 64; k++) {
      const [x, y] = around(280 * Math.sqrt(k / 64), k * 2.4);
      expect(island.heightAt(x, y), `${x}, ${y}`).toBeCloseTo(LEVEL, 0);
    }
    for (const { x, y } of [
      ...SCOPES,
      ...GEODES,
      ...RIDGE,
      ...EDGE,
      BINOCLE,
      ...WATCHERS,
    ]) {
      const gap = Math.abs(groundAt(x, y) - island.heightAt(x, y));
      expect(gap, `${Math.round(x)}, ${Math.round(y)}`).toBeLessThan(3.5);
    }
  });

  it("ses rampes joignent le sol et les anneaux, sans pente trop raide", () => {
    const [one, two, three, down] = RAMPS;
    expect(one.from[2]).toBeCloseTo(LEVEL, 0);
    for (const [end, k] of [
      [one.to, 0],
      [two.from, 0],
      [two.to, 1],
      [three.from, 1],
      [three.to, 2],
      [down.from, 2],
    ] as const) {
      const [x, y, h] = end;
      expect(ringUnder({ x, y, h }), `anneau ${k + 1}`).toBe(k);
    }
    expect(
      Math.abs(down.to[2] - island.heightAt(down.to[0], down.to[1]))
    ).toBeLessThan(4);
    for (const { id, from, to } of RAMPS) {
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      expect(Math.abs(to[2] - from[2]) / long, id).toBeLessThan(0.34);
    }
  });

  it("des rambardes partout, sauf là où arrive une rampe", () => {
    for (const [k, runs] of RING_RAILS.entries()) {
      const railed = runs.reduce((sum, [from, to]) => sum + to - from, 0);
      expect(railed, `anneau ${k + 1}`).toBeGreaterThan(RING_CUTS * 2 * 0.7);
      expect(railed, `anneau ${k + 1}`).toBeLessThan(RING_CUTS * 2 - 4);
    }
  });

  it("un kart passe sous les anneaux, sous les planètes et par-dessus les rampes", () => {
    for (const { up } of RINGS) {
      expect(up - 3).toBeGreaterThan(13);
    }
    for (const { ring, r } of PLANETS) {
      expect(PLANET_UP).toBeGreaterThan(14);
      expect(r).toBeLessThan(RINGS[ring].r / 5);
    }
    // (chaque rampe : libre d'un bout à l'autre, au milieu et près de ses bords)
    for (const { id, from, to, half } of RAMPS) {
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const [ux, uy] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
      for (const off of [-0.6, 0, 0.6]) {
        const at = (s: number) => ({
          x: from[0] + ux * s - uy * off * half,
          y: from[1] + uy * s + ux * off * half,
          h: from[2] + ((to[2] - from[2]) * s) / long,
        });
        for (let s = 4; s < long; s += 3) {
          const next = at(s);
          expect(
            observatoryBlocks(at(s - 3), next.x, next.y),
            `${id} ${s}`
          ).toBe(false);
        }
      }
    }
  });

  it("aucun pilier dans une rampe, aucune planète contre une rampe", () => {
    expect(PILLARS.length).toBeGreaterThan(18);
    const wall = observatoryCrags();
    for (const { id, from, to } of RAMPS) {
      for (let t = 0; t <= 1; t += 0.05) {
        const [x, y, h] = [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * t);
        expect(
          wall.some((c) => cragAt(c, x, y) > h + 1),
          id
        ).toBe(false);
        const away = Math.hypot(x - MID.x, y - MID.y);
        for (const { ring, r } of PLANETS) {
          const { r: orbit, up } = RINGS[ring];
          const middle = LEVEL + up + PLANET_UP + r;
          const gap = Math.hypot(away - orbit, h + 6 - middle);
          expect(gap, `${id} ${t}`).toBeGreaterThan(r + 5);
        }
        // (sous un anneau : la place d'un kart)
        for (const { r: orbit, half, up } of RINGS) {
          const over = LEVEL + up - 3 - h;
          if (Math.abs(away - orbit) < half && over > 1) {
            expect(over, `${id} sous ${orbit}`).toBeGreaterThan(13);
          }
        }
      }
    }
  });

  it("emporte le kart à l'arrêt : il reste au même endroit de l'anneau", () => {
    const place = new Observatory();
    place.build(new Scene(), new Scene(), 4000);
    for (const [k, { r, up, lap }] of RINGS.entries()) {
      const [x, y] = around(r, 1);
      const kart = {
        x,
        y,
        h: LEVEL + up,
        rotation: 90,
        heading: 90,
        angle: Math.PI / 2,
        airborne: false,
      } as unknown as Racer;
      const ticks = 600;
      for (let n = 0; n < ticks; n++) {
        const aim = place.turn(kart)!;
        kart.x += aim.dx;
        kart.y += aim.dy;
      }
      const turned = (ticks / 60 / lap) * Math.PI * 2;
      const [ex, ey] = around(r, 1 + turned);
      expect(
        Math.hypot(kart.x - ex, kart.y - ey),
        `anneau ${k + 1}`
      ).toBeLessThan(1.5);
      expect(kart.rotation).toBeCloseTo(90 - (turned * 180) / Math.PI, 3);
    }
    place.dispose();
  });

  it("rien de planté dans ce qui sert ; les défis de la Montagne restent libres", () => {
    for (const { x, y } of [MID, ...GEODES]) {
      expect(propsAround(island, x, y, 16)).toEqual([]);
    }
    const crags = observatoryCrags();
    // (le saut : sa rampe, ses trois cibles ; les anneaux : rampes et réceptions)
    // (l'atterrissage du dernier tremplin des anneaux, 310 px, sur 40 px de chaque côté)
    for (let s = 0; s <= 374; s += 12) {
      for (const off of [-40, -20, 0, 20, 40]) {
        const [px, py] = [
          24_139 - 0.766 * s + 0.643 * off,
          2896 - 0.643 * s - 0.766 * off,
        ];
        const hit = crags.some((c) => cragAt(c, px, py) > 0);
        expect(hit, `atterrissage ${s} ${off}`).toBe(false);
      }
    }
    for (const [x, y, r] of [
      [23_032, 3056, 30],
      [23_214, 3018, 34],
      [23_274, 3094, 32],
      [23_336, 3048, 30],
      [23_607, 2442, 28],
      [23_767, 2442, 28],
      [24_141, 2613, 28],
      [24_016, 2793, 28],
    ]) {
      for (let a = 0; a < 6.2; a += 0.4) {
        const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
        expect(
          crags.some((c) => cragAt(c, px, py) > 0),
          `${x}, ${y}`
        ).toBe(false);
      }
    }
  });

  it("tient son budget de triangles", () => {
    const [scene, far] = [new Scene(), new Scene()];
    const view = new ObservatoryView(scene, far, 4000, { time: 0 });
    const count = (root: Scene, name: string) => {
      let sum = 0;
      root.getObjectByName(name)!.traverse((one: Object3D) => {
        sum += one instanceof Mesh ? tris(one.geometry) : 0;
      });
      return sum;
    };
    const said = JSON.stringify([
      count(scene, "observatoire"),
      count(scene, "observatoire-detail"),
      count(far, "observatoire-loin"),
    ]);
    expect(count(scene, "observatoire"), said).toBeLessThan(24_000);
    expect(count(scene, "observatoire-detail"), said).toBeLessThan(14_000);
    expect(count(far, "observatoire-loin"), said).toBeLessThan(5000);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
