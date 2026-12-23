import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import { bigEgg, egg, tube } from "../hub-wildlife";
import { INK, build } from "./rare-models";

/**
 * Les modèles du littoral (rare-coast.ts), tournés vers +x ; ceux qui nagent, le niveau
 * de l'eau en z = 0. Les pièces de la marionnette ont leur pivot à l'origine.
 */

// ---- La baleine aux étoiles ----

// (assez claire pour se lire sur la mer, la nuit)
const NIGHT = "#3f55b4";
const NIGHT_LIGHT = "#6d8bea";
const STAR = "#ffe68a";

export function starWhale(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [4, 0, 0], 24, 10.5, 10, NIGHT, "x", NIGHT_LIGHT);
    egg(b, [9, 0, -3.6], 17, 8.6, 6.8, "#dfe8f6");
    tube(
      b,
      [
        [-12, 0, 0.6],
        [-26, 0, 2],
        [-36, 0, 5],
      ],
      [8, 3.6, 1.4],
      NIGHT,
      7
    );
    for (const y of [-1, 1]) {
      // (ses nageoires, sa queue)
      b.tri(
        [10, y * 8.6, -2],
        [3, y * 9, -2.4],
        [-2, y * 22, -6],
        NIGHT_LIGHT,
        true,
        true
      );
      b.tri(
        [-34, 0, 4.4],
        [-37.5, 0, 5.4],
        [-45, y * 12, 7],
        NIGHT_LIGHT,
        true,
        true
      );
      b.tri([-34, 0, 4.4], [-45, y * 12, 7], [-38, y * 8, 5.4], NIGHT, true);
      egg(b, [20, y * 7, 0.4], 0.9, 0.7, 0.9, INK);
      egg(b, [20.5, y * 7.5, 0.8], 0.3, 0.3, 0.3, "#ffffff", "#ffffff", true);
    }
    // (une constellation sur le dos : ses étoiles, le fil qui les joint)
    const back = (x: number, y: number): Vec => {
      const u = (x - 4) / 24;
      const v = y / 10.5;
      return [x, y, 10 * Math.sqrt(Math.max(0, 1 - u * u - v * v)) + 0.7];
    };
    const stars = (
      [
        [18, -2, 1.5],
        [12, 2.6, 1.1],
        [6, -1.4, 1.7],
        [0, 3.6, 1.2],
        [-5, -1.8, 1.4],
        [-11, 1.6, 1.1],
        [5, 6, 1],
      ] as const
    ).map(([x, y, r]) => ({ at: back(x, y), r }));
    for (const { at, r } of stars) {
      const [x, y, z] = at;
      for (const turn of [0, 1]) {
        const [dx, dy] = turn ? [r * 2.1, 0] : [0, r * 2.1];
        const [ex, ey] = turn ? [0, r * 0.55] : [r * 0.55, 0];
        b.tri(
          [x - ex, y - ey, z],
          [x + ex, y + ey, z],
          [x + dx, y + dy, z - 0.2],
          STAR,
          true,
          true
        );
        b.tri(
          [x - ex, y - ey, z],
          [x + ex, y + ey, z],
          [x - dx, y - dy, z - 0.2],
          STAR,
          true,
          true
        );
      }
    }
    for (const [i, j] of [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [1, 6],
      [6, 3],
    ]) {
      const p = stars[i].at;
      const q = stars[j].at;
      b.tri(p, q, [q[0] + 0.6, q[1] + 0.6, q[2]], "#a9c0ff", true, true);
    }
  });
}

/** Une goutte de son souffle, qui luit dans la marée */
export function whaleDrop(): BufferGeometry {
  return build((b) => egg(b, [0, 0, 0], 1, 1, 1.3, "#bff4ff", "#e8fdff", true));
}

// ---- Le bernard-l'ermite au kart ----

const RUST = "#b4552f";
const RUST_DARK = "#7c3a24";
const SHELL_PAINT = "#c8483a";
const CRAB = "#f58a4a";
const CRAB_LIGHT = "#ffb27a";

/** Sa coque : un vieux kart rouillé, sa bouche à l'avant (+x) */
export function kartShell(): BufferGeometry {
  return build((b) => {
    b.box([-1, 0, 2.4], 15, 7, 3, 0, SHELL_PAINT);
    b.box([-1, 0, 5.4], 9, 5.4, 1.6, 0, RUST);
    b.box([6.4, 0, 2.2], 2.4, 9.4, 1.6, 0, RUST_DARK);
    // (le dossier, le moteur, le volant encore en place)
    b.box([-4.6, 0, 7], 1.4, 5, 5, 0, RUST_DARK);
    b.box([-7.6, 0, 5.4], 3, 4.4, 2.6, 0, RUST);
    b.prism([0.6, 0, 7], [-0.8, 0, 9.8], 0.32, 0.32, 4, INK);
    b.prism([-0.9, 0, 9.8], [-1.2, 0, 10.4], 2, 2, 8, INK, "#4a4d5c");
    // (trois roues, un essieu nu)
    for (const [x, y] of [
      [4.6, 4.6],
      [-5.8, 4.8],
      [-5.8, -4.8],
    ]) {
      const s = Math.sign(y);
      b.prism(
        [x, y - s * 1.1, 2.4],
        [x, y + s * 1.1, 2.4],
        2.5,
        2.5,
        8,
        "#2b2c34",
        "#b0a89a"
      );
    }
    b.prism([4.6, -3.6, 2.6], [4.6, -5.4, 2.4], 0.5, 0.5, 5, RUST);
    // (une étoile de mer, une algue : elle a pris l'eau)
    egg(b, [2.6, 2.4, 6.4], 1.1, 1, 0.4, "#ffd06a");
    b.tri([-3, -3.4, 5.6], [-1.6, -3.4, 5.6], [-2, -4.2, 1.6], "#4d8f5a", true);
  });
}

/** Une patte, de la coque (l'origine) vers +y */
export function crabLeg(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, 0, 0],
        [0.2, 3.4, 1.8],
        [0.4, 6, -3.2],
      ],
      [0.9, 0.75, 0],
      [CRAB, CRAB_LIGHT],
      5
    );
  });
}

/** Une pince, de la coque (l'origine) vers +x */
export function crabClaw(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, 0, 0],
        [3, 0.6, 0.6],
      ],
      [0.9, 0.8],
      CRAB,
      5
    );
    egg(b, [4.8, 0.6, 1], 2, 1.4, 1.7, CRAB, CRAB_LIGHT);
    b.pyramid([6.4, 0.2, 1.4], 1.3, 2.6, 0.3, CRAB_LIGHT);
    b.tri([5.6, 0, 0.2], [5.6, 1.4, 0.2], [8.2, 0.6, 1], CRAB, true);
  });
}

/** Un œil au bout de sa tige */
export function crabEye(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, 0, 0],
        [0.6, 0, 3],
      ],
      [0.45, 0.4],
      CRAB,
      4
    );
    egg(b, [0.7, 0, 3.8], 1, 1, 1.15, "#ffffff");
    egg(b, [1.45, 0, 3.9], 0.45, 0.5, 0.62, INK);
  });
}

// ---- La tortue-île ----

const SAND = "#ecd9a0";
const SHELL_GREEN = "#5f8f5a";
const SKIN = "#7fb27a";
const SKIN_LIGHT = "#a8d49a";

export function islandTurtle(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0, 0, -1], 27, 22, 9, SHELL_GREEN, "z", SAND);
    egg(b, [-2, 0, 3.6], 17, 14, 5.4, SAND);
    // (un palmier, un peu d'herbe, un coquillage)
    tube(
      b,
      [
        [-3, 1, 7],
        [-1, 1, 16],
        [2.4, 1, 24],
      ],
      [1.5, 1.1, 0.85],
      "#9a7148",
      6
    );
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const mid: Vec = [2.4 + c * 6, 1 + s * 6, 26];
      const tip: Vec = [2.4 + c * 11.5, 1 + s * 11.5, 20.6];
      const side = (w: number): Vec => [
        mid[0] - s * w,
        mid[1] + c * w,
        mid[2] - 0.6,
      ];
      b.tri([2.4, 1, 24.4], side(1.7), side(-1.7), "#4f9a45", true);
      b.tri(side(1.7), tip, side(-1.7), "#63b352", true);
    }
    for (const y of [-0.6, 1, 2.4]) {
      egg(b, [3.2, y, 23.4], 0.9, 0.9, 1, "#7a5230");
    }
    for (const [x, y] of [
      [6, -7],
      [-10, 6],
      [-9, -7],
    ]) {
      for (const d of [-0.9, 0, 0.9]) {
        b.tri(
          [x + d - 0.4, y, 6],
          [x + d + 0.4, y, 6],
          [x + d * 1.8, y + d * 0.6, 10],
          "#6fa94e",
          true
        );
      }
    }
    egg(b, [9, 6, 6.6], 1.4, 1.1, 0.8, "#ffc6c0");
  });
}

/** Sa tête (l'origine : son cou) */
export function turtleHead(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [-5, 0, -2],
        [3, 0, 1],
      ],
      [4, 3.4],
      SKIN,
      6
    );
    bigEgg(b, [6, 0, 2.4], 6.4, 5, 4.6, SKIN, "x", SKIN_LIGHT);
    egg(b, [11, 0, 0.8], 2.4, 2.8, 2, SKIN_LIGHT);
    for (const y of [-1, 1]) {
      egg(b, [8, y * 3.9, 4], 1.5, 1, 1.6, "#fff6d8");
      egg(b, [8.7, y * 4.5, 4.1], 0.7, 0.5, 1, INK);
      egg(b, [13, y * 1, 1.6], 0.3, 0.3, 0.3, INK);
    }
  });
}

/** Ses deux paupières, posées sur ses yeux (l'origine : son cou) */
export function turtleLids(): BufferGeometry {
  return build((b) => {
    for (const y of [-1, 1]) {
      egg(b, [8.2, y * 4.1, 4.1], 1.9, 1.35, 2, SKIN, SKIN_LIGHT);
    }
  });
}

/** Une nageoire, de l'épaule (l'origine) vers +y */
export function turtleFlipper(): BufferGeometry {
  return build((b) => {
    b.tri([4, 0, 0], [-3, 0, 0], [-2, 13, -0.6], SKIN, true);
    b.tri([4, 0, 0.1], [-2, 13, -0.5], [3.4, 9, 0], SKIN_LIGHT, true);
  });
}

// ---- Le perroquet fantôme ----

const FEATHER = "#6fe6d2";
const FEATHER_LIGHT = "#b6fff0";
const FEATHER_DARK = "#3fa9c2";

export function phantomParrot(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0, 0, 4.6], 1.9, 1.8, 2.9, FEATHER, "z", FEATHER_LIGHT);
    egg(b, [0.9, 0, 4.2], 1.4, 1.3, 2, FEATHER_LIGHT);
    // (une patte, une patte de bois)
    tube(
      b,
      [
        [0.3, 0.8, 2.2],
        [0.4, 0.8, 0],
      ],
      [0.3, 0.26],
      "#ffd98a",
      4
    );
    b.prism([0.3, -0.8, 2.4], [0.4, -0.8, 0], 0.42, 0.2, 5, "#c99a62");
    for (const [y, l] of [
      [-0.5, 5.4],
      [0.5, 6.2],
      [0, 7],
    ]) {
      b.tri(
        [-1.2, y - 0.4, 2.8],
        [-1.2, y + 0.4, 2.8],
        [-l * 0.62, y, 2.8 - l * 0.8],
        FEATHER_DARK,
        true
      );
    }
  });
}

/** Sa tête (l'origine : son cou) */
export function parrotHead(): BufferGeometry {
  return build((b) => {
    egg(b, [0.2, 0, 1.1], 1.65, 1.5, 1.55, FEATHER, FEATHER_LIGHT);
    egg(b, [1.8, 0, 1.2], 0.95, 0.6, 0.75, "#fff2c0");
    b.tri([2, -0.4, 1.2], [2, 0.4, 1.2], [2.5, 0, -0.4], "#ffd98a", true);
    for (const y of [-1, 1]) {
      egg(b, [1, y * 1.15, 1.6], 0.4, 0.3, 0.45, "#ffffff", "#ffffff", true);
      egg(b, [1.2, y * 1.4, 1.6], 0.18, 0.14, 0.24, INK);
    }
    for (const [x, z] of [
      [-0.6, 4],
      [-1.4, 3.6],
      [0.2, 4.2],
    ]) {
      b.tri(
        [x + 0.4, 0, 2.2],
        [x + 1.1, 0, 2.2],
        [x - 0.6, 0, z],
        FEATHER_DARK,
        true
      );
    }
  });
}

/** Une aile, de l'épaule (l'origine) vers +y */
export function parrotWing(): BufferGeometry {
  return build((b) => {
    b.tri([0.9, 0, 0], [-1, 0, 0], [-0.7, 3.8, 0], FEATHER_DARK, true);
    b.tri([0.9, 0, 0.05], [-0.7, 3.8, 0.05], [0.5, 2.6, 0.1], FEATHER, true);
  });
}

/** Une plume qui tombe */
export function parrotFeather(): BufferGeometry {
  return build((b) => {
    b.tri([0, -0.4, 0], [0, 0.4, 0], [1.9, 0, 0.2], FEATHER_LIGHT, true, true);
    b.tri([0, -0.4, 0], [0, 0.4, 0], [-0.8, 0, 0.1], FEATHER_DARK, true);
  });
}
