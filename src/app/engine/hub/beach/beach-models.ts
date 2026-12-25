import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { beside } from "../canopy/canopy-layout";
import { lathe } from "../canopy/canopy-models";
import { lowPoly, pick, quad } from "../progression/climb-models";
import { VENDOR } from "./beach-folk";
import {
  BAR,
  BEACH,
  BEACH_RIM,
  BLADE,
  BUCKET,
  type BeachWay,
  CABINS,
  CHAIR,
  GROUND,
  HANDLE,
  ICE,
  KEEP,
  LEVEL,
  LIP,
  RAMP,
  RING,
  SHELL,
  TINES,
  TOP,
  TOWEL,
  TOWERS,
  WALL,
  beachDecks,
  onMap,
  wallWidth,
} from "./beach-layout";

/**
 * La Plage du Château de sable, modelée : le château (son mur, sa rampe, son donjon en deux
 * pâtés, ses tours), la pelle, la serviette, le râteau, le seau, les cabines, la paillote, les
 * vacanciers. Repère : BEACH, x vers l'est, y vers le nord, z au-dessus de la mer. `far` : de
 * loin.
 */

const TURN = Math.PI * 2;
const SAND = ["#e3c485", "#dcbb78", "#e9cd92", "#d8b670"];
const WET = ["#c39c5e", "#b99255", "#cba567"];
const ROAD = ["#efd9a4", "#ead29a", "#f2deae"];
const RED = ["#e2503a", "#d94732"];
const CREAM = ["#f8f0dc", "#f1e6cb"];
const BLUE = ["#3f9fc4", "#3892b6"];
const YELLOW = ["#f4c53d", "#ecb92f"];
const WOOD = ["#a87a4c", "#96693f", "#b8895a"];
const STRAW = ["#d9b85e", "#c9a64c", "#e4c874"];
const SKINS = ["#f0c39a", "#c98d62", "#8d5a3a", "#e8b088"];
const SUITS = ["#e2503a", "#3f9fc4", "#f4c53d", "#5fae6a", "#b45fae"];
const PINK = ["#f2b8a6", "#f8d8c8", "#e9a392"];
const GLASS = "#ffd27a";
const DARK = "#5b4128";
const ROOT = LEVEL - 6;

const here = (x: number, y: number, z: number): Vec => [
  x - BEACH.x,
  BEACH.y - y,
  z,
];
const local = (x: number, y: number, z: number): Vec => [x, -y, z];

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
  b.shift(from, x - BEACH.x, BEACH.y - y);
  b.lift(from, z);
}

// ---- Le château ----

/** Le sable mouillé au pied, sec en haut */
const sandAt = (z: number, n: number) => pick(z < LEVEL + 7 ? WET : SAND, n);

/** Des créneaux en rond */
function crenels(
  b: LowPolyBuilder,
  [cx, cy, z]: Vec,
  r: number,
  count: number,
  size: number
) {
  for (let k = 0; k < count; k++) {
    const a = ((k + 0.5) / count) * TURN;
    b.box(
      [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z - 0.5],
      size * 0.62,
      size,
      size * 0.9,
      a,
      pick(SAND, k)
    );
  }
}

/** Un drapeau en papier sur son cure-dent */
function flag(b: LowPolyBuilder, [x, y, z]: Vec, tall: number, tint: string) {
  b.prism([x, y, z - 2], [x, y, z + tall], 0.7, 0.5, 5, CREAM[0]);
  b.tri(
    [x, y, z + tall],
    [x, y, z + tall * 0.55],
    [x + tall * 0.6, y + 1.5, z + tall * 0.78],
    tint,
    true
  );
}

/** Un pâté de seau : évasé vers le bas, ses rainures, son bourrelet, ses créneaux */
function pate(
  b: LowPolyBuilder,
  c: Vec,
  r: number,
  tall: number,
  far: boolean
) {
  const from = b.vertexCount;
  const sides = far ? 8 : 18;
  const rows = [
    [r * 1.04, 0],
    [r * 1.0, tall * 0.12],
    [r * 0.93, tall * 0.55],
    [r * 0.88, tall * 0.82],
    [r * 0.95, tall * 0.84],
    [r * 0.94, tall],
    [0.01, tall],
  ] as const;
  lathe(
    b,
    rows,
    sides,
    (j, k) =>
      j === 5 ? pick(ROAD, k) : sandAt(c[2] + rows[j][1], j * 3 + (k % 2)),
    (a, j) => (far || j > 2 ? 1 : 1 + 0.018 * Math.cos(a * 9))
  );
  b.shift(from, c[0], c[1]);
  b.lift(from, c[2]);
  if (!far) {
    crenels(
      b,
      [c[0], c[1], c[2] + tall],
      r * 0.84,
      Math.max(5, Math.round(r / 3.4)),
      Math.max(3.4, r * 0.2)
    );
  }
}

/** Un coquillage en éventail plaqué contre un mur : centre, cap (rad), taille */
function fan(b: LowPolyBuilder, c: Vec, a: number, size: number) {
  const ribs = 7;
  const spot = (k: number): Vec => {
    const t = (k / ribs - 0.5) * 2.6;
    const out = k % 2 ? 0.5 : 1.3;
    const side = Math.sin(t) * size;
    return [
      c[0] + Math.cos(a) * out - Math.sin(a) * side,
      c[1] + Math.sin(a) * out + Math.cos(a) * side,
      c[2] + Math.cos(t) * size,
    ];
  };
  const foot: Vec = [c[0] + Math.cos(a), c[1] + Math.sin(a), c[2] - size * 0.3];
  for (let k = 0; k < ribs; k++) {
    b.tri(foot, spot(k), spot(k + 1), pick(PINK, k), true);
  }
}

/** Une fenêtre arrondie, creusée dans le sable (allumée : la bougie derrière) */
function hole(b: LowPolyBuilder, c: Vec, a: number, w: number, tall: number) {
  const spot = (side: number, up: number, out: number): Vec => [
    c[0] + Math.cos(a) * out - Math.sin(a) * side,
    c[1] + Math.sin(a) * out + Math.cos(a) * side,
    c[2] + up,
  ];
  for (const [grow, out, tint, lit] of [
    [1.35, 0.5, WET[1], false],
    [1, 0.9, GLASS, true],
  ] as const) {
    const ww = w * grow;
    const p = [
      spot(-ww, 0, out),
      spot(ww, 0, out),
      spot(ww, tall * 0.6, out),
      spot(ww * 0.6, tall * 0.9 * grow, out),
      spot(-ww * 0.6, tall * 0.9 * grow, out),
      spot(-ww, tall * 0.6, out),
    ];
    for (let k = 1; k + 1 < p.length; k++) {
      b.tri(p[0], p[k], p[k + 1], tint, true, lit);
    }
  }
}

/** Le dessus d'une voie de sable, ses flancs jusqu'au sol, ses murets à créneaux */
function sandWay(b: LowPolyBuilder, way: BeachWay, far: boolean) {
  const { line, half } = way;
  const out = half + BEACH_RIM;
  const rails = beachDecks().find((one) => one.id === way.id)!.rails;
  const step = far ? 12 : 1;
  // (la rampe finit dans le chemin de ronde : juste sous lui)
  const dip = way === RAMP ? 0.12 : 0;
  const edge = (k: number, s: number, up: number, more = 0): Vec => {
    const [x, y] = beside(line, k, s, out + more);
    return here(x, y, line[k][2] - dip + up);
  };
  const base = (k: number, s: number): Vec => {
    const [x, y] = beside(line, k, s, out + (line[k][2] - LEVEL) * 0.05);
    return here(x, y, ROOT);
  };
  for (let k = 0; k + step < line.length; k += step) {
    const n = k + step;
    quad(
      b,
      [edge(k, 1, 0), edge(k, -1, 0), edge(n, -1, 0), edge(n, 1, 0)],
      pick(ROAD, k),
      pick(ROAD, k + 1)
    );
    for (const s of [1, -1]) {
      if (way === RING) {
        continue;
      }
      const mid = (at: number) => {
        const [p, q] = [edge(at, s, 0), base(at, s)];
        const t = Math.max(0, p[2] - LEVEL - 7) / Math.max(1, p[2] - q[2]);
        return p.map((v, i) => v + (q[i] - v) * t) as Vec;
      };
      const side = [
        [edge(k, s, 0), edge(n, s, 0), mid(n), mid(k), pick(SAND, k)],
        [mid(k), mid(n), base(n, s), base(k, s), pick(WET, k)],
      ] as const;
      for (const [p, q, r, t, tint] of side) {
        quad(b, s > 0 ? [q, p, t, r] : [p, q, r, t], tint);
      }
    }
    if (far) {
      continue;
    }
    for (const [s, bit] of [
      [1, 1],
      [-1, 2],
    ]) {
      if (!rails.some(([a, c, sides]) => k >= a && k < c && sides & bit)) {
        continue;
      }
      const high = k % 4 < 2 ? 7.4 : 4.4;
      // (dans l'angle de deux voies, il s'amincit jusqu'au bord de l'autre)
      const wide = [k, n].map((at) => wallWidth(way, at, s));
      if (Math.max(...wide) <= 1) {
        continue;
      }
      const inner = -BEACH_RIM + 1;
      const [from, to] = wide.map((w) => Math.max(1, w) - BEACH_RIM);
      const [a, c, d, e] = [
        edge(k, s, 0, inner),
        edge(n, s, 0, inner),
        edge(n, s, 0, to),
        edge(k, s, 0, from),
      ];
      const up = (p: Vec): Vec => [p[0], p[1], p[2] + high];
      const faces: [Vec, Vec, Vec, Vec][] = [
        [a, c, up(c), up(a)],
        [d, e, up(e), up(d)],
        [up(a), up(c), up(d), up(e)],
        [e, a, up(a), up(e)],
        [c, d, up(d), up(c)],
      ];
      for (const [i, f] of faces.entries()) {
        quad(b, s > 0 ? [f[1], f[0], f[3], f[2]] : f, pick(SAND, k + i));
      }
    }
  }
}

function castleModel(far: boolean): BufferGeometry {
  return lowPoly((b) => {
    const sides = far ? 12 : 48;
    // Le mur sous le chemin de ronde
    const wall = [
      [WALL + 1.5, ROOT],
      [WALL + 0.5, LEVEL + 7],
      [WALL - 0.6, TOP - 8],
      [WALL, TOP - 6],
      [WALL - 1, TOP - 0.2],
    ] as const;
    lathe(b, wall, sides, (j, k) => pick(j === 0 ? WET : SAND, j * 5 + k));
    sandWay(b, RING, far);
    sandWay(b, RAMP, far);
    // Le donjon : deux pâtés, un cornet de glace à l'envers pour toit
    pate(b, [0, 0, TOP - 2], KEEP.r - 0.5, 50, far);
    pate(b, [0, 0, TOP + 47], 30, 36, far);
    lathe(
      b,
      [
        [23, TOP + 83],
        [17, TOP + 95],
        [0.6, TOP + 118],
      ],
      far ? 6 : 14,
      (j, k) => pick((j + k) % 2 ? ["#d99a4e"] : ["#c98840"], k)
    );
    if (far) {
      return;
    }
    // Des fenêtres et des coquillages, jamais bien alignés
    for (const [k, a] of [0.3, 1.45, 2.5, 3.6, 4.55, 5.5].entries()) {
      hole(
        b,
        [Math.cos(a) * 43.5, Math.sin(a) * 43.5, TOP + 14 + (k % 3) * 4],
        a,
        4,
        11
      );
      fan(
        b,
        [
          Math.cos(a + 0.52) * 43.6,
          Math.sin(a + 0.52) * 43.6,
          TOP + 24 - (k % 2) * 7,
        ],
        a + 0.52,
        5 + (k % 3)
      );
    }
    for (const a of [0.9, 2.6, 4.2, 5.7]) {
      hole(b, [Math.cos(a) * 28, Math.sin(a) * 28, TOP + 58], a, 3, 9);
    }
    // (la grande porte du mur, au nord-ouest, et sa coquille Saint-Jacques)
    const door = 2.2;
    const [dx, dy] = [Math.cos(door), Math.sin(door)];
    hole(b, [dx * (WALL + 0.6), dy * (WALL + 0.6), LEVEL - 1], door, 9, 24);
    fan(b, [dx * (WALL + 0.8), dy * (WALL + 0.8), LEVEL + 28], door, 8);
    // L'entrée de la rampe : deux bâtons de glace, une guirlande de fanions
    const posts = [1, -1].map((s) =>
      beside(RAMP.line, 1, s, RAMP.half + BEACH_RIM + 4)
    );
    const [p, q] = posts.map(([x, y]) => here(x, y, LEVEL + 33));
    for (const [n, one] of [p, q].entries()) {
      b.prism([one[0], one[1], ROOT], one, 1.7, 1.7, 7, WOOD[2]);
      b.blob(one, 3.6, 5, n ? "#f4899b" : "#8fd0c0", 0.04);
    }
    for (let k = 0; k < 8; k++) {
      const spot = (t: number): Vec => [
        p[0] + (q[0] - p[0]) * t,
        p[1] + (q[1] - p[1]) * t,
        LEVEL + 33 - 14 * t * (1 - t),
      ];
      const [u, v, w] = [k / 8, (k + 1) / 8, (k + 0.5) / 8].map(spot);
      b.prism(u, v, 0.25, 0.25, 3, CREAM[1]);
      b.tri(u, v, [w[0], w[1], w[2] - 3.6], pick(SUITS, k), true);
    }
    // Les tours
    for (const [k, { x, y, r, top }] of TOWERS.entries()) {
      const c = here(x, y, ROOT);
      pate(b, c, r, top - ROOT, false);
      flag(b, [c[0], c[1], top], 20 + (k % 3) * 4, pick([...SUITS], k));
    }
  }, 301);
}

// ---- La pelle, le râteau, le seau ----

function plastic(
  b: LowPolyBuilder,
  way: BeachWay,
  tints: readonly string[],
  thick: number,
  lift: number
) {
  const { line, half } = way;
  const out = half + BEACH_RIM;
  const { rails } = beachDecks().find((one) => one.id === way.id)!;
  for (let k = 0; k + 1 < line.length; k++) {
    const spot = (n: number, s: number, up: number, more = 0): Vec => {
      const [x, y] = beside(line, n, s, out + more);
      return here(x, y, line[n][2] + lift + up);
    };
    quad(
      b,
      [spot(k, 1, 0), spot(k, -1, 0), spot(k + 1, -1, 0), spot(k + 1, 1, 0)],
      pick(tints, k)
    );
    quad(
      b,
      [
        spot(k, -1, -thick),
        spot(k, 1, -thick),
        spot(k + 1, 1, -thick),
        spot(k + 1, -1, -thick),
      ],
      RED[1]
    );
    // Ses bords relevés
    for (const s of [1, -1]) {
      // (dans l'angle avec le chemin de ronde, il s'arrête au bord de l'autre voie)
      const wide = [k, k + 1].map((at) => wallWidth(way, at, s));
      const railed =
        Math.min(...wide) > 3 &&
        rails.some(
          ([a, c, sides]) => k >= a && k < c && sides & (s > 0 ? 1 : 2)
        );
      const [from, to] = wide.map((w) => (railed ? w - BEACH_RIM : 0));
      // (ses bords montent avec elle)
      const rise = (n: number) =>
        railed ? Math.min(5, Math.max(0.4, line[n][2] - LEVEL - 1.4)) : 0.4;
      const p: [Vec, Vec, Vec, Vec] = [
        spot(k, s, -thick, from),
        spot(k + 1, s, -thick, to),
        spot(k + 1, s, rise(k + 1), to),
        spot(k, s, rise(k), from),
      ];
      const q: [Vec, Vec, Vec, Vec] = [
        spot(k + 1, s, 0, -3),
        spot(k, s, 0, -3),
        spot(k, s, rise(k), -1),
        spot(k + 1, s, rise(k + 1), -1),
      ];
      const t: [Vec, Vec, Vec, Vec] = [p[3], p[2], q[3], q[2]];
      for (const f of [p, q, t]) {
        quad(b, s > 0 ? [f[1], f[0], f[3], f[2]] : f, RED[0]);
      }
    }
  }
}

function shovelModel(far: boolean): BufferGeometry {
  return lowPoly((b) => {
    if (far) {
      const [p, q] = [HANDLE.line[20], HANDLE.line.at(-14)!];
      b.prism(here(...p), here(...q), 13, 13, 4, RED[0]);
      return;
    }
    plastic(
      b,
      HANDLE,
      [...Array(6).fill(RED[0]), ...Array(3).fill(CREAM[0])],
      3,
      0.25
    );
    plastic(b, BLADE, [YELLOW[0], YELLOW[1]], 2.4, 0.3);
    // Le sable qui cale la lame
    const { y, half } = { y: TOWEL.y, half: BLADE.half };
    for (let k = 4; k + 1 < BLADE.line.length; k++) {
      const [x0, , z0] = BLADE.line[k];
      const [x1, , z1] = BLADE.line[k + 1];
      for (const s of [1, -1]) {
        const p = [
          here(x0, y - s * (half + 3), z0 - 2),
          here(x1, y - s * (half + 3), z1 - 2),
          here(x1, y - s * (half + 7), ROOT),
          here(x0, y - s * (half + 7), ROOT),
        ] as [Vec, Vec, Vec, Vec];
        quad(b, s > 0 ? [p[1], p[0], p[3], p[2]] : p, pick(SAND, k));
      }
    }
    const [x, , z] = LIP;
    quad(
      b,
      [
        here(x - 1, y + half + 3, z - 2),
        here(x - 1, y + half + 7, ROOT),
        here(x - 1, y - half - 7, ROOT),
        here(x - 1, y - half - 3, z - 2),
      ],
      SAND[1]
    );
    // La poignée, à cheval sur le mur : deux bouts ronds qui dépassent sous la voie
    b.prism(local(98, -94, 38.4), local(98, -46, 38.4), 5, 5, 8, YELLOW[0]);
    // Une béquille de sable sous le milieu du manche, hors de la rampe
    b.prism(local(202, -70, ROOT), local(200, -70, 16.8), 13, 10, 9, SAND[1]);
  }, 311);
}

function toysModel(far: boolean): BufferGeometry {
  return lowPoly((b) => {
    // Le râteau, planté dents en bas au bout de ses sillons, le manche en l'air
    const { y } = TINES[0];
    const [x0, x1] = [TINES[0].x, TINES.at(-1)!.x];
    const bar = LEVEL + 56;
    b.prism(here(x0 - 16, y, bar), here(x1 + 16, y, bar), 7, 7, 8, BLUE[0]);
    if (!far) {
      for (const [k, { x }] of TINES.entries()) {
        b.prism(
          here(x, y - 9, ROOT),
          here(x, y, bar),
          3.6,
          5.4,
          7,
          pick(BLUE, k)
        );
        b.blob(here(x, y - 8, LEVEL - 1), 12, 5, SAND[k % 4], 0.12);
      }
    }
    const mid = (x0 + x1) / 2;
    const far0 = here(mid, y + 2, bar);
    const tip = here(mid + 20, y + 92, bar + 168);
    b.prism(far0, tip, 7, 6, 8, BLUE[1]);
    b.prism(
      [far0[0], far0[1], far0[2] - 2],
      [far0[0] + 2, far0[1] - 9, far0[2] + 18],
      11,
      8,
      8,
      YELLOW[0]
    );
    b.blob(tip, 9, 9, YELLOW[1], 0.03);

    // Le seau, un peu de travers, à demi plein, son anse rabattue
    const from = b.vertexCount;
    const sides = far ? 8 : 20;
    lathe(
      b,
      [
        [27, -6],
        [30, 16],
        [30.4, 16],
        [33, 38],
        [33.3, 38],
        [36, 62],
        [39, 62],
        [39, 67],
        [34, 67],
        [33, 58],
        [0.01, 62],
      ],
      sides,
      (j, k) =>
        j === 2 || j === 3
          ? pick(CREAM, k)
          : j > 5 && j < 9
            ? YELLOW[k % 2]
            : j === 9
              ? pick(SAND, k)
              : RED[k % 2]
    );
    if (!far) {
      // (une étoile de mer peinte de chaque côté)
      for (const a of [0.7, 0.7 + Math.PI]) {
        const c: Vec = [Math.cos(a) * 33.4, Math.sin(a) * 33.4, 27];
        const p = (k: number): Vec => {
          const t = (k / 10) * TURN + Math.PI / 2;
          const r = k % 2 ? 3.4 : 8.6;
          const side = Math.cos(t) * r;
          const up = Math.sin(t) * r;
          const out = 0.5 + up * 0.13;
          return [
            c[0] + Math.cos(a) * out - Math.sin(a) * side,
            c[1] + Math.sin(a) * out + Math.cos(a) * side,
            c[2] + up,
          ];
        };
        for (let k = 0; k < 10; k++) {
          b.tri(
            [c[0] + Math.cos(a) * 1.2, c[1] + Math.sin(a) * 1.2, c[2]],
            p(k),
            p(k + 1),
            "#f08a3c",
            true
          );
        }
      }
      for (let k = 0; k < 12; k++) {
        const s = (t: number): Vec => {
          const a = (t / 12) * Math.PI;
          return [
            Math.cos(a) * 39,
            14 + Math.sin(a) * 28,
            65 - Math.sin(a) * 26,
          ];
        };
        b.prism(s(k), s(k + 1), 1.7, 1.7, 5, CREAM[1]);
      }
    }
    b.tilt(from, 0.07);
    place(b, from, [BUCKET.x, BUCKET.y, LEVEL], 0.9);
  }, 317);
}

// ---- La serviette ----

function towelModel(): BufferGeometry {
  return lowPoly((b) => {
    const { x, y, z, along, across, sun } = TOWEL;
    // (posée sur un sable plat : un voile de couleur au ras du sol)
    const flat = (u: number, v: number, up = 0.5): Vec =>
      here(x + u, y + v, z + up);
    const cols = 14;
    const u = (k: number) => -along + (k / cols) * 2 * along;
    for (let k = 0; k < cols; k++) {
      const tint =
        k === 0 || k === cols - 1 ? CREAM[0] : k % 2 ? BLUE[0] : "#6cc0d8";
      quad(
        b,
        [
          flat(u(k), across),
          flat(u(k + 1), across),
          flat(u(k + 1), -across),
          flat(u(k), -across),
        ],
        tint
      );
    }
    // Les franges, aux deux bouts
    for (let k = 0; k < 24; k++) {
      const v = -across + ((k + 0.5) / 24) * 2 * across;
      for (const s of [1, -1]) {
        b.tri(
          flat(s * along, v - 1.4),
          flat(s * along, v + 1.4),
          flat(s * (along + 7), v + (k % 3) - 1),
          CREAM[k % 2],
          true
        );
      }
    }
    // Le soleil : son disque est la cible
    const ring = (r: number, k: number, up: number): Vec =>
      flat(Math.cos((k / 24) * TURN) * r, Math.sin((k / 24) * TURN) * r, up);
    for (let k = 0; k < 24; k++) {
      b.tri(
        flat(0, 0, 0.9),
        ring(sun, k, 0.9),
        ring(sun, k + 1, 0.9),
        YELLOW[0],
        true
      );
      b.tri(
        flat(0, 0, 1.1),
        ring(12, k, 1.1),
        ring(12, k + 1, 1.1),
        RED[0],
        true
      );
      if (k % 2 === 0) {
        b.tri(
          ring(sun + 2, k - 0.7, 0.8),
          ring(sun + 2, k + 0.7, 0.8),
          ring(sun + 13, k, 0.8),
          "#f39a3a",
          true
        );
      }
    }
    // Quatre galets aux coins, un drapeau sur chacun
    for (const [k, [s, t]] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ].entries()) {
      const c = here(x + s * (along + 6), y + t * (across + 12), z);
      b.blob([c[0], c[1], z + 1], 5, 3.4, ["#9aa3a6", "#b0b6b4"][k % 2], 0.2);
      flag(b, [c[0], c[1], z + 3], 22, SUITS[k]);
    }
  }, 331);
}

// ---- Les gens ----

type Pose = "debout" | "assis" | "couche";
/** Un vacancier de 10 px, tourné vers +x */
function person(b: LowPolyBuilder, pose: Pose, n: number, hat?: string) {
  const skin = pick(SKINS, n);
  const suit = pick(SUITS, n * 3 + 1);
  const from = b.vertexCount;
  const low = pose === "assis" ? -2.6 : 0;
  for (const s of [1, -1]) {
    if (pose === "assis") {
      b.prism([0, s * 0.9, 1.2], [4.2, s * 1.2, 0.7], 0.75, 0.55, 5, skin);
    } else {
      b.prism([0, s * 0.9, 0], [0, s * 0.8, 4], 0.6, 0.8, 5, skin);
    }
    b.prism(
      [0, s * 1.7, 7 + low],
      pose === "debout"
        ? [1.2, s * 2.9, n % 2 ? 9.6 : 4.4]
        : [-1.8, s * 2.4, 4.2 + low],
      0.5,
      0.4,
      5,
      skin
    );
  }
  b.prism([0, 0, 3.6 + low], [0, 0, 5 + low], 1.5, 1.4, 7, suit);
  b.prism([0, 0, 5 + low], [0, 0, 7.4 + low], 1.4, 1.7, 7, n % 2 ? suit : skin);
  b.blob([0.1, 0, 9 + low], 1.5, 1.6, skin, 0.03);
  b.blob(
    [-0.4, 0, 9.7 + low],
    1.55,
    1.2,
    pick([DARK, "#c98b3a", "#2f2723"], n),
    0.08
  );
  if (hat) {
    b.prism([0, 0, 10 + low], [0, 0, 10.3 + low], 2.8, 2.7, 9, hat);
    b.prism([0, 0, 10.3 + low], [0, 0, 11.6 + low], 1.6, 1.3, 9, hat);
  } else {
    // (des lunettes de soleil)
    b.box([1.35, 0, 8.9 + low], 0.5, 2.1, 0.6, 0, "#2b2b33");
  }
  if (pose === "couche") {
    b.tilt(from, -Math.PI / 2);
    b.lift(from, 1.6);
  }
}

/** Un parasol et son pied, autour de (0, 0, 0) */
function parasol(b: LowPolyBuilder, tint: string, r = 9, tall = 17) {
  b.prism([0, 0, -2], [1.6, 0, tall], 0.45, 0.4, 5, CREAM[0]);
  const edge = (k: number): Vec => {
    const a = (k / 12) * TURN;
    return [1.6 + Math.cos(a) * r, Math.sin(a) * r, tall - 4 - Math.cos(a)];
  };
  for (let k = 0; k < 12; k++) {
    b.tri([1.6, 0, tall], edge(k), edge(k + 1), k % 2 ? CREAM[0] : tint, true);
  }
}

function campsModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [n, [x, y, deg]] of GROUND.camps.entries()) {
      const [px, py] = onMap(x, y);
      const from = b.vertexCount;
      b.box([4, 5, 0.1], 13, 6, 0.4, 0.05, pick(SUITS, n));
      b.box([4, 5, 0.3], 2, 6, 0.3, 0.05, CREAM[0]);
      const lying = b.vertexCount;
      person(b, n % 2 ? "couche" : "assis", n);
      b.shift(lying, n % 2 ? 9 : 3, 5);
      if (n % 3 !== 1) {
        const other = b.vertexCount;
        person(
          b,
          n % 3 ? "debout" : "assis",
          n + 5,
          n % 3 ? STRAW[0] : undefined
        );
        b.turn(other, [0, 0, 0], n);
        b.shift(other, 3, -6);
      }
      // (une glacière, un ballon)
      b.box([-5, -3, 0], 4, 3, 2.6, 0.4, BLUE[0]);
      b.box([-5, -3, 2.6], 4.2, 3.2, 0.7, 0.4, CREAM[0]);
      if (n % 2) {
        b.blob([12, -5, 1.6], 1.8, 1.8, YELLOW[0], 0.02);
      }
      parasol(b, pick(SUITS, n + 2));
      // (posé sur le sable qu'il y a là : le sable descend vers la mer)
      place(b, from, [px, py, CAMP_Z[n]], (deg * Math.PI) / 180);
    }
  }, 337);
}
/** La hauteur du sable sous chaque campement (mesurée sur l'île, beach.spec.ts la vérifie) */
export const CAMP_Z: readonly number[] = [2.3, 3.9, 10, 9.9, 9.9, 10, 10, 10.2];

// ---- Les cabines, la paillote, le glacier, le maître-nageur ----

function cabinsModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [n, { x, y }] of CABINS.entries()) {
      const from = b.vertexCount;
      const tint = pick(SUITS, n);
      const tall = 17 + (n % 3) * 1.4;
      const w = 7.4;
      // Les murs : des planches de deux couleurs, la porte vers la mer (−y ici)
      for (let k = 0; k < 6; k++) {
        const at = -w + ((k + 0.5) / 6) * 2 * w;
        const c = k % 2 ? CREAM[0] : tint;
        b.box([at, -6.6, 0], (2 * w) / 6, 0.8, tall, 0, c);
        b.box([at, 6.6, 0], (2 * w) / 6, 0.8, tall, 0, c);
        for (const s of [1, -1]) {
          b.box(
            [s * w, (at / w) * 6.2, 0],
            0.8,
            12.4 / 6,
            tall,
            0,
            k % 2 ? CREAM[1] : tint
          );
        }
      }
      // Le toit à deux pentes, ses pignons
      const ridge = tall + 6.5;
      for (const s of [1, -1]) {
        const p: [Vec, Vec, Vec, Vec] = [
          [0, -8.6, ridge],
          [0, 8.6, ridge],
          [s * 9.6, 8.6, tall - 1.4],
          [s * 9.6, -8.6, tall - 1.4],
        ];
        for (const drop of [0, -0.8]) {
          const f = p.map(([a, c, d]) => [a, c, d + drop]) as typeof p;
          b.tri(f[0], f[1], f[2], n % 2 ? WOOD[0] : BLUE[1], true);
          b.tri(f[0], f[2], f[3], n % 2 ? WOOD[2] : BLUE[0], true);
        }
        b.tri(
          [-w, s * 6.8, tall],
          [w, s * 6.8, tall],
          [0, s * 6.8, ridge - 0.6],
          CREAM[0],
          true
        );
      }
      // La porte, son cœur découpé, une marche, une lampe
      b.box([0, -7.1, 0.6], 6, 0.6, 12.4, 0, CREAM[1]);
      b.box([0, -7.3, 1], 5, 0.6, 11.6, 0, n % 2 ? BLUE[0] : WOOD[0]);
      b.blob([0, -7.6, 9.4], 0.9, 0.9, CREAM[0], 0.1);
      b.box([0, -9, -1], 7, 3.4, 1.6, 0, WOOD[1]);
      b.blob([5.2, -7.8, tall - 3], 1.1, 1.3, GLASS, 0.05, true);
      place(
        b,
        from,
        [x, y, LEVEL - 0.6],
        (GROUND.cabins[n][2] * Math.PI) / 180
      );
    }
  }, 347);
}

/** Les lampions de la paillote : du toit à ses quatre mâts, et entre eux */
export const LANTERNS: readonly Vec[] = (() => {
  const out: Vec[] = [];
  const poles = [0.5, 1.9, 3.5, 5.1].map((a, k) => [
    BAR.x + Math.cos(a) * (56 + (k % 2) * 8),
    BAR.y + Math.sin(a) * (44 + (k % 2) * 6),
  ]);
  for (const [k, [x, y]] of poles.entries()) {
    const next = poles[(k + 1) % 4];
    for (const [a, c, za, zc] of [
      [[BAR.x, BAR.y], [x, y], 40, 27],
      [[x, y], next, 27, 27],
    ] as const) {
      for (const t of [0.3, 0.52, 0.74]) {
        out.push([
          a[0] + (c[0] - a[0]) * t,
          a[1] + (c[1] - a[1]) * t,
          LEVEL + za + (zc - za) * t - 14 * t * (1 - t),
        ]);
      }
    }
    out.push([x, y, LEVEL + 27]);
  }
  return out;
})();

function barModel(far: boolean): BufferGeometry {
  return lowPoly((b) => {
    const { x, y } = BAR;
    const from = b.vertexCount;
    // Le toit de paille en trois jupes
    for (const [k, [r, z0, z1]] of [
      [27, 21, 31],
      [20, 29, 38],
      [12, 36, 46],
    ].entries()) {
      lathe(
        b,
        [
          [r, z0],
          [r * 0.42, z1],
          [0.01, z1 + 1],
        ],
        far ? 7 : 16,
        (j, n) => pick(STRAW, n * 2 + j + k),
        (a, j) => (j === 0 ? 1 + 0.05 * Math.cos(a * 8 + k) : 1)
      );
      lathe(
        b,
        [
          [r * 0.42, z1 - 1],
          [r, z0],
        ],
        far ? 7 : 16,
        () => STRAW[1]
      );
    }
    if (!far) {
      for (const a of [0.4, 1.97, 3.54, 5.11]) {
        b.prism(
          [Math.cos(a) * 15, Math.sin(a) * 15, -4],
          [Math.cos(a) * 14, Math.sin(a) * 14, 30],
          1.3,
          1,
          6,
          pick(WOOD, a * 3)
        );
      }
      // Le comptoir rond, ouvert derrière
      for (let k = 0; k < 15; k++) {
        const a = (k / 18) * TURN - 0.4;
        b.box(
          [Math.cos(a) * 14, Math.sin(a) * 14, -1],
          1.4,
          5.2,
          8,
          a,
          pick(WOOD, k)
        );
        b.box(
          [Math.cos(a) * 14.6, Math.sin(a) * 14.6, 7],
          4,
          5.4,
          0.8,
          a,
          WOOD[2]
        );
        if (k % 4 === 1) {
          b.prism(
            [Math.cos(a) * 14.4, Math.sin(a) * 14.4, 7.8],
            [Math.cos(a) * 14.4, Math.sin(a) * 14.4, 10],
            0.7,
            1,
            6,
            pick([YELLOW[0], "#e8743c", "#8fd0c0"], k)
          );
        }
      }
      person(b, "debout", 3, STRAW[2]);
    }
    place(b, from, [x, y, LEVEL], 0.3);
    if (far) {
      return;
    }
    // Les mâts et les guirlandes de lampions
    for (const [n, c] of LANTERNS.entries()) {
      const p = here(c[0], c[1], c[2]);
      if (n % 7 === 6) {
        b.prism(
          [p[0], p[1], ROOT],
          [p[0], p[1], p[2] + 2],
          1.1,
          0.8,
          5,
          WOOD[1]
        );
        continue;
      }
      const tint = pick(["#ff8a5a", "#ffd062", "#ff6f7d", "#9fe0b0"], n);
      b.blob([p[0], p[1], p[2] - 1.8], 1.9, 2.2, tint, 0.03, true);
      b.prism([p[0], p[1], p[2]], [p[0], p[1], p[2] + 0.8], 0.8, 0.6, 5, DARK);
      if (n % 7 < 5 && n % 7 !== 2) {
        const q = here(...(LANTERNS[n + 1] as [number, number, number]));
        b.prism(p, q, 0.18, 0.18, 3, DARK);
      }
    }
    // Deux tables hautes et leurs clients
    for (const [k, [dx, dy]] of [
      [-38, 24],
      [34, -30],
    ].entries()) {
      const c = here(x + dx, y + dy, LEVEL);
      b.prism(
        [c[0], c[1], ROOT],
        [c[0], c[1], LEVEL + 6],
        0.7,
        0.7,
        5,
        WOOD[1]
      );
      b.prism(
        [c[0], c[1], LEVEL + 6],
        [c[0], c[1], LEVEL + 6.7],
        3.4,
        3.4,
        9,
        WOOD[2]
      );
      for (const s of [1, -1]) {
        const one = b.vertexCount;
        person(b, "debout", k * 2 + (s > 0 ? 1 : 4));
        place(b, one, [x + dx + s * 5.4, y + dy, LEVEL], s > 0 ? Math.PI : 0);
      }
    }
  }, 349);
}

function smallModel(): BufferGeometry {
  return lowPoly((b) => {
    // La charrette du glacier : caisse rayée, parasol, trois cornets
    const cart = b.vertexCount;
    for (let k = 0; k < 6; k++) {
      b.box(
        [-6 + k * 2.4, 0, 2.4],
        2.4,
        7,
        6.4,
        0,
        k % 2 ? CREAM[0] : "#f08aa0"
      );
    }
    b.box([0, 0, 8.8], 15.6, 8, 0.8, 0, CREAM[0]);
    for (const s of [1, -1]) {
      b.prism([-4, s * 3.8, 2.6], [-4, s * 4.8, 2.6], 2.6, 2.6, 10, WOOD[1]);
      b.prism([9, s * 2.6, 6.6], [6, s * 2.6, 7.4], 0.4, 0.4, 5, WOOD[0]);
    }
    for (const [k, tint] of ["#fff3d0", "#f4899b", "#a8cf7d"].entries()) {
      const at = -4 + k * 3.2;
      b.prism([at, -2, 9.4], [at, -2, 12], 0.2, 1, 7, "#d99a4e");
      b.blob([at, -2, 12.8], 1.3, 1.3, tint, 0.04);
    }
    const shade = b.vertexCount;
    parasol(b, "#f08aa0", 10, 21);
    b.shift(shade, 3, 1);
    place(b, cart, [ICE.x, ICE.y, LEVEL], 0.12);
    // Marcello : canotier, tablier
    const from = b.vertexCount;
    person(b, "debout", 1, CREAM[0]);
    b.box([1.5, 0, 2.6], 0.4, 2.8, 4.6, 0, CREAM[0]);
    b.box([2.2, 0, 8.3], 0.5, 1.7, 0.4, 0, DARK);
    place(
      b,
      from,
      [VENDOR.x, VENDOR.y, VENDOR.z],
      VENDOR.turn,
      VENDOR.tall / 11.6
    );
    // La chaise du maître-nageur, et lui dessus, une bouée au montant
    const chair = b.vertexCount;
    for (const s of [1, -1]) {
      for (const t of [1, -1]) {
        b.prism(
          [s * 5.4, t * 5, -4],
          [s * 3, t * 3, 16],
          0.8,
          0.7,
          5,
          CREAM[1]
        );
      }
      b.prism([5, s * 4.6, 5], [5, s * -4.6, 5], 0.5, 0.5, 5, CREAM[0]);
    }
    b.box([0, 0, 15.6], 8, 8, 1, 0, RED[0]);
    b.box([-3.6, 0, 16], 0.9, 8, 7, 0, RED[0]);
    for (let k = 0; k < 12; k++) {
      const p = (n: number): Vec => {
        const a = (n / 12) * TURN;
        return [5.8, Math.cos(a) * 3.1, 9.4 + Math.sin(a) * 3.1];
      };
      b.prism(p(k), p(k + 1), 1, 1, 6, k % 3 ? RED[0] : CREAM[0]);
    }
    const guard = b.vertexCount;
    person(b, "assis", 4, RED[1]);
    b.lift(guard, 16.4);
    place(b, chair, [CHAIR.x, CHAIR.y, LEVEL], -Math.PI / 2 + 0.3);
    // Le grand coquillage au-dessus du terrier : ses côtes en éventail, dressées derrière sa bouche
    const shell = b.vertexCount;
    const ribs = 13;
    const rim = (k: number, r: number, back: number): Vec => {
      const a = (k / ribs - 0.5) * Math.PI * 1.06;
      const bump = k % 2 ? 0.95 : 1.05;
      return [
        Math.sin(a) * r * bump,
        -back - (k % 2 ? 1.8 : 0),
        Math.cos(a) * r * 0.92 * bump,
      ];
    };
    // (chaque anneau plus petit et plus au fond, au-dessus du bloc du terrier)
    const rings = [
      [13, 3],
      [15, 5],
      [16.4, 12],
      [15, 20],
      [9, 28],
      [0.5, 33],
    ];
    for (let j = 0; j + 1 < rings.length; j++) {
      const [[r0, d0], [r1, d1]] = [rings[j], rings[j + 1]];
      for (let k = 0; k < ribs; k++) {
        const p: [Vec, Vec, Vec, Vec] = [
          rim(k, r0, d0),
          rim(k + 1, r0, d0),
          rim(k + 1, r1, d1),
          rim(k, r1, d1),
        ];
        b.tri(p[0], p[1], p[2], pick(PINK, k + j), true);
        b.tri(p[0], p[2], p[3], pick(PINK, k + j), true);
      }
    }
    place(b, shell, [SHELL.x, SHELL.y, LEVEL], 0);
  }, 353);
}

/** Le fanion du donjon, à son mât : il flotte (beach-view.ts) */
export const bannerModel = (): BufferGeometry =>
  lowPoly((b) => {
    const wave = (t: number): Vec => [t * 44, Math.sin(t * 5) * 2.4 * t, 0];
    for (let k = 0; k < 8; k++) {
      const [p, q] = [wave(k / 8), wave((k + 1) / 8)];
      const [h0, h1] = [13 - k * 1.1, 13 - (k + 1) * 1.1];
      const at = (v: Vec, z: number): Vec => [v[0], v[1], z];
      b.tri(
        at(p, h0),
        at(p, -h0),
        at(q, -h1),
        k % 4 < 2 ? RED[0] : CREAM[0],
        true
      );
      b.tri(
        at(p, h0),
        at(q, -h1),
        at(q, h1),
        k % 4 < 2 ? RED[0] : CREAM[0],
        true
      );
    }
  }, 359);
/** Le mât du fanion : son pied, sa pointe */
export const MAST = { foot: TOP + 112, top: TOP + 158 } as const;

/** Un ballon de plage de géant, qui roule tout seul devant les cabines */
export const BALL = 8;
export const ballModel = (): BufferGeometry =>
  lowPoly((b) => {
    const rows = Array.from({ length: 9 }, (_, j) => {
      const t = (j / 8) * Math.PI;
      return [Math.max(0.01, Math.sin(t) * BALL), -Math.cos(t) * BALL] as const;
    });
    const tints = [RED[0], CREAM[0], BLUE[0], CREAM[0], YELLOW[0], CREAM[0]];
    lathe(b, rows, 12, (_, k) => tints[Math.floor(k / 2)]);
  }, 367);

const mast = (): BufferGeometry =>
  lowPoly(
    (b) => b.prism([0, 0, MAST.foot], [0, 0, MAST.top], 1.8, 1.2, 6, CREAM[0]),
    373
  );

export const beachModels = {
  chateau: () => castleModel(false),
  mat: mast,
  pelle: () => shovelModel(false),
  jouets: () => toysModel(false),
  serviette: towelModel,
  cabines: cabinsModel,
  paillote: () => barModel(false),
  vacanciers: campsModel,
  petit: smallModel,
} as const;
/** Vus de tout près seulement */
export const BEACH_SMALL = ["vacanciers", "petit"] as const;

/** De loin : le château, la pelle, le râteau et le seau, la paillote */
export const farModels = (): BufferGeometry[] => [
  castleModel(true),
  shovelModel(true),
  toysModel(true),
  barModel(true),
];
