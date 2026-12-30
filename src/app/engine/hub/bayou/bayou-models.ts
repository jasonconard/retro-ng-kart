import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import {
  CREAM,
  type Frame,
  PAINTS,
  RED,
  TAU,
  WOOD,
  WOOD_DARK,
  YELLOW,
  bar,
  face,
  slab,
} from "../kermesse/kermesse-parts";
import { jitter, lowPoly, pick } from "../progression/climb-models";
import {
  BRIDGE,
  BRIDGES,
  DOCK,
  HOUSES,
  ISLE,
  LEVEL,
  MID,
  ROOTS,
  SURFACE,
  TREE,
  WICKS,
} from "./bayou-layout";

/** Les modèles du bayou, autour de son milieu (x vers l'est, y vers le nord, z de la carte) */

const BARK = ["#6d5844", "#5e4b3a", "#7a644e"];
const LEAF = ["#4c7a45", "#3f6b3d", "#5b8a4c", "#6b9950"];
const MOSS = ["#8fa878", "#7d9868"];
const own: Frame = (u, v, z) => [u, v, z];
export const here = (x: number, y: number, z: number): Vec => [
  x - MID.x,
  MID.y - y,
  z,
];
const turned = ([ox, oy]: readonly number[], a: number, h: number): Frame => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return (u, v, z) => [ox + u * c - v * s, oy + u * s + v * c, h + z];
};

/** Un lampion : ses six côtés et ses bouts, éclairés d'eux-mêmes */
function lamp(
  b: LowPolyBuilder,
  p: Vec,
  q: Vec,
  r0: number,
  r1: number,
  color: string,
  end: string
) {
  const core: Vec = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  const ring = ([x, y, z]: Vec, r: number) =>
    Array.from({ length: 6 }, (_, k): Vec => {
      const a = (k / 6) * TAU;
      return [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
    });
  const [low, high] = [ring(p, r0), ring(q, r1)];
  for (let k = 0; k < 6; k++) {
    const n = (k + 1) % 6;
    face(b, [low[k], low[n], high[n], high[k]], core, color, true);
  }
  face(b, low, core, end, true);
  face(b, high, core, end, true);
}

/** Une vitre allumée */
function pane(
  b: LowPolyBuilder,
  at: Frame,
  [u0, u1]: readonly [number, number],
  [v0, v1]: readonly [number, number],
  [z0, z1]: readonly [number, number]
) {
  const core = at((u0 + u1) / 2, (v0 + v1) / 2, (z0 + z1) / 2);
  const wide = u1 - u0 > v1 - v0;
  for (const s of [0, 1]) {
    const spot = (t: number, z: number) =>
      wide
        ? at(u0 + (u1 - u0) * t, s ? v1 : v0, z)
        : at(s ? u1 : u0, v0 + (v1 - v0) * t, z);
    face(
      b,
      [spot(0, z0), spot(1, z0), spot(1, z1), spot(0, z1)],
      core,
      "#ffd98a",
      true
    );
  }
}

/** Des racines en arceaux, un tronc noueux, un parasol de feuilles et sa mousse */
function mangrove(
  b: LowPolyBuilder,
  at: Frame,
  seed: number,
  r: number,
  high: number,
  far: boolean
) {
  const sides = far ? 5 : 8;
  const waist = high * 0.34;
  b.prism(
    at(0, 0, waist * 0.55),
    at(0, 0, high * 0.8),
    r * 0.62,
    r * 0.4,
    sides,
    BARK[0],
    BARK[1]
  );
  const roots = far ? 0 : 7;
  for (let k = 0; k < roots; k++) {
    const a = (k / roots) * TAU + jitter(seed, k, 1) * 0.3;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const knee = waist * (0.62 + 0.2 * jitter(seed, k, 2));
    const p: Vec[] = [
      at(c * r * 0.3, s * r * 0.3, waist),
      at(c * r * 0.8, s * r * 0.8, knee),
      at(c * r * 1.12, s * r * 1.12, -3),
    ];
    b.prism(p[0], p[1], r * 0.26, r * 0.2, 5, BARK[k % 3]);
    b.prism(p[1], p[2], r * 0.2, r * 0.13, 5, BARK[(k + 1) % 3]);
  }
  if (far) {
    b.prism(at(0, 0, -3), at(0, 0, waist), r, r * 0.6, sides, BARK[1]);
  }
  const crowns = far ? 2 : 5;
  for (let k = 0; k < crowns; k++) {
    const a = (k / crowns) * TAU + seed;
    const out = k === 0 ? 0 : r * 1.7;
    const size = r * (k === 0 ? 2.3 : 1.7);
    b.blob(
      at(Math.cos(a) * out, Math.sin(a) * out, high * (k === 0 ? 1 : 0.86)),
      size,
      size * 0.52,
      pick(LEAF, seed + k),
      0.16
    );
    for (let n = 0; n < (far ? 0 : 4); n++) {
      const t = a + n * 1.7;
      const [u, v] = [
        Math.cos(a) * out + Math.cos(t) * size * 0.8,
        Math.sin(a) * out + Math.sin(t) * size * 0.8,
      ];
      const long = r * (0.9 + 0.7 * (0.5 + 0.5 * jitter(seed + k, n, 5)));
      const z = high * 0.82;
      b.tri(
        at(u - 1.3, v, z),
        at(u + 1.3, v, z),
        at(u, v, z - long),
        MOSS[n % 2],
        true
      );
      b.tri(
        at(u, v - 1.3, z),
        at(u, v + 1.3, z),
        at(u, v, z - long),
        MOSS[(n + 1) % 2],
        true
      );
    }
  }
}

/** Une maison sur pilotis, sa galerie, son toit de tôle, sa fenêtre allumée ; porte vers +u */
function house(b: LowPolyBuilder, at: Frame, tint: number, far: boolean) {
  const floor = 13;
  const wall = pick(PAINTS, tint + 1);
  if (!far) {
    for (const u of [-10, 0, 10]) {
      for (const v of [-10, 10]) {
        bar(b, at(u, v, -5), at(u, v, floor), 1, WOOD_DARK);
      }
    }
    bar(b, at(-10, -10, 2), at(10, -10, 10), 0.6, WOOD_DARK);
    bar(b, at(-10, 10, 10), at(10, 10, 2), 0.6, WOOD_DARK);
  }
  slab(b, at, [-13, 14], [-13, 13], [floor, floor + 1.6], WOOD[1], WOOD[0]);
  slab(b, at, [-11, 6], [-10, 10], [floor + 1.6, floor + 16], wall, WOOD[2]);
  // (le toit à deux pentes, débordant sur la galerie)
  const [low, high] = [floor + 15, floor + 25];
  const core = at(0, 0, low);
  for (const s of [-1, 1]) {
    for (let k = 0; k < (far ? 1 : 5); k++) {
      const n = far ? 1 : 5;
      const [u0, u1] = [-13 + (28 * k) / n, -13 + (28 * (k + 1)) / n];
      face(
        b,
        [
          at(u0, s * 14, low),
          at(u1, s * 14, low),
          at(u1, 0, high),
          at(u0, 0, high),
        ],
        core,
        k % 2 ? "#a8623e" : "#93523a"
      );
    }
  }
  for (const u of [-11, 6]) {
    face(b, [at(u, -10, low), at(u, 10, low), at(u, 0, high - 1)], core, wall);
  }
  if (far) {
    return;
  }
  slab(b, at, [6, 6.6], [-3, 3], [floor + 1.6, floor + 11], "#4a3226");
  for (const v of [-6.8, 6.8]) {
    pane(b, at, [6, 6.7], [v - 1.8, v + 1.8], [floor + 6, floor + 11]);
    bar(b, at(13, v * 1.7, floor), at(13, v * 1.7, low), 0.7, WOOD_DARK);
  }
  pane(b, at, [-6, 0], [-10.6, -10], [floor + 6, floor + 11]);
  bar(b, at(-6, 5, high - 6), at(-6, 5, high + 5), 1.2, "#7f7a72");
  // (l'échelle)
  for (const v of [-1.8, 1.8]) {
    bar(b, at(14, v, floor + 1), at(17, v, -3), 0.4, WOOD[0]);
  }
  for (let z = 0; z < 4; z++) {
    bar(
      b,
      at(16.4 - z * 0.7, -1.8, z * 3.4 - 1),
      at(16.4 - z * 0.7, 1.8, z * 3.4 - 1),
      0.35,
      WOOD[2]
    );
  }
}

/** Le poteau d'une lanterne, sa cage ; la flamme est à part (allumée ou non) */
function wickPost(b: LowPolyBuilder, at: Frame, far: boolean) {
  bar(b, at(0, 0, -4), at(0, 0, 19), 0.8, WOOD_DARK);
  bar(b, at(0, 0, 18.4), at(5, 0, 18.4), 0.6, WOOD_DARK);
  if (!far) {
    bar(b, at(5, 0, 18.4), at(5, 0, 16.6), 0.25, "#3b3d47");
    b.prism(at(5, 0, 15.6), at(5, 0, 17), 2.4, 0.6, 6, "#3b3d47");
    b.prism(
      at(5, 0, 10.4),
      at(5, 0, 11.2),
      1.9,
      1.9,
      6,
      "#3b3d47",
      "#3b3d47",
      true
    );
    b.prism(at(5, 0, 11.2), at(5, 0, 15.6), 1.5, 1.7, 6, "#6f7f86");
  }
}
export const WICK_AT = { u: 5, z: 13.4 } as const;
export function wickModel(): BufferGeometry {
  return lowPoly((b) => {
    for (let k = 0; k < 6; k++) {
      const [p, q] = [(k / 6) * TAU, ((k + 1) / 6) * TAU];
      const spot = (a: number, r: number, z: number): Vec => [
        Math.cos(a) * r,
        Math.sin(a) * r,
        z,
      ];
      const color = k % 2 ? "#fff1b0" : "#ffcf5a";
      b.tri(
        spot(p, 1.95, -2.2),
        spot(q, 1.95, -2.2),
        spot(q, 2.1, 2.2),
        color,
        true,
        true
      );
      b.tri(
        spot(p, 1.95, -2.2),
        spot(q, 2.1, 2.2),
        spot(p, 2.1, 2.2),
        color,
        true,
        true
      );
    }
  });
}

/** Un pont en dos d'âne : ses planches, ses rampes de corde, ses pieux */
function bridge(b: LowPolyBuilder, k: number, far: boolean) {
  const { line } = BRIDGES[k];
  const { half } = BRIDGE;
  const point = (n: number, v: number, z: number): Vec => {
    const [p, q] = [
      line[Math.max(0, n - 1)],
      line[Math.min(line.length - 1, n + 1)],
    ];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [nx, ny] = [-(q[1] - p[1]) / long, (q[0] - p[0]) / long];
    const [x, y, h] = line[n];
    return here(x + nx * v, y + ny * v, h + z);
  };
  for (let n = 0; n + 1 < line.length; n++) {
    const core = point(n, 0, -8);
    const color = WOOD[n % 3];
    face(
      b,
      [
        point(n, -half, 0),
        point(n + 1, -half, 0),
        point(n + 1, half, 0),
        point(n, half, 0),
      ],
      core,
      color
    );
    face(
      b,
      [
        point(n, -half, -2.4),
        point(n + 1, -half, -2.4),
        point(n + 1, half, -2.4),
        point(n, half, -2.4),
      ],
      point(n, 0, 6),
      WOOD_DARK
    );
    for (const s of [-1, 1]) {
      face(
        b,
        [
          point(n, s * half, -2.4),
          point(n + 1, s * half, -2.4),
          point(n + 1, s * half, 0),
          point(n, s * half, 0),
        ],
        core,
        WOOD_DARK
      );
      if (n >= 4 && n < 21 && !far) {
        bar(
          b,
          point(n, s * (half + 1), 6.4),
          point(n + 1, s * (half + 1), 6.4),
          0.55,
          "#d9c7a0",
          3
        );
        if (n % 2 === 0) {
          bar(
            b,
            point(n, s * (half + 1), -3),
            point(n, s * (half + 1), 7.4),
            0.8,
            WOOD[1]
          );
        }
      }
    }
  }
  for (const n of [4, 21]) {
    for (const s of [-1, 1]) {
      const [x, y] = point(n, s * (half + 1), 0);
      const z = point(n, 0, 0)[2];
      b.prism(
        [x, y, SURFACE - 5],
        [x, y, z + 12],
        1.5,
        1.3,
        6,
        WOOD_DARK,
        WOOD[2],
        true
      );
    }
  }
}

export function groveModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, { x, y, r }] of ROOTS.entries()) {
      const [ox, oy] = here(x, y, 0);
      mangrove(
        b,
        turned([ox, oy], k * 2.4, LEVEL),
        k,
        r,
        62 + 9 * jitter(k, 2, 3),
        far
      );
      // (une bande peinte : ils se voient de loin, on les contourne)
      if (!far) {
        const tint = k % 2 ? RED : YELLOW;
        b.prism(
          [ox, oy, LEVEL + 24],
          [ox, oy, LEVEL + 28],
          r * 0.68,
          r * 0.66,
          8,
          tint
        );
      }
    }
    // (le grand cyprès de l'île)
    const at = turned([0, 0], 0.4, LEVEL);
    mangrove(b, at, 31, TREE.r, TREE.high, far);
    for (let k = 0; k < (far ? 2 : 6); k++) {
      const a = (k / 6) * TAU + 0.5;
      const z = TREE.high * (0.5 + 0.07 * (k % 3));
      const [u, v] = [Math.cos(a) * 44, Math.sin(a) * 44];
      bar(b, at(0, 0, z - 14), at(u, v, z + 6), 2.6, BARK[1], 5);
      b.blob(at(u, v, z + 10), 26, 12, pick(LEAF, k), 0.18);
    }
  });
}

/** Les lampions pendus au grand cyprès : leurs places (repère du bayou) */
export const HANGING: readonly Vec[] = Array.from({ length: 14 }, (_, k) => {
  const a = k * 2.4;
  const r = 20 + (k % 5) * 6;
  return [Math.cos(a) * r, Math.sin(a) * r, LEVEL + 44 + ((k * 13) % 40)];
});

export function villageModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const { x, y, turn, tint } of HOUSES) {
      const [ox, oy] = here(x, y, 0);
      house(b, turned([ox, oy], turn, LEVEL - 2), tint, far);
    }
    for (const k of [0, 1]) {
      bridge(b, k, far);
    }
    for (const [k, { x, y, h }] of WICKS.entries()) {
      const [ox, oy] = here(x, y, 0);
      wickPost(b, turned([ox, oy], k * 1.3, h), far);
    }
    if (far) {
      return;
    }
    // (le ponton de la promenade, son panneau)
    const a = (-DOCK.angle * Math.PI) / 180;
    const dock = turned([0, 0], a, LEVEL);
    for (let k = 0; k < 9; k++) {
      slab(
        b,
        dock,
        [196 + k * 5, 200.4 + k * 5],
        [-11, 11],
        [-0.6, 0.7],
        WOOD[k % 3],
        WOOD_DARK
      );
    }
    for (const v of [-11, 11]) {
      b.prism(
        dock(197, v, -8),
        dock(197, v, 7),
        1.4,
        1.2,
        6,
        WOOD_DARK,
        WOOD[2],
        true
      );
    }
    // (les fils et leurs lampions, des maisons au grand cyprès)
    for (const { x, y } of HOUSES) {
      const [ox, oy] = here(x, y, 0);
      const n = 9;
      const at = (t: number): Vec => [
        ox * (1 - t),
        oy * (1 - t),
        LEVEL + 40 + 34 * t - 44 * t * (1 - t),
      ];
      for (let k = 0; k < n; k++) {
        bar(b, at(k / n), at((k + 1) / n), 0.18, "#3b3d47", 3);
        const [u, v, z] = at((k + 0.5) / n);
        const tint = ["#ffb84a", "#ff8a6a", "#8fe0c0"][k % 3];
        lamp(b, [u, v, z - 3.4], [u, v, z], 0.8, 1.6, tint, tint);
        lamp(b, [u, v, z - 5.6], [u, v, z - 3.4], 0.5, 0.8, tint, tint);
      }
    }
    for (const [u, v, z] of HANGING) {
      bar(b, [u, v, z + 5], [u, v, z + 26], 0.18, "#3b3d47", 3);
      lamp(b, [u, v, z], [u, v, z + 5], 1.8, 2.4, "#ffb84a", "#ff8a6a");
    }
  });
}

/** Les nénuphars, les roseaux, les barques, les filets : tout ce qui se traverse */
export function weedsModel(): BufferGeometry {
  return lowPoly((b) => {
    for (let k = 0; k < 74; k++) {
      const a = k * 2.399;
      const outer = k % 2 === 0;
      const r = outer
        ? 199 + 20 * jitter(k, 4, 1) * 0.5
        : ISLE + 13 + 12 * jitter(k, 4, 1) * 0.5;
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
      const size = 2.6 + 1.8 * (0.5 + 0.5 * jitter(k, 1, 7));
      const n = 7;
      for (let j = 0; j < n - 1; j++) {
        const [p, q] = [(j / n) * TAU + a, ((j + 1) / n) * TAU + a];
        b.tri(
          [x, y, SURFACE + 0.9],
          [x + Math.cos(p) * size, y + Math.sin(p) * size, SURFACE + 0.9],
          [x + Math.cos(q) * size, y + Math.sin(q) * size, SURFACE + 0.9],
          pick(LEAF, k + (j % 2)),
          true
        );
      }
      if (k % 5 === 0) {
        b.blob([x, y, SURFACE + 2], 1.3, 1.1, "#f7a8c4", 0.1);
      }
    }
    for (let k = 0; k < 60; k++) {
      const a = k * 2.399 + 0.7;
      const r = k % 3 === 0 ? ISLE + 3 : 223 + 3 * jitter(k, 2, 2);
      const angle = ((((-a * 180) / Math.PI) % 360) + 360) % 360;
      if ([90, 270, DOCK.angle].some((d) => Math.abs(angle - d) < 9)) {
        continue;
      }
      for (let n = 0; n < 3; n++) {
        const [x, y] = [
          Math.cos(a) * r + n * 1.6 - 1.6,
          Math.sin(a) * r + ((n * 7) % 3) - 1,
        ];
        const z = 9 + 5 * jitter(k, n, 4);
        bar(
          b,
          [x, y, SURFACE - 2],
          [x + 0.8, y, SURFACE + z],
          0.25,
          LEAF[2],
          3
        );
        b.prism(
          [x + 0.8, y, SURFACE + z - 1],
          [x + 0.9, y, SURFACE + z + 2.6],
          0.6,
          0.6,
          5,
          "#7a5230",
          "#7a5230",
          true
        );
      }
    }
  });
}

/** L'hydroglisseur : l'avant vers +y ; repère : la surface de l'eau */
export function boatModel(hull: string, trim: string): BufferGeometry {
  return lowPoly((b) => {
    // (une coque plate, le nez relevé)
    const rows: readonly (readonly [number, number, number])[] = [
      [-22, 10, 0],
      [14, 10.5, 0],
      [24, 9, 4.5],
    ];
    for (let k = 0; k + 1 < rows.length; k++) {
      const [[v0, w0, z0], [v1, w1, z1]] = [rows[k], rows[k + 1]];
      const core: Vec = [0, (v0 + v1) / 2, 1.4 + (z0 + z1) / 2];
      face(
        b,
        [
          [-w0, v0, z0 + 2.8],
          [w0, v0, z0 + 2.8],
          [w1, v1, z1 + 2.8],
          [-w1, v1, z1 + 2.8],
        ],
        core,
        WOOD[k]
      );
      face(
        b,
        [
          [-w0, v0, z0 - 1],
          [w0, v0, z0 - 1],
          [w1, v1, z1 - 1],
          [-w1, v1, z1 - 1],
        ],
        core,
        trim
      );
      for (const s of [-1, 1]) {
        face(
          b,
          [
            [s * w0, v0, z0 - 1],
            [s * w1, v1, z1 - 1],
            [s * w1, v1, z1 + 4.4],
            [s * w0, v0, z0 + 4.4],
          ],
          core,
          hull
        );
        bar(b, [s * w0, v0, z0 + 4.4], [s * w1, v1, z1 + 4.4], 0.6, trim);
      }
    }
    face(
      b,
      [
        [-9, 24, 3.5],
        [9, 24, 3.5],
        [9, 24, 8.9],
        [-9, 24, 8.9],
      ],
      [0, 10, 5],
      hull
    );
    face(
      b,
      [
        [-10, -22, -1],
        [10, -22, -1],
        [10, -22, 4.4],
        [-10, -22, 4.4],
      ],
      [0, 0, 2],
      hull
    );
    // (le banc haut du pilote, le moteur, la cage, les gouvernails)
    for (const s of [-1, 1]) {
      bar(b, [s * 3.4, -5, 2.8], [s * 2.8, -8, 10], 0.5, "#8a939c");
      bar(b, [s * 3.4, -12, 2.8], [s * 2.8, -10, 10], 0.5, "#8a939c");
      slab(b, own, [s * 5 - 0.4, s * 5 + 0.4], [-25.4, -21], [6, 17], trim);
    }
    slab(b, own, [-3.6, 3.6], [-11, -6.4], [10, 11.2], RED);
    slab(b, own, [-3.6, 3.6], [-11.6, -10.8], [11.2, 15.6], RED);
    slab(b, own, [-3, 3], [-18, -12.4], [4, 11], "#4a4d57", "#6b6f7a");
    for (let k = 0; k < 16; k++) {
      const [p, q] = [(k / 16) * TAU, ((k + 1) / 16) * TAU];
      for (const v of [-21, -17.6]) {
        bar(
          b,
          [Math.cos(p) * 9.4, v, 12 + Math.sin(p) * 9.4],
          [Math.cos(q) * 9.4, v, 12 + Math.sin(q) * 9.4],
          0.35,
          CREAM,
          3
        );
      }
      bar(
        b,
        [Math.cos(p) * 9.4, -21, 12 + Math.sin(p) * 9.4],
        [Math.cos(p) * 9.4, -17.6, 12 + Math.sin(p) * 9.4],
        0.25,
        CREAM,
        3
      );
      if (k % 2 === 0) {
        bar(
          b,
          [Math.cos(p) * 9.4, -21, 12 + Math.sin(p) * 9.4],
          [0, -21.4, 12],
          0.2,
          CREAM,
          3
        );
      }
    }
    for (const s of [-1, 1]) {
      lamp(
        b,
        [s * 9, 20, 6.8],
        [s * 9, 20, 9.6],
        1.3,
        1.6,
        "#ffd98a",
        "#fff1b0"
      );
    }
  });
}
/** Son hélice, autour de son axe (y) */
export const PROP_AT: Vec = [0, -19.3, 12];
export function propModel(): BufferGeometry {
  return lowPoly((b) => {
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const p = (r: number, w: number, v: number): Vec => [
        c * r - s * w,
        v,
        s * r + c * w,
      ];
      face(
        b,
        [
          p(1, -0.7, -0.4),
          p(8.4, -1.4, -0.7),
          p(8.4, 1.4, 0.7),
          p(1, 0.7, 0.4),
        ],
        [0, 30, 0],
        WOOD_DARK,
        false
      );
      face(
        b,
        [
          p(1, -0.7, -0.4),
          p(8.4, -1.4, -0.7),
          p(8.4, 1.4, 0.7),
          p(1, 0.7, 0.4),
        ],
        [0, -30, 0],
        WOOD[0],
        false
      );
    }
    b.prism([0, -1, 0], [0, 1, 0], 1.3, 1.3, 7, YELLOW, YELLOW, true);
  });
}
/** Son sillage, à plat : long d'une unité ×60 vers l'arrière */
export function wakeModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const s of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const [t0, t1] = [k / 5, (k + 0.72) / 5];
        const p = (t: number, w: number): Vec => [
          s * (9 + 16 * t + w * (1 - t)),
          8 - 62 * t,
          0.5,
        ];
        b.tri(
          p(t0, 0),
          p(t1, 0),
          p(t1, 3.4),
          k % 2 ? "#e8fbf6" : "#c9efe6",
          true
        );
        b.tri(
          p(t0, 0),
          p(t1, 3.4),
          p(t0, 3.4),
          k % 2 ? "#e8fbf6" : "#c9efe6",
          true
        );
      }
    }
  });
}

/** Une mâchoire du dentier : les dents vers le haut ; l'avant vers +y */
export function jawModel(): BufferGeometry {
  return lowPoly((b) => {
    const n = 11;
    const at = (t: number, r: number, z: number): Vec => {
      const a = Math.PI * t;
      return [Math.cos(a) * 4.4 * r, Math.sin(a) * 7.4 * r - 2, z];
    };
    for (let k = 0; k < n; k++) {
      const [t0, t1] = [k / n, (k + 1) / n];
      const core = at((t0 + t1) / 2, 0.9, 0.9);
      const gum = k % 2 ? "#e8707c" : "#f0838e";
      face(
        b,
        [
          at(t0, 1.06, 0),
          at(t1, 1.06, 0),
          at(t1, 1.06, 1.9),
          at(t0, 1.06, 1.9),
        ],
        core,
        gum
      );
      face(
        b,
        [
          at(t0, 0.68, 0),
          at(t1, 0.68, 0),
          at(t1, 0.68, 1.9),
          at(t0, 0.68, 1.9),
        ],
        core,
        gum
      );
      face(
        b,
        [
          at(t0, 1.06, 1.9),
          at(t1, 1.06, 1.9),
          at(t1, 0.68, 1.9),
          at(t0, 0.68, 1.9),
        ],
        core,
        gum
      );
      face(
        b,
        [at(t0, 1.06, 0), at(t1, 1.06, 0), at(t1, 0.68, 0), at(t0, 0.68, 0)],
        core,
        gum
      );
      const mid = (t0 + t1) / 2;
      b.prism(
        at(mid, 0.88, 1.7),
        at(mid, 0.9, k % 3 === 1 ? 4.6 : 3.7),
        0.85,
        0.32,
        5,
        "#fffdf2",
        "#ffffff",
        true
      );
    }
  });
}

/** La flèche posée devant l'arbre à passer : de ce côté (montre +x) */
export function arrowModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const x of [-9, 0, 9]) {
      for (const s of [-1, 1]) {
        const p: Vec[] = [
          [x - 5, s * 8, 0.8],
          [x, s * 8, 0.8],
          [x + 6, 0, 0.8],
          [x + 1, 0, 0.8],
        ];
        b.tri(p[0], p[1], p[2], "#ffe14a", true, true);
        b.tri(p[0], p[2], p[3], "#ffc21a", true, true);
      }
    }
  });
}
