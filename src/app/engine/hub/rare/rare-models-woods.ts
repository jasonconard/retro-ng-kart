import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import { bigEgg, egg, tube } from "../hub-wildlife";
import { INK, build } from "./rare-models";

/**
 * Les modèles de la ville et des bois (rare-woods.ts), tournés vers +x, leurs pieds en
 * z = 0 ; les pièces de la marionnette ont leur pivot à l'origine.
 */

// ---- Le pigeon doré ----

const GOLD = "#f2b928";
const GOLD_LIGHT = "#ffdf6b";
const GOLD_DARK = "#c4861c";

export function goldenPigeon(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0, 0, 1.15], 1.05, 0.72, 0.72, GOLD, "x", GOLD_LIGHT);
    b.tri([-0.7, -0.3, 1.2], [-0.7, 0.3, 1.2], [-2, 0.5, 1], GOLD_DARK, true);
    b.tri([-0.7, -0.3, 1.2], [-2, 0.5, 1], [-2, -0.5, 1], GOLD_DARK, true);
    for (const y of [-0.28, 0.28]) {
      b.tri([0, y, 0.6], [0.2, y, 0.6], [0.1, y, 0], "#d97a68", true);
      b.tri(
        [-0.1, y, 0.03],
        [0.4, y - 0.18, 0.03],
        [0.4, y + 0.18, 0.03],
        "#d97a68",
        true
      );
    }
  });
}

/** Sa tête (l'origine : son cou) */
export function pigeonHead(): BufferGeometry {
  return build((b) => {
    egg(b, [0, 0, 0.1], 0.42, 0.42, 0.6, GOLD, GOLD_LIGHT);
    egg(b, [0.18, 0, 0.75], 0.46, 0.4, 0.42, GOLD, GOLD_LIGHT);
    b.tri([0.5, -0.12, 0.8], [0.5, 0.12, 0.8], [1, 0, 0.62], "#fff3d6", true);
    for (const y of [-1, 1]) {
      egg(b, [0.38, y * 0.32, 0.84], 0.1, 0.08, 0.11, INK);
    }
  });
}

/** Une aile, de l'épaule (l'origine) vers +y */
export function pigeonWing(): BufferGeometry {
  return build((b) => {
    b.tri([0.6, 0, 0], [-0.8, 0, 0], [-0.3, 1.9, 0], GOLD_DARK, true);
    b.tri([0.6, 0, 0.02], [-0.3, 1.9, 0.02], [0.3, 1.3, 0.05], GOLD, true);
  });
}

// ---- Le dragon de bambou ----

const CANE = "#8fc25a";
const CANE_LIGHT = "#b9e07a";
const CANE_RING = "#5f8f3a";
const LEAF = "#4fa045";
/** La longueur d'un anneau de tige */
export const CANE_LENGTH = 3.6;

/** Un anneau de son corps, debout : une tige de bambou et son nœud */
export function caneRing(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, 0, 0],
        [0, 0, 0.45],
        [0, 0, CANE_LENGTH],
      ],
      [1.5, 1.25, 1.15],
      [CANE_RING, CANE],
      6
    );
  });
}

/** Une touffe de feuilles au nœud d'une tige */
export function caneLeaf(): BufferGeometry {
  return build((b) => {
    for (const [a, l] of [
      [0.2, 5],
      [1.1, 4],
    ] as const) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      b.tri(
        [c, s, 0],
        [c * l, s * l - 0.8, 1.6],
        [c * l, s * l + 0.8, 1.4],
        LEAF,
        true
      );
      b.tri(
        [c * l, s * l - 0.8, 1.6],
        [c * l, s * l + 0.8, 1.4],
        [c * l * 1.6, s * l * 1.6, 0.2],
        LEAF,
        true
      );
    }
  });
}

/** Sa tête (l'origine : son cou) */
export function bambooDragonHead(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [1.2, 0, 0.2], 2.4, 1.8, 1.7, CANE, "x", CANE_LIGHT);
    egg(b, [3.6, 0, -0.2], 1.7, 1.25, 0.95, CANE_LIGHT);
    for (const y of [-1, 1]) {
      egg(b, [2.1, y * 1.15, 1.35], 0.62, 0.5, 0.72, "#fffbe8");
      egg(b, [2.55, y * 1.3, 1.4], 0.3, 0.26, 0.42, INK);
      egg(b, [5, y * 0.5, 0.2], 0.2, 0.2, 0.2, INK);
      // (deux feuilles pour moustaches)
      const tip: Vec = [2.2, y * 6.4, -0.6];
      b.tri([4.4, y * 0.8, -0.2], [3.7, y * 3.4, 0.6], tip, LEAF, true);
      b.tri([4.4, y * 0.8, -0.2], [2.7, y * 3.2, -0.6], tip, "#3c8238", true);
      // (deux pousses pour cornes)
      tube(
        b,
        [
          [0.6, y * 0.9, 1.4],
          [-0.8, y * 1.3, 3],
          [-1.8, y * 1.5, 4.6],
        ],
        [0.5, 0.36, 0],
        CANE_RING,
        4
      );
    }
  });
}

// ---- Le cerf aux mille spores ----

const HIDE = "#4a4468";
const HIDE_LIGHT = "#635b86";
const HOOF = "#2b2840";
const CAP = "#6ff0e0";
const CAP_WARM = "#ffb0e8";

/** Un petit champignon luisant, son pied à l'origine */
export function glowMushroom(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, 0, 0],
        [0, 0, 1.1],
      ],
      [0.24, 0.2],
      "#e8f7ee",
      4
    );
    for (let k = 0; k < 6; k++) {
      const at = (n: number): Vec => {
        const a = (n / 6) * Math.PI * 2;
        return [Math.cos(a), Math.sin(a), 1];
      };
      b.tri(at(k), at(k + 1), [0, 0, 1.8], CAP, true, true);
    }
  });
}

/** Une spore */
export function spore(): BufferGeometry {
  return build((b) => {
    b.pyramid([0, 0, 0], 0.9, 0.7, 0, CAP);
    b.tri([-0.6, 0, 0.3], [0.6, 0, 0.3], [0, 0, -0.5], CAP, true, true);
    b.tri([0, -0.6, 0.3], [0, 0.6, 0.3], [0, 0, 1], CAP, true, true);
  });
}

export const DEER_HIP = 9.4;

export function sporeDeer(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0, 0, 11.6], 6.6, 2.9, 3.2, HIDE, "x", HIDE_LIGHT);
    tube(
      b,
      [
        [4.6, 0, 12.4],
        [7.4, 0, 16],
        [8.4, 0, 19.4],
      ],
      [2.3, 1.6, 1.25],
      HIDE,
      6
    );
    egg(b, [9.7, 0, 20.2], 2.5, 1.35, 1.45, HIDE, HIDE_LIGHT);
    egg(b, [11.8, 0, 19.5], 0.8, 0.7, 0.65, INK);
    b.tri([-6, -0.8, 12.8], [-6, 0.8, 12.8], [-8, 0, 11], HIDE_LIGHT, true);
    for (const y of [-1, 1]) {
      egg(b, [10.2, y * 1.05, 20.7], 0.3, 0.2, 0.36, CAP, CAP, true);
      b.tri(
        [8.4, y * 0.9, 21],
        [8.9, y * 1, 21.2],
        [7.8, y * 3.2, 21.6],
        HIDE_LIGHT,
        true
      );
      // (ses bois : une couronne)
      tube(
        b,
        [
          [8.7, y * 0.7, 21.3],
          [7.4, y * 3.4, 25],
          [8.4, y * 5.6, 29],
          [10.4, y * 5.4, 32],
        ],
        [0.62, 0.52, 0.4, 0],
        "#8f86a8",
        4
      );
      for (const [from, to] of [
        [
          [7.4, y * 3.4, 25],
          [10.8, y * 3.8, 27.6],
        ],
        [
          [8.1, y * 5, 27.8],
          [6, y * 7.4, 30.4],
        ],
      ] as const) {
        tube(b, [[...from], [...to]], [0.42, 0], "#8f86a8", 4);
      }
      for (const [x, py, z, r, c] of [
        [10.8, 3.8, 27.7, 0.95, CAP],
        [6, 7.4, 30.5, 0.85, CAP_WARM],
        [10.4, 5.4, 32.1, 1.05, CAP],
        [7.5, 3.5, 25.6, 0.75, CAP_WARM],
      ] as const) {
        egg(b, [x, y * py, z], r, r, r * 0.6, c, c, true);
      }
    }
    // (une guirlande de champignons sur le dos)
    for (const [x, y, z, r, c] of [
      [-3.4, 0.9, 14.3, 0.9, CAP],
      [-0.6, -0.8, 14.9, 1.1, CAP_WARM],
      [2.2, 0.7, 14.7, 0.8, CAP],
    ] as const) {
      egg(b, [x, y, z], r, r, r * 0.6, c, c, true);
    }
  });
}

/** Une patte (l'origine : sa hanche) */
export function deerLeg(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, 0, 1.4],
        [0.2, 0, -3.8],
        [0, 0, -9.3],
      ],
      [1.25, 0.6, 0.55],
      [HIDE, HOOF],
      5
    );
  });
}

// ---- L'ours moussu ----

const MOSS = "#6f9a3f";
const MOSS_LIGHT = "#94bd55";
const BROWN = "#7a5a3c";

export const BEAR_HIP = 8;

export function mossyBear(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0, 0, 11], 13, 9, 8, MOSS, "x", MOSS_LIGHT);
    egg(b, [7.5, 0, 12.4], 6.4, 7, 6, MOSS, MOSS_LIGHT);
    // (son arbuste, ses fleurs, une pierre)
    tube(
      b,
      [
        [-3, 1, 17.6],
        [-3.4, 1, 21],
      ],
      [0.7, 0.5],
      "#6a4a2e",
      4
    );
    egg(b, [-3.6, 1, 23.4], 4.2, 4, 3.4, "#4b8536", "#66a546");
    egg(b, [-1, -1.4, 21.6], 2.6, 2.6, 2.1, "#4b8536", "#66a546");
    for (const [x, y, z, c] of [
      [4, 3.4, 18, "#ff9ec4"],
      [7, -2.2, 18.3, "#ffe27a"],
      [1.6, -5, 17, "#ffffff"],
      [-7.6, -3, 16.7, "#ff9ec4"],
      [-8, 4, 16.2, "#ffe27a"],
    ] as const) {
      egg(b, [x, y, z], 0.85, 0.85, 0.5, c);
    }
    egg(b, [-12.6, 0, 11.4], 1.6, 1.6, 1.5, MOSS_LIGHT);
  });
}

/** Sa tête (l'origine : son cou) */
export function bearHead(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [3, 0, 0.6], 5, 4.9, 4.4, BROWN, "x", MOSS_LIGHT);
    egg(b, [7.4, 0, -0.9], 2.8, 2.5, 2, "#c79a6c");
    egg(b, [9.7, 0, 0], 0.9, 1.1, 0.8, INK);
    for (const y of [-1, 1]) {
      egg(b, [1.6, y * 4, 4.2], 1.5, 1.7, 1.7, BROWN, MOSS);
      // (les yeux mi-clos : il dort debout)
      egg(b, [6.4, y * 2.3, 1.7], 0.7, 0.75, 0.32, INK);
    }
  });
}

/** Sa mâchoire (l'origine : sa charnière), pour bâiller */
export function bearJaw(): BufferGeometry {
  return build((b) => {
    egg(b, [2.2, 0, -0.5], 2.3, 2, 0.8, "#c79a6c", "#e0566a");
  });
}

export function bearLeg(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, 0, 2],
        [0, 0, -6.4],
      ],
      [3.2, 2.6],
      BROWN,
      6
    );
    egg(b, [0.8, 0, -6.6], 3.3, 2.7, 1.6, BROWN);
  });
}
