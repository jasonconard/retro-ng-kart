import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { type Frame, TAU, bar, face, slab } from "../kermesse/kermesse-parts";
import { lowPoly } from "../progression/climb-models";

/**
 * Ce qui bouge pour la quête et les défis de l'aéroport : la valise fugueuse et ses poules,
 * les valises à livrer, les portes, les ronds de livraison, le drapeau. Chacun autour de son
 * pied, tourné vers +y.
 */

const PINK = "#f0438c";
const PINK_DARK = "#c42c6c";
const STRAP = "#ffd23f";
const STEEL = "#c3ccd3";
const DARK = "#2c2d35";
const INSIDE = "#f7e3c0";
const WHITE = "#fffdf5";
const own: Frame = (u, v, z) => [v, u, z];

/** Ses mesures : demi-longueur, demi-largeur, sol, bord, dessus */
const CASE = { long: 8.5, wide: 4, foot: 2, rim: 9, top: 11.5 } as const;
/** La charnière du couvercle : sur son grand côté */
export const HINGE = { x: -CASE.wide, z: CASE.rim } as const;

export function caseModel(): BufferGeometry {
  return lowPoly((b) => {
    const { long, wide, foot, rim } = CASE;
    const walls = [
      [-long, long, -wide, -wide + 0.7],
      [-long, long, wide - 0.7, wide],
      [-long, -long + 0.7, -wide, wide],
      [long - 0.7, long, -wide, wide],
    ] as const;
    for (const [u0, u1, v0, v1] of walls) {
      slab(b, own, [u0, u1], [v0, v1], [foot, rim], PINK, STRAP);
    }
    slab(b, own, [-long, long], [-wide, wide], [foot, foot + 0.7], INSIDE);
    for (const s of [-1, 1]) {
      slab(
        b,
        own,
        [s * 4.6 - 0.8, s * 4.6 + 0.8],
        [-wide - 0.25, wide + 0.25],
        [foot - 0.1, rim],
        STRAP
      );
      for (const u of [-6.4, 6.4]) {
        bar(
          b,
          own(u, s * 3.1 - 0.5, 1.2),
          own(u, s * 3.1 + 0.5, 1.2),
          1.2,
          DARK,
          6
        );
      }
      // (la poignée, relevée à l'arrière)
      bar(
        b,
        own(-long, s * 2, rim - 1),
        own(-long - 3, s * 2, 17),
        0.4,
        STEEL,
        4
      );
    }
    bar(b, own(-long - 3, -2.4, 17), own(-long - 3, 2.4, 17), 0.7, DARK, 5);
    // Le pédalier, pour trois
    bar(b, own(-6, 0, 4.4), own(6, 0, 4.4), 0.35, STEEL, 4);
    for (const [k, u] of [-5, 0, 5].entries()) {
      const s = k % 2 ? 1 : -1;
      bar(b, own(u, -1.6, 4.4 + s), own(u, 1.6, 4.4 - s), 0.45, STRAP, 4);
    }
  });
}

/** Le couvercle, autour de sa charnière */
export function lidModel(): BufferGeometry {
  return lowPoly((b) => {
    const { long, wide, rim, top } = CASE;
    const high = top - rim;
    const at: Frame = (u, v, z) => [v + wide, u, z];
    slab(b, at, [-long, long], [-wide, wide], [0, high], PINK, PINK_DARK);
    for (const s of [-1, 1]) {
      slab(
        b,
        at,
        [s * 4.6 - 0.8, s * 4.6 + 0.8],
        [-wide - 0.25, wide + 0.25],
        [0, high + 0.2],
        STRAP
      );
    }
    // (une plume dépasse)
    b.tri(
      at(3, wide, 0.3),
      at(1.6, wide, 0.3),
      at(2, wide + 3, 1.6),
      WHITE,
      true
    );
  });
}

export function henModel(tint: string, dark: string): BufferGeometry {
  return lowPoly((b) => {
    const sides = 7;
    const ring = (y: number, r: number, z: number, k: number): Vec => {
      const a = (k / sides) * TAU;
      return [Math.cos(a) * r, y, z + Math.sin(a) * r * 0.95];
    };
    const rows = [
      [-2.6, 0.5, 4.6],
      [-1.2, 1.7, 3.2],
      [0.6, 1.8, 3.1],
      [1.7, 1.2, 4.2],
      [2, 0.95, 5.8],
      [1.7, 0.3, 6.7],
    ] as const;
    for (let n = 0; n + 1 < rows.length; n++) {
      const [p, q] = [rows[n], rows[n + 1]];
      for (let k = 0; k < sides; k++) {
        face(
          b,
          [
            ring(p[0], p[1], p[2], k),
            ring(p[0], p[1], p[2], k + 1),
            ring(q[0], q[1], q[2], k + 1),
            ring(q[0], q[1], q[2], k),
          ],
          [0, (p[0] + q[0]) / 2, (p[2] + q[2]) / 2],
          n === 1 && k < 4 ? dark : tint
        );
      }
    }
    for (const s of [-1, 1]) {
      bar(b, [s * 0.7, 0, 1.7], [s * 0.7, 0.3, 0], 0.22, "#f0a030", 3);
      b.tri(
        [s * 0.7, 1.3, 0.1],
        [s * 0.7 - 0.6, 0, 0.1],
        [s * 0.7 + 0.6, 0, 0.1],
        "#f0a030",
        true
      );
      slab(
        b,
        own,
        [2.35, 2.75],
        [s * 0.7 - 0.2, s * 0.7 + 0.2],
        [5.9, 6.3],
        DARK
      );
      b.tri(
        [s * 1.7, 0.8, 3.6],
        [s * 1.9, -1.8, 4.2],
        [s * 1.6, -0.6, 2.2],
        dark,
        true
      );
    }
    b.tri([-0.45, 2.7, 5.6], [0.45, 2.7, 5.6], [0, 4, 5.4], "#f0a030", true);
    for (const [y, z] of [
      [1.2, 7.4],
      [1.8, 7.9],
      [2.4, 7.3],
    ]) {
      b.tri(
        [0, y - 0.5, z - 0.9],
        [0, y + 0.5, z - 0.9],
        [0, y, z + 0.4],
        "#e0352f",
        true
      );
    }
    b.tri([0, -2.2, 4.4], [0, -4, 7], [0, -1.4, 5.6], tint, true);
  });
}

/** Une valise à livrer, à la couleur de sa compagnie */
export function bagModel(color: string, dark: string): BufferGeometry {
  return lowPoly((b) => {
    slab(b, own, [-2.4, 2.4], [-3.8, 3.8], [0, 3.2], color, dark);
    for (const v of [-2.2, 2.2]) {
      slab(b, own, [-2.5, 2.5], [v - 0.4, v + 0.4], [-0.02, 3.3], WHITE);
    }
    slab(b, own, [2.4, 3], [-0.9, 0.9], [1.4, 2], DARK);
  });
}

/** Le rond où livrer : un anneau épais et une flèche au milieu, couchés */
export function dropModel(color: string): BufferGeometry {
  return lowPoly((b) => {
    const n = 32;
    const at = (k: number, r: number): Vec => {
      const a = (k / n) * TAU;
      return [Math.cos(a) * r, Math.sin(a) * r, 0];
    };
    for (let k = 0; k < n; k++) {
      face(
        b,
        [at(k, 1), at(k + 1, 1), at(k + 1, 0.8), at(k, 0.8)],
        [0, 0, -9],
        color
      );
      if (k % 4 < 2) {
        face(
          b,
          [at(k, 0.7), at(k + 1, 0.7), at(k + 1, 0.62), at(k, 0.62)],
          [0, 0, -9],
          WHITE
        );
      }
    }
  });
}

/** Une porte : deux balises gonflées et une ligne au sol ; ouverte vers +y */
export function gateModel(half: number, color: string): BufferGeometry {
  return lowPoly((b) => {
    for (const s of [-1, 1]) {
      const bands = 5;
      for (let k = 0; k < bands; k++) {
        const r = (t: number) => 4.4 - 3 * t;
        b.prism(
          [s * half, 0, (k / bands) * 26],
          [s * half, 0, ((k + 1) / bands) * 26],
          r(k / bands),
          r((k + 1) / bands),
          7,
          k % 2 ? WHITE : color,
          k % 2 ? WHITE : color,
          true
        );
      }
    }
    for (const s of [-1, 0, 1]) {
      const x = s * half * 0.5;
      face(
        b,
        [
          [x - 6, -5, 0.9],
          [x, 2, 0.9],
          [x + 6, -5, 0.9],
          [x + 6, 0, 0.9],
          [x, 7, 0.9],
          [x - 6, 0, 0.9],
        ].slice(0, 3) as Vec[],
        [x, 0, -9],
        color
      );
    }
  });
}

/** L'arrivée : un damier au sol d'un bord à l'autre, deux mâts à fanions */
export function lineModel(half: number): BufferGeometry {
  return lowPoly((b) => {
    checker(b, half);
    for (const s of [-1, 1]) {
      bar(b, [s * (half + 8), 0, 0], [s * (half + 8), 0, 44], 1.2, WHITE, 6);
      for (const [k, color] of ["#df4a43", "#f2c13c"].entries()) {
        const z = 42 - k * 9;
        b.tri(
          [s * (half + 8), 0, z],
          [s * (half + 8), 0, z - 7],
          [s * (half - 8), 0, z - 3.5],
          color,
          true
        );
      }
    }
  });
}

function checker(b: LowPolyBuilder, half: number) {
  const n = Math.round(half / 5);
  const size = (half * 2) / n;
  for (let j = 0; j < 3; j++) {
    for (let k = 0; k < n; k++) {
      const [x, y] = [-half + k * size, (j - 1.5) * size];
      face(
        b,
        [
          [x, y, 0],
          [x + size, y, 0],
          [x + size, y + size, 0],
          [x, y + size, 0],
        ],
        [x, y, -9],
        (j + k) % 2 ? DARK : WHITE
      );
    }
  }
}

/** Le drapeau planté là où l'on s'est posé */
export function flagModel(): BufferGeometry {
  return lowPoly((b) => {
    bar(b, [0, 0, 0], [0, 0, 30], 0.6, WHITE, 5);
    b.tri([0, 0, 30], [0, 0, 20], [13, 0, 25], "#3f86c0", true);
  });
}

/** Une plume qui vole */
export function featherModel(): BufferGeometry {
  return lowPoly((b) => {
    b.tri([0, -2, 0], [0.9, 0, 0.3], [0, 2.2, 0], WHITE, true);
    b.tri([0, -2, 0], [-0.9, 0, 0.3], [0, 2.2, 0], "#f3e6cf", true);
  });
}
