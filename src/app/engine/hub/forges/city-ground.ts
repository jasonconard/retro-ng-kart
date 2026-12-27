import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import { chance, type Kit, model, pickOf } from "../riviera/riviera-shapes";
import { COLUMNS, PAVING, QUAYS, SQUARE, STREETS } from "./city.data";
import {
  openGround,
  QUAY,
  STATUE,
  STATUE_AT,
  STREET_LANTERNS,
} from "./city-layout";
import type { Spot } from "./foundry-layout";
import { lantern, ORE } from "./foundry-shapes";

/** Les rues pavées de la cité, sa place, ses quais de pierre, ses lanternes */

/** L'origine des modèles de la cité (carte) */
export const CITY: Spot = [25_470, 7040];

/** Chaque rue un rien au-dessus de la précédente : là où elles se croisent, rien ne vibre */
const LIFT = 0.12;

function street(kit: Kit, n: number) {
  const { half, line } = STREETS[n];
  const rows = line.length;
  const side = (k: number): Spot => {
    const [a, b] = [line[Math.max(0, k - 1)], line[Math.min(rows - 1, k + 1)]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
  };
  const sides = line.map((_, k) => side(k));
  const spot = (k: number, off: number): Spot => [
    line[k][0] + sides[k][0] * off,
    line[k][1] + sides[k][1] * off,
  ];
  const high = (k: number, m: number) => PAVING[n][k * COLUMNS + m] + n * LIFT;
  const off = (m: number) => -half + (2 * half * m) / (COLUMNS - 1);
  const at = (k: number, m: number, dz = 0): Vec =>
    kit.at(...spot(k, off(m)), high(k, m) + dz);
  for (let k = 0; k < rows - 1; k++) {
    for (let m = 0; m < COLUMNS - 1; m++) {
      kit.quad(
        at(k, m),
        at(k + 1, m),
        at(k + 1, m + 1),
        at(k, m + 1),
        pickOf(ORE.slab, chance(k * 7 + n, m) * 99)
      );
    }
    // (un filet de cuivre au milieu, et la bordure là où la rue touche la terre)
    const mid = (COLUMNS - 1) / 2;
    const thin = (q: number, o: number) =>
      kit.at(...spot(q, o), high(q, mid) + 0.14);
    kit.quad(
      thin(k, -0.8),
      thin(k + 1, -0.8),
      thin(k + 1, 0.8),
      thin(k, 0.8),
      ORE.copperDark
    );
    for (const way of [-1, 1]) {
      const m = way < 0 ? 0 : COLUMNS - 1;
      if (
        ![k, k + 1].every((q) => openGround(spot(q, way * half), n, 0, false))
      ) {
        continue;
      }
      const edge = (q: number, more: number, dz: number) =>
        kit.at(...spot(q, way * (half + more)), high(q, m) + dz);
      kit.quad(
        edge(k, -0.4, 0.5),
        edge(k + 1, -0.4, 0.5),
        edge(k + 1, 2.6, 0.5),
        edge(k, 2.6, 0.5),
        k % 2 ? ORE.trim : ORE.trimDark
      );
      kit.quad(
        edge(k, 2.6, 0.5),
        edge(k + 1, 2.6, 0.5),
        edge(k + 1, 4, -8),
        edge(k, 4, -8),
        ORE.stones[k % 5]
      );
    }
  }
}

function square(kit: Kit) {
  const f = kit.frame(SQUARE.x, SQUARE.y, 0, SQUARE.z + 0.5);
  const parts = 24;
  const rings = [0, 11, 22, 24, 34, SQUARE.r];
  const at = (r: number, k: number, z = 0): Vec => {
    const a = (k / parts) * Math.PI * 2;
    return f(Math.cos(a) * r, Math.sin(a) * r, z);
  };
  for (let n = 1; n < rings.length; n++) {
    for (let k = 0; k < parts; k++) {
      kit.quad(
        at(rings[n - 1], k),
        at(rings[n], k),
        at(rings[n], k + 1),
        at(rings[n - 1], k + 1),
        n === 3 ? ORE.copper : pickOf(ORE.slab, chance(n, k) * 99)
      );
    }
  }
  for (let k = 0; k < parts; k++) {
    const a = ((k + 0.5) / parts) * Math.PI * 2;
    const edge: Spot = [
      SQUARE.x + Math.cos(a) * (SQUARE.r + 1),
      SQUARE.y + Math.sin(a) * (SQUARE.r + 1),
    ];
    if (openGround(edge, -1, 0)) {
      kit.quad(
        at(SQUARE.r, k, 0.4),
        at(SQUARE.r, k + 1, 0.4),
        at(SQUARE.r + 3, k + 1, 0.4),
        at(SQUARE.r + 3, k, 0.4),
        k % 2 ? ORE.trim : ORE.trimDark
      );
      kit.quad(
        at(SQUARE.r + 3, k, 0.4),
        at(SQUARE.r + 3, k + 1, 0.4),
        at(SQUARE.r + 4, k + 1, -8),
        at(SQUARE.r + 4, k, -8),
        ORE.stones[k % 5]
      );
    }
  }
  // (le socle du Marteau : deux marches, une bande de cuivre)
  const g = kit.frame(...STATUE_AT, 0, SQUARE.z);
  const { r, high } = STATUE;
  kit.drum(g, [0, 0], [0, 3], r + 1, r + 1, 8, ORE.trimDark, ORE.trim);
  kit.drum(g, [0, 0], [3, high], r - 2, r - 3, 8, ORE.stones[2], ORE.trim);
  kit.drum(g, [0, 0], [high - 2.4, high - 1], r - 2, r - 2, 8, ORE.copper);
}

function quay(kit: Kit, line: (typeof QUAYS)[number], n: number) {
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1], line[k]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [sx, sy] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
    const at = (p: typeof a, off: number, dz: number) =>
      kit.at(p[0] + sx * off, p[1] + sy * off, p[2] + dz);
    for (const way of [-1, 1]) {
      const o = way * QUAY.half;
      for (const [z0, z1, tone] of [
        [-18, -6, 0],
        [-6, 0, 1],
        [0, QUAY.high - 1, 2],
      ]) {
        kit.quad(
          at(a, o, z0),
          at(b, o, z0),
          at(b, o, z1),
          at(a, o, z1),
          pickOf(ORE.stones, k + tone + n)
        );
      }
      const lip = way * (QUAY.half + 0.7);
      kit.quad(
        at(a, lip, QUAY.high - 1),
        at(b, lip, QUAY.high - 1),
        at(b, lip, QUAY.high),
        at(a, lip, QUAY.high),
        ORE.copperDark
      );
    }
    const lip = QUAY.half + 0.7;
    kit.quad(
      at(a, -lip, QUAY.high),
      at(b, -lip, QUAY.high),
      at(b, lip, QUAY.high),
      at(a, lip, QUAY.high),
      k % 2 ? ORE.copper : ORE.trim
    );
  }
  // (une borne à chaque bout)
  for (const [x, y, z] of [line[0], line.at(-1)]) {
    const f = kit.frame(x, y, 0, z);
    kit.drum(f, [0, 0], [-16, 8], 3, 2.6, 8, ORE.trimDark, ORE.trim);
    kit.drum(f, [0, 0], [8, 9.4], 3.2, 2.2, 8, ORE.copper);
  }
}

export const groundModel = (): BufferGeometry =>
  model(CITY, false, (kit) => {
    STREETS.forEach((_, n) => street(kit, n));
    square(kit);
    QUAYS.forEach((line, n) => quay(kit, line, n));
    for (const [x, y, z] of STREET_LANTERNS) {
      lantern(kit, kit.frame(x, y, 0, z), [0, 0]);
    }
  });
