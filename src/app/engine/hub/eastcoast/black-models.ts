import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { FISHERS } from "./black-folk";
import {
  ARCHES,
  ARCH_FOOT,
  BLACK,
  BOATS,
  GEYSERS,
  HUTS,
  LIGHTHOUSE,
  type LavaArch,
  ORGAN,
  POOLS,
  VEINS,
} from "./black-layout";

/**
 * La Côte noire, modelée : les veines de lave, les arches, l'Orgue de basalte, le Phare de
 * Suie, les bouches des geysers, les bords des bassins, les barques et leurs gens. Repère :
 * BLACK, x vers l'est, y vers le nord, z au-dessus de la mer. `far` : de loin.
 */

const BASALT = ["#4a464b", "#403c42", "#545056", "#38353a"];
const TOP = ["#7b7678", "#6f6a6e", "#868083"];
const CRUST = ["#33292a", "#3d3030", "#2b2324"];
const LAVA = ["#ff6a1f", "#ff8a2e", "#f4511a"];
const SOOT = ["#2f2d31", "#39363b"];
const RUST = ["#a8432b", "#943823"];
const EMBER = "#ff9a3c";
const IRON = "#5a5558";
const SINTER = ["#cfc3ae", "#bfae95", "#ddd3c0"];
const WINDOW = "#ffcf7a";
const WOOD = ["#8a5f3b", "#7a5232", "#9a6c45"];
const TURN = Math.PI * 2;

const here = (x: number, y: number, z: number): Vec => [
  x - BLACK.x,
  BLACK.y - y,
  z,
];

/** Une veine : sa croûte sombre, son cœur qui luit, de largeur inégale, percé de ponts */
function vein(b: LowPolyBuilder, n: number, far: boolean) {
  const line = VEINS[n];
  const step = far ? 2 : 1;
  const edge = (k: number, half: number, up: number): [Vec, Vec] => {
    const [p, q] = [
      line[Math.max(0, k - 1)],
      line[Math.min(line.length - 1, k + 1)],
    ];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const [nx, ny] = [-(q[1] - p[1]) / long, (q[0] - p[0]) / long];
    const [x, y, z] = line[k];
    // (elle serpente un peu dans son lit)
    const sway = 3.4 * jitter(k, n, 7);
    return [
      here(x + nx * (sway + half), y + ny * (sway + half), z + up),
      here(x + nx * (sway - half), y + ny * (sway - half), z + up),
    ];
  };
  const wide = (k: number) =>
    (k === 0 || k === line.length - 1 ? 0.5 : 2.6) +
    1.3 * Math.abs(jitter(k, n, 9));
  for (let k = 0; k + 1 < line.length; k += step) {
    const m = Math.min(line.length - 1, k + step);
    const up = far ? 2.6 : 0.8;
    const strip = (more: number, lift: number) => {
      const [a, c] = edge(k, wide(k) + more, up + lift);
      const [d, e] = edge(m, wide(m) + more, up + lift);
      return [a, d, e, c] as [Vec, Vec, Vec, Vec];
    };
    if (!far) {
      quad(b, strip(3.2, 0), pick(CRUST, k), pick(CRUST, k + 1));
    }
    // (un pont de croûte de temps en temps : la lave passe dessous)
    if (!far && jitter(k, n, 15) > 0.62) {
      continue;
    }
    const [p, q, r, s] = strip(0, 0.35);
    b.tri(p, q, r, pick(LAVA, k + n), true, true);
    b.tri(p, r, s, pick(LAVA, k + n + 1), true, true);
  }
}

/** Une arche : un tube de lave refroidie, bosselé, des fentes qui luisent dessous */
function arch(b: LowPolyBuilder, one: LavaArch, n: number, far: boolean) {
  const { x, y, level, gap, tall, way } = one;
  const from = b.vertexCount;
  const cuts = far ? 6 : 14;
  const sides = far ? 5 : 8;
  const reach = gap + ARCH_FOOT - 2;
  // (repère : le passage le long de x, les pieds à ± reach sur y)
  const spine = (t: number): Vec => {
    const a = Math.PI * t;
    return [
      3 * jitter(Math.round(t * cuts), n, 21) * Math.sin(a),
      Math.cos(a) * reach,
      -8 + Math.sin(a) ** 0.75 * (tall + 8),
    ];
  };
  const ring = (k: number): Vec[] => {
    const t = k / cuts;
    const [cx, cy, cz] = spine(t);
    const a = Math.PI * t;
    // (la normale du tube, dans le plan de l'arche)
    const [ny, nz] = [Math.cos(a), Math.sin(a)];
    const fat = (ARCH_FOOT - 3 * Math.sin(a)) * (1 + 0.16 * jitter(k, n, 23));
    return Array.from({ length: sides }, (_, i) => {
      const c = (i / sides) * TURN;
      const r = fat * (1 + 0.13 * jitter(i, k, 25 + n));
      return [
        cx + Math.cos(c) * r * 0.95,
        cy + Math.sin(c) * r * ny,
        cz + Math.sin(c) * r * nz,
      ];
    });
  };
  for (let k = 0; k < cuts; k++) {
    const [low, high] = [ring(k), ring(k + 1)];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      quad(
        b,
        [low[i], low[j], high[j], high[i]],
        pick(BASALT, i + k * 3),
        pick(BASALT, i + k * 3 + 1)
      );
      // (une fente de braise, à l'intérieur de la voûte)
      if (!far && jitter(i, k, 33 + n) > 0.72) {
        const out = (p: Vec, t: number, q: Vec): Vec => {
          const [cx, cy, cz] = spine((k + 0.5) / cuts);
          const at = [0, 1, 2].map((m) => p[m] + (q[m] - p[m]) * t) as Vec;
          return [
            cx + (at[0] - cx) * 1.03,
            cy + (at[1] - cy) * 1.03,
            cz + (at[2] - cz) * 1.03,
          ];
        };
        b.tri(
          out(low[i], 0.2, low[j]),
          out(low[i], 0.45, low[j]),
          out(high[i], 0.6, high[j]),
          pick(LAVA, i),
          true,
          true
        );
      }
    }
  }
  if (!far) {
    // Des coulures figées sous la voûte, des colonnes cassées aux pieds
    for (let k = 3; k < cuts - 2; k += 2) {
      const [cx, cy, cz] = spine(k / cuts);
      const long = 6 + 4 * jitter(k, n, 41);
      b.prism(
        [cx, cy, cz - 8],
        [cx + jitter(k, 1, 4), cy, cz - 8 - long],
        2.2,
        0.4,
        5,
        BASALT[3]
      );
    }
    for (const s of [1, -1]) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TURN + n;
        const h = 5 + 7 * Math.abs(jitter(k, s, 43));
        b.prism(
          [Math.cos(a) * 12.5, s * reach + Math.sin(a) * 10.5, -6],
          [Math.cos(a) * 12.5, s * reach + Math.sin(a) * 10.5, h],
          3.4,
          3.4,
          6,
          pick(BASALT, k),
          pick(TOP, k)
        );
      }
    }
  }
  b.turn(from, [0, 0, 0], way);
  b.shift(from, x - BLACK.x, BLACK.y - y);
  b.lift(from, level);
}

/** Des colonnes en nid d'abeilles dans un rond : leur dessus à `top` (r, sa part du rayon) */
function columns(
  b: LowPolyBuilder,
  [x, y]: readonly [number, number],
  radius: number,
  size: number,
  foot: number,
  top: (r: number, i: number, j: number) => number
) {
  const [dx, dy] = [size * 1.5, size * Math.sqrt(3)];
  const most = Math.ceil(radius / dy) + 1;
  for (let i = -most - 1; i <= most + 1; i++) {
    for (let j = -most; j <= most; j++) {
      const [u, v] = [i * dx, (j + (i & 1) / 2) * dy];
      const r = Math.hypot(u, v) / radius;
      if (r > 1) {
        continue;
      }
      const z = top(r, i, j);
      const from = b.vertexCount;
      b.prism(
        [0, 0, r > 0.6 ? foot : z - 3],
        [0, 0, z],
        size * 0.985,
        size * 0.985,
        6,
        pick(BASALT, i * 3 + j),
        pick(TOP, i + j * 2)
      );
      b.shift(from, x - BLACK.x + u, BLACK.y - y + v);
    }
  }
}

/** Le Phare de Suie : son socle d'orgues, son fût, sa galerie, sa lanterne de braise */
function lighthouse(b: LowPolyBuilder, far: boolean) {
  const { x, y, level, tall, foot } = LIGHTHOUSE;
  if (!far) {
    columns(
      b,
      [x, y],
      foot + 3,
      5.4,
      level - 4,
      (r, i, j) => level + (r < 0.62 ? 12 : 3 + 6 * Math.abs(jitter(i, j, 51)))
    );
  }
  const from = b.vertexCount;
  const bands = far ? 3 : 8;
  const at = (t: number) => 13 - 5 * t ** 0.8;
  const head = tall - 32;
  for (let k = 0; k < bands; k++) {
    const [t0, t1] = [k / bands, (k + 1) / bands];
    b.prism(
      [0, 0, 6 + (head - 6) * t0],
      [0, 0, 6 + (head - 6) * t1],
      at(t0),
      at(t1),
      far ? 6 : 10,
      k % 3 === 1 ? RUST[k % 2] : SOOT[k % 2]
    );
  }
  b.prism([0, 0, head], [0, 0, head + 3], 9, 12.5, far ? 6 : 10, IRON);
  // La lanterne : de la lave derrière ses barreaux
  const sides = far ? 5 : 8;
  for (let k = 0; k < sides; k++) {
    const [a0, a1] = [k, k + 1].map((n) => (n / sides) * TURN);
    const p = (a: number, r: number, z: number): Vec => [
      Math.cos(a) * r,
      Math.sin(a) * r,
      z,
    ];
    b.tri(
      p(a0, 6, head + 3),
      p(a1, 6, head + 3),
      p(a1, 6, head + 18),
      EMBER,
      true,
      true
    );
    b.tri(
      p(a0, 6, head + 3),
      p(a1, 6, head + 18),
      p(a0, 6, head + 18),
      LAVA[1],
      true,
      true
    );
    if (!far) {
      b.prism(p(a0, 7, head + 3), p(a0, 7, head + 18), 0.6, 0.6, 4, IRON);
      b.prism(
        p(a0, 11.6, head + 3),
        p(a0, 11.6, head + 8),
        0.35,
        0.35,
        4,
        IRON
      );
      quad(
        b,
        [
          p(a0, 11.6, head + 7.4),
          p(a1, 11.6, head + 7.4),
          p(a1, 11.6, head + 8.2),
          p(a0, 11.6, head + 8.2),
        ],
        IRON
      );
    }
  }
  b.prism([0, 0, head + 18], [0, 0, head + 27], 9, 1.4, far ? 6 : 10, RUST[0]);
  b.prism([0, 0, head + 27], [0, 0, head + 33], 0.7, 0.3, 4, IRON);
  if (!far) {
    // Sa porte vers le sentier (l'ouest), ses fenêtres en spirale
    b.box([-12.4, 0, 12], 2.4, 5.6, 9, 0, WOOD[1]);
    b.box([-13, 0, 12], 2, 7.4, 0.9, 0, TOP[0]);
    for (let k = 0; k < 5; k++) {
      const a = Math.PI + k * 1.25 + 0.6;
      const t = 0.24 + k * 0.15;
      const z = 6 + (head - 6) * t;
      const r = at(t) * 0.99 + 0.2;
      const p = (s: number, h: number): Vec => [
        Math.cos(a) * r - Math.sin(a) * s,
        Math.sin(a) * r + Math.cos(a) * s,
        z + h,
      ];
      b.tri(p(-1.3, 0), p(1.3, 0), p(1.3, 4.6), WINDOW, true, true);
      b.tri(p(-1.3, 0), p(1.3, 4.6), p(-1.3, 4.6), WINDOW, true, true);
    }
    // Trois marches de colonnes devant la porte
    for (const [k, h] of [9, 6, 3].entries()) {
      b.prism(
        [-19 - k * 5, 0, -3],
        [-19 - k * 5, 0, h],
        3.6,
        3.6,
        6,
        BASALT[k],
        TOP[k]
      );
    }
  }
  b.shift(from, x - BLACK.x, BLACK.y - y);
  b.lift(from, level);
}

/** Les veines, les arches, l'Orgue, le phare */
export function rocksModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const n of VEINS.keys()) {
      vein(b, n, far);
    }
    for (const [n, one] of ARCHES.entries()) {
      arch(b, one, n, far);
    }
    lighthouse(b, far);
    if (far) {
      b.prism(
        here(ORGAN.x, ORGAN.y, ORGAN.foot - 6),
        here(ORGAN.x, ORGAN.y, ORGAN.top),
        ORGAN.r + 2,
        ORGAN.r,
        7,
        BASALT[0],
        TOP[0]
      );
      return;
    }
    // (son dessus est plat : on y roule ; autour, des colonnes plus basses, cassées)
    columns(
      b,
      [ORGAN.x, ORGAN.y],
      ORGAN.r + 1,
      6.2,
      ORGAN.foot - 14,
      (_, i, j) => ORGAN.top - 0.12 * Math.abs(jitter(i, j, 61))
    );
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * TURN;
      const r = ORGAN.r + 7.5 + 5 * Math.abs(jitter(k, 1, 63));
      const [x, y] = [ORGAN.x + Math.cos(a) * r, ORGAN.y - Math.sin(a) * r];
      const h =
        4 + 15 * Math.abs(jitter(k, 2, 63)) * (1 - 0.6 * ((k >> 1) % 2));
      b.prism(
        here(x, y, ORGAN.foot - 16),
        here(x, y, ORGAN.foot - 6 + h),
        4.6,
        4.6,
        6,
        pick(BASALT, k),
        pick(TOP, k)
      );
    }
  }, 95);
}

/** Les petites choses : les bouches des geysers, les bords des bassins, les barques, les gens */
export function shoreModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [n, { x, y, level }] of GEYSERS.entries()) {
      // (un cône bas de croûte claire, on roule dessus)
      const at = (a: number, r: number, z: number): Vec =>
        here(x + Math.cos(a) * r, y - Math.sin(a) * r, level + z);
      for (let k = 0; k < 12; k++) {
        const [a0, a1] = [k, k + 1].map((i) => (i / 12) * TURN);
        const r = (i: number) => 17 + 3 * jitter(i % 12, n, 71);
        quad(
          b,
          [
            at(a0, r(k), 0.15),
            at(a1, r(k + 1), 0.15),
            at(a1, 9, 1.1),
            at(a0, 9, 1.1),
          ],
          pick(SINTER, k),
          pick(SINTER, k + 1)
        );
        quad(
          b,
          [at(a0, 9, 1.1), at(a1, 9, 1.1), at(a1, 5, 0.9), at(a0, 5, 0.9)],
          pick(SINTER, k + 2)
        );
        b.tri(at(a0, 5, 0.9), at(a1, 5, 0.9), at(0, 0, 0.5), "#3f8fa6", true);
      }
    }
    for (const [n, { x, y, rx, ry, turn, level }] of POOLS.entries()) {
      // Le bord : une croûte blonde en festons, au ras de l'eau
      const [c, s] = [
        Math.cos((turn * Math.PI) / 180),
        Math.sin((turn * Math.PI) / 180),
      ];
      const at = (a: number, k: number, z: number): Vec => {
        const [u, v] = [Math.cos(a) * rx * k, Math.sin(a) * ry * k];
        return here(x + u * c - v * s, y + u * s + v * c, level + z);
      };
      for (let k = 0; k < 20; k++) {
        const [a0, a1] = [k, k + 1].map((i) => (i / 20) * TURN);
        const wide = (i: number) => 1.24 + 0.08 * jitter(i % 20, n, 73);
        quad(
          b,
          [
            at(a0, 0.86, 0.3),
            at(a1, 0.86, 0.3),
            at(a1, 1.06, 2.2),
            at(a0, 1.06, 2.2),
          ],
          pick(SINTER, k),
          pick(SINTER, k + 1)
        );
        quad(
          b,
          [
            at(a0, 1.06, 2.2),
            at(a1, 1.06, 2.2),
            at(a1, wide(k + 1), 1.5),
            at(a0, wide(k), 1.5),
          ],
          pick(SINTER, k + 2),
          pick(CRUST, k)
        );
      }
    }
    for (const [n, [x, y, z, turn]] of BOATS.entries()) {
      boat(b, here(x, y, z), turn, n);
    }
    for (const [k, [x, y, z]] of HUTS.entries()) {
      // Une lanterne sur sa perche, devant chaque cabane
      const [px, py, pz] = here(x + 17, y + 12 - k * 5, z);
      b.prism([px, py, pz - 1], [px + 0.6, py, pz + 13], 0.6, 0.5, 5, WOOD[1]);
      b.box([px + 0.6, py, pz + 13.6], 2.6, 2.6, 0.5, 0, IRON);
      b.blob([px + 0.6, py, pz + 12], 1.5, 1.7, WINDOW, 0.05, true);
    }
    for (const { x, y, z, turn, size, look } of FISHERS) {
      const from = b.vertexCount;
      villagerModel(b, look);
      b.resize(from, size);
      b.turn(from, [0, 0, 0], turn);
      b.shift(from, x - BLACK.x, BLACK.y - y);
      b.lift(from, z);
    }
  }, 97);
}

/** Une barque tirée sur le sable, ses bancs, ses avirons */
function boat(b: LowPolyBuilder, [x, y, z]: Vec, turn: number, n: number) {
  const from = b.vertexCount;
  const color = ["#c9583a", "#4f86a6", "#d9b54a"][n % 3];
  const ribs = [
    [-11, 2.6, 3.4],
    [-5, 4.3, 3],
    [3, 4.3, 3],
    [9, 2.6, 3.6],
    [13, 0.3, 4.8],
  ];
  for (let k = 0; k + 1 < ribs.length; k++) {
    const [[a, w, h], [c, v, g]] = [ribs[k], ribs[k + 1]];
    for (const s of [-1, 1]) {
      quad(
        b,
        [
          [a, s * w, h],
          [c, s * v, g],
          [c, s * v * 0.55, 0.2],
          [a, s * w * 0.55, 0.2],
        ],
        color,
        k % 2 ? color : "#f1ead8"
      );
    }
    quad(
      b,
      [
        [a, -w * 0.55, 0.3],
        [c, -v * 0.55, 0.3],
        [c, v * 0.55, 0.3],
        [a, w * 0.55, 0.3],
      ],
      pick(WOOD, k)
    );
  }
  quad(
    b,
    [
      [-11, -2.6, 3.4],
      [-11, 2.6, 3.4],
      [-11, 1.4, 0.2],
      [-11, -1.4, 0.2],
    ],
    color
  );
  for (const u of [-4, 4]) {
    b.box([u, 0, 2], 1.8, 7.6, 0.5, 0, WOOD[2]);
  }
  b.prism([-9, 2, 3.2], [9, 4.6, 3.6], 0.35, 0.3, 4, WOOD[0]);
  b.tilt(from, 0.06);
  b.turn(from, [0, 0, 0], turn);
  b.shift(from, x, y);
  b.lift(from, z);
}
