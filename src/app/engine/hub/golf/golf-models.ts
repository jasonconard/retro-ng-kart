import { type BufferGeometry, Color } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { COLONEL, GOLFERS, PUTTERS } from "./golf-folk";
import {
  BALL,
  BOARD,
  BUNKERS,
  CARTS,
  CLUB,
  CURB_HALF,
  type Curb,
  FLAG,
  FUNNEL,
  GOLF,
  GOLF_LEVEL,
  HOLES,
  type Hole,
  LAMPS,
  LAMP_TALL,
  MILL,
  SIGNS,
  type Spot,
  beside,
  meshZ,
  nodeZ,
} from "./golf-layout";

/**
 * Le Golf des Géants, modelé (golf-layout.ts) : les allées tondues, drapées sur le sol de
 * l'île, leurs bordures, le moulin, le clubhouse, le drapeau et la balle qu'on voit de
 * loin, les pancartes, les voiturettes, les joueurs. Repère : GOLF, x vers l'est, y vers
 * le nord, z au-dessus de la mer. `far` : le modèle de loin.
 */

const FAIRWAY = ["#62a84c", "#559b43"];
const GREEN = ["#86cf63", "#7ac458"];
const SAND = ["#efdcab", "#e6cf97", "#dcc283"];
const CUP = "#2b2f2a";
const WHITE = "#f7f4e8";
const RED = "#d8453a";
const WOOD = ["#a8784a", "#9a6c41", "#b58655"];
const POST = "#6b4a30";
const BRICK = ["#b5614a", "#a65541", "#c27058"];
const MORTAR = "#e2d2b4";
const PLASTER = ["#f3ead2", "#eadfc3"];
const ROOF = ["#3f7f5a", "#387350", "#478b64"];
const TILES = ["#b8523e", "#a94838", "#c55f48"];
const GLASS = "#ffd98a";
const LAMP = "#ffe2a0";
const DARK = "#3a2c20";
const IRON = "#4c5257";

/** Au-dessus du sol : l'allée, le green, le sable, la coupe (px) */
const LIFT = { lane: 0.45, green: 0.7, sand: 0.95, cup: 1.15 } as const;
const CELL = 16;

const here = (x: number, y: number, z: number): Vec => [
  x - GOLF.x,
  GOLF.y - y,
  z,
];

function place(
  b: LowPolyBuilder,
  from: number,
  x: number,
  y: number,
  z: number,
  turn: number
) {
  b.turn(from, [0, 0, 0], turn);
  b.shift(from, x - GOLF.x, GOLF.y - y);
  b.lift(from, z);
}

/** Le morceau d'un contour convexe du côté où `side` est positif */
function clip(
  ring: readonly Spot[],
  side: (p: Spot) => number
): readonly Spot[] {
  const out: Spot[] = [];
  for (let k = 0; k < ring.length; k++) {
    const [p, q] = [ring[k], ring[(k + 1) % ring.length]];
    const [a, b] = [side(p), side(q)];
    if (a >= 0) {
      out.push(p);
    }
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

function fan(
  b: LowPolyBuilder,
  ring: readonly Spot[],
  color: string,
  z: (x: number, y: number) => number
) {
  const at = ([x, y]: Spot): Vec => here(x, y, z(x, y));
  for (let k = 1; k + 1 < ring.length; k++) {
    b.tri(at(ring[0]), at(ring[k]), at(ring[k + 1]), color, true);
  }
}

/**
 * Un contour convexe peint sur le sol : d'une pièce où il est plat, sinon coupé aux
 * facettes mêmes que l'île dessine (rien ne perce, rien ne flotte)
 */
function drape(
  b: LowPolyBuilder,
  ring: readonly Spot[],
  color: string,
  lift: number
) {
  const xs = ring.map((p) => p[0] / CELL);
  const ys = ring.map((p) => p[1] / CELL);
  const [i0, i1] = [Math.floor(Math.min(...xs)), Math.floor(Math.max(...xs))];
  const [j0, j1] = [Math.floor(Math.min(...ys)), Math.floor(Math.max(...ys))];
  let flat = true;
  for (let i = i0; i <= i1 + 1 && flat; i++) {
    for (let j = j0; j <= j1 + 1 && flat; j++) {
      flat = nodeZ(i, j) === GOLF_LEVEL;
    }
  }
  if (flat) {
    fan(b, ring, color, () => GOLF_LEVEL + lift);
    return;
  }
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const cell = [
        (p: Spot) => p[0] / CELL - i,
        (p: Spot) => i + 1 - p[0] / CELL,
        (p: Spot) => p[1] / CELL - j,
        (p: Spot) => j + 1 - p[1] / CELL,
      ].reduce(clip, ring);
      if (cell.length < 3) {
        continue;
      }
      const over = ([x, y]: Spot) => x / CELL - i - (y / CELL - j);
      for (const s of [1, -1]) {
        const facet = clip(cell, (p) => s * over(p));
        if (facet.length > 2) {
          fan(b, facet, color, (x, y) => meshZ(x, y) + lift);
        }
      }
    }
  }
}

/** Un ruban de part et d'autre d'une ligne, deux tons en bandes de tonte */
function lane(b: LowPolyBuilder, line: Hole["lanes"][number], half: number) {
  for (let k = 0; k + 1 < line.length; k++) {
    const ring = [
      beside(line, k, 1, half),
      beside(line, k + 1, 1, half),
      beside(line, k + 1, -1, half),
      beside(line, k, -1, half),
    ];
    drape(b, ring, FAIRWAY[(k >> 1) % 2], LIFT.lane);
  }
}

/** Un rond peint, en couronnes : [part du rayon, couleur], du bord vers le milieu */
function rounds(
  b: LowPolyBuilder,
  ring: readonly Spot[],
  [cx, cy]: Spot,
  bands: readonly (readonly [number, string])[],
  lift: number
) {
  const at = (p: Spot, k: number): Spot => [
    cx + (p[0] - cx) * k,
    cy + (p[1] - cy) * k,
  ];
  for (const [n, [k, color]] of bands.entries()) {
    const under = bands[n + 1]?.[0] ?? 0;
    for (let i = 0; i < ring.length; i++) {
      const [p, q] = [ring[i], ring[(i + 1) % ring.length]];
      drape(
        b,
        under > 0
          ? [at(p, k), at(q, k), at(q, under), at(p, under)]
          : [at(p, k), at(q, k), [cx, cy]],
        color,
        lift
      );
    }
  }
}

const middle = (ring: readonly Spot[]): Spot => [
  ring.reduce((sum, p) => sum + p[0], 0) / ring.length,
  ring.reduce((sum, p) => sum + p[1], 0) / ring.length,
];
const circle = (x: number, y: number, r: number, sides: number): Spot[] =>
  Array.from({ length: sides }, (_, k) => {
    const a = (k / sides) * Math.PI * 2;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });

/** Les six allées, leurs greens, le sable, l'entonnoir, les coupes */
export function lawnsModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const { lanes, half, green, cup } of HOLES) {
      for (const line of lanes) {
        lane(b, line, half);
      }
      if (green.length > 0) {
        rounds(
          b,
          green,
          middle(green),
          [
            [1, GREEN[0]],
            [0.74, GREEN[1]],
            [0.48, GREEN[0]],
            [0.24, GREEN[1]],
          ],
          LIFT.green
        );
      }
      rounds(
        b,
        circle(cup[0], cup[1], 11, 14),
        cup,
        [
          [1, WHITE],
          [0.82, CUP],
        ],
        LIFT.cup
      );
    }
    const { x, y, r } = FUNNEL;
    rounds(
      b,
      circle(x, y, r, 28),
      [x, y],
      [1, 0.86, 0.72, 0.58, 0.44, 0.3].map((k, n) => [
        k,
        n % 2 ? "#e9f0e6" : "#5bb8c4",
      ]),
      LIFT.lane
    );
    for (const [n, [cx, cy, rx, ry, turn]] of BUNKERS.entries()) {
      const [c, s] = [
        Math.cos((turn * Math.PI) / 180),
        Math.sin((turn * Math.PI) / 180),
      ];
      const ring = Array.from({ length: 16 }, (_, k): Spot => {
        const a = (k / 16) * Math.PI * 2;
        const wide = 0.96 + 0.08 * Math.sin(3 * a + n * 2);
        const [u, v] = [Math.cos(a) * rx * wide, Math.sin(a) * ry * wide];
        return [cx + u * c - v * s, cy + u * s + v * c];
      });
      rounds(
        b,
        ring,
        [cx, cy],
        [
          [1, SAND[2]],
          [0.86, SAND[0]],
          [0.62, SAND[1]],
          [0.36, SAND[0]],
        ],
        LIFT.sand
      );
    }
  }, 71);
}

/** Un muret d'un point à l'autre */
function wall(
  b: LowPolyBuilder,
  { a, b: end, tall }: Curb,
  side: string,
  top: string,
  root = 4
) {
  const long = Math.hypot(end[0] - a[0], end[1] - a[1]) || 1;
  const [nx, ny] = [
    ((end[1] - a[1]) / long) * CURB_HALF,
    (-(end[0] - a[0]) / long) * CURB_HALF,
  ];
  // (un rien plus long : pas de fente dans les courbes)
  const [ex, ey] = [
    ((end[0] - a[0]) / long) * 0.8,
    ((end[1] - a[1]) / long) * 0.8,
  ];
  const at = (p: Curb["a"], s: number, up: boolean, out: number): Vec =>
    here(
      p[0] + nx * s + ex * out,
      p[1] + ny * s + ey * out,
      p[2] + (up ? tall : -root)
    );
  for (const s of [1, -1]) {
    quad(
      b,
      [
        at(a, s, false, -1),
        at(end, s, false, 1),
        at(end, s, true, 1),
        at(a, s, true, -1),
      ],
      side
    );
  }
  quad(
    b,
    [
      at(a, 1, true, -1),
      at(end, 1, true, 1),
      at(end, -1, true, 1),
      at(a, -1, true, -1),
    ],
    top
  );
  for (const [p, out] of [
    [a, -1],
    [end, 1],
  ] as const) {
    quad(
      b,
      [
        at(p, 1, false, out),
        at(p, -1, false, out),
        at(p, -1, true, out),
        at(p, 1, true, out),
      ],
      side
    );
  }
}

/** Toutes les bordures ; de loin, rien que leur ligne */
export function curbsModel(curbs: readonly Curb[]): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, one] of curbs.entries()) {
      switch (one.look) {
        case "bois": {
          wall(b, one, pick(WOOD, k), pick(WOOD, k + 1));
          break;
        }
        case "brique": {
          wall(b, one, pick(BRICK, k), k % 2 ? MORTAR : BRICK[2]);
          break;
        }
        case "peint": {
          wall(b, one, k % 2 ? RED : WHITE, k % 2 ? RED : WHITE);
          break;
        }
        case "mur": {
          wall(b, one, pick(BRICK, k * 2), MORTAR);
        }
      }
    }
  }, 73);
}

// ---- Le moulin ----

/** Son corps, ses deux jambes, sa voûte, sa coiffe ; repère : x le long du passage */
function buildMill(b: LowPolyBuilder, far: boolean) {
  const { gap, wide, deep, arch, tall } = MILL;
  const half = deep / 2;
  const mid = (gap + wide) / 2;
  for (const s of [1, -1]) {
    b.box([0, s * mid, -6], deep, wide - gap, arch + 6, 0, PLASTER[0]);
    b.box([0, s * mid, -6], deep + 3, wide - gap + 3, 12, 0, BRICK[0]);
  }
  // Le haut : plus étroit vers la coiffe, percé d'un arc
  const lift = arch;
  const ring = (z: number, k: number): Vec[] => [
    [-half * k, -wide * k, z],
    [half * k, -wide * k, z],
    [half * k, wide * k, z],
    [-half * k, wide * k, z],
  ];
  const floors = [
    [lift, 1],
    [lift + 24, 0.86],
    [tall, 0.6],
  ] as const;
  for (let n = 0; n + 1 < floors.length; n++) {
    const [low, high] = [n, n + 1].map((k) => ring(floors[k][0], floors[k][1]));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(b, [low[i], low[j], high[j], high[i]], PLASTER[(i + n) % 2]);
    }
  }
  quad(
    b,
    [
      [-half, -wide, lift],
      [half, -wide, lift],
      [half, wide, lift],
      [-half, wide, lift],
    ],
    POST
  );
  // La coiffe
  const [cap, tip] = [tall, tall + 30];
  const eave = ring(cap - 1, 0.7);
  for (let i = 0; i < 4; i++) {
    b.tri(eave[i], eave[(i + 1) % 4], [0, 0, tip], pick(TILES, i), true);
  }
  quad(b, [eave[0], eave[1], eave[2], eave[3]], POST);
  b.prism([0, 0, tip - 4], [0, 0, tip + 8], 0.9, 0.5, 5, IRON);
  b.blob([0, 0, tip + 9], 2.6, 2.6, WHITE, 0);
  // Son moyeu, vers qui arrive
  b.prism(
    [-half * 0.5, 0, MILL.hub],
    [-half - 9, 0, MILL.hub],
    4,
    3.2,
    7,
    POST
  );
  if (far) {
    return;
  }
  // L'arc de pierre du passage, des deux côtés, sa flèche peinte
  for (const s of [1, -1]) {
    const x = s * (half + 1.2);
    for (let k = 0; k < 9; k++) {
      const [p, q] = [(k / 9) * Math.PI, ((k + 1) / 9) * Math.PI];
      const spot = (a: number, r: number): Vec => [
        x,
        Math.cos(a) * r,
        arch - 14 + Math.sin(a) * r * 0.62,
      ];
      quad(
        b,
        [spot(p, gap), spot(q, gap), spot(q, gap + 9), spot(p, gap + 9)],
        pick(BRICK, k)
      );
    }
    for (const side of [1, -1]) {
      for (let k = 0; k < 4; k++) {
        b.box(
          [x, side * (gap + 4.5), k * 8],
          2.4,
          10,
          7.4,
          0,
          pick(BRICK, k + s)
        );
      }
      // (les fenêtres, allumées)
      pane(b, [s * (half * 0.93 + 0.4), side * 24, arch + 7], s, 9, 12);
    }
    pane(b, [s * (half * 0.75 + 0.6), 0, arch + 36], s, 9, 12);
    // (une lanterne de chaque côté de l'arc)
    b.blob([s * (half + 5), 0, arch + 4], 2.2, 2.6, LAMP, 0, true);
    b.box([s * (half + 3), 0, arch + 6.6], 6, 1.4, 1.2, 0, IRON);
  }
}

/** Une fenêtre à croisillon, sur un mur tourné vers ±x */
function pane(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  s: number,
  wide: number,
  tall: number
) {
  const at = (v: number, h: number, out: number): Vec => [
    x + s * out,
    y + v,
    z + h,
  ];
  const w = wide / 2;
  quad(
    b,
    [
      at(-w - 1, -1, 0.8),
      at(w + 1, -1, 0.8),
      at(w + 1, tall + 1, -0.6),
      at(-w - 1, tall + 1, -0.6),
    ],
    DARK
  );
  b.tri(at(-w, 0, 1.3), at(w, 0, 1.3), at(w, tall, 0), GLASS, true, true);
  b.tri(at(-w, 0, 1.3), at(w, tall, 0), at(-w, tall, 0), GLASS, true, true);
  quad(
    b,
    [
      at(-0.5, 0, 1.7),
      at(0.5, 0, 1.7),
      at(0.5, tall, 0.4),
      at(-0.5, tall, 0.4),
    ],
    DARK
  );
}

/** Les ailes ; repère : leur moyeu, elles tournent autour de x */
export function sailsModel(): BufferGeometry {
  return lowPoly((b) => {
    const { blade } = MILL;
    b.prism([2, 0, 0], [-3, 0, 0], 4.6, 3.4, 8, RED);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      // (u le long de l'aile, v en travers)
      const at = (u: number, v: number, x = 0): Vec => [
        x,
        u * c - v * s,
        u * s + v * c,
      ];
      b.prism(at(2, 0), at(blade, 0), 1.6, 1, 5, POST);
      for (let n = 0; n < 5; n++) {
        const [u0, u1] = [14 + n * 10, 23.4 + n * 10];
        quad(
          b,
          [
            at(u0, 1.2, -0.5),
            at(u1, 1.2, -0.5),
            at(u1, 13, -2.6),
            at(u0, 13, -2.6),
          ],
          n % 2
            ? WHITE
            : (["#e8574a", "#f2c23e", "#4c9bd6", "#5bb86a"] as const)[k]
        );
      }
      b.prism(at(12, 13, -2.6), at(blade, 13, -2.6), 0.7, 0.7, 4, POST);
    }
  }, 79);
}

// ---- Le clubhouse, le drapeau, la balle ----

function buildClub(b: LowPolyBuilder, far: boolean) {
  const { wide, deep, tall } = CLUB;
  const [w, d] = [wide / 2, deep / 2];
  // (sa façade vers -y : le sud)
  b.box([0, 0, -6], wide, deep, tall + 6, 0, PLASTER[0]);
  b.box([0, -d - 6, -5], wide + 4, 13, 7, 0, WOOD[0]);
  const cols = far ? 1 : 12;
  const rows = far ? 1 : 3;
  const rise = 21;
  const slope = (i: number, j: number, s: number): Vec => {
    const t = j / rows;
    const reach = s < 0 ? d + 15 : d + 5;
    return [
      -w - 6 + ((wide + 12) * i) / cols,
      s * reach * (1 - t),
      tall - (s < 0 ? 5 : 1) + (rise + (s < 0 ? 4 : 0)) * t,
    ];
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        quad(
          b,
          [
            slope(i, j, s),
            slope(i + 1, j, s),
            slope(i + 1, j + 1, s),
            slope(i, j + 1, s),
          ],
          pick(ROOF, i * 2 + j + (s > 0 ? 1 : 0) + jitter(i, j, 3))
        );
      }
    }
  }
  const ridge = tall - 1 + rise;
  for (const s of [-1, 1]) {
    b.tri(
      [s * w, -d, tall - 1],
      [s * w, d, tall - 1],
      [s * w, 0, ridge - 1],
      PLASTER[1],
      true
    );
  }
  // Le lanternon : une balle de golf pour coupole
  b.box([0, 0, ridge - 5], 17, 17, 14, 0, PLASTER[1]);
  b.pyramid([0, 0, ridge + 9], 23, 6, 0, ROOF[1]);
  dimpled(b, [0, 0, ridge + 19], 8.5, far ? 6 : 9, far ? 0 : 1);
  if (far) {
    return;
  }
  for (let k = 0; k < 7; k++) {
    const x = -w + 2 + ((wide - 4) * k) / 6;
    b.prism([x, -d - 11, 1], [x, -d - 11, tall - 3], 1.2, 1.1, 6, WHITE);
    if (k !== 3 && k < 6 && k !== 2) {
      const next = x + (wide - 4) / 6;
      b.prism([x, -d - 11, 9], [next, -d - 11, 9], 0.6, 0.6, 4, WHITE);
      b.prism([x, -d - 11, 5.6], [next, -d - 11, 5.6], 0.4, 0.4, 4, WHITE);
    }
  }
  // La porte, les fenêtres allumées, l'enseigne : deux clubs croisés et une balle
  const front = (x: number, z: number, out = 0.4): Vec => [x, -d - out, z];
  quad(b, [front(-7, 2), front(7, 2), front(7, 21), front(-7, 21)], DARK);
  quad(
    b,
    [
      front(-5.8, 2, 0.8),
      front(5.8, 2, 0.8),
      front(5.8, 19.6, 0.8),
      front(-5.8, 19.6, 0.8),
    ],
    RED
  );
  for (const x of [-40, -24, 24, 40]) {
    quad(
      b,
      [front(x - 6, 7), front(x + 6, 7), front(x + 6, 21), front(x - 6, 21)],
      WHITE
    );
    for (const [p, q] of [
      [-5, -0.5],
      [0.5, 5],
    ]) {
      const glass = [
        front(x + p, 8, 0.8),
        front(x + q, 8, 0.8),
        front(x + q, 20, 0.8),
        front(x + p, 20, 0.8),
      ];
      b.tri(glass[0], glass[1], glass[2], GLASS, true, true);
      b.tri(glass[0], glass[2], glass[3], GLASS, true, true);
    }
  }
  const sign = -d - 14.4;
  b.box([0, sign, tall - 2], 34, 1.6, 12, 0, "#2f5f45");
  b.box([0, sign - 0.5, tall - 1], 31, 1.6, 10, 0, "#f2efe2");
  for (const s of [-1, 1]) {
    b.prism(
      [s * -9, sign - 1.8, tall + 0.6],
      [s * 7, sign - 1.8, tall + 7.6],
      0.6,
      0.6,
      4,
      POST
    );
    b.box([s * -9.6, sign - 1.8, tall], 3.4, 1, 1.8, 0, IRON);
  }
  b.blob([0, sign - 2.4, tall + 6.4], 2, 2, WHITE, 0);
  for (const x of [-42, -21, 0, 21, 42]) {
    b.blob([x, -d - 13, 20], 1.7, 2, LAMP, 0, true);
    b.prism([x, -d - 13, 22], [x, -d - 13, 26], 0.3, 0.3, 3, IRON);
  }
  // Des sacs de clubs contre le mur, un banc
  for (const [k, x] of [-34, -30, 33].entries()) {
    b.prism(
      [x, -d - 3.4, 2],
      [x + 0.4, -d - 2, 11],
      2,
      2.2,
      6,
      pick([RED, "#3f7fae", "#e8b63f"], k)
    );
    for (let n = 0; n < 3; n++) {
      b.prism(
        [x + n - 1, -d - 2.4, 10],
        [x + n * 1.6 - 1.4, -d - 1.6, 16],
        0.3,
        0.3,
        3,
        IRON
      );
      b.box([x + n * 1.6 - 1.4, -d - 2, 15.6], 1.8, 1, 1, n, IRON);
    }
  }
  b.box([-14.5, -d - 4, 6], 11, 3.6, 1, 0, WOOD[1]);
  b.box([-14.5, -d - 2.2, 8], 11, 0.8, 4, 0, WOOD[2]);
}

/** Une balle de golf : ses facettes, ses alvéoles (grises) */
function dimpled(
  b: LowPolyBuilder,
  [cx, cy, cz]: Vec,
  r: number,
  rings: number,
  detail: number
) {
  const sides = rings * 2;
  const at = (i: number, j: number, k = 1): Vec => {
    const a = (i / sides) * Math.PI * 2;
    const e = (j / rings - 0.5) * Math.PI;
    return [
      cx + Math.cos(a) * Math.cos(e) * r * k,
      cy + Math.sin(a) * Math.cos(e) * r * k,
      cz + Math.sin(e) * r * k,
    ];
  };
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < sides; i++) {
      const tone = (i + j) % 2 ? "#f6f5ee" : "#ecebe2";
      if (j > 0) {
        b.tri(at(i, j), at(i + 1, j), at(i + 1, j + 1), tone, true);
      }
      if (j < rings - 1) {
        b.tri(at(i, j), at(i + 1, j + 1), at(i, j + 1), tone, true);
      }
      if (detail && j > 0 && j < rings - 1) {
        // (un losange posé sur la facette, plus petit vers les pôles)
        const w = 0.27;
        const [u, v] = [i + 0.5 + (j % 2 ? 0 : 0.5), j + 0.5];
        const spot = [
          at(u - w, v, 1.004),
          at(u, v - w, 1.004),
          at(u + w, v, 1.004),
          at(u, v + w, 1.004),
        ];
        b.tri(spot[0], spot[1], spot[2], "#cfd2cd", true);
        b.tri(spot[0], spot[2], spot[3], "#cfd2cd", true);
      }
    }
  }
}

function buildBall(b: LowPolyBuilder, far: boolean) {
  const { r, foot, tee } = BALL;
  const sides = far ? 6 : 10;
  b.prism([0, 0, -8], [0, 0, tee - 12], foot * 0.7, foot, sides, RED);
  b.prism(
    [0, 0, tee - 12],
    [0, 0, tee + 4],
    foot,
    foot * 2.9,
    sides,
    RED,
    "#a93329"
  );
  dimpled(b, [0, 0, tee + r], r, far ? 6 : 14, far ? 0 : 1);
}

function buildPole(b: LowPolyBuilder, far: boolean) {
  const { r, tall } = FLAG;
  const cuts = far ? 2 : 8;
  for (let k = 0; k < cuts; k++) {
    b.prism(
      [0, 0, (tall * k) / cuts - (k ? 0 : 8)],
      [0, 0, (tall * (k + 1)) / cuts],
      r * (1 - 0.35 * (k / cuts)),
      r * (1 - 0.35 * ((k + 1) / cuts)),
      far ? 5 : 8,
      k % 2 ? RED : WHITE
    );
  }
  b.blob([0, 0, tall + 5], 6, 6, "#f2c23e", 0);
  if (!far) {
    b.prism([0, 0, -3], [0, 0, 3], 13, 11, 12, MORTAR, WHITE);
  }
}

/** La toile du drapeau géant ; repère : son mât, elle flotte vers +x */
export function clothModel(): BufferGeometry {
  return lowPoly((b) => {
    const cuts = 8;
    const long = 104;
    const at = (k: number, s: number, out = 0): Vec => {
      const t = k / cuts;
      return [
        3 + long * t,
        9 * Math.sin(t * 7.2) * t + out,
        FLAG.tall - 40 - 5 * t + s * (33 - 12 * t),
      ];
    };
    for (let k = 0; k < cuts; k++) {
      const color = k % 2 ? "#e04b3f" : RED;
      quad(b, [at(k, -1), at(k + 1, -1), at(k + 1, 1), at(k, 1)], color);
    }
    // (une balle blanche au milieu, des deux côtés)
    for (const out of [-1.4, 1.4]) {
      const ring = Array.from({ length: 12 }, (_, k): Vec => {
        const a = (k / 12) * Math.PI * 2;
        const t = 0.27 + 0.13 * Math.cos(a);
        const [p, q] = [at(t * cuts, 1, out), at(t * cuts, -1, out)];
        const mid = 0.5 + 0.26 * Math.sin(a);
        return [p[0], p[1], p[2] + (q[2] - p[2]) * mid];
      });
      for (let k = 1; k < 11; k++) {
        b.tri(ring[0], ring[k], ring[k + 1], WHITE, true);
      }
    }
  }, 83);
}

/** Le petit drapeau d'une coupe ; repère : le fond de la coupe */
export function pinModel(): BufferGeometry {
  return lowPoly((b) => {
    b.prism([0, 0, -4], [0, 0, 44], 0.9, 0.7, 6, WHITE);
    b.blob([0, 0, 44.6], 1.4, 1.4, "#f2c23e", 0);
    for (const [k, [p, q]] of [
      [0, 0.5],
      [0.5, 1],
    ].entries()) {
      const at = (t: number, s: number): Vec => [
        0.6 + 20 * t,
        2.2 * Math.sin(t * 5),
        36.5 + s * 6.5 * (1 - t),
      ];
      quad(b, [at(p, -1), at(q, -1), at(q, 1), at(p, 1)], k ? "#e04b3f" : RED);
    }
  }, 89);
}

/** Ce qu'on voit de loin, et d'un peu partout sur le golf */
export function landmarksModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [build, x, y, turn] of [
      [buildMill, MILL.x, MILL.y, MILL.turn],
      [buildClub, CLUB.x, CLUB.y, 0],
      [buildBall, BALL.x, BALL.y, 0],
      [buildPole, FLAG.x, FLAG.y, 0],
    ] as const) {
      const from = b.vertexCount;
      build(b, far);
      place(b, from, x, y, GOLF_LEVEL, turn);
    }
  }, 97);
}

// ---- Les petites choses ----

/** Les sept barres d'un chiffre : lesquelles sont peintes */
const DIGITS: Readonly<Record<number, string>> = {
  1: "bc",
  2: "abged",
  3: "abgcd",
  4: "fgbc",
  5: "afgcd",
  6: "afgecd",
};
function digit(b: LowPolyBuilder, n: number, y: number, z: number) {
  const bars: Readonly<Record<string, readonly number[]>> = {
    a: [0, 10.4, 6, 1.6],
    b: [2.6, 6, 1.6, 5.4],
    c: [2.6, 1, 1.6, 5.4],
    d: [0, 0, 6, 1.6],
    e: [-2.6, 1, 1.6, 5.4],
    f: [-2.6, 6, 1.6, 5.4],
    g: [0, 5.2, 6, 1.6],
  };
  for (const bar of DIGITS[n]) {
    const [x, up, wide, tall] = bars[bar];
    b.box([x, y, z + up], wide, 0.8, tall, 0, RED);
  }
}

/** Une pancarte de départ, sa face vers -y */
function board(b: LowPolyBuilder, n: number) {
  b.prism([0, 0.8, -4], [0, 0.8, 12], 1.3, 1.1, 6, POST);
  b.box([0, 0, 9], 17, 2, 17, 0, POST);
  b.box([0, -0.7, 10], 15, 1.6, 15, 0, WHITE);
  digit(b, n, -1.6, 11.6);
  b.pyramid([0, 0, 26], 19, 3.4, 0, ROOF[0]);
}

/** Une voiturette, l'avant vers +x */
function cart(b: LowPolyBuilder, color: string) {
  for (const x of [-6, 6]) {
    for (const s of [-1, 1]) {
      b.prism(
        [x, s * 4.2, 2.2],
        [x, s * 5.4, 2.2],
        2.3,
        2.3,
        8,
        "#2f3236",
        "#c9c9c2"
      );
    }
  }
  b.box([0, 0, 2.4], 18, 8.6, 2.4, 0, color);
  b.box([7, 0, 4.6], 4.4, 8.2, 3.4, 0, color);
  b.box([-1.6, 0, 4.8], 4.6, 7.8, 1.8, 0, "#efe6cf");
  b.box([-4.2, 0, 6], 1, 7.8, 5, 0, "#efe6cf");
  for (const s of [-1, 1]) {
    b.prism([6, s * 3.7, 7.6], [4.4, s * 3.7, 15], 0.4, 0.4, 4, WHITE);
    b.prism([-6, s * 3.7, 4.6], [-5.6, s * 3.7, 15], 0.4, 0.4, 4, WHITE);
    b.blob([9.3, s * 2.8, 6.2], 0.9, 0.9, LAMP, 0, true);
  }
  b.box([-0.6, 0, 15], 14.4, 9.4, 1.2, 0, WHITE);
  // (les sacs, derrière)
  for (const s of [-1, 1]) {
    b.prism(
      [-7.6, s * 2, 4.6],
      [-8.4, s * 2, 11],
      1.4,
      1.6,
      6,
      s > 0 ? "#3f7fae" : "#5d7a45"
    );
    b.prism([-8.2, s * 2, 10], [-9, s * 2 + 0.6, 14], 0.3, 0.3, 3, IRON);
  }
}

/** Pancartes, lampes, voiturettes, tableau, joueurs, canards de bois de la mare */
export function extrasModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const { x, y, turn, number } of SIGNS) {
      const from = b.vertexCount;
      board(b, number);
      place(b, from, x, y, GOLF_LEVEL, turn);
    }
    for (const [x, y] of LAMPS) {
      const [px, py] = here(x, y, 0);
      const z = meshZ(x, y);
      b.prism([px, py, z - 4], [px, py, z + LAMP_TALL], 1, 0.7, 5, "#2f5f45");
      // (l'ampoule : une balle sur son tee)
      b.prism(
        [px, py, z + LAMP_TALL - 2],
        [px, py, z + LAMP_TALL],
        0.8,
        2.2,
        6,
        RED
      );
      b.blob([px, py, z + LAMP_TALL + 2], 2.6, 2.6, LAMP, 0, true);
    }
    for (const [x, y, turn, color] of CARTS) {
      const from = b.vertexCount;
      cart(b, color);
      place(b, from, x, y, GOLF_LEVEL, turn);
    }
    {
      // Le tableau : six cases, un numéro chacune ; ses lampes sont à part (golf-view.ts)
      const from = b.vertexCount;
      const { wide, tall } = BOARD;
      b.box([0, 0, 10], wide + 4, 3, tall - 8, 0, "#2f5f45");
      for (const s of [-1, 1]) {
        b.box([s * (wide / 2 - 3), 0, -4], 3, 3.4, 16, 0, POST);
      }
      b.box([0, 0, tall + 2], wide + 9, 7, 2, 0, ROOF[0]);
      for (let n = 0; n < 6; n++) {
        const own = b.vertexCount;
        b.box([0, -1.4, 0], 8.4, 1.4, 21, 0, WHITE);
        digit(b, n + 1, -2.4, 8.4);
        b.shift(own, boardX(n), 0);
        b.lift(own, 12);
      }
      place(b, from, BOARD.x, BOARD.y, GOLF_LEVEL, 0);
    }
    for (const { x, y, turn, size, look } of [
      COLONEL,
      ...PUTTERS,
      ...GOLFERS,
    ]) {
      const from = b.vertexCount;
      villagerModel(b, look);
      b.resize(from, size);
      place(b, from, x, y, meshZ(x, y), turn);
    }
    // Des bancs, des râteaux près des bacs
    for (const [x, y, turn] of [
      [8180, 9180, 0.5],
      [7470, 9540, -0.3],
      [8014, 9960, -0.7],
    ]) {
      const from = b.vertexCount;
      b.box([0, 0, 4], 18, 5, 1.2, 0, WOOD[1]);
      b.box([0, 2.6, 6.6], 18, 1, 4.6, 0, WOOD[2]);
      for (const s of [-1, 1]) {
        b.box([s * 7, 0, -3], 1.6, 4.6, 7, 0, POST);
      }
      place(b, from, x, y, meshZ(x, y), turn);
    }
  }, 101);
}
/** La colonne d'un trou sur le tableau (repère du tableau) */
export const boardX = (n: number) => -BOARD.wide / 2 + 6.5 + n * 9;

/** Une balle ordinaire (à l'échelle des joueurs), une lampe du tableau */
export const smallBall = (r: number, lit = false) =>
  lowPoly((b) => b.blob([0, 0, 0], r, r, lit ? "#9dff8f" : WHITE, 0, lit), 5);

/** De loin : les allées et les greens d'un trait, à plat, sur les repères */
export function farLawnsModel(): BufferGeometry {
  return lowPoly((b) => {
    const z = () => GOLF_LEVEL + 2.5;
    for (const { lanes, half, green } of HOLES) {
      for (const line of lanes) {
        for (let k = 0; k + 2 < line.length; k += 2) {
          fan(
            b,
            [
              beside(line, k, 1, half),
              beside(line, k + 2, 1, half),
              beside(line, k + 2, -1, half),
              beside(line, k, -1, half),
            ],
            FAIRWAY[0],
            z
          );
        }
      }
      if (green.length > 0) {
        fan(
          b,
          green.filter((_, k) => k % 3 === 0),
          GREEN[0],
          () => GOLF_LEVEL + 3.5
        );
      }
    }
  }, 103);
}

export const BULB_HALO = new Color("#ffd58a");
export const FLY = new Color("#e6ff8a");
