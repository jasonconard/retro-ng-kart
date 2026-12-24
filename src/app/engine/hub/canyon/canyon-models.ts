import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import {
  CLAW_MARK,
  jitter,
  lowPoly,
  pick,
  quad,
} from "../progression/climb-models";
import type { Updraft } from "../progression/glider";
import { CANYON_FOLK } from "./canyon-folk";
import {
  CABIN,
  CANYON_RIM,
  CanyonArch,
  LEDGE,
  MAST,
  NEEDLE,
  archTop,
  archUnder,
} from "./canyon-layout";

/**
 * Le Grand Canyon des Vents, modelé (canyon-layout.ts) : ses arches et son aiguille aux
 * strates rouges, le refuge, le mât du belvédère, les fanions au pied des courants, un
 * faucon. Repère de chaque pièce : son origine sur la carte, x vers l'est, y vers le
 * nord, z à la hauteur dite. `far` : le modèle de loin, la même silhouette.
 */

/** Les strates du canyon, du bas vers le haut : la couleur suit la hauteur */
const STRATA = [
  "#a4523a",
  "#b8623f",
  "#c9764a",
  "#9c4a36",
  "#d68c58",
  "#b45c40",
  "#8f4232",
  "#c06a45",
];
const BACK = ["#d9a06e", "#cf9463", "#e2ac7a", "#c98b5b"];
const WOOD = "#8a5f3a";
const WOOD_DARK = "#5f3f26";
const WOOD_PALE = "#b98a55";
const ROOF = ["#2f8f8a", "#287d79", "#38a09a"];
const GOLD = "#e0a83a";
const WINDOW = "#ffc873";
const ROPE = "#cbb58c";
const PALE = "#f4efe2";
const RED = "#d8412f";
const FLAGS = ["#2f8f8a", "#f4efe2", "#d8412f", "#f0b93a", "#3f7fd0"];

/** La strate à la hauteur `z` (absolue : les pièces voisines se suivent) */
const stratum = (z: number, k: number, seed: number) =>
  pick(STRATA, 40 + z / 11 + 0.55 * jitter(k, seed, 3));

/** Une arche ; origine : son milieu, au niveau de la mer */
export const archMiddle = ({ from, to }: CanyonArch) => ({
  x: (from[0] + to[0]) / 2,
  y: (from[1] + to[1]) / 2,
});

export function archModel(arch: CanyonArch, far = false): BufferGeometry {
  const { from, to, half } = arch;
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [ux, uy] = [(to[0] - from[0]) / long, -(to[1] - from[1]) / long];
  const cuts = far ? 9 : Math.round(long / 15);
  const rows = far ? 1 : 3;
  // (ses bouts s'enfoncent dans les parois)
  const at = (k: number) => -0.06 + (1.12 * k) / cuts;
  const spot = (k: number, side: number, z: number): Vec => {
    const s = (at(k) - 0.5) * long;
    return [ux * s - uy * side, uy * s + ux * side, z];
  };
  const clampT = (t: number) => Math.min(1, Math.max(0, t));
  const top = (k: number) => archTop(arch, clampT(at(k)));
  const under = (k: number) =>
    archUnder(arch, clampT(at(k))) + (far ? 0 : 5 * jitter(k, 4, 8));
  /** Le flanc `s` (−1, 1), sa rangée `j` : de l'arête du dos au ventre */
  const flank = (k: number, s: number, j: number): Vec => {
    const [high, low] = [top(k) - 2.2, under(k)];
    if (j === 0) {
      return spot(k, s * (half + 1.5), high);
    }
    const t = j / (rows + 1);
    const belly = Math.sin(Math.PI * (0.25 + t * 0.75));
    const out = half * 0.62 + (half * 0.38 + 7) * belly;
    return spot(
      k,
      s * (out + (far ? 0 : 3 * jitter(k, j * 3 + s, 5))),
      high + (low - high) * t
    );
  };
  return lowPoly((b) => {
    for (let k = 0; k < cuts; k++) {
      // Le dos, où l'on roule ; son bord arrondi
      const lanes = far ? 1 : 3;
      for (let i = 0; i < lanes; i++) {
        const [p, q] = [i, i + 1].map((n) => -half + (2 * half * n) / lanes);
        quad(
          b,
          [
            spot(k, p, top(k)),
            spot(k + 1, p, top(k + 1)),
            spot(k + 1, q, top(k + 1)),
            spot(k, q, top(k)),
          ],
          pick(BACK, k * 3 + i * 5 + 2 * jitter(k, i, 2)),
          pick(BACK, k + i * 3)
        );
      }
      for (const s of [-1, 1]) {
        quad(
          b,
          [
            spot(k, s * half, top(k)),
            spot(k + 1, s * half, top(k + 1)),
            flank(k + 1, s, 0),
            flank(k, s, 0),
          ],
          pick(BACK, k + 1)
        );
        for (let j = 0; j <= rows; j++) {
          const p = flank(k, s, j);
          const end = j === rows;
          const q = end ? spot(k, 0, under(k) - 1.5) : flank(k, s, j + 1);
          const u = end
            ? spot(k + 1, 0, under(k + 1) - 1.5)
            : flank(k + 1, s, j + 1);
          const v = flank(k + 1, s, j);
          quad(
            b,
            [p, v, u, q],
            stratum((p[2] + q[2]) / 2, k, 1),
            stratum((v[2] + u[2]) / 2, k + 1, 1)
          );
        }
      }
    }
  }, 17);
}

/** L'aiguille ; origine : son pied au niveau du fond (`base`), sur la carte */
export function needleModel(base: number, far = false): BufferGeometry {
  const { r, top, foot } = NEEDLE;
  const tall = top - base;
  const neck = foot.top - base;
  const sides = far ? 7 : 11;
  const rows = far ? 6 : 22;
  const spot = (i: number, j: number): Vec => {
    const s = i % sides;
    const z = j === 0 ? -22 : (tall * j) / rows;
    const a = ((s + 0.2 * jitter(s, 1, 6)) / sides) * Math.PI * 2;
    // (le fût, son épaule, son pied évasé ; chaque banc plus ou moins mangé)
    let out = r + 1.5;
    if (z < neck) {
      out = foot.r + 2 + 12 * Math.max(0, 1 - z / 60) ** 2;
    }
    const bench = j === rows ? 0 : 3.2 * jitter(j, 2, 9);
    const chip = j === rows ? 0 : 2.2 * jitter(s, j, 4);
    return [
      Math.cos(a) * (out + bench + chip),
      Math.sin(a) * (out + bench + chip),
      z,
    ];
  };
  return lowPoly((b) => {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < sides; i++) {
        const z = base + (tall * (j + 0.5)) / rows;
        quad(
          b,
          [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)],
          stratum(z, i, 2),
          stratum(z + 4, i + 1, 2)
        );
      }
    }
    for (let i = 0; i < sides; i++) {
      b.tri(spot(i, rows), spot(i + 1, rows), [0, 0, tall], pick(BACK, i));
    }
    if (far) {
      return;
    }
    // Le nid : des branches en couronne, ouverte vers le Grand Souffle (nord-ouest)
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2;
      if (Math.abs(a - 2.4) < 0.85) {
        continue;
      }
      const out = r - 3 + 2 * jitter(k, 3, 5);
      const lean = a + 1.35 + 0.3 * jitter(k, 6, 5);
      const mid: Vec = [
        Math.cos(a) * out,
        Math.sin(a) * out,
        tall + 1.4 + (k % 3) * 1.5,
      ];
      const half: Vec = [Math.cos(lean) * 7, Math.sin(lean) * 7, 0.9];
      b.prism(
        [mid[0] - half[0], mid[1] - half[1], mid[2] - half[2]],
        [mid[0] + half[0], mid[1] + half[1], mid[2] + half[2]],
        0.9,
        0.5,
        4,
        k % 2 ? WOOD : WOOD_DARK
      );
    }
    // (ce que les faucons ont pris : un casque, un volant, une clé à molette)
    b.blob([-10, -13, tall + 2.4], 3.4, 3, RED, 0.05);
    b.box([-12.4, -14.6, tall + 1.6], 2.6, 2.6, 2, 0.6, "#27323a");
    for (let k = 0; k < 8; k++) {
      const [p, q] = [k, k + 1].map((n) => (n / 8) * Math.PI * 2);
      b.prism(
        [4 + Math.cos(p) * 4.2, -18 + Math.sin(p) * 4.2, tall + 0.9],
        [4 + Math.cos(q) * 4.2, -18 + Math.sin(q) * 4.2, tall + 0.9],
        0.7,
        0.7,
        4,
        "#2b2f38"
      );
    }
    b.box([4, -18, tall + 0.5], 7.6, 1.2, 0.8, 0.5, "#8d9aa3");
  }, 19);
}

/** Une corde de petits drapeaux, qui pend au milieu */
function flags(b: LowPolyBuilder, from: Vec, to: Vec, sag: number) {
  const count = Math.round(
    Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / 8
  );
  const at = (t: number): Vec => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t - sag * 4 * t * (1 - t),
  ];
  for (let k = 0; k < count; k++) {
    const [p, q, r] = [k, k + 0.7, k + 1].map((n) => at(n / count));
    const tip: Vec = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 1, p[2] - 5.4];
    b.tri(p, q, tip, FLAGS[k % FLAGS.length], true);
    b.tri(p, r, [r[0], r[1], r[2] - 0.6], ROPE, true);
  }
}

/** Une vitre allumée : contre un mur, tournée vers (nx, ny) */
function pane(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  [nx, ny]: readonly [number, number],
  wide: number,
  tall: number
) {
  const [sx, sy] = [(-ny * wide) / 2, (nx * wide) / 2];
  const p: Vec[] = [
    [x - sx, y - sy, z],
    [x + sx, y + sy, z],
    [x + sx, y + sy, z + tall],
    [x - sx, y - sy, z + tall],
  ];
  b.tri(p[0], p[1], p[2], WINDOW, true, true);
  b.tri(p[0], p[2], p[3], WINDOW, true, true);
}

/** L'axe de l'hélice du refuge, dans son repère */
export const ROTOR_AT: Vec = [0, 34, 47];

/**
 * Le refuge ; origine : le milieu de la cabane, au niveau du palier. À demi au-dessus du
 * vide : des étais dessous, quatre cordes jusqu'au bord du plateau, un balcon
 */
export function refugeModel(far = false): BufferGeometry {
  const { wide, deep, tall } = CABIN;
  const [w, d] = [wide / 2, deep / 2];
  /** La paroi derrière elle, vers l'ouest ; le haut du plateau */
  const cliff = LEDGE.x0 - CABIN.x;
  const rim = CANYON_RIM - LEDGE.z;
  return lowPoly((b) => {
    // Le plancher et ses étais, contre la paroi sous elle
    b.box([0, 0, -4], wide + 4, deep + 4, 4.4, 0, WOOD_DARK);
    for (const y of [-d + 3, 0, d - 3]) {
      b.prism([w - 3, y, -3], [LEDGE.x1 - CABIN.x, y, -44], 2, 1.6, 5, WOOD);
    }
    // Les murs de planches, le toit à deux pentes qui déborde
    b.box([0, 0, 0.4], wide - 8, deep - 8, tall - 13, 0, "#b5794a");
    const eave = tall - 14;
    const [ew, ed] = [w + 5, d + 4];
    for (const s of [-1, 1]) {
      const strips = far ? 1 : 5;
      for (let k = 0; k < strips; k++) {
        const [p, q] = [k, k + 1].map((n) => -ed + (2 * ed * n) / strips);
        quad(
          b,
          [
            [s * ew, p, eave],
            [s * ew, q, eave],
            [0, q, eave + 17],
            [0, p, eave + 17],
          ],
          pick(ROOF, k * 2 + (s > 0 ? 1 : 0))
        );
      }
      b.tri(
        [-w + 4, s * (d - 4), eave - 1],
        [w - 4, s * (d - 4), eave - 1],
        [0, s * (d - 4), eave + 15],
        "#a86d41",
        true
      );
      b.box([0, s * (ed - 1), eave + 15], 5, 2, 4, 0, WOOD_DARK);
    }
    // Ses quatre cordes, accrochées tout en haut de la falaise
    for (const y of [-d, -d / 3, d / 3, d]) {
      b.prism(
        [w - 6, y, eave + 6],
        [cliff - 4, y * 1.25, rim - 3],
        0.7,
        0.7,
        4,
        ROPE
      );
      b.prism(
        [cliff - 4, y * 1.25, rim - 9],
        [cliff - 4, y * 1.25, rim + 5],
        1.9,
        1.5,
        5,
        WOOD_DARK
      );
    }
    // Le mât de l'hélice, sur le pignon nord
    b.prism([0, 27, eave], [0, 27, 50], 1.3, 0.9, 5, PALE);
    b.box([0, 30, 45.6], 2.6, 8, 2.8, 0, RED);
    if (far) {
      return;
    }
    // La porte au nord (on arrive par là), ses fenêtres, son perron
    const front = d - 4;
    b.box([-9, front, 0.4], 14, 1.6, 17, 0, WOOD_DARK);
    b.box([-9, front + 0.7, 0.4], 11, 1.4, 15, 0, "#e9b44c");
    b.blob([-5.4, front + 1.8, 7.6], 0.9, 0.9, WOOD_DARK, 0);
    b.box([-9, front + 5, -0.4], 17, 7, 1.6, 0, WOOD_PALE);
    b.box([12, front + 0.2, 6], 11.4, 1.2, 10.4, 0, WOOD_DARK);
    pane(b, [12, front + 1, 7], [0, 1], 9, 8);
    for (const y of [-13, 4]) {
      b.box([w - 4, y, 6], 1.2, 11.4, 10.4, 0, WOOD_DARK);
      pane(b, [w - 3.2, y, 7], [1, 0], 9, 8);
    }
    // Le balcon, au-dessus du vide
    b.box([w + 8, -4, -2], 16, 44, 2.2, 0, WOOD_PALE);
    for (const y of [-25, -11, 3, 17]) {
      b.box([w + 15, y, 0], 1.4, 1.4, 9, 0, WOOD);
    }
    b.box([w + 15, -4, 8], 1.6, 44, 1.4, 0, WOOD_DARK);
    b.prism([w + 14, -20, -2], [w - 2, -20, -22], 1.2, 1, 5, WOOD);
    b.prism([w + 14, 12, -2], [w - 2, 12, -22], 1.2, 1, 5, WOOD);
    // (un fauteuil et une longue-vue)
    b.box([w + 6, -18, 0.2], 6, 6, 3.4, 0.4, RED);
    b.box([w + 3.6, -19, 3], 1.6, 6, 6, 0.4, RED);
    b.prism([w + 8, 6, 0], [w + 8, 6, 7], 0.6, 0.5, 4, WOOD_DARK);
    b.prism([w + 5, 5, 7], [w + 13, 8, 9.4], 0.9, 1.4, 6, GOLD);
    // Une manche à linge qui claque : la lessive de Tante Bise
    const line: Vec = [-w - 12, d + 6, 0];
    b.prism(line, [line[0], line[1], 17], 0.9, 0.7, 5, WOOD);
    b.prism(
      [line[0], line[1] + 40, 0],
      [line[0], line[1] + 40, 17],
      0.9,
      0.7,
      5,
      WOOD
    );
    for (const [k, color] of ["#f4efe2", "#d8412f", "#3f7fd0"].entries()) {
      const y = line[1] + 5 + k * 11;
      quad(
        b,
        [
          [line[0], y, 16],
          [line[0], y + 8, 16],
          [line[0] + 7, y + 9, 8.6],
          [line[0] + 7, y + 1, 8],
        ],
        color
      );
    }
    b.box([line[0], line[1] + 20, 16], 0.5, 40, 0.5, 0, ROPE);
    flags(b, [0, d + 3, eave + 16], [cliff + 4, 128, rim - 12], 14);
    // Une lanterne sur le bord, des caisses
    b.prism([w - 2, d + 12, 0], [w - 2, d + 12, 15], 1, 0.8, 5, WOOD_DARK);
    b.box([w - 2, d + 12, 15], 4, 4, 1, 0, WOOD_DARK);
    b.box([w - 2, d + 12, 16], 2.8, 2.8, 3.4, 0, WINDOW);
    b.pyramid([w - 2, d + 12, 19.4], 5, 2.6, 0, WOOD_DARK);
    // L'habitante
    const from = b.vertexCount;
    villagerModel(b, CANYON_FOLK.look);
    b.resize(from, CANYON_FOLK.size);
    b.turn(from, [0, 0, 0], CANYON_FOLK.turn - Math.PI / 2);
    b.shift(from, CANYON_FOLK.x - CABIN.x, CABIN.y - CANYON_FOLK.y);
  }, 29);
}

/** L'hélice (elle tourne autour de y) */
export function rotorModel(): BufferGeometry {
  return lowPoly((b) => {
    b.prism([0, -1.5, 0], [0, 2, 0], 1.6, 0.6, 6, GOLD);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const at = (out: number, side: number, y: number): Vec => [
        c * out - s * side,
        y,
        s * out + c * side,
      ];
      const color = k % 2 ? PALE : RED;
      b.tri(at(1, 0, 0), at(14, -0.6, 0.5), at(13, 4.4, -0.7), color, true);
      b.tri(at(1, 0, 0), at(13, 4.4, -0.7), at(4, 3, -0.5), color, true);
    }
  }, 3);
}

/** Le mât du belvédère ; origine : son pied sur le plateau */
export function mastModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const { tall } = MAST;
    b.prism([0, 0, -8], [0, 0, 6], 8, 6, 8, STRATA[2], BACK[0]);
    b.prism([0, 0, 6], [0, 0, tall], 2.4, 1.3, 6, PALE);
    // Trois manches à air, de plus en plus grandes : elles montrent le canyon
    for (const [k, [z, size, turn]] of [
      [tall - 5, 2, 3.5],
      [tall - 27, 1.6, 3.2],
      [tall - 47, 1.25, 3.8],
    ].entries()) {
      for (let n = 0; n < 5; n++) {
        const p = (i: number): Vec => [
          Math.cos(turn) * (2 + i * 6 * size),
          Math.sin(turn) * (2 + i * 6 * size),
          z - i * i * 0.45 * size,
        ];
        b.prism(
          p(n),
          p(n + 1),
          (3.9 - n * 0.55) * size,
          (3.4 - n * 0.55) * size,
          far ? 5 : 8,
          n % 2 ? PALE : [RED, "#f0b93a", "#2f8f8a"][k]
        );
      }
    }
    b.prism([0, 0, tall], [0, 0, tall + 5], 2.2, 0.4, 6, GOLD);
    if (far) {
      return;
    }
    // Des pierres dressées en demi-cercle, un banc, une longue-vue vers le canyon
    for (let k = 0; k < 7; k++) {
      const a = 1.9 + k * 0.42;
      const r = 40 + 3 * jitter(k, 2, 7);
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
      const size = 4 + 1.6 * jitter(k, 5, 7);
      b.prism(
        [x, y, -4],
        [x + jitter(k, 1, 3), y, 9 + 5 * jitter(k, 8, 3)],
        size,
        size * 0.6,
        5,
        pick(STRATA, k * 3),
        BACK[k % 4]
      );
    }
    b.box([-14, 14, 0], 16, 5, 4, 0.75, WOOD_PALE);
    b.prism([-22, -4, 0], [-22, -4, 7.5], 0.9, 0.7, 5, WOOD_DARK);
    b.prism([-19, -4, 8], [-27, -5, 9.6], 1, 1.7, 6, GOLD);
    flags(b, [0, 0, 60], [-38, 14, 9], 9);
    flags(b, [0, 0, 60], [-16, -37, 9], 9);
  }, 31);
}

/** Au pied d'un courant : des perches à fanions, des galets rangés par le vent */
export function draftModel(draft: Updraft, far = false): BufferGeometry {
  return lowPoly((b) => {
    const poles = far ? 3 : 6;
    for (let k = 0; k < poles; k++) {
      const a = ((k + 0.5) / poles) * Math.PI * 2 + draft.x;
      const r = draft.radius * 0.94;
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
      const tall = 24 + 5 * jitter(k, 2, 4);
      b.prism([x, y, -12], [x, y, tall], 1.1, 0.7, 5, WOOD_DARK);
      b.prism([x, y, tall], [x, y, tall + 2.4], 1.6, 0.3, 5, CLAW_MARK);
      // (le fanion tiré vers le haut, dans le sens où l'air tourne)
      const [tx, ty] = [-Math.sin(a), Math.cos(a)];
      for (let n = 0; n < 2; n++) {
        const z = tall - 1 - n * 8;
        b.tri(
          [x, y, z],
          [x, y, z - 6.5],
          [x + tx * 15, y + ty * 15, z + 6 - n],
          FLAGS[(k + n * 2) % FLAGS.length],
          true
        );
      }
    }
    if (far) {
      return;
    }
    // Une spirale de galets plats, presque au ras du sol : on roule dessus
    for (let k = 0; k < 34; k++) {
      const a = k * 0.36 + draft.y;
      const r = 14 + k * 1.15;
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
      b.prism(
        [x, y, -6],
        [x, y, 0.7],
        2.3 + 0.7 * jitter(k, 1, 9),
        1.8,
        5,
        pick(BACK, k),
        k % 3 ? BACK[2] : PALE
      );
    }
  }, 37);
}

/** Un faucon qui plane, le bec vers +y, ses ailes d'un bout à l'autre : 17 px */
export function falconModel(): BufferGeometry {
  return lowPoly((b) => {
    b.prism([0, -4, 0], [0, 3.4, 0.4], 0.9, 1.3, 5, "#8a5a3a");
    b.prism([0, 3.2, 0.5], [0, 5.6, 0.2], 1.1, 0.2, 5, "#e8d9b8");
    b.tri([0, -3.4, 0.2], [-2.6, -8, 0], [2.6, -8, 0], "#6f4429", true);
    for (const s of [-1, 1]) {
      b.tri([0, 2.4, 0.5], [s * 5, 2.8, 1.4], [0, -2.2, 0.3], "#7a4d30", true);
      b.tri(
        [s * 5, 2.8, 1.4],
        [s * 4.4, -1.6, 1],
        [0, -2.2, 0.3],
        "#8f6040",
        true
      );
      b.tri(
        [s * 5, 2.8, 1.4],
        [s * 8.8, -0.6, 2.4],
        [s * 4.4, -1.6, 1],
        "#4f3020",
        true
      );
    }
  }, 5);
}
