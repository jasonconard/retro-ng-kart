import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { beside, nearest } from "../canopy/canopy-layout";
import { lathe, leaves } from "../canopy/canopy-models";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { CHIEF } from "./dam-folk";
import {
  BED,
  BODY_LEAST,
  CREST,
  DAM,
  DAM_RIM,
  FLUME,
  FOOT,
  GNAWER,
  GROUND,
  HIGH,
  HUT,
  LAMPS,
  LAMP_UP,
  LOW,
  PLAN,
  POND_TOP,
  SLAPPER,
  TABLE,
  TARGET,
  TREE,
  TRESTLE,
  bodyHalf,
  domeAt,
  roomAt,
} from "./dam-layout";

/**
 * Le Grand Barrage, modelé : son corps de terre et de rondins, ses fuites, la gouttière, la
 * hutte et sa salle, les castors, l'arbre rongé, la cible de sciure, les lanternes. Repère :
 * DAM, x vers l'est, y vers le nord, z au-dessus de la mer. `far` : de loin.
 */

const TURN = Math.PI * 2;
const BARK = ["#6e4e38", "#7d5a40", "#5f4430", "#8a6647", "#6a5040"];
const PALE = ["#e2c088", "#d6b178", "#ecd09a"];
const MUD = ["#5b4632", "#66503a", "#523e2c"];
const MOSS = ["#5f8a3f", "#6f9c48", "#527a38"];
const STRAW = ["#d9bd68", "#c9aa55", "#e4cb7e"];
const WATER = ["#8fd3e8", "#a9e0f0", "#77c4de"];
const FOAM = "#e8f7fb";
const DARK = "#3c2c20";
const GLASS = "#ffcf7a";
const FUR = ["#8a5a36", "#7d5030", "#96643e"];
const BELLY = ["#c79a68", "#bd8f5e"];
const TAIL = ["#4d4440", "#5a504a"];
const NIGHT = "#2a211b";

const here = (x: number, y: number, z: number): Vec => [
  x - DAM.x,
  DAM.y - y,
  z,
];

const log = (
  b: LowPolyBuilder,
  p: Vec,
  q: Vec,
  r: number,
  n: number,
  sides = 5
) => b.prism(p, q, r, r * 0.88, sides, pick(BARK, n), pick(PALE, n));

// ---- Le corps du barrage ----

/** Un point de sa peau : au pas `k`, du côté `s`, à la hauteur `z`, `more` px dehors */
function skin(k: number, s: number, z: number, more = 0): Vec {
  const top = CREST.line[k][2];
  const [x, y] = beside(CREST.line, k, s, bodyHalf(top - z) + more);
  return here(x, y, z);
}
/** Les pas où il a un corps */
const BODIED = CREST.line
  .map((_, k) => k)
  .filter(
    (k) =>
      CREST.line[k][2] >
      (k < CREST.line.length / 2 ? LOW : FOOT) + BODY_LEAST + 1
  );
const [FROM, TO] = [BODIED[0], BODIED.at(-1)!];
const ROOT = LOW - 8;

/** La fuite principale : au droit du ruisseau, côté aval */
const SPILL = CREST.line.reduce(
  (best, p, k) =>
    Math.abs(p[0] - DAM.x - GROUND.pool.x) <
    Math.abs(CREST.line[best][0] - DAM.x - GROUND.pool.x)
      ? k
      : best,
  0
);
/** Le côté aval de sa marche (vers l'est) : le sud */
const DOWN =
  beside(CREST.line, SPILL, 1, 10)[1] > CREST.line[SPILL][1] ? 1 : -1;

function bodyModel(far: boolean): BufferGeometry {
  return lowPoly((b) => {
    const step = far ? 6 : 2;
    for (const s of [1, -1]) {
      for (let k = FROM; k < TO; k += step) {
        const q = Math.min(TO, k + step);
        const cuts = far ? 1 : 3;
        for (let j = 0; j < cuts; j++) {
          const at = (n: number, t: number) => {
            const top = CREST.line[n][2] - 4;
            return skin(n, s, ROOT + (top - ROOT) * t, -1);
          };
          quad(
            b,
            [
              at(k, j / cuts),
              at(q, j / cuts),
              at(q, (j + 1) / cuts),
              at(k, (j + 1) / cuts),
            ],
            far ? pick(BARK, k + j) : pick(MUD, k + j)
          );
        }
      }
    }
    // Son dessus, sous le tablier
    for (let k = FROM; k < TO; k += step) {
      const q = Math.min(TO, k + step);
      const at = (n: number, s: number) => skin(n, s, CREST.line[n][2] - 4, -1);
      quad(b, [at(k, 1), at(q, 1), at(q, -1), at(k, -1)], MUD[2]);
    }
    if (far) {
      return;
    }
    // Les rondins couchés dans sa peau, rang par rang, chacun un peu de travers
    for (const s of [1, -1]) {
      for (let row = 0; row < 11; row++) {
        for (let k = FROM + (row % 2) * 2; k + 4 <= TO; k += 4) {
          const n = k * 7 + row * 13 + (s > 0 ? 0 : 5);
          const mid = CREST.line[k + 2][2];
          const z = LOW + 1 + row * 6.2 + 1.4 * jitter(k, row, 11 + s);
          // (les fuites passent entre eux)
          const wet = s === DOWN && Math.abs(k + 2 - SPILL) < 3;
          if (z > mid - 4 || (s !== DOWN && z < POND_TOP - 8) || wet) {
            continue;
          }
          const lean = 3.2 * jitter(k, row, 13 + s);
          const r = 2.7 + 0.9 * jitter(k, row, 17);
          const [p, q] = [
            skin(k, s, Math.min(z + lean, CREST.line[k][2] - 3), 0.6),
            skin(k + 4, s, Math.min(z - lean, CREST.line[k + 4][2] - 3), 0.6),
          ];
          const over = 3 * jitter(k, row, 19);
          const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
          const [ux, uy] = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
          log(
            b,
            [p[0] - ux * over, p[1] - uy * over, p[2]],
            [q[0] + ux * over, q[1] + uy * over, q[2]],
            r,
            n
          );
        }
      }
      // Les branches qui dépassent, et de la mousse
      for (let k = FROM + 3; k < TO - 2; k += 2) {
        const mid = CREST.line[k][2];
        const share = 0.5 + 0.5 * jitter(k, 3, 23 + s);
        const z = LOW + 6 + (mid - LOW - 14) * share;
        if (z > mid - 6 || (s === DOWN && Math.abs(k - SPILL) < 4)) {
          continue;
        }
        if (k % 3 === 0) {
          b.blob(skin(k, s, z, 0), 6 + 2 * share, 3, pick(MOSS, k), 0.2);
          continue;
        }
        const p = skin(k, s, z, -4);
        const q = skin(
          Math.min(TO, Math.max(FROM, k + (k % 4 < 2 ? 2 : -2))),
          s,
          z + 9 + 5 * jitter(k, 5, 29),
          6 + 4 * share
        );
        b.prism(p, q, 1.3, 0.5, 4, pick(BARK, k));
      }
      // Les grands étais, couchés contre la pente
      for (let k = FROM + 9; k < TO - 8; k += 7) {
        const mid = CREST.line[k][2];
        if (mid < LOW + 34 || (s === DOWN && Math.abs(k - SPILL) < 5)) {
          continue;
        }
        log(b, skin(k, s, LOW - 3, 3), skin(k + 2, s, mid - 6, 1), 4.2, k, 6);
      }
    }
    // Ses deux bouts, là où la rampe touche terre : deux rondins en travers
    for (const k of [FROM, TO]) {
      const z = CREST.line[k][2] - 6;
      log(b, skin(k, 1, z, 3), skin(k, -1, z, 3), 3, k, 6);
    }
  }, 211);
}

/** Les fuites : une chute et deux filets, l'écume à leur pied */
function spillModel(): BufferGeometry {
  return lowPoly((b) => {
    const fall = (k: number, wide: number, high: number, n: number) => {
      const top = CREST.line[k][2] - high;
      const side = (z: number, off: number, more: number): Vec => {
        const p = skin(k, DOWN, z, more);
        const [a, c] = [CREST.line[k - 1], CREST.line[k + 1]];
        const d = Math.hypot(c[0] - a[0], c[1] - a[1]);
        return [
          p[0] + ((c[0] - a[0]) / d) * off,
          p[1] - ((c[1] - a[1]) / d) * off,
          p[2],
        ];
      };
      const rows = 5;
      const cuts = Math.max(1, Math.round(wide / 7));
      const spot = (i: number, j: number) => {
        const t = j / rows;
        const w = wide * (0.8 + 0.35 * t);
        return side(
          top + (GROUND.pool.top - top) * t,
          (i / cuts - 0.5) * w,
          1 + 7 * Math.sqrt(t) + 0.8 * jitter(i, j, 41 + n)
        );
      };
      for (let i = 0; i < cuts; i++) {
        for (let j = 0; j < rows; j++) {
          quad(
            b,
            [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)],
            pick(WATER, i * 2 + j + n),
            j === rows - 1 ? FOAM : pick(WATER, i + j + n + 1)
          );
        }
      }
      // (la bouche d'où elle sort : un linteau et deux joues)
      const w = wide * 0.42;
      log(b, side(top + 3, -w - 6, 3), side(top + 3, w + 6, 3), 3, n, 6);
      for (const s of [1, -1]) {
        log(
          b,
          side(top + 6, s * w, 3),
          side(top - 9, s * (w + 2), 5),
          2.4,
          n,
          5
        );
      }
    };
    fall(SPILL, 26, 26, 0);
    fall(SPILL - 4, 7, 38, 3);
    fall(SPILL + 5, 6, 44, 5);
    const pool = GROUND.pool;
    for (let k = 0; k < 9; k++) {
      const a = Math.PI * (0.1 + 0.8 * (k / 8));
      b.blob(
        [
          pool.x + Math.cos(a) * 17,
          -pool.y + Math.sin(a) * 11 + 6,
          pool.top + 0.3,
        ],
        3.4 + (k % 3),
        1.5,
        FOAM,
        0.2
      );
    }
  }, 213);
}

// ---- La gouttière ----

/** Le bord de la gouttière est-il encore sur la crête ? */
const onCrest = (k: number, s: number) => {
  const [x, y] = beside(FLUME.line, k, s, FLUME.half + DAM_RIM);
  return nearest(CREST.line, x, y).away < CREST.half + DAM_RIM + 5;
};

function flumeModel(): BufferGeometry {
  return lowPoly((b) => {
    const { line, half } = FLUME;
    const wide = half + DAM_RIM;
    for (const s of [1, -1]) {
      for (let k = 3; k + 3 < line.length; k += 3) {
        if ([k, k + 1, k + 2, k + 3].some((n) => onCrest(n, s))) {
          continue;
        }
        // Deux longs rondins l'un sur l'autre, un troisième dessous
        for (const [n, [off, up, r]] of (
          [
            [1.4, 2.4, 3],
            [3.4, 7.2, 2.5],
            [-3, -3.4, 3.4],
          ] as const
        ).entries()) {
          const p = beside(line, k, s, wide + off);
          const q = beside(line, k + 3, s, wide + off);
          log(
            b,
            here(p[0], p[1], line[k][2] + up),
            here(q[0], q[1], line[k + 3][2] + up),
            r + 0.3 * jitter(k, n, 51 + s),
            k + n * 3 + s,
            6
          );
        }
        // (une bague de corde à chaque joint, autour des deux rondins du haut)
        for (const [off, up, r] of [
          [1.4, 2.4, 4],
          [3.4, 7.2, 3.5],
        ]) {
          const p = beside(line, k, s, wide + off);
          const q = beside(line, k + 1, s, wide + off);
          const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
          const t = Math.min(2.6 / long, 1);
          b.prism(
            here(p[0], p[1], line[k][2] + up),
            here(
              p[0] + (q[0] - p[0]) * t,
              p[1] + (q[1] - p[1]) * t,
              line[k][2] + (line[k + 1][2] - line[k][2]) * t + up
            ),
            r,
            r,
            6,
            "#a88c5c",
            "#a88c5c"
          );
        }
      }
    }
    // Des traverses dessous
    for (let k = 9; k < line.length - 1; k += 4) {
      const [p, q] = [1, -1].map((s) => beside(line, k, s, wide + 4));
      log(
        b,
        here(p[0], p[1], line[k][2] - 7),
        here(q[0], q[1], line[k][2] - 7),
        2.4,
        k
      );
    }
  }, 215);
}

// ---- La hutte ----

function hutModel(far: boolean): BufferGeometry {
  return lowPoly((b) => {
    const from = b.vertexCount;
    const { door, lintel, tall, roof } = HUT;
    // (repère : u, l'axe des portes, vers +x ; les hauteurs depuis la berge)
    const turns = far ? 2 : 8;
    /** Le tour : une porte devant, une derrière, les murs entre elles */
    const around = (r: number) => {
      const a = Math.asin(Math.min(0.95, door / r));
      const out: number[] = [];
      for (const half of [0, Math.PI]) {
        out.push(half - a);
        for (let k = 0; k < turns; k++) {
          out.push(half + a + ((Math.PI - 2 * a) * k) / turns);
        }
      }
      return out;
    };
    const shell = (
      heights: readonly number[],
      radius: (up: number) => number,
      tint: (j: number, k: number) => string,
      rough: number
    ) => {
      const sides = 2 * (turns + 1);
      const spot = (j: number, k: number): Vec => {
        const up = heights[j];
        const r = Math.max(0.5, radius(up));
        const a = around(radius(Math.min(up, lintel)))[k % sides];
        const edge = k % (turns + 1) < 2;
        const s =
          r + (edge && up <= lintel ? 0 : rough * jitter(k % sides, j, 61));
        return [Math.cos(a) * s, Math.sin(a) * s, up];
      };
      for (let j = 0; j + 1 < heights.length; j++) {
        for (let k = 0; k < sides; k++) {
          if (k % (turns + 1) === 0 && heights[j + 1] <= lintel) {
            continue;
          }
          quad(
            b,
            [spot(j, k), spot(j, k + 1), spot(j + 1, k + 1), spot(j + 1, k)],
            tint(j, k)
          );
        }
      }
    };
    shell(
      far ? [-4, 27, 70, 102] : [-4, 13, 27, 44, 62, 80, 94, 101.5],
      domeAt,
      (j, k) => (jitter(j, k, 63) > 0.86 ? pick(MOSS, k) : pick(MUD, j + k)),
      far ? 0 : 1.6
    );
    if (far) {
      for (const s of [1, -1]) {
        // (ses portes : deux arches sombres, chaudes la nuit)
        quad(
          b,
          [
            [s * 90, -door, 0],
            [s * 90, door, 0],
            [s * 86, door, lintel],
            [s * 86, -door, lintel],
          ],
          NIGHT
        );
      }
    } else {
      // La salle, ses murs de branches serrées, son plafond en voûte
      shell(
        [-1, 13, 27, 38, 48, 53.8],
        roomAt,
        (j, k) => pick(["#8a6a48", "#7d5f40", "#947352"], j * 2 + k),
        0
      );
      // Son sol de paille tassée
      b.prism([0, 0, -2], [0, 0, 0.5], 57, 57, 20, STRAW[1], "#b89a58");
      // Les deux couloirs
      for (const s of [1, -1]) {
        const [near, away] = [
          Math.sqrt(HUT.room ** 2 - door ** 2) - 2,
          Math.sqrt(HUT.r ** 2 - door ** 2) + 4,
        ];
        const up = [roomAt(lintel), domeAt(lintel)].map((r) =>
          Math.sqrt(r * r - door * door)
        );
        for (const v of [door, -door]) {
          quad(
            b,
            [
              [s * near, v, -1],
              [s * away, v, -1],
              [s * (up[1] + 3), v, lintel],
              [s * (up[0] - 2), v, lintel],
            ],
            MUD[1]
          );
        }
        quad(
          b,
          [
            [s * (up[0] - 3), -door, lintel],
            [s * (up[1] + 3), -door, lintel],
            [s * (up[1] + 3), door, lintel],
            [s * (up[0] - 3), door, lintel],
          ],
          MUD[0]
        );
        // L'encadrement : deux montants, un linteau, un auvent de branches
        for (const v of [1, -1]) {
          const y = v * (door + 3.4);
          log(b, [s * 90, y, -3], [s * 88, y, lintel + 3], 3.6, 3 + v, 7);
          log(b, [s * 57, y - v, -2], [s * 53, y - v, lintel], 2.4, 7 + v, 6);
        }
        log(
          b,
          [s * 89, -door - 8, lintel + 3.6],
          [s * 89, door + 8, lintel + 4.6],
          3.8,
          s + 4,
          7
        );
        for (let k = 0; k < 9; k++) {
          const v = (k - 4) * 5.6;
          b.prism(
            [s * 78, v, lintel + 13],
            [s * 98, v * 1.1, lintel + 6 + 1.5 * jitter(k, s, 65)],
            1.6,
            1,
            4,
            pick(BARK, k)
          );
        }
      }
      // Les branches posées dessus, en désordre
      for (let k = 0; k < 330; k++) {
        const up = 2 + 92 * ((k * 0.7549) % 1) ** 1.15;
        const a = k * 2.399;
        const r = domeAt(up);
        const y = Math.sin(a) * r;
        if (Math.abs(y) < door + 14 && up < lintel + 18) {
          continue;
        }
        const long = 11 + 7 * jitter(k, 1, 67);
        const tilt = 0.75 * jitter(k, 2, 67);
        const da = (long / Math.max(16, r)) * Math.cos(tilt);
        const dz = long * Math.sin(tilt);
        const p = (t: number): Vec => {
          const u = Math.min(tall - 2, Math.max(-2, up + dz * t));
          const q = domeAt(u) + 1.8;
          return [Math.cos(a + da * t) * q, Math.sin(a + da * t) * q, u];
        };
        log(b, p(-1), p(1), 1.7 + 0.7 * jitter(k, 3, 67), k, 4);
      }
      // Dedans : une couronne de lanternes, le lit de paille, la table, des étagères
      for (let k = 0; k < 8; k++) {
        const [a0, a1] = [k, k + 1].map((n) => (n / 8) * TURN);
        b.prism(
          [Math.cos(a0) * 17, Math.sin(a0) * 17, 40],
          [Math.cos(a1) * 17, Math.sin(a1) * 17, 40],
          1.1,
          1.1,
          4,
          BARK[0]
        );
        if (k % 2 === 0) {
          b.prism(
            [Math.cos(a0) * 17, Math.sin(a0) * 17, 40],
            [0, 0, roof - 2],
            0.4,
            0.4,
            3,
            "#c9b083"
          );
          b.blob(
            [Math.cos(a0) * 17, Math.sin(a0) * 17, 36.6],
            2.6,
            2.9,
            GLASS,
            0.04,
            true
          );
        }
      }
      for (const s of [1, -1]) {
        for (let k = 0; k < 5; k++) {
          const x = -24 + k * 12;
          const y = s * Math.sqrt(54 ** 2 - x * x);
          // (des bocaux et des bûches sur une planche, contre le mur)
          if (k < 4) {
            const q = s * Math.sqrt(54 ** 2 - (x + 12) ** 2);
            b.prism([x, y, 20], [x + 12, q, 20], 1.5, 1.5, 4, PALE[1]);
          }
          b.prism(
            [x, y, 21],
            [x, y, 24.6],
            1.8,
            1.8,
            6,
            pick(["#c25a3c", "#7fae48", "#e0b040"], k + s)
          );
        }
      }
      // Sa cheminée tordue
      log(b, [16, 8, 92], [20, 10, 113], 5, 2, 7);
    }
    // Son mât et sa lanterne, le repère
    log(b, [-8, 0, 96], [-10, 1, 140], 2, 1, 5);
    b.blob([-10, 1, 143], 5, 5.6, GLASS, 0.05, true);
    // (dans le repère du monde : y vers le nord)
    b.turn(from, [0, 0, 0], Math.atan2(-HUT.uy, HUT.ux));
    b.shift(from, HUT.x - DAM.x, DAM.y - HUT.y);
    b.lift(from, HIGH);
    if (!far) {
      const [bx, by] = here(BED.x, BED.y, 0);
      b.prism(
        [bx, by, HIGH - 1],
        [bx, by, HIGH + 5],
        13,
        11.5,
        9,
        STRAW[1],
        STRAW[0]
      );
      b.blob([bx, by, HIGH + 5.4], 9, 2.6, STRAW[2], 0.15);
      const [tx, ty] = here(TABLE.x, TABLE.y, 0);
      b.prism([tx, ty, HIGH - 1], [tx, ty, HIGH + 7], 4, 3.6, 7, BARK[1]);
      b.prism([tx, ty, HIGH + 7], [tx, ty, HIGH + 9], 9.6, 9.6, 10, PALE[0]);
      b.prism(
        [tx - 2, ty + 1, HIGH + 9],
        [tx + 1, ty + 2, HIGH + 12.5],
        1.9,
        1.3,
        6,
        "#c25a3c"
      );
    }
  }, 217);
}

// ---- Les castors ----

/** Une boule étirée, lisse */
function ball(
  b: LowPolyBuilder,
  c: Vec,
  r: Vec,
  tint: string | readonly string[],
  sides = 9,
  rings = 5
) {
  const spot = (j: number, k: number): Vec => {
    const t = (j / rings) * Math.PI;
    const a = ((k % sides) / sides) * TURN;
    return [
      c[0] + Math.sin(t) * Math.cos(a) * r[0],
      c[1] + Math.sin(t) * Math.sin(a) * r[1],
      c[2] - Math.cos(t) * r[2],
    ];
  };
  const color = (n: number) =>
    typeof tint === "string" ? tint : pick(tint, n);
  for (let j = 0; j < rings; j++) {
    for (let k = 0; k < sides; k++) {
      const p = [
        spot(j, k),
        spot(j, k + 1),
        spot(j + 1, k + 1),
        spot(j + 1, k),
      ];
      if (j > 0) {
        b.tri(p[0], p[1], p[2], color(j * 2 + k));
      }
      if (j < rings - 1) {
        b.tri(p[0], p[2], p[3], color(j * 2 + k));
      }
    }
  }
}

/** Une tête, son cou en (0, 0, 0), le museau vers +x */
function head(b: LowPolyBuilder, asleep: boolean) {
  ball(b, [3, 0, 7], [15, 14, 12.5], FUR, 10, 6);
  ball(b, [15, 0, 3.4], [8, 9, 6.6], BELLY, 8, 5);
  ball(b, [22, 0, 6.6], [3, 4, 2.6], NIGHT, 6, 4);
  for (const s of [1, -1]) {
    b.box([20.4, s * 1.9, -7.4], 2.2, 3.4, 7, 0, "#f6e7bd");
    ball(b, [-1, s * 11.6, 17], [3, 4, 4.6], FUR[1], 7, 4);
    ball(b, [0.6, s * 11.6, 17], [2.2, 2.6, 3.2], BELLY[0], 6, 4);
    if (asleep) {
      for (const [a, c] of [
        [6.4, 8.6],
        [8.6, 11],
      ]) {
        b.prism([13.4, s * a, 9.6], [12, s * c, 10.6], 0.8, 0.8, 4, NIGHT);
      }
    } else {
      ball(b, [13.6, s * 7.4, 11], [2.4, 2.6, 3.2], NIGHT, 7, 4);
      ball(b, [15.4, s * 7.2, 12.4], [0.8, 0.9, 1], "#ffffff", 5, 3);
    }
  }
}

/** Une queue : plate, quadrillée, de (0, 0, 0) vers -x */
function tail(b: LowPolyBuilder) {
  const rows = [
    [0, 5],
    [-9, 9],
    [-20, 13],
    [-32, 13.5],
    [-42, 10],
    [-48, 4],
  ];
  for (let j = 0; j + 1 < rows.length; j++) {
    const [[x0, w0], [x1, w1]] = [rows[j], rows[j + 1]];
    const [z0, z1] = [j, j + 1].map((n) => 2.4 - n * 0.25);
    for (let k = 0; k < 4; k++) {
      const [s, t] = [k / 2 - 1, (k + 1) / 2 - 1];
      quad(
        b,
        [
          [x0, w0 * s, z0],
          [x0, w0 * t, z0],
          [x1, w1 * t, z1],
          [x1, w1 * s, z1],
        ],
        pick(TAIL, j + k)
      );
    }
    quad(
      b,
      [
        [x0, -w0, -z0],
        [x0, w0, -z0],
        [x1, w1, -z1],
        [x1, -w1, -z1],
      ],
      TAIL[0]
    );
    for (const s of [1, -1]) {
      quad(
        b,
        [
          [x0, w0 * s, -z0],
          [x0, w0 * s, z0],
          [x1, w1 * s, z1],
          [x1, w1 * s, -z1],
        ],
        NIGHT
      );
    }
  }
}

/** Assis, les bras devant : 60 px de haut avec sa tête ; `bare` : sans elle */
function seated(b: LowPolyBuilder, bare: boolean) {
  ball(b, [0, 0, 22], [20, 19, 25], FUR, 11, 7);
  ball(b, [6.4, 0, 21], [15.4, 14.4, 20.6], BELLY, 10, 6);
  for (const s of [1, -1]) {
    ball(b, [13, s * 12.5, 3.4], [11, 6, 4.4], DARK, 8, 4);
    b.prism([6, s * 15.5, 32], [22, s * 9, 27], 5.4, 3.8, 7, FUR[1]);
    ball(b, [23, s * 8.6, 27], [4, 3.6, 3.6], DARK, 6, 4);
  }
  if (!bare) {
    const from = b.vertexCount;
    head(b, false);
    b.lift(from, 43);
  }
}

const place = (
  b: LowPolyBuilder,
  from: number,
  x: number,
  y: number,
  z: number,
  turn: number,
  size = 1
) => {
  b.resize(from, size);
  b.turn(from, [0, 0, 0], turn);
  b.shift(from, x - DAM.x, DAM.y - y);
  b.lift(from, z);
};
/** Le cap (rad, monde) d'un point de la carte vers un autre */
const toward = (a: { x: number; y: number }, c: { x: number; y: number }) =>
  Math.atan2(-(c.y - a.y), c.x - a.x);

/** Celui de l'eau regarde la hutte ; sa queue bat vers la crête */
export const SLAP = {
  turn: toward(SLAPPER, { x: HUT.x + 200, y: HUT.y }),
  z: POND_TOP,
} as const;
/** Celui qui ronge : sa tête à part, au bord de l'entaille */
export const GNAW = { turn: toward(GNAWER, TREE), up: 43, out: 10 } as const;
export const SLEEP_TURN = -2.3;

export const headModel = (): BufferGeometry =>
  lowPoly((b) => head(b, false), 219);
export const tailModel = (): BufferGeometry => lowPoly((b) => tail(b), 221);
/** Le dormeur, son sol en (0, 0, 0) : à part, il respire */
export const sleeperModel = (): BufferGeometry =>
  lowPoly((b) => {
    ball(b, [-2, 0, 13], [30, 23, 18], FUR, 11, 7);
    ball(b, [4, 0, 8.6], [27, 25, 9], BELLY, 11, 5);
    let from = b.vertexCount;
    head(b, true);
    b.shift(from, 27, 0);
    b.lift(from, 6.4);
    for (const s of [1, -1]) {
      ball(b, [34, s * 14, 3], [10, 5, 3.4], DARK, 7, 4);
      ball(b, [-14, s * 21, 4], [11, 6, 4.6], DARK, 7, 4);
    }
    from = b.vertexCount;
    tail(b);
    b.turn(from, [0, 0, 0], 0.5);
    b.shift(from, -26, 4);
    b.lift(from, 3);
  }, 223);

/** Les corps qui ne bougent pas, l'arbre rongé, la cible */
function beastsModel(): BufferGeometry {
  return lowPoly((b) => {
    // Dans l'eau : son dos, sa tête (sa queue à part)
    let from = b.vertexCount;
    ball(b, [0, 0, 1], [25, 16, 13], FUR, 11, 6);
    const neck = b.vertexCount;
    head(b, false);
    b.shift(neck, 24, 0);
    b.lift(neck, 5);
    place(b, from, SLAPPER.x, SLAPPER.y, SLAP.z, SLAP.turn);
    // Au pied de l'arbre
    from = b.vertexCount;
    seated(b, true);
    const own = b.vertexCount;
    tail(b);
    b.shift(own, -16, 0);
    b.lift(own, 2.6);
    place(b, from, GNAWER.x, GNAWER.y, LOW, GNAW.turn);
  }, 225);
}

/** L'arbre rongé en sablier : son entaille claire, ses copeaux */
function treeModel(far: boolean): BufferGeometry {
  return lowPoly((b) => {
    const from = b.vertexCount;
    const { r } = TREE;
    const rows: [number, number][] = [
      [r * 1.5, -4],
      [r * 1.12, 8],
      [r, 24],
      [r * 0.36, 46],
      [r * 0.9, 68],
      [r * 0.84, 100],
      [r * 0.6, 178],
    ];
    lathe(
      b,
      rows,
      far ? 6 : 14,
      (j, k) =>
        j === 2 || j === 3 ? pick(PALE, k + j) : pick(BARK, k * 3 + j),
      (a, j) => 1 + (j < 2 ? 0.14 : 0.04) * Math.sin(a * 5)
    );
    const top = far ? 3 : 5;
    for (let k = 0; k < top; k++) {
      const a = (k / top) * TURN + 0.4;
      const p: Vec = [Math.cos(a) * 44, Math.sin(a) * 44, 176 + 8 * (k % 2)];
      if (!far) {
        b.prism([0, 0, 150], p, 6, 2, 5, pick(BARK, k));
      }
      leaves(b, p, 36, 5 + k, far);
    }
    leaves(b, [0, 0, 196], 50, 14, far);
    leaves(b, [8, -6, 226], 31, 17, far);
    if (!far) {
      for (let k = 0; k < 26; k++) {
        const a = k * 2.4;
        const d = r + 8 + 16 * ((k * 0.618) % 1);
        b.box(
          [Math.cos(a) * d, Math.sin(a) * d, -0.4],
          4,
          2.6,
          1.4,
          a * 1.7,
          pick(PALE, k)
        );
      }
    }
    place(b, from, TREE.x, TREE.y, LOW, 0);
  }, 227);
}

// ---- Le petit monde ----

/** Maître Quenotte : casque jaune, plan roulé sous le bras */
function chief(b: LowPolyBuilder) {
  const from = b.vertexCount;
  seated(b, false);
  const own = b.vertexCount;
  tail(b);
  b.shift(own, -15, 0);
  b.lift(own, 2.6);
  b.prism([2, 0, 58], [2, 0, 60.4], 18, 18, 10, "#f2b92e");
  ball(b, [2, 0, 59], [14.6, 14.6, 12], ["#f7c63c", "#f2b92e"], 10, 6);
  b.prism([18, -20, 27], [22, 20, 31], 3.2, 3.2, 7, "#e8f0f6", "#7fa8d0");
  // (un gilet orange : deux bandes)
  for (const s of [1, -1]) {
    b.prism([-4, s * 17.6, 40], [12, s * 15, 14], 3, 3, 4, "#ee7a2c");
  }
  place(b, from, CHIEF.x, CHIEF.y, CHIEF.z, CHIEF.turn, CHIEF.tall / 71);
}

/** La cible de sciure : trois anneaux au ras du sol */
function target(b: LowPolyBuilder) {
  const [cx, cy] = here(TARGET.x, TARGET.y, 0);
  const sides = 28;
  for (const [n, [r0, r1, tint]] of (
    [
      [0, 9, "#e8542f"],
      [9, 21, "#f3dca6"],
      [21, 33, "#e08a3a"],
      [33, TARGET.r, "#f3dca6"],
    ] as const
  ).entries()) {
    for (let k = 0; k < sides; k++) {
      const p = (r: number, i: number): Vec => {
        const a = (i / sides) * TURN;
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, TARGET.z + 0.6];
      };
      if (n === 0) {
        b.tri(p(0, 0), p(r1, k), p(r1, k + 1), tint, true);
      } else {
        quad(b, [p(r0, k), p(r1, k), p(r1, k + 1), p(r0, k + 1)], tint);
      }
    }
  }
  // Quatre fanions, hors du passage
  for (const [n, a] of [0.95, 2.2, 4.1, 5.35].entries()) {
    const [x, y] = [
      cx + Math.cos(a) * (TARGET.r + 16),
      cy + Math.sin(a) * (TARGET.r + 16),
    ];
    b.prism([x, y, TARGET.z - 3], [x, y, TARGET.z + 26], 0.9, 0.6, 5, BARK[n]);
    b.tri(
      [x, y, TARGET.z + 25],
      [x, y, TARGET.z + 17],
      [x + 12, y + 2, TARGET.z + 21],
      n % 2 ? "#e8542f" : "#f2b92e",
      true
    );
  }
}

/** Ce que porte la gouttière à son départ : un portique, deux billes de bois pendues */
function gate(b: LowPolyBuilder) {
  const k = 13;
  const [x0, y0, z] = FLUME.line[k];
  const out = FLUME.half + DAM_RIM + 8;
  const [p, q] = [1, -1].map((s) => beside(FLUME.line, k, s, out));
  for (const [x, y] of [p, q]) {
    log(b, here(x, y, z - 12), here(x, y, z + 34), 2.8, 3, 6);
  }
  log(b, here(p[0], p[1], z + 33), here(q[0], q[1], z + 35), 3, 1, 6);
  const [cx, cy] = here(x0, y0, 0);
  const a = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
  const from = b.vertexCount;
  // (une enseigne : une queue de castor en bois peint)
  tail(b);
  b.tilt(from, -Math.PI / 2);
  b.resize(from, 0.5);
  b.turn(from, [0, 0, 0], a + Math.PI / 2);
  b.shift(from, cx, cy);
  b.lift(from, z + 57);
}

function smallModel(): BufferGeometry {
  return lowPoly((b) => {
    chief(b);
    target(b);
    gate(b);
    for (const [n, { x, y, z }] of LAMPS.entries()) {
      const [px, py] = here(x, y, z);
      b.prism(
        [px, py, z - LAMP_UP - 6],
        [px, py, z + 1],
        1.1,
        0.8,
        5,
        pick(BARK, n)
      );
      b.blob([px, py, z + 2.4], 2.3, 2.8, GLASS, 0.05, true);
      b.prism([px, py, z + 4.6], [px, py, z + 7], 3.2, 0.3, 6, BARK[2]);
    }
    // L'atelier du chef : un chevalet, une bille à moitié sciée, son plan sur un billot
    const [ax, ay] = [TRESTLE[1].x, TRESTLE[1].y];
    for (const d of [-7, 7]) {
      for (const s of [1, -1]) {
        log(
          b,
          here(ax + d, ay + s * 5, LOW - 1),
          here(ax + d, ay - s * 2, LOW + 9),
          0.8,
          2,
          4
        );
      }
    }
    log(
      b,
      here(ax - 14, ay, LOW + 8.6),
      here(ax + 13, ay, LOW + 8.6),
      2.6,
      3,
      8
    );
    const [bx, by] = [PLAN.x, PLAN.y];
    b.prism(
      here(bx, by, LOW - 1),
      here(bx, by, LOW + 5),
      4.4,
      4,
      8,
      BARK[1],
      PALE[0]
    );
    b.box(here(bx, by, LOW + 5), 7, 5, 0.3, 0.4, "#5f8fc4");
  }, 229);
}

export const damModels = {
  corps: () => bodyModel(false),
  fuites: spillModel,
  gouttiere: flumeModel,
  hutte: () => hutModel(false),
  castors: beastsModel,
  arbre: () => treeModel(false),
  petit: smallModel,
} as const;

/** De loin : le barrage, la hutte et sa lanterne, le grand arbre */
export const farModels = (): BufferGeometry[] => [
  bodyModel(true),
  hutModel(true),
  treeModel(true),
];
