import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { DIGGERS } from "./ixcalune-folk";
import {
  ARCHES,
  AVENUE,
  type Arch,
  BRAZIERS,
  BRAZIER_R,
  CAMP,
  COLUMNS,
  COLUMN_R,
  type Column,
  DISC,
  HEAD,
  HEADS,
  type Head,
  IXCALUNE,
  LANE,
  LEAP,
  LOOP,
  PILLAR,
  RAILS,
  RAIL_HALF,
  RAIL_TALL,
  RAMPS,
  STELAE,
  STELE,
  SUMMIT,
  TABLE,
  TEMPLE,
  TIERS,
  WELL,
} from "./ixcalune-layout";

/**
 * Ixcalune, modelée (ixcalune-layout.ts) : pierre sombre et moussue, lianes, jade et or.
 * Repère : le milieu de la pyramide, x vers l'est, y vers le nord, z au-dessus de la place.
 * `far` : le modèle de loin, la même silhouette.
 */

const STONE = ["#737b66", "#68705c", "#7e866e", "#6c7560", "#787f67"];
const DARK = ["#555d4e", "#4d5547", "#5d6554"];
const PAVE = ["#939a7e", "#878e74", "#9da487", "#7f8770"];
const MOSS = ["#5f8a3e", "#6f9a48", "#527a37"];
const LEAF = ["#2f7d3c", "#3b9147", "#256932", "#4da452"];
const HOLE = "#1d211d";
const JADE = "#2fbfa9";
const JADE_LIT = "#6ff2dc";
const GOLD = "#d9a83a";
const GOLD_PALE = "#f1cd6a";
const RED = "#9a4a3a";
const WOOD = "#7a5836";
const WOOD_DARK = "#523a25";
const CANVAS = "#e4d8b8";
const BRONZE = "#6d5a34";
const FIRE = ["#ff8a2e", "#ffc24a", "#fff0a0"];
/** Ce qui est posé s'enfonce d'autant sous la place */
const ROOT = 7;

const here = (x: number, y: number): readonly [number, number] => [
  x - IXCALUNE.x,
  IXCALUNE.y - y,
];

/** Tourne puis pose (carte) ce qui a été bâti depuis `from` */
function place(
  b: LowPolyBuilder,
  from: number,
  at: { x: number; y: number },
  z: number,
  turn: number
) {
  b.turn(from, [0, 0, 0], turn);
  b.shift(from, ...here(at.x, at.y));
  b.lift(from, z);
}

/** La lueur propre d'une pièce : visible la nuit */
const lit = (
  b: LowPolyBuilder,
  p: readonly [Vec, Vec, Vec, Vec],
  color: string
) => {
  b.tri(p[0], p[1], p[2], color, true, true);
  b.tri(p[0], p[2], p[3], color, true, true);
};

// ---- La pyramide ----

/** Un point d'une face (0 : nord, puis dans le sens de la montée), à `s` le long, `out` du
 * milieu */
const onFace = (face: number, s: number, out: number, z: number): Vec =>
  (
    [
      [s, out, z],
      [out, -s, z],
      [-s, -out, z],
      [-out, s, z],
    ] as const
  )[face] as unknown as Vec;

/** Une liane qui pend du bord : deux ou trois longueurs, ses feuilles */
function vine(
  b: LowPolyBuilder,
  face: number,
  s: number,
  out: number,
  top: number,
  long: number,
  seed: number
) {
  const wide = 2.6 + 1.6 * jitter(seed, 1, 3);
  const cuts = 3;
  const at = (k: number, side: number): Vec =>
    onFace(
      face,
      s + side * wide * (1 - (k / cuts) * 0.55) + 3 * jitter(seed, k, 5),
      out + 1 + 0.6 * k,
      top + 0.8 - (long * k) / cuts
    );
  for (let k = 0; k < cuts; k++) {
    const color = pick(LEAF, seed + k);
    b.tri(at(k, -1), at(k, 1), at(k + 1, 0), color, true);
    b.tri(at(k, 1), at(k + 1, 1), at(k + 1, 0), pick(LEAF, seed + k + 1), true);
  }
  // (la touffe d'où elle tombe)
  b.blob(
    onFace(face, s, out - 2, top + 0.6),
    wide * 1.9,
    2.6,
    pick(MOSS, seed),
    0.2
  );
}

/** Un rideau de lierre : des bandes serrées de longueurs inégales, une touffe au bord */
function curtain(
  b: LowPolyBuilder,
  face: number,
  middle: number,
  out: number,
  top: number,
  [wide, long]: readonly [number, number],
  seed: number
) {
  const strips = Math.max(3, Math.round(wide / 6));
  const foot = (k: number) =>
    long *
    (0.42 + 0.58 * Math.sin(((k + 0.5) / (strips + 1)) * Math.PI)) *
    (1 + 0.28 * jitter(seed, k, 5));
  for (let k = 0; k < strips; k++) {
    const s = (t: number) => middle - wide / 2 + (wide * (k + t)) / strips;
    const off = 0.8 + 0.5 * (k % 2);
    const low = foot(k);
    const mid = low * 0.55;
    const at = (t: number, down: number, more = 0): Vec =>
      onFace(face, s(t), out + off + more, top + 0.6 - down);
    const color = pick(LEAF, seed + k * 3 + 2 * jitter(k, seed, 7));
    quad(b, [at(0, 0), at(1, 0), at(1.1, mid, 0.9), at(-0.1, mid, 0.9)], color);
    b.tri(
      at(-0.1, mid, 0.9),
      at(1.1, mid, 0.9),
      at(0.5 + 0.3 * jitter(k, seed, 9), low, 0.3),
      pick(LEAF, seed + k * 3 + 1),
      true
    );
  }
  for (let k = 0; k < Math.max(1, wide / 17); k++) {
    b.blob(
      onFace(face, middle - wide / 2 + 9 + k * 16, out - 3, top + 1),
      7 + 3 * jitter(seed, k, 13),
      4,
      pick(MOSS, seed + k),
      0.22
    );
  }
}

/** Ce que la jungle a repris : rideaux, lianes, buissons au pied des murs sans rampe */
function growth(b: LowPolyBuilder) {
  let seed = 1;
  for (const [k, [half, top]] of TIERS.entries()) {
    const low = k ? TIERS[k - 1][1] : 0;
    for (let face = 0; face < 4; face++) {
      // (au-dessus d'une rampe, on n'en laisse pas pendre jusqu'aux karts)
      const driven = face === k % 4;
      const groups = Math.round(half / 58);
      for (let g = 0; g < groups; g++) {
        seed++;
        const step = (2 * half) / groups;
        const middle =
          -half +
          step * (g + 0.5) +
          step * 0.3 * jitter(g * 7 + k, face * 5, 31);
        const size = 0.5 + 0.5 * jitter(seed, face, 3);
        const wide = Math.min(
          14 + 44 * size,
          2 * (half - Math.abs(middle)) - 6
        );
        if (wide < 9) {
          continue;
        }
        const long = (top - low) * (driven ? 0.2 : 0.4 + 0.5 * size);
        curtain(b, face, middle, half, top, [wide, long], seed);
        for (const side of [-1, 1]) {
          const s = middle + side * (wide / 2 + 6);
          if (Math.abs(s) < half - 5) {
            vine(b, face, s, half, top, long * 0.8, seed * 2 + side);
          }
        }
        if (!driven && k !== 4) {
          b.blob(
            onFace(face, middle + 26 * jitter(seed, 4, 6), half + 6, low + 2),
            10 + 5 * size,
            7 + 4 * size,
            pick(LEAF, seed),
            0.2
          );
        }
      }
    }
  }
}

/** Un masque de pierre au milieu d'une face : ses yeux et ses dents de jade */
function mask(
  b: LowPolyBuilder,
  face: number,
  s: number,
  out: number,
  z: number,
  k: number
) {
  const part = (
    x: number,
    y: number,
    w: number,
    h: number,
    deep: number,
    color: string,
    bright = false
  ) => {
    const p = (dx: number, dz: number, o: number) =>
      onFace(face, s + (x + dx) * k, out + o * k, z + (y + dz) * k);
    const front = [
      p(-w, -h, deep),
      p(w, -h, deep),
      p(w, h, deep),
      p(-w, h, deep),
    ] as const;
    if (bright) {
      lit(b, front, color);
      return;
    }
    quad(b, front, color);
    for (const [x0, z0, x1, z1] of [
      [-w, h, w, h],
      [-w, -h, -w, h],
      [w, -h, w, h],
    ]) {
      quad(
        b,
        [p(x0, z0, deep), p(x1, z1, deep), p(x1, z1, 0), p(x0, z0, 0)],
        DARK[0]
      );
    }
  };
  part(0, 0, 17, 13, 2, STONE[2]);
  part(0, 11, 20, 3.4, 4, STONE[0]);
  part(0, 15.6, 11, 2, 3.4, GOLD);
  for (const d of [-1, 1]) {
    part(d * 8.4, 4, 5, 3.4, 3, HOLE);
    part(d * 8.4, 4, 2.4, 2.2, 3.4, JADE_LIT, true);
    part(d * 21, 1, 3, 6, 3, JADE);
  }
  part(0, -0.6, 3, 5, 5.4, STONE[4]);
  part(0, -8.4, 11, 2.8, 3, HOLE);
  for (const d of [-7.4, -2.5, 2.5, 7.4]) {
    part(d, -7.6, 1.5, 2, 3.6, GOLD_PALE);
  }
}

/** Un degré : ses quatre faces en assises de blocs, son dessus dallé */
function tier(b: LowPolyBuilder, k: number) {
  const [half, top] = TIERS[k];
  const low = k ? TIERS[k - 1][1] : -ROOT;
  const inner = k < 4 ? TIERS[k + 1][0] : 0;
  const tall = top - low;
  // (un soubassement, un grand panneau en retrait, une corniche)
  const courses: readonly (readonly [number, number, number])[] = [
    [0, 0.2, 0],
    [0.2, 0.5, -2.4],
    [0.5, 0.82, -2.4],
    [0.82, 1, 0],
  ];
  for (let face = 0; face < 4; face++) {
    const n = Math.round(half / 21);
    for (const [row, [z0, z1, out]] of courses.entries()) {
      for (let i = 0; i < n; i++) {
        const s = (t: number) => -half + (2 * half * t) / n;
        const o = half + out;
        const [za, zb] = [low + tall * z0, low + tall * z1];
        quad(
          b,
          [
            onFace(face, s(i), o, za),
            onFace(face, s(i + 1), o, za),
            onFace(face, s(i + 1), o, zb),
            onFace(face, s(i), o, zb),
          ],
          pick(
            out ? DARK : STONE,
            i * 7 + row * 3 + face + 3 * jitter(i, row, k)
          )
        );
      }
      // (le dessous de la corniche, le dessus du soubassement)
      if (row === 0 || row === 3) {
        const z = low + tall * (row ? z0 : z1);
        quad(
          b,
          [
            onFace(face, -half, half, z),
            onFace(face, half, half, z),
            onFace(face, half, half - 3, z),
            onFace(face, -half, half - 3, z),
          ],
          row ? DARK[1] : MOSS[k % 3]
        );
      }
    }
  }
  // Son dessus : des dalles, de la mousse entre elles
  const cell = 27;
  const m = Math.round((2 * half) / cell);
  const step = (2 * half) / m;
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < m; j++) {
      const [x, y] = [-half + step * i, -half + step * j];
      if (
        Math.max(Math.abs(x + step / 2), Math.abs(y + step / 2)) <
        inner - step
      ) {
        continue;
      }
      const mossy = jitter(i * 3 + k, j * 5, 11) > 0.55;
      const color = mossy ? pick(MOSS, i + j) : pick(PAVE, i * 3 + j * 7 + k);
      quad(
        b,
        [
          [x, y, top],
          [x + step, y, top],
          [x + step, y + step, top],
          [x, y + step, top],
        ],
        color
      );
    }
  }
}

/** Une rampe, pleine, et le palier de son angle */
function ramp(b: LowPolyBuilder, k: number) {
  const { a, b: end, corner } = RAMPS[k];
  const face = k % 4;
  const out = TIERS[k][0] + LANE;
  const low = k ? TIERS[k - 1][1] : -ROOT;
  const long = Math.hypot(end[0] - a[0], end[1] - a[1]);
  const start = [-230, -230, -200, -150, -100][k];
  const last = start + long + 2 * LANE;
  const zAt = (s: number) =>
    a[2] + (corner[2] - a[2]) * Math.min(1, (s - start) / long);
  const cuts = Math.round((last - start) / 18);
  const at = (i: number) => {
    // (une coupe juste au sommet de la rampe)
    const flat = Math.round((long / (last - start)) * cuts);
    return i <= flat
      ? start + (long * i) / flat
      : start + long + (2 * LANE * (i - flat)) / (cuts - flat);
  };
  const lift = 0.25;
  for (let i = 0; i < cuts; i++) {
    const [s0, s1] = [at(i), at(i + 1)];
    const [z0, z1] = [zAt(s0) + lift, zAt(s1) + lift];
    // (les dalles, une sur deux plus claire ; de la mousse au pied du mur)
    for (const [o0, o1, n] of [
      [out - LANE, out - 6, 0],
      [out - 6, out + LANE, 1],
    ] as const) {
      const mossy = !n && jitter(i, k, 23) > 0.1;
      quad(
        b,
        [
          onFace(face, s0, o0, z0),
          onFace(face, s1, o0, z1),
          onFace(face, s1, o1, z1),
          onFace(face, s0, o1, z0),
        ],
        mossy ? pick(MOSS, i) : pick(PAVE, i * 2 + n + (i % 2))
      );
    }
    // (son flanc)
    const o = out + LANE;
    const middle = (z: number) => low + (z - low) * 0.5;
    for (const [p, q, n] of [
      [() => low, middle, 0],
      [middle, (z: number) => z, 1],
    ] as const) {
      quad(
        b,
        [
          onFace(face, s0, o, p(z0)),
          onFace(face, s1, o, p(z1)),
          onFace(face, s1, o, q(z1)),
          onFace(face, s0, o, q(z0)),
        ],
        pick(STONE, i * 3 + n * 2 + k + 2 * jitter(i, n, k))
      );
    }
  }
  // (le bout du palier)
  quad(
    b,
    [
      onFace(face, last, out - LANE, low),
      onFace(face, last, out + LANE, low),
      onFace(face, last, out + LANE, corner[2]),
      onFace(face, last, out - LANE, corner[2]),
    ],
    STONE[1],
    STONE[3]
  );
}

/** Les murets : des blocs inégaux, quelques-uns éboulés, un ruban de jade */
function rails(b: LowPolyBuilder) {
  for (const [n, { a, b: end }] of RAILS.entries()) {
    const long = Math.hypot(end[0] - a[0], end[1] - a[1]);
    const cuts = Math.max(1, Math.round(long / 17));
    const turn = Math.atan2(a[1] - end[1], end[0] - a[0]);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    for (let k = 0; k < cuts; k++) {
      const p = (t: number, side: number, up: number): Vec => {
        const e = (k + t) / cuts;
        const [x, y] = here(
          a[0] + (end[0] - a[0]) * e,
          a[1] + (end[1] - a[1]) * e
        );
        return [
          x - s * side * RAIL_HALF,
          y + c * side * RAIL_HALF,
          a[2] + (end[2] - a[2]) * e - IXCALUNE.z + up,
        ];
      };
      const tall = RAIL_TALL + 1.6 * jitter(k, n, 7) - 0.6;
      const color = pick(STONE, k * 3 + n + 2 * jitter(k, n, 2));
      const top = jitter(k, n, 9) > 0.35 ? pick(MOSS, k + n) : STONE[2];
      const [e0, e1] = [0.03, 0.97];
      for (const side of [-1, 1]) {
        quad(
          b,
          [
            p(e0, side, -1),
            p(e1, side, -1),
            p(e1, side, tall),
            p(e0, side, tall),
          ],
          color
        );
      }
      quad(
        b,
        [p(e0, -1, tall), p(e1, -1, tall), p(e1, 1, tall), p(e0, 1, tall)],
        top
      );
      for (const e of [e0, e1]) {
        quad(
          b,
          [p(e, -1, -1), p(e, 1, -1), p(e, 1, tall), p(e, -1, tall)],
          DARK[1]
        );
      }
    }
  }
}

/** Le grand escalier des prêtres, sur la face nord : peint, contre chaque degré */
function stairs(b: LowPolyBuilder) {
  for (const [k, [half, top]] of TIERS.entries()) {
    // (la rampe du nord et la dernière passent devant les siens)
    const low = k ? TIERS[k - 1][1] : 0;
    if (k === 0 || k === 4) {
      continue;
    }
    const rows = 7;
    for (const [face, mid] of [
      [0, k === 2 ? -120 : 0],
      [2, k === 1 ? 170 : 0],
    ] as const) {
      for (let r = 0; r < rows; r++) {
        const [z0, z1] = [0, 1].map(
          (n) => low + ((top - low) * (r + n)) / rows
        );
        const o = half + 1 + (1 - r / rows) * 7;
        quad(
          b,
          [
            onFace(face, mid - 24, o, z0),
            onFace(face, mid + 24, o, z0),
            onFace(face, mid + 24, o, z1),
            onFace(face, mid - 24, o, z1),
          ],
          pick(PAVE, r * 3 + k),
          pick(PAVE, r * 3 + k + 1)
        );
        quad(
          b,
          [
            onFace(face, mid - 24, o, z1),
            onFace(face, mid + 24, o, z1),
            onFace(face, mid + 24, o - 7 / rows - 0.2, z1),
            onFace(face, mid - 24, o - 7 / rows - 0.2, z1),
          ],
          PAVE[2]
        );
      }
      for (const side of [-1, 1]) {
        const s0 = mid + side * 24;
        const s1 = mid + side * 29;
        quad(
          b,
          [
            onFace(face, s0, half + 9, low),
            onFace(face, s1, half + 9, low),
            onFace(face, s1, half + 3, top + 1),
            onFace(face, s0, half + 3, top + 1),
          ],
          JADE
        );
      }
    }
  }
}

/** Le temple du sommet, ses portes, sa crête ajourée aux yeux de jade, son arbre */
function temple(b: LowPolyBuilder, far = false) {
  const { u, v, base, body, crest } = TEMPLE;
  const [x, y] = [u, -v];
  const z = SUMMIT;
  if (far) {
    b.box([x, y, z], base[0] * 2, base[1] * 2, base[2], 0, STONE[0]);
    b.box([x, y, z], body[0] * 2, body[1] * 2, body[2], 0, STONE[1]);
    b.box([x, y, z + body[2]], crest.half * 2, crest.deep * 2, 50, 0, STONE[2]);
    b.blob([x - 40, y - 14, z + 74], 30, 22, LEAF[0], 0.12);
    return;
  }
  b.box([x, y, z - 1], base[0] * 2, base[1] * 2, base[2] - 1, 0, STONE[1]);
  b.box(
    [x, y, z + base[2] - 2],
    base[0] * 2 - 4,
    base[1] * 2 - 4,
    2,
    0,
    PAVE[1]
  );
  b.box([x, y, z + 8], body[0] * 2, body[1] * 2, 24, 0, STONE[0]);
  b.box([x, y, z + 32], body[0] * 2 + 6, body[1] * 2 + 6, 3, 0, GOLD);
  b.box([x, y, z + 35], body[0] * 2 - 4, body[1] * 2 - 4, 7, 0, STONE[2]);
  b.box([x, y, z + 41], body[0] * 2 + 2, body[1] * 2 + 2, 1.4, 0, MOSS[0]);
  for (const s of [-1, 1]) {
    const front = y + s * body[1];
    for (const d of [-32, 0, 32]) {
      const p = (dx: number, dz: number, o: number): Vec => [
        x + d + dx,
        front + s * o,
        z + 9 + dz,
      ];
      quad(
        b,
        [p(-9, 0, 0.5), p(9, 0, 0.5), p(9, 18, 0.5), p(-9, 18, 0.5)],
        HOLE
      );
      // (une lueur au fond de la porte du milieu)
      if (d === 0) {
        lit(
          b,
          [p(-3, 3, 0.8), p(3, 3, 0.8), p(2, 11, 0.8), p(-2, 11, 0.8)],
          JADE_LIT
        );
      }
      for (const e of [-11, 11]) {
        b.box([x + d + e, front + s * 1.6, z + 8], 3.4, 3.4, 21, 0, STONE[4]);
      }
      b.box([x + d, front + s * 1.6, z + 28], 27, 4.4, 3.6, 0, RED);
    }
    // (les marches du socle)
    b.box([x, y + s * (base[1] + 3), z - 1], 34, 7, 5, 0, PAVE[2]);
  }
  // La crête : des piles et des linteaux, un visage au milieu
  const foot = z + body[2];
  const cd = crest.deep * 2;
  for (const d of [-40, -26, 26, 40]) {
    b.box([x + d, y, foot], 7, cd, 24, 0, STONE[1]);
  }
  b.box([x, y, foot], 36, cd, 40, 0, STONE[0]);
  b.box([x, y, foot + 24], crest.half * 2, cd + 1, 5, 0, GOLD);
  for (const d of [-32, 32]) {
    b.box([x + d, y, foot + 29], 7, cd, 12, 0, STONE[3]);
  }
  b.box([x, y, foot + 40], 76, cd + 1, 4, 0, JADE);
  for (const d of [-24, -8, 8, 24]) {
    b.box([x + d, y, foot + 44], 6, cd - 2, d % 3 ? 5 : 3, 0, STONE[2]);
  }
  for (const s of [-1, 1]) {
    const o = y + s * (crest.deep + 0.6);
    const p = (dx: number, dz: number): Vec => [x + dx, o, foot + dz];
    for (const d of [-17, 17]) {
      const e = d * 0.55;
      lit(
        b,
        [p(e - 5.4, 27), p(e + 5.4, 26), p(e + 4, 33), p(e - 4, 33)],
        JADE_LIT
      );
    }
    quad(b, [p(-10, 9), p(10, 9), p(8, 14), p(-8, 14)], HOLE);
    b.box([x, y + s * (crest.deep + 2), foot + 15], 6, 4, 11, 0, STONE[4]);
  }
  // L'arbre qui l'étrangle : ses racines sur le mur de l'ouest, sa couronne
  const [tx, ty] = [x - 40, y - 14];
  b.prism(
    [tx, ty, foot - 1],
    [tx + 3, ty - 2, foot + 24],
    5,
    3.4,
    7,
    WOOD_DARK
  );
  for (const [dx, dy, r] of [
    [-19, 6, 2.2],
    [-18, -8, 2.6],
    [-6, -21, 2.4],
    [8, -21, 1.8],
  ]) {
    b.prism([tx, ty, foot + 6], [tx + dx, ty + dy, foot], 2.6, r, 4, WOOD_DARK);
    b.prism(
      [tx + dx, ty + dy, foot],
      [tx + dx * 1.06, ty + dy * 1.06, foot - 35],
      r,
      r * 0.6,
      4,
      WOOD_DARK
    );
  }
  b.blob([tx + 4, ty - 2, foot + 34], 24, 15, LEAF[0], 0.12);
  b.blob([tx - 13, ty + 4, foot + 27], 15, 10, LEAF[2], 0.12);
  b.blob([tx + 14, ty - 10, foot + 27], 14, 9, LEAF[1], 0.12);
}

/** Le tremplin : son dos de pierre, ses flancs (les chevrons : hub-platforms.ts) */
function leap(b: LowPolyBuilder) {
  const { u, from, to, rise, half } = LEAP;
  const cuts = 6;
  const at = (t: number, s: number, up: number): Vec => [
    u + s * half,
    -(from + (to - from) * t),
    SUMMIT + up,
  ];
  for (let k = 0; k < cuts; k++) {
    const [t0, t1] = [k / cuts, (k + 1) / cuts];
    quad(
      b,
      [
        at(t0, -1, rise * t0),
        at(t1, -1, rise * t1),
        at(t1, 1, rise * t1),
        at(t0, 1, rise * t0),
      ],
      k % 2 ? PAVE[0] : PAVE[2]
    );
    for (const s of [-1, 1]) {
      quad(
        b,
        [
          at(t0, s, 0),
          at(t1, s, 0),
          at(t1, s, rise * t1),
          at(t0, s, rise * t0),
        ],
        pick(STONE, k + (s > 0 ? 2 : 0))
      );
    }
  }
  quad(
    b,
    [at(1, -1, 0), at(1, 1, 0), at(1, 1, rise), at(1, -1, rise)],
    STONE[1]
  );
  for (const s of [-1, 1]) {
    // (deux bornes d'or au bout : le saut se voit de la place)
    b.box([u + s * (half + 3), -to + 4, SUMMIT], 5, 5, rise + 9, 0, STONE[3]);
    b.pyramid(
      [u + s * (half + 3), -to + 4, SUMMIT + rise + 9],
      6.4,
      7,
      0,
      GOLD
    );
  }
}

function brazier(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  k: number
) {
  const r = BRAZIER_R * k;
  b.prism([x, y, z - 2], [x, y, z + 8 * k], r * 0.72, r * 0.5, 6, STONE[1]);
  b.prism([x, y, z + 8 * k], [x, y, z + 13 * k], r * 0.55, r, 8, BRONZE, HOLE);
  for (const [n, color] of FIRE.entries()) {
    const s = 1 - n * 0.27;
    b.blob(
      [x + 0.6 * n, y - 0.4 * n, z + (15 + n * 0.6) * k],
      r * 0.62 * s,
      6.5 * k * s,
      color,
      0.3,
      true
    );
  }
}

export function pyramidModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    if (far) {
      for (const [k, [half, top]] of TIERS.entries()) {
        const low = k ? TIERS[k - 1][1] : -ROOT;
        b.box([0, 0, low], half * 2, half * 2, top - low, 0, STONE[k % 5]);
        // (la mousse au bord de chaque degré : ses marches se lisent de loin)
        b.box(
          [0, 0, top],
          half * 2,
          half * 2,
          1.5,
          0,
          k % 2 ? PAVE[0] : MOSS[0]
        );
      }
      temple(b, true);
      return;
    }
    for (let k = 0; k < 5; k++) {
      tier(b, k);
      ramp(b, k);
    }
    stairs(b);
    temple(b);
    leap(b);
    // Un masque par face et par degré, là où la rampe ne le cache pas
    for (const [face, k, s] of [
      [0, 1, -150],
      [0, 1, 150],
      [1, 2, 0],
      [2, 0, -150],
      [2, 0, 150],
      [3, 0, 0],
      [3, 1, -150],
      [3, 2, 60],
      [1, 0, 292],
      [2, 3, 0],
      [0, 3, 120],
    ] as const) {
      const low = k ? TIERS[k - 1][1] : 0;
      mask(b, face, s, TIERS[k][0] - 2, low + (TIERS[k][1] - low) * 0.48, 1.05);
    }
    growth(b);
  }, 11);
}

/** Les murets et les braseros : à part, la pyramide est déjà lourde */
export function ledgesModel(): BufferGeometry {
  return lowPoly((b) => {
    rails(b);
    for (const { u, v, z, size } of BRAZIERS) {
      brazier(b, u, -v, z, size);
    }
  }, 5);
}

// ---- Le Disque du Soleil ----

/** Repère : le milieu du disque, z au-dessus de la mer moins celui de son sol */
export function discModel(): BufferGeometry {
  return lowPoly((b) => {
    const { r } = DISC;
    const top = DISC.z - DISC.ground;
    const n = 32;
    const at = (k: number, radius: number, z: number): Vec => {
      const a = (k / n) * Math.PI * 2;
      return [Math.sin(a) * radius, Math.cos(a) * radius, z];
    };
    const band = (
      r0: number,
      z0: number,
      r1: number,
      z1: number,
      color: (k: number) => string,
      bright = false
    ) => {
      for (let k = 0; k < n; k++) {
        const p = [
          at(k, r0, z0),
          at(k + 1, r0, z0),
          at(k + 1, r1, z1),
          at(k, r1, z1),
        ] as const;
        if (bright) {
          lit(b, p, color(k));
        } else {
          quad(b, p, color(k));
        }
      }
    };
    band(r + 5, -ROOT, r + 5, 7, (k) => pick(STONE, k * 3));
    band(r + 5, 7, r - 2, 9, (k) => pick(MOSS, k));
    band(r - 2, 9, r - 2, top - 8, (k) => (k % 4 ? DARK[k % 3] : JADE));
    band(r - 2, top - 8, r, top - 6, () => DARK[1]);
    band(r, top - 6, r, top, (k) => pick(STONE, k * 5 + 1));
    // (le soleil : une couronne de pierre, une de jade, seize rayons d'or, un cœur)
    band(r, top, 62, top, (k) => pick(PAVE, k * 3));
    band(62, top, 57, top, () => JADE_LIT, true);
    band(57, top, 48, top, (k) => (k % 2 ? DARK[0] : STONE[1]));
    for (let k = 0; k < 16; k++) {
      b.tri(
        at(k * 2 - 0.9, 30, top),
        at(k * 2 + 0.9, 30, top),
        at(k * 2, 55, top + 0.3),
        GOLD
      );
    }
    band(48, top, 30, top - 0.2, () => RED);
    band(30, top, 25, top, () => GOLD_PALE);
    band(25, top, 9, top, (k) => (k % 4 < 2 ? JADE : STONE[2]));
    band(9, top, 0.1, top, () => GOLD);
  }, 3);
}

// ---- Les ruines, sur la place et autour ----

/** Une tête, son menton à l'origine, son visage vers +y */
function headModel(b: LowPolyBuilder, { size: k, lean, open }: Head) {
  const { half, deep, tall, mouth, throat } = HEAD;
  const from = b.vertexCount;
  const lip = 10 / k;
  const jaw = lip + 5;
  // (sa bouche garde la taille du terrier, quelle que soit la tête)
  const m = open ? (mouth + 0.2) / k : 0;
  if (open) {
    for (const s of [-1, 1]) {
      const w = half - 2 - m;
      b.box(
        [s * (m + w / 2), -throat / k / 2, -8],
        w,
        throat / k,
        8 + lip,
        0,
        STONE[0]
      );
    }
    b.box(
      [0, -(deep + throat / k) / 2, -8],
      half * 2 - 4,
      deep - throat / k,
      8 + lip,
      0,
      STONE[1]
    );
    b.box([0, -throat / k / 2, lip - 0.4], m * 2 + 1, throat / k, 1, 0, HOLE);
    for (const d of [-0.62, 0.62]) {
      b.pyramid([d * m, -0.8, lip + 0.4], 2.6, -4, 0, GOLD_PALE);
    }
  } else {
    b.box([0, -deep / 2, -9], half * 2 - 4, deep, 9 + lip, 0, STONE[0]);
    b.box([0, 0.6, lip - 5], 22, 2.4, 2.6, 0, DARK[0]);
  }
  // Les étages du visage, arrondis par derrière : demi-largeur, devant, derrière, haut
  const rings = [
    [half - 1.5, 0.4, lip],
    [half, 1, jaw + 6],
    [half, 1, 34],
    [half + 1.6, 2.4, 36],
    [half + 1.6, 2, 43],
    [half - 4, -3, 51],
    [half - 13, -11, tall],
  ] as const;
  const corner = (r: number, n: number): Vec => {
    const [w, front, z] = rings[r];
    const back = -deep + (r > 4 ? (r - 4) * 5 : 0);
    const cut = 7;
    const points: readonly (readonly [number, number])[] = [
      [-w + cut, front],
      [w - cut, front],
      [w, front - cut],
      [w, back + cut * 1.6],
      [w - cut * 1.6, back],
      [-w + cut * 1.6, back],
      [-w, back + cut * 1.6],
      [-w, front - cut],
    ];
    const [x, y] = points[n % 8];
    return [x, y, z];
  };
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let n = 0; n < 8; n++) {
      const helmet = r >= 3;
      quad(
        b,
        [
          corner(r, n),
          corner(r, n + 1),
          corner(r + 1, n + 1),
          corner(r + 1, n),
        ],
        r === 3 ? JADE : pick(helmet ? DARK : STONE, n + r * 2),
        r === 3 ? JADE : pick(STONE, n + r * 3 + 1)
      );
    }
  }
  const cap = rings.length - 1;
  for (let n = 1; n < 7; n++) {
    b.tri(corner(cap, 0), corner(cap, n), corner(cap, n + 1), pick(MOSS, n));
  }
  // Lèvres, nez, yeux, sourcils, boucles d'oreilles, l'emblème du casque
  b.box([0, 1.4, lip + 0.4], 23, 4, 3.4, 0, RED);
  b.prism([0, 1.5, 17], [0, 1, 30], 4.6, 2.2, 5, STONE[4]);
  for (const s of [-1, 1]) {
    b.box([s * 11, 1, 24.6], 11, 1.8, 6.4, 0, HOLE);
    const e = (dx: number, dz: number): Vec => [s * 11 + dx, 2.1, 27.7 + dz];
    lit(b, [e(-3, -1.8), e(3, -1.8), e(2.4, 1.8), e(-2.4, 1.8)], JADE_LIT);
    b.box([s * 11.4, 1.6, 31], 14, 3.4, 2.8, 0, DARK[2]);
    b.prism(
      [s * (half - 0.6), -13, 20],
      [s * (half + 3), -13, 20],
      5.4,
      4.4,
      7,
      GOLD
    );
  }
  b.box([0, 2, 37], 9, 3, 7, 0, GOLD);
  b.blob([-9, -18, tall - 3], 10, 4, MOSS[1], 0.2);
  b.blob([12, -28, 48], 9, 5, LEAF[1], 0.2);
  b.resize(from, k);
  if (lean) {
    // (renversée sur le côté : de travers, à demi enterrée)
    b.tilt(from, lean);
  }
}

function column(
  b: LowPolyBuilder,
  { x, y, z, tall, fallen }: Column,
  n: number
) {
  const from = b.vertexCount;
  const drums = Math.max(1, Math.round(tall / 9));
  const whole = tall > 35;
  if (fallen === undefined) {
    b.box([0, 0, -5], 16, 16, 7.4, 0.1 * jitter(n, 1, 2), STONE[1]);
    for (let k = 0; k < drums; k++) {
      const [dx, dy] = [0.6 * jitter(n, k, 3), 0.6 * jitter(k, n, 4)];
      const z0 = (tall * k) / drums;
      const last = k === drums - 1;
      b.prism(
        [dx, dy, z0],
        [dx, dy, (tall * (k + 1)) / drums - 0.6],
        COLUMN_R - 0.7,
        COLUMN_R - (last && !whole ? 2.2 : 1),
        8,
        pick(STONE, n + k * 2),
        last ? MOSS[n % 3] : DARK[0]
      );
    }
    if (whole) {
      b.box([0, 0, tall - 3], 17, 17, 4.5, 0, GOLD);
      b.box([0, 0, tall + 1.5], 14, 14, 3, 0, STONE[2]);
    }
    if (n % 3 === 0) {
      // (une liane enroulée)
      for (let k = 0; k < 6; k++) {
        const a = k * 1.1 + n;
        const p = (d: number, up: number): Vec => [
          Math.sin(a + d) * (COLUMN_R + 0.4),
          Math.cos(a + d) * (COLUMN_R + 0.4),
          (tall * (k + up)) / 6,
        ];
        b.tri(p(0, 0), p(0.7, 0.2), p(1.1, 1.1), pick(LEAF, k + n), true);
        b.tri(p(0, 0), p(1.1, 1.1), p(0.6, 1.2), pick(LEAF, k), true);
      }
    }
  } else {
    for (let k = 0; k < drums; k++) {
      const at = (e: number): Vec => [
        -tall / 2 + (tall * (k + e)) / drums,
        1.6 * jitter(k, n, 6),
        COLUMN_R - 1.2,
      ];
      b.prism(
        at(0.04),
        at(0.96),
        COLUMN_R - 0.6,
        COLUMN_R - 0.6,
        8,
        pick(STONE, k * 2 + n),
        DARK[0]
      );
    }
    b.blob([0, 0, COLUMN_R * 1.8], 8, 2, MOSS[1], 0.2);
  }
  place(b, from, { x, y }, z - IXCALUNE.z, fallen ?? 0);
}

function archModel(b: LowPolyBuilder, arch: Arch) {
  const { half, tall, turn } = arch;
  const from = b.vertexCount;
  const out = half + PILLAR;
  const rows = 5;
  const spring = tall * 0.72;
  for (const s of [-1, 1]) {
    for (let r = 0; r < rows; r++) {
      const w = PILLAR * 2 - (r % 2) * 1.6;
      b.box(
        [s * out, 0, r ? (spring * r) / rows : -12],
        w,
        w,
        r ? spring / rows : spring / rows + 12,
        0,
        pick(STONE, r * 2 + (s > 0 ? 1 : 0))
      );
    }
    // (un encorbellement vers le milieu)
    for (const [n, reach] of [0.26, 0.5].entries()) {
      const w = PILLAR * 2 + half * reach;
      b.box(
        [s * (out + PILLAR - w / 2), 0, spring + n * 5],
        w,
        16,
        5.2,
        0,
        STONE[n + 1]
      );
    }
    for (const d of [-1, 1]) {
      const p = (dx: number, dz: number): Vec => [
        s * out + dx,
        d * (PILLAR + 0.5),
        tall * 0.62 + dz,
      ];
      lit(b, [p(-3.4, -4), p(3.4, -4), p(3.4, 4), p(-3.4, 4)], JADE_LIT);
      quad(b, [p(-5.6, -7), p(5.6, -7), p(5.6, -5.4), p(-5.6, -5.4)], GOLD);
    }
  }
  b.box([0, 0, spring + 10], out * 2 + PILLAR * 2 + 4, 15, 6, 0, STONE[0]);
  b.box([4, 0, spring + 16], out * 1.3, 12, 5, 0, STONE[2]);
  b.box([-6, 0, spring + 21], 12, 10, 6, 0.1, GOLD);
  b.blob([out * 0.6, 0, spring + 22], 15, 5, MOSS[0], 0.2);
  b.blob([-out * 0.9, 0, spring + 17], 13, 5, LEAF[0], 0.2);
  for (let k = 0; k < 9; k++) {
    const x = -out + (2 * out * k) / 8;
    const long = 8 + 9 * (1 + jitter(k, 4, tall));
    const side = k % 2 ? 8 : -8;
    b.tri(
      [x - 3, side, spring + 12],
      [x + 3, side, spring + 12],
      [
        x + jitter(k, 2, 2),
        side,
        spring + 12 - long * (Math.abs(x) < half ? 0.7 : 1),
      ],
      pick(LEAF, k),
      true
    );
  }
  place(b, from, arch, 0, turn);
}

/** Un point est-il sur un chemin (ses dalles à lui) ? */
function onWay(x: number, y: number): boolean {
  for (const [line, half] of [
    [AVENUE, 34],
    [LOOP, 30],
  ] as const) {
    for (let k = 1; k < line.length; k++) {
      const [ax, ay] = line[k - 1];
      const [dx, dy] = [line[k][0] - ax, line[k][1] - ay];
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))
      );
      if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < half) {
        return true;
      }
    }
  }
  return false;
}

/** Les dalles disjointes de la place : serrées contre la pyramide, rares plus loin */
function paving(b: LowPolyBuilder) {
  const step = 34;
  for (let i = -14; i <= 14; i++) {
    for (let j = -14; j <= 14; j++) {
      const [x, y] = [
        i * step + 5 * jitter(i, j, 41),
        j * step + 5 * jitter(j, i, 43),
      ];
      const out = Math.max(Math.abs(x), Math.abs(y));
      if (out < 334 || (y > 300 && y < 400 && x < 340 && x > -250)) {
        continue;
      }
      if (
        0.5 + 0.5 * jitter(i, j, 47) < (out - 330) / 170 ||
        onWay(x + IXCALUNE.x, IXCALUNE.y - y)
      ) {
        continue;
      }
      const corner = (n: number): Vec => {
        const a = (n + 0.5) * (Math.PI / 2) + 0.12 * jitter(i, j, 53);
        const r = 21 + 3.4 * jitter(i * 4 + n, j, 59);
        return [x + Math.cos(a) * r, y + Math.sin(a) * r, 0.7];
      };
      const color = pick(PAVE, i * 3 + j * 5);
      quad(
        b,
        [corner(0), corner(1), corner(2), corner(3)],
        color,
        jitter(i, j, 61) > 0.5 ? pick(MOSS, i + j) : color
      );
    }
  }
}

function well(b: LowPolyBuilder) {
  const from = b.vertexCount;
  for (let k = 0; k < 26; k++) {
    // (le nord-est reste ouvert : on en ressort en roulant)
    const a = (k / 26) * Math.PI * 2;
    if (a < 1 || a > 6.1) {
      continue;
    }
    const r = WELL.r + 15 + 3 * jitter(k, 3, 4);
    b.box(
      [Math.sin(a) * r, Math.cos(a) * r, -7],
      15,
      9,
      9 + 2.5 * jitter(k, 1, 2),
      -a,
      pick(k % 3 ? STONE : MOSS, k)
    );
  }
  // (des touffes qui débordent de la margelle)
  for (let k = 0; k < 11; k++) {
    const a = 1.25 + k * 0.44 + 0.1 * jitter(k, 3, 5);
    const r = 91 + 3 * jitter(k, 6, 7);
    b.blob(
      [Math.sin(a) * r, Math.cos(a) * r, 0.5],
      7 + 3 * jitter(k, 8, 9),
      5,
      pick(k % 3 ? LEAF : MOSS, k),
      0.2
    );
  }
  // La tête du dieu des pluies, au bord : elle crache un filet d'eau
  b.box([0, -99, -8], 34, 16, 30, 0, STONE[0]);
  b.box([0, -92, 17], 38, 14, 5, 0, JADE);
  for (const s of [-1, 1]) {
    b.box([s * 8, -90.6, 9], 7, 1, 5, 0, HOLE);
    lit(
      b,
      [
        [s * 8 - 2, -89.8, 10],
        [s * 8 + 2, -89.8, 10],
        [s * 8 + 2, -89.8, 13],
        [s * 8 - 2, -89.8, 13],
      ],
      JADE_LIT
    );
  }
  b.box([0, -88, 1], 12, 9, 4, 0, STONE[2]);
  for (const [w, color] of [
    [4, "#9fe6ea"],
    [2, "#e6fbfb"],
  ] as const) {
    const y = w === 4 ? -83 : -82.6;
    quad(
      b,
      [
        [-w, y, 3],
        [w, y, 3],
        [w * 1.2, y + 4, -14],
        [-w * 1.2, y + 4, -14],
      ],
      color
    );
  }
  place(b, from, WELL, 0, 0);
}

function stela(
  b: LowPolyBuilder,
  [x, y, tall, turn]: (typeof STELAE)[number],
  n: number
) {
  const from = b.vertexCount;
  const { half, deep } = STELE;
  b.box([0, 0, -8], half * 2 + 6, deep * 2 + 6, 10.5, 0, STONE[1]);
  b.box([0, 0, 0], half * 2, deep * 2, tall - 4, 0, pick(STONE, n * 2));
  b.box(
    [0, 0, tall - 4],
    half * 2 - 4,
    deep * 2,
    4,
    0,
    n % 2 ? MOSS[0] : STONE[2]
  );
  for (const s of [-1, 1]) {
    const p = (dx: number, z: number): Vec => [dx, s * (deep + 0.4), z];
    for (let r = 0; r < Math.floor((tall - 12) / 8); r++) {
      const z = 6 + r * 8;
      const w = 5 - (r % 2) * 1.6;
      const glyph = [p(-w, z), p(w, z), p(w, z + 5), p(-w, z + 5)] as const;
      if (r % 2 === 1) {
        lit(b, glyph, JADE_LIT);
      } else {
        quad(b, glyph, r % 4 ? RED : GOLD);
      }
    }
  }
  place(b, from, { x, y }, 0, turn);
}

/** Le campement des fouilles : le feu, la table et sa carte, les carrés de cordeau */
function camp(b: LowPolyBuilder) {
  let from = b.vertexCount;
  for (let k = 0; k < 8; k++) {
    const a = k * 0.785;
    b.blob([Math.cos(a) * 4, Math.sin(a) * 4, 0.6], 1.3, 1, pick(DARK, k), 0.2);
  }
  for (const a of [0, 1.05, 2.1]) {
    b.prism(
      [Math.cos(a) * 2.8, Math.sin(a) * 2.8, 0.6],
      [-Math.cos(a) * 2.8, -Math.sin(a) * 2.8, 1.6],
      0.6,
      0.5,
      4,
      WOOD_DARK
    );
  }
  for (const [n, color] of FIRE.entries()) {
    b.blob([0, 0, 2.4], 2 - n * 0.5, 3.6 - n, color, 0.3, true);
  }
  place(b, from, CAMP, 0, 0);
  from = b.vertexCount;
  b.box([0, 0, 3.4], TABLE.half * 2, TABLE.deep * 2, 0.7, 0, WOOD);
  for (const x of [-8, 8]) {
    for (const y of [-4, 4]) {
      b.box([x, y, -1], 0.8, 0.8, 4.6, 0, WOOD_DARK);
    }
  }
  b.box([-2, 0, 4.1], 10, 7, 0.15, 0.12, CANVAS);
  b.box([-3, 0.4, 4.3], 4, 0.6, 0.1, 0.6, RED);
  b.box([5.6, 1, 4.1], 2.4, 2.4, 1.8, 0.3, GOLD);
  b.blob([5.4, -2.4, 5], 1, 1.3, JADE_LIT, 0, true);
  place(b, from, TABLE, 0, 0);
  // (trois carrés de fouille : la terre ouverte, les piquets, le cordeau)
  for (const [n, [x, y, turn]] of (
    [
      [20_522, 10_590, 0.1],
      [20_494, 10_596, 0.1],
      [20_506, 10_716, -0.3],
    ] as const
  ).entries()) {
    from = b.vertexCount;
    b.box([0, 0, -1], 18, 18, 1.3, 0, "#6d4d33");
    b.box([2, -1, 0.2], 8, 5, 0.6, 0.4, n === 1 ? JADE : STONE[2]);
    for (let k = 0; k < 4; k++) {
      const p = (e: number, z: number): Vec => {
        const a = (e + 0.5) * (Math.PI / 2);
        return [Math.cos(a) * 14, Math.sin(a) * 14, z];
      };
      const [q, r] = [p(k, 2.2), p(k + 1, 2.2)];
      b.prism(p(k, -1), p(k, 3), 0.4, 0.3, 4, WOOD);
      b.tri(q, r, [r[0], r[1], r[2] - 0.35], CANVAS, true);
    }
    place(b, from, { x, y }, 0, turn);
  }
  for (const { x, y, turn, size, look } of DIGGERS) {
    from = b.vertexCount;
    villagerModel(b, look);
    b.resize(from, size);
    place(b, from, { x, y }, 0, turn);
  }
}

/** Tout ce qui entoure la pyramide : colonnes, têtes, arches, stèles, puits, campement */
export function ruinsModel(): BufferGeometry {
  return lowPoly((b) => {
    paving(b);
    for (const [n, one] of COLUMNS.entries()) {
      column(b, one, n);
    }
    for (const head of HEADS) {
      const from = b.vertexCount;
      headModel(b, head);
      place(b, from, head, 0, head.turn);
    }
    for (const arch of ARCHES) {
      archModel(b, arch);
    }
    for (const [n, one] of STELAE.entries()) {
      stela(b, one, n);
    }
    well(b);
    camp(b);
    // (des blocs tombés de la pyramide, à fleur de terre : on roule dessus)
    for (let k = 0; k < 46; k++) {
      const face = k % 4;
      const s = 330 * jitter(k, 5, 71);
      const out = 338 + 40 * Math.abs(jitter(k, 8, 73));
      const [x, y] = onFace(face, s, out, 0);
      if (face === 0 && s > -300) {
        continue;
      }
      const w = 7 + 4 * jitter(k, 2, 79);
      b.box(
        [x, y, -3],
        w,
        w * 0.8,
        4.4 + jitter(k, 1, 5),
        k,
        pick(k % 3 ? STONE : MOSS, k)
      );
    }
  }, 9);
}

/** Les ruines de loin : ce qui dépasse des arbres */
export function farRuinsModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const { x, y, z, tall, fallen } of COLUMNS) {
      if (fallen === undefined && tall > 25) {
        const [cx, cy] = here(x, y);
        const foot = z - IXCALUNE.z;
        b.prism([cx, cy, foot], [cx, cy, foot + tall], 6, 6, 5, STONE[0]);
      }
    }
    for (const { x, y, turn, size } of HEADS) {
      const from = b.vertexCount;
      b.box([0, -HEAD.deep / 2, 0], HEAD.half * 2, HEAD.deep, 42, 0, STONE[1]);
      b.box(
        [0, -HEAD.deep / 2, 42],
        HEAD.half * 1.5,
        HEAD.deep * 0.7,
        12,
        0,
        DARK[0]
      );
      b.resize(from, size);
      place(b, from, { x, y }, 0, turn);
    }
    for (const arch of ARCHES) {
      const from = b.vertexCount;
      const out = arch.half + PILLAR;
      const top = arch.tall * 0.72;
      for (const s of [-1, 1]) {
        b.box([s * out, 0, 0], PILLAR * 2, PILLAR * 2, top, 0, STONE[0]);
      }
      b.box([0, 0, top], out * 2 + PILLAR * 2, 15, 16, 0, STONE[2]);
      place(b, from, arch, 0, arch.turn);
    }
  });
}

export function farDiscModel(): BufferGeometry {
  return lowPoly((b) => {
    const top = DISC.z - DISC.ground;
    b.prism([0, 0, 0], [0, 0, top - 1], DISC.r, DISC.r, 14, STONE[0], PAVE[0]);
    b.prism([0, 0, top - 1], [0, 0, top], 55, 55, 14, GOLD, GOLD);
  });
}
