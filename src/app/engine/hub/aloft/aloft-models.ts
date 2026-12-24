import type { BufferGeometry, Material } from "three";
import { LowPolyBuilder, type Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { type SkyIslet, moundRise } from "../progression/glider";
import type { AloftFolk } from "./aloft-folk";
import { TEMPLE_COLUMNS, TEMPLE_RING, aloftPlace } from "./aloft-places";

/**
 * Les îles du ciel, modelées : leur rocher, puis ce qui fait le caractère de chacune
 * (jardin, moulin, source, cerisier, temple, nid, phare, observatoire). Repère : le
 * milieu de l'île, son herbe à 0 ; x vers l'est, y vers le nord (les `v` d'aloft-places.ts
 * sont vers le sud). `far` : le modèle de loin, le même sans ses détails. Ce qui bouge
 * (ailes, girouette, ballons) est à part.
 */

const ROCK = ["#b98a5e", "#a87850", "#c79a6a", "#94683f"];
const GRASS = ["#6fae45", "#7dbb4c", "#63a03e"];
const STONE = ["#a9aba4", "#8f928c", "#bcbdb4"];
const PINK = ["#ffb7d0", "#ff9dc0", "#ffd0e0"];
const WOOD = "#8a5a35";
const WOOD_DARK = "#5f3c22";
const PALE = "#f4efe2";
const RED = "#c8413c";
const GOLD = "#e8b23a";
const WATER = "#5cc3e8";
const FOAM = "#dff6ff";
const CLOUD = "#f3f8ff";

const at = (list: readonly string[], k: number) => list[k % list.length];
const turned = (r: number, a: number, z = 0): Vec => [
  Math.cos(a) * r,
  Math.sin(a) * r,
  z,
];

type Look = Partial<Record<string, { top: string[]; rock?: string[] }>>;

const LOOKS: Look = {
  "gres-temple": { top: ["#8fae5a", "#a3b86a", "#7f9e50"] },
  observatoire: {
    top: ["#c9a35f", "#bf9552", "#d3b06e"],
    rock: ["#b0563a", "#9c4630", "#c46a48", "#86392a"],
  },
  "phare-perche": {
    top: GRASS,
    rock: ["#8f8a86", "#7b7673", "#a39d98", "#6b6765"],
  },
  nid: {
    top: ["#86bf52", "#94cb5c", "#78b148"],
    rock: ["#a5784c", "#8f653d", "#b98a5c", "#7c5632"],
  },
};

/** Le rocher d'une île : son dessus (et sa butte), ses flancs, sa pointe, ses nuages */
function rock(b: LowPolyBuilder, islet: SkyIslet, seed: number, far: boolean) {
  const sides = far ? 10 : 20;
  const r = islet.radius;
  const deep = islet.deep ?? (96 * r) / 72;
  const look = LOOKS[islet.id];
  const top = look?.top ?? GRASS;
  const flank = look?.rock ?? ROCK;
  const wobble = (ring: number, side: number) =>
    1 +
    (ring === 0 ? 0.02 : ring === 1 ? 0.03 : 0.1) *
      Math.sin((side % sides) * (48 / sides) + ring * 1.7 + seed);
  const rings: readonly [number, number][] = [
    [1.03, 0],
    [1.05, 0.05],
    [0.94, 0.18],
    [0.7, 0.36],
    [0.46, 0.55],
    [0.2, 0.78],
  ];
  const spot = (ring: number, side: number): Vec => {
    const [share, z] = rings[ring];
    const a = ((side + (ring % 2) * 0.5) / sides) * Math.PI * 2;
    return turned(r * share * wobble(ring, side), a, -z * deep);
  };
  const { mound } = islet;
  // (le dessus : des couronnes, à la hauteur où roule le kart)
  const crowns = mound ? [mound.flat, mound.foot] : [r * 0.55];
  const up = (v: Vec, d: number): Vec => {
    const k = d / Math.hypot(v[0], v[1]);
    return [v[0] * k, v[1] * k, moundRise(islet, d)];
  };
  for (let side = 0; side < sides; side++) {
    const [o, p] = [spot(0, side), spot(0, side + 1)];
    let inner: [Vec, Vec] | null = null;
    for (const [n, d] of crowns.entries()) {
      const [c, e] = [up(o, d), up(p, d)];
      const color = at(top, side + n);
      if (inner) {
        b.tri(inner[0], c, e, color);
        b.tri(inner[0], e, inner[1], at(top, side + n + 1));
      } else {
        b.tri([0, 0, moundRise(islet, 0)], c, e, color);
      }
      inner = [c, e];
    }
    const [c, e] = inner!;
    b.tri(c, o, p, at(top, side + 1));
    b.tri(c, p, e, at(top, side + 2));
    for (let ring = 0; ring + 1 < rings.length; ring++) {
      const color = ring === 0 ? top[2] : at(flank, ring * 3 + side * 5);
      const [f, g] = [spot(ring, side), spot(ring, side + 1)];
      const [h, i] = [spot(ring + 1, side), spot(ring + 1, side + 1)];
      b.tri(f, h, g, color);
      b.tri(g, h, i, color);
    }
    b.tri(spot(5, side), [0, 0, -deep], spot(5, side + 1), flank[3]);
  }
  // (des nuages accrochés sous le bord : l'île a l'air de flotter dessus)
  for (let k = 0; k < (far ? 4 : 9); k++) {
    const a = k * 2.4 + seed;
    const c = turned(r * (0.82 + 0.22 * ((k * 0.62) % 1)), a, -deep * 0.3 - 6);
    b.blob(c, 15 + ((k * 7) % 9), 8, CLOUD, 0.12);
  }
}

function tree(b: LowPolyBuilder, [x, y, z]: Vec, size: number, color: string) {
  b.prism(
    [x, y, z],
    [x, y, z + 12 * size],
    1.8 * size,
    1.1 * size,
    5,
    WOOD_DARK
  );
  b.blob([x, y, z + 14 * size], 8 * size, 5.5 * size, color, 0.2);
  b.blob(
    [x + size, y - size, z + 20 * size],
    5.5 * size,
    4.4 * size,
    color,
    0.2
  );
}

function flowers(
  b: LowPolyBuilder,
  x: number,
  y: number,
  tints: string[],
  n: number,
  span: number
) {
  for (let k = 0; k < n; k++) {
    const [u, v] = [
      x + (((k * 0.618) % 1) - 0.5) * span,
      y + (((k * 0.755 + 0.2) % 1) - 0.5) * span,
    ];
    b.prism([u, v, 0], [u, v, 2.6], 0.3, 0.3, 3, "#4d9145");
    b.pyramid([u, v, 2.4], 2, 1.8, k, at(tints, k));
  }
}

/** Une manche à air sur son mât, tournée vers `a` */
function windsock(
  b: LowPolyBuilder,
  x: number,
  y: number,
  a: number,
  tall: number
) {
  b.prism([x, y, 0], [x, y, tall], 0.8, 0.6, 5, PALE);
  for (let k = 0; k < 4; k++) {
    const p = (n: number): Vec => [
      x + Math.cos(a) * (1 + n * 4.5),
      y + Math.sin(a) * (1 + n * 4.5),
      tall - 2.4 - n * n * 0.35,
    ];
    b.prism(
      p(k),
      p(k + 1),
      2.8 - k * 0.45,
      2.4 - k * 0.45,
      7,
      k % 2 ? PALE : RED
    );
  }
}

function perron(b: LowPolyBuilder, far: boolean) {
  // (la manche à air du bord, puis un petit salon d'accueil : banc, panneau, fleurs)
  windsock(b, 30, 46, Math.PI, 26);
  tree(b, [-52, 14, 0], 1.1, "#4d9145");
  if (far) {
    return;
  }
  tree(b, [-44, 32, 0], 0.8, "#5da24e");
  b.box([-34, -36, 3], 16, 5, 1.4, 0.7, WOOD);
  for (const k of [-6, 6]) {
    b.box([-34 + k * 0.76, -36 + k * 0.64, 0], 1.6, 4.4, 3, 0.7, WOOD_DARK);
  }
  b.prism([10, 58, 0], [10, 58, 11], 0.8, 0.8, 5, WOOD_DARK);
  b.box([10, 58, 7], 14, 1.2, 6, 0.1, "#d9b27a");
  b.tri([2, 56.9, 13.2], [18, 56.9, 13.2], [10, 56.9, 18], "#d9b27a", true);
  flowers(b, 44, -30, ["#ffffff", "#ffe066"], 16, 30);
  for (const k of [0, 1, 2]) {
    b.blob([-18 + k * 9, 60 - k, 1], 6, 4, CLOUD, 0.1);
  }
}

function garden(b: LowPolyBuilder, far: boolean) {
  // La fontaine
  b.prism([0, 0, 0], [0, 0, 5], 13, 13, far ? 8 : 12, STONE[0], WATER);
  b.prism([0, 0, 4], [0, 0, 12], 2.4, 1.6, 6, STONE[1]);
  b.prism([0, 0, 11], [0, 0, 13], 3, 6, 8, STONE[2], FOAM);
  // L'arbre à fruits
  b.prism([50, -38, 0], [48, -37, 30], 4.6, 2.8, 6, WOOD_DARK);
  b.blob([48, -37, 34], 21, 13, "#4d9145", 0.2);
  b.blob([42, -32, 45], 14, 9, "#5fb04a", 0.2);
  // Des lianes qui pendent dans le vide, de quoi voir de dessous que c'est un jardin
  const vines = far ? 7 : 16;
  for (let k = 0; k < vines; k++) {
    const a = (k / vines) * Math.PI * 2 + 0.2;
    const long = 26 + ((k * 13) % 34);
    b.prism(
      turned(90, a, 0),
      turned(88, a, -long),
      2.6,
      0.5,
      4,
      at(["#3f8a3a", "#58a544"], k)
    );
    b.blob(turned(90, a, -long * 0.45), 4.2, 3.4, at(PINK, k), 0.2);
  }
  if (far) {
    return;
  }
  for (let k = 0; k < 6; k++) {
    b.blob(
      [48 + ((k * 7) % 22) - 12, -37 + ((k * 11) % 20) - 10, 29 + (k % 3) * 5],
      2,
      2,
      "#ff7043",
      0.05
    );
  }
  // Trois massifs autour de la fontaine
  const beds: [number, string[]][] = [
    [0.9, ["#ff6f91", "#ffd1dc"]],
    [3.0, ["#ffd23f", "#ff9f1c"]],
    [5.1, ["#b388ff", "#ffffff"]],
  ];
  for (const [a, tints] of beds) {
    const [x, y] = turned(36, a);
    b.prism([x, y, 0], [x, y, 1.6], 12, 11, 9, "#7a5230", "#5c3d24");
    flowers(b, x, y, tints, 14, 15);
  }
  // Le potager : quatre rangs, des salades et des carottes
  for (let row = 0; row < 4; row++) {
    b.box([-54 + row * 7, -30, 0], 4, 34, 1.4, 0, "#5c3d24");
    for (let k = 0; k < 5; k++) {
      const spot: Vec = [-54 + row * 7, -43 + k * 6.5, 1.6];
      if (row % 2) {
        b.pyramid(spot, 2.2, 4, k, "#ff8c2e");
        b.pyramid([spot[0], spot[1], 4], 2.6, 2.6, k + 1, "#4fae3e");
      } else {
        b.blob(spot, 2.6, 1.9, "#8fd45a", 0.25);
      }
    }
  }
  // La serre miniature et l'arrosoir
  b.box([-42, 38, 0], 20, 13, 9, 0.5, "#cfeff5");
  b.prism([-47, 29, 9], [-37, 47, 9], 6.8, 6.8, 6, "#e3f8fb");
  b.prism([12, 44, 0], [12, 44, 5], 2.6, 2.2, 8, "#4b8fd0");
  b.prism([14, 44, 1.5], [18.5, 44, 5.5], 0.5, 0.9, 5, "#4b8fd0");
}

/** L'axe des ailes du moulin (repère de l'île) et leur sens : vers le sud-est */
export const MILL_AXLE = { at: [-9, -37, 49] as Vec, turn: -Math.PI / 4 };

function mill(b: LowPolyBuilder, far: boolean) {
  const [x, y] = [-22, -24];
  const sides = far ? 8 : 12;
  b.prism([x, y, 0], [x, y, 8], 19, 18, sides, STONE[1]);
  b.prism([x, y, 8], [x, y, 46], 17, 12.5, sides, PALE);
  b.prism([x, y, 46], [x, y, 49], 14, 14, sides, WOOD);
  b.prism([x, y, 49], [x, y, 64], 13.5, 0.6, sides, "#4a6fa5");
  // (l'axe des ailes)
  b.prism([x + 5, y - 5, 49], [x + 14, y - 14, 49], 2, 2, 6, WOOD_DARK);
  if (far) {
    return;
  }
  b.box([x + 12, y - 12, 0], 9, 3, 14, Math.PI / 4, WOOD);
  b.box([x + 13, y + 9, 26], 4, 4, 6, 0.6, "#ffe9a0");
  b.box([x - 13.5, y - 3, 20], 3, 5, 6, 0.1, "#ffe9a0");
  // Le champ de blé, les sacs, la barrière
  for (let k = 0; k < 60; k++) {
    const [u, v] = [18 + (k % 10) * 4.4, 16 + Math.floor(k / 10) * 6 + (k % 2)];
    b.prism([u, v, 0], [u + 0.6, v, 5], 0.35, 0.3, 3, "#d9b04a");
    b.pyramid([u + 0.6, v, 4.6], 1.7, 3.4, k, at(["#f2cf5b", "#e8bd45"], k));
  }
  for (const [u, v, z] of [
    [12, -56, 0],
    [18, -53, 0],
    [15, -55, 6],
  ]) {
    b.blob([u, v, z + 3.4], 4.2, 3.6, "#e4d3ae", 0.1);
  }
  for (let k = 0; k < 9; k++) {
    const a = 1.9 + k * 0.17;
    b.box(turned(74, a), 1.6, 1.6, 8, a, WOOD);
    if (k) {
      b.prism(turned(74, a - 0.17, 6), turned(74, a, 6), 0.7, 0.7, 4, WOOD);
    }
  }
}

/** Les quatre ailes du moulin, autour de l'origine, dans le plan x = 0 */
export function millBlades(): BufferGeometry {
  return built(7, (b) => {
    b.prism([-2, 0, 0], [2, 0, 0], 2.6, 2.2, 6, WOOD_DARK);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const p = (r: number, s: number): Vec => [
        0.4,
        Math.cos(a) * r - Math.sin(a) * s,
        Math.sin(a) * r + Math.cos(a) * s,
      ];
      b.prism(p(0, 0), p(40, 0), 0.9, 0.6, 4, WOOD);
      for (let n = 0; n < 4; n++) {
        const [r0, r1] = [9 + n * 7.6, 15.8 + n * 7.6];
        const color = n % 2 ? PALE : "#e9dcc0";
        b.tri(p(r0, 0.8), p(r1, 0.8), p(r1, 9), color, true);
        b.tri(p(r0, 0.8), p(r1, 9), p(r0, 9), color, true);
      }
    }
  });
}

/** Le bord d'où tombe la source (repère de l'île), et jusqu'où elle tombe (px) */
export const SPRING_LIP: Vec = [14, -95, 0];
export const SPRING_FALL = 170;

function spring(b: LowPolyBuilder, far: boolean) {
  // La roche moussue d'où sort l'eau
  b.blob([-34, 40, 8], 23, 21, "#8f8a7a", 0.3);
  b.blob([-38, 44, 28], 14, 13, "#a29c8a", 0.3);
  b.blob([8, 56, 6], 14, 17, "#8f8a7a", 0.3);
  b.blob([-32, 38, 40], 9, 4, "#6fae45", 0.2);
  // Le bassin, le ruisseau vers le sud, la chute dans le vide
  b.prism([-10, 18, 0], [-10, 18, 0.7], 20, 20, far ? 9 : 16, STONE[2], WATER);
  const bed: [number, number, number][] = [
    [-8, 0, 7],
    [2, -22, 6],
    [-3, -44, 6],
    [7, -68, 7],
    [SPRING_LIP[0], SPRING_LIP[1], 9],
  ];
  for (let k = 0; k + 1 < bed.length; k++) {
    const [[x0, y0, w0], [x1, y1, w1]] = [bed[k], bed[k + 1]];
    b.tri(
      [x0 - w0, y0, 0.5],
      [x1 - w1, y1, 0.5],
      [x1 + w1, y1, 0.5],
      WATER,
      true
    );
    b.tri(
      [x0 - w0, y0, 0.5],
      [x1 + w1, y1, 0.5],
      [x0 + w0, y0, 0.5],
      "#74d0ef",
      true
    );
  }
  // (la cascade de la roche au bassin)
  b.tri([-32, 24, 30], [-24, 28, 30], [-14, 22, 0.8], FOAM, true);
  b.tri([-32, 24, 30], [-14, 22, 0.8], [-24, 16, 0.8], WATER, true);
  // (la grande chute : une nappe qui s'effiloche)
  const [lx, ly] = SPRING_LIP;
  const falls = far ? 4 : 9;
  for (let k = 0; k < falls; k++) {
    const [t0, t1] = [k / falls, (k + 1) / falls];
    const out = (t: number) => ly - 12 * Math.sqrt(t);
    const half = (t: number) => 9 * (1 - t * 0.75);
    const color = k % 2 ? FOAM : "#8fdcf5";
    const p = (t: number, s: number): Vec => [
      lx + s * half(t),
      out(t),
      0.5 - t * SPRING_FALL,
    ];
    b.tri(p(t0, -1), p(t0, 1), p(t1, 1), color, true);
    b.tri(p(t0, -1), p(t1, 1), p(t1, -1), color, true);
  }
  tree(b, [54, 38, 0], 1.3, "#3f8f45");
  if (far) {
    return;
  }
  tree(b, [66, 14, 0], 0.9, "#4d9f50");
  for (const [x, y, s] of [
    [-24, 0, 4],
    [12, 24, 5],
    [16, -12, 3.4],
    [-14, -30, 3.6],
    [22, -52, 4.4],
    [-8, -76, 3.6],
  ]) {
    b.blob([x, y, 1], s, s * 0.7, at(STONE, Math.round(s * 3)), 0.25);
  }
  // Le petit pont de bois, des nénuphars, des roseaux
  for (let k = 0; k < 7; k++) {
    const t = k / 6 - 0.5;
    b.box(
      [-1 + t * 24, -33, 1.4 + 3 * (1 - 4 * t * t)],
      3.7,
      11,
      1,
      0,
      k % 2 ? WOOD : "#9c6a40"
    );
  }
  for (const [x, y] of [
    [-16, 24],
    [-3, 12],
    [-20, 12],
  ]) {
    b.prism([x, y, 0.8], [x, y, 1.3], 3, 3, 7, "#4fae4a");
    b.pyramid([x, y, 1.3], 2, 1.6, 0.4, "#ff9dc0");
  }
  for (let k = 0; k < 12; k++) {
    const p = turned(22, 0.4 + k * 0.17);
    b.prism(
      [p[0] - 10, p[1] + 18, 0],
      [p[0] - 10, p[1] + 18, 7 + (k % 3) * 2],
      0.4,
      0.2,
      3,
      "#6fa04a"
    );
  }
}

function cherry(b: LowPolyBuilder, far: boolean) {
  const [x, y] = [-12, 14];
  // Un tronc tordu, trois grosses branches, une couronne large comme l'île
  const trunk: Vec[] = [
    [x, y, -2],
    [x + 3, y - 2, 22],
    [x - 2, y + 2, 44],
    [x, y, 62],
  ];
  for (let k = 0; k < 3; k++) {
    b.prism(
      trunk[k],
      trunk[k + 1],
      9 - k * 1.8,
      7.2 - k * 1.8,
      7,
      k % 2 ? "#5b3a33" : "#6a453b"
    );
  }
  const crown: [number, number, number, number][] = [
    [0, 0, 82, 30],
    [28, 10, 68, 24],
    [-28, 14, 70, 23],
    [8, -28, 64, 23],
    [-14, -24, 72, 20],
    [6, 30, 74, 21],
  ];
  for (const [k, [u, v, z, s]] of crown.entries()) {
    b.blob([x + u, y + v, z], s, s * 0.62, at(PINK, k), 0.22);
    if (!far && k > 0) {
      b.prism(
        [x, y, 48],
        [x + u * 0.8, y + v * 0.8, z - 4],
        3,
        1.4,
        5,
        "#5b3a33"
      );
    }
  }
  if (far) {
    return;
  }
  // (les racines, le tapis de pétales, la balançoire au bord du vide)
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05;
    b.prism(
      [x + Math.cos(a) * 6, y + Math.sin(a) * 6, 4],
      [x + Math.cos(a) * 17, y + Math.sin(a) * 17, -1],
      3,
      0.8,
      5,
      "#6a453b"
    );
  }
  for (let k = 0; k < 46; k++) {
    const p = turned(12 + ((k * 17) % 46), k * 2.4, 0.4);
    b.tri(
      [x + p[0], y + p[1], 0.4],
      [x + p[0] + 2.2, y + p[1] + 0.6, 0.4],
      [x + p[0] + 1, y + p[1] + 2.2, 0.4],
      at(PINK, k),
      true
    );
  }
  for (const s of [-4, 4]) {
    b.prism(
      [x + 26 + s, y + 8, 5],
      [x + 26 + s, y + 8, 60],
      0.3,
      0.3,
      3,
      "#d9c7a0"
    );
  }
  b.box([x + 26, y + 8, 4], 12, 4.5, 1.2, 0, WOOD);
  // Le pique-nique : une nappe à carreaux, un panier, deux onigiris
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const [u, v] = [-56 + i * 5, 4 + j * 5];
      const color = (i + j) % 2 ? "#e85d5d" : PALE;
      b.tri([u, v, 0.4], [u + 5, v, 0.4], [u + 5, v + 5, 0.4], color, true);
      b.tri([u, v, 0.4], [u + 5, v + 5, 0.4], [u, v + 5, 0.4], color, true);
    }
  }
  b.prism([-42, 18, 0.4], [-42, 18, 5], 3, 3.8, 8, "#b98148");
  for (const k of [0, 1]) {
    b.pyramid([-52 + k * 5, 9, 0.5], 3.4, 3.8, 0.4, "#ffffff");
  }
  // Une lanterne de pierre
  b.box([44, 34, 0], 6, 6, 4, 0.4, STONE[1]);
  b.box([44, 34, 4], 3, 3, 7, 0.4, STONE[0]);
  b.box([44, 34, 11], 5.4, 5.4, 4.6, 0.4, "#ffe9a0");
  b.pyramid([44, 34, 15.6], 10, 5, 0.4, STONE[1]);
}

function temple(b: LowPolyBuilder, far: boolean) {
  const rise = 12;
  const paving = far ? 10 : 24;
  // Le parvis de dalles, les marches vers l'ouest
  b.prism(
    [0, 0, rise - 1],
    [0, 0, rise + 0.5],
    60,
    59,
    paving,
    STONE[1],
    "#c4c3b6"
  );
  // Les colonnes, dont trois brisées ; sur les entières, un anneau de pierre rompu
  const spots = TEMPLE_COLUMNS.map((tall, k) => ({
    tall,
    a: -((k + 0.5) / TEMPLE_COLUMNS.length) * Math.PI * 2,
  }));
  for (const [k, { tall, a }] of spots.entries()) {
    const [x, y] = turned(TEMPLE_RING, a);
    b.prism([x, y, rise], [x, y, rise + 3], 6.4, 6, far ? 6 : 8, STONE[1]);
    b.prism(
      [x, y, rise + 3],
      [x + (tall < 40 ? 1.5 : 0), y, rise + tall],
      4.4,
      3.9,
      far ? 6 : 9,
      at(["#d8d5c6", "#cbc8b8"], k)
    );
    if (tall < 40) {
      if (!far) {
        b.prism(
          [x * 1.3, y * 1.3, 3],
          [x * 1.3 + 12, y * 1.3 + 7, 3],
          3.8,
          3.6,
          8,
          "#cbc8b8"
        );
      }
      continue;
    }
    b.box([x, y, rise + tall], 11, 11, 3, a, STONE[2]);
    if (!far) {
      b.blob([x, y, rise + tall + 4], 3.4, 2.4, "#6fae45", 0.2);
    }
  }
  // Le torii rouge de l'entrée
  for (const y of [-22, 22]) {
    b.prism([-98, y, 0], [-98, y * 0.94, 48], 3.4, 2.8, 8, RED);
    b.prism([-98, y, 0], [-98, y, 4], 4.4, 4.2, 8, "#3a3232");
  }
  b.box([-98, 0, 36], 3.6, 50, 4, 0, RED);
  b.box([-98, 0, 46], 5.6, 62, 4.4, 0, RED);
  b.box([-98, 0, 50.4], 7.6, 68, 2.4, 0, "#3a3232");
  // L'autel et sa perle bleue, qui brille
  b.prism([0, 0, rise], [0, 0, rise + 6], 13, 12, 8, STONE[1]);
  b.prism([0, 0, rise + 6], [0, 0, rise + 14], 6, 5, 8, "#d8d5c6");
  b.blob([0, 0, rise + 20], 6.5, 6.5, "#58d8ff", 0.02, true);
  // Le dragon de pierre, lové au nord-est autour de l'enceinte
  const parts = far ? 6 : 20;
  const body = (t: number): Vec => {
    const a = -0.9 + t * 2.7;
    const r = 82 + 8 * Math.sin(t * 9);
    return turned(r, a, 7 + 15 * Math.max(0, Math.sin(t * 13)) + t * t * 26);
  };
  const jade = ["#5fa08c", "#4d8b79", "#73b29d"];
  for (let k = 0; k < parts; k++) {
    const [t0, t1] = [k / parts, (k + 1) / parts];
    const wide = (t: number) => 2 + 6.4 * Math.sin(Math.min(1, t * 1.5) * 1.57);
    b.prism(body(t0), body(t1), wide(t0), wide(t1), far ? 5 : 8, at(jade, k));
    if (!far) {
      const [x, y, z] = body(t0);
      b.pyramid([x, y, z + wide(t0) - 1], 4, 5, k, "#c9a24a");
    }
  }
  const [hx, hy, hz] = body(1);
  b.blob([hx - 4, hy - 4, hz + 3], 10, 8, jade[2], 0.12);
  b.box([hx - 13, hy - 9, hz - 3], 14, 9, 6, 0.6, jade[0]);
  for (const s of far ? [] : [-1, 1]) {
    b.prism(
      [hx + s * 3, hy - s * 4, hz + 9],
      [hx + 9 + s * 5, hy + 6 - s * 6, hz + 20],
      1.6,
      0.4,
      5,
      "#c9a24a"
    );
    b.blob(
      [hx - 9 + s * 3.4, hy - 6 - s * 4.6, hz + 7],
      1.7,
      1.7,
      "#ffe066",
      0.02,
      true
    );
  }
  if (far) {
    return;
  }
  tree(b, [58, -78, 0], 1.4, "#ff9dc0");
  tree(b, [22, -98, 0], 1.1, "#ffb7d0");
  for (let k = 0; k < 10; k++) {
    const p = turned(16 + ((k * 13) % 30), k * 2.4, rise + 0.7);
    b.box(p, 9, 7, 0.4, k, at(["#b3b2a5", "#d2d1c5"], k));
  }
  for (const y of [-30, 30]) {
    b.box([-82, y, 0], 6, 6, 5, 0, STONE[1]);
    b.box([-82, y, 5], 5, 5, 5, 0, "#ffe9a0");
    b.pyramid([-82, y, 10], 10, 5, 0, STONE[1]);
  }
}

const BALLOON_TINTS = [
  ["#ff6f61", PALE],
  ["#ffd23f", "#4bb3fd"],
  ["#7bd88f", PALE],
  ["#b388ff", "#ffd23f"],
];

function nest(b: LowPolyBuilder, far: boolean) {
  // Un nid tressé, en couronne ouverte (on y roule), l'œuf géant au milieu
  const twigs = far ? 14 : 60;
  for (let k = 0; k < twigs; k++) {
    const a = (k / twigs) * Math.PI * 2;
    const r = 64 + ((k * 7) % 5);
    const z = 1 + ((k * 5) % 9);
    const long = far ? 0.3 : 0.16;
    b.prism(
      turned(r, a - long, z),
      turned(r + ((k % 3) - 1) * 3, a + long, z + ((k % 2) * 3 - 1)),
      far ? 4 : 1.7,
      far ? 3 : 1.1,
      4,
      at(["#a97b48", "#8b6136", "#c29a62", "#74502c"], k)
    );
  }
  b.prism([0, 0, 0], [0, 0, 3], 17, 15, 10, "#c29a62");
  b.blob([0, 0, 18], 14, 17, "#fff3dc", 0.02);
  const spots: Vec[] = [
    [-10, -7, 20],
    [6, -12, 12],
    [11, 4, 24],
    [-4, 12, 14],
    [-6, -8, 30],
    [2, -11, 25],
  ];
  for (const [k, p] of spots.entries()) {
    b.blob(p, 3.4, 3, at(["#ff6f61", "#4bb3fd", "#ffd23f"], k), 0.05);
  }
  if (far) {
    return;
  }
  for (const [k, a] of [0.8, 2.5, 3.6, 5.6].entries()) {
    const p = turned(56, a);
    b.prism(p, [p[0], p[1], 6], 1.4, 1.2, 6, WOOD_DARK);
    b.blob([p[0], p[1], 6.4], 1.8, 1.4, at(["#ff6f61", "#ffd23f"], k), 0.05);
  }
  for (let k = 0; k < 7; k++) {
    b.pyramid(
      [...turned(28 + (k % 3) * 7, k * 1.9)] as Vec,
      3,
      1.2,
      k,
      "#ffffff"
    );
  }
}

/** Les ballons du nid : leur place (repère de l'île), leur taille */
export const NEST_BALLOONS: readonly { at: Vec; size: number }[] = [
  { at: [39, 40, 78], size: 1.25 },
  { at: [-45, 33, 98], size: 1.05 },
  { at: [-50, -25, 70], size: 0.9 },
  { at: [43, -35, 104], size: 1.1 },
];

export function balloonModel(k: number, far: boolean): BufferGeometry {
  const [a, c] = BALLOON_TINTS[k];
  return built(20 + k, (b) => {
    const sides = far ? 6 : 12;
    const rings: [number, number][] = [
      [3, -18],
      [11, -8],
      [17, 4],
      [15, 15],
      [8, 22],
      [0.3, 24],
    ];
    for (let n = 0; n + 1 < rings.length; n++) {
      for (let s = 0; s < sides; s++) {
        const p = (ring: number, side: number) =>
          turned(rings[ring][0], (side / sides) * Math.PI * 2, rings[ring][1]);
        const color = s % 2 ? a : c;
        b.tri(p(n, s), p(n, s + 1), p(n + 1, s + 1), color);
        b.tri(p(n, s), p(n + 1, s + 1), p(n + 1, s), color);
      }
    }
    b.box([0, 0, -32], 7, 7, 6, 0, "#b98148");
    if (!far) {
      for (const [x, y] of [
        [-3, -3],
        [3, -3],
        [3, 3],
        [-3, 3],
      ]) {
        b.prism([x, y, -26], [x * 0.8, y * 0.8, -17], 0.3, 0.3, 3, "#d9c7a0");
      }
      // (l'amarre, jusqu'au piquet)
      b.prism([0, 0, -32], [0, 0, -66], 0.3, 0.3, 3, "#d9c7a0");
    }
  });
}

function lighthouse(b: LowPolyBuilder, far: boolean) {
  const [x, y] = [-18, 20];
  const sides = far ? 8 : 14;
  b.prism([x, y, 0], [x, y, 6], 17, 15.5, sides, STONE[1]);
  for (let k = 0; k < 6; k++) {
    const r = (n: number) => 13.5 - n * 0.75;
    b.prism(
      [x, y, 6 + k * 12],
      [x, y, 18 + k * 12],
      r(k),
      r(k + 1),
      sides,
      k % 2 ? RED : PALE
    );
  }
  b.prism([x, y, 78], [x, y, 80.5], 14, 14, sides, "#3f4650");
  b.prism([x, y, 80.5], [x, y, 92], 6.6, 6.6, 8, "#fff2b8");
  b.blob([x, y, 86], 7.6, 5.6, "#fff2a0", 0.02, true);
  b.prism([x, y, 92], [x, y, 102], 9.6, 0.6, sides, RED);
  // La maison du gardien
  b.box([22, 30, 0], 22, 17, 13, 0.3, PALE);
  b.prism([13, 25.6, 13], [31, 34.4, 13], 10, 10, 3, "#4a6fa5");
  if (far) {
    return;
  }
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    b.prism(
      [x + Math.cos(a) * 13, y + Math.sin(a) * 13, 80],
      [x + Math.cos(a) * 13, y + Math.sin(a) * 13, 85],
      0.4,
      0.4,
      3,
      PALE
    );
  }
  b.box([x + 9, y - 10, 0], 7, 3, 12, 0.8, WOOD);
  for (const z of [30, 54]) {
    b.box([x + 7.6, y - 8, z], 4, 2, 5.4, 0.8, "#ffe9a0");
  }
  b.box([26, 20.4, 0], 5, 1.4, 9, 0.3, WOOD);
  b.box([17, 17.8, 5], 4, 1.4, 4, 0.3, "#ffe9a0");
  // L'escalier qui s'arrête dans le vide (il vaut mieux ne pas le prendre)
  for (let k = 0; k < 9; k++) {
    b.box(
      [58 + k * 4.4, -20 - k * 1.2, -1 - k * 4.4],
      5,
      13,
      1.8,
      -0.26,
      at(STONE, k)
    );
  }
  // Un pavillon, un ancrage, des caisses, une mouette sur un piquet
  b.prism([-54, -20, 0], [-54, -20, 24], 0.8, 0.6, 5, PALE);
  b.tri([-54, -20, 24], [-54, -20, 15], [-42, -20, 19.5], "#4bb3fd", true);
  for (const [u, v, r] of [
    [0, 50, 0.3],
    [8, 54, 0.9],
  ]) {
    b.box([u, v, 0], 6, 6, 6, r, "#c79a62");
  }
  b.prism([46, 4, 0], [46, 4, 8], 1, 0.9, 5, WOOD_DARK);
  b.blob([46, 4, 10], 2.4, 1.7, "#ffffff", 0.05);
  b.pyramid([46, 1.4, 10], 1, 1.2, 0, "#f5a623");
}

/** La girouette à coupelles de l'observatoire : son mât (repère de l'île) */
export const VANE_AT: Vec = [46, 34, 58];

function observatory(b: LowPolyBuilder, far: boolean) {
  const [x, y] = [-20, 20];
  const sides = far ? 10 : 18;
  b.prism([x, y, 0], [x, y, 18], 30, 28.5, sides, PALE);
  b.prism([x, y, 18], [x, y, 21], 30.5, 30.5, sides, GOLD);
  const dome: [number, number][] = [
    [28, 21],
    [26, 29],
    [19, 38],
    [9, 44],
    [0.4, 46],
  ];
  for (let k = 0; k + 1 < dome.length; k++) {
    const [[r0, z0], [r1, z1]] = [dome[k], dome[k + 1]];
    for (let s = 0; s < sides; s++) {
      const p = (r: number, n: number, z: number): Vec => {
        const [u, v] = turned(r, (n / sides) * Math.PI * 2);
        return [x + u, y + v, z];
      };
      const color =
        s === Math.floor(sides * 0.875)
          ? "#1f2547"
          : s % 2
            ? "#5c6bc0"
            : "#5361b0";
      b.tri(p(r0, s, z0), p(r0, s + 1, z0), p(r1, s + 1, z1), color);
      b.tri(p(r0, s, z0), p(r1, s + 1, z1), p(r1, s, z1), color);
    }
  }
  // La lunette, qui sort par la fente
  b.prism([x + 8, y - 8, 30], [x + 34, y - 34, 56], 4, 5.4, 8, GOLD);
  b.prism([x + 33, y - 33, 55], [x + 35, y - 35, 57], 6.2, 6.2, 8, "#3a3f5c");
  // Le mât aux instruments
  b.prism([46, 34, 0], [46, 34, 57], 2, 1.2, 6, "#7d8597");
  if (far) {
    return;
  }
  b.box([x + 20, y - 21, 0], 10, 3, 13, Math.PI / 4, WOOD);
  for (const a of [0.3, 1.6, 2.9, 4.2]) {
    const [u, v] = turned(29, a);
    b.box([x + u, y + v, 7], 3, 5, 6, a, "#ffe9a0");
  }
  // Un cadran solaire, un globe du ciel, un tableau noir plein de nuages
  b.prism([50, -30, 0], [50, -30, 2], 11, 10.5, 12, STONE[2]);
  b.tri([50, -30, 2], [50, -22, 2], [50, -30, 11], GOLD, true);
  b.prism([4, -56, 0], [4, -56, 6], 3, 2, 6, WOOD_DARK);
  b.blob([4, -56, 10], 5, 5, "#32408f", 0.02);
  b.prism([4, -56, 9.2], [4, -56, 10.8], 6.2, 6.2, 12, GOLD);
  b.box([-10, -54, 4], 17, 1.4, 11, 0.2, "#2f4a3f");
  for (const k of [-5, 0, 5]) {
    b.blob([-10 + k, -55.2 + k * 0.2, 9 + (k % 2)], 2, 1.4, "#f3f8ff", 0.1);
  }
  for (const k of [-7, 7]) {
    b.prism(
      [-10 + k, -54 + k * 0.2, 0],
      [-10 + k, -54 + k * 0.2, 5],
      0.6,
      0.6,
      4,
      WOOD
    );
  }
  for (let k = 0; k < 5; k++) {
    const p = turned(66 + (k % 2) * 6, 3.4 + k * 0.3);
    b.prism(p, [p[0], p[1], 7 + k * 1.5], 2.4, 2, 6, "#6f9b4e");
    b.pyramid([p[0], p[1], 7 + k * 1.5], 2.4, 1.4, 0, "#ff8fb8");
  }
}

/** Les coupelles et la flèche, autour de l'axe vertical */
export function vaneModel(): BufferGeometry {
  return built(5, (b) => {
    b.prism([0, 0, -1], [0, 0, 6], 1, 0.5, 5, "#7d8597");
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3;
      b.prism([0, 0, 2], turned(13, a, 2), 0.5, 0.5, 4, "#7d8597");
      b.blob(turned(13, a, 2), 3.4, 3, at([RED, GOLD, "#4bb3fd"], k), 0.02);
    }
  });
}

/** La cigogne du nid : son béret de postière, son écharpe rouge */
function stork(b: LowPolyBuilder) {
  for (const x of [-1.2, 1.2]) {
    b.prism([x, 0, 0], [x, 0, 6], 0.4, 0.4, 4, "#e8573f");
  }
  b.blob([0, 0, 8], 3.4, 2.6, "#ffffff", 0.05);
  b.blob([0, -3.2, 8], 2, 1.7, "#2d2d35", 0.1);
  b.prism([0, 2, 9], [0, 3.2, 13], 1.1, 0.8, 6, "#ffffff");
  b.blob([0, 3.4, 13.6], 1.7, 1.5, "#ffffff", 0.02);
  b.prism([0, 4.6, 13.4], [0, 9, 12.4], 0.7, 0.15, 5, "#e8573f");
  for (const x of [-1, 1]) {
    b.blob([x, 4.6, 14.1], 0.4, 0.4, "#2a2030", 0);
  }
  b.prism([0, 2.4, 9.6], [0, 2.6, 10.8], 1.7, 1.5, 8, RED);
  b.prism([0, 3.2, 14.7], [0, 3.2, 15.4], 1.9, 1.6, 8, "#3c5fa8");
}

const DECOR: Record<string, (b: LowPolyBuilder, far: boolean) => void> = {
  "gres-nuage": perron,
  "gres-jardin": garden,
  "gres-moulin": mill,
  "gres-cascade": spring,
  "gres-cerisier": cherry,
  "gres-temple": temple,
  nid: nest,
  "phare-perche": lighthouse,
  observatoire: observatory,
};

function built(
  seed: number,
  build: (b: LowPolyBuilder) => void
): BufferGeometry {
  const b = new LowPolyBuilder(() => 0, seed);
  b.albedo = true;
  build(b);
  const mesh = b.mesh()!;
  (mesh.material as Material).dispose();
  return mesh.geometry;
}

/** Une île du ciel et ce qu'elle porte ; `far` : son modèle de loin */
export function aloftModel(
  islet: SkyIslet,
  seed: number,
  far: boolean
): BufferGeometry {
  return built(seed + 3, (b) => {
    rock(b, islet, seed, far);
    DECOR[islet.id]?.(b, far);
    const chest = aloftPlace(islet.id).chest;
    if (chest && !far) {
      // (le tapis du coffre : on sait où regarder)
      b.prism(
        [
          chest.u,
          -chest.v,
          moundRise(islet, Math.hypot(chest.u, chest.v)) + 0.2,
        ],
        [
          chest.u,
          -chest.v,
          moundRise(islet, Math.hypot(chest.u, chest.v)) + 0.6,
        ],
        10,
        10,
        10,
        "#7a4fa8",
        "#a06fd0"
      );
    }
  });
}

export function folkModel(folk: AloftFolk): BufferGeometry {
  return built(11, (b) => {
    if (folk.look) {
      villagerModel(b, folk.look);
    } else {
      stork(b);
    }
  });
}

/** La manche à air d'un départ au sol, qui montre l'île (`way` : radians, monde) */
export function startSock(way: number, far: boolean): BufferGeometry {
  return built(2, (b) => {
    windsock(b, 0, 0, way, 34);
    if (!far) {
      b.prism([0, 0, -6], [0, 0, 1.6], 5, 4, 8, STONE[1]);
    }
  });
}

/** Le ventilateur au pied d'un courant : son rayon (px) */
export const FAN_RADIUS = 28;
const STEEL = "#8d9aa3";
const STEEL_DARK = "#4d5860";
const STEEL_PALE = "#c3ced4";

/**
 * Son socle, presque plat (un kart n'a que quelques px de haut : il roule dessus) : une
 * couronne, sa grille, son fond sombre, quatre bornes qui le montrent de loin. `deep` :
 * jusqu'où il s'enfonce. `arm` : au bord d'une île du ciel, tourné (radians, monde) vers
 * elle : deux poutres le tiennent, son moteur pend dessous
 */
export function fanModel(deep: number, arm: number | null): BufferGeometry {
  return built(23, (b) => {
    const sides = 20;
    const r = FAN_RADIUS;
    const [rim, lip] = [r - 3.4, 0.9];
    for (let k = 0; k < sides; k++) {
      const [p, q] = [k, k + 1].map((one) => (one / sides) * Math.PI * 2);
      const quad = (
        r0: number,
        z0: number,
        r1: number,
        z1: number,
        c: string
      ) => {
        b.tri(turned(r0, p, z0), turned(r0, q, z0), turned(r1, q, z1), c);
        b.tri(turned(r0, p, z0), turned(r1, q, z1), turned(r1, p, z1), c);
      };
      quad(r + 1.5, -deep, r + 1.5, 0, k % 2 ? STEEL : STEEL_DARK);
      quad(r + 1.5, 0, r, lip, k % 2 ? STEEL : STEEL_PALE);
      quad(r, lip, rim, lip, k % 4 < 2 ? GOLD : STEEL_DARK);
      quad(rim, lip, rim, 0.1, STEEL_DARK);
      b.tri([0, 0, 0.1], turned(rim, p, 0.1), turned(rim, q, 0.1), "#2c343a");
    }
    for (let k = 0; k < 3; k++) {
      b.box([0, 0, 0.7], rim * 2, 0.7, 0.2, (k * Math.PI) / 3, STEEL_PALE);
    }
    b.prism([0, 0, 0.1], [0, 0, 1], 3.6, 2.8, 10, STEEL, GOLD);
    for (let k = 0; k < 4; k++) {
      const a = ((k + 0.5) * Math.PI) / 2;
      const [x, y] = turned(r + 3, a);
      b.prism([x, y, -deep], [x, y, 5], 1, 0.9, 6, STEEL_DARK);
      b.prism([x, y, 5], [x, y, 7.4], 1.3, 0.8, 6, GOLD);
    }
    if (arm !== null) {
      b.prism([0, 0, -deep - 9], [0, 0, -deep], 5, r * 0.8, 10, STEEL_DARK);
      for (const side of [-1, 1]) {
        const [x, y] = turned(r + 18, arm);
        const [u, v] = turned(side * 11, arm + Math.PI / 2);
        b.box([x + u, y + v, -5], 44, 3.4, 3.4, arm, STEEL_DARK);
      }
    }
  });
}

/** Ses cinq pales, sous la grille (elles tournent) */
export function fanBlades(): BufferGeometry {
  return built(24, (b) => {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const color = k % 2 ? "#e9eef0" : "#d3dce0";
      const [p, q] = [turned(3, a, 0.6), turned(3, a + 0.5, 0.25)];
      const [s, t] = [
        turned(23.4, a + 0.12, 0.6),
        turned(23.4, a + 0.72, 0.25),
      ];
      b.tri(p, s, t, color, true);
      b.tri(p, t, q, color, true);
    }
  });
}
