import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import { bigEgg, egg, tube } from "../hub-wildlife";
import { INK, build } from "./rare-models";

/**
 * Les modèles de la toundra, du volcan, des piliers et du marais (rare-heights.ts),
 * tournés vers +x, leurs pieds en z = 0 ; les pièces de la marionnette ont leur pivot à
 * l'origine.
 */

// ---- Le mammouth fantôme ----

const GHOST = "#bfe4ff";
const GHOST_LIGHT = "#e6f6ff";
const GHOST_DARK = "#8dc0ea";
export const MAMMOTH_HIP = 14;

export function ghostMammoth(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [-2, 0, 20], 14, 9, 9.5, GHOST, "x", GHOST_LIGHT);
    egg(b, [3, 0, 27], 7, 6.4, 5.6, GHOST, GHOST_LIGHT);
    // (sa tête, son toupet, ses oreilles)
    bigEgg(b, [14, 0, 25.5], 6.2, 6, 7, GHOST, "z", GHOST_LIGHT);
    egg(b, [13, 0, 32.4], 3.6, 3.4, 2.6, GHOST_LIGHT);
    // (sa laine qui pend)
    for (const y of [-1, 1]) {
      for (const [x0, x1] of [
        [-13, -7],
        [-8, -2],
        [-3, 3],
        [2, 8],
      ]) {
        b.tri(
          [x0, y * 7.4, 17],
          [x1, y * 7.4, 17],
          [(x0 + x1) / 2, y * 7.8, 9],
          GHOST_DARK,
          true
        );
      }
      b.tri(
        [12, y * 5.2, 29],
        [11, y * 5.4, 22.6],
        [8.4, y * 9.4, 24],
        GHOST_DARK,
        true
      );
      egg(b, [18.6, y * 3.2, 26.6], 0.5, 0.6, 0.8, "#ffffff", "#ffffff", true);
      // (ses longues défenses)
      tube(
        b,
        [
          [17.6, y * 2.6, 21],
          [22, y * 5.6, 15],
          [28.5, y * 6.4, 13.4],
          [33.5, y * 3.6, 18],
        ],
        [1.3, 1.15, 0.85, 0],
        "#ffffff",
        5
      );
    }
    tube(
      b,
      [
        [-15.4, 0, 22],
        [-18, 0, 14],
      ],
      [0.9, 0.3],
      GHOST_DARK,
      4
    );
  });
}

export function mammothLeg(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, 0, 2],
        [0, 0, -8],
        [0, 0, -14],
      ],
      [4, 3.3, 3.8],
      [GHOST, GHOST_DARK],
      6
    );
  });
}

/** La longueur d'un morceau de sa trompe */
export const TRUNK_LENGTH = 5;
export function mammothTrunk(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, 0, -0.4],
        [0, 0, TRUNK_LENGTH + 0.4],
      ],
      [2, 1.8],
      GHOST,
      5
    );
  });
}

export function snowFlake(): BufferGeometry {
  return build((b) => {
    b.tri([-0.8, 0, 0], [0.8, 0, 0], [0, 0, 1.3], "#ffffff", true, true);
    b.tri([0, -0.8, 0.8], [0, 0.8, 0.8], [0, 0, -0.5], "#ffffff", true, true);
  });
}

// ---- Le phénix de cendre ----

const ASH = "#8f8a8c";
const ASH_LIGHT = "#b8b2b0";
const ASH_DARK = "#5c575c";
const EMBER = "#ff7a2a";
const EMBER_LIGHT = "#ffc14a";

/** De loin, un tas de cendres */
export function ashHeap(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0, 0, 0.6], 5.2, 4.8, 3.4, ASH, "z", ASH_LIGHT);
    egg(b, [3, 2, 0.4], 2.6, 2.4, 1.6, ASH_DARK, ASH);
    egg(b, [-2.6, -2.6, 0.4], 2.8, 2.4, 1.8, ASH_DARK, ASH);
    for (const [x, y, z] of [
      [1.6, -2.4, 2.8],
      [-1.8, 1.8, 3.3],
      [3.6, 0.4, 1.8],
    ]) {
      egg(b, [x, y, z], 0.4, 0.4, 0.3, EMBER, EMBER, true);
    }
  });
}

export function ashPhoenix(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0, 0, 6], 3.4, 2.4, 2.6, ASH, "x", ASH_LIGHT);
    tube(
      b,
      [
        [2, 0, 7],
        [4, 0, 10],
        [4.6, 0, 12.6],
      ],
      [1.7, 1, 0.9],
      ASH,
      6
    );
    egg(b, [5.2, 0, 13.4], 1.7, 1.2, 1.2, ASH_LIGHT);
    b.tri(
      [6.4, -0.5, 13.7],
      [6.4, 0.5, 13.7],
      [8.6, 0, 12.8],
      EMBER_LIGHT,
      true,
      true
    );
    for (const y of [-1, 1]) {
      egg(
        b,
        [5.8, y * 0.95, 13.8],
        0.3,
        0.2,
        0.34,
        EMBER_LIGHT,
        EMBER_LIGHT,
        true
      );
      b.tri(
        [0.4, y * 0.8, 4],
        [1.2, y * 0.8, 4],
        [0.8, y * 1, 0.6],
        EMBER,
        true,
        true
      );
      // (les braises entre ses plumes)
      for (const [x, z] of [
        [1.4, 6.4],
        [-0.4, 5.4],
        [-1.6, 6.8],
      ]) {
        egg(b, [x, y * 2.1, z], 0.55, 0.4, 0.4, EMBER, EMBER, true);
      }
    }
    // (sa huppe, sa longue queue)
    for (const [y, z] of [
      [-0.7, 16.4],
      [0, 17.4],
      [0.7, 16.4],
    ]) {
      b.tri(
        [5, y - 0.3, 14.2],
        [5, y + 0.3, 14.2],
        [3.4, y * 1.6, z],
        EMBER,
        true,
        true
      );
    }
    for (const y of [-2.6, 0, 2.6]) {
      b.tri(
        [-2.6, y * 0.3 - 0.5, 6],
        [-2.6, y * 0.3 + 0.5, 6],
        [-9, y, 3.6],
        ASH_DARK,
        true
      );
      b.tri(
        [-7, y * 0.8 - 0.5, 4.4],
        [-7, y * 0.8 + 0.5, 4.4],
        [-12, y * 1.4, 2.6],
        EMBER,
        true,
        true
      );
    }
  });
}

/** Une aile déployée, de l'épaule (l'origine) vers +y */
export function phoenixWing(): BufferGeometry {
  return build((b) => {
    const joint: Vec = [1.2, 5.4, 1.4];
    b.tri([1.6, 0, 0], [-1.6, 0, 0], joint, ASH_LIGHT, true);
    for (const [k, [x, y]] of [
      [-3.4, 3.4],
      [-4, 7],
      [-2.8, 10.6],
      [-0.2, 13],
    ].entries()) {
      const from: Vec = [-1.6 + k * 0.7, k * 1.7, 0.4 * k];
      const next: Vec = [-0.9 + k * 0.7, k * 1.7 + 1.9, 0.4 * k + 0.4];
      b.tri(from, next, [x, y, 0.6], k % 2 ? ASH : ASH_DARK, true);
      const tip: Vec = [x * 1.3, y * 1.14, 0.7];
      b.tri(
        [x * 0.8 - 0.4, y * 0.9, 0.62],
        [x * 0.8 + 0.5, y * 0.94, 0.62],
        tip,
        EMBER,
        true,
        true
      );
    }
  });
}

export function ember(): BufferGeometry {
  return build((b) => {
    b.tri([-0.5, 0, 0], [0.5, 0, 0], [0, 0, 1], EMBER_LIGHT, true, true);
    b.tri([0, -0.5, 0.6], [0, 0.5, 0.6], [0, 0, -0.4], EMBER, true, true);
  });
}

// ---- Le dragon de cascade ----

const FOAM = "#f2fdff";
const WATER = "#9fe0f2";
const WATER_DEEP = "#5fbfe0";
export const COIL_LENGTH = 6;

/** Un anneau de son corps d'eau, debout, une crête d'écume */
export function waterRing(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, 0, -0.6],
        [0, 0, COIL_LENGTH + 0.6],
      ],
      [3, 2.8],
      WATER,
      7
    );
    b.tri(
      [2.6, 0, 0.6],
      [2.6, 0, COIL_LENGTH - 0.4],
      [5.4, 0, 1],
      FOAM,
      true,
      true
    );
  });
}

export function waterDragonHead(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [2, 0, 0], 5, 3.9, 3.5, WATER, "x", FOAM);
    egg(b, [7, 0, -0.6], 3.4, 2.5, 1.8, WATER, FOAM);
    egg(b, [5.6, 0, -2.4], 3, 2, 0.9, WATER_DEEP);
    for (const y of [-1, 1]) {
      egg(b, [4.4, y * 2.5, 2.1], 0.9, 0.7, 1, "#1c4c6e");
      egg(b, [4.9, y * 2.9, 2.5], 0.32, 0.3, 0.36, "#ffffff", "#ffffff", true);
      // (ses cornes, sa crinière, ses moustaches d'écume)
      tube(
        b,
        [
          [0.4, y * 2, 2.6],
          [-3.4, y * 3, 6],
          [-7.4, y * 3.4, 7],
        ],
        [0.9, 0.6, 0],
        FOAM,
        4
      );
      b.tri(
        [1, y * 3.4, 0],
        [-1, y * 3.2, 1.6],
        [-7, y * 7.4, 0.4],
        FOAM,
        true,
        true
      );
      b.tri(
        [1, y * 3.4, -1],
        [-1, y * 3, -1.6],
        [-6, y * 6.4, -3],
        WATER_DEEP,
        true
      );
      b.tri(
        [9, y * 1.8, -0.8],
        [8, y * 2.2, -0.4],
        [2.6, y * 8.6, -3.4],
        FOAM,
        true,
        true
      );
    }
  });
}

/** Une goutte d'écume */
export function splashDrop(): BufferGeometry {
  return build((b) => egg(b, [0, 0, 0], 1.3, 1.3, 1.5, WATER, FOAM));
}

// ---- Le singe d'or musicien ----

const FUR = "#f09a2e";
const FUR_LIGHT = "#ffc860";
const FACE = "#a8cbe8";

/** Assis, une flûte de bambou aux lèvres (sa tête à part) */
export function musicianMonkey(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0, 0, 4.6], 3.1, 3, 4.2, FUR, "z", FUR);
    egg(b, [1.5, 0, 4.4], 2.2, 2.1, 2.8, FUR_LIGHT);
    // (ses jambes repliées, sa queue)
    for (const y of [-1, 1]) {
      tube(
        b,
        [
          [0.6, y * 2.2, 2],
          [4, y * 3, 3.4],
          [5.4, y * 2.4, 0.6],
        ],
        [1.5, 1.1, 0.7],
        FUR,
        5
      );
      egg(b, [6, y * 2.4, 0.5], 1.2, 0.8, 0.5, "#6a4a3a");
    }
    tube(
      b,
      [
        [-2.4, 0, 1.6],
        [-6, 1.6, 0.8],
        [-8, 4, 2],
      ],
      [0.8, 0.6, 0.4],
      FUR_LIGHT,
      5
    );
    // (ses bras levés, sa flûte de travers)
    tube(
      b,
      [
        [0.4, 2.6, 7],
        [3, 4, 7],
        [4, 3.6, 9.6],
      ],
      [0.95, 0.8, 0.6],
      FUR,
      5
    );
    tube(
      b,
      [
        [0.4, -2.6, 7],
        [3.4, -1.6, 7.2],
        [4.4, 1.2, 9.6],
      ],
      [0.95, 0.8, 0.6],
      FUR,
      5
    );
    b.prism([4.3, -1.4, 9.9], [4.1, 7, 9.7], 0.42, 0.42, 5, "#a8c65e");
  });
}

/** Sa tête (l'origine : son cou) */
export function monkeyHead(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0.4, 0, 2.6], 2.6, 2.9, 2.7, FUR, "z", FUR_LIGHT);
    egg(b, [1.9, 0, 2.6], 1.4, 1.9, 1.8, FACE);
    egg(b, [3, 0, 1.6], 0.6, 1, 0.7, "#d8e8f4");
    for (const y of [-1, 1]) {
      egg(b, [3, y * 0.8, 3.1], 0.3, 0.36, 0.2, INK);
      egg(b, [0.6, y * 2.9, 2.6], 0.6, 0.8, 0.9, FACE);
    }
    b.tri([0.6, -0.9, 4.8], [0.6, 0.9, 4.8], [0, 0, 6.6], FUR_LIGHT, true);
  });
}

/** Un singe assis qui écoute */
export function listeningMonkey(): BufferGeometry {
  return build((b) => {
    egg(b, [0, 0, 3], 2.4, 2.4, 3.2, FUR, FUR_LIGHT);
    egg(b, [0.6, 0, 7.4], 2, 2.2, 2, FUR, FUR_LIGHT);
    egg(b, [1.8, 0, 7.2], 1, 1.4, 1.3, FACE);
    for (const y of [-0.6, 0.6]) {
      egg(b, [2.7, y, 7.5], 0.22, 0.24, 0.3, INK);
      tube(
        b,
        [
          [0.6, y * 3, 1.6],
          [3.4, y * 3, 0.6],
        ],
        [1, 0.6],
        FUR,
        4
      );
    }
  });
}

/** Une note qui s'envole */
export function musicNote(): BufferGeometry {
  return build((b) => {
    egg(b, [0, 0, 0], 0.4, 0.95, 0.7, "#fff2b0", "#fff2b0", true);
    b.tri([0, 0.7, 0], [0, 1.1, 0], [0, 0.9, 3.6], "#fff2b0", true, true);
    b.tri([0, 0.9, 3.6], [0, 0.9, 2.6], [0, 2.4, 2.2], "#fff2b0", true, true);
  });
}

// ---- L'axolotl lanterne ----

const PINK = "#ff9ec0";
const PINK_LIGHT = "#ffc4d8";
const GILL = "#ff5fa8";

export function lanternAxolotl(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [-3, 0, 2.6], 9, 4.6, 4.2, PINK, "x", PINK_LIGHT);
    bigEgg(b, [8, 0, 4.2], 6, 7, 4.8, PINK, "x", PINK_LIGHT);
    // (sa queue : une nageoire)
    b.tri([-10, 0, 4.6], [-10, 0, 0.6], [-20, 0, 3], PINK, true);
    b.tri([-8, 0, 5.6], [-10, 0, 4], [-19, 0, 5.6], PINK_LIGHT, true);
    for (const y of [-1, 1]) {
      egg(b, [12.2, y * 4.3, 6], 0.9, 0.9, 1.1, INK);
      egg(b, [12.9, y * 4.6, 6.5], 0.3, 0.3, 0.36, "#ffffff", "#ffffff", true);
      egg(b, [12.8, y * 3.4, 3.8], 0.7, 1, 0.6, "#ff7aa8");
      // (ses petites pattes)
      tube(
        b,
        [
          [3, y * 4, 1.4],
          [5, y * 7.4, 0.8],
        ],
        [1.1, 0.6],
        PINK,
        5
      );
    }
    // (son sourire)
    for (const [y0, z0, y1, z1] of [
      [-2.6, 4, -1.2, 3.1],
      [-1.2, 3.1, 1.2, 3.1],
      [1.2, 3.1, 2.6, 4],
    ]) {
      b.tri([14, y0, z0], [14, y1, z1], [14, y1, z1 + 0.5], "#a83a66", true);
      b.tri(
        [14, y0, z0],
        [14, y1, z1 + 0.5],
        [14, y0, z0 + 0.5],
        "#a83a66",
        true
      );
    }
  });
}

/** Un plumet de branchie, de sa base (l'origine) vers +y */
export function axolotlGill(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, 0, 0],
        [-1.6, 4.4, 0.8],
        [-3.8, 8, 0.4],
      ],
      [0.8, 0.6, 0],
      GILL,
      4
    );
    for (const [k, at] of [0.3, 0.55, 0.8].entries()) {
      const x = -3.4 * at;
      const y = 7.6 * at;
      const l = 2.6 - k * 0.5;
      b.tri(
        [x, y - 0.5, 0.6],
        [x, y + 0.5, 0.6],
        [x - 0.4, y + 0.8, 0.6 + l],
        "#ffb0d8",
        true,
        true
      );
      b.tri(
        [x, y - 0.5, 0.4],
        [x, y + 0.5, 0.4],
        [x - 0.8, y + 0.8, 0.4 - l * 0.7],
        "#ffb0d8",
        true,
        true
      );
    }
  });
}

/** Un feu follet */
export function wispLight(): BufferGeometry {
  return build((b) => {
    egg(b, [0, 0, 0], 0.9, 0.9, 1, "#9dffd0", "#d8ffe8", true);
    b.pyramid([0, 0, 0.6], 0.9, 1.6, 0.4, "#9dffd0");
  });
}

/** Sa grosse bulle : trois cercles, un reflet (rayon 1) */
export function bubble(): BufferGeometry {
  return build((b) => {
    const n = 12;
    const round = (k: number, r: number): [number, number] => {
      const a = (k / n) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r];
    };
    const places: ((u: number, v: number) => Vec)[] = [
      (u, v) => [u, v, 0],
      (u, v) => [u, 0, v],
      (u, v) => [0, u, v],
    ];
    for (const at of places) {
      for (let k = 0; k < n; k++) {
        const a = at(...round(k, 1));
        const c = at(...round(k + 1, 1));
        const d = at(...round(k, 0.94));
        const e = at(...round(k + 1, 0.94));
        b.tri(a, c, d, "#d8fbff", true, true);
        b.tri(c, e, d, "#d8fbff", true, true);
      }
    }
    egg(b, [0.45, 0.45, 0.62], 0.12, 0.12, 0.16, "#ffffff", "#ffffff", true);
  });
}
