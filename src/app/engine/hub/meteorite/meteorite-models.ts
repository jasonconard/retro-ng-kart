import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { type Frame, TAU, bar, face, slab } from "../kermesse/kermesse-parts";
import { lowPoly } from "../progression/climb-models";
import { BINOCLE, WATCHERS } from "./meteorite-folk";
import {
  EDGE,
  GEODES,
  LEVEL,
  MID,
  RIDGE,
  ROCKS,
  METEOR,
  groundAt,
} from "./meteorite-layout";

/** Les modèles du cratère, autour de la météorite (x vers l'est, y vers le nord) */

const BRASS = ["#d9a24a", "#c98f3a", "#e6b765"];
const BRASS_DARK = "#8f6227";
const IRON = "#4a4560";
const ROCK = ["#4d4560", "#443c56", "#574e6b"];
export const TINTS = [
  ["#b07cf0", "#9563dd", "#c79bf8", "#e6ccff"],
  ["#72b4f5", "#5497e0", "#97cbfb", "#d4ecff"],
  ["#ee86cb", "#d768b2", "#f7a9dc", "#ffd9f1"],
] as const;

const here = (x: number, y: number, z: number): Vec => [
  x - MID.x,
  MID.y - y,
  z,
];
const wave = (k: number, by: number) => (((k * by) % 1) + 1) % 1;

/** Un cristal : un fût à six pans qui penche, sa pointe ; chaque pan a son ton, il brille */
function shaft(
  b: LowPolyBuilder,
  foot: Vec,
  [lx, ly]: readonly [number, number],
  long: number,
  r: number,
  tint: number,
  sides = 6
) {
  const n = Math.hypot(lx, ly, 1);
  const at = (t: number, wide: number, k: number): Vec => {
    const a = (k / sides) * TAU + long;
    return [
      foot[0] + (lx / n) * long * t + Math.cos(a) * wide,
      foot[1] + (ly / n) * long * t + Math.sin(a) * wide,
      foot[2] + (1 / n) * long * t,
    ];
  };
  const colors = TINTS[tint];
  const tip = at(1, 0, 0);
  const core = at(0.4, 0, 0);
  for (let k = 0; k < sides; k++) {
    const color = colors[k % 3];
    face(
      b,
      [
        at(0, r * 0.85, k),
        at(0, r * 0.85, k + 1),
        at(0.76, r, k + 1),
        at(0.76, r, k),
      ],
      core,
      color,
      true
    );
    face(
      b,
      [at(0.76, r, k), at(0.76, r, k + 1), tip],
      core,
      colors[(k % 2) + 2],
      true
    );
  }
}

/** Une touffe : un grand cristal, des petits qui s'écartent autour */
function cluster(
  b: LowPolyBuilder,
  foot: Vec,
  tall: number,
  tint: number,
  seed: number,
  small: number,
  sides = 6
) {
  shaft(
    b,
    foot,
    [(wave(seed, 0.618) - 0.5) * 0.3, (wave(seed, 0.381) - 0.5) * 0.3],
    tall,
    tall * 0.1,
    tint,
    sides
  );
  for (let k = 0; k < small; k++) {
    const a = (k / small) * TAU + seed;
    const long = tall * (0.3 + 0.32 * wave(seed + k, 0.7236));
    const off = tall * 0.1;
    shaft(
      b,
      [foot[0] + Math.cos(a) * off, foot[1] + Math.sin(a) * off, foot[2]],
      [Math.cos(a) * 0.55, Math.sin(a) * 0.55],
      long,
      long * 0.13,
      (tint + (k === 1 ? 1 : 0)) % 3,
      sides
    );
  }
}

export function ridgeModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, { x, y, tall, tint }] of RIDGE.entries()) {
      const z = groundAt(x, y) - 3;
      cluster(
        b,
        here(x, y, z),
        tall + 3,
        tint,
        k + 1,
        far ? 1 : 5,
        far ? 4 : 6
      );
      if (!far) {
        b.blob(here(x, y, z), tall * 0.24, tall * 0.1, ROCK[k % 3], 0.3);
      }
    }
  });
}

export function edgeModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, { x, y, tall, tint }] of EDGE.entries()) {
      cluster(b, here(x, y, groundAt(x, y) - 2), tall + 2, tint, k + 40, 3, 5);
    }
  });
}
// ---- La météorite, ses rochers ----

const ROCK_TOP = "#b3a6cc";
const STONE = ["#7d6f97", "#6f6289", "#8b7da5"];
const HOT = ["#ff9a3d", "#ffc65c", "#ff7a3a"];
const CRUST = ["#3b3440", "#463d4a", "#322c38"];

/** Une boule cabossée à moitié enterrée, fendue de braise */
export function stoneModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const [rows, sides] = far ? [4, 8] : [7, 14];
    const at = (j: number, k: number): Vec => {
      const v = -0.35 + (j / rows) * (Math.PI / 2 + 0.35);
      const a = ((k % sides) / sides) * TAU;
      const bump =
        j === rows ? 1 : 1 + 0.11 * Math.sin((k % sides) * 2.4 + j * 1.7);
      return [
        Math.cos(v) * Math.cos(a) * METEOR.r * bump,
        Math.cos(v) * Math.sin(a) * METEOR.r * bump,
        LEVEL + Math.sin(v) * METEOR.high * bump,
      ];
    };
    for (let j = 0; j < rows; j++) {
      for (let k = 0; k < sides; k++) {
        const crack = (k * 3 + j * 5) % 7 === 0;
        face(
          b,
          j === rows - 1
            ? [at(j, k), at(j, k + 1), at(rows, 0)]
            : [at(j, k), at(j, k + 1), at(j + 1, k + 1), at(j + 1, k)],
          [0, 0, LEVEL],
          crack ? HOT[(j + k) % 3] : CRUST[(j * 2 + k) % 3],
          crack
        );
      }
    }
  });
}

/** Un rocher : dessus plat bordé de clair, flancs qui se referment, cristaux dessous */
export function rocksModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [n, { x, y, r, top, deep, tint }] of ROCKS.entries()) {
      const sides = far ? 7 : 11;
      const [cx, cy] = here(x, y, 0);
      const at = (k: number, wide: number, down: number): Vec => {
        const a = ((k % sides) / sides) * TAU + n;
        const bump = 1 + 0.1 * Math.sin((k % sides) * 2.7 + n * 1.3 + down);
        const out = wide * (down > 2 ? bump : 1);
        return [cx + Math.cos(a) * out, cy + Math.sin(a) * out, top - down];
      };
      const core: Vec = [cx, cy, top - deep * 0.45];
      const tip: Vec = [cx, cy, top - deep];
      for (let k = 0; k < sides; k++) {
        const [e, f] = [r + 1.5, r * 0.8];
        face(b, [at(k, f, 0), at(k + 1, f, 0), [cx, cy, top]], core, ROCK_TOP);
        face(
          b,
          [at(k, e, 0), at(k + 1, e, 0), at(k + 1, f, 0), at(k, f, 0)],
          core,
          TINTS[tint][k % 3],
          true
        );
        face(
          b,
          [
            at(k, e, 0),
            at(k + 1, e, 0),
            at(k + 1, r * 0.72, deep * 0.5),
            at(k, r * 0.72, deep * 0.5),
          ],
          core,
          STONE[k % 3]
        );
        const vein = k % 3 === n % 3;
        face(
          b,
          [at(k, r * 0.72, deep * 0.5), at(k + 1, r * 0.72, deep * 0.5), tip],
          core,
          vein ? TINTS[tint][k % 2] : STONE[(k + 1) % 3],
          vein
        );
      }
    }
  });
}

/** Des éclats en suspens : un cristal couché, qui tourne (meteorite-view.ts) */
export function shardModel(tint: number): BufferGeometry {
  return lowPoly((b) => {
    shaft(b, [0, 0, 0], [0.2, 0.1], 9, 2.4, tint, 5);
    b.blob([0, 0, -1], 3.4, 2.6, ROCK[tint], 0.3);
  });
}

// ---- Le hameau ----

export function geodesModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [n, { x, y, r, way, tint }] of GEODES.entries()) {
      const z = groundAt(x, y) - 1.5;
      const [c, s] = [Math.cos(way), Math.sin(way)];
      const at: Frame = (u, v, up) =>
        here(x + u * c - v * s, y + u * s + v * c, z + up);
      const sides = far ? 7 : 12;
      const rows = far ? 3 : 5;
      // Une coque de roche en dôme, ouverte devant sur une bande de cristal
      const shell = (j: number, k: number, by = 1): Vec => {
        const v = (j / rows) * (Math.PI / 2);
        const a = (k / sides) * TAU;
        const bump = 1 + 0.07 * Math.sin(k * 2.3 + j * 1.9 + n);
        return at(
          Math.cos(v) * Math.cos(a) * r * bump * by,
          Math.cos(v) * Math.sin(a) * r * bump * by,
          Math.sin(v) * r * 1.15 * bump * by
        );
      };
      for (let j = 0; j < rows; j++) {
        for (let k = 0; k < sides; k++) {
          const crack = (k + n) % 4 === 1 && j > 0;
          face(
            b,
            j === rows - 1
              ? [shell(j, k), shell(j, k + 1), shell(j + 1, k)]
              : [
                  shell(j, k),
                  shell(j, k + 1),
                  shell(j + 1, k + 1),
                  shell(j + 1, k),
                ],
            at(0, 0, 0),
            crack ? TINTS[tint][(j + k) % 3] : ROCK[(j * 2 + k) % 3],
            crack
          );
        }
      }
      if (far) {
        continue;
      }
      // La porte ronde, son auvent, sa lanterne, des cristaux sur le toit
      const front = r * 0.98;
      slab(
        b,
        at,
        [front - 4, front + 1.6],
        [-4.4, 4.4],
        [0, 10.5],
        BRASS_DARK,
        BRASS[1]
      );
      slab(b, at, [front + 1, front + 2], [-3.2, 3.2], [0.6, 9], "#ffd98a");
      slab(b, at, [front, front + 5], [-5.4, 5.4], [10.5, 11.6], BRASS[0]);
      bar(b, at(front + 5, 6, 0), at(front + 5, 6, 9), 0.5, IRON);
      b.blob(at(front + 5, 6, 10), 1.6, 1.8, "#ffe9a8", 0, true);
      for (let k = 0; k < 4; k++) {
        const a = k * 1.9 + n;
        shaft(
          b,
          at(Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32, r * 1.02),
          [Math.cos(a) * 0.35, Math.sin(a) * 0.35],
          7 + k * 2.4,
          1.7,
          tint,
          5
        );
      }
    }
  });
}

export function watchersModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const { x, y, turn, size, look } of [BINOCLE, ...WATCHERS]) {
      const from = b.vertexCount;
      villagerModel(b, look);
      b.resize(from, size);
      b.turn(from, [0, 0, 0], turn);
      const [u, v, w] = here(x, y, groundAt(x, y));
      b.shift(from, u, v);
      b.lift(from, w);
    }
  });
}
