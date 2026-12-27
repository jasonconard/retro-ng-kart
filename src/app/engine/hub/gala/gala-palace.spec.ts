import { type BufferGeometry, Object3D, Scene } from "three";
import {
  GRAVITY,
  MAX_RISE,
  TAKE_OFF_GAP,
  TRICK_MIN_AIR_TICKS,
} from "../../models/racer";
import { PlatformSet } from "../hub-platforms";
import { tinyMaterial } from "../tiny/tiny-village-view";
import { COURT_MIDDLE, courtModel, standCrowd } from "./gala-court";
import { Donuts, GalaCrowd } from "./gala-crowd";
import { eastModel, eastPanes } from "./gala-east";
import { EAST_GUESTS, EAST_MIDDLE } from "./gala-east-layout";
import { facadeModel } from "./gala-facade";
import { dinersModel, figureModel } from "./gala-folk";
import { GARDEN_MIDDLE, gardenModel } from "./gala-garden";
import { BASIN, MAZE_HEART, STROLLERS } from "./gala-grounds-layout";
import { hallModel } from "./gala-hall";
import { HOP, HOPS, hopStrips, onHop } from "./gala-hops";
import { DOMAIN, GUESTS, MIDDLE, STAIR, TALL, TRACK } from "./gala-layout";
import {
  ALL_BARS,
  ALL_POSTS,
  galaBlocks,
  galaLight,
  galaPlace,
} from "./gala-solids";
import { offLoop, stations } from "./gala-track";
import { GalaView } from "./gala-view";
import { HubGala } from "./hub-gala";

/** Le palais entier : ce qu'on voit est ce qui arrête, et rien d'autre */

const N = 1240;
const M = 1360;
const cell = (u: number, v: number) =>
  Math.round(v + 20) * N + Math.round(u + 20);

/** Ce qui est dessiné entre deux hauteurs, un point par px (repère du domaine) */
function drawn(low: number, high: number): Uint8Array {
  const out = new Uint8Array(N * M);
  const models: readonly (readonly [
    BufferGeometry,
    readonly [number, number],
  ])[] = [
    [hallModel(), MIDDLE],
    [facadeModel(false), MIDDLE],
    [eastModel(), EAST_MIDDLE],
    [facadeModel(false, false), EAST_MIDDLE],
    [gardenModel(false), GARDEN_MIDDLE],
    [courtModel(false), COURT_MIDDLE],
  ];
  for (const [geometry, [mu, mv]] of models) {
    const at = geometry.getAttribute("position").array;
    for (let k = 0; k < at.length; k += 9) {
      const z = [at[k + 2], at[k + 5], at[k + 8]];
      if (Math.max(...z) < low || Math.min(...z) > high) {
        continue;
      }
      const p = [0, 3, 6].map((n) => [
        mu + at[k + n],
        mv - at[k + n + 1],
        at[k + n + 2],
      ]);
      const far = (a: number[], b: number[]) =>
        Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const parts = Math.ceil(
        Math.max(far(p[0], p[1]), far(p[1], p[2]), far(p[2], p[0])) / 0.9
      );
      for (let i = 0; i <= parts; i++) {
        for (let j = 0; j <= parts - i; j++) {
          const [a, b] = [i / parts, j / parts];
          const c = 1 - a - b;
          const mix = (n: number) => p[0][n] * a + p[1][n] * b + p[2][n] * c;
          const h = mix(2);
          const [u, v] = [mix(0), mix(1)];
          if (
            h >= low &&
            h <= high &&
            u > -19 &&
            v > -19 &&
            u < 1218 &&
            v < 1338
          ) {
            out[cell(u, v)] = 1;
          }
        }
      }
    }
  }
  return out;
}

/** Un kart posé là (il vient d'à côté) est-il arrêté ? */
const h = DOMAIN.floor;
function stopped(u: number, v: number, racing: boolean): boolean {
  const [x, y] = [DOMAIN.x + u, DOMAIN.y + v];
  return [
    [3, 0],
    [-3, 0],
    [0, 3],
    [0, -3],
  ].some(([a, b]) => galaBlocks({ x: x + a, y: y + b, h }, x, y, racing));
}

/** Où l'on peut rouler depuis la ligne de départ, de 3 en 3 px */
function reach(racing: boolean, from: readonly [number, number]): Set<number> {
  const seen = new Set<number>();
  const key = (i: number, j: number) => j * 500 + i;
  const start = [Math.round(from[0] / 3), Math.round(from[1] / 3)];
  const queue = [start];
  seen.add(key(start[0], start[1]));
  for (const [i, j] of queue) {
    for (const [a, b] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ]) {
      if (a < 5 || b < 5 || a > 395 || b > 436 || seen.has(key(a, b))) {
        continue;
      }
      if (
        !galaBlocks(
          { x: DOMAIN.x + i * 3, y: DOMAIN.y + j * 3, h },
          DOMAIN.x + a * 3,
          DOMAIN.y + b * 3,
          racing
        )
      ) {
        seen.add(key(a, b));
        queue.push([a, b]);
      }
    }
  }
  return seen;
}
const has = (seen: Set<number>, u: number, v: number) => {
  for (let a = -3; a <= 3; a++) {
    for (let b = -3; b <= 3; b++) {
      if (seen.has((Math.round(v / 3) + b) * 500 + Math.round(u / 3) + a)) {
        return true;
      }
    }
  }
  return false;
};

describe("Le palais de la Soirée de Gala", () => {
  it("n'a aucun mur invisible : tout ce qui arrête est dessiné", () => {
    const seen = drawn(0.9, 14);
    const lost = new Set<string>();
    const near = (u: number, v: number, r: number) => {
      for (let a = -r; a <= r; a++) {
        for (let b = -r; b <= r; b++) {
          if (seen[cell(u + a, v + b)]) {
            return true;
          }
        }
      }
      return false;
    };
    const check = (u: number, v: number, name: string) => {
      const inside = u > -15 && u < 1215 && v > -15 && v < 1335;
      if (inside && !near(u, v, 4)) {
        lost.add(`${name} ${Math.round(u)},${Math.round(v)}`);
      }
    };
    for (const { a, b, half } of ALL_BARS) {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [du, dv] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      for (let s = 0; s <= long; s += 4) {
        for (const way of [-1, 1]) {
          check(
            a[0] + du * s - dv * half * way,
            a[1] + dv * s + du * half * way,
            "barre"
          );
        }
      }
    }
    for (const { x, y, r } of ALL_POSTS) {
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        check(x + Math.cos(a) * r, y + Math.sin(a) * r, "poteau");
      }
    }
    expect([...lost]).toEqual([]);
  });

  it("ne laisse traverser aucun décor", () => {
    const seen = drawn(2.6, 8);
    const where = reach(false, [600, 1200]);
    const through = new Set<string>();
    for (const key of where) {
      const [u, v] = [(key % 500) * 3, Math.floor(key / 500) * 3];
      // (les mini-tremplins : on roule dessus)
      if (seen[cell(u, v)] && !onHop(u, v, 1)) {
        through.add(`${u},${v}`);
      }
    }
    expect([...through]).toEqual([]);
  });

  it("laisse toute la piste libre, grilles fermées comprises", () => {
    const blocked: string[] = [];
    for (const { p, left } of stations(4)) {
      const door =
        Math.min(
          Math.abs(p[1] - 900) + (p[1] > 1000 ? 999 : 0),
          p[1] > 1100
            ? Math.min(Math.abs(p[0] - 480), Math.abs(p[0] - 720))
            : 999
        ) < 24;
      const wide = door ? 20 : 39;
      for (const off of [-wide, -wide / 2, 0, wide / 2, wide]) {
        const [u, v] = [p[0] + left[0] * off, p[1] + left[1] * off];
        if (stopped(u, v, true)) {
          blocked.push(`${Math.round(u)},${Math.round(v)}`);
        }
      }
    }
    expect(blocked).toEqual([]);
  });

  it("mène partout en balade, et ferme les raccourcis en course", () => {
    const open = reach(false, [600, 1200]);
    const race = reach(true, [600, 1200]);
    for (const { x, y } of Object.values(HubGala.spots())) {
      const [u, v] = [x - DOMAIN.x, y - DOMAIN.y];
      if (v > 15) {
        expect([u, v, has(open, u, v)]).toEqual([u, v, true]);
      }
    }
    for (const [u, v] of [
      [MAZE_HEART[0] - 20, MAZE_HEART[1]],
      [BASIN.u, BASIN.v - 48],
      [600, 940],
      [960, 1070],
      [900, 1262],
      [12, 560],
      [540, 15],
    ]) {
      expect([u, v, has(open, u, v)]).toEqual([u, v, true]);
    }
    expect(has(open, BASIN.u, 700)).toBe(true);
    expect(has(race, BASIN.u, 700)).toBe(false);
  });

  it("laisse passer les serveurs qui traversent la piste", () => {
    for (const [u, from, to] of [
      [845, 1145, 1262],
      [955, 1148, 1262],
      [990, 948, 1056],
    ]) {
      for (let v = from; v <= to; v += 3) {
        expect([u, v, stopped(u, v, true)]).toEqual([u, v, false]);
      }
    }
  });

  it("garde les promeneurs et les invités hors de la piste et des meubles", () => {
    const people = [...GUESTS, ...EAST_GUESTS, ...STROLLERS];
    const bad = people.filter(
      ({ u, v }) => offLoop(u, v) < 44 || stopped(u, v, false)
    );
    expect(bad.map(({ u, v }) => [Math.round(u), Math.round(v)])).toEqual([]);
  });

  it("nomme les lieux et n'éclaire que les salles", () => {
    const at = (u: number, v: number) =>
      [DOMAIN.x + u, DOMAIN.y + v, h] as const;
    expect(galaPlace(...at(240, 1100))).toBe("ballroom");
    expect(galaPlace(...at(960, 1200))).toBe("banquet");
    expect(galaPlace(...at(960, 1000))).toBe("mirrors");
    expect(galaPlace(...at(600, 1000))).toBe("palace");
    expect(galaPlace(...at(540, 600))).toBe("garden");
    expect(galaPlace(...at(540, -90))).toBeNull();
    expect(galaLight(...at(960, 1200))).toBe(1);
    expect(galaLight(...at(600, 1100))).toBe(0);
  });

  it("tient dans son budget de triangles", () => {
    const count = (...all: BufferGeometry[]) =>
      all.reduce((sum, g) => sum + g.getAttribute("position").count / 3, 0);
    const sizes = {
      east: count(eastModel(), eastPanes(), dinersModel(0), dinersModel(1)),
      facade: count(facadeModel(false, false)),
      garden: count(gardenModel(false)),
      court: count(courtModel(false), standCrowd(0), standCrowd(1)),
      far: count(facadeModel(true, false), gardenModel(true), courtModel(true)),
      guest: count(figureModel(0, true)),
    };
    console.log(JSON.stringify(sizes));
    expect(sizes.east).toBeLessThan(130_000);
    expect(sizes.facade).toBeLessThan(30_000);
    expect(sizes.garden).toBeLessThan(75_000);
    expect(sizes.court).toBeLessThan(40_000);
    expect(sizes.far).toBeLessThan(12_000);
  });

  it("fait s'écarter les invités devant le kart, puis revenir", () => {
    const people = [{ u: 100, v: 100, way: 0, lady: true }];
    const crowd = new GalaCrowd(people, 0, tinyMaterial(), [0, 0], true);
    const mesh = crowd.meshes.find(({ count }) => count === 1)!;
    const place = () => {
      const spot = new Object3D();
      mesh.getMatrixAt(0, spot.matrix);
      spot.matrix.decompose(spot.position, spot.quaternion, spot.scale);
      return spot.position.x - DOMAIN.x;
    };
    for (let k = 0; k < 60; k++) {
      crowd.render(1 / 60, DOMAIN.x + 95, DOMAIN.y + 100);
    }
    expect(place()).toBeGreaterThan(110);
    for (let k = 0; k < 120; k++) {
      crowd.render(1 / 60, 0, 0);
    }
    expect(place()).toBeCloseTo(100, 0);
    crowd.dispose();
  });

  it("emballe l'orchestre après deux ronds, pas en ligne droite", () => {
    const run = (turn: number) => {
      const donuts = new Donuts();
      let [x, y, way, top] = [0, 0, 0, 1];
      for (let k = 0; k < 360; k++) {
        way += turn / 60;
        x += Math.cos(way) * 2;
        y += Math.sin(way) * 2;
        donuts.step(1 / 60, x, y, true);
        top = Math.max(top, donuts.tempo);
      }
      return top;
    };
    expect(run(3.4)).toBeGreaterThan(2);
    expect(run(0)).toBe(1);
  });

  it("sort ses grilles pendant la course et range tout en partant", () => {
    const [scene, far] = [new Scene(), new Scene()];
    const view = new GalaView(scene, far, 2000);
    const gates = () => {
      let z = Number.NaN;
      scene.traverse((one) => {
        if (one.name === "gala-grilles") {
          z = one.position.z;
        }
      });
      return z;
    };
    const at = [DOMAIN.x + 600, DOMAIN.y + 700] as const;
    expect(gates()).toBeLessThan(-14);
    for (let k = 0; k < 60; k++) {
      view.render(1 / 30, ...at, ...at, true);
    }
    expect(gates()).toBeCloseTo(0);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });

  it("fait décoller sur ses mini-tremplins, assez pour la figure, sans gêner la piste", () => {
    const set = new PlatformSet(hopStrips());
    for (const { u, v, way } of HOPS) {
      // (sur la piste, jamais plus de la moitié de sa largeur, une ligne droite après)
      expect(offLoop(u, v) + HOP.half).toBeLessThan(TRACK.half);
      expect(HOP.half * 2).toBeLessThan(TRACK.half);
      // (de 50cc à 200cc en plein turbo, px par pas)
      for (const speed of [1, 1.5, 2, 3, 4]) {
        let [y, height, vz, ticks]: number[] = [v - 40 * way, h, 0, -1];
        for (let k = 0; k < 400; k++) {
          y += speed * way;
          const on = set.floor(DOMAIN.x + u, DOMAIN.y + y, height);
          const ground = on?.h ?? h;
          const fall = Math.min(vz, MAX_RISE) - GRAVITY;
          if (ticks >= 0) {
            vz -= GRAVITY;
            height += vz;
            ticks++;
            if (height <= ground) {
              break;
            }
          } else if (ground - height < fall - TAKE_OFF_GAP) {
            [vz, ticks] = [fall, 0];
            height += vz;
          } else {
            vz = Math.min(ground - height, MAX_RISE);
            height = ground;
          }
        }
        expect(ticks).toBeGreaterThan(TRICK_MIN_AIR_TICKS * 2);
        expect(offLoop(u, y)).toBeLessThan(TRACK.half);
      }
    }
  });

  it("ferme le vide derrière les marches du grand escalier", () => {
    const at = hallModel().getAttribute("position").array;
    const u = STAIR.u[0] - MIDDLE[0];
    for (const side of [0, 1]) {
      const [foot, head] = [STAIR.feet[side], STAIR.landing[side]];
      for (let v = Math.min(foot, head) + 1; v < Math.max(foot, head); v += 2) {
        for (let z = 1; z < TALL.under; z += 2) {
          let shut = false;
          for (let k = 0; k < at.length && !shut; k += 9) {
            if ([0, 3, 6].some((n) => Math.abs(at[k + n] - u) > 0.05)) {
              continue;
            }
            const [y, w] = [MIDDLE[1] - v, z];
            const turns = [0, 3, 6].map((n) => {
              const m = (n + 3) % 9;
              return (
                (at[k + m + 1] - at[k + n + 1]) * (w - at[k + n + 2]) -
                (at[k + m + 2] - at[k + n + 2]) * (y - at[k + n + 1])
              );
            });
            shut =
              turns.every((t) => t >= -1e-3) || turns.every((t) => t <= 1e-3);
          }
          expect(shut, `vide en ${v}, à ${z} du sol`).toBe(true);
        }
      }
    }
  });
});
