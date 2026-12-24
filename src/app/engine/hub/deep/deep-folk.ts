import { DeepBuilder, P3, Rgb, blend, rgb, shade } from "./deep-builder";
import type { DeepModel } from "./deep-models";

/**
 * Les habitants du grand fond, tournés vers +x, debout sur z = 0 (px : un kart fait 9) :
 * un poulpe cuisinier, un hippocampe garde, une tortue ancienne, un crabe mécano, un
 * poisson-lanterne. Leurs bras balancent avec l'eau (le vertex shader).
 */

const WHITE = rgb("#fbf6ea");
const BLACK = rgb("#20242f");

/** Deux yeux ronds et leurs pupilles, écartés de `gap` */
function eyes(b: DeepBuilder, x: number, z: number, gap: number, r: number) {
  for (const side of [-1, 1]) {
    b.ball(x, side * gap, z, r * 0.7, r, r, 8, WHITE, 5);
    b.ball(
      x + r * 0.55,
      side * gap * 0.94,
      z,
      r * 0.3,
      r * 0.5,
      r * 0.58,
      6,
      BLACK,
      4
    );
  }
}

function octopus(b: DeepBuilder, color: Rgb, hat: boolean) {
  const pale = blend(color, WHITE, 0.45);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * 6.2832 + 0.39;
    const c = Math.cos(a);
    const s = Math.sin(a);
    b.swaying(
      (x, y) => Math.max(0, Math.hypot(x, y) - 5) * 0.012,
      () =>
        b.tube(
          [
            [c * 3, s * 3, 6],
            [c * 6.5, s * 6.5, 2.4],
            [c * 10, s * 10, 1.4],
            [c * 12.5, s * 12.5, 3.6],
          ],
          [2.3, 1.8, 1.2, 0.5],
          5,
          (part, side) => (side % 3 ? shade(color, 0.86 + part * 0.08) : pale),
          false
        )
    );
  }
  b.ball(
    -0.6,
    0,
    11,
    6.4,
    6.6,
    7.6,
    11,
    (row) => shade(color, 0.82 + row * 0.05),
    8
  );
  eyes(b, 4.6, 11.4, 2.7, 2.1);
  b.tube(
    [
      [5.4, -1.6, 7.6],
      [5.9, 0, 7],
      [5.4, 1.6, 7.6],
    ],
    [0.3, 0.45, 0.3],
    4,
    BLACK
  );
  if (hat) {
    b.at({ x: -1, y: 0, z: 17, lean: -0.12 }, () => {
      b.lathe(
        [
          [4.5, 0],
          [4.4, 3.4],
        ],
        10,
        WHITE,
        false
      );
      b.ball(
        0,
        0,
        5,
        6,
        6,
        3.6,
        10,
        (row, side) => shade(WHITE, side % 2 ? 0.93 : 1),
        6
      );
    });
    b.box(5.6, 0, 1.4, 0.5, 4, 4.4, WHITE);
  }
}

function seahorse(b: DeepBuilder, color: Rgb) {
  const belly = blend(color, WHITE, 0.5);
  const spine: P3[] = [
    [3, 0, 3],
    [1.4, 0, 1.2],
    [-1.4, 0, 2.6],
    [-2, 0, 6.5],
    [0, 0, 11],
    [1.6, 0, 16],
    [0.6, 0, 21],
    [0.8, 0, 24],
  ];
  b.tube(spine, [0.6, 0.9, 1.3, 2, 3.1, 3.4, 2.3, 2.6], 8, (k, side) =>
    side > 4 && side < 7 ? belly : shade(color, k % 2 ? 0.86 : 1.04)
  );
  b.tube(
    [
      [1, 0, 25],
      [5, 0, 24.4],
      [9, 0, 23],
    ],
    [3, 1.5, 1.1],
    7,
    color
  );
  eyes(b, 2.6, 26, 2.1, 1.5);
  // La crête, la nageoire du dos, le casque
  for (let k = 0; k < 4; k++) {
    b.tri(
      [-1.4 - k * 0.3, 0, 27 - k * 4],
      [-1.4 - k * 0.3, 0, 23.6 - k * 4],
      [-5.6, 0, 26.6 - k * 4],
      shade(color, 1.25)
    );
  }
  b.lathe([[0, 0]], 3, color, false);
  b.at({ x: 0.4, y: 0, z: 26.6, lean: 0.1 }, () => {
    b.lathe(
      [
        [3.5, 0],
        [3.2, 2],
        [0, 4.4],
      ],
      9,
      rgb("#e0b04a"),
      false
    );
    b.tri([-2, 0, 3], [2, 0, 3.6], [-1.4, 0, 9], rgb("#d9574f"));
  });
  // La lance : un os de seiche au bout d'un bambou
  b.tube(
    [
      [4, -5, 1],
      [3, -5, 34],
    ],
    [0.6, 0.5],
    5,
    rgb("#9c7a4a")
  );
  b.at({ x: 3, y: -5, z: 34 }, () =>
    b.lathe(
      [
        [0.6, 0],
        [1.9, 3],
        [0, 9],
      ],
      5,
      WHITE
    )
  );
  b.tube(
    [
      [2, -2.6, 14],
      [3.4, -4.8, 15],
    ],
    [0.8, 0.8],
    4,
    color
  );
}

function turtle(b: DeepBuilder) {
  const skin = rgb("#7fa66a");
  const shell = [rgb("#4f7a5a"), rgb("#6c9a5e"), rgb("#3f6652")];
  b.at({ x: -2, y: 0, z: 4.5 }, () => {
    b.lathe(
      [
        [11.5, 0],
        [11, 3],
        [7.4, 8],
        [0, 10.4],
      ],
      10,
      (row, side) => shell[(row * 2 + side) % 3],
      false,
      0.86
    );
    b.lathe(
      [
        [10.6, -1.6],
        [11.5, 0],
      ],
      10,
      rgb("#d9c48f"),
      true,
      0.86
    );
    // De la mousse et deux petits coraux : elle ne s'est pas levée depuis longtemps
    b.ball(-3, 2, 8.6, 3, 2.4, 2, 6, rgb("#7fbf7a"), 4);
    b.tube(
      [
        [-1, -3, 8],
        [-1, -4, 13],
      ],
      [0.8, 0.4],
      4,
      rgb("#ff8fa0")
    );
    b.tube(
      [
        [-1, -3.6, 11],
        [1.4, -4.6, 13.4],
      ],
      [0.5, 0.3],
      4,
      rgb("#ff8fa0")
    );
  });
  for (const [x, y, turn] of [
    [6, 9, 0.9],
    [6, -9, -0.9],
    [-9, 8, 2.2],
    [-9, -8, -2.2],
  ]) {
    b.at({ x, y, z: 2, turn }, () =>
      b.ball(2.4, 0, 0, 6, 2.6, 1.3, 7, shade(skin, 0.92), 4)
    );
  }
  b.tube(
    [
      [7, 0, 6],
      [12, 0, 9.4],
      [14, 0, 11],
    ],
    [2.6, 2.5, 2.4],
    7,
    skin,
    false
  );
  b.ball(15.4, 0, 12, 4.1, 3.7, 3.7, 9, skin, 6);
  eyes(b, 17.4, 13, 2, 1.3);
  // Les sourcils, la barbe d'algues, les lunettes
  for (const side of [-1, 1]) {
    b.box(18, side * 2.1, 14.7, 0.5, 1.6, 0.8, WHITE);
  }
  b.swaying(
    (_x, _y, z) => Math.max(0, 9 - z) * 0.012,
    () => {
      for (const y of [-1.6, 0, 1.6]) {
        b.tri(
          [18, y - 0.9, 9.8],
          [18, y + 0.9, 9.8],
          [18.8, y, 3.8 + Math.abs(y)],
          rgb("#e4ece0")
        );
      }
    }
  );
}

function crab(b: DeepBuilder) {
  const red = rgb("#e0603f");
  b.ball(
    0,
    0,
    6.6,
    6.4,
    9.4,
    4.6,
    11,
    (row) => shade(red, 0.76 + row * 0.07),
    6
  );
  b.lathe([[0, 0]], 3, red, false);
  for (const side of [-1, 1]) {
    for (const x of [-3.6, -0.6, 2.4]) {
      b.tube(
        [
          [x, side * 7, 5.6],
          [x * 1.4, side * 12.6, 7.2],
          [x * 1.7, side * 15, 0],
        ],
        [1, 0.9, 0.4],
        4,
        shade(red, 0.84),
        false
      );
    }
    b.tube(
      [
        [4, side * 7, 6.6],
        [8, side * 11, 8],
        [11.6, side * 9, 10],
      ],
      [1.3, 1.5, 1.6],
      5,
      red,
      false
    );
    b.at({ x: 13, y: side * 8.4, z: 12, lean: 0.5 }, () => {
      b.ball(0, 0, 0, 3.3, 2.3, 3.6, 7, shade(red, 1.1), 5);
      b.tri([-1.8, 0, 2], [0.2, 0, 2.6], [-1.4, 0, 7.6], WHITE);
      b.tri([1, 0, 2.6], [2.8, 0, 1.6], [2.4, 0, 6.8], WHITE);
    });
    b.tube(
      [
        [4.4, side * 2.4, 9.6],
        [5.4, side * 2.8, 13.6],
      ],
      [0.6, 0.6],
      4,
      red,
      false
    );
  }
  eyes(b, 5.6, 14.6, 2.8, 1.8);
  // La casquette, la clé, la salopette
  b.at({ x: 0.6, y: 0, z: 10.8 }, () => {
    b.lathe(
      [
        [4.4, 0],
        [4, 2.4],
        [0, 3.4],
      ],
      9,
      rgb("#3a6ea8"),
      false
    );
    b.box(-5, 0, 0, 2, 2.8, 0.7, rgb("#3a6ea8"));
  });
  b.box(6, 0, 3, 0.6, 4, 3.6, rgb("#3a6ea8"));
  b.tube(
    [
      [15, -8.4, 13],
      [18, -8.4, 24],
    ],
    [0.8, 0.8],
    5,
    rgb("#c4ccd4")
  );
  b.at({ x: 18.4, y: -8.4, z: 25, roll: 1.57 }, () =>
    b.lathe(
      [
        [2.3, -0.8],
        [2.3, 0.8],
      ],
      6,
      rgb("#c4ccd4")
    )
  );
}

function lanternFish(b: DeepBuilder) {
  const blue = rgb("#3f5f9f");
  b.ball(
    0,
    0,
    13,
    9,
    6.4,
    7,
    11,
    (row) => shade(blend(rgb("#a8c4d8"), blue, Math.min(1, row / 3)), 0.95),
    7
  );
  b.quad(
    [-7, 0, 14],
    [-7, 0, 11],
    [-14, 0, 6],
    [-14.6, 0, 20],
    shade(blue, 1.25)
  );
  b.tri([-4, 0, 19], [3, 0, 19.6], [-5, 0, 25], shade(blue, 1.25));
  b.swaying(
    (_x, y) => Math.max(0, Math.abs(y) - 5) * 0.03,
    () => {
      for (const side of [-1, 1]) {
        b.tri(
          [1, side * 5.6, 12],
          [-3, side * 5.6, 10],
          [-3.6, side * 12, 9],
          shade(blue, 1.25)
        );
      }
    }
  );
  eyes(b, 6.4, 15, 3, 2);
  b.box(7.8, 0, 9, 0.8, 3.4, 0.7, BLACK);
  for (const y of [-2, 0.6, 2.4]) {
    b.tri([8.6, y - 0.6, 9.7], [8.6, y + 0.6, 9.7], [8.8, y, 11.4], WHITE);
  }
  b.tube(
    [
      [2, 0, 19.6],
      [6, 0, 26],
      [13, 0, 25],
    ],
    [0.6, 0.45, 0.35],
    4,
    shade(blue, 0.8),
    false
  );
  b.lit(1, () => b.ball(14, 0, 23, 2.6, 2.6, 2.6, 9, rgb("#fff0a0"), 6));
}

/** Un bernard-l'ermite, un casque de scaphandrier pour coquille */
function hermit(b: DeepBuilder) {
  const red = rgb("#e58a5a");
  const brass = rgb("#d0a045");
  const dark = rgb("#8a6a34");
  b.at({ x: -3, y: 0, z: 9, lean: -0.12 }, () => {
    b.ball(
      0,
      0,
      0,
      8.6,
      8.4,
      8.8,
      11,
      (row, side) => shade(brass, 0.76 + row * 0.05 + (side % 3) * 0.03),
      7
    );
    b.lathe(
      [
        [7.4, -7.6],
        [9, -6.6],
        [7.6, -4.6],
      ],
      11,
      dark,
      false
    );
    // Ses trois hublots, allumés : elle a la lumière chez elle
    for (const a of [1.57, -1.57, 3.14]) {
      b.at(
        {
          x: Math.cos(a) * 7.8,
          y: Math.sin(a) * 7.8,
          z: 1.4,
          turn: a,
          lean: 1.5,
        },
        () => {
          b.lathe(
            [
              [3.4, -1],
              [3.4, 1.2],
              [2.4, 1.2],
            ],
            8,
            dark,
            false
          );
          b.lit(0.8, () =>
            b.lathe(
              [
                [2.5, 0.7],
                [0, 0.8],
              ],
              8,
              rgb("#ffe29a"),
              false
            )
          );
        }
      );
    }
    b.box(0, 0, 8, 1.4, 1.4, 2.6, dark);
  });
  b.ball(6, 0, 5.4, 4, 4.4, 3.6, 8, (row) => shade(red, 0.8 + row * 0.07), 5);
  for (const side of [-1, 1]) {
    for (const x of [3, 6]) {
      b.tube(
        [
          [x, side * 3.6, 4.6],
          [x + 1.6, side * 8, 6],
          [x + 2.6, side * 10.4, 0],
        ],
        [0.9, 0.8, 0.35],
        4,
        shade(red, 0.86),
        false
      );
    }
    b.tube(
      [
        [8, side * 3, 5],
        [12, side * 5, 5.4],
        [14, side * 4, 7],
      ],
      [1.1, 1.3, 1.4],
      5,
      red,
      false
    );
    const big = side > 0 ? 1.3 : 0.9;
    b.at({ x: 15.4, y: side * 3.6, z: 8.4, lean: 0.5, scale: big }, () => {
      b.ball(0, 0, 0, 2.5, 1.8, 2.7, 6, shade(red, 1.12), 4);
      b.tri([-1.2, 0, 1.6], [0.2, 0, 2], [-1, 0, 5.6], WHITE);
      b.tri([0.8, 0, 2], [2, 0, 1.2], [1.8, 0, 5], WHITE);
    });
    b.tube(
      [
        [7.6, side * 1.7, 8],
        [8.8, side * 2, 13],
      ],
      [0.5, 0.5],
      4,
      red,
      false
    );
  }
  eyes(b, 8.8, 14.2, 2.1, 1.6);
}

export const FOLK_MODELS = {
  poulpe: { draw: (b) => octopus(b, rgb("#e0728f"), true) },
  "petit-poulpe": { draw: (b) => octopus(b, rgb("#a678d8"), false) },
  hippocampe: { draw: (b) => seahorse(b, rgb("#e8a53f")) },
  "hippocampe-bleu": { draw: (b) => seahorse(b, rgb("#4fa9b8")) },
  tortue: { draw: turtle },
  crabe: { draw: crab },
  lanterne: { draw: lanternFish },
  ermite: { draw: hermit },
} satisfies Record<string, DeepModel>;
