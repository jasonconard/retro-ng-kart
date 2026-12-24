import { DeepBuilder, P3, Rgb, blend, rgb, shade } from "./deep-builder";
import type { DeepModel, Dice, ModelSolid } from "./deep-models";

/** Le cimetière d'épaves : un galion brisé, un petit sous-marin, leurs restes (px) */

const WOOD = [rgb("#7a5338"), rgb("#6a4630"), rgb("#875f40")];
const PALE = rgb("#a98a62");
const RUST = rgb("#a5532e");
const IRON = rgb("#46505c");
const SAIL = rgb("#d9cfb4");

/** Le galion, sa proue vers +x : demi-longueur, demi-largeur, creux */
const SHIP = { half: 96, beam: 25, deep: 34 } as const;
/** Il est cassé là (x du modèle) : on y entre */
const BREAK = [-20, 14] as const;

/** La coque à la station x : sa demi-largeur, sa quille, son plat-bord */
function hullAt(x: number): { w: number; keel: number; rail: number } {
  const s = x / SHIP.half;
  const bow = s > 0.35 ? 1 - ((s - 0.35) / 0.65) ** 2 : 1;
  const stern = s < -0.7 ? 1 - ((-0.7 - s) / 0.3) ** 2 * 0.35 : 1;
  return {
    w: SHIP.beam * Math.max(0.03, bow) * stern,
    keel: -7 + 9 * Math.max(0, s - 0.55) ** 1.5 * 4,
    rail: SHIP.deep + (s < -0.45 ? 15 : 0) + 11 * Math.max(0, s - 0.3) ** 1.5,
  };
}

/** Un point du bordé : `t` de la quille (0) au plat-bord (1), `side` ±1 */
function strake(x: number, t: number, side: number): P3 {
  const { w, keel, rail } = hullAt(x);
  const out =
    Math.sin(Math.min(1, t * 1.25) * 1.57) *
    (1 - 0.13 * Math.max(0, t - 0.7) * 3);
  return [x, side * w * out, keel + (rail - keel) * t];
}

function hull(b: DeepBuilder, dice: Dice, from: number, to: number) {
  const steps = Math.round((to - from) / 11);
  const rows = 7;
  for (const side of [-1, 1]) {
    for (let k = 0; k < steps; k++) {
      const x0 = from + ((to - from) * k) / steps;
      const x1 = from + ((to - from) * (k + 1)) / steps;
      for (let r = 0; r < rows; r++) {
        // (des bordés partis, surtout près de la cassure)
        const torn =
          Math.min(Math.abs(x0 - BREAK[0]), Math.abs(x1 - BREAK[1])) < 14
            ? 0.4
            : 0.09;
        if (r > 1 && dice() < torn) {
          continue;
        }
        const c =
          r === 5
            ? shade(rgb("#b38a3c"), 0.95)
            : shade(WOOD[(r + k) % 3], 0.85 + dice() * 0.25);
        const p = [
          strake(x0, r / rows, side),
          strake(x1, r / rows, side),
          strake(x1, (r + 0.94) / rows, side),
          strake(x0, (r + 0.94) / rows, side),
        ] as const;
        if (side < 0) {
          b.quad(p[0], p[1], p[2], p[3], c);
        } else {
          b.quad(p[3], p[2], p[1], p[0], c);
        }
      }
    }
    for (let x = from; x <= to + 0.1; x += 16) {
      const at = [0, 0.3, 0.6, 1.04].map((t) => {
        const p = strake(Math.min(to, x), t, side);
        return [p[0], p[1] * 0.96, p[2]] as P3;
      });
      b.tube(at, [1.5, 1.4, 1.2, 1], 4, shade(WOOD[1], 0.7), false);
    }
  }
}

/** Une voile en lambeaux, qui flotte */
function sail(b: DeepBuilder, wide: number, high: number) {
  const n = 5;
  b.swaying(
    (_x, _y, z) => 0.16 * Math.max(0, -z / high),
    () => {
      for (let i = 0; i < n; i++) {
        const x0 = -wide + (2 * wide * i) / n;
        const x1 = -wide + (2 * wide * (i + 1)) / n - 0.7;
        const low = -high * (0.55 + 0.45 * Math.abs(Math.sin(i * 2.7 + 1)));
        b.quad(
          [x0, 0, 0],
          [x1, 0, 0],
          [x1, 3, low * 0.5],
          [x0, 3, low * 0.5],
          shade(SAIL, 0.9)
        );
        b.tri(
          [x0, 3, low * 0.5],
          [x1, 3, low * 0.5],
          [(x0 + x1) / 2, 1, low],
          shade(SAIL, 0.74)
        );
      }
    }
  );
}

const shipSide = (from: number, to: number, side: number): ModelSolid => {
  const mid = (from + to) / 2;
  const a = hullAt(from).w;
  const c = hullAt(to).w;
  return {
    x: mid,
    y: (side * (a + c)) / 2,
    r: (to - from) / 2 + 4,
    z0: -12,
    z1: hullAt(mid).rail,
    box: [(to - from) / 2 + 1, 2, Math.atan2(side * (c - a), to - from)],
  };
};

export const WRECK_MODELS = {
  galion: {
    draw(b, dice) {
      hull(b, dice, -SHIP.half, BREAK[0]);
      b.at({ x: 4, y: 0, z: -2, turn: -0.12, roll: 0.13 }, () => {
        hull(b, dice, BREAK[1], SHIP.half);
        // Le beaupré, la figure de proue : une sirène ? non, un thon doré
        b.tube(
          [
            [88, 0, 42],
            [128, 0, 62],
          ],
          [2.4, 1.2],
          6,
          WOOD[2]
        );
        b.ball(101, 0, 34, 9, 3.4, 4.6, 8, rgb("#d8a63a"), 5);
        b.tri([93, 0, 34], [86, -4, 39], [86, 4, 29], rgb("#d8a63a"));
        // Le pont avant, en partie
        for (let x = 34; x < 84; x += 6) {
          const w = hullAt(x).w * 0.93;
          if (dice() > 0.18) {
            b.box(x, 0, 27, 2.7, w, 1.4, shade(PALE, 0.75 + dice() * 0.25));
          }
        }
        b.tube(
          [
            [44, 0, 0],
            [42, 2, 52],
            [38, 5, 86],
          ],
          [3, 2.5, 1.8],
          7,
          WOOD[2]
        );
        b.at({ x: 40, y: 4, z: 74, turn: 1.4 }, () => {
          b.tube(
            [
              [-27, 0, 0],
              [27, 0, 2],
            ],
            [1.3, 1.3],
            5,
            WOOD[0]
          );
          sail(b, 25, 40);
        });
      });
      // Le château arrière : ses fenêtres encore allumées
      b.box(-80, 0, 30, 14, 19, 16, WOOD[2], shade(PALE, 0.9));
      b.box(-90, 0, 46, 5, 20, 7, WOOD[0]);
      for (const y of [-11, 0, 11]) {
        b.lit(0.95, () => b.box(-96.4, y, 34, 0.5, 3, 6, rgb("#ffd27a")));
        b.box(-96.2, y, 32.6, 0.8, 4, 1, shade(PALE, 1.1));
      }
      b.lit(1, () => b.ball(-99, 0, 57, 2.4, 2.4, 3.2, 6, rgb("#ffe09a"), 4));
      // Le grand mât, abattu sur le sable
      b.tube(
        [
          [-12, 6, 8],
          [6, 44, 11],
          [22, 92, 3],
        ],
        [3.4, 2.8, 2],
        7,
        WOOD[2]
      );
      b.lathe([[0, 0]], 3, IRON, false);
      b.at({ x: 20, y: 86, z: 5, roll: -1.35 }, () =>
        b.lathe(
          [
            [5, 0],
            [7, 6],
            [6, 6],
            [4.4, 1],
          ],
          9,
          WOOD[1],
          false
        )
      );
      // Des canons sortis de leurs sabords
      for (const [x, y, turn] of [
        [-52, 31, 1.5],
        [-34, 38, 2],
        [58, -34, -1.3],
      ]) {
        b.at({ x, y, z: 2.6, turn, lean: 1.45 }, () =>
          b.lathe(
            [
              [3.2, -8],
              [2.9, 0],
              [2.1, 10],
              [2.7, 11],
              [1.4, 10],
            ],
            8,
            (row) => shade(IRON, 0.85 + row * 0.08)
          )
        );
      }
    },
    solids: [
      ...[-1, 1].flatMap((side) => [
        shipSide(-94, -58, side),
        shipSide(-58, -22, side),
        shipSide(18, 46, side),
        shipSide(46, 74, side),
        shipSide(74, 96, side),
      ]),
      { x: -80, y: 0, r: 24, z0: 28, z1: 54, box: [16, 20, 0] },
      { x: -95, y: 0, r: 20, z0: -12, z1: 54, box: [2, 20, 0] },
      { x: 58, y: 0, r: 30, z0: 25, z1: 30, box: [26, 18, -0.12] },
      { x: 48, y: -4, r: 3, z0: -5, z1: 84 },
      { x: 14, y: 68, r: 28, z0: -5, z1: 9, box: [28, 3, 1.25] },
    ],
  },
  /** Un petit sous-marin jaune et rouille, couché sur le flanc, le nez vers +x */
  "sous-marin": {
    draw(b, dice) {
      const paint = rgb("#e2a72e");
      b.at({ x: 0, y: 0, z: 9, roll: 0.3, lean: 0.07 }, () => {
        b.tube(
          [
            [-58, 0, 0],
            [-50, 0, 0],
            [-34, 0, 0],
            [0, 0, 0],
            [34, 0, 0],
            [48, 0, 0],
            [55, 0, 0],
          ],
          [2, 7, 13, 15, 14, 9, 1],
          14,
          (k, side) => {
            const c: Rgb = side > 2 && side < 9 ? shade(RUST, 0.9) : paint;
            return shade(
              blend(c, RUST, dice() < 0.22 ? 0.6 : 0.04),
              k % 2 ? 0.94 : 1.05
            );
          }
        );
        b.lathe([[0, 0]], 3, paint, false);
        // Le kiosque, son périscope
        b.at({ x: 6, y: 0, z: 13 }, () => {
          b.lathe(
            [
              [9, 0],
              [8, 13],
              [9, 14.5],
              [6.4, 14.5],
              [6, 11],
            ],
            11,
            (row, side) =>
              shade(paint, row === 1 ? 0.7 : 0.88 + (side % 3) * 0.08),
            false,
            0.68
          );
          b.tube(
            [
              [-3, 0, 10],
              [-3, 0, 28],
              [3, 0, 29],
            ],
            [1.1, 1, 1.4],
            6,
            IRON
          );
        });
        // Les hublots : quelqu'un a laissé la lumière
        for (const x of [-20, 0, 22]) {
          for (const side of [-1, 1]) {
            b.at({ x, y: side * 14.4, z: 3, roll: side * -1.4 }, () => {
              b.lathe(
                [
                  [4.2, -0.6],
                  [4.2, 1],
                  [3.1, 1],
                ],
                10,
                IRON,
                false
              );
              b.lit(0.95, () =>
                b.lathe(
                  [
                    [3.2, 0.7],
                    [0, 0.9],
                  ],
                  10,
                  rgb("#ffe48f"),
                  false
                )
              );
            });
          }
        }
        for (const angle of [0, 1.57, 3.14, 4.71]) {
          const c = Math.cos(angle);
          const s = Math.sin(angle);
          b.quad(
            [-54, c * 3, s * 3],
            [-43, c * 7, s * 7],
            [-46, c * 18, s * 18],
            [-56, c * 16, s * 16],
            shade(RUST, 1.05)
          );
          b.quad(
            [-59, c, s],
            [-59.5, c * 9 - s * 3, s * 9 + c * 3],
            [-60, c * 11, s * 11],
            [-59.5, c * 9 + s * 2, s * 9 - c * 2],
            rgb("#c9a24a")
          );
        }
      });
      b.at({ x: 24, y: -24, z: 0, turn: 0.5 }, () =>
        WRECK_MODELS.caisse.draw(b, dice)
      );
    },
    solids: [
      { x: 0, y: 0, r: 56, z0: -10, z1: 24, box: [48, 14, 0] },
      { x: 6, y: -6, r: 9, z0: 20, z1: 38 },
    ],
  },
  /** Un petit avion à hélice, une aile arrachée */
  avion: {
    draw(b) {
      const c = rgb("#c94f45");
      b.at({ x: 0, y: 0, z: 7, lean: 0.16, roll: 0.22 }, () => {
        b.tube(
          [
            [-42, 0, 5],
            [-20, 0, 2],
            [8, 0, 0],
            [26, 0, 0],
            [33, 0, 0],
          ],
          [1.6, 4, 7, 7, 4],
          9,
          (k, side) =>
            shade(k === 2 ? rgb("#ece3cf") : c, 0.86 + (side % 3) * 0.09)
        );
        b.box(6, 0, -4, 8, 39, 1.6, shade(c, 0.95), shade(c, 1.12));
        b.box(6, -28, -2.3, 8, 5, 0.3, rgb("#ece3cf"));
        b.box(-38, 0, 5, 5, 14, 1.2, c);
        b.quad(
          [-44, 0, 6],
          [-32, 0, 6],
          [-38, 0, 19],
          [-45, 0, 18],
          shade(c, 1.1)
        );
        b.at({ x: 34, y: 0, z: 0, roll: 0.7 }, () => {
          b.box(0, 0, -1, 0.7, 14, 2.2, rgb("#c9a24a"));
          b.ball(0.6, 0, 0, 2.2, 2.2, 2.2, 6, IRON, 4);
        });
        b.ball(2, 0, 7, 7, 4, 4, 7, rgb("#8fd6e8"), 4);
      });
      b.at({ x: 14, y: 58, z: 0.5, turn: 0.7 }, () =>
        b.box(0, 0, 0, 8, 22, 1.5, shade(c, 0.85))
      );
    },
    solids: [
      { x: -4, y: 0, r: 38, z0: -8, z1: 15, box: [37, 6, 0] },
      { x: 6, y: 0, r: 39, z0: -8, z1: 9, box: [8, 38, 0] },
    ],
  },
  /** Une barque retournée */
  barque: {
    draw(b, dice) {
      const c = dice() < 0.5 ? rgb("#4f86a8") : rgb("#9c5b46");
      const n = 8;
      const p = (k: number, t: number, side: number): P3 => {
        const s = k / n - 0.5;
        const w = 8.4 * (1 - (2 * s) ** 2 * 0.9);
        return [s * 36, side * w * (1 - t * t), 9 * t - 1];
      };
      b.at({ x: 0, y: 0, z: 0, roll: 0.22 }, () => {
        for (let k = 0; k < n; k++) {
          for (const side of [-1, 1]) {
            for (const [t0, t1] of [
              [0, 0.45],
              [0.45, 0.8],
              [0.8, 1],
            ]) {
              if (k === 5 && side > 0 && t0 === 0.45) {
                continue;
              }
              b.quad(
                p(k, t0, side),
                p(k + 1, t0, side),
                p(k + 1, t1, side),
                p(k, t1, side),
                shade(
                  t0 === 0 ? PALE : c,
                  0.84 + ((k + Math.round(t0 * 5)) % 3) * 0.1
                )
              );
            }
          }
        }
      });
    },
    solids: [{ x: 0, y: 0, r: 17, z0: -6, z1: 8, box: [15, 6, 0] }],
  },
  ancre: {
    draw(b) {
      b.at({ x: 0, y: 0, z: 3, lean: 0.35, roll: 0.2 }, () => {
        b.tube(
          [
            [0, 0, -4],
            [0, 0, 24],
          ],
          [1.7, 1.3],
          6,
          IRON
        );
        b.box(0, 0, 19, 7, 1, 2, shade(IRON, 0.9));
        b.tube(
          [
            [-11, 0, 5],
            [-7, 0, -2],
            [0, 0, -5],
            [7, 0, -2],
            [11, 0, 5],
          ],
          [0.8, 1.7, 2, 1.7, 0.8],
          6,
          blend(IRON, RUST, 0.45)
        );
        const ring: P3[] = Array.from({ length: 9 }, (_, k) => [
          Math.cos((k / 8) * 6.2832) * 3,
          0,
          27 + Math.sin((k / 8) * 6.2832) * 3,
        ]);
        b.tube(
          ring,
          ring.map(() => 0.8),
          5,
          IRON,
          false
        );
      });
    },
    solids: [{ x: 5, y: 0, r: 6, z0: -5, z1: 25 }],
  },
  tonneau: {
    draw(b, dice) {
      const lying = dice() < 0.6;
      b.at({ x: 0, y: 0, z: lying ? 4 : -1, lean: lying ? 1.5 : 0.08 }, () => {
        b.lathe(
          [
            [4, lying ? -6 : 0],
            [5, lying ? -3 : 3],
            [5.2, lying ? 0 : 6],
            [5, lying ? 3 : 9],
            [4, lying ? 6 : 12],
          ],
          9,
          (row, side) =>
            row === 0 || row === 3
              ? shade(IRON, 1.1)
              : shade(WOOD[side % 3], 1.05)
        );
      });
    },
    solids: [{ x: 0, y: 0, r: 5, z0: -5, z1: 10 }],
  },
  caisse: {
    draw(b, dice) {
      b.at(
        { x: 0, y: 0, z: -2, lean: dice() * 0.25, roll: dice() * 0.2 },
        () => {
          b.box(0, 0, 0, 6, 6, 11, PALE, shade(PALE, 1.1));
          for (const [x, y] of [
            [-6.2, 0],
            [6.2, 0],
          ]) {
            b.box(x, y, 0, 0.5, 6.4, 2, WOOD[0]);
            b.box(x, y, 9, 0.5, 6.4, 2, WOOD[0]);
          }
          for (const y of [-6.2, 6.2]) {
            b.box(0, y, 0, 6.4, 0.5, 2, WOOD[0]);
            b.box(0, y, 9, 6.4, 0.5, 2, WOOD[0]);
          }
        }
      );
    },
    solids: [{ x: 0, y: 0, r: 8, z0: -5, z1: 10, box: [6, 6, 0] }],
  },
  conteneur: {
    draw(b, dice) {
      const c = [rgb("#3f8f9f"), rgb("#c25a43"), rgb("#d0a33a")][
        Math.floor(dice() * 3)
      ];
      b.at({ x: 0, y: 0, z: -5, lean: 0.1, roll: 0.14 }, () => {
        b.box(0, 0, 0, 21, 8.5, 18, shade(c, 0.86), shade(c, 1.05));
        for (let x = -18; x <= 18; x += 6) {
          b.box(x, 0, 1, 1.4, 9, 16, blend(c, RUST, dice() * 0.5));
        }
      });
    },
    solids: [{ x: 0, y: 0, r: 23, z0: -8, z1: 14, box: [21, 9, 0] }],
  },
  /** Un vieux kart ensablé : « il a pris le virage trop large » */
  "vieux-kart": {
    draw(b) {
      const c = rgb("#4f8f6f");
      b.at({ x: 0, y: 0, z: 0, lean: -0.32, roll: 0.16 }, () => {
        b.box(0, 0, 1, 7, 3.4, 2.2, blend(c, RUST, 0.35));
        b.box(5.4, 0, 3, 2.4, 2.8, 1.6, c);
        b.box(-3.4, 0, 3, 1, 2.6, 5, shade(RUST, 0.9));
        b.tube(
          [
            [1.4, 0, 3],
            [0, 0, 6.4],
          ],
          [0.4, 0.4],
          4,
          IRON
        );
        b.at({ x: 0, y: 0, z: 6.6, lean: -0.6 }, () =>
          b.lathe(
            [
              [2, 0],
              [2, 0.6],
            ],
            8,
            IRON
          )
        );
        for (const [x, y] of [
          [4.6, 4.4],
          [4.6, -4.4],
          [-4.6, 4.8],
        ]) {
          b.at({ x, y, z: 2, roll: 1.57 }, () =>
            b.lathe(
              [
                [2.4, -1],
                [2.4, 1],
              ],
              9,
              rgb("#2b2f38")
            )
          );
        }
      });
      b.at({ x: 11, y: 7, z: 0.6, lean: 0.1 }, () =>
        b.lathe(
          [
            [2.4, 0],
            [2.4, 1.8],
          ],
          9,
          rgb("#2b2f38")
        )
      );
    },
    solids: [{ x: 0, y: 0, r: 7, z0: -5, z1: 7 }],
  },
  /** Des pièces d'or renversées */
  butin: {
    draw(b, dice) {
      const gold = rgb("#f2c341");
      b.lathe(
        [
          [8, -1],
          [5, 2],
          [0, 4],
        ],
        9,
        (row, side) => shade(gold, 0.8 + ((row + side) % 3) * 0.12),
        false
      );
      for (let k = 0; k < 9; k++) {
        const a = dice() * 6.28;
        const d = 5 + dice() * 9;
        b.at(
          {
            x: Math.cos(a) * d,
            y: Math.sin(a) * d,
            z: 0.4,
            lean: dice() * 0.6,
          },
          () =>
            b.lathe(
              [
                [1.4, 0],
                [1.4, 0.4],
              ],
              7,
              shade(gold, 1.1)
            )
        );
      }
    },
  },
  /** Le squelette d'une baleine, la tête vers +x : on roule entre ses côtes */
  baleine: {
    draw(b) {
      const bone = rgb("#dfe3d6");
      const n = 15;
      const spine: P3[] = Array.from({ length: n + 1 }, (_, k) => [
        -108 + k * 12,
        0,
        6 + 40 * Math.sin(((k + 1.5) / (n + 3)) * Math.PI),
      ]);
      b.tube(
        spine,
        spine.map((_, k) => 1.4 + 2.6 * Math.sin((k / n) * Math.PI)),
        6,
        (k) => shade(bone, k % 2 ? 0.86 : 1)
      );
      for (let k = 4; k < n; k++) {
        const [x, , z] = spine[k];
        const w = 26 * Math.sin(((k - 2) / (n - 1)) * Math.PI) + 5;
        for (const side of [-1, 1]) {
          if (k === 8 && side > 0) {
            continue;
          }
          b.tube(
            [
              [x, 0, z],
              [x - 1, side * w * 0.75, z - 3],
              [x - 2, side * w, z * 0.52],
              [x - 1, side * w * 0.8, -3],
            ],
            [2.1, 2, 1.7, 1.1],
            5,
            shade(bone, 0.94),
            false
          );
        }
      }
      b.at({ x: 74, y: 0, z: 13, lean: 0.12 }, () => {
        b.ball(
          6,
          0,
          6,
          25,
          16,
          13,
          10,
          (row) => shade(bone, 0.82 + row * 0.05),
          6
        );
        for (const side of [-1, 1]) {
          b.tube(
            [
              [8, side * 14, -5],
              [32, side * 12, -9],
              [58, side * 3, -8],
            ],
            [3.4, 3, 1.6],
            6,
            bone
          );
          b.ball(14, side * 13.4, 7, 4.4, 3, 4.4, 7, rgb("#26323f"), 4);
        }
        b.tube(
          [
            [24, 0, 9],
            [42, 0, 3],
            [58, 0, -4],
          ],
          [8, 5, 2],
          7,
          shade(bone, 1.02)
        );
      });
    },
    solids: [
      { x: 80, y: 0, r: 17, z0: -8, z1: 32 },
      { x: 104, y: 0, r: 10, z0: -8, z1: 22 },
      ...Array.from({ length: 11 }, (_, k) => k + 4).flatMap((k) =>
        [-1, 1]
          .filter((side) => !(k === 8 && side > 0))
          .map((side): ModelSolid => ({
            x: -110 + k * 12,
            y: side * (26 * Math.sin(((k - 2) / 14) * Math.PI) + 5) * 0.92,
            r: 2.2,
            z0: -8,
            z1: 26,
          }))
      ),
    ],
  },
} satisfies Record<string, DeepModel>;
