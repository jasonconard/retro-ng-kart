import type { BufferGeometry } from "three";
import type { Racer } from "../../models/racer";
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
