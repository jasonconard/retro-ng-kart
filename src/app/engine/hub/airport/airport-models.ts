import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel, type VillagerLook } from "../hub-props";
import {
  type Frame,
  TAU,
  bar,
  face,
  slab,
  write,
} from "../kermesse/kermesse-parts";
import { lowPoly } from "../progression/climb-models";
import {
  ARCH,
  BELTS,
  CLOCK,
  CORNER,
  FLAGS,
  HALL,
  HANGAR,
  LAND,
  LEVEL,
  MID,
  type Parked,
  PLANES,
  RUNWAY,
  STAIRS,
  TANKER,
  TARGET,
  TAXIS,
  TOWER,
  TRAIN,
  TUGS,
  WINDSOCK,
  archTop,
  hallAt,
  hangarTop,
  spotOf,
} from "./airport-layout";

/** Les modèles de l'aéroport, autour de son milieu (x vers l'est, y vers le nord) */

const WHITE = ["#fbf7ec", "#f4eee0", "#fffdf5"];
const SHADE = "#d9d2c1";
const GLASS = ["#6fc9d2", "#5fbac8", "#86d8da", "#4fa9bb"];
const PINK = "#ff6fa8";
const CYAN = "#5fe6ea";
const ORANGE = ["#ee8145", "#e27337"];
const CREAM = ["#f7ecd2", "#efe2c4"];
const INK = "#35405a";
const METAL = ["#b9c2c9", "#a3adb6"];
const TYRE = "#2c2d35";
const YELLOW = "#f2c13c";
const CASES = [
  "#c8453d",
  "#3f86c0",
  "#e8b13a",
  "#5a9c5f",
  "#8a5db0",
  "#8a5a36",
];

const here = (x: number, y: number, z: number): Vec => [
  x - MID.x,
  MID.y - y,
  LEVEL + z,
];
/** Un objet garé : (u vers l'avant, v à droite, z) */
const parked =
  (one: Parked): Frame =>
  (u, v, z) =>
    here(...spotOf(one, u, v), z);
/** L'aérogare et ses enseignes : u vers le nord, v vers l'est */
const hall: Frame = (u, v, z) => here(HALL.x + v, HALL.y - u, z);

// ---- L'aérogare ----

/** Une aile : murs de verre entre deux bandeaux blancs, un toit mince qui se relève */
function wing(b: LowPolyBuilder, s: 1 | -1, slices: number, far: boolean) {
  const step = (HALL.long - HALL.gate) / slices;
  const at = (n: number, off: number, z: number): Vec => {
    const v = HALL.gate + n * step;
    const { x, half } = hallAt(v);
    const across =
      Math.abs(off) <= 1
        ? off * half
        : Math.sign(off) * (half + Math.abs(off) - 1);
    return here(x + across, HALL.y - s * v, z);
  };
  const top = (n: number) => hallAt(HALL.gate + n * step).top;
  for (let n = 0; n < slices; n++) {
    const core = at(n + 0.5, 0, 20);
    for (const side of [-1, 1]) {
      const strip = (
        z0: number,
        z1: number,
        color: string,
        out = 1,
        bright = false
      ) =>
        face(
          b,
          [
            at(n, side * out, z0),
            at(n + 1, side * out, z0),
            at(n + 1, side * out, z1),
            at(n, side * out, z1),
          ],
          core,
          color,
          bright
        );
      const [t0, t1] = [top(n), top(n + 1)];
      strip(0, 4, SHADE, 1.6);
      strip(4, 22, GLASS[(n * 3 + (side > 0 ? 1 : 0)) % 4]);
      strip(22, 26, WHITE[n % 3], 1.4);
      face(
        b,
        [
          at(n, side, 26),
          at(n + 1, side, 26),
          at(n + 1, side, t1),
          at(n, side, t0),
        ],
        core,
        GLASS[(n + 2) % 4]
      );
      if (!far) {
        // (l'étage éclairé d'un trait de néon)
        strip(23.4, 24.6, side > 0 ? PINK : CYAN, 1.9, true);
        const leg = at(n, side * 9, 0);
        bar(b, leg, at(n, side * 3, top(n)), 1.1, WHITE[0]);
      }
    }
    // Le toit : l'avancée relevée côté ville, basse côté avions
    const rows = [
      [-13, -2],
      [-1, 3],
      [1, 5],
      [17, 11],
    ] as const;
    for (let j = 0; j + 1 < rows.length; j++) {
      const [[o0, z0], [o1, z1]] = [rows[j], rows[j + 1]];
      for (const under of [0, 3]) {
        const quad = [
          at(n, o0, top(n) + z0 - under),
          at(n + 1, o0, top(n + 1) + z0 - under),
          at(n + 1, o1, top(n + 1) + z1 - under),
          at(n, o1, top(n) + z1 - under),
        ];
        face(
          b,
          quad,
          at(n + 0.5, 0, under ? 400 : -400),
          under ? SHADE : WHITE[(n + j) % 3]
        );
      }
    }
    for (const [o, z] of [rows[0], rows[3]]) {
      face(
        b,
        [
          at(n, o, top(n) + z - 3),
          at(n + 1, o, top(n + 1) + z - 3),
          at(n + 1, o, top(n + 1) + z),
          at(n, o, top(n) + z),
        ],
        core,
        ORANGE[0]
      );
    }
  }
  // Ses deux bouts : le mur du passage, celui du fond
  for (const n of [0, slices]) {
    face(
      b,
      [at(n, -1, 0), at(n, 1, 0), at(n, 1, top(n) + 5), at(n, -1, top(n) + 3)],
      at(slices / 2, 0, 20),
      n ? GLASS[1] : WHITE[0]
    );
  }
}

/** L'arche de la route, et la grande horloge dessus */
function gateway(b: LowPolyBuilder, far: boolean) {
  const n = far ? 6 : 14;
  const spot = (k: number, x: number, out: number): Vec => {
    const v = -ARCH.half + (2 * ARCH.half * k) / n;
    return hall(v * (1 + out * 0.03), x, archTop(v) + out);
  };
  const [w, e] = [-ARCH.west, ARCH.east];
  for (let k = 0; k < n; k++) {
    const inside = hall(0, 0, 0);
    const color = WHITE[k % 3];
    const t = ARCH.thick;
    face(
      b,
      [spot(k, w, t), spot(k + 1, w, t), spot(k + 1, e, t), spot(k, e, t)],
      inside,
      color
    );
    const above = hall(0, 0, 900);
    face(
      b,
      [spot(k, w, 0), spot(k + 1, w, 0), spot(k + 1, e, 0), spot(k, e, 0)],
      above,
      CREAM[k % 2]
    );
    for (const x of [w, e]) {
      face(
        b,
        [spot(k, x, 0), spot(k + 1, x, 0), spot(k + 1, x, t), spot(k, x, t)],
        inside,
        ORANGE[k % 2]
      );
      if (!far) {
        const out = x + Math.sign(x) * 0.6;
        const [p, q] = [spot(k, out, 1.6), spot(k + 1, out, 1.6)];
        const [r, o] = [spot(k + 1, out, 3.2), spot(k, out, 3.2)];
        face(b, [p, q, r, o], inside, x > 0 ? PINK : CYAN, true);
      }
    }
  }
  const { r, deep, z } = CLOCK;
  const x = CLOCK.x - HALL.x;
  slab(b, hall, [-7, 7], [x - 5, x + 5], [ARCH.high, z - r + 4], WHITE[1]);
  for (const s of [-1, 1]) {
    bar(
      b,
      hall(s * 26, x, ARCH.high - 22),
      hall(s * 15, x, z - r * 0.6),
      2,
      WHITE[0],
      5
    );
  }
  b.prism(
    hall(0, x - deep, z),
    hall(0, x + deep, z),
    r + 2.4,
    r + 2.4,
    far ? 10 : 24,
    ORANGE[0],
    ORANGE[1],
    true
  );
  for (const s of [-1, 1]) {
    const flat = (radius: number, out: number, sides: number, color: string) =>
      face(
        b,
        Array.from({ length: sides }, (_, k) => {
          const a = (k / sides) * TAU;
          return hall(
            Math.cos(a) * radius,
            x + s * (deep + out),
            z + Math.sin(a) * radius
          );
        }),
        hall(0, x, z),
        color
      );
    flat(r, 0.3, far ? 10 : 24, WHITE[2]);
    for (let k = 0; !far && k < 12; k++) {
      const a = (k / 12) * TAU;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const [r0, half] = [k % 3 ? r * 0.82 : r * 0.72, k % 3 ? 0.5 : 0.95];
      const v = x + s * (deep + 0.7);
      face(
        b,
        [
          hall(d * r0 - c * half, v, z + c * r0 + d * half),
          hall(d * r0 + c * half, v, z + c * r0 - d * half),
          hall(d * r * 0.94 + c * half, v, z + c * r * 0.94 - d * half),
          hall(d * r * 0.94 - c * half, v, z + c * r * 0.94 + d * half),
        ],
        hall(0, x, z),
        INK
      );
    }
  }
}

export function hallModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    wing(b, 1, far ? 5 : 16, far);
    wing(b, -1, far ? 5 : 16, far);
    gateway(b, far);
    write(b, hall, "RETRO CITY", [190, 52, 58], 24, 1, PINK, far ? 5 : 4, true);
    write(b, hall, "BON VOL", [-170, -48, 52], 22, -1, CYAN, far ? 5 : 4, true);
    for (const [from, to, v] of [
      [112, 268, 51],
      [-226, -114, -47],
    ]) {
      bar(b, hall(from, v, 56), hall(to, v, 56), 1, INK);
      for (let u = from; u <= to; u += (to - from) / 4) {
        bar(b, hall(u, v, 42), hall(u, v, 57), 0.8, INK);
      }
    }
  });
}

/** Une aiguille, pointée vers le haut (le plan y, z du cadran) */
export function handModel(long: number, wide: number): BufferGeometry {
  return lowPoly((b) => {
    face(
      b,
      [
        [0, -wide, -long * 0.16],
        [0, wide, -long * 0.16],
        [0, wide * 0.7, long * 0.82],
        [0, 0, long],
        [0, -wide * 0.7, long * 0.82],
      ],
      [-1, 0, 0],
      INK
    );
    face(
      b,
      [
        [0, -wide, -long * 0.16],
        [0, wide, -long * 0.16],
        [0, wide * 0.7, long * 0.82],
        [0, 0, long],
        [0, -wide * 0.7, long * 0.82],
      ],
      [1, 0, 0],
      INK
    );
  });
}

// ---- La tour de contrôle ----

export function towerModel(far = false): BufferGeometry {
  const sides = far ? 7 : 14;
  return lowPoly((b) => {
    const at = (z: number) => here(TOWER.x, TOWER.y, z);
    const ring = (
      z0: number,
      z1: number,
      r0: number,
      r1: number,
      color: string,
      top = color
    ) => b.prism(at(z0), at(z1), r0, r1, sides, color, top);
    ring(-3, 6, 22, 20, SHADE, WHITE[1]);
    ring(6, 60, 13, 9, WHITE[0]);
    ring(60, 66, 9.6, 9.4, ORANGE[0]);
    ring(66, 108, 9, 8, WHITE[0]);
    ring(108, 122, 8, 27, WHITE[1], SHADE);
    ring(122, 136, 24, 28, GLASS[0]);
    ring(136, 141, 33, 31, WHITE[2]);
    ring(141, 146, 20, 12, ORANGE[0]);
    bar(b, at(146), at(172), 0.9, METAL[0]);
    if (far) {
      return;
    }
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * TAU;
      const spot = (r: number, z: number) =>
        here(TOWER.x + Math.cos(a) * r, TOWER.y + Math.sin(a) * r, z);
      bar(b, spot(24.4, 122), spot(28.4, 136), 0.7, WHITE[0]);
      bar(b, spot(33, 122.5), spot(33, 127), 0.35, METAL[0]);
      const next = ((k + 1) / sides) * TAU;
      bar(
        b,
        spot(33, 127),
        here(TOWER.x + Math.cos(next) * 33, TOWER.y + Math.sin(next) * 33, 127),
        0.4,
        METAL[0]
      );
    }
    b.prism(at(121.5), at(122.6), 33.5, 33.5, sides, WHITE[1], SHADE, true);
    slab(
      b,
      (u, v, z) => here(TOWER.x + 13 + v, TOWER.y - u, z),
      [-4, 4],
      [-3, 1.4],
      [0, 13],
      INK
    );
  });
}

/** Le radar : il tourne sur le toit de la tour, autour de z */
export function radarModel(): BufferGeometry {
  return lowPoly((b) => {
    bar(b, [0, 0, 0], [0, 0, 6], 1, METAL[1]);
    for (let k = -3; k < 3; k++) {
      const p = (n: number, z: number): Vec => [n * 4, -((n / 3) ** 2) * 4, z];
      const quad = [p(k, 5), p(k + 1, 5), p(k + 1, 12), p(k, 12)];
      face(b, quad, [0, 9, 8], ORANGE[(k + 4) % 2]);
    }
    bar(b, [0, 0, 7], [0, 6, 8.5], 0.4, METAL[0]);
  });
}

// ---- Le hangar des bagages ----

function suitcase(b: LowPolyBuilder, at: Frame, [u, v, z]: Vec, kind: number) {
  const [long, wide, high] = [3 + (kind % 3) * 0.7, 1.6, 3.4 + (kind % 2)];
  const color = CASES[kind % CASES.length];
  slab(b, at, [u - long, u + long], [v - wide, v + wide], [z, z + high], color);
  slab(
    b,
    at,
    [u - long * 0.62, u - long * 0.42],
    [v - wide - 0.1, v + wide + 0.1],
    [z, z + high + 0.1],
    CREAM[0]
  );
  slab(
    b,
    at,
    [u + long * 0.42, u + long * 0.62],
    [v - wide - 0.1, v + wide + 0.1],
    [z, z + high + 0.1],
    CREAM[0]
  );
}

export function hangarModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const { x0, x1, y, half, high } = HANGAR;
    const n = far ? 8 : 16;
    const at: Frame = (u, v, z) => here(x0 + u, y - v, z);
    const long = x1 - x0;
    const spot = (k: number, u: number, out: number): Vec => {
      const a = (k / n) * Math.PI;
      return at(u, Math.cos(a) * (half + out), Math.sin(a) * (high + out));
    };
    const bands = far ? 2 : 10;
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < bands; j++) {
        const [u0, u1] = [(long * j) / bands, (long * (j + 1)) / bands];
        const outer = [
          spot(k, u0, 3),
          spot(k + 1, u0, 3),
          spot(k + 1, u1, 3),
          spot(k, u1, 3),
        ];
        face(
          b,
          outer,
          at(long / 2, 0, 0),
          j % 2 ? CREAM[k % 2] : ORANGE[k % 2]
        );
        const inner = [
          spot(k, u0, 0),
          spot(k + 1, u0, 0),
          spot(k + 1, u1, 0),
          spot(k, u1, 0),
        ];
        const [p, q, r] = inner;
        // (vu de dedans : tourné vers l'allée)
        const mid: Vec = [
          (p[0] + r[0]) / 2,
          (p[1] + q[1]) / 2,
          (p[2] + q[2]) / 2,
        ];
        const axis = at((u0 + u1) / 2, 0, 0);
        const behind: Vec = [
          mid[0] * 2 - axis[0],
          mid[1] * 2 - axis[1],
          mid[2] * 2 - axis[2],
        ];
        face(b, inner, behind, j % 2 ? "#c9d0cf" : "#bbc4c5");
      }
      for (const u of [0, long]) {
        face(
          b,
          [spot(k, u, 0), spot(k + 1, u, 0), spot(k + 1, u, 3), spot(k, u, 3)],
          at(long / 2, 0, 0),
          WHITE[0]
        );
      }
    }
    // Le fronton, au-dessus de chaque porte
    const sill = 46;
    for (const u of [2, long - 2]) {
      const edge = Math.sqrt(1 - (sill / high) ** 2) * half;
      // (deux faces écartées : au même endroit, elles clignoteraient)
      for (const [w, color] of [
        [u, WHITE[1]],
        [u < 9 ? u + 2 : u - 2, SHADE],
      ] as const) {
        const rim = Array.from({ length: 11 }, (_, k): Vec => {
          const v = -edge + (2 * edge * k) / 10;
          return at(w, v, k % 10 ? hangarTop(v) - 0.4 : sill);
        });
        face(b, rim, at(long / 2, 0, sill + 10), color);
      }
    }
    const sign: Frame = (u, v, z) => at(long + v, u, z);
    write(b, sign, "BAGAGES", [0, 0.6, 52], 13, 1, ORANGE[1]);
    if (far) {
      return;
    }
    for (const s of [-1, 1]) {
      const v = s * BELTS.off;
      const w = BELTS.half;
      slab(
        b,
        at,
        [26, long - 26],
        [v - w, v + w],
        [0, BELTS.high - 1],
        METAL[1],
        INK
      );
      slab(
        b,
        at,
        [26, long - 26],
        [v - w - 0.6, v - w + 1],
        [BELTS.high - 1.6, BELTS.high],
        YELLOW
      );
      slab(
        b,
        at,
        [26, long - 26],
        [v + w - 1, v + w + 0.6],
        [BELTS.high - 1.6, BELTS.high],
        YELLOW
      );
      for (let k = 0; k < 9; k++) {
        suitcase(
          b,
          at,
          [40 + k * 21, v, BELTS.high - 1],
          k * 5 + (s > 0 ? 2 : 0)
        );
      }
      for (let k = 0; k < 4; k++) {
        const u = 34 + k * 60;
        bar(b, at(u, s * 68, 0), at(u, s * 68, 13), 0.7, METAL[0]);
        slab(b, at, [u, u + 40], [s * 74 - 6, s * 74 + 6], [6, 7], METAL[0]);
        suitcase(b, at, [u + 9, s * 74, 7], k + 1);
        suitcase(b, at, [u + 22, s * 74, 0], k + 3);
        suitcase(b, at, [u + 30, s * 74, 7], k + 4);
      }
    }
  });
}

// ---- Ce qui roule, garé ----

const wheels = (
  b: LowPolyBuilder,
  at: Frame,
  spots: readonly number[],
  half: number,
  r: number
) => {
  for (const u of spots) {
    for (const s of [-1, 1]) {
      b.prism(
        at(u, s * half - 0.8, r),
        at(u, s * half + 0.8, r),
        r,
        r,
        8,
        TYRE,
        METAL[0],
        true
      );
    }
  }
};

function taxi(b: LowPolyBuilder, at: Frame) {
  slab(b, at, [-11, 11], [-5, 5], [1.8, 5.6], YELLOW);
  slab(b, at, [-6.4, 4.4], [-4.3, 4.3], [5.6, 9.4], INK);
  slab(b, at, [-6, 3.6], [-4.4, 4.4], [9.2, 10.4], YELLOW);
  slab(b, at, [-1.6, -1], [-4.5, 4.5], [5.6, 9.4], YELLOW);
  slab(b, at, [-2, 1], [-1.6, 1.6], [10.4, 12], WHITE[2]);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      slab(
        b,
        at,
        [-5 + k * 1.8, -4.1 + k * 1.8],
        [s * 5, s * 5.15],
        [k % 2 ? 3.6 : 4.4, k % 2 ? 4.4 : 5.2],
        INK
      );
    }
    slab(
      b,
      at,
      [10.9, 11.3],
      [s * 3.6 - 0.9, s * 3.6 + 0.9],
      [3.4, 5],
      WHITE[2]
    );
    slab(
      b,
      at,
      [-11.3, -10.9],
      [s * 3.8 - 0.7, s * 3.8 + 0.7],
      [3.4, 4.8],
      CASES[0]
    );
  }
  slab(b, at, [10.8, 11.8], [-5.2, 5.2], [1.8, 2.8], METAL[0]);
  slab(b, at, [-11.8, -10.8], [-5.2, 5.2], [1.8, 2.8], METAL[0]);
  wheels(b, at, [-7, 7], 4.6, 2.1);
}

function tug(b: LowPolyBuilder, at: Frame) {
  slab(b, at, [-6, 7], [-3.8, 3.8], [1.6, 5], ORANGE[0]);
  slab(b, at, [-6, -4.8], [-3.8, 3.8], [5, 8.4], ORANGE[1]);
  bar(b, at(2.4, 0, 5), at(1, 0, 7.6), 0.4, INK);
  wheels(b, at, [-3.6, 4.4], 3.8, 2);
  for (let k = 0; k < TRAIN.cars; k++) {
    const u = -TRAIN.step * (k + 1);
    bar(b, at(u + 7, 0, 2.4), at(u + TRAIN.step - 6, 0, 2.4), 0.4, INK);
    slab(b, at, [u - 7, u + 7], [-4, 4], [2.6, 3.6], METAL[0]);
    wheels(b, at, [u - 4, u + 4], 3.6, 1.5);
    suitcase(b, at, [u - 3, -1.7, 3.6], k * 2);
    suitcase(b, at, [u + 2.6, 1.8, 3.6], k * 2 + 1);
    suitcase(b, at, [u - 1, 0.4, 7.6], k * 3 + 2);
  }
}

function stairs(b: LowPolyBuilder, at: Frame) {
  slab(b, at, [-15, 8], [-3.6, 3.6], [1.4, 2.8], YELLOW);
  wheels(b, at, [-11, 5], 3.6, 1.6);
  for (let k = 0; k < 7; k++) {
    slab(
      b,
      at,
      [-15 + k * 3, -11.6 + k * 3],
      [-3, 3],
      [2.8 + k * 1.6, 4.2 + k * 1.6],
      WHITE[k % 2]
    );
  }
  for (const s of [-1, 1]) {
    bar(b, at(-15, s * 3.2, 7.4), at(7, s * 3.2, 19), 0.4, ORANGE[1]);
    bar(b, at(-15, s * 3.2, 2.8), at(-15, s * 3.2, 7.6), 0.4, ORANGE[1]);
    bar(b, at(6, s * 3.2, 2.8), at(6, s * 3.2, 18.6), 0.4, ORANGE[1]);
  }
}

function tanker(b: LowPolyBuilder, at: Frame) {
  slab(b, at, [-17, 17], [-4.6, 4.6], [2.4, 4], INK);
  slab(b, at, [8, 17], [-5.4, 5.4], [4, 9], CASES[0]);
  slab(b, at, [9, 15.6], [-4.8, 4.8], [9, 13], GLASS[3], CASES[0]);
  b.prism(
    at(-16, 0, 9.4),
    at(6.6, 0, 9.4),
    5.4,
    5.4,
    10,
    WHITE[0],
    CASES[0],
    true
  );
  slab(b, at, [-8, -2], [-5.6, 5.6], [8.4, 10.4], CASES[0]);
  wheels(b, at, [-12, -6, 11], 4.8, 2.6);
}

export function vehiclesModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const one of TAXIS) {
      taxi(b, parked(one));
    }
    for (const one of TUGS) {
      tug(b, parked(one));
    }
    for (const one of STAIRS) {
      stairs(b, parked(one));
    }
    tanker(b, parked(TANKER));
  });
}

// ---- Les marques au sol, à plat : la route est dessinée un peu au-dessus du sol ----

const PAINT = "#f7f4ea";
export function marksModel(): BufferGeometry {
  return lowPoly((b) => {
    const flat = (
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      color: string,
      z = 2.5
    ) =>
      face(
        b,
        [here(x0, y0, z), here(x1, y0, z), here(x1, y1, z), here(x0, y1, z)],
        here((x0 + x1) / 2, y0, -50),
        color
      );
    const { x, from, to } = RUNWAY;
    for (const [end, way] of [
      [from + 26, 1],
      [to - 26, -1],
    ]) {
      for (let k = 0; k < 12; k++) {
        const u = x - 71 + k * 12 + (k > 5 ? 3 : 0);
        flat(
          u,
          u + 7,
          Math.min(end, end + way * 44),
          Math.max(end, end + way * 44),
          PAINT
        );
      }
      for (const s of [-1, 1]) {
        const mark = end + way * 150;
        flat(
          x + s * 38 - 9,
          x + s * 38 + 9,
          Math.min(mark, mark + way * 56),
          Math.max(mark, mark + way * 56),
          PAINT
        );
      }
    }
    // Une ligne jaune jusqu'au nez de chaque avion ; ses roues dans un carré
    for (const plane of PLANES) {
      if (plane.kind === "tour") {
        flat(
          plane.x - 1.2,
          plane.x + 1.2,
          plane.y - 150,
          plane.y + 60,
          YELLOW,
          0.8
        );
        flat(622, plane.x + 1.2, plane.y - 151.2, plane.y - 148.8, YELLOW, 0.8);
        continue;
      }
      flat(624, plane.x + 10, plane.y - 1, plane.y + 1, YELLOW, 0.8);
      flat(plane.x + 9, plane.x + 11, plane.y - 14, plane.y + 14, YELLOW, 0.8);
    }
    // La cible
    const rings = [
      [TARGET.r, PAINT],
      [TARGET.r * 0.74, "#df4a43"],
      [TARGET.r * 0.48, PAINT],
      [TARGET.r * 0.22, "#df4a43"],
    ] as const;
    const at = (k: number, r: number): Vec => {
      const a = (k / 36) * TAU;
      return here(TARGET.x + Math.cos(a) * r, TARGET.y + Math.sin(a) * r, 0.8);
    };
    rings.forEach(([r, color], n) => {
      const inner = rings[n + 1]?.[0] ?? 0;
      for (let k = 0; k < 36; k++) {
        const quad = inner
          ? [at(k, r), at(k + 1, r), at(k + 1, inner), at(k, inner)]
          : [at(k, r), at(k + 1, r), here(TARGET.x, TARGET.y, 0.8)];
        face(b, quad, here(TARGET.x, TARGET.y, -90), color);
      }
    });
  });
}

// ---- Les petites choses ----

/** Le tour de l'île : un point tous les `step` px, à `inset` px du bord */
export function rimSpots(step: number, inset: number): [number, number][] {
  const [x0, y0, x1, y1] = LAND;
  const r = CORNER - inset;
  const out: [number, number][] = [];
  const corners = [
    [x1 - CORNER, y0 + CORNER, -0.25],
    [x1 - CORNER, y1 - CORNER, 0],
    [x0 + CORNER, y1 - CORNER, 0.25],
    [x0 + CORNER, y0 + CORNER, 0.5],
  ] as const;
  const at = (k: number, t: number): [number, number] => {
    const [cx, cy, from] = corners[k % 4];
    const a = (from + t / 4) * TAU;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  for (let k = 0; k < 4; k++) {
    const turns = Math.max(2, Math.round((r * TAU) / 4 / step));
    for (let j = 0; j < turns; j++) {
      out.push(at(k, j / turns));
    }
    const [p, q] = [at(k, 1), at(k + 1, 0)];
    const n = Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step);
    for (let j = 0; j < n; j++) {
      out.push([
        p[0] + ((q[0] - p[0]) * j) / n,
        p[1] + ((q[1] - p[1]) * j) / n,
      ]);
    }
  }
  // (l'entrée du pont reste libre)
  return out.filter(([x, y]) => !(x > 1200 && Math.abs(y - HALL.y) < 34));
}

/** Les balises de la piste (de chaque côté) */
export const RUNWAY_LAMPS: readonly (readonly [number, number])[] = [
  -1, 1,
].flatMap((s) =>
  Array.from(
    { length: 16 },
    (_, k) => [RUNWAY.x + s * (RUNWAY.half + 9), 12_700 + k * 115] as const
  )
);

export function detailModel(): BufferGeometry {
  return lowPoly((b) => {
    rimSpots(44, 9).forEach(([x, y], k) => {
      b.prism(
        here(x, y, -1),
        here(x, y, 5),
        1.7,
        1.5,
        5,
        k % 2 ? WHITE[0] : CASES[0]
      );
    });
    for (const [x, y] of RUNWAY_LAMPS) {
      b.prism(here(x, y, 0), here(x, y, 2.4), 1.2, 0.9, 5, INK);
      b.prism(here(x, y, 2.4), here(x, y, 3.8), 0.9, 0.5, 5, WHITE[2]);
    }
    FLAGS.forEach(([x, y], k) => {
      bar(b, here(x, y, 0), here(x, y, 40), 0.4, METAL[0], 5);
      const color = PLANES[k % PLANES.length].color;
      const at = (u: number, z: number) =>
        here(x + u, y + Math.sin(u * 0.4 + k) * 1.6, z);
      for (let u = 0; u < 16; u += 4) {
        for (const [z0, z1, tint] of [
          [30, 35, color],
          [35, 40, WHITE[0]],
        ] as const) {
          b.tri(at(u, z0), at(u + 4, z0), at(u + 4, z1), tint, true);
          b.tri(at(u, z0), at(u + 4, z1), at(u, z1), tint, true);
        }
      }
    });
    // Des bancs, des valises qui attendent, des bacs fleuris le long du trottoir
    for (const [k, off] of [-300, -230, -120, 130, 200, 290].entries()) {
      const at: Frame = (u, v, z) =>
        here(1080 - (off / 380) ** 2 * 30 + v, HALL.y - off - u, z);
      slab(b, at, [-9, 9], [-2, 2], [3, 4], ORANGE[k % 2]);
      slab(b, at, [-9, 9], [-2.6, -1.8], [4, 8], ORANGE[(k + 1) % 2]);
      for (const u of [-7, 7]) {
        slab(b, at, [u - 0.5, u + 0.5], [-1.6, 1.6], [0, 3], METAL[1]);
      }
      suitcase(b, at, [14, 0.6, 0], k * 2 + 1);
      slab(b, at, [22, 34], [-3, 3], [0, 4], WHITE[1], "#6b4a30");
      for (let j = 0; j < 4; j++) {
        b.blob(
          at(23.6 + j * 3, (j % 2) * 1.4 - 0.7, 5),
          2,
          1.8,
          j % 2 ? "#e0699a" : "#5fa052",
          0.2
        );
      }
    }
    // Un auvent de tôle pour chaque pompe de l'aire du Grand Tour : ses cales, ses cônes
    for (const [x, y] of [
      [640, 12_720],
      [884, 12_720],
      [640, 12_976],
      [884, 12_976],
      [690, 13_250],
      [690, 13_300],
      [690, 13_694],
      [690, 13_742],
    ]) {
      b.prism(here(x, y, 0), here(x, y, 6), 1.9, 0.4, 6, ORANGE[0]);
      b.prism(here(x, y, 2.2), here(x, y, 3.6), 1.45, 1.1, 6, WHITE[0]);
    }
    const { x, y } = WINDSOCK;
    bar(b, here(x, y, 0), here(x, y, 30), 0.8, METAL[0], 5);
  });
}

/** La manche à air, le long de +x depuis son mât */
export function sockModel(): BufferGeometry {
  return lowPoly((b) => {
    for (let k = 0; k < 5; k++) {
      const r = (n: number) => 3.4 - n * 0.42;
      b.prism(
        [k * 5, 0, -k * 0.5],
        [(k + 1) * 5, 0, -(k + 1) * 0.5],
        r(k),
        r(k + 1),
        8,
        k % 2 ? WHITE[0] : ORANGE[0]
      );
    }
  });
}

export function folkModel(
  look: VillagerLook,
  size: number,
  bag: number
): BufferGeometry {
  return lowPoly((b) => {
    villagerModel(b, look);
    b.resize(0, size);
    if (bag >= 0) {
      suitcase(b, (u, v, z) => [u + 6, v, z], [0, 0, 0], bag);
    }
  });
}
