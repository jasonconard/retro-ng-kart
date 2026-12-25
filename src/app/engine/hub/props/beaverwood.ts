import type { LowPolyBuilder } from "../../world/lowpoly";

/**
 * Le bois rongé du Grand Barrage (`beaverwood`, tools/hub/beaver_dam.py), en unités de modèle
 * (1,5 px de carte chacune à l'échelle 100), une variante par pièce, un maillage chacune
 * (hub-props.ts SPLIT_VARIANTS) :
 *
 * - `stump` : une souche taillée en crayon, sa pointe claire, sa mine sombre ;
 * - `pile` : un tas de rondins, calé par deux piquets ;
 * - `sticks` : une brassée de branches, on roule dessus ;
 * - `chips` : un cercle de copeaux clairs, au ras du sol.
 *
 * Bas et légers, vus de près seulement, sans modèle de loin.
 */
export const BEAVER_WOOD = {
  bits: { stump: 1, pile: 2, sticks: 4, chips: 8 },
} as const;

/** Le rayon qui arrête le kart (unités du modèle), par variante */
export const BEAVER_WOOD_SOLIDS: Record<number, number> = {
  1: 2.6,
  2: 6.2,
  4: 0,
  8: 0,
};

type PropPart = (
  mask: number,
  want: number,
  move: number,
  draw: () => void
) => void;
type Vec = [number, number, number];

const BARK = ["#6e4e38", "#7a5840", "#5f4430"];
const PALE = ["#e8c88e", "#dcb878", "#f0d6a2"];
const LEAD = "#4a3a34";
const TURN = Math.PI * 2;

export function beaverWoodParts(b: LowPolyBuilder, part: PropPart) {
  const { bits } = BEAVER_WOOD;
  part(bits.stump, 1, 0, () => {
    b.prism([0, 0, -1.5], [0, 0, 4.2], 2.9, 2.3, 7, BARK[0]);
    b.prism([0, 0, 4.2], [0.2, 0, 5], 2.7, 2.5, 7, PALE[1]);
    b.prism([0.2, 0, 5], [0.4, 0.1, 9], 2.4, 0.7, 7, PALE[0]);
    b.prism([0.4, 0.1, 9], [0.45, 0.1, 10.2], 0.7, 0.08, 5, LEAD);
    for (const [k, a] of [0.4, 2.6, 4.4].entries()) {
      b.prism(
        [Math.cos(a) * 2, Math.sin(a) * 2, 1],
        [Math.cos(a) * 4.4, Math.sin(a) * 4.4, -0.8],
        1.1,
        0.4,
        4,
        BARK[k]
      );
    }
  });
  part(bits.pile, 1, 0, () => {
    const spots = [
      [-4, 1.6],
      [0, 1.6],
      [4, 1.6],
      [-2, 4.9],
      [2, 4.9],
      [0, 8.1],
    ];
    for (const [k, [y, z]] of spots.entries()) {
      const out = 8.4 + ((k * 7) % 3) * 0.6;
      b.prism(
        [-out, y, z],
        [out - (k % 2), y + 0.2, z],
        1.95,
        1.8,
        7,
        BARK[k % 3],
        PALE[k % 3]
      );
      // (le bois clair de l'autre bout)
      b.prism([-out - 0.1, y, z], [-out, y, z], 1.7, 1.9, 7, PALE[(k + 1) % 3]);
    }
    for (const x of [-5, 5]) {
      for (const s of [1, -1]) {
        b.prism([x, s * 6.2, -1], [x, s * 6.5, 5], 0.5, 0.4, 4, BARK[2]);
      }
    }
  });
  part(bits.sticks, 1, 0, () => {
    for (let k = 0; k < 7; k++) {
      const a = k * 0.83 + 0.2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [dx, dy] = [((k * 5) % 7) - 3, ((k * 3) % 5) - 2];
      b.prism(
        [dx - c * 4.6, dy - s * 4.6, 0.3 + (k % 3) * 0.4],
        [dx + c * 4.4, dy + s * 4.4, 0.6 + ((k + 1) % 3) * 0.5],
        0.5,
        0.28,
        4,
        BARK[k % 3],
        PALE[0]
      );
    }
  });
  part(bits.chips, 1, 0, () => {
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4;
      const r = 1.4 + Math.sqrt(k) * 1.45;
      const o: Vec = [Math.cos(a) * r, Math.sin(a) * r, 0.25 + (k % 3) * 0.12];
      const p = (t: number, d: number): Vec => [
        o[0] + Math.cos(a * 1.7 + t) * d,
        o[1] + Math.sin(a * 1.7 + t) * d,
        o[2] + (t > 0 ? 0.3 : 0),
      ];
      b.tri(
        p(0, 1.2),
        p(TURN / 3, 0.8),
        p((2 * TURN) / 3, 0.9),
        PALE[k % 3],
        true
      );
    }
  });
}
