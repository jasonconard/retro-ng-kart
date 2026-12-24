import { DeepBuilder, P3, Rgb, blend, rgb, shade } from "./deep-builder";
import { DeepModel, Dice, conch } from "./deep-models";

/** Coquilleville : ses maisons en coquillages, sa cuisine, son garage, sa porte (px) */

const PEARL = rgb("#f3e6d3");
const ROSE = rgb("#e89a92");
const SAND = rgb("#d8b98a");
const TEAL = rgb("#3f9f9c");
const LAMP = rgb("#ffd98a");
const WOOD = rgb("#8a6244");
const METAL = rgb("#5d6b78");
const COATS: readonly (readonly [Rgb, Rgb])[] = [
  [PEARL, ROSE],
  [rgb("#cfe5e0"), TEAL],
  [rgb("#f6dfa8"), rgb("#d98d4a")],
  [rgb("#dcd0ee"), rgb("#8a6fc0")],
];

/** Une porte ronde et sa lampe, sur la face +x d'une maison de rayon r */
function door(b: DeepBuilder, r: number, trim: Rgb) {
  b.at({ x: r, y: 0, z: 0, lean: 1.42 }, () => {
    b.at({ x: -8, y: 0, z: 0 }, () => {
      b.lathe(
        [
          [8.4, -2],
          [8.4, 1.6],
          [6.6, 1.6],
        ],
        12,
        trim,
        false
      );
      b.lathe(
        [
          [6.8, 1],
          [0, 1.1],
        ],
        12,
        rgb("#3a3f57"),
        false
      );
    });
  });
  b.lit(1, () => b.ball(r + 1.5, 8.5, 15, 1.7, 1.7, 2.2, 6, LAMP, 4));
}

function portholes(
  b: DeepBuilder,
  r: number,
  z: number,
  angles: readonly number[]
) {
  for (const a of angles) {
    b.at(
      { x: Math.cos(a) * r, y: Math.sin(a) * r, z, turn: a, lean: 1.35 },
      () => {
        b.lathe(
          [
            [4, -1.5],
            [4, 0.8],
            [2.9, 0.8],
          ],
          9,
          PEARL,
          false
        );
        b.lit(0.95, () =>
          b.lathe(
            [
              [3, 0.4],
              [0, 0.6],
            ],
            9,
            LAMP,
            false
          )
        );
      }
    );
  }
}

export const VILLAGE_MODELS = {
  /** Une maison en conque : une spirale, la pointe de travers */
  conque: {
    draw(b, dice) {
      const [a, c] = COATS[Math.floor(dice() * COATS.length)];
      const rows: [number, number][] = [
        [19, -3],
        [23, 7],
        [21, 16],
        [22, 18],
        [15, 29],
        [16, 31],
        [9.5, 40],
        [10.3, 42],
        [4.5, 52],
        [0, 62],
      ];
      b.at({ x: 0, y: 0, z: 0, lean: -0.1 }, () => {
        b.lathe(
          rows,
          12,
          (row, side) => shade(row % 2 ? c : a, 0.88 + (side % 3) * 0.07),
          false
        );
        for (let k = 0; k < 8; k++) {
          const t = (k / 8) * 6.2832;
          b.at(
            {
              x: Math.cos(t) * 21,
              y: Math.sin(t) * 21,
              z: 17,
              turn: t,
              lean: 1,
            },
            () =>
              b.lathe(
                [
                  [2.6, 0],
                  [0, 8],
                ],
                5,
                c
              )
          );
        }
      });
      door(b, 22, c);
      portholes(b, 21, 13, [1.4, 2.5, 4.4]);
      portholes(b, 14.5, 27, [0.5, 3.4, 5.4]);
    },
    solids: [
      { x: 0, y: 0, r: 22, z0: -10, z1: 22 },
      { x: 0, y: 0, r: 12, z0: 22, z1: 52 },
    ],
  },
  /** Une maison en coquille Saint-Jacques : un éventail dressé contre un dôme */
  eventaille: {
    draw(b, dice) {
      const [a, c] = COATS[Math.floor(dice() * COATS.length)];
      b.ball(
        0,
        0,
        0,
        19,
        19,
        20,
        12,
        (row, side) =>
          shade(side % 2 ? a : blend(a, c, 0.35), 0.85 + row * 0.04),
        8
      );
      const ribs = 11;
      const rim = (k: number, y: number): P3 => {
        const t = (k / ribs - 0.5) * 2.7;
        const w = 40 + (k % 2) * 3;
        return [
          -13 - Math.cos(t) * 6 - y,
          Math.sin(t) * w * 0.82,
          4 + Math.cos(t) * w,
        ];
      };
      for (let k = 0; k < ribs; k++) {
        const tone = shade(k % 2 ? c : a, 0.95);
        b.tri([-9, 0, -4], rim(k, 0), rim(k + 1, 0), tone);
        b.tri([-15, 0, -4], rim(k + 1, 3), rim(k, 3), shade(tone, 0.8));
        b.quad(rim(k, 0), rim(k, 3), rim(k + 1, 3), rim(k + 1, 0), PEARL);
      }
      door(b, 18.5, c);
      portholes(b, 18, 11, [1.2, 5]);
    },
    solids: [
      { x: 0, y: 0, r: 19, z0: -10, z1: 20 },
      { x: -15, y: 0, r: 34, z0: -10, z1: 40, box: [4, 30, 0] },
    ],
  },
  /** La cuisine : un four en coquille, un comptoir, une marmite, une enseigne */
  cuisine: {
    draw(b, dice) {
      b.box(0, 0, -5, 34, 25, 7, SAND, shade(SAND, 1.12));
      b.at({ x: -18, y: 0, z: 2 }, () => {
        b.ball(
          0,
          0,
          0,
          15,
          17,
          22,
          12,
          (row, side) => shade(side % 2 ? ROSE : PEARL, 0.86 + row * 0.03),
          8
        );
        b.lit(1, () =>
          b.at({ x: 13.6, y: 0, z: 7, lean: 1.5 }, () =>
            b.lathe(
              [
                [5.4, 0],
                [0, 0.6],
              ],
              9,
              rgb("#ff9a47"),
              false
            )
          )
        );
        b.lathe(
          [
            [4, 18],
            [3.2, 34],
            [4.6, 35],
            [3, 33],
          ],
          8,
          METAL,
          false
        );
      });
      b.box(20, 0, 2, 4, 21, 9, WOOD, shade(PEARL, 0.95));
      // La marmite, sa soupe qui luit
      b.at({ x: 4, y: 12, z: 2 }, () => {
        b.lathe(
          [
            [5, 0],
            [8.4, 4],
            [8, 9],
            [8.8, 10],
            [7.2, 10],
            [7, 8],
          ],
          10,
          shade(METAL, 0.9),
          false
        );
        b.lit(0.8, () =>
          b.lathe(
            [
              [7.2, 8.6],
              [0, 8.8],
            ],
            10,
            rgb("#9ff06a"),
            false
          )
        );
      });
      for (const [y, c] of [
        [-15, ROSE],
        [-8, TEAL],
        [-1, LAMP],
        [14, ROSE],
      ] as const) {
        b.at({ x: 20, y, z: 11 }, () => {
          b.lathe(
            [
              [3.6, 0],
              [4.2, 1],
              [0, 1.2],
            ],
            8,
            PEARL
          );
          b.ball(0, 0, 2, 2.3, 2.3, 1.6, 6, c, 4);
        });
      }
      // Le dais rayé
      for (const y of [-22, 22]) {
        b.tube(
          [
            [27, y, 2],
            [27, y, 37],
          ],
          [1.3, 1.1],
          5,
          WOOD,
          false
        );
      }
      for (let k = 0; k < 8; k++) {
        const y0 = -26 + k * 6.5;
        b.quad(
          [31, y0, 35],
          [31, y0 + 6.5, 35],
          [2, y0 + 6.5, 43],
          [2, y0, 43],
          k % 2 ? PEARL : rgb("#d9574f")
        );
      }
      b.at({ x: 27, y: 0, z: 36 }, () => {
        b.lit(0.7, () =>
          b.lathe(
            [
              [6, 0],
              [7.4, 1.5],
              [6, 3],
            ],
            10,
            LAMP
          )
        );
        conch(b, 6 + dice() * 0.01, PEARL, ROSE);
      });
    },
    solids: [
      { x: -18, y: 0, r: 15, z0: -10, z1: 24 },
      { x: 20, y: 0, r: 21, z0: -10, z1: 13, box: [4, 21, 0] },
      { x: 4, y: 12, r: 8, z0: -10, z1: 12 },
    ],
  },
  /** Le garage : une demi-coque de bateau pour toit, une rampe, des outils */
  garage: {
    draw(b, dice) {
      const hullTone = [WOOD, shade(WOOD, 0.85), blend(WOOD, TEAL, 0.4)];
      const n = 9;
      const p = (k: number, x: number): P3 => {
        const a = (k / n) * Math.PI;
        return [x, Math.cos(a) * 30, Math.sin(a) * 34 - 1];
      };
      for (let i = 0; i < 6; i++) {
        for (let k = 0; k < n; k++) {
          const x0 = -26 + i * 9;
          b.quad(
            p(k, x0),
            p(k + 1, x0),
            p(k + 1, x0 + 8.4),
            p(k, x0 + 8.4),
            shade(hullTone[(i + k) % 3], 0.9 + dice() * 0.2)
          );
        }
      }
      for (let k = 0; k < n; k++) {
        b.tri([-26, 0, 0], p(k + 1, -26), p(k, -26), shade(WOOD, 0.7));
      }
      // L'établi, une roue, un moteur suspendu
      b.box(-18, 0, -1, 4, 18, 11, METAL, shade(PEARL, 0.8));
      b.at({ x: -14, y: -19, z: 5, roll: 1.4 }, () =>
        b.lathe(
          [
            [5, -1.6],
            [5, 1.6],
          ],
          11,
          rgb("#2b2f38")
        )
      );
      b.at({ x: 2, y: 0, z: 16 }, () => {
        b.tube(
          [
            [0, 0, 4],
            [0, 0, 17],
          ],
          [0.4, 0.4],
          4,
          METAL,
          false
        );
        b.box(0, 0, -2, 5, 3.4, 6, rgb("#c9604a"));
        for (const x of [-3, 0, 3]) {
          b.box(x, 0, 4, 0.9, 2.4, 3, shade(METAL, 1.4));
        }
      });
      // L'enseigne : une clé et une pince
      b.at({ x: 27, y: 0, z: 40 }, () => {
        b.lit(0.75, () => {
          b.box(0, 0, 0, 1, 12, 2.6, LAMP);
          b.at({ x: 0, y: 14, z: 1.3, lean: Math.PI / 2 }, () =>
            b.lathe(
              [
                [4.4, -1],
                [4.4, 1],
                [2.2, 1],
              ],
              6,
              LAMP
            )
          );
        });
      });
      b.lit(1, () => b.ball(24, 0, 31, 2, 2, 2.6, 6, LAMP, 4));
    },
    solids: [
      { x: 0, y: 29, r: 27, z0: -10, z1: 22, box: [27, 3, 0] },
      { x: 0, y: -29, r: 27, z0: -10, z1: 22, box: [27, 3, 0] },
      { x: -20, y: 0, r: 27, z0: -10, z1: 33, box: [6, 26, 0] },
      { x: 0, y: 0, r: 27, z0: 26, z1: 34, box: [27, 20, 0] },
    ],
  },
  /** La porte du village : deux défenses, une guirlande de lanternes ; on passe selon x */
  portail: {
    draw(b) {
      for (const side of [-1, 1]) {
        b.tube(
          [
            [0, side * 27, -6],
            [0, side * 32, 16],
            [0, side * 26, 38],
            [0, side * 9, 52],
          ],
          [6, 5, 3.8, 1],
          7,
          (k) => shade(PEARL, 0.86 + k * 0.07)
        );
        for (let k = 0; k < 3; k++) {
          b.at({ x: 0, y: side * (28 + k), z: 5 + k * 10 }, () =>
            b.lathe(
              [
                [6.4 - k * 0.6, 0],
                [6.4 - k * 0.6, 2.4],
              ],
              8,
              k % 2 ? TEAL : ROSE,
              false
            )
          );
        }
      }
      for (let k = 0; k < 7; k++) {
        const y = -21 + k * 7;
        const z = 41 - 9 * (1 - (y / 24) ** 2) + 6;
        b.lit(1, () =>
          b.ball(0, y, z, 2, 2, 2.6, 6, k % 2 ? LAMP : rgb("#8ff0e0"), 4)
        );
      }
      b.at({ x: 0, y: 0, z: 52 }, () => conch(b, 7, PEARL, ROSE));
    },
    solids: [
      { x: 0, y: 29, r: 7, z0: -10, z1: 40 },
      { x: 0, y: -29, r: 7, z0: -10, z1: 40 },
    ],
  },
  /** L'estrade des anciennes : une tortue de pierre, des coussins d'anémones */
  estrade: {
    draw(b) {
      b.lathe(
        [
          [30, -5],
          [30, 3],
          [27, 5.5],
          [0, 5.5],
        ],
        16,
        (row, side) =>
          shade(
            row === 2 ? SAND : blend(SAND, TEAL, 0.25),
            side % 2 ? 0.95 : 1.06
          ),
        false
      );
      b.at({ x: -14, y: 0, z: 5 }, () => {
        b.lathe(
          [
            [13, 0],
            [12.4, 4],
            [8, 9],
            [0, 11],
          ],
          6,
          (row, side) =>
            shade(
              blend(TEAL, rgb("#6b8f5a"), 0.5),
              0.8 + ((row + side) % 2) * 0.24
            ),
          false
        );
      });
      for (const a of [-1, 0, 1]) {
        b.at({ x: 12 * Math.cos(a), y: 20 * Math.sin(a), z: 5.5 }, () =>
          b.ball(0, 0, 0, 5, 5, 2.4, 9, a === 0 ? rgb("#8a6fc0") : ROSE, 4)
        );
      }
      for (let k = 0; k < 6; k++) {
        const t = 1.6 + (k / 5) * 3.1;
        b.at({ x: Math.cos(t) * 26, y: Math.sin(t) * 26, z: 4 }, () => {
          b.tube(
            [
              [0, 0, 0],
              [0, 0, 11],
            ],
            [1, 0.8],
            5,
            WOOD,
            false
          );
          b.lit(1, () => b.ball(0, 0, 13, 2, 2, 2.6, 6, LAMP, 4));
        });
      }
    },
    solids: [
      { x: 0, y: 0, r: 28, z0: -10, z1: 5 },
      { x: -14, y: 0, r: 12, z0: 0, z1: 16 },
    ],
  },
  /** La grande perle, au milieu de la place : le soleil du village */
  perle: {
    draw(b) {
      b.lathe(
        [
          [17, -5],
          [17, 3],
          [13, 5],
          [6, 7],
          [5, 20],
          [9, 25],
          [0, 25],
        ],
        12,
        (row, side) =>
          shade(blend(PEARL, TEAL, 0.2), 0.8 + ((row + side) % 2) * 0.16),
        false
      );
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * 6.2832;
        b.at(
          { x: Math.cos(a) * 8, y: Math.sin(a) * 8, z: 24, turn: a, lean: 0.7 },
          () => {
            b.tri([0, -5, 0], [0, 5, 0], [0, 0, 16], ROSE);
            b.tri([-1, 5, 0], [-1, -5, 0], [-1, 0, 16], shade(ROSE, 0.75));
          }
        );
      }
      b.lit(1, () =>
        b.ball(
          0,
          0,
          34,
          10,
          10,
          10,
          14,
          (row) => shade(rgb("#fff1d6"), 0.84 + row * 0.02),
          10
        )
      );
    },
    solids: [
      { x: 0, y: 0, r: 17, z0: -10, z1: 5 },
      { x: 0, y: 0, r: 10, z0: 5, z1: 45 },
    ],
  },
  /** Un lampadaire de coquillage */
  lampion: {
    draw(b, dice) {
      const c = dice() < 0.5 ? LAMP : rgb("#8ff0e0");
      b.tube(
        [
          [0, 0, -3],
          [1, 0, 14],
          [5, 0, 22],
        ],
        [1.4, 1, 0.7],
        5,
        blend(WOOD, TEAL, 0.4),
        false
      );
      b.at({ x: 6, y: 0, z: 13 }, () =>
        b.lit(1, () =>
          b.lathe(
            [
              [0, 0],
              [2.6, 2],
              [2.9, 5],
              [1, 8],
            ],
            7,
            (row) => shade(c, 0.86 + row * 0.08)
          )
        )
      );
    },
    solids: [{ x: 0, y: 0, r: 1.5, z0: -5, z1: 22 }],
  },
  /** Une guirlande tendue entre deux perches (64 px, selon x) */
  guirlande: {
    draw(b) {
      const line: P3[] = [];
      for (let k = 0; k <= 8; k++) {
        const s = k / 4 - 1;
        line.push([s * 32, 0, 33 + 11 * s * s]);
      }
      b.tube(
        line,
        line.map(() => 0.4),
        3,
        WOOD,
        false
      );
      for (const side of [-1, 1]) {
        b.tube(
          [
            [side * 32, 0, -3],
            [side * 32, 0, 46],
          ],
          [1.4, 1],
          5,
          WOOD,
          false
        );
      }
      for (let k = 1; k < 8; k++) {
        const [x, , z] = line[k];
        b.lit(1, () =>
          b.ball(
            x,
            0,
            z - 2.4,
            1.7,
            1.7,
            2.2,
            6,
            [LAMP, rgb("#8ff0e0"), rgb("#ff9fb4")][k % 3],
            4
          )
        );
      }
    },
    solids: [
      { x: -32, y: 0, r: 1.5, z0: -5, z1: 46 },
      { x: 32, y: 0, r: 1.5, z0: -5, z1: 46 },
    ],
  },
} satisfies Record<string, DeepModel>;

/** Une perche qui signale un passage : ses fanions, sa lampe */
export function buoyPost(b: DeepBuilder, _dice: Dice, color: Rgb) {
  b.tube(
    [
      [0, 0, -4],
      [0, 0, 30],
    ],
    [1.5, 1.1],
    5,
    WOOD,
    false
  );
  b.swaying(
    (x) => Math.max(0, x) * 0.012,
    () => {
      b.tri([0, 0, 29], [0, 0, 19], [13, 0, 24], color);
    }
  );
  b.lit(1, () => b.ball(0, 0, 32, 2.2, 2.2, 2.6, 6, LAMP, 4));
}
