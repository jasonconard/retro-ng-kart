import { type BufferGeometry, Color } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { CELESTE, STARGAZERS } from "./orrery-folk";
import {
  CAMPFIRE,
  CONSTELLATIONS,
  DIAL,
  DOME,
  DOORS,
  DOOR_HALF,
  LAMPS,
  LAMP_TALL,
  LEVEL,
  METEORS,
  type Meteor,
  PARAPET,
  PARAPET_TALL,
  PLANETS,
  RAIL_TALL,
  RING_CUTS,
  RING_RAIL,
  type Planet,
  RING,
  RING_LAMPS,
  RING_PIERS,
  RUNWAY,
  SCOPE,
  SPYGLASSES,
  STARS,
  STAR_R,
  SUN,
  type Spot,
  TENTS,
  TENT_R,
  around,
  ringZ,
  runwayZ,
} from "./orrery-layout";

/**
 * Le Grand Planétaire, modelé (orrery-layout.ts) : cuivre, laiton et ardoise. Repère : SUN, x
 * vers l'est, y vers le nord, z au-dessus de la mer. Ce qui tourne a son maillage : la tête de
 * la coupole (autour de DOME), le bras de chaque planète (autour du soleil, tendu vers +x), la
 * boule de celles qui roulent. `far` : le modèle de loin.
 */

const COPPER = ["#c4744a", "#b7683f", "#cf8155", "#bd6e45"];
const PATINA = ["#6fae9b", "#7dbba6", "#639f8e"];
const BRASS = ["#d9a94a", "#cd9c3f", "#e3b65a"];
const BRASS_DARK = "#9a702b";
const SLATE = ["#2b3563", "#313c6d", "#262f59"];
const SLATE_LIGHT = "#45528c";
const IVORY = ["#efe4cb", "#e6d9bc", "#f4ebd6"];
const STONE = ["#b9b2a4", "#aaa396", "#c4bdae"];
const STONE_DARK = "#8b857a";
const WOOD = ["#a87a4c", "#9b6e42", "#b58757"];
const WOOD_DARK = "#6b4a30";
const LAMP = "#ffd98a";
const IRON = "#454a58";
const DARK = "#232a45";
const GOLD = "#ffd257";
const PALE = "#cfc7a8";
const BLUE = "#8fd0ff";
const TENT_CLOTH: readonly (readonly [string, string])[] = [
  ["#e8743b", "#f7ecd0"],
  ["#3f8f9c", "#f7ecd0"],
  ["#c9455b", "#f2c23e"],
  ["#5a62b0", "#cfe3f2"],
];
const FLAME = ["#ff9a34", "#ffd257", "#ff6d2a"];

export const WARM_HALO = new Color("#ffc068");
export const SUN_HALO = new Color("#ffa436");
export const STAR_HALO = new Color("#7fc4ff");
export const FIRE_HALO = new Color("#ff8f3d");
export const PLANET_HALOS = ["#b9b0ff", "#58c8ff", "#ff7d52", "#ffd08a"].map(
  (one) => new Color(one)
);

const here = (x: number, y: number, z: number): Vec => [
  x - SUN.x,
  SUN.y - y,
  z,
];
const polar = (r: number, a: number, z: number): Vec => {
  const [x, y] = around(r, a);
  return here(x, y, z);
};
const TAU = Math.PI * 2;

/** Pose ce qui vient d'être dessiné autour de l'origine en (x, y, z) */
function put(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  turn: number,
  size: number,
  draw: () => void
) {
  const from = b.vertexCount;
  draw();
  b.resize(from, size);
  b.turn(from, [0, 0, 0], turn);
  b.shift(from, x - SUN.x, SUN.y - y);
  b.lift(from, z);
}

/** Une couronne plate, `color` par secteur */
function band(
  b: LowPolyBuilder,
  r0: number,
  r1: number,
  z: number,
  cuts: number,
  color: (k: number) => string,
  from = 0,
  to = TAU
) {
  for (let k = 0; k < cuts; k++) {
    const [p, q] = [k, k + 1].map((n) => from + ((to - from) * n) / cuts);
    quad(
      b,
      [polar(r0, p, z), polar(r1, p, z), polar(r1, q, z), polar(r0, q, z)],
      color(k)
    );
  }
}

/** Une boule lisse, ses bandes d'un pôle à l'autre */
function ball(
  b: LowPolyBuilder,
  [cx, cy, cz]: Vec,
  r: number,
  rows: number,
  sides: number,
  color: (row: number, k: number) => string,
  bright = false
) {
  const at = (i: number, k: number): Vec => {
    const u = (i / rows) * Math.PI;
    const t = (k / sides) * TAU;
    return [
      cx + Math.sin(u) * Math.cos(t) * r,
      cy + Math.sin(u) * Math.sin(t) * r,
      cz + Math.cos(u) * r,
    ];
  };
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < sides; k++) {
      const [p, q, s, t] = [
        at(i, k),
        at(i + 1, k),
        at(i + 1, k + 1),
        at(i, k + 1),
      ];
      const c = color(i, k);
      if (i < rows - 1) {
        b.tri(p, q, s, c, false, bright);
      }
      if (i > 0) {
        b.tri(p, s, t, c, false, bright);
      }
    }
  }
}

function lantern(b: LowPolyBuilder, [x, y, z]: Vec, r: number) {
  b.blob([x, y, z], r, r * 1.2, LAMP, 0, true);
  b.prism([x, y, z + r], [x, y, z + r * 1.8], r * 1.1, r * 0.2, 6, BRASS_DARK);
}

// ---- Le cadran ----

/** Un trait sur le sol, de `p` à `q` */
function stroke(
  b: LowPolyBuilder,
  p: Spot,
  q: Spot,
  half: number,
  z: number,
  color: string,
  gap = 0
) {
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const [ux, uy] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
  const at = (t: number, v: number) =>
    here(p[0] + ux * t - uy * v, p[1] + uy * t + ux * v, z);
  quad(
    b,
    [
      at(gap, -half),
      at(long - gap, -half),
      at(long - gap, half),
      at(gap, half),
    ],
    color
  );
}

/** Le cadran : ardoise en douze maisons, semée d'étoiles, ses rails de laiton */
function dial(b: LowPolyBuilder) {
  const edges = [0, 26, 64, 100, DIAL - 6];
  for (let n = 0; n + 1 < edges.length; n++) {
    band(b, edges[n], edges[n + 1], LEVEL + 0.25, 48, (k) =>
      Math.floor(k / 4) % 2
        ? pick(SLATE, k + n)
        : pick([SLATE[1], SLATE_LIGHT], n + (k >> 2))
    );
  }
  band(b, DIAL - 6, DIAL, LEVEL + 0.3, 48, (k) => pick(BRASS, k));
  for (const { orbit } of PLANETS.slice(0, 3)) {
    band(b, orbit - 3.4, orbit + 3.4, LEVEL + 0.42, 60, () => BRASS_DARK);
    band(b, orbit - 2.4, orbit + 2.4, LEVEL + 0.55, 60, (k) => pick(BRASS, k));
  }
  // (les heures : un trait par maison, une rose au milieu)
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * TAU;
    stroke(
      b,
      around(k % 2 ? 122 : 106, a),
      around(DIAL - 6, a),
      k % 2 ? 0.6 : 1,
      LEVEL + 0.5,
      IVORY[0]
    );
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU;
    const long = k % 4 === 0 ? 36 : k % 2 === 0 ? 27 : 18;
    for (const s of [1, -1]) {
      b.tri(
        polar(0, 0, LEVEL + 0.6),
        polar(long, a, LEVEL + 0.6),
        polar(9, a + (s * TAU) / 32, LEVEL + 0.6),
        s > 0 ? IVORY[0] : BRASS[0]
      );
    }
  }
  // (de petites étoiles d'ivoire, jamais deux de la même taille)
  for (let k = 0; k < 70; k++) {
    const r = 30 + 92 * Math.abs(jitter(k, 1, 3));
    if (PLANETS.some(({ orbit }) => Math.abs(orbit - r) < 6)) {
      continue;
    }
    const [x, y] = around(r, k * 2.4);
    flatStar(
      b,
      x,
      y,
      0.7 + 1.1 * Math.abs(jitter(k, 2, 5)),
      LEVEL + 0.4,
      4,
      () => IVORY[1]
    );
  }
}

/** Une étoile à plat, à `n` branches */
function flatStar(
  b: LowPolyBuilder,
  x: number,
  y: number,
  r: number,
  z: number,
  n: number,
  color: (k: number) => string,
  bright = false,
  bulge = 0
) {
  const at = (k: number): Vec => {
    const a = (k / (2 * n)) * TAU - Math.PI / 2;
    const d = k % 2 ? r * 0.42 : r;
    return here(x + Math.cos(a) * d, y + Math.sin(a) * d, z);
  };
  for (let k = 0; k < 2 * n; k++) {
    b.tri(here(x, y, z + bulge), at(k + 1), at(k), color(k), true, bright);
  }
}

/** Le mât du soleil, son socle à degrés, ses colliers */
function mast(b: LowPolyBuilder) {
  const foot = (r: number, z0: number, z1: number, color: string) =>
    b.prism([0, 0, LEVEL + z0], [0, 0, LEVEL + z1], r, r, 12, color, BRASS[1]);
  foot(9.4, -1, 2.4, STONE_DARK);
  foot(7.2, 2.4, 4.4, IVORY[1]);
  b.prism([0, 0, LEVEL + 4], [0, 0, SUN.z], 3.4, 2.6, 8, BRASS_DARK);
  b.prism([0, 0, SUN.z], [0, 0, LEVEL + 82], 2.4, 1.6, 8, BRASS_DARK);
  b.prism([0, 0, LEVEL + 82], [0, 0, LEVEL + 92], 1.8, 0.1, 8, GOLD);
}

/** Le soleil : sa boule qui luit, ses rayons de laiton, un long et un court */
export const sunModel = (far = false): BufferGeometry =>
  lowPoly((b) => {
    const at: Vec = [0, 0, SUN.z];
    ball(
      b,
      at,
      SUN.r,
      far ? 5 : 9,
      far ? 8 : 16,
      (i, k) => pick([GOLD, "#ffc23f", "#ffdc74"], i * 2 + k),
      true
    );
    const rays = far ? 8 : 16;
    for (let k = 0; k < rays; k++) {
      const a = (k / rays) * TAU;
      const long = SUN.r + (k % 2 ? 7 : 13);
      const p = (d: number, off: number, z: number): Vec => [
        Math.cos(a) * d - Math.sin(a) * off,
        Math.sin(a) * d + Math.cos(a) * off,
        SUN.z + z,
      ];
      for (const s of [1, -1]) {
        b.tri(
          p(SUN.r - 1, 2.6 * s, 0),
          p(long, 0, 0),
          p(SUN.r - 1, 0, 1.6),
          BRASS[0],
          true
        );
        b.tri(
          p(SUN.r - 1, 2.6 * s, 0),
          p(long, 0, 0),
          p(SUN.r - 1, 0, -1.6),
          BRASS[1],
          true
        );
      }
    }
  }, 51);

/** Le bras d'une planète, tendu vers +x ; et la planète, si elle ne roule pas */
export const armModel = (one: Planet, far = false): BufferGeometry =>
  lowPoly((b) => {
    const { orbit, r, z, arm, rolls } = one;
    b.prism(
      [0, 0, arm - 1.6],
      [0, 0, arm + 1.6],
      5.2,
      5.2,
      far ? 5 : 10,
      BRASS[0]
    );
    const end = rolls ? orbit : orbit - r + 1;
    b.prism([3, 0, arm], [end, 0, arm], 1.3, 0.9, far ? 3 : 6, BRASS[1]);
    if (!far) {
      // (un contrepoids de l'autre côté, une bille à mi-bras)
      b.prism([-3, 0, arm], [-orbit * 0.24, 0, arm], 1.2, 0.8, 5, BRASS_DARK);
      b.blob([-orbit * 0.24, 0, arm], r * 0.3, r * 0.3, COPPER[0], 0.04);
      b.blob([orbit * 0.5, 0, arm], 2, 2, BRASS[2], 0);
    }
    if (rolls) {
      // (la fourche qui tient la boule par son essieu)
      b.prism(
        [orbit, 0, arm],
        [orbit, 0, z + r + 0.6],
        0.9,
        0.9,
        6,
        BRASS_DARK
      );
      for (const s of [1, -1]) {
        const x = orbit + s * (r + 0.9);
        b.prism(
          [orbit, 0, z + r + 0.9],
          [x, 0, z + r * 0.6],
          0.7,
          0.7,
          5,
          BRASS_DARK
        );
        b.prism([x, 0, z + r * 0.6], [x, 0, z], 0.7, 0.9, 5, BRASS_DARK);
      }
      return;
    }
    planet(b, one, [orbit, 0, z], far);
  }, 52);

const WORLDS: Record<string, readonly string[]> = {
  cendre: ["#b7a7a0", "#a08f8b", "#c8bab1", "#8d7d7c"],
  mer: ["#2f86c4", "#3a97d2", "#7cc56a", "#eef6f7"],
  rouille: ["#d2603f", "#b94f35", "#e27a52", "#a5452f"],
  geante: ["#e9c98d", "#d9a86a", "#f1dcaf", "#c98d58"],
};

/** Une planète : la mer a ses terres, la géante ses bandes et ses anneaux */
function planet(b: LowPolyBuilder, { id, r }: Planet, at: Vec, far: boolean) {
  const tints = WORLDS[id];
  const [rows, sides] = far ? [5, 8] : [10, 16];
  ball(b, at, r, rows, sides, (i, k) => {
    if (id === "geante") {
      return tints[[2, 0, 1, 0, 3, 0, 2, 1, 0, 2][i % 10]];
    }
    if (id === "mer") {
      if (i === 0 || i === rows - 1) {
        return tints[3];
      }
      return jitter(Math.floor(k / 2.6), Math.floor(i / 2), 7) > 0.15
        ? tints[2]
        : tints[(i + k) % 2];
    }
    return jitter(k, i, 9) > 0.45 ? tints[3] : tints[(i + (k >> 1)) % 3];
  });
  if (id !== "geante") {
    return;
  }
  // (ses anneaux, penchés)
  const [c, s] = [Math.cos(0.42), Math.sin(0.42)];
  const cuts = far ? 12 : 28;
  for (const [r0, r1, color] of [
    [1.32, 1.58, BRASS[2]],
    [1.63, 1.8, "#b98f5e"],
    [1.84, 2.05, IVORY[1]],
  ] as const) {
    for (let k = 0; k < cuts; k++) {
      const p = (d: number, n: number): Vec => {
        const t = (n / cuts) * TAU;
        const [u, v] = [Math.cos(t) * d * r, Math.sin(t) * d * r];
        return [at[0] + u, at[1] + v * c, at[2] + v * s];
      };
      quad(b, [p(r0, k), p(r1, k), p(r1, k + 1), p(r0, k + 1)], color);
    }
  }
}

/** La boule d'une planète qui roule, autour de son essieu (l'axe des x) */
export const ballModel = (one: Planet): BufferGeometry =>
  lowPoly((b) => planet(b, one, [0, 0, 0], false), 53);

// ---- L'anneau incliné, la piste ----

/** Une bande qui se roule : dessus en lames, liserés, flancs pleins jusqu'au sol s'il est bas */
function ribbon(
  b: LowPolyBuilder,
  cuts: number,
  edge: (k: number, side: number) => Vec,
  color: (k: number) => string,
  trim: string,
  solid: number
) {
  const mix = (p: Vec, q: Vec, t: number, dz = 0): Vec => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
    p[2] + (q[2] - p[2]) * t + dz,
  ];
  for (let k = 0; k < cuts; k++) {
    const [a, c] = [edge(k, 1), edge(k, -1)];
    const [d, e] = [edge(k + 1, 1), edge(k + 1, -1)];
    for (const [t0, t1, own] of [
      [0, 0.09, trim],
      [0.09, 0.91, color(k)],
      [0.91, 1, trim],
    ] as const) {
      quad(
        b,
        [mix(a, c, t0), mix(a, c, t1), mix(d, e, t1), mix(d, e, t0)],
        own
      );
    }
    const under = (p: Vec): number =>
      p[2] - LEVEL < solid ? LEVEL - 2 : p[2] - 2.6;
    for (const [p, q] of [
      [a, d],
      [e, c],
    ]) {
      // (le flanc : le même bas aux deux bouts, un seuil net là où il se détache du sol)
      const low = Math.min(under(p), under(q));
      const full = low < LEVEL;
      quad(
        b,
        [
          p,
          q,
          [q[0], q[1], full ? low : q[2] - 2.6],
          [p[0], p[1], full ? low : p[2] - 2.6],
        ],
        full ? pick(IVORY, k) : BRASS_DARK
      );
    }
    quad(
      b,
      [
        mix(a, c, 0, -2.6),
        mix(d, e, 0, -2.6),
        mix(d, e, 1, -2.6),
        mix(a, c, 1, -2.6),
      ],
      IRON
    );
  }
}

/** Sous cette hauteur, plein jusqu'au sol (hub-platforms.ts : trop bas pour passer dessous) */
const FULL_UNDER = 14;

function ring(b: LowPolyBuilder, far: boolean) {
  const cuts = far ? 28 : 96;
  const angle = (k: number) => RING.low + (k / cuts) * TAU;
  ribbon(
    b,
    cuts,
    (k, side) => polar(RING.r + side * RING.half, angle(k), ringZ(angle(k))),
    (k) =>
      far ? BRASS[0] : k % 8 === 0 ? IVORY[0] : pick(k & 8 ? COPPER : BRASS, k),
    BRASS_DARK,
    FULL_UNDER
  );
  // (ses piliers : deux pieds, une traverse, une boule en bas)
  for (const a of RING_PIERS) {
    const top = ringZ(a) - 2.4;
    for (const s of [1, -1]) {
      const p = polar(RING.r + s * (RING.half + 3), a, LEVEL - 1);
      const q = polar(RING.r + s * (RING.half - 1), a, top);
      b.prism(p, q, 1.8, 1.4, far ? 4 : 7, IRON);
      if (!far) {
        b.prism(
          [p[0], p[1], LEVEL - 1],
          [p[0], p[1], LEVEL + 2],
          3,
          2.2,
          8,
          BRASS[1]
        );
      }
    }
    b.prism(
      polar(RING.r - RING.half, a, top - 2),
      polar(RING.r + RING.half, a, top - 2),
      1.1,
      1.1,
      5,
      IRON
    );
  }
  // (la rambarde du dehors : une main courante de cuivre, ses poteaux)
  const [first, last] = RING_RAIL;
  const step = far ? 8 : 2;
  for (let k = first; k < last; k += step) {
    const at = (n: number, up: number) =>
      polar(
        RING.r + RING.half + 1,
        RING.low + (n / RING_CUTS) * TAU,
        ringZ(RING.low + (n / RING_CUTS) * TAU) + up
      );
    b.prism(at(k, RAIL_TALL), at(k + step, RAIL_TALL), 0.8, 0.8, 5, COPPER[0]);
    if (!far) {
      b.prism(
        at(k, RAIL_TALL / 2),
        at(k + step, RAIL_TALL / 2),
        0.35,
        0.35,
        4,
        BRASS[1]
      );
      b.prism(at(k, -2), at(k, RAIL_TALL + 0.6), 0.7, 0.6, 5, IVORY[0]);
      if (k + step >= last) {
        b.prism(at(last, -2), at(last, RAIL_TALL + 0.6), 0.7, 0.6, 5, IVORY[0]);
      }
    }
  }
  if (far) {
    return;
  }
  for (const [x, y, z] of RING_LAMPS) {
    b.blob(here(x, y, z), 0.9, 0.9, LAMP, 0, true);
  }
  // (là où l'on y monte : des chevrons au sol, de part et d'autre)
  for (const s of [1, -1]) {
    for (const n of s > 0 ? [0, 1, 2] : [0]) {
      const r = RING.r + s * (RING.half + 8 + n * 8);
      for (const da of [-0.17, 0, 0.17]) {
        const tip = polar(r - s * 4, RING.low + da, LEVEL + 0.5);
        for (const w of [1, -1]) {
          const out = polar(
            r + s * 1.5,
            RING.low + da + (w * 7) / r,
            LEVEL + 0.5
          );
          const back = polar(
            r + s * 4.5,
            RING.low + da + (w * 7) / r,
            LEVEL + 0.5
          );
          const root = polar(r - s, RING.low + da, LEVEL + 0.5);
          quad(b, [tip, out, back, root], pick([GOLD, BRASS[0], BRASS[1]], n));
        }
      }
    }
  }
}

/** La piste d'envol : planches, chevrons, deux mâts et leurs fanions, la manche à air */
function runway(b: LowPolyBuilder, far: boolean) {
  const { from, way, long, half } = RUNWAY;
  const at = (t: number, v: number, dz = 0): Vec =>
    here(
      from[0] + way[0] * long * t - way[1] * v,
      from[1] + way[1] * long * t + way[0] * v,
      runwayZ(t) + dz
    );
  const cuts = far ? 5 : 30;
  ribbon(
    b,
    cuts,
    (k, side) => at(k / cuts, -side * half),
    (k) => pick(WOOD, k),
    BRASS_DARK,
    FULL_UNDER
  );
  if (far) {
    return;
  }
  for (const v of [-half + 1.5, half - 1.5]) {
    for (const t of [0.86, 0.985]) {
      const top = at(t, v, -2);
      b.prism([top[0], top[1], LEVEL - 14], top, 1.4, 1.2, 6, WOOD_DARK);
    }
  }
  b.prism(
    at(0.985, -half + 2, -4),
    at(0.86, half - 2, -4),
    0.7,
    0.7,
    5,
    WOOD_DARK
  );
  for (const t of [0.2, 0.42, 0.64, 0.86]) {
    for (const s of [1, -1]) {
      quad(
        b,
        [
          at(t + 0.05, 0, 0.3),
          at(t, s * 9, 0.3),
          at(t - 0.035, s * 9, 0.3),
          at(t + 0.015, 0, 0.3),
        ],
        t > 0.8 ? "#e8574a" : IVORY[0]
      );
    }
  }
  for (const s of [1, -1]) {
    const foot = at(0.97, s * (half + 3), 0);
    const top: Vec = [foot[0], foot[1], LEVEL + RUNWAY.rise + 26];
    b.prism([foot[0], foot[1], LEVEL - 14], top, 1, 0.7, 6, IVORY[1]);
    b.blob(top, 1.6, 1.6, LAMP, 0, true);
    // (une manche à air d'un côté, un long fanion de l'autre, vers le large)
    for (let k = 0; k < 5; k++) {
      const wide = (n: number) => (s > 0 ? 2.8 - n * 0.35 : 3.6 - n * 0.72);
      const p = (n: number, v: number): Vec => [
        top[0] + 5 * n * way[0],
        top[1] - 5 * n * way[1] + n * 0.8,
        top[2] - 5 - n * n * 0.25 + v,
      ];
      const color = k % 2 ? IVORY[0] : s > 0 ? "#e8743b" : "#3f8f9c";
      if (s > 0) {
        b.prism(p(k, 0), p(k + 1, 0), wide(k), wide(k + 1), 7, color);
      } else {
        quad(
          b,
          [
            p(k, wide(k)),
            p(k + 1, wide(k + 1)),
            p(k + 1, -wide(k + 1)),
            p(k, -wide(k)),
          ],
          color
        );
      }
    }
  }
}

// ---- La coupole ----

const domeAt = (r: number, a: number, z: number): Vec =>
  here(DOME.x + r * Math.cos(a), DOME.y + r * Math.sin(a), z);
/** Un secteur dans une porte ? */
const inDoor = (a: number) =>
  DOORS.some(
    (door) =>
      Math.abs(Math.atan2(Math.sin(a - door), Math.cos(a - door))) < DOOR_HALF
  );

/** Le tambour : ses murs d'ivoire, ses portes hautes, ses fenêtres rondes, son balcon */
function drum(b: LowPolyBuilder, far: boolean) {
  const cuts = far ? 16 : 48;
  const base = LEVEL - 4;
  const top = LEVEL + DOME.wall;
  const [out, into] = [DOME.r, DOME.r - 4];
  const wall = (
    r: number,
    p: number,
    q: number,
    z0: number,
    z1: number,
    color: string
  ) =>
    quad(
      b,
      [domeAt(r, p, z0), domeAt(r, q, z0), domeAt(r, q, z1), domeAt(r, p, z1)],
      color
    );
  for (let k = 0; k < cuts; k++) {
    const [p, q] = [k, k + 1].map((n) => (n / cuts) * TAU);
    const open = !far && inDoor((p + q) / 2);
    const foot = open ? LEVEL + DOME.door : base;
    wall(out, p, q, foot, top - 6, pick(IVORY, k * 7));
    wall(out + 0.8, p, q, top - 6, top - 3, BRASS[k % 3]);
    wall(out + 1.6, p, q, top - 3, top + 1, COPPER[k % 4]);
    quad(
      b,
      [
        domeAt(into, p, top + 1),
        domeAt(into, q, top + 1),
        domeAt(out + 1.6, q, top + 1),
        domeAt(out + 1.6, p, top + 1),
      ],
      BRASS_DARK
    );
    if (far) {
      continue;
    }
    wall(into, p, q, foot, top + 1, open ? BRASS_DARK : DARK);
    if (open) {
      quad(
        b,
        [
          domeAt(into, p, foot),
          domeAt(into, q, foot),
          domeAt(out, q, foot),
          domeAt(out, p, foot),
        ],
        BRASS_DARK
      );
    } else {
      wall(out + 0.7, p, q, base, LEVEL + 4, STONE_DARK);
      quad(
        b,
        [
          domeAt(out, p, LEVEL + 4),
          domeAt(out, q, LEVEL + 4),
          domeAt(out + 0.7, q, LEVEL + 4),
          domeAt(out + 0.7, p, LEVEL + 4),
        ],
        STONE[0]
      );
      // (la carte du ciel, dedans : des étoiles qui luisent)
      for (let n = 0; n < 2; n++) {
        const a = p + (q - p) * (0.5 + 0.3 * jitter(k, n, 4));
        const z = LEVEL + 15 + 13 * jitter(k, n, 8);
        const s = 0.5 + 0.35 * Math.abs(jitter(k, n, 2));
        const d = into - 0.3;
        b.tri(
          domeAt(d, a - s / d, z),
          domeAt(d, a + s / d, z),
          domeAt(d, a, z + s * 1.7),
          n ? LAMP : BLUE,
          true,
          true
        );
        b.tri(
          domeAt(d, a - s / d, z + s),
          domeAt(d, a + s / d, z + s),
          domeAt(d, a, z - s * 0.7),
          n ? LAMP : BLUE,
          true,
          true
        );
      }
    }
  }
  if (far) {
    return;
  }
  // (les montants et le linteau d'une porte, une étoile au-dessus)
  for (const door of DOORS) {
    for (const s of [1, -1]) {
      const a = door + s * DOOR_HALF;
      b.prism(
        domeAt(out - 2, a, base),
        domeAt(out - 2, a, LEVEL + DOME.door + 3),
        2.8,
        2.4,
        8,
        COPPER[0]
      );
      b.blob(
        domeAt(out - 2, a, LEVEL + DOME.door + 4.4),
        2.2,
        2.2,
        BRASS[0],
        0
      );
    }
    const [x, z] = [out + 0.6, LEVEL + DOME.door + 5.4];
    for (let k = 0; k < 10; k++) {
      const p = (n: number): Vec => {
        const t = (n / 10) * TAU + Math.PI / 2;
        const d = n % 2 ? 1.4 : 3.4;
        return domeAt(x, door + (Math.cos(t) * d) / x, z + Math.sin(t) * d);
      };
      b.tri(domeAt(x, door, z), p(k), p(k + 1), GOLD, true, true);
    }
  }
  // (de hautes fenêtres rondes, éclairées, sur le mur du nord et entre les portes)
  for (const a of [
    Math.PI / 4,
    (3 * Math.PI) / 4,
    3.75,
    4.25,
    4.712,
    5.17,
    5.67,
  ]) {
    const d = out + 0.35;
    for (let k = 0; k < 10; k++) {
      const p = (n: number, r: number, more: number): Vec => {
        const t = (n / 10) * TAU;
        return domeAt(
          d + more,
          a + (Math.cos(t) * r) / d,
          LEVEL + 17 + Math.sin(t) * r
        );
      };
      b.tri(p(0, 0, 0.1), p(k, 4, 0.1), p(k + 1, 4, 0.1), LAMP, true, true);
      quad(
        b,
        [p(k, 4, 0.2), p(k, 5.2, 0.2), p(k + 1, 5.2, 0.2), p(k + 1, 4, 0.2)],
        COPPER[3]
      );
    }
  }
  // (le sol : une rose de laiton ; le pied de la lunette et ses engrenages)
  for (let k = 0; k < 32; k++) {
    const [p, q] = [(k / 32) * TAU, ((k + 1) / 32) * TAU];
    for (const [r0, r1, c] of [
      [0, 24, pick([SLATE[0], SLATE_LIGHT], k >> 1)],
      [24, 27, BRASS[k % 3]],
      [27, into + 1, pick(IVORY, k >> 1)],
    ] as const) {
      quad(
        b,
        [
          domeAt(r0, p, LEVEL + 0.35),
          domeAt(r0, q, LEVEL + 0.35),
          domeAt(r1, q, LEVEL + 0.35),
          domeAt(r1, p, LEVEL + 0.35),
        ],
        c
      );
    }
  }
  const pier = (
    r0: number,
    r1: number,
    z0: number,
    z1: number,
    n: number,
    c: string
  ) =>
    b.prism(
      domeAt(0, 0, LEVEL + z0),
      domeAt(0, 0, LEVEL + z1),
      r0,
      r1,
      n,
      c,
      BRASS[1]
    );
  pier(8, 7, -1, 3, 12, STONE_DARK);
  pier(5, 4, 3, 26, 10, IRON);
  pier(11, 11, 26, 28, 18, BRASS[0]);
  pier(6, 5, 28, 34, 12, COPPER[0]);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.3;
    b.prism(
      domeAt(into - 1, a, LEVEL + 25),
      domeAt(into - 5, a, LEVEL + 24),
      0.5,
      0.5,
      4,
      BRASS_DARK
    );
    lantern(b, domeAt(into - 5.5, a, LEVEL + 22), 1.4);
  }
}

/**
 * La tête de la coupole, autour de son axe (le milieu du tambour à l'origine) : la calotte de
 * cuivre fendue vers +x, la lunette géante qui en sort
 */
export const headModel = (far = false): BufferGeometry =>
  lowPoly((b) => {
    const [sides, rows] = far ? [9, 3] : [36, 9];
    const r = DOME.r + 0.6;
    const low = LEVEL + DOME.wall + 1;
    const gap = Math.PI / 9;
    const at = (a: number, i: number, more = 0): Vec => {
      const u = (i / rows) * (Math.PI / 2);
      return [
        Math.cos(a) * Math.cos(u) * (r + more),
        Math.sin(a) * Math.cos(u) * (r + more),
        low + Math.sin(u) * (r + more) * 0.94,
      ];
    };
    for (let k = 0; k < sides; k++) {
      const [p, q] = [k, k + 1].map((n) => gap + ((TAU - 2 * gap) * n) / sides);
      for (let i = 0; i < rows; i++) {
        // (le vert-de-gris coule du bas, par langues)
        const worn = !far && i < 2 + 1.9 * jitter(k, 3, 6);
        const c = worn ? pick(PATINA, k + i) : pick(COPPER, k * 3 + i);
        quad(b, [at(p, i), at(q, i), at(q, i + 1), at(p, i + 1)], c);
        if (!far && k % 4 === 0) {
          const w = 0.012;
          quad(
            b,
            [
              at(p - w, i, 0.7),
              at(p + w, i, 0.7),
              at(p + w, i + 1, 0.7),
              at(p - w, i + 1, 0.7),
            ],
            BRASS[0]
          );
        }
      }
    }
    // (les deux rails de la fente, son volet levé, la boule du faîte)
    if (!far) {
      for (const s of [1, -1]) {
        for (let i = 0; i < rows; i++) {
          b.prism(
            at(s * gap, i, 0.8),
            at(s * gap, i + 1, 0.8),
            1.5,
            1.4,
            6,
            BRASS[1]
          );
        }
      }
      for (let i = 5; i < rows; i++) {
        quad(
          b,
          [
            at(-gap, i, 2.4),
            at(gap, i, 2.4),
            at(gap, i + 1, 2.4),
            at(-gap, i + 1, 2.4),
          ],
          COPPER[i % 4]
        );
      }
    }
    const crown = low + r * 0.94;
    b.prism([0, 0, crown - 1], [0, 0, crown + 4], 5, 2.4, 8, BRASS[0]);
    b.blob([0, 0, crown + 6], 3, 3, GOLD, 0, true);
    // La lunette : trois tubes, ses bagues, son verre, l'œilleton
    const [c, s] = [Math.cos(SCOPE.rise), Math.sin(SCOPE.rise)];
    const on = (t: number, v = 0, up = 0): Vec => [
      t * c - up * s,
      v,
      LEVEL + SCOPE.z + t * s + up * c,
    ];
    const n = far ? 6 : 14;
    b.prism(on(-SCOPE.back), on(24), 6, 7.4, n, IVORY[0]);
    b.prism(on(20), on(66), 8.6, 9.4, n, COPPER[1]);
    b.prism(on(62), on(SCOPE.long), 10.4, 12, n, IVORY[2], DARK);
    if (far) {
      return;
    }
    for (const [t, w, ra] of [
      [-SCOPE.back, 3, 7],
      [20, 3, 9.8],
      [42, 2.4, 10],
      [62, 3.4, 11.4],
      [84, 2.2, 12],
      [SCOPE.long - 4, 5, 13],
    ]) {
      b.prism(on(t), on(t + w), ra, ra, n, BRASS[0]);
    }
    const glass = SCOPE.long + 1.2;
    for (let k = 0; k < n; k++) {
      const p = (m: number, d: number, t: number): Vec => {
        const a = (m / n) * TAU;
        return on(t, Math.cos(a) * d, Math.sin(a) * d);
      };
      b.tri(
        on(glass + 1.4),
        p(k, 10.4, glass),
        p(k + 1, 10.4, glass),
        k % 3 ? BLUE : "#d5efff",
        true,
        true
      );
    }
    b.prism(on(-SCOPE.back), on(-SCOPE.back - 7), 3, 2.2, 10, BRASS_DARK);
    b.prism(on(-10, 0, 9), on(20, 0, 10), 1.4, 1.8, 8, BRASS[1]);
    // (les bras qui la portent, une roue dentée de chaque côté)
    for (const v of [1, -1]) {
      b.prism(
        [0, v * 9, LEVEL + 30],
        [0, v * 8.6, LEVEL + SCOPE.z + 1],
        2.4,
        2,
        6,
        IRON
      );
      b.prism(
        [0, v * 8.4, LEVEL + SCOPE.z],
        [0, v * 10.4, LEVEL + SCOPE.z],
        5,
        5,
        12,
        BRASS[0]
      );
    }
    b.prism([0, 0, LEVEL + 29], [0, 0, LEVEL + 31], 10.4, 10.4, 16, COPPER[2]);
  }, 54);

// ---- Le bord de la terrasse ----

/** Le muret de la falaise : pierres et bornes ; il s'enfonce, le sol n'est jamais droit */
function parapet(b: LowPolyBuilder) {
  for (let k = 0; k < PARAPET.length; k++) {
    const [x, y, z] = PARAPET[k];
    b.prism(
      here(x, y, z - 10),
      here(x, y, z + PARAPET_TALL + 1.4),
      2.2,
      2,
      6,
      STONE[k % 3],
      IVORY[0]
    );
    if (k % 3 === 1) {
      lantern(b, here(x, y, z + PARAPET_TALL + 3), 1.2);
    }
    const next = PARAPET[k + 1];
    if (!next) {
      continue;
    }
    const long = Math.hypot(next[0] - x, next[1] - y);
    const [nx, ny] = [-(next[1] - y) / long, (next[0] - x) / long];
    const parts = 4;
    for (let n = 0; n < parts; n++) {
      const at = (t: number, v: number, up: number): Vec =>
        here(
          x + (next[0] - x) * t + nx * v,
          y + (next[1] - y) * t + ny * v,
          z + (next[2] - z) * t + up
        );
      const [p, q] = [n / parts, (n + 1) / parts];
      const w = 1.5 + 0.2 * jitter(k, n, 5);
      const up = PARAPET_TALL - 1 + 0.5 * jitter(k, n, 6);
      const c = pick(STONE, k * 5 + n * 3);
      quad(b, [at(p, w, -9), at(q, w, -9), at(q, w, up), at(p, w, up)], c);
      quad(b, [at(q, -w, -9), at(p, -w, -9), at(p, -w, up), at(q, -w, up)], c);
      quad(
        b,
        [at(p, w, up), at(q, w, up), at(q, -w, up), at(p, -w, up)],
        IVORY[(k + n) % 3]
      );
    }
  }
}

/** Une lunette sur son trépied, son bout vers le ciel et vers +y */
function spyglass(b: LowPolyBuilder) {
  const top: Vec = [0, 0, 4.4];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.5;
    b.prism(
      [Math.cos(a) * 2, Math.sin(a) * 2, 0],
      top,
      0.2,
      0.25,
      4,
      WOOD_DARK
    );
  }
  b.prism([0, -2.6, 3.4], [0, 1, 5.2], 0.5, 0.62, 8, BRASS[1]);
  b.prism([0, 0.8, 5.1], [0, 4, 6.7], 0.78, 0.9, 8, COPPER[0], BLUE);
}

/** Une tente ronde à quartiers de deux couleurs, sa porte vers -y */
function tent(b: LowPolyBuilder, [main, stripe]: readonly [string, string]) {
  const [sides, rows] = [12, 4];
  const at = (k: number, i: number): Vec => {
    const a = ((k + 0.5) / sides) * TAU - Math.PI / 2;
    const u = (i / rows) * (Math.PI / 2);
    return [
      Math.cos(a) * Math.cos(u) * TENT_R,
      Math.sin(a) * Math.cos(u) * TENT_R,
      Math.sin(u) * 9 - 0.4,
    ];
  };
  for (let k = 0; k < sides; k++) {
    for (let i = 0; i < rows; i++) {
      // (la porte : le quartier de devant, ouvert en bas, une lumière dedans)
      const door = k === sides - 1 && i < 2;
      const c = door ? "#ffcf80" : (k >> 1) % 2 ? stripe : main;
      const [p, q, r, s] = [
        at(k, i),
        at(k + 1, i),
        at(k + 1, i + 1),
        at(k, i + 1),
      ];
      b.tri(p, q, r, c, false, door);
      b.tri(p, r, s, c, false, door);
    }
  }
  for (const k of [0, 3, 6, 9]) {
    const [p, q] = [at(k, 1), at(k, 0)];
    b.prism(p, [q[0] * 1.35, q[1] * 1.35, 0], 0.14, 0.14, 3, IVORY[0]);
  }
}

/** Le campement, les lampes, ceux qui sont là, les lunettes */
function camp(b: LowPolyBuilder) {
  for (const { x, y, turn, size, look } of TENTS) {
    put(b, x, y, LEVEL, turn, size, () => tent(b, TENT_CLOTH[look]));
  }
  put(b, CAMPFIRE.x, CAMPFIRE.y, LEVEL, 0, 1, () => {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      b.blob(
        [Math.cos(a) * 4, Math.sin(a) * 4, 0.4],
        1.1,
        0.9,
        pick(STONE, k),
        0.2
      );
    }
    for (const a of [0.2, 2.3, 4.4]) {
      b.prism(
        [Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0.3],
        [0, 0, 2.4],
        0.5,
        0.4,
        5,
        WOOD_DARK
      );
    }
  });
  // (des rondins pour s'asseoir, une couverture et ses cartes du ciel)
  for (const [x, y, turn] of [
    [20_012, 1512, 0.7],
    [20_050, 1492, -1],
    [20_030, 1484, 0.1],
  ]) {
    put(b, x, y, LEVEL, turn, 1, () =>
      b.prism([-5, 0, 0.9], [5, 0, 0.9], 1.1, 1, 7, WOOD_DARK, WOOD[2])
    );
  }
  for (const [x, y, turn, k] of [
    [20_060, 1534, 0.4, 1],
    [20_120, 1526, -0.5, 3],
    [20_450, 1668, 0.2, 2],
  ]) {
    put(b, x, y, LEVEL, turn, 1, () => {
      const flat = (w: number, d: number, z: number, c: string) =>
        quad(
          b,
          [
            [-w, -d, z],
            [w, -d, z],
            [w, d, z],
            [-w, d, z],
          ],
          c
        );
      flat(7, 5, 0.4, TENT_CLOTH[k][0]);
      flat(6, 4, 0.55, TENT_CLOTH[k][1]);
      flat(3, 2, 0.7, SLATE_LIGHT);
      b.box([4.4, 2, 0.6], 2.2, 1.6, 1.6, 0.3, WOOD[1]);
    });
  }
  for (const [x, y, turn] of SPYGLASSES) {
    put(b, x, y, LEVEL, turn, 1.15, () => spyglass(b));
  }
  for (const { x, y, turn, size, look } of [CELESTE, ...STARGAZERS]) {
    put(b, x, y, LEVEL, turn, size, () => villagerModel(b, look));
  }
  for (const [x, y] of LAMPS) {
    b.prism(
      here(x, y, LEVEL - 2),
      here(x, y, LEVEL + 2),
      1.4,
      0.9,
      6,
      STONE_DARK
    );
    b.prism(
      here(x, y, LEVEL + 2),
      here(x, y, LEVEL + LAMP_TALL - 1),
      0.5,
      0.4,
      5,
      IRON
    );
    lantern(b, here(x, y, LEVEL + LAMP_TALL), 1.5);
  }
}

/** Une météorite : ses blocs sombres soudés, ses veines qui luisent */
function meteor(b: LowPolyBuilder, { x, y, r, z }: Meteor, n: number) {
  const ROCK = ["#4a4250", "#574d5c", "#3f3846"];
  b.blob(here(x, y, z + r * 0.35), r, r * 0.95, ROCK[n % 3], 0.2);
  b.blob(
    here(x + r * 0.55, y + r * 0.3, z + r * 0.2),
    r * 0.6,
    r * 0.6,
    ROCK[(n + 1) % 3],
    0.25
  );
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4 + n;
    const [u, up] = [r * 0.86, z + r * (0.35 + 0.35 * jitter(k, n, 3))];
    b.blob(
      here(x + Math.cos(a) * u, y + Math.sin(a) * u, up),
      r * 0.15,
      r * 0.3,
      k % 2 ? BLUE : "#b48cff",
      0.3,
      true
    );
  }
  for (let k = 0; k < 9; k++) {
    const [a, d] = [
      k * 2.4 + n * 0.7,
      r * (1.5 + 0.6 * Math.abs(jitter(k, n, 9))),
    ];
    b.blob(
      here(x + Math.cos(a) * d, y + Math.sin(a) * d, z + 0.6),
      1.1 + jitter(k, n, 2) * 0.5,
      1,
      ROCK[k % 3],
      0.3
    );
  }
}

/** Les petites constellations : une pierre par étoile, un trait de laiton entre elles */
function constellations(b: LowPolyBuilder) {
  for (const { points, links } of CONSTELLATIONS) {
    for (const [p, q] of links) {
      stroke(b, points[p], points[q], 0.7, LEVEL + 0.4, BRASS[0], 4);
    }
    for (const [k, [x, y]] of points.entries()) {
      flatStar(b, x, y, 3.6, LEVEL + 0.5, 4, () => IVORY[1]);
      b.blob(
        here(x, y, LEVEL + 0.5),
        1.3 + (k % 2) * 0.4,
        1.2,
        BLUE,
        0.15,
        true
      );
    }
  }
  // (la Grande Casserole : son dessin, ses sept étoiles de pierre)
  for (let k = 0; k < STARS.length; k++) {
    const next = STARS[k + 1] ?? STARS[3];
    stroke(b, STARS[k], next, 1.1, LEVEL + 0.4, BRASS[1], STAR_R + 3);
    const [x, y] = STARS[k];
    for (let n = 0; n < 20; n++) {
      const at = (m: number, d: number) =>
        here(
          x + Math.cos((m / 20) * TAU) * d,
          y + Math.sin((m / 20) * TAU) * d,
          LEVEL + 0.45
        );
      quad(
        b,
        [at(n, 0), at(n, STAR_R + 1), at(n + 1, STAR_R + 1), at(n + 1, 0)],
        SLATE[n % 3]
      );
      quad(
        b,
        [
          at(n, STAR_R + 1),
          at(n, STAR_R + 2.2),
          at(n + 1, STAR_R + 2.2),
          at(n + 1, STAR_R + 1),
        ],
        BRASS[0]
      );
    }
    flatStar(b, x, y, STAR_R, LEVEL + 0.62, 5, (n) =>
      n % 2 ? PALE : IVORY[1]
    );
  }
}

/** Tout ce qui ne bouge pas, de près */
export const groundsModel = (): BufferGeometry =>
  lowPoly((b) => {
    dial(b);
    mast(b);
    ring(b, false);
    runway(b, false);
    drum(b, false);
    constellations(b);
    parapet(b);
  }, 55);

/** Les petites choses : le campement, les gens, les lampes, les météorites */
export const campModel = (): BufferGeometry =>
  lowPoly((b) => {
    camp(b);
    for (const [n, one] of METEORS.entries()) {
      meteor(b, one, n);
    }
  }, 56);

/** De loin : l'anneau, le tambour, le mât, la piste */
export const farModel = (): BufferGeometry =>
  lowPoly((b) => {
    band(b, 0, DIAL, LEVEL + 0.4, 16, (k) => SLATE[k % 2]);
    b.prism([0, 0, LEVEL], [0, 0, LEVEL + 90], 3.4, 1.2, 5, BRASS_DARK);
    ring(b, true);
    runway(b, true);
    drum(b, true);
  }, 57);

/** Une étoile de la Casserole, allumée (à l'origine) */
export const litStarModel = (): BufferGeometry =>
  lowPoly(
    (b) =>
      flatStar(
        b,
        SUN.x,
        SUN.y,
        STAR_R,
        0.8,
        5,
        (k) => (k % 2 ? GOLD : "#fff0b0"),
        true,
        1.2
      ),
    58
  );

/** La flamme du feu */
export const flameModel = (): BufferGeometry =>
  lowPoly((b) => {
    b.blob([0, 0, 2.6], 1.8, 2.8, FLAME[0], 0.3, true);
    b.blob([0.3, 0.2, 2.6], 1.1, 2.1, FLAME[1], 0.3, true);
    b.blob([-0.8, 0.5, 4.2], 0.7, 1.9, FLAME[2], 0.3, true);
  }, 59);
