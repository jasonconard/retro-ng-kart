import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { lowPoly } from "../progression/climb-models";
import { TRESTLES } from "./coaster-posts";
import { RAIL, type RailPose, STATION, besideRail } from "./coaster-track";
import { FLOOR, KERMESSE } from "./kermesse-layout";
import {
  BULBS,
  CREAM,
  type Frame,
  RED,
  RUBBER,
  TAU,
  TIN,
  WOOD,
  WOOD_DARK,
  YELLOW,
  bar,
  bulb,
  face,
  slab,
  tyre,
  write,
} from "./kermesse-parts";

/** Les modèles du Grand Tour (coaster-track.ts), autour du milieu de la kermesse */

const spot = (pose: RailPose, off: number, up: number): Vec => {
  const { x, y, h } = besideRail(pose, off, up);
  return [x - KERMESSE.x, KERMESSE.y - y, h];
};
/** Les rails, de part et d'autre de l'axe (px) ; une traverse */
const GAUGE = 3.6;
const TIE = 5.2;

/** Une bande plate, vue des deux côtés */
function strip(b: LowPolyBuilder, p: readonly Vec[], color: string) {
  const [o, q, r, s] = p;
  for (const quad of [
    [o, q, r, s],
    [s, r, q, o],
  ]) {
    b.tri(quad[0], quad[1], quad[2], color);
    b.tri(quad[0], quad[2], quad[3], color);
  }
}

export function railModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const step = far ? 16 : 5;
    const n = RAIL.length;
    for (let k = 0; k < n; k += step) {
      const [a, c] = [RAIL[k], RAIL[(k + step) % n < step ? 0 : k + step]];
      if (far) {
        strip(
          b,
          [spot(a, -5, 0), spot(c, -5, 0), spot(c, 5, 0), spot(a, 5, 0)],
          RED
        );
        continue;
      }
      // (la poutre dessous, deux rails, une traverse sur deux)
      bar(b, spot(a, 0, -2.6), spot(c, 0, -2.6), 1.1, RED, 3);
      for (const side of [-1, 1]) {
        bar(
          b,
          spot(a, side * GAUGE, -0.4),
          spot(c, side * GAUGE, -0.4),
          0.55,
          TIN[2],
          3
        );
      }
      const e = RAIL[(k + 1) % n];
      strip(
        b,
        [
          spot(a, -TIE, -1),
          spot(e, -TIE, -1),
          spot(e, TIE, -1),
          spot(a, TIE, -1),
        ],
        WOOD[(k / step) % 3]
      );
      if (k % (step * 3) === 0) {
        const side = k % (step * 6) ? 1 : -1;
        bulb(
          b,
          spot(a, side * (TIE + 0.6), -0.8),
          0.9,
          BULBS[(k / step) % BULBS.length]
        );
      }
    }
  });
}

export function trestleModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, one] of TRESTLES.entries()) {
      if (far && k % 3) {
        continue;
      }
      const pose: RailPose = { ...one, slope: 0, speed: 0 };
      const tops = [-1, 1].map((s) => spot(pose, s * 2.6, -3));
      const feet = one.feet.map(({ x, y }): Vec => [
        x - KERMESSE.x,
        KERMESSE.y - y,
        FLOOR - 3,
      ]);
      const color = far ? WOOD[1] : WOOD[k % 3];
      for (const s of [0, 1]) {
        bar(b, feet[s], tops[s], far ? 1.6 : 1.3, color, far ? 3 : 4);
      }
      if (far) {
        continue;
      }
      // (une croix par étage)
      const tall = one.h - FLOOR;
      const floors = Math.max(1, Math.round(tall / 34));
      const at = (s: number, t: number): Vec =>
        feet[s].map((v, i) => v + (tops[s][i] - v) * t) as Vec;
      for (let j = 0; j < floors; j++) {
        const [t0, t1] = [(j + 0.15) / floors, (j + 0.92) / floors];
        bar(b, at(0, t0), at(1, t1), 0.6, WOOD_DARK, 3);
        bar(b, at(1, t0), at(0, t1), 0.6, WOOD_DARK, 3);
      }
    }
  });
}

/** Un cadre posé à la gare : u dans le sens de la voie, v à sa droite, z du fond */
const dock: Frame = (u, v, z) => {
  const [s, c] = [Math.sin(STATION.way), Math.cos(STATION.way)];
  const [x, y] = [STATION.x + s * u - c * v, STATION.y + c * u + s * v];
  return [x - KERMESSE.x, KERMESSE.y - y, FLOOR + z];
};
/** Le quai : à gauche de la voie, au ras du sol (le kart y roule) */
export const QUAY = { from: -34, to: 34, near: -8, far: -38 } as const;

export function stationModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const { from, to, near, far: edge } = QUAY;
    for (let k = 0; k < (far ? 1 : 6); k++) {
      const wide = (near - edge) / (far ? 1 : 6);
      slab(
        b,
        dock,
        [from, to],
        [edge + k * wide, edge + (k + 1) * wide - (far ? 0 : 0.5)],
        [-1, 0.5 + (k % 2) * 0.06],
        WOOD[k % 3]
      );
    }
    // L'enseigne, en travers de la voie et du quai
    const posts = [edge - 2, 9] as const;
    for (const v of posts) {
      bar(b, dock(0, v, -2), dock(0, v, 39), 1.7, WOOD[0], far ? 3 : 6);
    }
    const sign: Frame = (u, v, z) => dock(-v, u, z);
    const mid = (posts[0] + posts[1]) / 2;
    slab(
      b,
      sign,
      [posts[0] - 3, posts[1] + 3],
      [-1.2, 1.2],
      [27, 38],
      RED,
      WOOD_DARK
    );
    if (far) {
      return;
    }
    for (const side of [1, -1] as const) {
      write(b, sign, "GRAND TOUR", [mid, side * 1.6, 30], 5, side, CREAM);
      for (let k = 0; k <= 12; k++) {
        bulb(
          b,
          sign(
            posts[0] - 3 + (k * (posts[1] - posts[0] + 6)) / 12,
            side * 2,
            38.6
          ),
          0.9,
          BULBS[k % BULBS.length]
        );
      }
    }
    // Une rambarde côté voie, ouverte au milieu ; deux pneus au bout du quai
    for (const [u0, u1] of [
      [from, -11],
      [11, to],
    ]) {
      bar(b, dock(u0, near, 5.4), dock(u1, near, 5.4), 0.6, YELLOW, 4);
      for (const u of [u0, (u0 + u1) / 2, u1]) {
        bar(b, dock(u, near, 0), dock(u, near, 5.6), 0.6, YELLOW, 4);
      }
    }
    for (const u of [from, to]) {
      tyre(b, dock, [u, edge, 0.4], 4, 3, "z", RED, 10, true);
    }
  });
}

/** Le chariot où le kart se pose : une planche, quatre galets, un pare-chocs de pneu */
export function sledModel(): BufferGeometry {
  return lowPoly((b) => {
    const at: Frame = (u, v, z) => [u, -v, z];
    for (const v of [-GAUGE, GAUGE]) {
      slab(b, at, [-4, 7.5], [v - 0.6, v + 0.6], [-0.2, 0.7], YELLOW);
    }
    for (const u of [-3, 2, 6.5]) {
      slab(b, at, [u - 0.6, u + 0.6], [-GAUGE, GAUGE], [-0.2, 0.6], WOOD[0]);
    }
    slab(b, at, [7.5, 9], [-3.4, 3.4], [0, 1.8], RUBBER);
    for (const u of [-2.5, 6]) {
      for (const v of [-GAUGE, GAUGE]) {
        tyre(b, at, [u, v, -0.4], 1.3, 1.2, "v", RED, 6);
      }
    }
  });
}

/** Un anneau à attraper, debout en travers de la voie (elle va vers x) */
export function ringModel(): BufferGeometry {
  return lowPoly((b) => {
    const sides = 10;
    const at = (k: number, r: number, x: number): Vec => {
      const a = (k / sides) * TAU;
      return [x, Math.cos(a) * r, Math.sin(a) * r];
    };
    const core = (k: number): Vec => at(k + 0.5, 5, 0);
    for (let k = 0; k < sides; k++) {
      for (const x of [-0.8, 0.8]) {
        for (const r of [4.1, 5.9]) {
          face(
            b,
            [at(k, 5, x), at(k + 1, 5, x), at(k + 1, r, 0), at(k, r, 0)],
            core(k),
            r > 5 ? "#ffc93a" : "#ffe58a",
            true
          );
        }
      }
    }
  });
}

// ---- La cascade qu'on longe par derrière ----

/**
 * La chute de l'étang tombe sur une corniche au-dessus de la voie ; elle repart de son
 * bord en rideau : le kart passe entre le rideau et la falaise
 */
const NEAR_FALL = RAIL.reduce(
  (best, one, k) =>
    Math.hypot(one.x - 12_366, one.y - 21_574) <
    Math.hypot(RAIL[best].x - 12_366, RAIL[best].y - 21_574)
      ? k
      : best,
  0
);
/** Du bord (à gauche de la voie) à la falaise, sur cette longueur (px) */
const LEDGE = { near: -21, far: 78, half: 34, z: FLOOR + 122 } as const;
const shelf = (u: number, v: number) => {
  const { x, y, way } = RAIL[NEAR_FALL];
  const [s, c] = [Math.sin(way), Math.cos(way)];
  return { x: x + s * u - c * v, y: y + c * u + s * v };
};

export const FALLS = {
  top: LEDGE.z + 1,
  foot: 14,
  drops: Array.from({ length: 84 }, (_, k) => {
    const u = -LEDGE.half + 5 + ((k * 0.618) % 1) * (LEDGE.half - 5) * 2;
    return {
      ...shelf(u, LEDGE.near - 2 + ((k * 0.37) % 1) * 3),
      from: (k * 0.7548) % 1,
    };
  }),
  foam: Array.from({ length: 16 }, (_, k) => ({
    ...shelf(
      -LEDGE.half + ((k + 0.5) / 16) * LEDGE.half * 2,
      LEDGE.near - 2 + ((k * 0.43) % 1) * 7
    ),
    from: (k * 0.618) % 1,
    size: 3.4 + ((k * 0.31) % 1) * 2.6,
  })),
};

export function ledgeModel(): BufferGeometry {
  return lowPoly((b) => {
    const at: Frame = (u, v, z) => {
      const { x, y } = shelf(u, v);
      return [x - KERMESSE.x, KERMESSE.y - y, z];
    };
    const rock = ["#8f7a68", "#a18a74", "#7d6a5b"];
    const steps = 5;
    // (cinq blocs de roche côte à côte, leurs bords inégaux, plus épais vers la falaise)
    for (let k = 0; k < steps; k++) {
      const wide = (LEDGE.half * 2 + 14) / steps;
      const u0 = -LEDGE.half - 7 + k * wide;
      const out = LEDGE.near + ((k * 37) % 5);
      const drop = 9 + ((k * 23) % 6);
      slab(
        b,
        at,
        [u0, u0 + wide + 0.5],
        [out, LEDGE.far],
        [LEDGE.z - drop, LEDGE.z - ((k * 13) % 3)],
        rock[k % 3]
      );
      slab(
        b,
        at,
        [u0 + 2, u0 + wide - 1],
        [LEDGE.near + 44, LEDGE.far],
        [LEDGE.z - drop - 20, LEDGE.z - drop],
        rock[(k + 1) % 3]
      );
    }
    slab(
      b,
      at,
      [-LEDGE.half + 4, LEDGE.half - 4],
      [LEDGE.near - 1, LEDGE.far],
      [LEDGE.z - 2, LEDGE.z + 0.8],
      "#8fd4ea"
    );
  });
}

/** Un filet d'eau, vu des deux côtés */
export function dropModel(): BufferGeometry {
  return lowPoly((b) => {
    const { way } = RAIL[NEAR_FALL];
    const [s, c] = [Math.sin(way), Math.cos(way)];
    const at = (u: number, z: number): Vec => [s * u, -c * u, z];
    strip(b, [at(-1.7, 0), at(1.7, 0), at(1.1, -19), at(-1.1, -19)], "#c9f0f8");
    strip(b, [at(-0.5, -2), at(2.2, -5), at(1.8, -13), at(0, -15)], "#f3fdff");
  });
}

export function foamModel(): BufferGeometry {
  return lowPoly((b) => {
    bulb(b, [0, 0, 0], 1, "#f3fdff");
  });
}
