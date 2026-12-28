import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { lowPoly, pick, quad } from "../progression/climb-models";
import { CUP_PLINTH, CUP_PLINTHS, HONOUR, WING } from "./cup-wing";

/**
 * L'aile des coupes, modelée (cup-wing.ts), dans son repère : x vers l'est, y vers le nord,
 * z au-dessus de son sol. Et les trophées, chacun dans les trois métaux.
 */

const { cos, sin, PI, asin } = Math;
const TAU = PI * 2;
const WALL = ["#f1e4c6", "#e9dab8", "#f6ecd4"];
const INSIDE = ["#27406b", "#223961", "#2d4877"];
const TRIM = ["#d9c49a", "#cbb488"];
const FLOOR = ["#e4d2ae", "#d8c49c", "#efe0c2"];
const GOLD = ["#f2bb35", "#ffd257", "#dfa325"];
const CHECK = ["#f4efe2", "#2b2d38"];
const LAMP = "#ffe3a0";
const DARK = "#4f3423";

/** La bannière de chaque coupe, derrière son socle : le fond, le liseré */
const BANNERS: Readonly<Record<string, readonly [string, string]>> = {
  neon: ["#2a1a44", "#ff3fa8"],
  wild: ["#e8772a", "#5b3216"],
  galaxy: ["#4632ac", "#ffd23f"],
  mystery: ["#12806f", "#d79bff"],
  prestige: ["#a83246", "#ffe6a0"],
};

const { inner, outer, wall, half, terrace } = WING;

const on = (a: number, r: number, z: number): Vec => [
  cos(a) * r,
  sin(a) * r,
  z,
];

const ring = (
  b: LowPolyBuilder,
  [a, c]: readonly [number, number],
  [r0, z0]: readonly [number, number],
  [r1, z1]: readonly [number, number],
  color: string,
  other = color
) =>
  quad(
    b,
    [on(a, r0, z0), on(c, r0, z0), on(c, r1, z1), on(a, r1, z1)],
    color,
    other
  );

const whole = (count: number): [number, number][] =>
  Array.from({ length: count }, (_, k) => [
    (k / count) * TAU,
    ((k + 1) / count) * TAU,
  ]);

/** Les pans des deux moitiés du mur, coupés net aux passages */
function spans(count: number): [number, number][] {
  const out: [number, number][] = [];
  const cut = asin(half / inner);
  for (const from of [0, PI]) {
    const [a, z] = [from + cut, from + PI - cut];
    for (let k = 0; k < count; k++) {
      out.push([a + ((z - a) * k) / count, a + ((z - a) * (k + 1)) / count]);
    }
  }
  return out;
}

/** Les quatre bouts du mur */
const ENDS: readonly number[] = [0, PI].flatMap((from) => [
  from + asin(half / inner),
  from + PI - asin(half / inner),
]);

/** Le mur, sa corniche, ses quatre piliers à lanterne et la terrasse */
export const wingShellModel = (): BufferGeometry =>
  lowPoly((b) => {
    for (const [n, span] of spans(12).entries()) {
      const back: [number, number] = [span[1], span[0]];
      ring(b, span, [outer, -4], [outer, wall], pick(WALL, n));
      ring(b, span, [outer + 1, -4], [outer + 1, 4], TRIM[n % 2]);
      ring(b, span, [outer + 1, 4], [outer, 4], TRIM[1]);
      ring(b, back, [inner, 0], [inner, wall], pick(INSIDE, n));
      ring(b, back, [inner - 0.6, 0], [inner - 0.6, 2.4], DARK);
      ring(b, back, [inner - 0.5, 21], [inner - 0.5, 22.6], GOLD[n % 2]);
      ring(b, span, [outer + 2, wall], [outer + 2, wall + 2], TRIM[0]);
      ring(b, back, [inner - 2, wall], [inner - 2, wall + 2], TRIM[0]);
      ring(b, span, [outer + 2, wall + 2], [inner - 2, wall + 2], TRIM[1]);
      ring(b, back, [inner - 2, wall], [outer + 2, wall], TRIM[1]);
    }
    for (const a of ENDS) {
      const [x, y] = on(a, (inner + outer) / 2, 0);
      b.box([x, y, -3], 7, 7, wall + 5, a, WALL[0], true);
      b.box([x, y, wall + 2], 9, 9, 2, a, GOLD[0], true);
      b.box([x, y, wall + 4], 3.6, 3.6, 5, a, LAMP);
      b.pyramid([x, y, wall + 9], 6, 4, a, GOLD[2]);
    }
    for (const [n, span] of whole(24).entries()) {
      ring(b, span, [terrace, -9], [terrace, 0], TRIM[n % 2]);
      ring(b, span, [terrace, 0], [inner, 0], pick(FLOOR, n));
    }
  }, 73);

export const wingFarModel = (): BufferGeometry =>
  lowPoly((b) => {
    for (const [n, span] of spans(5).entries()) {
      ring(b, span, [outer, -4], [outer, wall + 2], pick(WALL, n));
      ring(b, [span[1], span[0]], [inner, 0], [inner, wall + 2], INSIDE[n % 2]);
      ring(b, span, [outer, wall + 2], [inner, wall + 2], TRIM[1]);
    }
    for (const span of whole(12)) {
      ring(b, span, [terrace, -8], [terrace, 0], TRIM[0]);
      ring(b, span, [terrace, 0], [0, 0], FLOOR[1]);
    }
  }, 79);

/** Dedans : la piste en damier, les socles et leurs bannières, la place d'honneur */
export const wingHallModel = (): BufferGeometry =>
  lowPoly((b) => {
    for (const [n, span] of whole(36).entries()) {
      ring(b, span, [inner, 0.12], [43, 0.12], pick(FLOOR, n));
      ring(b, span, [43, 0.14], [39.5, 0.14], CHECK[n % 2]);
      ring(b, span, [39.5, 0.14], [36, 0.14], CHECK[(n + 1) % 2]);
      ring(b, span, [36, 0.12], [0, 0.12], pick(INSIDE, n));
    }
    // Une ligne de départ à chaque passage
    for (const s of [-1, 1]) {
      for (let k = 0; k < 10; k++) {
        for (const j of [0, 1]) {
          const x = s * (inner - 5 + j * 5);
          b.box([x, (k - 4.5) * 5, 0], 5, 5, 0.24, 0, CHECK[(k + j) % 2]);
        }
      }
    }
    for (const [n, { cup, a, u, v }] of CUP_PLINTHS.entries()) {
      const { r, tall } = CUP_PLINTH;
      const [cloth, edge] = BANNERS[cup];
      const from = b.vertexCount;
      b.prism([0, 0, 0], [0, 0, 1.6], r + 0.6, r, 8, DARK, TRIM[1]);
      b.prism(
        [0, 0, 1.6],
        [0, 0, tall - 1.6],
        r - 1.4,
        r - 1.7,
        8,
        pick(WALL, n)
      );
      b.prism(
        [0, 0, tall - 1.6],
        [0, 0, tall],
        r - 0.8,
        r - 0.3,
        8,
        edge,
        cloth
      );
      b.box([0, -r + 0.6, 2.4], 7.4, 1, 6, 0, GOLD[0], true);
      for (const [k, w] of [2.9, 2.3, 2.7].entries()) {
        b.box([0, -r - 0.02, 6.6 - k * 1.5], w * 2, 0.3, 0.5, 0, DARK);
      }
      // (sa bannière pend au mur, juste derrière)
      const y = inner - 54 - 1.6;
      quad(
        b,
        [
          [-7, y, 7],
          [7, y, 7],
          [7, y, 24],
          [-7, y, 24],
        ],
        edge
      );
      quad(
        b,
        [
          [-5.8, y - 0.3, 8.4],
          [5.8, y - 0.3, 8.4],
          [5.8, y - 0.3, 22.8],
          [-5.8, y - 0.3, 22.8],
        ],
        cloth
      );
      b.tri([-7, y, 7], [0, y, 2.6], [7, y, 7], edge, true);
      b.prism([-8, y, 24], [8, y, 24], 0.7, 0.7, 5, GOLD[0]);
      b.turn(from, [0, 0, 0], -a - PI / 2);
      b.shift(from, u, -v);
    }
    // La place d'honneur : un pas de tir en damier (la fusée s'y pose : championModel)
    b.prism(
      [0, 0, 0],
      [0, 0, 1.6],
      HONOUR.r + 0.8,
      HONOUR.r,
      16,
      DARK,
      TRIM[1]
    );
    b.prism(
      [0, 0, 1.6],
      [0, 0, HONOUR.tall],
      HONOUR.r - 1.5,
      HONOUR.r - 2,
      16,
      GOLD[2],
      GOLD[0]
    );
    for (const [n, span] of whole(16).entries()) {
      const z = HONOUR.tall + 0.1;
      ring(b, span, [12, z], [8.5, z], CHECK[n % 2]);
      ring(b, span, [8.5, z], [5, z], CHECK[(n + 1) % 2]);
    }
  }, 83);

/** Une lampe de la place d'honneur : elle s'allume à chaque coupe gagnée */
export const honourLampModel = (lit: boolean): BufferGeometry =>
  lowPoly((b) => {
    b.prism([0, 0, 0], [0, 0, 1], 1.5, 1.2, 6, DARK, GOLD[2]);
    b.blob([0, 0, 2], 1.3, 1.6, lit ? "#ffe27a" : "#5d5560", 0.05, lit);
  }, 89);

/**
 * La fusée du champion (design/vehicles/blender/fusee.py), debout sur le pas de tir, une
 * fois les cinq coupes gagnées : ses proportions, sur ses ailerons, son cockpit et ses
 * trois roues tournés vers l'entrée (-x).
 */
export const championModel = (): BufferGeometry =>
  lowPoly((b) => {
    const [red, dark, shell, tyre] = [
      "#e23b32",
      "#b3262a",
      "#f8f4ea",
      "#2b2d38",
    ];
    const hull: readonly (readonly [number, number, string])[] = [
      [2.6, 2.1, red],
      [4.2, 2.75, shell],
      [7.2, 3.35, red],
      [14.4, 3.2, GOLD[0]],
      [15, 3.15, shell],
      [18.8, 2.45, red],
      [21, 1.7, red],
      [22.6, 0.8, GOLD[1]],
      [23.4, 0.3, GOLD[1]],
    ];
    for (let k = 0; k + 1 < hull.length; k++) {
      const [z, r, color] = hull[k];
      const [top, next] = hull[k + 1];
      b.prism([0, 0, z], [0, 0, top], r, next, 12, color);
    }
    // (la tuyère)
    b.prism([0, 0, 1.6], [0, 0, 2.7], 1.3, 1.3, 10, tyre);
    b.prism([0, 0, 0.3], [0, 0, 1.6], 2.2, 1.4, 10, "#d6dce4", "#ffb02e");
    // (les trois ailerons, leurs pointes au sol)
    for (const a of [0, (TAU * 7) / 24, (-TAU * 7) / 24]) {
      const outline = [
        [2, 8.6],
        [4.4, 6.6],
        [6.4, 3.6],
        [7, 0.6],
        [6, 0],
        [4.8, 1],
        [2, 3.4],
      ] as const;
      const at = ([r, z]: readonly [number, number], s: number): Vec => [
        cos(a) * r - sin(a) * s * 0.3,
        sin(a) * r + cos(a) * s * 0.3,
        z,
      ];
      for (let k = 1; k + 1 < outline.length; k++) {
        // (chaque joue tournée vers l'extérieur)
        b.tri(at(outline[0], 1), at(outline[k], 1), at(outline[k + 1], 1), red);
        b.tri(
          at(outline[0], -1),
          at(outline[k + 1], -1),
          at(outline[k], -1),
          red
        );
      }
      for (const [k, one] of outline.entries()) {
        const next = outline[(k + 1) % outline.length];
        quad(
          b,
          [at(one, -1), at(next, -1), at(next, 1), at(one, 1)],
          dark,
          red
        );
      }
    }
    // (les hublots)
    for (const s of [-1, 1]) {
      b.prism([0, s * 2.5, 16.8], [0, s * 3.05, 16.8], 1.15, 1.1, 10, GOLD[1]);
      b.prism([0, s * 3, 16.8], [0, s * 3.2, 16.8], 0.8, 0.75, 10, "#5cc8f0");
    }
  }, 101);

// ---- Les trophées ----

export type Medal = "bronze" | "silver" | "gold";
export const MEDALS: readonly Medal[] = ["gold", "silver", "bronze"];

/** Un métal : le clair, le moyen, l'ombre */
type Metal = readonly [string, string, string];
const METALS: Readonly<Record<Medal, Metal>> = {
  gold: ["#ffd95e", "#f4b92f", "#c98a1a"],
  silver: ["#eef3f8", "#c3ced9", "#8f9dac"],
  bronze: ["#e2a06a", "#c07a45", "#8a4f2a"],
};

/** Une silhouette (x, z) épaisse de `thick`, debout, son côté le plus large vers nous */
function slab(
  b: LowPolyBuilder,
  triangles: readonly (readonly [number, number])[][],
  edge: readonly (readonly [number, number])[],
  thick: number,
  z: number,
  [light, , dark]: Metal
) {
  const p = ([x, h]: readonly [number, number], s: number): Vec => [
    x,
    s * thick,
    z + h,
  ];
  for (const [i, j, k] of triangles) {
    b.tri(p(i, -1), p(j, -1), p(k, -1), light, true);
    b.tri(p(i, 1), p(j, 1), p(k, 1), light, true);
  }
  for (const [n, one] of edge.entries()) {
    const next = edge[(n + 1) % edge.length];
    b.tri(p(one, -1), p(next, -1), p(next, 1), dark, true);
    b.tri(p(one, -1), p(next, 1), p(one, 1), dark, true);
  }
}

/** Néon : un éclair planté sur un building aux fenêtres allumées */
function neon(b: LowPolyBuilder, metal: Metal) {
  const [light, mid, dark] = metal;
  b.box([0, 0, 0], 8, 6.4, 1, 0, dark);
  b.box([0, 0, 1], 6, 4.8, 8, 0, mid);
  b.box([2.2, 0.6, 1], 3.6, 3.4, 5, 0, light);
  b.box([0, 0, 9], 4.4, 3.4, 1.2, 0, light);
  for (let row = 0; row < 3; row++) {
    for (const x of [-1.9, 0, 1.9]) {
      for (const s of [-1, 1]) {
        b.box(
          [x, s * 2.4, 2.4 + row * 2.2],
          1.1,
          0.3,
          1.3,
          0,
          (row + x) % 2 ? "#25e6ff" : "#ff5fb4"
        );
      }
    }
  }
  const [p, q, r, s, t, u] = [
    [1.6, 9],
    [-2.4, 3.4],
    [-0.2, 3.4],
    [-1.5, -0.8],
    [2.6, 5],
    [0.4, 5],
  ] as const;
  slab(
    b,
    [
      [p, q, u],
      [q, r, u],
      [r, t, u],
      [r, s, t],
    ],
    [p, q, r, s, t, u],
    0.9,
    10.6,
    metal
  );
}

/** Sauvage : une carotte plantée sur sa pointe, coiffée d'un casque à cornes */
function wild(b: LowPolyBuilder, [light, mid, dark]: Metal) {
  b.prism([0, 0, 0], [0, 0, 1.2], 4.6, 3.8, 8, dark, mid);
  b.prism([0, 0, 1.2], [0, 0, 2.6], 2.6, 1.6, 8, mid, light);
  const flesh = ["#ff8a2a", "#f47a1c"];
  for (const [k, [z, r, top, wide]] of [
    [1.8, 0.7, 5, 1.7],
    [5, 1.7, 8, 2.6],
    [8, 2.6, 11.4, 3.2],
  ].entries()) {
    b.prism([0, 0, z], [0, 0, top], r, wide, 9, flesh[k % 2]);
  }
  for (const [x, z, y] of [
    [-0.8, 5.6, -1.9],
    [0.9, 7.2, -2.4],
  ]) {
    b.box([x, y, z], 1.6, 0.5, 0.35, 0, "#c9560f");
  }
  for (const x of [-1.1, 1.1]) {
    b.box([x, -2.85, 9], 0.9, 0.6, 1.5, 0, "#2b2d38");
  }
  // (le casque, sa bande, ses cornes, et les fanes qui dépassent)
  b.prism([0, 0, 10.8], [0, 0, 12.2], 3.9, 3.9, 9, dark, dark);
  b.prism([0, 0, 12.2], [0, 0, 14.2], 3.7, 2.8, 9, light);
  b.prism([0, 0, 14.2], [0, 0, 15.4], 2.8, 1, 9, mid, dark);
  for (const s of [-1, 1]) {
    b.prism([s * 3.2, 0, 12.4], [s * 5.6, 0, 13.4], 1.2, 0.9, 6, "#f7efdc");
    b.prism([s * 5.6, 0, 13.4], [s * 6.5, 0, 16.6], 0.9, 0.1, 6, "#fffaf0");
  }
  for (const [x, y, h] of [
    [-1.7, 0.4, 18.4],
    [0, -0.4, 19.6],
    [1.7, 0.4, 18.4],
  ]) {
    b.prism([x * 0.2, 0, 15], [x, y, h], 0.9, 0.2, 5, "#5fc13a");
  }
}

/** Galaxie : une planète à anneau et sa lune, sur une flamme */
function galaxy(b: LowPolyBuilder, [light, mid, dark]: Metal) {
  b.prism([0, 0, 0], [0, 0, 1.4], 4.2, 3.2, 8, dark, mid);
  b.prism([0, 0, 1.4], [0, 0, 5], 1.6, 0.7, 6, mid);
  // (une boule en tranches, ses bandes de nuages)
  const bands = [mid, light, dark, light, mid, light];
  for (const [k, color] of bands.entries()) {
    const [low, high] = [k, k + 1].map((n) => (n / bands.length - 0.5) * PI);
    b.prism(
      [0, 0, 9 + sin(low) * 4],
      [0, 0, 9 + sin(high) * 4],
      Math.max(0.05, cos(low) * 4),
      Math.max(0.05, cos(high) * 4),
      12,
      color
    );
  }
  const tilt = (a: number, r: number): Vec => [
    cos(a) * r,
    sin(a) * r * 0.9,
    9 + cos(a) * r * 0.36 + sin(a) * r * 0.2,
  ];
  for (const [n, [a, c]] of whole(18).entries()) {
    for (const [r0, r1, color] of [
      [7.4, 6.2, n % 2 ? mid : light],
      [6, 5, dark],
    ] as const) {
      const p = [tilt(a, r0), tilt(c, r0), tilt(c, r1), tilt(a, r1)] as const;
      b.tri(p[0], p[1], p[2], color, true);
      b.tri(p[0], p[2], p[3], color, true);
    }
  }
  b.blob([-4.4, -1, 13.4], 1, 1, "#5ad8ff", 0.04);
}

/** Mystère : une clé prise dans un cristal, dont on voit les arêtes */
function mystery(b: LowPolyBuilder, metal: Metal) {
  const [light, mid, dark] = metal;
  b.prism([0, 0, 0], [0, 0, 1.2], 4.4, 3.6, 6, dark, mid);
  const corner = (k: number, z: number): Vec => on((k / 6) * TAU, 4.6, z);
  const [foot, top]: Vec[] = [
    [0, 0, 1],
    [0, 0, 18],
  ];
  const bar = (p: Vec, q: Vec) => b.prism(p, q, 0.32, 0.32, 4, "#a9f0e2");
  for (let k = 0; k < 6; k++) {
    const [low, next, high, over] = [
      corner(k, 4.4),
      corner(k + 1, 4.4),
      corner(k, 13.4),
      corner(k + 1, 13.4),
    ];
    bar(foot, low);
    bar(low, next);
    bar(low, high);
    bar(high, over);
    bar(high, top);
    // (le pied du cristal est plein, et une facette du haut sur trois)
    b.tri(foot, next, low, k % 2 ? "#4fbfae" : "#7fdccb", true);
    if (k % 3 === 1) {
      b.tri(top, high, over, "#c9fff4", true);
    }
  }
  // La clé : son anneau, sa tige, ses dents
  for (const [a, c] of whole(10)) {
    const p = (t: number): Vec => [cos(t) * 2, 0, 12.6 + sin(t) * 2];
    b.prism(p(a), p(c), 0.65, 0.65, 5, light);
  }
  b.prism([0, 0, 10.8], [0, 0, 4.6], 0.65, 0.65, 6, light);
  b.box([1.2, 0, 5], 2, 0.9, 0.9, 0, mid, true);
  b.box([1, 0, 6.8], 1.5, 0.9, 0.9, 0, mid, true);
}

type Spot = readonly [number, number];

/** Une vague découpée comme au théâtre : son dos et son creux, son liseré d'écume */
function billow(
  b: LowPolyBuilder,
  [back, hollow]: readonly [readonly Spot[], readonly Spot[]],
  [y, thick]: readonly [number, number],
  water: Metal
) {
  const from = b.vertexCount;
  const faces: Spot[][] = [];
  for (let k = 0; k + 1 < back.length; k++) {
    faces.push(
      [back[k], back[k + 1], hollow[k + 1]],
      [back[k], hollow[k + 1], hollow[k]]
    );
  }
  slab(b, faces, [...back, ...[...hollow].reverse()], thick, 0, water);
  // (l'écume : un bourrelet sur le dos, plus gros vers la crête)
  for (let k = 0; k + 1 < back.length; k++) {
    const [p, q] = [back[k], back[k + 1]];
    const size = (n: number) => 0.3 + (0.45 * n) / back.length;
    b.prism([p[0], 0, p[1]], [q[0], 0, q[1]], size(k), size(k + 1), 5, FOAM);
  }
  b.shift(from, 0, y);
}

/** Un étage du yacht : plus court en haut, l'avant couché par le vent */
function storey(
  b: LowPolyBuilder,
  [x0, x1, x2, x3]: readonly [number, number, number, number],
  [w0, w1]: readonly [number, number],
  [z0, z1]: readonly [number, number],
  [side, roof]: readonly [string, string]
) {
  const p = (x: number, w: number, z: number): Vec => [x, w, z];
  for (const s of [-1, 1]) {
    quad(
      b,
      [
        p(x0, s * w0, z0),
        p(x1, s * w0, z0),
        p(x3, s * w1, z1),
        p(x2, s * w1, z1),
      ],
      side
    );
  }
  for (const [low, high] of [
    [x0, x2],
    [x1, x3],
  ]) {
    quad(
      b,
      [p(low, -w0, z0), p(low, w0, z0), p(high, w1, z1), p(high, -w1, z1)],
      side
    );
  }
  quad(b, [p(x2, -w1, z1), p(x3, -w1, z1), p(x3, w1, z1), p(x2, w1, z1)], roof);
}

const FOAM = "#f8f3e4";
const SEA: Metal = ["#1f7fc0", "#176aa8", "#0f4a82"];
const SWELL: Metal = ["#35a8d6", "#2790c0", "#176a9c"];
const GLASS = "#14233f";

/** Prestige : un yacht qui saute la vague, l'étrave en l'air */
function prestige(b: LowPolyBuilder, [light, mid, dark]: Metal) {
  b.prism([0, 0, 0], [0, 0, 1.4], 5, 4.2, 8, dark, mid);
  // (derrière lui, la grande vague dont la crête s'enroule ; devant, la petite)
  billow(
    b,
    [
      [
        [-6.2, 2.2],
        [-3.6, 3],
        [-1, 5],
        [1, 8],
        [2.8, 10.6],
        [5, 11.6],
        [6.8, 10.6],
        [7.2, 9],
      ],
      [
        [-5.2, 1],
        [-2.6, 1],
        [0.6, 1],
        [3.2, 1],
        [3.6, 6],
        [4.6, 8.8],
        [5.8, 9.4],
        [7.2, 9],
      ],
    ],
    [2.5, 0.9],
    SEA
  );
  // Le yacht : sa coque en tronçons, de la poupe à l'étrave
  const from = b.vertexCount;
  const hull = [
    // x, le pont (demi-largeur, hauteur), la quille (de même)
    [-5.2, 1.5, 2.2, 1, 0.5],
    [-2, 1.9, 2.1, 1.2, 0],
    [1.4, 1.8, 2.3, 0.9, 0],
    [4.2, 1.1, 2.8, 0.35, 0.8],
    [6.4, 0.08, 3.4, 0.05, 2.7],
  ] as const;
  for (let k = 0; k + 1 < hull.length; k++) {
    const [p, q] = [hull[k], hull[k + 1]];
    for (const s of [-1, 1]) {
      const deck = (one: typeof p | typeof q, drop = 0): Vec => [
        one[0],
        s * (one[1] + (one[3] - one[1]) * drop),
        one[2] + (one[4] - one[2]) * drop,
      ];
      quad(b, [deck(p), deck(q), deck(q, 0.3), deck(p, 0.3)], light);
      quad(
        b,
        [deck(p, 0.3), deck(q, 0.3), deck(q, 0.45), deck(p, 0.45)],
        GLASS
      );
      quad(
        b,
        [deck(p, 0.45), deck(q, 0.45), deck(q, 1), deck(p, 1)],
        mid,
        dark
      );
    }
    quad(
      b,
      [
        [p[0], -p[1], p[2]],
        [q[0], -q[1], q[2]],
        [q[0], q[1], q[2]],
        [p[0], p[1], p[2]],
      ],
      FOAM
    );
  }
  quad(
    b,
    [
      [-5.2, -1.5, 2.2],
      [-5.2, 1.5, 2.2],
      [-5.2, 1, 0.5],
      [-5.2, -1, 0.5],
    ],
    dark
  );
  storey(b, [-3.6, 3, -3.5, 2.3], [1.5, 1.4], [2.1, 2.8], [light, light]);
  storey(b, [-3.4, 2.3, -3.3, 1.5], [1.42, 1.32], [2.8, 3.6], [GLASS, light]);
  storey(b, [-3.7, 1.7, -3.6, 1.4], [1.5, 1.45], [3.6, 3.95], [light, mid]);
  storey(b, [-2.6, 0.5, -2.4, -0.3], [1, 0.9], [3.95, 4.8], [GLASS, light]);
  storey(b, [-3, 0, -2.7, -0.5], [1.15, 1.05], [4.8, 5.15], [light, mid]);
  // (le mât, son radar ; le pavillon à la poupe)
  b.prism([-1.8, 0, 5.1], [-2.3, 0, 7.4], 0.4, 0.14, 5, light);
  b.box([-2, 0, 6.2], 0.5, 1.9, 0.35, 0, mid, true);
  b.prism([-4.9, 0, 2.2], [-5.5, 0, 4.9], 0.12, 0.12, 4, dark);
  for (const [k, color] of ["#d8342f", FOAM].entries()) {
    const x = -5.5 - k;
    b.tri([x, 0, 4.8], [x - 1, 0.2, 4.7], [x, 0, 3.6], color, true);
    b.tri([x - 1, 0.2, 4.7], [x - 1, 0.2, 3.5], [x, 0, 3.6], color, true);
  }
  b.tilt(from, -0.26);
  b.lift(from, 6.2);
  b.shift(from, 0.7, 0);
  billow(
    b,
    [
      [
        [-6.4, 2.6],
        [-4.8, 4.4],
        [-3, 5],
        [-1, 4],
        [1, 3.5],
        [3, 4.3],
        [5, 5.6],
        [6.6, 4.4],
      ],
      [
        [-5.4, 1.8],
        [-4.4, 1],
        [-3, 1],
        [-1, 1],
        [1, 1],
        [3, 1],
        [4.4, 2.6],
        [6.6, 4.4],
      ],
    ],
    [-2.6, 0.9],
    SWELL
  );
  // (deux reflets sur la petite vague)
  for (const [x, z, long] of [
    [-3.6, 3.2, 2.2],
    [2.2, 2.4, 1.8],
  ]) {
    b.box([x, -3.5, z], long, 0.2, 0.35, 0, "#a5e4f4");
  }
  // (les gerbes, sous l'étrave)
  for (const [x, y, z, r] of [
    [6.4, -1.9, 7.6, 0.6],
    [7.2, -0.8, 8.9, 0.45],
    [5.2, -2.4, 8.4, 0.4],
  ]) {
    b.blob([x, y, z], r, r, FOAM, 0.05);
  }
}

const DRAWN: Readonly<
  Record<string, (b: LowPolyBuilder, metal: Metal) => void>
> = { neon, wild, galaxy, mystery, prestige };

/** Les coupes qui ont leur trophée (les autres : un socle vide) */
export const TROPHIES: readonly string[] = Object.keys(DRAWN);

export const cupTrophyModel = (cup: string, medal: Medal): BufferGeometry =>
  lowPoly((b) => DRAWN[cup](b, METALS[medal]), 97);
