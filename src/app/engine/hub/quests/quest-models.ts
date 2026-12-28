import { LowPolyBuilder } from "../../world/lowpoly";
import { dataModel } from "../hub-props";
import { LIVESTOCK_MODELS } from "../livestock-models";
import type { QuestThing } from "./quest-table";

/**
 * Les modèles des petites quêtes : l'objet perdu tel qu'il attend, le colis, et ce qu'ils
 * deviennent une fois en route (le mouton gonflé, le tapis déroulé, le bonnet habité).
 */

type Draw = (b: LowPolyBuilder) => void;
type Vec = [number, number, number];

/** Les objets et les colis, le pied en z = 0, le devant +y (unités : px) */
export const QUEST_MODELS: Record<QuestThing, Draw> = {
  broom: (b) => {
    b.prism([0, 0, 4], [0, 0, 15], 0.45, 0.45, 6, "#a8743e", undefined, true);
    b.prism([0, 0, 0], [0, 0, 4.4], 2.4, 0.9, 7, "#e6b84a", undefined, true);
    b.prism([0, 0, 3.6], [0, 0, 4.6], 1.2, 1, 7, "#c0392b");
  },
  sheep: (b) => dataModel(b, LIVESTOCK_MODELS[0]),
  kite: (b) => {
    // (un losange dressé, ses quatre toiles, sa queue de rubans)
    const [top, left, right, low] = [
      [0, 0, 15],
      [-4.6, 0, 10],
      [4.6, 0, 10],
      [0, 0, 3],
    ] as [number, number, number][];
    const mid: [number, number, number] = [0, 0.9, 10];
    b.tri(top, left, mid, "#ff6f91", true);
    b.tri(top, mid, right, "#ffd166", true);
    b.tri(left, low, mid, "#ffd166", true);
    b.tri(right, mid, low, "#ff6f91", true);
    for (let k = 0; k < 3; k++) {
      b.box(
        [k % 2 ? 0.8 : -0.8, 0, 2.2 - k],
        1.8,
        0.5,
        0.6,
        0.3,
        "#5cc8ff",
        true
      );
    }
  },
  // (un petit nuage, les sourcils froncés, la bouche à l'envers)
  cloud: (b) => {
    for (const [x, y, z, r, tall] of [
      [0, 0, 4, 4.6, 3.4],
      [-4.6, 0, 3.4, 3.2, 2.5],
      [4.6, 0, 3.6, 3.3, 2.7],
      [-1.8, 0, 6.4, 3, 2.4],
      [2.2, 0, 6, 2.7, 2.2],
    ]) {
      b.blob([x, y, z], r, tall, z > 5 ? "#c9d3e6" : "#aab6d0", 0.1);
    }
    for (const face of [-1, 1]) {
      for (const side of [-1, 1]) {
        b.blob([side * 1.7, face * 4.3, 4.6], 0.7, 0.9, "#1c1a22", 0.02);
        // (le sourcil penche vers le milieu)
        b.prism(
          [side * 0.7, face * 4.7, 5.6],
          [side * 2.8, face * 4.4, 6.5],
          0.34,
          0.34,
          4,
          "#4d5876",
          undefined,
          true
        );
        b.prism(
          [0, face * 4.7, 3.1],
          [side * 1.3, face * 4.5, 2.3],
          0.3,
          0.3,
          4,
          "#4d5876",
          undefined,
          true
        );
      }
    }
  },
  hat: (b) => {
    b.prism([0, 0, 0], [0, 0, 2], 3.6, 3.6, 9, "#f4efe6", undefined, true);
    b.prism([0, 0, 2], [0, 0, 6.4], 3.3, 1.2, 9, "#c8322d");
    b.blob([0, 0, 7.4], 1.7, 1.7, "#f4efe6", 0.12);
  },
  mitten: (b) => {
    b.prism([0, 0, 0], [0, 0, 1.8], 2.3, 2.3, 8, "#f4efe6", undefined, true);
    b.blob([0, 0, 4.8], 2.5, 3.6, "#d23b3b", 0.05);
    b.blob([2.4, 0, 4.2], 1.1, 1.8, "#d23b3b", 0.05);
  },
  bucket: (b) => {
    b.prism([0, 0, 0], [0, 0, 6], 2.4, 3.5, 9, "#8fa3b0", "#4fb4e8", true);
    b.prism([0, 0, 5.4], [0, 0, 6.3], 3.7, 3.7, 9, "#5f717d", "#4fb4e8");
    b.box([-3.3, 0, 6], 0.5, 0.5, 3, 0, "#5f717d");
    b.box([3.3, 0, 6], 0.5, 0.5, 3, 0, "#5f717d");
    b.box([0, 0, 8.6], 7, 0.5, 0.5, 0, "#5f717d", true);
  },
  anvil: (b) => {
    // (en long le long de x : sa corne d'un côté, son talon de l'autre)
    b.box([0, 0, 0], 8.4, 5.6, 1.7, 0, "#3d3b47", true);
    b.box([0, 0, 1.6], 5.6, 3.8, 1, 0, "#4a4856", true);
    b.box([0, 0, 2.5], 4, 2.8, 2.4, 0, "#3d3b47");
    b.box([-0.4, 0, 4.8], 10, 4.4, 2.9, 0, "#4a4856", true);
    b.box([-0.4, 0, 7.6], 9.6, 4, 0.35, 0, "#8b8898", true);
    b.prism([4.4, 0, 6.3], [9.6, 0, 6.9], 1.7, 0.25, 8, "#5c5a68");
    // (« 1 T », pour qui en douterait)
    for (const y of [-2.35, 2.35]) {
      b.box([-2, y, 5.3], 0.6, 0.3, 1.9, 0, "#e3a24c", true);
      b.box([0.6, y, 5.3], 0.6, 0.3, 1.9, 0, "#e3a24c", true);
      b.box([0.6, y, 6.7], 2.2, 0.3, 0.55, 0, "#e3a24c", true);
    }
  },
  lantern: (b) => {
    b.prism([0, 0, 0], [0, 0, 1.2], 2.6, 2.6, 6, "#3b2b25", undefined, true);
    b.blob([0, 0, 4.2], 2.7, 3, "#ffb03a", 0.04, true);
    b.prism([0, 0, 7], [0, 0, 8.8], 3, 0.6, 6, "#a8322d", undefined, true);
    b.box([0, 0, 8.8], 0.5, 0.5, 2, 0, "#3b2b25");
  },
  carpet: (b) => {
    b.prism([-7, 0, 2.4], [7, 0, 2.4], 2.4, 2.4, 9, "#b3282d", "#e8b04a", true);
    for (const x of [-4.4, 4.4]) {
      b.prism(
        [x - 0.6, 0, 2.4],
        [x + 0.6, 0, 2.4],
        2.6,
        2.6,
        9,
        "#e8b04a",
        undefined,
        true
      );
    }
    b.box([0, 3, 0], 13, 3.4, 0.4, 0, "#8e1f24");
  },
  gear: (b) => {
    // (debout, l'axe vers +y)
    b.prism([0, -1, 6], [0, 1, 6], 4.2, 4.2, 10, "#c08a3e", undefined, true);
    b.prism([0, -1.3, 6], [0, 1.3, 6], 1.5, 1.5, 8, "#4a4e55", undefined, true);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      b.box(
        [Math.cos(a) * 4.7, 0, 5.2 + Math.sin(a) * 4.7],
        1.7,
        2,
        1.7,
        0,
        "#c08a3e",
        true
      );
    }
  },
  buoy: (b) => {
    // (un anneau debout de douze morceaux, rouges et blancs)
    for (let k = 0; k < 12; k++) {
      const at = (i: number): [number, number, number] => [
        Math.cos((i / 12) * Math.PI * 2) * 4.4,
        0,
        5.9 + Math.sin((i / 12) * Math.PI * 2) * 4.4,
      ];
      b.prism(at(k), at(k + 1), 1.5, 1.5, 6, k % 3 ? "#f4efe6" : "#d8332e");
    }
  },
  sandwich: (b) => {
    // (deux tranches de travers, et tout ce qui dépasse)
    b.box([0, 0, 0], 9, 5.4, 1.6, 0.04, "#d99a4e", true);
    b.box([0.2, 0, 1.6], 9.8, 6, 0.6, -0.08, "#7cc04b", true);
    b.box([0, 0, 2.2], 9, 5.6, 0.8, 0.06, "#ffd24a", true);
    b.prism([-3, 1, 3], [-3, 1, 3.7], 1.7, 1.7, 7, "#d8402f", undefined, true);
    b.prism([1.6, -0.6, 3], [1.6, -0.6, 3.7], 1.8, 1.8, 7, "#d8402f");
    b.prism([3.4, 2.4, 3], [4.6, 4.4, 3.4], 0.9, 0.7, 6, "#5c8a35", "#8fbf5a");
    b.box([0, 0, 3.7], 8.6, 5.2, 2, -0.05, "#e6ae62", true);
    b.blob([0, 0, 5.6], 3.4, 1, "#e6ae62", 0.06);
  },
  cheese: (b) => {
    // (une roue debout, l'axe vers +y, une part déjà mangée par on ne sait qui)
    b.prism(
      [0, -2.2, 5.6],
      [0, 2.2, 5.6],
      5.6,
      5.6,
      14,
      "#e8a92e",
      "#ffe08a",
      true
    );
    b.prism(
      [0, -2.4, 5.6],
      [0, -2.2, 5.6],
      4.8,
      4.8,
      14,
      "#ffe08a",
      undefined,
      true
    );
    for (const [x, z, r] of [
      [-2.4, 7.4, 0.9],
      [1.8, 8, 0.7],
      [2.4, 4.4, 1],
      [-1.4, 3.2, 0.8],
    ]) {
      b.prism([x, -2.6, z], [x, 2.4, z], r, r, 6, "#c4821c", undefined, true);
    }
  },
  teapot: (b) => {
    b.blob([0, 0, 4.2], 4.4, 3.8, "#3f7d6e", 0.02);
    b.prism([0, 0, 0], [0, 0, 1.2], 2.6, 2.6, 8, "#2c5a50", undefined, true);
    b.prism([0, 0, 7.2], [0, 0, 8.2], 2.4, 1.6, 8, "#e0b24a", undefined, true);
    b.blob([0, 0, 8.8], 0.9, 0.9, "#e0b24a", 0.02);
    b.prism([0, 3.4, 3.4], [0, 7.4, 7], 1.3, 0.7, 6, "#3f7d6e", "#1d3a34");
    b.box([0, -5.6, 2.4], 0.9, 0.9, 4.4, 0, "#2c5a50", true);
    b.box([0, -4.6, 6.2], 0.9, 2.8, 0.9, 0, "#2c5a50", true);
    b.box([0, -4.6, 2], 0.9, 2.8, 0.9, 0, "#2c5a50", true);
  },
  soup: (b) => {
    b.prism([0, 0, 0.6], [0, 0, 6], 3.8, 4.6, 10, "#4a4e55", "#e8772e", true);
    b.prism([0, 0, 5.5], [0, 0, 6.4], 4.9, 4.9, 10, "#6b7078", "#e8772e", true);
    b.box([-5.6, 0, 4.6], 1.6, 1.4, 1, 0, "#2f3237", true);
    b.box([5.6, 0, 4.6], 1.6, 1.4, 1, 0, "#2f3237", true);
    b.blob([1.2, 0.8, 6.5], 0.9, 0.6, "#f6d9a8", 0.1);
    b.blob([-1.4, -0.9, 6.5], 0.8, 0.6, "#7cc04b", 0.1);
    b.prism(
      [-1.6, 1.2, 6],
      [-3.6, 2.6, 11],
      0.4,
      0.4,
      5,
      "#a8743e",
      undefined,
      true
    );
  },
  pot: (b) => crabPot(b, false),
  flask: (b) => {
    b.blob([0, 0, 4], 3.6, 4, "#b0703a", 0.03);
    b.prism([0, 0, 7.2], [0, 0, 9.2], 1.3, 1.1, 7, "#8a5226", undefined, true);
    b.prism([0, 0, 9.2], [0, 0, 10.4], 1.5, 1.3, 7, "#4fb4e8", undefined, true);
    b.box([0, 3.3, 3], 3, 0.8, 2.4, 0, "#4fb4e8", true);
  },
};

/** Le casier de Loïc ; en route, c'est le crabe qui le porte, pinces en l'air */
function crabPot(b: LowPolyBuilder, carried: boolean) {
  const up = carried ? 4.4 : 0;
  b.box([0, 0, up], 8, 6.4, 0.8, 0, "#8a5a30", true);
  for (const x of [-3.4, 0, 3.4]) {
    b.box([x, -2.8, up + 0.8], 0.6, 0.6, 4, 0, "#a8743e");
    b.box([x, 2.8, up + 0.8], 0.6, 0.6, 4, 0, "#a8743e");
    b.box([x, 0, up + 4.6], 0.6, 6.2, 0.6, 0, "#a8743e", true);
  }
  for (const y of [-2.8, 2.8]) {
    b.box([0, y, up + 2.6], 7.6, 0.4, 0.4, 0, "#e9e2d0", true);
  }
  b.box([0, 0, up + 5.1], 7.6, 0.5, 0.5, 0, "#e9e2d0", true);
  // (dans le casier il dort ; dessous il court, plus grand qu'on ne croyait)
  const c: Vec = carried ? [0, 0, 2.6] : [0, 0, 2.2];
  b.blob(c, carried ? 3.6 : 2.2, carried ? 1.7 : 1.2, "#e2512f", 0.05);
  for (const side of [-1, 1]) {
    b.box([side * 0.9, c[1] + 2.4, c[2] + 0.8], 0.4, 0.4, 1.4, 0, "#e2512f");
    b.blob([side * 0.9, c[1] + 2.4, c[2] + 2.5], 0.5, 0.5, "#ffffff", 0.02);
    b.blob([side * 0.9, c[1] + 2.8, c[2] + 2.5], 0.25, 0.25, "#1c1a22", 0.02);
    if (carried) {
      for (const y of [-1.8, 0, 1.8]) {
        b.prism(
          [side * 3, y, 2.4],
          [side * 5.2, y * 1.4, 0],
          0.5,
          0.3,
          4,
          "#c23f22"
        );
      }
      b.prism(
        [side * 3, 1.4, 3],
        [side * 5.8, 2.4, 5.4],
        0.6,
        0.6,
        5,
        "#c23f22"
      );
      b.blob([side * 6, 2.6, 6.6], 1.5, 1.8, "#e2512f", 0.05);
    }
  }
}

/** Gérard vexé : un ballon de laine, les pattes en l'air, son bouchon derrière */
function balloonSheep(b: LowPolyBuilder) {
  const wool = "#f6f2e8";
  b.blob([0, 0, 9], 7.6, 7, wool, 0.02);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const z = 9 + Math.sin(k * 2.4) * 3.6;
    b.blob([Math.cos(a) * 6, Math.sin(a) * 6, z], 2.6, 2.4, "#ece6d8", 0.04);
  }
  b.blob([0, 0, 15.2], 3, 1.9, "#ece6d8", 0.05);
  // (la tête, vexée : les sourcils bas)
  b.blob([0, 7.6, 10.8], 2.9, 2.9, "#3b3431", 0.02);
  b.blob([0, 7.2, 13.2], 1.9, 1.3, wool, 0.05);
  for (const side of [-1, 1]) {
    b.box([side * 3.4, 7, 10.8], 2.6, 1, 0.9, side * -0.3, "#3b3431", true);
    b.blob([side * 1.2, 10, 11.4], 0.85, 0.95, "#ffffff", 0.01, true);
    b.blob([side * 1.05, 10.75, 11.2], 0.4, 0.45, "#1c1a22", 0.01);
    b.prism(
      [side * 0.4, 10.7, 12],
      [side * 2.1, 10.3, 12.9],
      0.3,
      0.3,
      4,
      "#1c1a22",
      undefined,
      true
    );
    for (const y of [-3, 3.4]) {
      b.prism(
        [side * 3.4, y, 4],
        [side * 5.4, y * 1.35, 1],
        0.95,
        0.8,
        5,
        "#3b3431",
        "#1c1a22",
        true
      );
    }
  }
  // (le nœud de la ficelle, et le bouchon rouge)
  b.prism([0, 0, 0.4], [0, 0, 2.6], 1.5, 0.5, 6, "#d8332e", undefined, true);
  b.prism([0, -8.6, 9], [0, -7, 9], 1.1, 1.1, 7, "#d8332e", undefined, true);
}

/** Ce qui change en route : le reste garde son modèle */
export const RIDING_MODELS: Partial<Record<QuestThing, Draw>> = {
  // (la bouée montée en roue : deux planches en croix tiennent l'essieu)
  buoy: (b) => {
    QUEST_MODELS.buoy(b);
    b.box([0, 0, 1.6], 1.5, 0.7, 8.6, 0, "#b98a52", true);
    b.box([0, 0, 5.15], 8.6, 0.7, 1.5, 0, "#b98a52", true);
  },
  sheep: balloonSheep,
  // (le tapis déroulé, ses franges, et sa vague figée)
  carpet: (b) => {
    // (le nez en l'air : on voit son dessin de derrière, et une vague douce le parcourt)
    const wave = (k: number) => 1 + k * 0.42 + Math.sin(k * 1.25) * 0.45;
    for (let k = 0; k < 8; k++) {
      const [y, next] = [k * 2 - 8, k * 2 - 6];
      const [z, up] = [wave(k), wave(k + 1)];
      const strip = (x0: number, x1: number, dz: number, color: string) => {
        const [p, q]: Vec[] = [
          [x0, y, z + dz],
          [x1, y, z + dz],
        ];
        const [r, s]: Vec[] = [
          [x1, next, up + dz],
          [x0, next, up + dz],
        ];
        b.tri(p, q, r, color, true);
        b.tri(p, r, s, color, true);
        b.tri(p, r, q, color, true);
        b.tri(p, s, r, color, true);
      };
      strip(-5, 5, 0, "#e8b04a");
      if (k % 7) {
        strip(-4, 4, 0.2, "#b3282d");
      }
      if (k === 3 || k === 4) {
        strip(-1.8, 1.8, 0.4, "#f4d58a");
      }
    }
    for (const [y, z] of [
      [-8.6, wave(0)],
      [8.6, wave(8)],
    ]) {
      for (let x = -4.4; x <= 4.4; x += 2.2) {
        b.box([x, y, z - 0.2], 0.6, 1.4, 0.4, 0, "#f4d58a", true);
      }
    }
  },
  // (le bonnet, à l'envers : un nid, et son locataire)
  hat: (b) => {
    b.prism([0, 0, 1], [0, 0, 6], 1.6, 3.5, 9, "#c8322d", "#7a5a34", true);
    b.prism([0, 0, 5.4], [0, 0, 7], 3.9, 3.9, 9, "#f4efe6", "#7a5a34", true);
    b.blob([0, 0, 0.8], 1.3, 1.1, "#f4efe6", 0.12);
    b.blob([0, 0, 8.4], 2.2, 2.2, "#ffd84a", 0.03);
    b.blob([0, 0.6, 11], 1.6, 1.5, "#ffd84a", 0.03);
    b.prism([0, 2, 10.9], [0, 3.6, 10.7], 0.7, 0.1, 4, "#f08a24");
    for (const side of [-1, 1]) {
      b.blob([side * 0.8, 1.8, 11.4], 0.35, 0.4, "#1c1a22", 0.02);
      b.box([side * 2.1, 0, 7.8], 0.5, 2, 1.4, 0, "#f0bf2e", true);
    }
  },
  pot: (b) => crabPot(b, true),
};

/** Ce qui s'échappe en route : une bouffée, une goutte */
export type PuffKind = "stink" | "steam" | "soup" | "water";
export const PUFF_MODELS: Record<PuffKind, Draw> = {
  stink: (b) => b.blob([0, 0, 0], 1.7, 1.5, "#8fbf3a", 0.12),
  steam: (b) => b.blob([0, 0, 0], 1.6, 1.5, "#f2f6f6", 0.12),
  soup: (b) => b.blob([0, 0, 0], 0.9, 1, "#e8772e", 0.05),
  water: (b) => b.blob([0, 0, 0], 0.8, 1, "#4fb4e8", 0.05),
};

/** La ficelle : `ROPE_PARTS` bouts de 1, l'un sur l'autre, courbés à chaque image */
export const ROPE_PARTS = 8;
export function ropeModel(b: LowPolyBuilder) {
  for (let k = 0; k < ROPE_PARTS; k++) {
    b.prism([0, 0, k], [0, 0, k + 1], 0.05, 0.05, 4, "#f4efe6");
  }
}
