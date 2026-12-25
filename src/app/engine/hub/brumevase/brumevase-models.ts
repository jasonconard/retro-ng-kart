import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { FISHERS, FISHWIFE, type Fisher } from "./brumevase-folk";
import {
  BRUMEVASE,
  FLOATING,
  FROG_IDOL,
  GATES,
  GATE_TALL,
  HERON_ISLET,
  HOUSES,
  type House,
  LAGOON_LEVEL,
  PILES,
  PILE_TALL,
  PORCH,
  POSTS,
  POST_LAMP,
  houseTurn,
} from "./brumevase-layout";

/**
 * Les Pilotis de Brumevase, modelés (brumevase-layout.ts) : les maisons de bois et leurs
 * pilotis, la vigie de travers, les barques, les filets, les nasses, les lanternes, les
 * hérons. Repère : BRUMEVASE, x vers l'est, y vers le nord, z au-dessus de la mer.
 * `far` : le modèle de loin, la même silhouette.
 */

const PLANKS = ["#94704a", "#86643f", "#a07c55", "#7b5a38", "#8d6c4d"];
const PILE = "#4d3a28";
const PILE_WET = "#33291f";
const DARK = "#3a2c20";
const SHADE = "#2a231d";
const ROPE = "#c9b48a";
const NET = "#b7bfa9";
const FLOAT = "#d8553a";
const PALE = "#efe6cf";
const IRON = "#4c5257";
const WINDOW = "#ffca72";
const LAMP = "#ffc05e";
const GREEN_LAMP = "#86ffbe";
const MOSS = ["#5e7f42", "#6d8f4b", "#4f6d39"];
/** Par maison : ses murs, son toit (des bardeaux dépareillés), sa porte */
const TINTS: readonly {
  wall: readonly string[];
  roof: readonly string[];
  door: string;
}[] = [
  {
    wall: ["#a9805a", "#9c754f", "#b48b63"],
    roof: ["#5f7f7c", "#547270", "#6b8c88"],
    door: "#c9573a",
  },
  {
    wall: ["#8f9a8a", "#828d7e", "#9ba695"],
    roof: ["#8a4b3a", "#7a4133", "#985645"],
    door: "#e0b04a",
  },
  {
    wall: ["#8d6a4a", "#7f5e40", "#997554"],
    roof: ["#6f7a4a", "#626d41", "#7c8854"],
    door: "#3f7f8f",
  },
  {
    wall: ["#5f8796", "#547a88", "#6b94a3"],
    roof: ["#7d6a55", "#6f5d4a", "#8a7660"],
    door: "#efe6cf",
  },
  {
    wall: ["#b39a6c", "#a68d60", "#bfa678"],
    roof: ["#4f5f73", "#455465", "#5a6b80"],
    door: "#7d4a63",
  },
  {
    wall: ["#9a6452", "#8c5a49", "#a66e5b"],
    roof: ["#5b6b52", "#506048", "#66775c"],
    door: "#e0b04a",
  },
];

/** Un point de la carte dans le repère du village */
const here = (x: number, y: number): readonly [number, number] => [
  x - BRUMEVASE.x,
  BRUMEVASE.y - y,
];

/** Tourne puis pose ce qui a été bâti depuis `from` */
function place(
  b: LowPolyBuilder,
  from: number,
  x: number,
  y: number,
  z: number,
  turn: number
) {
  b.turn(from, [0, 0, 0], turn);
  b.shift(from, ...here(x, y));
  b.lift(from, z);
}

/** Un filet pendu entre deux points : des mailles larges, des flotteurs en bas */
function net(b: LowPolyBuilder, p: Vec, q: Vec, drop: number) {
  const cuts = 5;
  const top = (t: number): Vec => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
    p[2] + (q[2] - p[2]) * t - 4 * t * (1 - t) * 1.8,
  ];
  const down = ([x, y, z]: Vec, by: number): Vec => [x, y, z - by];
  for (let k = 0; k < cuts; k++) {
    const [a, c] = [top(k / cuts), top((k + 1) / cuts)];
    const low = drop * (0.82 + 0.16 * jitter(k, 3, 8));
    // (deux diagonales par maille, une ralingue en haut et en bas)
    for (const [u, v] of [
      [a, down(c, low)],
      [c, down(a, low)],
      [a, c],
      [down(a, low), down(c, low)],
    ] as const) {
      b.tri(u, v, [v[0], v[1], v[2] - 0.8], NET, true);
      b.tri(u, [v[0], v[1], v[2] - 0.8], [u[0], u[1], u[2] - 0.8], NET, true);
    }
    b.blob(down(a, low), 0.9, 0.9, k % 2 ? FLOAT : PALE, 0);
  }
}

/** Une nasse d'osier, couchée le long de x */
function trap(b: LowPolyBuilder, [x, y, z]: Vec, long: number, r: number) {
  for (let k = 0; k < 3; k++) {
    const at = (n: number) => x - long / 2 + (long * n) / 3;
    b.prism(
      [at(k), y, z + r],
      [at(k + 1), y, z + r],
      r * (k === 0 ? 0.72 : 1),
      r * (k === 2 ? 0.5 : 1),
      6,
      k % 2 ? "#8a6b3c" : "#b08d55"
    );
  }
}

/** Une vitre allumée contre un mur tourné vers +y (ou −y, ou un côté) */
function pane(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  [nx, ny]: readonly [number, number],
  wide: number,
  tall: number
) {
  const [sx, sy] = [(-ny * wide) / 2, (nx * wide) / 2];
  const at = (s: number, h: number, out: number): Vec => [
    x + sx * s + nx * out,
    y + sy * s + ny * out,
    z + h,
  ];
  quad(
    b,
    [
      at(-1.25, -0.9, 0.3),
      at(1.25, -0.9, 0.3),
      at(1.25, tall + 0.9, 0.3),
      at(-1.25, tall + 0.9, 0.3),
    ],
    DARK
  );
  const glass = [
    at(-1, 0, 0.6),
    at(1, 0, 0.6),
    at(1, tall, 0.6),
    at(-1, tall, 0.6),
  ];
  b.tri(glass[0], glass[1], glass[2], WINDOW, true, true);
  b.tri(glass[0], glass[2], glass[3], WINDOW, true, true);
  b.tri(at(-0.08, 0, 0.9), at(0.08, 0, 0.9), at(0, tall, 0.9), DARK, true);
}

/** Une lanterne à cage, pendue : `top`, son anneau */
function lantern(b: LowPolyBuilder, [x, y, z]: Vec, green = false, k = 1) {
  b.pyramid([x, y, z - 1.8 * k], 4.2 * k, 1.8 * k, 0.5, IRON);
  b.blob(
    [x, y, z - 3.7 * k],
    1.7 * k,
    1.9 * k,
    green ? GREEN_LAMP : LAMP,
    0,
    true
  );
  b.box([x, y, z - 6.2 * k], 3 * k, 3 * k, 0.8 * k, 0.5, IRON);
}

/** Une barque, l'avant vers +y, sa ligne d'eau à z = 0 */
function boat(b: LowPolyBuilder, color: string, long = 20, wide = 7.4) {
  const ribs: [number, number, number][] = [
    [-0.5, 0.62, 3.6],
    [-0.2, 1, 3],
    [0.18, 0.92, 3.1],
    [0.42, 0.5, 4],
    [0.55, 0.06, 5.2],
  ];
  const rib = ([t, w, top]: (typeof ribs)[number]) => ({
    y: t * long,
    w: (w * wide) / 2,
    top,
  });
  for (let k = 0; k + 1 < ribs.length; k++) {
    const [p, q] = [rib(ribs[k]), rib(ribs[k + 1])];
    for (const s of [-1, 1]) {
      const out = (r: typeof p, down: boolean): Vec =>
        down ? [s * r.w * 0.55, r.y * 0.94, -1.8] : [s * r.w, r.y, r.top];
      b.tri(out(p, false), out(q, false), out(q, true), color, true);
      b.tri(out(p, false), out(q, true), out(p, true), color, true);
      // (le plat-bord, clair)
      const inside = (r: typeof p): Vec => [s * r.w * 0.8, r.y, r.top + 0.1];
      b.tri(out(p, false), out(q, false), inside(q), PALE, true);
      b.tri(out(p, false), inside(q), inside(p), PALE, true);
    }
    b.tri(
      [-p.w * 0.8, p.y, 1],
      [p.w * 0.8, p.y, 1],
      [q.w * 0.8, q.y, 1],
      PILE,
      true
    );
    b.tri(
      [-p.w * 0.8, p.y, 1],
      [q.w * 0.8, q.y, 1],
      [-q.w * 0.8, q.y, 1],
      PILE,
      true
    );
  }
  const back = rib(ribs[0]);
  b.box([0, back.y, -1.5], back.w * 1.9, 0.7, back.top + 1.4, 0, color);
  for (const t of [-0.22, 0.14]) {
    b.box([0, t * long, 2.2], wide * 0.86, 1.8, 0.6, 0, PLANKS[2]);
  }
}

/** Un toit à deux pentes, son faîte affaissé, ses bardeaux dépareillés */
function roof(
  b: LowPolyBuilder,
  { wide, deep }: { wide: number; deep: number },
  eave: number,
  rise: number,
  colors: readonly string[],
  far: boolean,
  seed: number
) {
  const cols = far ? 1 : Math.max(3, Math.round(wide / 9));
  const rows = far ? 1 : 3;
  const [w, d] = [wide / 2 + 4, deep / 2 + 4.5];
  const spot = (i: number, j: number, s: number): Vec => {
    const u = i / cols;
    const t = j / rows;
    const sag = far ? 0 : 2.4 * Math.sin(Math.PI * u) * t;
    const rough = far || j === rows ? 0 : 0.7 * jitter(i, j * 3 + s, seed);
    return [-w + 2 * w * u, s * d * (1 - t), eave + rise * t - sag + rough];
  };
  for (const s of [-1, 1]) {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        quad(
          b,
          [
            spot(i, j, s),
            spot(i + 1, j, s),
            spot(i + 1, j + 1, s),
            spot(i, j + 1, s),
          ],
          pick(colors, i * 3 + j * 5 + seed + 2 * jitter(i, j, seed)),
          pick(colors, i + j * 2 + seed)
        );
        // (une plaque de mousse, ici ou là)
        if (!far && jitter(i * 7 + s, j, seed + 2) > 0.62) {
          const [p, q, r] = [
            spot(i, j, s),
            spot(i + 1, j, s),
            spot(i, j + 1, s),
          ];
          const up = ([x, y, z]: Vec): Vec => [x, y, z + 0.5];
          b.tri(up(p), up(q), up(r), pick(MOSS, i + j), true);
        }
      }
    }
  }
  if (!far) {
    // Le faîte et ses rives
    for (let i = 0; i < cols; i++) {
      b.prism(spot(i, rows, 1), spot(i + 1, rows, 1), 0.9, 0.9, 4, DARK);
    }
    for (const i of [0, cols]) {
      for (const s of [-1, 1]) {
        b.prism(spot(i, 0, s), spot(i, rows, s), 0.8, 0.8, 4, DARK);
      }
    }
  }
}

function gables(
  b: LowPolyBuilder,
  { wide, deep }: { wide: number; deep: number },
  eave: number,
  rise: number,
  color: string
) {
  const share = deep / (deep + 9);
  for (const s of [-1, 1]) {
    const x = (s * wide) / 2;
    b.tri(
      [x, -deep / 2, eave - 0.5],
      [x, deep / 2, eave - 0.5],
      [x, 0, eave + rise * (share + 0.02)],
      color,
      true
    );
  }
}

/** Des planches clouées sur un mur, de travers, d'une autre teinte */
function boards(
  b: LowPolyBuilder,
  house: { wide: number; deep: number; tall: number },
  z: number,
  colors: readonly string[],
  seed: number
) {
  const { wide, deep, tall } = house;
  for (let k = 0; k < 14; k++) {
    const face = k % 4;
    const side = face < 2 ? wide : deep;
    const out = (face < 2 ? deep : wide) / 2 + 0.35;
    const u = jitter(k, 1, seed) * (side / 2 - 5);
    const long = 4 + 3 * Math.abs(jitter(k, 2, seed));
    const v = z + tall * (0.12 + 0.76 * Math.abs(jitter(k, 3, seed)));
    const tilt = 0.5 * jitter(k, 4, seed);
    const s = face % 2 ? 1 : -1;
    const at = (a: number, h: number): Vec =>
      face < 2 ? [u + a, s * out, v + h] : [s * out, u + a, v + h];
    quad(
      b,
      [
        at(-long, -tilt),
        at(long, tilt),
        at(long, tilt + 1.9),
        at(-long, 1.9 - tilt),
      ],
      pick(colors, k * 2 + 1)
    );
  }
}

/** Une maison, sa façade vers +y, son plancher à z = 0 ; ses pilotis plongent dessous */
export function houseModel(
  house: House,
  k: number,
  far = false
): BufferGeometry {
  return lowPoly((b) => buildHouse(b, house, k, far), 41 + k);
}

function buildHouse(b: LowPolyBuilder, house: House, k: number, far: boolean) {
  const { wide, deep, tall, floor, kind, tint } = house;
  const { wall, roof: tiles, door } = TINTS[tint];
  const under = LAGOON_LEVEL - floor;
  const [w, d] = [wide / 2 + PORCH, deep / 2 + PORCH];
  if (kind === "etal") {
    buildStall(b, house, far);
    return;
  }
  // Le plancher, l'ombre dessous (elle arrête le kart), les pilotis qui dépassent
  b.box([0, 0, -2.6], 2 * w, 2 * d, 2.6, 0, PLANKS[k % PLANKS.length]);
  b.box([0, 0, under - 5], 2 * w - 7, 2 * d - 7, 2.6 - under, 0, SHADE);
  if (!far) {
    const cols = Math.max(2, Math.round(wide / 15));
    for (let i = 0; i <= cols; i++) {
      for (const s of [-1, 1]) {
        const x = -w + 1.4 + ((2 * w - 2.8) * i) / cols;
        const lean = 1.6 * jitter(i, s, k + 3);
        const foot: Vec = [x + lean, s * (d - 1), under - 14];
        const wet: Vec = [x + lean * 0.4, s * (d - 1), under + 2.6];
        const high = s < 0 && i % cols === 0 ? 7 : 0.6;
        b.prism(wet, [x, s * (d - 1), high], 1.5, 1.3, 5, PILE);
        b.prism(foot, wet, 1.7, 1.6, 5, PILE_WET);
        if (i < cols && s > 0) {
          b.prism(
            [x, d - 1, under + 3],
            [x + (2 * w - 2.8) / cols, d - 1, -3],
            0.6,
            0.6,
            4,
            PILE
          );
        }
      }
    }
  }
  // Les murs ; un étage en encorbellement, décalé, pour certaines
  const two = kind === "etage";
  const low = two ? tall * 0.52 : tall;
  b.box([0, 0, 0], wide, deep, low, 0, wall[0]);
  const upper = two
    ? { wide: wide + 3, deep: deep + 2, tall: tall - low }
    : { wide, deep, tall };
  if (two) {
    b.box([1.6, 0, low], upper.wide, upper.deep, tall - low, 0.035, wall[1]);
    if (!far) {
      b.box([0, 0, low - 0.9], wide + 4.5, deep + 3.5, 1.3, 0.02, DARK);
    }
  }
  const rise = kind === "halle" ? 17 : 11 + 5 * Math.abs(jitter(k, 9, 2));
  const head = b.vertexCount;
  roof(b, upper, tall - 0.6, rise, tiles, far, k + 5);
  gables(b, upper, tall, rise, wall[2]);
  // (de travers, un peu)
  b.turn(head, [0, 0, 0], two ? 0.035 : 0.02 * jitter(k, 1, 1));
  // La cheminée, tordue, son chapeau
  const cx = wide * (k % 2 ? 0.28 : -0.3);
  const smoke = tall + rise + 5;
  b.prism(
    [cx, -deep * 0.2, tall],
    [cx + 1.6, -deep * 0.2, smoke],
    1.9,
    1.6,
    5,
    IRON
  );
  if (far) {
    return;
  }
  b.pyramid([cx + 1.7, -deep * 0.2, smoke], 6, 2.6, 0.4, IRON);
  boards(b, { wide, deep, tall: low }, 0, wall, k + 7);
  // La porte, son perron jusqu'à la passerelle, sa lanterne
  const side = k % 2 ? -1 : 1;
  const dx = side * wide * 0.2;
  const front = deep / 2;
  b.box([dx, front, 0], 9.4, 1.4, 14, 0, DARK);
  b.box([dx, front + 0.5, 0], 7.4, 1.4, 12.6, 0, door);
  b.blob([dx + 2.4, front + 1.5, 6.4], 0.6, 0.6, WINDOW, 0);
  b.box([dx, d + 5, -1.6], 11, 11, 1.2, 0, PLANKS[(k + 2) % 5]);
  pane(b, [-dx * 1.15, front, 5.4], [0, 1], 7.4, 6.4);
  if (two) {
    pane(b, [dx * 0.8, upper.deep / 2 + 0.2, low + 2.6], [0, 1], 6, 5.6);
    pane(b, [upper.wide / 2 + 1.7, 0, low + 2.6], [1, 0], 6.4, 5.4);
  } else {
    pane(b, [wide / 2, 1, 6], [1, 0], 6.6, 5.8);
  }
  pane(b, [-wide / 2, -2, 5.6], [-1, 0], 6.4, 5.8);
  pane(b, [dx * 0.6, -deep / 2, 5.6], [0, -1], 7, 5.6);
  const hook = dx + side * 7.4;
  b.prism([hook, front, 13], [hook, front + 4.4, 13.8], 0.5, 0.4, 4, IRON);
  lantern(b, [hook, front + 4.2, 13.6]);
  clutter(b, house, k, side);
}

/** Ce qui traîne sur le plancher d'une maison : un filet à sécher, des nasses, un tonneau */
function clutter(b: LowPolyBuilder, house: House, k: number, side: number) {
  const { wide, deep, tall, kind } = house;
  const [w, d] = [wide / 2 + PORCH, deep / 2 + PORCH];
  if (k % 3 !== 1) {
    // Un filet pendu de la rive du toit à un mât
    const z = tall * 0.92;
    b.prism(
      [side * (w - 1), -d + 1, -4],
      [side * (w - 1), -d + 1, z],
      0.8,
      0.6,
      4,
      PILE
    );
    b.prism(
      [side * (w - 1), d - 1, -4],
      [side * (w - 1), d - 1, z],
      0.8,
      0.6,
      4,
      PILE
    );
    net(b, [side * (w - 1), -d + 1, z], [side * (w - 1), d - 1, z], 9);
  }
  if (k % 2 === 0) {
    trap(b, [-side * wide * 0.3, d - 2.4, 0], 8.4, 2.2);
    trap(b, [-side * wide * 0.3 + 1, d - 2.4, 4], 7.4, 1.9);
  } else {
    b.prism(
      [-side * (w - 4), d - 2.6, 0],
      [-side * (w - 4), d - 2.6, 5.4],
      2.2,
      2,
      7,
      "#7a5a36",
      "#4c6f7a"
    );
  }
  if (kind === "halle") {
    // La criée : un auvent rayé sur toute la façade, une enseigne en forme de poisson
    const front = deep / 2;
    for (let n = 0; n < 6; n++) {
      const [p, q] = [n, n + 1].map((i) => -wide / 2 + (wide * i) / 6);
      quad(
        b,
        [
          [p, front, tall - 3],
          [q, front, tall - 3],
          [q, front + 9.4, tall - 8.6],
          [p, front + 9.4, tall - 8.6],
        ],
        n % 2 ? PALE : "#4c8f95"
      );
    }
    fish(b, [0, front + 2.4, tall + 7.4], 15, "#d9a53a");
  }
}

/** Un poisson de bois peint, dans le plan x/z, la tête vers −x */
function fish(b: LowPolyBuilder, [x, y, z]: Vec, long: number, color: string) {
  const at = (u: number, v: number, s: number): Vec => [
    x + u * long,
    y + s * 0.9,
    z + v * long,
  ];
  for (const s of [-1, 1]) {
    b.tri(at(-0.5, 0, s), at(-0.1, 0.22, s), at(-0.1, -0.2, s), color, true);
    b.tri(at(-0.1, 0.22, s), at(0.28, 0, s), at(-0.1, -0.2, s), color, true);
    b.tri(at(0.22, 0, s), at(0.52, 0.2, s), at(0.52, -0.18, s), color, true);
    b.blob(at(-0.28, 0.05, s), 0.9, 0.9, DARK, 0);
  }
  b.prism(at(-0.1, 0.2, 0), at(-0.1, 0.42, 0), 0.3, 0.3, 4, IRON);
}

/** L'étal de Mémé Vasouille : un comptoir de poissons sous un auvent de toile */
function buildStall(b: LowPolyBuilder, house: House, far: boolean) {
  const { wide, deep, tall, floor } = house;
  const under = LAGOON_LEVEL - floor;
  const [w, d] = [wide / 2 + PORCH, deep / 2 + PORCH];
  b.box([0, 0, -2.4], 2 * w, 2 * d, 2.4, 0, PLANKS[2]);
  b.box([0, 0, under - 5], 2 * w - 6, 2 * d - 6, 2.6 - under, 0, SHADE);
  for (const x of [-w + 1.2, w - 1.2]) {
    for (const y of [-d + 1.2, d - 1.2]) {
      b.prism(
        [x, y, under - 14],
        [x, y, y > 0 ? tall : tall + 5],
        0.9,
        0.7,
        4,
        PILE
      );
    }
  }
  const strips = far ? 1 : 6;
  for (let n = 0; n < strips; n++) {
    const [p, q] = [n, n + 1].map((i) => -w - 1 + ((2 * w + 2) * i) / strips);
    quad(
      b,
      [
        [p, d + 2, tall - 1],
        [q, d + 2, tall - 1],
        [q, -d - 1, tall + 5.4],
        [p, -d - 1, tall + 5.4],
      ],
      n % 2 ? PALE : "#d8553a"
    );
  }
  b.box([-2, d - 4, 0], 2 * w - 12, 5, 6, 0, PLANKS[0]);
  if (far) {
    return;
  }
  for (let n = 0; n < 6; n++) {
    const x = -w + 7 + n * 3.8;
    b.prism(
      [x, d - 6, 6.6],
      [x + 1.4, d - 2.4, 6.9],
      0.9,
      0.35,
      5,
      n % 2 ? "#8fb3bd" : "#c98a6a"
    );
  }
  lantern(b, [w - 3, d + 1, tall - 1]);
}

/** Toutes les maisons, fondues par quartier (`keep`) */
export function housesModel(
  keep: (house: House) => boolean,
  far = false
): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, house] of HOUSES.entries()) {
      if (!keep(house)) {
        continue;
      }
      const from = b.vertexCount;
      buildHouse(b, house, k, far);
      place(b, from, house.x, house.y, house.floor, houseTurn(house));
    }
  }, 43);
}

// ---- La vigie ----

/** Ses étages, de bas en haut : décalage, largeur, hauteurs, tour (rad) */
const STAGES = [
  { x: 0, y: 0, half: 15.5, z0: 34, z1: 58, turn: 0.1 },
  { x: 4, y: -2, half: 12, z0: 82, z1: 102, turn: 0.42 },
  { x: -3.4, y: 3, half: 9.5, z0: 126, z1: 143, turn: -0.18 },
  { x: 2, y: 1, half: 7.4, z0: 166, z1: 180, turn: 0.3 },
] as const;

/** La vigie ; origine : son pied sur la carte, au niveau de la mer */
export function towerModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const low = LAGOON_LEVEL - 14;
    const corner = (
      s: { x: number; y: number; half: number; turn: number },
      i: number,
      z: number,
      grow = 1
    ): Vec => {
      const a = s.turn + Math.PI / 4 + (i * Math.PI) / 2;
      const r = s.half * Math.SQRT2 * grow;
      return [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, z];
    };
    for (const [n, stage] of STAGES.entries()) {
      const { x, y, half, z0, z1, turn } = stage;
      const { wall, roof: tiles } = TINTS[(n * 2 + 1) % TINTS.length];
      const before = STAGES[n - 1];
      const foot = before ? before.z1 : low;
      // Ses quatre jambes, de l'étage du dessous (de l'eau) jusqu'à lui
      for (let i = 0; i < 4; i++) {
        const start = before
          ? corner(before, i, foot, 0.78)
          : corner({ ...stage, turn: 0 }, i, low, 0.98);
        const stop = corner(stage, i, z0, 0.86);
        b.prism(start, stop, n ? 1.6 : 2.6, n ? 1.4 : 2.2, 5, PILE);
        if (!far) {
          const next = before
            ? corner(before, i + 1, foot, 0.78)
            : corner({ ...stage, turn: 0 }, i + 1, LAGOON_LEVEL + 2, 0.98);
          b.prism(next, stop, 0.8, 0.8, 4, PILE);
        }
      }
      // Le plancher et son balcon, la cabine, son toit de guingois
      b.box([x, y, z0 - 2], half * 2 + 8, half * 2 + 8, 2, turn, PLANKS[n]);
      b.box([x, y, z0], half * 2 - 2, half * 2 - 2, z1 - z0, turn, wall[0]);
      const from = b.vertexCount;
      const lean = 1.4 * (n % 2 ? 1 : -1);
      for (let i = 0; i < 4; i++) {
        const [p, q] = [
          corner(stage, i, z1 - 1, 1.3),
          corner(stage, i + 1, z1 - 1, 1.3),
        ];
        const [r, s] = [
          corner(stage, i + 1, z1 + 7, 0.72),
          corner(stage, i, z1 + 7, 0.72),
        ];
        const tip = (v: Vec): Vec => [v[0] + lean, v[1], v[2]];
        quad(
          b,
          [p, q, tip(r), tip(s)],
          pick(tiles, i + n),
          pick(tiles, i * 2 + n + 1)
        );
        b.tri(tip(s), tip(r), [x + lean, y, z1 + 9], pick(tiles, i));
      }
      b.turn(from, [x, y, z1], 0.06 * (n % 2 ? 1 : -1));
      if (far) {
        continue;
      }
      // Une rambarde, des fenêtres
      for (let i = 0; i < 4; i++) {
        const [p, q] = [
          corner(stage, i, z0, 1.2),
          corner(stage, i + 1, z0, 1.2),
        ];
        b.prism(p, [p[0], p[1], z0 + 7], 0.7, 0.6, 4, PILE);
        b.prism(
          [p[0], p[1], z0 + 6.6],
          [q[0], q[1], z0 + 6.6],
          0.5,
          0.5,
          4,
          PLANKS[3]
        );
        const a = turn + (i * Math.PI) / 2;
        const out = half - 1;
        pane(
          b,
          [x + Math.cos(a) * out, y + Math.sin(a) * out, z0 + 4.4],
          [Math.cos(a), Math.sin(a)],
          half * 0.62,
          (z1 - z0) * 0.44
        );
      }
    }
    // La lanterne verte : une cage de verre, sa coiffe, une girouette en anguille
    const top = STAGES.at(-1)!;
    const [lx, ly] = [top.x + 1.4, top.y];
    b.box([lx, ly, top.z1 + 6], 15, 15, 2, 0.3, PILE);
    b.prism([lx, ly, top.z1 + 8], [lx, ly, top.z1 + 24], 5.4, 4.8, 8, IRON);
    for (let i = 0; i < 8; i++) {
      const [p, q] = [i, i + 1].map((n) => (n / 8) * Math.PI * 2 + 0.2);
      const at = (a: number, z: number, r: number): Vec => [
        lx + Math.cos(a) * r,
        ly + Math.sin(a) * r,
        z,
      ];
      const [z0, z1] = [top.z1 + 9, top.z1 + 23];
      b.tri(
        at(p, z0, 6.2),
        at(q, z0, 6.2),
        at(q, z1, 5.6),
        GREEN_LAMP,
        true,
        true
      );
      b.tri(
        at(p, z0, 6.2),
        at(q, z1, 5.6),
        at(p, z1, 5.6),
        GREEN_LAMP,
        true,
        true
      );
      b.tri(
        at(p, z1, 9),
        at(q, z1, 9),
        [lx - 1, ly, z1 + 11],
        pick(TINTS[0].roof, i),
        true
      );
    }
    const vane = top.z1 + 33;
    b.prism([lx - 1, ly, vane], [lx - 1, ly, vane + 9], 0.6, 0.4, 4, IRON);
    for (let k = 0; k < 6; k++) {
      const at = (n: number): Vec => [
        lx - 13 + n * 4,
        ly,
        vane + 7 + 1.8 * Math.sin(n * 1.7),
      ];
      b.prism(at(k), at(k + 1), 1.5 - k * 0.2, 1.3 - k * 0.2, 5, "#d9a53a");
    }
    if (far) {
      return;
    }
    // Une échelle, des cordages, des fanions jusqu'à la criée
    for (let k = 0; k < 7; k++) {
      const z = LAGOON_LEVEL + 2 + k * 2.9;
      b.box([18.4, -3, z], 0.7, 6.4, 0.7, 0, PLANKS[2]);
    }
    for (const y of [-6, 0]) {
      b.prism([18.4, y, low], [18.4, y, 36], 0.5, 0.5, 4, PILE);
    }
    string(b, [-4, 10, 141], [-64, 58, 57], 14, 7);
    string(b, [9, 8, 101], [146, 72, 53], 16, 11);
  }, 47);
}

/** Une corde de fanions délavés, qui pend */
function string(b: LowPolyBuilder, p: Vec, q: Vec, sag: number, count: number) {
  const at = (t: number): Vec => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t,
    p[2] + (q[2] - p[2]) * t - sag * 4 * t * (1 - t),
  ];
  const flags = ["#d8553a", PALE, "#4c8f95", "#d9a53a"];
  const cuts = count * 2;
  for (let k = 0; k < cuts; k++) {
    const [a, c] = [at(k / cuts), at((k + 1) / cuts)];
    b.tri(a, c, [c[0], c[1], c[2] - 0.6], ROPE, true);
    if (k % 2 === 0) {
      const tip: Vec = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + 0.8, a[2] - 6];
      b.tri(a, c, tip, flags[(k / 2) % 4], true);
    }
  }
}

// ---- Le reste du village ----

/** Une barque amarrée : sa place, son cap (rad, monde), sa couleur */
const BOATS: readonly (readonly [number, number, number, string])[] = [
  [8302, 18_584, 0.3, "#4c8f95"],
  [8424, 18_584, -1.2, "#b5503c"],
  [8174, 18_590, 1.9, "#d9a53a"],
  [8094, 18_640, 0.7, "#6f7f8c"],
  [7990, 18_694, -0.5, "#4c8f95"],
  [8398, 18_744, 1.4, "#7d8a52"],
  [8508, 18_690, -0.8, "#b5503c"],
  [8606, 18_580, 2.3, "#6f7f8c"],
  [8690, 18_770, 0.9, "#d9a53a"],
  [8800, 18_612, -0.3, "#4c8f95"],
  [8752, 18_468, 1.1, "#b5503c"],
];

/** Un héron, debout sur une patte, le bec vers +y */
function heron(b: LowPolyBuilder, k: number) {
  const GREY = "#9fb0bb";
  const WING = "#5f7383";
  b.prism([0, 0, 0], [0.3, 0, 7.4], 0.32, 0.3, 4, "#c9a24a");
  b.prism([0.9, 0.4, 5.2], [0.5, 0, 7.4], 0.3, 0.3, 4, "#c9a24a");
  b.prism([0, -3.6, 7], [0, 2, 9.4], 0.7, 2, 6, WING, GREY);
  b.tri([-1.8, 1, 9.6], [1.8, 1, 9.6], [0, -5.4, 6.6], WING, true);
  const bend = 0.6 * jitter(k, 1, 4);
  b.prism([0, 2, 9], [bend, 3.6, 12.4], 0.9, 0.5, 5, GREY);
  b.prism([bend, 3.6, 12.2], [bend, 2.8, 15.4], 0.5, 0.45, 5, PALE);
  b.prism([bend, 2.4, 15.5], [bend, 4.6, 15.6], 0.8, 0.6, 5, PALE);
  b.prism([bend, 4.4, 15.6], [bend, 8.4, 15], 0.4, 0.08, 4, "#e0a23a");
  b.tri([bend, 3, 16.2], [bend, 1.6, 16], [bend, -0.8, 15], DARK, true);
}

/** Leurs perchoirs : un pieu dans l'eau (px sur la carte, sa hauteur, leur cap) */
const PERCHES: readonly (readonly [number, number, number, number])[] = [
  [8096, 18_742, 18, 0.9],
  [8616, 18_532, 21, -2.1],
  [8786, 18_716, 17, 2.5],
  [8700, 18_402, 18, 0.2],
];

function villagers(b: LowPolyBuilder, all: readonly Fisher[]) {
  for (const { x, y, z, turn, size, look } of all) {
    const from = b.vertexCount;
    villagerModel(b, look);
    b.resize(from, size);
    place(b, from, x, y, z, turn);
  }
}

/** Barques, poteaux à lanternes, portes, habitants, hérons, lampes posées sur l'eau */
export function quayModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, [x, y, turn, color]] of BOATS.entries()) {
      const from = b.vertexCount;
      boat(b, color, 19 + 3 * jitter(k, 1, 6), 7.4 + 0.8 * jitter(k, 2, 6));
      if (k % 3 === 0) {
        trap(b, [0.4, -5, 1.4], 5, 1.6);
      } else if (k % 3 === 1) {
        b.prism([2.4, -7, 3.4], [2.8, 9, 4.6], 0.35, 0.3, 4, PLANKS[2]);
        b.prism([-2.4, -6, 3.4], [-2.2, 8, 4.4], 0.35, 0.3, 4, PLANKS[2]);
      }
      place(b, from, x, y, LAGOON_LEVEL, turn);
      // (son pieu d'amarre)
      const [px, py] = here(x + 7 * Math.cos(turn), y - 7 * Math.sin(turn));
      b.prism(
        [px, py, LAGOON_LEVEL - 12],
        [px + 0.6, py, LAGOON_LEVEL + 8],
        1.1,
        0.9,
        5,
        PILE
      );
    }
    for (const [k, { x, y, z }] of POSTS.entries()) {
      const [px, py] = here(x, y);
      const lean = 1.3 * jitter(k, 5, 3);
      const top = z + 3.4;
      b.prism(
        [px - lean, py, LAGOON_LEVEL - 13],
        [px, py, top],
        1.3,
        0.9,
        5,
        PILE
      );
      b.box([px, py, top - 0.6], 5.6, 1.1, 1, 0.7 + k, PILE);
      lantern(b, [px, py, z + 3.2]);
      if (k % 4 === 1) {
        // Un rouleau de corde, une bouée pendue
        b.blob([px, py, z - POST_LAMP + 9], 2, 1.4, FLOAT, 0);
      }
    }
    for (const [k, [x, y]] of FLOATING.entries()) {
      const [px, py] = here(x, y);
      b.box([px, py, LAGOON_LEVEL - 0.6], 5.4, 5.4, 1.3, k, PLANKS[k % 5]);
      b.prism(
        [px, py, LAGOON_LEVEL + 0.7],
        [px, py, LAGOON_LEVEL + 6],
        1.9,
        2.4,
        6,
        PALE
      );
      b.blob([px, py, LAGOON_LEVEL + 5.6], 1.7, 1.6, LAMP, 0, true);
    }
    for (const [x, y, tall, turn] of PERCHES) {
      const [px, py] = here(x, y);
      b.prism(
        [px, py, LAGOON_LEVEL - 12],
        [px, py, LAGOON_LEVEL + tall],
        1.8,
        1.5,
        6,
        PILE
      );
      const from = b.vertexCount;
      heron(b, x);
      place(b, from, x, y, LAGOON_LEVEL + tall, turn);
    }
    // Les caisses de la criée, empilées aux bouts de la place
    for (const [k, { a, b: end }] of PILES.entries()) {
      const count = Math.max(2, Math.round(Math.abs(end[1] - a[1]) / 8));
      for (let n = 0; n < count; n++) {
        const t = (n + 0.5) / count;
        const [px, py] = here(a[0], a[1] + (end[1] - a[1]) * t);
        const size = 7.2 + 0.6 * jitter(k, n, 2);
        const turn = 0.16 * jitter(n, k, 4);
        b.box([px, py, 28], 6.4, 9, 6.4, 0, PILE);
        b.box([px, py, 34], size, size, 5, turn, PLANKS[(k + n) % 5]);
        b.box(
          [px, py, 38.8],
          size - 1.2,
          size - 1.2,
          0.5,
          turn,
          n % 2 ? "#8fb3bd" : NET
        );
        if ((n + k) % 2) {
          b.box(
            [px, py, 39],
            size - 0.8,
            size - 0.8,
            PILE_TALL - 4.4,
            -turn,
            PLANKS[(k + n + 2) % 5]
          );
        }
      }
    }
    villagers(b, [...FISHERS, FISHWIFE]);
  }, 53);
}

/** Les trois portes : deux mâts de travers, une enseigne en forme de poisson */
export function gatesModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [k, { x, y, z, way }] of GATES.entries()) {
      const from = b.vertexCount;
      const out = 36;
      for (const s of [-1, 1]) {
        const lean = 2.4 * jitter(k, s, 7);
        b.prism(
          [s * out, 0, -22],
          [s * (out - 1.5) + lean, 0, GATE_TALL + 6],
          2.4,
          1.7,
          6,
          PILE
        );
        if (!far) {
          b.prism([s * out, 0, 2], [s * (out + 9), -3, -10], 1.1, 1, 5, PILE);
          lantern(b, [s * 21, 0, GATE_TALL - 4], false, 1.15);
          b.prism(
            [s * 21, 0, GATE_TALL],
            [s * 21, 0, GATE_TALL - 4],
            0.3,
            0.3,
            3,
            IRON
          );
        }
      }
      b.box([0, 0, GATE_TALL - 1], 2 * out + 11, 2.6, 2.8, 0, PLANKS[3]);
      b.box([0, 0.4, GATE_TALL + 4], 2 * out + 3, 2, 2, 0.02, PLANKS[1]);
      const sign = b.vertexCount;
      fish(b, [0, 0, 0], 24, ["#d9a53a", "#4c8f95", "#d8553a"][k]);
      b.lift(sign, GATE_TALL + 10);
      if (!far) {
        net(b, [-31, 0.6, GATE_TALL - 1], [-24, 0.6, GATE_TALL - 1], 13);
      }
      place(b, from, x, y, z, -way);
    }
  }, 59);
}

/** L'îlot du Héron : un saule mort, une lanterne verte, le héron sur sa pierre */
export function isletModel(): BufferGeometry {
  return lowPoly((b) => {
    const { x, y, top } = HERON_ISLET;
    const from = b.vertexCount;
    const trunk: Vec[] = [
      [-16, 9, -7],
      [-15, 10, 10],
      [-10, 9, 24],
      [-1, 6, 33],
      [9, 1, 35],
    ];
    for (let k = 0; k + 1 < trunk.length; k++) {
      b.prism(
        trunk[k],
        trunk[k + 1],
        4.2 - k * 0.8,
        3.4 - k * 0.8,
        6,
        pick(["#6b5a45", "#5d4e3b"], k)
      );
    }
    b.prism([-12, 10, 19], [-24, 14, 33], 1.7, 0.8, 5, "#6b5a45");
    // (ses rameaux, tombants)
    for (let k = 0; k < 15; k++) {
      const t = k / 14;
      const at: Vec =
        k < 5
          ? [-24 + k * 2.4, 14 - k, 32 - k * 1.6]
          : [-10 + 22 * t, 9 - 9 * t, 27 + 9 * t];
      const long = 11 + 7 * Math.abs(jitter(k, 2, 5));
      const swing = 3 * jitter(k, 3, 5);
      b.tri(
        [at[0] - 1.6, at[1], at[2]],
        [at[0] + 1.6, at[1] + 1, at[2]],
        [at[0] + swing, at[1] + swing, at[2] - long],
        pick(MOSS, k),
        true
      );
    }
    b.prism([-1, 6, 33], [-1, 6, 25], 0.25, 0.25, 3, ROPE);
    lantern(b, [-15, 8, 25], true, 1.25);
    for (const [rx, ry, r] of [
      [14, 14, 5],
      [19, 8, 3.4],
      [-20, -12, 4.2],
    ]) {
      b.blob([rx, ry, r * 0.3], r, r, "#7b8076");
    }
    const bird = b.vertexCount;
    heron(b, 3);
    b.resize(bird, 1.25);
    b.shift(bird, 14, 14);
    b.lift(bird, 5.6);
    place(b, from, x, y, top, 0);
  }, 61);
}

/** Le Grand Croâ : une grenouille de pierre moussue ; origine : son pied sur le rocher */
export function idolModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const { r } = FROG_IDOL;
    const STONE = ["#7f8a72", "#73806a", "#8b967c"];
    b.prism([0, 0, -4], [0, 0, 4], r + 1.5, r, 8, "#8b8371", "#978f7c");
    b.blob([0, -1.5, 11], r * 0.82, 9, STONE[0], 0.06);
    b.blob([0, 3.6, 17], r * 0.66, 6, STONE[2], 0.05);
    for (const s of [-1, 1]) {
      b.blob([s * 5.2, 4.4, 23], 3, 3, STONE[1], 0.04);
      b.blob([s * 5.6, 6.4, 23.4], 1.5, 1.7, "#e8c24a", 0);
      b.blob([s * 8.4, 2, 6.4], 4.4, 4.6, STONE[1], 0.05);
      b.prism([s * 5.6, 7, 11], [s * 6.6, 9.4, 4], 1.8, 2.3, 5, STONE[2]);
    }
    if (far) {
      return;
    }
    // (sa bouche, sa mousse, une mouche de fer sur le nez)
    b.box([0, 11, 15.6], 10.5, 1.4, 1, 0, "#4c5245");
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + 3;
      b.blob(
        [Math.cos(a) * 6, Math.sin(a) * 6 - 2, 18.4 - (k % 3)],
        1.9,
        0.9,
        pick(MOSS, k),
        0.2
      );
    }
    b.blob([0.6, 11.6, 20.4], 0.9, 0.8, IRON, 0);
    // Les petites, assises en rond
    for (const [x, y] of [
      [-22, 14],
      [-15, 24],
      [10, 22],
    ]) {
      b.blob([x, y, 2], 2.4, 2.4, "#6fae4c", 0.05);
      b.blob([x, y + 1.6, 3.8], 1.7, 1.5, "#7fc05a", 0.05);
      for (const s of [-1, 1]) {
        b.blob([x + s, y + 2, 5.2], 0.6, 0.7, PALE, 0);
      }
    }
  }, 67);
}

/** Le village entier vu de loin (la vigie a le sien) */
export const farVillageModel = () => housesModel(() => true, true);

/** Un héron en vol, le bec vers +y, ses ailes d'un bout à l'autre : 22 px */
export function flyingHeronModel(): BufferGeometry {
  return lowPoly((b) => {
    b.prism([0, -4, 0], [0, 4, 0.5], 0.7, 1.5, 5, "#9fb0bb");
    b.prism([0, 3.6, 0.6], [0, 6.2, 1.6], 0.9, 0.7, 5, PALE);
    b.prism([0, 6, 1.6], [0, 10, 1.2], 0.5, 0.08, 4, "#e0a23a");
    b.prism([0, -4, 0], [0, -11, -0.6], 0.35, 0.2, 4, "#c9a24a");
    for (const s of [-1, 1]) {
      const [tip, mid]: Vec[] = [
        [s * 11, -1.5, 2.6],
        [s * 5.4, 3, 2.2],
      ];
      b.tri([0, 3, 0.8], mid, [0, -3, 0.5], "#9fb0bb", true);
      b.tri(mid, tip, [s * 4.6, -3, 1.4], "#5f7383", true);
      b.tri(mid, [s * 4.6, -3, 1.4], [0, -3, 0.5], "#8496a3", true);
    }
  }, 7);
}

// ---- L'air : halos, lucioles, brume (transparents, couleur rgba) ----

function disc(alphas: readonly (readonly [number, number])[], sides: number) {
  const spots: number[] = [];
  const tints: number[] = [];
  const at = (k: number, [r, alpha]: readonly [number, number]) => {
    const a = (k / sides) * Math.PI * 2;
    spots.push(Math.cos(a) * r, Math.sin(a) * r, 0);
    tints.push(1, 1, 1, alpha);
  };
  for (let n = 0; n + 1 < alphas.length; n++) {
    const [p, q] = [alphas[n], alphas[n + 1]];
    for (let k = 0; k < sides; k++) {
      at(k, p);
      at(k, q);
      at(k + 1, q);
      at(k, p);
      at(k + 1, q);
      at(k + 1, p);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(spots, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(tints, 4));
  return geometry;
}

/** Un halo (rayon 1), plus fort au milieu ; une nappe de brume, presque rien */
export const haloDisc = () =>
  disc(
    [
      [0, 0.62],
      [0.16, 0.4],
      [0.42, 0.13],
      [1, 0],
    ],
    12
  );
export const mistDisc = () =>
  disc(
    [
      [0, 0.2],
      [0.45, 0.15],
      [1, 0],
    ],
    14
  );
export const WARM_HALO = new Color("#ffb55c");
export const GREEN_HALO = new Color("#7dffb8");
export const FIREFLY = new Color("#e6ff8a");
