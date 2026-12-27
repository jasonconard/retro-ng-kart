import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Vec } from "../../world/lowpoly";
import {
  chance,
  type Frame,
  type Kit,
  model,
  pickOf,
} from "../riviera/riviera-shapes";
import type { Spot } from "./foundry-layout";
import {
  bell,
  disc,
  flat,
  gear,
  lantern,
  masonry,
  ORE,
  ring,
} from "./foundry-shapes";
import { armsModel, moleModel, SHOULDER } from "./moles";
import {
  ahead,
  CANOPY,
  type CarKind,
  carPose,
  CROSSINGS,
  FLAT,
  FLOOR,
  HOUSE,
  pose,
  SIGNALS,
  STATION,
  STATION_BELL,
  TRACK,
} from "./train-layout";
import { PIERS, RAIL_STEP, RAILS } from "./train.data";

/** Le petit train, sa voie, ses viaducs de fer, sa gare : leurs modèles */

/** L'origine de ce qui ne bouge pas */
export const RAIL_ORIGIN: Spot = [25_100, 7290];

// ---- Les voitures : l'origine sur les rails, l'avant vers u ----

/** Les essieux (u) et le rayon de leurs roues */
export const AXLES: Record<CarKind, { at: readonly number[]; r: number }> = {
  engine: { at: [11.5, 2, -7.5], r: 4 },
  tender: { at: [6, -6], r: 3 },
  flat: { at: [16, 11, -11, -16], r: 2.4 },
  ore: { at: [8, -8], r: 3 },
};
export const CHIMNEY_TOP = { u: 13, z: 28 } as const;
const COUPLING = (kit: Kit, f: Frame, long: number, z = 3.4) => {
  for (const s of [-1, 1]) {
    kit.bar(f(s * (long - 1), 0, z), f(s * (long + 2.6), 0, z), 0.7, ORE.iron);
  }
};

const engine = (kit: Kit) => {
  const f = kit.frame(0, 0);
  const { b } = kit;
  kit.slab(
    f,
    [-20, 18],
    [-6.4, 6.4],
    [3.4, 5.4],
    ORE.iron,
    ORE.ironLight,
    true
  );
  COUPLING(kit, f, 20);
  // (la chaudière, ses cercles de laiton, sa porte)
  b.prism(f(-6, 0, 11.4), f(17, 0, 11.4), 5.4, 5.4, 14, ORE.copper);
  for (const u of [-3, 3, 9]) {
    b.prism(f(u, 0, 11.4), f(u + 1.1, 0, 11.4), 5.7, 5.7, 14, ORE.brass);
  }
  b.prism(
    f(16.6, 0, 11.4),
    f(19.4, 0, 11.4),
    5.9,
    5.7,
    14,
    ORE.iron,
    ORE.ironLight
  );
  const front: Frame = (s, o, h) => f(19.4 + o, s, h);
  ring(
    kit,
    front,
    [0, 11.4],
    [3.2, 4.2],
    [0, 0.6],
    ORE.brass,
    ORE.copperDark,
    14
  );
  // (son phare)
  b.prism(f(17, 0, 18.6), f(20.4, 0, 18.6), 1.9, 2.1, 10, ORE.brass);
  b.prism(
    f(20.4, 0, 18.6),
    f(20.7, 0, 18.6),
    1.7,
    1.7,
    10,
    ORE.white,
    ORE.white,
    true
  );
  // (la cheminée en tulipe, le dôme, le sifflet)
  kit.drum(f, [13, 0], [16, 23], 1.8, 2, 10, ORE.iron);
  kit.drum(f, [13, 0], [22.6, 26.6], 2, 3.7, 10, ORE.iron, ORE.coal);
  kit.drum(f, [13, 0], [26.2, 27.4], 3.9, 3.7, 10, ORE.brass, ORE.coal);
  kit.drum(f, [6, 0], [16, 19], 2.6, 2.4, 10, ORE.brass);
  b.blob(f(6, 0, 19), 2.4, 1.7, ORE.brass, 0.02);
  kit.drum(f, [0, 1.6], [16, 21], 0.5, 0.7, 6, ORE.brass);
  // (les cylindres, le chasse-pierres)
  for (const s of [-1, 1]) {
    b.prism(
      f(12.6, s * 7, 5.6),
      f(18, s * 7, 5.6),
      2,
      2,
      10,
      ORE.copperDark,
      ORE.brass
    );
    kit.bar(f(-6, s * 5.8, 14), f(15, s * 5.8, 14), 0.3, ORE.brass);
  }
  const nose: Vec = f(25, 0, 0.8);
  for (const s of [-1, 1]) {
    kit.quad(
      f(18, 0, 4.8),
      nose,
      f(18.6, s * 7.4, 0.8),
      f(18, s * 7.4, 4.8),
      ORE.copper
    );
    kit.tri(f(18, 0, 4.8), nose, f(18, 0, 0.8), ORE.copperDark);
  }
  // (la cabine : un muret, quatre montants, un toit bombé)
  kit.slab(f, [-19, -6], [-7.6, 7.6], [5, 6.4], ORE.woodDark, ORE.wood);
  for (const s of [-1, 1]) {
    kit.slab(
      f,
      [-19, -6],
      [s * 7.6 - 0.4, s * 7.6 + 0.4],
      [5, 12.4],
      ORE.copperDark,
      ORE.brass
    );
    for (const u of [-18.4, -6.8]) {
      kit.bar(f(u, s * 7.4, 12), f(u, s * 7.4, 21), 0.6, ORE.copper);
    }
  }
  kit.slab(f, [-6.6, -5.8], [-7.4, 7.4], [6, 14], ORE.copperDark, ORE.brass);
  const roof = [-8.8, -4.6, 0, 4.6, 8.8].map((v): Spot => [
    v,
    23.4 - (v * v) / 32,
  ]);
  for (let k = 1; k < roof.length; k++) {
    const [[v0, z0], [v1, z1]] = [roof[k - 1], roof[k]];
    kit.quad(
      f(-21, v0, z0),
      f(-4.4, v0, z0),
      f(-4.4, v1, z1),
      f(-21, v1, z1),
      k % 3 === 1 ? ORE.patina : "#6fae9c"
    );
    for (const u of [-21, -4.4]) {
      kit.quad(
        f(u, v0, z0),
        f(u, v1, z1),
        f(u, v1, 20.6),
        f(u, v0, 20.6),
        ORE.patina
      );
    }
  }
};
const tender = (kit: Kit) => {
  const f = kit.frame(0, 0);
  kit.slab(f, [-10.4, 10.4], [-6, 6], [3, 4.6], ORE.iron, ORE.iron, true);
  kit.slab(f, [-10, 10], [-7.4, 7.4], [4.4, 11.4], ORE.copper, ORE.coal, true);
  kit.slab(f, [-10.4, 10.4], [-7.8, 7.8], [10.6, 11.8], ORE.brass, ORE.coal);
  for (let k = 0; k < 9; k++) {
    kit.b.blob(
      f(-7 + 1.8 * k, (chance(k, 1) - 0.5) * 7, 12 + chance(k, 2) * 1.6),
      2.6,
      1.9,
      k % 2 ? ORE.coal : "#332d38",
      0.18
    );
  }
  COUPLING(kit, f, 10);
};
const flatCar = (kit: Kit) => {
  const f = kit.frame(0, 0);
  const { long, half } = FLAT;
  kit.slab(
    f,
    [-long + 1, long - 1],
    [-5, 5],
    [2.6, 4.4],
    ORE.iron,
    ORE.iron,
    true
  );
  kit.slab(
    f,
    [-long, long],
    [-half, half],
    [4.2, FLOOR - 0.3],
    ORE.copperDark,
    ORE.woodDark,
    true
  );
  const planks = 11;
  for (let k = 0; k < planks; k++) {
    const u = -long + 0.7 + (k * (long * 2 - 1.4)) / planks;
    kit.slab(
      f,
      [u + 0.15, u + (long * 2 - 1.4) / planks - 0.15],
      [-half + 1, half - 1],
      [FLOOR - 0.6, FLOOR - 0.05],
      ORE.woodDark,
      pickOf([ORE.wood, "#8c5a37", "#75482a"], k * 5 + 1)
    );
  }
  // (des chevrons de laiton : c'est là qu'on se pose)
  for (const s of [-1, 1]) {
    for (const u of [-8, 0, 8]) {
      kit.quad(
        f(u, s * 7, FLOOR + 0.06),
        f(u + 2, s * 7, FLOOR + 0.06),
        f(u + 5, 0, FLOOR + 0.06),
        f(u + 3, 0, FLOOR + 0.06),
        ORE.brass
      );
    }
  }
  COUPLING(kit, f, long);
};
const oreCar = (kit: Kit) => {
  const f = kit.frame(0, 0);
  kit.slab(f, [-13, 13], [-5, 5], [2.8, 4.6], ORE.iron, ORE.iron, true);
  // (une benne évasée)
  const box = (g: number): readonly Spot[] => [
    [-10 - g * 3, -5.4 - g * 3],
    [10 + g * 3, -5.4 - g * 3],
    [10 + g * 3, 5.4 + g * 3],
    [-10 - g * 3, 5.4 + g * 3],
  ];
  const [low, high] = [box(0), box(1)];
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4;
    kit.quad(
      f(...low[k], 4.6),
      f(...low[n], 4.6),
      f(...high[n], 12),
      f(...high[k], 12),
      ORE.patina
    );
    kit.bar(f(...high[k], 12), f(...high[n], 12), 0.6, ORE.brass);
    kit.bar(f(...low[k], 4.6), f(...high[k], 12), 0.6, ORE.copperDark);
  }
  for (let k = 0; k < 14; k++) {
    const [u, v] = [(chance(k, 3) - 0.5) * 20, (chance(k, 4) - 0.5) * 11];
    const hot = k % 5 === 0;
    kit.b.blob(
      f(u, v, 11.6 + (1 - Math.abs(u) / 13) * 2.4),
      3,
      2.2,
      hot ? ORE.hot : pickOf([ORE.copperDark, "#6b4a3c", ORE.ironLight], k),
      0.2
    );
  }
  COUPLING(kit, f, 13);
};
const DRAW: Record<CarKind, (kit: Kit) => void> = {
  engine,
  tender,
  flat: flatCar,
  ore: oreCar,
};
export const carModel = (kind: CarKind): BufferGeometry =>
  model([0, 0], false, DRAW[kind]);

/** Un essieu de rayon 1 et ses deux roues à rayons (le centre à l'origine) */
export const axleModel = (): BufferGeometry =>
  model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    for (const side of [-1, 1]) {
      const g: Frame = (s, o, h) => f(s, side * (TRACK.rail - 0.3 + o), h);
      ring(kit, g, [0, 0], [0.74, 1], [0, 0.9], ORE.iron, ORE.ironLight, 14);
      disc(kit, g, [0, 0], 0.26, 1, ORE.brass, false, 8);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        kit.quad(
          g(-s * 0.07, 0.5, c * 0.07),
          g(s * 0.07, 0.5, -c * 0.07),
          g(c * 0.8 + s * 0.07, 0.5, s * 0.8 - c * 0.07),
          g(c * 0.8 - s * 0.07, 0.5, s * 0.8 + c * 0.07),
          ORE.copper
        );
      }
    }
  });
/** Les deux bielles de la locomotive : l'origine au moyeu du milieu */
export const rodModel = (): BufferGeometry =>
  model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    for (const s of [-1, 1]) {
      kit.slab(
        f,
        [-10.4, 10.4],
        [s * 6.2 - 0.35, s * 6.2 + 0.35],
        [-0.6, 0.6],
        ORE.brass,
        ORE.white,
        true
      );
    }
  });

/** La taupe qui conduit : une main sur la manette */
export function driverModel(): BufferGeometry {
  const parts = [moleModel(false), armsModel("lever", false)];
  parts[1].rotateY(-0.3).translate(0, 0, SHOULDER);
  const all = mergeGeometries(parts);
  for (const part of parts) {
    part.dispose();
  }
  return all;
}
/** Une bouffée de vapeur */
export const puffModel = (): BufferGeometry =>
  model([0, 0], false, (kit) => {
    kit.b.blob([0, 0, 0], 0.85, 0.8, "#d9d3dd", 0.04);
    kit.b.blob([0.6, 0.25, 0.2], 0.6, 0.55, "#e6e1ea", 0.04);
    kit.b.blob([-0.5, 0.35, 0.25], 0.58, 0.52, "#e0dae4", 0.04);
    kit.b.blob([0, -0.5, 0.35], 0.6, 0.55, "#ebe6ee", 0.04);
  });

// ---- La voie ----

/** Plus haut que ça, le remblai de pierre devient un pont de fer */
const TRUSS = 13.5;

interface Rib {
  /** (de l'axe vers la droite, hauteur) → le point */
  at: (off: number, z: number) => Vec;
  z: number;
  ground: number;
}
const ribs = (kit: Kit): Rib[] =>
  RAILS.map(([x, y, z, ground], k) => {
    const [px, py] = RAILS[(k + RAILS.length - 1) % RAILS.length];
    const [nx, ny] = RAILS[(k + 1) % RAILS.length];
    const long = Math.hypot(nx - px, ny - py);
    const [sx, sy] = [-(ny - py) / long, (nx - px) / long];
    return { at: (off, h) => kit.at(x + sx * off, y + sy * off, h), z, ground };
  });

export const trackModel = (far: boolean): BufferGeometry =>
  model(RAIL_ORIGIN, far, (kit) => {
    const all = ribs(kit);
    const { half, rail } = TRACK;
    const hop = far ? 4 : 1;
    const crossing = (k: number) =>
      CROSSINGS.some((s) => {
        const off = ahead(s, k * RAIL_STEP);
        return off < 25 || off > RAILS.length * RAIL_STEP - 25;
      });
    for (let k = 0; k < all.length; k += hop) {
      const [p, q] = [all[k], all[(k + hop) % all.length]];
      const high = Math.min(p.z - p.ground, q.z - q.ground);
      const band = (
        [o0, d0]: Spot,
        [o1, d1]: Spot,
        color: string,
        base = false
      ) =>
        kit.quad(
          p.at(o0, p.z + d0),
          q.at(o0, q.z + d0),
          q.at(o1, base ? Math.min(q.z, q.ground) + d1 : q.z + d1),
          p.at(o1, base ? Math.min(p.z, p.ground) + d1 : p.z + d1),
          color
        );
      const bridge = high > TRUSS;
      const bank = !bridge && Math.max(p.z - p.ground, q.z - q.ground) > 3;
      const bed = pickOf(bridge ? ["#4a3a38", "#51403c"] : ORE.slab, k * 7 + 2);
      const wide = bridge || bank ? half : 8.4;
      band([-wide, -0.7], [wide, -0.7], bed);
      for (const s of [-1, 1]) {
        if (bridge) {
          // (la poutre de cuivre, son rebord, son dessous)
          band(
            [s * half, 1.7],
            [s * half, -4.4],
            k % 4 < 2 ? ORE.copper : "#c06e37"
          );
          band([s * (half - 1.4), 1.7], [s * half, 1.7], ORE.brass);
          band(
            [s * (half - 1.4), 1.7],
            [s * (half - 1.4), -0.6],
            ORE.copperDark
          );
        } else if (bank) {
          band(
            [s * half, -0.7],
            [s * (half + 0.6), -8],
            pickOf(ORE.stones, k * 3),
            true
          );
          band([s * (half - 1.6), -0.55], [s * half, -0.55], ORE.trim);
        } else {
          band([s * wide, -0.7], [s * (wide + 4), -2.4], ORE.trimDark, true);
        }
      }
      if (far) {
        continue;
      }
      if (bridge) {
        band([-half, -4.4], [half, -4.4], "#7a4030");
        // (le treillis)
        for (const s of [-8, 8]) {
          kit.bar(p.at(s, p.z - 12), q.at(s, q.z - 12), 0.7, ORE.iron);
          kit.bar(
            k % 2 ? p.at(s, p.z - 4) : p.at(s, p.z - 12),
            k % 2 ? q.at(s, q.z - 12) : q.at(s, q.z - 4),
            0.55,
            ORE.copperDark
          );
        }
        if (k % 2) {
          kit.bar(p.at(-8, p.z - 12), p.at(8, p.z - 12), 0.5, ORE.iron);
        }
      }
      for (const s of [-1, 1]) {
        const [a, b] = [s * rail - 0.5, s * rail + 0.5];
        band([a, 0], [b, 0], "#a9a4b4");
        band([a, 0], [a, -0.7], ORE.ironLight);
        band([b, 0], [b, -0.7], ORE.ironLight);
      }
      // (une traverse ; au passage à niveau, un plancher)
      const deep = crossing(k) ? 1 : 0.36;
      const mix = (off: number, dz: number): Vec => {
        const [a, b] = [p.at(off, p.z + dz), q.at(off, q.z + dz)];
        return [0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * deep) as Vec;
      };
      const span = crossing(k) ? 3.9 : 7;
      const top = crossing(k) ? -0.12 : -0.3;
      const wood = pickOf([ORE.wood, ORE.woodDark, "#6d4429"], k);
      kit.quad(
        p.at(-span, p.z + top),
        mix(-span, top),
        mix(span, top),
        p.at(span, p.z + top),
        wood
      );
      if (!crossing(k)) {
        kit.quad(
          p.at(-span, p.z + top),
          p.at(span, p.z + top),
          p.at(span, p.z - 0.8),
          p.at(-span, p.z - 0.8),
          ORE.woodDark
        );
      }
    }
    for (const k of PIERS) {
      const { at, z, ground } = all[k];
      for (const s of [-1, 1]) {
        kit.bar(
          at(s * 8, z - 4),
          at(s * 8.6, ground - 8),
          1.5,
          ORE.iron,
          far ? 3 : 6
        );
        if (!far) {
          kit.bar(
            at(s * 8.5, ground + 1.6),
            at(s * 8.6, ground - 8),
            2.4,
            ORE.trim,
            6
          );
        }
      }
      if (!far && z - ground > 8) {
        kit.bar(at(-8, z - 5), at(8.4, ground + 2), 0.5, ORE.copperDark);
        kit.bar(at(8, z - 5), at(-8.4, ground + 2), 0.5, ORE.copperDark);
      }
    }
    if (!far) {
      for (const [x, y, z] of SIGNALS) {
        signal(kit, kit.frame(x, y, signalWay(x, y), z));
      }
    }
  });

/** Un feu regarde le long de sa route : en travers de la voie */
function signalWay(x: number, y: number): number {
  const s = CROSSINGS.reduce((best, one) => {
    const far = (c: number) => {
      const { x: px, y: py } = carPose(c, 8, pose());
      return Math.hypot(px - x, py - y);
    };
    return far(one) < far(best) ? one : best;
  });
  return carPose(s, 8, pose()).way;
}
/** Les deux lampes d'un feu, à cette hauteur, de part et d'autre du mât */
const LAMP = { u: 2.6, z: 15 } as const;
function signal(kit: Kit, f: Frame) {
  kit.drum(f, [0, 0], [-3, 2], 1.7, 1.3, 6, ORE.trim);
  kit.drum(f, [0, 0], [1.6, 21], 0.6, 0.6, 6, ORE.iron);
  kit.slab(
    f,
    [-4.4, 4.4],
    [-0.6, 0.6],
    [LAMP.z - 0.5, LAMP.z + 0.5],
    ORE.iron,
    ORE.iron,
    true
  );
  for (const s of [-1, 1]) {
    kit.b.prism(
      f(s * LAMP.u, -0.9, LAMP.z),
      f(s * LAMP.u, 0.9, LAMP.z),
      1.9,
      1.9,
      9,
      ORE.coal
    );
    // (la croix)
    kit.quad(
      f(-4, s * 0.7, 18 + s * 2.4),
      f(4, s * 0.7, 18 - s * 2.4),
      f(4, s * 0.7, 19.4 - s * 2.4),
      f(-4, s * 0.7, 19.4 + s * 2.4),
      s > 0 ? ORE.white : ORE.hot
    );
  }
}
/** Les lampes rouges d'un passage, un côté puis l'autre (allumées) */
export const blinkModel = (crossing: number, side: number): BufferGeometry =>
  model(RAIL_ORIGIN, false, (kit) => {
    for (const [x, y, z] of SIGNALS.slice(crossing * 2, crossing * 2 + 2)) {
      const f = kit.frame(x, y, signalWay(x, y), z);
      kit.b.prism(
        f(side * LAMP.u, -1.3, LAMP.z),
        f(side * LAMP.u, 1.3, LAMP.z),
        1.5,
        1.5,
        9,
        "#ff3b2e",
        "#ff6a54",
        true
      );
    }
  });

// ---- La gare ----

export const stationModel = (far: boolean): BufferGeometry =>
  model(RAIL_ORIGIN, far, (kit) => {
    const { x, y, way, long, from, to, ramp, top, ground } = STATION;
    const f = kit.frame(x, y, way, 0);
    // (le quai, sa bordure de laiton, ses deux rampes)
    kit.slab(
      f,
      [-long, long],
      [from, to],
      [ground - 5, top - 0.1],
      ORE.trimDark,
      ORE.slab[1]
    );
    if (!far) {
      const tiles = 16;
      for (let k = 0; k < tiles; k++) {
        for (let n = 0; n < 3; n++) {
          const u = -long + ((long * 2) / tiles) * k;
          const v = from + 2 + n * 8.4;
          kit.quad(
            f(u + 0.3, v, top),
            f(u + (long * 2) / tiles - 0.3, v, top),
            f(u + (long * 2) / tiles - 0.3, v + 8, top),
            f(u + 0.3, v + 8, top),
            pickOf(ORE.slab, chance(k, n) * 9)
          );
        }
      }
      kit.quad(
        f(-long, from, top + 0.05),
        f(long, from, top + 0.05),
        f(long, from + 1.6, top + 0.05),
        f(-long, from + 1.6, top + 0.05),
        ORE.brass
      );
    }
    for (const s of [-1, 1]) {
      const [a, b] = [s * long, s * (long + ramp)];
      kit.quad(
        f(a, from, top - 0.1),
        f(a, to, top - 0.1),
        f(b, to, ground),
        f(b, from, ground),
        ORE.slab[0]
      );
      for (const v of [from, to]) {
        kit.quad(
          f(a, v, top - 0.1),
          f(b, v, ground),
          f(b, v, ground - 5),
          f(a, v, ground - 5),
          ORE.trimDark
        );
      }
    }
    house(kit, kit.frame(x, y, way, ground));
    canopy(kit, kit.frame(x, y, way, top));
    if (far) {
      return;
    }
    const q = kit.frame(x, y, way, top);
    for (const u of [-66, 0]) {
      lantern(kit, q, [u, 38]);
    }
    // (des bancs, des caisses, une malle)
    for (const u of [-32, 30]) {
      kit.slab(
        q,
        [u - 6, u + 6],
        [36, 38.6],
        [2.2, 3],
        ORE.wood,
        ORE.wood,
        true
      );
      for (const s of [-1, 1]) {
        kit.slab(
          q,
          [u + s * 4 - 0.4, u + s * 4 + 0.4],
          [36.2, 38.4],
          [-0.2, 2.4],
          ORE.iron
        );
      }
    }
    // (le portique de la cloche)
    const { u, v } = STATION_BELL;
    for (const s of [-1, 1]) {
      kit.bar(q(u, v + s * 4, -0.3), q(u, v + s * 4, 14), 0.7, ORE.wood);
    }
    kit.slab(
      q,
      [u - 0.9, u + 0.9],
      [v - 5.4, v + 5.4],
      [13.6, 15.2],
      ORE.woodDark,
      ORE.wood,
      true
    );
  });

function house(kit: Kit, f: Frame) {
  const { u: mid, half, from, to, high } = HOUSE;
  const [u0, u1] = [mid - half, mid + half];
  const wall = (g: Frame, [a, b]: Spot, seed: number) =>
    masonry(kit, g, [a, b], flat(-5), flat(high), { seed });
  // (o : vers le dehors)
  const front: Frame = (s, o, h) => f(s, from - o, h);
  const back: Frame = (s, o, h) => f(s, to + o, h);
  const left: Frame = (s, o, h) => f(u0 - o, s, h);
  const right: Frame = (s, o, h) => f(u1 + o, s, h);
  wall(front, [u0, u1], 1);
  wall(back, [u0, u1], 2);
  wall(left, [from, to], 3);
  wall(right, [from, to], 4);
  // (le toit de cuivre patiné : deux pans, deux pignons)
  const ridge = (from + to) / 2;
  const [eave, top] = [high - 1, high + 17];
  const strips = kit.far ? 1 : 9;
  for (let k = 0; k < strips; k++) {
    const [a, b] = [k, k + 1].map((n) => u0 - 4 + ((u1 - u0 + 8) * n) / strips);
    const tone = k % 2 ? ORE.patina : "#64a792";
    kit.quad(
      f(a, from - 5, eave),
      f(b, from - 5, eave),
      f(b, ridge, top),
      f(a, ridge, top),
      tone
    );
    kit.quad(
      f(a, to + 5, eave),
      f(b, to + 5, eave),
      f(b, ridge, top),
      f(a, ridge, top),
      tone
    );
  }
  for (const u of [u0, u1]) {
    kit.tri(
      f(u, from, high),
      f(u, to, high),
      f(u, ridge, top - 0.8),
      ORE.stones[2]
    );
  }
  kit.bar(
    f(u0 - 4.4, ridge, top + 0.3),
    f(u1 + 4.4, ridge, top + 0.3),
    0.9,
    ORE.brass,
    kit.far ? 3 : 6
  );
  if (kit.far) {
    return;
  }
  const opening = (
    g: Frame,
    s: number,
    w: number,
    z0: number,
    z1: number,
    id: number
  ) => {
    kit.panel(
      g,
      [s - w - 1.2, s + w + 1.2],
      0.4,
      [z0 - 1.2, z1 + 1.2],
      ORE.trim
    );
    kit.window(id, () =>
      kit.panel(g, [s - w, s + w], 0.8, [z0, z1], ORE.glass)
    );
    kit.panel(g, [s - 0.4, s + 0.4], 1.2, [z0, z1], ORE.woodDark);
  };
  for (const [n, s] of [mid - 25, mid - 13, mid + 13, mid + 25].entries()) {
    opening(front, s, 3.6, 11, 21, n);
    opening(back, s, 3.6, 9, 19, n + 4);
  }
  for (const [n, g] of [left, right].entries()) {
    opening(g, ridge, 4, 9, 20, n + 9);
  }
  // (la porte, l'horloge au pignon de la façade)
  kit.panel(front, [mid - 6, mid + 6], 0.4, [-1, 20], ORE.trim);
  kit.panel(front, [mid - 4.6, mid + 4.6], 0.8, [-1, 18.4], ORE.copperDark);
  kit.panel(front, [mid - 0.3, mid + 0.3], 1.2, [-1, 18.4], ORE.coal);
  const clock: Frame = (s, o, h) => f(mid + s, from - 6 - o, h);
  kit.slab(
    f,
    [mid - 9, mid + 9],
    [from - 6, ridge],
    [high - 2, high + 15],
    ORE.trimDark,
    ORE.patina
  );
  ring(
    kit,
    clock,
    [0, high + 7],
    [5.6, 7],
    [-0.4, 1],
    ORE.brass,
    ORE.copperDark,
    16
  );
  kit.window(12, () =>
    disc(kit, clock, [0, high + 7], 5.8, 0.5, ORE.white, false, 16)
  );
  kit.quad(
    clock(-0.4, 0.9, high + 6.6),
    clock(0.4, 0.9, high + 6.6),
    clock(0.3, 0.9, high + 11.4),
    clock(-0.3, 0.9, high + 11.4),
    ORE.coal
  );
  kit.quad(
    clock(0, 0.9, high + 6.6),
    clock(0, 0.9, high + 7.4),
    clock(3.6, 0.9, high + 5.6),
    clock(3.6, 0.9, high + 5),
    ORE.coal
  );
  // (la cheminée)
  kit.slab(
    f,
    [u1 - 13, u1 - 6],
    [ridge + 5, ridge + 12],
    [high + 4, high + 25],
    ORE.stones[1],
    ORE.coal
  );
  kit.slab(
    f,
    [u1 - 14, u1 - 5],
    [ridge + 4, ridge + 13],
    [high + 21, high + 23.4],
    ORE.trim,
    ORE.trim,
    true
  );
}

function canopy(kit: Kit, q: Frame) {
  const { at, v, high } = CANOPY;
  const [u0, u1] = [at[0] - 8, at.at(-1) + 1];
  const out = 19;
  const strips = kit.far ? 1 : 10;
  for (let k = 0; k < strips; k++) {
    const [a, b] = [k, k + 1].map((n) => u0 + ((u1 - u0) * n) / strips);
    kit.quad(
      q(a, out, high + 2.6),
      q(b, out, high + 2.6),
      q(b, v + 6, high),
      q(a, v + 6, high),
      k % 2 ? ORE.copper : ORE.copperLight
    );
    kit.quad(
      q(a, out, high + 2.6),
      q(b, out, high + 2.6),
      q(b, out, high + 0.4),
      q(a, out, high + 0.4),
      ORE.brass
    );
  }
  if (kit.far) {
    return;
  }
  for (const u of at) {
    kit.drum(q, [u, v], [-0.3, 2.4], 1.6, 1.2, 8, ORE.brass);
    kit.drum(q, [u, v], [2, high + 0.2], 0.8, 0.7, 8, ORE.iron);
    kit.bar(q(u, v, high - 9), q(u, out + 2, high + 2), 0.5, ORE.iron);
  }
  const sign: Frame = (s, o, h) => q(u1 - 4, 27 + s, high - 5 + h);
  gear(kit, sign, 4.4, 10, ORE.brass, 1);
}
/** La cloche du départ : l'origine à sa suspension */
export const callBellModel = (): BufferGeometry =>
  model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    bell(kit, f, [0, 0], -6.6, 3.8);
    kit.bar(f(0, 0, -1.6), f(0, 0, 0.6), 0.6, ORE.iron);
  });
