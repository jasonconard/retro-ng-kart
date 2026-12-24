import { DeepBuilder, P3, Rgb, blend, rgb, shade } from "./deep-builder";
import { DEEP_PATHS, MARK_TONES, PathMark } from "./deep-layout";
import type { DeepModel, Dice } from "./deep-models";

/**
 * Ce qui raconte une histoire au grand fond, zone par zone (px, l'avant vers +x) : la
 * cloche du scaphandrier et son potager, le poteau du carrefour, la main du Dormeur, le
 * chantier de fouilles, l'étal du ferrailleur, le piano du galion, une partie de cartes,
 * la terrasse et le linge du village.
 */

const BRASS = rgb("#c9973f");
const COPPER = rgb("#a8683c");
const WOOD = rgb("#8a6244");
const PALE = rgb("#b99a70");
const IRON = rgb("#4c5763");
const STONE = rgb("#b3c1bd");
const MOSS = rgb("#5fa88a");
const PEARL = rgb("#f3e6d3");
const LAMP = rgb("#ffd98a");
const LEAF = [rgb("#5fbf5a"), rgb("#8fd05a"), rgb("#c25a7a")];

/** Les cinq chemins du carrefour, dans l'ordre de DEEP_PATHS, et leur planche */
export const SIGNS = [
  "coraux",
  "algues",
  "ruines",
  "epaves",
  "fosse",
] as const satisfies readonly PathMark[];

/** L'angle d'une planche dans la scène (x : est, y : nord), le poteau posé vers l'est */
export function signAngle(k: number): number {
  const [from, to] = DEEP_PATHS[k];
  return Math.atan2(from[1] - to[1], to[0] - from[0]);
}

/** Un piquet */
function stake(b: DeepBuilder, x: number, y: number, high: number, c = WOOD) {
  b.tube(
    [
      [x, y, -3],
      [x, y, high],
    ],
    [0.9, 0.7],
    4,
    c,
    false
  );
}

/** Une salade de mer : six feuilles couchées */
function lettuce(b: DeepBuilder, x: number, y: number, r: number, c: Rgb) {
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05;
    const at = (turn: number, d: number, z: number): P3 => [
      x + Math.cos(turn) * d,
      y + Math.sin(turn) * d,
      z,
    ];
    b.tri(
      [x, y, 0],
      at(a - 0.5, r, 3 + (k % 2)),
      at(a + 0.5, r, 3.4),
      shade(c, 0.8 + (k % 3) * 0.14)
    );
  }
}

/** Une petite table ronde en coquille, trois tabourets, une bougie */
function table(b: DeepBuilder, dice: Dice) {
  b.lathe(
    [
      [2.6, -1],
      [1.4, 5],
      [7.4, 7],
      [7.6, 8],
    ],
    9,
    (row, side) => shade(row === 0 ? WOOD : PEARL, side % 2 ? 0.86 : 1),
    true
  );
  b.lit(1, () => b.ball(0, 0, 9.6, 0.9, 0.9, 1.8, 5, LAMP, 3));
  for (let k = 0; k < 3; k++) {
    const a = k * 2.09 + dice();
    b.at({ x: Math.cos(a) * 12, y: Math.sin(a) * 12, z: -1 }, () =>
      b.lathe(
        [
          [2, 0],
          [3, 4.6],
        ],
        6,
        k % 2 ? rgb("#e89a92") : rgb("#3f9f9c")
      )
    );
    b.at({ x: Math.cos(a + 0.3) * 5, y: Math.sin(a + 0.3) * 5, z: 8 }, () =>
      b.lathe(
        [
          [1.2, 0],
          [1.7, 1.4],
        ],
        5,
        [rgb("#9ff06a"), rgb("#ff9fb4"), rgb("#8ff0e0")][k]
      )
    );
  }
}

export const DETAIL_MODELS = {
  /** Une cloche à plongeur : quelqu'un y habite, la lampe est allumée */
  cloche: {
    draw(b) {
      b.lathe(
        [
          [19, -5],
          [20, 3],
          [18, 5],
          [17.4, 20],
          [14, 30],
          [7, 36],
          [0, 37],
        ],
        12,
        (row, side) =>
          shade(
            row < 2 ? IRON : side % 4 === 1 ? COPPER : BRASS,
            0.84 + (side % 3) * 0.08
          ),
        false
      );
      // La porte ronde et ses rivets, deux hublots
      b.at({ x: 16.6, y: 0, z: 11, lean: 1.5 }, () => {
        b.lathe(
          [
            [9, -1],
            [9, 2.4],
            [7, 2.4],
          ],
          10,
          IRON,
          false
        );
        b.lit(0.85, () =>
          b.lathe(
            [
              [7.2, 1.2],
              [0, 1.4],
            ],
            10,
            rgb("#ffcf7a"),
            false
          )
        );
      });
      for (const a of [1.35, -1.35]) {
        b.at(
          {
            x: Math.cos(a) * 17,
            y: Math.sin(a) * 17,
            z: 19,
            turn: a,
            lean: 1.4,
          },
          () => {
            b.lathe(
              [
                [4.6, -1],
                [4.6, 1.2],
                [3.2, 1.2],
              ],
              8,
              IRON,
              false
            );
            b.lit(0.95, () =>
              b.lathe(
                [
                  [3.4, 0.6],
                  [0, 0.8],
                ],
                8,
                LAMP,
                false
              )
            );
          }
        );
      }
      // Le tuyau d'air, coupé : il ne sert plus à rien, il fait des bulles
      b.swaying(
        (_x, _y, z) => Math.max(0, z - 38) * 0.006,
        () =>
          b.tube(
            [
              [0, 0, 35],
              [-4, 3, 48],
              [-13, 5, 58],
              [-25, 4, 60],
              [-33, 0, 54],
            ],
            [2, 1.6, 1.6, 1.6, 1.9],
            6,
            rgb("#d9574f"),
            false
          )
      );
      // Une boîte aux lettres : la seule du fond
      stake(b, 25, 15, 11);
      b.box(25, 15, 10, 3.4, 2.4, 4, rgb("#d9574f"));
      b.box(25, 12.4, 12, 0.4, 0.3, 4.6, LAMP);
    },
    solids: [
      { x: 0, y: 0, r: 19, z0: -10, z1: 34 },
      { x: 25, y: 15, r: 3, z0: -10, z1: 14 },
    ],
  },
  /** Un potager de salades de mer, sa clôture d'arêtes */
  potager: {
    draw(b, dice) {
      b.box(0, 0, -5, 20, 13, 5.6, rgb("#7a6a4c"), rgb("#8c7a56"));
      for (let i = -2; i <= 2; i++) {
        for (let j = -1; j <= 1; j++) {
          if (dice() < 0.1) {
            continue;
          }
          b.at({ x: 0, y: 0, z: 0.6 }, () =>
            lettuce(b, i * 7.4, j * 8, 3.4 + dice(), LEAF[(j + 4) % 3])
          );
        }
      }
      for (const x of [-21, -7, 7, 21]) {
        for (const y of [-14, 14]) {
          stake(b, x, y, 6 + dice() * 2, PEARL);
        }
      }
      for (const y of [-14, 14]) {
        b.box(0, y, 4, 21, 0.4, 0.8, PEARL);
      }
    },
    solids: [{ x: 0, y: 0, r: 25, z0: -10, z1: 6, box: [21, 14, 0] }],
  },
  /** Le poteau du carrefour : une planche par chemin, de la couleur de ses balises */
  poteau: {
    draw(b) {
      b.lathe(
        [
          [9, -4],
          [8, 3],
          [3, 5],
        ],
        8,
        (_row, side) => shade(blend(STONE, MOSS, 0.3), side % 2 ? 0.86 : 1)
      );
      b.tube(
        [
          [0, 0, 2],
          [0.6, 0, 34],
          [0, 0, 66],
        ],
        [2.2, 1.9, 1.5],
        6,
        WOOD
      );
      for (const [k, mark] of SIGNS.entries()) {
        const [pale, deep] = MARK_TONES[mark].map((hex) => rgb(hex));
        b.at({ x: 0, y: 0, z: 58 - k * 8.6, turn: signAngle(k) }, () => {
          b.lit(0.55, () => {
            b.box(11, 0, 0, 11, 0.9, 6, deep, pale);
            for (const [y, side] of [
              [0.9, 1],
              [-0.9, -1],
            ]) {
              const tip: P3 = [31, 0, 3];
              const low: P3 = [22, y, -1.6];
              const top: P3 = [22, y, 7.6];
              if (side > 0) {
                b.tri(low, top, tip, deep);
              } else {
                b.tri(top, low, tip, deep);
              }
            }
          });
          b.lit(0.9, () => b.box(13, 0, 2.2, 6, 1.1, 1.6, pale));
        });
      }
      b.lit(1, () => b.ball(0, 0, 69, 3, 3, 3.6, 7, LAMP, 5));
    },
    solids: [
      { x: 0, y: 0, r: 8, z0: -10, z1: 4 },
      { x: 0, y: 0, r: 2.5, z0: 4, z1: 70 },
    ],
  },
  /** La main du Dormeur : elle sort du sable, la paume ouverte, un nid dedans */
  main: {
    draw(b) {
      const c = blend(STONE, MOSS, 0.16);
      b.tube(
        [
          [-6, 0, -12],
          [-2, 0, 4],
          [0, 0, 15],
        ],
        [9, 9, 13],
        8,
        (k, side) => shade(c, 0.82 + ((k + side) % 2) * 0.12)
      );
      for (const [y, long, bend] of [
        [-10.5, 13, 0.1],
        [-3.6, 17, 0],
        [3.6, 16, 0],
        [10.5, 12, -0.1],
      ]) {
        b.tube(
          [
            [-7, y, 13],
            [-13, y * 1.12, 13 + long * 0.55],
            [-9, y * (1.12 + bend), 13 + long],
          ],
          [3.4, 3, 2],
          6,
          (k, side) => shade(c, 0.88 + ((k + side) % 2) * 0.12)
        );
      }
      b.tube(
        [
          [3, 11, 11],
          [9, 16, 17],
          [9, 15, 25],
        ],
        [3.8, 3.2, 2.1],
        6,
        shade(c, 0.96)
      );
      // Le nid : des algues, trois œufs de raie qui luisent
      b.lathe(
        [
          [9, 14],
          [10, 18],
          [6, 16.6],
          [0, 16],
        ],
        9,
        (_row, side) => shade(rgb("#6f9f4a"), side % 2 ? 0.8 : 1.05),
        false
      );
      b.lit(0.7, () => {
        for (const [x, y] of [
          [-2, -2],
          [3, 0],
          [-1, 3],
        ]) {
          b.ball(x, y, 18.4, 2, 2, 2.6, 6, rgb("#ffe3a8"), 4);
        }
      });
    },
    solids: [{ x: -3, y: 0, r: 14, z0: -14, z1: 28 }],
  },
  /** Le chantier de la professeure : un carré de ficelle, une fosse, des trouvailles */
  fouille: {
    draw(b, dice) {
      const dug = rgb("#77705a");
      b.quad(
        [-16, -11, 0.5],
        [16, -11, 0.5],
        [16, 11, 0.5],
        [-16, 11, 0.5],
        dug
      );
      for (const y of [-12, 12]) {
        b.box(0, y, -3, 17, 1.6, 4.4, shade(dug, 1.25));
      }
      for (const x of [-18, 0, 18]) {
        for (const y of [-14, 14]) {
          stake(b, x, y, 9, rgb("#e0c27a"));
        }
      }
      for (const y of [-14, 14]) {
        b.box(0, y, 7.6, 18, 0.25, 0.5, PEARL);
      }
      for (const x of [-18, 0, 18]) {
        b.box(x, 0, 7.6, 0.25, 14, 0.5, PEARL);
      }
      // Ce qu'elle a trouvé : un bout de mosaïque, un bras de statue, une amphore
      for (let k = 0; k < 8; k++) {
        const x = -14 + (k % 4) * 4;
        const y = -8 + Math.floor(k / 4) * 4;
        b.quad(
          [x, y, 0.9],
          [x + 3.4, y, 0.9],
          [x + 3.4, y + 3.4, 0.9],
          [x, y + 3.4, 0.9],
          [rgb("#2f7fb0"), rgb("#efe8d2"), rgb("#f0b83f")][
            Math.floor(dice() * 3)
          ]
        );
      }
      b.tube(
        [
          [4, 5, 0],
          [10, 3, 3],
          [15, 5, 2],
        ],
        [2.4, 2, 1.4],
        6,
        STONE
      );
      // Sa caisse, sa lanterne, son drapeau
      b.box(27, -8, -2, 5, 7, 8, PALE);
      b.lit(1, () => b.ball(27, -4, 8, 1.7, 1.7, 2.2, 6, LAMP, 4));
      stake(b, 18, 14, 20, rgb("#e0c27a"));
      b.swaying(
        (x) => Math.max(0, x - 18) * 0.012,
        () => b.tri([18, 14, 20], [18, 14, 13], [29, 14, 16.6], rgb("#e07a3a"))
      );
    },
    solids: [{ x: 27, y: -8, r: 8, z0: -5, z1: 7, box: [5, 7, 0] }],
  },
  /** L'étal du ferrailleur : tout ce qui coule est à lui, trié par taille */
  etal: {
    draw(b, dice) {
      for (const y of [-17, 17]) {
        b.at({ x: 0, y, z: 0 }, () =>
          b.lathe(
            [
              [4.4, -2],
              [5.4, 4],
              [4.4, 9],
            ],
            7,
            (_row, side) => shade(WOOD, side % 2 ? 0.85 : 1.05)
          )
        );
        stake(b, -7, y * 1.35, 34);
      }
      b.box(0, 0, 9, 6.5, 26, 1.8, PALE);
      // Dessus : une hélice, un volant, des bouteilles, une horloge arrêtée
      b.at({ x: 0, y: -18, z: 11.4 }, () => {
        for (let k = 0; k < 3; k++) {
          b.at({ x: 0, y: 0, z: 0, turn: k * 2.09 }, () =>
            b.quad(
              [0, -1, 0],
              [7, -2.6, 1.6],
              [7.6, 2, 0.4],
              [0, 1, 0.6],
              BRASS
            )
          );
        }
      });
      b.at({ x: 0, y: -5, z: 14, lean: 0.9 }, () =>
        b.lathe(
          [
            [4.6, 0],
            [4.6, 1],
            [3.4, 1],
            [3.4, 0],
          ],
          9,
          IRON,
          false
        )
      );
      for (const [k, y] of [4, 8, 12].entries()) {
        b.lit(0.45, () =>
          b.at({ x: dice() * 3 - 1, y, z: 10.8 }, () =>
            b.lathe(
              [
                [1.7, 0],
                [1.7, 4],
                [0.6, 6],
                [0.6, 7.6],
              ],
              6,
              [rgb("#5fd08a"), rgb("#6fd8ff"), rgb("#ffb46b")][k]
            )
          )
        );
      }
      b.at({ x: 0, y: 20, z: 15.4, lean: 1.4 }, () => {
        b.lathe(
          [
            [4.6, -1],
            [4.6, 1],
          ],
          9,
          BRASS
        );
        b.box(0, 0, 1, 0.4, 3, 0.4, IRON);
      });
      // Une corde de fanions, un toit de voile
      b.swaying(
        (_x, _y, z) => Math.max(0, 34 - z) * 0.006,
        () => {
          for (let k = 0; k < 6; k++) {
            const y = -20 + k * 8;
            b.tri(
              [-7, y - 3, 33],
              [-7, y + 3, 33],
              [-7, y, 26],
              [rgb("#d9574f"), PEARL, rgb("#3f9f9c")][k % 3]
            );
          }
        }
      );
      b.box(-7, 0, 33, 0.4, 23, 0.6, PEARL);
      // Le tas de derrière : des pneus, un tuyau
      for (const [x, y, z] of [
        [-19, -9, 0],
        [-18, -10, 3.4],
        [-20, 6, 0],
      ]) {
        b.at({ x, y, z }, () =>
          b.lathe(
            [
              [5.4, 0],
              [5.4, 3],
              [3, 3],
              [3, 0],
            ],
            8,
            rgb("#2f343d"),
            false
          )
        );
      }
    },
    solids: [
      { x: 0, y: 0, r: 26, z0: -10, z1: 11, box: [7, 26, 0] },
      { x: -19, y: -9, r: 6, z0: -10, z1: 6 },
      { x: -20, y: 6, r: 6, z0: -10, z1: 3 },
    ],
  },
  /** Le piano du galion, enfoncé d'un pied : le capitaine n'a pas voulu partir sans */
  piano: {
    draw(b) {
      const black = rgb("#3a2f3f");
      b.at({ x: 0, y: 0, z: 4, lean: 0.12, roll: 0.1 }, () => {
        const rim: [number, number][] = [
          [9, -13],
          [9, 13],
          [-4, 13],
          [-11, 6],
          [-19, 1],
          [-22, -6],
          [-19, -13],
        ];
        for (const [k, [x, y]] of rim.entries()) {
          const [p, q] = rim[(k + 1) % rim.length];
          b.quad([x, y, 0], [p, q, 0], [p, q, 6], [x, y, 6], shade(black, 1.2));
          b.tri([0, 0, 6], [x, y, 6], [p, q, 6], rgb("#b98a3e"));
          b.tri([0, 0, 0], [p, q, 0], [x, y, 0], black);
        }
        // Le couvercle levé, le clavier, deux touches manquent
        b.quad([9, -13, 6], [-19, -13, 6], [-17, -9, 24], [6, -8, 25], black);
        b.box(12, 0, 0, 3, 13, 3, black);
        for (let k = 0; k < 12; k++) {
          if (k === 4 || k === 9) {
            continue;
          }
          const y = -11.5 + k * 2.1;
          b.quad(
            [9.4, y, 3.3],
            [14.6, y, 3.3],
            [14.6, y + 1.7, 3.3],
            [9.4, y + 1.7, 3.3],
            PEARL
          );
        }
        for (const [x, y] of [
          [6, -10],
          [6, 10],
          [-17, -7],
        ]) {
          b.box(x, y, -12, 1.2, 1.2, 12, black);
        }
      });
      // Son tabouret
      b.at({ x: 25, y: 1, z: -1 }, () =>
        b.lathe(
          [
            [2, 0],
            [1.4, 5],
            [4.4, 6],
            [4.4, 7.4],
          ],
          8,
          (row) => (row > 1 ? rgb("#b8474f") : black)
        )
      );
    },
    solids: [{ x: -4, y: 0, r: 22, z0: -10, z1: 14, box: [18, 13, 0] }],
  },
  /** La vaisselle du bord, semée de la coque au coffre */
  vaisselle: {
    draw(b, dice) {
      for (let k = 0; k < 4; k++) {
        b.at(
          {
            x: -14 + k * 9 + dice() * 4,
            y: (dice() - 0.5) * 12,
            z: 0.4,
            lean: dice() * 0.9,
            turn: dice() * 6,
          },
          () =>
            b.lathe(
              [
                [1.6, 0],
                [3.4, 0.9],
                [1.8, 0.5],
                [0, 0.5],
              ],
              8,
              (row) => (row === 1 ? rgb("#6fa8d8") : PEARL),
              false
            )
        );
      }
    },
  },
  /** Une partie de cartes laissée en plan, près du sous-marin : trois mains, un as */
  cartes: {
    draw(b, dice) {
      b.box(0, 0, -2, 6.4, 6.4, 9, PALE, shade(PALE, 1.1));
      const inks = [PEARL, rgb("#d9574f"), PEARL, rgb("#3a6ea8")];
      for (let hand = 0; hand < 3; hand++) {
        const a = hand * 2.09;
        for (let k = 0; k < 3; k++) {
          b.at(
            {
              x: Math.cos(a) * 3.6,
              y: Math.sin(a) * 3.6,
              z: 7.3 + k * 0.12,
              turn: a + (k - 1) * 0.45,
            },
            () =>
              b.quad(
                [-1.6, -1, 0],
                [1.6, -1, 0],
                [1.6, 1, 0],
                [-1.6, 1, 0],
                inks[Math.floor(dice() * 4)]
              )
          );
        }
        b.at(
          { x: Math.cos(a + 0.6) * 14, y: Math.sin(a + 0.6) * 14, z: -1.4 },
          () =>
            b.lathe(
              [
                [3.4, 0],
                [3.4, 5],
              ],
              7,
              IRON
            )
        );
      }
      b.lit(1, () => b.ball(0, 0, 9, 1.3, 1.3, 1.9, 5, LAMP, 3));
    },
    solids: [{ x: 0, y: 0, r: 8, z0: -5, z1: 8, box: [6, 6, 0] }],
  },
  /** Une table de la terrasse du village */
  terrasse: {
    draw: table,
    solids: [{ x: 0, y: 0, r: 7, z0: -5, z1: 9 }],
  },
  /** Une corde à linge : huit chaussettes, toutes au même poulpe */
  linge: {
    draw(b) {
      for (const y of [-24, 24]) {
        stake(b, 0, y, 27);
      }
      const at = (y: number) => 25 - 3 * (1 - (y / 24) ** 2);
      for (let k = 0; k < 6; k++) {
        const y = -24 + k * 8;
        b.tri(
          [0, y, at(y)],
          [0, y + 8, at(y + 8)],
          [0, y + 4, at(y + 4) - 0.6],
          PEARL
        );
      }
      b.swaying(
        (_x, _y, z) => Math.max(0, 24 - z) * 0.012,
        () => {
          for (let k = 0; k < 8; k++) {
            const y = -19 + k * 5.4;
            const z = at(y);
            const c = [
              rgb("#e0728f"),
              rgb("#8ff0e0"),
              rgb("#ffd98a"),
              rgb("#a678d8"),
            ][k % 4];
            b.quad(
              [0, y, z],
              [0, y + 2.6, z],
              [0, y + 2.6, z - 7],
              [0, y, z - 7],
              c
            );
            b.quad(
              [0, y, z - 7],
              [0, y + 2.6, z - 7],
              [3.6, y + 2.6, z - 9.6],
              [3.6, y, z - 9.6],
              shade(c, 0.8)
            );
          }
        }
      );
    },
    solids: [
      { x: 0, y: -24, r: 1.5, z0: -5, z1: 27 },
      { x: 0, y: 24, r: 1.5, z0: -5, z1: 27 },
    ],
  },
} satisfies Record<string, DeepModel>;
