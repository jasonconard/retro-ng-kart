import { type BufferGeometry, Vector3 } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { GLOW } from "../hub-light";
import { jitter, lowPoly, pick, quad } from "./climb-models";
import { Nook, NookLook, nookFloor, sectionAt } from "./nooks";

/**
 * Un passage du kart rapetissé (nooks.ts) dessiné, dans son repère : x vers la droite de
 * qui entre (−u), y vers le fond, z au-dessus de `base`. Une seule géométrie : son
 * dehors (une butte et ses racines, des bottes de foin, un pied de mur, un tuyau couché),
 * sa galerie éclairée au fond, et le fanion qui le fait repérer.
 *
 * Le dehors remplit l'obstacle (le rectangle `half` × `long`, plat à `tall`) sans en
 * sortir de plus que le gabarit d'un kart ; là où il s'arrondit, un rocher ou une souche
 * montre ce qui arrête. Rien de solide devant la bouche.
 */

const ROOT = 14;
/** Le sol dessiné juste au-dessus de celui de l'île */
const FLOOR_UP = 1.3;
/** Les points d'une arche (façade, voûte) */
const ARCH = 12;
/** La lumière du trésor */
const EMBER = "#ffb257";
const LAMP_LIGHT = "#ffcf6b";

interface Palette {
  /** Les flancs (chauds : la lumière de l'ombre, bleue, les grise) */
  side: readonly string[];
  top: readonly string[];
  inner: string;
  floor: string;
  /** Les racines, les bois, les colliers */
  frame: string;
  stone: readonly string[];
  flag: string;
}

const PALETTES: Readonly<Record<NookLook, Palette>> = {
  terre: {
    side: ["#b06a34", "#9f5d2c", "#bd773e"],
    top: ["#7fb34a", "#71a540", "#8dc056"],
    inner: "#c98549",
    floor: "#a4683a",
    frame: "#7d4a24",
    stone: ["#b3a694", "#a19483", "#c2b6a4"],
    flag: "#ff9a2e",
  },
  sable: {
    side: ["#dc9a4c", "#cf8c40", "#e8aa5c"],
    top: ["#f2ca84", "#eabd74", "#f8d594"],
    inner: "#e0a055",
    floor: "#c98d4a",
    frame: "#9a6233",
    stone: ["#c9753f", "#b96735", "#d8874e"],
    flag: "#3f7fd0",
  },
  neige: {
    side: ["#a0683c", "#905b33", "#ae7547"],
    top: ["#f3f8fc", "#e6eff7", "#fbfdff"],
    inner: "#bd7f4c",
    floor: "#97653c",
    frame: "#6d4426",
    stone: ["#9aa0ac", "#8a909d", "#abb1bc"],
    flag: "#d8412f",
  },
  bois: {
    side: ["#dcb25a", "#cfa34b", "#e6c06d", "#d4aa55"],
    top: ["#ecca7c", "#e3bf6e", "#f3d58d"],
    inner: "#d9a44c",
    floor: "#b98440",
    frame: "#8a5529",
    stone: ["#c9462f", "#b93c27", "#d65640"],
    flag: "#d8412f",
  },
  brique: {
    side: ["#c25c40", "#b04e34", "#cf6c4e", "#a8482f"],
    top: ["#d8cdb8", "#cbbfa9", "#e2d8c5"],
    inner: "#cf8f6a",
    floor: "#a08a78",
    frame: "#f0e6d0",
    stone: ["#e4d2b0", "#d8c49f", "#ecdcbd"],
    flag: "#ffd23f",
  },
  tuyau: {
    side: ["#c2bcb0", "#b5afa3", "#cdc7bb"],
    top: ["#d3cec3", "#c8c3b7", "#dcd7cc"],
    inner: "#b89a7c",
    floor: "#8a7a68",
    frame: "#ef7d2b",
    stone: ["#a99a86", "#988a77", "#b8a994"],
    flag: "#ffd23f",
  },
};
/** Les tuyaux hors de la ville (l'usine) : de l'acier rouillé */
const RUST: Partial<Palette> = {
  side: ["#b8643a", "#a75730", "#c57446"],
  top: ["#c97a4a", "#bb6c3f", "#d48856"],
  inner: "#c07c50",
  floor: "#855334",
  frame: "#5d7f8c",
};

const channels = (color: string): number[] => {
  const n = Number.parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hex = (parts: readonly number[]) =>
  "#" +
  parts
    .map((one) =>
      Math.round(Math.min(255, Math.max(0, one)))
        .toString(16)
        .padStart(2, "0")
    )
    .join("");
/** Une couleur assombrie (ou éclaircie) */
const shade = (color: string, k: number) =>
  hex(channels(color).map((one) => one * k));
const mix = (a: string, b: string, t: number) => {
  const to = channels(b);
  return hex(channels(a).map((one, i) => one + (to[i] - one) * t));
};

/** Une arche de `half` sur `height`, son pied à 0 ; `square` : presque un carré */
function arch(
  half: number,
  height: number,
  square: number
): [number, number][] {
  const round = (c: number) => Math.sign(c) * Math.abs(c) ** square;
  return Array.from({ length: ARCH + 1 }, (_, k) => {
    const a = (k / ARCH) * Math.PI;
    return [half * round(Math.cos(a)), height * Math.abs(round(Math.sin(a)))];
  });
}

/** Un passage en train d'être dessiné */
interface Work {
  b: LowPolyBuilder;
  nook: Nook;
  colors: Palette;
  ground: (x: number, y: number) => number;
  /** Le contour de la bouche */
  mouth: Vec[];
}

/** Une bande entre deux contours */
function band(
  b: LowPolyBuilder,
  from: readonly Vec[],
  to: readonly Vec[],
  color: (i: number, half: 0 | 1) => string
) {
  for (let i = 0; i < from.length - 1; i++) {
    quad(b, [from[i], from[i + 1], to[i + 1], to[i]], color(i, 0), color(i, 1));
  }
}

/**
 * Une branche, une racine : de point en point, de plus en plus fine, dans le plan de la
 * façade (ses coudes sans jour)
 */
function branch(
  b: LowPolyBuilder,
  points: readonly Vec[],
  from: number,
  to: number,
  color: string
) {
  const last = points.length - 1;
  const rings = points.map(([x, y, z], k): Vec[] => {
    const [p, q] = [points[Math.max(0, k - 1)], points[Math.min(last, k + 1)]];
    const [dx, dz] = [q[0] - p[0], q[2] - p[2]];
    const r = (from + ((to - from) * k) / last) / Math.hypot(dx, dz);
    const thick = r * Math.hypot(dx, dz);
    return [
      [x - dz * r, y, z + dx * r],
      [x, y - thick, z],
      [x + dz * r, y, z - dx * r],
      [x, y + thick, z],
      [x - dz * r, y, z + dx * r],
    ];
  });
  for (let k = 0; k < last; k++) {
    band(b, rings[k], rings[k + 1], (i) =>
      shade(color, 1 + 0.08 * jitter(k, i, 2))
    );
  }
  const [p, q, t, u] = rings[last];
  quad(b, [p, q, t, u], color);
}

/** Une touffe : quelques brins en éventail */
function tuft(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  size: number,
  colors: readonly string[],
  seed: number
) {
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + seed;
    const wide = size * 0.22;
    const lean = size * 0.45;
    b.tri(
      [x - Math.sin(a) * wide, y + Math.cos(a) * wide, z - 0.6],
      [x + Math.sin(a) * wide, y - Math.cos(a) * wide, z - 0.6],
      [x + Math.cos(a) * lean, y + Math.sin(a) * lean, z + size],
      pick(colors, k + seed),
      true
    );
  }
}

/** Une souche, ses cernes, ses racines (et la neige dessus) */
function stump(
  { b, colors }: Work,
  [x, y, z]: Vec,
  size: number,
  capped: boolean
) {
  b.prism(
    [x, y, z - 3],
    [x, y, z + 2],
    size * 1.3,
    size * 0.92,
    7,
    shade(colors.frame, 0.9)
  );
  b.prism(
    [x, y, z + 2],
    [x, y, z + size * 1.5],
    size * 0.92,
    size * 0.82,
    7,
    colors.frame
  );
  b.prism(
    [x, y, z + size * 1.5],
    [x, y, z + size * (capped ? 1.75 : 1.54)],
    size * (capped ? 0.95 : 0.7),
    size * (capped ? 0.6 : 0.68),
    7,
    capped ? colors.top[0] : "#e0b173"
  );
}

/** L'herbe (la neige, le sable) d'une butte commence à cette part de sa hauteur */
const TURF: Readonly<Record<string, number>> = {
  terre: 0.46,
  neige: 0.42,
  sable: 0.62,
};
/** L'herbe de la taïga, sous la neige d'une butte */
const TAIGA = ["#6f9a4a", "#628c42", "#7ba655"];
/** Les coupes d'une butte : sa profondeur, sa demi-largeur, sa hauteur */
const MOUND = [
  [0, 12.5, 10.6],
  [5, 18.8, 14],
  [12, 23, 16.3],
  [25, 24.2, 17],
  [40, 24.2, 16.9],
  [51, 22.6, 16],
  [58, 17.5, 13],
  [62.4, 8.5, 6.6],
] as const;

/** Un terrier : une butte de terre, son herbe dessus, ses racines autour de la bouche */
function burrow(work: Work) {
  const { b, nook, colors, mouth } = work;
  const seed = nook.id.length;
  const rings = MOUND.map(([y, half, tall], k) =>
    arch(half, tall, 0.66).map(([x, z], i): Vec => [
      x + 0.8 * jitter(k, i, seed),
      y + (k > 0 && k < 7 ? 1.4 * jitter(i, k, seed + 1) : 0),
      i === 0 || i === ARCH
        ? 0
        : Math.min(nook.tall + 0.2, z + 0.7 * jitter(k, i, seed + 2)),
    ])
  );
  const turf = TURF[nook.look] * nook.tall;
  const skin = (a: Vec, c: Vec, d: Vec, k: number) => {
    const z = (a[2] + c[2] + d[2]) / 3;
    const green = z > turf + 2.4 * jitter(k, seed, 5);
    // (en taïga, la neige ne tient qu'en haut)
    const grass = nook.look === "neige" && z < 0.76 * nook.tall;
    const top = grass ? TAIGA : colors.top;
    b.tri(a, c, d, pick(green ? top : colors.side, k));
  };
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < ARCH; i++) {
      const [p, q, r, s] = [
        rings[k][i],
        rings[k + 1][i],
        rings[k + 1][i + 1],
        rings[k][i + 1],
      ];
      skin(p, q, r, k * 7 + i * 2);
      skin(p, r, s, k * 7 + i * 2 + 1);
    }
    // (son pied s'évase dans le sol)
    for (const i of [0, ARCH]) {
      const [p, q] = [rings[k][i], rings[k + 1][i]];
      quad(
        b,
        [p, q, [q[0], q[1], -ROOT], [p[0], p[1], -ROOT]],
        pick(colors.side, k + i)
      );
    }
  }
  const back = rings.at(-1)!;
  for (let i = 0; i < ARCH; i++) {
    skin([0, nook.long + 1, 2], back[i], back[i + 1], i);
  }
  // La façade de terre, bombée, et la bordure d'herbe qui retombe devant
  const front = rings[0];
  const swell = front.map(([x, , z], i): Vec => {
    const [mx, , mz] = mouth[i];
    return [
      (x + mx) / 2 + 0.4 * jitter(i, 3, seed),
      -0.9 + 0.5 * jitter(i, 4, seed),
      (z + mz) / 2,
    ];
  });
  band(b, front, swell, (i, h) => pick(colors.side, i * 2 + h));
  band(b, swell, mouth, (i, h) => shade(pick(colors.side, i + h), 0.82));
  for (let i = 2; i < ARCH - 2; i++) {
    const [p, q] = [front[i], front[i + 1]];
    const long = 0.24 + 0.14 * jitter(i, 8, seed);
    b.tri(
      [p[0], -0.25, p[2] + 0.1],
      [q[0], -0.25, q[2] + 0.1],
      [
        ((p[0] + q[0]) / 2) * (1 - long),
        -1.4,
        ((p[2] + q[2]) / 2) * (1 - long),
      ],
      pick(colors.top, i),
      true
    );
  }
  // Deux racines qui encadrent la bouche, une troisième qui pend du haut
  const { half, height } = nook.path[0];
  branch(
    b,
    [
      [half + 3.4, -0.6, -1],
      [half + 1.5, -1.3, 3],
      [half + 0.7, -1.4, height],
      [1.4, -1.5, height + 2.6],
      [-3, -1, height + 3.4],
    ],
    1.5,
    0.6,
    colors.frame
  );
  branch(
    b,
    [
      [-half - 4.2, -0.4, -1],
      [-half - 1.4, -1.3, 2.6],
      [-half - 1, -1.3, height - 0.6],
      [-half - 3, -0.8, height + 2.4],
    ],
    1.3,
    0.5,
    shade(colors.frame, 0.88)
  );
  // Ce qui arrête aux deux coins : des rochers, une souche
  for (const [x, y, size, tall] of [
    [16.6, 3.4, 5.2, 5],
    [20.4, 9, 3.6, 4.4],
    [10.6, 0.8, 2.3, 2.2],
    [-20.2, 10, 3.8, 4.6],
    [-9.4, 0.7, 1.9, 1.8],
    [-14, 58, 4.6, 4.6],
    [15, 58, 5, 5],
  ]) {
    b.blob([x, y, tall * 0.3], size, tall, pick(colors.stone, size * 7), 0.2);
  }
  if (nook.look === "neige") {
    // (la neige posée sur le gros rocher)
    b.blob([16.6, 3.4, 5.6], 3.8, 1.5, colors.top[2], 0.15);
  }
  if (nook.look === "sable") {
    // Un petit cactus à la place de la souche
    const green = "#5f9a4a";
    b.prism([-16, 4, -2], [-16, 4, 12], 2.3, 1.9, 6, green);
    b.prism([-16, 4, 12], [-16, 4, 13.4], 1.9, 0.6, 6, green);
    branch(
      b,
      [
        [-16, 4, 5],
        [-19.4, 4, 6],
        [-19.6, 4, 9.6],
      ],
      1.2,
      1,
      green
    );
    b.blob([-16, 4, 14], 1.2, 1, "#f0629a", 0.1);
    b.blob([-11.6, 2.4, 0.6], 2.6, 2.4, colors.stone[1], 0.2);
  } else {
    stump(work, [-15.6, 3.6, 0], 4.8, nook.look === "neige");
  }
  // Des touffes, sur les pentes et au pied
  const blades =
    nook.look === "sable"
      ? ["#c9b25a", "#b8a04c"]
      : nook.look === "neige"
        ? ["#6f9a72", "#5f8a66"]
        : ["#5f9a38", "#79b545"];
  for (const [x, y, z, size] of [
    [9, 5.5, 13.4, 3],
    [-6, 4, 13, 2.6],
    [-20, 16, 9, 3.4],
    [21, 17, 8, 3.4],
    [23.5, 33, 2, 4],
    [-23.5, 38, 2, 4],
    [11.4, -0.4, 0.6, 2.2],
    [-11.4, -0.4, 0.6, 2.4],
  ]) {
    tuft(b, [x, y, z], size, blades, Math.round(x + y));
  }
  if (nook.id === "terrier-prairie") {
    // La réserve : des carottes plantées sur la pente
    for (const [x, y, z] of [
      [15, 9, 13],
      [17.4, 14, 13],
      [-14.6, 10, 13],
    ]) {
      b.prism([x, y, z - 1.4], [x, y, z + 1.6], 1, 1.5, 6, "#ff8a2a");
      tuft(b, [x, y, z + 1.8], 3, ["#58a83c", "#6cc04a"], x);
    }
  } else if (nook.look === "terre") {
    // Des champignons au pied de la souche
    for (const [x, y, size] of [
      [-10.8, 1, 1.5],
      [-19.8, 1.4, 1.9],
    ]) {
      b.prism([x, y, 0], [x, y, size * 1.4], 0.5, 0.45, 5, "#f3e6cc");
      b.prism(
        [x, y, size * 1.3],
        [x, y, size * 2.2],
        size,
        size * 0.3,
        6,
        "#d9452f"
      );
    }
  }
}

/** Un parement : `rows` × `columns` pièces décalées d'un rang à l'autre */
function courses(
  b: LowPolyBuilder,
  at: (t: number, z: number) => Vec,
  [long, tall]: readonly [number, number],
  [columns, rows]: readonly [number, number],
  colors: readonly string[]
) {
  for (let r = 0; r < rows; r++) {
    const shift = r % 2 ? 0.5 : 0;
    for (let c = 0; c < columns + (r % 2); c++) {
      const from = Math.max(0, (c - shift) / columns) * long;
      const to = Math.min(1, (c + 1 - shift) / columns) * long;
      const [low, high] = [(r / rows) * tall, ((r + 1) / rows) * tall];
      quad(
        b,
        [at(from, low), at(to, low), at(to, high), at(from, high)],
        pick(colors, c * 3 + r * 5 + ((c * r) % 3))
      );
    }
  }
}

/** La façade droite d'un trou de souris : deux pans et un linteau, puis la bouche */
function face(
  { b, nook, mouth }: Work,
  tall: number,
  [columns, rows]: readonly [number, number],
  colors: readonly string[],
  around: readonly string[]
) {
  const { half, path } = nook;
  const open = path[0].half + 1.6;
  const lintel = path[0].height + FLOOR_UP + 1.8;
  for (const side of [1, -1]) {
    courses(
      b,
      (t, z) => [side * (open + t), 0, z],
      [half - open, tall],
      [columns, rows],
      colors
    );
  }
  courses(
    b,
    (t, z) => [t - open, 0, lintel + z],
    [open * 2, tall - lintel],
    [2, 2],
    colors
  );
  const edge = mouth.map(([x], i): Vec => {
    const middle = i > 2 && i < ARCH - 2;
    const z = [0, lintel * 0.55, lintel][Math.min(i, ARCH - i, 2)];
    return [middle ? x * 1.4 : Math.sign(x) * open, 0, z];
  });
  band(b, edge, mouth, (i) => pick(around, i));
  return { open, lintel };
}

/** Le trou de la souris des champs : trois bottes de foin, grignotées */
function hay(work: Work) {
  const { b, nook, colors } = work;
  const { half, long, tall } = nook;
  face(work, tall, [1, 7], colors.side, colors.side);
  const bale = long / 3;
  const twine = "#b5432e";
  for (const side of [1, -1]) {
    b.box([side * 8.6, -0.1, 0], 0.9, 0.5, tall, 0, twine);
  }
  for (let k = 0; k < 3; k++) {
    const [y0, y1] = [k * bale + (k ? 0.4 : 0), (k + 1) * bale - 0.5];
    const sag = 0.5 * (k % 2);
    // (ses flancs bombés, son dessus aux bords cassés)
    const cut = (y: number, puff: number): Vec[] => [
      [half - 1 + puff, y, -ROOT],
      [half - 0.6 + puff, y, 0],
      [half + puff, y, tall * 0.5],
      [half - 0.4 + puff, y, tall - 1.8],
      [half - 2.2 + puff, y, tall - sag * 0.3],
      [-half + 2.2 - puff, y, tall - sag * 0.3],
      [-half + 0.4 - puff, y, tall - 1.8],
      [-half - puff, y, tall * 0.5],
      [-half + 0.6 - puff, y, 0],
      [-half + 1 - puff, y, -ROOT],
    ];
    const cuts = [
      cut(y0, k ? -1 : 0),
      cut(y0 + 1.8, 1.2),
      cut((y0 + y1) / 2, 1.5),
      cut(y1 - 1.8, 1.2),
      cut(y1, k < 2 ? -1 : 0),
    ];
    for (let c = 0; c < 4; c++) {
      band(b, cuts[c], cuts[c + 1], (i, h) =>
        pick(i === 4 ? colors.top : colors.side, k * 5 + c * 3 + i * 2 + h)
      );
    }
    if (k === 2) {
      const end = cuts[4];
      for (let i = 1; i < 8; i++) {
        b.tri([0, y1, 0], end[i], end[i + 1], pick(colors.side, i));
      }
    }
    // Ses deux ficelles
    for (const t of [0.28, 0.72]) {
      const y = y0 + (y1 - y0) * t;
      const line = (at: number) =>
        cut(at, 1.6)
          .slice(1, 9)
          .map(([x, , z]): Vec => [x, at, z + (z > tall - 1 ? 0.15 : 0)]);
      band(b, line(y - 0.45), line(y + 0.45), () => twine);
    }
  }
  // Des brins tombés au pied
  for (const [x, y] of [
    [10.4, -0.6],
    [-7, -0.8],
    [-10.8, -0.4],
    [12.6, 12],
    [-12.6, 24],
    [12.8, 41],
  ]) {
    tuft(b, [x, y, 0.5], 1.8, colors.top, Math.round(x));
  }
  // Son encadrement de planches de travers, son enseigne : un fromage
  const { half: wide, height } = nook.path[0];
  const top = height + FLOOR_UP;
  b.box([wide + 0.9, -0.7, 0], 1.7, 1.5, top + 0.4, 0, colors.frame);
  b.box([-wide - 0.9, -0.7, 0], 1.7, 1.5, top, 0, shade(colors.frame, 0.9));
  b.prism(
    [wide + 2.6, -0.8, top + 1.3],
    [-wide - 2.6, -0.8, top + 0.5],
    1,
    1,
    4,
    shade(colors.frame, 1.12)
  );
  cheese(b, [0.2, -1.1, top + 2.6], 3.4);
}

/** Une part de fromage et ses trous, à plat contre un mur */
function cheese(b: LowPolyBuilder, [x, y, z]: Vec, size: number) {
  const rind = "#ffce3a";
  const [p, q, r]: Vec[] = [
    [x - size, y, z],
    [x + size, y, z],
    [x + size, y, z + size * 1.15],
  ];
  const back = ([a, , c]: Vec): Vec => [a, 0.4, c];
  b.tri(p, q, r, rind);
  quad(b, [p, r, back(r), back(p)], "#fff0a8");
  quad(b, [q, r, back(r), back(q)], "#e9a92a");
  quad(b, [p, q, back(q), back(p)], "#e9a92a");
  for (const [dx, dz, hole] of [
    [0.55, 0.32, 0.2],
    [0.05, 0.22, 0.13],
    [0.72, 0.75, 0.12],
  ]) {
    const [cx, cz, s] = [x + dx * size, z + dz * size, hole * size];
    quad(
      b,
      [
        [cx - s, y - 0.1, cz],
        [cx, y - 0.1, cz - s],
        [cx + s, y - 0.1, cz],
        [cx, y - 0.1, cz + s],
      ],
      "#c98519"
    );
  }
}

/** Le trou de la souris des villes : un pied de mur en brique, sa plinthe */
function brick(work: Work) {
  const { b, nook, colors, mouth } = work;
  const { half, long, tall } = nook;
  const cap = 2.2;
  const wall = tall - cap;
  // Le parement, le plâtre rongé autour du trou
  const { lintel } = face(work, wall, [2, 6], colors.side, colors.stone);
  for (const side of [1, -1]) {
    courses(
      b,
      (t, z) => [side * half, t, z],
      [long, wall],
      [7, 6],
      colors.side
    );
    quad(
      b,
      [
        [side * half, 0, 0],
        [side * half, long, 0],
        [side * half, long, -ROOT],
        [side * half, 0, -ROOT],
      ],
      colors.side[1]
    );
  }
  courses(
    b,
    (t, z) => [t - half, long, z],
    [half * 2, wall],
    [3, 3],
    colors.side
  );
  // Sa couverture de pierre
  for (let k = 0; k < 5; k++) {
    const deep = long / 5;
    b.box(
      [0, deep * (k + 0.5), wall],
      half * 2 + 1.6,
      deep - 0.3,
      cap - 0.1 * (k % 2),
      0,
      pick(colors.top, k)
    );
  }
  // La plinthe et sa moulure, coupées par le trou
  const { half: wide } = nook.path[0];
  for (const side of [1, -1]) {
    const from = wide + 1.7;
    const middle = (side * (from + half + 0.5)) / 2;
    b.box([middle, -0.5, -1], half + 0.5 - from, 1.4, 4.4, 0, colors.frame);
    b.box(
      [middle, -0.4, 3.4],
      half + 0.5 - from,
      0.9,
      0.7,
      0,
      shade(colors.frame, 0.86)
    );
  }
  // L'arche du trou
  const ring = (k: number, y: number): Vec[] =>
    arch(wide + k, nook.path[0].height + k, 0.6).map(([x, z]) => [
      x,
      y,
      z + FLOOR_UP * (z > 0 ? 1 : 0),
    ]);
  band(b, ring(0, -1), ring(1.5, -1), () => colors.frame);
  band(b, ring(1.5, -1), ring(1.5, 0), () => shade(colors.frame, 0.85));
  band(b, ring(0, -1), mouth, () => shade(colors.frame, 0.7));
  // Son paillasson, sa boîte aux lettres, sa lampe
  b.box([0, -3.4, 0.4], 5.6, 3, 0.75, 0, "#b5432e");
  b.box([0, -3.4, 0.5], 4.2, 1.7, 0.75, 0, "#e9b04a");
  b.box([-8.6, -0.7, 5.2], 3.2, 1.6, 2.4, 0, "#3f7fd0");
  b.box([-8.6, -1.4, 6.5], 2, 0.4, 0.4, 0, "#1f2f4a");
  b.box([7.4, -0.9, 9], 1.6, 1.6, 0.5, 0, "#4a3a30");
  b.blob([7.4, -1, 8], 1.1, 1.2, LAMP_LIGHT, 0.05, true);
  cheese(b, [0.2, -0.6, lintel + 0.7], 2.4);
}

/** Le tour du tuyau */
const TURN = 16;

/** Un tuyau de chantier couché, à demi enfoui : ses colliers, ses cales, son bouchon */
function pipe(work: Work) {
  const { b, nook, colors, mouth } = work;
  const { half, long, tall } = nook;
  const rusty = nook.biome !== "city";
  const mid = tall - half;
  /** Un cercle, coupé au ras du sol */
  const ring = (r: number, y: number): Vec[] =>
    Array.from({ length: TURN + 1 }, (_, k) => {
      const a = ((k / TURN) * 1.5 - 0.25) * Math.PI;
      return [r * Math.cos(a), y, mid + r * Math.sin(a)];
    });
  const sheet = (k: number) => (i: number, h: 0 | 1) =>
    pick(i > 4 && i < 11 ? colors.top : colors.side, i * 2 + k + h);
  // Trois tronçons, un collier à chaque joint
  const joints = [0, 17, 35, long];
  const body = half - 0.9;
  for (let k = 0; k < 3; k++) {
    band(b, ring(body, joints[k]), ring(body, joints[k + 1]), sheet(k * 3));
  }
  const collar = (y0: number, y1: number, r: number, color: string) => {
    band(b, ring(body, y0), ring(r, y0), () => shade(color, 0.86));
    band(b, ring(r, y0), ring(r, y1), (i) => shade(color, i % 2 ? 1 : 0.95));
    band(b, ring(r, y1), ring(body, y1), () => shade(color, 0.86));
  };
  const metal = rusty ? colors.frame : colors.top[1];
  collar(joints[1] - 1.4, joints[1] + 1.4, half - 0.1, metal);
  collar(joints[2] - 1.4, joints[2] + 1.4, half - 0.1, metal);
  collar(long - 2.6, long, half, metal);
  // La bouche : un gros collier, sa tranche, puis l'intérieur qui se resserre
  const lip = half + 0.5;
  band(b, ring(lip, -1), ring(lip, 3.4), (i) =>
    rusty || i % 4 < 2 ? colors.frame : "#f6efe0"
  );
  band(b, ring(lip, 3.4), ring(body, 3.4), () => shade(colors.frame, 0.8));
  band(b, ring(lip, -1), ring(7, -1), (i, h) =>
    rusty || i % 4 > 1 ? pick(colors.top, i + h) : colors.frame
  );
  // (le rond de l'ouverture jusqu'à la boue, puis la galerie, point pour point)
  const mud = Math.asin((0.6 - mid) / 7);
  const throat = Array.from({ length: ARCH + 1 }, (_, i): Vec => {
    const a = mud + (i / ARCH) * (Math.PI - 2 * mud);
    return [7 * Math.cos(a), -1, mid + 7 * Math.sin(a)];
  });
  band(b, throat, mouth, (i) => shade(colors.inner, i % 2 ? 0.62 : 0.56));
  // Son fond de boue séchée, d'un bord à l'autre
  quad(b, [throat[0], mouth[0], mouth[ARCH], throat[ARCH]], colors.floor);
  // Des boulons sur la tranche
  if (rusty) {
    for (let k = 0; k < 7; k++) {
      const a = (k / 6) * Math.PI;
      b.box(
        [7.9 * Math.cos(a), -1.2, mid + 7.9 * Math.sin(a) - 0.5],
        1,
        0.8,
        1,
        0,
        "#e3c08a"
      );
    }
  }
  // Son bouchon et sa vanne
  const end = ring(half, long);
  for (let i = 0; i < TURN; i++) {
    b.tri([0, long, mid], end[i], end[i + 1], pick(colors.side, i));
  }
  b.prism([0, long, mid], [0, long + 1.3, mid], 3.6, 3.6, 8, "#d8412f");
  // Les cales de bois et le gravier qui l'empêchent de rouler
  for (const side of [1, -1]) {
    for (const y of [8, 26, 45]) {
      b.box(
        [side * (half - 0.2), y, -1],
        3,
        3.4,
        3.6,
        0.12 * side,
        y === 26 ? "#c08a4c" : "#ad783d"
      );
    }
    for (const [y, size] of [
      [2.6, 2.3],
      [16, 1.9],
      [35, 2.2],
      [51, 2],
    ]) {
      b.blob(
        [side * (half - 0.3), y, 0.2],
        size,
        size * 0.8,
        pick(colors.stone, y)
      );
    }
  }
}

/** La galerie : chaude, plus sombre en s'éloignant du jour, claire autour du trésor */
function gallery(work: Work, hollow: (v: number) => Vec[]) {
  const { b, nook, colors } = work;
  const end = nook.path.at(-1)!.v;
  const stops = [
    ...new Set([
      ...nook.path.map((one) => one.v),
      ...Array.from({ length: Math.floor(end / 7) }, (_, k) => (k + 1) * 7),
    ]),
  ].sort((p, q) => p - q);
  // (peinte déjà éclairée, `bright` : la même lumière chaude de jour comme de nuit)
  const lit = (color: string, v: number, k: number) => {
    const deep = shade(color, k * Math.max(0.42, 0.66 - v / 90));
    if (!nook.treasure) {
      // (un tuyau : ses veilleuses)
      const lamp = Math.max(0, Math.cos((v / 7) * Math.PI));
      return mix(deep, shade(EMBER, k), 0.12 + 0.25 * lamp);
    }
    const near = Math.exp(-(((v - nook.treasure.v - 2) / 13) ** 2));
    return mix(deep, shade(EMBER, k * 0.85), 0.6 * near);
  };
  const glowing = (p: readonly [Vec, Vec, Vec, Vec], color: string) => {
    b.tri(p[0], p[1], p[2], color, false, true);
    b.tri(p[0], p[2], p[3], color, false, true);
  };
  // (la voûte plus sombre que les murs)
  const vault = (i: number) =>
    1 - 0.32 * Math.sin(((i + 0.5) / ARCH) * Math.PI);
  for (let k = 1; k < stops.length; k++) {
    const near = hollow(stops[k - 1]);
    const far = hollow(stops[k]);
    const v = (stops[k - 1] + stops[k]) / 2;
    for (let i = 0; i < ARCH; i++) {
      glowing(
        [near[i], near[i + 1], far[i + 1], far[i]],
        lit(colors.inner, v, vault(i) + 0.05 * jitter(k, i, 9))
      );
    }
    glowing(
      [near[0], far[0], far[ARCH], near[ARCH]],
      lit(colors.floor, v, 1.1)
    );
  }
  const last = hollow(end);
  for (let i = 0; i < ARCH; i++) {
    b.tri(
      [-nook.path.at(-1)!.u, end, last[0][2]],
      last[i],
      last[i + 1],
      lit(colors.inner, end, 0.86 + 0.04 * jitter(i, 1, 9)),
      false,
      true
    );
  }
  if (!nook.treasure) {
    for (const v of [14, 28, 42]) {
      const z = FLOOR_UP + sectionAt(nook, v).height;
      b.box([0, v, z - 0.35], 1.3, 0.8, 0.4, 0, colors.frame);
      b.blob([0, v, z - 0.4], 0.4, 0.3, LAMP_LIGHT, 0.05, true);
    }
    return;
  }
  // La lanterne au mur du fond, deux bougies de part et d'autre du coffre
  const { u, v } = nook.treasure;
  const foot = nookFloor(nook, u, v) - nook.base + FLOOR_UP;
  b.box([-u, end - 0.9, foot + 5.4], 2, 1.4, 0.4, 0, "#5a3a22");
  b.box([-u, end - 0.9, foot + 3.4], 1.5, 1.1, 2, 0, LAMP_LIGHT);
  b.blob([-u, end - 1.2, foot + 4.4], 1.1, 1.2, LAMP_LIGHT, 0.05, true);
  for (const side of [1, -1]) {
    const x = -u + side * 6.5;
    b.prism([x, v, foot - 0.2], [x, v, foot + 1.2], 0.45, 0.38, 5, "#fbeecb");
    b.blob([x, v, foot + 1.75], 0.35, 0.6, LAMP_LIGHT, 0.05, true);
  }
}

/** Le seuil de terre battue : du sol de l'île au sien, ses bords irréguliers */
function doorstep({ b, nook, colors, ground, mouth }: Work) {
  const [left, right] = [mouth[0], mouth[ARCH]];
  const edge = [
    [1.25, 0],
    [1.6, -3.4],
    [0.9, -7],
    [-0.1, -8.4],
    [-1, -6.4],
    [-1.55, -3],
    [-1.25, 0],
  ].map(([k, y]): Vec => {
    const x = k * nook.path[0].half;
    return [x, y, ground(x, y) + 0.4];
  });
  const middle: Vec = [0, -2.4, ground(0, -2.4) + 0.9];
  const around = [left, ...edge, right];
  for (let i = 0; i < around.length - 1; i++) {
    b.tri(
      middle,
      around[i],
      around[i + 1],
      shade(colors.floor, 1 + 0.06 * jitter(i, 2, 6))
    );
  }
  b.tri(middle, right, left, colors.floor);
}

function flag({ b, nook, colors }: Work) {
  const mound = nook.path[0].v === 0 && nook.half > 20;
  const x = mound ? 9.5 : nook.half - 3.5;
  const y = mound ? 7 : 5;
  const { tall } = nook;
  b.prism([x, y, tall - 6], [x + 0.5, y, tall + 19], 0.7, 0.5, 5, "#8a5529");
  b.tri(
    [x + 0.4, y, tall + 18.6],
    [x + 0.3, y, tall + 10.6],
    [x - 11, y - 0.6, tall + 14],
    colors.flag,
    true
  );
}

function draw(b: LowPolyBuilder, nook: Nook) {
  const colors = {
    ...PALETTES[nook.look],
    ...(nook.look === "tuyau" && nook.biome !== "city" ? RUST : {}),
  };
  const ground = (x: number, y: number) => nookFloor(nook, -x, y) - nook.base;
  const hollow = (v: number): Vec[] => {
    const { u, half, height } = sectionAt(nook, v);
    return arch(half, height, 0.6).map(([x, z]) => [
      x - u,
      v,
      z + ground(-u, v) + FLOOR_UP,
    ]);
  };
  const work: Work = { b, nook, colors, ground, mouth: hollow(0) };
  switch (nook.look) {
    case "bois": {
      hay(work);
      break;
    }
    case "brique": {
      brick(work);
      break;
    }
    case "tuyau": {
      pipe(work);
      break;
    }
    default: {
      burrow(work);
    }
  }
  gallery(work, hollow);
  doorstep(work);
  flag(work);
}

export const nookModel = (nook: Nook): BufferGeometry =>
  lowPoly((b) => draw(b, nook), nook.id.length);

/**
 * Un coffre éclairé par ses bougies : ses couleurs luisent (hub-light.ts GLOW), il se
 * voit de loin même sous l'ombre d'un bâtiment (repère du coffre : sa serrure en −x)
 */
export function candleLit(geometry: BufferGeometry): BufferGeometry {
  const colors = geometry.getAttribute("color");
  const at = geometry.getAttribute("position");
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < colors.count; i += 3) {
    if (colors.getX(i) > 1.5) {
      continue;
    }
    a.fromBufferAttribute(at, i);
    b.fromBufferAttribute(at, i + 1).sub(a);
    c.fromBufferAttribute(at, i + 2).sub(a);
    const { x, z } = b.cross(c).normalize();
    const k = 0.62 + 0.22 * Math.abs(x) + 0.3 * Math.abs(z);
    for (let v = i; v < i + 3; v++) {
      colors.setXYZ(
        v,
        Math.min(1, colors.getX(v) * k) + GLOW,
        colors.getY(v) * k,
        colors.getZ(v) * k
      );
    }
  }
  return geometry;
}
