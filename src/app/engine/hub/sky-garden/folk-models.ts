import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { FOLK_FLOAT, type SkyFolk } from "./sky-folk";
import { built } from "./sky-models";
import type { SkyTrialId } from "./sky-trials";

/**
 * Les Légers (leur corps, qui flotte ; leur lest, posé), les rosaces des défis et leur
 * enseigne, la flèche qui montre la suite. Modelés tournés vers +y, le sol à 0.
 */

const EYE = "#2f2738";
const ROPE = "#d9b98a";
const GOLD = "#e9b949";
const PALE = "#f6f1e6";
const TURN = Math.PI * 2;

/** Une forme ronde autour de la verticale : des [rayon, hauteur] de bas en haut */
function lathe(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  rows: readonly (readonly [number, number, string])[],
  sides = 10
) {
  for (let k = 0; k + 1 < rows.length; k++) {
    const [[r0, z0], [r1, z1, color]] = [rows[k], rows[k + 1]];
    b.prism(
      [x, y, z + z0],
      [x, y, z + z1],
      r0,
      r1,
      sides,
      color,
      undefined,
      k === 0
    );
  }
}

/** Un Léger : une goutte à l'envers, les joues roses, une corde qui le retient */
export function lightfolkModel(folk: SkyFolk): BufferGeometry {
  const { skin, coat, trim } = folk;
  return built(31, (b) => {
    const o: Vec = [0, 0, 0];
    lathe(b, o, [
      [0.15, 0, coat],
      [0.9, 0.9, coat],
      [2, 2.6, coat],
      [2.35, 4, coat],
      [2.1, 4.9, trim],
      [2.3, 5.2, skin],
      [2.75, 6.6, skin],
      [2.5, 8.2, skin],
      [1.4, 9.3, skin],
      [0.1, 9.6, skin],
    ]);
    // (la corde, de sa ceinture à son lest)
    b.prism([0, 0, 0.6], [0.4, 0, -1.8], 0.2, 0.2, 4, ROPE);
    b.prism([0.4, 0, -1.8], [0, 0, -FOLK_FLOAT + 1.4], 0.2, 0.2, 4, ROPE);
    for (const s of [-1, 1]) {
      // (les yeux, leur éclat, les joues, les bras écartés de qui flotte)
      b.box([s * 0.95, 2.52, 6.7], 0.55, 0.4, 1.05, 0, EYE, true);
      b.box([s * 0.95 + 0.12, 2.72, 7.3], 0.2, 0.1, 0.24, 0, "#ffffff", true);
      b.box([s * 1.75, 2.02, 6], 0.75, 0.4, 0.5, -s * 0.5, "#ff9a9a", true);
      b.prism([s * 1.9, 0.2, 4], [s * 3.6, 0.9, 5.2], 0.55, 0.4, 5, coat);
      b.blob([s * 3.9, 1, 5.4], 0.6, 0.6, skin, 0.05);
    }
    b.box([0, 2.6, 5.9], 0.9, 0.3, 0.22, 0, "#a3545c", true);
    HATS[folk.hat](b, trim);
  });
}

const HATS: Readonly<
  Record<SkyFolk["hat"], (b: LowPolyBuilder, trim: string) => void>
> = {
  // (un canotier, une étiquette de bagage oubliée)
  voyage: (b, trim) => {
    b.prism(
      [0, 0, 8.5],
      [0, 0.1, 8.9],
      3.6,
      3.5,
      12,
      "#f4dfa8",
      undefined,
      true
    );
    b.prism([0, 0.1, 8.9], [0, 0.1, 9.5], 2.2, 2.15, 12, "#d8576a");
    b.prism([0, 0.1, 9.5], [0, 0.1, 10.6], 2.15, 2, 12, "#f4dfa8");
    b.box([2.6, -1.6, 7.4], 0.9, 0.14, 1.4, 0.5, trim, true);
  },
  // (un chignon qui est un petit nuage)
  chignon: (b) => {
    b.blob([0, -0.6, 8.7], 2.5, 1.5, PALE, 0.05);
    b.blob([0, -0.4, 10.6], 1.6, 1.3, PALE, 0.05);
    b.blob([0.8, -0.8, 11.8], 0.9, 0.8, PALE, 0.05);
    b.prism([-2.4, -0.4, 10.3], [2.6, -0.6, 11], 0.13, 0.13, 4, GOLD);
  },
  paille: (b, trim) => {
    b.prism([0, 0, 8.2], [0, 0, 8.7], 4.4, 4, 12, "#e2c273", undefined, true);
    b.prism([0, 0, 8.7], [0, 0, 10.8], 2.5, 1.3, 10, "#efd48a");
    b.pyramid([1.9, 1.9, 9.6], 1.3, -0.9, 0.4, "#ff8f76");
    b.blob([1.9, 1.9, 9.6], 0.35, 0.35, trim, 0);
  },
  // (une visière de caissier, de belles moustaches)
  visiere: (b, trim) => {
    b.prism([0, 0, 8], [0, 0, 8.6], 2.65, 2.45, 10, trim);
    b.prism(
      [0, 1.5, 8.5],
      [0, 1.6, 8.75],
      2.4,
      2.2,
      10,
      "#59b5a0",
      undefined,
      true
    );
    for (const s of [-1, 1]) {
      b.prism(
        [s * 0.2, 2.7, 6.2],
        [s * 1.6, 2.5, 5.7],
        0.34,
        0.26,
        5,
        "#6b4d3c"
      );
      b.prism(
        [s * 1.6, 2.5, 5.7],
        [s * 2.3, 2.3, 6.4],
        0.26,
        0.06,
        5,
        "#6b4d3c"
      );
    }
  },
  // (un béret, une plume démesurée ; une fraise de théâtre)
  plume: (b, trim) => {
    b.prism([0, 0, 4.7], [0, 0, 5.3], 3.2, 3.3, 12, PALE, undefined, true);
    b.prism(
      [0, 0, 8.4],
      [0.4, 0, 9.4],
      2.5,
      3.1,
      10,
      "#8e2530",
      undefined,
      true
    );
    b.prism([0.4, 0, 9.4], [0.6, 0, 10], 3.1, 1, 10, "#8e2530");
    const quill: Vec[] = [
      [2, 0.6, 9.2],
      [3.6, -0.6, 11.6],
      [3.6, -2.6, 13.2],
      [2.4, -4.6, 13.2],
    ];
    for (let k = 0; k + 1 < quill.length; k++) {
      b.prism(
        quill[k],
        quill[k + 1],
        0.3 + (k ? 0.45 : 0),
        k === 2 ? 0.1 : 0.75,
        5,
        trim
      );
    }
  },
};

/** Ce qui le retient, posé dans l'herbe */
export function ballastModel(folk: SkyFolk): BufferGeometry {
  return built(32, (b) => {
    b.prism([0, 0, 0.2], [0, 0, 0.9], 1.5, 1.4, 8, ROPE);
    switch (folk.ballast) {
      case "valise": {
        b.box([0, 0, 0], 5.2, 2.4, 3.6, 0.3, "#a45f3b");
        for (const s of [-1.6, 1.6]) {
          b.box(
            [Math.cos(0.3) * s, Math.sin(0.3) * s, 0],
            0.6,
            2.6,
            3.75,
            0.3,
            "#6f3c26"
          );
        }
        b.box([0.4, 1.26, 1.2], 1.3, 0.2, 1, 0.3, "#8fd3f0", true);
        b.box([0, 0, 3.6], 1.8, 0.5, 0.5, 0.3, "#6f3c26");
        break;
      }
      case "fer": {
        // (un fer à l'ancienne : sa semelle en pointe, sa poignée de bois)
        const at = (k: number, z: number): Vec =>
          (
            [
              [-1.7, -2.4, z],
              [1.7, -2.4, z],
              [1.5, 0.8, z],
              [0, 3.4, z],
              [-1.5, 0.8, z],
            ] as Vec[]
          )[k % 5];
        for (let k = 0; k < 5; k++) {
          b.tri(at(k, 0), at(k + 1, 0), at(k + 1, 1.5), "#69707c", true);
          b.tri(at(k, 0), at(k + 1, 1.5), at(k, 1.5), "#69707c", true);
          b.tri(at(k, 1.5), at(k + 1, 1.5), [0, 0, 1.9], "#8b94a3", true);
        }
        b.prism([0, -1.7, 1.6], [0, -1.7, 3.4], 0.3, 0.3, 5, "#69707c");
        b.prism([0, 1.3, 1.6], [0, 1.3, 3.4], 0.3, 0.3, 5, "#69707c");
        b.prism(
          [0, -2.3, 3.5],
          [0, 1.9, 3.5],
          0.55,
          0.55,
          7,
          "#a87347",
          undefined,
          true
        );
        break;
      }
      case "arrosoir": {
        b.prism([0, 0, 0], [0, 0, 3.4], 2, 1.7, 10, "#5f9ed0", "#a5e6f4");
        b.prism([0, 1.5, 0.8], [0, 4.4, 3.6], 0.45, 0.34, 6, "#4b86b6");
        b.prism([0, 4.2, 3.4], [0, 5, 4.2], 0.4, 1, 8, "#4b86b6", GOLD);
        for (const [p, q] of [
          [
            [0, -1.5, 3],
            [0, -3.1, 2.4],
          ],
          [
            [0, -3.1, 2.4],
            [0, -1.8, 0.7],
          ],
        ] as [Vec, Vec][]) {
          b.prism(p, q, 0.26, 0.26, 5, "#4b86b6");
        }
        break;
      }
      case "caisse": {
        b.box([0, 0, 0], 4.6, 3.8, 2.4, 0.2, "#8c5a3a");
        b.box([0, -0.5, 2.4], 4.2, 2.4, 2.2, 0.2, GOLD);
        for (let k = 0; k < 6; k++) {
          b.blob(
            [-1.2 + (k % 3) * 1.2, 1.2, 2.7 + (k > 2 ? 0.6 : 0)],
            0.36,
            0.3,
            PALE,
            0
          );
        }
        b.box([0, -0.7, 4.6], 2.6, 0.5, 1.1, 0.2, "#fff6d8", true);
        b.prism([2.4, -0.2, 3.4], [3.3, 0.2, 4.6], 0.18, 0.18, 4, "#69707c");
        break;
      }
      case "buste": {
        // (Ulysse, en marbre : la même plume)
        b.box([0, 0, 0], 3.2, 3.2, 1.8, 0, "#ded4c4");
        b.prism([0, 0, 1.8], [0, 0, 3.2], 1.7, 0.7, 8, PALE);
        b.blob([0, 0, 4.4], 1.35, 1.5, PALE, 0.02);
        b.prism([0.1, 0, 5.4], [0.2, 0, 6], 1.5, 1.2, 8, GOLD);
        b.prism([1, 0, 5.8], [1.8, -1.2, 7.4], 0.35, 0.1, 4, GOLD);
      }
    }
  });
}

/** La rosace d'un défi, à fleur d'herbe : un anneau d'or qui luit, des pétales de marbre */
export function padModel(id: SkyTrialId, radius: number): BufferGeometry {
  const tint = { vol: "#8fd3f0", figures: "#ff9fc0", sauts: "#ffd45e" }[id];
  return built(40, (b) => {
    const sides = 24;
    const at = (k: number, r: number, z: number): Vec => [
      Math.cos((k / sides) * TURN) * r,
      Math.sin((k / sides) * TURN) * r,
      z,
    ];
    const band = (
      k: number,
      r0: number,
      r1: number,
      z: number,
      color: string,
      bright = false
    ) => {
      b.tri(at(k, r0, z), at(k, r1, z), at(k + 1, r1, z), color, true, bright);
      b.tri(
        at(k, r0, z),
        at(k + 1, r1, z),
        at(k + 1, r0, z),
        color,
        true,
        bright
      );
    };
    for (let k = 0; k < sides; k++) {
      band(k, 0, radius * 0.72, 0.85, k % 4 < 2 ? PALE : tint);
      band(k, radius * 0.72, radius * 0.84, 0.85, tint, true);
      band(k, radius * 0.84, radius, 0.85, k % 2 ? GOLD : "#c4932f");
    }
  });
}

/** Son enseigne, qui tourne au-dessus : une hélice, une vrille, trois chevrons */
export function signModel(id: SkyTrialId): BufferGeometry {
  return built(41, (b) => {
    if (id === "vol") {
      b.prism([0, -0.9, 0], [0, 0.9, 0], 1.1, 1.1, 8, GOLD, undefined, true);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TURN + 0.4;
        const at = (r: number, off: number): Vec => [
          Math.cos(a + off) * r,
          0,
          Math.sin(a + off) * r,
        ];
        b.tri(at(1, 0), at(5.6, -0.16), at(5.6, 0.3), "#8fd3f0", true, true);
        b.tri(at(1, 0), at(5.6, 0.3), at(2, 0.7), "#8fd3f0", true, true);
      }
    } else if (id === "figures") {
      const at = (k: number): Vec => {
        const a = k * 0.62;
        const r = 1 + k * 0.24;
        return [Math.cos(a) * r, 0, Math.sin(a) * r];
      };
      for (let k = 0; k < 19; k++) {
        const [p, q] = [at(k), at(k + 1)];
        const up = (v: Vec, y: number): Vec => [v[0], y, v[2]];
        b.tri(up(p, -0.7), up(q, -0.7), up(q, 0.7), "#ff9fc0", true, true);
        b.tri(up(p, -0.7), up(q, 0.7), up(p, 0.7), "#ff9fc0", true, true);
        b.prism(p, q, 0.42, 0.42, 4, GOLD);
      }
    } else {
      for (let k = 0; k < 3; k++) {
        const z = -3.6 + k * 3;
        for (const s of [-1, 1]) {
          b.tri(
            [0, 0, z + 2.6],
            [s * 4, 0, z - 0.6],
            [s * 4, 0, z + 1.2],
            "#ffd45e",
            true,
            true
          );
          b.tri(
            [0, 0, z + 2.6],
            [s * 4, 0, z + 1.2],
            [0, 0, z + 4.2],
            "#ffd45e",
            true,
            true
          );
        }
      }
    }
  });
}

/** La flèche qui flotte au-dessus de la porte ou de la marche suivante */
export function arrowModel(): BufferGeometry {
  return built(42, (b) => {
    b.pyramid([0, 0, 9], 8, -9, 0.4, "#ffe08a");
    b.pyramid([0, 0, 9], 8, 3, 0.4, "#ffd45e");
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TURN;
      b.blob(
        [Math.cos(a) * 5, Math.sin(a) * 5, 9],
        0.9,
        0.9,
        "#ffe9a8",
        0,
        true
      );
    }
  });
}
