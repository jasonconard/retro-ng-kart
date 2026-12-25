import type { LowPolyBuilder } from "../../world/lowpoly";

/**
 * Les choses de la Plage du Château de sable (`beachprop`, tools/hub/sand_castle.py), en unités
 * de modèle (1,5 px de carte chacune à l'échelle 100), une variante par pièce, un maillage
 * chacune (hub-props.ts SPLIT_VARIANTS) :
 *
 * - `parasol` : un parasol rayé planté de travers, sa serviette, un ballon ;
 * - `board` : une planche de surf debout dans le sable ;
 * - `shell` : un coquillage en éventail, à demi enfoui ;
 * - `failed` : un petit château raté, une tour debout, l'autre fondue ;
 * - `drift` : du bois flotté blanchi ;
 * - `star` : une étoile de mer, on roule dessus.
 *
 * Bas et légers, vus de près seulement, sans modèle de loin.
 */
export const BEACH_PROP = {
  bits: { parasol: 1, board: 2, shell: 4, failed: 8, drift: 16, star: 32 },
} as const;

/** Le rayon qui arrête le kart (unités du modèle), par variante */
export const BEACH_PROP_SOLIDS: Record<number, number> = {
  1: 0.9,
  2: 1.2,
  4: 0,
  8: 3.6,
  16: 0,
  32: 0,
};

type PropPart = (
  mask: number,
  want: number,
  move: number,
  draw: () => void
) => void;
type Vec = [number, number, number];

const TURN = Math.PI * 2;
const SAND = ["#dcb978", "#e8ca8c", "#cfa866"];
const WOOD = ["#b9a88e", "#a8967c", "#c7b89f"];
const PINK = ["#f2b8a6", "#f7d3c2", "#e89a8a"];

export function beachPropParts(b: LowPolyBuilder, part: PropPart) {
  const { bits } = BEACH_PROP;
  part(bits.parasol, 1, 0, () => {
    const tip: Vec = [1.6, 0.5, 10.6];
    b.prism([0, 0, -1], tip, 0.24, 0.2, 5, "#f4efe2");
    const edge = (k: number): Vec => {
      const a = (k / 10) * TURN;
      return [
        tip[0] + Math.cos(a) * 5.6 - 0.4,
        tip[1] + Math.sin(a) * 5.6,
        8.2 - Math.cos(a) * 0.9,
      ];
    };
    for (let k = 0; k < 10; k++) {
      b.tri(tip, edge(k), edge(k + 1), k % 2 ? "#f6efe0" : "#e4573d", true);
    }
    b.box([-5.5, -1, 0.1], 7.6, 3.6, 0.25, 0.3, "#4fa7c9");
    b.box([-5.5, -1, 0.3], 1.1, 3.6, 0.12, 0.3, "#f6efe0");
    b.blob([-3.6, 3.8, 1], 1.1, 1.1, "#f3c53c", 0.04);
  });
  part(bits.board, 1, 0, () => {
    // (l'ogive, vue de face, puis sa bande et son aileron)
    const at = (z: number, w: number, y: number): Vec => [w, y + z * 0.12, z];
    const rows = [
      [-1, 1.2],
      [2, 1.7],
      [6, 1.8],
      [9.6, 1.35],
      [12, 0.1],
    ];
    for (let k = 0; k + 1 < rows.length; k++) {
      const [[z0, w0], [z1, w1]] = [rows[k], rows[k + 1]];
      for (const [y, one] of [
        [0.22, 1],
        [-0.22, -1],
      ]) {
        for (const [f0, f1, tint] of [
          [-1, -0.25, "#38a7a0"],
          [-0.25, 0.25, "#fbf3df"],
          [0.25, 1, "#38a7a0"],
        ] as const) {
          const p = [
            at(z0, w0 * f0, y),
            at(z0, w0 * f1, y),
            at(z1, w1 * f1, y),
            at(z1, w1 * f0, y),
          ];
          const color = k === 2 ? "#f08a3c" : tint;
          b.tri(p[0], p[one > 0 ? 2 : 1], p[one > 0 ? 1 : 2], color, true);
          b.tri(p[0], p[one > 0 ? 3 : 2], p[one > 0 ? 2 : 3], color, true);
        }
      }
    }
    b.blob([0, 0, 0], 2.2, 0.7, SAND[1], 0.2);
  });
  part(bits.shell, 1, 0, () => {
    const ribs = 9;
    const spot = (k: number, r: number): Vec => {
      const a = ((k / ribs - 0.5) * 2.5 * Math.PI) / 2.5;
      const bump = k % 2 ? 0.92 : 1.05;
      return [
        Math.sin(a) * r * bump,
        (k % 2 ? 0.35 : 0) + r * 0.22,
        0.1 + Math.cos(a) * r * bump,
      ];
    };
    for (let k = 0; k < ribs; k++) {
      b.tri([0, 0, -0.5], spot(k, 3), spot(k + 1, 3), PINK[k % 3], true);
    }
    b.blob([0, 0.2, 0], 1, 0.5, SAND[1], 0.2);
  });
  part(bits.failed, 1, 0, () => {
    b.prism([-1.4, 0, -0.6], [-1.4, 0, 4], 2.4, 1.9, 9, SAND[0], SAND[1]);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TURN + 0.4;
      b.box(
        [-1.4 + Math.cos(a) * 1.4, Math.sin(a) * 1.4, 4],
        0.8,
        0.8,
        0.8,
        a,
        SAND[1]
      );
    }
    b.prism([2.6, 0.8, -0.6], [2.9, 1, 1.5], 2.6, 1.2, 8, SAND[2], SAND[0]);
    b.blob([3.4, -1.4, 0], 1.8, 0.8, SAND[0], 0.25);
    b.prism([-1.4, 0, 4], [-1.1, 0.1, 8], 0.14, 0.1, 4, "#f4efe2");
    b.tri([-1.1, 0.1, 8], [-1.2, 0.1, 6.4], [0.9, 0.3, 7.1], "#e4573d", true);
  });
  part(bits.drift, 1, 0, () => {
    b.prism([-6, -0.6, 0.5], [0, 0.4, 0.9], 0.7, 0.85, 6, WOOD[0]);
    b.prism([0, 0.4, 0.9], [6, -1, 0.7], 0.85, 0.4, 6, WOOD[1]);
    b.prism([-1, 0.3, 0.9], [1.6, 3.6, 2.3], 0.5, 0.2, 5, WOOD[2]);
    b.prism([2.4, -0.2, 0.8], [4, -3, 1.6], 0.4, 0.16, 5, WOOD[0]);
  });
  part(bits.star, 1, 0, () => {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TURN;
      const p = (t: number, r: number, z: number): Vec => [
        Math.cos(a + t) * r,
        Math.sin(a + t) * r,
        z,
      ];
      const top: Vec = [0, 0, 0.7];
      b.tri(top, p(-0.6, 0.9, 0.2), p(0, 2.6, 0.15), "#e8743c", true);
      b.tri(top, p(0, 2.6, 0.15), p(0.6, 0.9, 0.2), "#f08c50", true);
    }
  });
}
