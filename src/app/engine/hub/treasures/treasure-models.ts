import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import type { CarnetRegionId } from "../carnet/carnet-catalog";
import { lathe } from "../canopy/canopy-models";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";

/**
 * Les treize objets légendaires (treasures.ts), modelés : une quinzaine de px de haut, posés
 * sur z = 0, leur face vers -y (le sud de la scène). Les mêmes là-bas et au musée.
 */

const { cos, sin, PI } = Math;
const TAU = PI * 2;
const GOLD = ["#f2bb35", "#ffd257", "#dfa325"];
const DEEP_GOLD = "#b97f1c";
const IVORY = ["#fff4d8", "#f1e2bb"];

/** Une bague d'or autour de l'axe de deux points */
const band = (b: LowPolyBuilder, p: Vec, q: Vec, r: number, sides = 8) =>
  b.prism(p, q, r, r, sides, GOLD[0], GOLD[1], true);

/** Un disque épais debout, face à -y */
const disc = (
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  r: number,
  thick: number,
  sides: number,
  color: string,
  face = color
) =>
  b.prism(
    [x, y + thick / 2, z],
    [x, y - thick / 2, z],
    r,
    r,
    sides,
    color,
    face,
    true
  );

/** La cassette d'une fête qui n'a jamais fini : son arc-en-ciel, ses deux bobines */
function cassette(b: LowPolyBuilder) {
  b.box([0, 0, 1], 18, 3.6, 12, 0, GOLD[0], true);
  b.box([0, 0, 1.8], 16.6, 4.2, 10.4, 0, "#2b2440", true);
  const RAINBOW = ["#ff4f6d", "#ff9a3d", "#ffe04a", "#4fd67a", "#3fb4ff"];
  for (const [k, color] of RAINBOW.entries()) {
    b.box([0, -2.2, 10.6 - k * 0.95], 15, 0.5, 0.95, 0, color);
  }
  b.box([0, -2.2, 4.2], 11, 0.6, 3.6, 0, "#fff4d8");
  for (const x of [-3.1, 3.1]) {
    disc(b, [x, -2.6, 6], 1.7, 0.6, 9, "#3a3155", "#3a3155");
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + (x > 0 ? 0.5 : 0);
      b.tri(
        [x, -3, 6],
        [x + cos(a) * 1.5, -3, 6 + sin(a) * 1.5],
        [x + cos(a + 0.6) * 1.5, -3, 6 + sin(a + 0.6) * 1.5],
        "#ffffff",
        true
      );
    }
  }
  b.box([0, -2.3, 1.8], 8, 0.7, 1.6, 0, GOLD[1]);
  // (deux notes échappées de la bande)
  for (const [x, z, color] of [
    [-10.6, 13, "#ff4f6d"],
    [11, 14.4, "#3fb4ff"],
  ] as const) {
    b.blob([x, 0, z], 1.2, 1, color, 0.05, true);
    b.box([x + 0.9, 0, z], 0.5, 0.5, 4, 0, color);
    b.box([x + 1.8, 0, z + 3], 2.2, 0.5, 1, 0, color);
  }
}

/** Neuf épis d'or liés d'un ruban rouge */
function sheaf(b: LowPolyBuilder) {
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + 0.2;
    const lean = k % 2 ? 1 : 0.62;
    const at = (t: number): Vec => {
      const r = 1.2 + (t < 0.4 ? (0.4 - t) * 5 : (t - 0.4) * 9 * lean);
      return [cos(a) * r, sin(a) * r, t * 13];
    };
    b.prism(at(0), at(0.4), 0.55, 0.5, 4, pick(["#d9a93c", "#c99730"], k));
    b.prism(at(0.4), at(0.95), 0.5, 0.35, 4, "#e2b548");
    // (son épi : trois rangs de grains qui penchent)
    const tip = at(1);
    for (let n = 0; n < 4; n++) {
      const t = n / 4;
      b.blob(
        [tip[0] * (1 + t * 0.32), tip[1] * (1 + t * 0.32), 12.4 + n * 1.35],
        1.25 - t * 0.55,
        1.15,
        pick(["#ffd257", "#f5b932", "#ffe07d"], k + n),
        0.1
      );
    }
  }
  b.prism([0, 0, 4.2], [0, 0, 6.2], 2.3, 2.3, 9, "#d9453d", "#b5332d");
  for (const s of [-1, 1]) {
    b.tri(
      [0, -2.4, 5.4],
      [s * 4.6, -3.2, 7],
      [s * 4.2, -3.2, 3.9],
      "#ef5a50",
      true
    );
    b.tri(
      [0, -2.4, 5],
      [s * 2.6, -3.4, 0.8],
      [s * 1, -3, 0.6],
      "#c73d36",
      true
    );
  }
}

/** Un éventail grand ouvert, ses pétales peints, son pivot d'or */
function fan(b: LowPolyBuilder) {
  const BLADES = 11;
  const PAPER = ["#ffd3e2", "#ffb6d0", "#ffc6da"];
  const spot = (k: number, r: number, out = 0): Vec => {
    const a = PI * (0.06 + 0.88 * (k / BLADES));
    return [cos(a) * r, (k % 2 ? -0.7 : 0.5) + out, 2.4 + sin(a) * r];
  };
  for (let k = 0; k < BLADES; k++) {
    quad(
      b,
      [spot(k, 5), spot(k + 1, 5), spot(k + 1, 13), spot(k, 13)],
      pick(PAPER, k)
    );
    quad(
      b,
      [spot(k, 13), spot(k + 1, 13), spot(k + 1, 14.4), spot(k, 14.4)],
      GOLD[k % 2]
    );
    quad(
      b,
      [
        spot(k, 9.6, -0.1),
        spot(k + 1, 9.6, -0.1),
        spot(k + 1, 10.8, -0.1),
        spot(k, 10.8, -0.1),
      ],
      "#e8588e"
    );
  }
  for (let k = 0; k <= BLADES; k += 1) {
    b.prism(
      [0, 0, 2.4],
      spot(k, k % BLADES ? 6 : 14.6),
      0.42,
      0.36,
      4,
      "#7a3148"
    );
  }
  disc(b, [0, 0, 2.4], 1.5, 2.4, 8, GOLD[0], GOLD[1]);
  // (cinq fleurs de cerisier peintes)
  for (const [x, z, s] of [
    [-5.6, 8, 1.5],
    [0.6, 12.2, 1.9],
    [6.4, 8.4, 1.5],
  ]) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      b.tri(
        [x, -1.3, z],
        [x + cos(a - 0.5) * s, -1.35, z + sin(a - 0.5) * s],
        [x + cos(a + 0.5) * s, -1.35, z + sin(a + 0.5) * s],
        "#ffffff",
        true
      );
    }
    b.blob([x, -1.5, z], 0.45, 0.45, GOLD[1], 0.05, true);
  }
  for (const s of [-1, 1]) {
    b.prism([s * 0.7, -1.4, 1.6], [s * 1.3, -1.6, -0], 0.4, 0.7, 4, "#d9453d");
  }
}

/** Une flûte de jade à cinq tuyaux, cerclée d'or, son pompon rouge */
function flute(b: LowPolyBuilder) {
  const JADE = ["#4fbf8a", "#3fae7a", "#66cf9d"];
  for (let k = 0; k < 6; k++) {
    const x = (k - 2.5) * 2.7;
    const tall = 14.5 - k * 1.7;
    const foot = 15.6 - tall;
    b.prism(
      [x, 0, foot],
      [x, 0, 15.6],
      1.35,
      1.35,
      7,
      pick(JADE, k),
      "#1f5a41",
      true
    );
    // (les nœuds du bambou)
    for (let z = foot + 2.8; z < 14; z += 3.6) {
      b.prism([x, 0, z], [x, 0, z + 0.5], 1.5, 1.5, 7, "#8fe0b8");
    }
  }
  b.box([-0, 0, 11.6], 17, 3.4, 1.5, 0, GOLD[0], true);
  b.box([-1.4, 0, 7.4], 13.6, 3.2, 1.1, 0, GOLD[2], true);
  b.prism([8, 0, 11.6], [8.4, 0, 6.6], 0.25, 0.25, 4, "#d9453d");
  b.blob([8.4, 0, 6], 1, 1, GOLD[1], 0.05);
  b.prism([8.4, 0, 5.6], [8.4, 0, 1.4], 0.7, 1.3, 6, "#d9453d");
}

/** Un cor d'ivoire dressé sur son pied, ses bagues, son pavillon givré */
function horn(b: LowPolyBuilder) {
  const at = (t: number): Vec => {
    const a = PI * (1.12 - t * 1.28);
    return [cos(a) * 8.2 + 0.4, 0, 9.4 - sin(a) * 7 + t * 3.4];
  };
  const wide = (t: number) => 0.7 + 3.3 * t ** 1.5;
  const N = 9;
  for (let k = 0; k < N; k++) {
    const [t, u] = [k / N, (k + 1) / N];
    b.prism(at(t), at(u), wide(t), wide(u), 8, pick(IVORY, k), IVORY[1]);
  }
  for (const t of [0.02, 0.36, 0.7]) {
    band(b, at(t), at(t + 0.07), wide(t + 0.05) + 0.4);
  }
  const [m, q] = [at(0.97), at(1.04)];
  b.prism(m, q, wide(1) + 0.4, wide(1) + 0.9, 8, "#9fdcf2", "#c3ecf9", true);
  b.prism(at(1), at(1.045), 3.4, 3.4, 8, "#38261b", "#38261b");
  // (deux arceaux d'or le tiennent)
  for (const x of [-4, 4]) {
    b.prism([x, 0, 0], [x, 0, 4], 0.6, 0.6, 5, GOLD[2]);
    b.box([x, 0, 0], 3, 5, 0.8, 0, GOLD[0]);
  }
  for (let k = 0; k < 5; k++) {
    const [x, , z] = at(0.99);
    const a = PI + (k / 4) * PI;
    b.prism(
      [x + cos(a) * 3.8, sin(a) * 1, z + 1],
      [x + cos(a) * 3.9, sin(a) * 1.2, z - 2.4 - (k % 2)],
      0.6,
      0.05,
      4,
      "#e6f6fd"
    );
  }
}

/** Un œuf de glace où passe une aurore, dans son nid d'aiguilles */
function egg(b: LowPolyBuilder) {
  const rows = [
    [0.4, 1.2],
    [3.4, 2.4],
    [5, 4.8],
    [5.4, 7.4],
    [4.8, 10.2],
    [3.4, 12.8],
    [1.7, 14.6],
    [0.1, 15.3],
  ] as const;
  const SKY = [
    "#1f3a78",
    "#28508f",
    "#2f7fb0",
    "#3fe0b4",
    "#7cf5a8",
    "#b98cff",
    "#e3c9ff",
  ];
  lathe(
    b,
    rows,
    10,
    (row, k) =>
      SKY[Math.min(6, Math.max(0, row + (jitter(k, 1, 3) > 0.25 ? 1 : 0)))],
    (a) => 1 + 0.03 * sin(a * 3)
  );
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + 0.3;
    b.blob(
      [cos(a) * 5.1, sin(a) * 5.1, 6.4 + (k % 3) * 1.6],
      0.42,
      0.42,
      "#ffffff",
      0.05,
      true
    );
  }
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * TAU;
    b.prism(
      [cos(a) * 3.4, sin(a) * 3.4, 0],
      [cos(a) * (6.6 + (k % 2)), sin(a) * (6.6 + (k % 2)), 3 + (k % 3)],
      1.5,
      0.1,
      4,
      pick(["#c3ecf9", "#9fdcf2", "#e6f6fd"], k)
    );
  }
}

/** Une couronne dont les pointes sont des sommets, leur neige au bout */
function crown(b: LowPolyBuilder) {
  const at = (k: number, r: number, z: number): Vec => {
    const a = (k / 16) * TAU;
    return [cos(a) * r, sin(a) * r, z];
  };
  for (let k = 0; k < 16; k++) {
    quad(
      b,
      [
        at(k, 7.2, 0.6),
        at(k + 1, 7.2, 0.6),
        at(k + 1, 7.6, 4.4),
        at(k, 7.6, 4.4),
      ],
      pick(GOLD, k)
    );
    quad(
      b,
      [
        at(k + 1, 6.6, 0.6),
        at(k, 6.6, 0.6),
        at(k, 6.9, 4.4),
        at(k + 1, 6.9, 4.4),
      ],
      DEEP_GOLD
    );
    quad(
      b,
      [at(k, 7.9, 0), at(k + 1, 7.9, 0), at(k + 1, 7.9, 1.4), at(k, 7.9, 1.4)],
      GOLD[1]
    );
    quad(
      b,
      [
        at(k, 7.9, 1.4),
        at(k + 1, 7.9, 1.4),
        at(k + 1, 6.6, 1.4),
        at(k, 6.6, 1.4),
      ],
      GOLD[2]
    );
  }
  for (let k = 0; k < 8; k++) {
    const i = k * 2;
    const tall = k % 2 ? 9.6 : 13.6;
    const mid = (r: number, z: number) => at(i + 1, r, z);
    const cut = 0.62;
    const [p, q, tip] = [at(i, 7.6, 4.4), at(i + 2, 7.6, 4.4), mid(8.4, tall)];
    const on = (s: Vec): Vec => [
      s[0] + (tip[0] - s[0]) * cut,
      s[1] + (tip[1] - s[1]) * cut,
      s[2] + (tip[2] - s[2]) * cut,
    ];
    const ridge = mid(9, 4.4);
    for (const [s, color, snow] of [
      [p, GOLD[0], "#ffffff"],
      [q, GOLD[2], "#dcecf7"],
    ] as const) {
      quad(b, [s, ridge, on(ridge), on(s)], color);
      b.tri(on(s), on(ridge), tip, snow, true);
    }
    quad(b, [q, p, on(p), on(q)], DEEP_GOLD);
    b.tri(on(q), on(p), tip, "#eef6fb", true);
    b.blob(
      mid(8.5, 3),
      0.9,
      0.9,
      k % 2 ? "#3fb4ff" : "#e6f6fd",
      0.05,
      k % 2 === 1
    );
  }
}

/** Une pierre qui bat, tenue par quatre griffes de basalte */
function heart(b: LowPolyBuilder) {
  // (un cœur à facettes : son contour, son ventre des deux côtés)
  const N = 14;
  const rim = Array.from({ length: N }, (_, k): Vec => {
    const t = (k / N) * TAU;
    return [
      0.42 * 16 * sin(t) ** 3,
      0,
      9.4 + 0.42 * (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)),
    ];
  });
  const HOT = ["#ff5a1f", "#ff7a2a", "#e83a1a", "#ff9a3d"];
  for (const side of [-1, 1]) {
    const inner = rim.map((p): Vec => [
      p[0] * 0.55,
      side * 3,
      9.6 + (p[2] - 9.6) * 0.55,
    ]);
    const belly: Vec = [0, side * 3.6, 9.8];
    for (let k = 0; k < N; k++) {
      const n = (k + 1) % N;
      b.tri(rim[k], rim[n], inner[n], pick(HOT, k), true, k % 4 === 0);
      b.tri(rim[k], inner[n], inner[k], pick(HOT, k + 1), true);
      b.tri(
        inner[k],
        inner[n],
        belly,
        pick(["#ffc04a", "#ffa53a"], k),
        true,
        true
      );
    }
  }
  for (let k = 0; k < 4; k++) {
    const a = PI / 4 + (k / 4) * TAU;
    const p = (r: number, z: number): Vec => [cos(a) * r, sin(a) * r * 0.8, z];
    b.prism(p(3, 0), p(6.6, 4.6), 1.7, 1.2, 5, "#37333a");
    b.prism(p(6.6, 4.6), p(4.8, 9), 1.2, 0.1, 5, "#4a454e");
  }
  b.prism([0, 0, 0], [0, 0, 1.8], 5, 4, 6, "#2d2a31", "#57262a");
}

/** Des orgues de basalte aux bouches d'or, leur petit clavier */
function organ(b: LowPolyBuilder) {
  const ROCK = ["#4b4a57", "#575665", "#403f4b"];
  const PIPES = [9, 11.4, 14, 16.6, 14, 11.4, 9];
  for (const [k, tall] of PIPES.entries()) {
    const a = PI * (0.14 + 0.72 * (k / 6));
    const [x, y] = [-cos(a) * 7.4, sin(a) * 5.4 - 2.6];
    b.prism([x, y, 0], [x, y, tall], 1.75, 1.75, 6, pick(ROCK, k), "#201f27");
    band(b, [x, y, tall - 1.5], [x, y, tall - 0.4], 2, 6);
    b.prism(
      [x, y, tall - 0.6],
      [x, y, tall + 0.1],
      1.75,
      1.75,
      6,
      "#1b1a21",
      "#7fe6ff"
    );
    b.tri(
      [x - 0.9, y - 1.9, 3],
      [x + 0.9, y - 1.9, 3],
      [x, y - 1.9, 5.4],
      GOLD[1],
      true
    );
  }
  b.box([0, -3.4, 0], 11, 4, 3.4, 0, "#5d3b2b");
  b.box([0, -4.4, 3.4], 10, 2.2, 0.6, 0, "#fffaf0");
  for (let k = 0; k < 6; k++) {
    b.box([-4 + k * 1.6, -4, 4], 0.7, 1.4, 0.4, 0, "#25222c");
  }
  // (une vague en frise, un petit coquillage au milieu)
  for (let k = 0; k < 5; k++) {
    const x = -4.4 + k * 2.2;
    b.tri(
      [x - 1.1, -5.5, 0.6],
      [x + 1.1, -5.5, 0.6],
      [x + 0.6, -5.5, 2.4],
      "#4fc4d6",
      true
    );
  }
}

/** Deux ampoules de verre, le sable qui monte, quatre rubans de vent */
function hourglass(b: LowPolyBuilder) {
  for (const z of [0, 14.6]) {
    b.prism([0, 0, z], [0, 0, z + 1.4], 5.6, 5.6, 8, GOLD[0], GOLD[1], true);
  }
  for (let k = 0; k < 4; k++) {
    const a = PI / 4 + (k / 4) * TAU;
    b.prism(
      [cos(a) * 4.7, sin(a) * 4.7, 1.2],
      [cos(a) * 4.7, sin(a) * 4.7, 14.8],
      0.55,
      0.55,
      5,
      DEEP_GOLD
    );
  }
  // (le verre du haut clair, le sable à l'envers : il monte)
  lathe(
    b,
    [
      [0.6, 8],
      [2.6, 9.6],
      [3.7, 11.8],
      [3.6, 14.4],
    ],
    8,
    (row, k) =>
      row === 2
        ? pick(["#f0a95a", "#e8994a"], k)
        : pick(["#ffc87d", "#f7b768"], k)
  );
  lathe(
    b,
    [
      [3.6, 1.6],
      [3.7, 4.2],
      [2.6, 6.4],
      [0.6, 8],
    ],
    8,
    (row, k) =>
      row === 0
        ? pick(["#e8994a", "#f0a95a"], k)
        : pick(["#d9f3f7", "#c4e8ef"], k)
  );
  const wind = (from: number, z: number, color: string) => {
    for (let k = 0; k < 6; k++) {
      const p = (n: number, up: number): Vec => {
        const a = from + n * 0.36;
        const r = 7 + n * 0.16;
        return [cos(a) * r, sin(a) * r, z + n * 0.55 + up];
      };
      const w = (n: number) => 1.1 * sin(((n + 0.4) / 6.8) * PI);
      quad(
        b,
        [p(k, -w(k)), p(k + 1, -w(k + 1)), p(k + 1, w(k + 1)), p(k, w(k))],
        color
      );
    }
  };
  wind(0.2, 4, "#ffffff");
  wind(2.4, 7.4, "#e8f7fb");
  wind(4.4, 3.2, "#d4eef5");
}

/** Un scarabée qui porte le soleil */
function scarab(b: LowPolyBuilder) {
  const BLUE = ["#1f7f9c", "#2a94b0", "#186a84"];
  // (penché, face au visiteur)
  const from = b.vertexCount;
  const ROWS = 4;
  const SIDES = 9;
  const shell = (i: number, k: number): Vec => {
    const t = (i / ROWS) * (PI / 2);
    const a = (k / SIDES) * TAU;
    return [cos(a) * cos(t) * 5.4, sin(a) * cos(t) * 6.6, 1 + sin(t) * 4];
  };
  for (let i = 0; i < ROWS; i++) {
    for (let k = 0; k < SIDES; k++) {
      quad(
        b,
        [shell(i, k), shell(i, k + 1), shell(i + 1, k + 1), shell(i + 1, k)],
        pick(BLUE, i + k)
      );
    }
  }
  b.box([0, 1.4, 4.2], 0.6, 9, 1.1, 0, GOLD[1]);
  b.box([0, -3.2, 3.2], 9, 0.9, 1.6, 0, GOLD[0]);
  b.blob([0, -7.4, 2.4], 2.6, 1.9, GOLD[0], 0.06);
  for (const s of [-1, 1]) {
    b.blob([s * 1.8, -8.8, 3], 0.7, 0.7, "#24121a", 0.05);
    for (const [y, out] of [
      [-4, 4],
      [0.4, 4.6],
      [4.4, 3.6],
    ]) {
      b.prism(
        [s * 4.4, y, 1.4],
        [s * (5 + out * 0.6), y - 1.4, 2.8],
        0.7,
        0.55,
        4,
        GOLD[2]
      );
      b.prism(
        [s * (5 + out * 0.6), y - 1.4, 2.8],
        [s * (5 + out), y - 0.6, 0],
        0.55,
        0.2,
        4,
        GOLD[2]
      );
    }
    b.prism([s * 2.4, -8, 3], [s * 3.8, -10, 8.2], 0.7, 0.4, 5, GOLD[0]);
  }
  b.lift(from, 0.2);
  // (le soleil entre ses pattes de devant)
  disc(b, [0, -9.8, 11.4], 4.2, 1.6, 12, "#ff9a2e", "#ffd257");
  b.prism([0, -10.6, 11.4], [0, -11, 11.4], 3, 2.6, 12, "#ffe79a", "#fff3c4");
  b.blob([0, -10.9, 11.4], 1.7, 1.7, "#fff3c4", 0.05, true);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    b.tri(
      [cos(a - 0.2) * 4.3, -9.8, 11.4 + sin(a - 0.2) * 4.3],
      [cos(a + 0.2) * 4.3, -9.8, 11.4 + sin(a + 0.2) * 4.3],
      [cos(a) * 6.4, -9.8, 11.4 + sin(a) * 6.4],
      GOLD[1],
      true
    );
  }
}

/** Un bocal à couvercle de cuivre, ses lucioles, sa poignée */
function jar(b: LowPolyBuilder) {
  const GLASS = ["#2f6b5a", "#377868", "#2a6153"];
  lathe(
    b,
    [
      [3.6, 0.4],
      [5, 1.4],
      [5.3, 5],
      [4.9, 9],
      [3.2, 11],
      [3.2, 12],
    ],
    10,
    (row, k) =>
      k % 5 === 1 && row > 0 && row < 4 ? "#a6e8c8" : pick(GLASS, row + k)
  );
  b.prism([0, 0, 11.6], [0, 0, 13.6], 3.8, 3.6, 10, "#c97a45", "#e0955c", true);
  b.prism([0, 0, 13.6], [0, 0, 14.6], 1.2, 0.9, 6, "#8c4f2a");
  for (let k = 0; k < 8; k++) {
    const p = (n: number): Vec => {
      const a = PI * (n / 8);
      return [cos(a) * 5.2, 0, 11.4 + sin(a) * 6];
    };
    b.prism(p(k), p(k + 1), 0.35, 0.35, 4, "#8c4f2a");
  }
  for (let k = 0; k < 9; k++) {
    const a = k * 2.39;
    const z = 2.4 + k * 0.85;
    const r = z > 8.4 ? 4.8 : 5.2;
    b.blob(
      [cos(a) * r, sin(a) * r, z],
      0.75,
      0.75,
      k % 3 ? "#e6ff8a" : "#fff7b0",
      0.05,
      true
    );
  }
  // (une feuille de nénuphar sous lui)
  for (let k = 0; k < 11; k++) {
    const a = 0.3 + (k / 12) * TAU;
    b.tri(
      [0, 0, 0.5],
      [cos(a) * 7.6, sin(a) * 7.6, 0.3],
      [cos(a + 0.53) * 7.6, sin(a + 0.53) * 7.6, 0.3],
      pick(["#5f9a48", "#6fae55"], k),
      true
    );
  }
}

/** Une boussole de marine, debout sur son support, son aiguille vers le large */
function compass(b: LowPolyBuilder) {
  const C: Vec = [0, 0, 8.8];
  disc(b, C, 7.2, 3, 16, GOLD[0], GOLD[2]);
  disc(b, [0, -0.4, 8.8], 5.9, 3, 16, "#123a5c", "#f7f1df");
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const long = k % 2 ? 3.2 : 5.2;
    b.tri(
      [cos(a) * long, -2.05, 8.8 + sin(a) * long],
      [cos(a + 0.4) * 1.2, -2.05, 8.8 + sin(a + 0.4) * 1.2],
      [0, -2.05, 8.8],
      k % 2 ? "#3f8fb8" : "#123a5c",
      true
    );
  }
  const [dx, dz] = [cos(0.9), sin(0.9)];
  for (const [s, color] of [
    [1, "#e2402f"],
    [-1, "#dfe7ec"],
  ] as const) {
    b.tri(
      [s * dx * 5.4, -2.6, 8.8 + s * dz * 5.4],
      [-dz * 1.1, -2.6, 8.8 + dx * 1.1],
      [dz * 1.1, -2.6, 8.8 - dx * 1.1],
      color,
      true
    );
  }
  b.blob([0, -2.7, 8.8], 0.8, 0.8, GOLD[1], 0.05);
  // (son anneau, son pied : une vague de bois)
  b.prism([0, 0, 15.6], [0, 0, 17], 1, 1, 6, GOLD[2], GOLD[1]);
  for (let k = 0; k < 8; k++) {
    const p = (n: number): Vec => [
      cos((n / 8) * TAU) * 1.5,
      0,
      18.2 + sin((n / 8) * TAU) * 1.5,
    ];
    b.prism(p(k), p(k + 1), 0.4, 0.4, 4, GOLD[0]);
  }
  b.box([0, 0, 0], 13, 6, 1.4, 0, "#6d4630");
  for (const s of [-1, 1]) {
    b.prism([s * 5.4, 0, 1], [s * 4.8, 0, 4.6], 1.3, 0.9, 5, "#835638");
  }
}

const DRAWN: Readonly<Record<CarnetRegionId, (b: LowPolyBuilder) => void>> = {
  ville: cassette,
  campagne: sheaf,
  sakura: fan,
  bambou: flute,
  nord: horn,
  toundra: egg,
  montagne: crown,
  volcan: heart,
  basalte: organ,
  gres: hourglass,
  desert: scarab,
  sud: jar,
  cote: compass,
};

export const treasureModel = (id: CarnetRegionId): BufferGeometry =>
  lowPoly(DRAWN[id], 41);
