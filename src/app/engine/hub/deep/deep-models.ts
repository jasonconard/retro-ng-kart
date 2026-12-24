import { DeepBuilder, P3, Rgb, blend, rgb, shade } from "./deep-builder";
import { MARK_TONES, PATH_MARKS_ALL, PathMark } from "./deep-layout";

/**
 * La vie du grand fond, sculptée à la main : les coraux, les algues, les éponges, les
 * roches, les plantes lumineuses. Un modèle est debout sur z = 0, en px de carte (3,5 px
 * le mètre) ; `dice` : son propre hasard (les branches jamais deux fois les mêmes).
 */

export type Dice = () => number;

/** Un décor plein d'un modèle (px du modèle, z depuis son pied) */
export interface ModelSolid {
  x: number;
  y: number;
  r: number;
  z0: number;
  z1: number;
  /** Un pavé : ses demi-côtés, son angle (l'est vers le nord) */
  box?: readonly [number, number, number];
}

export interface DeepModel {
  draw(b: DeepBuilder, dice: Dice): void;
  solids?: readonly ModelSolid[];
}

const CORAL = [
  "#ff6f91",
  "#ff9a4d",
  "#ffd166",
  "#a87bff",
  "#3fd6c2",
  "#f0566a",
  "#ff8fd0",
].map((hex) => rgb(hex));
const pick = <T>(list: readonly T[], dice: Dice): T =>
  list[Math.floor(dice() * list.length) % list.length];
const post = (r: number, z1: number, x = 0, y = 0, z0 = -30): ModelSolid => ({
  x,
  y,
  r,
  z0,
  z1,
});

const ROCK = [rgb("#5d6f86"), rgb("#6b7f92"), rgb("#546478")];
const MOSS = rgb("#4f9a7d");
const KELP = [rgb("#4c9b3f"), rgb("#6fb23f"), rgb("#357d4c")];

/** Une branche de corail : elle se divise en montant */
function branch(
  b: DeepBuilder,
  dice: Dice,
  from: P3,
  way: P3,
  long: number,
  r: number,
  depth: number,
  color: Rgb
) {
  const to: P3 = [
    from[0] + way[0] * long,
    from[1] + way[1] * long,
    from[2] + way[2] * long,
  ];
  const tip = depth === 0;
  b.tube([from, to], [r, r * (tip ? 0.62 : 0.75)], 4, color, false);
  if (tip) {
    // (un bout arrondi : une petite pointe claire)
    const end: P3 = [
      to[0] + way[0] * r * 1.5,
      to[1] + way[1] * r * 1.5,
      to[2] + way[2] * r * 1.5,
    ];
    b.tube([to, end], [r * 0.85, r * 0.3], 4, shade(color, 1.35), true);
    return;
  }
  const count = depth > 1 ? 3 : 2;
  const spin = dice() * 6.28;
  for (let k = 0; k < count; k++) {
    const a = spin + (k / count) * 6.28 + dice() * 0.6;
    const open = 0.55 + dice() * 0.35;
    const next: P3 = [
      way[0] * 0.6 + Math.cos(a) * open,
      way[1] * 0.6 + Math.sin(a) * open,
      Math.max(0.35, way[2] * 0.8),
    ];
    const n = Math.hypot(...next);
    branch(
      b,
      dice,
      to,
      [next[0] / n, next[1] / n, next[2] / n],
      long * (0.68 + dice() * 0.2),
      r * 0.72,
      depth - 1,
      color
    );
  }
}

/** Un rocher : une boule cabossée, moussue dessus */
function stone(
  b: DeepBuilder,
  dice: Dice,
  r: number,
  high: number,
  top: Rgb = MOSS,
  sides = 8,
  rows = 5
) {
  const base = pick(ROCK, dice);
  const bumps = Array.from(
    { length: sides * (rows + 1) },
    () => 0.8 + dice() * 0.36
  );
  const p = (row: number, side: number): P3 => {
    const k = bumps[row * sides + (side % sides)];
    const t = row / rows;
    const a = (side / sides) * 6.2832 + row * 0.3;
    const w = Math.cos(t * 1.45) * r * k;
    return [
      Math.cos(a) * w,
      Math.sin(a) * w,
      -r * 0.3 + (high + r * 0.3) * Math.sin(t * 1.57),
    ];
  };
  for (let row = 0; row < rows; row++) {
    const c =
      row >= rows - 2
        ? blend(base, top, 0.55 + dice() * 0.3)
        : shade(base, 0.8 + row * 0.12);
    for (let k = 0; k < sides; k++) {
      b.quad(
        p(row, k),
        p(row, k + 1),
        p(row + 1, k + 1),
        p(row + 1, k),
        shade(c, 0.94 + dice() * 0.12)
      );
    }
  }
  b.at({ x: 0, y: 0, z: 0 }, () => {
    for (let k = 1; k + 1 < sides; k++) {
      b.tri(p(rows, 0), p(rows, k), p(rows, k + 1), top);
    }
  });
}

/** Un ruban qui monte (une algue) : ses deux bords, balancés */
function blade(
  b: DeepBuilder,
  high: number,
  wide: number,
  turn: number,
  bend: number,
  color: Rgb,
  parts = 4
) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const p = (k: number, side: number): P3 => {
    const t = k / parts;
    const w = wide * (1 - t * t) * (0.6 + Math.sin(t * 3.1) * 0.5) * side;
    const out = bend * t * t;
    return [c * w - s * out, s * w + c * out, high * t];
  };
  for (let k = 0; k < parts; k++) {
    const tone = shade(color, 0.72 + (k / parts) * 0.55);
    if (k === parts - 1) {
      b.tri(p(k, -1), p(k, 1), p(parts, 0), tone);
    } else {
      b.quad(p(k, -1), p(k, 1), p(k + 1, 1), p(k + 1, -1), tone);
    }
  }
}

const upTo =
  (high: number, most: number) =>
  (_x: number, _y: number, z: number): number =>
    most * (Math.max(0, z) / high) ** 1.5;

/** Des tiges, des lanternes qui luisent */
function glowPlant(b: DeepBuilder, dice: Dice, color: Rgb) {
  b.swaying(upTo(38, 0.24), () => {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 6.28 + dice();
      const high = 14 + dice() * 22;
      const x = Math.cos(a) * (4 + high * 0.26);
      const y = Math.sin(a) * (4 + high * 0.26);
      b.tube(
        [
          [Math.cos(a) * 2, Math.sin(a) * 2, -1],
          [x * 0.7, y * 0.7, high * 0.7],
          [x, y, high],
        ],
        [0.9, 0.6, 0.4],
        4,
        rgb("#2b4f63"),
        false
      );
      b.lit(0.95, () =>
        b.ball(
          x,
          y,
          high + 1.4,
          2.3,
          2.3,
          3.1,
          6,
          (row) => shade(color, 0.72 + row * 0.12),
          4
        )
      );
    }
  });
}

/** Une algue en rubans */
function ribbons(b: DeepBuilder, dice: Dice, color: Rgb) {
  b.swaying(upTo(42, 0.5), () => {
    for (let k = 0; k < 6; k++) {
      b.at({ x: (dice() - 0.5) * 7, y: (dice() - 0.5) * 7, z: -1 }, () =>
        blade(b, 24 + dice() * 18, 3.4, dice() * 6.28, 7, color, 5)
      );
    }
  });
}

/** Un tas de coquillages au bord d'un chemin, l'un d'eux luit de sa couleur */
function beaconModels(): Record<`balise-${PathMark}`, DeepModel> {
  const model = (mark: PathMark): DeepModel => ({
    draw(b, dice) {
      const [pale, deep] = MARK_TONES[mark].map((hex) => rgb(hex));
      stone(b, dice, 4.5, 3.4, rgb("#d9c9a0"), 6, 3);
      b.at({ x: 0, y: 0, z: 3.5, turn: dice() * 6 }, () => {
        b.lit(0.9, () => conch(b, 5.2, pale, deep));
      });
    },
  });
  return Object.fromEntries(
    PATH_MARKS_ALL.map((mark) => [`balise-${mark}`, model(mark)])
  ) as Record<`balise-${PathMark}`, DeepModel>;
}

export const LIFE_MODELS = {
  /** Un corail branchu */
  corail: {
    draw(b, dice) {
      const color = pick(CORAL, dice);
      for (let k = 0; k < 3; k++) {
        const a = dice() * 6.28;
        branch(
          b,
          dice,
          [Math.cos(a) * 2, Math.sin(a) * 2, -2],
          [Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.9],
          8 + dice() * 4,
          1.9,
          2,
          color
        );
      }
    },
    solids: [post(5, 20)],
  },
  /** Un corail cerveau : une coupole aux sillons */
  cerveau: {
    draw(b, dice) {
      const color = pick([CORAL[0], CORAL[2], CORAL[4], CORAL[6]], dice);
      const r = 9 + dice() * 4;
      b.ball(
        0,
        0,
        0,
        r,
        r,
        r * 0.8,
        12,
        (row, side) => shade(color, (row + side) % 2 ? 0.78 : 1.08),
        8
      );
    },
    solids: [post(9, 8)],
  },
  /** Un corail table : un plateau sur son pied */
  table: {
    draw(b, dice) {
      const color = pick(CORAL, dice);
      const r = 17 + dice() * 9;
      const high = 13 + dice() * 6;
      b.lathe(
        [
          [3.4, -3],
          [2, high * 0.6],
          [r * 0.5, high - 2.5],
          [r, high],
          [r * 0.96, high + 2.2],
          [0, high + 1.4],
        ],
        11,
        (row) => shade(color, row < 2 ? 0.7 : row === 4 ? 1.18 : 0.9)
      );
      for (let k = 0; k < 7; k++) {
        const a = dice() * 6.28;
        const d = Math.sqrt(dice()) * r * 0.8;
        b.ball(
          Math.cos(a) * d,
          Math.sin(a) * d,
          high + 2,
          1.6,
          1.6,
          2.6,
          5,
          shade(color, 1.4),
          3
        );
      }
    },
    solids: [post(3, 12), { x: 0, y: 0, r: 17, z0: 10, z1: 17 }],
  },
  /** Des éponges en tuyaux */
  eponge: {
    draw(b, dice) {
      const color = pick([CORAL[1], CORAL[2], CORAL[3], CORAL[5]], dice);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 6.28 + dice();
        const high = 12 + dice() * 16;
        const r = 2.4 + dice() * 1.4;
        b.at(
          {
            x: Math.cos(a) * 4.6,
            y: Math.sin(a) * 4.6,
            z: -1,
            turn: a,
            lean: 0.16,
          },
          () => {
            b.lathe(
              [
                [r * 0.8, 0],
                [r, high * 0.6],
                [r * 1.25, high],
                [r * 0.8, high],
                [r * 0.6, high - 5],
              ],
              6,
              (row) =>
                shade(
                  color,
                  row === 2 ? 1.35 : row === 3 ? 0.45 : 0.85 + row * 0.12
                ),
              false
            );
            b.lathe(
              [
                [r * 0.62, high - 5],
                [0, high - 5],
              ],
              6,
              shade(color, 0.3),
              false
            );
          }
        );
      }
    },
    solids: [post(7, 22)],
  },
  /** Une gorgone : un éventail de nervures qui bouge à peine */
  eventail: {
    draw(b, dice) {
      const color = pick([CORAL[3], CORAL[5], CORAL[6], CORAL[1]], dice);
      const high = 20 + dice() * 12;
      b.swaying(upTo(high, 0.09), () => {
        b.tube(
          [
            [0, 0, -2],
            [0, 0, 6],
          ],
          [1.4, 1],
          5,
          shade(color, 0.7),
          false
        );
        const ribs = 11;
        const at = (k: number, t: number): P3 => {
          const a = (k / (ribs - 1) - 0.5) * 2.5;
          const w = high * t * (0.82 + 0.18 * Math.cos(k * 2.3));
          return [
            Math.sin(a) * w,
            Math.sin(k * 1.7) * 0.7 * t,
            4 + Math.cos(a) * w,
          ];
        };
        for (let k = 0; k + 1 < ribs; k++) {
          for (const [t0, t1] of [
            [0.12, 0.4],
            [0.44, 0.68],
            [0.72, 1],
          ]) {
            b.quad(
              at(k, t0),
              at(k + 0.72, t0),
              at(k + 0.72, t1),
              at(k, t1),
              shade(color, 0.7 + t1 * 0.5)
            );
          }
        }
      });
    },
  },
  /** Une anémone et ses tentacules */
  anemone: {
    draw(b, dice) {
      const color = pick([CORAL[0], CORAL[4], CORAL[6], CORAL[2]], dice);
      b.lathe(
        [
          [5, -2],
          [4.2, 4],
          [5.6, 6],
          [0, 5],
        ],
        8,
        shade(color, 0.65),
        false
      );
      b.swaying(upTo(17, 0.2), () => {
        for (let k = 0; k < 16; k++) {
          const a = k * 2.4;
          const d = 0.9 + Math.sqrt(k) * 1.15;
          const x = Math.cos(a) * d;
          const y = Math.sin(a) * d;
          const top: P3 = [x * 1.9, y * 1.9, 14 + dice() * 3];
          b.tube(
            [[x, y, 5], [x * 1.4, y * 1.4, 10], top],
            [0.9, 0.8, 0.55],
            3,
            color,
            false
          );
          b.ball(top[0], top[1], top[2], 1, 1, 1, 4, shade(color, 1.5), 2);
        }
      });
    },
  },
  /** Un bénitier entrouvert, sa perle qui luit */
  benitier: {
    draw(b, dice) {
      const lip = pick([rgb("#5ad8ff"), rgb("#a87bff"), rgb("#ff8fd0")], dice);
      const shell = rgb("#cfc3ae");
      for (const [side, tilt] of [
        [1, 0.1],
        [-1, 0.75],
      ] as const) {
        b.at({ x: 0, y: 0, z: 2, roll: side > 0 ? tilt : -tilt }, () => {
          const n = 10;
          const rim = (k: number): P3 => {
            const a = (k / n) * Math.PI;
            const w = 11 + (k % 2) * 1.8;
            return [
              Math.cos(a) * w * 1.2,
              side * Math.sin(a) * w,
              side > 0 ? 1.5 : 3.5,
            ];
          };
          for (let k = 0; k < n; k++) {
            b.tri(
              [0, side * 1, side > 0 ? -2 : 7],
              rim(k),
              rim(k + 1),
              shade(shell, k % 2 ? 1 : 0.8)
            );
            const inner = (j: number): P3 => {
              const p = rim(j);
              return [p[0] * 0.72, p[1] * 0.72, p[2] + 0.6];
            };
            b.quad(rim(k), rim(k + 1), inner(k + 1), inner(k), lip);
          }
        });
      }
      b.lit(0.75, () => b.ball(0, 4, 4.2, 2.6, 2.6, 2.6, 8, rgb("#fff3dc")));
    },
    solids: [post(9, 8)],
  },
  /** Une étoile de mer posée */
  etoile: {
    draw(b, dice) {
      const color = pick([CORAL[1], CORAL[5], CORAL[3]], dice);
      const p = (k: number): P3 => {
        const a = (k / 10) * 6.2832;
        const r = k % 2 ? 1.5 : 4.6;
        return [Math.cos(a) * r, Math.sin(a) * r, 0.5];
      };
      for (let k = 0; k < 10; k++) {
        b.tri([0, 0, 1.9], p(k), p(k + 1), shade(color, k % 2 ? 1.15 : 0.9));
      }
    },
  },
  roche: {
    draw(b, dice) {
      stone(b, dice, 14 + dice() * 8, 12 + dice() * 10, MOSS, 7, 4);
    },
    solids: [post(14, 15)],
  },
  /** Un piton de roche, des coraux sur ses flancs */
  piton: {
    draw(b, dice) {
      const high = 70 + dice() * 50;
      const c = pick(ROCK, dice);
      const lean = dice() * 6.28;
      const rows = 7;
      const sides = 9;
      const p = (row: number, side: number): P3 => {
        const t = row / rows;
        const a = (side / sides) * 6.2832 + t * 0.8;
        const r =
          (20 - 11 * t + Math.sin(row * 2.1 + lean) * 3) *
          (row === rows ? 0.65 : 1) *
          (1 + 0.14 * Math.sin(side * 2.7 + row));
        return [
          Math.cos(a) * r + Math.cos(lean) * t * 9,
          Math.sin(a) * r + Math.sin(lean) * t * 9,
          -8 + (high + 8) * t,
        ];
      };
      for (let row = 0; row < rows; row++) {
        for (let k = 0; k < sides; k++) {
          b.quad(
            p(row, k),
            p(row, k + 1),
            p(row + 1, k + 1),
            p(row + 1, k),
            shade(blend(c, MOSS, row / rows / 1.6), 0.88 + dice() * 0.24)
          );
        }
      }
      for (let k = 1; k + 1 < sides; k++) {
        b.tri(p(rows, 0), p(rows, k), p(rows, k + 1), MOSS);
      }
      for (let k = 0; k < 6; k++) {
        const row = 2 + Math.floor(dice() * 4);
        const at = p(row, Math.floor(dice() * sides));
        const color = pick(CORAL, dice);
        b.ball(
          at[0],
          at[1],
          at[2],
          3.4,
          3.4,
          2.6,
          6,
          (r) => shade(color, 0.8 + r * 0.15),
          4
        );
      }
    },
    solids: [post(18, 62), { x: 0, y: 0, r: 13, z0: 62, z1: 78 }],
  },
  /** Une arche de roche : on passe dessous */
  arche: {
    draw(b, dice) {
      const c = pick(ROCK, dice);
      const n = 12;
      const line: P3[] = [];
      const radii: number[] = [];
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI;
        line.push([
          Math.cos(a) * 44,
          Math.sin(k * 1.3) * 3,
          -8 + Math.sin(a) * 62,
        ]);
        radii.push(13 - 4 * Math.sin(a) + dice() * 2.6);
      }
      b.tube(line, radii, 8, (k, side) =>
        shade(
          blend(c, MOSS, side > 3 ? 0.45 : 0.1),
          0.9 + ((k + side) % 3) * 0.08
        )
      );
      for (let k = 0; k < 7; k++) {
        const at = line[2 + Math.floor(dice() * (n - 3))];
        const color = pick(CORAL, dice);
        b.at({ x: at[0], y: at[1], z: at[2] + 8, scale: 0.5 }, () =>
          branch(b, dice, [0, 0, 0], [0, 0, 1], 8, 2, 1, color)
        );
      }
    },
    solids: [
      post(12, 60, 44),
      post(12, 60, -44),
      { x: 0, y: 0, r: 30, z0: 44, z1: 66, box: [30, 8, 0] },
    ],
  },
  /** Un grand laminaire : ses feuilles jusque près de la surface */
  laminaire: {
    draw(b, dice) {
      const color = pick(KELP, dice);
      const high = 105 + dice() * 60;
      const spin = dice() * 6.28;
      b.swaying(upTo(high, 1), () => {
        const at = (t: number): P3 => [
          Math.sin(t * 5 + spin) * 3.4,
          Math.cos(t * 4 + spin) * 3.4,
          high * t - 2,
        ];
        b.tube(
          [0, 0.25, 0.5, 0.75, 1].map((t) => at(t)),
          [1.3, 1.1, 0.95, 0.8, 0.4],
          4,
          shade(color, 0.6),
          false
        );
        const leaves = 12;
        for (let k = 1; k <= leaves; k++) {
          const [x, y, z] = at(k / leaves);
          const a = k * 2.4 + spin;
          const long = 17 + dice() * 8;
          const w = 3.1;
          const up = 6 + dice() * 5;
          const mid: P3 = [
            x + Math.cos(a) * long * 0.5,
            y + Math.sin(a) * long * 0.5,
            z + up,
          ];
          const end: P3 = [
            x + Math.cos(a) * long,
            y + Math.sin(a) * long,
            z + up * 0.5,
          ];
          const side: P3 = [-Math.sin(a) * w, Math.cos(a) * w, 0];
          const l: P3 = [mid[0] + side[0], mid[1] + side[1], mid[2]];
          const r: P3 = [mid[0] - side[0], mid[1] - side[1], mid[2]];
          const tone = shade(color, 0.75 + (k / leaves) * 0.6);
          b.tri([x, y, z], l, r, tone);
          b.tri(l, end, r, shade(tone, 1.12));
          if (k % 3 === 0) {
            b.ball(x, y, z, 1.6, 1.6, 2.1, 4, rgb("#c9c24a"), 2);
          }
        }
      });
    },
  },
  /** Une touffe d'herbe marine */
  herbier: {
    draw(b, dice) {
      const color = blend(pick(KELP, dice), rgb("#35b08a"), dice() * 0.5);
      b.swaying(upTo(24, 0.3), () => {
        for (let k = 0; k < 8; k++) {
          const a = dice() * 6.28;
          const d = dice() * 5;
          b.at({ x: Math.cos(a) * d, y: Math.sin(a) * d, z: -1 }, () =>
            blade(
              b,
              12 + dice() * 12,
              1.5,
              dice() * 6.28,
              4 + dice() * 4,
              color,
              3
            )
          );
        }
      });
    },
  },
  /** Une algue rouge en rubans */
  ruban: {
    draw(b, dice) {
      ribbons(
        b,
        dice,
        pick([rgb("#a8385a"), rgb("#c2593f"), rgb("#7d3f8f")], dice)
      );
    },
  },
  /** La même, toujours rouge : le rideau du passage caché */
  "ruban-rouge": {
    draw: (b, dice) => ribbons(b, dice, rgb("#c93a4e")),
  },
  /** Une plante de la fosse : des tiges, des lanternes qui luisent */
  lueur: {
    draw(b, dice) {
      glowPlant(
        b,
        dice,
        pick([rgb("#4df0ff"), rgb("#7dff9a"), rgb("#c77dff")], dice)
      );
    },
  },
  /** La même, rose : seulement le long de la piste du passage caché */
  "lueur-rose": {
    draw: (b, dice) => glowPlant(b, dice, rgb("#ff7de0")),
  },
  /** Un champignon géant de la fosse : son dessous luit */
  parasol: {
    draw(b, dice) {
      const color = pick(
        [rgb("#3fc8ff"), rgb("#9a6bff"), rgb("#49f0b4")],
        dice
      );
      const high = 34 + dice() * 34;
      const r = 19 + dice() * 10;
      b.tube(
        [
          [0, 0, -4],
          [2, 1, high * 0.5],
          [0, 0, high],
        ],
        [4.2, 2.8, 2.4],
        7,
        rgb("#3a5674"),
        false
      );
      b.lathe(
        [
          [r, high - 2],
          [r * 0.86, high + 6],
          [r * 0.45, high + 12],
          [0, high + 14],
        ],
        12,
        (row) => shade(rgb("#3f4f8f"), 0.9 + row * 0.18),
        false
      );
      b.lit(0.92, () => {
        b.lathe(
          [
            [r, high - 2],
            [r * 0.5, high + 2],
            [2.4, high + 3],
          ],
          12,
          (row, side) => shade(color, side % 2 ? 0.95 : 0.55 + row * 0.1),
          false
        );
        for (let k = 0; k < 8; k++) {
          const a = k * 2.4;
          const d = r * (0.3 + 0.07 * k);
          b.ball(
            Math.cos(a) * d,
            Math.sin(a) * d,
            high + 11 - (d / r) ** 2 * 7,
            1.6,
            1.6,
            0.9,
            5,
            color,
            3
          );
        }
      });
    },
    solids: [post(4, 66)],
  },
  /** Une cheminée noire : elle fume des bulles */
  cheminee: {
    draw(b, dice) {
      const c = rgb("#39424f");
      for (let k = 0; k < 3; k++) {
        const a = k * 2.1 + dice();
        const high = 26 + dice() * 34 - k * 7;
        b.at(
          {
            x: Math.cos(a) * k * 7,
            y: Math.sin(a) * k * 7,
            z: -4,
            turn: dice() * 6,
            lean: 0.08,
          },
          () => {
            b.lathe(
              [
                [11, 0],
                [7, high * 0.35],
                [6.4, high * 0.7],
                [4.4, high],
                [2.6, high - 2],
              ],
              8,
              (row, side) => shade(c, 0.8 + ((row * 3 + side) % 4) * 0.14),
              false
            );
            b.lit(0.95, () =>
              b.lathe(
                [
                  [2.8, high - 1.6],
                  [0, high - 3],
                ],
                8,
                rgb("#ff8a3d"),
                false
              )
            );
          }
        );
      }
    },
    solids: [post(12, 44)],
  },
  /** Un corail en rose : des coupes l'une dans l'autre */
  rosace: {
    draw(b, dice) {
      const color = pick(CORAL, dice);
      const r = 9 + dice() * 5;
      for (const [k, share] of [1, 0.66, 0.36].entries()) {
        b.lathe(
          [
            [1.6, k * 1.4 - 2],
            [r * share, 6 + k * 2.6],
          ],
          9,
          (_row, side) => shade(color, (side % 2 ? 0.8 : 0.98) + k * 0.16),
          false
        );
      }
    },
    solids: [post(7, 8)],
  },
  /** Un corail en cierges : des colonnes rondes, serrées */
  cierge: {
    draw(b, dice) {
      const color = pick([CORAL[2], CORAL[3], CORAL[4], CORAL[5]], dice);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.4;
        const d = k === 0 ? 0 : 5.5;
        const high = 26 - k * 4 + dice() * 7;
        b.at({ x: Math.cos(a) * d, y: Math.sin(a) * d, z: -3 }, () =>
          b.lathe(
            [
              [2.7, 0],
              [3.6, high * 0.55],
              [3, high],
              [0, high + 2.4],
            ],
            6,
            (row, side) => shade(color, 0.72 + row * 0.2 + (side % 2) * 0.08),
            false
          )
        );
      }
    },
    solids: [post(7, 18)],
  },
  /** Un corail corne d'élan : des palmes plates, dentelées */
  corne: {
    draw(b, dice) {
      const color = pick([CORAL[1], CORAL[2], CORAL[0]], dice);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.26 + dice() * 0.5;
        const out = 9 + dice() * 5;
        const high = 12 + dice() * 9;
        const p = (t: number, w: number, up = 0): P3 => [
          Math.cos(a) * out * t - Math.sin(a) * w,
          Math.sin(a) * out * t + Math.cos(a) * w,
          -1 + high * t ** 0.7 + up,
        ];
        b.quad(p(0, -1.4), p(0, 1.4), p(0.7, 3.4), p(0.7, -3.4), color);
        for (const w of [-3, 0, 3]) {
          b.tri(
            p(0.7, w * 1.13 - 1.4),
            p(0.7, w * 1.13 + 1.4),
            p(1.15, w * 1.9, 3),
            shade(color, w === 0 ? 1.3 : 1.15)
          );
        }
      }
    },
    solids: [post(5, 10)],
  },
  /** Des coquillages sur le sable */
  coquille: {
    draw(b, dice) {
      for (let k = 0; k < 3; k++) {
        const c = pick([rgb("#f3e6d3"), rgb("#e8b7a0"), rgb("#cbb6dd")], dice);
        const turn = dice() * 6.28;
        const r = 2 + dice() * 1.6;
        const x = (dice() - 0.5) * 16;
        const y = (dice() - 0.5) * 16;
        const p = (j: number): P3 => {
          const a = turn + (j / 4 - 0.5) * 2.4;
          return [x + Math.cos(a) * r, y + Math.sin(a) * r, 0.5];
        };
        for (let j = 0; j < 4; j++) {
          b.tri([x, y, 1.5], p(j), p(j + 1), shade(c, j % 2 ? 0.86 : 1.06));
        }
      }
    },
  },
  ...beaconModels(),
} satisfies Record<string, DeepModel>;

/** Un coquillage en spirale, sa pointe en haut */
export function conch(b: DeepBuilder, size: number, a: Rgb, c: Rgb) {
  const rows: [number, number][] = [];
  const turns = 5;
  for (let k = 0; k <= turns; k++) {
    const t = k / turns;
    rows.push([
      size * 0.72 * (1 - t) ** 0.8 * (k % 2 ? 0.86 : 1.06),
      size * 1.5 * t,
    ]);
  }
  b.lathe(rows, 7, (row) => (row % 2 ? a : c));
}
