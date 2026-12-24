import { DeepBuilder, P3, Rgb, blend, rgb, shade } from "./deep-builder";
import type { DeepModel, Dice, ModelSolid } from "./deep-models";

/** Les ruines englouties : un temple, ses colonnes, ses statues, sa mosaïque (px) */

const MARBLE = [rgb("#c9d3cf"), rgb("#b9c6c6"), rgb("#d6dccf")];
const ALGAE = rgb("#5fa88a");
const GOLD = rgb("#e0b04a");
const RUNE = rgb("#6ff5e6");

/** Le parvis du temple : ses marches (demi-côtés de la plus haute, leur hauteur) */
export const TEMPLE = {
  hx: 86,
  hy: 58,
  steps: 4,
  rise: 2.8,
  tread: 6,
} as const;
export const TEMPLE_TOP = TEMPLE.steps * TEMPLE.rise;
const COLUMN_HIGH = 50;

const marble = (dice: Dice) => MARBLE[Math.floor(dice() * MARBLE.length)];

/** Une colonne cannelée de z0 à z0 + high ; brisée : sans chapiteau */
function column(b: DeepBuilder, dice: Dice, high: number, broken = false) {
  const c = marble(dice);
  b.box(0, 0, -2, 5.6, 5.6, 4.5, shade(c, 0.9));
  const rows: [number, number][] = [
    [4.4, 2.5],
    [4, high * 0.33],
    [3.8, high * 0.66],
    [3.5, broken ? high : high - 4],
  ];
  b.lathe(rows, 10, (row, side) =>
    shade(blend(c, ALGAE, row === 0 ? 0.35 : 0.08), side % 2 ? 0.8 : 1.05)
  );
  if (broken) {
    b.tri([-3, -2, high], [3, -1, high], [0.5, 2, high + 4], shade(c, 0.95));
  } else {
    b.lathe(
      [
        [3.6, high - 4],
        [5.4, high - 1.4],
        [5.4, high],
      ],
      10,
      shade(c, 1.06)
    );
  }
}

const COLUMN_X = [-74, -45, -16, 16, 45, 74];
const COLUMN_Y = [-48, -16, 16, 48];
/** Les colonnes du temple : debout, brisées (leur hauteur), à l'avant (−y) et autour */
const TEMPLE_COLUMNS: [x: number, y: number, high: number][] = [];
for (const [i, x] of COLUMN_X.entries()) {
  for (const [j, y] of COLUMN_Y.entries()) {
    const edge = i === 0 || i === 5 || j === 0 || j === 3;
    if (!edge || (j === 3 && i === 4)) {
      continue;
    }
    const broken = (i === 5 && j > 0) || (i === 4 && j === 0);
    TEMPLE_COLUMNS.push([x, y, broken ? 14 + ((i * 7 + j * 11) % 20) : 50]);
  }
}

const templeSolids: ModelSolid[] = TEMPLE_COLUMNS.map(([x, y, high]) => ({
  x,
  y,
  r: 5,
  z0: 0,
  z1: TEMPLE_TOP + high,
}));

export const RUIN_MODELS = {
  temple: {
    draw(b, dice) {
      const { hx, hy, steps, rise, tread } = TEMPLE;
      for (let k = 0; k < steps; k++) {
        const out = (steps - 1 - k) * tread;
        b.box(
          0,
          0,
          k === 0 ? -14 : k * rise,
          hx + out,
          hy + out,
          k === 0 ? 14 + rise : rise,
          shade(MARBLE[1], 0.82 + k * 0.05),
          shade(blend(MARBLE[0], ALGAE, 0.14), 0.94 + k * 0.03)
        );
      }
      // Le dallage de la salle, un damier usé
      for (let i = -5; i < 5; i++) {
        for (let j = -3; j < 3; j++) {
          if (dice() < 0.12) {
            continue;
          }
          const x = i * 15 + 7.5;
          const y = j * 15 + 7.5;
          const c = (i + j) % 2 ? rgb("#7fb0b5") : rgb("#dfe0cf");
          const z = TEMPLE_TOP + 0.3;
          b.quad(
            [x - 7, y - 7, z],
            [x + 7, y - 7, z],
            [x + 7, y + 7, z],
            [x - 7, y + 7, z],
            shade(c, 0.9 + dice() * 0.16)
          );
        }
      }
      for (const [x, y, high] of TEMPLE_COLUMNS) {
        b.at({ x, y, z: TEMPLE_TOP, turn: dice() * 6 }, () =>
          column(b, dice, high, high < COLUMN_HIGH)
        );
      }
      const top = TEMPLE_TOP + COLUMN_HIGH;
      // L'entablement : ce qu'il en reste
      for (const [x0, x1, y] of [
        [-80, 38, -48],
        [-80, 22, 48],
      ]) {
        b.box((x0 + x1) / 2, y, top, (x1 - x0) / 2, 6.5, 7, MARBLE[0]);
        b.box(
          (x0 + x1) / 2,
          y,
          top + 7,
          (x1 - x0) / 2 + 1,
          8,
          2.5,
          shade(MARBLE[2], 1.02)
        );
        for (let x = x0 + 8; x < x1 - 4; x += 13) {
          b.box(
            x,
            y + (y < 0 ? -6.8 : 6.8),
            top + 1,
            3.6,
            0.6,
            5,
            shade(ALGAE, 1.1)
          );
        }
      }
      b.box(-74, 0, top, 6.5, 48, 7, shade(MARBLE[1], 0.95));
      // Le fronton de l'avant, une moitié tombée ; son œil doré
      const z = top + 9.5;
      b.tri([-81, -52, z], [36, -52, z], [-10, -52, z + 26], MARBLE[0]);
      b.tri(
        [-81, -44, z],
        [-10, -44, z + 26],
        [36, -44, z],
        shade(MARBLE[0], 0.8)
      );
      b.quad(
        [-81, -52, z],
        [-10, -52, z + 26],
        [-10, -44, z + 26],
        [-81, -44, z],
        shade(MARBLE[2], 1.05)
      );
      b.quad(
        [-10, -52, z + 26],
        [36, -52, z],
        [36, -44, z],
        [-10, -44, z + 26],
        MARBLE[1]
      );
      b.lit(0.55, () => {
        b.at({ x: -14, y: -52.6, z: z + 10, roll: Math.PI / 2 }, () =>
          b.lathe(
            [
              [7, 0],
              [6, 0.8],
              [0, 0.9],
            ],
            12,
            GOLD
          )
        );
        b.at({ x: -14, y: -53.6, z: z + 10, roll: Math.PI / 2 }, () =>
          b.lathe(
            [
              [2.8, 0],
              [0, 0.6],
            ],
            10,
            RUNE
          )
        );
      });
      // Une dalle du toit, tombée en travers des colonnes de l'est
      b.at(
        { x: 52, y: 14, z: TEMPLE_TOP + 9, turn: 0.4, lean: 0.42, roll: 0.1 },
        () => b.box(0, 0, 0, 27, 20, 4, shade(MARBLE[1], 0.9))
      );
      // L'autel, au fond ; ses runes luisent
      b.box(0, 34, TEMPLE_TOP, 17, 6, 11, shade(MARBLE[2], 0.96));
      b.lit(1, () => {
        for (let k = -2; k <= 2; k++) {
          b.box(k * 6, 27.8, TEMPLE_TOP + 3, 1.2, 0.3, 5, RUNE);
        }
      });
    },
    solids: [
      ...templeSolids,
      { x: 0, y: 34, r: 18, z0: 0, z1: TEMPLE_TOP + 11, box: [17, 6, 0] },
      { x: 52, y: 14, r: 30, z0: 8, z1: TEMPLE_TOP + 22, box: [22, 17, 0.4] },
      {
        x: -21,
        y: -48,
        r: 60,
        z0: TEMPLE_TOP + 50,
        z1: TEMPLE_TOP + 70,
        box: [59, 7, 0],
      },
      {
        x: -29,
        y: 48,
        r: 52,
        z0: TEMPLE_TOP + 50,
        z1: TEMPLE_TOP + 60,
        box: [51, 7, 0],
      },
      {
        x: -74,
        y: 0,
        r: 48,
        z0: TEMPLE_TOP + 50,
        z1: TEMPLE_TOP + 58,
        box: [7, 48, 0],
      },
    ],
  },
  colonne: {
    draw(b, dice) {
      column(b, dice, 46);
    },
    solids: [{ x: 0, y: 0, r: 5, z0: -10, z1: 46 }],
  },
  "colonne-brisee": {
    draw(b, dice) {
      column(b, dice, 12 + dice() * 16, true);
      b.at({ x: 15, y: 5, z: 3.4, turn: dice() * 6, lean: Math.PI / 2 }, () =>
        b.lathe(
          [
            [3.8, -7],
            [3.8, 7],
          ],
          10,
          (_row, side) => shade(MARBLE[1], side % 2 ? 0.8 : 1)
        )
      );
    },
    solids: [{ x: 0, y: 0, r: 5, z0: -10, z1: 20 }],
  },
  /** Une grande arche de pierre : une porte de l'ancienne ville */
  porte: {
    draw(b, dice) {
      const c = marble(dice);
      for (const side of [-1, 1]) {
        b.box(side * 33, 0, -8, 8, 7, 60, shade(blend(c, ALGAE, 0.15), 0.92));
        b.box(side * 33, 0, 50, 10, 9, 5, shade(c, 1.05));
      }
      const n = 9;
      const p = (k: number, r: number, y: number): P3 => {
        const a = Math.PI - (k / n) * Math.PI;
        return [Math.cos(a) * r, y, 55 + Math.sin(a) * r * 0.9];
      };
      for (let k = 0; k < n; k++) {
        if (k === 6) {
          continue;
        }
        const tone = shade(c, 0.86 + (k % 2) * 0.16);
        b.quad(
          p(k, 25, -7),
          p(k + 1, 25, -7),
          p(k + 1, 41, -7),
          p(k, 41, -7),
          tone
        );
        b.quad(
          p(k, 41, 7),
          p(k + 1, 41, 7),
          p(k + 1, 25, 7),
          p(k, 25, 7),
          tone
        );
        b.quad(
          p(k, 41, -7),
          p(k + 1, 41, -7),
          p(k + 1, 41, 7),
          p(k, 41, 7),
          shade(blend(tone, ALGAE, 0.4), 1.08)
        );
        b.quad(
          p(k, 25, 7),
          p(k + 1, 25, 7),
          p(k + 1, 25, -7),
          p(k, 25, -7),
          shade(tone, 0.7)
        );
      }
      b.lit(0.9, () => b.box(0, -7.6, 87, 3, 0.6, 7, RUNE));
    },
    solids: [
      { x: -33, y: 0, r: 11, z0: -10, z1: 60, box: [9, 8, 0] },
      { x: 33, y: 0, r: 11, z0: -10, z1: 60, box: [9, 8, 0] },
      { x: 0, y: 0, r: 34, z0: 76, z1: 94, box: [34, 7, 0] },
    ],
  },
  /** Un hippocampe de pierre sur son socle : il garde l'allée, tourné vers +x */
  statue: {
    draw(b, dice) {
      const c = blend(marble(dice), ALGAE, 0.12);
      b.box(0, 0, -6, 11, 11, 15, shade(c, 0.86));
      b.box(0, 0, 9, 9, 9, 2.4, c);
      b.tube(
        [
          [5, 0, 12],
          [-3, 0, 13],
          [-5, 0, 19],
          [0, 0, 26],
          [4, 0, 35],
          [2, 0, 44],
          [-1, 0, 49],
        ],
        [1.4, 2.4, 3.6, 5.4, 6.2, 4.6, 4],
        8,
        (k, side) => shade(c, 0.82 + ((k + side) % 2) * 0.16)
      );
      b.tube(
        [
          [0, 0, 50],
          [6, 0, 49],
          [12, 0, 46],
        ],
        [4.4, 2.6, 1.8],
        7,
        c
      );
      for (let k = 0; k < 5; k++) {
        b.tri(
          [-3 - k * 0.4, -1, 52 - k * 6],
          [-3 - k * 0.4, 1, 48 - k * 6],
          [-9, 0, 53 - k * 6],
          shade(c, 1.05)
        );
      }
      b.lit(0.9, () => {
        b.ball(3, -3.6, 51, 1.1, 0.8, 1.1, 5, RUNE, 3);
        b.ball(3, 3.6, 51, 1.1, 0.8, 1.1, 5, RUNE, 3);
      });
    },
    solids: [{ x: 0, y: 0, r: 13, z0: -10, z1: 52, box: [11, 11, 0] }],
  },
  /** Un visage géant, à moitié enfoui, tourné vers +x ; il dort */
  visage: {
    draw(b) {
      const c = blend(MARBLE[1], ALGAE, 0.16);
      b.ball(
        0,
        0,
        16,
        34,
        30,
        40,
        14,
        (row, side) => shade(c, 0.82 + ((row * 2 + side) % 3) * 0.08),
        10
      );
      b.tube(
        [
          [29, 0, 34],
          [38, 0, 20],
          [34, 0, 15],
        ],
        [3, 6, 4],
        6,
        shade(c, 1.08)
      );
      for (const side of [-1, 1]) {
        b.tube(
          [
            [27, side * 6, 37],
            [28, side * 13, 38],
            [23, side * 20, 34],
          ],
          [1.6, 2, 1],
          5,
          shade(c, 0.62)
        );
        b.tube(
          [
            [30, side * 5, 43],
            [29, side * 14, 45],
            [23, side * 22, 41],
          ],
          [2, 2.6, 1.6],
          5,
          shade(c, 1.05)
        );
        b.at({ x: 0, y: side * 30, z: 24 }, () =>
          b.ball(0, 0, 0, 7, 3, 10, 8, shade(c, 0.95), 5)
        );
      }
      b.tube(
        [
          [33, -10, 6],
          [36, 0, 4],
          [33, 10, 6],
        ],
        [2, 3, 2],
        6,
        shade(c, 0.72)
      );
      // Sa couronne de coquillages
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * 6.2832;
        b.at({ x: Math.cos(a) * 21, y: Math.sin(a) * 19, z: 47 }, () =>
          b.lathe(
            [
              [4.6, 0],
              [3, 7],
              [0, 15],
            ],
            6,
            (row) => shade(GOLD, 0.8 + row * 0.2)
          )
        );
      }
    },
    solids: [{ x: 0, y: 0, r: 32, z0: -20, z1: 54 }],
  },
  /** La grande mosaïque : un soleil et sa ronde de poissons */
  mosaique: {
    draw(b, dice) {
      const inks = {
        s: rgb("#f0b83f"),
        o: rgb("#e07a3a"),
        b: rgb("#2f7fb0"),
        c: rgb("#6fd0d0"),
        w: rgb("#efe8d2"),
        r: rgb("#b8474f"),
      };
      const cells = 40;
      const z = 0.7;
      const rings = [6, 13, 20, 27, 34, 41, 48, 55, 62, 69, 76];
      const paint = (ring: number, k: number): Rgb => {
        if (ring < 2) {
          return inks.s;
        }
        if (ring < 5) {
          const ray = k % 5;
          return ray === 2 || (ring < 4 && (ray === 1 || ray === 3))
            ? inks.o
            : inks.w;
        }
        if (ring === 5 || ring === 9) {
          return k % 2 ? inks.b : inks.c;
        }
        // (huit poissons qui se suivent)
        const f = k % 5;
        const row = ring - 6;
        const body =
          (row === 1 && f < 4) ||
          ((row === 0 || row === 2) && (f === 1 || f === 2 || f === 4));
        return body ? inks.r : inks.w;
      };
      for (let ring = 0; ring + 1 < rings.length; ring++) {
        for (let k = 0; k < cells; k++) {
          if (dice() < 0.05) {
            continue;
          }
          const p = (r: number, j: number, inset: number): P3 => {
            const a = ((j + inset) / cells) * 6.2832;
            return [Math.cos(a) * r, Math.sin(a) * r, z];
          };
          const r0 = rings[ring] + 0.5;
          const r1 = rings[ring + 1] - 0.5;
          b.quad(
            p(r0, k, 0.06),
            p(r1, k, 0.03),
            p(r1, k + 1, -0.03),
            p(r0, k + 1, -0.06),
            shade(paint(ring, k), 0.86 + dice() * 0.22)
          );
        }
      }
      b.lathe(
        [
          [80, -4],
          [80, 1.4],
          [76.5, 1.4],
          [76.5, 0],
        ],
        40,
        (_row, side) => shade(MARBLE[1], side % 4 ? 0.95 : 0.75),
        false
      );
      b.lathe(
        [
          [5.6, 0.4],
          [5, 1.6],
          [0, 2],
        ],
        12,
        inks.o
      );
    },
  },
  /** Un pan de mur, ses fenêtres vides */
  mur: {
    draw(b, dice) {
      const c = blend(marble(dice), ALGAE, 0.1);
      for (let k = -2; k <= 2; k++) {
        const high = 32 - Math.abs(k + 0.6) * 7 + dice() * 6;
        if (k === 0) {
          b.box(0, 0, -6, 8, 4, 16, c);
          b.box(0, 0, 25, 8, 4, 5, shade(c, 1.05));
        } else {
          b.box(k * 16, 0, -6, 8, 4, high, shade(c, 0.88 + dice() * 0.16));
        }
      }
    },
    solids: [{ x: 0, y: 0, r: 41, z0: -10, z1: 26, box: [40, 4, 0] }],
  },
  amphore: {
    draw(b, dice) {
      const c = blend(rgb("#c7774a"), rgb("#8f5d4a"), dice());
      const down = dice() < 0.5;
      b.at({ x: 0, y: 0, z: down ? 4.5 : -1, lean: down ? 1.45 : 0.12 }, () => {
        b.lathe(
          [
            [1.6, 0],
            [4.8, 6],
            [5, 9],
            [2.2, 13.5],
            [2.9, 16],
            [1.8, 15],
          ],
          9,
          (row) =>
            row === 1
              ? shade(rgb("#ead9b0"), 0.95)
              : shade(c, 0.85 + row * 0.06),
          false
        );
      });
    },
  },
  /** Une stèle gravée : une flèche de runes vers +x (l'indice du village) */
  stele: {
    draw(b, dice) {
      const c = blend(marble(dice), ALGAE, 0.1);
      b.box(0, 0, -5, 9, 3, 25, c);
      b.lathe([[0, 19]], 3, c, false);
      b.box(0, 0, 20, 7, 3, 4, shade(c, 1.05));
      b.lit(1, () => {
        for (const y of [-3.4, 3.4]) {
          b.box(-1, y, 12, 5, 0.3, 1.3, RUNE);
          b.box(3.4, y, 10.4, 1, 0.3, 4.5, RUNE);
          b.box(5.2, y, 11.6, 1, 0.3, 2.1, RUNE);
          b.box(-3.4, y, 4, 1.5, 0.3, 1.5, RUNE);
          b.box(0.6, y, 4, 1.5, 0.3, 1.5, RUNE);
        }
      });
    },
    solids: [{ x: 0, y: 0, r: 10, z0: -10, z1: 24, box: [9, 3, 0] }],
  },
  /** Un puits rond */
  puits: {
    draw(b) {
      b.lathe(
        [
          [20, -6],
          [20, 9],
          [15.5, 9],
          [15.5, 0],
        ],
        14,
        (_row, side) => shade(MARBLE[1], side % 2 ? 0.9 : 1.04),
        false
      );
      b.lit(0.8, () =>
        b.lathe(
          [
            [15.5, 1],
            [0, 1],
          ],
          14,
          rgb("#2fb7c9"),
          false
        )
      );
    },
    solids: [{ x: 0, y: 0, r: 18, z0: -10, z1: 9 }],
  },
} satisfies Record<string, DeepModel>;
