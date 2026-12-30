import type { BufferGeometry } from "three";
import { type Crag, cragAt } from "../progression/climber";
import {
  bagModel,
  caseModel,
  dropModel,
  featherModel,
  flagModel,
  gateModel,
  henModel,
  lidModel,
  lineModel,
} from "./air-models";
import { CASE_HOME, ODETTE } from "./airport-folk";
import {
  LEVEL,
  PLANES,
  airportCrags,
  gearOf,
  landAt,
  spotOf,
} from "./airport-layout";
import { CROSSINGS, SHOW, Suitcase, TOUCHES, WAYS } from "./suitcase";

const DT = 1 / 60;

const hits = (crags: readonly Crag[], x: number, y: number) =>
  crags.some((one) => !Number.isNaN(cragAt(one, x, y)));

describe("la valise fugueuse", () => {
  it("ses chemins : sur le béton, sans rien heurter", () => {
    const crags = airportCrags();
    const wheels = PLANES.flatMap((plane) =>
      gearOf(plane.kind).map(([u, v, r]) => [...spotOf(plane, u, v), r])
    );
    const bad: string[] = [];
    for (const [k, [ax, ay]] of CROSSINGS.entries()) {
      for (const n of WAYS[k]) {
        expect(WAYS[n]).toContain(k);
        const [bx, by] = CROSSINGS[n];
        for (let t = 0; t <= 1; t += 0.02) {
          const [x, y] = [ax + (bx - ax) * t, ay + (by - ay) * t];
          if (
            landAt(x, y) < 40 ||
            [-5, 5].some(
              (d) => hits(crags, x + d, y) || hits(crags, x, y + d)
            ) ||
            wheels.some(([wx, wy, r]) => Math.hypot(wx - x, wy - y) < r + 6)
          ) {
            bad.push(`${k}-${n} : ${x.toFixed(0)}, ${y.toFixed(0)}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  /** Un kart qui la suit tout droit, à cette vitesse (px/s) ; le temps mis (s) */
  const chase = (pace: number) => {
    const suitcase = new Suitcase(CASE_HOME);
    suitcase.sync(true, false, false);
    const kart = { x: 1100, y: 13_496 };
    let last = { ...suitcase.at };
    let t = 0;
    for (; t < 180 && suitcase.left > 0; t += DT) {
      suitcase.move(DT, kart.x, kart.y, LEVEL, 0);
      const { x, y } = suitcase.at;
      expect(Math.hypot(x - last.x, y - last.y)).toBeLessThan(6);
      last = { ...suitcase.at };
      const away = Math.hypot(x - kart.x, y - kart.y);
      const step = Math.min(away, pace * DT);
      kart.x += ((x - kart.x) / Math.max(away, 1)) * step;
      kart.y += ((y - kart.y) / Math.max(away, 1)) * step;
      suitcase.grab(kart.x, kart.y, LEVEL);
    }
    return t;
  };

  it("elle s'attrape en la suivant, même à petite allure, jamais d'un coup", () => {
    const [fast, slow] = [chase(150), chase(95)];
    const said = `${fast.toFixed(1)} s, ${slow.toFixed(1)} s`;
    expect(fast, said).toBeGreaterThan(6);
    expect(fast, said).toBeLessThan(45);
    expect(slow, said).toBeLessThan(120);
  });

  it("touchée, elle file ; la troisième fois elle est à bord ; laissée, elle oublie", () => {
    const suitcase = new Suitcase(CASE_HOME);
    const { at } = suitcase;
    expect(suitcase.grab(at.x, at.y, LEVEL)).toBe(-1);
    suitcase.sync(true, false, false);
    for (let k = 0; k < TOUCHES; k++) {
      expect(suitcase.grab(at.x, at.y, LEVEL + 40)).toBe(-1);
      expect(suitcase.grab(at.x, at.y, LEVEL)).toBe(k);
      expect(suitcase.grab(at.x, at.y, LEVEL)).toBe(-1);
      for (let n = 0; n < 120; n++) {
        suitcase.move(DT, 0, 0, LEVEL, 0);
      }
    }
    expect(suitcase.left).toBe(0);
    expect(suitcase.nearest()).toBeNull();
    suitcase.sync(false, false, false);
    expect(suitcase.left).toBe(TOUCHES);
  });

  it("rendue, elle attend près d'Odette, les poules sortent puis rentrent", () => {
    const suitcase = new Suitcase(CASE_HOME);
    suitcase.sync(true, true, false);
    suitcase.give();
    suitcase.sync(false, false, true);
    expect(suitcase.show).toBe(0);
    for (let t = 0; t < SHOW + 0.1; t += DT) {
      suitcase.move(DT, 0, 0, LEVEL, 0);
      expect(suitcase.at.x).toBe(CASE_HOME.x);
    }
    expect(suitcase.show).toBe(-1);
    const away = Math.hypot(CASE_HOME.x - ODETTE.x, CASE_HOME.y - ODETTE.y);
    expect(away).toBeGreaterThan(12);
    expect(away).toBeLessThan(40);
  });

  it("ses modèles et ceux des défis restent légers", () => {
    const tris = (g: BufferGeometry) =>
      (g.index?.count ?? g.getAttribute("position").count) / 3;
    const sum = [
      caseModel(),
      lidModel(),
      ...[0, 1, 2].map(() => henModel("#fff", "#eee")),
      ...Array.from({ length: 4 }, () => gateModel(34, "#ff7a1f")),
      lineModel(85),
      flagModel(),
      featherModel(),
      ...Array.from({ length: 8 }, () => bagModel("#f00", "#a00")),
      ...Array.from({ length: 4 }, () => dropModel("#f00")),
    ].reduce((all, one) => all + tris(one), 0);
    expect(sum).toBeLessThan(6000);
  });
});
