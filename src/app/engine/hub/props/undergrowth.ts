import type { LowPolyBuilder } from "../../world/lowpoly";

/**
 * Le sous-bois de la jungle (`undergrowth`, tools/hub/jungle_floor.py), en unités de
 * modèle (1,5 px de carte chacune à l'échelle 100), une variante par pièce, un maillage
 * chacune (hub-props.ts SPLIT_VARIANTS) :
 *
 * - `leaf` : une touffe de grandes feuilles arquées ;
 * - `bloom` : des héliconias, feuilles dressées et épis rouges, orange et jaunes ;
 * - `thicket` : un fourré, trois boules de feuillage et des feuilles qui en sortent ;
 * - `rock` : un rocher moussu et ses fougères, le seul qui arrête le kart.
 *
 * Bas (LOW_PROP_HEIGHT) et légers, 30 à 80 triangles : vus de près seulement, sans modèle
 * de loin. On roule au travers, sauf du rocher.
 */
export const UNDERGROWTH = {
  bits: { leaf: 1, bloom: 2, thicket: 4, rock: 8 },
} as const;

/** Le rayon qui arrête le kart (unités du modèle), par variante */
export const UNDERGROWTH_SOLIDS: Record<number, number> = {
  1: 0,
  2: 0,
  4: 0,
  8: 3.6,
};

type PropPart = (
  mask: number,
  want: number,
  move: number,
  draw: () => void
) => void;
type Vec = [number, number, number];

const LEAVES = ["#2f8f47", "#3aa653", "#25793c", "#4bb35a"];
const YOUNG = "#7cc653";
const DEEP = "#1d6535";
const FERN = "#3f9a3f";
const STONE = "#6f746a";
const STONE_DARK = "#5c6159";
const MOSS = "#6a9a45";
const BRACTS = ["#e8432f", "#f2812c", "#f6c23a"];
const STEM = "#4c8f3e";

/**
 * Une grande feuille arquée, de son pied à sa pointe : `a` son sens, `long` sa portée,
 * `high` le haut de son arc, `droop` ce que sa pointe retombe ; pliée le long de sa nervure
 */
function greatLeaf(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  a: number,
  long: number,
  high: number,
  wide: number,
  droop: number,
  color: string,
  fold = color
) {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const at = (along: number, side: number, up: number): Vec => [
    x + c * along - s * side,
    y + s * along + c * side,
    z + up,
  ];
  const root = at(0.5, 0, 0);
  const middle = at(long * 0.52, 0, high * 0.94);
  const tip = at(long, 0, high - droop);
  for (const k of [1, -1]) {
    const edge = at(long * 0.6, (wide / 2) * k, high * 0.8);
    const tone = k > 0 ? color : fold;
    b.tri(root, edge, middle, tone, true);
    b.tri(middle, edge, tip, tone, true);
  }
}

/** Une fronde de fougère, étroite */
function frond(b: LowPolyBuilder, o: Vec, a: number, long: number, up: number) {
  greatLeaf(b, o, a, long, up, long * 0.34, up * 0.7, FERN, LEAVES[2]);
}

export function undergrowthParts(b: LowPolyBuilder, part: PropPart) {
  const { bits } = UNDERGROWTH;
  part(bits.leaf, 1, 0, () => {
    for (let k = 0; k < 6; k++) {
      const a = k * 1.047 + (k % 2) * 0.24;
      const near = k % 2;
      greatLeaf(
        b,
        [0, 0, 0],
        a,
        near ? 6.6 : 9.4,
        near ? 8.2 : 6,
        near ? 4.4 : 5,
        near ? 1.6 : 3.4,
        LEAVES[k % 4],
        LEAVES[(k + 2) % 4]
      );
    }
    greatLeaf(b, [0, 0, 0], 0.7, 2.2, 9.4, 2.4, -0.4, YOUNG);
  });
  part(bits.bloom, 1, 0, () => {
    for (let k = 0; k < 5; k++) {
      const a = k * 1.257 + 0.3;
      greatLeaf(
        b,
        [Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0],
        a,
        4.6 + (k % 2),
        7.2 - (k % 3) * 0.8,
        2.8,
        0.9,
        LEAVES[(k + 1) % 4],
        LEAVES[k % 2]
      );
    }
    // (trois épis : une tige penchée, ses bractées en zigzag)
    for (const [k, a] of [0.1, 2.3, 4.2].entries()) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const foot: Vec = [c * 1.4, s * 1.4, 0];
      const top: Vec = [c * 3.4, s * 3.4, 8.8 - k * 0.7];
      b.tri(foot, [foot[0] + 0.4, foot[1], 0], top, STEM, true);
      for (let n = 0; n < 4; n++) {
        const t = 0.62 + n * 0.115;
        const side = (n % 2 ? 1 : -1) * (1.9 - n * 0.25);
        const p = (u: number): Vec => [
          foot[0] + (top[0] - foot[0]) * u,
          foot[1] + (top[1] - foot[1]) * u,
          top[2] * u,
        ];
        const [q, r] = [p(t), p(t + 0.15)];
        b.tri(
          q,
          r,
          [q[0] - s * side, q[1] + c * side, r[2] + 0.5],
          BRACTS[(k + (n > 2 ? 1 : 0)) % 3],
          true
        );
      }
    }
  });
  part(bits.thicket, 1, 0, () => {
    b.blob([0, 0, 2.6], 5.6, 4.4, LEAVES[2], 0.16);
    b.blob([5.4, 2.2, 1.8], 4.2, 3.4, LEAVES[0], 0.16);
    b.blob([-4.6, 3, 1.6], 3.8, 3, DEEP, 0.16);
    for (const [k, a] of [0.4, 1.9, 3.5, 4.7, 5.6].entries()) {
      greatLeaf(
        b,
        [Math.cos(a) * 3.4, Math.sin(a) * 3.4, 1.4],
        a,
        6.4,
        5.6 - (k % 2) * 1.6,
        3.6,
        2.4,
        LEAVES[(k + 1) % 4],
        LEAVES[k % 4]
      );
    }
  });
  part(bits.rock, 1, 0, () => {
    b.blob([0, 0, 1.2], 4.4, 3.7, STONE, 0.14);
    b.blob([2.9, -1.8, 0.4], 2.4, 2, STONE_DARK, 0.14);
    b.blob([-0.4, 0.3, 3.1], 3.1, 2.1, MOSS, 0.12);
    for (const a of [0.8, 2, 3.4, 5.2]) {
      frond(b, [Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0], a, 5, 3);
    }
  });
}
