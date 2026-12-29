import type { BufferGeometry } from "three";
import type { Racer } from "../../models/racer";
import { SPLIT_VARIANTS, propModel } from "../hub-props";
import type { Island } from "../island";
import { cragAt } from "../progression/climber";
import { propsAround, readIsland } from "../tiny/island-bench";
import { Coaster, EXIT, PLATFORM } from "./coaster";
import {
  railModel,
  ringModel,
  sledModel,
  stationModel,
  trestleModel,
} from "./coaster-models";
import { TRESTLES, coasterSolid } from "./coaster-posts";
import {
  RAIL,
  RAIL_LENGTH,
  RAIL_RINGS,
  RAIL_TIME,
  STATION,
} from "./coaster-track";
import { WAYS } from "./kermesse-ground.data";
import {
  COLISEUM,
  FLOOR,
  HUTS,
  KERMESSE,
  POSTS,
  WHEEL,
  kermesseCrags,
  kermesseSolid,
  offWays,
} from "./kermesse-layout";

const tris = (g: BufferGeometry) =>
  (g.index?.count ?? g.getAttribute("position").count) / 3;
const racer = () =>
  ({
    x: PLATFORM.x,
    y: PLATFORM.y,
    h: FLOOR,
    prevX: 0,
    prevY: 0,
    prevH: FLOOR,
    rotation: 0,
    prevRotation: 0,
    heading: 0,
    angle: 0,
    speed: 0,
  }) as unknown as Racer;

/** Un modèle, tranche par tranche (unités du modèle) : jusqu'où il s'étend */
const SLICE = 3;
const slices = new Map<string, number[]>();
function slicesOf(type: string, hue: number): number[] {
  const key = `${type} ${hue}`;
  let list = slices.get(key);
  if (!list) {
    list = [];
    const split = SPLIT_VARIANTS[type]?.includes(hue);
    const model = propModel(type, false, split ? hue : undefined);
    const at = model?.getAttribute("position");
    const index = model?.index;
    const count = at ? (index?.count ?? at.count) : 0;
    const corner = (k: number) => {
      const i = index ? index.getX(k) : k;
      return [at!.getX(i), at!.getY(i), at!.getZ(i)];
    };
    for (let k = 0; k < count; k += 3) {
      const [a, b, c] = [corner(k), corner(k + 1), corner(k + 2)];
      for (let u = 0; u <= 12; u++) {
        for (let v = 0; v <= 12 - u; v++) {
          const [x, y, z] = a.map(
            (one, j) => one + ((b[j] - one) * u + (c[j] - one) * v) / 12
          );
          const n = Math.max(0, Math.floor(z / SLICE));
          list[n] = Math.max(list[n] ?? 0, Math.hypot(x, y));
        }
      }
    }
    slices.set(key, list);
  }
  return list;
}

/** Les décors posés près d'un point, et leur largeur entre deux hauteurs */
function standing(island: Island, x: number, y: number, r: number) {
  const size = island.info.region * island.info.cell;
  const regions = [-r, r].flatMap((i) =>
    [-r, r].map((j) =>
      island.region(Math.floor((x + i) / size), Math.floor((y + j) / size))
    )
  );
  return [...new Set(regions)]
    .flatMap((one) => one?.props ?? [])
    .filter((one) => Math.hypot(one.x - x, one.y - y) < r)
    .map((one) => ({
      key: one,
      x: one.x,
      y: one.y,
      type: island.info.propTypes[one.type],
      wide: (from: number, to: number) => {
        const list = slicesOf(island.info.propTypes[one.type], one.hue ?? 0);
        const k = one.scale;
        let most = 0;
        const last = Math.floor(to / k / SLICE);
        for (
          let n = Math.max(0, Math.floor(from / k / SLICE));
          n <= last;
          n++
        ) {
          most = Math.max(most, list[n] ?? 0);
        }
        return to < 0 ? 0 : most * k;
      },
    }));
}

describe("le Grand Tour", () => {
  let island: Island;
  beforeAll(async () => {
    ({ island } = await readIsland([{ ...KERMESSE, r: 1700 }]));
  });

  it("dure entre 40 et 60 s, sans virage ni pente cassants", () => {
    expect(RAIL_TIME).toBeGreaterThan(40);
    expect(RAIL_TIME).toBeLessThan(60);
    for (const [k, one] of RAIL.entries()) {
      const next = RAIL[(k + 1) % RAIL.length];
      const turn = Math.atan2(
        Math.sin(next.way - one.way),
        Math.cos(next.way - one.way)
      );
      const where = `${k} : ${Math.round(one.x)}, ${Math.round(one.y)}`;
      expect(Math.abs(turn), where).toBeLessThan(0.09);
      expect(Math.abs(one.slope), where).toBeLessThan(0.75);
      expect(Math.abs(next.bank - one.bank), where).toBeLessThan(0.08);
    }
  });

  it("passe au-dessus du sol, des arbres et des stands", () => {
    const crags = kermesseCrags();
    const low: string[] = [];
    for (let k = 0; k < RAIL.length; k += 2) {
      const { x, y, h, way } = RAIL[k];
      for (const off of [-13, 0, 13]) {
        const px = x - Math.cos(way) * off;
        const py = y + Math.sin(way) * off;
        const where = `${Math.round(px)}, ${Math.round(py)} (${Math.round(h)})`;
        const near = Math.hypot(x - STATION.x, y - STATION.y) < 60;
        const ground = island.heightAt(px, py);
        if (h < ground + (near ? 4 : 7)) {
          low.push(`sol ${Math.round(ground)} : ${where}`);
        }
        for (const crag of crags) {
          if (cragAt(crag, px, py) > h - 3) {
            low.push(`mur : ${where}`);
          }
        }
        if (
          POSTS.some(
            (p) =>
              p.top + FLOOR > h - 3 && Math.hypot(px - p.x, py - p.y) < p.r + 1
          )
        ) {
          low.push(`poteau : ${where}`);
        }
        if (Math.hypot(px - WHEEL.x, py - WHEEL.y) < WHEEL.r + 12) {
          low.push(`roue : ${where}`);
        }
      }
      for (const hut of HUTS) {
        if (Math.hypot(x - hut.x, y - hut.y) < 34 && Math.abs(h - hut.z) < 30) {
          low.push(
            `cabane : ${Math.round(x)}, ${Math.round(y)} (${Math.round(h)})`
          );
        }
      }
      // (au-dessus d'une voie : un kart passe dessous)
      if (offWays(x, y) < 6 && h < FLOOR + 21) {
        low.push(
          `voie : ${Math.round(x)}, ${Math.round(y)} (${Math.round(h)})`
        );
      }
    }
    expect([...new Set(low)]).toEqual([]);
  });

  it("ne traverse aucun décor posé : aiguilles, pins, buissons", () => {
    // (le kart penché : 9 px de côté, 5 de large ; sa tête à 16)
    const [side, under, over] = [14, 4, 16];
    const hits: string[] = [];
    const seen = new Set<unknown>();
    for (const one of RAIL) {
      for (const prop of standing(island, one.x, one.y, 70)) {
        const gap = Math.hypot(prop.x - one.x, prop.y - one.y);
        const base = island.heightAt(prop.x, prop.y);
        const wide = prop.wide(one.h - under - base, one.h + over - base);
        if (wide > 0 && gap < wide + side && !seen.has(prop.key)) {
          seen.add(prop.key);
          hits.push(
            `${prop.type} (${prop.x}, ${prop.y}) : ${Math.round(gap)} < ${Math.round(wide + side)}`
          );
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it("aucun poteau sur une voie ni dans l'arène, et assez de poteaux", () => {
    expect(TRESTLES.length).toBeGreaterThan((RAIL_LENGTH / 56) * 0.5);
    for (const { half, line } of WAYS) {
      for (const [x, y] of line) {
        expect(coasterSolid(x, y, FLOOR), `${x}, ${y} ${half}`).toBe(false);
      }
    }
    expect(coasterSolid(COLISEUM.x, COLISEUM.y, FLOOR)).toBe(false);
  });

  it("le quai et la sortie : à plat, dégagés", () => {
    for (const at of [PLATFORM, EXIT]) {
      expect(island.heightAt(at.x, at.y)).toBeCloseTo(FLOOR, 0);
      expect(kermesseSolid(at.x, at.y, FLOOR)).toBe(false);
      expect(coasterSolid(at.x, at.y, FLOOR)).toBe(false);
      expect(kermesseCrags().some((c) => cragAt(c, at.x, at.y) > FLOOR)).toBe(
        false
      );
    }
    expect(propsAround(island, STATION.x, STATION.y, 45)).toEqual([]);
  });

  /** Un tour entier, penché comme `steer` le dit */
  const ride = (steer: (coaster: Coaster) => number) => {
    const [coaster, kart] = [new Coaster(), racer()];
    expect(coaster.near(kart.x, kart.y, kart.h)).toBe(true);
    coaster.board(kart);
    let done = -1;
    let ticks = 0;
    while (coaster.on && ticks < 60 * 90) {
      const step = coaster.tick(kart, steer(coaster), 1 / 60);
      done = Math.max(done, step.done);
      ticks++;
      const jump = Math.hypot(kart.x - kart.prevX, kart.y - kart.prevY);
      expect(jump).toBeLessThan(6);
      expect(Math.abs(kart.rotation - kart.prevRotation)).toBeLessThan(12);
    }
    return { done, kart, seconds: ticks / 60 };
  };

  it("ramène toujours à la gare, même sans rien toucher", () => {
    const { done, kart, seconds } = ride(() => 0);
    expect(seconds).toBeLessThan(63);
    expect(Math.hypot(kart.x - EXIT.x, kart.y - EXIT.y)).toBeLessThan(1);
    expect(kart.h).toBeCloseTo(FLOOR, 1);
    expect(done).toBe(RAIL_RINGS.filter((ring) => ring.side === 0).length);
  });

  it("laisse prendre tous les anneaux en se penchant", () => {
    const { done } = ride((coaster) => {
      const next = RAIL_RINGS.find((ring) => ring.s > coaster.s);
      return next?.side ?? 0;
    });
    expect(done).toBe(RAIL_RINGS.length);
  });

  it("tient son budget de triangles", () => {
    const near = [railModel(), trestleModel(), stationModel(), sledModel()];
    const far = [railModel(true), trestleModel(true), stationModel(true)];
    const sum = (list: BufferGeometry[]) =>
      list.reduce((all, one) => all + tris(one), 0);
    expect(sum(near)).toBeLessThan(19_000);
    expect(sum(far)).toBeLessThan(2200);
    expect(tris(ringModel())).toBeLessThan(90);
  });
});
