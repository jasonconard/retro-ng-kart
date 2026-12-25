import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import {
  CLAW_MARK,
  jitter,
  lowPoly,
  pick,
  quad,
} from "../progression/climb-models";
import { carve } from "../tiny/hollow";
import {
  AMBER,
  AMBER_TREASURE,
  ANTS,
  BARK_ROWS,
  BARK_SIDES,
  BRANCH,
  CRACK,
  DROP,
  FLOORS,
  MOUTH,
  OLD_TREE,
  ROOT_FEET,
  ROOT_SOLIDS,
  type RootSolid,
  SHAFT,
  SHAFT2,
  TREE_HOLLOW,
  VILLAGE,
  barkDepth,
  barkRadius,
  barkTurn,
} from "./old-tree";
import type { RootFolk } from "./tree-folk";

/**
 * Le vieil arbre dessiné (old-tree.ts : les mêmes nombres), dans son repère : x vers la
 * droite de qui entre (−u), y vers le fond, z au-dessus de `base`. Low-poly, une couleur
 * par facette, dans la matière des îlots. Dehors : l'écorce, les racines, la cime ;
 * dedans : les galeries taillées par la fonction même qui arrête les roues.
 */

const TURN = Math.PI * 2;
const [F0, F1, F2] = FLOORS;

const BARK = ["#6b5140", "#5f4738", "#765a46", "#554032", "#7f634d"];
const MOSS = ["#5f8a3f", "#6f9c48", "#527a38", "#7cab50"];
const LEAVES = ["#3f7d3c", "#4b8d42", "#357038", "#5a9c48", "#6cab4e"];
const GOLD = ["#c9a83f", "#b8993a"];
const EARTH = ["#6a4d38", "#70523c", "#644934", "#765740"];
const WALL = ["#6e4c34", "#664630", "#755238", "#5e402c"];
const HEART = ["#a06b3d", "#976436", "#aa7343", "#8d5c31"];
const PALE = "#fff1cf";
const DOOR = "#4a2c1b";
const WOOD = "#8a6238";
const WARM = "#ffd48a";
/** Les champignons qui luisent */
const GLOW = ["#7be8d0", "#8fd0ff", "#b79bff", "#8ff0a4"];

export const at = (u: number, v: number, z = 0): Vec => [-u, v, z];

// ---- Dehors ----

const barkSpot = (a: number, z: number): Vec => {
  const r = barkRadius(a, z);
  return at(Math.sin(a) * r, -Math.cos(a) * r, z);
};

/** Où la branche sort du tronc */
const EXIT = barkTurn(-92, 128);
const HOLES = [
  { a: CRACK, wide: 0.13, low: -20, high: 40, floor: F0 },
  { a: EXIT, wide: 0.3, low: 340, high: 560, floor: F2 },
];
const across = (a: number) => a - TURN * Math.round(a / TURN);

function barkColor(a: number, z: number, k: number): string {
  const r = barkRadius(a, z);
  // (la mousse : sur le dos des racines, par plaques, et plus haut du côté nord)
  const step = TURN / BARK_SIDES;
  const ridge =
    r - (barkRadius(a - step * 2, z) + barkRadius(a + step * 2, z)) / 2;
  const north = Math.cos(a - Math.PI * 0.95);
  if (
    (z > 4 && z < 95 && ridge > 5 && jitter(k, 5, 2) > -0.75) ||
    (north > 0.3 && z < 330 && jitter(k, 3, 9) > 0.15 + z / 700)
  ) {
    return pick(MOSS, k);
  }
  return pick(BARK, k + Math.floor(jitter(k, 1, 3) * 3));
}

/** Un tuyau de bois le long d'un chemin ; `color` d'après sa facette (0 : le dessus) */
function tube(
  b: LowPolyBuilder,
  spots: readonly Vec[],
  thick: (k: number) => number,
  sides: number,
  color: (k: number, top: number) => string
) {
  const n = spots.length;
  const ringAt = (k: number, i: number): Vec => {
    const [p, q] = [spots[Math.max(0, k - 1)], spots[Math.min(n - 1, k + 1)]];
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const flat = Math.hypot(d[0], d[1]) || 1;
    const long = Math.hypot(flat, d[2]);
    const [sx, sy] = [-d[1] / flat, d[0] / flat];
    // (l'autre axe : en travers, vers le haut)
    const up = [
      (-d[0] / flat) * (d[2] / long),
      (-d[1] / flat) * (d[2] / long),
      flat / long,
    ];
    const a = (i / sides) * TURN;
    const r = thick(k) * (1 + jitter(k, i % sides, 21) * 0.13);
    const [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
    const at0 = spots[k];
    return [
      at0[0] + sx * s + up[0] * c,
      at0[1] + sy * s + up[1] * c,
      at0[2] + up[2] * c,
    ];
  };
  for (let k = 0; k + 1 < n; k++) {
    for (let i = 0; i < sides; i++) {
      quad(
        b,
        [
          ringAt(k, i),
          ringAt(k + 1, i),
          ringAt(k + 1, i + 1),
          ringAt(k, i + 1),
        ],
        color(k * sides + i, Math.cos(((i + 0.5) / sides) * TURN))
      );
    }
  }
}
const mossy = (k: number, top: number) =>
  top > 0.35 && jitter(k, 2, 8) > -0.5 ? pick(MOSS, k) : pick(BARK, k * 3);

function trunk(b: LowPolyBuilder, near: boolean) {
  const sides = near ? BARK_SIDES : 32;
  const rows = near
    ? BARK_ROWS.map(([z]) => z)
    : [-20, 40, 110, 240, 560, OLD_TREE.top];
  for (let j = 0; j + 1 < rows.length; j++) {
    for (let k = 0; k < sides; k++) {
      const [a0, a1] = [(k / sides) * TURN, ((k + 1) / sides) * TURN];
      const [z0, z1] = [rows[j], rows[j + 1]];
      const middle = (a0 + a1) / 2;
      const hole =
        near &&
        HOLES.some(
          (one) =>
            Math.abs(across(middle - one.a)) < one.wide &&
            z1 > one.low &&
            z0 < one.high
        );
      const color = (i: number) =>
        barkColor(middle, (z0 + z1) / 2, k * 7 + j * 13 + i);
      const tint = [color(0), color(1)];
      const cells = 14;
      // (une coupe juste au sol d'une ouverture : sinon l'écorce y laisse un muret)
      const sill = HOLES.map((one) => one.floor).find((z) => z > z0 && z < z1);
      const cut =
        sill === undefined ? -1 : Math.round(((sill - z0) / (z1 - z0)) * cells);
      const level = (h: number) =>
        hole && h === cut ? sill! : z0 + ((z1 - z0) * h) / cells;
      const spot = (i: number, h: number) => {
        const low = Math.floor(h);
        const z = level(low) + (level(low + 1) - level(low)) * (h - low);
        return barkSpot(a0 + ((a1 - a0) * i) / cells, z);
      };
      const face = (p0: number, p1: number, q0: number, q1: number) =>
        quad(
          b,
          [spot(p0, q0), spot(p0, q1), spot(p1, q1), spot(p1, q0)],
          tint[0],
          tint[1]
        );
      const open = (p: number, q: number) => {
        const [x, y, z] = spot(p + 0.5, q + 0.5);
        return hole && TREE_HOLLOW.clear(-x, y, z) > 0.3;
      };
      const rows0 = Array.from({ length: cells }, (_, q) =>
        Array.from({ length: cells }, (_, p) => open(p, q))
      );
      if (!rows0.some((row) => row.some(Boolean))) {
        face(0, cells, 0, cells);
        continue;
      }
      // (percée : ce qui reste, bande par bande)
      for (let q = 0; q < cells;) {
        const from = q;
        while (
          q < cells &&
          rows0[q].every((one, p) => one === rows0[from][p])
        ) {
          q++;
        }
        for (let p = 0; p < cells; p++) {
          const start = p;
          while (p < cells && !rows0[from][p]) {
            p++;
          }
          if (p > start) {
            face(start, p, from, q);
          }
        }
      }
    }
  }
}

/** Une boule de feuilles : plus de facettes qu'un rocher, le dessous plus sombre */
function foliage(
  b: LowPolyBuilder,
  c: Vec,
  r: number,
  seed: number,
  fine: boolean
) {
  const rings = fine ? 5 : 3;
  const sides = fine ? 9 : 6;
  const spot = (i: number, k: number): Vec => {
    const t = (i / rings) * Math.PI;
    const a = ((k % sides) / sides) * TURN + i * 0.35;
    const s = r * (1 + jitter(k % sides, i, seed) * 0.16);
    return [
      c[0] + Math.sin(t) * Math.cos(a) * s,
      c[1] + Math.sin(t) * Math.sin(a) * s,
      c[2] - Math.cos(t) * s * 0.66,
    ];
  };
  for (let i = 0; i < rings; i++) {
    for (let k = 0; k < sides; k++) {
      const shade = i === 0 ? 2 : i;
      const color =
        jitter(k, i, seed + 4) > 0.86
          ? pick(GOLD, k)
          : pick(LEAVES, shade + k * 3 + seed);
      quad(
        b,
        [spot(i, k), spot(i, k + 1), spot(i + 1, k + 1), spot(i + 1, k)],
        color
      );
    }
  }
}

/** Les maîtresses branches : leur départ, leur bout */
const LIMBS: readonly {
  a: number;
  z: number;
  out: number;
  up: number;
  r: number;
}[] = [
  { a: 0.35, z: 700, out: 430, up: 960, r: 34 },
  { a: 1.5, z: 780, out: 470, up: 1010, r: 32 },
  { a: 2.6, z: 730, out: 440, up: 990, r: 33 },
  { a: 3.7, z: 640, out: 400, up: 900, r: 36 },
  { a: 4.7, z: 800, out: 460, up: 1040, r: 30 },
  { a: 5.6, z: 700, out: 420, up: 930, r: 32 },
];

function crown(b: LowPolyBuilder, near: boolean) {
  const sides = near ? 7 : 4;
  for (const [k, limb] of LIMBS.entries()) {
    const p = (r: number, z: number, turn = 0): Vec =>
      at(Math.sin(limb.a + turn) * r, -Math.cos(limb.a + turn) * r, z);
    const mid = p(limb.out * 0.5, (limb.z + limb.up) / 2 - 20, 0.12);
    b.prism(
      p(70, limb.z - 60),
      mid,
      limb.r * 1.5,
      limb.r,
      sides,
      pick(BARK, k)
    );
    b.prism(
      mid,
      p(limb.out, limb.up),
      limb.r,
      limb.r * 0.4,
      sides,
      pick(BARK, k + 1)
    );
    for (const [j, [r, up, size, turn]] of [
      [limb.out, 50, 175, 0],
      [limb.out * 0.7, 130, 165, 0.42],
      [limb.out * 0.86, -40, 130, -0.4],
    ].entries()) {
      foliage(b, p(r, limb.up + up, turn), size, k * 5 + j, near);
    }
  }
  for (const [k, [u, v, z, r]] of [
    [0, 0, 1230, 250],
    [150, 110, 1180, 190],
    [-170, 60, 1170, 200],
    [40, -170, 1160, 190],
    [-60, 190, 1210, 180],
    [60, 40, 1370, 170],
    [-70, -60, 1350, 150],
  ].entries()) {
    foliage(b, at(u, v, z), r, 40 + k, near);
  }
}

/** Les racines qui s'arquent au-dessus de l'herbe : on passe dessous */
function arches(b: LowPolyBuilder, near: boolean) {
  for (const [k, foot] of ROOT_FEET.entries()) {
    const a = barkTurn(foot.u, foot.v);
    const far = Math.hypot(foot.u, foot.v);
    const steps = near ? 9 : 4;
    const spot = (t: number): Vec => {
      const r = 150 + (far - 150) * t;
      const turn = a + foot.bend * Math.sin(t * Math.PI);
      const z = foot.up * Math.sin(Math.PI * (0.5 + t * 0.5)) ** 0.8;
      return at(Math.sin(turn) * r, -Math.cos(turn) * r, t === 1 ? -8 : z);
    };
    const thick = (t: number) => foot.r * (1.75 - 0.75 * t);
    tube(
      b,
      Array.from({ length: steps + 1 }, (_, i) => spot(i / steps)),
      (i) => thick(i / steps),
      near ? 8 : 4,
      mossy
    );
    if (near) {
      // (des lianes qui pendent)
      for (let i = 2; i < steps - 1; i++) {
        const [x, y, z] = spot((i + 0.5) / steps);
        const long = 16 + ((i * 7 + k * 5) % 4) * 9;
        b.prism([x, y, z], [x + 2, y, z - long], 1.4, 0.6, 3, pick(MOSS, i));
      }
    }
  }
}

/** Autour de la fente : des lèvres d'écorce et un rideau de mousse, presque rien à voir */
function lips(b: LowPolyBuilder) {
  const [s, c] = [Math.sin(CRACK), -Math.cos(CRACK)];
  const from = (side: number, out: number, z: number): Vec =>
    at(s * out + -c * side, c * out + s * side, z);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const z = k * 3.4;
      const lean = side * (MOUTH.half + 2.8 - (k > 2 ? 3.4 : k * 0.3));
      const r = barkRadius(CRACK + (side * 7) / MOUTH.r, z);
      b.blob(
        from(lean, r + 1, z),
        3.2,
        3,
        pick(k % 2 ? MOSS : BARK, k + side),
        0.3
      );
    }
  }
  for (let k = -3; k <= 3; k++) {
    const r = barkRadius(CRACK, 11) + 2;
    const long = 1.6 + Math.abs(k) * 0.9;
    b.tri(
      from(k * 1.7 - 1, r, 11.5),
      from(k * 1.7 + 1, r, 11.5),
      from(k * 1.7, r + 0.6, 11.5 - long),
      pick(MOSS, k + 5),
      true
    );
  }
  // (deux points de lumière, tout au ras du sol : à qui sait regarder)
  for (const side of [-1, 1]) {
    const r = barkRadius(CRACK, 2) + 6;
    shroom(b, from(side * (MOUTH.half + 4.6), r, 0), 3 + side * 0.5, GLOW[0]);
  }
}

/** Un petit champignon qui luit */
function shroom(b: LowPolyBuilder, foot: Vec, tall: number, color: string) {
  const [x, y, z] = foot;
  const wide = tall * 0.5;
  b.prism(
    [x, y, z - 1],
    [x, y, z + tall * 0.7],
    tall * 0.13,
    tall * 0.1,
    4,
    PALE
  );
  for (let k = 0; k < 6; k++) {
    const [a, n] = [(k / 6) * TURN, ((k + 1) / 6) * TURN];
    const rim = (t: number): Vec => [
      x + Math.cos(t) * wide,
      y + Math.sin(t) * wide,
      z + tall * 0.6,
    ];
    b.tri(rim(a), rim(n), [x, y, z + tall], color, false, true);
    b.tri(rim(n), rim(a), [x, y, z + tall * 0.66], color, false, true);
  }
}

/** La branche en gouttière : son bois, ses bourrelets, sa mousse, sa feuille au bout */
function branch(b: LowPolyBuilder, near: boolean) {
  const { points, half } = BRANCH;
  const n = points.length;
  // (son profil, de gauche à droite : sous le bois, les bourrelets, la gouttière)
  const profile: readonly [number, number][] = near
    ? [
        [0, -26],
        [-0.95, -17],
        [-1.45, -4],
        [-1.3, 3.2],
        [-1.02, 0],
        [0, 0],
        [1.02, 0],
        [1.3, 3.2],
        [1.45, -4],
        [0.95, -17],
      ]
    : [
        [0, -26],
        [-1.45, 0],
        [1.45, 0],
      ];
  const side = (k: number): [number, number] => {
    const [p, q] = [points[Math.max(0, k - 1)], points[Math.min(n - 1, k + 1)]];
    const [du, dv] = [q[0] - p[0], q[1] - p[1]];
    const long = Math.hypot(du, dv);
    return [dv / long, -du / long];
  };
  const spot = (k: number, i: number): Vec => {
    const [w, z] =
      profile[((i % profile.length) + profile.length) % profile.length];
    const [su, sv] = side(k);
    const [u, v] = points[k];
    const slim = z < 0 ? 1.15 - (0.75 * k) / n : 1;
    const bumpy = near && z > 0 ? jitter(k, i, 6) * 0.9 : 0;
    // (dans le tronc, elle passe sous le plancher de la galerie)
    const under = near && k === 0 ? 1.4 : 0;
    return at(
      u + su * w * half,
      v + sv * w * half,
      F2 + z * slim + bumpy - under
    );
  };
  for (let k = 0; k + 1 < n; k++) {
    for (let i = 0; i < profile.length; i++) {
      const groove = near && (i === 4 || i === 5);
      const color = groove
        ? pick(MOSS, k * 3 + i)
        : pick(i === 2 || i === 7 ? MOSS : BARK, k + i * 2);
      quad(
        b,
        [spot(k, i), spot(k + 1, i), spot(k + 1, i + 1), spot(k, i + 1)],
        color
      );
    }
  }
  if (!near) {
    return;
  }
  // La feuille du bout, qui plie : le tremplin
  const [u, v] = points[n - 1];
  const [su, sv] = side(n - 1);
  const [du, dv] = [-sv, su];
  const leaf = (along: number, wide: number, z: number) =>
    at(u + du * along + su * wide, v + dv * along + sv * wide, F2 + z);
  const edge = [
    [-6, 9, 0.3],
    [6, 14, 0.6],
    [16, 12, 0.2],
    [26, 0, -2.5],
  ];
  for (let k = 0; k + 1 < edge.length; k++) {
    const [[a, w, z], [c, x, h]] = [edge[k], edge[k + 1]];
    for (const s of [-1, 1]) {
      quad(
        b,
        [
          leaf(a, 0, z - 0.2),
          leaf(c, 0, h - 0.2),
          leaf(c, x * s, h),
          leaf(a, w * s, z),
        ],
        pick(LEAVES, 3 + k + s)
      );
    }
  }
  for (const k of [2, 3, 4]) {
    const [cu, cv] = points[k];
    const [tu, tv] = side(k);
    for (const s of [-1, 1]) {
      const foot = at(
        cu + tu * s * half * 1.3,
        cv + tv * s * half * 1.3,
        F2 + 2
      );
      shroom(b, foot, 4 + k * 0.5, pick(GLOW, k + s));
      foliage(
        b,
        at(cu + tu * s * 34, cv + tv * s * 34, F2 - 20 + k * 4),
        17,
        k * 3 + s,
        false
      );
    }
  }
}

/** Le dehors de l'arbre : `near`, de près ; sinon son modèle de loin */
export function treeShell(near: boolean): BufferGeometry {
  return lowPoly((b) => {
    trunk(b, near);
    crown(b, near);
    arches(b, near);
    branch(b, near);
    if (near) {
      lips(b);
    }
  }, 31);
}

// ---- Dedans ----

function paint(u: number, v: number, z: number, up: number, k: number) {
  // (ce qui dépasse de l'écorce n'existe pas)
  if (barkDepth(u, v, z, 0) < 0.2) {
    return null;
  }
  const shaft = Math.hypot(u - SHAFT.u, v - SHAFT.v) < SHAFT.r + 3;
  if (up > 0.6) {
    const ants = Math.hypot(u - ANTS.u, v - ANTS.v) < ANTS.r;
    const drop = Math.hypot(u - DROP.u, v - DROP.v) < DROP.r;
    if (drop) {
      return pick(MOSS, k);
    }
    if (z > F1 - 4) {
      return pick(HEART, k);
    }
    return ants ? pick(["#8d6240", "#99704b", "#80573a"], k) : pick(EARTH, k);
  }
  // (des veines de bois, en travers, plus qu'une mosaïque)
  const vein = Math.floor((z + Math.sin(u * 0.05 + v * 0.07) * 9) / 8);
  const tone = vein + (jitter(k, 7, 2) > 0.55 ? 1 : 0) + (up < -0.4 ? 3 : 0);
  return pick(z > 60 || shaft ? HEART : WALL, tone);
}

/** Les pans à grimper : le lierre, et les griffures orange, à la taille du petit */
function ivy(b: LowPolyBuilder) {
  for (const [shaft, side, low, high] of [
    [SHAFT, 1, F0, F1],
    [SHAFT2, -1, F1, F2],
  ] as const) {
    const u = shaft.u + side * (shaft.d - 0.5);
    const half = Math.sqrt(shaft.r ** 2 - shaft.d ** 2) - 2;
    const leaves = Math.round((half * (high - low)) / 14);
    for (let k = 0; k < leaves; k++) {
      const v = shaft.v + jitter(k, 2, 3) * half;
      const z = low + (0.5 + jitter(k, 3, 3) * 0.49) * (high - low);
      const s = 2.1 + jitter(k, 4, 3) * 0.7;
      b.tri(
        at(u, v - s, z + s * 0.6),
        at(u - side * 0.7, v, z - s),
        at(u, v + s, z + s * 0.6),
        pick(MOSS, k),
        true
      );
    }
    const marks = Math.floor((high - low) / 42);
    for (let k = 0; k < marks; k++) {
      const z = low + ((k + 0.5) * (high - low)) / marks;
      for (const j of [-1, 0, 1]) {
        const v = shaft.v + (k % 2 ? 5 : -5) + j * 5;
        const x = u - side * 1.4;
        const long = j ? 6 : 8;
        b.tri(
          at(x, v + 2, z + long),
          at(x, v - 1.3, z),
          at(x, v + 1.3, z),
          CLAW_MARK,
          true,
          true
        );
        b.tri(
          at(x, v - 2, z - long),
          at(x, v + 1.3, z),
          at(x, v - 1.3, z),
          CLAW_MARK,
          true,
          true
        );
      }
    }
  }
}

/** Les champignons luisants, au pied des murs, tout le long du chemin */
function glade(b: LowPolyBuilder) {
  let k = 0;
  for (const piece of TREE_HOLLOW.pieces) {
    const spots: [number, number, number][] = [];
    if (piece.kind === "lane") {
      for (let i = 0; i + 1 < piece.points.length; i++) {
        const [[au, av], [bu, bv]] = [piece.points[i], piece.points[i + 1]];
        const long = Math.hypot(bu - au, bv - av);
        const count = Math.floor(long / 15);
        for (let j = 0; j < count; j++) {
          const t = (j + 0.5) / count;
          const side = (i + j) % 2 ? 1 : -1;
          const off = side * (piece.half - 1.4);
          spots.push([
            au + (bu - au) * t + ((bv - av) / long) * off,
            av + (bv - av) * t - ((bu - au) / long) * off,
            piece.floor,
          ]);
        }
      }
    } else {
      const count = Math.round(piece.r / 3.4);
      for (let j = 0; j < count; j++) {
        const a = (j / count) * TURN + piece.u;
        const r = piece.r - 2.2;
        spots.push([
          piece.u + Math.sin(a) * r,
          piece.v + Math.cos(a) * r,
          piece.floor,
        ]);
      }
    }
    for (const [u, v, z] of spots) {
      k++;
      // (au pied d'un mur, jamais sur le chemin d'une autre galerie)
      if (z < F0 || Math.abs(TREE_HOLLOW.clear(u, v, z + 3) - 1) > 1.9) {
        continue;
      }
      shroom(
        b,
        at(u, v, z),
        3.2 + (k % 4) * 1.1,
        pick(GLOW, Math.floor(k / 5))
      );
      if (k % 3 === 0) {
        shroom(b, at(u + 1.4, v + 1.2, z), 2, pick(GLOW, Math.floor(k / 5)));
      }
    }
  }
}

/** Une porte et ses fenêtres allumées, vers le milieu de la salle */
function front(b: LowPolyBuilder, one: RootSolid, r: number) {
  const from = b.vertexCount;
  b.box([0, r, 0], 4.4, 1.2, 6.4, 0, DOOR);
  b.box([0, r + 0.3, 6.4], 5.4, 1.5, 0.8, 0, WOOD);
  b.blob([1.3, r + 0.8, 3], 0.35, 0.35, WARM, 0, true);
  for (const side of [-1, 1]) {
    const a = side * 0.7;
    b.blob([Math.sin(a) * r, Math.cos(a) * r, 5.4], 1.9, 1.9, WARM, 0.04, true);
  }
  b.turn(from, [0, 0, 0], Math.atan2(one.u - VILLAGE.u, VILLAGE.v - one.v));
}

function house(b: LowPolyBuilder, one: RootSolid) {
  const from = b.vertexCount;
  const { r, kind, color } = one;
  switch (kind) {
    case "cosse":
      // (une cosse debout, fendue sur ses pois : des fenêtres rondes)
      b.prism([0, 0, -1], [0, 0, 12], r * 0.7, r * 0.92, 9, color);
      b.prism([0, 0, 12], [0, 0, 24], r * 0.92, r * 0.5, 9, color);
      b.prism([0, 0, 24], [2, 0, 32], r * 0.5, 0.5, 7, "#6d9a43");
      for (let k = 0; k < 3; k++) {
        b.blob([0, r * 0.82, 12 + k * 4.6], 1.7, 1.7, WARM, 0.03, true);
      }
      front(b, one, r * 0.76);
      break;
    case "coquille":
      for (let k = 0; k < 15; k++) {
        const t = k / 15;
        const a = t * Math.PI * 4;
        const size = r * (0.66 - 0.46 * t);
        const off = r * 0.34 * (1 - t);
        b.blob(
          [Math.sin(a) * off, Math.cos(a) * off, size * 0.6 + t * r * 1.25],
          size,
          size,
          k % 2 ? color : "#d29f6c",
          0.05
        );
      }
      front(b, one, r * 0.86);
      break;
    case "gland":
      b.prism([0, 0, -1], [0, 0, 14], r * 0.78, r * 0.86, 11, color);
      b.prism([0, 0, 13], [0, 0, 17], r * 0.98, r * 0.86, 11, "#6f5a3c");
      b.prism([0, 0, 17], [0, 0, 22], r * 0.86, r * 0.2, 11, "#7d6746");
      b.prism([0, 0, 21], [1.5, 0, 27], 1.4, 0.8, 5, WOOD);
      front(b, one, r * 0.82);
      break;
    case "ruche":
      for (let k = 0; k < 6; k++) {
        const wide = r * [0.72, 0.9, 0.96, 0.84, 0.6, 0.3][k];
        b.prism(
          [0, 0, k * 4 - 1],
          [0, 0, k * 4 + 3.4],
          wide,
          wide * 0.96,
          10,
          k % 2 ? color : "#c08a30"
        );
      }
      front(b, one, r * 0.84);
      break;
    case "puits":
      b.prism([0, 0, -1], [0, 0, 4.4], r * 0.95, r * 0.86, 10, "#8d8478");
      b.prism([0, 0, 4.4], [0, 0, 4.6], r * 0.66, r * 0.66, 10, "#8fdcf2");
      for (const side of [-1, 1]) {
        b.prism(
          [side * r * 0.76, 0, 4],
          [side * r * 0.76, 0, 13],
          0.7,
          0.7,
          4,
          WOOD
        );
      }
      b.pyramid([0, 0, 13], r * 2.1, 5, 0, "#7ba04a");
      break;
    case "fourmiliere": {
      // (un cône de terre et d'aiguilles, ses trous, ses échelles d'herbe)
      const rings: readonly [number, number][] = [
        [1, -1],
        [0.86, 5],
        [0.62, 13],
        [0.36, 20],
        [0.12, 25],
      ];
      for (let i = 1; i < rings.length; i++) {
        const [[r0, z0], [r1, z1]] = [rings[i - 1], rings[i]];
        for (let k = 0; k < 11; k++) {
          const p = (s: number, z: number, j: number): Vec => [
            Math.cos((j / 11) * TURN) * s * r,
            Math.sin((j / 11) * TURN) * s * r,
            z,
          ];
          quad(
            b,
            [p(r0, z0, k), p(r0, z0, k + 1), p(r1, z1, k + 1), p(r1, z1, k)],
            pick(["#9a6a3e", "#8a5c34", "#a87848"], k * 3 + i),
            pick(["#9a6a3e", "#8a5c34", "#a87848"], k + i)
          );
        }
      }
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4;
        const z = 3 + (k % 4) * 4.6;
        const wide = r * (0.96 - z * 0.034);
        b.blob(
          [Math.cos(a) * wide, Math.sin(a) * wide, z],
          1.5,
          1.5,
          k % 3 ? DOOR : WARM,
          0.05,
          k % 3 === 0
        );
      }
      for (let k = 0; k < 14; k++) {
        const a = k * 1.9;
        const x = Math.cos(a) * r * 0.7;
        const y = Math.sin(a) * r * 0.7;
        b.prism([x, y, 8], [x * 0.5, y * 0.5 + 2, 17], 0.35, 0.2, 3, "#c8a25a");
      }
      break;
    }
  }
  const middle = at(one.u, one.v, F0);
  b.shift(from, middle[0], middle[1]);
  b.lift(from, middle[2]);
}

/** Les racines qui percent les voûtes, les gouttes qui s'y forment, les fanions */
function ornaments(b: LowPolyBuilder) {
  // La flaque de la Goutte, et ses feuilles
  const pool = at(DROP.u + 9, DROP.v - 9, F0 + 0.35);
  for (let k = 0; k < 14; k++) {
    const p = (j: number, r: number): Vec => [
      pool[0] + Math.cos((j / 14) * TURN) * r,
      pool[1] + Math.sin((j / 14) * TURN) * r,
      pool[2],
    ];
    b.tri(
      pool,
      p(k, 11),
      p(k + 1, 11),
      k % 2 ? "#5fc0dc" : "#79d0e8",
      false,
      true
    );
  }
  // Des radicelles qui pendent des voûtes
  for (const [u, v, r, z, count] of [
    [DROP.u, DROP.v, DROP.r * 0.75, F0 + 27, 9],
    [VILLAGE.u, VILLAGE.v, VILLAGE.r * 0.7, F0 + 42, 18],
    [ANTS.u, ANTS.v, ANTS.r * 0.7, F0 + 31, 10],
    [SHAFT.u, SHAFT.v, SHAFT.r * 0.5, F1 + 56, 7],
    [SHAFT2.u, SHAFT2.v, SHAFT2.r * 0.5, F2 + 48, 6],
  ]) {
    for (let k = 0; k < count; k++) {
      const a = k * 2.4;
      const s = r * Math.sqrt((k + 0.5) / count);
      const [x, y] = [u + Math.sin(a) * s, v + Math.cos(a) * s];
      const long = 7 + ((k * 5) % 4) * 3;
      b.prism(
        at(x, y, z + 8),
        at(x + 1.5, y, z - long),
        1.3,
        0.35,
        4,
        pick(BARK, k)
      );
      if (k % 2) {
        b.blob(
          at(x + 1.5, y, z - long - 0.8),
          0.9,
          1.2,
          pick(GLOW, k),
          0,
          true
        );
      }
    }
  }
  // Une guirlande de lampions-baies au-dessus du village
  const lamps = 16;
  for (let k = 0; k < lamps; k++) {
    const a = (k / lamps) * TURN;
    const next = ((k + 1) / lamps) * TURN;
    const p = (t: number, z: number): Vec =>
      at(VILLAGE.u + Math.sin(t) * 40, VILLAGE.v + Math.cos(t) * 40, F0 + z);
    b.prism(p(a, 27), p(next, 27), 0.25, 0.25, 3, WOOD);
    b.blob(p(a, 25.4), 1.5, 1.8, k % 2 ? WARM : "#ff9d5c", 0, true);
  }
  // Le pavage du village : des écailles de pin autour du puits
  for (let k = 0; k < 34; k++) {
    const a = k * 2.4;
    const r = 13 + Math.sqrt(k) * 5.4;
    const [x, y, z] = at(
      38 + Math.sin(a) * r,
      122 + Math.cos(a) * r,
      F0 + 0.25
    );
    if (TREE_HOLLOW.clear(-x, y, F0 + 3) < 6) {
      continue;
    }
    for (let j = 0; j < 5; j++) {
      const p = (i: number): Vec => [
        x + Math.cos((i / 5) * TURN + k) * 2.4,
        y + Math.sin((i / 5) * TURN + k) * 2.4,
        z,
      ];
      b.tri([x, y, z], p(j), p(j + 1), pick(["#b08a5c", "#a07c50"], k));
    }
  }
  // Le socle de l'ambre, et la lumière qu'elle laisse aux murs
  const [ax, ay] = at(AMBER_TREASURE.u, AMBER_TREASURE.v);
  b.prism([ax, ay, F0 - 1], [ax, ay, F0 + 2.4], 5, 3.4, 8, "#8b6a45");
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TURN;
    const r = AMBER.r - 2.4;
    const [u, v] = [AMBER.u + Math.sin(a) * r, AMBER.v + Math.cos(a) * r];
    if (TREE_HOLLOW.clear(u, v, F0 + 3) < 4) {
      b.blob(
        at(u, v, F0 + 1.4),
        1.3,
        1.7,
        k % 2 ? "#ffb347" : "#ff9a2e",
        0.1,
        true
      );
    }
  }
}

/** À combien du milieu de l'arbre dans le couloir de la fente (0 : ailleurs) */
const inMouth = (u: number, v: number): number =>
  Math.abs(across(barkTurn(u, v) - CRACK)) < 0.16 ? Math.hypot(u, v) : 0;

/** Tout le dedans ; `cell` : le pas de ses facettes */
export function treeInside(cell = 6.2): BufferGeometry {
  return lowPoly((b) => {
    carve(
      b,
      TREE_HOLLOW,
      { from: [-216, -250, -6], to: [176, 210, F2 + 60] },
      cell,
      (u, v, z, up, k) => (inMouth(u, v) > 194 ? null : paint(u, v, z, up, k)),
      at
    );
    // (la fente, bien plus étroite : à un pas plus fin)
    carve(
      b,
      TREE_HOLLOW,
      { from: [-96, -246, -3], to: [-30, -166, 18] },
      2.2,
      (u, v, z, up, k) => (inMouth(u, v) < 188 ? null : paint(u, v, z, up, k)),
      at
    );
    ivy(b);
    glade(b);
    for (const one of ROOT_SOLIDS) {
      house(b, one);
    }
    ornaments(b);
  }, 33);
}

/** La larme d'ambre : son moucheron endormi dedans */
export function amberTear(): BufferGeometry {
  return lowPoly((b) => {
    b.blob([0, 0, 0], 2.6, 2.8, "#ffb12e", 0.05, true);
    b.pyramid([0, 0, 1.7], 3, 4, 0.6, "#ffc65a");
    b.blob([0, 1.9, 0.2], 0.7, 0.5, "#5b2f12", 0.2);
  }, 3);
}

/** Une goutte qui tombe */
export function waterDrop(): BufferGeometry {
  return lowPoly((b) => {
    b.blob([0, 0, 0], 0.9, 1.1, "#a6ecff", 0, true);
    b.pyramid([0, 0, 0.6], 0.9, 1.6, 0, "#a6ecff");
  }, 3);
}

const eyes = (
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  r: number
) => {
  for (const side of [-1, 1]) {
    b.blob([side * x, y, z], r, r, "#ffffff", 0);
    b.blob([side * x, y + r * 0.7, z], r * 0.5, r * 0.5, "#20182a", 0);
  }
};
const legs = (
  b: LowPolyBuilder,
  x: number,
  z: number,
  color: string,
  long = 1.2
) => {
  for (const side of [-1, 1]) {
    for (const y of [-0.9, 0, 0.9]) {
      b.prism(
        [side * x * 0.6, y, z],
        [side * (x + long), y * 1.4, 0],
        0.16,
        0.12,
        3,
        color
      );
    }
  }
};
const feelers = (
  b: LowPolyBuilder,
  y: number,
  z: number,
  color: string,
  long = 1.6
) => {
  for (const side of [-1, 1]) {
    b.prism(
      [side * 0.3, y, z],
      [side * 0.9, y + 0.9, z + long],
      0.1,
      0.08,
      3,
      color
    );
    b.blob([side * 0.9, y + 0.9, z + long], 0.2, 0.2, color, 0);
  }
};

/** Un habitant à six pattes (ou seize) : il regarde +y */
export function insectModel(
  one: Pick<RootFolk, "kind" | "color" | "size">
): BufferGeometry {
  return lowPoly((b) => {
    const { kind, color } = one;
    const dark = "#2a2030";
    switch (kind) {
      case "coccinelle":
        b.blob([0, -0.3, 1.7], 1.9, 1.6, color, 0.03);
        b.blob([0, 1.6, 1.6], 1, 0.95, dark, 0.03);
        b.box([0, -0.4, 2.98], 0.16, 1.5, 0.3, 0, dark);
        for (const [x, y, z] of [
          [0.9, 0.2, 2.9],
          [-0.9, 0.2, 2.9],
          [1.2, -1, 2.5],
          [-1.2, -1, 2.5],
          [1.55, 0.1, 2],
          [-1.55, 0.1, 2],
        ]) {
          b.blob([x, y, z], 0.36, 0.3, dark, 0);
        }
        eyes(b, 0.45, 2.35, 1.9, 0.34);
        legs(b, 1.3, 0.9, dark);
        feelers(b, 2, 2.3, dark);
        break;
      case "scarabee":
        b.blob([0, -0.5, 1.9], 2.1, 1.7, color, 0.03);
        b.blob([0, 1.4, 1.9], 1.5, 1.2, "#2f5668", 0.03);
        b.prism([0, 2.4, 2.4], [0, 3.6, 4], 0.4, 0.12, 5, "#2f5668");
        b.box([0, -0.6, 3.5], 0.16, 3, 0.2, 0, "#1f3a47");
        eyes(b, 0.7, 2.6, 2, 0.32);
        // (sa barbe blanche, son bâton)
        b.pyramid([0, 2.6, 0.9], 1.3, -0.01, 0, PALE);
        b.blob([0, 2.7, 1.05], 0.7, 0.8, PALE, 0.25);
        b.prism([2.4, 1.6, 0], [2.3, 1.6, 4.4], 0.18, 0.18, 4, WOOD);
        b.blob([2.3, 1.6, 4.6], 0.5, 0.5, GLOW[0], 0, true);
        legs(b, 1.5, 1, dark);
        break;
      case "fourmi":
        b.blob([0, -1.7, 1.5], 1.05, 0.95, color, 0.03);
        b.blob([0, 0, 1.5], 0.65, 0.6, color, 0.03);
        b.blob([0, 1.3, 1.9], 0.9, 0.8, color, 0.03);
        eyes(b, 0.45, 2, 2.1, 0.28);
        legs(b, 0.9, 1.3, color);
        feelers(b, 1.8, 2.5, color);
        break;
      case "grillon":
        b.blob([0, -0.8, 1.7], 1.15, 1.1, color, 0.03);
        b.blob([0, 1, 2], 0.95, 0.95, color, 0.03);
        for (const side of [-1, 1]) {
          b.prism(
            [side * 1.1, -0.4, 1.4],
            [side * 1.7, -2, 4],
            0.4,
            0.25,
            4,
            "#4c6a2a"
          );
          b.prism(
            [side * 1.7, -2, 4],
            [side * 1.8, -2.6, 0],
            0.22,
            0.14,
            4,
            "#4c6a2a"
          );
        }
        eyes(b, 0.5, 1.75, 2.3, 0.32);
        feelers(b, 1.5, 2.8, "#4c6a2a", 2.6);
        // (son violon, son archet)
        b.blob([1.3, 1.5, 2], 0.6, 0.85, "#b5662e", 0.05);
        b.box([1.3, 1.6, 2.6], 0.2, 0.2, 1.5, 0, DOOR);
        b.prism([0.4, 2.3, 2.2], [2.4, 2.1, 2.9], 0.08, 0.08, 3, PALE);
        break;
      case "chenille":
        for (let k = 0; k < 6; k++) {
          b.blob(
            [
              Math.sin(k * 1.1) * 0.3,
              1.6 - k * 1.15,
              1.1 + (k === 0 ? 0.9 : 0),
            ],
            1 - k * 0.05,
            1 - k * 0.05,
            k % 2 ? color : "#a9d763",
            0.03
          );
          b.box([0.5, 1.6 - k * 1.15, 0], 0.4, 0.5, 0.3, 0, "#d8742f");
          b.box([-0.5, 1.6 - k * 1.15, 0], 0.4, 0.5, 0.3, 0, "#d8742f");
        }
        eyes(b, 0.45, 2.4, 2.3, 0.32);
        feelers(b, 1.8, 2.9, "#5f8a2f", 1.1);
        break;
    }
    b.resize(0, one.size * 1.15);
  }, 9);
}

/** Une ouvrière et sa charge (une feuille, une miette) */
export function antModel(load: number): BufferGeometry {
  return lowPoly((b) => {
    const color = "#7a3b22";
    b.blob([0, -1.5, 1.2], 0.85, 0.75, color, 0.03);
    b.blob([0, 0, 1.2], 0.5, 0.45, color, 0.03);
    b.blob([0, 1.1, 1.5], 0.65, 0.6, color, 0.03);
    legs(b, 0.7, 1, color, 0.9);
    feelers(b, 1.4, 1.9, color, 0.9);
    if (load % 3 === 2) {
      b.blob([0, 0.2, 2.9], 1, 0.8, "#e2c07a", 0.3);
    } else {
      const leaf = load % 3 ? LEAVES[3] : "#d98a3a";
      quad(
        b,
        [
          [0, -1.6, 2.2],
          [0.2, 0.2, 5],
          [0, 2, 3.4],
          [-0.2, 0.6, 2],
        ],
        leaf
      );
    }
  }, 5 + load);
}
