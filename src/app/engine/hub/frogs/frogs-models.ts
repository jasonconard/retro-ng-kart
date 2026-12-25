import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { beside } from "../canopy/canopy-layout";
import { lathe } from "../canopy/canopy-models";
import { lowPoly, pick, quad } from "../progression/climb-models";
import { USHER } from "./frogs-folk";
import {
  BENCHES,
  BOATS,
  BRIDGE,
  CASE,
  GROUND,
  KIOSK,
  LAMPS,
  LEVEL,
  MAESTRO,
  PIT,
  PLAYERS,
  WATER,
  WILLOWS,
  XYLOPHONE,
} from "./frogs-layout";

/**
 * Le Grand Orchestre des Grenouilles, modelé : le chef sur sa souche (son bras à baguette à
 * part : il bat la mesure), les quatre musiciens et leurs instruments, un tambour-nénuphar et
 * sa fleur, le xylophone, la passerelle, le kiosque, les saules, les barques. Repère : PIT, x
 * vers l'est, y vers le nord, z au-dessus de la mer. `far` : de loin.
 */

const TURN = Math.PI * 2;
const SKINS = [
  ["#6fb544", "#63a73c", "#7bc04e"],
  ["#4f9d5a", "#458f50", "#5bab66"],
  ["#8fae3a", "#83a132", "#9bbb46"],
  ["#3f9c86", "#378d79", "#4aab94"],
  ["#b5903c", "#a88433", "#c29c47"],
];
const BELLY = ["#e9e3a8", "#e1da9b", "#f0ebb8"];
const COAT = ["#2b2d3f", "#262838", "#323548"];
const SHIRT = ["#f6f1e4", "#ebe5d5"];
const RED = ["#d2433a", "#c23a32", "#dd5047"];
const GOLD = ["#eebc42", "#dca836", "#f6cc5c"];
const WOOD = ["#8a6238", "#7b5530", "#997044"];
const BARK = ["#5d4a34", "#52412d", "#69553d"];
const CUT = ["#d8b47c", "#cda770"];
const VARNISH = ["#b4622a", "#a55723", "#c26d33"];
const PAD = ["#4f9a48", "#458c40", "#5aa753"];
const PADS = ["#5da551", "#6fb35c", "#4b9147"];
const CREAM = ["#f7efda", "#ece2c8"];
const PINK = ["#f59ac0", "#ffc4dc", "#ee7fae"];
const WILLOW = ["#7fa646", "#6d9540", "#92b655", "#5f8739"];
const LAMP_TINTS = ["#ffb34d", "#ff7f5c", "#ffd86b", "#8fe0a0"];
const DARK = "#1d1f26";
const ROOT = LEVEL - 5;

const local = (x: number, y: number, z: number): Vec => [
  x - PIT.x,
  PIT.y - y,
  z,
];

/** Ce qui vient d'être modelé autour de (0, 0, 0), posé là (carte), tourné, mis à sa taille */
function place(
  b: LowPolyBuilder,
  from: number,
  [x, y, z]: readonly [number, number, number],
  turn: number,
  size = 1
) {
  b.resize(from, size);
  b.turn(from, [0, 0, 0], turn);
  b.shift(from, x - PIT.x, PIT.y - y);
  b.lift(from, z);
}

// ---- Une grenouille, assise bien droite, qui regarde vers +x ----

/** Devant (vers +x) à cet angle ? */
const front = (k: number, sides: number, wide: number) =>
  Math.cos(((k + 0.5) / sides) * TURN) > wide;

interface Frog {
  tint: number;
  /** Un habit : la veste du chef, le gilet des musiciens */
  coat?: "frac" | "gilet";
  far?: boolean;
  sides?: number;
  /** Où sont ses mains, s'il en montre */
  hands?: readonly Vec[];
}

/** ~58 de haut */
function frog(b: LowPolyBuilder, { tint, coat, far, sides, hands }: Frog) {
  const skin = SKINS[tint % SKINS.length];
  const round = sides ?? (far ? 6 : 16);
  const wide = (a: number) => 1 + 0.16 * Math.abs(Math.sin(a));
  lathe(
    b,
    [
      [9, 0],
      [17, 3],
      [19.5, 11],
      [17.5, 21],
      [13.5, 30],
      [11, 35],
    ],
    round,
    (j, k) =>
      coat === "frac"
        ? front(k, round, 0.86)
          ? pick(SHIRT, j)
          : pick(COAT, j + k)
        : front(k, round, 0.55)
          ? coat === "gilet" && j < 4
            ? pick(RED, j + k)
            : pick(BELLY, j + k)
          : pick(skin, j * 3 + k),
    wide
  );
  // La tête, large ; la bouche fait presque le tour
  const face = (a: number) => 1 + 0.26 * Math.abs(Math.sin(a));
  lathe(
    b,
    [
      [9, 33],
      [15, 36.5],
      [17.2, 41],
      [16.6, 42],
      [17, 43],
      [14.8, 48],
      [9, 51.5],
      [0.1, 52.6],
    ],
    round,
    (j, k) =>
      j < 2
        ? pick(front(k, round, -0.2) ? BELLY : skin, j + k)
        : j === 2 || j === 3
          ? front(k, round, 0.05)
            ? "#4a3428"
            : pick(skin, k)
          : pick(skin, j + k),
    face
  );
  for (const s of [1, -1]) {
    // Les yeux, posés dessus
    b.blob([7, s * 10.5, 51], 6.2, 6.4, skin[1], 0.03);
    if (!far) {
      b.blob([10, s * 11.2, 52], 4.7, 4.9, SHIRT[0], 0.02);
    }
    b.blob([far ? 12 : 13.6, s * 11.6, 52.2], far ? 3 : 2, 2.9, DARK, 0.02);
    // Les cuisses repliées, les pieds palmés
    b.blob([3, s * 19, 7.5], 10.5, 9, skin[k3(s)], 0.05);
    if (!far) {
      b.prism([7, s * 22, 2], [19, s * 21, 1.6], 3.2, 2.2, 5, skin[1]);
      for (const t of [-0.5, 0, 0.5]) {
        const tip: Vec = [27, s * 21 + t * 13, 0.7];
        b.tri([17, s * 21 - 2, 1.6], [17, s * 21 + 2, 1.6], tip, skin[0], true);
        b.blob(tip, 1.5, 1, skin[2], 0.05);
      }
    }
  }
  for (const [n, hand] of (far && !coat ? [] : (hands ?? [])).entries()) {
    const s = n ? -1 : 1;
    arm(b, [3, s * 15, 29], hand, coat === "frac" ? COAT : skin, skin, far);
  }
}
const k3 = (s: number) => (s > 0 ? 2 : 0);

/** Un bras : l'épaule, le coude un peu bas, la main à trois doigts */
function arm(
  b: LowPolyBuilder,
  from: Vec,
  to: Vec,
  sleeve: readonly string[],
  skin: readonly string[],
  far = false
) {
  const s = Math.sign(from[1]) || 1;
  const elbow: Vec = [
    (from[0] + to[0]) / 2,
    (from[1] + to[1]) / 2 + s * 5,
    (from[2] + to[2]) / 2 - 5,
  ];
  b.blob(from, 4.6, 4.8, sleeve[0], 0.04);
  b.prism(from, elbow, 3.6, 3, 6, sleeve[1]);
  b.blob(elbow, 3.2, 3.2, sleeve[2 % sleeve.length], 0.04);
  b.prism(elbow, to, 2.8, 2.3, 6, sleeve[0]);
  b.blob(to, 3.2, 3, skin[2], 0.06);
  if (far) {
    return;
  }
  for (const t of [-1, 0, 1]) {
    b.blob(
      [to[0] + 2.4, to[1] + t * 2.4, to[2] + 0.6],
      1.3,
      1.3,
      skin[0],
      0.04
    );
  }
}

// ---- Le chef ----

/** Sa taille ; le dessus de sa souche ; son épaule droite, d'où part la baguette */
const CHIEF = 1.9;
export const STUMP = LEVEL + 15;
export const SHOULDER = {
  x: MAESTRO.x + 15 * CHIEF,
  y: MAESTRO.y - 3 * CHIEF,
  z: STUMP + 29 * CHIEF,
} as const;
/** Le bout de la baguette, depuis l'épaule (vers le nord, vers le haut) */
const ARM = 1.27;
const STICK: Vec = [18, 40, 50];
export const BATON: Vec = [STICK[0] * ARM, STICK[1] * ARM, STICK[2] * ARM];

function maestroModel(far: boolean): BufferGeometry {
  return lowPoly((b) => {
    // La souche, ses racines dans l'eau, son dessus scié
    lathe(
      b,
      [
        [50, ROOT - 4],
        [43, WATER + 2],
        [38, WATER + 8],
        [39, STUMP],
        [0.1, STUMP],
      ],
      far ? 8 : 18,
      (j, k) => (j === 3 ? pick(CUT, k) : pick(BARK, j + k)),
      (a, j) => (j < 2 ? 1 + 0.12 * Math.sin(a * 5) : 1)
    );
    if (!far) {
      for (const [r, tint] of [
        [33, CUT[1]],
        [24, "#c29a62"],
      ] as const) {
        for (let k = 0; k < 18; k++) {
          const p = (n: number, q: number): Vec => {
            const a = (n / 18) * TURN;
            return [Math.cos(a) * q, Math.sin(a) * q, STUMP + 0.2];
          };
          quad(
            b,
            [
              p(k, r),
              p(k + 1, r),
              p(k + 1, r - 1.6),
              p(k, r - 1.6),
            ].reverse() as [Vec, Vec, Vec, Vec],
            tint
          );
        }
      }
    }
    b.shift(0, MAESTRO.x - PIT.x, PIT.y - MAESTRO.y);
    const from = b.vertexCount;
    // (le bras gauche levé, paume ouverte : « plus doucement »)
    frog(b, { tint: 0, coat: "frac", far, hands: [[20, 28, 36]] });
    // Le nœud papillon, les boutons, la mèche rebelle
    for (const s of [1, -1]) {
      b.tri(
        [15.5, 0, 33],
        [15.5, s * 7, 36.4],
        [15.5, s * 7, 29.8],
        RED[0],
        true
      );
    }
    b.blob([15.8, 0, 33], 1.7, 1.9, RED[2], 0.04);
    for (const [k, [x, y, z]] of (
      [
        [-1, -4, 57],
        [-3, 1, 60],
        [-5, 5, 56.5],
      ] as Vec[]
    ).entries()) {
      b.prism([0, y * 0.5, 51], [x * 2.4, y, z], 2.6, 0.3, 5, pick(CREAM, k));
    }
    // Les queues-de-pie
    for (const s of [1, -1]) {
      b.tri(
        [-16, s * 3, 18],
        [-15, s * 12, 18],
        [-31, s * 8, 1],
        COAT[1],
        true
      );
    }
    place(b, from, [MAESTRO.x, MAESTRO.y, STUMP], Math.PI / 2, CHIEF);
    // Le pupitre, devant lui, et sa partition grande ouverte
    const desk = b.vertexCount;
    b.prism([0, 0, ROOT - LEVEL], [0, 0, 30], 1.5, 1.1, 6, GOLD[1]);
    for (const s of [1, -1]) {
      const page = (u: number, v: number): Vec => [
        -5 + v * 9,
        s * u * 17,
        29 + v * 11 - u * 2.5 + 4 * u * u,
      ];
      quad(b, [page(0, 0), page(1, 0), page(1, 1), page(0, 1)], SHIRT[0]);
      quad(b, [page(0, 1), page(1, 1), page(1, 0), page(0, 0)], SHIRT[1]);
      for (let n = 1; n < 5 && !far; n++) {
        const line = (u: number, d: number): Vec => {
          const p = page(u, n / 5 + d);
          return [p[0] - 0.25, p[1], p[2] + 0.35];
        };
        b.tri(line(0.12, 0), line(0.9, 0), line(0.9, 0.05), DARK, true);
      }
    }
    place(b, desk, [MAESTRO.x, MAESTRO.y - 70, LEVEL], Math.PI / 2, 0.95);
  }, 401);
}

/** Son bras droit et sa baguette, autour de l'épaule (0, 0, 0) */
export const batonModel = (): BufferGeometry =>
  lowPoly((b) => {
    const skin = SKINS[0];
    const hand: Vec = [12, 22, 14];
    const elbow: Vec = [14, 6, -8];
    b.blob([0, 0, 0], 7, 7.2, COAT[0], 0.04);
    b.prism([0, 0, 0], elbow, 5.4, 4.6, 7, COAT[1]);
    b.blob(elbow, 4.8, 4.8, COAT[2], 0.04);
    b.prism(elbow, hand, 4.4, 3.6, 7, COAT[0]);
    b.prism([12, 20, 11.5], hand, 4, 4, 7, SHIRT[0]);
    b.blob(hand, 4.8, 4.6, skin[2], 0.06);
    for (const t of [-1, 0, 1]) {
      b.blob([12 + t * 3, 25, 15.5], 1.9, 1.9, skin[0], 0.04);
    }
    b.blob([11.5, 20, 11], 2.3, 2.3, "#b4622a", 0.03);
    b.prism([11.5, 20, 11], STICK, 1.3, 0.7, 6, SHIRT[0]);
    b.blob(STICK, 1.5, 1.5, "#fff3b0", 0.02, true);
    b.resize(0, ARM);
  }, 407);

// ---- Les musiciens, autour de (0, 0, 0), vers +x ----

type Playing = (b: LowPolyBuilder, far: boolean) => void;
const tube = (
  b: LowPolyBuilder,
  points: readonly Vec[],
  r: readonly number[],
  tints: readonly string[],
  sides = 8
) => {
  for (let k = 0; k + 1 < points.length; k++) {
    b.prism(points[k], points[k + 1], r[k], r[k + 1], sides, pick(tints, k));
  }
};

const PLAYING: Record<string, Playing> = {
  tuba: (b, far) => {
    frog(b, {
      tint: 1,
      coat: "gilet",
      far,
      hands: [
        [25, 11, 24],
        [25, -11, 18],
      ],
    });
    const c: Vec = [24, -1, 21];
    const ring = Array.from({ length: far ? 6 : 13 }, (_, k): Vec => {
      const a = (k / (far ? 5 : 12)) * TURN;
      return [c[0], c[1] + Math.cos(a) * 10, c[2] + Math.sin(a) * 13];
    });
    tube(
      b,
      ring,
      ring.map(() => 3.2),
      GOLD,
      far ? 5 : 8
    );
    tube(
      b,
      [
        [24, 9, 21],
        [24, 8, 33],
        [18, 1, 41],
      ],
      [2.2, 1.8, 1.4],
      GOLD,
      6
    );
    tube(
      b,
      [
        [24, -9, 14],
        [23.5, -17, 17],
        [23, -23, 25],
      ],
      [3.2, 3.4, 3.6],
      GOLD,
      7
    );
    // (le pavillon, grand ouvert vers le ciel, à côté de la tête)
    const bell = b.vertexCount;
    lathe(
      b,
      [
        [3.4, 0],
        [4.4, 14],
        [7, 26],
        [11.5, 34],
        [17, 39],
        [16, 39],
        [5, 26],
        [0.1, 24],
      ],
      far ? 8 : 16,
      (j, k) => (j > 4 ? "#7a5618" : pick(GOLD, j + k))
    );
    b.tilt(bell, 0.1);
    b.shift(bell, 23, -23);
    b.lift(bell, 24);
  },
  basse: (b, far) => {
    frog(b, {
      tint: 3,
      far,
      hands: [
        [23, 10, 58],
        [30, -15, 27],
      ],
    });
    const x = 25;
    const half = [
      [0, 3],
      [8, 3.5],
      [14, 7],
      [15.5, 13],
      [13, 20],
      [8.5, 25],
      [8.5, 29],
      [12, 34],
      [12.5, 40],
      [9, 46],
      [2.5, 50],
    ];
    const edge = [...half, ...[...half].reverse().map(([y, z]) => [-y, z])];
    for (let k = 0; k < edge.length; k++) {
      const [[y0, z0], [y1, z1]] = [edge[k], edge[(k + 1) % edge.length]];
      const c: Vec = [x + 4.6, 0, 27];
      b.tri(c, [x + 4, y0, z0], [x + 4, y1, z1], pick(VARNISH, k >> 1), true);
      quad(
        b,
        [
          [x - 4, y0, z0],
          [x - 4, y1, z1],
          [x + 4, y1, z1],
          [x + 4, y0, z0],
        ],
        "#7b3d1a"
      );
      quad(
        b,
        [
          [x + 4, y0, z0],
          [x + 4, y1, z1],
          [x - 4, y1, z1],
          [x - 4, y0, z0],
        ],
        "#7b3d1a"
      );
    }
    b.prism([x + 4, 0, 34], [x + 1, 0, 80], 2.4, 1.8, 6, DARK);
    b.prism([x, 0, 80], [x - 2, 0, 88], 2.6, 1.4, 6, VARNISH[1]);
    b.blob([x - 1, 0, 89], 3.4, 3, VARNISH[2], 0.05);
    b.box([x + 6, 0, 18], 1.6, 9, 4.5, 0, CREAM[1]);
    if (!far) {
      for (const s of [-1.6, -0.5, 0.6, 1.7]) {
        b.prism([x + 7, s * 1.5, 9], [x + 3, s, 80], 0.26, 0.26, 3, CREAM[0]);
      }
      for (const s of [1, -1]) {
        b.box([x + 5.2, s * 6.5, 21], 0.5, 1.1, 8, 0, DARK);
        b.prism(
          [x - 1, s * 4.5, 82],
          [x - 1, s * 1.5, 82],
          1.1,
          0.6,
          5,
          GOLD[0]
        );
      }
    }
    b.prism([31, -24, 25], [36, 24, 30], 0.7, 0.7, 5, WOOD[0]);
    b.prism([32.5, -24, 23.6], [37.5, 24, 28.6], 0.3, 0.3, 4, CREAM[0]);
  },
  tambour: (b, far) => {
    frog(b, {
      tint: 2,
      coat: "gilet",
      far,
      hands: [
        [22, 22, 42],
        [24, -22, 34],
      ],
    });
    const sides = far ? 7 : 20;
    b.prism([18, 0, 19], [33, 0, 19], 18, 18, sides, RED[0], CREAM[0]);
    b.prism([33, 0, 19], [33.6, 0, 19], 15.8, 15.6, sides, CREAM[1], CREAM[0]);
    for (const x of [18, 32]) {
      b.prism(
        [x, 0, 19],
        [x + 1.6, 0, 19],
        18.9,
        18.9,
        sides,
        GOLD[0],
        CREAM[1]
      );
    }
    b.blob([34, 0, 19], 4.4, 4.4, GOLD[2], 0.02);
    for (let k = 0; k < 12 && !far; k++) {
      const [a, c] = [(k / 12) * TURN, ((k + 0.5) / 12) * TURN];
      b.prism(
        [19.5, Math.cos(a) * 18.4, 19 + Math.sin(a) * 18.4],
        [32, Math.cos(c) * 18.4, 19 + Math.sin(c) * 18.4],
        0.45,
        0.45,
        4,
        CREAM[0]
      );
    }
    for (const [s, z] of [
      [1, 42],
      [-1, 34],
    ]) {
      const hand: Vec = [23, s * 22, z + 1];
      const tip: Vec = [32, s * 13, z + 9];
      b.prism(hand, tip, 0.9, 0.8, 5, WOOD[2]);
      b.blob(tip, 3.6, 3.6, CREAM[0], 0.04);
    }
  },
  flute: (b, far) => {
    frog(b, {
      tint: 4,
      far,
      hands: [
        [22, 13, 39],
        [22, 27, 39],
      ],
    });
    const silver = ["#cfd6df", "#b9c2cd", "#e2e8ee"];
    b.prism([19, -7, 41], [21, 43, 42], 1.8, 1.8, 7, silver[0], silver[2]);
    for (let k = 0; k < 7 && !far; k++) {
      b.blob(
        [20 + k * 0.1, 8 + k * 4.6, 43.4],
        1.5,
        0.9,
        pick(silver, k + 1),
        0.02
      );
    }
    // (un béret, forcément)
    b.prism([-2, 2, 50], [-3, 3, 54], 11, 9.5, 12, RED[1], RED[0]);
    b.prism([-3, 3, 54], [-3, 3, 57], 0.8, 0.5, 4, RED[1]);
  },
};

/** Un musicien, seul, autour de ses pieds : la vue le pose et le fait balancer */
export const playerModel = (what: string, far = false): BufferGeometry =>
  lowPoly((b) => PLAYING[what](b, far), 411);
/** Vers où il regarde : le chef (rad, monde : 0 vers l'est, + vers le nord) */
export const facing = ({ x, y }: { x: number; y: number }) =>
  Math.atan2(y - MAESTRO.y, MAESTRO.x - x);

// ---- Les tambours-nénuphars ----

/** Un tambour, autour de (0, 0, 0) : au ras de l'eau */
export const drumModel = (): BufferGeometry =>
  lowPoly((b) => {
    // La feuille, son entaille
    const n = 20;
    const rim = (k: number, r: number, z: number): Vec => {
      const a = ((k + 0.5) / n) * (TURN - 0.5) + 0.25;
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    };
    for (let k = 0; k < n - 1; k++) {
      b.tri(
        [0, 0, 0.3],
        rim(k, 22, 0.5),
        rim(k + 1, 22, 0.5),
        pick(PAD, k),
        true
      );
      quad(
        b,
        [
          rim(k, 22, 0.5),
          rim(k + 1, 22, 0.5),
          rim(k + 1, 23.4, 2),
          rim(k, 23.4, 2),
        ],
        PADS[1]
      );
      quad(
        b,
        [
          rim(k, 23.4, 2),
          rim(k + 1, 23.4, 2),
          rim(k + 1, 22, 0.5),
          rim(k, 22, 0.5),
        ],
        PAD[1]
      );
    }
    lathe(
      b,
      [
        [15, -4],
        [16, 1.8],
        [16.9, 2],
        [16.9, 3.2],
        [15.2, 3.4],
        [5, 3.7],
        [0.1, 3.7],
      ],
      24,
      (j, k) =>
        j < 1
          ? pick(RED, k)
          : j < 4
            ? pick(GOLD, k)
            : j === 4
              ? pick(CREAM, k)
              : RED[0]
    );
  }, 421);

/** La fleur qui s'ouvre autour d'un tambour touché */
export const flowerModel = (): BufferGeometry =>
  lowPoly((b) => {
    for (const [count, r0, r1, z, wide] of [
      [12, 17, 27, 7, 0.24],
      [12, 17, 23, 10.5, 0.2],
    ]) {
      for (let k = 0; k < count; k++) {
        const a = ((k + (z > 8 ? 0.5 : 0)) / count) * TURN;
        const p = (t: number, r: number, h: number): Vec => [
          Math.cos(a + t) * r,
          Math.sin(a + t) * r,
          h,
        ];
        const tip = p(0, r1, z);
        const mid = p(0, (r0 + r1) / 2, z * 0.42);
        b.tri(p(-wide, r0 + 2, 1.4), mid, tip, pick(PINK, k), true, true);
        b.tri(mid, p(wide, r0 + 2, 1.4), tip, pick(PINK, k + 1), true, true);
      }
    }
  }, 431);

// ---- Le xylophone, la passerelle ----

/** Les lames raccourcissent : la demi-longueur de la k-ième */
export const barHalf = (k: number) =>
  XYLOPHONE.half + 9 - (k / XYLOPHONE.line.length) * 7;
const TONES = ["#c8803e", "#b87234", "#d58f4a", "#a9652c"];

function xylophoneModel(far: boolean): BufferGeometry {
  return lowPoly((b) => {
    const { line, half } = XYLOPHONE;
    const spot = (k: number, s: number, off: number, up: number): Vec => {
      const [x, y] = beside(line, k, s, off);
      return local(x, y, line[k][2] + up);
    };
    const step = far ? 4 : 1;
    for (let k = 0; k < line.length; k += step) {
      const long = barHalf(k);
      const [p, q] = [spot(k, 1, long, -2.7), spot(k, -1, long, -2.7)];
      b.prism(
        p,
        q,
        far ? 6 : 3,
        far ? 6 : 3,
        far ? 4 : 7,
        pick(TONES, k),
        CUT[0]
      );
      if (!far && k % 2 === 0) {
        // (un clou doré à chaque bout)
        for (const s of [1, -1]) {
          b.blob(spot(k, s, long - 4, 0.3), 1, 0.7, GOLD[0], 0.02);
        }
      }
    }
    // Les deux longerons, et leurs pieds dans la vase
    for (const s of [1, -1]) {
      for (let k = 0; k + step < line.length; k += step) {
        b.prism(
          spot(k, s, half - 4, -4.6),
          spot(k + step, s, half - 4, -4.6),
          1.6,
          1.6,
          4,
          pick(WOOD, k)
        );
        if (!far && k % 5 === 2) {
          const top = spot(k, s, half - 4, -4);
          b.prism([top[0], top[1], ROOT], top, 1.9, 1.7, 6, BARK[k % 3]);
        }
      }
    }
    if (far) {
      return;
    }
    // Ses deux grandes mailloches, croisées à l'entrée
    const [x, y] = GROUND.xylophone.way[0];
    for (const s of [1, -1]) {
      const foot: Vec = [x + s * 30, -y + 4, ROOT];
      const top: Vec = [x + s * 24, -y + 6, LEVEL + 42];
      b.prism(foot, top, 1.4, 1.4, 6, WOOD[2]);
      b.blob([top[0], top[1], top[2] + 5], 7, 7, pick(RED, s + 1), 0.05);
    }
  }, 441);
}

/** Une lame qui sonne : posée par la vue sur celle que le kart touche */
export const toneModel = (): BufferGeometry =>
  lowPoly((b) => {
    b.prism([0, -20, 0], [0, 20, 0], 3.3, 3.3, 8, "#ffd982", "#ffeeb8");
    for (const s of [1, -1]) {
      b.blob([0, s * 20, 0], 2.6, 2.6, "#fff0b8", 0.03, true);
    }
  }, 443);

const bridgeModel = (): BufferGeometry =>
  lowPoly((b) => {
    const { line, half } = BRIDGE;
    for (let k = 0; k + 1 < line.length; k++) {
      for (const t of [0.25, 0.75]) {
        const at = (n: number) =>
          line[k][n] + (line[k + 1][n] - line[k][n]) * t;
        const c = local(at(0), at(1), at(2) - 1.4);
        const long = half + 2 + ((k * 7 + t * 8) % 3) * 0.8;
        b.box(c, long * 2, 4, 1.4, 0, pick(WOOD, k * 2 + t * 4));
      }
      for (const s of [1, -1]) {
        const [p, q] = [k, k + 1].map((n) => {
          const [x, y] = beside(line, n, s, half - 3);
          return local(x, y, line[n][2] - 2.6);
        });
        b.prism(p, q, 1.3, 1.3, 5, BARK[1]);
        if (k % 4 === 1) {
          // (les pieux dépassent, une corde de l'un à l'autre)
          const [x, y] = beside(line, k, s, half + 4);
          const top = local(x, y, line[k][2] + 8);
          b.prism([top[0], top[1], ROOT - 3], top, 1.5, 1.2, 6, BARK[2]);
          b.blob([top[0], top[1], top[2]], 1.7, 1, CUT[0], 0.05);
        }
      }
    }
  }, 451);

// ---- Le kiosque ----

/** Les lampions : ceux du kiosque, ceux des guirlandes entre les mâts du nord */
export const LANTERNS: readonly Vec[] = (() => {
  const out: Vec[] = [];
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * TURN;
    out.push([
      KIOSK.x + Math.cos(a) * 37,
      KIOSK.y + Math.sin(a) * 37,
      LEVEL + 33,
    ]);
  }
  for (const [a, c] of [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
  ]) {
    const [p, q] = [LAMPS[a], LAMPS[c]];
    for (let k = 1; k < 7; k++) {
      const t = k / 7;
      out.push([
        p.x + (q.x - p.x) * t,
        p.y + (q.y - p.y) * t,
        LEVEL + 36 - 34 * t * (1 - t),
      ]);
    }
  }
  return out;
})();

function lantern(b: LowPolyBuilder, [x, y, z]: Vec, k: number) {
  const c = local(x, y, z - 3);
  b.blob(c, 2.4, 2.8, pick(LAMP_TINTS, k), 0.02, true);
  b.prism([c[0], c[1], z - 0.6], [c[0], c[1], z + 0.4], 1, 0.6, 5, DARK);
}

function kioskModel(far: boolean): BufferGeometry {
  return lowPoly((b) => {
    const sides = 8;
    const at = local(KIOSK.x, KIOSK.y, 0);
    lathe(
      b,
      [
        [36, ROOT],
        [35, LEVEL + 4],
        [36.5, LEVEL + 4],
        [36.5, LEVEL + 6],
        [0.1, LEVEL + 6],
      ],
      sides,
      (j, k) =>
        j === 3 ? pick(WOOD, k) : j ? CREAM[0] : pick(["#7f9b8d", "#738f81"], k)
    );
    // Le toit rayé, ses bords relevés, sa boule dorée
    lathe(
      b,
      [
        [40, LEVEL + 38],
        [31, LEVEL + 45],
        [17, LEVEL + 55],
        [8, LEVEL + 66],
        [0.1, LEVEL + 72],
      ],
      far ? sides : 16,
      (j, k) => (k % 2 ? CREAM[j % 2] : pick(["#3e8f78", "#37836d"], j))
    );
    lathe(
      b,
      [
        [0.1, LEVEL + 41],
        [40, LEVEL + 38],
      ],
      far ? sides : 16,
      () => "#6d5a45"
    );
    b.blob([0, 0, LEVEL + 74], 3.4, 4.4, GOLD[2], 0.02, true);
    for (let k = 0; k < sides; k++) {
      const [p, q] = [k, k + 1].map((n): Vec => {
        const a = (n / sides) * TURN;
        return [Math.cos(a) * 33, Math.sin(a) * 33, LEVEL + 6];
      });
      const up = ([x, y, z]: Vec, dz: number): Vec => [x, y, z + dz];
      b.prism(p, up(p, 33), 1.5, 1.3, 6, CREAM[0]);
      if (far || k === 4) {
        continue;
      }
      b.prism(up(p, 9), up(q, 9), 0.8, 0.8, 4, GOLD[1]);
      for (let n = 1; n < 6; n++) {
        const t = n / 6;
        const foot = p.map((v, i) => v + (q[i] - v) * t) as Vec;
        b.prism(foot, up(foot, 9), 0.4, 0.4, 4, CREAM[1]);
      }
    }
    if (!far) {
      // Les chœurs : trois petites grenouilles, bouche grande ouverte
      for (const [n, [x, y, turn]] of [
        [-4, 13, 3.4],
        [3, 0, 3.1],
        [-5, -13, 2.7],
      ].entries()) {
        const from = b.vertexCount;
        frog(b, { tint: n + 2, sides: 9, coat: "gilet" });
        b.blob([17, 0, 41], 3, 3.4, "#7c2f33", 0.03);
        b.resize(from, 0.34);
        b.turn(from, [0, 0, 0], turn);
        b.shift(from, x, y);
        b.lift(from, LEVEL + 6);
      }
    }
    b.shift(0, at[0], at[1]);
  }, 461);
}

// ---- Les petites choses ----

function willow(b: LowPolyBuilder, seed: number) {
  const lean = Math.sin(seed * 2.3) * 3;
  const top: Vec = [lean, -lean * 0.4, 27];
  b.prism([0, 0, -5], [lean * 0.4, 0, 13], 3.6, 2.5, 7, BARK[0]);
  b.prism([lean * 0.4, 0, 13], top, 2.5, 1.5, 7, BARK[1]);
  b.blob([top[0], top[1], 34], 11.5, 7, WILLOW[1], 0.16);
  // Les branches qui pleurent, jamais de la même longueur
  const count = 19;
  for (let k = 0; k < count; k++) {
    const a = (k / count) * TURN + Math.sin(k * 3.1 + seed) * 0.12;
    const far = 14 + Math.sin(k * 5.3 + seed) * 2.6;
    const low = 7 + 5 * Math.sin(k * 2.7 + seed * 1.9);
    const rows = [
      [6, 38, 0.3],
      [far * 0.8, 36.5, 0.24],
      [far, 27, 0.21],
      [far + 0.8, 17, 0.17],
      [far, low, 0.05],
    ];
    const p = (j: number, s: number): Vec => {
      const [r, z, w] = rows[j];
      return [
        top[0] + Math.cos(a + s * w) * r,
        top[1] + Math.sin(a + s * w) * r,
        z,
      ];
    };
    for (let j = 0; j + 1 < rows.length; j++) {
      const tint = pick(WILLOW, k + j);
      b.tri(p(j, -1), p(j, 1), p(j + 1, 1), tint, true);
      b.tri(p(j, -1), p(j + 1, 1), p(j + 1, -1), tint, true);
    }
  }
}

function boat(b: LowPolyBuilder, n: number) {
  const tints = [RED, ["#3f7fa6", "#38749a"], ["#e0b04a", "#d2a23e"]][n % 3];
  const rows = [
    [-13, 3.6],
    [-8, 5.4],
    [0, 6],
    [7, 4.6],
    [14, 0.3],
  ];
  const p = (j: number, s: number, up: number): Vec => {
    const [x, w] = rows[j];
    const rise = (x / 14) ** 2 * 1.6;
    return up ? [x, s * w, 4.2 + rise] : [x * 0.86, s * w * 0.55, -1];
  };
  for (let j = 0; j + 1 < rows.length; j++) {
    for (const s of [1, -1]) {
      const side = [p(j, s, 0), p(j + 1, s, 0), p(j + 1, s, 1), p(j, s, 1)];
      b.tri(side[0], side[1], side[2], tints[0], true);
      b.tri(side[0], side[2], side[3], tints[1], true);
    }
    quad(
      b,
      [p(j, -1, 0), p(j + 1, -1, 0), p(j + 1, 1, 0), p(j, 1, 0)].map(
        ([x, y]) => [x, y, 0.6]
      ) as [Vec, Vec, Vec, Vec],
      WOOD[j % 3]
    );
  }
  b.tri(p(0, 1, 0), p(0, -1, 0), p(0, -1, 1), tints[1], true);
  b.tri(p(0, 1, 0), p(0, -1, 1), p(0, 1, 1), tints[1], true);
  for (const x of [-6, 3]) {
    b.box([x, 0, 2.6], 2.6, 9.4, 0.7, 0, WOOD[2]);
  }
  b.prism([-9, 3, 3.6], [11, -7, 5.6], 0.5, 0.5, 5, CUT[0]);
  b.box([12, -7.5, 5.2], 5, 2.4, 0.6, -0.46, CUT[1]);
}

function bench(b: LowPolyBuilder, n: number) {
  b.box([0, 0, 3.2], 4, 17, 0.9, 0, WOOD[n % 3]);
  b.box([-2.2, 0, 5.4], 0.7, 17, 2.4, 0, WOOD[(n + 1) % 3]);
  for (const s of [1, -1]) {
    b.box([0, s * 6.6, -2], 3.4, 1, 5.2, 0, BARK[1]);
    b.prism([-2.2, s * 6.6, 3], [-2.4, s * 6.6, 7.4], 0.5, 0.5, 4, BARK[1]);
  }
}

function smallModel(): BufferGeometry {
  return lowPoly((b) => {
    const rad = Math.PI / 180;
    for (const [n, one] of WILLOWS.entries()) {
      const from = b.vertexCount;
      willow(b, n);
      place(b, from, [one.x, one.y, LEVEL], n * 1.3, one.size);
    }
    for (const [n, { x, y, turn }] of BOATS.entries()) {
      const from = b.vertexCount;
      boat(b, n);
      // (les deux premières flottent, la dernière est tirée sur la vase)
      place(b, from, [x, y, n < 2 ? WATER - 0.4 : LEVEL + 0.8], turn * rad);
    }
    for (const [n, { x, y, turn }] of BENCHES.entries()) {
      const from = b.vertexCount;
      bench(b, n);
      place(b, from, [x, y, LEVEL], Math.PI / 2 + turn * rad);
    }
    // Les grandes feuilles de nénuphar, une fleur sur trois
    for (const [n, [x, y, r]] of GROUND.pads.entries()) {
      const count = 14;
      const spin = n * 1.9;
      const rim = (k: number): Vec => {
        const a = spin + (k / count) * (TURN - 0.45);
        return [x + Math.cos(a) * r, -y + Math.sin(a) * r, WATER + 0.7];
      };
      for (let k = 0; k < count; k++) {
        b.tri(
          [x, -y, WATER + 0.4],
          rim(k),
          rim(k + 1),
          pick(PADS, k + n),
          true
        );
      }
      if (n % 3 === 0) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * TURN;
          const p = (t: number, q: number, z: number): Vec => [
            x + 3 + Math.cos(a + t) * q,
            -y + Math.sin(a + t) * q,
            WATER + z,
          ];
          b.tri(
            p(-0.35, 1, 0.6),
            p(0.35, 1, 0.6),
            p(0, 5, 3.4),
            pick(PINK, k),
            true
          );
        }
        b.blob([x + 3, -y, WATER + 1.4], 1.4, 1.2, GOLD[0], 0.05);
      }
    }
    // Les mâts, leurs lanternes, les guirlandes
    for (const [n, { x, y }] of LAMPS.entries()) {
      const [px, py] = local(x, y, 0);
      b.prism([px, py, ROOT], [px, py, LEVEL + 37], 1.3, 0.9, 6, BARK[n % 3]);
      b.blob([px, py, LEVEL + 39], 3.3, 3.8, LAMP_TINTS[n % 3], 0.02, true);
      b.prism([px, py, LEVEL + 42], [px, py, LEVEL + 45], 2.4, 0.4, 6, DARK);
    }
    for (let k = 0; k < 4; k++) {
      const [p, q] = [LAMPS[k], LAMPS[k + 1]];
      const at = (t: number) =>
        local(
          p.x + (q.x - p.x) * t,
          p.y + (q.y - p.y) * t,
          LEVEL + 36 - 34 * t * (1 - t)
        );
      for (let n = 0; n < 7; n++) {
        b.prism(at(n / 7), at((n + 1) / 7), 0.25, 0.25, 3, DARK);
      }
    }
    for (const [k, one] of LANTERNS.entries()) {
      lantern(b, one, k);
    }
    // Rosalie, sa casquette rouge, sa lampe de poche
    const host = b.vertexCount;
    frog(b, {
      tint: 1,
      coat: "gilet",
      sides: 10,
      hands: [
        [18, 14, 24],
        [22, -12, 26],
      ],
    });
    b.prism([-1, 0, 51], [-1, 0, 58], 8, 8.6, 10, RED[0], RED[2]);
    b.prism([22, -12, 27], [30, -13, 29], 1.6, 2.4, 6, DARK, "#fff0b0");
    place(b, host, [USHER.x, USHER.y, LEVEL], USHER.turn, USHER.tall / 58);
  }, 471);
}

/** L'étui de la contrebasse, couché ; une serrure, dessous : le terrier */
const caseModel = (): BufferGeometry =>
  lowPoly((b) => {
    const outline: [number, number][] = [
      [6.5, 0],
      [9.2, 4],
      [9.8, 10],
      [7.4, 17],
      [7.2, 21],
      [8.6, 27],
      [6.8, 33],
      [2.8, 36],
      [2.8, 54],
      [1.8, 56],
    ];
    const z = LEVEL + CASE.tall;
    const p = ([u, v]: readonly number[], h: number, s: number): Vec =>
      local(CASE.x + u * s, CASE.y + v, h);
    const leather = ["#3c2c2a", "#453331", "#352624"];
    for (let k = 0; k + 1 < outline.length; k++) {
      for (const s of [1, -1]) {
        const [a, c] = [outline[k], outline[k + 1]];
        for (const f of [
          [p(a, ROOT, s), p(c, ROOT, s), p(c, z - 1, s), p(a, z - 1, s)],
          [
            p(a, z - 1, s),
            p(c, z - 1, s),
            p([c[0] - 1, c[1]], z, s),
            p([a[0] - 1, a[1]], z, s),
          ],
          [
            p([a[0] - 1, a[1]], z, s),
            p([c[0] - 1, c[1]], z, s),
            p([0, c[1]], z + 0.5, s),
            p([0, a[1]], z + 0.5, s),
          ],
        ]) {
          b.tri(f[0], f[1], f[2], pick(leather, k), true);
          b.tri(f[0], f[2], f[3], pick(leather, k), true);
        }
      }
    }
    // Le bout, percé : la petite porte
    for (const s of [1, -1]) {
      const f = [
        p([1.3, 0], ROOT, s),
        p([6.5, 0], ROOT, s),
        p([6.5, 0], z - 1, s),
        p([1.3, 0], z - 1, s),
      ];
      b.tri(f[0], f[1], f[2], leather[1], true);
      b.tri(f[0], f[2], f[3], leather[1], true);
      b.box(
        local(CASE.x + s * 9.4, CASE.y + 8, z - 3),
        1.2,
        2.4,
        1.8,
        0,
        GOLD[0]
      );
      b.box(
        local(CASE.x + s * 8.2, CASE.y + 28, z - 3),
        1.2,
        2.4,
        1.8,
        0,
        GOLD[0]
      );
    }
    for (const s of [1, -1]) {
      // (le fronton, jusqu'au dos bombé)
      b.tri(
        p([6.5, 0], z - 1, s),
        p([5.5, 0], z, s),
        p([0, 0], z - 1, s),
        leather[2],
        true
      );
      b.tri(
        p([5.5, 0], z, s),
        p([0, 0], z + 0.5, s),
        p([0, 0], z - 1, s),
        leather[2],
        true
      );
    }
    const over = [
      p([1.3, 0], LEVEL + 2.2, 1),
      p([1.3, 0], LEVEL + 2.2, -1),
      p([1.3, 0], z + 0.3, -1),
      p([1.3, 0], z + 0.3, 1),
    ];
    b.tri(over[0], over[1], over[2], GOLD[1], true);
    b.tri(over[0], over[2], over[3], GOLD[1], true);
    // (des étiquettes de tournée)
    for (const [k, [u, v, tint]] of (
      [
        [-4, 9, "#e8c35a"],
        [3.4, 13, "#d2584c"],
        [-3, 26, "#6fb3c9"],
      ] as const
    ).entries()) {
      b.box(local(CASE.x + u, CASE.y + v, z), 4, 3, 0.55, 0.3 + k * 0.9, tint);
    }
  }, 481);

export const frogsModels = {
  chef: () => maestroModel(false),
  xylophone: () => xylophoneModel(false),
  passerelle: bridgeModel,
  kiosque: () => kioskModel(false),
  etui: caseModel,
  petit: smallModel,
} as const;
export const FROGS_SMALL = ["etui", "petit"] as const;

/** De loin : le chef et sa baguette, les musiciens, le kiosque, le xylophone, les saules */
export const farModels = (): BufferGeometry[] => [
  maestroModel(true),
  xylophoneModel(true),
  kioskModel(true),
  lowPoly((b) => {
    for (const one of PLAYERS) {
      const from = b.vertexCount;
      PLAYING[one.what](b, true);
      place(b, from, [one.x, one.y, LEVEL], facing(one), one.size);
    }
    const { x, y, z } = SHOULDER;
    const [sx, sy] = local(x, y, 0);
    const tip: Vec = [sx + BATON[0], sy + BATON[1], z + BATON[2]];
    const hand: Vec = [sx + 12 * ARM, sy + 22 * ARM, z + 14 * ARM];
    b.prism([sx, sy, z], hand, 5.5, 4, 5, COAT[0]);
    b.prism(hand, tip, 2, 1.4, 3, SHIRT[0]);
    for (const [n, one] of WILLOWS.entries()) {
      const [wx, wy] = local(one.x, one.y, 0);
      b.prism(
        [wx, wy, LEVEL + 6],
        [wx, wy, LEVEL + 42 * one.size],
        17 * one.size,
        7,
        6,
        pick(WILLOW, n)
      );
    }
  }, 491),
];
