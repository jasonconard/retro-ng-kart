import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { VILLAGERS } from "./canopy-folk";
import {
  BELLS,
  CABINS,
  CABIN_TALL,
  CANOPY,
  CANOPY_LEVEL,
  type Cabin,
  GARLANDS,
  GIANTS,
  type Giant,
  HUNG,
  OWL,
  PORCH,
  POSTS,
  RINGS,
  SLIDE,
  SPIRAL,
  WALK_RIM,
  WALK_Z,
  beside,
  nearest,
  onGarland,
  walkOf,
  onOther,
} from "./canopy-layout";

/**
 * Hautebranche, modelé : les arbres géants, ce qui porte la spirale et les anneaux, l'auge du
 * toboggan, les cabanes, le Grand Hibou (sa tête à part : elle tourne), les cloches et leurs
 * portiques, les lanternes, les gens, les bêtes. Repère : CANOPY, x vers l'est, y vers le nord,
 * z au-dessus de la mer. `far` : de loin.
 */

const TURN = Math.PI * 2;
const L = CANOPY_LEVEL;
const BARK = ["#6e4e38", "#614430", "#7a5840", "#563c2a", "#84614a"];
const MOSS = ["#5f8a3f", "#6f9c48", "#527a38"];
const LEAVES = ["#3f7d3c", "#4b8d42", "#357038", "#5a9c48", "#6cab4e"];
const GOLDEN = ["#7fae48", "#8fb84e"];
const WOOD = ["#94683f", "#875d37", "#a07448"];
const DARK = "#5a3d26";
const ROPE = "#c9b083";
const DOOR = "#4a2f1e";
const WINDOW = "#ffd27a";
const BRASS = ["#e0a93c", "#c98f2b"];
/** Les cabanes : murs, toit */
const LOOKS = [
  { walls: ["#c08a55", "#b27e4b"], roof: ["#4f7f46", "#5b8d50", "#457040"] },
  { walls: ["#a8714a", "#9b6641"], roof: ["#b4532f", "#c1603a", "#a24826"] },
  { walls: ["#d0a56c", "#c39a62"], roof: ["#d8b04a", "#c9a03e", "#e0bb5a"] },
  { walls: ["#8d6244", "#81583c"], roof: ["#4d6f8c", "#587c9a", "#43627d"] },
] as const;
/** Le papier des lanternes (canopy-view.ts : leurs halos) */
export const PAPERS = ["#ffc46a", "#ff9f5a", "#ffe08a", "#ffb0a0", "#d8f08a"];

const here = (x: number, y: number, z: number): Vec => [
  x - CANOPY.x,
  CANOPY.y - y,
  z,
];
const onTurn = (a: number, r: number, z: number): Vec => [
  Math.cos(a) * r,
  Math.sin(a) * r,
  z,
];

/** Une peau tournée autour de l'axe (0, 0) : ses anneaux (rayon, hauteur) */
export function lathe(
  b: LowPolyBuilder,
  rows: readonly (readonly [r: number, z: number])[],
  sides: number,
  color: (row: number, k: number) => string,
  shape: (a: number, row: number) => number = () => 1
) {
  const spot = (j: number, k: number) => {
    const a = ((k % sides) / sides) * TURN;
    return onTurn(a, rows[j][0] * shape(a, j), rows[j][1]);
  };
  for (let j = 0; j + 1 < rows.length; j++) {
    for (let k = 0; k < sides; k++) {
      quad(
        b,
        [spot(j, k), spot(j, k + 1), spot(j + 1, k + 1), spot(j + 1, k)],
        color(j, k)
      );
    }
  }
}

/** Une masse de feuilles, son dessous plus sombre */
export function leaves(
  b: LowPolyBuilder,
  c: Vec,
  r: number,
  seed: number,
  far: boolean
) {
  const [rings, sides] = far ? [3, 5] : [4, 8];
  const spot = (i: number, k: number): Vec => {
    const t = (i / rings) * Math.PI;
    const a = ((k % sides) / sides) * TURN + i * 0.4 + seed;
    const s = r * (1 + jitter(k % sides, i, seed) * 0.17);
    return [
      c[0] + Math.sin(t) * Math.cos(a) * s,
      c[1] + Math.sin(t) * Math.sin(a) * s,
      c[2] - Math.cos(t) * s * 0.6,
    ];
  };
  for (let i = 0; i < rings; i++) {
    for (let k = 0; k < sides; k++) {
      const p = [
        spot(i, k),
        spot(i, k + 1),
        spot(i + 1, k + 1),
        spot(i + 1, k),
      ] as const;
      const color =
        jitter(k, i, seed + 4) > 0.8
          ? pick(GOLDEN, k)
          : pick(LEAVES, (i === 0 ? 2 : i) + k * 3 + Math.round(seed * 7));
      if (i > 0) {
        b.tri(p[0], p[1], p[2], color);
      }
      if (i < rings - 1 || i === 0) {
        b.tri(p[0], p[2], p[3], color);
      }
    }
  }
}

/** Un arbre géant : son tronc cannelé, ses racines, ses branches, sa cime en étages */
function giant(b: LowPolyBuilder, one: Giant, n: number, far: boolean) {
  const { r, tall, crown } = one;
  const from = b.vertexCount;
  const sides = far ? 6 : r > 20 ? 18 : 10;
  const top = L + tall;
  const thin = crown ? 0.5 : 0.8;
  const rows: [number, number][] = [
    [r * 1.75, L - 4],
    [r * 1.28, L + r * 0.45],
    [r, L + r * 1.3],
    [r * 0.93, L + tall * 0.42],
    [r * (0.93 + thin) * 0.5, L + tall * 0.72],
    [r * thin, top],
  ];
  lathe(
    b,
    far ? [rows[0], rows[2], rows[5]] : rows,
    sides,
    (j, k) =>
      (j < 3 && jitter(k, j, n) > 0.35) || (j > 2 && jitter(k, j, n) > 0.86)
        ? pick(MOSS, k + j)
        : pick(BARK, k * 3 + j * 2),
    (a, j) =>
      1 +
      (j < 2 ? 0.17 : 0.05) * Math.sin(a * (r > 20 ? 6 : 4) + n) +
      (j < 3 ? 0.03 : 0.05) * Math.sin(a * 3 - n)
  );
  if (crown) {
    const limbs = far ? 3 : 5;
    for (let k = 0; k < limbs; k++) {
      const a = (k / limbs) * TURN + n * 1.3 + 0.3 * jitter(k, n, 2);
      const low = L + tall * (0.8 + 0.05 * (k % 3));
      const out = crown * (0.62 + 0.14 * jitter(k, n, 3));
      const up = low + 14 + 6 * (k % 2);
      if (!far) {
        b.prism(
          onTurn(a, r * 0.4, low - 6),
          onTurn(a, out, up),
          Math.max(2.6, r * 0.3),
          1.4,
          5,
          pick(BARK, k)
        );
      }
      leaves(b, onTurn(a, out, up + 5), crown * 0.54, n * 3 + k, far);
    }
    leaves(b, [0, 0, top + 6], crown * 0.74, n * 3 + 9, far);
    leaves(
      b,
      onTurn(n * 2.1, crown * 0.26, top + 6 + crown * 0.42),
      crown * 0.46,
      n * 3 + 10,
      far
    );
  }
  b.shift(from, one.x - CANOPY.x, CANOPY.y - one.y);
}

export function giantsModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [n, one] of GIANTS.entries()) {
      giant(b, one, n + 1, far);
    }
  }, 61);
}

/** Une poutre d'un point à l'autre */
const strut = (
  b: LowPolyBuilder,
  p: Vec,
  q: Vec,
  r: number,
  color: string,
  r1 = r
) => b.prism(p, q, r, r1, 5, color);

/** Ce qui porte la spirale et les anneaux : des jambes de force prises dans le tronc */
function carriers(b: LowPolyBuilder) {
  const trunk = (r: number) => r * 0.9;
  const { line } = walkOf("spirale");
  const [sx, sy] = [CANOPY.x + SPIRAL.x, CANOPY.y + SPIRAL.y];
  for (let k = 12; k < line.length - 12; k += 5) {
    const [x, y, z] = line[k];
    const d = Math.hypot(x - sx, y - sy);
    if (d > SPIRAL.r + 4 || z < L + 14) {
      continue;
    }
    const [ux, uy] = [(x - sx) / d, (y - sy) / d];
    const p = (r: number, h: number) => here(sx + ux * r, sy + uy * r, h);
    strut(b, p(18, z - 7), p(SPIRAL.r + 24, z - 6.6), 2.1, pick(WOOD, k));
    strut(b, p(20, z - 21), p(SPIRAL.r - 14, z - 7), 1.7, DARK);
  }
  for (const one of RINGS) {
    const [cx, cy] = [CANOPY.x + one.x, CANOPY.y + one.y];
    const count = one.r > 50 ? 12 : 8;
    for (let k = 0; k < count; k++) {
      const a = ((k + 0.5) / count) * TURN;
      const p = (r: number, h: number) =>
        here(cx + Math.cos(a) * r, cy + Math.sin(a) * r, h);
      const inner = trunk(one.trunk) * 0.8;
      strut(
        b,
        p(inner, WALK_Z - 7),
        p(one.r + one.half + 4, WALK_Z - 7),
        2.4,
        pick(WOOD, k)
      );
      strut(
        b,
        p(inner, WALK_Z - 34),
        p(one.r + one.half * 0.5, WALK_Z - 8),
        2.2,
        DARK
      );
    }
    // (deux cercles de cordage autour du tronc)
    for (const h of [WALK_Z - 34, WALK_Z + 12]) {
      b.prism(
        here(cx, cy, h - 2),
        here(cx, cy, h + 2),
        one.trunk * 1.07 + 1,
        one.trunk * 1.07 + 1,
        12,
        ROPE
      );
    }
  }
}

/** L'auge du toboggan : un tronc fendu et creusé, son écorce dehors, son bois clair dedans */
function flume(b: LowPolyBuilder) {
  const { line, half } = SLIDE;
  const wide = half + WALK_RIM;
  const ring = (k: number, s: number): Vec[] => {
    const z = line[k][2];
    const low = Math.max(-11, L - 2 - z);
    const spot = (off: number, dz: number) => {
      const [x, y] = beside(line, k, s, off);
      return here(x, y, z + dz);
    };
    const wave = 1.2 * jitter(k, s, 71);
    return [
      spot(wide - 1, 0.4),
      spot(wide + 3.5, 7.5 + wave),
      spot(wide + 6, 7 + wave),
      spot(wide + 3, Math.max(low, -4)),
      spot(wide * 0.55, low),
      spot(0, Math.max(low - 2, L - 2 - z)),
    ];
  };
  const tint = (i: number, k: number) =>
    i < 2
      ? pick(["#d9b078", "#cfa56c"], k)
      : jitter(k, i, 73) > 0.5
        ? pick(MOSS, k)
        : pick(BARK, k + i);
  for (const s of [1, -1]) {
    for (let k = 4; k + 1 < line.length; k++) {
      // (ouverte là où le toboggan quitte l'anneau)
      if (
        [k, k + 1].some((n) => {
          const [x, y] = beside(line, n, s, wide);
          return onOther("toboggan", x, y, line[n][2], WALK_RIM + 6);
        })
      ) {
        continue;
      }
      const [p, q] = [ring(k, s), ring(k + 1, s)];
      // (de plain-pied avec l'herbe au bout : on en sort aussi par les côtés)
      if (line[k + 1][2] < L + 2) {
        continue;
      }
      for (let i = 0; i + 1 < p.length; i++) {
        quad(b, [p[i], q[i], q[i + 1], p[i + 1]], tint(i, k));
      }
    }
  }
}

/** Le tour à huit pans d'une cabane, son toit de bardeaux, son balcon, sa passerelle */
function cabin(b: LowPolyBuilder, one: Cabin, n: number) {
  const { r, look, to, gap, meet, upper } = one;
  const { walls, roof } = LOOKS[look];
  const sides = 9;
  const from = b.vertexCount;
  const tall = CABIN_TALL + 2 * jitter(n, 1, 81);
  // (repère : la porte vers +x ; son plancher en 0)
  b.prism([0, 0, -3], [0, 0, 0], r + PORCH, r + PORCH, 12, WOOD[n % 3]);
  for (let k = 0; k < 6; k++) {
    const a = ((k + 0.5) / 6) * TURN;
    strut(b, onTurn(a, 7, -19), onTurn(a, r + 3, -3), 1.5, DARK);
  }
  const fat = (z: number) => r * (1 - 0.07 * (z / tall));
  for (let k = 0; k < sides; k++) {
    const [a0, a1] = [k - 0.5, k + 0.5].map((i) => (i / sides) * TURN);
    quad(
      b,
      [
        onTurn(a0, fat(0), 0),
        onTurn(a1, fat(0), 0),
        onTurn(a1, fat(tall), tall),
        onTurn(a0, fat(tall), tall),
      ],
      pick(walls, k)
    );
    // (un montant à chaque angle)
    strut(b, onTurn(a0, fat(0), 0), onTurn(a0, fat(tall), tall), 0.9, DARK);
    const m = ((k + 0) / sides) * TURN;
    const flat = Math.cos(Math.PI / sides);
    const face = (off: number, z: number, more: number): Vec => {
      const d = fat(z) * flat + more;
      return [
        Math.cos(m) * d - Math.sin(m) * off,
        Math.sin(m) * d + Math.cos(m) * off,
        z,
      ];
    };
    if (k === 0) {
      // La porte, ronde du haut, son pas de lumière
      quad(
        b,
        [face(-3, 0, 0.4), face(3, 0, 0.4), face(3, 8, 0.4), face(-3, 8, 0.4)],
        DOOR
      );
      b.tri(face(-3, 8, 0.4), face(3, 8, 0.4), face(0, 10.6, 0.4), DOOR, true);
    } else if (k % 2 === 0) {
      // Une fenêtre ronde, allumée
      const c = 7.5 + 1.4 * jitter(k, n, 83);
      const spot = (i: number, s: number, more: number) => {
        const a = (i / 6) * TURN;
        return face(Math.cos(a) * s, c + Math.sin(a) * s, more);
      };
      for (let i = 0; i < 6; i++) {
        b.tri(
          face(0, c, 0.5),
          spot(i, 2.4, 0.5),
          spot(i + 1, 2.4, 0.5),
          WINDOW,
          true,
          true
        );
        quad(
          b,
          [
            spot(i, 2.4, 0.6),
            spot(i + 1, 2.4, 0.6),
            spot(i + 1, 3.3, 0.6),
            spot(i, 3.3, 0.6),
          ],
          DARK
        );
      }
    }
  }
  // Le toit : deux rangs de bardeaux, un peu de travers
  const lean = 1.6 * jitter(n, 2, 85);
  const high = tall + r * (0.62 + 0.12 * jitter(n, 3, 85));
  lathe(
    b,
    [
      [r + 6, tall - 2.5],
      [r * 0.78, tall + (high - tall) * 0.42],
      [r * 0.72, tall + (high - tall) * 0.36],
      [6, high],
    ],
    12,
    (j, k) => (j === 1 ? DARK : pick(roof, k + j)),
    (a, j) => 1 + (j < 3 ? 0.05 * Math.sin(a * 5 + n) : 0) + lean * 0.01
  );
  lathe(
    b,
    [
      [r - 1, tall - 1],
      [r + 6, tall - 2.5],
    ],
    12,
    () => DARK
  );
  // Le garde-corps du balcon, ouvert devant la porte
  const posts = 11;
  for (let k = 1; k < posts; k++) {
    const a = (k / posts) * TURN;
    const [p, q] = [a, a + TURN / posts].map((at) =>
      onTurn(at, r + PORCH - 1, 0)
    );
    strut(b, p, [p[0], p[1], 5], 0.6, DARK);
    if (k < posts - 1) {
      strut(b, [p[0], p[1], 4.8], [q[0], q[1], 4.8], 0.55, WOOD[1]);
    }
  }
  if (upper) {
    // Une échelle jusqu'à la cabane du dessous
    for (const s of [-1.6, 1.6]) {
      strut(b, [r + PORCH, s, 1.5], [r + PORCH + 5, s, -32], 0.45, WOOD[2]);
    }
    for (let k = 0; k < 9; k++) {
      const t = (k + 0.5) / 9;
      const u = r + PORCH + 5 * t;
      strut(b, [u, -1.6, -32 * t], [u, 1.6, -32 * t], 0.35, WOOD[0]);
    }
  } else if (gap > 0) {
    // Sa petite planche jusqu'à la passerelle
    const long = gap + 4;
    b.prism(
      [r + PORCH - 2, 0, -1],
      [r + PORCH + long, 0, meet - one.z - 1.4],
      3.4,
      3.4,
      4,
      WOOD[2]
    );
  }
  b.turn(from, [0, 0, 0], Math.atan2(-to[1], to[0]));
  b.shift(from, one.x - CANOPY.x, CANOPY.y - one.y);
  b.lift(from, one.z);
}

export function cabinsModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [n, one] of CABINS.entries()) {
      cabin(b, one, n);
    }
    carriers(b);
    flume(b);
    arches(b);
  }, 63);
}

/** Les portiques des cloches : deux mâts au-delà des garde-corps, un joug un peu tordu */
export const BELL_UP = 21;
function arches(b: LowPolyBuilder) {
  for (const [n, { x, y, z, way, half }] of BELLS.entries()) {
    const from = b.vertexCount;
    const out = half + WALK_RIM + 2;
    // (repère : la passerelle le long de x)
    for (const s of [1, -1]) {
      strut(
        b,
        [0, s * out, -6],
        [0, s * (out - 1.5), BELL_UP + 5],
        1.7,
        pick(BARK, n),
        1.2
      );
      strut(
        b,
        [0, s * (out - 1), BELL_UP - 5],
        [0, s * (out - 11), BELL_UP + 3],
        1,
        pick(BARK, n + 1)
      );
    }
    strut(
      b,
      [0, -out - 3, BELL_UP + 2.4],
      [0, 0, BELL_UP + 4],
      1.5,
      pick(BARK, n + 2)
    );
    strut(
      b,
      [0, 0, BELL_UP + 4],
      [0, out + 3, BELL_UP + 2.4],
      1.5,
      pick(BARK, n + 2)
    );
    b.turn(from, [0, 0, 0], -way);
    b.shift(from, x - CANOPY.x, CANOPY.y - y);
    b.lift(from, z);
  }
}

/** Une cloche, pendue en (0, 0, 0) : sa corde, sa robe, son battant */
export function bellModel(): BufferGeometry {
  return lowPoly((b) => {
    strut(b, [0, 0, 3.4], [0, 0, 0], 0.5, ROPE);
    lathe(
      b,
      [
        [0.4, 0],
        [2, -0.8],
        [2.6, -3.4],
        [3.2, -5.6],
        [4.4, -7],
      ],
      10,
      (j, k) => pick(BRASS, j + k)
    );
    b.blob([0, 0, -7.2], 1.1, 1.1, "#7a5a24", 0);
  }, 65);
}

// ---- Le Grand Hibou ----

const PLUME = ["#8a5c3a", "#7c5233", "#966744", "#6e4a30"];
const BELLY = ["#e2c796", "#d6b985", "#ead3a8"];
const [LOW, NECK] = [OWL.low - L, OWL.neck - L];

/** Son corps : une maison de bardeaux en plumes, deux ventres clairs, deux ailes, ses serres */
export function owlBody(far = false): BufferGeometry {
  return lowPoly((b) => {
    const rows: [number, number][] = [
      [20, LOW],
      [34, LOW + 7],
      [42, LOW + 24],
      [OWL.r - 1, LOW + 40],
      [40, LOW + 56],
      [34, LOW + 68],
      [28, NECK + 2],
    ];
    const sides = far ? 8 : 20;
    const list = far ? [rows[0], rows[2], rows[4], rows[6]] : rows;
    // (les ventres : au nord et au sud, sous ses deux visages)
    const front = (k: number) =>
      Math.abs(Math.sin(((k + 0.5) / sides) * TURN)) > 0.78;
    const from = b.vertexCount;
    lathe(b, list, sides, (j, k) =>
      front(k) ? pick(BELLY, j + k) : pick(PLUME, j * 3 + k)
    );
    if (!far) {
      // Les plumes : des bardeaux en pointe, rang par rang
      for (let j = 1; j < 6; j++) {
        const count = 20;
        for (let k = 0; k < count; k++) {
          const a = ((k + (j % 2) / 2) / count) * TURN;
          const [r, z] = rows[j];
          const belly = Math.abs(Math.sin(a)) > 0.76;
          const w = TURN / count / 2.3;
          b.tri(
            onTurn(a - w, r + 0.8, z + 5),
            onTurn(a + w, r + 0.8, z + 5),
            onTurn(a, r + 3, z - 5),
            belly ? pick(PLUME, k + 1) : pick(PLUME, k + j * 2 + 1),
            true
          );
        }
      }
      // Les fenêtres dans ses ventres, et sa porte
      for (const s of [1, -1]) {
        for (const [off, z] of [
          [-11, LOW + 30],
          [11, LOW + 30],
          [0, LOW + 47],
        ]) {
          const y = Math.sqrt((OWL.r + 0.6) ** 2 - off * off) + 0.4;
          for (let i = 0; i < 6; i++) {
            const p = (n: number, q: number): Vec => [
              off + Math.cos((n / 6) * TURN) * q,
              s * y,
              z + Math.sin((n / 6) * TURN) * q,
            ];
            b.tri([off, s * y, z], p(i, 4), p(i + 1, 4), WINDOW, true, true);
            quad(b, [p(i, 4), p(i + 1, 4), p(i + 1, 5.2), p(i, 5.2)], DARK);
          }
        }
      }
      // Ses serres sur la dernière couronne de branches
      for (const s of [1, -1]) {
        for (const x of [-12, 12]) {
          for (const d of [-4, 0, 4]) {
            strut(
              b,
              [x + d * 0.5, s * 22, LOW + 4],
              [x + d, s * 33, LOW - 5],
              2.2,
              BRASS[0],
              0.8
            );
          }
        }
      }
    }
    // Ses ailes repliées
    for (const s of [1, -1]) {
      const top: Vec = [s * 36, 0, LOW + 66];
      const wing = (y: number, z: number, x: number): Vec => [s * x, y, z];
      const list2: [Vec, Vec, Vec, Vec][] = [
        [
          top,
          wing(17, LOW + 54, 44),
          wing(13, LOW + 22, 48),
          wing(0, LOW + 40, 53),
        ],
        [
          top,
          wing(0, LOW + 40, 53),
          wing(-13, LOW + 22, 48),
          wing(-17, LOW + 54, 44),
        ],
        [
          wing(0, LOW + 40, 53),
          wing(13, LOW + 22, 48),
          wing(3, LOW - 6, 41),
          wing(0, LOW + 2, 45),
        ],
        [
          wing(0, LOW + 40, 53),
          wing(0, LOW + 2, 45),
          wing(-3, LOW - 6, 41),
          wing(-13, LOW + 22, 48),
        ],
      ];
      for (const [k, one] of list2.entries()) {
        quad(b, one, pick(PLUME, k + 3), pick(PLUME, k + 1));
      }
    }
    b.lift(from, L);
  }, 67);
}

/** Les yeux : leur place dans le repère de la tête (x, vers l'avant, hauteur), leur rayon */
export const EYE = { x: 14.5, out: 33, z: 18, r: 9.5 } as const;

/** Sa tête, posée sur son cou en (0, 0, 0) : deux visages, deux aigrettes */
export function owlHead(far = false): BufferGeometry {
  return lowPoly((b) => {
    lathe(
      b,
      far
        ? [
            [28, 0],
            [36, 16],
            [27, 37],
            [3, 43],
          ]
        : [
            [28, 0],
            [35, 8],
            [36.5, 19],
            [33, 30],
            [22, 38],
            [3, 42],
          ],
      far ? 8 : 16,
      (j, k) => pick(PLUME, j * 3 + k)
    );
    for (const s of [1, -1]) {
      const p = (x: number, z: number, out: number): Vec => [x, s * out, z];
      for (const side of [1, -1]) {
        const [cx, cz] = [side * EYE.x, EYE.z];
        const count = far ? 6 : 12;
        const spot = (i: number, r: number, out: number) => {
          const a = (i / count) * TURN;
          return p(cx + Math.cos(a) * r, cz + Math.sin(a) * r, out);
        };
        for (let i = 0; i < count; i++) {
          // Le disque de plumes claires, l'œil qui luit, sa pupille
          if (!far) {
            quad(
              b,
              [
                spot(i, EYE.r, EYE.out + 1),
                spot(i + 1, EYE.r, EYE.out + 1),
                spot(i + 1, 14.5, EYE.out - 5),
                spot(i, 14.5, EYE.out - 5),
              ],
              pick(BELLY, i)
            );
          }
          b.tri(
            p(cx, cz, EYE.out + 1.5),
            spot(i, EYE.r, EYE.out + 1),
            spot(i + 1, EYE.r, EYE.out + 1),
            "#ffb52e",
            true,
            true
          );
          if (!far) {
            b.tri(
              p(cx, cz, EYE.out + 2.6),
              spot(i, 4.2, EYE.out + 2.2),
              spot(i + 1, 4.2, EYE.out + 2.2),
              "#2a1c14",
              true
            );
          }
        }
        // Un sourcil, l'air d'avoir tout vu
        quad(
          b,
          [
            p(side * 3, 26, EYE.out + 3),
            p(side * 28, 37, EYE.out - 9),
            p(side * 30, 33, EYE.out - 7),
            p(side * 4, 21.5, EYE.out + 3.5),
          ],
          PLUME[3]
        );
      }
      // Son bec
      const beak: Vec = p(0, 5, EYE.out + 9);
      const [u, v, w] = [
        p(-4, 16, EYE.out),
        p(4, 16, EYE.out),
        p(0, 4, EYE.out),
      ];
      b.tri(u, v, beak, BRASS[0], true);
      b.tri(u, w, beak, BRASS[1], true);
      b.tri(v, w, beak, BRASS[1], true);
    }
    for (const s of [1, -1]) {
      b.prism([s * 21, 0, 32], [s * 31, 0, 54], 7, 0.6, far ? 4 : 5, PLUME[0]);
    }
  }, 69);
}

// ---- Le petit monde ----

/** Une lanterne de papier : ronde, ses deux cercles de bois */
function lantern(b: LowPolyBuilder, [x, y, z]: Vec, r: number, tint: number) {
  const from = b.vertexCount;
  const sides = 6;
  const rows = [
    [r * 0.45, r * 1.1],
    [r, r * 0.35],
    [r, -r * 0.35],
    [r * 0.45, -r * 1.1],
  ] as const;
  for (let j = 0; j < 3; j++) {
    for (let k = 0; k < sides; k++) {
      const p = (row: number, i: number) =>
        onTurn((i / sides) * TURN, rows[row][0], rows[row][1]);
      const color = PAPERS[tint % PAPERS.length];
      b.tri(p(j, k), p(j, k + 1), p(j + 1, k + 1), color, true, true);
      b.tri(p(j, k), p(j + 1, k + 1), p(j + 1, k), color, true, true);
    }
  }
  b.box([0, 0, r * 1.05], r, r, 0.6, 0, DARK);
  b.box([0, 0, -r * 1.05 - 0.6], r, r, 0.6, 0, DARK);
  b.shift(from, x, y);
  b.lift(from, z);
}

/** Un hibou perché, un écureuil (à la taille de ceux de l'île) : face à +x */
function owlet(b: LowPolyBuilder, spot: Vec, turn: number, n: number) {
  const from = b.vertexCount;
  b.blob([0, 0, 1.5], 1.05, 1.6, pick(PLUME, n), 0.05);
  b.blob([0.1, 0, 3.3], 0.95, 0.85, pick(PLUME, n + 1), 0.05);
  for (const s of [1, -1]) {
    b.box([0.95, s * 0.42, 3.1], 0.25, 0.5, 0.5, 0, "#ffd24a");
    b.prism([0, s * 0.5, 3.8], [0, s * 0.75, 4.7], 0.3, 0.05, 4, PLUME[3]);
  }
  b.turn(from, [0, 0, 0], turn);
  b.shift(from, spot[0], spot[1]);
  b.lift(from, spot[2]);
}
function squirrel(b: LowPolyBuilder, spot: Vec, turn: number) {
  const from = b.vertexCount;
  const RED = ["#b5622e", "#a35526"];
  b.blob([0, 0, 0.8], 0.75, 0.8, RED[0], 0.05);
  b.blob([0.7, 0, 1.7], 0.5, 0.5, RED[0], 0.05);
  b.blob([-0.9, 0, 1.5], 0.55, 1.3, RED[1], 0.1);
  b.blob([-1.1, 0, 2.7], 0.6, 0.6, RED[1], 0.1);
  for (const s of [1, -1]) {
    b.prism([0.6, s * 0.25, 2.1], [0.55, s * 0.3, 2.6], 0.15, 0.03, 3, RED[1]);
  }
  b.turn(from, [0, 0, 0], turn);
  b.shift(from, spot[0], spot[1]);
  b.lift(from, spot[2]);
}

/** Une main courante : son dessus au-dessus du plancher (hub-decks.ts RAIL_HEIGHT) */
const HAND_RAIL = 8;

export function smallModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const { x, y, z, tint } of POSTS) {
      const p = here(x, y, z);
      strut(b, [p[0], p[1], z - 20], [p[0], p[1], z + 2.6], 0.7, DARK, 0.5);
      lantern(b, [p[0], p[1], z], 1.8, tint);
    }
    for (const one of GARLANDS) {
      const cuts = 8;
      for (let k = 0; k < cuts; k++) {
        const [p, q] = [k, k + 1].map((i) => here(...onGarland(one, i / cuts)));
        b.prism(p, q, 0.45, 0.45, 3, ROPE);
      }
    }
    for (const { x, y, z, tint } of HUNG) {
      const p = here(x, y, z);
      strut(b, [p[0], p[1], z + 7], [p[0], p[1], z + 3], 0.25, ROPE);
      lantern(b, p, 3.4, tint);
    }
    for (const { x, y, z, turn, size, look } of VILLAGERS) {
      const from = b.vertexCount;
      villagerModel(b, look);
      b.resize(from, size);
      b.turn(from, [0, 0, 0], turn);
      b.shift(from, x - CANOPY.x, CANOPY.y - y);
      b.lift(from, z);
    }
    // Des hiboux et des écureuils sur les mains courantes, tournés vers la voie
    for (const [n, [id, share, s]] of (
      [
        ["spirale", 0.62, 1],
        ["nord", 0.3, -1],
        ["nord", 0.68, 1],
        ["hibou", 0.06, 1],
        ["guet", 0.93, -1],
        ["spirale", 0.95, -1],
        ["retour", 0.42, 1],
        ["hibou", 0.55, -1],
      ] as const
    ).entries()) {
      const { line, half } = walkOf(id);
      const k = Math.round((line.length - 1) * share);
      const [x, y] = beside(line, k, s, half + WALK_RIM / 2);
      const [mx, my] = line[k];
      const spot = here(x, y, line[k][2] + HAND_RAIL);
      const face = Math.atan2(-(my - y), mx - x) + 0.5 * jitter(n, 1, 91);
      if (n % 2 === 0) {
        owlet(b, spot, face, n);
      } else {
        squirrel(b, spot, face);
      }
    }
    // Au pied de la spirale : la cloche d'accueil du sonneur, ses paniers de noisettes
    const [bx, by] = [-128, 178];
    b.box([bx, -by, L], 9, 7, 5, 0.3, WOOD[0]);
    for (const [k, [dx, dy]] of [
      [-10, 3],
      [-13, -5],
      [9, -6],
    ].entries()) {
      b.prism(
        [bx + dx, -by + dy, L],
        [bx + dx, -by + dy, L + 3.6],
        2.2,
        2.9,
        8,
        ROPE,
        pick(["#8a5a2c", "#9c6a36"], k)
      );
    }
    // Un seau qui monte à chaque corde, sous les cabanes
    for (const [n, one] of CABINS.entries()) {
      if (one.upper || n % 2 === 1) {
        continue;
      }
      const a = Math.atan2(-one.to[1], one.to[0]) + 2.3;
      const [cx, cy] = [one.x - CANOPY.x, CANOPY.y - one.y];
      const [ux, uy] = [
        cx + Math.cos(a) * (one.r + PORCH + 2),
        cy + Math.sin(a) * (one.r + PORCH + 2),
      ];
      const low = L + 12 + 5 * n;
      strut(b, [ux, uy, low + 3], [ux, uy, one.z + 4], 0.3, ROPE);
      strut(
        b,
        [cx + Math.cos(a) * one.r, cy + Math.sin(a) * one.r, one.z + 4],
        [ux, uy, one.z + 4],
        0.6,
        DARK
      );
      b.prism([ux, uy, low], [ux, uy, low + 3.4], 1.5, 2, 7, WOOD[n % 3]);
    }
  }, 71);
}

/** De loin : les arbres géants et le corps du hibou (sa tête à part : canopy-view.ts) */
export const farModels = (): BufferGeometry[] => [
  giantsModel(true),
  owlBody(true),
];

/** Une cabane est-elle au-dessus d'une voie ? (l'essai le demande : canopy.spec.ts) */
export const overWay = ({ x, y, r }: Cabin): number =>
  Math.min(
    ...[
      "spirale",
      "hibou",
      "nord",
      "guet",
      "sud",
      "corde",
      "retour",
      "toboggan",
    ].map((id) => {
      const { line, half } = walkOf(id);
      return nearest(line, x, y).away - half - WALK_RIM - r - PORCH;
    })
  );
