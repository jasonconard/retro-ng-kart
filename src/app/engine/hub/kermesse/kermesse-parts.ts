import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { pick } from "../progression/climb-models";

/**
 * Les pièces dont la kermesse est bricolée : pneus peints, planches, tôle, fanions,
 * ampoules, lettres de bois. Chacune se pose dans un cadre (kermesse-models.ts).
 */

export const TAU = Math.PI * 2;
export const RED = "#d8453a";
export const CREAM = "#f7efdc";
export const YELLOW = "#ecb732";
export const WOOD = ["#a4713f", "#956537", "#b07c48"];
export const WOOD_DARK = "#6b4526";
export const TIN = ["#a9b8bb", "#9aaaae", "#b6c4c6"];
export const RUST = ["#b0693f", "#a05c36"];
export const RUBBER = "#33343c";
export const RUBBER_DARK = "#26272e";
/** La peinture des pneus et des toiles */
export const PAINTS = [
  "#d8453a",
  "#2f7fc2",
  "#ecb732",
  "#3f9a5b",
  "#8a56b8",
  "#ef7d3c",
  "#e0699a",
];
export const BULBS = ["#ffe2a0", "#ffb84a", "#ff8a6a", "#8fd6ff", "#b6f08a"];

/** (u le long, v à droite, z) d'un cadre, vers le repère du modèle (x est, y nord) */
export type Frame = (u: number, v: number, z: number) => Vec;

/** Une facette tournée vers dehors : loin de `core`, le milieu de la pièce */
export function face(
  b: LowPolyBuilder,
  p: readonly Vec[],
  core: Vec,
  color: string,
  bright = false
) {
  const [o, q, r] = p;
  const [ax, ay, az] = [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
  const [bx, by, bz] = [r[0] - o[0], r[1] - o[1], r[2] - o[2]];
  const out =
    (ay * bz - az * by) * (o[0] - core[0]) +
    (az * bx - ax * bz) * (o[1] - core[1]) +
    (ax * by - ay * bx) * (o[2] - core[2]);
  const side = out >= 0 ? p : [...p].reverse();
  for (let k = 1; k + 1 < side.length; k++) {
    b.tri(side[0], side[k], side[k + 1], color, false, bright);
  }
}

/** Un pavé dans un cadre, fermé */
export function slab(
  b: LowPolyBuilder,
  at: Frame,
  [u0, u1]: readonly [number, number],
  [v0, v1]: readonly [number, number],
  [z0, z1]: readonly [number, number],
  color: string,
  top = color
) {
  const core = at((u0 + u1) / 2, (v0 + v1) / 2, (z0 + z1) / 2);
  const c = [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ] as const;
  for (let k = 0; k < 4; k++) {
    const [p, q] = [c[k], c[(k + 1) % 4]];
    face(
      b,
      [at(...p, z0), at(...q, z0), at(...q, z1), at(...p, z1)],
      core,
      color
    );
  }
  face(
    b,
    c.map((p) => at(...p, z1)),
    core,
    top
  );
  face(
    b,
    c.map((p) => at(...p, z0)),
    core,
    color
  );
}

export const bar = (
  b: LowPolyBuilder,
  p: Vec,
  q: Vec,
  r: number,
  color: string,
  sides = 4
) => b.prism(p, q, r, r, sides, color, color, true);

/** Une ampoule : deux facettes croisées et une à plat, vues de partout */
export function bulb(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  size: number,
  color: string
) {
  for (const [u, v] of [
    [size, 0],
    [0, size],
  ]) {
    b.tri(
      [x - u, y - v, z],
      [x + u, y + v, z],
      [x, y, z + 1.7 * size],
      color,
      true,
      true
    );
  }
  b.tri(
    [x - size, y - size, z],
    [x + size, y - size, z],
    [x, y + size, z],
    color,
    true,
    true
  );
}

/**
 * Un pneu : son milieu, son rayon, sa largeur ; `axis`, ce autour de quoi il tourne (à
 * plat : z). Le flanc est peint, la bande de roulement noire, le trou se voit
 */
export function tyre(
  b: LowPolyBuilder,
  at: Frame,
  [u, v, z]: Vec,
  r: number,
  wide: number,
  axis: "u" | "v" | "z",
  paint: string,
  sides = 12,
  /** La bande de roulement peinte aussi (les piles qu'on voit de côté) */
  painted = false
) {
  const spot = (k: number, radius: number, off: number): Vec => {
    const a = (k / sides) * TAU;
    const [c, s] = [Math.cos(a) * radius, Math.sin(a) * radius];
    return axis === "z"
      ? at(u + c, v + s, z + off)
      : axis === "u"
        ? at(u + off, v + c, z + s)
        : at(u + c, v + off, z + s);
  };
  const [half, hole] = [wide / 2, r * 0.56];
  for (let k = 0; k < sides; k++) {
    const core = spot(k + 0.5, r * 0.78, 0);
    const strip = (
      r0: number,
      o0: number,
      r1: number,
      o1: number,
      color: string
    ) =>
      face(
        b,
        [
          spot(k, r0, o0),
          spot(k + 1, r0, o0),
          spot(k + 1, r1, o1),
          spot(k, r1, o1),
        ],
        core,
        color
      );
    strip(
      r,
      -half * 0.72,
      r,
      half * 0.72,
      painted ? paint : k % 2 ? RUBBER : RUBBER_DARK
    );
    for (const s of [-1, 1]) {
      strip(r, s * half * 0.72, r * 0.9, s * half, RUBBER);
      strip(r * 0.9, s * half, hole, s * half * 0.8, paint);
    }
    strip(hole, -half * 0.8, hole, half * 0.8, RUBBER_DARK);
  }
}

/** Une pile de pneus à plat */
export function pile(
  b: LowPolyBuilder,
  at: Frame,
  [u, v, z]: Vec,
  r: number,
  count: number,
  tint: number,
  sides = 12,
  wide = 5
) {
  for (let k = 0; k < count; k++) {
    // (jamais tout à fait d'aplomb)
    const off = 0.6 * Math.sin(k * 2.7 + tint);
    tyre(
      b,
      at,
      [u + off, v - off * 0.7, z + wide * (k + 0.5)],
      r,
      wide,
      "z",
      pick(PAINTS, tint + k * 2),
      sides,
      k % 2 === 0
    );
  }
}

/** Une planche clouée de travers entre deux points d'un même plan (u, z), à `v` */
export function plank(
  b: LowPolyBuilder,
  at: Frame,
  [u0, z0]: readonly [number, number],
  [u1, z1]: readonly [number, number],
  v: number,
  wide: number,
  color: string,
  thick = 1,
  bright = false
) {
  const long = Math.hypot(u1 - u0, z1 - z0) || 1;
  const [nu, nz] = [
    (-(z1 - z0) / long) * (wide / 2),
    ((u1 - u0) / long) * (wide / 2),
  ];
  const ring = [
    [u0 + nu, z0 + nz],
    [u1 + nu, z1 + nz],
    [u1 - nu, z1 - nz],
    [u0 - nu, z0 - nz],
  ];
  const core = at((u0 + u1) / 2, v, (z0 + z1) / 2);
  for (const s of [-1, 1]) {
    face(
      b,
      ring.map(([u, z]) => at(u, v + (s * thick) / 2, z)),
      core,
      color,
      bright
    );
  }
  for (let k = 0; k < 4; k++) {
    const [p, q] = [ring[k], ring[(k + 1) % 4]];
    face(
      b,
      [
        at(p[0], v - thick / 2, p[1]),
        at(q[0], v - thick / 2, q[1]),
        at(q[0], v + thick / 2, q[1]),
        at(p[0], v + thick / 2, p[1]),
      ],
      core,
      color,
      bright
    );
  }
}

/** Les lettres des enseignes : leurs traits sur une grille de 2 par 4 */
export const STROKES: Readonly<Record<string, string>> = {
  A: "00 03 14 23 20|02 22",
  B: "00 04 14 23 12 02|12 21 10 00",
  C: "24 04 00 20",
  D: "00 04 14 23 21 10 00",
  E: "20 00 04 24|02 12",
  F: "00 04 24|02 12",
  G: "24 04 00 20 22 12",
  I: "10 14",
  K: "00 04|24 02 20",
  L: "04 00 20",
  M: "00 04 12 24 20",
  N: "00 04 20 24",
  O: "00 04 24 20 00",
  P: "00 04 24 22 02",
  R: "00 04 24 22 02 20",
  S: "00 20 22 02 04 24",
  T: "04 24|10 14",
  U: "04 00 20 24",
  V: "04 10 24",
  X: "00 24|04 20",
  Y: "10 12|04 12 24",
};
/** Écrit dans le plan (u, z) à `v`, centré, lu en regardant vers `-side` v */
export function write(
  b: LowPolyBuilder,
  at: Frame,
  text: string,
  [u, v, z]: Vec,
  tall: number,
  side: 1 | -1,
  color: string,
  thick = tall * 0.17,
  /** Un néon */
  bright = false
) {
  const step = tall / 4;
  const wide = step * 3.05;
  // (de gauche à droite pour qui la lit)
  const way = side;
  const start = u - (way * (wide * text.length - step)) / 2;
  for (const [n, letter] of [...text].entries()) {
    for (const line of (STROKES[letter] ?? "").split("|")) {
      const spots = line
        .split(" ")
        .filter(Boolean)
        .map(
          ([a, c]) =>
            [start + way * (n * wide + +a * step), z + +c * step] as const
        );
      for (let k = 1; k < spots.length; k++) {
        plank(b, at, spots[k - 1], spots[k], v, thick, color, 0.8, bright);
      }
    }
  }
}

/** Une toile ronde rayée : ses anneaux (rayon, hauteur), son bord en festons */
export function canopy(
  b: LowPolyBuilder,
  at: Frame,
  [u, v]: readonly [number, number],
  rows: readonly (readonly [r: number, z: number])[],
  sides: number,
  colors: readonly [string, string],
  hem = 0
) {
  const spot = (k: number, r: number, z: number) => {
    const a = (k / sides) * TAU;
    return at(u + Math.cos(a) * r, v + Math.sin(a) * r, z);
  };
  const core = at(u, v, rows[0][1] - 40);
  for (let k = 0; k < sides; k++) {
    const color = colors[k % 2];
    for (let j = 0; j + 1 < rows.length; j++) {
      const [[r0, z0], [r1, z1]] = [rows[j], rows[j + 1]];
      const p = [spot(k, r0, z0), spot(k + 1, r0, z0), spot(k + 1, r1, z1)];
      face(b, r1 > 0.2 ? [...p, spot(k, r1, z1)] : p, core, color);
    }
    if (hem) {
      const [r, z] = rows[0];
      b.tri(
        spot(k, r, z),
        spot(k + 1, r, z),
        spot(k + 0.5, r + 0.5, z - hem),
        colors[(k + 1) % 2],
        true
      );
    }
  }
}
