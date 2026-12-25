import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { type VillagerLook, villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { ADULT } from "../village/village-folk";
import type { Pillar, PillarLook } from "./hideouts";
import type { ClueKind, Lights } from "./treasures";

/**
 * Autour des trésors (treasures.ts), modelés : les pitons, les supports des indices, le
 * socle ou le radeau d'un objet, sa cloche, les lampions d'une épreuve. Posés sur z = 0,
 * leur face vers -y ; un piton : son dessus à z = 0.
 */

const { cos, sin, PI } = Math;
const TAU = PI * 2;
const WOOD = ["#8a5a34", "#7b4f2d", "#97663c"];
const STONE = ["#a49d90", "#958e82", "#b2ab9d"];
const GOLD = "#f2bb35";

const PILLAR_COLORS: Readonly<
  Record<PillarLook, { rock: readonly string[]; top: readonly string[] }>
> = {
  gres: {
    rock: ["#c98a5c", "#bd7a4e", "#d79c6c", "#b06c44"],
    top: ["#8fb95c", "#84ad53", "#9ac468"],
  },
  cime: {
    rock: ["#7d7f8c", "#70727f", "#8a8c99", "#656775"],
    top: ["#d5e0ea", "#c4d2e0", "#e3ebf3"],
  },
  sakura: {
    rock: ["#8f8a92", "#827d86", "#9b969e", "#757079"],
    top: ["#f3b6cd", "#eda9c3", "#f8c5d8"],
  },
};

/** Un piton : des strates bosselées, trop raides et trop lisses ; son dessus à plat */
export function pillarModel(one: Pillar, far = false): BufferGeometry {
  const { r, look } = one;
  const tall = one.top - one.foot + 10;
  const { rock, top } = PILLAR_COLORS[look];
  const sides = far ? 8 : 14;
  const rows = far ? 3 : Math.max(5, Math.round(tall / 13));
  const seed = r + one.foot;
  const spot = (i: number, j: number): Vec => {
    const k = i % sides;
    const t = j / rows;
    const a = (k / sides) * TAU;
    // (une taille fine au tiers, une corniche en haut)
    const waist = 1.1 - 0.26 * sin(t * PI) ** 2 + (1 - t) * 0.1;
    const out =
      j === rows
        ? r
        : r * waist * (1 + 0.07 * jitter(k, j, seed)) + (j % 2 === 1 ? 1.6 : 0);
    return [cos(a) * out, sin(a) * out, -tall + tall * t];
  };
  return lowPoly((b) => {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < sides; i++) {
        quad(
          b,
          [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)],
          pick(rock, j * 2 + (jitter(i, j, seed) > 0.4 ? 1 : 0)),
          pick(rock, j * 2 + 1)
        );
      }
    }
    for (let i = 0; i < sides; i++) {
      b.tri(spot(i, rows), spot(i + 1, rows), [0, 0, 0], pick(top, i * 2));
    }
    if (far) {
      return;
    }
    // (quelques pierres au bord, hors du passage)
    for (let k = 0; k < 5; k++) {
      const a = k * 1.31 + seed;
      b.blob(
        [cos(a) * (r - 3), sin(a) * (r - 3), 0.6],
        2.4 + (k % 3) * 0.6,
        1.8,
        pick(rock, k),
        0.3
      );
    }
  }, 17);
}

/** Des lignes qu'on ne lit pas de loin */
function lines(
  b: LowPolyBuilder,
  y: number,
  top: number,
  rows: readonly number[],
  gap: number,
  color: string
) {
  for (const [k, half] of rows.entries()) {
    const z = top - k * gap;
    quad(
      b,
      [
        [-half, y, z - 0.35],
        [half, y, z - 0.35],
        [half, y, z + 0.35],
        [-half, y, z + 0.35],
      ],
      color
    );
  }
}

function stele(b: LowPolyBuilder) {
  b.prism([0, 0, -2], [0, 0, 1.4], 7, 6, 8, STONE[1], STONE[2]);
  b.box([0, 0, 1], 9, 3.2, 13, 0, STONE[0]);
  b.prism([0, 1.6, 14], [0, -1.6, 14], 4.5, 4.5, 10, STONE[2], STONE[2], true);
  b.prism([0, -1.5, 14], [0, -2, 14], 2.4, 2.4, 8, GOLD, "#ffd257", true);
  lines(b, -1.75, 10, [3.2, 2.6, 3.2, 2, 2.9], 1.7, "#5f584d");
  b.blob([-6, 1, 0.4], 2, 1.4, "#6f9c48", 0.3);
  b.blob([5.4, -2.4, 0.2], 1.5, 1.1, "#5f8a3f", 0.3);
}

const PAPER = "#fbeecb";

function poster(b: LowPolyBuilder) {
  for (const s of [-1, 1]) {
    b.prism([s * 6.4, 0.6, -3], [s * 6.4, 0.6, 20], 0.9, 0.7, 5, WOOD[1]);
  }
  b.box([0, 0.4, 6], 12.8, 1, 12.6, 0, WOOD[0], true);
  b.box([0, 0.4, 19], 16, 3.4, 1.2, 0, WOOD[2], true);
  // (la feuille, un coin décollé ; un gros trésor dessiné, un point d'interrogation d'or)
  quad(
    b,
    [
      [-5, -0.4, 7.4],
      [4.2, -0.4, 7],
      [4.6, -0.4, 17],
      [-4.6, -0.4, 17.4],
    ],
    PAPER
  );
  b.tri([4.2, -0.4, 7], [4.4, -1.6, 9.4], [2.2, -0.5, 7.1], "#e2d0a0", true);
  b.prism([0, -0.4, 14], [0, -0.8, 14], 1.9, 1.9, 8, "#d9453d", GOLD, true);
  lines(b, -0.55, 11.2, [3.6, 3, 3.4], 1.4, "#7a5b46");
}

function scrap(b: LowPolyBuilder) {
  // (une caisse renversée, la carte dépliée dessus, une pierre pour la tenir)
  b.box([0, 0, -1], 13, 9, 7.4, 0.12, WOOD[0]);
  for (const x of [-4, 0, 4]) {
    b.box([x, 0, 6.3], 3.6, 9.4, 0.4, 0.12, pick(WOOD, x + 4));
  }
  const from = b.vertexCount;
  quad(
    b,
    [
      [-6, -4.2, 0],
      [6.2, -4, 0],
      [5.8, 4.4, 0],
      [-5.6, 4, 0],
    ],
    PAPER
  );
  const dash = (x: number, y: number, a: number) =>
    b.box([x, y, 0.05], 1.3, 0.5, 0.1, a, "#8a5a34");
  dash(-4, -2, 0.4);
  dash(-2.2, -1, 0.6);
  dash(-0.6, 0.4, 0.8);
  dash(1, 1.4, 0.2);
  for (const a of [0.8, -0.8]) {
    b.box([3.4, 1.8, 0.05], 2.8, 0.7, 0.14, a, "#d9453d");
  }
  b.tilt(from, 0.16);
  b.lift(from, 7.6);
  b.blob([-4.6, 3, 8.6], 1.5, 1.1, STONE[0], 0.25);
  b.prism([7.6, 4, -2], [7.6, 4, 17], 0.6, 0.5, 5, WOOD[1]);
  b.tri([7.6, 4, 17], [7.6, 4, 11], [15, 4.6, 14], GOLD, true);
}

const LOOKS: Readonly<Record<string, VillagerLook>> = {
  campagne: {
    tunic: "#4f8f5a",
    tunicDark: "#3a6d44",
    hat: "#f2d27a",
    hatDark: "#cda94f",
  },
  nord: {
    tunic: "#6b5a8f",
    tunicDark: "#4f416d",
    hat: "#c9d0d3",
    hatDark: "#98a2a7",
  },
  desert: {
    tunic: "#d97b3d",
    tunicDark: "#a95a28",
    hat: "#2f8f9c",
    hatDark: "#226a74",
  },
};

/** L'indice d'une zone : son support */
export const clueModel = (kind: ClueKind, zone: string): BufferGeometry =>
  lowPoly((b) => {
    switch (kind) {
      case "stele": {
        stele(b);

        break;
      }
      case "affiche": {
        poster(b);

        break;
      }
      case "carte": {
        scrap(b);

        break;
      }
      default: {
        const from = b.vertexCount;
        villagerModel(b, LOOKS[zone]);
        b.resize(from, ADULT);
        b.turn(from, [0, 0, 0], PI);
      }
    }
  }, 23);

/** Sous l'objet : une pierre plate ; sur l'eau, un radeau et son mât */
export const standModel = (raft: boolean): BufferGeometry =>
  lowPoly((b) => {
    if (!raft) {
      b.prism([0, 0, -6], [0, 0, 1.6], 9.6, 8.4, 9, STONE[1], STONE[2]);
      b.prism([0, 0, 1.6], [0, 0, 2.6], 7, 6.6, 9, "#c8a24a", STONE[0]);
      return;
    }
    for (let k = 0; k < 7; k++) {
      const x = (k - 3) * 3.4;
      const long = 11.5 - (k % 2) * 1.2;
      b.prism(
        [x, long, -0.4],
        [x, -long, -0.4],
        1.75,
        1.75,
        6,
        pick(WOOD, k),
        "#e2c088",
        true
      );
    }
    for (const y of [-6.4, 6.4]) {
      b.box([0, y, 1], 23, 1.6, 1, 0, WOOD[1], true);
    }
    b.prism([0, 0, 0.6], [0, 0, 2.6], 7.4, 6.8, 9, "#c8a24a", STONE[0]);
    b.prism([-10, 9, 0], [-10, 9, 22], 0.6, 0.4, 5, WOOD[1]);
    b.tri([-10, 9, 22], [-10, 9, 14], [-1, 9.6, 18], "#d9453d", true);
  }, 29);

/** La cloche d'une épreuve : une cage de laiton, un anneau au sommet */
export const bellModel = (): BufferGeometry =>
  lowPoly((b) => {
    const at = (k: number, t: number): Vec => {
      const a = (k / 8) * TAU;
      const r = 11 * cos(t * PI * 0.5) ** 0.7;
      return [cos(a) * r, sin(a) * r, 20 * t];
    };
    for (let k = 0; k < 8; k++) {
      for (let j = 0; j < 4; j++) {
        b.prism(
          at(k, j / 4),
          at(k, (j + 1) / 4),
          0.45,
          0.45,
          4,
          pick([GOLD, "#dfa325"], k)
        );
      }
      b.prism(at(k, 0), at(k + 1, 0), 0.8, 0.8, 4, "#c98f22");
      b.prism(at(k, 0.5), at(k + 1, 0.5), 0.4, 0.4, 4, "#dfa325");
    }
    b.blob([0, 0, 21], 1.8, 1.8, GOLD, 0.05);
  }, 31);

/** Un lampion d'épreuve, éteint ou allumé */
export const lightModel = (
  look: Lights["look"],
  lit: boolean
): BufferGeometry =>
  lowPoly((b) => {
    if (look === "luciole") {
      const glow = lit ? "#fff7b0" : "#b8e05c";
      b.blob([0, 0, 9], 2.1, 2.1, glow, 0.1, true);
      b.blob([0, 0, 11.2], 1, 0.9, "#3a4a2c", 0.1);
      for (const s of [-1, 1]) {
        b.tri(
          [0, 0, 11],
          [s * 4, 1.4, 13.4],
          [s * 3.2, -1.4, 11],
          "#dff5e6",
          true
        );
      }
      return;
    }
    const glow = lit ? "#ffe07d" : "#7a6a52";
    if (look === "lampion") {
      // (une feuille de nénuphar porte le lampion de papier)
      for (let k = 0; k < 10; k++) {
        const a = 0.3 + (k / 11) * TAU;
        b.tri(
          [0, 0, 0.6],
          [cos(a) * 9, sin(a) * 9, 0.4],
          [cos(a + 0.58) * 9, sin(a + 0.58) * 9, 0.4],
          pick(["#5f9a48", "#6fae55"], k),
          true
        );
      }
      b.prism([0, 0, 0.6], [0, 0, 2], 3, 3.4, 8, WOOD[1]);
      b.prism([0, 0, 2], [0, 0, 6], 3, 4.2, 8, lit ? "#ff8f4a" : "#a5503a");
      b.prism([0, 0, 6], [0, 0, 10], 4.2, 3, 8, lit ? "#ffb95c" : "#b85f42");
      b.prism([0, 0, 10], [0, 0, 11], 3.2, 2.4, 8, WOOD[1], glow);
      b.blob([0, 0, 12], 1.3, 1.3, glow, 0.05, lit);
      return;
    }
    b.prism([0, 0, -3], [0, 0, 3.4], 6.4, 5.4, 9, "#d9453d");
    b.prism([0, 0, 3.4], [0, 0, 5], 5.4, 3.6, 9, "#fff4e2");
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU;
      b.prism(
        [cos(a) * 3.2, sin(a) * 3.2, 5],
        [cos(a) * 1, sin(a) * 1, 15],
        0.5,
        0.4,
        4,
        "#d9453d"
      );
    }
    // (la cloche qu'on fait tinter, le feu au-dessus)
    b.prism([0, 0, 8], [0, 0, 11.4], 2.2, 1, 8, GOLD, "#ffd257", true);
    b.blob([0, 0, 16.4], 1.9, 1.9, glow, 0.05, lit);
  }, 37);
