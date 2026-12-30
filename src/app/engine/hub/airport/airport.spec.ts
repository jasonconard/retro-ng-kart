// @ts-expect-error: node (vitest), the types come without it
import { readFileSync } from "node:fs";
import type { BufferGeometry } from "three";
import { cragAt } from "../progression/climber";
import { STROKES } from "../kermesse/kermesse-parts";
import { TALKERS, TRAVELLERS, airportNpcs } from "./airport-folk";
import {
  CORNER,
  HALL,
  HANGAR,
  LAND,
  LEVEL,
  PLANES,
  PLANE_SIZES,
  RUNWAY,
  STAIRS,
  airportCrags,
  airportRoofs,
  inAirport,
  landAt,
  spotOf,
} from "./airport-layout";
import {
  detailModel,
  hallModel,
  hangarModel,
  marksModel,
  towerModel,
  vehiclesModel,
} from "./airport-models";
import { airportGlows } from "./airport-view";
import { planeModel, propModel } from "./plane-models";

const triangles = (g: BufferGeometry) => g.getAttribute("position").count / 3;
const crags = airportCrags();
const topAt = (x: number, y: number) =>
  Math.max(
    LEVEL,
    ...crags.map((c) => cragAt(c, x, y)).filter((h) => !Number.isNaN(h))
  );
/** Un kart (demi-largeur 9 px) passe tout du long */
const open = (from: [number, number], to: [number, number]) => {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [ux, uy] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  for (let d = 0; d <= long; d += 4) {
    for (const s of [-9, 0, 9]) {
      const [x, y] = [from[0] + ux * d - uy * s, from[1] + uy * d + ux * s];
      if (topAt(x, y) > LEVEL) {
        return `${Math.round(x)}, ${Math.round(y)}`;
      }
    }
  }
  return "libre";
};

describe("l'aéroport", () => {
  it("a les mêmes nombres que l'outil qui pose son sol", () => {
    const tool = readFileSync("tools/hub/airport.py", "utf8");
    expect(tool).toContain(
      `LAND, CORNER, LEVEL = (${LAND.join(", ")}), ${CORNER}.0, ${LEVEL}.0`
    );
    expect(tool).toContain(`RUNWAY = ${RUNWAY.x}\n`);
    expect(tool).toContain(`(1236, ${HALL.y})]`);
  });

  it("laisse passer la route sous l'horloge, dans le hangar, et toute la piste", () => {
    expect(open([1230, HALL.y], [600, HALL.y])).toBe("libre");
    expect(open([1040, HANGAR.y], [620, HANGAR.y])).toBe("libre");
    for (const off of [-74, 0, 74]) {
      expect(
        open([RUNWAY.x + off, RUNWAY.from], [RUNWAY.x + off, RUNWAY.to])
      ).toBe("libre");
    }
    expect(open([600, 12_720], [600, 14_400])).toBe("libre");
    expect(open([1150, 13_150], [1150, 13_930])).toBe("libre");
  });

  it("garde l'arche et le hangar au-dessus des têtes, mais on s'y pose", () => {
    const [arch, hangar] = airportRoofs();
    const middle = (one: typeof arch) => {
      const rows = one.heights.length / one.cols;
      return one.heights[Math.floor(rows / 2) * one.cols + (one.cols >> 1)]!;
    };
    expect(middle(arch)).toBeGreaterThan(LEVEL + 40);
    expect(Math.min(...(arch.heights as number[]))).toBeGreaterThan(LEVEL + 30);
    expect(middle(hangar)).toBeGreaterThan(LEVEL + 70);
  });

  it("ses avions tiennent sur l'île, sans se toucher", () => {
    for (const plane of PLANES) {
      const reach = PLANE_SIZES[plane.kind];
      const long = Math.max(reach.long, reach.span) / 2;
      expect(landAt(plane.x, plane.y)).toBeGreaterThan(long);
      for (const other of PLANES.filter((o) => o !== plane)) {
        expect(
          Math.hypot(plane.x - other.x, plane.y - other.y)
        ).toBeGreaterThan((reach.span + PLANE_SIZES[other.kind].span) / 2 - 12);
      }
      // (un kart passe sous l'aile, et sous le ventre entre ses roues)
      expect(reach.axis - reach.r * 0.35).toBeGreaterThan(16);
      expect(reach.axis - reach.r).toBeGreaterThanOrEqual(13);
      const [nx, ny] = spotOf(plane, reach.long * 0.2, 0);
      expect(topAt(nx, ny)).toBe(LEVEL);
    }
  });

  it("chaque escalier monte vers la porte de son avion, et la touche", () => {
    for (const [k, id] of ["rouge", "bleu"].entries()) {
      const plane = PLANES.find((one) => one.id === id)!;
      const stairs = STAIRS[k];
      const [, topY] = spotOf(stairs, 8, 0);
      const [, footY] = spotOf(stairs, -15, 0);
      expect(topY - plane.y).toBeCloseTo(PLANE_SIZES[plane.kind].r);
      expect(footY).toBeGreaterThan(topY);
    }
  });

  it("chacun est debout sur le trottoir, hors des murs et des routes", () => {
    for (const { x, y } of [...TALKERS, ...TRAVELLERS]) {
      expect(topAt(x, y)).toBe(LEVEL);
      expect(landAt(x, y)).toBeGreaterThan(20);
      expect(Math.abs(y - HALL.y)).toBeGreaterThan(24);
      // (jamais sur la route du bord de l'île)
      expect(x < 1130 || y > HALL.y + 45).toBe(true);
    }
    for (const npc of airportNpcs()) {
      expect(npc.linesEn).toHaveLength(npc.lines.length);
    }
  });

  it("son nom s'affiche sur l'île, pas en ville ni en plein ciel", () => {
    expect(inAirport(760, 13_560, LEVEL)).toBe(true);
    expect(inAirport(1600, HALL.y, LEVEL)).toBe(false);
    expect(inAirport(760, 13_560, 900)).toBe(false);
  });

  it("reste léger, et bien plus encore de loin", () => {
    const near = [
      hallModel(),
      towerModel(),
      hangarModel(),
      marksModel(),
      detailModel(),
      vehiclesModel(),
      ...PLANES.map((p) => planeModel(p)),
      propModel("tour"),
    ].reduce((sum, g) => sum + triangles(g), 0);
    const far = [
      hallModel(true),
      towerModel(true),
      hangarModel(true),
      ...PLANES.map((p) => planeModel(p, true)),
    ].reduce((sum, g) => sum + triangles(g), 0);
    expect(near).toBeLessThan(26_000);
    expect(far).toBeLessThan(4500);
    expect(airportGlows().length).toBeLessThan(120);
  });

  it("sait écrire ses enseignes", () => {
    for (const letter of "RETROCITYBONVOLBAGAGES") {
      expect(STROKES[letter]).toBeDefined();
    }
  });
});
